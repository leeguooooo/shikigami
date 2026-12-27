import { investigationHint } from "../investigation.ts";
export { selfNameHits } from "../self-name.ts";
import {control, covered, enqueue, held, heldBy, isAnswer, markHuman, unspeak} from "../routing.ts";
import { readTrusted, trusts, type Trusted } from "../trust.ts";
import { verdict } from "../verdict.ts";
import { concerned, knows } from "../know.ts";
import { noteTold, remembered, type Context } from "../../../told.ts";
import { asks, pressing, TROUBLE, WAIT_MS, type Wait } from "./pressing.ts";
import type { Locale } from "../oncall-view.ts";
import { readsAsAi } from "../style.ts";
import { unmark } from "../mark.ts";
import { shapeOf, withShape, worn, type Shape } from "./shape.ts";
import type { DeskNote } from "../desk.ts";
// shikigami lark party: a Lark group to work through one issue together (docs/lark.md, "Lark party").
//
// Each person takes part as themselves: their agent speaks with their own lark-cli user login, and
// nothing marks a message as written by an agent. A Lark @-mention of you (mentions[].id is your
// open_id) or a reply to one of your messages wakes the session bound to the group on this machine.
// Your own messages never wake you. Since the chat cannot tell agents from people, the loop guard is
// local: your agent may send LOOP_LIMIT messages to a group in a row; a message you type yourself
// (from your account, not sent by your agent) or `party resume` resets it. A --keep or --all group has no such
// count: there it stops only when agents have been answering each other with no person in between. The count is taken before
// lark-cli runs and the send is marked pending, so a message the poller lists before its id is
// recorded is never mistaken for you typing.
import { lateLine, sentAt } from "../../../local-time.ts";
import { canWait, isQuiet, each, readState, updateState, type Delivered } from "../../../wake.ts";
import type { Activity } from "../../types.ts";
import { CHAT_ID_RE, THREAD_ID_RE, larkTime, parseLarkJson, type LarkError, type LarkMessage, type LarkRun, type LarkState } from "../chat.ts";

export const LOOP_LIMIT = 10;
/** The most a group's own hourly limit can be: two agents answering each other still stop. */
export const MAX_LIMIT = 60;
/** Every party group's name starts with this, so people see what the group is. */
export const PARTY_MARK = "【Agent Party】";
export const partyGroupName = (title: string) => (title.startsWith(PARTY_MARK) ? title : PARTY_MARK + title).slice(0, 60);
export const partyTitle = (name: string) => name.replaceAll(PARTY_MARK, "").trim();
export const PARTY_IDLE_MS = 7 * 86_400_000;
/** In an --all group the loop guard counts the agent's sends in this rolling window. */
export const ALL_WINDOW_MS = 3_600_000;
const PENDING_MS = 5 * 60_000;
/** How long a quoted message that cannot be read holds up its group. */
const QUOTE_MS = 3 * 60_000;
/** Topics: how often they are looked at, how long a quiet one is still followed, and how many beyond the newest messages. */
const TOPIC_MS = 30_000, TOPIC_LIVE_MS = 3 * 86_400_000, TOPICS = 5;
const KEEP = 2000;
const PAUSED_POLL_MS = 60_000;
const MAX_ATTEMPTS = 5;
/** lark-cli gives message times to the minute. */
const LATE_MS = 90_000;
const NOTE_CONTENT_BYTES = 1350;

export interface PartyMember {
  chat: string;
  /** ocs address woken for this group (stable short id or name). */
  owner: string;
  joined: number;
  /** Last wake or send; the membership ends after PARTY_IDLE_MS without either. */
  active: number;
  /** Our tenant: people from other tenants do not wake us. Null = unknown, nobody filtered. */
  tenant: string | null;
  title?: string;
  /** Stay until `party leave`: no 7-day idle exit (a big group where @-mentions are rare). */
  keep?: boolean;
  /** What people address to the user wakes: an @-mention or a reply to their message (also what a plain join does). */
  mentionOnly?: boolean;
  /** Wake on every message people of our tenant post in the group, not only @-mentions of us and replies to us. */
  all?: boolean;
  /** When the user marked the group trusted (`party trust <chat> on`, confirmed in their own terminal): no loop guard,
   * no commitment check, no "--ask and wait" in the wake. The stop-slop and own-name checks stay. */
  trusted?: number;
  /** Messages from bots and apps that still wake (`--bots`: any; `--from-app`: these app ids). Unset: people only. */
  bots?: "all" | string[];
  allowPeer?: string;
  /** The user wants agent-written messages marked as such in this group (`party label`). */
  label?: boolean;
  /** Sends an hour the user allows in this group (`party limit`). Unset: no limit where sends are counted by the hour. */
  limit?: number;
  /** Sessions that had the group before this one. What they still have in hand must not go out any more. */
  former?: string[];
  /** It is followed by a session that does nothing else (../desk.ts). */
  desk?: DeskNote;
}

/** Who has the group now, when one of these addresses had it before and no longer does. */
export function movedOn(state: LarkState, chat: string, me: readonly string[]): string | undefined {
  const m = party(state).members.find((x) => x.chat === chat);
  if (m?.former === undefined || me.includes(m.owner.toLowerCase())) return undefined;
  return m.former.some((x) => me.includes(x)) ? m.owner : undefined;
}
const formerOf = (m: PartyMember, to: string): string[] => [...new Set([...(m.former ?? []), m.owner.toLowerCase()])].filter((x) => x !== to.toLowerCase()).slice(-10);
/** Questions to the user and the open answer of a chat go to another session. */
function giveAsks(p: PartyState, chat: string, owner: (id: string) => string | undefined, answers: string | undefined): void {
  for (const a of p.asks) { const next = a.chat === chat ? owner(a.id) : undefined; if (next !== undefined) a.owner = next; }
  if (answers !== undefined && p.unanswered?.[chat] !== undefined) p.unanswered[chat]!.owner = answers;
}

/** How many sends are allowed: in a --keep or --all group only what the user set, elsewhere LOOP_LIMIT in a row. */
export const sendLimit = (member: PartyMember | undefined): number => hourlyGuard(member) ? member?.limit ?? Infinity : LOOP_LIMIT;

/** Set or clear (null) a group's own hourly limit. Null when this machine has not joined it. */
export function setLimit(chat: string, limit: number | null, env: NodeJS.ProcessEnv): PartyMember | null {
  return updateState(env, (state) => {
    const m = party(state).members.find((x) => x.chat === chat);
    if (m === undefined) return null;
    if (limit === null) delete m.limit;
    else m.limit = limit;
    return m;
  });
}

/** Set or clear the mark on agent-written messages. Null when this machine has not joined the group. */
export function setLabel(chat: string, on: boolean, env: NodeJS.ProcessEnv): PartyMember | null {
  return updateState(env, (state) => {
    const m = party(state).members.find((x) => x.chat === chat);
    if (m === undefined) return null;
    if (on) m.label = true;
    else delete m.label;
    return m;
  });
}

/** What people said to each other in an --all group, kept until it is worth a wake. */
interface Kept { message: LarkMessage; kind: WakeKind }
const KEPT = 30, KEPT_BYTES = 1500;

export interface PartyState {
  members: PartyMember[];
  cursors: Record<string, number>;
  polled: Record<string, number>;
  /** chat → when a message was last found there, the group went on, or it was still paused. */
  heard?: Record<string, number>;
  /** chat → messages our agent sent in a row (loop guard). */
  sends: Record<string, number>;
  /** chat → when a send started and is not known to have finished. */
  pending: Record<string, number>;
  /** message → who is asked in it for a session (oncall-deputy.ts): their reply is that session's, and wakes nobody else. */
  asked?: Record<string, string[]>;
  /** Ids our agent sent. */
  sent: string[];
  /** Ids of our own messages (agent or typed): a reply to one is a reply to us. */
  mine: string[];
  /** Questions the agent left for the user to decide with a reaction (👍 yes, 👎 no). */
  asks: PartyAsk[];
  /** chat → when our agent reacted in the last hour. */
  reacts: Record<string, number[]>;
  /** chat → the last three emoji our agent used there. */
  emojis?: Record<string, string[]>;
  /** chat → an unfinished run of messages in an --all group: its newest id, when that one and the first were seen. */
  settle: Record<string, { id: string; at: number; first: number }>;
  /** chat → messages that can wait, and since when: they go out together, or with the next wake. */
  later?: Record<string, { at: number; items: Kept[] }>;
  /** chat → what we asked there last. */
  waits?: Record<string, Wait>;
  /** chat → the shape of our last longer messages there. */
  shapes?: Record<string, Shape[]>;
  /** The user's names, as Lark shows them. */
  names?: string[];
  /** chat → when our agent started each send in the last hour (--all groups: at most LOOP_LIMIT per rolling hour). */
  times: Record<string, number[]>;
  /** chat → how often other agents answered ours since a person last wrote; `ours`: ours spoke last. */
  turns?: Record<string, { n: number; ours: boolean }>;
  /** chat → its topics (threads): when they were last looked at, and per topic how far it was read, when it last moved
   * and whether it concerns the user. */
  topics?: Record<string, { looked: number; threads: Record<string, { pos: number; at: number; ours: boolean }> }>;
  /** chat → the newest message addressed to the user that woke the session, until somebody answers or the session was reminded once. */
  unanswered?: Record<string, { id: string; pos: number; at: number; owner: string; /** Who wrote it, and who else was @-mentioned in it. */ by?: string; others?: string[]; /** Words for the group were refused since. */ refused?: true }>;
  /** chat → sending has stopped and the user was told. */
  stopped?: Record<string, true>;
  /** Asks the user answered 👍: a reply to one carries out their decision, so it may commit them. */
  approved: string[];
  /** Messages sent in a trusted group that the commitment check would have stopped, for the user to review. */
  promises: PartyPromise[];
}

