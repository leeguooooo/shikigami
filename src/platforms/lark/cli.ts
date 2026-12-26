import { investigation } from "./investigation.ts";
import {refresh} from "./refresh.ts";
import {oncall} from "./oncall-cli.ts";
import { Desk, receiverRunning } from "./oncall.ts";
import { asleep, dropDrafts, heldDrafts, hold, tell, tellStop } from "./oncall-ask.ts";
import { exec } from "./oncall-jump.ts";
import { fresh, freshMessages, openClaude, type FreshDeps } from "./fresh.ts";
import { clearDesks, deskMessages, lay as layDesk, plan as planDesk, tellGrown, trusted } from "./desk.ts";
import { startOf } from "./reopen.ts";
import { cover } from "./cover.ts";
// `shikigami lark …`: the shared wake commands (src/wake-cli.ts) for Lark, plus the Lark-only ones:
// agent party, the PostToolUse reminder hook (docs/lark.md).
import { spawnSync } from "node:child_process";
import { ChatActivity, FEW } from "./activity.ts";
import { readFileSync } from "node:fs";
import { piHook } from "./pi.ts";
import { migrate } from "./migrate.ts";
import { claudeContext, claudeMemory } from "../../claude-context.ts";
import type { Locale } from "../../i18n.ts";
import { larkMessages } from "./i18n.ts";
import { holder, isAuthError, pollerLogPath, readState, updateState } from "../../wake.ts";
import {
  CHAT_ID_RE, LARK_CHAT, LARK_SENDER, MESSAGE_ID_RE, THREAD_ID_RE, larkCliPath, larkCliRunner,
  LARK_DEFAULT_INTERVAL_S, chatName, larkHookContext, larkHookSends, parseLarkJson, type LarkIdentity, type LarkMessage, type LarkRun,
} from "./chat.ts";
import { inRex, nameRexSession } from "../../rex.ts";
import { readTabs, refreshTabs, rexBlockOf } from "./tabs.ts";
import { recordSent } from "./sent-log.ts";
import { styleCommand } from "./style.ts";
import { installLarkHook, larkHookCommand, larkHookTargets, uninstallLarkHook } from "./hooks.ts";
import { restedSince } from "../../live.ts";
import type { AutostartPlan } from "../../lan-autostart.ts";
import type { PollerService } from "../../poller-service.ts";
import {
  liveAddresses, cleanEnvironment, codeStamp, legacyContent, parseAs, parseInterval, parseTtl, platformAutostartPlan, stamp, toolPath, wakeCommands, whoAmI, type WakeCli,
} from "../../wake-cli.ts";
// Agent party (./party/) hooks in at three points: the `party` subcommand, one pollParty per poller round, and status lines.
import { handParty, movedOn, moveGroup, setDesk, partyTitle, leaveParty, transferParty, LOOP_LIMIT, party, pollParty, sendCount, looping, wakesUs } from "./party/party.ts";
import { memberLine, partyCommand, partyNoteText } from "./party/cli.ts";
import { asks, TROUBLE } from "./party/pressing.ts";
import { handed, lookAtHolders, moveHolder, passOn } from "./absent-holder.ts";
import { answersDirect, control, covered, held, probe } from "./routing.ts";
import { briefing, handoff, handoffMessages, refused, release, targetOf, USER_ID_RE } from "./handoff.ts";
import { partyMessages } from "./party/i18n.ts";

export { codeStamp, legacyContent };
/** Two misses in a row hand a group to on call; a health record counts for 90 s (routing.ts). */
const HEALTH_MS = 20_000;
/** How often the desks are measured. */
const SIZES_MS = 60_000;
/** A direct chat this long, beside so many other chats, is worth a session of its own. */
const LONG_TALK = 5, MANY_CHATS = 2;

export const LARK_SPEC = { value: ["allow-peer","external", "to", "for", "as", "interval", "with", "reply-to", "limit", "days", "from-app", "need", "checked", "fix", "brief", "project", "mode"], bool: ["spawn", "direct", "takeover", "dry-run", "json", "wide", "once", "topic", "as-is", "ask", "check", "long", "keep", "mention-only", "all", "bots"], minPos: 1, maxPos: null } as const;

export function larkEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return cleanEnvironment(env, LARK_SENDER);
}

export interface Parsed { positional: string[]; flags: Map<string, string | true> }

