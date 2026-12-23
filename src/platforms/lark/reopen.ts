// Open the closed session of a group again, as the same conversation (docs/oncall.md, "When a group's agent is gone").
// The address of a Claude session comes from its conversation, so a resumed one still owns its groups.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { liveAddresses } from "../../wake-cli.ts";
import { larkDir } from "./chat.ts";
import type { Exec } from "./oncall-jump.ts";
import { rexBlockOf, readTabs, type Tab } from "./tabs.ts";

/** How a session was started. Without `args` it cannot be opened again the same way. */
export interface Start { id: string; pid: number; cwd: string; args?: string[] }
/** The Rex session a tab is in; the label survives a restart of Rex, the id does not. */
export interface Place { session: string; label?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Until the new session is on the roster, nobody opens it a second time. */
const LOCK_MS = 2 * 60_000;

export const addressOf = (id: string): string => "claude-" + id.slice(0, 8);

const FLAGS = new Set(["--strict-mcp-config", "--disable-slash-commands", "--dangerously-skip-permissions", "--allow-dangerously-skip-permissions",
  "--ide", "--chrome", "--no-chrome", "--verbose", "--safe-mode", "--restricted", "--brief", "--bare", "--ax-screen-reader", "--exclude-dynamic-system-prompt-sections"]);
const ONE = new Set(["--name", "-n", "--settings", "--append-system-prompt", "--append-system-prompt-file", "--system-prompt", "--system-prompt-file",
  "--permission-mode", "--model", "--fallback-model", "--autocompact", "--effort", "--agent", "--agents", "--setting-sources", "--plugin-dir", "--plugin-url", "--system-prompt-snapshot"]);
const MANY = new Set(["--mcp-config", "--add-dir", "--allowedTools", "--allowed-tools", "--disallowedTools", "--disallowed-tools", "--tools", "--betas"]);

/** The options to start with again: no first prompt and no choice of conversation. Undefined when one is not known here:
 * dropping it could give the session more rights than it had. */
export function keptArgs(args: readonly string[]): string[] | undefined {
  const kept: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!, eq = arg.startsWith("--") ? arg.indexOf("=") : -1, name = eq < 0 ? arg : arg.slice(0, eq);
    const value = args[i + 1] !== undefined && !args[i + 1]!.startsWith("-");
    if (arg === "--") break;
    if (!arg.startsWith("-") || name === "--continue" || name === "-c" || name === "--fork-session") continue;
    if (name === "--resume" || name === "-r" || name === "--session-id") { if (eq < 0 && value) i++; continue; }
    if (eq >= 0 ? ONE.has(name) || MANY.has(name) : FLAGS.has(name)) kept.push(arg);
    else if (ONE.has(name)) { if (args[i + 1] === undefined) return undefined; kept.push(arg, args[++i]!); }
    else if (MANY.has(name)) { kept.push(arg); while (args[i + 1] !== undefined && !args[i + 1]!.startsWith("-")) kept.push(args[++i]!); }
    else return undefined;
  }
  return kept;
}

let sysctl: ((pid: number) => Uint8Array | null) | undefined;
/** A process's arguments one by one. `ps` joins them with spaces, which cannot be taken apart again. */
export async function argvOf(pid: number): Promise<string[] | null> {
  try {
    if (process.platform === "linux") return readFileSync("/proc/" + pid + "/cmdline", "utf8").split("\0").slice(0, -1);
    if (process.platform !== "darwin") return null;
    if (sysctl === undefined) {
      const { dlopen, ptr } = await import("bun:ffi");
      const lib = dlopen("libSystem.B.dylib", { sysctl: { args: ["ptr", "u32", "ptr", "ptr", "ptr", "u64"], returns: "i32" } });
      sysctl = (p) => {
        const mib = new Int32Array([1, 49, p]), size = new BigUint64Array([1_048_576n]), buf = new Uint8Array(1_048_576); // KERN_PROCARGS2
        return lib.symbols.sysctl(ptr(mib), 3, ptr(buf), ptr(size), null, 0) === 0 ? buf.subarray(0, Number(size[0])) : null;
      };
    }
    const raw = sysctl(pid);
    if (raw === null || raw.length < 5) return null;
    const count = new DataView(raw.buffer, raw.byteOffset).getInt32(0, true);
    // The program's path, padding, then the arguments; the environment after them is not looked at.
    let at = raw.indexOf(0, 4);
    while (raw[at] === 0) at++;
    const args: string[] = [], text = new TextDecoder();
    while (args.length < count && at < raw.length) { const end = raw.indexOf(0, at); if (end < 0) break; args.push(text.decode(raw.subarray(at, end))); at = end + 1; }
    return args.length === count ? args : null;
  } catch { return null; }
}