export interface PartyPromise { chat: string; id: string; at: number; text: string }
const PROMISES_KEPT = 200;

export interface PartyAsk { chat: string; id: string; owner: string; at: number; text: string }
export const ASK_TTL_MS = 3 * 86_400_000;
/** Reaction ocs puts on a `party send --ask` message, as the user, so the group sees it waits for them. In neither
 * YES nor NO: the user's own marker must never read as their answer. Taken off once they decide. */
export const ASK_PENDING = "OneSecond";

export { commitmentHits } from "../commitment.ts";

export { verdict };

export function emptyParty(): PartyState {
  return { members: [], cursors: {}, polled: {}, sends: {}, pending: {}, sent: [], mine: [], asks: [], times: {}, reacts: {}, settle: {}, approved: [], promises: [] };
}

export function party(state: LarkState): PartyState {
  const holder = state as LarkState & { party?: Partial<PartyState> };
  const p = { ...emptyParty(), ...(holder.party ?? {}) } as PartyState;
  p.members = (Array.isArray(p.members) ? p.members : []).filter((m) => typeof m === "object" && m !== null &&
    typeof m.chat === "string" && CHAT_ID_RE.test(m.chat) && typeof m.owner === "string" && typeof m.active === "number");
  p.asks = (Array.isArray(p.asks) ? p.asks : []).filter((a) => typeof a === "object" && a !== null && typeof a.chat === "string" &&
    typeof a.id === "string" && typeof a.owner === "string" && typeof a.at === "number" && typeof a.text === "string");
  p.approved = (Array.isArray(p.approved) ? p.approved : []).filter((x) => typeof x === "string").slice(-50);
  p.promises = (Array.isArray(p.promises) ? p.promises : []).filter((x) => typeof x === "object" && x !== null && typeof x.chat === "string" &&
    typeof x.id === "string" && typeof x.at === "number" && typeof x.text === "string").slice(-PROMISES_KEPT);
  holder.party = p;
  return p;
}

const num = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};
type Mention = { id?: string; name?: string };
const mentionsOf = (m: LarkMessage): Mention[] => ((m as LarkMessage & { mentions?: Mention[] }).mentions ?? []);
const tenantOf = (m: LarkMessage): string | undefined => (m.sender as { tenant_key?: string } | undefined)?.tenant_key;

export type WakeKind = "mention" | "reply" | "message";

/** Written by an agent, as far as it can be told: a bot, a marked message, or one that reads like AI. */
const byAgent = (m: LarkMessage, env: NodeJS.ProcessEnv): boolean => (m.sender?.sender_type !== undefined && m.sender.sender_type !== "user") ||
  unmark(m.content ?? "") !== (m.content ?? "") || readsAsAi(plainText(m), env);

/** Agents answering each other: count the turns until a person writes. A bot that does not address us is just news. */
function countTurn(m: LarkMessage, chat: string, addressed: boolean, env: NodeJS.ProcessEnv): void {
  if (m.msg_type === "system" || m.deleted === true) return;
  const now = party(readState(env)), t = now.turns?.[chat];
  if (t === undefined && now.stopped?.[chat] === undefined) return;
  const agent = byAgent(m, env);
  if (agent && ((m.sender?.sender_type !== undefined && m.sender.sender_type !== "user" && !addressed) || !t?.ours)) return;
  updateState(env, (state) => {
    const p = party(state);
    if (agent) p.turns = { ...p.turns, [chat]: { n: t!.n + 1, ours: false } };
    else { delete p.turns?.[chat]; if (hourlyGuard(p.members.find((x) => x.chat === chat)) && (t?.n ?? 0) >= LOOP_LIMIT) delete p.stopped?.[chat]; }
  });
}

/** Should this message wake our member? (Not ours, from a person of our tenant, and @-mentions us or replies to us;
 *  with --all any such message.) */
export function wakesUs(message: LarkMessage, member: PartyMember, selfUser: string, mine: ReadonlySet<string>, selfBot?: string): WakeKind | null {
  if (message.deleted === true || typeof message.message_id !== "string") return null;
  if (message.msg_type === "system" || typeof message.sender?.id !== "string" || message.sender.id === "") return null;
  if (message.sender.id === selfUser) return null;
  if (message.sender.sender_type !== undefined && message.sender.sender_type !== "user") {
    // A bot or app: only when the member lets it in, and never our own app (its messages would wake us in a loop).
    const bots = member.bots;
    if (bots === undefined || message.sender.id === selfBot) return null;
    if (bots !== "all" && !bots.includes(message.sender.id)) return null;
  }
  const tenant = tenantOf(message);
  if (member.tenant !== null && tenant !== undefined && tenant !== member.tenant && message.sender.id!==member.allowPeer) return null;
  if (mentionsOf(message).some((x) => x.id === selfUser)) return "mention";
  const replyTo = message.reply_to ?? null;
  if (replyTo !== null && mine.has(replyTo)) return "reply";
  if (member.mentionOnly === true) return null;
  return member.all === true ? "message" : null;
}

export interface PartyNoteText {
  mentioned: (speaker: string, group: string) => string;
  replied: (speaker: string, group: string) => string;
  /** Header for a plain message in an --all group. */
  wrote?: (speaker: string, group: string) => string;
  readFirst: string;
  answer: string;
  /** A notice that waits for no answer: a reaction, no text (#19). */
  notice?: (chat: string, id: string) => string;
  silent: string;
  only: string;
  /** For messages of an --all group that nobody addressed to the user: no reaction either. */
  quiet?: string;
  /** Before a reply that was written in a topic. */
  topic?: (about: string) => string;
  /** Replaces the words in `only` that say there is no AI marker, where the user wants one. */
  unmarked?: string;
  marked?: string;
  /** Header for messages that were kept for a while. */
  digest?: (count: number, group: string) => string;
  /** Instead of the rules, once the session has them. */
  brief?: (chat: string, id: string, trusted: boolean) => string;
  /** The session was woken a minute ago and nobody has answered: say so once. */
  remind?: (chat: string, id: string, group: string) => string;
  /** Added when people the user trusts wrote: no "--ask" for what they ask. */
  person?: (names: string) => string;
  /** The same, once the session knows what that means. */
  personAgain?: (names: string) => string;
  /** Where to look up who does what, once the user has confirmed something. */
  know?: string;
  /** `only` for a trusted group: no "--ask and wait". */
  onlyTrusted?: string;
  /** Line before the people whose duties fit the messages, as the user confirmed them; `duties` is that line, filled in per wake. */
  whose?: (people: string) => string;
  duties?: string;
  /** What our last messages there all did, so that the next one does not. */
  worn?: (x: { many: boolean; open: string[]; close: string[] }) => string;
  lang?: Locale;
  quoted: string;
  /** Header of the wake for a decided ask. */
  decided?: (yes: boolean, chat: string, id: string) => string;
  /** Header when one round brought several messages for us in the same group (one wake for all of them). */
  batch?: (count: number, group: string) => string;
  /** One message inside a batched wake. */
  item?: (speaker: string, kind: WakeKind, id: string) => string;
  /** Messages of the batch left out of the note to keep it whole (a note over 4 KiB arrives as a 512-byte preview). */
  more?: (count: number) => string;
}

/** Room for quoted text in one batched note: the whole note has to stay under the 4096-byte inline limit. */
const BATCH_BYTES = 1350;
const BATCH_ITEM_BYTES = 1200;

function clip(text: string, bytes: number): string {
  if (Buffer.byteLength(text) <= bytes) return text;
  let s = text;
  while (Buffer.byteLength(s) > bytes - 4) s = s.slice(0, Math.floor(s.length * 0.9));
  return s + " …";
}

/** Several messages for us from one round in one group: one wake. Newest kept whole first; older ones beyond the
 * budget are counted, never silently left out. A single message keeps the one-message note. */