/** Lark's part of the shared wake commands: lark-cli, agent party rounds and status lines. */
export function larkWake(lang: Locale): WakeCli {
  const P = partyMessages(lang);
  let measured = 0;
  const seen = new ChatActivity();
  const activity = (env: NodeJS.ProcessEnv) => { const s = readState(env); return new Set([...party(s).members, ...s.watches].map((x) => x.chat)).size >= FEW ? seen : undefined; };
  return {
    activity,
    platform: LARK_CHAT,
    L: larkMessages(lang),
    binary: larkCliPath,
    // One call that hangs holds up the round: give up on it and read that chat again in the next one.
    runner: (bin, env) => larkCliRunner(bin, env, 30_000),
    interval: LARK_DEFAULT_INTERVAL_S,
    selfIds,
    allowWatch: (state,w,msg,ids)=>{
      const me=[ids.user].flat()[0];
      if(!me)return true;
      const p=party(state),m=p.members.find(x=>x.chat===w.chat);
      if(held(state,w.chat,me))return false;
      // Party wins only on matching messages. Keep thread-only watches.
      return !m||!!msg.thread_message_position||!wakesUs(msg,m,me,new Set(p.mine),[ids.bot].flat()[0]);
    },
    // The answer somebody waits for, a question or trouble goes out at once; the rest of a chat can wait until a busy session's turn is over.
    patient: (m, w) => { const said = m.content ?? ""; return (w.sole !== undefined || (w.answered !== undefined && w.once !== true)) && !asks(said) && !TROUBLE.test(said); },
    aside: (state, w, turns) => {
      if (turns < LONG_TALK) return undefined;
      const groups = party(state).members.filter((m) => m.owner === w.owner && m.chat !== w.chat);
      const others = new Set([...groups.map((m) => m.chat), ...state.watches.filter((x) => x.owner === w.owner && x.chat !== w.chat && x.expires > Date.now()).map((x) => x.chat)]);
      return others.size >= MANY_CHATS || groups.some((m) => m.all === true) ? larkMessages(lang).suggest(w.chat) : undefined;
    },
    round: async (c) => {
      const me=[c.ids.user].flat()[0],snapshot=readState(c.env);
      // Not every round: `ocs who` looks at every session on the machine.
      const due=(m:{chat:string;owner:string})=>{const h=control(snapshot)?.health[m.chat];return !h||h.owner!==m.owner||Date.now()-h.at>=HEALTH_MS;};
      const groupsDue=me!==undefined&&party(snapshot).members.some(m=>covered(snapshot,m.chat,me)&&due(m)),holdersDue=handed(snapshot).some(w=>Date.now()-(w.sole.looked??0)>=HEALTH_MS);
      const projects=new Map<string,string>();
      const need=[...party(snapshot).members.map(m=>m.owner),...handed(snapshot).map(w=>w.owner)];
      const live=groupsDue||holdersDue?await liveAddresses(c.env,projects,undefined,{need,sure:true}):null;
      if(holdersDue){
        lookAtHolders(c.env,live,Date.now(),c.log);
        await passOn(c.env,me,live,Date.now(),c.deliver,handoffMessages(lang),c.log);
      }
      if(groupsDue){
        updateState(c.env,s=>{
          for(const m of party(s).members)if(covered(s,m.chat,me)){
            const previous=control(s)?.health[m.chat]?.state;
            const h=probe(s,m,live,Date.now(),projects.get(m.owner.toLowerCase()));
            if(h&&previous!==h.state)c.log("party: "+m.owner+" "+h.state+" in "+m.chat);
          }
        });
      }
      const report = await pollParty({
        env: c.env, run: c.run, full: c.full, activity: activity(c.env), now: Date.now, log: c.log, selfUser: [c.ids.user].flat()[0], selfBot: [c.ids.bot].flat()[0],
        text: partyNoteText(lang), settleMs: 8_000, digestMs: 3 * 60_000,
        ended: (_chat, title) => tellStop(new Desk(), title, "idle"),
        context: (owner) => claudeMemory(owner, c.env),
        rested: (owner) => restedSince(owner, c.env),
        deliver: c.deliver,
        onError: async (error) => {
          if (!isAuthError(error)) return;
          await c.authFailed(party(readState(c.env)).members.map((m) => m.owner), error);
        },
      });
      const state = readState(c.env);
      const groups = party(state).members, solo = handed(state).filter((w) => !groups.some((m) => m.chat === w.chat));
      await refreshTabs(c.env, [...groups.map((m) => ({ ...m, paused: me !== undefined && held(state, m.chat, me) })), ...solo.map((w) => ({ chat: w.chat, owner: w.owner, ...(w.sole.name !== undefined ? { title: w.sole.name } : {}) }))], report.unread, {
        roster: async () => { const pids = new Map<string, number>(); return (await liveAddresses(c.env, undefined, pids, { need })) === null ? null : pids; },
        title: (chat) => chatName(c.run, "user", chat, async () => me),
        transfer: (chat, owner, to) => { const own = party(readState(c.env)).members.find((m) => m.chat === chat)?.desk, group = transferParty(chat, owner, to, c.env); if (group && own !== undefined) setDesk(chat, to, c.env, () => own); const done = moveHolder(c.env, chat, owner, to) || group; if (done) c.log("party: " + owner + " continues as " + to + " in " + chat); return done; },
      });
      if (Date.now() - measured >= SIZES_MS) {
        measured = Date.now();
        const s = readState(c.env), p = party(s), tabs = readTabs(c.env);
        clearDesks(p.members, c.env, Date.now());
        // Not while somebody waits for an answer, the user is at it or the session is closed. A trusted group waits for the day: the user hears of it.
        await tellGrown(p.members.filter((m) => m.desk !== undefined && p.unanswered?.[m.chat] === undefined && tabs[m.owner]?.gone !== true && !(me !== undefined && held(s, m.chat, me)) && !(m.trusted !== undefined && asleep(Date.now()))), lang, Date.now(), {
          size: (owner) => claudeContext(owner.replace(/^claude-/, ""), c.env),
          told: (chat, owner, at) => { setDesk(chat, owner, c.env, (d) => { if (d === undefined) return undefined; const { told: _told, ...rest } = d; return at === undefined ? rest : { ...rest, told: at }; }); },
          deliver: c.deliver,
        }).catch((e) => c.log("desk: " + String(e)));
      }
      return { errors: report.errors, active: report.members > 0, delivered: report.delivered + report.settling };
    },
    status: () => {
      const state = readState(), p = party(state), H = handoffMessages(lang), me = control(state)?.owner;
      const gone = handed(state).filter((w) => w.sole.gone !== undefined).map((w) => ({ chat: w.chat, name: w.sole.name ?? w.chat, owner: w.owner, since: w.sole.gone!, from: w.sole.from,
        unseen: (w.sole.waiting ?? []).filter((x) => x.to === undefined).length, oncall: me !== undefined && w.sole.taken !== undefined && answersDirect(state, w.chat, me) !== undefined }));
      return {
        owners: p.members.map((m) => m.owner),
        json: { members: p.members, sends: p.sends, limit: LOOP_LIMIT, handoffsGone: gone },
        lines: [...p.members.map((m) => memberLine(m, sendCount(p, m), P, 0, looping(p, m.chat), state)), ...gone.map((g) => H.statusGone(g.name, g.chat, g.owner, g.unseen, g.oncall))],
        needsAutostart: p.members.some((m) => m.keep === true),
      };
    },
  };
}

