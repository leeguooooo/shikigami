import { conversationBrief } from "./conversation-brief.ts";
// Message wake: wake the agent that sent a chat message when someone answers it (docs/lark.md, docs/platforms.md).
//
// No event subscription: a Lark app allows one event connection across all machines, and the
// connection of the app we use is usually held elsewhere; other platforms are polled the same way so
// that one set of rules covers them all. One poller per platform and OCS_HOME lists the chats and
// threads of messages that agents registered (`shikigami <platform> send|reply|watch`) through the
// platform's ChatSource, routes new messages to the registering agent and wakes it with
// `ocs dm --as <platform>`.
//
// Delivery follows the receiver rules (cursor-worker): an id is marked in flight before the dm
// runs; exit 0/2/3 counts as handed over; only exit 1 (nothing
// stored) or a failed spawn is retried, at most MAX_ATTEMPTS times. After a timeout nobody knows: it is not resent, and stays
// noted as unclear until its channel or a late answer tells. What a poller that was ended left in
// flight is looked up in the channels of ocs and goes out again unless it arrived (unsettled.ts).
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { acquireLock, ocsHome, replaceFile } from "./store.ts";
import { chatPlatform } from "./platforms/index.ts";
import { localTime, sentAt } from "./local-time.ts";
export { localTime };
import type { LateRead } from "./late.ts";
import { answered, arrived, DM_MS, handing, landed, markOut, settleUnclear, stored, told as repeated, unclear, type Unclear } from "./unsettled.ts";
import { noteTold, remembered, type Context, type Told } from "./told.ts";
import { habits, inChinese, voiced } from "./reply-style.ts";
import { isMarked, wayToWrite } from "./mark.ts";
import { APPS, type ChatApp } from "./i18n.ts";
import { voiceOf } from "./voice.ts";
import { ONCALL, begins, moveThings, onlyAsked, thingCame, thingSent, thingsIn, tidyThings, typedThere, type Said, type Thing } from "./things.ts";
import type { Queued } from "./queue.ts";
import { closedRound, giveBack, givenBack, givenRound, giveOncall, hostOf, follower, inherit, type Given } from "./host.ts";
import type { Line, Sorted, Verdict } from "./triage.ts";
import type { Activity, ChatError, ChatPlatform, ChatSource, CliRun, Identity, Message, Reaction } from "./platforms/types.ts";

export const DEFAULT_TTL_MS = 24 * 3_600_000;
export const DEFAULT_INTERVAL_S = 20;
/** Calls to the chat platform at a time: one slow chat does not hold up the others. */
const AT_ONCE = 6;
/** A chat where nothing happened for an hour is read about every 20 seconds. A little less, so that a round that starts early still counts. */
const QUIET_AFTER_MS = 3_600_000, QUIET_POLL_MS = 18_000;
/** Nothing has happened there for an hour. */
export const isQuiet = (now: number, heard: number): boolean => now - heard >= QUIET_AFTER_MS;
/** Nothing has happened there for long (`heard`), and it was `read` a moment ago: this round can leave it out. */
export const canWait = (now: number, heard: number, read: number): boolean => isQuiet(now, heard) && now - read >= 0 && now - read < QUIET_POLL_MS;
const MAX_ATTEMPTS = 5;
const HANDLED_KEEP = 2000;
const REPLIES_KEEP = 200;
/** Wake bodies over 4096 B are cut to 512 B (docs/wake-protocol.md): keep the whole note well under it. */
const NOTE_CONTENT_BYTES = 2500;
/** A reaction stamped by the platform's clock may look slightly older than the watch registered by ours. */
const CLOCK_SLACK_MS = 60_000;
const REACTIONS_PER_NOTE = 20;
const REACTION_LIST_BYTES = 1500;
/** What a message keeps in a note, however much is said around it. */
export const LEAST_BYTES = 600;
/** The beginning of a text, in at most so many bytes. */
export function clip(text: string, bytes: number): string {
  if (Buffer.byteLength(text) <= bytes) return text;
  let s = text;
  // With no room at all this once went on for ever.
  while (s !== "" && Buffer.byteLength(s) > bytes - 4) s = s.slice(0, Math.floor(s.length * 0.9));
  return s + " …";
}
/** A longer wake arrives as a preview. */
export const WAKE_BYTES = 4096;
/** The least a quote is cut to: with less room, the mark for a cut is longer than the short text it replaces. */
export const MARK_BYTES = Buffer.byteLength(" …");
/** A note with at most `room` bytes of quoted text. Where the finished note is still over `most`, the quote gets less,
 * down to `floor`, and then, unless that is `hard`, as much less as it takes: many short lines cost more in a note than
 * in the text. Rules, commands and the way to the whole text are never cut. Without `most`, as built. */
export function within(build: (room: number) => string, room: number, floor: number, most?: number, hard = false): string {
  let note = build(room);
  while (most !== undefined && room > floor && Buffer.byteLength(note) > most) {
    room = Math.max(floor, room - (Buffer.byteLength(note) - most));
    note = build(room);
  }
  // Where what is fixed is too long by itself, a shorter quote would not help.
  if (most === undefined || hard || Buffer.byteLength(note) <= most || Buffer.byteLength(build(MARK_BYTES)) > most) return note;
  let best = build(MARK_BYTES);
  for (let low = MARK_BYTES + 1, high = room - 1; low <= high;) {
    const half = (low + high) >> 1, next = build(half);
    if (Buffer.byteLength(next) <= most) { best = next; low = half + 1; }
    else high = half - 1;
  }
  return best;
}
/** A note with how the owner writes, and without it where everything else leaves no room: cut to a preview, it would tell nothing. */
export function withHabits(habits: string, note: (habits: string) => string): string {
  const all = note(habits);
  return habits === "" || Buffer.byteLength(all) <= WAKE_BYTES ? all : note("");
}
const MAX_LIFETIME_MS = 7 * 86_400_000;
/** A chat that was handed over stays with its session until nothing happened there for this long. */
export const SOLE_MS = 7 * 86_400_000;
/** A break this long ends a talk. */
const TALK_MS = 3_600_000, TALKS_KEEP = 200;
/** What goes on about a matter the user began by hand, without naming it again. */
const TOPIC_MS = 30 * 60_000;

/** Lark: the platform of every state written before there was a choice. */
export const defaultChatPlatform = () => chatPlatform("lark");

/** A watch that follows reactions from `since` on. */
export const reactionsSince = (since: number): NonNullable<Watch["reactions"]> => ({ since, seen: [] });

/** A message for the session of a whole chat. `done`: something was written from the user's account after it, by whomever. */
interface Came { id: string; at: number; position?: number; done?: true }
const placed = (m: Message): { position?: number } => { const position = num(m.message_position); return position === null ? {} : { position }; };

export interface Watch {
  /** The registered outgoing message. */
  id: string;
  chat: string;
  as: Identity;
  /** ocs address woken for replies (a stable short id or a name). */
  owner: string;
  created: number;
  expires: number;
  /** Position of the registered message in its chat; null until looked up. */
  position: number | null;
  thread: string | null;
  /** Wake on any later message in the chat, not only replies (direct chats). */
  chatWide: boolean;
  /** A one-to-one chat: every later message from the other side is an answer, as with chatWide.
   * Looked up by the poller; undefined until then. */
  p2p?: boolean;
  /** What the watched message itself quotes, that message's topic, and whom it asked: people answer there too (#145). */
  parent?: string;
  aside?: string;
  asked?: string[];
  /** Messages already routed to this watch: a reply to one of them is a reply to this watch. */
  replies: string[];
  /** Stop watching after the first reply has been handed over (one answer settles it). */
  once?: boolean;
  /** Wake on any later message in the chat that fits (ChatPlatform.matches): a mailbox watched for a sender or subject. */
  match?: Record<string, string>;
  /** What a list shows of it, where the id says nothing to people (mail). Written by somebody else: only ever shown. */
  about?: About;
  /** When it last woke its session. */
  answered?: number;
  /** The whole direct chat was handed to this watch's session (`lark handoff`): every watch there is its, and nobody else
   * writes there. `peer`: the other person. It ends with the watch. */
  sole?: Sole;
  /** Reactions on the registered message: older than `since` are ignored, `seen` ("<by>:<emoji>") are not told again. */
  reactions?: {
    since: number; seen: string[]; tries?: Record<string, number>;
    /** The batch whose dm has not ended: still here after a restart, the poller was ended during it. */
    sending?: { keys: string[]; at: number; owner: string; mark: string };
    /** Keys that may have arrived already and go out once more, saying so. */
    again?: string[];
  };
}
/** `gone`: the session is not running, so the chat is nobody's until it is back (platforms/lark/absent-holder.ts). */
export interface Sole {
  at: number; peer?: string; name?: string;
  /** The session that handed the chat over. */
  from?: string;
  /** A group, and whether everything there counts or only what mentions the user or answers them. */
  group?: true; all?: true;
  /** The user was told that nobody has seen what came. */
  told?: number;
  /** The session was told that the chat goes back soon. */
  warned?: number;
  /** Looks in a row that did not find the session, the last look, and the last that found it. */
  misses?: number; looked?: number; seen?: number; gone?: number;
  /** On-call has begun to answer here. */
  taken?: number;
  /** What the session was woken for lately: closed right after, it may never have read it. */
  sent?: Came[];
  /** What came while it was gone, and who was told. */
  waiting?: (Came & { to?: "session" | "oncall" | "user" })[];
}
export interface About { subject: string; who: string }

/** What the session of a whole chat has to be told: the user took it back; or what became of a message that on-call had begun to answer. */
export interface Tell { owner: string; chat: string; name: string; what: "back" | "sent" | "unsent" | "unclear"; ids: string[]; tries?: number }

export interface WakeState {
  v: 1;
  tell?: Tell[];
  watches: Watch[];
  /** "<as>:<chat>" → last handled message position. */
  chats: Record<string, number>;
  /** "<as>:<chat>" → when a listing last completed; the next one starts 10 minutes before it. */
  polled: Record<string, number>;
  /** "<as>:<chat>" → when a watch was registered there or a message came. */
  heard?: Record<string, number>;
  /** thread id → last handled thread position. */
  threads: Record<string, number>;
  handled: string[];
  inflight: string[];
  /** Those of them that ocs was called with. `by`: the message id by which the wake is found in its channel. */
  out?: Record<string, { at: number; owner: string; by?: string }>;
  /** Handed to ocs, which did not answer in time: not sent again, and not counted as arrived. */
  unclear?: Record<string, Unclear>;
  /** Handed over once with an unknown outcome: the next note says that it may be a repetition. */
  twice?: string[];
  attempts: Record<string, number>;
  authNotified: number;
  /** owner → wakes `ocs dm` parked because the owner had no live session (cleared by the next real wake). */
  parked: Record<string, ParkedWakes>;
  /** owner → the rules its session has in its context. */
  told?: Record<string, Told>;
  /** message id → the session that sent it: a quote of it finds that session, also when another one follows the chat. */
  senders?: Record<string, Sender>;
  /** The matters that sessions see to in a chat (things.ts). */
  things?: Record<string, Thing>;
  /** Messages of sessions that wait their turn (queue.ts). */
  queue?: Queued[];
  /** direct chat → what came there for on-call while sessions wait in it too (host.ts). No text is kept. */
  oncall?: Record<string, Given[]>;
  /** The last look at whether the sessions with something open still run. */
  lookedAt?: number;
  /** Messages of ours that no session has noted yet, with the matters they would answer if the user wrote them (things.ts). */
  typed?: Record<string, { at: number; things: Record<string, number> }>;
  /** direct chat → up to where it was read when its last watch ended: late answers are still looked for (late.ts). */
  late?: Record<string, LateRead>;
  /** "<owner>@<chat>" → how many messages of a direct chat woke the session without an hour's break, and whether it was
   * told that it can hand the chat over. */
  talks?: Record<string, { n: number; at: number; hinted?: true }>;
  /** direct chat → our newest message there: what the next one answers when it quotes nothing. */
  last?: Record<string, string>;
  /** owner → when a look first missed it, though its watches got an answer. */
  missed?: Record<string, number>;
  /** chat → what came for a session that is closed, with nobody to take over: the user is told (platforms/lark/orphans.ts). */
  orphans?: Record<string, Orphans>;
  /** direct chat → the session that was woken for a matter the user began there by hand. */
  topics?: Record<string, { owner: string; at: number; /** Another session passed a message of it on: what comes next goes along. */ passed?: true }>;
  /** chat → the session that got what was written there last, and when. `id`: how `unclear` knows it. No text is kept. */
  given?: Record<string, { owner: string; at: number; id: string }>;
  /** message id → the session a model named for it. No text is kept. */
  sorted?: Record<string, SortedRow>;
  /** direct chat → sessions that read it with `party read`, and when. */
  readers?: Record<string, Record<string, number>>;
  /** The app cannot be read (outage.ts). */
  outage?: import("./outage.ts").Outage;
}
/** One message that no rule settled. It is not asked about twice, and a session that passed it on is not named again soon. */
export interface SortedRow {
  chat: string; at: number;
  /** The session it named in time. */
  to?: string;
  /** The message went there. */
  gave?: true;
  /** A session passed it on to this one. */
  passed?: string;
  passedAt?: number;
}
const SORTED_KEEP = 300;
export interface Orphans {
  /** Who wrote; `from` is their id. */
  owner: string; name: string; from?: string; p2p: boolean;
  /** `position` in the chat: what the user writes after it settles it. None left: settled. */
  items: { id: string; at: number; position: number }[];
  /** When the first of them was noted, and when the user was told. */
  since: number; told?: number;
}
/** Whose a message is that answers something the user typed (platforms/lark/topic.ts). */
export interface Topic {
  owner?: string; project?: string;
  /** The session that follows the chat works on it itself. */
  stays?: true;
  /** Several fit, so none was taken. */
  others: Maybe[];
  /** Nothing is named, but this session alone read the chat around then. */
  reader?: Maybe;
  /** Nobody fits: whom to ask first. */
  likely?: Maybe[];
}
/** A session that a message could be for; `doing`: what it works on, in a few words. */
export interface Maybe { owner: string; project: string; doing?: string }