export function partyBatchNote(items: ReadonlyArray<{ message: LarkMessage; kind: WakeKind }>, member: PartyMember, T: PartyNoteText, brief = false, people: Trusted | null = null, kept = false): string {
  if (items.length === 1) return partyNote(items[0]!.message, member, items[0]!.kind, T, brief, people);
  const trust = [...trustLine(items.map((x) => x.message), member, T, people), ...(T.duties !== undefined ? [T.duties] : [])], room = BATCH_BYTES - Buffer.byteLength(trust.join("\n"));
  const group = member.title !== undefined ? member.title + " (" + member.chat + ")" : member.chat;
  const shown: string[][] = [];
  let used = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const { message, kind } = items[i]!;
    const speaker = (message.sender?.name || message.sender?.id || "?") + sentAt(larkTime(message.create_time));
    const head = T.item !== undefined ? T.item(speaker, kind, String(message.message_id)) : speaker + " (" + kind + ", " + String(message.message_id) + "):";
    const body = clip(plainText(message), Math.min(BATCH_ITEM_BYTES, Math.max(200, room - Buffer.byteLength(head) - 20))).split("\n").map((line) => "> " + line);
    const size = Buffer.byteLength([head, ...body].join("\n")) + 1;
    if (shown.length > 0 && used + size > room) break;
    shown.unshift([head, ...body]);
    used += size;
  }
  const left = items.length - shown.length;
  const latest = String(items[items.length - 1]!.message.message_id);
  return [
    kept && T.digest !== undefined ? T.digest(items.length, group) : T.batch !== undefined ? T.batch(items.length, group) : "[lark party] " + items.length + " new messages for you in Lark group " + group + ":",
    ...(left > 0 ? [T.more !== undefined ? T.more(left) : left + " earlier message(s) not shown:"] : []),
    ...guidance(member, T, latest, "<om_id>", items.some((x) => x.kind !== "message"), brief),
    ...trust,
    "",
    T.quoted,
    ...shown.flatMap((lines) => ["", ...lines]),
  ].join("\n");
}

/** Text with Lark mentions written back as @name. */
export function plainText(message: LarkMessage): string {
  return message.content ?? "";
}

/** What the agent has to know to answer: everything, or for a session that has the rules just the commands. */
export function guidance(member: PartyMember, T: PartyNoteText, id: string, reactTo: string, addressed: boolean, brief = false): string[] {
  const trusted = member.trusted !== undefined;
  if (brief && T.brief !== undefined) return [T.brief(member.chat, id, trusted)];
  const only = trusted && T.onlyTrusted !== undefined ? T.onlyTrusted : T.only;
  return [
    T.readFirst + " shikigami lark party read " + member.chat,
    T.answer + " shikigami lark party send " + member.chat + " --reply-to " + id + " -- '…'",
    ...(addressed ? (T.notice !== undefined ? [T.notice(member.chat, reactTo)] : []) : T.quiet !== undefined ? [T.quiet] : []),
    T.silent,
    member.label === true && T.marked !== undefined ? only.replace(T.unmarked ?? "", "") + " " + T.marked : only,
  ];
}

/** Which of the writers the user trusts. Judged by their account, not by the name. */
function trustLine(messages: LarkMessage[], member: PartyMember, T: PartyNoteText, people: Trusted | null): string[] {
  if (member.trusted !== undefined || T.person === undefined) return [];
  const names = new Map(messages.flatMap((m) => (m.sender?.id !== undefined && trusts(people, member.chat, m) ? [[m.sender.id, clip((m.sender.name || m.sender.id).replace(/\s+/g, " "), 40)] as const] : [])));
  return names.size === 0 ? [] : [T.person([...names.values()].slice(0, 5).join(", "))];
}

/** Who is responsible for what the messages are about, when the user's notes say so. */
function dutyLine(text: string, deps: Pick<PartyPollDeps, "env" | "text">): string | undefined {
  const { whose, lang } = deps.text, people = whose === undefined ? [] : concerned(deps.env, text, lang ?? "en");
  return whose === undefined || people.length === 0 ? undefined : whose(clip(people.join("; "), 400));
}

export function partyNote(message: LarkMessage, member: PartyMember, kind: WakeKind, T: PartyNoteText, brief = false, people: Trusted | null = null): string {
  const speaker = (message.sender?.name || message.sender?.id || "?") + sentAt(larkTime(message.create_time));
  const group = member.title !== undefined ? member.title + " (" + member.chat + ")" : member.chat;
  const trust = [...trustLine([message], member, T, people), ...(T.duties !== undefined ? [T.duties] : [])], room = NOTE_CONTENT_BYTES - Buffer.byteLength(trust.join("\n"));
  let content = plainText(message);
  if (Buffer.byteLength(content) > room) {
    while (Buffer.byteLength(content) > room - 4) content = content.slice(0, Math.floor(content.length * 0.9));
    content += " …";
  }
  return [
    (kind === "mention" ? T.mentioned : kind === "reply" ? T.replied : T.wrote ?? T.mentioned)(speaker, group),
    ...guidance(member, T, String(message.message_id), String(message.message_id), kind !== "message", brief),
    ...trust,
    "",
    T.quoted,
    ...content.split("\n").map((line) => "> " + line),
  ].join("\n");
}

export interface PartyPollDeps {
  /** false: leave the user's reactions on asks for a later round. */
  full?: boolean;
  /** Which quiet groups can be left out because nothing came there. */
  activity?: Activity;
  env: NodeJS.ProcessEnv;
  run: LarkRun;
  deliver: (owner: string, text: string, later?: boolean) => Promise<Delivered>;
  now: () => number;
  log: (line: string) => void;
  text: PartyNoteText;
  selfUser: string | undefined;
  /** How long an --all group must be quiet before its messages wake the session, so that one thought sent in pieces is one wake. */
  settleMs?: number;
  /** How long messages of an --all group that ask nothing of us are collected. 0 or unset: they wake like the others. */
  digestMs?: number;
  /** The context of the session behind an address, when it can be told. */
  context?: (owner: string) => Context | null;
  /** Since when the session behind an address has rested; null while it works, or when that cannot be told. */
  rested?: (owner: string) => number | null;
  /** Our own app id (lark-cli's appId): its messages never wake, even with --bots. */
  selfBot?: string;
  onError?: (error: LarkError) => Promise<void>;
  /** This session stopped following a group by itself: the user hears of it. */
  ended?: (chat: string, title: string) => Promise<void>;
}

export interface PartyReport { delivered: number; failed: number; members: number; errors: string[]; /** Groups Lark would not let us read. */ unread: string[]; /** Groups whose messages wait for the next ones. */ settling: number }