export function larkHelp(words: string[], lang: Locale): string {
  return words[0] === "desk" ? deskMessages(lang).usage : words[0] === "handoff" ? handoffMessages(lang).usage : words[0] === "party" ? partyMessages(lang).partyHelp : larkMessages(lang).usage;
}

export async function cmdLark(parsed: Parsed, lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const L = larkMessages(lang);
  const W = wakeCommands(larkWake(lang));
  const sub = parsed.positional[0];
  const rest = parsed.positional.slice(1);
  if (sub === "investigation" && !parsed.flags.size) {
    process.umask(0o077);
    console.log(JSON.stringify(investigation(rest,env)));
    return;
  }
  if (sub === "_refresh" && !rest.length && !parsed.flags.size) return refresh(()=>W.readPoller(env),interval=>W.ensurePoller(interval,env));
  if (sub === "oncall" && (!parsed.flags.size || (rest[0] === "bar" && parsed.flags.size === 1 && parsed.flags.has("json")))) return oncall(rest, {
    members: () => party(readState(env)).members,
    leave: (chat, owner) => party(readState(env)).members.some((m) => m.chat === chat && m.owner === owner) && leaveParty(chat, env) !== null && (clearDesks(party(readState(env)).members, env, Date.now(), chat), true),
    transfer: (chat, owner, to) => transferParty(chat, owner, to, env),
  }, (explicit) => W.resolveOwner(explicit, L, env));
  const flag = (name: string) => { const v = parsed.flags.get(name); return typeof v === "string" ? v : undefined; };
  const allowed: Record<string, string[]> = {
    cover: ["for", "reply-to", "external"], send: ["to", "for", "wide", "once"], reply: ["to", "for", "once"], watch: ["to", "for", "as", "wide", "once"], unwatch: [], list: ["json"], handoff: ["to", "spawn", "brief"], desk: ["project", "mode", "all", "brief", "dry-run"],
    migrate: ["json", "dry-run"], start: ["interval"], serve: ["interval", "once"], status: ["json"], stop: [], hook: [], autostart: [], style: ["days", "limit", "direct"],
    party: ["brief", "allow-peer","takeover","to", "with", "reply-to", "limit", "json", "as-is", "need", "topic", "ask", "check", "long", "keep", "mention-only", "all", "bots", "from-app"],
  };
  if (sub === undefined || allowed[sub] === undefined) throw new Error(L.usage);
  for (const key of parsed.flags.keys()) if (!allowed[sub]!.includes(key)) throw new Error(L.usage);
  if (sub === "cover" && rest.length === 1) return cover(rest[0]!, flag("for"), flag("reply-to"), flag("external"));
  if (sub === "hook") return hook(rest, L, env);
  if (process.platform === "win32" && sub==="migrate") {
    if(rest.length)throw Error(L.usage);
    // Pre-split Windows builds had no OCS Lark login service. Both CLIs
    // use OCS_HOME/lark directly. Never rewrite cursors or adopt foreign PIDs.
    const state=readState(env);
    console.log(JSON.stringify({status:"shared-state",watches:state.watches.length,groups:party(state).members.length}));
    return;
  }
  const H = handoffMessages(lang);
  /** Stops a command of a session that may not write in this chat. */
  const stopped = (chat: string | undefined, me: () => string[], replyTo?: string): boolean => {
    const state = readState(env);
    if (chat !== undefined && party(state).members.some((m) => m.chat === chat && m.former !== undefined)) {
      const now = movedOn(state, chat, me());
      if (now !== undefined) { console.error(partyMessages(lang).partyMoved(now)); process.exitCode = 4; return true; }
    }
    if (chat === undefined || (holder(state, chat) === undefined && replyTo === undefined)) return false;
    const why = refused(state, chat, me(), H, replyTo);
    if (why === undefined) return false;
    console.error(why);
    process.exitCode = 4;
    return true;
  };
  if (sub === "party" && ((rest[0] === "send" && !parsed.flags.has("check")) || rest[0] === "react") && stopped(rest[1], () => whoAmI(env), flag("reply-to"))) return;
  if (sub === "party" && rest[0] === "join" && stopped(rest[1], () => { const to = flag("to"); return to === undefined ? whoAmI(env) : [to.toLowerCase()]; })) return;
  const briefOf = (): string | undefined => {
    const from = flag("brief");
    try { return from === undefined ? undefined : readFileSync(from === "-" ? 0 : from, "utf8"); } catch { throw new Error(H.noBrief(from!)); }
  };
  const pidsLive = async () => { const pids = new Map<string, number>(); return (await liveAddresses(env, undefined, pids)) === null ? null : pids; };
  const freshDeps = (chat: string): FreshDeps => {
    const member = party(readState(env)).members.find((m) => m.chat === chat), bin = larkCliPath(env), outside = larkEnvironment(env);
    return {
      env, lang, me: whoAmI(env), owner: member?.owner, title: async () => member?.title ?? (bin === null ? null : chatName(larkCliRunner(bin, env), "user", chat, async () => undefined)),
      live: pidsLive, start: startOf, blockOf: rexBlockOf, tab: member === undefined ? undefined : readTabs(env)[member.owner]?.name, exec,
      move: (a, b) => moveGroup(chat, a, b, env),
      held: { list: () => (receiverRunning() ? heldDrafts(new Desk(), chat) : []), drop: () => { if (receiverRunning()) dropDrafts(new Desk(), chat); } },
      deliver: (owner, text, later) => W.runDm(owner, text, outside, later), tell: (text) => tell(new Desk(), text), say: (line) => console.log(line),
    };
  };
  if (sub === "party" && rest[0] === "fresh") {
    const F = freshMessages(lang), chat = rest[1];
    if (rest.length !== 2 || chat === undefined || !CHAT_ID_RE.test(chat) || [...parsed.flags.keys()].some((k) => k !== "brief")) throw new Error(F.usage);
    const own = party(readState(env)).members.find((m) => m.chat === chat)?.desk;
    // The same servers as before, with the settings they have today.
    const again = own && planDesk(chat, own.project, { env, lang, only: own.mcp });
    await fresh(chat, briefOf(), { ...freshDeps(chat), ...(again ? { prepare: () => layDesk(again, env) } : {}) });
    await W.reportPoller(L, env);
    return;
  }
  if (sub === "desk") {
    const D = deskMessages(lang), [what, chat, on] = rest, member = party(readState(env)).members.find((m) => m.chat === chat);
    if (chat === undefined || !CHAT_ID_RE.test(chat)) throw new Error(D.usage);
    if (what === "auto") {
      if (rest.length !== 3 || (on !== "on" && on !== "off") || parsed.flags.size > 0) throw new Error(D.usage);
      if (member?.desk === undefined || !setDesk(chat, member.owner, env, (d) => { if (d === undefined) return undefined; const { stay: _stay, ...rest } = d; return on === "on" ? rest : { ...rest, stay: true }; })) throw new Error(D.notDesk(chat));
      console.log(D.auto(chat, on === "on"));
      return;
    }
    const mode = flag("mode");
    if (what !== "open" || rest.length !== 2 || (mode !== undefined && !["default", "auto", "acceptEdits", "plan"].includes(mode))) throw new Error(D.usage);
    const d = planDesk(chat, flag("project") ?? process.cwd(), { env, lang, mode });
    for (const line of [...d.left.mcp.map(D.left), ...d.left.read.map(D.noFile), ...d.left.rules.map(D.noRule)]) console.error(line);
    if (parsed.flags.has("dry-run")) { console.log(JSON.stringify({ ...d.note, rules: d.rules, left: d.left, command: ["claude", ...d.start.args!], cwd: d.start.cwd })); return; }
    if (member !== undefined && parsed.flags.has("all")) throw new Error(D.keeps);
    const deps = freshDeps(chat), asks = !trusted(env), patience = asks ? 5 * 60_000 : undefined, brief = briefOf();
    if (asks) console.error(D.trust(d.start.cwd));
    let to: string;
    if (member !== undefined) to = await fresh(chat, brief, { ...deps, start: async () => d.start, prepare: () => layDesk(d, env), patience });
    else {
      const name = (await deps.title().catch(() => null)) ?? chat, seen = env.REX_BLOCK ? await exec("rex", "block", "inspect", env.REX_BLOCK, "-s", env.REX_BLOCK, "--json") : null;
      const session = seen === null ? undefined : (JSON.parse(seen) as { session_id?: string }).session_id;
      layDesk(d, env);
      const made = await openClaude({ args: d.start.args!, cwd: d.start.cwd, tab: partyTitle(name) || name, task: D.wait(name) + (brief?.trim() ? "\n\n" + briefing(env, chat, brief, H).join("\n") : ""), room: session === undefined ? { label: partyTitle(name) || name } : { session }, patience }, deps);
      if (made === "none") { clearDesks(party(readState(env)).members, env, Date.now(), chat); throw new Error(D.noTab); }
      if ("late" in made) throw new Error(D.notUp(made.late));
      to = made.up;
      await cmdLark({ positional: ["party", "join", chat], flags: new Map<string, string | true>([["to", to], ["keep", true], [parsed.flags.has("all") ? "all" : "mention-only", true]]) }, lang, env);
      console.log(D.opened(name, to));
    }
    setDesk(chat, to, env, () => d.note);
    await W.reportPoller(L, env);
    return;
  }
  if (sub === "party") {
    await partyCommand(rest, parsed, lang, env, {
      moved: (chat) => (party(readState(env)).members.some((m) => m.chat === chat && m.former !== undefined) ? movedOn(readState(env), chat, whoAmI(env)) : undefined),
      dropHeld: (chat) => { if (receiverRunning()) dropDrafts(new Desk(), chat); },
      hold: async (m) => {
        if (!receiverRunning()) throw new Error(partyMessages(lang).partyHoldOff);
        const desk = new Desk(), got = await hold(desk, W.resolveOwner(undefined, L, env), m);
        return got === "go" ? { go: true } : { go: false, id: got.id };
      },
      stopped: (m) => tellStop(new Desk(), m.title, m.why),
      resolveOwner: (explicit) => W.resolveOwner(explicit, L, env),
      selfUser: async (run) => (await selfIds(run)).user,
      followed: (run, chat) => nameAfterChat(run, chat, flag("to"), env, "user", true),
      reportPoller: () => W.reportPoller(L, env),
      autostartPlan: () => larkAutostartPlan(env),
    });
    if (rest[0] === "leave") clearDesks(party(readState(env)).members, env, Date.now(), rest[1]);
    return;
  }

  switch (sub) {
    case "migrate": {
      if (rest.length) throw Error(L.usage);
      const plan = larkAutostartPlan(env);
      if (plan?.kind !== "file") throw Error(L.autostartUnsupported);
      const result = await migrate({
        env, read: () => W.readPoller(env), current: codeStamp, legacyContent,
        login: () => plan, start: (seconds) => W.ensureUnderLock(seconds, env),
      }, parsed.flags.has("dry-run"));
      console.log(JSON.stringify(result));
      return;
    }
    case "list": return W.listWatches(parsed.flags.has("json"), L, env);
    case "status": return W.status(parsed.flags.has("json"), L, env);
    case "autostart":
      if (rest.length !== 1) throw new Error(L.usage);
      return W.autostart(rest[0], L, env);
    case "stop": return W.stop(L, env);
    case "unwatch": {
      const id = rest[0];
      if (rest.length !== 1 || id === undefined) throw new Error(L.usage);
      const state = readState(env), chat = CHAT_ID_RE.test(id) ? id : state.watches.find((w) => w.id === id)?.chat;
      const whole = chat === undefined ? undefined : holder(state, chat), me = whole === undefined ? [] : whoAmI(env);
      // Outside a session it is the user, who may end anything.
      if (me.length > 0 && stopped(chat, () => me)) return;
      if (CHAT_ID_RE.test(id)) { const n = release(env, id); console.log(n > 0 ? H.released(id, n) : L.notWatched(id)); return; }
      if (whole?.id === id) { console.log(H.keep(whole.chat)); return; }
      return W.unwatch(id, L, env);
    }
    case "start": case "serve": {
      if (rest.length !== 0) throw new Error(L.usage);
      const interval = parseInterval(flag("interval"), L, LARK_DEFAULT_INTERVAL_S);
      if (sub === "serve") return W.serve(interval, parsed.flags.has("once"), env);
      const pid = await W.ensurePoller(interval, env);
      if (pid === null) throw new Error(L.pollerFailed(pollerLogPath(env)));
      console.log(L.pollerUp(pid));
      return;
    }
  }

  const bin = larkCliPath(env);
  if (bin === null) throw new Error(L.noCli);
  const run = larkCliRunner(bin, env);
  if (sub === "style") {
    // An own message in the wake state got there by being registered, which only an agent's send does.
    const state = readState(env);
    const known = new Set([...party(state).sent, ...state.handled, ...state.watches.map((w) => w.id)]);
    console.log(JSON.stringify(await styleCommand(rest, parsed.flags, lang, env, run, (await selfIds(run)).user, known), null, 1));
    return;
  }
  if (sub === "handoff") {
    const what = rest[0], to = flag("to"), from = flag("brief");
    if (rest.length !== 1 || what === undefined || !(CHAT_ID_RE.test(what) || USER_ID_RE.test(what)) || (to === undefined) !== parsed.flags.has("spawn")) throw new Error(H.usage);
    if (to !== undefined) W.resolveOwner(to, L, env); // a well-formed address
    let brief: string | undefined;
    try { brief = from === undefined ? undefined : readFileSync(from === "-" ? 0 : from, "utf8"); } catch { throw new Error(H.noBrief(from!)); }
    const outside = larkEnvironment(env);
    await handoff(what, to, brief, {
      env, run, T: H, handParty, self: (await selfIds(run)).user, me: whoAmI(env), live: () => liveAddresses(env),
      deliver: (owner, text, later) => W.runDm(owner, text, outside, later), spawn: async (title, task) => openSession(title, task, env), say: (line) => console.log(line),
    });
    await W.reportPoller(L, env);
    return;
  }
  const owner = W.resolveOwner(flag("to"), L, env);
  const ttl = parseTtl(flag("for"), L);
  const overlap=(chat:string)=>{
    const bound=party(readState(env)).members.find(m=>m.chat===chat);
    if(bound) console.error(partyMessages(lang).partyAssigned(bound.owner));
  };

  if (sub === "watch") {
    const id = rest[0];
    if (rest.length !== 1 || id === undefined) throw new Error(L.usage);
    if (!MESSAGE_ID_RE.test(id)) throw new Error(L.badMessageId(id));
    const as = parseAs(flag("as"), L);
    const result = parseLarkJson(await run(["im", "+messages-mget", "--as", as, "--message-ids", id, "--format", "json"]));
    if (!result.ok) throw new Error(L.lookupFailed(id, result.error.message || result.error.type));
    const message = ((result.data.messages as LarkMessage[] | undefined) ?? []).find((m) => m.message_id === id);
    if (message === undefined || typeof message.chat_id !== "string" || !CHAT_ID_RE.test(message.chat_id)) throw new Error(L.lookupFailed(id, "not found"));
    if (stopped(message.chat_id, () => [owner.toLowerCase(), ...(flag("to") === undefined ? whoAmI(env) : [])])) return;
    overlap(message.chat_id);
    await W.watch({ id, chat: message.chat_id, as, owner, ttlMs: ttl, chatWide: parsed.flags.has("wide"), once: parsed.flags.has("once"),
      thread: typeof message.thread_id === "string" && THREAD_ID_RE.test(message.thread_id) ? message.thread_id : null,
      position: Number.isFinite(Number(message.message_position)) ? Number(message.message_position) : null }, L, env);
    await nameAfterChat(run, message.chat_id, flag("to"), env, as);
    return;
  }

  // send / reply: pass the flags through to lark-cli, then register what it sent.
  if (rest.some((a) => a === "--format" || a === "--json" || a === "-q" || a === "--jq" || a.startsWith("--format=") || a.startsWith("--jq="))) throw new Error(L.ownFormat);
  const args = rest.includes("--as") ? [...rest] : ["--as", "user", ...rest];
  const asIndex = args.indexOf("--as");
  const as = parseAs(args[asIndex + 1], L);
  if (!args.includes("--dry-run")) {
    const now = readState(env), before = party(now).members.flatMap((m) => m.former ?? []);
    const at = await targetOf(now, args, run, Date.now(), before.length > 0 && whoAmI(env).some((x) => before.includes(x)));
    if (stopped(at.chat, () => { const me = whoAmI(env); return me.length > 0 ? me : [owner.toLowerCase()]; }, at.replyTo)) return;
  }
  const command = sub === "send" ? "+messages-send" : "+messages-reply";
  const result = await run(["im", command, ...args, "--format", "json"]);
  process.stdout.write(result.stdout);
  if (result.stderr !== "") process.stderr.write(result.stderr);
  const parsedResult = parseLarkJson(result);
  if (!parsedResult.ok || result.code !== 0) {
    process.exitCode = result.code === 0 || result.code === null ? 1 : result.code;
    console.error(L.sendFailed);
    return;
  }
  if (args.includes("--dry-run")) return;
  const id = String(parsedResult.data.message_id ?? "");
  const chat = String(parsedResult.data.chat_id ?? "");
  if (!MESSAGE_ID_RE.test(id) || !CHAT_ID_RE.test(chat)) { console.error(L.lookupFailed(id, "lark-cli returned no message_id/chat_id")); process.exitCode = 1; return; }
  // Chat-wide is opt-in: as the user, a direct chat is that person's whole conversation with them.
  const sentAs = parsedResult.identity === "bot" || parsedResult.identity === "user" ? parsedResult.identity : as;
  overlap(chat);
  await W.watch({ id, chat, as: sentAs, owner, ttlMs: ttl, chatWide: parsed.flags.has("wide"), once: parsed.flags.has("once") }, L, env);
  await nameAfterChat(run, chat, flag("to"), env, sentAs);
}

