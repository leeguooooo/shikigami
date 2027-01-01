import { afterAcknowledgment } from "../../conversation-brief.ts";
import { slopHits } from "../../chat-check.ts";
import { inlineText } from "./sent-log.ts";
import { investigation } from "./investigation.ts";
import {refresh} from "./refresh.ts";
import {oncall} from "./oncall-cli.ts";
import { Desk, receiverRunning } from "./oncall.ts";
import { asleep, dropDrafts, heldDrafts, hold, tellStop } from "./oncall-ask.ts";
import { clear, tell } from "./notify.ts";
import { exec } from "./oncall-jump.ts";
import { copy } from "./oncall-view.ts";
import { fresh, freshMessages, openClaude, type FreshDeps } from "./fresh.ts";
import { clearDesks, deskMessages, lay as layDesk, plan as planDesk, tellGrown } from "./desk.ts";
import { asks as atQuestion, tellDoor, trusted } from "./room.ts";
import { startOf } from "./reopen.ts";
import { cover } from "./cover.ts";
import { ownTerminal } from "./own-terminal.ts";
import { together } from "../reasons.ts";
import { shutIn, shutWhy } from "../shut.ts";
import { before as beforeSend, wishFor } from "../sides.ts";
import { pass, passMessages } from "../pass.ts";
// `shikigami lark …`: the shared wake commands (src/wake-cli.ts) for Lark, plus the Lark-only ones:
// agent party, the PostToolUse reminder hook (docs/lark.md).
import { ChatActivity, FEW } from "./activity.ts";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { piHook } from "./pi.ts";
import { migrate } from "./migrate.ts";
import { claudeContext, claudeMemory, turnOver } from "../../claude-context.ts";
import type { Locale } from "../../i18n.ts";
import { larkMessages } from "./i18n.ts";
import { claimWatch, holder, isAuthError, messageTime, moveSenders, moveWatches, noteReader, passedTo, pollerLogPath, readState, updateState, wakeFor, type PollDeps } from "../../wake.ts";
import {
  CHAT_ID_RE, LARK_CHAT, LARK_SENDER, MESSAGE_ID_RE, THREAD_ID_RE, larkCliPath, larkCliRunner,
  LARK_DEFAULT_INTERVAL_S, chatName, larkHookContext, larkHookSends, parseLarkJson, type LarkIdentity, type LarkMessage, type LarkRun,
} from "./chat.ts";
import { inRex, nameRexSession } from "../../rex.ts";
import { readTabs, refreshTabs, rexBlockOf } from "./tabs.ts";
import { recordSent } from "./sent-log.ts";
import { larkStyle, styleCommand } from "./style.ts";
import { installLarkHook, larkHookCommand, larkHookTargets, uninstallLarkHook } from "./hooks.ts";
import type { AutostartPlan } from "../../lan-autostart.ts";
import type { PollerService } from "../../poller-service.ts";
import {
  askOcs, spawnerOf, liveAddresses, cleanEnvironment, codeStamp, legacyContent, parseAs, parseInterval, parseTtl, platformAutostartPlan, stamp, toolPath, wakeCommands, whoAmI, type RoundContext, type WakeCli,
  workOf,
} from "../../wake-cli.ts";
// Agent party (./party/) hooks in at three points: the `party` subcommand, one pollParty per poller round, and status lines.
import { forgetAnswer, handParty, movedOn, moveGroup, setDesk, partyTitle, leaveParty, transferParty, LOOP_LIMIT, party, pollParty, sendCount, sendLimit, setLimit, waitingIn, hourlyOf, looping, skipsAck, wakesUs, wantsAnswer, type PartyPollDeps } from "./party/party.ts";
import { followRule, followRules, setFollowRule } from "./party/follow.ts";
import { autostarts, groupUsers, memberLine, partyCommand, partyNoteText, type PartyCore } from "./party/cli.ts";
import { keepTopic, listTopics, openTopic, pollHanded, reportTopic, topicFor, topicForUser, topicRefused, topicTexts, type TopicDeps } from "./party/topics.ts";
import { topicOn, topicsOn } from "../../things.ts";
import { asks, TROUBLE } from "../urgent.ts";
import { handed, lookAtHolders, moveHolder, passOn } from "./absent-holder.ts";
import { answersDirect, control, covered, held, probe } from "./routing.ts";
import { LATE_MS, lateRound, lateUnseen } from "../../late.ts";
import { decidesHere } from "./oncall-delegate.ts";
import type { Message } from "../types.ts";
import { mayHave, sortLark } from "./sorting.ts";
import { recipientLines } from "../who.ts";
import { voiceIn } from "../../chat-voice.ts";
import { absentAll, atWork, awayAll, behindAll, nearOf, projectAliases, whoLines } from "./know.ts";
import { pronounLine } from "./pronoun.ts";
import { strands, strandText } from "./left.ts";
import { awayLines, leaveText, wroteLately } from "./away.ts";
import { slips, slipText } from "./names.ts";
import { offerInbound } from "./inbound.ts";
import { orphaned, tellHolds, tellOrphans } from "./orphans.ts";
import { recall, recallMessages } from "./recall.ts";
import { lastWord, unpause } from "./unpause.ts";
import { History } from "../../sessions/history.ts";
import { lastTyped, pickTopic, withDoing, withReaders, type Room } from "./topic.ts";
import { readSent } from "./sent-log.ts";
import { noMark, wentBare } from "../../mark.ts";
import { chatMark, larkArgs, recipientOf, unmark } from "./mark.ts";
import { larkChildEnv, larkCliDirect, larkTime } from "./chat.ts";
import { larkLogin } from "./scopes.ts";
import { spawnSync } from "node:child_process";
import { taskSession } from "../../sessions/task.ts";
import { meetHits, misfits, misfitText } from "./meet.ts";
import { mayBeLong, tooLong, usualTexts } from "../length.ts";
import { recentTexts } from "./party/check.ts";
import { briefing, flagOf, handoff, handoffMessages, refused, release, targetOf, USER_ID_RE } from "./handoff.ts";
import { commandHelp, noFlag } from "./help.ts";
import { partyMessages } from "./party/i18n.ts";
import { requestHits } from "./request.ts";

/** Kept: it reads of each transcript only what is new. */
let past: History | undefined;

export { codeStamp, legacyContent };
/** Two misses in a row hand a group to on call; a health record counts for 90 s (routing.ts). */
const HEALTH_MS = 20_000;
/** How often the desks are measured. */
const SIZES_MS = 60_000;
/** A direct chat this long, beside so many other chats, is worth a session of its own. */
const LONG_TALK = 5, MANY_CHATS = 2;

