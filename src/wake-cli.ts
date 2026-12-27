// `shikigami <platform> …`: the message-wake commands every chat platform shares (docs/platforms.md).
// A platform supplies a WakeCli (its ChatPlatform, CLI binary, text and optional extras such as Lark's
// agent party); this file runs send/reply registration, watch, the poller and its login service.
import { spawn, spawnSync } from "node:child_process";
import { openSync, readFileSync, statSync, writeFileSync, renameSync, unlinkSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { spawnDetached } from "./detach.ts";
import { selfCommand } from "./idle.ts";
import {
  DEFAULT_INTERVAL_S, DEFAULT_TTL_MS, dmWake, matchText, noteWake, platformDir, pollOnce, pollerLogPath as wakePollerLogPath, pollerPath as wakePollerPath,
  readState, registerWatch, removeWatch, settleInflight, updateState, isAuthError, type About, type Delivered, type NoteText, type Watch,
} from "./wake.ts";
import { goHome } from "./place.ts";
import { acquireLock } from "./store.ts";
import { ADDRESS_KEYS, who } from "./live.ts";
import { autostartPlan, autostartState, disableAutostart, enableAutostart, type AutostartPlan, type AutostartService } from "./lan-autostart.ts";
import { pollerService, type PollerService } from "./poller-service.ts";
import { claudeContext, claudeMemory } from "./claude-context.ts";
import { styleAgain } from "./reply-style.ts";
import type { Activity, ChatError, ChatPlatform, CliRun, Identity, Message } from "./platforms/types.ts";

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
const SESSION_KEYS = ["CODEX_THREAD_ID", "CODEX_SESSION_ID", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_MESSAGING_SOCKET",
  "CLAUDECODE", "OCS_PI_SESSION_ID", "PI_SESSION_ID", "OCS_OPENCODE_SESSION_ID", "OPENCODE_SESSION_ID", "GROK_SESSION_ID",
  "HERMES_SESSION_ID", "HERMES_SESSION_SOURCE", "HERMES_UI_SESSION_ID",
  "ANTIGRAVITY_AGENT", "ANTIGRAVITY_CONVERSATION_ID", "ANTIGRAVITY_TRAJECTORY_ID", "ANTIGRAVITY_SOURCE_METADATA",
  "ANTIGRAVITY_LS_ADDRESS", "ANTIGRAVITY_CSRF_TOKEN", "CURSOR_AGENT", "CURSOR_CONVERSATION_ID", "CURSOR_REQUEST_ID"];

/** PATH with the usual install places: login items start with /usr/bin:/bin and no interactive shell setup. */
export function toolPath(env: NodeJS.ProcessEnv, ...first: string[]): NodeJS.ProcessEnv {
  const dirs = [...(env.PATH ?? "").split(delimiter), ...first, dirname(process.execPath), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  return { ...env, PATH: [...new Set(dirs.filter((d) => d !== ""))].join(delimiter) };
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
  usage: string;
  windows: string;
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
  autostartOn: (where: string) => string;
  autostartOff: (removed: boolean) => string;
  autostartUnsupported: string;
  statusAutostart: (state: "on" | "stale" | "off", needed: boolean) => string;
  statusWhoFailed: string;
  statusContext: (owner: string, tokens: number, big: boolean, start?: number | null) => string;
  statusOwnerGone: (owner: string, gone: boolean, held: { count: number; since: string } | null) => string;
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
  deliver: (owner: string, text: string, later?: boolean) => Promise<Delivered>;
  /** Tell these owners, at most once an hour across the platform, that the CLI login needs fixing. */
  authFailed: (owners: Iterable<string>, error: ChatError) => Promise<void>;
}

/** What a platform adds to the shared wake commands. */
export interface WakeCli {
  platform: ChatPlatform;
  allowWatch?: import("./wake.ts").PollDeps["allowWatch"];
  patient?: import("./wake.ts").PollDeps["patient"];
  aside?: import("./wake.ts").PollDeps["aside"];
  /** Text in the user's language. */
  L: WakeText;
  /** The platform's CLI, or null when it is not installed. */
  binary(env: NodeJS.ProcessEnv): string | null;
  runner(bin: string, env: NodeJS.ProcessEnv): CliRun;
  /** Seconds between rounds unless --interval says otherwise. */
  interval?: number;
  /** Keep to `interval` instead of polling faster while people are talking and slower once it is quiet. */
  steady?: boolean;
  /** Avoid logging receipts that may echo private message content. */
  privateReceipts?: boolean;
  /** Our own sender ids: messages from them are never routed to a watch. */
  selfIds(run: CliRun): Promise<Partial<Record<Identity, string | string[]>>>;
  /** Knows which quiet chats have nothing new; undefined when reading them one by one costs less. */
  activity?(env: NodeJS.ProcessEnv): Activity | undefined;
  /** Extra work in every poller round; `active` keeps an otherwise idle poller alive. */
  round?(c: RoundContext): Promise<{ errors: string[]; active: boolean; delivered?: number }>;
  /**
   * `send` / `reply`: run the platform CLI with the caller's flags (printing its output) and say what was sent,
   * or null when it failed (already reported). Needed by wakeCommand; Lark has its own command layer.
   */
  send?(run: CliRun, kind: "send" | "reply", args: string[], env: NodeJS.ProcessEnv): Promise<Sent | null>;
  /** More for `status`: wake targets, JSON fields and lines (Lark's party members). */
  status?(env: NodeJS.ProcessEnv): { owners: string[]; json: Record<string, unknown>; lines: string[]; needsAutostart: boolean };
}

/** A message the platform CLI just sent. position null = the poller looks it up. */
export interface Sent { id: string; chat: string; as: Identity; position: number | null; thread: string | null; match?: Record<string, string>; about?: About }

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
    description: "Shikigami " + (id === "lark" ? "Lark" : id === "dingtalk" ? "DingTalk" : id === "wechat" ? "WeChat" : id === "slack" ? "Slack" : id === "telegram" ? "Telegram" : id === "x" ? "X" : id) + " poller",
    windows: null,
    log: wakePollerLogPath(env, id),
    restartOnFailure: true,
  };
  return autostartPlan(platform, selfCommand(), env, home, service);
}