/** A new session beside this one: in Rex a tab of the same Rex session. Its rounds are not reported, it reports what matters itself. */
function openSession(title: string, task: string, env: NodeJS.ProcessEnv): { address: string } | { error: string } {
  const r = spawnSync("ocs", ["spawn", process.cwd(), "--no-report", "--json", "--title", title, "--", task], { env: toolPath(env), encoding: "utf8", timeout: 60_000 });
  try {
    const out = JSON.parse((r.stdout ?? "").trim().split("\n").at(-1) ?? "") as { address?: unknown; started?: unknown };
    if (typeof out.address === "string" && out.started !== false) return { address: out.address };
  } catch { /* said below */ }
  return { error: ((r.stderr ?? "").trim() || String(r.error?.message ?? "")).split("\n")[0]!.slice(0, 200) };
}

/** In Rex, the calling session takes the name of the chat it now follows. With --to another session follows it, so nothing changes here. */
async function nameAfterChat(run: LarkRun, chat: string, to: string | undefined, env: NodeJS.ProcessEnv, as: LarkIdentity = "user", group = false): Promise<void> {
  if (to !== undefined || !inRex(env)) return;
  // A tab that follows a group keeps its name when its agent writes to another chat.
  if (!group && Object.values(readTabs(env)).some((t) => t.block === env.REX_BLOCK)) return;
  const name = await chatName(run, as, chat, async () => (await selfIds(run))[as]).catch(() => null);
  if (name !== null) nameRexSession(partyTitle(name) || name, env);
}