export const LARK_SPEC = { value: ["from", "allow-peer","external", "to", "for", "as", "interval", "with", "reply-to", "limit", "days", "from-app", "need", "checked", "fix", "brief", "note", "project", "mode", "words", "urgent", "title", "drop"], bool: ["now", "spawn", "direct", "takeover", "dry-run", "json", "wide", "once", "topic", "as-is", "ask", "check", "long", "keep", "mention-only", "all", "bots", "anyway", "tasks", "calendar"], minPos: 1, maxPos: null } as const;

export function larkEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return cleanEnvironment(env, LARK_SENDER);
}

/** The flags of each command but `party` and `oncall`, which check their own. */
export const LARK_FLAGS: Record<string, readonly string[]> = {
  cover: ["for", "reply-to", "external"], send: ["to", "for", "wide", "once", "check", "need", "anyway", "urgent"], reply: ["to", "for", "once", "check", "need", "anyway", "urgent"], watch: ["from", "to", "for", "as", "wide", "once"], unwatch: [], list: ["json"], pass: ["to", "note"], recall: [], handoff: ["to", "spawn", "brief"], topic: ["to", "spawn", "title", "brief", "drop", "need", "checked", "long", "anyway", "json"], desk: ["project", "mode", "all", "brief", "dry-run"],
  login: ["tasks", "calendar"], migrate: ["json", "dry-run"], start: ["interval"], serve: ["interval", "once"], status: ["json"], stop: [], hook: [], autostart: [], style: ["days", "limit", "direct"],
  party: [],
};

export interface Parsed { positional: string[]; flags: Map<string, string | true> }

/** What a wake says about who wrote; in a direct chat also whether they decide for the user there. */
function about(env: NodeJS.ProcessEnv, m: Message, told: readonly string[], lang: Locale, direct?: string): { lines: string[]; tells: string[] } {
  const id = m.sender?.id && m.sender.sender_type !== "app" ? m.sender.id : undefined, who = whoLines(env, id ? [id] : [], told, lang, Date.now(), voiceIn({ ...(direct ?? m.chat_id ? { chat: direct ?? m.chat_id } : {}), ...(id ? { person: id } : {}) }, env) !== ""), here = id && (direct ?? m.chat_id) ? decidesHere(env, id, (direct ?? m.chat_id)!, told, lang, direct !== undefined) : { lines: [], tells: [] }, away = awayLines(env, "lark", m.content ?? "", id ? [id] : [], told, lang), called = pronounLine(env, "lark", m.content ?? "", id && !direct ? [id] : [], told, lang);
  return { lines: [...who.lines, ...away.lines, ...called.lines, ...here.lines], tells: [...who.tells, ...away.tells, ...called.tells, ...here.tells] };
}

/** Wakes the session that sent what a message in a group answers, though another session follows the group. */
export function senderWaker(c: Pick<RoundContext, "env" | "run" | "log" | "deliver" | "ids" | "text"> & { now: () => number }, lang: Locale): NonNullable<PartyPollDeps["toSender"]> {
  return (m, claim, inThread, counts, history) => {
    const s = readState(c.env), follows = party(s).members.find((x) => x.chat === claim.chat)?.owner ?? "";
    return wakeFor({ historyFor: () => history, env: c.env, run: c.run, now: c.now, log: c.log, deliver: c.deliver, selfIds: c.ids, context: (owner) => claudeMemory(owner, c.env), about: (x, told) => about(c.env, x, told, lang),
      // With the checks, the label and the count of the group.
      platform: { ...LARK_CHAT, replyCommand: (x) => "shikigami lark party send " + claim.chat + " --reply-to " + String(x.message_id) + " -- '…'" },
      text: { ...c.text, onlyLark: larkMessages(lang).viaGroup(follows) } }, counts, m, claimWatch(s, claim, "user"), inThread);
  };
}

/** Without knowing who the user is their own reactions cannot be told apart; a paused chat waits. */
export const allowReaction: NonNullable<PollDeps["allowReaction"]> = (state, watch, ids) => {
  const me = [ids.user].flat()[0];
  return !!me && !held(state, watch.chat, me);
};

/** The sessions that run and where each works; null when that cannot be seen. */
async function roomsNow(env: NodeJS.ProcessEnv, need: string): Promise<{ live: ReadonlyMap<string, string>; rooms: Room[] } | null> {
  const places = new Map<string, string>(), live = await liveAddresses(env, places, undefined, { need: [need], sure: true });
  if (live === null) return null;
  const rooms = new Map<string, Room>();
  for (const [address, owner] of live) { const cwd = places.get(address); if (cwd !== undefined && owner !== "") rooms.set(owner, { owner, cwd }); }
  return { live, rooms: [...rooms.values()] };
}

