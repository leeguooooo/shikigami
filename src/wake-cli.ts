// `shikigami <platform> …`: the message-wake commands every chat platform shares (docs/platforms.md).
// A platform supplies a WakeCli (its ChatPlatform, CLI binary, text and optional extras such as Lark's
// agent party); this file runs send/reply registration, watch, the poller and its login service.
import { spawn, spawnSync } from "node:child_process";
import { openSync, readFileSync, statSync, writeFileSync, unlinkSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { spawnDetached } from "./detach.ts";
import { selfCommand } from "./idle.ts";
import { program } from "./brew.ts";
import { startable, watchProgram } from "./brew-watch.ts";
import { keepCurrent } from "./auto-update.ts";
import { keepCounted } from "./stats.ts";
import { installing } from "./update-state.ts";
import { installedBinary } from "./upgrade.ts";
import {
  DEFAULT_INTERVAL_S, DEFAULT_TTL_MS, dmWake, matchText, noteWake, platformDir, pollOnce, pollerLogPath as wakePollerLogPath, pollerPath as wakePollerPath,
  readState, registerWatch, removeWatch, updateState, isAuthError, type About, type Delivered, type NoteText, type Watch,
} from "./wake.ts";
import { settleInflight } from "./unsettled.ts";
import { enqueue, halfSaid, queueRound, sendsQueued, tellCut, type Turn } from "./queue.ts";
import { chatView, heirLine, ONCALL, othersLine, type Said, type Thing } from "./things.ts";
import { History } from "./sessions/history.ts";
import { goHome } from "./place.ts";
import { acquireLock, replaceFile } from "./store.ts";
import { runs } from "./windows-pid.ts";
import { ADDRESS_KEYS, who, thaw } from "./live.ts";
import { ensureKeeper } from "./sessions/put-away.ts";
import { willHear } from "./sessions/put-state.ts";
import { backgroundName } from "./background-name.ts";
import { APPS, detectLang, isChatApp } from "./i18n.ts";
import { noOcs, wholeLine } from "./i18n-wake.ts";
import { outageRound } from "./outage.ts";
import { autostartPlan, autostartState, disableAutostart, enableAutostart, type AutostartPlan, type AutostartService } from "./lan-autostart.ts";
import { pollerService, type PollerService } from "./poller-service.ts";
import { claudeContext, claudeMemory } from "./claude-context.ts";
import { styleAgain } from "./reply-style.ts";
import type { Activity, ChatError, ChatPlatform, ChatResult, CliRun, Identity, Message } from "./platforms/types.ts";

const OWNER_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,200}$/;
const DURATION_RE = /^(\d{1,4})(m|h|d)$/;
const UNIT = { m: 60_000, h: 3_600_000, d: 86_400_000 } as const;
const IDLE_EXIT_MS = 30 * 60_000;
/** Grown this much since its first model call, status suggests a fresh session for the group: every wake re-reads the
 * whole context, and a fresh session starts again near where this one started (#13). */
const CONTEXT_WARN_TOKENS = 100_000;
/** Per platform: ensurePoller calls in one process queue up (the file lock is per process and would spin on itself). */
const ensureQueues = new Map<string, Promise<unknown>>();

/** Same list as the cursor receiver: the poller must not speak as the session that started it. */
export const SESSION_KEYS = ["CODEX_THREAD_ID", "CODEX_SESSION_ID", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_MESSAGING_SOCKET",
  "CLAUDECODE", "OCS_PI_SESSION_ID", "PI_SESSION_ID", "OCS_OPENCODE_SESSION_ID", "OPENCODE_SESSION_ID", "GROK_SESSION_ID",
  "HERMES_SESSION_ID", "HERMES_SESSION_SOURCE", "HERMES_UI_SESSION_ID",
  "ANTIGRAVITY_AGENT", "ANTIGRAVITY_CONVERSATION_ID", "ANTIGRAVITY_TRAJECTORY_ID", "ANTIGRAVITY_SOURCE_METADATA",
  "ANTIGRAVITY_LS_ADDRESS", "ANTIGRAVITY_CSRF_TOKEN", "CURSOR_AGENT", "CURSOR_CONVERSATION_ID", "CURSOR_REQUEST_ID"];