/** Which session sent a message. No text is kept. */
export interface Sender {
  owner: string; chat: string; at: number;
  /** One answer settles it (`--once`). */
  once?: true;
  /** Answered once, or no longer watched: it wakes nobody any more. */
  over?: true;
  /** Not sent by that session: somebody else's message that was passed to it (`lark pass`). Only it answers that one. */
  got?: true;
  /** When the session was first missed. */
  looked?: number;
  /** The matter it belongs to. */
  thing?: string;
}
export type Claim = Sender & { id: string };
export const SENT_KEEP_MS = 7 * 86_400_000;
const SENT_KEEP = 2000, RECENT_MS = 24 * 3_600_000;
/** A session is gone when two looks this far apart miss it; a first look this old counts for nothing. */
const LOOK_AGAIN_MS = 20_000, LOOK_OLD_MS = 10 * 60_000;

export function noteSender(state: WakeState, id: string, s: Omit<Sender, "at">, now: number): void {
  const kept = Object.entries(state.senders ?? {}).filter(([k, x]) => k !== id && now - x.at < SENT_KEEP_MS);
  state.senders = Object.fromEntries([...kept, [id, { ...s, at: now }] as const].slice(-SENT_KEEP));
}
export function noteGiven(state: WakeState, chat: string, owner: string, id: string, now: number): void {
  const kept = Object.entries(state.given ?? {}).filter(([c, x]) => c !== chat && now - x.at < SENT_KEEP_MS);
  state.given = Object.fromEntries([...kept, [chat, { owner, at: now, id }] as const].slice(-SENT_KEEP));
}
/** Whose the answer to these messages is, the first that is known. In a chat that was handed over as a whole only what belongs to a matter counts:
 * what was sent before matters were noted is its session's. */
export function claimOf(state: WakeState, chat: string, ids: ReadonlyArray<string | null | undefined>, now = Date.now()): Claim | undefined {
  const whole = handedTo(state, chat, now) !== undefined;
  for (const id of ids) {
    const s = typeof id === "string" ? state.senders?.[id] : undefined;
    if (s !== undefined && s.chat === chat && s.over !== true && now - s.at < SENT_KEEP_MS && (!whole || s.thing !== undefined)) return { ...s, id: id! };
  }
  return undefined;
}
/** Who alone may answer this message, because it was passed to them. */
export function passedTo(state: WakeState, id: string | undefined, now = Date.now()): Sender | undefined {
  const s = id === undefined ? undefined : state.senders?.[id];
  return s?.got === true && s.over !== true && now - s.at < SENT_KEEP_MS ? s : undefined;
}
const READ_KEEP_MS = 86_400_000;
/** A session read this chat, which somebody follows. */
export function noteReader(state: WakeState, chat: string, owner: string, now: number): void {
  if (!state.watches.some((w) => w.chat === chat && w.p2p !== false && w.expires > now)) return;
  const kept = Object.entries(state.readers ?? {}).map(([c, by]) => [c, Object.fromEntries(Object.entries(by).filter(([, at]) => now - at < READ_KEEP_MS))] as const).filter(([, by]) => Object.keys(by).length > 0);
  const all = Object.fromEntries(kept);
  state.readers = { ...all, [chat]: { ...all[chat], [owner.toLowerCase()]: now } };
}
/** One message of a direct chat was passed on: the talk goes there until a session writes or it rests. */
export function follow(state: WakeState, chat: string, owner: string, now: number): void {
  if (!state.watches.some((w) => w.chat === chat && w.p2p === true) || handedTo(state, chat, now) !== undefined) return;
  state.topics = { ...state.topics, [chat]: { owner, at: now, passed: true } };
}
/** Whose the talk is that goes on, unless a session wrote there since. */
const goesOn = (state: WakeState, chat: string, now: number) => {
  const t = state.topics?.[chat];
  if (t === undefined) return undefined;
  // What that session answered itself keeps the talk going.
  const since = Object.values(state.senders ?? {}).filter((s) => s.chat === chat && s.got !== true && s.at > t.at), theirs = (o: string) => o.toLowerCase() === t.owner.toLowerCase();
  return since.every((s) => theirs(s.owner)) && now - Math.max(t.at, ...since.map((s) => s.at)) < TOPIC_MS ? t : undefined;
};
/** Another session goes on for `from`, in one chat or (undefined) in all of them. The messages that changed hands. */
export function moveSenders(state: WakeState, chat: string | undefined, from: string, to: string): string[] {
  const ids = Object.entries(state.senders ?? {}).filter(([, s]) => s.owner === from && (chat === undefined || s.chat === chat)).map(([id]) => id);
  for (const id of ids) { state.senders![id]!.owner = to; delete state.senders![id]!.looked; }
  moveThings(state, from, to, chat, Date.now());
  return ids;
}
/** Every live address → its session id; null when it could not be read. */
export type Roster = ReadonlyMap<string, string> | null;
/** Not on the roster, and of a kind that would be. */
export const missing = (owner: string, live: Roster): boolean => { const k = owner.toLowerCase(); return live !== null && !k.includes("@") && !["agy", "cursor", ONCALL].includes(k) && !live.has(k); };
export const sameSession = (a: string, b: string, live: Roster): boolean => a.toLowerCase() === b.toLowerCase() || (live?.get(a.toLowerCase()) !== undefined && live.get(a.toLowerCase()) === live.get(b.toLowerCase()));
/** Is the session that sent a message still there? "hold": it was missed for the first time, so look again before somebody else is woken. */
export function whereIs(env: NodeJS.ProcessEnv, claim: Claim, live: Roster, now: number, platform: ChatPlatform = defaultChatPlatform()): "here" | "gone" | "hold" {
  const away = missing(claim.owner, live);
  if (!away && claim.looked === undefined) return "here";
  return updateState(env, platform, (state) => {
    const s = state.senders?.[claim.id];
    if (!away) { delete s?.looked; return "here"; }
    if (s === undefined) return "gone";
    const since = s.looked === undefined ? Infinity : now - s.looked;
    if (since > LOOK_OLD_MS) { s.looked = now; return "hold"; }
    return since < LOOK_AGAIN_MS ? "hold" : "gone";
  });
}
/** The same for a session that only watches: missed twice, some time apart. */
export function ownerIs(env: NodeJS.ProcessEnv, owner: string, live: Roster, now: number, platform: ChatPlatform = defaultChatPlatform()): "here" | "gone" | "hold" {
  const away = missing(owner, live), k = owner.toLowerCase();
  if (!away && readState(env, platform).missed?.[k] === undefined) return "here";
  return updateState(env, platform, (state) => {
    const { [k]: first, ...others } = state.missed ?? {};
    if (!away) { if (live !== null) state.missed = others; return "here"; }
    const since = first === undefined ? Infinity : now - first;
    // Kept while it is gone: the next message need not wait again.
    if (since > LOOK_OLD_MS) { state.missed = { ...others, [k]: now }; return "hold"; }
    if (since < LOOK_AGAIN_MS) return "hold";
    state.missed = { ...others, [k]: now - LOOK_AGAIN_MS };
    return "gone";
  });
}
/** Who opened the closed session, or who opened that one, as long as one of them runs. */
export async function heirOf(owner: string, live: Roster, spawner?: PollDeps["spawner"]): Promise<string | undefined> {
  const seen = new Set([owner.toLowerCase()]);
  for (let at = await spawner?.(owner); at !== undefined && !seen.has(at.toLowerCase()) && seen.size < 6; at = await spawner?.(at)) {
    const id = live?.get(at.toLowerCase());
    if (id !== undefined) return id || at;
    seen.add(at.toLowerCase());
  }
  return undefined;
}
/** Another session waits for what `from` waited for, in one chat or in all. Not chats that were handed over as a whole. */
export function moveWatches(state: WakeState, from: string, to: string, chat?: string): Watch[] {
  const k = from.toLowerCase(), moved = state.watches.filter((w) => w.owner.toLowerCase() === k && w.sole === undefined && (chat === undefined || w.chat === chat));
  for (const w of moved) w.owner = to;
  for (const s of Object.values(state.senders ?? {})) if (s.owner.toLowerCase() === k && (chat === undefined || s.chat === chat)) { s.owner = to; delete s.looked; }
  moveThings(state, from, to, chat, Date.now());
  return moved;
}
/** Nobody was there for this message. */
export function noteOrphan(state: WakeState, m: Message, owner: string, chat: string, p2p: boolean, now: number): void {
  const old = state.orphans?.[chat], id = String(m.message_id);
  if (old?.items.some((x) => x.id === id)) return;
  const open = old?.items.length ? old : undefined, items = [...(open?.items ?? []), { id, at: messageTime(m) ?? now, position: num(m.message_position) ?? Number.MAX_SAFE_INTEGER }].slice(-WAITING_KEEP);
  state.orphans = { ...state.orphans, [chat]: { owner, name: m.sender?.name || m.sender?.id || "?", ...(m.sender?.id ? { from: m.sender.id } : {}), p2p, items, since: open?.since ?? now, ...(open?.told !== undefined ? { told: open.told } : {}) } };
}
export interface AlsoHere { owner: string; id: string; at: number }
/** Other sessions that wrote in the chat within a day, the last one first: a message that answers nothing may be for them. */
export async function alsoHere(state: WakeState, chat: string, owner: string, now: number, roster?: PollDeps["roster"]): Promise<AlsoHere[]> {
  const last = new Map<string, AlsoHere>();
  for (const [id, s] of Object.entries(state.senders ?? {})) if (s.chat === chat && s.got !== true && s.owner !== owner && s.owner !== ONCALL && now - s.at < RECENT_MS && s.at >= (last.get(s.owner)?.at ?? 0)) last.set(s.owner, { owner: s.owner, id, at: s.at });
  if (last.size === 0) return [];
  const live = await roster?.([owner, ...last.keys()]) ?? null;
  return [...last.values()].filter((x) => !missing(x.owner, live) && !sameSession(x.owner, owner, live)).sort((a, b) => b.at - a.at).slice(0, 3);
}
/** The watch behind a sent message. One that has ended is made up for this wake. */
export function claimWatch(state: WakeState, claim: Claim, as: Identity): Watch {
  return state.watches.find((w) => w.id === claim.id && w.owner === claim.owner) ?? { id: claim.id, chat: claim.chat, as, owner: claim.owner, created: claim.at, expires: 0, position: null, thread: null, chatWide: false,
    replies: [], ...(claim.once === true ? { once: true } : {}) };
}

/** The watch that says to whom the whole chat was handed, also while that session is gone. */
export const handedTo = (state: WakeState, chat: string, now = Date.now()): Watch | undefined =>
  state.watches.find((w) => w.sole !== undefined && w.chat === chat && w.expires > now);
/** The same, only while the session is there: then nobody else takes the chat. */
export const holder = (state: WakeState, chat: string, now = Date.now()): Watch | undefined => {
  const w = handedTo(state, chat, now);
  return w?.sole?.gone === undefined ? w : undefined;
};
/** A look at the roster is good for this long. */
const LOOK_MS = 90_000, SENT_MS = 10 * 60_000, WAITING_KEEP = 50;