/** Lark's part of the shared wake commands: lark-cli, agent party rounds and status lines. */
export function larkWake(lang: Locale): WakeCli {
  const P = partyMessages(lang);
  let measured = 0;
  const seen = new ChatActivity();
  // Looks are ten minutes apart; every chat is still read four times a day.
  const lateList = new ChatActivity({ gap: 3 * LATE_MS, sure: 6 * 3_600_000, rest: true }), lateClock = { at: 0 };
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
    allowReaction,
    allowWatch: (state,w,msg,ids)=>{
      // A topic that is with a session wakes only that one (party/topics.ts).
      if(msg.thread_message_position&&topicOn(state,w.chat,{thread:msg.thread_id??w.thread,ids:[w.id]}))return false;
      if(!msg.thread_message_position&&party(state).members.some(x=>x.chat===w.chat)){const t=topicOn(state,w.chat,{ids:[msg.reply_to]});if(t&&t.owner!==w.owner)return false;} // the group's round finds whose it is
      const me=[ids.user].flat()[0];
      if(!me)return true;
      const p=party(state),m=p.members.find(x=>x.chat===w.chat);
      if(held(state,w.chat,me)||skipsAck(state,w.chat,msg))return false;
      // Party wins only on matching messages. Keep thread-only watches.
      return !m||!!msg.thread_message_position||!wakesUs(msg,m,me,new Set(p.mine),[ids.bot].flat()[0]);
    },
    grouped: (state, chat, msg, ids) => {
      const me = [ids.user].flat()[0], p = party(state), m = p.members.find((x) => x.chat === chat);
      return me !== undefined && m !== undefined && wakesUs(msg, m, me, new Set([...p.mine, ...Object.keys(state.senders ?? {})]), [ids.bot].flat()[0]) !== null;
    },
    roster: (env, need) => liveAddresses(env, undefined, undefined, { need, sure: true }),
    spawner: spawnerOf,
    oncall: async () => { const { oncallAnswers } = await import("../host.ts"); return (state, chat, m) => oncallAnswers("lark", state, chat, m); },
    topic: async (env, m, typed, follower, chat) => {
      if (unmark(typed.content ?? "") !== (typed.content ?? "") || readSent(env).has(String(typed.message_id), typed.content ?? "", larkTime(typed.create_time))) return null; // an agent sent it, without a record of which
      const open = await roomsNow(env, follower);
      if (open === null) return null;
      const at = lastTyped(env), wrote = Object.fromEntries(Object.values(readState(env).senders ?? {}).filter((s) => s.chat === chat && s.got !== true).map((s) => [s.owner.toLowerCase(), s.at]));
      const own = open.live.get(follower.toLowerCase()) ?? follower, last = (owner: string) => at.get(owner.toLowerCase()) ?? 0, list = mayHave(open.rooms, atWork(env, "lark", m.sender?.id), own, wrote);
      return withDoing(withReaders(pickTopic([m.content ?? "", typed.content ?? ""], own, list, last, projectAliases(env)), messageTime(typed) ?? Date.now(), own, list, readState(env).readers?.[chat] ?? {}, last, Date.now()), (owner) => { const d = (past ??= new History()).doing(owner); return d === undefined || d.stale ? undefined : d.text || d.title; });
    },
    sort: async (env, x) => {
      let at: Map<string, number> | undefined;
      return sortLark(env, x, { rooms: async () => (await roomsNow(env, x.follower))?.rooms ?? null, typed: (o) => (at ??= lastTyped(env)).get(o.toLowerCase()) ?? 0, also: () => projectAliases(env), work: atWork(env, "lark", x.from), history: () => (past ??= new History()), now: Date.now(), locale: lang });
    },
    about: (env, m, told, w) => about(env, m, told, lang, w.p2p === true ? w.chat : undefined),
    // In a direct chat nothing waits. In a group the answer somebody waits for, a question or trouble goes out at once; the rest can wait until a busy session's turn is over.
    patient: (m, w) => { const said = m.content ?? ""; return w.p2p !== true && (w.sole !== undefined || (w.answered !== undefined && w.once !== true)) && !asks(said) && !TROUBLE.test(said); },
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
      const rounds: PartyPollDeps = {
        env: c.env, run: c.run, full: c.full, activity: activity(c.env), now: Date.now, log: c.log, selfUser: [c.ids.user].flat()[0], selfBot: [c.ids.bot].flat()[0],
        text: partyNoteText(lang), settleMs: 8_000, digestMs: 3 * 60_000,
        ended: (_chat, title) => tellStop(new Desk(), title, "idle"),
        context: (owner) => claudeMemory(owner, c.env),
        roster: (need) => liveAddresses(c.env, undefined, undefined, { need, sure: true }),
        toSender: senderWaker({ ...c, now: Date.now }, lang),
        turnOver: (owner, id) => turnOver(owner, id, c.env),
        deliver: c.deliver,
        onError: async (error) => {
          if (!isAuthError(error)) return;
          await c.authFailed(party(readState(c.env)).members.map((m) => m.owner), error);
        },
      };
      const report = await pollParty(rounds);
      await pollHanded({ ...rounds, nobody: async (t, n) => {
        const desk = new Desk(), notice = "topic:" + t.id;
        if (n === 0) clear(desk, notice); else await tell(desk, topicForUser(lang).nobody(t.title, n), { tier: "fault", title: t.topic.group ?? t.title, id: notice, group: t.topic.group, open: { page: "chats" } });
      } }, report);
      const late = await lateRound({ env: c.env, run: c.run, now: Date.now, log: c.log, text: c.text, selfIds: c.ids, deliver: c.deliver, list: lateList, clock: lateClock, context: (owner) => claudeMemory(owner, c.env), about: (x, told, w) => about(c.env, x, told, lang, w.chat), // it only reads direct chats
        allowWatch: (s, w, m) => !skipsAck(s, w.chat, m), roster: (need) => liveAddresses(c.env, undefined, undefined, { need, sure: true }),
        spawner: (owner) => spawnerOf(c.env, owner),
        free: (s, chat) => me !== undefined && answersDirect(s, chat, me) === undefined && !held(s, chat, me) });
      await tellOrphans(c.env, lang, Date.now(), { tell: (text, about) => tell(new Desk(), text, about), clear: (id) => clear(new Desk(), id), title: (chat) => chatName(c.run, "user", chat, async () => me), log: c.log });
      await tellHolds(c.env, lang, Date.now(), { offer: () => offerInbound(new Desk()), tell: (text, about) => tell(new Desk(), text, about), clear: (id) => clear(new Desk(), id), log: c.log });
      const state = readState(c.env);
      const groups = party(state).members, solo = handed(state).filter((w) => !groups.some((m) => m.chat === w.chat));
      // A session that has only a topic is known by that.
      const topics = topicsOn(state).filter((t) => ![...groups, ...solo].some((x) => x.owner === t.owner));
      need.push(...topics.map((t) => t.owner));
      await refreshTabs(c.env, [...groups.map((m) => ({ ...m, paused: me !== undefined && held(state, m.chat, me) })), ...solo.map((w) => ({ chat: w.chat, owner: w.owner, ...(w.sole.name !== undefined ? { title: w.sole.name } : {}) })), ...topics.map((t) => ({ chat: t.chat, owner: t.owner, title: t.title }))], report.unread, {
        roster: async () => { const pids = new Map<string, number>(); return (await liveAddresses(c.env, undefined, pids, { need })) === null ? null : pids; },
        title: (chat) => chatName(c.run, "user", chat, async () => me),
        transfer: (chat, owner, to) => { const own = party(readState(c.env)).members.find((m) => m.chat === chat)?.desk, group = transferParty(chat, owner, to, c.env); if (group && own !== undefined) setDesk(chat, to, c.env, () => own); const done = [moveHolder(c.env, chat, owner, to), group, topicsOn(readState(c.env)).some((t) => t.owner === owner)].includes(true); if (done) updateState(c.env, (s) => { moveSenders(s, undefined, owner, to); }); if (done) c.log("party: " + owner + " continues as " + to + " in " + chat); return done; },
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
      return { errors: report.errors, active: report.members > 0 || late.active || topicsOn(readState(c.env)).length > 0, delivered: report.delivered + report.settling + late.delivered };
    },
    status: () => {
      const state = readState(), p = party(state), H = handoffMessages(lang), me = control(state)?.owner;
      const gone = handed(state).filter((w) => w.sole.gone !== undefined).map((w) => ({ chat: w.chat, name: w.sole.name ?? w.chat, owner: w.owner, since: w.sole.gone!, from: w.sole.from,
        unseen: (w.sole.waiting ?? []).filter((x) => x.to === undefined && x.done !== true).length, oncall: me !== undefined && w.sole.taken !== undefined && answersDirect(state, w.chat, me) !== undefined }));
      const late = lateUnseen(state, Date.now());
      return {
        owners: p.members.map((m) => m.owner),
        json: { members: p.members, sends: p.sends, limit: LOOP_LIMIT, handoffsGone: gone, lateUnseen: late, unseen: orphaned(state), topics: topicsOn(state).map((t) => ({ chat: t.chat, title: t.title, owner: t.owner, root: t.topic.root, gone: t.topic.gone ?? null, unseen: t.topic.told !== undefined })) },
        follows: p.members.map((m) => ({ chat: m.chat, owner: m.owner, line: memberLine(m, sendCount(p, m), P, 0, looping(p, m.chat), state), ...(waitingIn(state, m.chat) ? { waits: true } : {}), stuck: m.trusted === undefined && (looping(p, m.chat) || sendCount(p, m) >= sendLimit(m)) })),
        followed: larkMessages(lang).statusGroups,
        lines: [...gone.map((g) => H.statusGone(g.name, g.chat, g.owner, g.unseen, g.oncall)), ...late.map((x) => H.statusLate(x.owner, x.chat, x.id)), ...orphaned(state).map((x) => larkMessages(lang).statusUnseen(x.owner, x.chat, x.ids.length, x.name)), ...topicsOn(state).filter((t) => t.topic.gone !== undefined).map((t) => { const T = topicTexts(lang); return "shikigami lark: " + T.row(t.title, t.topic.root, t.chat, t.owner, T.closed); })],
        needsAutostart: p.members.some((m) => m.keep === true) || topicsOn(state).length > 0,
      };
    },
  };
}