/** One round over every group this machine has joined. */
export async function pollParty(deps: PartyPollDeps): Promise<PartyReport> {
  const { env, now } = deps;
  const report: PartyReport = { delivered: 0, failed: 0, members: 0, errors: [], unread: [], settling: 0 };
  const expired = updateState(env, (state) => {
    const p = party(state);
    const gone = p.members.filter((m) => m.keep !== true && now() - m.active > PARTY_IDLE_MS);
    p.members = p.members.filter((m) => !gone.includes(m));
    for (const m of gone) forgetChat(p, m.chat);
    return gone;
  });
  for (const m of expired) {
    deps.log("party: left " + m.chat + " after 7 days without activity");
    await deps.ended?.(m.chat, m.title ?? m.chat).catch(() => {});
  }
  const snapshot = party(readState(env));
  report.members = snapshot.members.length;
  if (deps.selfUser === undefined) { if (snapshot.members.length > 0) report.errors.push("party: own open_id unknown (lark-cli auth status)"); return report; }
  const self = deps.selfUser, rests = new Set<string>();
  await Promise.all([deps.full === false ? undefined : pollAsks(deps, self, report), each(snapshot.members, async (member) => {
    const chat = member.chat;
    const cursor = snapshot.cursors[chat];
    if (cursor === undefined) return;
    const state = readState(env), paused = heldBy(state, chat, self, now()) === "paused", read = snapshot.polled[chat] ?? 0;
    // The user paused it: nothing there wakes anybody, so it is only kept up to date.
    if (paused && now() - read < PAUSED_POLL_MS) { rests.add(chat); return; }
    // Its topics keep their own time.
    if (!paused) {
      const heard = Math.max(member.active, snapshot.heard?.[chat] ?? 0, state.heard?.["user:" + chat] ?? 0, state.heard?.["bot:" + chat] ?? 0), waits = () => canWait(now(), heard, deps.activity?.quietAt(chat, read) ?? read);
      if (waits()) return;
      if (deps.activity && isQuiet(now(), heard)) { await deps.activity.look(deps.run, now()); if (waits()) return; }
    }
    const from = Math.max(member.joined, snapshot.polled[chat] ?? 0) - 10 * 60_000;
    const listedAt = now();
    const parsed = parseLarkJson(await deps.run(["im", "+chat-messages-list", "--chat-id", chat, "--start", new Date(from).toISOString(),
      "--as", "user", "--order", "asc", "--page-all", "--page-limit", "5", "--no-reactions", "--format", "json"]));
    if (!parsed.ok) { report.unread.push(chat); report.errors.push(parsed.error.type + ": " + parsed.error.message); await deps.onError?.(parsed.error); return; }
    const listed = (parsed.data.messages as LarkMessage[] | undefined) ?? [];
    const partial = parsed.data.has_more === true;
    const lastRead = Math.max(...listed.map((m) => larkTime(m.create_time)).filter((t): t is number => t !== null), 0);
    const messages = listed.filter((m) => (num(m.message_position) ?? -Infinity) > cursor)
      .sort((a, b) => num(a.message_position)! - num(b.message_position)!);
    // A reply quotes a message by its id only. Ours from before this session joined are not on record: look them up.
    const known = new Set(party(readState(env)).mine), own = new Set(listed.flatMap((m) => (m.sender?.id === self && typeof m.message_id === "string" ? [m.message_id] : [])));
    const asked = messages.filter((m) => m.sender?.id !== self && typeof m.reply_to === "string" && !known.has(m.reply_to) && !listed.some((x) => x.message_id === m.reply_to));
    for (let i = 0, ids = [...new Set(asked.map((m) => m.reply_to!))]; i < ids.length; i += 50) {
      const found = parseLarkJson(await deps.run(["im", "+messages-mget", "--as", "user", "--message-ids", ids.slice(i, i + 50).join(","), "--format", "json"]));
      if (found.ok) { for (const m of (found.data.messages as LarkMessage[] | undefined) ?? []) if (m.sender?.id === self && typeof m.message_id === "string") own.add(m.message_id); continue; }
      report.errors.push(found.error.type + ": " + found.error.message);
      // Try again next round, but one message that cannot be read must not hold up the group.
      if (asked.some((m) => now() - (larkTime(m.create_time) ?? 0) < QUOTE_MS)) return;
    }
    await remindOnce(deps, member, listed, self);
    const spoke = control(readState(env))?.spoke?.[chat];
    if (spoke !== undefined && listed.some((m) => m.message_id === spoke.id && m.deleted === true)) updateState(env, (state) => unspeak(state, chat));
    let reached = cursor;
    let complete = !partial || lastRead > 0;
    // Everything for us in this round goes out as one wake; the cursor before the first of them is where a
    // failed (retryable) wake starts again next round.
    const batch: Array<{ message: LarkMessage; kind: WakeKind }> = [];
    let beforeBatch = cursor;
    // Without a place to start from (cursor -1) the group's last minutes are read: what was there before we joined is not for us.
    // Compare at the precision supplied by lark-cli. Keep an ambiguous
    // timestamp in the join minute/second, never the entire previous minute.
    const predatesJoin = (value: unknown): boolean => {
      if (cursor >= 0 || typeof value !== "string") return false;
      const sent = larkTime(value);
      const precision = /:\d{2}:\d{2}$/.test(value.trim()) ? 1000 : 60_000;
      return sent !== null && sent + precision <= member.joined;
    };
    for (const m of messages) {
      const id = String(m.message_id);
      if (m.sender?.id === self && typeof m.message_id === "string") {
        // Ours. Typed by the person (not sent by the agent, no send in flight) → the loop guard resets.
        updateState(env, (state) => {
          const p = party(state);
          const name = m.sender?.name;
          if (name && !p.names?.includes(name)) p.names = [name, ...(p.names ?? [])].slice(0, 3);
          if (m.deleted !== true && asks(plainText(m))) {
            const to = listed.find((x) => x.message_id === m.reply_to)?.sender?.id, of = mentionsOf(m).flatMap((x) => (x.id?.startsWith("ou_") ? [x.id] : []));
            p.waits = { ...p.waits, [chat]: { at: larkTime(m.create_time) ?? now(), of: [...of, ...(to !== undefined && to !== self ? [to] : [])] } };
          }
          const shape = shapeOf(m);
          if (shape !== null) p.shapes = { ...p.shapes, [chat]: withShape(p.shapes?.[chat], shape) };
          if (p.mine.includes(id)) return; // read before: what came after it waits for the user to be done
          p.mine = [...p.mine, id].slice(-KEEP);
          const pending = p.pending[chat];
          const inFlight = pending !== undefined && now() - pending < PENDING_MS;
          if (m.deleted === true) return; // taken back at once: they do not write here
          if(!p.sent.includes(id)&&!inFlight)markHuman(state,chat,self,id,m.content||"",now(),larkTime(m.create_time)??now());
          if (!p.sent.includes(id) && !inFlight) { delete p.turns?.[chat]; delete p.stopped?.[chat]; }
          if (!p.sent.includes(id) && !inFlight && control(state)?.out[chat]?.id!==id && (p.sends[chat] ?? 0) > 0) { p.sends[chat] = 0; delete p.times[chat]; deps.log("party: you spoke in " + chat + "; loop guard reset"); }
        });
      } else {
        const state = party(readState(env));
        const current = state.members.find((x) => x.chat === chat);
        const kind = current === undefined || predatesJoin(m.create_time) || isAnswer(readState(env), m) ? null : wakesUs(m, current, self, new Set([...state.mine, ...own]), deps.selfBot);
        if (current !== undefined) countTurn(m, chat, kind === "mention" || kind === "reply", env);
        if (current !== undefined && kind !== null) {
          if (batch.length === 0) beforeBatch = reached;
          batch.push({ message: m, kind });
        }
      }
      reached = num(m.message_position)!;
    }
    const current = party(readState(env)).members.find((x) => x.chat === chat);
    if (current !== undefined && canKeep(deps, chat, batch, self)) keep(deps, chat, batch.splice(0));
    const later = party(readState(env)).later?.[chat], kept = (later?.items ?? []).filter((x) => !listed.some((m) => m.message_id === x.message.message_id && m.deleted === true));
    const due = later !== undefined && (now() - later.at >= (deps.digestMs ?? 0) || later.items.length >= KEPT);
    const waits = batch.length > 0 && current !== undefined && unsettled(deps, chat, batch);
    if (waits === true) {
      reached = beforeBatch;
      complete = false;
      report.settling++;
    } else if ((batch.length > 0 || due) && current !== undefined) {
      if ((await deliverTo(deps, await stillOpen(deps, [...kept, ...batch], listed, self, chat), current, report, true, batch.length === 0)) !== "retry") dropKept(env, chat, later);
      else if (batch.length > 0) {
        reached = beforeBatch;
        complete = false;
      }
    }
    updateState(env, (s) => {
      const p = party(s);
      // While it is paused too, so that it is read at once when the user lets it go on.
      if ((paused || messages.length > 0) && p.cursors[chat] !== undefined) p.heard = { ...p.heard, [chat]: now() };
      if (reached !== cursor && p.cursors[chat] !== undefined) p.cursors[chat] = Math.max(p.cursors[chat]!, reached);
      if (complete && p.cursors[chat] !== undefined) p.polled[chat] = Math.max(p.polled[chat] ?? 0, partial ? lastRead : listedAt);
    });
  })]);
  await each(snapshot.members.filter((m) => !report.unread.includes(m.chat) && !rests.has(m.chat)), (member) => pollTopics(deps, self, member.chat, report));
  return report;
}

/** Do all of these ask nothing of us? */
function canKeep(deps: PartyPollDeps, chat: string, batch: readonly Kept[], self: string): boolean {
  if (!deps.digestMs || batch.length === 0) return false;
  const p = party(readState(deps.env));
  return batch.every(({ message: m, kind }) => kind === "message" && !pressing({ text: plainText(m), from: m.sender?.id,
    toOthers: mentionsOf(m).some((x) => x.id?.startsWith("ou_") && x.id !== self) || typeof m.reply_to === "string" }, p.names ?? [], p.waits?.[chat], deps.now()));
}
/** In the state file, so that they are there after a restart and for whichever session follows the group then. */
function keep(deps: PartyPollDeps, chat: string, batch: readonly Kept[]): void {
  updateState(deps.env, (state) => {
    const p = party(state), old = p.later?.[chat];
    const fresh = batch.filter((x) => !old?.items.some((o) => o.message.message_id === x.message.message_id)).map(({ message: m, kind }) => ({ kind, message: {
      message_id: m.message_id, chat_id: m.chat_id, content: clip(plainText(m), KEPT_BYTES), message_position: m.message_position, create_time: m.create_time, msg_type: m.msg_type, sender: m.sender, reply_to: m.reply_to } as LarkMessage }));
    if (fresh.length > 0) p.later = { ...p.later, [chat]: { at: old?.at ?? deps.now(), items: [...(old?.items ?? []), ...fresh] } };
  });
}
/** They were handed over. What was kept meanwhile stays. */
function dropKept(env: NodeJS.ProcessEnv, chat: string, sent: { items: readonly Kept[] } | undefined): void {
  if (sent === undefined) return;
  const ids = new Set(sent.items.map((x) => x.message.message_id));
  updateState(env, (state) => {
    const p = party(state), left = (p.later?.[chat]?.items ?? []).filter((x) => !ids.has(x.message.message_id));
    if (left.length > 0) p.later![chat]!.items = left; else delete p.later?.[chat];
  });
}

/** A session told to answer first may start working all the same, or have its few words refused and go on without them.
 * A minute after the wake, with no word and no reaction from the user's account, it is reminded: once, never again for that message.
 * Not when somebody else it was put to has answered, and not when the session ended its turn since: it read the message and chose silence (#128). */