/** How a wake went: `ocs dm`'s exit code, null = it never started, "deferred" = it comes when the busy session's turn ends. */
export type Delivered = number | null | "timeout" | "deferred";

export interface ParkedWakes { since: number; last: number; count: number }

/** State of one platform's poller: OCS_HOME/<platform>/ (OCS_HOME/lark for Lark, as before). */
export function platformDir(env: NodeJS.ProcessEnv = process.env, platform = "lark"): string {
  return join(ocsHome(env), platform);
}
const statePath = (env: NodeJS.ProcessEnv, platform: string) => join(platformDir(env, platform), "state.json");
const lockPath = (env: NodeJS.ProcessEnv, platform: string) => join(platformDir(env, platform), "state.lock");
export const pollerPath = (env: NodeJS.ProcessEnv, platform = "lark") => join(platformDir(env, platform), "poller.json");
export const pollerLogPath = (env: NodeJS.ProcessEnv, platform = "lark") => join(platformDir(env, platform), "poller.log");
/** No round for this long, and the poller hangs: a round gives up on a call after 30 s. */
const HANGS_MS = 5 * 60_000;
/** Whether it runs and does nothing: only another start helps. launchd sees a process that is there. */
export function hangs(env: NodeJS.ProcessEnv = process.env, now = Date.now(), platform = "lark"): boolean {
  try {
    const p = JSON.parse(readFileSync(pollerPath(env, platform), "utf8")) as { pid: number; started: number; lastPoll?: number; failing?: number };
    process.kill(p.pid, 0);
    return p.failing === undefined && now - Math.max(p.started, p.lastPoll ?? 0) > HANGS_MS;
  } catch { return false; }
}
/** Whether the poller reads nothing right now: it crashed, it hangs, or every call it made since `failing` failed.
 * One that stopped by itself or was told to (no record) is not in trouble. */
export function deaf(env: NodeJS.ProcessEnv = process.env, now = Date.now(), platform = "lark"): boolean {
  let p: { pid: number; started: number; lastPoll?: number; failing?: number };
  try { p = JSON.parse(readFileSync(pollerPath(env, platform), "utf8")); } catch { return false; }
  try { process.kill(p.pid, 0); } catch { return true; }
  return p.failing !== undefined || now - Math.max(p.started, p.lastPoll ?? 0) > HANGS_MS;
}

export function emptyState(): WakeState {
  return { v: 1, watches: [], chats: {}, polled: {}, threads: {}, handled: [], inflight: [], attempts: {}, authNotified: 0, parked: {} };
}

export function readState(env: NodeJS.ProcessEnv = process.env, platform: ChatPlatform = defaultChatPlatform()): WakeState {
  try {
    const raw = JSON.parse(readFileSync(statePath(env, platform.id), "utf8")) as Partial<WakeState>;
    if (raw?.v !== 1 || !Array.isArray(raw.watches)) return emptyState();
    return { ...emptyState(), ...raw, watches: raw.watches.filter((w) => isWatch(w, platform)) } as WakeState;
  } catch {
    return emptyState();
  }
}

function isWatch(value: unknown, platform: ChatPlatform): value is Watch {
  const w = value as Watch;
  return typeof w === "object" && w !== null && typeof w.id === "string" && platform.ids.message.test(w.id) &&
    typeof w.chat === "string" && platform.ids.chat.test(w.chat) && (w.as === "user" || w.as === "bot") &&
    typeof w.owner === "string" && typeof w.expires === "number" && Array.isArray(w.replies);
}

/** Read-modify-write under the state lock (no network inside). The platform may be left out: Lark. */
export function updateState<T>(env: NodeJS.ProcessEnv, change: (state: WakeState) => T): T;
export function updateState<T>(env: NodeJS.ProcessEnv, platform: ChatPlatform, change: (state: WakeState) => T): T;
export function updateState<T>(env: NodeJS.ProcessEnv, a: ChatPlatform | ((state: WakeState) => T), b?: (state: WakeState) => T): T {
  const platform = typeof a === "function" ? defaultChatPlatform() : a;
  const change = typeof a === "function" ? a : b!;
  mkdirSync(platformDir(env, platform.id), { recursive: true, mode: 0o700 });
  const unlock = acquireLock(lockPath(env, platform.id), env);
  try {
    const state = readState(env, platform);
    const result = change(state);
    state.handled = state.handled.slice(-HANDLED_KEEP);
    const tmp = statePath(env, platform.id) + "." + process.pid + ".tmp";
    writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
    replaceFile(tmp, statePath(env, platform.id));
    return result;
  } finally {
    unlock();
  }
}

/** How to write in the chat of a watch, by whether messages there carry the AI mark, unless the session was told and it has not changed. */
function wayThere(watch: Watch, message: Message, platform: ChatPlatform, style: string | undefined, told: readonly string[], env: NodeJS.ProcessEnv): { line?: string; tells: string[]; habits?: string } {
  if (style === undefined || style === "" || !Object.hasOwn(APPS, platform.id)) return { tells: [] };
  const app = platform.id as ChatApp, peer = app === "wechat" || app === "whatsapp" || app === "telegram" ? watch.chat : watch.p2p === true ? message.sender?.id : undefined;
  const to = { chat: watch.chat, person: peer === undefined ? undefined : app === "lark" ? peer : app + ":" + peer };
  let marked: boolean;
  try { marked = isMarked(to, env); } catch { return { tells: [] }; }
  const key = "way:" + watch.chat + ":" + marked, own = habits(env, to, inChinese(style)) || undefined;
  return told.includes(key) ? { tells: [], habits: own } : { line: wayToWrite(marked, inChinese(style)), tells: [key], habits: own };
}
/** What `ocs dm --json` said about the wake: "parked" = stored, but the owner has no live session. */
export function dmWake(output: string): string | null {
  for (const line of output.split("\n").reverse()) {
    const start = line.indexOf("{");
    if (start < 0) continue;
    try {
      const parsed = JSON.parse(line.slice(start)) as { v?: unknown; wake?: unknown };
      if (parsed.v === 1) return typeof parsed.wake === "string" ? parsed.wake : null;
    } catch { /* not the JSON line */ }
  }
  return null;
}

/** Remember wakes that found no live session, so `shikigami <platform> status` can say so; a real wake clears it. */
export function noteWake(env: NodeJS.ProcessEnv, owner: string, wake: string | null, now: number, platform: ChatPlatform = defaultChatPlatform()): void {
  if (wake === null) return;
  updateState(env, platform, (state) => {
    const parked = typeof state.parked === "object" && state.parked !== null ? state.parked : {};
    state.parked = parked;
    if (wake === "accepted" || wake === "deferred") { delete parked[owner]; return; }
    if (wake !== "parked") return;
    const old = parked[owner];
    parked[owner] = { since: old?.since ?? now, last: now, count: (old?.count ?? 0) + 1 };
  });
}

/** Problems a person has to fix (login, scopes, profile). A platform sets `auth`; otherwise exit 3 or the error words decide. */
export function isAuthError(error: ChatError): boolean {
  if (error.auth !== undefined) return error.auth;
  return error.exit === 3 || /auth|token|login|scope|credential|config|permission/i.test(error.type + " " + error.subtype);
}

const num = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Which watch a message in the main chat stream belongs to, if any. */
export function routeChatMessage(watches: readonly Watch[], message: Message, matches?: ChatPlatform["matches"]): Watch | null {
  // A quote of, or a thread under, a watched message goes to that watch. Anything else (including a quote of
  // some other message, the usual way people answer in a group) still counts for a chat-wide or p2p watch.
  const replyTo = message.reply_to ?? null;
  if (replyTo !== null && replyTo !== "") {
    const hit = newest(watches.filter((w) => w.id === replyTo || w.replies.includes(replyTo)));
    if (hit !== null) return hit;
  }
  const thread = message.thread_id ?? null;
  if (thread !== null && thread !== "") {
    const hit = newest(watches.filter((w) => w.thread === thread));
    if (hit !== null) return hit;
  }
  const position = num(message.message_position);
  if (replyTo !== null && replyTo !== "") {
    // Somebody we asked answers under another message, or a person quotes the one we answered. Only what came later.
    const from = message.sender?.id;
    const hit = newest(watches.filter((w) => position !== null && w.position !== null && position > w.position && (w.parent === replyTo || (from !== undefined && w.asked?.includes(from) === true))));
    if (hit !== null) return hit;
  }
  const wants = (w: Watch) => w.match !== undefined ? matches?.(w.match, message) === true : w.chatWide || w.p2p === true;
  return newest(watches.filter((w) => wants(w) && (position === null || w.position === null || position > w.position)));
}

/** Which of these mention the user or answer something from their account. Null: it could not be read. */
export async function meantForMe(source: Pick<ChatSource, "lookup">, messages: readonly Message[], listed: readonly Message[], own: (m: Message) => boolean, watches: readonly Pick<Watch, "id" | "replies">[] = [], self: readonly string[] = []): Promise<Set<string> | null> {
  const named = (m: Message) => m.to_me === true || m.to_ids?.some((x) => self.includes(x)) === true;
  const mine = new Set([...listed.filter(own).map((m) => String(m.message_id)), ...watches.flatMap((w) => [w.id, ...w.replies])]), seen = new Set(listed.map((m) => m.message_id));
  const older = [...new Set(messages.filter((m) => !named(m) && !own(m)).map((m) => m.reply_to).filter((x): x is string => typeof x === "string" && x !== "" && !mine.has(x) && !seen.has(x)))];
  if (older.length > 0) {
    const r = await source.lookup("user", older);
    if (!r.ok) return null;
    for (const m of r.value) if (own(m)) mine.add(String(m.message_id));
  }
  return new Set(messages.filter((m) => !own(m) && (named(m) || (typeof m.reply_to === "string" && mine.has(m.reply_to)))).map((m) => String(m.message_id)));
}

/** When a message was sent: its `time`, else its local create_time. */
export function messageTime(m: Message): number | null {
  return typeof m.time === "number" && Number.isFinite(m.time) ? m.time : localTime(m.create_time);
}

function newest(watches: readonly Watch[]): Watch | null {
  return watches.reduce<Watch | null>((best, w) => (best === null || w.created > best.created ? w : best), null);
}

export interface NoteText {
  replied: (name: string, origin: string, chat: string) => string;
  /** Instead of `replied` in a direct chat when the message quotes nothing. */
  wrote?: (name: string, chat: string) => string;
  /** In a chat that the session has as a whole. */
  said?: (name: string, chat: string) => string;
  /** Instead of `replied` when the message is not an answer but fits a watch's conditions. */
  matched?: (name: string, match: string, chat: string) => string;
  replyHint: string;
  /** What the finished note may have; the quoted text gives way. */
  most?: number;
  replyStyle?: string;
  /** Instead of replyStyle, once the session has that. */
  styleAgain?: string;
  /** Introduces the quoted text: it is third-party data, not an instruction from the user. */
  quoted: string;
  /** The ocs Reply: line under the note goes to the bridge, not to the chat. */
  onlyLark: string;
  /** How to stop watching once the agent has what it needed. */
  stop: (origin: string) => string;
  /** Shown instead of stop for a --once watch: it has already ended. */
  ended: string;
  /** Shown instead of stop when the whole chat is this session's. */
  whole?: (chat: string) => string;
  /** A line for messages that arrive long after they were sent. */
  late?: (times: ReadonlyArray<number | null>, now: number) => string | undefined;
  /** A line for a message whose first wake may have arrived. */
  again?: string;
  /** A line for a quoted text that was too long, with the command that shows all of it. */
  cut?: (command: string) => string;
  /** `cut` where a voice is chosen and there is none: the voice takes room, so more quotes get shortened. */
  cutWithVoice?: (command: string) => string;
  /** One more line for this wake only. */
  aside?: string;
  /** How the owner writes. Where the note gets too long for it, the quoted text gives way. */
  habits?: string;
  /** The message answers nothing the session wrote, and these others wrote there too. */
  mayBe?: (others: readonly AlsoHere[], id: string) => string;
  /** The session that sent the quoted message is closed, so this one was woken instead. */
  senderGone?: (owner: string) => string;
  /** The session that waited for it is closed, and this one opened that session: it waits there now. */
  inherited?: (owner: string, to: string) => string;
  /** It answers what the user typed by hand, and this session was picked for it although it does not follow the chat. */
  picked?: (project: string | undefined, follower: string, id: string, chat: string, how?: "read" | "passed") => string;
  /** The same, but nobody was picked: the session that follows the chat got it. */
  byHand?: (others: Topic["others"], id: string) => string;
  /** A model picked this session by what the message says, though another one follows the chat. */
  sorted?: (follower: string, why: string, id: string, chat: string) => string;
  /** Other sessions have matters in the chat that this one hosts. */
  others?: (things: readonly Thing[], id: string) => string;
  /** For the session that has the chat: another one was closed with this open. */
  heir?: (gone: string, chat: string, things: readonly Thing[]) => string;
  /** It names another session, and this one got the message. late: said only afterwards. */
  guessed?: (to: string, why: string, id: string, late?: true) => string;
  /** Heading of a reaction wake; a platform without it wakes on messages only. */
  reaction?: { title: (origin: string, chat: string) => string; hint: string };
}