/** Runs `ocs who --json`; null when it failed. */
export function askOcs(env: NodeJS.ProcessEnv): Promise<string | null> {
  return new Promise((resolve) => {
    let out = "";
    const child = spawn("ocs", ["who", "--json"], { env: cleanEnvironment(env, "ocs"), stdio: ["ignore", "pipe", "ignore"] });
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

const LIMITED = /rate.?limit|frequency|too many requests|99991400|\b429\b/i;
/** Milliseconds until the next round: the interval counts from the start of the last one, and a platform that says "too often" gets a minute. */
export function pause(interval: number, took: number, errors: readonly string[]): number {
  if (errors.some((e) => LIMITED.test(e))) return Math.max(60, interval) * 1000;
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
export function inOrder<T>(deliver: (owner: string, text: string, later?: boolean) => Promise<T>): (owner: string, text: string, later?: boolean) => Promise<T> {
  const last = new Map<string, Promise<unknown>>();
  return (owner, text, later) => {
    const next = (last.get(owner) ?? Promise.resolve()).then(() => deliver(owner, text, later));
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
  return waits ??= (spawnSync("ocs", ["dm", "--help"], { env, encoding: "utf8", timeout: 10_000 }).stdout ?? "").includes("--as-result");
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
  let id: unknown;
  try { id = JSON.parse(who.stdout).id; } catch { /* no verified owner */ }
  if (who.status !== 0 || typeof id !== "string" || !OWNER_RE.test(id) || id.toLowerCase() === P.id) throw new Error(L.noOwner);
  return id;
}


function listWatches(json: boolean, L: WakeText, env: NodeJS.ProcessEnv): void {
  const watches = readState(env, P).watches.filter((w) => w.expires > Date.now());
  if (json) { console.log(JSON.stringify(watches)); return; }
  if (watches.length === 0) { console.log(L.none); return; }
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
    process.kill(record.pid, 0);
    return record;
  } catch {
    return null;
  }
}

function writePoller(record: PollerRecord, env: NodeJS.ProcessEnv): void {
  const tmp = pollerPath(env) + "." + process.pid + ".tmp";
  writeFileSync(tmp, JSON.stringify(record), { mode: 0o600 });
  renameSync(tmp, pollerPath(env));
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
    const missing = owners.filter((o) => running !== null && !o.includes("@") && !["agy", "cursor"].includes(o.toLowerCase()) && !running.has(o.toLowerCase()));
    const parked = state.parked ?? {};
    // How much each live Claude wake target re-reads on every wake (read-only; nothing when unknown).
    const contexts: Record<string, number> = {};
    const contextStarts: Record<string, number | null> = {};
    for (const owner of owners) {
      const id = running?.get(owner.toLowerCase()) ?? "";
      const m = /^claude-([0-9a-f]{8})$/.exec(id);
      const context = m === null ? null : claudeContext(m[1]!, env);
      if (context !== null) { contexts[owner] = context.now; contextStarts[owner] = context.start; }
    }
    if (json) {
      console.log(JSON.stringify({ poller, watches: live.length, autostart, ...extra.json,
        notRunning: running === null ? null : missing, parked, contexts, contextStarts }));
      return;
    }
    console.log(poller === null ? L.pollerOff : L.pollerUp(poller.pid) + (poller.lastError ? " — " + poller.lastError : ""));
    if (autostart !== null && (autostart !== "off" || extra.needsAutostart)) console.log(L.statusAutostart(autostart, extra.needsAutostart));
    // The login item exists but the manager has it unloaded: it will not start the poller, not even at login (#134).
    if (autostart === "on" && plan !== null && typeof process.getuid === "function" && pollerService(plan, process.platform, process.getuid())?.loaded?.() === false) console.log(L.statusNotLoaded);
    console.log(live.length === 0 ? L.none : "shikigami " + P.id + ": " + live.length + " watched message(s)");
    for (const w of live) console.log(watchLine(w));
    for (const line of extra.lines) console.log(line);
    if (running === null && owners.length > 0) console.log(L.statusWhoFailed);
    for (const [owner, tokens] of Object.entries(contexts)) {
      const start = contextStarts[owner] ?? null;
      // Unknown start (a transcript cut off at the head): fall back to the size itself.
      console.log(L.statusContext(owner, tokens, tokens - (start ?? 0) >= CONTEXT_WARN_TOKENS, start));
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
function runDm(owner: string, text: string, env: NodeJS.ProcessEnv, later = false): Promise<Delivered> {
  const command = "ocs", args: string[] = [], level = later && canHoldBack(env) ? ["--as-result"] : [];
  return new Promise((resolve) => {
    let done = false;
    const child = spawn(command!, [...args, "dm", "--json", "--as", P.id, ...level, "--", owner, text], { env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (c: Buffer) => { out += c.toString("utf8"); });
    child.stderr.on("data", (c: Buffer) => { out += c.toString("utf8"); });
    const timer = setTimeout(() => { if (!done) { done = true; resolve("timeout"); } }, 90_000);
    child.on("error", () => { if (!done) { done = true; clearTimeout(timer); resolve(null); } });
    child.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!cli.privateReceipts && out.trim() !== "") stamp("dm " + owner + ": " + out.trim().split("\n").join(" | ").slice(0, 400));
      const wake = dmWake(out);
      try { noteWake(env, owner, wake, Date.now(), P); } catch { /* status only */ }
      if (wake === "parked") stamp("dm " + owner + ": no live session; the message is parked, not seen (shikigami " + P.id + " status)");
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
    try {
      unlock = acquireLock(pollerPath(env) + ".lock", { ...env, OCS_LOCK_TIMEOUT_MS: "300" });
    } catch {
      throw new Error(L.pollerBusy(readPoller(env)?.pid ?? 0));
    }
    if (!once) goHome();
    const clean = larkEnvironment(env);
    const record: PollerRecord = { pid: process.pid, interval, started: Date.now(), code: codeStamp() };
    const call = cli.runner(bin, clean);
    const run: CliRun = async (args) => {
      const r = await call(args);
      if (r.code === 0) delete record.failing; else record.failing ??= Date.now();
      return r;
    };
    writePoller(record, env);
    let stopping = false;
    let wake: (() => void) | null = null;
    const onSignal = () => { stopping = true; wake?.(); };
    process.on("SIGTERM", onSignal);
    process.on("SIGINT", onSignal);
    stamp("poller started (pid " + process.pid + ", every " + interval + "s)");
    settleInflight(env, stamp, P);
    let own = knownIds({}, await cli.selfIds(run));
    const deliver = inOrder((owner, text, later) => runDm(owner, text, clean, later));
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
    let lastActive = Date.now();
    let idsAt = Date.now();
    let fullAt = 0;
    let heard = Date.now();
    try {
      while (!stopping) {
        const began = Date.now();
        let errors: string[] = [];
        const full = began - fullAt >= FULL_MS;
        if (full) fullAt = began;
        if (began - idsAt > own.again) { own = knownIds(own.ids, await cli.selfIds(run)); idsAt = began; }
        try {
          const report = await pollOnce({
            env, run, full, platform: P, now: Date.now, log: stamp, selfIds: own.ids, allowWatch: cli.allowWatch, patient: cli.patient, aside: cli.aside, activity: cli.activity?.(env),
            text: { replied: L.replied, matched: L.matched, replyHint: L.replyHint, replyStyle: L.replyStyle, styleAgain: L.styleAgain ?? (/\p{Script=Han}/u.test(L.replyStyle ?? "") ? styleAgain.zh : styleAgain.en), quoted: L.quoted, onlyLark: L.onlyLark, stop: L.stop, ended: L.ended, whole: L.whole, late: L.late },
            deliver,
            context: (owner) => claudeMemory(owner, env),
            authFailed: async (owners, error) => {
              stamp("auth failure: " + error.type + " " + error.subtype + " " + error.message);
              for (const owner of owners) await runDm(owner, L.authFailed(error.type + (error.subtype ? "/" + error.subtype : "")), clean);
            },
          });
          const extra = cli.round === undefined ? { errors: [], active: false, delivered: 0 }
            : await cli.round({ env, run, full, ids: own.ids, log: stamp, deliver, authFailed });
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
        if (once || stopping) break;
        if (Date.now() - lastActive > IDLE_EXIT_MS) { stamp("nothing to watch for 30 min; exiting (shikigami " + P.id + " send/watch starts it again)"); break; }
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, pause(interval === cli.interval && cli.steady !== true ? pace(interval, Date.now() - heard) : interval, Date.now() - began, errors));
          wake = () => { clearTimeout(timer); resolve(); };
        });
        wake = null;
      }
    } finally {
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
  async function watch(input: { id: string; chat: string; as: Identity; owner: string; ttlMs: number; chatWide: boolean; once: boolean; thread?: string | null; position?: number | null; match?: Record<string, string>; about?: About }, L: WakeText, env: NodeJS.ProcessEnv): Promise<Watch> {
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
      console.log(L.autostartOn(enableAutostart(plan)));
      if (readPoller(env) !== null) await reportPoller(L, env); // hand the running poller to the service manager
    } else console.log(L.autostartOff(disableAutostart(plan)));
  }

  return { resolveOwner, listWatches, watchLine, readPoller, status, stop, reportPoller, ensurePoller, ensureUnderLock, runDm, serve, unwatch, watch, autostart, larkAutostartPlan };
}


/** Flags of the shared command (`shikigami <platform> …` for platforms without their own command layer). */
export const WAKE_SPEC = { value: ["to", "for", "as", "interval"], bool: ["json", "wide", "once"], minPos: 1, maxPos: null } as const;

/** `shikigami <platform> send|reply|watch|unwatch|list|start|serve|status|stop|autostart`, all from a WakeCli. */
export async function wakeCommand(cli: WakeCli, parsed: { positional: string[]; flags: Map<string, string | true> }, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const { L, platform: P } = cli;
  const W = wakeCommands(cli);
  const sub = parsed.positional[0];
  const rest = parsed.positional.slice(1);
  const flag = (name: string) => { const v = parsed.flags.get(name); return typeof v === "string" ? v : undefined; };
  const allowed: Record<string, string[]> = {
    send: ["to", "for", "wide", "once"], reply: ["to", "for", "once"], watch: ["to", "for", "as", "wide", "once"], unwatch: [], list: ["json"],
    start: ["interval"], serve: ["interval", "once"], status: ["json"], stop: [], autostart: [],
  };
  if (sub === undefined || allowed[sub] === undefined || (sub === "reply" && cli.send === undefined) || (sub === "send" && cli.send === undefined)) throw new Error(L.usage);
  for (const key of parsed.flags.keys()) if (!allowed[sub]!.includes(key)) throw new Error(L.usage);
  if (process.platform === "win32" && !["list", "status", "unwatch"].includes(sub)) throw new Error(L.windows);
  switch (sub) {
    case "list": if (rest.length !== 0) throw new Error(L.usage); return W.listWatches(parsed.flags.has("json"), L, env);
    case "status": if (rest.length !== 0) throw new Error(L.usage); return W.status(parsed.flags.has("json"), L, env);
    case "autostart": if (rest.length !== 1) throw new Error(L.usage); return W.autostart(rest[0], L, env);
    case "stop": if (rest.length !== 0) throw new Error(L.usage); return W.stop(L, env);
    case "unwatch": if (rest.length !== 1) throw new Error(L.usage); return W.unwatch(rest[0], L, env);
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
  const owner = W.resolveOwner(flag("to"), L, env);
  const ttlMs = parseTtl(flag("for"), L);
  const common = { owner, ttlMs, chatWide: parsed.flags.has("wide"), once: parsed.flags.has("once") };
  if (sub === "watch") {
    const id = rest[0];
    if (rest.length !== 1 || id === undefined) throw new Error(L.usage);
    if (!P.ids.message.test(id)) throw new Error(L.badMessageId(id));
    const as = parseAs(flag("as"), L);
    const found = await P.source(run).lookup(as, [id]);
    if (!found.ok) throw new Error(L.lookupFailed(id, found.error.message || found.error.type));
    const m = found.value.find((x) => x.message_id === id);
    if (m === undefined || typeof m.chat_id !== "string" || !P.ids.chat.test(m.chat_id)) throw new Error(L.lookupFailed(id, "not found"));
    const position = Number(m.message_position);
    await W.watch({ id, chat: m.chat_id, as, ...common, thread: typeof m.thread_id === "string" && P.ids.thread.test(m.thread_id) ? m.thread_id : null,
      position: m.message_position !== undefined && Number.isFinite(position) ? position : null }, L, env);
    return;
  }
  if (rest.some((a) => a === "--format" || a === "--json" || a === "-q" || a === "--jq" || a.startsWith("--format=") || a.startsWith("--jq="))) throw new Error(L.ownFormat);
  const sent = await cli.send!(run, sub as "send" | "reply", rest, env);
  if (sent === null) {
    if (!rest.includes("--dry-run") && (process.exitCode === undefined || process.exitCode === 0)) process.exitCode = 1;
    return;
  }
  await W.watch({ ...sent, ...common }, L, env);
}
