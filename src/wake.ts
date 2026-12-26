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
// runs; exit 0/2/3 or a timeout counts as handed over and is never resent; only exit 1 (nothing
// stored) or a failed spawn is retried, at most MAX_ATTEMPTS times. In-flight ids found at start-up
// are treated as handed over.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { acquireLock, ocsHome } from "./store.ts";
import { chatPlatform } from "./platforms/index.ts";
import { localTime, sentAt } from "./local-time.ts";
export { localTime };
import { noteTold, remembered, type Context, type Told } from "./told.ts";
import type { Activity, ChatError, ChatPlatform, ChatSource, CliRun, Identity, Message } from "./platforms/types.ts";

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
const MAX_LIFETIME_MS = 7 * 86_400_000;
/** A chat that was handed over stays with its session until nothing happened there for this long. */
export const SOLE_MS = 7 * 86_400_000;
/** A break this long ends a talk. */
const TALK_MS = 3_600_000, TALKS_KEEP = 200;

/** Lark: the platform of every state written before there was a choice. */
const defaultChatPlatform = () => chatPlatform("lark");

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
}
/** `gone`: the session is not running, so the chat is nobody's until it is back (platforms/lark/absent-holder.ts). */
export interface Sole {
  at: number; peer?: string; name?: string;
  /** The session that handed the chat over. */
  from?: string;
  /** Looks in a row that did not find the session, the last look, and the last that found it. */
  misses?: number; looked?: number; seen?: number; gone?: number;
  /** On-call has begun to answer here. */
  taken?: number;
  /** What the session was woken for lately: closed right after, it may never have read it. */
  sent?: { id: string; at: number }[];
  /** What came while it was gone, and who was told. */
  waiting?: { id: string; at: number; to?: "session" | "oncall" }[];
}
export interface About { subject: string; who: string }

export interface WakeState {
  v: 1;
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
  attempts: Record<string, number>;
  authNotified: number;
  /** owner → wakes `ocs dm` parked because the owner had no live session (cleared by the next real wake). */
  parked: Record<string, ParkedWakes>;
  /** owner → the rules its session has in its context. */
  told?: Record<string, Told>;
  /** "<owner>@<chat>" → how many messages of a direct chat woke the session without an hour's break, and whether it was
   * told that it can hand the chat over. */
  talks?: Record<string, { n: number; at: number; hinted?: true }>;
}

/** The watch that says to whom the whole chat was handed, also while that session is gone. */
export const handedTo = (state: WakeState, chat: string, now = Date.now()): Watch | undefined =>
  state.watches.find((w) => w.sole !== undefined && w.chat === chat && w.expires > now);
/** The same, only while the session is there: then nobody else writes in the chat. */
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
    renameSync(tmp, statePath(env, platform.id));
    return result;
  } finally {
    unlock();
  }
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
  const wants = (w: Watch) => w.match !== undefined ? matches?.(w.match, message) === true : w.chatWide || w.p2p === true;
  return newest(watches.filter((w) => wants(w) && (position === null || w.position === null || position > w.position)));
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
  /** Instead of `replied` when the message is not an answer but fits a watch's conditions. */
  matched?: (name: string, match: string, chat: string) => string;
  replyHint: string;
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
  /** One more line for this wake only. */
  aside?: string;
}

export const matchText = (match: Readonly<Record<string, string>>): string => Object.entries(match).map(([k, v]) => k + ": " + v).join(", ");

export function wakeNote(message: Message, watch: Watch, inThread: boolean, T: NoteText, platform: ChatPlatform = defaultChatPlatform()): string {
  const name = (message.sender?.name || message.sender?.id || "?") + sentAt(messageTime(message));
  let content = message.content ?? "";
  if (Buffer.byteLength(content) > NOTE_CONTENT_BYTES) {
    while (Buffer.byteLength(content) > NOTE_CONTENT_BYTES - 4) content = content.slice(0, Math.floor(content.length * 0.9));
    content += " …";
  }
  const reply = platform.replyCommand(message, inThread);
  // Header and the way to answer first, so a cut can only ever lose the tail of the quoted text.
  return [
    watch.match !== undefined && T.matched !== undefined ? T.matched(name, matchText(watch.match), watch.chat) : T.replied(name, watch.id, watch.chat),
    T.replyHint + " " + reply,
    watch.sole !== undefined && T.whole !== undefined ? T.whole(watch.chat) : watch.once === true ? T.ended : T.stop(watch.id),
    ...(T.aside !== undefined ? [T.aside] : []),
    T.onlyLark,
    ...(T.replyStyle ? [T.replyStyle] : []),
    "",
    T.quoted,
    ...content.split("\n").map((line) => "> " + line),
  ].join("\n");
}