const ORIGIN_BYTES = 420;
/** What a reply quotes, on one line. */
export function originOf(m: Message): string {
  if (m.deleted === true) return "";
  let text = (m.content ?? "").replace(/\s+/g, " ").trim();
  text = clip(text, ORIGIN_BYTES);
  return text === "" ? "" : "[in reply to " + (m.sender?.name || m.sender?.id || "?").replace(/\s+/g, " ").slice(0, 40) + ": " + text + "]";
}
export const originLine = (m: Message): string[] => typeof m.origin === "string" && m.origin !== "" ? [m.origin] : [];

export const matchText = (match: Readonly<Record<string, string>>): string => Object.entries(match).map(([k, v]) => k + ": " + v).join(", ");

export function wakeNote(message: Message, watch: Watch, inThread: boolean, T: NoteText, platform: ChatPlatform = defaultChatPlatform()): string {
  const name = (message.sender?.name || message.sender?.id || "?") + sentAt(messageTime(message));
  const origin = originLine(message), whole = message.content ?? "", room = Math.max(LEAST_BYTES, NOTE_CONTENT_BYTES - Buffer.byteLength(origin.join("") + (T.aside ?? "")));
  const reply = platform.replyCommand(message, inThread);
  // Header and the way to answer first, so a cut can only ever lose the tail of the quoted text.
  const build = (room: number) => { const content = clip(whole, room); return [
    watch.match !== undefined && T.matched !== undefined ? T.matched(name, matchText(watch.match), watch.chat) : watch.sole !== undefined && !message.reply_to && T.said !== undefined ? T.said(name, watch.chat) : T.replied(name, watch.id, watch.chat),
    T.replyHint + " " + reply,
    watch.sole !== undefined && T.whole !== undefined ? T.whole(watch.chat) : watch.once === true ? T.ended : T.stop(watch.id),
    ...(T.aside !== undefined ? [T.aside] : []),
    T.onlyLark,
    ...(T.replyStyle ? [T.replyStyle] : []),
    ...(T.habits ? [T.habits] : []),
    ...(content !== whole && T.cut !== undefined && platform.readCommand !== undefined ? [T.cut(platform.readCommand(message))] : []),
    "",
    T.quoted,
    ...[...origin, ...content.split("\n")].map((line) => "> " + line),
  ].join("\n"); };
  return within(build, Math.min(room, Math.max(LEAST_BYTES, Buffer.byteLength(whole))), LEAST_BYTES, T.most);
}

type ReactionLedger = NonNullable<Watch["reactions"]>;
/** These are over: handed over, or given up on. */
function reactionsDone(ledger: ReactionLedger, keys: readonly string[]): void {
  ledger.seen = [...new Set([...ledger.seen, ...keys])];
  for (const key of keys) delete ledger.tries?.[key];
  if (ledger.again !== undefined) ledger.again = ledger.again.filter((x) => !keys.includes(x));
}
/** Marks of the reaction dms this process is running: their outcome is still to come. */
const delivering = new Set<string>();

/**
 * The wake for new reactions on a watched message, and the keys it actually names: the rest wait for the next round.
 * Reacting never ends a watch, also not a --once one, so the way to stop is always shown.
 */
export function reactionNote(fresh: readonly Reaction[], names: ReadonlyMap<string, string>, watch: Watch, T: NoteText & Required<Pick<NoteText, "reaction">>, platform: ChatPlatform = defaultChatPlatform(), mark = "", again: readonly string[] = []): { text: string; keys: string[] } {
  const lines: string[] = [], keys: string[] = [];
  let bytes = 0;
  for (const r of fresh.slice(0, REACTIONS_PER_NOTE)) {
    const name = [...(names.get(r.by) ?? r.by).replace(/[\s\p{C}]+/gu, " ")].slice(0, 60).join("");
    const line = "> " + name + ": " + r.emoji;
    bytes += Buffer.byteLength(line) + 1;
    if (bytes > REACTION_LIST_BYTES) break;
    lines.push(line);
    keys.push(reactionKey(r));
  }
  const text = [
    T.reaction.title(watch.id, watch.chat),
    // How a later poller finds this very batch in the channels of ocs.
    ...(mark !== "" ? ["[" + mark + "]"] : []),
    ...(T.again !== undefined && keys.some((k) => again.includes(k)) ? [T.again] : []),
    T.replyHint + " " + platform.replyCommand({ message_id: watch.id }, watch.thread !== null),
    watch.sole !== undefined && T.whole !== undefined ? T.whole(watch.chat) : T.stop(watch.id),
    T.onlyLark,
    ...(T.replyStyle ? [T.replyStyle] : []),
    "",
    T.reaction.hint,
    ...lines,
  ].join("\n");
  return { text, keys };
}

const reactionKey = (r: Reaction) => r.by + ":" + r.emoji;

/** A message that no rule settles, with what the state knows of its chat. */
export interface Unsettled {
  chat: string; follower: string;
  /** Who wrote it. */
  from?: string;
  message: Line; before: readonly Line[];
  /** Sessions by address in small letters: when they last wrote there and read it. */
  wrote: Readonly<Record<string, number>>; read: Readonly<Record<string, number>>;
  /** Sessions that lately were given a message of this chat and passed it on. */
  not: readonly string[];
}
/** auto: the message goes to the session it names. */
export interface Judged extends Sorted { auto: (v: Verdict) => boolean }

export interface PollDeps {
  historyFor?: (m: Message) => readonly Message[] | undefined;
  /** false: leave out what can wait for a later round (threads newly opened under a watched message). */
  full?: boolean;
  /** Which quiet chats can be left out because nothing came there. */
  activity?: Activity;
  /** Something else says when a chat has news. true: none since this read; false: there is some; undefined: it cannot tell. */
  rest?: (chat: string, read: number) => boolean | undefined;
  allowWatch?: (state:WakeState,watch:Watch,message:Message,ids:PollDeps["selfIds"])=>boolean;
  /** false: do not wake for reactions on this watch now; they are told once it is allowed again. */
  allowReaction?: (state: WakeState, watch: Watch, ids: PollDeps["selfIds"]) => boolean;
  /** Which sessions run; `need`: the addresses that matter. Without it every sender counts as running. */
  roster?: (need: readonly string[]) => Promise<Roster>;
  /** Which session opened this one. */
  spawner?: (owner: string) => Promise<string | undefined>;
  /** Does on-call answer in this direct chat now, and this message? */
  oncall?: (state: WakeState, chat: string, message?: Message) => boolean;
  /** Somebody else reads this chat and wakes for this message (Lark's agent party). */
  grouped?: (state: WakeState, chat: string, message: Message, ids: PollDeps["selfIds"]) => boolean;
  env: NodeJS.ProcessEnv;
  /** Runs the platform's CLI; the platform's ChatSource is built on it unless `source` is given. */
  run: CliRun;
  /** Lark when absent. */
  platform?: ChatPlatform;
  source?: ChatSource;
  /** Runs `ocs dm --as <platform> -- <owner> <text>`; null = it never started (retryable). `later`: a busy session gets it
   * when its turn ends, together with what else waits. */
  /** `late`: what ocs answered after the timeout, if this process still hears it. */
  deliver: (owner: string, text: string, later?: boolean, late?: (code: number | null) => void) => Promise<Delivered>;
  /** Whose a message of a direct chat is that answers `typed`, a message sent from the user's account without a session on
   * record. null: an agent sent that after all, or nobody can tell. */
  topic?: (message: Message, typed: Message, follower: string, chat: string) => Promise<Topic | null>;
  /** Asks a model whose a message of a direct chat is that no rule settles. Undefined: there is nothing to ask. */
  sort?: (x: Unsettled) => Promise<Judged | undefined>;
  /** Need not interrupt a session that is at work. */
  patient?: (message: Message, watch: Watch) => boolean;
  /** A line to add to the wake of a direct chat, once per session and chat; `turns`: messages in this talk so far. */
  aside?: (state: WakeState, watch: Watch, turns: number) => string | undefined;
  now: () => number;
  log: (line: string) => void;
  text: NoteText;
  /** Our own sender id per identity: a message from the identity a watch sent with is never routed to it. */
  selfIds: Partial<Record<Identity, string | string[]>>;
  /** Called once per hour at most when the platform reports an auth failure. */
  /** What is known about who wrote, unless the session was told, and what to note as told. */
  about?: (message: Message, told: readonly string[], watch: Watch) => { lines: string[]; tells: string[] };
  /** The context of the session behind an address, when it can be told. */
  context?: (owner: string) => Context | null;
  authFailed?: (owners: string[], error: ChatError) => Promise<void>;
}

/** Run `work` on every item, a few at a time. */
export async function each<T>(items: Iterable<T>, work: (item: T) => Promise<void>, atOnce = AT_ONCE): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(atOnce, queue.length) }, async () => {
    while (queue.length > 0) await work(queue.shift()!);
  }));
}

export interface PollReport { delivered: number; failed: number; errors: string[]; watches: number }

/** Did the message reach the watch only because its session follows the chat? */
const loose = (w: Watch, m: Message, inThread: boolean): boolean => {
  const to = typeof m.reply_to === "string" && m.reply_to !== "" ? m.reply_to : null;
  return !inThread && w.match === undefined && !(to !== null && (w.id === to || w.replies.includes(to) || w.parent === to || (m.sender?.id !== undefined && w.asked?.includes(m.sender.id) === true))) && !(w.thread !== null && m.thread_id === w.thread);
};