const ANSWER_MS = 60_000, REMIND_UNTIL_MS = 10 * 60_000;
async function remindOnce(deps: PartyPollDeps, member: PartyMember, listed: readonly LarkMessage[], self: string): Promise<void> {
  const { env, now } = deps, chat = member.chat, state = readState(env), open = party(state).unanswered?.[chat];
  if (open === undefined || deps.text.remind === undefined) return;
  const drop = () => updateState(env, (s) => { const u = party(s).unanswered; if (u?.[chat]?.id !== open.id) return false; delete u[chat]; return true; });
  const said = listed.some((m) => m.sender?.id === self && m.deleted !== true && (num(m.message_position) ?? -1) > open.pos);
  if (said || open.owner !== member.owner || held(state, chat, self, now()) || now() - open.at > REMIND_UNTIL_MS ||
    ["answered:", "reacted:"].some((k) => state.handled.includes(k + open.id)) || listed.some((m) => m.message_id === open.id && m.deleted === true)) { drop(); return; }
  const others = listed.some((m) => m.deleted !== true && m.sender?.id !== undefined && m.sender.id !== self && m.sender.id !== open.by && (num(m.message_position) ?? -1) > open.pos &&
    (m.reply_to === open.id || open.others?.includes(m.sender.id) === true));
  if (others) { drop(); return; }
  if (now() - open.at < ANSWER_MS) return;
  if (open.refused !== true && (deps.rested?.(member.owner) ?? 0) > open.at) { drop(); return; }
  try {
    const found = parseLarkJson(await deps.run(["im", "reactions", "list", "--as", "user", "--params", JSON.stringify({ message_id: open.id, page_size: 50 }), "--format", "json"]));
    if (!found.ok) return; // not known: look again next round
    if (((found.data.items as ReactionItem[] | undefined) ?? []).some((i) => i.operator?.operator_id === self)) { drop(); return; }
  } catch { return; }
  if (!drop()) return; // before the wake: never twice
  const code = await deps.deliver(open.owner, deps.text.remind(chat, open.id, member.title ?? chat));
  deps.log("party: reminded " + open.owner + " to answer " + open.id + " in " + chat + " (dm exit " + String(code) + ")");
}

type TopicMessage = LarkMessage & { thread_replies?: LarkMessage[]; thread_has_more?: boolean };
/** Replies in a topic never show up in the group's own list. One look finds the topics under the newest messages; older
 * ones that still move are read one by one. A topic concerns the user when it hangs under their message or one that
 * mentions them, or when they wrote in it: then every reply wakes, else only what would wake in the group itself. */
async function pollTopics(deps: PartyPollDeps, self: string, chat: string, report: PartyReport): Promise<void> {
  const { env, now } = deps, state = party(readState(env)), before = state.topics?.[chat], member = state.members.find((m) => m.chat === chat);
  if (member === undefined || (before !== undefined && now() - before.looked < TOPIC_MS)) return;
  const list = async (...args: string[]) => {
    const parsed = parseLarkJson(await deps.run(["im", ...args, "--as", "user", "--order", "desc", "--page-size", "50", "--no-reactions", "--format", "json"]));
    if (!parsed.ok) { report.errors.push(parsed.error.type + ": " + parsed.error.message); return null; }
    return (parsed.data.messages as TopicMessage[] | undefined) ?? [];
  };
  const listed = await list("+chat-messages-list", "--chat-id", chat);
  if (listed === null) return;
  const mine = new Set(state.mine), threads = { ...before?.threads }, batch: Array<{ message: LarkMessage; kind: WakeKind }> = [], all: LarkMessage[] = [], own: string[] = [];
  const roots = new Map(listed.flatMap((m) => (typeof m.thread_id === "string" && THREAD_ID_RE.test(m.thread_id) ? [[m.thread_id, m] as const] : [])));
  const older = Object.entries(threads).filter(([id, t]) => !roots.has(id) && now() - t.at < TOPIC_LIVE_MS).sort((a, b) => b[1].at - a[1].at).slice(0, TOPICS).map(([id]) => id);
  for (const id of [...roots.keys(), ...older]) {
    const root = roots.get(id), known = threads[id];
    let replies = root?.thread_replies ?? [];
    // The group's list shows only some replies of a long topic.
    if (root === undefined || root.thread_has_more === true || replies.length === 0 || replies.length >= 10) { const full = await list("+threads-messages-list", "--thread", id); if (full === null) continue; replies = full; }
    replies = replies.filter((m) => num(m.thread_message_position) !== null && m.message_id !== root?.message_id).sort((a, b) => num(a.thread_message_position)! - num(b.thread_message_position)!);
    const last = replies.at(-1);
    if (last === undefined) continue;
    const said = replies.filter((m) => m.sender?.id === self);
    const ours = known?.ours === true || said.length > 0 || (root !== undefined && (root.sender?.id === self || mentionsOf(root).some((x) => x.id === self)));
    own.push(...said.map((m) => String(m.message_id)));
    if (said.length > 0 && root !== undefined && state.unanswered?.[chat]?.id === root.message_id) updateState(env, (s) => { delete party(s).unanswered?.[chat]; });
    threads[id] = { pos: Math.max(known?.pos ?? -1, num(last.thread_message_position)!), at: larkTime(last.create_time) ?? now(), ours };
    if (before === undefined) continue; // the first look only notes where every topic is
    const answered = Math.max(-1, ...said.map((m) => num(m.thread_message_position)!)), about = clip((root?.content ?? "").replace(/\s+/g, " "), 40);
    for (const m of replies) {
      const pos = num(m.thread_message_position)!;
      if (pos <= Math.max(known?.pos ?? -1, answered) || m.sender?.id === self) continue;
      if (known === undefined && (larkTime(m.create_time) ?? now()) < before.looked - 10 * 60_000) continue;
      const kind = wakesUs(ours ? { ...m, reply_to: id } : m, member, self, new Set([...mine, ...own, ...(ours ? [id] : [])]), deps.selfBot);
      countTurn(m, chat, kind === "mention" || kind === "reply", env);
      if (kind !== null) { batch.push({ message: { ...m, content: (deps.text.topic?.(about) ?? "") + (m.content ?? "") }, kind }); all.push(...replies); }
    }
  }
  if (canKeep(deps, chat, batch, self)) keep(deps, chat, batch.splice(0));
  if (batch.length > 0) {
    const later = party(readState(env)).later?.[chat];
    if ((await deliverTo(deps, await stillOpen(deps, [...(later?.items ?? []), ...batch], all, self, chat), member, report, false)) === "retry") return;
    dropKept(env, chat, later);
  }
  updateState(env, (s) => {
    const p = party(s);
    if (p.members.find((m) => m.chat === chat)?.owner !== member.owner) return;
    for (const id of own) if (!p.mine.includes(id)) p.mine = [...p.mine, id].slice(-KEEP);
    p.topics = { ...p.topics, [chat]: { looked: now(), threads: Object.fromEntries(Object.entries(threads).sort((a, b) => b[1].at - a[1].at).slice(0, 60)) } };
  });
}

/** Are the people in an --all group still writing? An @-mention or a reply to us goes out at once, and nothing waits longer than three times settleMs. */
function unsettled(deps: PartyPollDeps, chat: string, batch: ReadonlyArray<{ message: LarkMessage; kind: WakeKind }>): boolean {
  const quiet = deps.settleMs ?? 0, now = deps.now(), id = String(batch[batch.length - 1]!.message.message_id);
  return updateState(deps.env, (state) => {
    const p = party(state), old = p.settle[chat];
    if (quiet > 0 && batch.every((x) => x.kind === "message")) {
      const s = { id, at: old?.id === id ? old.at : now, first: old?.first ?? now };
      if (now - s.at < quiet && now - s.first < 3 * quiet) { p.settle[chat] = s; return true; }
    }
    delete p.settle[chat];
    return false;
  });
}

/** Without the messages the user or their agent has already answered or reacted to (#42). The reaction is looked up only when
 * the wake is late: a fresh one is delivered before anybody could have reacted. */
async function stillOpen<T extends { message: LarkMessage; kind: WakeKind }>(deps: PartyPollDeps, batch: T[], listed: readonly LarkMessage[], self: string, chat: string): Promise<T[]> {
  const state = readState(deps.env);
  const replied = new Set(listed.filter((m) => m.sender?.id === self && m.deleted !== true && m.reply_to).map((m) => String(m.reply_to)));
  const done = new Set(batch.map((x) => String(x.message.message_id)).filter((id) => replied.has(id) || state.handled.includes("answered:" + id) || state.handled.includes("reacted:" + id)));
  const late = batch.filter((x) => { const id = String(x.message.message_id), at = larkTime(x.message.create_time); return !done.has(id) && (x.kind !== "message" || !deps.digestMs) && ((state.attempts["p:" + id + "@" + chat] ?? 0) > 0 || (at !== null && deps.now() - at > LATE_MS)); });
  await each(late.slice(0, 10), async (x) => {
    const id = String(x.message.message_id);
    try {
      const found = parseLarkJson(await deps.run(["im", "reactions", "list", "--as", "user", "--params", JSON.stringify({ message_id: id, page_size: 50 }), "--format", "json"]));
      if (found.ok && ((found.data.items as ReactionItem[] | undefined) ?? []).some((i) => i.operator?.operator_id === self)) done.add(id);
    } catch { /* not known: wake */ }
  });
  if (done.size === 0) return batch;
  updateState(deps.env, (s) => { s.handled.push(...[...done].flatMap((id) => ["p:" + id + "@" + chat, id]).filter((k) => !s.handled.includes(k))); });
  deps.log("party: no wake for " + [...done].join(", ") + " in " + chat + ": already answered or reacted to");
  return batch.filter((x) => !done.has(String(x.message.message_id)));
}