/** The file of a Claude conversation. */
export function transcript(id: string, home = homedir()): string | null {
  if (!UUID.test(id)) return null;
  const root = join(home, ".claude", "projects");
  try {
    for (const dir of readdirSync(root)) { const file = join(root, dir, id + ".jsonl"); if (existsSync(file)) return file; }
  } catch { /* no Claude Code here */ }
  return null;
}

/** Claude finds a conversation only from the directory it began in; the session may have moved since. */
function folder(file: string | null, cwd: string): string | undefined {
  if (file === null) return cwd;
  const slug = basename(dirname(file)), fits = (dir: string) => dir.replace(/[^a-zA-Z0-9]/g, "-") === slug;
  if (fits(cwd)) return cwd;
  const head = new Uint8Array(262_144), fd = openSync(file, "r");
  try { readSync(fd, head, 0, head.length, 0); } finally { closeSync(fd); }
  for (const m of new TextDecoder().decode(head).matchAll(/"cwd":("(?:[^"\\]|\\.)*")/g)) {
    const dir = JSON.parse(m[1]!) as string;
    if (fits(dir)) return dir;
  }
  return undefined;
}

/** What Claude Code says about one of its running sessions; null for anything else. */
export function sessionOf(pid: number, home = homedir()): { id: string; cwd: string } | null {
  try {
    const s = JSON.parse(readFileSync(join(home, ".claude", "sessions", pid + ".json"), "utf8")) as { pid?: number; sessionId?: string; cwd?: string; kind?: string };
    return s.pid === pid && (s.kind ?? "interactive") === "interactive" && UUID.test(s.sessionId ?? "") && typeof s.cwd === "string" ? { id: s.sessionId!, cwd: s.cwd } : null;
  } catch { return null; }
}

/** `known`: what was found last time, so the conversation is not read every minute. */
export async function startOf(pid: number, known?: Start, home = homedir()): Promise<Start | null> {
  const s = sessionOf(pid, home);
  if (s === null) return null;
  const argv = await argvOf(pid), cwd = known?.id === s.id && known.args !== undefined ? known.cwd : folder(transcript(s.id, home), s.cwd);
  const args = argv !== null && basename(argv[0] ?? "") === "claude" && cwd !== undefined ? keptArgs(argv.slice(1)) : undefined;
  return { id: s.id, pid, cwd: cwd ?? s.cwd, ...(args === undefined ? {} : { args }) };
}

export interface ReopenDeps {
  run: Exec;
  /** Live address (lower case) → pid; null when the roster could not be read. */
  live: () => Promise<Map<string, number> | null>;
  blockOf: (pid: number) => string | null;
  sessionOf: (pid: number) => { cwd: string } | null;
  transcript: (id: string) => string | null;
}
export const reopenDeps = (env: NodeJS.ProcessEnv, run: Exec): ReopenDeps => ({
  run, blockOf: rexBlockOf, sessionOf, transcript,
  live: async () => { const pids = new Map<string, number>(); return (await liveAddresses(env, undefined, pids)) === null ? null : pids; },
});

/** Whether the owner's session is closed and can be opened again. */
export const reopenable = (tab: Tab | undefined): boolean => tab?.gone === true && tab.start?.args !== undefined;

