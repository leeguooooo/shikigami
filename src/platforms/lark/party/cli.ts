import { afterAcknowledgment } from "../../../conversation-brief.ts";
import { voiced } from "../../../reply-style.ts";
import { voiceOf } from "../../../voice.ts";
import { control, digest, heldBy, reserveReply, restsUntil, settleReply } from "../routing.ts";
// `shikigami lark party …` (docs/party.md): the agent party commands.
//
// Agent party is an add-on to ocs, kept in src/platforms/lark/party/. It builds on the core library (src/wake.ts and ../chat.ts for
// lark-cli, state and polling primitives, ../lan-autostart.ts for the login item) and never imports the
// core command layer (../cli.ts); what it needs from there comes in as PartyCore.
import { deniesAi } from "../../../mark.ts";
import { isChinese } from "../../../chinese.ts";
import { chatMark, isMarked, larkOut, setChatMark } from "../mark.ts";
import { lessMarked, moreSent, setRule, setter } from "../set-by.ts";
import { readTrusted, trusts, type Trusted } from "../trust.ts";
import { absentAll, awayAll, behindAll, caution, nearOf } from "../know.ts";
import { strands, strandText } from "../left.ts";
import { leaveText, wroteLately, type Leave } from "../away.ts";
import { slips, slipText } from "../names.ts";
import { meetHits, misfits, misfitText } from "../meet.ts";
import { haltHits, requestHits } from "../request.ts";
import { checkProfile, needsCheck, recentTexts, sameWords, slopHits } from "./check.ts";
import { offScale } from "../../length.ts";
import { together } from "../../reasons.ts";
import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { LOCALES, type Locale } from "../../../i18n.ts";
import { reportMessages } from "../../../report.ts";
import { topicsOn } from "../../../things.ts";
import { larkMessages } from "../i18n.ts";
import { autostartState, disableAutostart, enableAutostart, type AutostartPlan } from "../../../lan-autostart.ts";
import { pollerLogPath, readState, updateState } from "../../../wake.ts";
import { CHAT_ID_RE, LARK_EMOJI_TYPES, larkChatSource, MESSAGE_ID_RE, larkCliPath, larkEmojiTypeLike, larkCliRunner, larkDir, parseLarkJson, isExternalChatError, larkExtRunner, type LarkMessage, type LarkRun, type LarkState } from "../chat.ts";
import { MAX_HOLD } from "./results.ts";
import { partyMessages, partyUse, type PartyMessages } from "./i18n.ts";
import {
  looping, firstStop, waitingIn, ASK_PENDING, LOOP_LIMIT, MAX_LIMIT, sendLimit, setLimit, reactAs, unmarkDroppedAsk, beginSend, groupFor, commitmentHits, selfNameHits, endSend, joinParty, leaveParty, party, partyGroupName, partyTitle, recordPromise, resumeParty, sendCount, setTrusted, withMentions, hourlyGuard,
  guidance, meantBy, noteReaction, setAcks, setHold,
  type GroupUser, type PartyMember, type PartyNoteText,
} from "./party.ts";

type Text = ReturnType<typeof larkMessages> & PartyMessages;
export interface Parsed { positional: string[]; flags: Map<string, string | true> }

/** What the party commands need from the shikigami lark command layer. */
export interface PartyCore {
  /** --to, or this session's stable short id. */
  resolveOwner: (explicit: string | undefined) => string;
  /** The logged-in user's open_id (lark-cli auth status). */
  selfUser: (run: LarkRun) => Promise<string | undefined>;
  /** This session now follows the chat (its Rex session is named after it). */
  followed?: (run: LarkRun, chat: string) => Promise<void>;
  /** Make sure the poller runs and say so. */
  reportPoller: () => Promise<void>;
  /** The poller's login item for this OCS_HOME; null when the platform has none. */
  autostartPlan: () => AutostartPlan | null;
  /** Put a message to the user before it goes out: "go" after their yes to exactly this text, else the id of the request. */
  hold?: (m: { chat: string; title: string; text: string }) => Promise<{ go: true } | { go: false; id: string }>;
  /** Who has the group now, when the calling session had it before: it may not write there. */
  moved?: (chat: string, replyTo?: string) => string | undefined;
  /** The user's yes is not needed any more for messages that the old session of a group still wanted to send. */
  dropHeld?: (chat: string) => void;
  /** Sending has stopped in a group: tell the user. */
  stopped?: (m: { chat: string; title: string; why: "loop" | "limit" | "row" }) => Promise<void>;
  /** The first message of a topic (`topic open`): it needs no session that follows the group, and its id is wanted. */
  opens?: (id: string) => void;
  /** This session has read the chat. */
  read?: (chat: string) => void;
  /** End a pause that the user set, if they said so in this session; false: still paused. */
  unpause?: (chat: string) => Promise<boolean>;
  /** Ask the user in their own terminal; null when there is none (an agent's shell). Tests pass their own. */
  confirm?: (question: string) => string | null;
}

/** A question only the user at their own terminal can answer: an agent runs commands without a terminal. */
export function terminalConfirm(question: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if (!process.stdin.isTTY || !process.stdout.isTTY || env.CLAUDECODE !== undefined) return null;
  return prompt(question);
}

/** Wake-note wording for pollParty. */
export function partyNoteText(lang: Locale): PartyNoteText {
  const P = partyMessages(lang);
  return { mentioned: P.partyMentioned, replied: P.partyReplied, wentOn: P.partyWentOn, direct: P.partyDirect, wrote: P.partyWrote, topic: P.partyTopic, readFirst: P.partyReadFirst, answer: P.partyAnswer, notice: P.partyNoticeOnly, remind: P.partyRemind, worn: P.partyWorn, words: P.partyWords, toAll: P.partyToAll, mayBe: larkMessages(lang).mayBe, senderGone: larkMessages(lang).senderGone,
    silent: P.partySilent, only: P.partyOnly, onlyTrusted: P.partyOnlyTrusted, person: P.partyPerson, know: P.partyKnow, whose: P.partyWhose, lang, quoted: larkMessages(lang).quoted, decided: P.partyDecided,
    quiet: P.partyQuiet, unmarked: P.partyUnmarked, marked: P.partyMarked, brief: P.partyBrief, personAgain: P.partyPersonAgain, digest: P.partyDigest,
    batch: P.partyBatch, item: P.partyItem, more: P.partyMore };
}

/** What each command takes. The only list: ../cli.ts leaves the flags of `party` to it. */
export const PARTY_FLAGS: Record<string, string[]> = {
  new: ["to", "with", "keep", "all", "bots", "from-app", "words"], join: ["allow-peer","takeover","to", "keep", "mention-only", "all", "bots", "from-app", "words"], announce: [], invite: ["with"], leave: [], send: ["reply-to", "topic", "ask", "check", "long", "need", "checked", "fix", "now", "anyway"], status: [], rules: [], label: [], acks: [], results: [], react: [], read: ["limit"], resume: [], limit: [], trust: [], list: ["json"],
};