/** `shikigami lark hook` (PostToolUse, stdin JSON) or `hook install|uninstall`. The hook itself never fails the tool call. */
function hook(rest: string[], L: ReturnType<typeof larkMessages>, env: NodeJS.ProcessEnv): void {
  if (rest.length === 0) {
    if (process.platform === "win32") return;
    try {
      const input = JSON.parse(readFileSync(0, "utf8")) as unknown;
      const sends = larkHookSends(input);
      if (sends !== null && sends.as === "user") recordSent(env, { ids: sends.ids });
      const watched = new Set(readState(env).watches.map((w) => w.id));
      const context = larkHookContext(input, watched, { reminder: L.reminder });
      if (context !== null) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: context } }));
    } catch { /* never break the host's tool call */ }
    return;
  }
  const action = rest[0];
  if (rest.length === 2 && rest[1] === "pi" && (action === "install" || action === "uninstall")) {
    console.log(piHook(action, env));
    return;
  }
  if (rest.length !== 1 || (action !== "install" && action !== "uninstall")) throw new Error(L.usage);
  const targets = larkHookTargets(env);
  if (targets.length === 0) { console.log(L.hookNoHost); return; }
  let failed = false;
  for (const target of targets) {
    const result = action === "install" ? installLarkHook(target.path, larkHookCommand()) : uninstallLarkHook(target.path);
    if (!result.ok) { failed = true; console.error(L.hookFailed(target.path, result.error)); continue; }
    if (!result.changed) { console.log(action === "install" ? L.hookPresent(target.path) : L.hookAbsent(target.path)); continue; }
    console.log(action === "install" ? L.hookInstalled(target.path) : L.hookRemoved(target.path));
    if (result.backup !== null) console.log(L.hookBackup(result.backup));
    if (action === "install" && target.host === "codex") console.log(L.codexTrust);
  }
  if (failed) process.exitCode = 1;
}


export function larkAutostartPlan(env: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform, home?: string): AutostartPlan | null {
  return home === undefined ? platformAutostartPlan("lark", env, platform) : platformAutostartPlan("lark", env, platform, home);
}



/** Start the Lark poller unless one is running; returns its pid (null = not confirmed). */
export function ensurePoller(interval: number, env: NodeJS.ProcessEnv, given?: PollerService | null): Promise<number | null> {
  return wakeCommands(larkWake("en")).ensurePoller(interval, env, given);
}

/** Our own sender ids from lark-cli auth status: the user's open_id and the app id. */
async function selfIds(run: LarkRun): Promise<Partial<Record<LarkIdentity, string>>> {
  const result = await run(["auth", "status"]);
  const ids: Partial<Record<LarkIdentity, string>> = {};
  try {
    const status = JSON.parse(result.stdout.slice(result.stdout.indexOf("{"))) as { appId?: string; identities?: { user?: { openId?: string } } };
    if (typeof status.appId === "string") ids.bot = status.appId;
    if (typeof status.identities?.user?.openId === "string") ids.user = status.identities.user.openId;
  } catch { /* unknown: nothing is excluded by id, watch ids still are */ }
  return ids;
}