export interface PollDeps {
  /** false: leave out what can wait for a later round (threads newly opened under a watched message). */
  full?: boolean;
  /** Which quiet chats can be left out because nothing came there. */
  activity?: Activity;
  allowWatch?: (state:WakeState,watch:Watch,message:Message,ids:PollDeps["selfIds"])=>boolean;
  env: NodeJS.ProcessEnv;
  /** Runs the platform's CLI; the platform's ChatSource is built on it unless `source` is given. */
  run: CliRun;
  /** Lark when absent. */
  platform?: ChatPlatform;
  source?: ChatSource;
  /** Runs `ocs dm --as <platform> -- <owner> <text>`; null = it never started (retryable). `later`: a busy session gets it
   * when its turn ends, together with what else waits. */
  deliver: (owner: string, text: string, later?: boolean) => Promise<Delivered>;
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

/** Mark leftovers from a crashed poller as handed over: their outcome is unknown, never resend. */
export function settleInflight(env: NodeJS.ProcessEnv, log: (line: string) => void, platform: ChatPlatform = defaultChatPlatform()): void {
  updateState(env, platform, (state) => {
    for (const id of state.inflight) log("in-flight " + id + " from a previous run: outcome unknown, not resent");
    state.handled.push(...state.inflight);
    state.inflight = [];
  });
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
    state.watches = state.watches.filter((w) => w.expires > now());
    const liveThreads = new Set(state.watches.map((w) => w.thread).filter((t): t is string => t !== null));
    for (const t of Object.keys(state.threads)) if (!liveThreads.has(t)) delete state.threads[t];
    const liveChats = new Set(state.watches.map((w) => w.as + ":" + w.chat));
    for (const c of Object.keys(state.chats)) if (!liveChats.has(c)) delete state.chats[c];
    for (const c of Object.keys(state.polled)) if (!liveChats.has(c)) delete state.polled[c];
    for (const c of Object.keys(state.heard ?? {})) if (!liveChats.has(c)) delete state.heard![c];
    return before - state.watches.length;
  });
  if (pruned > 0) deps.log("expired " + pruned + " watch(es)");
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
  const lookUp = (wanted: readonly Watch[]) => each(["user", "bot"] as const, async (as) => {
    const ids = wanted.filter((w) => w.as === as).map((w) => w.id);
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50);
      const parsed = await source.lookup(as, batch);
      if (!parsed.ok) { await authFailure(parsed.error); continue; }
      const found = parsed.value;
      updateState(env, platform, (state) => {
        for (const m of found) {
          const w = state.watches.find((x) => x.id === m.message_id);
          if (w === undefined) continue;
          if (w.position === null) w.position = num(m.message_position);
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

  const deliverOne = async (message: Message, routed: Watch, inThread: boolean): Promise<"done" | "retry"> => {
    const id = String(message.message_id);
    let watch = routed, aside: string | undefined;
    const go = updateState(env, platform, (state) => {
      // Whose it is now: the chat may have been handed over since this round read it.
      const whole = handedTo(state, routed.chat, now()), sole = whole?.sole;
      watch = state.watches.find((w) => w.id === routed.id) ?? whole ?? routed;
      if (state.handled.includes(id) || state.inflight.includes(id) || deps.allowWatch?.(state,watch,message,deps.selfIds)===false) return false;
      // Missing at the last look: the next one says whether the session is gone.
      if (sole !== undefined && sole.gone === undefined && (sole.misses ?? 0) > 0 && now() - (sole.looked ?? 0) < LOOK_MS) return "hold";
      if (whole !== undefined && sole?.gone !== undefined) {
        sole.waiting = [...(sole.waiting ?? []), { id, at: now() }].slice(-WAITING_KEEP);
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
    const context = deps.context?.(watch.owner) ?? null, told = remembered(readState(env, platform).told?.[watch.owner], context, now()).includes("style");
    const extra = [deps.text.late?.([messageTime(message)], now()), aside].filter((x) => x !== undefined).join("\n");
    const text = { ...deps.text, ...(told && deps.text.styleAgain !== undefined ? { replyStyle: deps.text.styleAgain } : {}), ...(extra !== "" ? { aside: extra } : {}) };
    const code = await deps.deliver(watch.owner, wakeNote(message, watch, inThread, text, platform), deps.patient?.(message, watch) === true);
    const retry = code === null || code === 1;
    const gaveUp = updateState(env, platform, (state) => {
      state.inflight = state.inflight.filter((x) => x !== id);
      if (code === 0 && deps.text.replyStyle) noteTold(state, watch.owner, ["style"], context, now());
      if (retry) {
        const attempts = (state.attempts[id] ?? 0) + 1;
        state.attempts[id] = attempts;
        if (attempts < MAX_ATTEMPTS) return false;
      }
      delete state.attempts[id];
      state.handled.push(id);
      const whole = handedTo(state, watch.chat, now());
      if (whole?.sole !== undefined) {
        whole.expires = Math.max(whole.expires, now() + SOLE_MS);
        if (!retry && whole.owner === watch.owner) whole.sole.sent = [...(whole.sole.sent ?? []).filter((x) => now() - x.at < SENT_MS), { id, at: now() }].slice(-WAITING_KEEP);
      }
      if (watch.p2p === true && !retry) {
        const key = watch.owner + "@" + watch.chat, { [key]: old, ...others } = state.talks ?? {};
        const talk = { n: (old !== undefined && now() - old.at < TALK_MS ? old.n : 0) + 1, at: now(), ...(aside !== undefined || old?.hinted === true ? { hinted: true as const } : {}) };
        state.talks = Object.fromEntries([...Object.entries(others), [key, talk] as const].slice(-TALKS_KEEP));
      }
      const w = state.watches.find((x) => x.id === watch.id);
      if (w !== undefined && w.once === true && !retry) {
        state.watches = state.watches.filter((x) => x.id !== w.id);
      } else if (w !== undefined) {
        w.replies = [...w.replies, id].slice(-REPLIES_KEEP);
        if (!retry) w.answered = now();
        w.expires = Math.max(w.expires, Math.min(now() + DEFAULT_TTL_MS, w.created + MAX_LIFETIME_MS));
      }
      return retry;
    });
    if (!retry) {
      report.delivered++;
      deps.log("woke " + watch.owner + " for " + id + " (dm exit " + String(code) + ")");
      return "done";
    }
    report.failed++;
    deps.log((gaveUp ? "gave up on " : "will retry ") + id + " → " + watch.owner + " (dm exit " + String(code) + ")");
    return gaveUp ? "done" : "retry";
  };

  // Only the sending identity counts as "us": with --as user, the bot of the same app answering is a real reply.
  const skip = (m: Message, watchIds: ReadonlySet<string>, as: Identity) =>
    m.deleted === true || m.msg_type === "system" || typeof m.message_id !== "string" || watchIds.has(m.message_id) ||
    (m.sender?.id !== undefined && ([] as Array<string | undefined>).concat(deps.selfIds[as]).includes(m.sender.id));
  const watchIds = new Set(snapshot.watches.map((w) => w.id));

  // 2. Main chat streams, one listing per (identity, chat).
  const groups = new Map<string, Watch[]>();
  for (const w of snapshot.watches) groups.set(w.as + ":" + w.chat, [...(groups.get(w.as + ":" + w.chat) ?? []), w]);
  // Asked long ago and still no answer: neither the chat nor its threads need a look in every round.
  const heard = (key: string, watches: Watch[]) => Math.max(snapshot.heard?.[key] ?? 0, ...watches.map((w) => Math.max(w.created, w.answered ?? 0)));
  // The list of chats may say that nothing came. It says nothing about threads: a chat with one is read as before.
  const listed = (watches: Watch[]) => watches.every((w) => w.as === "user" && w.thread === null);
  const readAt = (key: string, watches: Watch[]) => { const read = snapshot.polled[key] ?? 0; return listed(watches) ? deps.activity?.quietAt(watches[0]!.chat, read) ?? read : read; };
  const waiting = () => new Set([...groups].filter(([key, watches]) => canWait(now(), heard(key, watches), readAt(key, watches))).map(([key]) => key));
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
    // More pages than we fetched (busy chat, or the machine slept): continue next round from the newest
    // message actually read, never from "now", or the messages in between would never be listed.
    const partial = parsed.value.hasMore;
    const lastRead = Math.max(...listed.map(messageTime).filter((t): t is number => t !== null), 0);
    const messages = listed
      .filter((m) => after(num(m.message_position) ?? -Infinity, cursor))
      .sort((a, b) => num(a.message_position)! - num(b.message_position)!);
    let reached = cursor;
    let complete = !partial || lastRead > 0;
    for (const m of messages) {
      if (!skip(m, watchIds, as)) {
        const watch = routeChatMessage(readState(env, platform).watches.filter((w) => w.as + ":" + w.chat === key), m, platform.matches);
        if (watch === null) deps.log("not routed: " + String(m.message_id) + " in " + chat + " is not a reply to a watched message (watch with --wide for every message)");
        else if ((await deliverOne(m, watch, false)) === "retry") { complete = false; break; }
      }
      reached = num(m.message_position)!;
    }
    updateState(env, platform, (state) => {
      state.chats[key] = Math.max(state.chats[key] ?? -Infinity, reached);
      if (messages.some((m) => (num(m.message_position) ?? -Infinity) > cursor)) hear(state, key);
      if (complete) state.polled[key] = Math.max(state.polled[key] ?? 0, partial ? lastRead : listedAt);
    });
  });
  await threadsFound;

  // 3. Threads: replies in a thread never show up in the main stream.
  const threads = new Map<string, Watch[]>();
  for (const w of readState(env, platform).watches) if (w.thread !== null) threads.set(w.thread, [...(threads.get(w.thread) ?? []), w]);
  await each(threads, async ([thread, watches]) => {
    if (watches.every((w) => rests.has(w.as + ":" + w.chat))) return;
    const root = watches.reduce((a, b) => (a.created <= b.created ? a : b));
    const parsed = await source.listThread(root.as, thread, root.chat);
    if (!parsed.ok) { await authFailure(parsed.error); return; }
    const cursor = readState(env, platform).threads[thread] ?? -1;
    const messages = parsed.value
      .filter((m) => after(num(m.thread_message_position) ?? -1, cursor))
      .sort((a, b) => num(a.thread_message_position)! - num(b.thread_message_position)!);
    let reached = cursor;
    for (const m of messages) {
      if (!skip(m, watchIds, root.as)) {
        const replyTo = m.reply_to ?? null;
        const target = (replyTo !== null && newest(watches.filter((w) => w.id === replyTo || w.replies.includes(replyTo)))) || newest(watches)!;
        if ((await deliverOne(m, target, true)) === "retry") break;
      }
      reached = num(m.thread_message_position)!;
    }
    if (messages.some((m) => (num(m.thread_message_position) ?? -1) > cursor)) updateState(env, platform, (state) => {
      if (reached !== cursor) state.threads[thread] = Math.max(state.threads[thread] ?? -1, reached);
      hear(state, root.as + ":" + root.chat);
    });
  });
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
}

export function registerWatch(input: RegisterInput, env: NodeJS.ProcessEnv, now = Date.now(), platform: ChatPlatform = defaultChatPlatform()): Watch {
  if (!platform.ids.message.test(input.id)) throw new Error("not a " + platform.name + " message id: " + input.id);
  if (!platform.ids.chat.test(input.chat)) throw new Error("not a " + platform.name + " chat id: " + input.chat);
  return updateState(env, platform, (state) => {
    // Handed over while this was being sent: the answer is for the session that has the chat now.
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
    const existing = state.watches.find((w) => w.id === input.id);
    const watch: Watch = {
      id: input.id, chat: input.chat, as: input.as, owner: whole?.owner ?? input.owner, created: existing?.created ?? now,
      expires: now + input.ttlMs, position: input.position ?? existing?.position ?? null,
      thread: input.thread ?? existing?.thread ?? null, chatWide: input.chatWide || existing?.chatWide === true,
      ...(existing?.p2p !== undefined ? { p2p: existing.p2p } : {}),
      replies: existing?.replies ?? [],
      ...(input.once === true && whole === undefined ? { once: true } : {}),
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
    const before = state.watches.length;
    state.watches = state.watches.filter((w) => w.id !== id);
    return state.watches.length !== before;
  });
}