/** `shikigami lark party …`: a Lark group to work through one issue, each person (and their agent) as themselves. */
export async function partyCommand(rest: string[], parsed: Parsed, lang: Locale, env: NodeJS.ProcessEnv, core: PartyCore): Promise<void> {
  const action = rest[0];
  const L: Text = { ...larkMessages(lang), ...partyMessages(lang), usage: partyUse(lang, action) };
  const flag = (name: string) => { const v = parsed.flags.get(name); return typeof v === "string" ? v : undefined; };
  if (parsed.flags.has("as-is")) {
    console.error("shikigami lark: --as-is disabled");
    process.exitCode = 4;
    return;
  }
  if (action === undefined || !Object.hasOwn(PARTY_FLAGS, action)) throw new Error(L.usage);
  for (const key of parsed.flags.keys()) if (!PARTY_FLAGS[action]!.includes(key)) throw new Error(L.partyBadFlag(key, action) + "\n" + L.usage);
  if (action === "status") {
    if (rest.length !== 2) throw new Error(L.usage);
    const state = readState(env), p = party(state), m = p.members.find((x) => x.chat === rest[1]);
    if (m === undefined) throw new Error(L.partyNotMember(String(rest[1])));
    return console.log(memberLine(m, sendCount(p, m), L, p.promises.filter((x) => x.chat === m.chat).length, looping(p, m.chat), state));
  }
  if (action === "list") {
    const p = party(readState(env));
    if (parsed.flags.has("json")) { console.log(JSON.stringify({ members: p.members, sends: p.sends, limit: LOOP_LIMIT })); return; }
    if (p.members.length === 0) { console.log(L.partyNone); return; }
    for (const m of p.members) console.log(memberLine(m, sendCount(p, m), L, p.promises.filter((x) => x.chat === m.chat).length, looping(p, m.chat), readState(env)));
    return;
  }
  const keep = parsed.flags.has("keep");
  const mentionOnly = parsed.flags.has("mention-only");
  const all = parsed.flags.has("all");
  if (all && mentionOnly) throw new Error(L.partyAllMentionOnly);
  // --bots: messages from any bot or app wake like people's; --from-app: only these apps (#8).
  const fromApp = parsed.flags.get("from-app");
  if (parsed.flags.has("bots") && fromApp !== undefined) throw new Error(L.partyBotsBoth);
  if (fromApp === true || (typeof fromApp === "string" && !fromApp.split(",").every((x) => /^cli_[A-Za-z0-9]{6,32}$/.test(x.trim())))) throw new Error(L.partyBadApp);
  const bots: "all" | string[] | undefined = parsed.flags.has("bots") ? "all" : typeof fromApp === "string" ? [...new Set(fromApp.split(",").map((x) => x.trim()))] : undefined;
  // --words: what also wakes, such as a project's name or a commit id (#144).
  const given = parsed.flags.get("words"), wakeOn = typeof given === "string" ? [...new Set(given.split(/[,，]/).map((x) => x.trim()).filter((x) => x !== ""))] : undefined;
  if (given !== undefined && (wakeOn === undefined || wakeOn.length === 0 || wakeOn.length > 20 || wakeOn.some((x) => [...x].length < 2 || [...x].length > 60))) throw new Error(L.partyBadWords);
  if (action !== "new") {
    const chat = rest[1];
    if (rest.length < 2 || chat === undefined || !CHAT_ID_RE.test(chat)) throw new Error(L.usage);
    if (action === "leave") {
      if (rest.length !== 2) throw new Error(L.usage);
      const gone = leaveParty(chat, env);
      console.log(gone === null ? L.partyNotMember(chat) : L.partyLeft(chat));
      if (gone?.keep === true) dropAutostartIfUnused(L, env, core);
      return;
    }
    if (action === "trust") {
      const mode = rest[2];
      if (rest.length !== 3 || (mode !== "on" && mode !== "off" && mode !== "log")) throw new Error(L.usage);
      const p = party(readState(env));
      const m = p.members.find((x) => x.chat === chat);
      if (m === undefined) { console.error(L.partyNotMember(chat)); process.exitCode = 1; return; }
      if (mode === "log") {
        const kept = p.promises.filter((x) => x.chat === chat);
        if (kept.length === 0) { console.log(L.partyPromisesNone(chat)); return; }
        for (const x of kept) console.log(new Date(x.at).toLocaleString() + "  " + x.id + "  " + x.text.replace(/\s+/g, " ").slice(0, 300));
        return;
      }
      const by = setter(() => core.resolveOwner(undefined)), was = m.trusted !== undefined;
      if (mode === "off") { setRule({ rule: "trust", chat, was, now: false, by, set: () => { setTrusted(chat, false, env); } }, env); console.log(L.partyTrustOff(chat)); return; }
      const name = m.title ?? chat;
      const typed = (core.confirm ?? ((q: string) => terminalConfirm(q, env)))(L.partyTrustPrompt(name, m.owner));
      if (typed === null) { console.error(L.partyTrustNeedsTty(chat)); process.exitCode = 4; return; }
      if (typed.trim() !== name && typed.trim() !== chat) { console.error(L.partyTrustMismatch); process.exitCode = 4; return; }
      setRule({ rule: "trust", chat, was, now: true, by: { by: "user" }, set: () => { setTrusted(chat, true, env); } }, env);
      console.log(L.partyTrustOn(chat, m.owner));
      return;
    }
    if (action === "acks") {
      // Also for a chat that is only watched: no membership needed.
      if (rest.length !== 3 || !["wake", "skip"].includes(rest[2]!)) throw new Error(L.usage);
      setRule({ rule: "acks", chat, was: party(readState(env)).quietAcks?.includes(chat) === true, now: rest[2] === "skip", by: setter(() => core.resolveOwner(undefined)), set: () => { setAcks(chat, rest[2] === "skip", env); } }, env);
      console.log(L.partyAcksSet(chat, rest[2] === "skip"));
      return;
    }
    if (action === "results") {
      const n = rest[2] === "now" ? null : Number(rest[2]);
      if (rest.length !== 3 || (n !== null && (!Number.isInteger(n) || n < 1 || n > MAX_HOLD))) throw new Error(L.usage);
      let there = party(readState(env)).members.some((x) => x.chat === chat);
      if (there) setRule({ rule: "results", chat, was: party(readState(env)).holds?.[chat] ?? null, now: n, by: setter(() => core.resolveOwner(undefined)), set: () => { there = setHold(chat, n, env); } }, env);
      if (!there) { console.error(L.partyNotMember(chat)); process.exitCode = 1; return; }
      console.log(L.partyResultsSet(chat, n));
      return;
    }
    if (action === "rules" || action === "label") {
      const m = party(readState(env)).members.find((x) => x.chat === chat);
      if (action === "rules" ? rest.length !== 2 : rest.length !== 3 || !["on", "off", "default"].includes(rest[2]!)) throw new Error(L.usage);
      if (m === undefined) { console.error(L.partyNotMember(chat)); process.exitCode = 1; return; }
      if (action === "label") {
        const to = rest[2] === "default" ? null : rest[2] === "on";
        setRule({ rule: "mark", chat, was: chatMark(chat, env), now: to, by: setter(() => core.resolveOwner(undefined)), set: () => { setChatMark(chat, to, env); }, effect: () => isMarked({ chat }, env), more: lessMarked }, env);
        console.log(L.partyLabelSet(chat, isMarked({ chat }, env)));
        return;
      }
      const T = partyNoteText(lang);
      console.log([...guidance({ ...m, label: isMarked({ chat }, env) }, { ...T, silent: voiced(T.silent, voiceOf(env)) }, "<om_id>", "<om_id>", true), ...(m.all === true && T.quiet !== undefined ? [T.quiet] : [])].join("\n"));
      return;
    }
    if (action === "limit") {
      const n = rest[2] === "default" || rest[2] === "off" ? null : Number(rest[2]);
      if (rest.length !== 3 || (n !== null && (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT))) throw new Error(L.partyBadLimit(MAX_LIMIT));
      const m = party(readState(env)).members.find((x) => x.chat === chat);
      if (m === undefined) { console.error(L.partyNotMember(chat)); process.exitCode = 1; return; }
      if (!hourlyGuard(m)) { console.error(L.partyLimitHourly); process.exitCode = 1; return; }
      const most = () => party(readState(env)).members.find((x) => x.chat === chat)?.limit ?? null;
      setRule({ rule: "limit", chat, was: m.limit ?? null, now: n, by: setter(() => core.resolveOwner(undefined)), set: () => { setLimit(chat, n, env); }, effect: most, more: moreSent }, env);
      console.log(L.partyLimitSet(chat, n));
      return;
    }
    if (action === "resume") {
      if (rest.length !== 2) throw new Error(L.usage);
      const paused = control(readState(env))?.excluded.includes(chat) === true;
      if (paused && (!party(readState(env)).members.some((m) => m.chat === chat) || (await core.unpause?.(chat)) !== true)) { console.error(L.partyResumeNot(chat)); process.exitCode = 1; return; }
      resumeParty(chat, env);
      console.log(L.partyResumed(chat));
      return;
    }
  }

  const bin = larkCliPath(env);
  if (bin === null) throw new Error(L.noCli);
  const run = larkCliRunner(bin, env);
  const me = await core.selfUser(run);
  if (me === undefined) throw new Error(L.partyNoSelf);

  if (action === "new") {
    const title = partyTitle(rest.slice(1).join(" "));
    if (title === "" || partyGroupName(title).length > 60 || title.length + 13 > 60) throw new Error(L.usage);
    const owner = core.resolveOwner(flag("to"));
    const invite: GroupUser[] = [];
    for (const who of (flag("with") ?? "").split(/[,，]/).map((s) => s.trim()).filter((s) => s !== "")) {
      const found = await findUser(run, who, L);
      if (found.id === me) continue;
      invite.push(found);
    }
    const created = parseLarkJson(await run(["im", "+chat-create", "--as", "user", "--name", partyGroupName(title), "--type", "private",
      ...(invite.length > 0 ? ["--users", invite.map((u) => u.id).join(",")] : []), "--format", "json"]));
    if (!created.ok) throw new Error(L.partyCreateFailed(created.error.message || created.error.type));
    const chat = String(created.data.chat_id ?? "");
    if (!CHAT_ID_RE.test(chat)) throw new Error(L.partyCreateFailed("no chat_id"));
    const users = await groupUsers(run, chat, L);
    const { member } = joinParty({ chat, owner, cursor: -1, tenant: users.find((u) => u.id === me)?.tenant ?? null, title, keep, all, words: wakeOn, bots }, env);
    await writeGuide(run, chat, title, L, env);
    console.log(L.partyCreated(title, chat, invite.map((u) => u.name).join(", ") || "-", owner));
    if (typeof created.data.share_link === "string") console.log("  " + created.data.share_link);
    afterJoin(member, L, env, core);
    await core.reportPoller();
    await core.followed?.(run, chat);
    console.error(reportMessages(lang).hint);
    return;
  }

  const chat = rest[1]!;
  if (action === "join") {
    if (rest.length !== 2) throw new Error(L.usage);
    const owner = core.resolveOwner(flag("to"));
    const current=party(readState(env)).members.find(m=>m.chat===chat);
    if(current && current.owner!==owner&&!parsed.flags.has("takeover"))
      throw Error(L.partyTaken(current.owner));
    if(current&&current.owner===owner&&!["allow-peer","keep","mention-only","all","reaction","bots","from-app","words"].some(k=>parsed.flags.has(k))){
      console.error(L.partyAlready);
      await core.reportPoller();await core.followed?.(run, chat);return;
    }
    const users = await groupUsers(run, chat, L);
    const allowPeer=flag("allow-peer");
    if(allowPeer&&(!/^ou_\w+$/.test(allowPeer)||allowPeer===me||!users.some(x=>x.id===allowPeer)))throw Error("Expected one current group member open_id");
    const listed = parseLarkJson(await run(["im", "+chat-messages-list", "--chat-id", chat, "--as", "user", "--order", "desc", "--page-size", "1", "--no-reactions", "--format", "json"]));
    if (!listed.ok) throw new Error(L.lookupFailed(chat, listed.error.message || listed.error.type));
    const top = Number(((listed.data.messages as LarkMessage[] | undefined) ?? [])[0]?.message_position);
    const mode = await larkChatSource(run).chatMode("user", chat);
    const { member, previous } = joinParty({ chat, owner, ...(mode.ok ? { direct: mode.value === "p2p" } : {}), allowPeer,takeover:parsed.flags.has("takeover"), cursor: Number.isFinite(top) ? top : -1, tenant: users.find((u) => u.id === me)?.tenant ?? null, keep, mentionOnly, all, words: wakeOn, bots }, env);
    if (previous !== null) { console.error(L.partyTakenOver(previous)); core.dropHeld?.(chat); }
    console.error(L.partyJoined(chat, member.owner, member.keep === true, member.mentionOnly === true, member.all === true, member.direct === true));
    if (member.words !== undefined) console.error(L.partyWordsSet(member.words.join(", ")));
    afterJoin(member, L, env, core);
    await core.reportPoller();
    await core.followed?.(run, chat);
    console.error(reportMessages(lang).hint);
    return;
  }

  if (action === "announce") {
    if (rest.length !== 2) throw new Error(L.usage);
    const info = parseLarkJson(await run(["im", "chats", "get", "--as", "user", "--params", JSON.stringify({ chat_id: chat }), "--format", "json"]));
    if (!info.ok) throw new Error(L.lookupFailed(chat, info.error.message || info.error.type));
    const name = String(info.data.name ?? "");
    const title = partyTitle(name) || chat;
    if (name !== partyGroupName(title)) {
      const renamed = parseLarkJson(await run(["im", "+chat-update", "--as", "user", "--chat-id", chat, "--name", partyGroupName(title), "--format", "json"]));
      console.error(renamed.ok ? L.partyRenamed(partyGroupName(title)) : L.partyRenameFailed(renamed.error.message || renamed.error.type));
    }
    await writeGuide(run, chat, title, L, env);
    return;
  }

  if (action === "invite") {
    if (rest.length !== 2) throw new Error(L.usage);
    const invite: GroupUser[] = [];
    for (const who of (flag("with") ?? "").split(/[,，]/).map((s) => s.trim()).filter((s) => s !== "")) {
      const found = await findUser(run, who, L);
      if (found.id !== me) invite.push(found);
    }
    if (invite.length === 0) throw new Error(L.usage);
    const added = parseLarkJson(await run(["im", "chat.members", "create", "--as", "user", "--params", JSON.stringify({ chat_id: chat, member_id_type: "open_id" }),
      "--data", JSON.stringify({ id_list: invite.map((u) => u.id) }), "--format", "json"]));
    if (!added.ok) throw new Error(L.partyInviteFailed(added.error.message || added.error.type));
    const invalid = [...((added.data.invalid_id_list as string[] | undefined) ?? []), ...((added.data.not_existed_id_list as string[] | undefined) ?? [])];
    console.log(L.partyInvited(invite.filter((u) => !invalid.includes(u.id)).map((u) => u.name).join(", ") || "-", chat));
    if (invalid.length > 0) console.error(L.partyInviteFailed(invalid.join(", ")));
    return;
  }

  if (action === "read") {
    const topic = rest[2];
    if (rest.length > 3 || (topic !== undefined && !MESSAGE_ID_RE.test(topic))) throw new Error(L.usage);
    const limit = Number(flag("limit") ?? "20");
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error(L.usage);
    const listed = parseLarkJson(await run(["im", ...(topic === undefined ? ["+chat-messages-list", "--chat-id", chat] : ["+threads-messages-list", "--thread", topic]), "--as", "user", "--order", "desc", "--page-size", String(limit), "--no-reactions", "--format", "json"]));
    // A message that is in no topic: that one alone, in full. Whatever else went wrong is told as it is.
    let one: LarkMessage | undefined;
    if (!listed.ok) {
      const why = listed.error.message || listed.error.type;
      if (topic === undefined) throw new Error(L.lookupFailed(chat, why));
      const found = parseLarkJson(await run(["im", "+messages-mget", "--as", "user", "--message-ids", topic, "--format", "json"]));
      if (!found.ok) throw new Error(L.lookupFailed(topic, found.error.message || found.error.type));
      one = ((found.data.messages as LarkMessage[] | undefined) ?? []).find((m) => m.message_id === topic);
      if (one === undefined || one.deleted === true || one.chat_id !== chat) throw new Error(L.lookupFailed(topic, "not in " + chat));
      if (one.thread_id) throw new Error(L.lookupFailed(topic, why));
    }
    console.log(one !== undefined ? L.partyReadOne : L.partyReadHeader);
    const show = (m: LarkMessage, indent = "") => {
      if (m.deleted === true || m.msg_type === "system" || m.sender?.id === undefined || (m.chat_id !== undefined && m.chat_id !== chat)) return;
      const who = (m.sender?.name || m.sender?.id || "?") + (m.sender?.id === me ? L.partyYou : "");
      const lines = (m.content ?? "").split("\n");
      console.log(indent + "[" + String(m.create_time ?? "") + "] " + who + " (" + String(m.message_id) + (m.reply_to ? " ↩ " + m.reply_to : "") + "):");
      for (const line of lines) console.log(indent + "> " + line);
      const more = (m as { thread_replies?: LarkMessage[] }).thread_replies ?? [];
      for (const r of more.filter((x) => x.message_id !== m.message_id).slice(-10)) show({ ...r, thread_replies: undefined } as LarkMessage, "    ");
      if (more.length > 10 || (m as { thread_has_more?: boolean }).thread_has_more === true) console.log("    " + L.partyTopicMore(chat, String(m.message_id)));
    };
    for (const m of one !== undefined ? [one] : listed.ok ? ((listed.data.messages as LarkMessage[] | undefined) ?? []).slice().reverse() : []) show(m);
    try { core.read?.(chat); } catch { /* only helps to tell whose a message is */ }
    return;
  }

  if (action === "react") {
    const [, , id, emoji = "OK"] = rest;
    if (rest.length > 4 || id === undefined) throw new Error(L.usage);
    if (!MESSAGE_ID_RE.test(id)) throw new Error(L.badMessageId(id));
    if (!LARK_EMOJI_TYPES.has(emoji)) throw new Error(L.badReaction(emoji, larkEmojiTypeLike(emoji)));
    const state = readState(env);
    if (groupFor(state, chat) === undefined) throw new Error(L.partyNotMember(chat));
    const quiet = away(state, chat, me, L);
    if (quiet !== undefined) throw Error(quiet);
    const found = parseLarkJson(await run(["im", "+messages-mget", "--as", "user", "--message-ids", id, "--format", "json"]));
    if (!found.ok) throw new Error(L.lookupFailed(id, found.error.message || found.error.type));
    const message = ((found.data.messages as LarkMessage[] | undefined) ?? []).find((m) => m.message_id === id);
    if (message === undefined || message.chat_id !== chat || typeof message.sender?.id !== "string") throw new Error(L.lookupFailed(id, "not in " + chat));
    // On the user's own message a reaction is their answer to an --ask: only they give it, in Lark.
    if (message.sender.id === me || party(state).asks.some((a) => a.id === id)) { console.error(L.partyReactOwn); process.exitCode = 4; return; }
    const failed = await reactAs(run, id, emoji);
    if (failed !== null) throw new Error(L.partyReactFailed(id, failed.message || failed.type));
    console.log(L.partyReacted(id, emoji));
    const { count, same } = noteReaction(chat, id, emoji, env);
    if (count >= 4) console.log(L.partyReactsMany(count));
    if (same) console.log(L.partyReactsSame(emoji));
    return;
  }

  // send
  if (rest.length < 3) throw new Error(L.usage);
  if (core.opens === undefined && groupFor(readState(env), chat) === undefined) throw new Error(L.partyNotMember(chat));
  const replyTo = flag("reply-to");
  if (replyTo !== undefined && !MESSAGE_ID_RE.test(replyTo)) throw new Error(L.badMessageId(replyTo));
  if (parsed.flags.has("topic") && replyTo === undefined) throw new Error(L.usage);
  // A correction of what this session said there goes out at any time, once per message.
  const fix = flag("fix");
  if (fix !== undefined) {
    const s = readState(env);
    if (replyTo !== undefined || !party(s).sent.includes(fix)) throw new Error(L.partyFixWhat);
    if (s.handled.includes("fixed:" + fix)) throw new Error(L.partyFixOnce);
  }
  // What the user told this session to send now goes out while the group is otherwise theirs (#147). A pause stays a pause.
  const soon = fix !== undefined || parsed.flags.has("now");
  // Before the checks: a text nobody may send now need not be written anew first.
  const quiet = away(readState(env), chat, me, L, soon);
  if (quiet !== undefined && !parsed.flags.has("check")) throw new Error(quiet);
  const words = rest.slice(2);
  const body = words.length === 1 && words[0] === "-" ? readFileSync(0, "utf8").replace(/\n+$/, "") : words.join(" ");
  if (body.trim() === "") throw new Error(L.usage);
  // Everything the checks need, asked at once: one after the other took seconds on every send.
  const recentLookup = recentTexts(run, chat, me, replyTo);
  const contactLookup = contactNames(run, me);
  recentLookup.catch(() => {}); // reported below, where a failed lookup stops the send
  const users = await groupUsers(run, chat, L);
  const found = withMentions(body, users), converted = found.ok ? found : { text: body, plain: body, mentioned: [] as GroupUser[], unknown: [] as string[] };
  const approvedReply = replyTo !== undefined && party(readState(env)).approved.includes(replyTo);
  const trusted = party(readState(env)).members.find((m) => m.chat === chat)?.trusted !== undefined;
  let slop: string[] | null = null;
  try {
    checkProfile(env);
    const { own: recent, others, question } = await recentLookup, around = { near: [...(question ? [question] : []), ...others], locale: () => L.locale };
    if (replyTo && recent.some(m => m.reply_to === replyTo && m.content?.trim() === body.trim())) {
      console.error("shikigami lark: already replied with this text");
      process.exitCode = 4;
      return;
    }
    const notes: string[] = [], said = recent.map(m => m.content!);
    slop = slopHits(body, env, said, {question, notes}, around);
    if (notes.length) console.error("stop-slop (advisory) " + notes.join("\n"));
    if (needsCheck(body, env, said, around)) {
      if (slop === null) throw new Error("Chinese messages require stop-slop >= 1.12.0 with --chat --history");
    }
  } catch (error) {
    console.error("shikigami lark: not sent. " + (error instanceof Error ? error.message : "preflight failed"));
    process.exitCode = 4;
    return;
  }
  // In a chat or to someone the user trusts: checked by the account that wrote the message, and only when it matters.
  const promised = commitmentHits(body).length > 0;
  const toTrusted = promised && !trusted && !approvedReply && (await agreed(run, chat, replyTo, readTrusted(env, me)));
  const refusals = sendRefusals(body, { ask: parsed.flags.has("ask"), approved: approvedReply || trusted || toTrusted, slop, names: isMarked({ chat }, env) ? [] : selfNames(me, users, await contactLookup) }, L);
  if (!found.ok) refusals.push(L.partyAmbiguous(found.name, found.candidates.map((u) => u.name + " " + u.id).join(", ")));
  if (replyTo !== undefined) {
    const s = readState(env), taker = soon ? undefined : s.handled.find((k) => k.startsWith("answered:" + replyTo + "@"))?.split("@")[1];
    let mine = "";
    try { mine = core.resolveOwner(undefined); } catch { /* not in a session */ }
    if (control(s)?.jobs[chat]?.ids.includes(replyTo)) refusals.push(L.partyStoodIn);
    else if (taker !== undefined && !(mine !== "" && s.handled.includes("answered:" + replyTo + "@" + mine))) refusals.push(L.partyClaimed(replyTo, taker));
  }
  // Sent as plain text, the name would reach nobody, and it is easy to miss that (#143).
  if (converted.unknown.length > 0) refusals.push(L.partyUnknownNames([...new Set(converted.unknown)].map((n) => { const like = meantBy(n, users); return "@" + n + (like.length > 0 ? " (" + like.map((x) => "@" + x).join(", ") + "?)" : ""); }).join(", ")));
  if (sameWords(body, (await recentLookup).own.map((m) => m.content!))) refusals.push(L.partySameWords(body.trim()));
  // Asking others for something: say first why, and to somebody the user answers to only after the user has seen it.
  const requests = requestHits(body), checked = flag("checked")?.trim() ?? "", need = flag("need")?.trim() || checked;
  if (requests.length > 0 && need.length < 8 && !approvedReply) refusals.push(L.partyRequest(requests.map((x) => "· " + x).join("\n")));
  const halts = haltHits(body);
  if (halts.length > 0 && checked.length < 8 && !approvedReply) refusals.push(L.partyHalt(halts.map((x) => "· " + x).join("\n")));
  const care = caution(env, chat);
  // Addressed to one of them: named, answered, or the only other person in the chat.
  const others = users.filter((u) => u.id !== me);
  const to = async (people: ReadonlySet<string>) => people.size > 0 && (converted.mentioned.some((u) => people.has(u.id)) || (others.length === 1 && people.has(others[0]!.id)) || (await wroteIt(run, chat, replyTo, people)));
  // A call to somebody at the next desk, "come over" to another city.
  if (need.length < 8 && !approvedReply && meetHits(body).length > 0) {
    const near = nearOf(env), theirs = (await recentLookup).others.slice(0, 5);
    for (const here of [true, false]) {
      const hits = misfits(body, here, theirs), people = new Set([...near].flatMap(([id, x]) => (x === here && id !== me ? [id] : [])));
      if (hits.length > 0 && (await to(people))) refusals.push(misfitText(lang, others.filter((u) => people.has(u.id) && (others.length === 1 || converted.mentioned.some((m) => m.id === u.id))).map((u) => u.name).join(", ") || (lang === "zh" ? "对方" : lang === "ja" ? "相手" : lang === "es" ? "La otra persona" : "The other person"), here, hits));
    }
  }
  // What the user calls them only when speaking to others.
  for (const [who, b] of behindAll(env)) {
    const hits = who === me ? [] : slips(body, b);
    if (hits.length > 0 && (await to(new Set([who])))) refusals.push(slipText(lang, b, hits));
  }
  // Nobody is sent to somebody who left, unless the user has seen exactly this text.
  const gone = approvedReply ? [] : strands(body, absentAll(env));
  if (gone.length > 0) refusals.push(strandText(lang, gone));
  // Somebody on leave is left alone, unless they write here themselves or the user wants it all the same.
  const resting = approvedReply || parsed.flags.has("anyway") ? [] : awayAll(env).filter((l) => l.who !== me && others.some((u) => u.id === l.who));
  const disturbed: Leave[] = [];
  for (const l of resting) if ((await to(new Set([l.who]))) && !(await writesHere(run, chat, l))) disturbed.push(l);
  if (disturbed.length > 0) refusals.push(leaveText(lang, disturbed));
  const upward = requests.length > 0 && (await to(care.superiors));
  const shown = !care.review && !upward && (await to(care.first));
  const scale = parsed.flags.has("long") ? null : offScale(body, (await recentLookup).others, { chat }, env);
  if (scale !== null) refusals.push(L.partyTooLong(scale.chars, scale.usual));
  if (parsed.flags.has("check")) {
    const p = party(readState(env)), m = groupFor(readState(env), chat)!;
    if (refusals.length > 0) { console.error(together(refusals, lang)); process.exitCode = 4; }
    console.log(L.partyChecked(refusals.length === 0));
    if (!trusted && sendLimit(m) !== Infinity) console.log(L.partyLoopLeft(sendCount(p, m), sendLimit(m), hourlyGuard(m)));
    return;
  }
  if (refusals.length > 0) { console.error(together(refusals, lang)); process.exitCode = 4; return; }
  let agreedTo = approvedReply;
  if (care.review || upward || shown) {
    if (core.hold === undefined) throw new Error(L.partyHoldOff);
    const held = await core.hold({ chat, title: groupFor(readState(env), chat)?.title ?? chat, text: body });
    if (!held.go) { console.error(L.partyHeld(held.id, upward ? "up" : shown ? "tag" : "chat")); process.exitCode = 4; return; }
    agreedTo = true;
  }
  const snap = readState(env), late = away(snap, chat, me, L, soon);
  if (late !== undefined) throw new Error(late); // the user wrote or paused meanwhile
  if (replyTo && control(snap)?.jobs[chat]?.ids.includes(replyTo)) throw new Error(L.partyStoodIn);
  let by = "";
  try { by = core.resolveOwner(undefined); } catch { /* not in a session: one reply per message */ }
  if(replyTo&&!reserveReply(env,chat,me,replyTo,by,soon))throw Error(L.partyClaimed(replyTo, readState(env).handled.find((k) => k.startsWith("answered:" + replyTo + "@"))?.split("@")[1]));
  const member = groupFor(readState(env), chat);
  const budget = beginSend(chat, env);
  // After beginSend: from there on the group cannot move, so no draft of an old session slips out.
  const now = budget.ok ? core.moved?.(chat, replyTo) : undefined;
  if (now !== undefined) { if (replyTo) settleReply(env, replyTo, true); endSend(chat, "failed", env); throw new Error(L.partyMoved(now)); }
  if (!budget.ok) { if(replyTo)settleReply(env,replyTo,true); console.error(budget.loop ? L.partyLooping(chat) : L.partyPaused(budget.count, sendLimit(member), chat, budget.hourly, budget.resumes)); process.exitCode = 1;
    if (firstStop(chat, env)) await core.stopped?.({ chat, title: member?.title ?? chat, why: budget.loop ? "loop" : budget.hourly ? "limit" : "row" }).catch(() => {});
    return; }
  // `ask`: still the agent's question. Only what the user said yes to was confirmed by them.
  const goes = { chat, ...(others.length === 1 ? { person: others[0]!.id } : {}), approved: agreedTo };
  converted.text = larkOut(converted.text, goes, env);
  converted.plain = larkOut(converted.plain, goes, env);
  // Asked in a topic, answered in that topic. --topic opens one under a message of the group.
  const under = replyTo ?? fix;
  const inTopic = replyTo !== undefined && (parsed.flags.has("topic") || (await topicOf(run, chat, replyTo)));
  const content = JSON.stringify({ text: converted.text });
  const args = under !== undefined
    ? ["im", "+messages-reply", "--as", "user", "--message-id", under, ...(inTopic ? ["--reply-in-thread"] : []), "--msg-type", "text", "--content", content, "--format", "json"]
    : ["im", "+messages-send", "--as", "user", "--chat-id", chat, "--msg-type", "text", "--content", content, "--format", "json"];
  const raw = await run(args);
  let result = parseLarkJson(raw);
  let id = result.ok ? String(result.data.message_id ?? "") : "";
  let ext: ExtSent | null = null;
  let extUnknown = false;
  // External person/group: the open API refuses it (230038/230027/232033). Fall back to lark-use
  // (the external-send plugin: sends through the Lark web gateway using the local Chrome login). From 0.2.0
  // it turns <at> tags into real mentions and threads --reply-to; an older one reads neither (#139), so it gets
  // plain "@name" text and the output says nobody was notified / not threaded. The version is asked first
  // (nothing is sent); a send is never retried with other flags.
  if (!result.ok && isExternalChatError(result)) {
    const runExt = larkExtRunner(env);
    if (runExt === null) console.error(L.partyExtMissing);
    else {
      const rich = extSupportsMentions((await runExt(["--version"])).stdout);
      const raw = await runExt(rich
        ? ["send-chat", "--chat", chat, "--text", converted.text, ...(under !== undefined ? ["--reply-to", under] : []), "--as", "user"]
        : ["send-chat", "--chat", chat, "--text", converted.plain, "--as", "user"]);
      const sent = parseLarkJson(raw);
      if (sent.ok) { result = sent; id = String(sent.data.message_id ?? "unknown"); ext = extOutcome(raw.stdout, rich, converted.mentioned, replyTo); }
      else {
        // Only an explicit {"ok":false} means it was not sent; a timeout or a crash may have sent it.
        extUnknown = raw.code === null || !/"ok"\s*:\s*false/.test(raw.stdout);
        const said = /"error"\s*:\s*"([^"]{1,300})"/.exec(raw.stdout)?.[1];
        console.error(extUnknown ? L.partyExtUnknown(said ?? (sent.error.message || sent.error.type)) : L.partyExtFailed(said ?? (sent.error.message || sent.error.type)));
      }
    }
  }
  const viaExt = ext !== null;
  if (result.ok && (MESSAGE_ID_RE.test(id) || viaExt)) {
    if(viaExt)updateState(env,state=>{const c=control(state);if(c)c.out[chat]={at:Date.now(),hash:digest(converted.text)}});
    if(replyTo)settleReply(env,replyTo,false,by);
    endSend(chat, { id }, env, Date.now(), by);
    if (fix !== undefined) updateState(env, (s) => { s.handled.push("fixed:" + fix); });
    // Nothing stopped this commitment: keep it so the user can see what was promised for them.
    if ((trusted || toTrusted) && !approvedReply && promised) recordPromise({ chat, id, at: Date.now(), text: body }, env);
    // An approval covers one reply that carries it out, not every later reply to the same message.
    if (approvedReply) updateState(env, (state) => { const p = party(state); p.approved = p.approved.filter((x) => x !== replyTo); });
    console.log(ext !== null ? L.partySentExt(id, ext)
      : L.partySent(id, converted.mentioned.map((u) => u.name).join(", ")));
    core.opens?.(id);
    if (!trusted && member !== undefined && sendLimit(member) !== Infinity) console.log(L.partyLoopLeft(sendCount(party(readState(env)), member), sendLimit(member), hourlyGuard(member)));
    const { mine, total } = await recentLookup;
    await afterAcknowledgment(body, env);
    if (total >= 10 && (mine + 1) * 3 >= total) console.log(L.partyShare(mine + 1, total + 1));
    if (parsed.flags.has("ask")) {
      // In a topic the answer is for the session of the topic.
      const owner = (inTopic ? topicsOn(readState(env), chat).find((t) => t.owner === by)?.owner : undefined) ?? groupFor(readState(env), chat)?.owner;
      if (owner !== undefined) {
        const evicted = updateState(env, (state) => {
          const p = party(state);
          const all = [...p.asks.filter((a) => a.id !== id), { chat, id, owner, at: Date.now(), text: body }];
          p.asks = all.slice(-50);
          return all.slice(0, -50);
        });
        for (const a of evicted) await unmarkDroppedAsk(run, me, a.id);
        // Show the group it waits for the user: a reaction in neither the yes nor the no set. Best effort, never retried.
        const marked = MESSAGE_ID_RE.test(id) && parseLarkJson(await run(["im", "reactions", "create", "--as", "user", "--params", JSON.stringify({ message_id: id }),
          "--data", JSON.stringify({ reaction_type: { emoji_type: ASK_PENDING } }), "--format", "json"])).ok;
        console.log(L.partyAsked(id, marked));
      }
    }
    await core.reportPoller();
    return;
  }
  // Timed out or no id: it may have gone out. Keep the budget spent and never resend.
  const unknown = raw.code === null || result.ok || extUnknown;
  if(replyTo)settleReply(env,replyTo,!unknown);
  endSend(chat, unknown ? "unknown" : "failed", env);
  if (!extUnknown) console.error(L.sendFailed + " " + (result.ok ? "no message_id" : result.error.message || result.error.type));
  process.exitCode = unknown ? 3 : 1;
}