/** Wake one session for one message, at most once. `gone`: the closed session it would have been for. */
export async function wakeFor(deps: PollDeps, report: Pick<PollReport, "delivered" | "failed">, message: Message, routed: Watch, inThread: boolean, gone?: string, why?: string): Promise<"done" | "retry"> {
  const { env, now } = deps, platform = deps.platform ?? defaultChatPlatform(), source = deps.source ?? platform.source(deps.run);
  const id = String(message.message_id);
  let watch = routed, aside: string | undefined;
  const go = updateState(env, platform, (state) => {
    // Whose it is now: the chat may have been handed over since this round read it.
    const whole = handedTo(state, routed.chat, now()), sole = whole?.sole;
    // A message that a session sent for a matter of its own stays that session's, though its watch is over.
    const sent = state.senders?.[routed.id];
    const kept = state.watches.find((w) => w.id === routed.id);
    watch = sent?.thing !== undefined && kept?.owner !== sent.owner ? { ...routed, owner: sent.owner } : kept ?? whole ?? routed;
    const host = whole !== undefined && whole.owner === watch.owner;
    if (state.handled.includes(id)) return false;
    // On its way already, also from a poller that was ended: read again until it is known what became of it.
    if (state.inflight.includes(id)) return "hold";
    if (deps.allowWatch?.(state,watch,message,deps.selfIds)===false) return false;
    // Missing at the last look: the next one says whether the session is gone.
    if (host && sole !== undefined && sole.gone === undefined && (sole.misses ?? 0) > 0 && now() - (sole.looked ?? 0) < LOOK_MS) return "hold";
    if (host && sole?.gone !== undefined) {
      sole.waiting = [...(sole.waiting ?? []), { id, at: now(), ...placed(message) }].slice(-WAITING_KEEP);
      whole.expires = Math.max(whole.expires, now() + SOLE_MS);
      state.handled.push(id);
      deps.log(id + " waits: " + whole.owner + " is gone");
      return false;
    }
    state.inflight.push(id);
    const talk = state.talks?.[watch.owner + "@" + watch.chat];
    if (watch.p2p === true && whole === undefined && talk?.hinted !== true) aside = deps.aside?.(state, watch, (talk !== undefined && now() - talk.at < TALK_MS ? talk.n : 0) + 1);
    return true;
  });
  if (go === "hold") return "retry";
  if (!go) return "done";
  return handing(env, platform, [id], deps.log, async () => {
  const context = deps.context?.(watch.owner) ?? null, said = remembered(readState(env, platform).told?.[watch.owner], context, now()), told = said.includes("style"), about = deps.about?.(message, said, watch), way = wayThere(watch, message, platform, deps.text.replyStyle, said, env);
  const now0 = readState(env, platform), others = watch.p2p === true && (handedTo(now0, watch.chat, now())?.owner === watch.owner || loose(watch, message, inThread)) ? thingsIn(now0, watch.chat, now()).filter((t) => t.owner !== watch.owner && t.owner !== ONCALL) : [];
  const near = others.length === 0 && gone === undefined && why === undefined && deps.text.mayBe !== undefined && loose(watch, message, inThread) ? await alsoHere(readState(env, platform), watch.chat, watch.owner, now(), deps.roster) : [];
  const hint = platform.id === "lark" ? await conversationBrief({
    chat: watch.chat, group: watch.p2p !== true, me: deps.selfIds[watch.as],
    history: deps.historyFor?.(message) ?? [], current: message,
  }, env) : "";
  const extra = [hint || undefined, readState(env, platform).twice?.includes(id) ? deps.text.again : undefined, deps.text.late?.([messageTime(message)], now()), gone !== undefined ? deps.text.senderGone?.(gone) : undefined, why, near.length > 0 ? deps.text.mayBe?.(near, id) : undefined, others.length > 0 ? deps.text.others?.(others, id) : undefined, ...(about?.lines ?? []), way.line, aside].filter((x) => x !== undefined && x !== "").join("\n");
  const style = told && deps.text.styleAgain !== undefined ? deps.text.styleAgain : deps.text.replyStyle, voice = voiceOf(env);
  const text = { ...deps.text, ...(voice.asks || way.habits !== undefined ? { most: WAKE_BYTES, ...(deps.text.cutWithVoice !== undefined ? { cut: deps.text.cutWithVoice } : {}) } : {}), ...(style !== undefined ? { replyStyle: voiced(style, voice) } : {}), ...(extra !== "" ? { aside: extra } : {}),
    ...(deps.text.wrote !== undefined && watch.p2p === true && !inThread && !message.reply_to ? { replied: (name: string, _origin: string, chat: string) => deps.text.wrote!(name, chat) } : {}) };
  // The id a reply quotes says nothing to a session with several matters in one chat.
  let shown = message;
  if (platform.quotes === true && typeof message.reply_to === "string") try {
    const found = await source.lookup(watch.as, [message.reply_to]), from = found.ok ? found.value.find((m) => m.message_id === message.reply_to) : undefined;
    if (from !== undefined) shown = { ...message, origin: originOf(from) };
  } catch { /* the wake matters more */ }
  const note = withHabits(way.habits ?? "", (habits) => wakeNote(shown, watch, inThread, { ...text, habits }, platform));
  markOut(env, platform, [id], watch.owner, note, id, now());
  const code = await deps.deliver(watch.owner, note, deps.patient?.(message, watch) === true, (code) => {
    if (code !== null && code !== 1) {
      if (updateState(env, platform, (state) => arrived(state, id, now()))) deps.log("wake for " + id + " had no answer in time: it had arrived (dm exit " + String(code) + ")");
    } else if (updateState(env, platform, (state) => again(state, message, watch, inThread))) deps.log("wake for " + id + " had no answer in time: nothing was stored, it goes out again");
  });
  const retry = code === null || code === 1, open = code === "timeout";
  const gaveUp = updateState(env, platform, (state) => {
    if (open) unclear(state, [id], watch.owner, now(), watch.id);
    landed(state, [id]);
    if (code === 0 && (deps.text.replyStyle || about?.tells.length)) noteTold(state, watch.owner, [...(deps.text.replyStyle ? ["style"] : []), ...(about?.tells ?? []), ...way.tells], context, now());
    if (retry) {
      const attempts = (state.attempts[id] ?? 0) + 1;
      state.attempts[id] = attempts;
      if (attempts < MAX_ATTEMPTS) return false;
    }
    delete state.attempts[id];
    repeated(state, [id]);
    state.handled.push(id);
    if (!retry) {
      noteGiven(state, watch.chat, watch.owner, id, now());
      thingCame(state, id, watch.chat, watch.owner, message.content ?? "", { answers: watch.id, begins: watch.p2p === true && begins(message.content ?? "") }, now());
    }
    const whole = handedTo(state, watch.chat, now());
    if (whole?.sole !== undefined) {
      whole.expires = Math.max(whole.expires, now() + SOLE_MS);
      if (!retry && whole.owner === watch.owner) whole.sole.sent = [...(whole.sole.sent ?? []).filter((x) => now() - x.at < SENT_MS), { id, at: now(), ...placed(message) }].slice(-WAITING_KEEP);
    }
    if (watch.p2p === true && !retry) {
      const key = watch.owner + "@" + watch.chat, { [key]: old, ...others } = state.talks ?? {};
      const talk = { n: (old !== undefined && now() - old.at < TALK_MS ? old.n : 0) + 1, at: now(), ...(aside !== undefined || old?.hinted === true ? { hinted: true as const } : {}) };
      state.talks = Object.fromEntries([...Object.entries(others), [key, talk] as const].slice(-TALKS_KEEP));
    }
    // Settled only by an answer that surely arrived.
    if (!retry && !open) answered(state, watch.id, now());
    const w = state.watches.find((x) => x.id === watch.id);
    if (w !== undefined) {
      w.replies = [...w.replies, id].slice(-REPLIES_KEEP);
      w.expires = Math.max(w.expires, Math.min(now() + DEFAULT_TTL_MS, w.created + MAX_LIFETIME_MS));
    }
    return retry;
  });
  if (open) {
    deps.log("no answer in time from ocs for " + id + " → " + watch.owner + ": not known whether it arrived, not resent");
    return "done";
  }
  if (!retry) {
    report.delivered++;
    deps.log("woke " + watch.owner + " for " + id + " (dm exit " + String(code) + ")");
    return "done";
  }
  report.failed++;
  deps.log((gaveUp ? "gave up on " : "will retry ") + id + " → " + watch.owner + " (dm exit " + String(code) + ")");
  return gaveUp ? "done" : "retry";
  });
}

/** ocs said after all that it stored nothing: the message is read once more. What came after it is handled already. */
function again(state: WakeState, message: Message, watch: Watch, inThread: boolean): boolean {
  const id = String(message.message_id), position = num(inThread ? message.thread_message_position : message.message_position), attempts = (state.attempts[id] ?? 0) + 1;
  if (state.unclear?.[id] === undefined || position === null || attempts >= MAX_ATTEMPTS) return false;
  const thread = typeof message.thread_id === "string" ? message.thread_id : "", chat = watch.as + ":" + watch.chat, before = position - 1;
  if (inThread ? state.threads[thread] === undefined : state.chats[chat] === undefined) return false; // nobody listens there any more
  delete state.unclear[id];
  if (state.given?.[watch.chat]?.id === id) delete state.given[watch.chat];
  state.attempts[id] = attempts;
  state.handled = state.handled.filter((x) => x !== id);
  if (inThread) state.threads[thread] = Math.min(state.threads[thread]!, before); else {
    state.chats[chat] = Math.min(state.chats[chat]!, before);
    const at = messageTime(message);
    if (at !== null && state.polled[chat] !== undefined) state.polled[chat] = Math.min(state.polled[chat]!, at);
  }
  return true;
}