/** PATH with the usual install places: login items start with /usr/bin:/bin and no interactive shell setup. */
export function toolPath(env: NodeJS.ProcessEnv, ...first: string[]): NodeJS.ProcessEnv {
  // Windows calls it Path, and a copy of the environment has no second spelling of it.
  const key = Object.keys(env).find((k) => k === "PATH") ?? Object.keys(env).find((k) => process.platform === "win32" && /^path$/i.test(k)) ?? "PATH";
  const { [key]: path, ...rest } = env;
  if (process.platform === "win32") for (const k of Object.keys(rest)) if (/^path$/i.test(k)) delete rest[k];
  const dirs = [...(path ?? "").split(delimiter), ...first, dirname(program()), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  return { ...rest, PATH: [...new Set(dirs.filter((d) => d !== ""))].join(delimiter) };
}

/** The poller's environment: no agent session variables, ocs on PATH, and ocs speaks as the platform. */
export function cleanEnvironment(env: NodeJS.ProcessEnv, sender: string): NodeJS.ProcessEnv {
  const clean = toolPath(env);
  for (const key of SESSION_KEYS) delete clean[key];
  clean.OCS_NAME = sender;
  return clean;
}


/** Text the shared commands print. Lark has its own (src/platforms/lark/i18n.ts); others use src/i18n-wake.ts. */
export interface WakeText extends NoteText {
  reaction: NonNullable<NoteText["reaction"]>;
  usage: string;
  windows?: string;
  noCli: string;
  noOwner: string;
  badOwner: (v: string) => string;
  badDuration: (v: string) => string;
  badInterval: (v: string) => string;
  badAs: (v: string) => string;
  ownFormat: string;
  badMessageId: (v: string) => string;
  lookupFailed: (id: string, detail: string) => string;
  sendFailed: string;
  watching: (id: string, owner: string, until: string) => string;
  pollerUp: (pid: number) => string;
  pollerFailed: (log: string) => string;
  pollerOff: string;
  statusNotLoaded: string;
  pollerStopped: string;
  pollerBusy: (pid: number) => string;
  stopTimeout: string;
  removed: (id: string) => string;
  notWatched: (id: string) => string;
  none: string;
  /** `list <chat, message or address>` found nothing. */
  nobody: (what: string) => string;
  /** On-call has this direct chat, and answers what belongs to no session. */
  oncallHost: string;
  statusWatches: (n: number, chats: number) => string;
  autostartOn: (where: string) => string;
  autostartOff: (removed: boolean) => string;
  autostartUnsupported: string;
  statusAutostart: (state: "on" | "stale" | "off", needed: boolean) => string;
  statusWhoFailed: string;
  statusContext: (owner: string, tokens: number, big: boolean, start?: number | null) => string;
  statusOwnerGone: (owner: string, gone: boolean, held: { count: number; since: string } | null) => string;
  /** Messages that a closed session still watches. */
  /** Handed to ocs, which did not answer in time. */
  statusUnclear: (n: number, which: string) => string;
  statusWatchesGone?: (owner: string, n: number, chats: number) => string;
  authFailed: (detail: string) => string;
}

/** One poller round's hooks for platform extras (Lark's agent party). */
export interface RoundContext {
  /** false: skip what can wait for a later round. */
  full: boolean;
  env: NodeJS.ProcessEnv;
  run: CliRun;
  ids: Partial<Record<Identity, string | string[]>>;
  log: (line: string) => void;
  /** The words of a wake note. */
  text: NoteText;
  deliver: (owner: string, text: string, later?: boolean) => Promise<Delivered>;
  /** Tell these owners, at most once an hour across the platform, that the CLI login needs fixing. */
  authFailed: (owners: Iterable<string>, error: ChatError) => Promise<void>;
}

/** Events of a platform that only say where something is new. The chats are read all the same, just less often. */
export interface Ears {
  /** After every round: what is watched now. */
  follow(watches: readonly Watch[]): void;
  /** true: nothing came in this chat since it was read, and that was not long ago. false: something came. */
  rest(chat: string, read: number): boolean | undefined;
  stop(): Promise<void>;
}
/** Stands for every direct chat, those that nobody named too. */
export const ANY = "*";
/** For on-call. every: listen to all direct chats, for rest(ANY, …). */
export type TalkEars = Omit<Ears, "follow"> & { follow(watches: readonly Watch[], every?: boolean): void };

/** What a platform adds to the shared wake commands. */
export interface WakeCli {
  platform: ChatPlatform;
  allowReaction?: import("./wake.ts").PollDeps["allowReaction"];
  allowWatch?: import("./wake.ts").PollDeps["allowWatch"];
  patient?: import("./wake.ts").PollDeps["patient"];
  aside?: import("./wake.ts").PollDeps["aside"];
  /** Whose a message is that answers something typed by hand. */
  topic?: (env: NodeJS.ProcessEnv, message: Message, typed: Message, follower: string, chat: string) => Promise<import("./wake.ts").Topic | null>;
  /** Whose a message is that no rule settles. */
  sort?: (env: NodeJS.ProcessEnv, x: import("./wake.ts").Unsettled) => Promise<import("./wake.ts").Judged | undefined>;
  /** What is known about who wrote. */
  about?: (env: NodeJS.ProcessEnv, message: Message, told: readonly string[], watch: Watch) => { lines: string[]; tells: string[] };
  grouped?: import("./wake.ts").PollDeps["grouped"];
  /** Which sessions run: a reply to what a closed one sent goes to another. */
  roster?(env: NodeJS.ProcessEnv, need: readonly string[]): Promise<import("./wake.ts").Roster>;
  /** Which session opened this one. */
  spawner?(env: NodeJS.ProcessEnv, owner: string): Promise<string | undefined>;
  /** Whether on-call answers in a direct chat (platforms/host.ts). */
  oncall?(): Promise<NonNullable<import("./wake.ts").PollDeps["oncall"]>>;
  /** Text in the user's language. */
  L: WakeText;
  /** The platform's CLI, or null when it is not installed. */
  binary(env: NodeJS.ProcessEnv): string | null;
  runner(bin: string, env: NodeJS.ProcessEnv): CliRun;
  /** A failed call that is no sign of the app being out of reach. */
  excused?(r: import("./platforms/types.ts").CliResult): boolean;
  /** Seconds between rounds unless --interval says otherwise. */
  interval?: number;
  /** Keep to `interval` instead of polling faster while people are talking and slower once it is quiet. */
  steady?: boolean;
  /** Avoid logging receipts that may echo private message content. */
  privateReceipts?: boolean;
  /** Our own sender ids: messages from them are never routed to a watch. */
  selfIds(run: CliRun): Promise<Partial<Record<Identity, string | string[]>>>;
  /** Finds a message for `watch <id>` where the source's `lookup` cannot. */
  find?(run: CliRun, id: string): Promise<ChatResult<Message[]>>;
  /** Knows which quiet chats have nothing new; undefined when reading them one by one costs less. */
  activity?(env: NodeJS.ProcessEnv): Activity | undefined;
  /** `ring`: something new came, so the next round starts now. */
  listen?(c: { bin: string; env: NodeJS.ProcessEnv; log: (line: string) => void; ring: () => void }): Ears;
  /** Extra work in every poller round; `active` keeps an otherwise idle poller alive. */
  round?(c: RoundContext): Promise<{ errors: string[]; active: boolean; delivered?: number }>;
  /**
   * `send` / `reply`: run the platform CLI with the caller's flags (printing its output) and say what was sent,
   * or null when it failed (already reported). Needed by wakeCommand; Lark has its own command layer.
   */
  send?(run: CliRun, kind: "send" | "reply", args: string[], env: NodeJS.ProcessEnv): Promise<Sent | null>;
  /** After a send, whatever comes of the watch. */
  sent?(sent: Sent, env: NodeJS.ProcessEnv): Promise<void>;
  /** Why something may not go out now, by what the user set for the chat; undefined: it may. */
  may?(c: { run: CliRun; kind: "send" | "reply"; args: readonly string[]; owner: string; env: NodeJS.ProcessEnv; /** The user told the session to send it now. */ now: boolean; /** Why somebody else has to be asked for something. */ need?: string; self?: () => string[]; turn?: (to: Turn["to"]) => Promise<string | undefined> }): Promise<string | undefined>;
  /** Why no session may go into a chat that the user switched off (platforms/shut.ts); undefined: it may. */
  shut?(chat: string, env: NodeJS.ProcessEnv): string | undefined;
  /** `take`, `handoff` and `give-back`: a session has a whole chat (platforms/take.ts). */
  whole?(c: { sub: string; rest: string[]; all: boolean; to?: string; brief?: string; note?: string; env: NodeJS.ProcessEnv; run: CliRun; deliver: (owner: string, text: string, later?: boolean) => Promise<Delivered> }): Promise<void>;
  /** More for `status`: wake targets, JSON fields, and lines for what is wrong. */
  status?(env: NodeJS.ProcessEnv): { owners: string[]; json: Record<string, unknown>; lines: string[]; needsAutostart: boolean;
    /** Whole chats that a session follows apart from the watches (Lark's groups). `stuck`: something is wrong there. */
    follows?: { chat: string; owner: string; line: string; stuck: boolean }[]; followed?: (n: number) => string };
}

/** A message the platform CLI just sent. position null = the poller looks it up. */
/** What a session is at, by the title of its conversation. */
export function workOf(owner: string): string | undefined {
  try { return new History().doing(owner)?.title || undefined; } catch { return undefined; }
}
const given = (args: readonly string[], ...names: string[]): string | undefined => {
  for (const [i, a] of args.entries()) for (const n of names) if (a === n) return args[i + 1]; else if (a.startsWith(n + "=")) return a.slice(n.length + 1);
  return undefined;
};
/** The message that a send command answers, by the flags of the apps. */
export const answersIn = (args: readonly string[]): string | undefined => given(args, "--reply-to", "--message-id", "--msg-id");

export interface Sent { id: string; chat: string; as: Identity; position: number | null; thread: string | null; match?: Record<string, string>; about?: About; /** Known to be a chat of two. */ direct?: true }

export interface PollerRecord { pid: number; interval: number; started: number; lastPoll?: number; lastError?: string; code?: string;
  /** Since when no call to the platform has worked. */
  failing?: number }

/** Which ocs build this process runs (path + mtime): a poller started before `ocs upgrade` is replaced on the next start. */
export function codeStamp(): string {
  return selfCommand().map((p) => { try { return p + "@" + String(statSync(p).mtimeMs); } catch { return p; } }).join("|");
}

/** The login item that runs a platform's poller. */
export function platformAutostartPlan(id: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform, home = homedir()): AutostartPlan | null {
  const service: AutostartService = {
    label: "com.leeguooooo.shikigami." + id,
    args: [id, "serve"],
    unit: "shikigami-" + id + ".service",
    description: "Shikigami " + (id === "lark" ? "Lark" : id === "dingtalk" ? "DingTalk" : id === "wechat" ? "WeChat" : id === "slack" ? "Slack" : id === "telegram" ? "Telegram" : id === "whatsapp" ? "WhatsApp" : id === "x" ? "X" : id) + " poller",
    // It starts the poller without a window and ends.
    windows: { value: "shikigami-" + id, args: [id, "start"] },
    log: wakePollerLogPath(env, id),
    restartOnFailure: true,
  };
  return autostartPlan(platform, selfCommand(), env, home, service);
}

const spawners = { at: 0, map: new Map<string, string>() };
/** The session that opened this one with `ocs spawn`, as far as ocs knows. */
export async function spawnerOf(env: NodeJS.ProcessEnv, owner: string): Promise<string | undefined> {
  if (Date.now() - spawners.at > 30_000) {
    spawners.map = readSpawned(await askOcs(env, ["spawned", "--all", "--json"]));
    spawners.at = Date.now();
  }
  return spawners.map.get(owner.toLowerCase());
}
export function readSpawned(out: string | null): Map<string, string> {
  try {
    const list = JSON.parse(out ?? "[]") as { address?: unknown; spawner?: unknown }[];
    return new Map(list.flatMap((x) => (typeof x.address === "string" && typeof x.spawner === "string" ? [[x.address.toLowerCase(), x.spawner] as const] : [])));
  } catch { return new Map(); }
}

/** Runs `ocs who --json`; null when it failed. */
export function askOcs(env: NodeJS.ProcessEnv, args: readonly string[] = ["who", "--json"]): Promise<string | null> {
  return new Promise((resolve) => {
    let out = "";
    const child = spawn("ocs", [...args], { env: cleanEnvironment(env, "ocs"), stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const finish = (value: string | null) => { clearTimeout(timer); resolve(value); };
    const timer = setTimeout(() => { child.kill("SIGTERM"); finish(null); }, 30_000);
    child.stdout.on("data", (c: Buffer) => { out += c.toString("utf8"); });
    child.on("error", () => finish(null));
    child.on("close", (code) => finish(code === 0 ? out : null));
  });
}

/** Lower-cased addresses `ocs who` lists as live (ids, names, workspace aliases); null when it could not tell. `shared`: see who(). */
export async function liveAddresses(env: NodeJS.ProcessEnv, projects?: Map<string,string>, pids?: Map<string, number>, shared?: { need: readonly string[]; sure?: boolean }): Promise<Map<string, string> | null> {
  const data = await who(env, () => askOcs(env), shared);
  if (data === null) return null;
  // Every address a live session answers to → its id (claude-<8hex>, codex-<8hex>, …).
  const map = new Map<string, string>();
  for (const e of data.entries) {
    const id = String(e.id ?? e.target ?? "");
    for (const key of ADDRESS_KEYS) if (typeof e[key] === "string") { const k=(e[key] as string).toLowerCase(); map.set(k,id); if(typeof e.cwd==="string")projects?.set(k,e.cwd); if(Number.isSafeInteger(e.pid)&&(e.pid as number)>0)pids?.set(k,e.pid as number); }
  }
  return map;
}


export function parseTtl(value: string | undefined, L: WakeText): number {
  if (value === undefined) return DEFAULT_TTL_MS;
  const match = DURATION_RE.exec(value);
  const ms = match === null ? 0 : Number(match[1]) * UNIT[match[2] as keyof typeof UNIT];
  if (ms < 60_000 || ms > 30 * 86_400_000) throw new Error(L.badDuration(value));
  return ms;
}

const LIMITED = /rate.?limit|frequency|too many requests|99991400|430104|操作频繁|\b429\b/i;
export const limited = (errors: readonly string[]): boolean => errors.some((e) => LIMITED.test(e));
/** Milliseconds until the next round: the interval counts from the start of the last one, and a platform that says "too often" gets a minute. */
export function pause(interval: number, took: number, errors: readonly string[]): number {
  if (limited(errors)) return Math.max(60, interval) * 1000;
  return Math.max(interval * 500, interval * 1000 - took);
}

const QUIET_MS = 10 * 60_000;
const LIVELY_MS = 3 * 60_000;
const LIVELY_S = 2;
/** Seconds to the next round when nobody set --interval: short while people are talking, longer once it is quiet. */
export function pace(standard: number, sinceDelivery: number): number {
  return sinceDelivery < LIVELY_MS ? Math.min(LIVELY_S, standard) : sinceDelivery > QUIET_MS ? standard * 2 : standard;
}

const FULL_MS = 20_000;
const IDS_MS = 20 * 60_000, IDS_RETRY_MS = 30_000;
type Ids = Partial<Record<Identity, string | string[]>>;
/** Our own sender ids after asking again. The CLI cannot always tell (a keychain that is locked for a moment): what was
 * known stays, or nobody would be woken until the next look, and it is asked again soon. */
export function knownIds(known: Ids, told: Ids): { ids: Ids; again: number } {
  const said = Object.fromEntries(Object.entries(told).filter(([, v]) => v !== undefined && v.length > 0)) as Ids;
  return { ids: { ...known, ...said }, again: said.user === undefined ? IDS_RETRY_MS : IDS_MS };
}

/** One delivery at a time per receiver, so its messages keep their order; receivers do not wait for each other. */
export function inOrder<T, L = never>(deliver: (owner: string, text: string, later?: boolean, late?: L) => Promise<T>): (owner: string, text: string, later?: boolean, late?: L) => Promise<T> {
  const last = new Map<string, Promise<unknown>>();
  return (owner, text, later, late) => {
    const next = (last.get(owner) ?? Promise.resolve()).then(() => deliver(owner, text, later, late));
    const settled = next.catch(() => {});
    last.set(owner, settled);
    void settled.then(() => { if (last.get(owner) === settled) last.delete(owner); });
    return next;
  };
}

export function parseInterval(value: string | undefined, L: WakeText, standard = DEFAULT_INTERVAL_S): number {
  if (value === undefined) return standard;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 5 || n > 3600) throw new Error(L.badInterval(value));
  return n;
}

export function parseAs(value: string | undefined, L: WakeText): Identity {
  if (value === undefined) return "user";
  if (value !== "user" && value !== "bot") throw new Error(L.badAs(value));
  return value;
}


/** The login item an ocs before #134 wrote for the same settings. */
export function legacyContent(content: string): string {
  return content
    .replace(/<key>KeepAlive<\/key>\n  <dict>\n    <key>SuccessfulExit<\/key>\n    <false\/>\n  <\/dict>\n  <key>ThrottleInterval<\/key>\n  <integer>30<\/integer>/, "<key>KeepAlive</key>\n  <false/>")
    .replace("Restart=on-failure\nRestartSec=30", "Restart=no");
}

export function stamp(line: string): void {
  process.stdout.write(new Date().toISOString() + " " + line + "\n");
}

/** Every address of the session that runs this command, lower case and its stable short id first; empty outside a session. */
export function whoAmI(env: NodeJS.ProcessEnv): string[] {
  const who = spawnSync("ocs", ["whoami", "--json"], { env: toolPath(env), encoding: "utf8", timeout: 10000 });
  try {
    const me = JSON.parse(who.stdout) as { id?: unknown; name?: unknown; addresses?: unknown };
    if (who.status !== 0 || typeof me.id !== "string") return [];
    return [...new Set([me.id, me.name, ...(Array.isArray(me.addresses) ? me.addresses : [])].filter((x): x is string => typeof x === "string" && x !== "").map((x) => x.toLowerCase()))];
  } catch { return []; }
}

let waits: boolean | undefined;
/** Can this ocs hold a message back until a busy session's turn ends (0.9.53)? Asked once per process: an older one would refuse the flag. */
function canHoldBack(env: NodeJS.ProcessEnv): boolean {
  return waits ??= (spawnSync("ocs", ["dm", "--help"], { env, encoding: "utf8", timeout: 10_000, windowsHide: true }).stdout ?? "").includes("--as-result");
}

/** The ocs-facing wake commands of one platform. */
export function wakeCommands(cli: WakeCli) {
  const P = cli.platform;
  const pollerPath = (env: NodeJS.ProcessEnv) => wakePollerPath(env, P.id);
  const pollerLogPath = (env: NodeJS.ProcessEnv) => wakePollerLogPath(env, P.id);
  const larkDir = (env: NodeJS.ProcessEnv) => platformDir(env, P.id);
  const larkEnvironment = (env: NodeJS.ProcessEnv) => cleanEnvironment(env, P.id);
  const larkAutostartPlan = (env: NodeJS.ProcessEnv) => platformAutostartPlan(P.id, env);
  const serviceSwitch = "OCS_" + P.id.toUpperCase() + "_SERVICE";

function resolveOwner(explicit: string | undefined, L: WakeText, env: NodeJS.ProcessEnv): string {
  if (explicit !== undefined) {
    if (!OWNER_RE.test(explicit) || explicit.toLowerCase() === P.id) throw new Error(L.badOwner(explicit));
    return explicit;
  }
  // The stable short id, not a renameable name: a later rename must not strand the watch.
  const who = spawnSync("ocs", ["whoami", "--json"], { env: toolPath(env), encoding: "utf8", timeout: 10000 });
  if ((who.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") throw new Error("shikigami " + P.id + ": " + noOcs[detectLang()]);
  let id: unknown;
  try { id = JSON.parse(who.stdout).id; } catch { /* no verified owner */ }
  if (who.status !== 0 || typeof id !== "string" || !OWNER_RE.test(id) || id.toLowerCase() === P.id) throw new Error(L.noOwner);
  return id;
}


/** `only`: a chat, a message or the address of a session. */
async function listWatches(json: boolean, L: WakeText, env: NodeJS.ProcessEnv, only?: string): Promise<void> {
  const key = only?.toLowerCase(), about = (x: { chat: string; owner: string }) => key === undefined || x.chat === only || x.owner.toLowerCase() === key;
  const watches = readState(env, P).watches.filter((w) => w.expires > Date.now() && (about(w) || w.id === only));
  // Who follows the whole chat is the answer too, when somebody asks about one. JSON stays the list of watches.
  const follows = only === undefined ? [] : (cli.status?.(env).follows ?? []).filter(about);
  for (const f of follows) (json ? console.error : console.log)(f.line);
  if (json) { console.log(JSON.stringify(watches)); return; }
  const oncall = only !== undefined && P.ids.chat.test(only) ? await cli.oncall?.() : undefined;
  const view = only !== undefined && P.ids.chat.test(only) ? chatView(readState(env, P), P.id, only, oncall?.(readState(env, P), only) === true ? { oncall: true } : null) : undefined;
  if (view?.host != null && "oncall" in view.host) console.log(L.oncallHost);
  for (const t of view?.things ?? []) console.log(["\"" + t.title + "\"", "→ " + t.session, t.waits === "them" ? "waits for them" + (t.asked ? ": " + t.asked : "") : t.waits === "us" ? "waits for us" : "", t.moved ? "from " + t.moved.from : ""].filter((s) => s !== "").join("  "));
  for (const q of view?.queue ?? []) console.log("\"" + q.text.replace(/\s+/g, " ").slice(0, 80) + "\"  → " + q.session + "  waits its turn (" + q.id + ")");
  if (watches.length + follows.length === 0) { console.log(only === undefined ? L.none : L.nobody(only)); return; }
  for (const w of watches) console.log(watchLine(w));
}

function watchLine(w: Watch): string {
  return [w.id, w.as, w.chat, w.thread ?? "-", "→ " + w.owner, "until " + new Date(w.expires).toLocaleString(),
    w.match !== undefined ? "[" + matchText(w.match) + "]" : w.sole !== undefined ? "whole chat" : w.chatWide ? "wide" : w.p2p === true ? "p2p" : "", w.replies.length > 0 ? w.replies.length + " repl." : ""].filter((s) => s !== "").join("  ");
}


function readPoller(env: NodeJS.ProcessEnv): PollerRecord | null {
  try {
    const record = JSON.parse(readFileSync(pollerPath(env), "utf8")) as PollerRecord;
    if (!Number.isInteger(record.pid) || record.pid <= 0) return null;
    return runs(record.pid) ? record : null;
  } catch {
    return null;
  }
}

function writePoller(record: PollerRecord, env: NodeJS.ProcessEnv): void {
  const tmp = pollerPath(env) + "." + process.pid + ".tmp";
  writeFileSync(tmp, JSON.stringify(record), { mode: 0o600 });
  replaceFile(tmp, pollerPath(env));
}


  async function status(json: boolean, L: WakeText, env: NodeJS.ProcessEnv): Promise<void> {
    const poller = readPoller(env);
    const state = readState(env, P);
    const live = state.watches.filter((w) => w.expires > Date.now());
    const extra = cli.status?.(env) ?? { owners: [], json: {}, lines: [], needsAutostart: false };
    const plan = larkAutostartPlan(env);
    const autostart = plan === null ? null : autostartState(plan);
    const owners = [...new Set([...live.map((w) => w.owner), ...extra.owners])];
    const running = owners.length === 0 ? new Map<string, string>() : await liveAddresses(env);
    // Only local session addresses: name@peer, the agy / cursor receivers are not in `ocs who`'s local list.
    const missing = owners.filter((o) => running !== null && !o.includes("@") && !["agy", "cursor", ONCALL].includes(o.toLowerCase()) && !running.has(o.toLowerCase()));
    const parked = state.parked ?? {}, unclear = state.unclear ?? {};
    // How much each live Claude wake target re-reads on every wake (read-only; nothing when unknown).
    const contexts: Record<string, number> = {};
    const contextStarts: Record<string, number | null> = {};
    for (const owner of owners) {
      const id = running?.get(owner.toLowerCase()) ?? "";
      const m = /^claude-([0-9a-f]{8})$/.exec(id);
      const context = m === null ? null : claudeContext(m[1]!, env);
      if (context !== null) { contexts[owner] = context.now; contextStarts[owner] = context.start; }
    }
    // Whole chats, with the session each has: is anybody watching there?
    const whole = live.flatMap((w) => (w.sole === undefined ? [] : [{ chat: w.chat, name: w.sole.name ?? w.chat, owner: w.owner, state: missing.includes(w.owner) ? "gone" as const : poller === null || poller.failing !== undefined ? "deaf" as const : running === null ? "unknown" as const : "on" as const }]));
    if (json) {
      console.log(JSON.stringify({ poller, watches: live.length, autostart, whole, ...extra.json,
        notRunning: running === null ? null : missing, watchesGone: running === null ? null : missing.flatMap((o) => { const own = live.filter((w) => w.owner === o); return own.length === 0 ? [] : [{ owner: o, watches: own.length, chats: [...new Set(own.map((w) => w.chat))] }]; }), parked, unclear, contexts, contextStarts }));
      return;
    }
    console.log(poller === null ? L.pollerOff : L.pollerUp(poller.pid) + (poller.lastError ? " — " + poller.lastError : ""));
    if (autostart !== null && (autostart !== "off" || extra.needsAutostart)) console.log(L.statusAutostart(autostart, extra.needsAutostart));
    // The login item exists but the manager has it unloaded: it will not start the poller, not even at login (#134).
    if (autostart === "on" && plan !== null && typeof process.getuid === "function" && pollerService(plan, process.platform, process.getuid())?.loaded?.() === false) console.log(L.statusNotLoaded);
    // How many, and what is wrong; every single one is in `list` (#360).
    console.log(live.length === 0 ? L.none : L.statusWatches(live.length, new Set(live.map((w) => w.chat)).size));
    for (const x of whole) console.log("shikigami " + P.id + ": " + wholeLine[detectLang()](x.name, x.chat, x.owner, x.state));
    const follows = extra.follows ?? [];
    if (follows.length > 0 && extra.followed !== undefined) console.log(extra.followed(follows.length));
    for (const f of follows) if (f.stuck || missing.includes(f.owner)) console.log(f.line);
    if (L.statusWatchesGone !== undefined) for (const owner of missing) {
      const own = live.filter((w) => w.owner === owner);
      if (own.length > 0) console.log(L.statusWatchesGone(owner, own.length, new Set(own.map((w) => w.chat)).size));
    }
    const open = Object.entries(unclear);
    if (open.length > 0) console.log(L.statusUnclear(open.length, open.slice(-5).map(([k, x]) => (x.by ?? k) + " → " + x.owner).join(", ")));
    for (const line of extra.lines) console.log(line);
    if (running === null && owners.length > 0) console.log(L.statusWhoFailed);
    for (const [owner, tokens] of Object.entries(contexts)) {
      const start = contextStarts[owner] ?? null;
      // Unknown start (a transcript cut off at the head): fall back to the size itself.
      if (tokens - (start ?? 0) >= CONTEXT_WARN_TOKENS) console.log(L.statusContext(owner, tokens, true, start));
    }
    for (const owner of owners) {
      const gone = missing.includes(owner);
      const held = parked[owner];
      if (!gone && held === undefined) continue;
      console.log(L.statusOwnerGone(owner, gone, held === undefined ? null : { count: held.count, since: new Date(held.since).toLocaleString() }));
    }
  }

async function stop(L: WakeText, env: NodeJS.ProcessEnv): Promise<void> {
  const poller = readPoller(env);
  if (poller === null) { console.log(L.pollerOff); return; }
  process.kill(poller.pid, "SIGTERM");
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline && readPoller(env) !== null) await new Promise((r) => setTimeout(r, 100));
  if (readPoller(env) !== null) throw new Error(L.stopTimeout);
  // On Windows it ends at once and cannot clear up. A record that stays means that it crashed (deaf in wake.ts).
  if (process.platform === "win32") try { unlinkSync(pollerPath(env)); } catch { /* none */ }
  console.log(L.pollerStopped);
}

async function reportPoller(L: WakeText, env: NodeJS.ProcessEnv): Promise<void> {
  const pid = await ensurePoller(cli.interval ?? DEFAULT_INTERVAL_S, env);
  console.error(pid === null ? L.pollerFailed(pollerLogPath(env)) : L.pollerUp(pid));
}


/** Start the detached poller unless one is running; returns its pid (null = not confirmed). */
/** The login service that should own the poller: only when the lark login item is on for this OCS_HOME. */
function loginService(env: NodeJS.ProcessEnv): { service: PollerService; plan: AutostartPlan & { kind: "file" } } | null {
  if (env[serviceSwitch] === "off" || typeof process.getuid !== "function") return null;
  const plan = larkAutostartPlan(env);
  if (plan === null || plan.kind !== "file") return null;
  let state = autostartState(plan);
  // Written by an older ocs with exactly these settings (same program, OCS_HOME and log) but without
  // restart-on-crash: bring it up to date (#134). Anything else (another install or home) stays "stale".
  if (state === "stale" && isLegacyOf(plan)) {
    enableAutostart(plan);
    state = "on";
  }
  if (state !== "on") return null;
  const service = pollerService(plan, process.platform, process.getuid());
  return service === null ? null : { service, plan };
}

function isLegacyOf(plan: AutostartPlan & { kind: "file" }): boolean {
  try {
    return readFileSync(plan.path, "utf8") === legacyContent(plan.content) && legacyContent(plan.content) !== plan.content;
  } catch {
    return false;
  }
}

/**
 * The manager keeps the login item it loaded; a rewritten file only counts once reloaded. We remember which version
 * of the file the manager last loaded (its mtime) and reload until it is the current one.
 */
function loadedStampPath(env: NodeJS.ProcessEnv): string { return pollerPath(env) + ".loaded"; }
function fileStamp(path: string): string { try { return String(statSync(path).mtimeMs); } catch { return ""; } }
function needsReload(plan: { path: string }, env: NodeJS.ProcessEnv): boolean {
  try { return readFileSync(loadedStampPath(env), "utf8") !== fileStamp(plan.path); } catch { return true; }
}
function markLoaded(plan: { path: string }, env: NodeJS.ProcessEnv): void {
  try { writeFileSync(loadedStampPath(env), fileStamp(plan.path), { mode: 0o600 }); } catch { /* next time */ }
}


function ensurePoller(interval: number, env: NodeJS.ProcessEnv, given?: PollerService | null): Promise<number | null> {
  // In one process the calls queue up here (the file lock below is per process and would spin on itself).
  const run = (ensureQueues.get(P.id) ?? Promise.resolve()).then(() => ensurePollerSerial(interval, env, given));
  ensureQueues.set(P.id, run.catch(() => {}));
  return run;
}

async function ensurePollerSerial(interval: number, env: NodeJS.ProcessEnv, given?: PollerService | null): Promise<number | null> {
  mkdirSync(larkDir(env), { recursive: true, mode: 0o700 });
  // Every party send / lark send runs this; several sessions at once raced each other's stop-and-restart and
  // could leave nothing running (#134). One at a time; a dead holder's lock is broken by pid. Without the lock we
  // change nothing: whoever holds it is doing the work.
  let unlock: () => void;
  try {
    unlock = acquireLock(pollerPath(env) + ".ensure", { ...env, OCS_LOCK_TIMEOUT_MS: "120000" });
  } catch {
    return readPoller(env)?.pid ?? null;
  }
  try {
    return await ensureUnderLock(interval, env, given);
  } finally {
    unlock();
  }
}

/** ensurePoller's work, for a caller that already holds the ".ensure" lock (lark migrate). */
async function ensureUnderLock(interval: number, env: NodeJS.ProcessEnv, given?: PollerService | null): Promise<number | null> {
    let service: PollerService | null = given ?? null;
    let plan: { path: string } | null = null;
    if (given === undefined) {
      const login = loginService(env);
      service = login?.service ?? null;
      plan = login?.plan ?? null;
    }
    // The login item runs the default interval; a custom one stays a plain background process.
    if (interval !== (cli.interval ?? DEFAULT_INTERVAL_S)) service = null;
    const reload = service !== null && plan !== null && needsReload(plan, env);
    const start = async (): Promise<boolean> => {
      const ok = await service!.start(reload);
      if (ok && reload) markLoaded(plan!, env);
      return ok;
    };
    return await ensurePollerLocked(interval, env, service, reload, start);
}

async function waitForNewPoller(env: NodeJS.ProcessEnv, old: number | null, ms: number): Promise<number | null> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const record = readPoller(env);
    if (record !== null && record.pid !== old) return record.pid;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

async function ensurePollerLocked(interval: number, env: NodeJS.ProcessEnv, service: PollerService | null, reload: boolean,
  start: () => Promise<boolean>): Promise<number | null> {
  const running = readPoller(env);
  const owned = running !== null && service !== null && service.pid() === running.pid;
  if (running !== null && running.code === codeStamp() && (service === null || owned) && !reload) return running.pid;
  if (running !== null && owned) {
    // The manager's own poller (older build, or its login item changed): the manager restarts it, in one step.
    // Never stop it ourselves: a poller stopped by SIGTERM exits cleanly and the manager would not bring it back.
    if (!(await start())) return running.pid;
    return await waitForNewPoller(env, running.pid, 15_000) ?? running.pid;
  }
  if (running !== null) {
    // An older build (e.g. still running after ocs upgrade) would ignore what the new one stored, and one started
    // from a shell can die with that shell while the login item exists: replace it.
    try { process.kill(running.pid, "SIGTERM"); } catch { /* already gone */ }
    const until = Date.now() + 15_000;
    while (Date.now() < until && readPoller(env) !== null) await new Promise((r) => setTimeout(r, 100));
    if (readPoller(env) !== null) return running.pid;
  }
  if (service !== null && await start()) {
    const pid = await waitForNewPoller(env, null, 10_000);
    if (pid !== null) return pid;
  }
  mkdirSync(larkDir(env), { recursive: true, mode: 0o700 });
  const log = openSync(pollerLogPath(env), "a", 0o600);
  const [command, ...args] = selfCommand();
  const child = spawnDetached(command!, [...args, P.id, "serve", "--interval", String(interval)], {
    cwd: homedir(), env: larkEnvironment(env), stdio: ["ignore", log, log],
  });
  child.unref();
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const record = readPoller(env);
    if (record !== null) return record.pid;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}


/** `later`: not urgent, so a session at work gets it when its turn ends (ocs waits two minutes at most and joins what waits).
 * `ocs dm --json`; a wake parked for lack of a live session is recorded for `shikigami lark status` (exit 0 alone does not say it). */
function runDm(owner: string, text: string, env: NodeJS.ProcessEnv, later = false, late?: (code: number | null) => void): Promise<Delivered> {
  const command = "ocs", args: string[] = [], level = later && canHoldBack(env) ? ["--as-result"] : [];
  thaw(owner, env);
  return new Promise((resolve) => {
    let done = false;
    const child = spawn(command!, [...args, "dm", "--json", "--as", P.id, ...level, "--", owner, text], { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let out = "";
    child.stdout.on("data", (c: Buffer) => { out += c.toString("utf8"); });
    child.stderr.on("data", (c: Buffer) => { out += c.toString("utf8"); });
    const timer = setTimeout(() => { if (!done) { done = true; resolve("timeout"); } }, 90_000);
    child.on("error", () => { if (!done) { done = true; clearTimeout(timer); resolve(null); } });
    child.on("close", (code) => {
      // Killed from outside it says nothing, and then nobody knows.
      if (done) { if (code !== null) try { late?.(code); } catch (error) { stamp("late answer of ocs: " + String(error)); } return; }
      done = true;
      clearTimeout(timer);
      if (!cli.privateReceipts && out.trim() !== "") stamp("dm " + owner + ": " + out.trim().split("\n").join(" | ").slice(0, 400));
      const wake = dmWake(out);
      try { noteWake(env, owner, wake === "parked" && willHear(env, owner) ? "accepted" : wake, Date.now(), P); } catch { /* status only */ }
      if (wake === "parked" && !willHear(env, owner)) stamp("dm " + owner + ": no live session; the message is parked, not seen (shikigami " + P.id + " status)");
      resolve(code === 0 && wake === "deferred" ? "deferred" : code);
    });
  });
}


  /** The poller: one pollOnce (and the platform's extra round) every `interval` seconds until idle for 30 min. */
  async function serve(interval: number, once: boolean, env: NodeJS.ProcessEnv): Promise<void> {
    const L = cli.L;
    const bin = cli.binary(env);
    if (bin === null) throw new Error(L.noCli);
    mkdirSync(larkDir(env), { recursive: true, mode: 0o700 });
    // One poller per platform and OCS_HOME: a lock file held for the process lifetime (stale ones are broken by pid).
    let unlock: () => void;
    // On Windows a poller that is stopped cannot take its lock away.
    if (process.platform === "win32") try {
      const holder = Number(readFileSync(pollerPath(env) + ".lock", "utf8"));
      if (holder > 0 && !runs(holder)) unlinkSync(pollerPath(env) + ".lock");
    } catch { /* none */ }
    try {
      unlock = acquireLock(pollerPath(env) + ".lock", { ...env, OCS_LOCK_TIMEOUT_MS: "300" });
    } catch {
      throw new Error(L.pollerBusy(readPoller(env)?.pid ?? 0));
    }
    if (!once) goHome();
    const clean = larkEnvironment(env);
    const record: PollerRecord = { pid: process.pid, interval, started: Date.now(), code: codeStamp() };
    // Told of before this one was started: it has to work first.
    const cutOff = readState(env, P).outage;
    if (cutOff) record.failing = cutOff.since;
    const call = cli.runner(bin, clean);
    const run: CliRun = async (args) => {
      const r = await call(args);
      // Which accounts there are is known without WeChat.
      if (r.code !== 0 && cli.excused?.(r)) { if (readState(env, P).outage === undefined) delete record.failing; }
      else if (r.code !== 0) record.failing ??= Date.now(); else if (args[0] !== "accounts") delete record.failing;
      return r;
    };
    writePoller(record, env);
    let stopping = false;
    let wake: (() => void) | null = null;
    const onSignal = () => { stopping = true; wake?.(); };
    process.on("SIGTERM", onSignal);
    process.on("SIGINT", onSignal);
    stamp("poller started (pid " + process.pid + ", every " + interval + "s)");
    let open = settleInflight(env, stamp, P);
    let own = knownIds({}, await cli.selfIds(run));
    const deliver = inOrder((owner, text, later, late?: (code: number | null) => void) => runDm(owner, text, clean, later, late));
    const authFailed = async (owners: Iterable<string>, error: ChatError) => {
      const notify = updateState(env, P, (state) => {
        if (state.authNotified !== 0 && Date.now() - state.authNotified < 3_600_000) return false;
        state.authNotified = Date.now();
        return true;
      });
      if (!notify) return;
      stamp("auth failure: " + error.type + " " + error.subtype + " " + error.message);
      for (const owner of new Set(owners)) await runDm(owner, L.authFailed(error.type + (error.subtype ? "/" + error.subtype : "")), clean);
    };
    const text: NoteText = { replied: L.replied, matched: L.matched, replyHint: L.replyHint, replyStyle: L.replyStyle, styleAgain: L.styleAgain ?? (/\p{Script=Han}/u.test(L.replyStyle ?? "") ? styleAgain.zh : styleAgain.en), quoted: L.quoted, onlyLark: L.onlyLark, stop: L.stop, ended: L.ended, whole: L.whole, late: L.late, again: L.again, wrote: L.wrote, mayBe: L.mayBe, heir: (gone, chat, rows) => heirLine(P.id, gone, chat, rows, /\p{Script=Han}/u.test(L.replyStyle ?? "") && !/\p{Script=Hiragana}/u.test(L.replyStyle ?? "")), others: (rows, id) => othersLine(P.id, rows, id, /\p{Script=Han}/u.test(L.replyStyle ?? "") && !/\p{Script=Hiragana}/u.test(L.replyStyle ?? "")), senderGone: L.senderGone, inherited: L.inherited, picked: L.picked, byHand: L.byHand, sorted: L.sorted, guessed: L.guessed, reaction: L.reaction, ...(L.cut !== undefined ? { cutWithVoice: L.cut } : {}) };
    const oncall = await cli.oncall?.();
    const roster = cli.roster === undefined ? undefined : (need: readonly string[]) => cli.roster!(env, need);
    // Lark says more about who wrote; how to speak of those who come up is told in every app.
    const { spokenOf } = await import("./platforms/index.ts"), called = await spokenOf(P.id, env), zh = /\p{Script=Han}/u.test(L.replyStyle ?? "");
    let lastActive = Date.now();
    let idsAt = Date.now();
    let fullAt = 0;
    let heard = Date.now(), renewed = 0;
    // Rung during a round: another one follows at once. Not after the platform said "too often".
    let rang = false, held = false;
    const changed = watchProgram();
    const ears = once ? undefined : cli.listen?.({ bin, env: clean, log: stamp, ring: () => { rang = true; if (!held) wake?.(); } });
    try {
      while (!stopping) {
        const began = Date.now();
        rang = false;
        let errors: string[] = [];
        const full = began - fullAt >= FULL_MS;
        if (full) { fullAt = began; try { open = settleInflight(env, stamp, P, open); } catch { /* the next full round */ } }
        if (began - idsAt > own.again) { own = knownIds(own.ids, await cli.selfIds(run)); idsAt = began; }
        try {
          const report = await pollOnce({
            env, run, full, platform: P, now: Date.now, log: stamp, selfIds: own.ids, allowWatch: cli.allowWatch, allowReaction: cli.allowReaction, patient: cli.patient, aside: cli.aside, activity: cli.activity?.(env), rest: ears && ((chat, read) => ears.rest(chat, read)), grouped: cli.grouped, roster, ...(oncall !== undefined ? { oncall } : {}), spawner: cli.spawner && ((owner) => cli.spawner!(env, owner)),
            topic: cli.topic && ((m, typed, follower, chat) => cli.topic!(env, m, typed, follower, chat)),
            sort: cli.sort && ((x) => cli.sort!(env, x)),
            text,
            deliver,
            context: (owner) => claudeMemory(owner, env), about: (m, told, w) => cli.about?.(env, m, told, w) ?? called?.(m.content ?? "", told, zh ? "zh" : "en") ?? { lines: [], tells: [] },
            authFailed: async (owners, error) => {
              stamp("auth failure: " + error.type + " " + error.subtype + " " + error.message);
              for (const owner of owners) if (owner !== ONCALL) await runDm(owner, L.authFailed(error.type + (error.subtype ? "/" + error.subtype : "")), clean);
            },
          });
          const extra = cli.round === undefined ? { errors: [], active: false, delivered: 0 }
            : await cli.round({ env, run, full, ids: own.ids, log: stamp, text, deliver, authFailed });
          if (isChatApp(P.id) && (readState(env, P).queue?.length ?? 0) > 0) {
            lastActive = Date.now();
            await queueRound({ env: clean, P, run, zh: detectLang() === "zh", name: P.id, deliver, log: stamp });
          }
          ears?.follow(readState(env, P).watches);
          record.lastPoll = Date.now();
          record.lastError = report.errors[0] ?? extra.errors[0];
          if (report.delivered + (extra.delivered ?? 0) > 0) heard = Date.now();
          errors = [...report.errors, ...extra.errors];
          if (errors.length > 0) stamp("errors: " + errors.join("; "));
          if (report.watches > 0 || extra.active) lastActive = Date.now();
        } catch (error) {
          record.lastError = error instanceof Error ? error.message : String(error);
          stamp("round failed: " + record.lastError);
        }
        writePoller(record, env);
        if (isChatApp(P.id)) await outageRound({ env, P, name: APPS[P.id][detectLang()], failing: record.failing, why: record.lastError, deliver }).catch((e) => stamp("outage: " + String(e)));
        if (once || stopping) break;
        if (Date.now() - lastActive > IDLE_EXIT_MS) { stamp("nothing to watch for 30 min; exiting (shikigami " + P.id + " send/watch starts it again)"); break; }
        keepCurrent(env);
        keepCounted(env);
        ensureKeeper(env);
        // An update replaced the program: the new one takes over between two rounds. If it cannot, this one goes on.
        // Not while the update is still at work: systemd ends everything that a service started along with it.
        if (installedBinary() !== null && startable() && codeStamp() !== record.code && Date.now() - renewed > 10 * 60_000 && !installing(env)) {
          renewed = Date.now();
          stamp("the program was updated; starting the new one");
          const [command, ...args] = selfCommand();
          spawnDetached(command!, [...args, P.id, "start", "--interval", String(interval)], { cwd: homedir(), env: clean, stdio: "ignore" }).unref();
        }
        if (changed() === "gone") {
          const plan = larkAutostartPlan(env);
          if (plan !== null && autostartState(plan) === "on") disableAutostart(plan);
          stamp("the program was uninstalled; exiting");
          break;
        }
        held = limited(errors);
        if (rang && !held) continue;
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, pause(interval === cli.interval && cli.steady !== true ? pace(interval, Date.now() - heard) : interval, Date.now() - began, errors));
          wake = () => { clearTimeout(timer); resolve(); };
        });
        wake = null;
      }
    } finally {
      await ears?.stop();
      try { if (readPoller(env)?.pid === process.pid || JSON.parse(readFileSync(pollerPath(env), "utf8")).pid === process.pid) unlinkSync(pollerPath(env)); } catch { /* gone */ }
      unlock();
      stamp("poller stopped");
    }
  }

  /** `unwatch <id>` */
  function unwatch(id: string | undefined, L: WakeText, env: NodeJS.ProcessEnv): void {
    if (id === undefined || !P.ids.message.test(id)) throw new Error(L.usage);
    console.log(removeWatch(id, env, P) ? L.removed(id) : L.notWatched(id));
  }

  /** Register a message the agent sent (or wants to watch) and make sure the poller runs. */
  async function watch(input: { id: string; chat: string; as: Identity; owner: string; ttlMs: number; chatWide: boolean; once: boolean; thread?: string | null; position?: number | null; match?: Record<string, string>; about?: About; sent?: boolean; said?: Said }, L: WakeText, env: NodeJS.ProcessEnv): Promise<Watch> {
    const w = registerWatch(input, env, Date.now(), P);
    console.error(L.watching(w.id, w.owner, new Date(w.expires).toLocaleString()));
    await reportPoller(L, env);
    return w;
  }

  /** `autostart on|off` */
  async function autostart(arg: string | undefined, L: WakeText, env: NodeJS.ProcessEnv): Promise<void> {
    if (arg !== "on" && arg !== "off") throw new Error(L.usage);
    const plan = larkAutostartPlan(env);
    if (plan === null) throw new Error(L.autostartUnsupported);
    if (arg === "on") {
      console.log(L.autostartOn(enableAutostart(plan)) + backgroundName(detectLang()));
      if (readPoller(env) !== null) await reportPoller(L, env); // hand the running poller to the service manager
    } else console.log(L.autostartOff(disableAutostart(plan)));
  }

  /** Whether a message of a session has to wait for what another one is at in that chat, and who is told when it does not. */
  function turn(o: Omit<Turn, "P" | "to"> & { /** Never waits: the user said so. */ free?: boolean }) {
    const zh = detectLang() === "zh", why = o.flags.get("urgent"), sends = sendsQueued(o.env, P);
    if (why !== undefined && (typeof why !== "string" || why.trim().length < 4)) throw new Error("shikigami " + P.id + ": " + (zh ? "--urgent 后面写清为什么等不了" : "--urgent needs the reason why it cannot wait"));
    let cut: { chat: string; things: Thing[] } | undefined, text = "";
    return {
      sends, waits: false,
      async wait(to: Turn["to"]): Promise<string | undefined> {
        if (sends !== undefined || o.free === true) return undefined;
        const half = await halfSaid({ ...o, P, to });
        if (half === undefined) return undefined;
        if (why !== undefined) { cut = half; text = to.text; return undefined; }
        this.waits = true;
        return enqueue({ ...o, P, to }, half, zh);
      },
      async sent(): Promise<void> { if (cut !== undefined) await tellCut({ zh, name: P.id, deliver: (owner, x) => runDm(owner, x, cleanEnvironment(o.env, P.id)) }, cut, o.owner, String(why).trim(), text); },
    };
  }

  return { turn, resolveOwner, listWatches, watchLine, readPoller, status, stop, reportPoller, ensurePoller, ensureUnderLock, runDm, serve, unwatch, watch, autostart, larkAutostartPlan };
}


/** Flags of the shared command (`shikigami <platform> …` for platforms without their own command layer). */
const NO_TOPICS: Record<ReturnType<typeof detectLang>, string> = {
  en: "not supported here. Topics of a group can be given to sessions only in Lark so far",
  zh: "暂不支持。目前只有飞书群里的话题能分给会话",
  ja: "未対応です。グループのトピックをセッションに任せられるのは、今のところ Lark だけです",
  es: "no se admite. Por ahora solo los temas de un grupo de Lark se pueden dar a sesiones",
};
export const WAKE_SPEC = { value: ["to", "for", "as", "interval", "brief", "need", "note", "urgent"], bool: ["json", "wide", "once", "now", "all"], minPos: 1, maxPos: null } as const;

/** `shikigami <platform> send|reply|watch|unwatch|list|start|serve|status|stop|autostart`, all from a WakeCli. */
export async function wakeCommand(cli: WakeCli, parsed: { positional: string[]; flags: Map<string, string | true> }, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const { L, platform: P } = cli;
  const W = wakeCommands(cli);
  const sub = parsed.positional[0];
  const rest = parsed.positional.slice(1);
  const flag = (name: string) => { const v = parsed.flags.get(name); return typeof v === "string" ? v : undefined; };
  const allowed: Record<string, string[]> = {
    send: ["to", "for", "wide", "once", "now", "need", "urgent"], reply: ["to", "for", "once", "now", "need", "urgent"], watch: ["to", "for", "as", "wide", "once"], unwatch: [], list: ["json"],
    start: ["interval"], serve: ["interval", "once"], status: ["json"], stop: [], autostart: [], ...(cli.whole ? { take: ["all"], handoff: ["to", "brief", "all"], "give-back": [], pass: ["to", "note"] } : {}),
  };
  if (sub === "topic") throw new Error("shikigami " + P.id + ": " + NO_TOPICS[detectLang()]);
  if (sub === undefined || allowed[sub] === undefined || (sub === "reply" && cli.send === undefined) || (sub === "send" && cli.send === undefined)) throw new Error(L.usage);
  for (const key of parsed.flags.keys()) if (!allowed[sub]!.includes(key)) throw new Error(L.usage);
  if (process.platform === "win32" && !isChatApp(P.id) && !["list", "status", "unwatch"].includes(sub)) throw new Error(L.windows);
  switch (sub) {
    case "list": if (rest.length > 1) throw new Error(L.usage); return W.listWatches(parsed.flags.has("json"), L, env, rest[0]);
    case "status": if (rest.length !== 0) throw new Error(L.usage); return W.status(parsed.flags.has("json"), L, env);
    case "autostart": if (rest.length !== 1) throw new Error(L.usage); return W.autostart(rest[0], L, env);
    case "stop": if (rest.length !== 0) throw new Error(L.usage); return W.stop(L, env);
    case "unwatch": {
      if (rest.length !== 1) throw new Error(L.usage);
      // That would end a whole chat without a word to anybody.
      const whole = readState(env, P).watches.find((w) => w.id === rest[0] && w.sole !== undefined && w.expires > Date.now());
      if (whole !== undefined && L.whole !== undefined) { console.log(L.whole(whole.chat)); return; }
      return W.unwatch(rest[0], L, env);
    }
    case "start": case "serve": {
      if (rest.length !== 0) throw new Error(L.usage);
      const interval = parseInterval(flag("interval"), L, cli.interval);
      if (sub === "serve") return W.serve(interval, parsed.flags.has("once"), env);
      const pid = await W.ensurePoller(interval, env);
      if (pid === null) throw new Error(L.pollerFailed(wakePollerLogPath(env, P.id)));
      console.log(L.pollerUp(pid));
      return;
    }
  }
  const bin = cli.binary(env);
  if (bin === null) throw new Error(L.noCli);
  const run = cli.runner(bin, env);
  if (cli.whole !== undefined && ["take", "handoff", "give-back", "pass"].includes(sub)) {
    const to = flag("to"), brief = flag("brief"), note = flag("note"), all = parsed.flags.has("all");
    await cli.whole({ sub, rest, all, ...(to !== undefined ? { to } : {}), ...(brief !== undefined ? { brief } : {}), ...(note !== undefined ? { note } : {}), env, run, deliver: (owner, text, later) => W.runDm(owner, text, env, later) });
    if (sub !== "give-back" && sub !== "pass") await W.reportPoller(L, env);
    return;
  }
  const owner = W.resolveOwner(flag("to"), L, env);
  const ttlMs = parseTtl(flag("for"), L);
  const common = { owner, ttlMs, chatWide: parsed.flags.has("wide"), once: parsed.flags.has("once") };
  if (sub === "watch") {
    const id = rest[0];
    if (rest.length !== 1 || id === undefined) throw new Error(L.usage);
    if (!P.ids.message.test(id)) throw new Error(L.badMessageId(id));
    const as = parseAs(flag("as"), L);
    const found = await (cli.find?.(run, id) ?? P.source(run).lookup(as, [id]));
    if (!found.ok) throw new Error(L.lookupFailed(id, found.error.message || found.error.type));
    const m = found.value.find((x) => x.message_id === id);
    if (m === undefined || typeof m.chat_id !== "string" || !P.ids.chat.test(m.chat_id)) throw new Error(L.lookupFailed(id, "not found"));
    const position = Number(m.message_position), shut = cli.shut?.(m.chat_id, env);
    if (shut !== undefined) { console.error("shikigami " + P.id + ": " + shut); process.exitCode = 4; return; }
    await W.watch({ id, chat: m.chat_id, as, ...common, thread: typeof m.thread_id === "string" && P.ids.thread.test(m.thread_id) ? m.thread_id : null,
      position: m.message_position !== undefined && Number.isFinite(position) ? position : null }, L, env);
    return;
  }
  if (rest.some((a) => a === "--format" || a === "--json" || a === "-q" || a === "--jq" || a.startsWith("--format=") || a.startsWith("--jq="))) throw new Error(L.ownFormat);
  const line = W.turn({ env, run, owner, sub: sub as "send" | "reply", flags: parsed.flags, args: rest, answers: answersIn(rest), free: parsed.flags.has("now") });
  const no = await cli.may?.({ run, kind: sub as "send" | "reply", args: rest, owner, env, now: parsed.flags.has("now"), turn: (to) => line.wait(to), ...(line.sends !== undefined ? { self: () => [line.sends!.owner.toLowerCase()] } : {}), ...(typeof parsed.flags.get("need") === "string" ? { need: parsed.flags.get("need") as string } : {}) });
  if (line.waits) { console.log("shikigami " + P.id + ": " + no); await W.reportPoller(L, env); return; }
  if (no !== undefined) { console.error("shikigami " + P.id + ": " + no); process.exitCode = 4; return; }
  const sent = await cli.send!(run, sub as "send" | "reply", rest, env);
  if (sent === null) {
    if (!rest.includes("--dry-run") && (process.exitCode === undefined || process.exitCode === 0)) process.exitCode = 1;
    return;
  }
  const { direct, ...message } = sent;
  await cli.sent?.(sent, env);
  await W.watch({ ...message, ...common, ...(isChatApp(P.id) ? { sent: true, said: { text: given(rest, "--text", "--markdown", "--content") ?? "", work: workOf(owner), answers: answersIn(rest), peer: given(rest, "--user", "--user-id", "--open-dingtalk-id") } } : {}) }, L, env);
  await line.sent();
}