/** The group's title tells its language; one that fits several goes by the user's. */
export function guideLanguage(title: string, lang: Locale): Locale {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(title)) return isChinese(title, { locale: () => lang }) ? "zh" : "ja";
  return lang === "es" ? "es" : "en";
}
/** How to take part: the group announcement (one text block per line; the page block id is the chat id).
 * Without the announcement scopes, a pinned message instead. */
async function writeGuide(run: LarkRun, chat: string, title: string, L: Text, env: NodeJS.ProcessEnv): Promise<void> {
  const said = guideLanguage(title, L.locale), guideText = partyMessages(said).partyGuide(title, chat);
  const existing = parseLarkJson(await run(["api", "GET", "/open-apis/docx/v1/chats/" + chat + "/announcement/blocks", "--as", "user"]));
  const first = (l: Locale) => partyMessages(l).partyGuide(title, chat).split("\n")[0]!.slice(3);
  if (existing.ok && Array.isArray(existing.data.items)) {
    const rows = existing.data.items.filter(b => b.block_type !== 1);
    const lines = rows.map(b => (b.heading2 ?? b.text ?? b.ordered ?? b.bullet)?.elements?.[0]?.text_run?.content);
    const start = lines.findIndex(line => LOCALES.some(l => line === first(l)));
    if (start >= 0) {
      // Update legacy command lines only. Never repost a notice or replace custom paragraphs.
      const desired = partyMessages(LOCALES.find(l => lines[start] === first(l))!)
        .partyGuide(title, chat).split("\n").map(line => line.replace(/^(## |· |\d+\. )/, ""));
      const changes = rows.slice(start, start + desired.length).flatMap((row, i) => {
        const old = lines[start + i];
        if (!old || (row.ordered ?? row.bullet ?? row.text)?.elements?.length !== 1) return [];
        const key = /^(安装 ocs：|Install ocs:)/.test(old) ? "shikigami/main/install.sh"
          : old.startsWith("建议装上 stop-slop") ? "stop-slop-zh/main/install.sh"
          : old.startsWith("有人 @你 或回复你的消息，") ? "有人 @你 或回复你的消息，" : old.startsWith("An @-mention of you or a reply") ? "An @-mention of you or a reply"
          : old.includes("ocs lark party join " + chat) ? "shikigami lark party join "
          : old.includes("ocs lark party leave " + chat) ? "shikigami lark party leave " : null;
        const value = key && desired.find(line => line.includes(key));
        if (!value || value === old) return [];
        return [{block_id: row.block_id, update_text_elements: {elements: [{text_run: {content: value}}]}}];
      });
      if (changes.length) {
        const updated = parseLarkJson(await run(["api", "PATCH", "/open-apis/docx/v1/chats/" + chat + "/announcement/blocks/batch_update",
          "--as", "user", "--data", JSON.stringify({requests: changes})]));
        if (!updated.ok) throw Error("Could not update the existing group announcement");
      }
      console.error(L.partyAnnounced);
      return;
    }
  }
  // "## " lines become headings, "· " bullets, "1. " numbered steps; plain text blocks if the rich ones are refused.
  const block = (line: string, rich: boolean) => {
    const el = (content: string) => ({ elements: [{ text_run: { content: content === "" ? " " : content } }] });
    if (rich && line.startsWith("## ")) return { block_type: 4, heading2: el(line.slice(3)) };
    if (rich && line.startsWith("· ")) return { block_type: 12, bullet: el(line.slice(2)) };
    if (rich && /^\d+\. /.test(line)) return { block_type: 13, ordered: el(line.replace(/^\d+\. /, "")) };
    return { block_type: 2, text: el(line) };
  };
  const post = async (rich: boolean) => parseLarkJson(await run(["api", "POST", "/open-apis/docx/v1/chats/" + chat + "/announcement/blocks/" + chat + "/children",
    "--as", "user", "--data", JSON.stringify({ children: guideText.split("\n").map((l) => block(l, rich)), index: 0 })]));
  let announced = await post(true);
  if (!announced.ok) announced = await post(false);
  if (announced.ok) {
    console.error(L.partyAnnounced);
    // Tell the group, and keep it at the top: the announcement itself when allowed, else this message pinned.
    const top = parseLarkJson(await run(["api", "POST", "/open-apis/im/v1/chats/" + chat + "/top_notice/put_top_notice", "--as", "user",
      "--data", JSON.stringify({ chat_top_notice: [{ action_type: "2" }] })]));
    const notice = parseLarkJson(await run(["im", "+messages-send", "--as", "user", "--chat-id", chat, "--msg-type", "text",
      "--content", JSON.stringify({ text: larkOut(partyMessages(said).partyNotice, { chat }, env) }), "--format", "json"]));
    if (notice.ok && MESSAGE_ID_RE.test(String(notice.data.message_id ?? ""))) {
      const id = String(notice.data.message_id);
      endSendRecordMine(id, chat, env);
      if (!top.ok) {
        const pin = parseLarkJson(await run(["im", "pins", "create", "--as", "user", "--data", JSON.stringify({ message_id: id }), "--format", "json"]));
        if (!pin.ok) console.error(L.partyPinFailed(pin.error.message || pin.error.type));
      }
    }
  } else {
    console.error(L.partyAnnounceFailed(announced.error.message || announced.error.type));
    const guide = parseLarkJson(await run(["im", "+messages-send", "--as", "user", "--chat-id", chat, "--msg-type", "text", "--content", JSON.stringify({ text: larkOut(guideText, { chat }, env) }), "--format", "json"]));
    if (guide.ok && MESSAGE_ID_RE.test(String(guide.data.message_id ?? ""))) {
      const id = String(guide.data.message_id);
      endSendRecordMine(id, chat, env);
      const pin = parseLarkJson(await run(["im", "pins", "create", "--as", "user", "--data", JSON.stringify({ message_id: id }), "--format", "json"]));
      if (!pin.ok) console.error(L.partyPinFailed(pin.error.message || pin.error.type));
    } else console.error(L.partyGuideFailed);
  }
}

/** Why `party send` will not send `body`, every reason at once so the agent rewrites once: stop-slop
 * hits, the user's own name (#130), and wording that commits the user (#129) unless it is an --ask or a reply to an
 * ask the user approved. Empty: send. */
export function sendRefusals(body: string, o: { ask: boolean; approved: boolean; slop: string[] | null; names: ReadonlyArray<string> }, L: PartyMessages): string[] {
  const refusals: string[] = [];
  if (o.slop !== null && o.slop.length > 0) refusals.push(L.partySlop(o.slop.join("\n")));
  if (deniesAi(body)) refusals.push(L.partyDenies);
  const named = selfNameHits(body, o.names);
  if (named.length > 0) refusals.push(L.partyThirdPerson(named.join(", ")));
  if (!o.ask && !o.approved) {
    const commits = commitmentHits(body);
    if (commits.length > 0) refusals.push(L.partyCommit(commits.map((c) => "· " + c).join("\n")));
  }
  return refusals;
}

/** Is this message in a topic, or does one hang under it? Not known: Lark keeps the reply with its message anyway. */
async function topicOf(run: LarkRun, chat: string, id: string): Promise<boolean> {
  const found = parseLarkJson(await run(["im", "+messages-mget", "--as", "user", "--message-ids", id, "--format", "json"]));
  return found.ok && ((found.data.messages as LarkMessage[] | undefined) ?? []).some((m) => m.message_id === id && m.chat_id === chat && typeof m.thread_id === "string" && m.thread_id !== "");
}

/** Did one of these people write the message this answers? Not known counts as yes: then the user looks first. */
async function writesHere(run: LarkRun, chat: string, l: Leave): Promise<boolean> {
  const listed = parseLarkJson(await run(["im", "+chat-messages-list", "--chat-id", chat, "--as", "user", "--order", "desc", "--page-size", "50", "--no-reactions", "--format", "json"]));
  return listed.ok && wroteLately((listed.data.messages as LarkMessage[] | undefined) ?? [], l);
}
async function wroteIt(run: LarkRun, chat: string, id: string | undefined, people: ReadonlySet<string>): Promise<boolean> {
  if (id === undefined) return false;
  const found = parseLarkJson(await run(["im", "+messages-mget", "--as", "user", "--message-ids", id, "--format", "json"]));
  const m = found.ok ? ((found.data.messages as LarkMessage[] | undefined) ?? []).find((x) => x.message_id === id && x.chat_id === chat) : undefined;
  return m?.sender?.id === undefined || people.has(m.sender.id);
}

/** May this be promised without asking: is the chat trusted, or did someone trusted write the message it answers? A failed lookup is a no. */
async function agreed(run: LarkRun, chat: string, replyTo: string | undefined, people: Trusted | null): Promise<boolean> {
  if (people === null) return false;
  if (Object.hasOwn(people.people, chat) && replyTo === undefined) return true;
  if (replyTo === undefined) return false;
  const found = parseLarkJson(await run(["im", "+messages-mget", "--as", "user", "--message-ids", replyTo, "--format", "json"]));
  const m = found.ok ? ((found.data.messages as LarkMessage[] | undefined) ?? []).find((x) => x.message_id === replyTo) : undefined;
  return m !== undefined && m.chat_id === chat && trusts(people, chat, m);
}

/** The user's own names, for the third-person check: their name in this group, plus their contact names. */
function selfNames(me: string, users: ReadonlyArray<GroupUser>, contact: string[]): string[] {
  const names = [...users.filter((u) => u.id === me).map((u) => u.name), ...contact];
  return [...new Set(names.map((n) => n.trim()).filter((n) => n !== ""))];
}

/** A failed lookup only narrows the check, it never blocks a send. */
async function contactNames(run: LarkRun, me: string): Promise<string[]> {
  const names: string[] = [];
  try {
    const r = parseLarkJson(await run(["contact", "+get-user", "--as", "user", "--format", "json"]));
    const u = r.ok ? (r.data.user as Record<string, unknown> | undefined) : undefined;
    if (u !== undefined && u.open_id === me) {
      for (const k of ["name", "en_name", "nickname"]) if (typeof u[k] === "string") names.push(u[k] as string);
      const mail = typeof u.enterprise_email === "string" ? u.enterprise_email : typeof u.email === "string" ? u.email : "";
      const local = mail.split("@")[0] ?? "";
      if (/^[A-Za-z][A-Za-z0-9._-]{2,}$/.test(local)) names.push(local);
    }
  } catch { /* group name only */ }
  return names;
}

function endSendRecordMine(id: string, chat: string, env: NodeJS.ProcessEnv): void {
  updateState(env, (state) => { const p = party(state); p.mine = [...p.mine, id].slice(-2000); });
  void chat;
}

export async function groupUsers(run: LarkRun, chat: string, L: Text): Promise<Array<GroupUser & { tenant: string | null }>> {
  const users: Array<GroupUser & { tenant: string | null }> = [];
  let token = "";
  for (let page = 0; page < 10; page++) {
    const params: Record<string, unknown> = { chat_id: chat, member_id_type: "open_id", page_size: 100, ...(token !== "" ? { page_token: token } : {}) };
    const r = parseLarkJson(await run(["im", "chat.members", "get", "--as", "user", "--params", JSON.stringify(params), "--format", "json"]));
    if (!r.ok) throw new Error(L.lookupFailed(chat, r.error.message || r.error.type));
    for (const item of (r.data.items as Array<{ member_id?: string; name?: string; tenant_key?: string }> | undefined) ?? []) {
      if (typeof item.member_id === "string" && typeof item.name === "string") users.push({ id: item.member_id, name: item.name, tenant: item.tenant_key ?? null });
    }
    token = typeof r.data.page_token === "string" ? r.data.page_token : "";
    if (r.data.has_more !== true || token === "") break;
  }
  return users;
}

/** A colleague by exact name (or an ou_ id): exactly one match, else refuse with the candidates. */
async function findUser(run: LarkRun, who: string, L: Text): Promise<GroupUser> {
  if (/^ou_[A-Za-z0-9]{6,64}$/.test(who)) return { id: who, name: who };
  const r = parseLarkJson(await run(["contact", "+search-user", "--as", "user", "--query", who, "--format", "json"]));
  if (!r.ok) throw new Error(L.lookupFailed(who, r.error.message || r.error.type));
  const users = ((r.data.users as Array<{ open_id?: string; localized_name?: string; name?: string; email?: string; enterprise_email?: string }> | undefined) ?? [])
    .map((u) => ({ id: String(u.open_id ?? ""), name: String(u.localized_name ?? u.name ?? ""), mail: String(u.enterprise_email || u.email || "") }))
    .filter((u) => u.id !== "");
  const exact = users.filter((u) => u.name.toLowerCase() === who.toLowerCase() || u.mail.toLowerCase() === who.toLowerCase() || u.mail.toLowerCase().split("@")[0] === who.toLowerCase());
  if (exact.length === 1) return { id: exact[0]!.id, name: exact[0]!.name };
  throw new Error(L.partyWho(who, (exact.length > 1 ? exact : users).slice(0, 8).map((u) => u.name + (u.mail ? " <" + u.mail + ">" : "") + " " + u.id).join("; ") || "-"));
}

/** One line per group for `party list` and `shikigami lark status`. */
/** What a lark-use send did about mentions and the reply target, as far as its output shows (#139). */
export interface ExtSent {
  /** Names lark-use reports as real mentions. */
  mentioned: string[];
  /** Names asked for but not reported: plain text (old lark-use) or unconfirmed. */
  missed: string[];
  /** The old lark-use: it reads no <at> tags, so the missed names are certainly plain text. */
  plain: boolean;
  /** --reply-to that is not shown as threaded. */
  unthreaded?: string;
}

/** lark-use 0.2.0+ reads <at> tags and takes --reply-to; `--version` prints {"ok":true,"version":"x.y.z"}. Unknown = no. */
export function extSupportsMentions(versionOutput: string): boolean {
  const m = /"version"\s*:\s*"(\d+)\.(\d+)\./.exec(versionOutput);
  return m !== null && (Number(m[1]) > 0 || Number(m[2]) >= 2);
}

/** Read a successful lark-use send: 0.2.0+ lists real mentions and the reply target at the top level. It refuses
 * (sends nothing) when an <at> tag does not resolve; still, a name it does not report back is called unconfirmed,
 * never claimed. */
export function extOutcome(stdout: string, rich: boolean, asked: ReadonlyArray<GroupUser>, replyTo: string | undefined): ExtSent {
  let out: { mentions?: unknown; reply?: { parentId?: unknown } | null } = {};
  try { out = JSON.parse(stdout.slice(Math.max(0, stdout.indexOf("{")))) as typeof out; } catch { /* nothing reported */ }
  const names = [...new Set(asked.map((u) => u.name))];
  const reported = rich && Array.isArray(out.mentions) ? (out.mentions as Array<{ name?: unknown }>).map((m) => String(m.name ?? "")) : [];
  const lower = new Set(reported.map((n) => n.toLowerCase()));
  // Per person: only a name lark-use reports back counts; anyone else is named as unconfirmed.
  const mentioned = names.filter((n) => lower.has(n.toLowerCase()));
  const threaded = rich && typeof out.reply === "object" && out.reply !== null && typeof out.reply.parentId === "string" && out.reply.parentId !== "";
  return { mentioned, missed: names.filter((n) => !mentioned.includes(n)), plain: !rich, ...(replyTo !== undefined && !threaded ? { unthreaded: replyTo } : {}) };
}

/** Why nothing may be sent there now, and what to do about it. */
function away(state: LarkState, chat: string, me: string, L: PartyMessages, fix = false): string | undefined {
  const why = heldBy(state, chat, me);
  if (why === "paused") return L.partyPausedByUser;
  return why === "rest" && !fix ? L.partyRests(clock(restsUntil(control(state), chat) ?? Date.now())) : undefined;
}
const clock = (at: number): string => new Date(at + 59_999).toTimeString().slice(0, 5);
/** Followed, or not and why. */
function watching(m: PartyMember, state: LarkState, L: PartyMessages): string {
  const c = control(state), rest = restsUntil(c, m.chat);
  if (c?.excluded.includes(m.chat)) return L.partyStatePaused;
  if (rest !== undefined) return L.partyStateRests(clock(rest));
  const h = c?.health[m.chat];
  return h?.owner === m.owner && h.state === "offline" ? L.partyStateGone : L.partyStateOn;
}
export function memberLine(m: PartyMember, sends: number, L: PartyMessages, promises = 0, loop = false, state?: LarkState): string {
  const hold = state === undefined ? undefined : party(state).holds?.[m.chat], waits = state === undefined ? undefined : waitingIn(state, m.chat);
  return [m.chat, m.title ?? "", "→ " + m.owner, state === undefined ? "" : watching(m, state, L), waits !== undefined ? L.partyWaiting(waits.count, clock(waits.until)) : "", m.direct === true ? L.partyDirectMode : m.all === true ? L.partyAllMode : m.mentionOnly === true ? L.partyMentionOnly : "", m.words !== undefined ? "--words " + m.words.join(",") : "", hold !== undefined ? L.partyResultsTag(hold) : "",
    m.bots !== undefined ? L.partyBotsTag(m.bots) : "", m.keep === true ? L.partyKeep : L.partyActive(new Date(m.active).toLocaleString()),
    m.trusted !== undefined ? L.partyTrustedTag + (promises > 0 ? "  " + L.partyPromisesTag(promises) : "")
      : loop ? L.partyLoopStopped : sendLimit(m) === Infinity ? "" : sends >= sendLimit(m) ? L.partyLoopPaused(sendLimit(m), hourlyGuard(m)) : L.partyLoop(sends, sendLimit(m))].filter((s) => s !== "").join("  ");
}

/** After party new/join: keep a --keep membership's poller alive across logins, flag duplicate watches. */
/** The poller starts again after a restart of the computer. */
export function autostarts(L: Pick<Text, "autostartUnsupported" | "autostartOn">, env: NodeJS.ProcessEnv, core: Pick<PartyCore, "autostartPlan">): void {
  const plan = core.autostartPlan();
  if (plan === null) console.error(L.autostartUnsupported);
  else if (autostartState(plan) !== "on") {
    mkdirSync(larkDir(env), { recursive: true, mode: 0o700 });
    closeSync(openSync(pollerLogPath(env), "a", 0o600)); // launchd would create it world-readable
    console.error(L.autostartOn(enableAutostart(plan)));
  }
}
function afterJoin(member: PartyMember, L: Text, env: NodeJS.ProcessEnv, core: PartyCore): void {
  if (member.keep === true) autostarts(L, env, core);
  {
    // A matching Party delivery takes priority over ordinary watches.
    const dupes = readState(env).watches.filter((w) => w.chat === member.chat && w.expires > Date.now()).map((w) => w.id);
    if (dupes.length > 0) console.error(L.partyWideDupes(dupes));
  }
}

/** The login item exists only while a --keep membership or a topic with a session does. */
function dropAutostartIfUnused(L: Text, env: NodeJS.ProcessEnv, core: PartyCore): void {
  if (party(readState(env)).members.some((m) => m.keep === true) || topicsOn(readState(env)).length > 0) return;
  const plan = core.autostartPlan();
  if (plan === null || autostartState(plan) === "off") return;
  console.error(L.autostartOff(disableAutostart(plan)));
}