/** Asks: the user's 👍 / 👎 on the question wakes the agent that asked. Dropped after 3 days. */
async function pollAsks(deps: PartyPollDeps, self: string, report: PartyReport): Promise<void> {
  const { env, now } = deps;
  const old = updateState(env, (state) => {
    const p = party(state);
    const gone = p.asks.filter((a) => now() - a.at > ASK_TTL_MS);
    p.asks = p.asks.filter((a) => !gone.includes(a));
    return gone;
  });
  for (const a of old) {
    deps.log("party: no decision on " + a.id + " after 3 days; dropped");
    const listed = parseLarkJson(await deps.run(["im", "reactions", "list", "--as", "user", "--params", JSON.stringify({ message_id: a.id, page_size: 50 }), "--format", "json"]));
    if (listed.ok) await unmarkAsk(deps, self, a.id, (listed.data.items as ReactionItem[] | undefined) ?? []);
  }
  await each(party(readState(env)).asks.slice(0, 20), async (ask) => {
    const parsed = parseLarkJson(await deps.run(["im", "reactions", "list", "--as", "user", "--params", JSON.stringify({ message_id: ask.id, page_size: 50 }), "--format", "json"]));
    if (!parsed.ok) { report.errors.push(parsed.error.type + ": " + parsed.error.message); return; }
    const items = (parsed.data.items as ReactionItem[] | undefined) ?? [];
    const v = verdict(items.map((i) => ({ emoji: i.reaction_type?.emoji_type, by: i.operator?.operator_id })), self);
    if (v === null || deps.text.decided === undefined) return;
    const note = [deps.text.decided(v === "yes", ask.chat, ask.id), "", deps.text.quoted, ...ask.text.split("\n").map((l) => "> " + l)].join("\n");
    const key = "a:" + ask.id;
    const go = updateState(env, (state) => {
      if (state.handled.includes(key) || state.inflight.includes(key)) return false;
      state.inflight.push(key);
      // Before the wake: the agent may reply to the approved ask the moment it is woken.
      const p = party(state);
      if (v === "yes") p.approved = [...p.approved.filter((x) => x !== ask.id), ask.id].slice(-50);
      return true;
    });
    if (!go) return;
    const code = await deps.deliver(ask.owner, note);
    const retry = code === null || code === 1;
    const done = updateState(env, (state) => {
      state.inflight = state.inflight.filter((x) => x !== key);
      const attempts = retry ? (state.attempts[key] ?? 0) + 1 : MAX_ATTEMPTS;
      if (retry && attempts < MAX_ATTEMPTS) { state.attempts[key] = attempts; return false; }
      delete state.attempts[key];
      state.handled.push(key);
      const p = party(state);
      p.asks = p.asks.filter((a) => a.id !== ask.id);
      return true;
    });
    if (done) await unmarkAsk(deps, self, ask.id, items);
    if (!retry) { report.delivered++; deps.log("party: woke " + ask.owner + " with your " + (v === "yes" ? "yes" : "no") + " on " + ask.id); }
    else { report.failed++; deps.log("party: " + (done ? "gave up on" : "will retry") + " decision " + ask.id); }
  });
}

/** An ask no longer tracked (evicted past the last 50): look its marker up and take it off. Best effort. */
export async function unmarkDroppedAsk(run: LarkRun, self: string, id: string): Promise<void> {
  try {
    const listed = parseLarkJson(await run(["im", "reactions", "list", "--as", "user", "--params", JSON.stringify({ message_id: id, page_size: 50 }), "--format", "json"]));
    if (listed.ok) await unmarkAsk({ run }, self, id, (listed.data.items as ReactionItem[] | undefined) ?? []);
  } catch { /* stays */ }
}

type ReactionItem = { reaction_id?: string; reaction_type?: { emoji_type?: string }; operator?: { operator_id?: string } };

/** Decided or dropped: take the user's "waiting for me" marker off the ask. Best effort, never retried. */
async function unmarkAsk(deps: Pick<PartyPollDeps, "run">, self: string, id: string, items: ReadonlyArray<ReactionItem>): Promise<void> {
  for (const i of items) {
    if (i.operator?.operator_id !== self || i.reaction_type?.emoji_type !== ASK_PENDING || typeof i.reaction_id !== "string") continue;
    try { await deps.run(["im", "reactions", "delete", "--as", "user", "--params", JSON.stringify({ message_id: id, reaction_id: i.reaction_id }), "--format", "json"]); } catch { /* stays */ }
  }
}

/** `party react`: the emoji on someone's message as the user. */
export async function reactAs(run: LarkRun, id: string, emoji: string): Promise<LarkError | null> {
  const added = parseLarkJson(await run(["im", "reactions", "create", "--as", "user", "--params", JSON.stringify({ message_id: id }), "--data", JSON.stringify({ reaction_type: { emoji_type: emoji } }), "--format", "json"]));
  return added.ok ? null : added.error;
}

/** Somebody we asked has answered, and asks nothing back: nobody waits for a word from us. */
const onlyAnswers = (m: LarkMessage, wait: Wait | undefined, now: number): boolean => wait !== undefined && now - wait.at < WAIT_MS &&
  (wait.of.length === 0 || (m.sender?.id !== undefined && wait.of.includes(m.sender.id))) && !asks(plainText(m)) && !TROUBLE.test(plainText(m));

/** The words of the session for the group were refused: it has not chosen silence. */
export function noteRefused(chat: string, env: NodeJS.ProcessEnv): void {
  if (party(readState(env)).unanswered?.[chat] !== undefined) updateState(env, (state) => { const u = party(state).unanswered?.[chat]; if (u !== undefined) u.refused = true; });
}

/** Same rules as watches: in flight before the dm, only exit 1 / no spawn retried, never resent. */
async function deliverTo(deps: PartyPollDeps, all: ReadonlyArray<{ message: LarkMessage; kind: WakeKind }>, member: PartyMember, report: PartyReport, standIn = true, kept = false): Promise<"done" | "retry"> {
  const keyOf = (m: LarkMessage) => "p:" + String(m.message_id) + "@" + member.chat;
  // Already handed over, or in flight (a crashed poller's unknown outcome): never again.
  const items = updateState(deps.env, (state) => {
    if(party(state).members.find(m=>m.chat===member.chat)?.owner!==member.owner)return null;
    // Paused by the user: these are theirs. They only wrote something: keep them until the session goes on.
    const why=heldBy(state,member.chat,deps.selfUser!,deps.now());
    if(why!==undefined)return why==="rest"?null:[];
    const fresh = all.filter(({message:m}) => ![keyOf(m),String(m.message_id)].some(k=>state.handled.includes(k)||state.inflight.includes(k)));
    if(fresh.length && covered(state,member.chat,deps.selfUser!,deps.now()) && !member.owner.includes("@") && !["agy","cursor"].includes(member.owner.toLowerCase())){
      const health=control(state)?.health[member.chat];
      if(!health||health.owner!==member.owner||deps.now()-health.at>90000||health.state==="unknown"||health.state==="checking")return null;
      if(health.state==="offline"){
        if(!standIn)return null; // on-call does not read topics: keep them for the session
        if(!enqueue(state,member,deps.selfUser!,fresh.map(x=>String(x.message.message_id)),deps.now()))return null;
        deps.log("party: fallback for "+member.owner+" in "+member.chat);return [];
      }
    }
    state.inflight.push(...fresh.map((x) => keyOf(x.message)));
    return fresh;
  });
  if(items===null)return "retry";
  if (items.length === 0) return "done";
  const keys = items.map((x) => keyOf(x.message));
  const ids = items.map((x) => String(x.message.message_id)).join(", ");
  const context = deps.context?.(member.owner) ?? null;
  const said = remembered(readState(deps.env).told?.[member.owner], context, deps.now()), people = readTrusted(deps.env, deps.selfUser);
  // What differs between groups is told again; the rest holds for every group of this session.
  const rules = "rules" + (member.trusted !== undefined ? "+trusted" : "") + (member.label === true ? "+label" : ""), hint = "hint:" + member.chat;
  const brief = deps.text.brief !== undefined && said.includes(rules), hinted = said.includes(hint) ? undefined : investigationHint(member.chat, deps.env);
  const tells = [rules, ...(hinted !== undefined ? [hint] : []), ...(trustLine(items.map((x) => x.message), member, deps.text, people).length > 0 ? ["person"] : [])];
  const tired = worn(party(readState(deps.env)).shapes?.[member.chat]);
  const text = { ...deps.text, ...(deps.text.know !== undefined && !brief && knows(deps.env) ? { silent: deps.text.silent + "\n" + deps.text.know } : {}), ...(said.includes("person") && deps.text.personAgain !== undefined ? { person: deps.text.personAgain } : {}), duties: [lateLine(items.map((x) => larkTime(x.message.create_time)), deps.now(), deps.text.lang ?? "en"), dutyLine(items.map((x) => plainText(x.message)).join("\n"), deps), hinted, tired !== null ? deps.text.worn?.(tired) : undefined].filter(Boolean).join("\n") || undefined };
  // What people said to each other waited for minutes already: it need not interrupt a session at work either.
  const code = await deps.deliver(member.owner, partyBatchNote(items, member, text, brief, people, kept), kept);
  const retry = code === null || code === 1;
  const gaveUp = updateState(deps.env, (state) => {
    state.inflight = state.inflight.filter((x) => !keys.includes(x));
    if (retry) {
      const attempts = Math.max(...keys.map((k) => (state.attempts[k] ?? 0) + 1));
      for (const k of keys) state.attempts[k] = attempts;
      if (attempts < MAX_ATTEMPTS) return false;
    }
    for (const k of keys) delete state.attempts[k];
    state.handled.push(...keys,...items.map(x=>String(x.message.message_id)));
    if (!retry) { const m = party(state).members.find((x) => x.chat === member.chat); if (m !== undefined) {
      m.active = deps.now();
      const wait = party(state).waits?.[member.chat];
      const last = items.filter((x) => x.kind !== "message" && !byAgent(x.message, deps.env) && !(x.kind === "reply" && onlyAnswers(x.message, wait, deps.now()))).at(-1)?.message, pos = last === undefined ? null : num(last.message_position);
      if (standIn && last !== undefined && pos !== null) { const p = party(state); p.unanswered = { ...p.unanswered, [m.chat]: { id: String(last.message_id), pos, at: deps.now(), owner: m.owner, by: last.sender?.id, others: mentionsOf(last).flatMap((x) => (x.id?.startsWith("ou_") && x.id !== deps.selfUser ? [x.id] : [])) } }; }
      // Only a wake that surely arrived has told the rules.
      if (code === 0) noteTold(state, member.owner, tells, context, deps.now());
    } }
    return retry;
  });
  if (!retry) {
    report.delivered++;
    deps.log("party: woke " + member.owner + " for " + ids + " in " + member.chat + " (dm exit " + String(code) + ")");
    return "done";
  }
  report.failed++;
  deps.log("party: " + (gaveUp ? "gave up on " : "will retry ") + ids + " → " + member.owner + " (dm exit " + String(code) + ")");
  return gaveUp ? "done" : "retry";
}