export function larkHelp(words: string[], lang: Locale): string {
  const L = larkMessages(lang).usage;
  if (words[0] === "oncall") return L.slice(0, L.indexOf("shikigami lark")) + L.split("\n").find((l) => l.includes("shikigami oncall "))!.trim() + "\n\n" + copy[lang].help;
  return words[0] === "desk" ? deskMessages(lang).usage : words[0] === "party" ? partyMessages(lang).partyHelp : commandHelp(words[0], lang) ?? L;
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
    leave: (chat, owner) => party(readState(env)).members.some((m) => m.chat === chat) ? party(readState(env)).members.some((m) => m.chat === chat && m.owner === owner) && leaveParty(chat, env) !== null && (clearDesks(party(readState(env)).members, env, Date.now(), chat), true)
      // Nobody follows it: a session wrote there and waits. It stops waiting.
      : updateState(env, (s) => { const n = s.watches.length; s.watches = s.watches.filter((w) => w.chat !== chat); return s.watches.length < n; }),
    transfer: (chat, owner, to) => transferParty(chat, owner, to, env),
    cursor: (chat) => party(readState(env)).cursors[chat],
    wants: (chat, m, me, direct) => wantsAnswer(readState(env), chat, m, me, direct),
    hourly: (chat) => hourlyOf(readState(env), chat),
    allow: (chat, limit) => { setLimit(chat, limit, env); },
    followed: (chat, lang, state) => followRules(state ?? readState(env), chat, lang, env),
    rule: (rule, chat, state) => followRule(state ?? readState(env), rule, chat),
    setRule: (rule, chat, to) => setFollowRule(rule, chat, to, env),
  }, (explicit) => W.resolveOwner(explicit, L, env));
  const flag = (name: string) => { const v = parsed.flags.get(name); return typeof v === "string" ? v : undefined; };
  const allowed: Record<string, readonly string[]> = LARK_FLAGS;
  if (sub === undefined || allowed[sub] === undefined) throw new Error(L.usage);
  // `party` checks its own (PARTY_FLAGS): a second list here once refused --checked, which the check of a draft asks for.
  /** How this command is written, without the others. */
  const use = commandHelp(sub, lang) ?? L.usage;
  if (sub !== "party") for (const key of parsed.flags.keys()) if (!allowed[sub]!.includes(key)) throw new Error(noFlag(sub, key, lang) + "\n" + use);
  if ((sub === "send" || sub === "reply") && (parsed.flags.has("check") || rest.includes("--check"))) {
    const text = inlineText(rest);
    if (!text) throw new Error("Use --check -- --text <draft> or --markdown <draft>");
    const notes: string[] = [];
    const hits = slopHits(text, env, [], {notes, adviceOnly: true});
    const person = flagOf(rest, "--user-id"), chat = flagOf(rest, "--chat-id"), about = person || chat ? recipientLines(env, LARK_CHAT, { ...(person ? { person } : {}), ...(chat ? { chat } : {}) }, whoAmI(env), lang) : [];
    console.log(JSON.stringify({sent: false, checked: hits !== null, notes, ...(about.length > 0 ? { recipient: about } : {})}));
    return;
  }
  if (sub === "cover" && rest.length === 1) {
    const why = shutIn(env, "lark", { person: rest[0]! }, lang);
    if (why !== undefined) throw new Error("shikigami lark: " + why);
    return cover(rest[0]!, flag("for"), flag("reply-to"), flag("external"));
  }
  if (sub === "hook") return hook(rest, L, env);
  if (sub === "login") {
    if (rest.length !== 0) throw new Error(use);
    const bin = larkCliPath(env), calendar = parsed.flags.has("calendar"), tasks = parsed.flags.has("tasks");
    if (bin === null) throw new Error(L.noCli);
    // With a flag only that is asked for: Lark keeps what was granted before.
    const login = larkLogin(...(calendar ? ["calendar", "calendar-write"] as const : []), ...(tasks ? ["tasks"] as const : []), ...(calendar || tasks ? [] : ["login"] as const));
    process.exitCode = spawnSync(larkCliDirect(bin, login, env), login, { env: larkChildEnv(bin, env), stdio: "inherit" }).status ?? 1;
    return;
  }
  if (process.platform === "win32" && sub==="migrate") {
    if(rest.length)throw Error(use);
    // Pre-split Windows builds had no OCS Lark login service. Both CLIs
    // use OCS_HOME/lark directly. Never rewrite cursors or adopt foreign PIDs.
    const state=readState(env);
    console.log(JSON.stringify({status:"shared-state",watches:state.watches.length,groups:party(state).members.length}));
    return;
  }
  const H = handoffMessages(lang);
  /** Stops a command of a session that may not answer this message, or (`take`) not take this chat. */
  const stopped = (chat: string | undefined, me: () => string[], replyTo?: string, take = false): boolean => {
    const state = readState(env), mine = passedTo(state, replyTo);
    if (mine !== undefined && me().includes(mine.owner.toLowerCase())) return false; // passed to it, whoever has the chat
    if (chat !== undefined && party(state).members.some((m) => m.chat === chat && m.former !== undefined)) {
      const now = movedOn(state, chat, me());
      if (now !== undefined) { console.error(partyMessages(lang).partyMoved(now)); process.exitCode = 4; return true; }
    }
    if (chat === undefined || (take ? holder(state, chat) === undefined : true) && replyTo === undefined) return false;
    const why = refused(state, chat, me(), H, replyTo, take);
    if (why === undefined) return false;
    console.error(why);
    process.exitCode = 4;
    return true;
  };
  /** Stops a command that goes into a chat which the user switched off. No option gets by that. */
  const barred = (to: { chat?: string; person?: string }): boolean => {
    const why = shutIn(env, "lark", to, lang);
    if (why === undefined) return false;
    console.error("shikigami lark: " + why);
    process.exitCode = 4;
    return true;
  };
  if ((sub === "party" && CHAT_ID_RE.test(rest[1] ?? "") && (["join", "react", "fresh"].includes(rest[0]!) || (rest[0] === "send" && !parsed.flags.has("check")) || (rest[0] === "resume" && !ownTerminal(() => W.resolveOwner(undefined, L, env))))) || (sub === "desk" && rest[0] === "open")) { if (barred({ chat: rest[1] })) return; }
  /** Whether a message is in a topic that is with a session: its own (true), another one's, which is then said (false), or none. */
  const topicSays = async (chat: string | undefined, id: string | undefined): Promise<boolean | undefined> => {
    const bin = larkCliPath(env), state = readState(env), me = whoAmI(env);
    if (id === undefined || bin === null || topicsOn(state, chat).length === 0) return undefined;
    // Passed to it by hand, whoever has the topic.
    if (me.includes(passedTo(state, id)?.owner.toLowerCase() ?? "")) return undefined;
    const t = await topicFor(larkCliRunner(bin, env), state, chat, id), why = t && topicRefused(t, me, lang);
    if (why === undefined) return t === undefined ? undefined : true;
    console.error(why);
    process.exitCode = 4;
    return false;
  };
  const writes = sub === "party" && ((rest[0] === "send" && !parsed.flags.has("check")) || rest[0] === "react"), inOwn = writes ? await topicSays(rest[1], rest[0] === "react" ? rest[2] : flag("reply-to")) : undefined;
  if (inOwn === false) return;
  if (writes && inOwn !== true && stopped(rest[1], () => whoAmI(env), rest[0] === "react" ? rest[2] : flag("reply-to"))) return;
  if (sub === "party" && rest[0] === "join" && stopped(rest[1], () => { const to = flag("to"); return to === undefined ? whoAmI(env) : [to.toLowerCase()]; }, undefined, true)) return;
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
      deliver: (owner, text, later) => W.runDm(owner, text, outside, later), tell: (text) => tell(new Desk(), text, { tier: "fault", title: member?.title ?? chat, open: { page: "chats" } }), say: (line) => console.log(line),
      waits: async (block) => { if (await atQuestion(block, exec)) await tellDoor(new Desk(), lang, "door:" + block, member?.title ?? chat, block); },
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
    const deps = freshDeps(chat), unsure = [d.start.cwd, d.note.project].filter((x) => !trusted(x, env.HOME || homedir())), patience = unsure.length > 0 ? 5 * 60_000 : undefined, brief = briefOf();
    if (unsure.length > 0) console.error(D.trust(unsure.join(lang === "zh" ? "、" : ", ")));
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
  const core: PartyCore = {
      moved: (chat, replyTo) => (inOwn !== true && passedTo(readState(env), replyTo) === undefined && party(readState(env)).members.some((m) => m.chat === chat && m.former !== undefined) ? movedOn(readState(env), chat, whoAmI(env)) : undefined),
      dropHeld: (chat) => { if (receiverRunning()) dropDrafts(new Desk(), chat); },
      hold: async (m) => {
        if (!receiverRunning()) throw new Error(partyMessages(lang).partyHoldOff);
        const desk = new Desk(), got = await hold(desk, W.resolveOwner(undefined, L, env), m);
        return got === "go" ? { go: true } : { go: false, id: got.id };
      },
      stopped: (m) => tellStop(new Desk(), m.title, m.why),
      read: (chat) => { const own = whoAmI(env)[0]; if (own !== undefined) updateState(env, (s) => noteReader(s, chat, own, Date.now())); },
      unpause: async (chat) => {
        const me = whoAmI(env), desk = new Desk();
        desk.activeService = receiverRunning(); // it routes group messages by what is published
        // Without a session it has to be the user's own terminal.
        if (me.length === 0 && (!process.stdin.isTTY || !process.stdout.isTTY || env.CLAUDECODE !== undefined)) return false;
        const typed = me.length === 0 ? undefined : lastWord(await askOcs(env, ["peek", me[0]!, "--last-human", "--json"]));
        return unpause(desk, chat, lang, me.length === 0 ? {} : { session: me[0]!, typed }, (text, about) => tell(desk, text, about));
      },
      resolveOwner: (explicit) => W.resolveOwner(explicit, L, env),
      selfUser: async (run) => (await selfIds(run)).user,
      followed: (run, chat) => nameAfterChat(run, chat, flag("to"), env, "user", true),
      reportPoller: () => W.reportPoller(L, env),
      autostartPlan: () => larkAutostartPlan(env),
  };
  if (sub === "party") {
    await partyCommand(rest, parsed, lang, env, core);
    if (rest[0] === "leave") clearDesks(party(readState(env)).members, env, Date.now(), rest[1]);
    return;
  }

  switch (sub) {
    case "migrate": {
      if (rest.length) throw Error(use);
      const plan = larkAutostartPlan(env);
      if (plan?.kind !== "file") throw Error(L.autostartUnsupported);
      const result = await migrate({
        env, read: () => W.readPoller(env), current: codeStamp, legacyContent,
        login: () => plan, start: (seconds) => W.ensureUnderLock(seconds, env),
      }, parsed.flags.has("dry-run"));
      console.log(JSON.stringify(result));
      return;
    }
    case "list":
      if (rest.length > 1) throw new Error(use);
      return W.listWatches(parsed.flags.has("json"), L, env, rest[0]);
    case "status":
      if (rest.length > 0) throw new Error(use);
      return W.status(parsed.flags.has("json"), L, env);
    case "autostart":
      if (rest.length !== 1) throw new Error(use);
      return W.autostart(rest[0], L, env);
    case "stop": return W.stop(L, env);
    case "unwatch": {
      const id = rest[0];
      if (rest.length !== 1 || id === undefined) throw new Error(use);
      const state = readState(env), chat = CHAT_ID_RE.test(id) ? id : state.watches.find((w) => w.id === id)?.chat;
      const whole = chat === undefined ? undefined : holder(state, chat), me = whole === undefined ? [] : whoAmI(env);
      // Outside a session it is the user, who may end anything.
      // Another session ends what is its own, and nothing else.
      if (me.length > 0 && !(state.watches.find((w) => w.id === id) !== undefined && me.includes((state.senders?.[id]?.owner ?? state.watches.find((w) => w.id === id)!.owner).toLowerCase())) && stopped(chat, () => me, undefined, true)) return;
      if (CHAT_ID_RE.test(id)) { const own = whoAmI(env), n = release(env, id, undefined, own.length > 0 ? own : undefined); console.log(n > 0 ? H.released(id, n) : L.notWatched(id)); return; }
      if (whole?.id === id) { console.log(H.keep(whole.chat)); return; }
      return W.unwatch(id, L, env);
    }
    case "start": case "serve": {
      if (rest.length !== 0) throw new Error(use);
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
    const me = (await selfIds(run)).user;
    console.log(JSON.stringify(await styleCommand(rest, parsed.flags, lang, env, me === undefined ? undefined : larkStyle(run, me), known), null, 1));
    return;
  }
  if (sub === "handoff") {
    const what = rest[0], to = flag("to"), from = flag("brief");
    if (rest.length !== 1 || what === undefined || !(CHAT_ID_RE.test(what) || USER_ID_RE.test(what)) || (to === undefined) !== parsed.flags.has("spawn")) throw new Error(use);
    if (to !== undefined) W.resolveOwner(to, L, env); // a well-formed address
    let brief: string | undefined;
    try { brief = from === undefined ? undefined : readFileSync(from === "-" ? 0 : from, "utf8"); } catch { throw new Error(H.noBrief(from!)); }
    const outside = larkEnvironment(env);
    await handoff(what, to, brief, {
      env, run, T: H, handParty, wish: (chat) => wishFor("lark", chat, lang), shut: (chat, person) => shutIn(env, "lark", { chat, person }, lang), self: (await selfIds(run)).user, me: whoAmI(env), live: () => liveAddresses(env),
      deliver: (owner, text, later) => W.runDm(owner, text, outside, later), spawn: (title, task) => taskSession(title, task, process.cwd(), toolPath(env)), say: (line) => console.log(line),
    });
    await W.reportPoller(L, env);
    return;
  }
  if (sub === "topic") {
    const [word, id, ...words] = rest, outside = larkEnvironment(env), given = [...parsed.flags.keys()], me = whoAmI(env);
    const deps: TopicDeps = { env, run, lang, T: H, me, live: () => liveAddresses(env), deliver: (owner, text, later) => (me.length > 0 ? W.runDm(owner, text, toolPath(env), later, undefined, true) : W.runDm(owner, text, outside, later)), spawn: (title, task) => taskSession(title, task, process.cwd(), toolPath(env)), say: (x) => console.log(x),
      tell: (text, title) => tell(new Desk(), text, { tier: "fault", title, open: { page: "chats" } }),
      tenant: async (chat) => { const self = (await selfIds(run)).user; return (await groupUsers(run, chat, { ...L, ...partyMessages(lang) })).find((u) => u.id === self)?.tenant ?? null; },
      post: async () => undefined };
    if (word === "list" && words.length === 0 && given.every((k) => k === "json") && (id === undefined || CHAT_ID_RE.test(id) || MESSAGE_ID_RE.test(id))) return listTopics(id, given.length > 0, deps);
    if (word === "done" || word === "stuck" || word === "ask" || word === "note") {
      const text = words.join(" ").trim();
      if (id === undefined || !MESSAGE_ID_RE.test(id) || given.length > 0 || (text === "" && word !== "done")) throw new Error(use);
      return reportTopic(word, id, text, deps);
    }
    if (word === "keep") {
      const text = words.join(" ").trim(), drop = flag("drop");
      if (id === undefined || !MESSAGE_ID_RE.test(id) || given.some((k) => k !== "drop") || (drop === undefined) === (text === "")) throw new Error(use);
      return keepTopic(id, text, drop, deps);
    }
    const to = flag("to"), root = MESSAGE_ID_RE.test(words[0] ?? "") ? words.shift() : undefined, text = words.join(" ").trim();
    if (word !== "open" || id === undefined || !CHAT_ID_RE.test(id) || (to === undefined) !== parsed.flags.has("spawn") || parsed.flags.has("json") || parsed.flags.has("drop") || (root === undefined) === (text === "")) throw new Error(use);
    if (to !== undefined) W.resolveOwner(to, L, env); // a well-formed address
    if (barred({ chat: id })) return;
    let posted: string | undefined;
    const brief = briefOf(), title = flag("title");
    const flags = new Map([...parsed.flags].filter(([k]) => ["need", "checked", "long", "anyway"].includes(k)));
    const made = await openTopic({ chat: id, ...(root !== undefined ? { id: root } : {}), ...(to !== undefined ? { to } : {}), ...(title !== undefined ? { title } : {}), ...(brief !== undefined ? { brief } : {}), text }, { ...deps,
      post: async () => { await partyCommand(["send", id, text], { positional: ["party", "send", id, text], flags }, lang, env, { ...core, opens: (x) => { posted = x; } }); return posted; } });
    if (made === undefined) return; // why it did not go out has been said
    autostarts(L, env, core);
    await W.reportPoller(L, env);
    return;
  }
  if (sub === "pass") {
    const P = passMessages(lang), id = rest[0], to = flag("to");
    if (rest.length !== 1 || id === undefined || to === undefined) throw new Error(use);
    if (!MESSAGE_ID_RE.test(id)) throw new Error(L.badMessageId(id));
    W.resolveOwner(to, L, env); // a well-formed address
    const outside = larkEnvironment(env), me = whoAmI(env);
    await pass(id, to, flag("note"), { env, run, P: LARK_CHAT, T: P, me, self: [(await selfIds(run)).user ?? []].flat(), read: (chat) => "shikigami lark party read " + chat + " --limit 50", live: () => liveAddresses(env), deliver: (owner, text) => W.runDm(owner, text, outside),
      follows: (state, chat) => party(state).members.find((m) => m.chat === chat)?.owner, forget: forgetAnswer,
      stopped: (chat, m) => barred({ chat }) || (me.length > 0 && stopped(chat, () => me, m, true)), say: (line) => console.log(line) }); // outside a session it is the user, who may give it to anybody
    return;
  }
  if (sub === "recall") {
    const T = recallMessages(lang), id = rest[0], me = whoAmI(env);
    if (rest.length !== 1 || id === undefined) throw new Error(use);
    if (!MESSAGE_ID_RE.test(id)) throw new Error(L.badMessageId(id));
    // As with a pause that ends: without a session it has to be the user's own terminal.
    const terminal = me.length === 0 && process.stdin.isTTY && process.stdout.isTTY && env.CLAUDECODE === undefined;
    const typed = terminal ? null : me.length === 0 ? undefined : lastWord(await askOcs(env, ["peek", me[0]!, "--last-human", "--json"]));
    await recall(id, { env, run, T, self: (await selfIds(run)).user, sentAt: readSent(env).sentAt, typed, say: (line) => console.log(line) });
    return;
  }
  if (sub === "watch" && parsed.flags.has("from")) {
    const from = flag("from") ?? "", to = W.resolveOwner(flag("to"), L, env);
    if (rest.length !== 0 || [...parsed.flags.keys()].some((k) => k !== "from" && k !== "to") || W.resolveOwner(from, L, env).toLowerCase() === to.toLowerCase()) throw new Error(use);
    const live = await liveAddresses(env);
    if (live === null) throw new Error(H.noRoster);
    const next = live.get(to.toLowerCase());
    if (next === undefined) throw new Error(H.gone(to));
    // A session that runs gives its watches away itself.
    if (live.has(from.toLowerCase()) && !whoAmI(env).includes(from.toLowerCase())) { console.error(L.stillThere(from)); process.exitCode = 4; return; }
    const moved = takeWatches(env, from, next || to);
    console.log(L.moved(from, next || to, moved.watches, moved.chats.length, moved.chats.join(", ")));
    if (moved.groups.length > 0) console.log(L.movedNotGroups(from, moved.groups.length, moved.groups.join(", ")));
    if (moved.watches > 0) await W.reportPoller(L, env);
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
    if (rest.length !== 1 || id === undefined) throw new Error(use);
    if (!MESSAGE_ID_RE.test(id)) throw new Error(L.badMessageId(id));
    const as = parseAs(flag("as"), L);
    const result = parseLarkJson(await run(["im", "+messages-mget", "--as", as, "--message-ids", id, "--format", "json"]));
    if (!result.ok) throw new Error(L.lookupFailed(id, result.error.message || result.error.type));
    const message = ((result.data.messages as LarkMessage[] | undefined) ?? []).find((m) => m.message_id === id);
    if (message === undefined || typeof message.chat_id !== "string" || !CHAT_ID_RE.test(message.chat_id)) throw new Error(L.lookupFailed(id, "not found"));
    if (barred({ chat: message.chat_id })) return;
    if (stopped(message.chat_id, () => [owner.toLowerCase(), ...(flag("to") === undefined ? whoAmI(env) : [])], undefined, true)) return;
    if ((await topicSays(message.chat_id, id)) === false) return;
    overlap(message.chat_id);
    await W.watch({ id, chat: message.chat_id, as, owner, ttlMs: ttl, chatWide: parsed.flags.has("wide"), once: parsed.flags.has("once"),
      thread: typeof message.thread_id === "string" && THREAD_ID_RE.test(message.thread_id) ? message.thread_id : null,
      position: Number.isFinite(Number(message.message_position)) ? Number(message.message_position) : null }, L, env);
    await nameAfterChat(run, message.chat_id, flag("to"), env, as);
    return;
  }

  // send / reply: pass the flags through to lark-cli, then register what it sent.
  if (rest.some((a) => a === "--format" || a === "--json" || a === "-q" || a === "--jq" || a.startsWith("--format=") || a.startsWith("--jq="))) throw new Error(L.ownFormat);
  let args = rest.includes("--as") ? [...rest] : ["--as", "user", ...rest];
  const asIndex = args.indexOf("--as");
  const as = parseAs(args[asIndex + 1], L);
  const line = W.turn({ env, run, owner, sub: sub as "send" | "reply", flags: parsed.flags, args: rest, answers: flagOf(rest, "--message-id"), free: parsed.flags.has("anyway") });
  let hint: string | undefined;
  if (!args.includes("--dry-run")) {
    const shut = await shutWhy(env, "lark", async () => ({ chat: (await targetOf(readState(env), args, run, Date.now(), true).catch(() => undefined))?.chat, person: flagOf(args, "--user-id") }), lang);
    if (shut !== undefined) { console.error("shikigami lark: " + shut); process.exitCode = 4; return; }
    const now = readState(env), before = party(now).members.flatMap((m) => m.former ?? []);
    const at = await targetOf(now, args, run, Date.now(), before.length > 0 && whoAmI(env).some((x) => before.includes(x)));
    if ((await topicSays(at.chat, at.replyTo)) === false) return;
    if (stopped(at.chat, () => { const me = line.sends !== undefined ? [] : whoAmI(env); return me.length > 0 ? me : [owner.toLowerCase()]; }, at.replyTo)) return;
    const side = as === "user" && at.chat !== undefined ? beforeSend("lark", at.chat, () => whoAmI(env), now, lang, "--anyway") : {};
    if (side.no !== undefined && !parsed.flags.has("anyway")) { console.error("shikigami lark: " + side.no); process.exitCode = 4; return; }
    hint = side.hint;
    const draft = inlineText(args);
    if (draft) {
      const notes: string[] = [];
      slopHits(draft, env, [], {notes, adviceOnly: true});
      if (notes.length) console.error("stop-slop (advisory) " + notes.join("\n"));
    }
    const wrong = await unfit(args, at.chat, run, env, lang, (flag("need")?.trim().length ?? 0) >= 8, parsed.flags.has("anyway")).catch(() => []);
    // Asking others for something, or giving them work, needs a reason first, as in a group (party/cli.ts).
    const requests = as === "user" && !parsed.flags.has("anyway") && (flag("need")?.trim().length ?? 0) < 8 ? requestHits(draft ?? "") : [];
    const long = as === "user" && !parsed.flags.has("anyway") && mayBeLong(draft ?? "", env) ? await overLong(draft!, args, at.chat, run, env, lang).catch(() => undefined) : undefined;
    const why = together([...wrong, requests.length > 0 ? partyMessages(lang).partyRequest(requests.map((x) => "· " + x).join("\n")) : undefined, long && "shikigami lark: " + long], lang);
    if (why !== undefined) { console.error(why); process.exitCode = 4; return; }
    if (as === "user") {
      const open = readState(env), person = flagOf(args, "--user-id"), busy = (open.queue?.length ?? 0) > 0 || Object.keys(open.things ?? {}).length > 0;
      const chat = at.chat ?? (busy ? (await targetOf(open, args, run, Date.now(), true).catch(() => undefined))?.chat : undefined);
      const waits = busy ? await line.wait({ ...(chat !== undefined ? { chat } : {}), ...(person !== undefined ? { person } : {}), text: draft || flagOf(args, "--content") || "[" + rest.join(" ") + "]" }) : undefined;
      if (waits !== undefined) { console.log("shikigami lark: " + waits); await W.reportPoller(L, env); return; }
    }
  }
  if (as === "user") {
    const at = (name: string) => { const i = args.findIndex((a) => a === name || a.startsWith(name + "=")); return i < 0 ? undefined : args[i]!.includes("=") ? args[i]!.slice(name.length + 1) : args[i + 1]; };
    const out = larkArgs(args, await recipientOf(run, { chat: at("--chat-id"), user: at("--user-id"), message: at("--message-id") }, env), env);
    if (out.bare) {
      // Pictures and files go into a post with text. A voice message and a shared chat or contact stand alone.
      const alone = at("--audio") !== undefined || /^(?:audio|sticker|share_chat|share_user)$/.test(at("--msg-type") ?? "");
      console.error("shikigami lark: " + (alone ? wentBare : noMark)[lang]);
      if (!alone) { process.exitCode = 4; return; }
    }
    args = out.args;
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
  await W.watch({ id, chat, as: sentAs, owner, ttlMs: ttl, chatWide: parsed.flags.has("wide"), once: parsed.flags.has("once"), sent: true, said: { text: inlineText(rest) ?? "", work: workOf(owner), answers: flagOf(rest, "--message-id") } }, L, env);
  await line.sent();
  if (hint !== undefined) console.error("shikigami lark: " + hint);
  await nameAfterChat(run, chat, flag("to"), env, sentAs);
  if (sentAs === "user") await afterAcknowledgment(inlineText(rest), env);
}

/** Far longer than what is usual in the chat it goes to, where nothing says that an AI writes. */
export async function overLong(text: string, args: readonly string[], known: string | undefined, run: LarkRun, env: NodeJS.ProcessEnv, lang: Locale): Promise<string | undefined> {
  const user = flagOf(args, "--user-id"), chat = known ?? (await targetOf(readState(env), args, run, Date.now(), true)).chat;
  if (chat === undefined) return undefined; // never wrote with them
  const me = (await selfIds(run)).user, person = user ?? (await recipientOf(run, { chat }, env)).person;
  // Groups marked earlier with `party label` are not in the marks that all apps share.
  if (me === undefined || chatMark(chat, env) === true) return undefined;
  const { own, others } = await recentTexts(run, chat, me);
  return tooLong({ env, app: "lark", chat, person, text, lang, own: usualTexts(own, [me], env).own, others });
}

/** Does a direct message propose a way to meet that does not fit where the other side works, call them what the user only calls them to others, send them to somebody who left, or disturb somebody on leave? Looks something up only when it might. */
export async function unfit(args: readonly string[], known: string | undefined, run: LarkRun, env: NodeJS.ProcessEnv, lang: Locale, meets = false, anyway = false): Promise<string[]> {
  const value = (name: string) => { const i = args.findIndex((a) => a === name || a.startsWith(name + "=")); return i < 0 ? undefined : args[i]!.includes("=") ? args[i]!.slice(name.length + 1) : args[i + 1]; };
  const text = [value("--text"), value("--markdown"), value("--content")].filter((x) => x !== undefined).join("\n");
  const near: ReadonlyMap<string, boolean> = meets || meetHits(text).length === 0 ? new Map() : nearOf(env), names = new Map([...behindAll(env)].filter(([, b]) => slips(text, b).length > 0));
  const gone = strands(text, absentAll(env), [value("--user-id")]);
  if (gone.length > 0 && value("--user-id") !== undefined) return [strandText(lang, gone)];
  const resting = anyway ? [] : awayAll(env);
  if (near.size === 0 && names.size === 0 && gone.length === 0 && resting.length === 0) return [];
  const ask = async (...call: string[]) => { const got = parseLarkJson(await run(["im", ...call, "--as", "user", "--format", "json"])); return got.ok ? (got.data.messages as LarkMessage[] | undefined) ?? [] : []; };
  const user = value("--user-id"), under = value("--message-id");
  const chat = known ?? value("--chat-id") ?? (under === undefined ? undefined : (await ask("+messages-mget", "--message-ids", under))[0]?.chat_id);
  if (user === undefined && chat === undefined) return gone.length > 0 ? [strandText(lang, gone)] : [];
  const me = (await selfIds(run)).user, listed = await ask("+chat-messages-list", ...(user !== undefined ? ["--user-id", user] : ["--chat-id", chat!]), "--order", "desc", "--page-size", "20", "--no-reactions"), recent = listed.filter((m) => m.sender?.id !== undefined && m.sender.id !== me && m.sender.sender_type !== "app");
  const people = new Set(user !== undefined ? [user] : recent.map((m) => m.sender!.id!));
  const others = gone.filter((a) => people.size !== 1 || !people.has(a.who));
  const out = others.length > 0 ? [strandText(lang, others)] : [];
  const disturbed = resting.filter((l) => l.who !== me && (text.includes(l.who) || (people.size === 1 && people.has(l.who))) && !wroteLately(listed, l));
  if (disturbed.length > 0) out.push(leaveText(lang, disturbed));
  if (people.size !== 1) return out;
  const called = names.get([...people][0]!);
  if (called) out.push(slipText(lang, called, slips(text, called)));
  const who = [...people][0]!, here = near.get(who), hits = misfits(text, here, recent.slice(0, 5).map((m) => m.content ?? ""));
  if (hits.length > 0) out.push(misfitText(lang, recent.find((m) => m.sender!.id === who)?.sender?.name || who, here!, hits));
  return out;
}

/** Everything a session waits for is another one's now, also direct chats it was given as a whole. The groups it follows are not. */
export function takeWatches(env: NodeJS.ProcessEnv, from: string, to: string): { watches: number; chats: string[]; groups: string[] } {
  const now = Date.now(), k = from.toLowerCase(), before = readState(env);
  const own = before.watches.filter((w) => w.expires > now && w.owner.toLowerCase() === k);
  for (const w of handed(before, now)) if (w.owner.toLowerCase() === k) moveHolder(env, w.chat, w.owner, to);
  updateState(env, (s) => {
    moveWatches(s, from, to);
    for (const x of Object.values(s.orphans ?? {})) if (x.owner.toLowerCase() === k) x.items = [];
    for (const o of Object.keys(s.parked)) if (o.toLowerCase() === k) delete s.parked[o];
  });
  return { watches: own.length, chats: [...new Set(own.map((w) => w.chat))], groups: party(before).members.filter((m) => m.owner.toLowerCase() === k).map((m) => m.chat) };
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