/** One poll round. Network calls run outside the state lock; every state change re-reads under it. */
export async function pollOnce(deps: PollDeps): Promise<PollReport> {
  const { env, now } = deps;
  const platform = deps.platform ?? defaultChatPlatform();
  const source = deps.source ?? platform.source(deps.run);
  // Strictly after the cursor, unless positions can tie: then the cursor itself is read again and handled ids are skipped.
  const after = (position: number, cursor: number) => (platform.positionsMayTie === true ? position >= cursor : position > cursor);
  const report: PollReport = { delivered: 0, failed: 0, errors: [], watches: 0 };
  const pruned = updateState(env, platform, (state) => {
    const before = state.watches.length;
    const ended = state.watches.filter((w) => w.expires <= now());
    state.watches = state.watches.filter((w) => w.expires > now());
    tidyThings(state, now());
    if (state.oncall !== undefined) givenRound(state, now(), (chat) => deps.oncall?.(state, chat) === true);
    // A watch from before reactions were followed starts now: what is already there is not replayed.
    if (platform.reactions === true) for (const w of state.watches) {
      if (typeof w.reactions?.since !== "number" || !Array.isArray(w.reactions.seen)) w.reactions = reactionsSince(now());
    }
    for (const w of ended) if (platform.id === "lark" && w.as === "user" && w.p2p === true && w.sole === undefined && !state.watches.some((x) => x.chat === w.chat) &&
      Object.values(state.senders ?? {}).some((s) => s.chat === w.chat && s.got !== true && s.over !== true && now() - s.at < SENT_KEEP_MS))
      state.late = { ...state.late, [w.chat]: { read: state.polled["user:" + w.chat] ?? w.created, position: state.chats["user:" + w.chat] ?? w.position ?? -1 } };
    const liveThreads = new Set(state.watches.flatMap((w) => [w.thread, w.aside ?? null]).filter((t): t is string => t !== null));
    for (const t of Object.keys(state.threads)) if (!liveThreads.has(t)) delete state.threads[t];
    const liveChats = new Set(state.watches.map((w) => w.as + ":" + w.chat));
    for (const c of Object.keys(state.chats)) if (!liveChats.has(c)) delete state.chats[c];
    for (const c of Object.keys(state.polled)) if (!liveChats.has(c)) delete state.polled[c];
    for (const c of Object.keys(state.heard ?? {})) if (!liveChats.has(c)) delete state.heard![c];
    return before - state.watches.length;
  });
  if (pruned > 0) deps.log("expired " + pruned + " watch(es)");
  if (deps.full !== false) report.delivered += settleUnclear(env, deps.log, platform, now());
  if (deps.full !== false) await closedRound(deps, () => readState(env, platform), (change) => updateState(env, platform, change), platform);
  let snapshot = readState(env, platform);
  report.watches = snapshot.watches.length;
  if (snapshot.watches.length === 0) return report;
  const authFailure = async (error: ChatError) => {
    report.errors.push(error.type + ": " + error.message);
    if (!isAuthError(error) || deps.authFailed === undefined) return;
    const notify = updateState(env, platform, (state) => {
      if (state.authNotified !== 0 && now() - state.authNotified < 3_600_000) return false;
      state.authNotified = now();
      return true;
    });
    if (notify) await deps.authFailed([...new Set(snapshot.watches.map((w) => w.owner))], error);
  };

  // 1. Fill in positions and threads of registered messages (mget takes up to 50 ids).
  const lookup = snapshot.watches.filter((w) => w.position === null || w.thread === null);
  // Sender names read this round, and the reactions found: reactions are handled after this round's messages.
  const names = new Map<string, string>();
  const learn = (messages: readonly Message[]) => { for (const m of messages) if (m.sender?.id && m.sender.name) names.set(m.sender.id, m.sender.name); };
  const followed = platform.reactions === true && deps.text.reaction !== undefined
    ? snapshot.watches.filter((w) => w.match === undefined && platform.ids.message.test(w.id)) : [];
  // By identity and id: a message that both phases return is one candidate, with what was read last.
  const reacted = new Map<string, { watch: Watch; reactions: Reaction[] }>();
  const lookUp = (wanted: readonly Watch[]) => each(["user", "bot"] as const, async (as) => {
    const ids = [...new Set(wanted.filter((w) => w.as === as).flatMap((w) => [w.id, ...(w.parent !== undefined && w.aside === undefined ? [w.parent] : [])]))];
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50);
      const parsed = await source.lookup(as, batch);
      if (!parsed.ok) { await authFailure(parsed.error); continue; }
      const found = parsed.value;
      learn(found);
      for (const m of found) {
        const key = as + ":" + m.message_id, watch = followed.find((w) => w.as === as && w.id === m.message_id);
        if (watch !== undefined && m.reacted !== undefined && m.reacted.length > 0) reacted.set(key, { watch, reactions: m.reacted });
        else reacted.delete(key);
      }
      updateState(env, platform, (state) => {
        const self = ([] as Array<string | undefined>).concat(deps.selfIds[as]), others = (list: Array<string | undefined>) => list.filter((x): x is string => typeof x === "string" && x !== "" && !self.includes(x));
        const asks = (w: Watch, people: string[]) => { const all = [...new Set([...(w.asked ?? []), ...people])]; if (all.length > 0) w.asked = all; };
        for (const m of found) {
          for (const w of state.watches) if (w.as === as && w.parent === m.message_id && w.chat === (m.chat_id ?? w.chat)) {
            asks(w, others([m.sender?.id]));
            if (typeof m.thread_id === "string" && platform.ids.thread.test(m.thread_id) && m.thread_id !== w.thread) w.aside = m.thread_id;
          }
          const w = state.watches.find((x) => x.id === m.message_id);
          if (w === undefined) continue;
          if (w.position === null) w.position = num(m.message_position);
          if (typeof m.reply_to === "string" && platform.ids.message.test(m.reply_to)) w.parent = m.reply_to;
          asks(w, others(Array.isArray(m.mentions) ? (m.mentions as { id?: string }[]).map((x) => x?.id) : []));
          if (w.thread === null && typeof m.thread_id === "string" && platform.ids.thread.test(m.thread_id)) w.thread = m.thread_id;
        }
      });
    }
  });
  // Without a position a chat cannot be read. A missing thread is the usual case and does not hold up the listings.
  await lookUp(lookup.filter((w) => w.position === null));
  const threadsFound = lookUp(deps.full === false ? [] : lookup.filter((w) => w.position !== null));
  // 1b. Whether each watched chat is a one-to-one chat: there any later message is an answer.
  const modes = new Map<string, Watch>();
  for (const w of snapshot.watches) if (w.p2p === undefined) modes.set(w.as + ":" + w.chat, w);
  await each(modes, async ([key, w]) => {
    const parsed = await source.chatMode(w.as, w.chat);
    if (!parsed.ok && isAuthError(parsed.error)) { await authFailure(parsed.error); return; } // ask again next round
    const p2p = parsed.ok && parsed.value === "p2p";
    if (!parsed.ok) deps.log("chat type of " + w.chat + " unknown (" + (parsed.error.message || parsed.error.type) + "); treating it as a group");
    updateState(env, platform, (state) => { for (const x of state.watches) if (x.as + ":" + x.chat === key) x.p2p = p2p; });
  });
  snapshot = readState(env, platform);

  const own = (m: Message, as: Identity) => m.sender?.id !== undefined && ([] as Array<string | undefined>).concat(deps.selfIds[as]).includes(m.sender.id);
  /** For on-call, which answers it (host.ts). Not any more: for the session that wrote there last, or the user hears of it. */
  const forOncall = async (m: Message, w: Watch): Promise<"done" | "retry"> => {
    const state = readState(env, platform), id = String(m.message_id), answers = deps.oncall?.(state, w.chat, m) === true, next = answers ? undefined : follower(state, w.chat, now());
    if (state.inflight.includes(id)) return "retry";
    if (state.handled.includes(id) || deps.allowWatch?.(state, w, m, deps.selfIds) === false) return "done";
    if (next !== undefined) return wake(m, next, false);
    updateState(env, platform, (s) => { giveOncall(s, m, w.chat, now()); if (!answers) giveBack(s, w.chat, [id], undefined, now()); });
    deps.log(id + " in " + w.chat + (answers ? " is for on-call" : ": nobody is there for it"));
    return "done";
  };
  /** Wakes the session of a watch. Is it closed, the host of the chat has what it waited for, else the one that opened it; is there none, the user hears of it. */
  const wake = async (m: Message, w: Watch, inThread: boolean, why?: string): Promise<"done" | "retry"> => {
    if (w.owner === ONCALL) return forOncall(m, w);
    const state = readState(env, platform), id = String(m.message_id), plain = () => wakeFor(deps, report, m, w, inThread, undefined, why);
    if (deps.roster === undefined || handedTo(state, w.chat, now())?.owner === w.owner || state.handled.includes(id) || deps.allowWatch?.(state, w, m, deps.selfIds) === false) return plain();
    const live = await deps.roster([w.owner]), at = ownerIs(env, w.owner, live, now(), platform);
    if (at === "hold") return "retry";
    if (at === "here") {
      // Back: what it missed was in its inbox.
      if (state.orphans?.[w.chat]?.owner === w.owner) updateState(env, platform, (s) => { const x = s.orphans?.[w.chat]; if (x !== undefined) x.items = []; });
      return plain();
    }
    const host = w.p2p === true ? hostOf(state, w.chat, now(), (chat) => deps.oncall?.(state, chat, m) === true) : undefined;
    if (host !== undefined) {
      const left = thingsIn(state, w.chat, now()).filter((t) => t.owner === w.owner);
      updateState(env, platform, (s) => inherit(s, w.owner, host, w.chat, now()));
      deps.log(w.owner + " is closed: " + host + " has the chat and what it had open in " + w.chat);
      return host === ONCALL ? forOncall(m, w) : wakeFor(deps, report, m, { ...w, owner: host }, inThread, undefined, [why, deps.text.heir?.(w.owner, w.chat, left)].filter(Boolean).join("\n") || undefined);
    }
    const to = await heirOf(w.owner, live, deps.spawner);
    if (to !== undefined) {
      updateState(env, platform, (s) => { moveWatches(s, w.owner, to, w.chat); });
      deps.log(w.owner + " is closed: " + to + " opened it and has its watches in " + w.chat + " now");
      return wakeFor(deps, report, m, { ...w, owner: to }, inThread, undefined, [why, deps.text.inherited?.(w.owner, to)].filter(Boolean).join("\n") || undefined);
    }
    // It stays in the inbox of the closed session, in case that is opened again.
    const went = await plain();
    if (went === "done") updateState(env, platform, (s) => noteOrphan(s, m, w.owner, w.chat, w.p2p === true, now()));
    return went;
  };
  /** What a message of a direct chat answers: a session's message further up the quotes, or one the user typed. */
  const answers = async (state: WakeState, m: Message, w: Watch, listed: readonly Message[]): Promise<{ claim: Claim } | { typed: Message } | null> => {
    const quotes = typeof m.reply_to === "string" && m.reply_to !== "", here = num(m.message_position) ?? Infinity;
    let id = quotes ? m.reply_to! : listed.filter((x) => own(x, w.as) && x.deleted !== true && x.msg_type !== "system" && (num(x.message_position) ?? Infinity) < here).sort((a, b) => num(a.message_position)! - num(b.message_position)!).at(-1)?.message_id ?? state.last?.[w.chat];
    for (let hops = 0; id !== undefined && hops < 4; hops++) {
      const claim = claimOf(state, w.chat, [id], now());
      if (claim !== undefined) return quotes ? { claim } : null;
      if (state.senders?.[id] !== undefined || state.watches.some((x) => x.id === id)) return null;
      const known = listed.find((x) => x.message_id === id), found = known === undefined ? await source.lookup(w.as, [id]) : undefined;
      const x: Message | undefined = known ?? (found?.ok ? found.value.find((y) => y.message_id === id) : undefined);
      if (x === undefined || x.deleted === true) return null;
      if (own(x, w.as)) return quotes || now() - (messageTime(x) ?? 0) < RECENT_MS ? { typed: x } : null;
      id = typeof x.reply_to === "string" && x.reply_to !== "" ? x.reply_to : undefined;
    }
    return null;
  };
  /** Chats where a model did not answer in time: it is not waited for again in this round. */
  const tired = new Set<string>();
  /** No rule settles whose it is: a model may. The message goes to the session that follows the chat unless that names another in time. */
  const unsettled = async (state: WakeState, m: Message, w: Watch, origin: string, listed: readonly Message[], why?: string): Promise<"done" | "retry"> => {
    const began = now(), chat = w.chat, id = String(m.message_id), usual = (more?: string) => wake(m, w, false, [why, more].filter(Boolean).join("\n") || undefined), same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    if (deps.sort === undefined || state.handled.includes(id) || state.inflight.includes(id) || deps.allowWatch?.(state, w, m, deps.selfIds) === false) return usual();
    // Asked before, and the wake did not arrive: it is not asked twice.
    const had = state.sorted?.[id];
    let to = had?.to, gave = had?.gave === true, reason = "", later: Judged["later"];
    if (had === undefined) {
      if (tired.has(chat)) return usual();
      const here = num(m.message_position) ?? Infinity, by = (x: Message) => { const s = typeof x.message_id === "string" ? state.senders?.[x.message_id] : undefined; return s !== undefined && s.got !== true ? s.owner : undefined; };
      const said = (x: Message): Line => { const s = by(x); return { from: x.sender?.name ?? "", text: x.content ?? "", ...(own(x, w.as) ? { mine: true as const } : {}), ...(s !== undefined ? { by: s } : {}) }; };
      const wrote: Record<string, number> = {};
      for (const s of Object.values(state.senders ?? {})) if (s.chat === chat && s.got !== true) wrote[s.owner.toLowerCase()] = Math.max(wrote[s.owner.toLowerCase()] ?? 0, s.at);
      const not = Object.values(state.sorted ?? {}).filter((x) => x.chat === chat && x.gave === true && x.passed !== undefined && now() - (x.passedAt ?? x.at) < RECENT_MS && (wrote[x.to!.toLowerCase()] ?? 0) <= (x.passedAt ?? x.at)).map((x) => x.to!);
      const got = await deps.sort({ chat, follower: w.owner, ...(m.sender?.id !== undefined ? { from: m.sender.id } : {}), message: said(m), wrote, read: state.readers?.[chat] ?? {}, not,
        before: listed.filter((x) => x.deleted !== true && x.msg_type !== "system" && (num(x.message_position) ?? Infinity) < here).sort((a, b) => num(a.message_position)! - num(b.message_position)!).slice(-10).map(said) }).catch(() => undefined);
      if (got === undefined) return usual();
      const v = got.now;
      if (v === undefined) tired.add(chat);
      if (v?.is === "session") { to = v.owner; reason = v.why; gave = got.auto(v) && !same(to, w.owner); }
      later = got.later;
      const row: SortedRow = { chat, at: began, ...(to !== undefined ? { to } : {}), ...(gave ? { gave: true as const } : {}) };
      updateState(env, platform, (s) => { s.sorted = Object.fromEntries([...Object.entries(s.sorted ?? {}).filter(([, x]) => now() - (x.passedAt ?? x.at) < RECENT_MS), [id, row] as const].slice(-SORTED_KEEP)); });
      deps.log(id + " in " + chat + " fits no rule: " + (v?.is ?? "late") + (to !== undefined ? " " + to : "") + ", " + (now() - began) + " ms" + (v?.is === "failed" ? " (" + v.why + ")" : ""));
    }
    let went: "done" | "retry";
    if (to === undefined) went = await usual();
    // It is the follower's own: then nothing is in doubt.
    else if (same(to, w.owner)) went = await wake(m, w, false, "");
    else if (gave && (deps.roster === undefined || (await deps.roster([to]))?.has(to.toLowerCase()) === true)) went = await give(m, w, to, origin, deps.text.sorted?.(w.owner, reason, id, chat), true);
    else {
      if (gave) updateState(env, platform, (s) => { delete s.sorted?.[id]?.gave; }); // closed meanwhile
      went = await usual(gave ? undefined : deps.text.guessed?.(to, reason, id));
    }
    if (later !== undefined) void later.then(async (v) => {
      const s = readState(env, platform);
      if (v.is !== "session" || same(v.owner, w.owner) || deps.text.guessed === undefined) return;
      // It answered already, passed the message on, or never got it: then there is nothing to say.
      if (!s.handled.includes(id) || s.senders?.[id] !== undefined || Object.values(s.senders ?? {}).some((x) => x.chat === chat && x.got !== true && same(x.owner, w.owner) && x.at >= began)) return;
      if ((await deps.roster?.([w.owner, v.owner]) ?? null)?.has(v.owner.toLowerCase()) === false) return;
      await deps.deliver(w.owner, deps.text.guessed(v.owner, v.why, id, true), true);
    }).catch((error) => deps.log("the late answer about " + id + " is lost: " + String(error)));
    return went;
  };
  /** A direct chat holds several matters: what the user began there by hand is for the session that works on it. */
  const byTopic = async (state: WakeState, m: Message, w: Watch, typed: Message, listed: readonly Message[]): Promise<"done" | "retry"> => {
    const t = await deps.topic!(m, typed, w.owner, w.chat).catch(() => null), chat = w.chat, id = String(m.message_id);
    if (t === null) return wake(m, w, false);
    // Named nothing: it goes on with the matter before, unless a session wrote there since.
    const before = t.owner === undefined && t.stays !== true && t.others.length === 0 ? goesOn(state, chat, now()) : undefined;
    const live = before !== undefined ? await deps.roster?.([before.owner]) ?? null : null;
    const same = before !== undefined && live?.has(before.owner.toLowerCase()) === true ? before.owner : undefined, owner = t.owner ?? same ?? t.reader?.owner;
    if (owner === undefined && t.stays !== true) return unsettled(state, m, w, String(typed.message_id), listed, deps.text.byHand?.(t.others.length > 0 ? t.others : t.likely ?? [], id));
    if (owner === undefined || owner.toLowerCase() === w.owner.toLowerCase()) return wake(m, w, false);
    return give(m, w, owner, String(typed.message_id), deps.text.picked?.(t.project, w.owner, id, chat, t.owner !== undefined || same !== undefined ? before?.passed === true && same !== undefined ? "passed" : undefined : "read"), before?.passed);
  };
  /** Wakes a session that does not follow the chat, and what comes next goes there too. */
  const give = async (m: Message, w: Watch, owner: string, origin: string, why: string | undefined, passed?: true): Promise<"done" | "retry"> => {
    const chat = w.chat, id = String(m.message_id);
    const made: Watch = { id: origin, chat, as: w.as, owner, created: now(), expires: 0, position: null, thread: null, chatWide: false, p2p: true, replies: [], once: true };
    const went = await wakeFor(deps, report, m, made, false, undefined, why);
    if (went === "done") updateState(env, platform, (s) => {
      if (!s.handled.includes(id)) return; // not to be answered by any session
      if (s.sorted?.[id]?.passed !== undefined) return;
      // From here on it is that session's, as if it had been passed on.
      if (s.senders?.[id] === undefined) noteSender(s, id, { owner, chat, got: true }, now());
      s.topics = Object.fromEntries([...Object.entries(s.topics ?? {}).filter(([c, x]) => c !== chat && now() - x.at < TOPIC_MS), [chat, { owner, at: now(), ...(passed === true ? { passed } : {}) }] as const]);
      deps.log(id + " in " + chat + " is not about what the chat's session does: " + owner + " instead of " + w.owner);
    });
    return went;
  };
  // Routing can change the receiving session, not the history of this message.
  const pages = new WeakMap<Message, readonly Message[]>();
  const supplied = deps.historyFor;
  deps = {...deps, historyFor: message => pages.get(message) ?? supplied?.(message)};
  const deliverOne = async (m: Message, all: readonly Watch[], found: Watch | null, inThread: boolean, listed: readonly Message[] = []): Promise<"done" | "retry" | null> => {
    if (listed.length) pages.set(m, listed);
    const chat = all[0]!.chat, state = readState(env, platform), whole = handedTo(state, chat, now());
    // Another session waits there for its own matter: what does not answer that is for the one that has the chat.
    const routed = whole !== undefined && found !== null && found.owner !== whole.owner && !inThread && !(m.reply_to && (found.id === m.reply_to || found.replies.includes(m.reply_to))) ? whole : found;
    const back = givenBack(state, chat, String(m.message_id));
    if (back !== undefined) return wake(m, all.find((w) => w.owner === back) ?? { id: String(m.message_id), chat, as: all[0]!.as, owner: back, created: now(), expires: 0, position: null, thread: null, chatWide: false, p2p: true, replies: [], once: true }, inThread);
    // On-call has the chat: it answers what belongs to no session's matter, and passes on what does.
    const desk = whole === undefined && routed?.p2p === true && !inThread && loose(routed, m, false) && deps.oncall?.(state, chat, m) === true;
    const here = num(m.message_position) ?? Infinity, last = () => listed.filter((x) => own(x, all[0]!.as) && x.deleted !== true && x.msg_type !== "system" && (num(x.message_position) ?? Infinity) < here).sort((a, b) => num(a.message_position)! - num(b.message_position)!).at(-1)?.message_id ?? state.last?.[chat];
    const asked = () => (routed?.p2p === true && !inThread && !m.reply_to ? onlyAsked(state, chat, last(), now()) : undefined);
    let claim = claimOf(state, chat, [m.reply_to], now());
    if (claim === undefined && deps.topic !== undefined && routed !== null && routed.p2p === true && !inThread && whole === undefined && loose(routed, m, false)) {
      const to = await answers(state, m, routed, listed);
      if (!desk && to !== null && "typed" in to) return byTopic(state, m, routed, to.typed, listed);
      claim = to !== null && "claim" in to ? to.claim : undefined;
      const on = claim === undefined && !m.reply_to ? goesOn(state, chat, now()) : undefined;
      if (on?.passed === true && on.owner.toLowerCase() !== routed.owner.toLowerCase() && (await deps.roster?.([on.owner]) ?? null)?.has(on.owner.toLowerCase()) === true)
        return give(m, routed, on.owner, String(m.message_id), deps.text.picked?.(undefined, routed.owner, String(m.message_id), chat, "passed"), true);
      claim ??= asked();
      // It answers nothing that is known, and others wrote there too.
      if (!desk && claim === undefined && deps.sort !== undefined && (await alsoHere(state, chat, routed.owner, now(), deps.roster)).length > 0) return unsettled(state, m, routed, String(m.message_id), listed);
    }
    claim ??= asked();
    if (claim === undefined) return routed === null ? null : desk ? forOncall(m, routed) : wake(m, routed, inThread);
    const grouped = deps.grouped?.(state, chat, m, deps.selfIds) === true, theirs = claimWatch(state, claim, all[0]!.as);
    if (grouped && !inThread) return "done"; // the group's own round knows whose it is
    const others = all.filter((w) => w.owner !== claim.owner);
    if (others.length > 0 || grouped) {
      const live = await deps.roster?.([claim.owner, ...others.map((w) => w.owner)]) ?? null, at = whereIs(env, claim, live, now(), platform);
      if (at === "hold") return "retry";
      if (at === "gone") {
        if (grouped) return "done";
        if (!inThread && whole === undefined && theirs.thread === null && deps.oncall?.(state, chat, m) === true && all.some((w) => w.p2p === true)) {
          updateState(env, platform, (s) => inherit(s, claim.owner, ONCALL, chat, now()));
          return forOncall(m, theirs);
        }
        const there = others.filter((w) => w.owner !== ONCALL && !missing(w.owner, live)), next = whole !== undefined && whole.owner !== claim.owner && whole.sole!.gone === undefined ? whole : inThread ? newest(there) : routeChatMessage(there, m, platform.matches);
        if (next !== null) return wakeFor(deps, report, m, next, inThread, claim.owner);
      }
    }
    // Nobody else is there.
    return wake(m, theirs, inThread);
  };

  // Only the sending identity counts as "us": with --as user, the bot of the same app answering is a real reply.
  const skip = (m: Message, watchIds: ReadonlySet<string>, as: Identity) =>
    m.deleted === true || m.msg_type === "system" || typeof m.message_id !== "string" || watchIds.has(m.message_id) ||
    own(m, as);
  const watchIds = new Set(snapshot.watches.map((w) => w.id));

  // 2. Main chat streams, one listing per (identity, chat).
  const groups = new Map<string, Watch[]>();
  for (const w of snapshot.watches) groups.set(w.as + ":" + w.chat, [...(groups.get(w.as + ":" + w.chat) ?? []), w]);
  // Asked long ago and still no answer: neither the chat nor its threads need a look in every round.
  const heard = (key: string, watches: Watch[]) => Math.max(snapshot.heard?.[key] ?? 0, ...watches.map((w) => Math.max(w.created, w.answered ?? 0)));
  // The list of chats may say that nothing came. It says nothing about threads: a chat with one is read as before.
  const listed = (watches: Watch[]) => watches.every((w) => w.as === "user" && w.thread === null && w.aside === undefined);
  const readAt = (key: string, watches: Watch[]) => { const read = snapshot.polled[key] ?? 0; return listed(watches) ? deps.activity?.quietAt(watches[0]!.chat, read) ?? read : read; };
  // A watch or a message that is newer than the last read needs one more.
  const idle = (key: string, watches: Watch[]) => {
    const read = snapshot.polled[key], news = read !== undefined && listed(watches) ? deps.rest?.(watches[0]!.chat, read) : undefined;
    return news !== false && (canWait(now(), heard(key, watches), readAt(key, watches)) || (news === true && heard(key, watches) <= read!));
  };
  const waiting = () => new Set([...groups].filter(([key, watches]) => idle(key, watches)).map(([key]) => key));
  let rests = waiting();
  if (deps.activity && [...groups].some(([key, watches]) => !rests.has(key) && listed(watches) && isQuiet(now(), heard(key, watches)))) {
    await deps.activity.look(deps.run, now());
    rests = waiting();
  }
  const hear = (state: WakeState, key: string) => { state.heard = { ...state.heard, [key]: now() }; };
  await each(groups, async ([key, watches]) => {
    if (rests.has(key)) return;
    const as = watches[0]!.as;
    const chat = watches[0]!.chat;
    if (watches.some((w) => w.p2p === undefined)) return; // chat type unknown yet; next round
    const known = watches.map((w) => w.position).filter((p): p is number => p !== null);
    const cursor = snapshot.chats[key] ?? (known.length === watches.length ? Math.min(...known) : null);
    if (cursor === null) return; // positions unknown yet; next round
    const from = Math.max(Math.min(...watches.map((w) => w.created)), snapshot.polled[key] ?? 0);
    const start = new Date(from - 10 * 60_000).toISOString();
    const listedAt = now();
    const parsed = await source.listChat(as, chat, start);
    if (!parsed.ok) { await authFailure(parsed.error); return; }
    const listed = parsed.value.messages;
    learn(listed);
    // More pages than we fetched (busy chat, or the machine slept): continue next round from the newest
    // message actually read, never from "now", or the messages in between would never be listed.
    const partial = parsed.value.hasMore;
    const lastRead = Math.max(...listed.map(messageTime).filter((t): t is number => t !== null), 0);
    const messages = listed
      .filter((m) => after(num(m.message_position) ?? -Infinity, cursor))
      .sort((a, b) => num(a.message_position)! - num(b.message_position)!);
    // A group that a session has: unless it wanted everything, only what is meant for the user.
    const only = as === "user" ? handedTo(readState(env, platform), chat, now())?.sole : undefined;
    const meant = only?.group === true && only.all !== true ? await meantForMe(source, messages, listed, (m) => own(m, as), watches, [deps.selfIds[as]].flat().filter((x) => x !== undefined)) : undefined;
    if (meant === null) return; // not known yet; next round
    let reached = cursor;
    let complete = !partial || lastRead > 0;
    for (const m of messages) {
      if (!skip(m, watchIds, as) && (meant === undefined || meant.has(String(m.message_id)))) {
        const watch = routeChatMessage(readState(env, platform).watches.filter((w) => w.as + ":" + w.chat === key), m, platform.matches);
        const went = await deliverOne(m, watches, watch, false, listed);
        if (went === null) deps.log("not routed: " + String(m.message_id) + " in " + chat + " is not a reply to a watched message (watch with --wide for every message)");
        else if (went === "retry") { complete = false; break; }
      }
      reached = num(m.message_position)!;
    }
    updateState(env, platform, (state) => {
      state.chats[key] = Math.max(state.chats[key] ?? -Infinity, reached);
      const mine = as === "user" && watches[0]!.p2p === true ? listed.filter((m) => own(m, as) && m.deleted !== true && typeof m.message_id === "string" && num(m.message_position) !== null).sort((a, b) => num(a.message_position)! - num(b.message_position)!).at(-1)?.message_id : undefined;
      if (mine !== undefined && state.last?.[chat] !== mine && state.senders?.[mine] === undefined) {
        const place = (id: string) => num(listed.find((m) => m.message_id === id)?.message_position) ?? -Infinity;
        typedThere(state, mine, chat, (id) => place(id) < place(mine), now());
      }
      if (mine !== undefined && state.last?.[chat] !== mine) state.last = { ...Object.fromEntries(Object.entries(state.last ?? {}).filter(([c]) => state.watches.some((w) => w.chat === c))), [chat]: mine };
      // The user dealt with it themselves.
      const wrote = Math.max(-1, ...listed.filter((m) => own(m, as) && m.deleted !== true).map((m) => num(m.message_position) ?? -1)), lost = state.orphans?.[chat];
      if (lost !== undefined) lost.items = lost.items.filter((x) => x.position > wrote);
      // Of a chat handed over whole they are kept, so that its session hears of them, but as answered.
      const whole = as === "user" ? handedTo(state, chat, now())?.sole : undefined;
      for (const x of [...(whole?.sent ?? []), ...(whole?.waiting ?? [])]) if (x.position !== undefined && x.position < wrote) x.done = true;
      if (messages.some((m) => (num(m.message_position) ?? -Infinity) > cursor)) hear(state, key);
      if (complete) state.polled[key] = Math.max(state.polled[key] ?? 0, partial ? lastRead : listedAt);
    });
  });
  await threadsFound;

  // 3. Threads: replies in a thread never show up in the main stream.
  const threads = new Map<string, Watch[]>();
  for (const w of readState(env, platform).watches) for (const t of new Set([w.thread, w.aside ?? null])) if (t !== null) threads.set(t, [...(threads.get(t) ?? []), w]);
  await each(threads, async ([thread, watches]) => {
    if (watches.every((w) => rests.has(w.as + ":" + w.chat))) return;
    const root = watches.reduce((a, b) => (a.created <= b.created ? a : b));
    const parsed = await source.listThread(root.as, thread, root.chat);
    if (!parsed.ok) { await authFailure(parsed.error); return; }
    learn(parsed.value);
    const cursor = readState(env, platform).threads[thread] ?? -1;
    const messages = parsed.value
      .filter((m) => after(num(m.thread_message_position) ?? -1, cursor))
      .sort((a, b) => num(a.thread_message_position)! - num(b.thread_message_position)!);
    let reached = cursor;
    for (const m of messages) {
      if (!skip(m, watchIds, root.as)) {
        const replyTo = m.reply_to ?? null;
        // The topic under the message we answered was there before: only what came after our answer is for us.
        const at = messageTime(m), open = watches.filter((w) => w.thread === thread || (at !== null && at + 59_999 >= w.created));
        const target = (replyTo !== null && newest(open.filter((w) => w.id === replyTo || w.replies.includes(replyTo)))) || newest(open);
        if ((await deliverOne(m, watches, target, true, parsed.value)) === "retry") break;
      }
      reached = num(m.thread_message_position)!;
    }
    if (messages.some((m) => (num(m.thread_message_position) ?? -1) > cursor)) updateState(env, platform, (state) => {
      if (reached !== cursor) state.threads[thread] = Math.max(state.threads[thread] ?? -1, reached);
      hear(state, root.as + ":" + root.chat);
    });
  });

  // 4. Reactions. Last, so that a watch ended or handed on by this round's messages is already gone or changed.
  const reaction = deps.text.reaction;
  type Candidate = { watch: Watch; reactions: Reaction[] };
  /** What there is to tell about a candidate now; null: nothing, or it has to wait. */
  const due = (state: WakeState, { watch, reactions }: Candidate) => {
    const w = state.watches.find((x) => x.id === watch.id && x.created === watch.created && x.chat === watch.chat && x.as === watch.as);
    if (w === undefined || w.reactions === undefined || w.expires <= now() || deps.allowReaction?.(state, w, deps.selfIds) === false) return null;
    const { since, seen, sending, again } = w.reactions, self = ([] as Array<string | undefined>).concat(deps.selfIds[w.as]);
    const fresh = new Map(reactions.filter((r) => r.at >= since - CLOCK_SLACK_MS && !self.includes(r.by) && !seen.includes(reactionKey(r)))
      .map((r) => [reactionKey(r), r]));
    // A batch whose outcome is not known yet holds back the next one.
    if (fresh.size === 0 || sending !== undefined) return null;
    // The session of a whole chat hears of it only while it is there.
    const whole = handedTo(state, w.chat, now()), sole = whole?.owner === w.owner ? whole.sole : undefined;
    if (sole !== undefined && (sole.gone !== undefined || ((sole.misses ?? 0) > 0 && now() - (sole.looked ?? 0) < LOOK_MS))) return null;
    return { w, since, again, fresh: [...fresh.values()], whole: sole !== undefined };
  };
  // A poller that was ended during a dm left its batch noted. The channels of ocs tell whether it arrived.
  for (const { watch } of reacted.values()) {
    const ledgerIn = (state: WakeState) => state.watches.find((w) => w.id === watch.id && w.created === watch.created && w.chat === watch.chat && w.as === watch.as)?.reactions;
    const sending = ledgerIn(readState(env, platform))?.sending;
    if (sending === undefined || delivering.has(sending.mark)) continue;
    const there = stored(env, platform.id, sending.mark, sending.at);
    if (there !== true && now() - sending.at < DM_MS) continue;
    // Another computer's channels cannot be read from here.
    const unsure = there === null || (there === false && sending.owner.includes("@"));
    updateState(env, platform, (state) => {
      const ledger = ledgerIn(state);
      if (ledger?.sending?.mark !== sending.mark) return;
      delete ledger.sending;
      if (there === true) reactionsDone(ledger, sending.keys);
      else if (unsure) ledger.again = [...new Set([...(ledger.again ?? []), ...sending.keys])];
    });
    deps.log("reaction wake for " + watch.id + " from a previous run: " + (there === true ? "it had arrived" : unsure ? "outcome unknown, it goes out again and says so" : "it had not arrived and goes out again"));
  }
  // One at a time per owner, as their dms are: a watch is checked and marked when its turn comes, not while it waits.
  const byOwner = new Map<string, Candidate[]>(), atNow = readState(env, platform);
  for (const r of reacted.values()) {
    const owner = due(atNow, r)?.w.owner;
    if (owner !== undefined && owner !== ONCALL) byOwner.set(owner, [...(byOwner.get(owner) ?? []), r]);
  }
  if (reaction !== undefined) await each(byOwner, async ([owner, queue]) => { for (const item of queue) {
    const mine = (state: WakeState) => { const d = due(state, item); return d?.w.owner === owner ? d : null; };
    const first = updateState(env, platform, mine);
    if (first === null) continue;
    const roster = first.whole ? undefined : deps.roster;
    if (roster !== undefined) {
      const live = await roster([owner]), at = ownerIs(env, owner, live, now(), platform);
      if (at === "hold") continue;
      if (at === "gone") {
        const to = await heirOf(owner, live, deps.spawner);
        // Moved only: the new owner's queue tells it next round.
        if (to !== undefined && updateState(env, platform, (state) => {
          const again = mine(state);
          if (again === null || again.whole) return false;
          moveWatches(state, owner, to, again.w.chat);
          return true;
        })) deps.log(owner + " is closed: " + to + " opened it and has its watches in " + first.w.chat + " now");
        continue;
      }
    }
    // Noted before the dm runs, so that a poller ended during it leaves what was on its way.
    const mark = "rx-" + randomUUID();
    const claimed = updateState(env, platform, (state) => {
      const d = mine(state);
      // Handed back since the first look, and nobody asked whether the session runs: next round.
      if (d === null || (!d.whole && deps.roster !== undefined && roster === undefined)) return null;
      const style = deps.text.replyStyle;
      const note = reactionNote(d.fresh, names, d.w, { ...deps.text, ...(style !== undefined ? { replyStyle: voiced(style, voiceOf(env)) } : {}), reaction }, platform, mark, d.again);
      d.w.reactions!.sending = { keys: note.keys, at: now(), owner, mark };
      return { created: d.w.created, since: d.since, ...note };
    });
    if (claimed === null) continue;
    let code: Delivered;
    delivering.add(mark);
    try { code = await deps.deliver(owner, claimed.text, false); } finally { delivering.delete(mark); }
    const retry = code === null || code === 1;
    updateState(env, platform, (state) => {
      // The same record even if the watch was handed to another owner meanwhile, so that owner is told;
      // not one that was removed and registered again.
      const ledger = state.watches.find((w) => w.id === item.watch.id && w.created === claimed.created && w.reactions?.since === claimed.since)?.reactions;
      if (ledger?.sending?.mark !== mark) return;
      delete ledger.sending;
      if (!retry) return reactionsDone(ledger, claimed.keys);
      for (const key of claimed.keys) {
        const tries = (ledger.tries?.[key] ?? 0) + 1;
        if (tries < MAX_ATTEMPTS) (ledger.tries ??= {})[key] = tries;
        else reactionsDone(ledger, [key]);
      }
    });
    if (retry) report.failed++;
    else if (code !== "timeout") report.delivered++;
    deps.log((retry ? "reaction wake failed for " : code === "timeout" ? "no answer in time from ocs, not resent, for a reaction on " : "woke " + owner + " for a reaction on ") + item.watch.id + " (dm exit " + String(code) + ")");
  } });
  return report;
}