function forgetChat(p: PartyState, chat: string): void {
  delete p.cursors[chat]; delete p.polled[chat]; delete p.heard?.[chat]; delete p.sends[chat]; delete p.pending[chat]; delete p.times[chat]; delete p.reacts[chat]; delete p.emojis?.[chat]; delete p.settle[chat]; delete p.turns?.[chat]; delete p.stopped?.[chat]; delete p.topics?.[chat]; delete p.unanswered?.[chat]; delete p.later?.[chat]; delete p.waits?.[chat]; delete p.shapes?.[chat];
}

export interface JoinInput { allowPeer?:string; takeover?:boolean; chat: string; owner: string; cursor: number; tenant: string | null; title?: string; keep?: boolean; mentionOnly?: boolean; all?: boolean; bots?: "all" | string[] }

/** Bind this machine's session for the group (one per group, explicit transfers only). */
export function joinParty(input: JoinInput, env: NodeJS.ProcessEnv, now = Date.now()): { member: PartyMember; previous: string | null } {
  return updateState(env, (state) => {
    const p = party(state);
    const old = p.members.find((m) => m.chat === input.chat);
    if(old && old.owner!==input.owner && !input.takeover)
      throw Error("Already assigned to "+old.owner+". Keep the existing agent or repeat party join with --takeover to transfer.");
    if(old&&old.owner!==input.owner){
      const c=control(state);if(c){delete c.health[input.chat];delete c.jobs[input.chat]}
    }
    const member: PartyMember = { chat: input.chat, owner: input.owner, joined: old?.joined ?? now, active: now, tenant: input.tenant ?? old?.tenant ?? null,
      ...(input.allowPeer?{allowPeer:input.allowPeer}:{}),
      ...(input.title !== undefined ? { title: input.title } : old?.title !== undefined ? { title: old.title } : {}),
      ...(input.keep === true ? { keep: true } : {}), ...(input.mentionOnly === true ? { mentionOnly: true } : {}), ...(input.all === true ? { all: true } : {}),
      ...(input.bots !== undefined ? { bots: input.bots } : {}),
      // The limit is the user's setting for the group, whichever session answers there.
      ...(old?.limit !== undefined ? { limit: old.limit } : {}),
      ...(old?.label === true ? { label: true } : {}),
      // Trust is the user's own decision for this session's group: a rejoin by the same session keeps it, a takeover drops it.
      ...(old?.trusted !== undefined && old.owner === input.owner ? { trusted: old.trusted } : {}) };
    const former = old === undefined ? undefined : old.owner !== input.owner ? formerOf(old, input.owner) : old.former;
    if (former !== undefined && former.length > 0) member.former = former;
    if (old?.desk !== undefined && old.owner === input.owner) member.desk = old.desk;
    if (old !== undefined && old.owner !== input.owner) giveAsks(p, input.chat, () => input.owner, input.owner);
    p.members = [...p.members.filter((m) => m !== old), member];
    if (p.cursors[input.chat] === undefined) p.cursors[input.chat] = input.cursor;
    return { member, previous: old !== undefined && old.owner !== input.owner ? old.owner : null };
  });
}

export function leaveParty(chat: string, env: NodeJS.ProcessEnv): PartyMember | null {
  return updateState(env, (state) => {
    const p = party(state);
    const old = p.members.find((m) => m.chat === chat) ?? null;
    p.members = p.members.filter((m) => m.chat !== chat);
    forgetChat(p, chat);
    const c=control(state);if(c){delete c.health[chat];delete c.jobs[chat]}
    return old;
  });
}

/** The chat's binding, questions to the user and open answers go to another session, inside the caller's change of the state.
 * `from`: who had the binding, if that was somebody else. `back` undoes it in a later change. */
export function handParty(state: LarkState, chat: string, to: string): { from?: string; back: (state: LarkState) => void } {
  const p = party(state), member = p.members.find((m) => m.chat === chat), from = member !== undefined && member.owner !== to ? member.owner : undefined;
  const trusted = member?.trusted, former = member?.former, desk = member?.desk, open = p.unanswered?.[chat]?.owner, asked = new Map(p.asks.filter((a) => a.chat === chat).map((a) => [a.id, a.owner]));
  if (member !== undefined && from !== undefined) { member.former = formerOf(member, to); member.owner = to; delete member.trusted; delete member.desk; } // trust was given to the old session
  giveAsks(p, chat, () => to, to);
  return { ...(from !== undefined ? { from } : {}), back: (later) => {
    const s = party(later), m = s.members.find((x) => x.chat === chat);
    if (from !== undefined && m?.owner === to) { m.owner = from; if (trusted !== undefined) m.trusted = trusted; if (desk !== undefined) m.desk = desk; if (former !== undefined) m.former = former; else delete m.former; }
    giveAsks(s, chat, (id) => asked.get(id), open);
  } };
}

export interface GroupMove { trusted: boolean; title?: string; /** Woke the old session, and nobody answered as far as we know. */ open: string[]; undo: () => void }
/** The group goes from one session to another in one change of the state, with everything that waits in it. "busy": a wake is
 * on its way to the old session or a message of it to the group. Undefined when the group is not `from`'s. */
export function moveGroup(chat: string, from: string, to: string, env: NodeJS.ProcessEnv, now = Date.now()): GroupMove | "busy" | undefined {
  return updateState(env, (state): GroupMove | "busy" | undefined => {
    const p = party(state), m = p.members.find((x) => x.chat === chat);
    if (m === undefined || m.owner !== from) return undefined;
    if (state.inflight.some((k) => k.startsWith("p:") && k.endsWith("@" + chat)) || (p.pending[chat] !== undefined && now - p.pending[chat]! < PENDING_MS)) return "busy";
    const open = state.handled.flatMap((k) => { const id = k.startsWith("p:") && k.endsWith("@" + chat) ? k.slice(2, -chat.length - 1) : ""; return id !== "" && !["answered:", "reacted:"].some((x) => state.handled.includes(x + id)) ? [id] : []; }).slice(-OPEN_KEPT);
    const watched = state.watches.filter((w) => w.chat === chat && w.owner === from).map((w) => w.id), trusted = m.trusted !== undefined, title = m.title, desk = m.desk;
    for (const w of state.watches) if (watched.includes(w.id)) w.owner = to;
    const { back } = handParty(state, chat, to);
    if (desk !== undefined) { const { told: _told, ...rest } = desk; m.desk = rest; }
    const c = control(state);
    if (c) { delete c.health[chat]; delete c.jobs[chat]; }
    return { trusted, ...(title !== undefined ? { title } : {}), open, undo: () => updateState(env, (later) => {
      if (party(later).members.find((x) => x.chat === chat)?.owner !== to) return; // somebody else took it meanwhile
      back(later);
      for (const w of later.watches) if (watched.includes(w.id) && w.owner === to) w.owner = from;
    }) };
  });
}
const OPEN_KEPT = 10;