/** The Rex pane of the owner's session: the running one, or the same conversation in a new tab. Null when neither is possible. */
export async function reopen(owner: string, tab: Tab | undefined, title: string, env: NodeJS.ProcessEnv, deps: ReopenDeps, now = Date.now()): Promise<string | null> {
  const start = tab?.start;
  const live = await deps.live();
  if (live === null) return null;
  const pid = live.get(owner.toLowerCase()) ?? (start && live.get(addressOf(start.id)));
  if (pid !== undefined) return deps.blockOf(pid);
  if (start?.args === undefined || !UUID.test(start.id) || !existsSync(start.cwd) || deps.transcript(start.id) === null) return null;
  return once(start.id, env, now, (made) => inRex(["claude", ...start.args!, "--resume", start.id], start.cwd, tab!.name ?? title, async (sessions) => {
    const session = await room(tab!, sessions, live, deps);
    return session === undefined ? { label: tab!.place?.label ?? title } : { session };
  }, deps.run, made));
}

/** Two processes in one conversation would damage it: the poller, the on-call tab and `shikigami open` share this lock.
 * `make` says where it opened as soon as it did; whoever comes second gets the same place. */
export async function once(id: string, env: NodeJS.ProcessEnv, now: number, make: (made: (where: string) => void) => Promise<void>): Promise<string | null> {
  const lock = join(larkDir(env), "reopen-" + addressOf(id) + ".lock");
  mkdirSync(larkDir(env), { recursive: true, mode: 0o700 });
  try { if (now - statSync(lock).mtimeMs > LOCK_MS) rmSync(lock, { force: true }); } catch { /* none */ }
  try { writeFileSync(lock, "", { flag: "wx", mode: 0o600 }); } catch {
    try { return readFileSync(lock, "utf8") || null; } catch { return null; }
  }
  let where: string | undefined;
  try { await make((x) => { where = x; writeFileSync(lock, x); }); } catch { /* where it is, if it got that far */ }
  if (where === undefined) rmSync(lock, { force: true });
  return where ?? null;
}

/** Starts a command in a new tab with a name: in a Rex session there is, or in a new one with a label. */
export async function inRex(command: string[], cwd: string, name: string, room: (sessions: { session_id: string; label?: string }[]) => Promise<{ session: string } | { label: string }>, run: Exec, made: (block: string) => void): Promise<void> {
  const listed = await run("rex", "session", "list", "--json");
  if (listed === null) return;
  const target = await room((JSON.parse(listed) as { sessions?: { session_id: string; label?: string }[] }).sessions ?? []);
  const how = ["--json", "--cwd", cwd, "--interactive", "--", ...command];
  const out = await ("label" in target ? run("rex", "new", target.label, ...how) : run("rex", "run", "-s", target.session, "--focus=false", ...how));
  if (out === null) return;
  const got = JSON.parse(out) as { window_id?: string; block_ids?: string[]; initial_windows?: { window_id: string; block_ids?: string[] }[] };
  const window = got.initial_windows?.[0] ?? got, block = window.block_ids?.[0];
  if (block === undefined) return;
  made(block);
  if (window.window_id !== undefined) await run("rex", "window", "rename", window.window_id, "-s", block, "--", name);
}

/** Beside the tabs it was with: the same Rex session, one with its name after a restart, or the one of its project. */
async function room(tab: Tab, sessions: { session_id: string; label?: string }[], live: Map<string, number>, deps: ReopenDeps): Promise<string | undefined> {
  const { place, start } = tab;
  if (place !== undefined && sessions.some((s) => s.session_id === place.session)) return place.session;
  const named = sessions.filter((s) => place?.label !== undefined && s.label === place.label);
  if (named.length === 1) return named[0]!.session_id;
  for (const pid of new Set(live.values())) {
    const block = deps.sessionOf(pid)?.cwd === start!.cwd ? deps.blockOf(pid) : null;
    if (block !== null) return block;
  }
  return undefined;
}

/** For the on-call tab and its questions in Lark. */
export function reopener(env: NodeJS.ProcessEnv, run: Exec) {
  return {
    can: (owner: string): boolean => reopenable(readTabs(env)[owner]),
    open: (owner: string, title: string): Promise<string | null> => reopen(owner, readTabs(env)[owner], title, env, reopenDeps(env, run)),
  };
}