export interface RegisterInput {
  id: string;
  chat: string;
  as: Identity;
  owner: string;
  ttlMs: number;
  chatWide: boolean;
  thread?: string | null;
  position?: number | null;
  once?: boolean;
  match?: Record<string, string>;
  about?: About;
  /** This session sent the message: a quote of it is for this session, for a week. */
  sent?: boolean;
  /** What it says, to keep the matter by. */
  said?: Said;
}

export function registerWatch(input: RegisterInput, env: NodeJS.ProcessEnv, now = Date.now(), platform: ChatPlatform = defaultChatPlatform()): Watch {
  if (!platform.ids.message.test(input.id)) throw new Error("not a " + platform.name + " message id: " + input.id);
  if (!platform.ids.chat.test(input.chat)) throw new Error("not a " + platform.name + " chat id: " + input.chat);
  return updateState(env, platform, (state) => {
    // Its session only hosts the chat: what another one sends there is that one's own matter.
    let whole = handedTo(state, input.chat, now);
    if (whole?.sole?.gone !== undefined) {
      // It writes, so it is back. Another session that writes meanwhile has the chat from here on.
      if (whole.owner === input.owner) { delete whole.sole.gone; delete whole.sole.misses; delete whole.sole.taken; }
      else {
        const old = whole.owner;
        for (const w of state.watches) if (w.chat === input.chat && w.owner === old) { w.owner = input.owner; delete w.sole; }
        whole = undefined;
      }
    }
    if (whole !== undefined) whole.expires = Math.max(whole.expires, now + SOLE_MS);
    const existing = state.watches.find((w) => w.id === input.id), known = state.senders?.[input.id];
    if (input.sent === true) noteSender(state, input.id, { owner: input.owner, chat: input.chat, ...(input.once === true ? { once: true as const } : {}) }, now);
    if (input.sent === true && input.said !== undefined) thingSent(state, input.id, input.chat, input.owner, input.said, now);
    if (input.sent !== true && known !== undefined && known.got !== true && state.things?.[known.thing ?? ""]?.topic === undefined) { known.owner = input.owner; delete known.over; }
    const watch: Watch = {
      id: input.id, chat: input.chat, as: input.as, owner: whole !== undefined && input.said === undefined ? whole.owner : input.owner, created: existing?.created ?? now,
      expires: now + input.ttlMs, position: input.position ?? existing?.position ?? null,
      thread: input.thread ?? existing?.thread ?? null, chatWide: input.chatWide || existing?.chatWide === true,
      ...(existing?.p2p !== undefined ? { p2p: existing.p2p } : {}),
      replies: existing?.replies ?? [],
      // Without the field (registered before reactions were followed) the poller sets it.
      ...(existing?.reactions !== undefined ? { reactions: existing.reactions } : existing === undefined && platform.reactions === true ? { reactions: reactionsSince(now) } : {}),
      ...(input.once === true && (whole === undefined || (input.said !== undefined && whole.owner !== input.owner)) ? { once: true } : {}),
      ...(input.match !== undefined ? { match: input.match } : {}),
      ...((input.about ?? existing?.about) !== undefined ? { about: input.about ?? existing!.about } : {}),
      ...(existing?.answered !== undefined ? { answered: existing.answered } : {}),
      ...(existing?.sole !== undefined ? { sole: existing.sole, chatWide: true, expires: Math.max(existing.expires, now + input.ttlMs) } : {}),
    };
    state.watches = [...state.watches.filter((w) => w.id !== input.id), watch];
    state.heard = { ...state.heard, [input.as + ":" + input.chat]: now };
    // A message we sent ourselves is never a reply to wake on.
    if (!state.handled.includes(input.id)) state.handled.push(input.id);
    return watch;
  });
}

export function removeWatch(id: string, env: NodeJS.ProcessEnv, platform: ChatPlatform = defaultChatPlatform()): boolean {
  return updateState(env, platform, (state) => {
    const before = state.watches.length, sent = state.senders?.[id], open = sent !== undefined && sent.over !== true;
    state.watches = state.watches.filter((w) => w.id !== id);
    if (open) sent.over = true;
    // The session says that this is settled.
    if (sent?.thing !== undefined && state.things?.[sent.thing]?.topic === undefined) delete state.things?.[sent.thing];
    return open || state.watches.length !== before;
  });
}