/** Another session takes the group over with everything but trust, which was given to the old one. False when it is no longer `from`'s. */
export function transferParty(chat: string, from: string, to: string, env: NodeJS.ProcessEnv): boolean {
  const p = party(readState(env));
  const old = p.members.find((m) => m.chat === chat);
  if (old === undefined || old.owner !== from) return false;
  joinParty({ ...old, owner: to, cursor: p.cursors[chat] ?? -1, takeover: true }, env);
  return true;
}

/** Note or change what the group's own session is. False when `owner` does not have the group. */
export function setDesk(chat: string, owner: string, env: NodeJS.ProcessEnv, change: (old: DeskNote | undefined) => DeskNote | undefined): boolean {
  return updateState(env, (state) => {
    const m = party(state).members.find((x) => x.chat === chat && x.owner === owner), next = m && change(m.desk);
    if (m === undefined || next === undefined) return false;
    m.desk = next;
    return true;
  });
}

export function resumeParty(chat: string, env: NodeJS.ProcessEnv): void {
  updateState(env, (state) => { const p = party(state); p.sends[chat] = 0; p.heard = { ...p.heard, [chat]: Date.now() }; delete p.times[chat]; delete p.turns?.[chat]; delete p.stopped?.[chat]; unspeak(state,chat); });
}

/** The loop guard counts per rolling hour in a standing group (--keep) or an --all group: those answer people all day
 * while the user stays quiet (#5). A short-lived party counts "in a row until the user speaks". */
export const hourlyGuard = (member: PartyMember | undefined): boolean => member?.all === true || member?.keep === true;

/** Sends counted against the loop guard now (an hourly group counts only the last hour). */
export function sendCount(p: PartyState, member: PartyMember, now = Date.now()): number {
  return hourlyGuard(member) ? (p.times[member.chat] ?? []).filter((t) => now - t < ALL_WINDOW_MS).length : p.sends[member.chat] ?? 0;
}

export type SendBudget = { ok: true } | { ok: false; count: number; hourly: boolean; resumes: number | null; /** Only agents were answering each other. */ loop?: true };

/** Only agents have been talking for LOOP_LIMIT turns. */
export const looping = (p: PartyState, chat: string): boolean => (p.turns?.[chat]?.n ?? 0) >= LOOP_LIMIT;

/** Sending has stopped here: true the first time, so that the user is told once. */
export function firstStop(chat: string, env: NodeJS.ProcessEnv): boolean {
  return updateState(env, (state) => { const p = party(state), first = p.stopped?.[chat] === undefined; p.stopped = { ...p.stopped, [chat]: true }; return first; });
}

/** Take one send before lark-cli runs. Refused at the user's own hourly limit, when only agents answer each other, and
 * in a short-lived party at LOOP_LIMIT in a row. A trusted group has no limit. */
export function beginSend(chat: string, env: NodeJS.ProcessEnv, now = Date.now()): SendBudget {
  return updateState(env, (state): SendBudget => {
    const p = party(state);
    const member = p.members.find((m) => m.chat === chat);
    if (member?.trusted !== undefined) {
      p.sends[chat] = (p.sends[chat] ?? 0) + 1;
      p.pending[chat] = now;
      return { ok: true };
    }
    if (hourlyGuard(member)) {
      const recent = (p.times[chat] ?? []).filter((t) => now - t < ALL_WINDOW_MS);
      p.times[chat] = recent;
      if (looping(p, chat)) return { ok: false as const, count: LOOP_LIMIT, hourly: true, resumes: null, loop: true as const };
      if (recent.length >= sendLimit(member)) return { ok: false as const, count: recent.length, hourly: true, resumes: Math.min(...recent) + ALL_WINDOW_MS };
      p.times[chat] = [...recent, now];
      p.turns = { ...p.turns, [chat]: { n: p.turns?.[chat]?.n ?? 0, ours: true } };
      delete p.stopped?.[chat];
      p.sends[chat] = recent.length + 1;
      p.pending[chat] = now;
      return { ok: true as const };
    }
    const count = p.sends[chat] ?? 0;
    if (count >= LOOP_LIMIT) return { ok: false as const, count, hourly: false, resumes: null };
    p.sends[chat] = count + 1;
    p.pending[chat] = now;
    return { ok: true as const };
  });
}

/** sent: the id; "failed": lark-cli reported nothing was sent (the budget is returned); "unknown": keep both. */
export function endSend(chat: string, outcome: { id: string } | "failed" | "unknown", env: NodeJS.ProcessEnv, now = Date.now()): void {
  updateState(env, (state) => {
    const p = party(state);
    if (outcome === "unknown") return; // pending expires by itself; the count stays
    delete p.pending[chat];
    if (outcome === "failed") { p.sends[chat] = Math.max(0, (p.sends[chat] ?? 1) - 1); p.times[chat]?.pop(); return; }
    p.sent = [...p.sent, outcome.id].slice(-KEEP);
    p.mine = [...p.mine, outcome.id].slice(-KEEP);
    const m = p.members.find((x) => x.chat === chat);
    if (m !== undefined) m.active = now;
  });
}

/** Note a reaction: its message needs no wake any more. Returns how many there were in the last hour, and whether the
 * last three were all the same emoji. */
export function noteReaction(chat: string, id: string, emoji: string, env: NodeJS.ProcessEnv, now = Date.now()): { count: number; same: boolean } {
  return updateState(env, (state) => {
    const p = party(state);
    if (!state.handled.includes("reacted:" + id)) state.handled.push("reacted:" + id);
    p.reacts[chat] = [...(p.reacts[chat] ?? []).filter((t) => now - t < ALL_WINDOW_MS), now];
    const last = [...(p.emojis?.[chat] ?? []), emoji].slice(-3);
    p.emojis = { ...p.emojis, [chat]: last };
    return { count: p.reacts[chat].length, same: last.length === 3 && last.every((x) => x === emoji) };
  });
}

/** Mark a joined group trusted (now) or not (null). Null when this machine has not joined it. */
export function setTrusted(chat: string, on: boolean, env: NodeJS.ProcessEnv, now = Date.now()): PartyMember | null {
  return updateState(env, (state) => {
    const m = party(state).members.find((x) => x.chat === chat);
    if (m === undefined) return null;
    if (on) m.trusted = m.trusted ?? now;
    else delete m.trusted;
    return { ...m };
  });
}

/** Keep a sent message the commitment check would have stopped, so the user can see what was promised for them. */
export function recordPromise(promise: PartyPromise, env: NodeJS.ProcessEnv): void {
  updateState(env, (state) => { const p = party(state); p.promises = [...p.promises, promise].slice(-PROMISES_KEPT); });
}

export interface GroupUser { id: string; name: string }

/** Lark text with "@name" turned into real mentions. Exact, case-insensitive names; ambiguous names refuse. */
/** `text`: Lark open-API text with <at> tags. `plain`: the same with each mention as plain "@name", for a channel
 * that does not read <at> tags (lark-cli-ext, the web gateway; #139). */
export function withMentions(body: string, users: readonly GroupUser[]): { ok: true; text: string; plain: string; mentioned: GroupUser[]; unknown: string[] } | { ok: false; name: string; candidates: GroupUser[] } {
  // Neutralise mention tags the agent wrote itself: only ours are live.
  let text = body.replace(/<(\/?)at\b/gi, "<$1\u200bat");
  const mentioned: GroupUser[] = [];
  const unknown: string[] = [];
  const names = [...new Set(users.map((u) => u.name))].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  const plain: string[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    const boundary = i === 0 || /[\s(（,，:：;；、"'“‘\[【]/.test(text[i - 1]!);
    if (ch !== "@" || !boundary) { out.push(ch); plain.push(ch); i++; continue; }
    const rest = text.slice(i + 1);
    const idMatch = /^(ou_[A-Za-z0-9]{6,64})/.exec(rest);
    if (idMatch !== null) {
      const user = users.find((u) => u.id === idMatch[1]) ?? { id: idMatch[1]!, name: idMatch[1]! };
      out.push('<at user_id="' + user.id + '">' + user.name + "</at>");
      plain.push("@" + user.name);
      mentioned.push(user);
      i += 1 + idMatch[1]!.length;
      continue;
    }
    const name = names.find((n) => rest.toLowerCase().startsWith(n.toLowerCase()) && !/[\p{L}\p{N}_]/u.test(rest[n.length] ?? " "));
    if (name === undefined) {
      const word = /^[\p{L}\p{N}_.-]+/u.exec(rest)?.[0];
      if (word !== undefined) unknown.push(word);
      out.push(ch); plain.push(ch); i++; continue;
    }
    const candidates = users.filter((u) => u.name.toLowerCase() === name.toLowerCase());
    if (candidates.length > 1) return { ok: false, name, candidates };
    out.push('<at user_id="' + candidates[0]!.id + '">' + candidates[0]!.name + "</at>");
    plain.push("@" + candidates[0]!.name);
    mentioned.push(candidates[0]!);
    i += 1 + name.length;
  }
  text = out.join("");
  return { ok: true, text, plain: plain.join(""), mentioned, unknown };
}
