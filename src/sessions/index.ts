// Go back to a session on this Mac: to its tab when it runs, else as the same conversation in a new tab of its
// project. `shikigami sessions`, `shikigami open` and the Mac app use it (docs/sessions.md). How a tab in Rex is found
// and a session opened again is shared with on-call.
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { setPriority } from "node:os";
import { basename, dirname, join } from "node:path";
import type { Locale } from "../i18n.ts";
import { selfCommand } from "../idle.ts";
import { spawnDetached } from "../detach.ts";
import { exec, jump, type Exec } from "../platforms/lark/oncall-jump.ts";
import { inRex, once, startOf, type Start } from "../platforms/lark/reopen.ts";
import { MARK, readTabs, rexPath, UNNAMED } from "../platforms/lark/tabs.ts";
import { sessionAddress } from "./address.ts";
import { asksFirst, History, projectOf, roots, type Agent, type Past, type Roots } from "./history.ts";
import { enter, forgetPut, listening, type Put } from "./put-state.ts";
import { readState } from "../wake.ts";
import { readSpawned } from "../wake-cli.ts";
import { orcaCli, orcaPane, showInOrca } from "./orca.ts";
import { herdrOf, herdrWindow, showInHerdr, type Herdr } from "./herdr.ts";
import { runIn, showByTty, TERMINALS } from "./terminals.ts";
import { hostOf, openTab, processes, script as resume, type Proc } from "./windows.ts";
import { OPEN_COMMAND } from "../run-windows.ts";

/** A session that runs, and what it runs in. */
export interface Running { id: string; agent: Agent; pid: number; ppid: number; cwd: string; busy: boolean; /** It stands at a question or a permission prompt. */ waits: boolean; /** Its turn is over, and a command of it goes on. */ background: boolean; tty: string; block?: string; tmux?: { socket: string; pane: string }; /** The pane of Orca. */ orca?: string; herdr?: Herdr; host: string; /** Put away: its tab waits for a message, or for Return. */ put?: Put }
export type Where = { how: "shown" } | /** A new one, for a covered chat. */ { how: "started" } | { how: "resumed"; plain?: true } | { how: "elsewhere"; app: string; tty: string };
/** For another Mac, which shows it in its own Rex: the pane, and nothing on the screen of this one changed. */
export type There = { how: "there"; block: string } | { how: "elsewhere"; app: string; tty: string };
/** `gone`: no such session. `moved`: its directory is gone. `args`: started with an option not known here.
 * `unsure`: cannot tell whether it runs. `blocked`: Rex does not let itself be controlled. */
export class Trouble extends Error { constructor(public code: "gone" | "moved" | "args" | "unsure" | "blocked" | "failed", message = "", public at?: Spot) { super(message); } }

/** Where the user finds a tab of Rex by themselves: in which window, and which one from the left. A name that says nothing is left out. */
export interface Spot { window: string; tab: number; name: string }
export async function spotOf(block: string, run: Exec): Promise<Spot | undefined> {
  try {
    const got = JSON.parse(await run("rex", "window", "list", "-s", block, "--json") ?? "") as { label?: string; windows?: Listed[] };
    const at = got.windows?.findIndex((w) => blocksOf(w).includes(block)) ?? -1;
    return at < 0 ? undefined : { window: (got.label ?? "").trim(), tab: at + 1, name: nameOf(got.windows![at]!) };
  } catch { return undefined; }
}
interface Listed { label?: string; layers?: { blocks?: { block_id: string }[] }[] }
const blocksOf = (w: Listed) => w.layers?.flatMap((l) => l.blocks ?? []).map((b) => b.block_id) ?? [];
const nameOf = (w: Listed) => { const name = (w.label ?? "").replace(MARK, "").trim(); return UNNAMED.test(name) ? "" : name; };

/** Output, whatever the exit code; null when it did not run. */
export type Look = (...command: string[]) => string | null;
export interface Deps {
  env: NodeJS.ProcessEnv; roots: Roots; run: Exec; look: Look; now: () => number;
  start: (pid: number) => Promise<Start | null>;
  kill: (pid: number) => void; sleep: (ms: number) => Promise<void>;
  has: (program: "rex" | "tmux") => boolean; mac: boolean;
  /** Orca's command line, where it is installed. */
  orca?: () => string | undefined;
  /** On Windows, which has neither ps nor lsof. */
  windows?: { processes: () => Proc[] | null; alive: (pid: number) => boolean; tab: (file: string, text: string) => string | null; /** This program, as it is started. */ self: string[] };
}

export const systemDeps = (env: NodeJS.ProcessEnv = process.env): Deps => ({
  env, roots: roots(env), now: Date.now, start: (pid) => startOf(pid), kill: (pid) => process.kill(pid, "SIGTERM"), sleep: Bun.sleep, mac: process.platform === "darwin",
  run: exec,
  orca: orcaCli,
  look: (...command) => { try { const p = Bun.spawnSync(command, { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 10_000, maxBuffer: 64 << 20 }); return p.signalCode ? null : p.stdout.toString(); } catch { return null; } },
  has: (program) => (program === "rex" ? rexPath(env) : Bun.which(program, { PATH: env.PATH ?? "" })) !== null,
  ...(process.platform === "win32" ? { windows: { processes, tab: openTab, self: selfCommand(), alive: (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } } } } : {}),
});

type Found = { id: string; agent: Agent; pid: number; cwd: string; busy: boolean; waits?: boolean; background?: boolean; app?: string };
/** Asking Windows takes a second, and the app asks often: as long as the same sessions run, the answer stays the same. */
let asked: { by: string; all: Proc[] } | undefined;
function onWindows(found: Found[], win: NonNullable<Deps["windows"]>): Running[] {
  const live = found.filter((f) => win.alive(f.pid)), by = live.map((f) => f.pid + f.id).sort().join();
  if (live.length === 0) return [];
  if (asked?.by !== by) { const all = win.processes(); if (all === null) throw new Trouble("unsure"); asked = { by, all }; }
  const all = asked.all;
  return live.flatMap((f) => {
    const p = all.find((x) => x.pid === f.pid);
    // The note of one that crashed; its number may belong to another program by now.
    if (p === undefined || !(p.name + " " + p.line).toLowerCase().includes(f.agent)) return [];
    return [{ id: f.id, agent: f.agent, pid: f.pid, ppid: p.ppid, cwd: f.cwd, busy: f.busy, waits: f.waits === true, background: f.background === true, tty: "", host: f.app ?? hostOf(f.pid, all) }];
  });
}

const HOUR = 3_600_000;
const APPS: Record<string, string> = { Apple_Terminal: "Terminal", "iTerm.app": "iTerm", vscode: "VS Code", ghostty: "Ghostty", WarpTerminal: "Warp", rex: "Rex" };

/** The terminal that a process runs in, by its environment. It comes after the arguments, and those can hold anything. */
function terminalOf(command: string, ps: string, app?: string): Pick<Running, "tty" | "block" | "tmux" | "orca" | "herdr" | "host"> {
  const env = (name: string) => [...command.matchAll(new RegExp("(?:^|\\s)" + name + "=(\\S*)", "g"))].at(-1)?.[1];
  const none = ps.startsWith("?"), tmux = env("TMUX"), pane = env("TMUX_PANE"), block = env("REX_BLOCK"), term = env("__CFBundleIdentifier") === "com.cmuxterm.app" ? "cmux" : env("TERM_PROGRAM"); // cmux says it is Ghostty
  const inTmux = tmux && pane ? { socket: tmux.split(",")[0]!, pane } : undefined;
  const herdr = !inTmux && app === undefined && !none ? herdrOf(env) : undefined;
  // What Orca passes on also reaches a terminal of another app that was opened from there.
  const orca = term === "Orca" && !tmux && block === undefined && app === undefined && !none ? orcaPane(env("ORCA_PANE_KEY")) : undefined;
  return {
    tty: none ? "" : ps,
    // Rex's mark is passed on to a server of tmux or herdr that was started in it.
    ...(inTmux ? { tmux: inTmux } : herdr ? { herdr } : block !== undefined && /^block:[0-9a-f-]{36}$/.test(block) && app === undefined && !none ? { block } : {}),
    ...(orca ? { orca } : {}),
    host: app ?? (inTmux ? "tmux" : none ? "" : (term && (APPS[term] ?? term)) || ""),
  };
}

/** Every session that runs now. Throws `unsure` when that cannot be told: opening one twice would damage it. */
export function running(deps: Deps): Running[] {
  const found: Found[] = [];
  let names: string[] = [];
  try { names = readdirSync(join(deps.roots.claude, "sessions")); } catch { /* never used, or older than this list */ }
  for (const f of names) {
    if (!/^\d+\.json$/.test(f)) continue;
    try {
      const s = JSON.parse(readFileSync(join(deps.roots.claude, "sessions", f), "utf8"));
      if (s.pid === parseInt(f) && typeof s.sessionId === "string") found.push({ id: s.sessionId, agent: "claude", pid: s.pid, cwd: s.cwd ?? "", busy: s.status !== "idle", waits: s.status === "waiting", background: s.status === "shell", ...(s.entrypoint === "claude-desktop" ? { app: "Claude" } : {}) });
    } catch { /* ended just now */ }
  }
  // Which conversations Codex has open is not known there: Sessions.live() asks before one is opened.
  if (deps.windows) return onWindows(found, deps.windows);
  if (existsSync(join(deps.roots.codex, "sessions"))) {
    // Codex holds the transcript open while the conversation is.
    const out = deps.look("/usr/sbin/lsof", "-nP", "-c", "codex", "-Fpn");
    if (out === null) throw new Trouble("unsure");
    let pid = 0;
    const seen = new Set<string>();
    for (const l of out.split("\n")) {
      if (l[0] === "p") pid = Number(l.slice(1));
      const id = l[0] === "n" ? /(?:thread-writer-locks\/|rollout-[\dT-]*?-)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(?:lock|jsonl)$/.exec(l)?.[1] : undefined;
      // Whether it works at the moment is not known.
      if (id && !seen.has(id)) { seen.add(id); found.push({ id, agent: "codex", pid, cwd: "", busy: false }); }
    }
  }
  const puts = new Map(listening(deps.env).filter((p) => p.holder > 0 && !found.some((f) => f.id === p.id)).map((p) => [p.holder, p]));
  for (const p of puts.values()) found.push({ id: p.id, agent: "claude", pid: p.holder, cwd: p.dir, busy: false });
  if (found.length === 0) return [];
  const ps = deps.look("/bin/ps", "eww", "-o", "pid=,ppid=,tty=,command=", "-p", [...new Set(found.map((f) => f.pid))].join(","));
  if (ps === null) throw new Trouble("unsure");
  const by = new Map(ps.split("\n").map((l) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(l)).filter((m) => m !== null).map((m) => [Number(m[1]), m]));
  return found.flatMap((f): Running[] => {
    const m = by.get(f.pid);
    const put = puts.get(f.pid);
    // The note of one that crashed; its number may belong to another program by now.
    if (m === undefined || !m[4]!.toLowerCase().includes(put ? put.id : f.agent)) return [];
    if (put?.id === f.id) return [{ id: f.id, agent: f.agent, pid: f.pid, cwd: f.cwd, busy: false, waits: false, background: false, ppid: Number(m[2]), tty: m[3]!, block: put.block, host: "", put }];
    const at = terminalOf(m[4]!, m[3]!, f.app);
    return [{ id: f.id, agent: f.agent, pid: f.pid, cwd: f.cwd, busy: f.busy, waits: f.waits === true, background: f.background === true, ppid: Number(m[2]), ...at,
      host: at.host || (m[3]!.startsWith("?") && f.agent === "codex" ? "Codex" : "") }];
  });
}

const quote = (s: string) => (/^[\w./=-]+$/.test(s) ? s : "'" + s.replaceAll("'", "'\\''") + "'");
const commandOf = (p: Past, args: string[] = []) => (p.agent === "claude" ? ["claude", ...args, "--resume", p.id] : ["codex", ...args, "resume", p.id]);
export const typed = (p: Past, args?: string[]) => "cd " + quote(p.dir) + " && " + commandOf(p, args).map(quote).join(" ");

/** The group a session follows, by its OCS address. */
export function follows(env: NodeJS.ProcessEnv): Map<string, string> {
  try { return new Map(((readState(env) as { party?: { members?: { chat: string; owner: string; title?: string }[] } }).party?.members ?? []).map((m) => [m.owner.toLowerCase(), m.title || m.chat])); } catch { return new Map(); }
}
const addressOf = (p: { id: string; agent: Agent }) => sessionAddress(p.agent, p.id);

/** So long the session that opened another one has to answer it before the user is told. */
const SPAWNER_FIRST_MS = 10 * 60_000;

export interface Shown extends Past { state: "working" | "idle" | "closed"; /** Nothing goes on until the user answers in its tab. An app that does not know this shows it as working. */ waits: boolean; /** Claude Code's own check stopped it: what it says it wants to do. */ denied?: string; /** What it said it needs from the user. */ asks?: string; background: boolean; /** Put away until a message comes. */ listening: boolean; app: string; chat: string; project: string; missing: boolean }

export class Sessions {
  readonly history: History;
  private seen = new Map<string, number>();
  private looked = -Infinity;
  private began = -Infinity;
  private within = new Map<string, number>();
  private named = { at: 0, done: Promise.resolve() };
  constructor(private deps: Deps = systemDeps()) { this.history = new History(deps.roots); }

  private get lock(): string { return this.deps.roots.db + ".reading"; }
  /** Whether a process is reading the transcripts now. */
  reading(): boolean {
    try { if (Date.now() - statSync(this.lock).mtimeMs > HOUR) return false; process.kill(Number(readFileSync(this.lock, "utf8")), 0); return true; } catch (error) { return (error as { code?: string }).code === "EPERM"; }
  }
  /** Brings the list up to date. A lot of reading is left to a process of its own. */
  refresh(): void {
    // While somebody types, every letter asks: a look at all transcripts is good for a moment.
    const now = this.deps.now(), since = now - this.looked;
    if ((since >= 0 && since < 1_000) || this.reading()) return;
    const stale = this.history.stale();
    this.looked = this.deps.now();
    if (this.history.unseen(stale) <= 50 && this.history.pending(stale) < 64 << 20) return this.history.read(undefined, stale);
    // It takes a moment until that process says that it reads.
    if (now - this.began >= 0 && now - this.began < 10_000) return;
    this.began = now;
    const [command, ...args] = selfCommand();
    spawnDetached(command!, [...args, "sessions", "--index"], { stdio: "ignore", env: this.deps.env }).unref();
  }
  /** Reads everything there is, one process at a time. */
  readAll(): void {
    if (this.reading()) return;
    // Of two that start together one goes on.
    rmSync(this.lock, { force: true });
    try { writeFileSync(this.lock, String(process.pid), { mode: 0o600, flag: "wx" }); } catch (error) { if ((error as { code?: string }).code === "EEXIST") return; throw error; }
    try { const stale = this.history.stale(); this.history.glance("", stale); this.history.read(undefined, stale); } finally { rmSync(this.lock, { force: true }); }
  }

  /** What Rex calls the tabs of the sessions that run. The name of a tab with several of them says nothing about one. */
  private names(live: Running[]): Promise<void> {
    if (this.deps.now() - this.named.at >= 20_000) this.named = { at: this.deps.now(), done: this.name(live).catch(() => {}) };
    return this.named.done;
  }
  private async name(live: Running[]): Promise<void> {
    const of = new Map(live.filter((l) => l.block).map((l) => [l.block!, l.id]));
    if (of.size === 0) return;
    const listed = await this.deps.run("rex", "session", "list", "--json");
    if (!listed) return;
    await Promise.all((JSON.parse(listed) as { sessions?: { session_id: string }[] }).sessions?.map(async (s) => {
      const out = await this.deps.run("rex", "window", "list", "-s", s.session_id, "--json");
      if (!out) return;
      for (const w of (JSON.parse(out) as { windows?: Listed[] }).windows ?? []) {
        const here = blocksOf(w).map((b) => of.get(b)).filter((x) => x !== undefined), id = here.length === 1 ? here[0] : undefined, name = nameOf(w);
        if (id && name) this.history.tab(id, name);
      }
    }) ?? []);
  }

  /** Notes in which terminal they run: closed ones open there again, and new ones where the last of them ran. */
  private noteTerminals(live: Running[]): void {
    for (const l of live) if (TERMINALS.includes(l.host) && !l.block && this.within.get(l.id) !== l.pid) { this.within.set(l.id, l.pid); this.history.ran(l.id, l.host); }
  }
  /** Looks at what Rex calls the tabs now, so that sessions go by the names the user sees. */
  async tabs(): Promise<void> { let live: Running[]; try { live = running(this.deps); } catch { return; } this.noteTerminals(live); await this.names(live); }

  /** `most`: only so many come with all that is known of them; `more` counts the others. */
  async list(query = "", all = false, most = Infinity): Promise<{ items: Shown[]; hidden: number; more: number; reading: boolean; /** Some transcripts could not be looked at: what is shown of them may be old. */ old: boolean }> {
    let live: Running[] = [];
    try { live = running(this.deps); } catch { /* shown as closed; opening looks again */ }
    // How one was started, and in which program, can only be seen while it runs.
    this.noteTerminals(live);
    for (const l of live) if (l.agent === "claude" && l.put === undefined && this.seen.get(l.id) !== l.pid) { this.seen.set(l.id, l.pid); const s = await this.deps.start(l.pid); if (s?.id === l.id) this.history.remember(l.id, s.cwd, s.args); }
    await this.names(live);
    const chats = follows(this.deps.env), by = new Map(live.map((l) => [l.id, l])), awaits = await this.awaiting(live);
    const found = this.history.list(query);
    // Asked for by name it is shown, whatever it is.
    const wanted = all || query.trim() !== "" ? found : found.filter((p) => p.worth || p.pinned || by.has(p.id) || chats.has(addressOf(p)));
    const items = wanted.slice(0, most).map((p): Shown => {
      const l = by.get(p.id), no = l === undefined ? undefined : this.stopped(l), asks = awaits.get(p.id);
      return { ...p, state: l === undefined ? "closed" : l.busy && !l.background ? "working" : "idle", waits: l?.waits === true || no !== undefined || asks !== undefined, ...(no ? { denied: no.text } : {}), ...(asks ? { asks: asks.text } : {}), background: l?.background === true, listening: l?.put !== undefined, app: l === undefined ? "" : l.block ? "Rex" : l.host, chat: chats.get(addressOf(p)) ?? "", project: projectOf(p.dir).name, missing: !asksFirst(p.dir) && !existsSync(p.dir) };
    });
    return { items, hidden: found.length - wanted.length, more: wanted.length - items.length, reading: this.reading(), old: this.history.unreadable };
  }

  private stopped(l: Running): { text: string; at: number } | undefined { return l.agent === "claude" && !l.busy && !l.put ? this.history.blocked(l.id, this.deps.now()) : undefined; }
  /** The open sessions that Claude Code's own check stopped and that wait for the user's words in their tab. */
  blocked(): { id: string; title: string; text: string; at: number }[] {
    return running(this.deps).flatMap((l) => { const b = this.stopped(l), p = b && this.history.find(l.id)[0]; return p ? [{ id: l.id, title: p.title, ...b! }] : []; });
  }

  private spawned = { at: -Infinity, by: new Set<string>() };
  /** Which of these ended their turn with [ocs-status: needs-user], with nothing said to them since. One that another session
   * opened counts after ten minutes: until then that session may answer it. Codex does not say whether it works, but then its
   * last words are no status. */
  private async awaiting(live: Running[]): Promise<Map<string, { text: string; at: number; picks?: string[] }>> {
    const now = this.deps.now(), out = new Map<string, { text: string; at: number; picks?: string[] }>();
    for (const l of live) {
      const a = l.busy || l.waits || this.stopped(l) ? undefined : this.history.awaits(l.id, now);
      if (a) out.set(l.id, a);
    }
    if (![...out.values()].some((a) => now - a.at < SPAWNER_FIRST_MS)) return out;
    if (now - this.spawned.at >= 30_000) {
      const said = await this.deps.run("ocs", "spawned", "--all", "--json").catch(() => null);
      this.spawned = { at: now, by: said === null ? this.spawned.by : new Set(readSpawned(said).keys()) };
    }
    for (const l of live) { const a = out.get(l.id); if (a && now - a.at < SPAWNER_FIRST_MS && this.spawned.by.has(addressOf(l))) out.delete(l.id); }
    return out;
  }
  /** The open sessions that said they wait for the user, also those put away. */
  async awaits(): Promise<{ id: string; title: string; text: string; at: number; picks?: string[] }[]> {
    return [...await this.awaiting(running(this.deps))].flatMap(([id, a]) => { const p = this.history.find(id)[0]; return p ? [{ id: addressOf(p), title: p.title, ...a }] : []; });
  }

  one(ref: string): Past {
    let got = this.history.find(ref);
    if (got.length === 0) { this.history.glance(); got = this.history.find(ref); }
    if (got.length !== 1) throw new Trouble("gone", got.length === 0 ? "No such session: " + ref : "More than one session starts with " + ref);
    return got[0]!;
  }
  /** The process of a session; also one that does not show itself as running, by what it was started with. */
  private live(p: Past): Running | undefined {
    const l = running(this.deps).find((x) => x.id === p.id);
    if (l) return l;
    if (this.deps.windows) {
      const all = this.deps.windows.processes();
      if (all === null) throw new Trouble("unsure");
      const mine = all.filter((x) => new RegExp("\\b" + p.agent + "\\b", "i").test(x.name + " " + x.line) && !/--fork-session/.test(x.line));
      const it = mine.find((x) => new RegExp("(?:--resume|-r|--session-id|resume)[ =]\"?" + p.id).test(x.line));
      if (it) return { id: p.id, agent: p.agent, pid: it.pid, ppid: it.ppid, cwd: p.dir, busy: true, waits: false, background: false, tty: "", host: hostOf(it.pid, all) };
      if (p.agent === "codex" && mine.some((x) => /^codex/i.test(x.name))) throw new Trouble("unsure"); // it may be that one
      return undefined;
    }
    const ps = this.deps.look("/bin/ps", "axww", "-o", "pid=,ppid=,tty=,command=");
    if (ps === null) throw new Trouble("unsure");
    for (const line of ps.split("\n")) {
      const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S*\b(?:claude|codex)\b\S*)\s(.*)$/.exec(line);
      if (m && new RegExp("(?:--resume|-r|--session-id|resume)[ =]" + p.id).test(m[5]!) && !/--fork-session/.test(m[5]!)) return { id: p.id, agent: p.agent, pid: Number(m[1]), ppid: Number(m[2]), cwd: p.dir, busy: true, waits: false, background: false, tty: m[3]!.startsWith("?") ? "" : m[3]!, host: "" };
    }
    return undefined;
  }

  private async show(block: string): Promise<Where> {
    const got = await jump({ kind: "pane", block }, async () => null, this.deps.run);
    if (got === "gone") throw new Trouble("failed", "The tab is gone");
    if (this.deps.mac) await this.deps.run("/usr/bin/open", "-a", "Rex");
    if (got === "blocked") throw new Trouble("blocked", "", await spotOf(block, this.deps.run));
    return { how: "shown" };
  }
  /** Turns tmux to it. The pane of Rex that tmux shows in, if it does. */
  private async throughTmux(at: NonNullable<Running["tmux"]>): Promise<string | undefined> {
    const tmux = (...args: string[]) => this.deps.run("tmux", "-S", at.socket, ...args);
    await tmux("select-window", "-t", at.pane); await tmux("select-pane", "-t", at.pane);
    const client = (await tmux("list-clients", "-t", at.pane, "-F", "#{client_pid}"))?.trim().split("\n")[0];
    const env = client ? this.deps.look("/bin/ps", "eww", "-o", "command=", "-p", client) ?? "" : "";
    return /(?:^|\s)REX_BLOCK=(block:[0-9a-f-]{36})(?:\s|$)/.exec(env)?.[1];
  }
  /** Turns herdr to it. `out`: the session as it would run where herdr shows. */
  private async throughHerdr(l: Running): Promise<{ shown: boolean; out?: Running }> {
    const shown = await showInHerdr(l.herdr!, this.deps.run), pid = herdrWindow(l.herdr!.socket, this.deps.look);
    const m = pid === undefined ? null : /^\s*(\S+)\s+(.*)$/.exec(this.deps.look("/bin/ps", "eww", "-o", "tty=,command=", "-p", String(pid))?.trim() ?? "");
    const at = m && terminalOf(m[2]!, m[1]!);
    return { shown, ...(at && !at.herdr ? { out: { ...l, block: undefined, tmux: undefined, orca: undefined, herdr: undefined, ...at } } : {}) };
  }
  /** The pane of Rex it runs in, for another Mac, or the program that has it. No window here comes to the front. */
  private async paneOf(l: Running): Promise<There> {
    const block = l.block ?? (l.tmux && (await this.throughTmux(l.tmux)));
    if (block) return { how: "there", block };
    const herdr = l.herdr && (await this.throughHerdr(l)), got = herdr?.shown && herdr.out ? await this.paneOf(herdr.out) : undefined;
    return got?.how === "there" ? got : { how: "elsewhere", app: l.herdr ? "herdr" : l.orca ? "Orca" : l.host, tty: l.tty };
  }
  /** Where it runs; never starts a second one. */
  private async visit(l: Running): Promise<Where> {
    if (l.block) return this.show(l.block);
    if (l.tmux) {
      const block = await this.throughTmux(l.tmux);
      if (block) return this.show(block);
    }
    if (l.herdr) {
      const { shown, out } = await this.throughHerdr(l), there = out && (await this.visit(out));
      return shown && there?.how === "shown" ? there : { how: "elsewhere", app: "herdr", tty: l.tty };
    }
    const cli = this.deps.mac && l.orca ? this.deps.orca?.() : undefined;
    if (cli && (await showInOrca(l.orca!, cli, this.deps.run))) { await this.deps.run("/usr/bin/open", "-a", "Orca"); return { how: "shown" }; }
    const found = this.deps.mac && (await showByTty(l.host, l.tty, this.deps.run));
    const names: Record<string, string> = { "VS Code": "Visual Studio Code" };
    if (this.deps.mac && l.host !== "" && l.host !== "tmux") await this.deps.run("/usr/bin/open", "-a", names[l.host] ?? l.host);
    if (found) return { how: "shown" };
    return { how: "elsewhere", app: l.host, tty: l.tty };
  }

  /** `plain`: with the usual options, when those it had are not known here. `behind`: what the user looks at stays in front. */
  async open(ref: string, plain = false, behind = false): Promise<Where> {
    const still = async (): Promise<Where> => ({ how: "shown" });
    return this.reach(ref, plain, behind ? still : (block) => this.show(block), behind ? still : (l) => this.visit(l));
  }
  /** The same for another Mac of the user, which has the tab shown in front of it: here it only runs or is opened. */
  async openThere(ref: string, plain = false): Promise<There> {
    let at: There = { how: "elsewhere", app: "", tty: "" };
    if (!this.deps.has("rex") && !this.live(this.one(ref))) return at; // it would open in a terminal that nobody sees
    const got = await this.reach(ref, plain, async (block) => { at = { how: "there", block }; return { how: "shown" }; }, async (l) => { at = await this.paneOf(l); return { how: "shown" }; });
    return got.how === "elsewhere" ? got : at;
  }
  private async reach(ref: string, plain: boolean, show: (block: string) => Promise<Where>, visit: (l: Running) => Promise<Where>): Promise<Where> {
    const p = this.one(ref), l = this.live(p);
    if (l?.put) { if (!(await enter(l.put, this.deps.env, this.deps.run, this.deps.now()))) throw new Trouble("failed"); await show(l.put.block); return { how: "resumed" }; }
    if (l) return visit(l);
    const path = this.history.path(p.id);
    if (path === undefined) throw new Trouble("gone", "Its transcript is gone");
    const tab = Object.values(readTabs(this.deps.env)).find((t) => t.start?.id === p.id)?.start, start = tab?.args ? tab : this.history.start(p.id) ?? tab;
    const dir = start?.cwd || p.dir;
    if (!dir || !existsSync(dir)) throw new Trouble("moved", dir);
    if (start !== undefined && start.args === undefined && !plain && p.agent === "claude") throw new Trouble("args");
    const args = plain ? [] : p.agent === "codex" ? this.history.codexArgs(path) : start?.args;
    const command = commandOf(p, args), rex = this.deps.has("rex");
    let resumed = false;
    const where = await once(p.id, this.deps.env, this.deps.now(), async (made) => {
      // Started by hand while we looked.
      if (this.live(p)) return;
      const opened = (at: string) => { resumed = true; made(at); };
      if (rex) await inRex(command, dir, p.title, (sessions) => this.room(dir, sessions), this.deps.run, opened);
      else await this.terminal(p, command, dir, opened);
    });
    if (where === null) { const now = this.live(p); if (now) return visit(now); throw new Trouble("failed"); }
    if (where.startsWith("block:")) await show(where);
    else if (!resumed) return { how: "elsewhere", app: where, tty: "" };
    return resumed ? { how: "resumed", ...(start?.args === undefined && p.agent === "claude" ? { plain: true as const } : {}) } : { how: "shown" };
  }

  /** The Rex session with a tab in the same directory, else in the same project, else one of the project's name. */
  private async room(dir: string, sessions: { session_id: string; label?: string }[]): Promise<{ session: string } | { label: string }> {
    const last = new Map(this.history.list().map((p) => [p.id, p])), project = projectOf(dir);
    const near = running(this.deps).filter((l) => l.block).map((l) => ({ block: l.block!, dir: l.cwd || last.get(l.id)?.dir || "", at: last.get(l.id)?.last ?? 0 })).sort((a, b) => b.at - a.at);
    for (const l of [...near.filter((x) => x.dir === dir), ...near.filter((x) => x.dir !== "" && projectOf(x.dir).dir === project.dir)]) {
      const out = await this.deps.run("rex", "block", "inspect", l.block, "-s", l.block, "--json");
      const session = out === null ? undefined : (JSON.parse(out) as { session_id?: string }).session_id;
      if (session !== undefined) return { session };
    }
    const named = sessions.filter((s) => s.label === project.name);
    return named.length === 1 ? { session: named[0]!.session_id } : { label: project.name };
  }

  /** A new session in the terminal of the system. Which one, or null when none opened. */
  async start(id: string, title: string, command: string[], dir: string): Promise<string | null> {
    let where: string | null = null;
    await this.terminal({ id, title }, command, dir, (at) => { where = at; });
    return where;
  }

  /** Whether Rex runs. One that is too slow or fails once still does (#657): without an answer its server is looked for. */
  private async inRexNow(): Promise<boolean> {
    if (!this.deps.has("rex")) return false;
    if ((await this.deps.run("rex", "ls", "--autostart=false")) !== null) return true;
    const mine = this.deps.look("/bin/ps", "-xww", "-o", "command=");
    return mine === null || /(?:^|\/)rex server run(?:\s|$)/m.test(mine);
  }

  /** The terminal of the Mac that the user's sessions run in. Undefined while Rex runs, which comes first, and on other systems. */
  async place(): Promise<string | undefined> {
    if (!this.deps.mac || (await this.inRexNow())) return undefined;
    try {
      const live = running(this.deps);
      this.history.glance();
      const last = new Map(this.history.list().map((p) => [p.id, p.last]));
      this.noteTerminals(live.sort((a, b) => (last.get(a.id) ?? 0) - (last.get(b.id) ?? 0))); // the one used last is noted last
    } catch { /* what was seen before will do */ }
    return this.history.terminal() ?? "Terminal";
  }
  /** A new session of Claude Code with a task, there. Its address, or null when none opened. */
  async begin(title: string, task: string, dir: string): Promise<string | null> {
    const id = randomUUID();
    return (await this.start(id, title, ["claude", "--session-id", id, "--", task], dir)) === null ? null : sessionAddress("claude", id);
  }

  /** Without Rex: the program it ran in before, else a new window of a tmux someone looks at, else the program used last, else the Mac's own terminal. */
  private async terminal(p: Pick<Past, "id" | "title">, command: string[], dir: string, made: (where: string) => void): Promise<void> {
    const script = join(dirname(this.deps.roots.db), "open-" + p.id.slice(0, 8) + ".command");
    const inside = async (app: string | undefined): Promise<boolean> => {
      if (!this.deps.mac || app === undefined) return false;
      writeFileSync(script, "#!/bin/zsh -il\nrm -f -- " + quote(script) + "\ncd " + quote(dir) + " && exec " + command.map(quote).join(" ") + "\n", { mode: 0o700 });
      if (!(await runIn(app, script, this.deps.run))) return false; // it is not here any more
      made(app);
      return true;
    };
    if (await inside(this.history.terminal(p.id))) return;
    if (this.deps.has("tmux") && (await this.deps.run("tmux", "list-clients", "-F", "#{client_pid}"))?.trim()) {
      if ((await this.deps.run("tmux", "new-window", "-c", dir, "-n", p.title, "--", ...command)) !== null) return made("tmux");
    }
    if (this.deps.windows) {
      const base = join(dirname(this.deps.roots.db), "open-" + p.id.slice(0, 8)), file = base + ".ps1", what = base + ".json";
      let text = resume(file, dir, p.title, command);
      // The first message of a new session: in a file in the user's own folder, gone as soon as it was read.
      if (text === null) { writeFileSync(what, JSON.stringify(command), { mode: 0o600 }); text = resume(file, dir, p.title, [...this.deps.windows.self, OPEN_COMMAND, what]); }
      const where = text === null ? null : this.deps.windows.tab(file, text);
      if (where !== null) return made(where);
      for (const f of [file, what]) rmSync(f, { force: true });
      return;
    }
    if (!(await inside(this.history.terminal()))) await inside("Terminal");
  }

  /** Why closing needs the user's yes, or undefined. */
  closing(ref: string): { name: string; why: "working" | "chat" | "unknown" | undefined; chat: string } {
    const p = this.one(ref), l = running(this.deps).find((x) => x.id === p.id);
    if (l === undefined) throw new Trouble("gone", "It is not open");
    if (l.host === "Claude" || l.host === "Codex") throw new Trouble("failed", "Close it in the " + l.host + " app");
    const chat = follows(this.deps.env).get(addressOf(p)) ?? "";
    return { name: p.title, chat, why: l.busy ? "working" : chat !== "" ? "chat" : p.agent === "codex" ? "unknown" : undefined };
  }
  /** Ends the program and closes its tab. The conversation stays and can be opened again. */
  async close(ref: string): Promise<void> {
    const p = this.one(ref), l = running(this.deps).find((x) => x.id === p.id);
    if (l === undefined) return;
    if (l.put) forgetPut(this.deps.env, p.id); // before it ends, so that nothing opens it again
    if (p.agent === "claude" && !l.put) { const s = await this.deps.start(l.pid); if (s?.id === p.id) this.history.remember(p.id, s.cwd, s.args); }
    this.deps.kill(l.pid);
    for (let i = 0; running(this.deps).some((x) => x.id === p.id && x.pid === l.pid); i++) { if (i >= 40) throw new Trouble("failed", "It does not end"); await this.deps.sleep(250); }
    if (!l.block) return;
    // The shell it was typed into stays; it goes too when nothing else runs in it.
    const others = this.deps.look("/bin/ps", "axo", "ppid=");
    if (others !== null && l.ppid > 1 && !others.split("\n").some((x) => Number(x) === l.ppid)) await this.deps.run("rex", "block", "close", l.block, "-s", l.block);
  }
}

const en = {
  none: "Nothing found.", old: "Some transcripts cannot be read right now. What is listed of them may be out of date.", hidden: (n: number) => n + " more are hidden: run by scripts, or hardly used. Search for them, or add --all.", older: (n: number) => "  … " + n + " older ones: add --all", state: { working: "working", idle: "open", closed: "", listening: "listening" }, waits: "waits for you", denied: (x: string) => "Claude Code did not let it: " + x, background: "a command of it still runs", reading: "Reading the sessions on this Mac for the first time. This takes about a minute.",
    shown: "Switched to its tab.", started: "Opened a session for this chat.", resumed: "Opened again, as the same conversation.", plain: " Its options were not known, so it has the usual ones.", elsewhere: (app: string, tty: string) => "It is already open in " + (app || "another program") + (tty ? " (" + tty + ")" : "") + ". It was not opened a second time.",
    gone: "No such session. Find it with: shikigami sessions <words>", moved: (d: string) => "Its directory is gone: " + (d || "unknown") + ". A session can only be opened where it was started.", args: "It was started with an option this version does not know. To open it with the usual options add --plain.",
    unsure: "Cannot tell whether it is open already, so it was not opened.", blocked: "It is open, but Rex does not let itself be switched. Turn on Remote Control in Rex: Settings > General > Client Info.", failed: "That did not work", pinned: "pinned", follows: (c: string) => (/^oc_/.test(c) ? "follows a chat" : "follows " + c), tabGone: "the tab is gone",
};
const TEXT: Record<Locale, typeof en> = {
  en,
  zh: { none: "没有找到。", old: "有些会话记录现在读不了，列出来的可能不是最新的。", hidden: (n: number) => "还有 " + n + " 个没列出：脚本跑的，或者几乎没内容。搜得到，加 --all 也能看。", older: (n: number) => "  … 更早的 " + n + " 个，加 --all 看", state: { working: "正在干活", idle: "开着", closed: "", listening: "监听中" }, waits: "在等你", denied: (x: string) => "被 Claude Code 拦下：" + x, background: "还有命令在后台跑", reading: "第一次读这台 Mac 上的会话记录，大约一分钟。",
    shown: "已经跳到它的标签。", started: "已经给这个聊天开了会话。", resumed: "已经打开，接着原来的对话。", plain: "启动参数没有记录，用的是默认参数。", elsewhere: (app: string, tty: string) => "它已经开在" + (app ? " " + app + " 里" : "别的程序里") + (tty ? "（" + tty + "）" : "") + "，没有再开第二个。",
    gone: "没有这个会话。先查：shikigami sessions <词>", moved: (d: string) => "它的目录已经不在了：" + (d || "未知") + "。会话只能在原来的目录里打开。", args: "它启动时带了这个版本不认识的参数。要用默认参数打开，加 --plain。",
    unsure: "判断不了它是不是已经开着，所以没有打开。", blocked: "它开着，但 Rex 不让切换。请在 Rex 的 Settings > General > Client Info 打开 Remote Control。", failed: "没有成功", pinned: "置顶", follows: (c: string) => (/^oc_/.test(c) ? "跟进一个聊天" : "跟进「" + c + "」"), tabGone: "标签已经不在了" },
  ja: { none: "見つかりません。", old: "今は読めない会話の記録があります。その分は最新でない可能性があります。", hidden: (n: number) => "ほかに " + n + " 件を表示していません（スクリプトが実行したもの、ほとんど使っていないもの）。検索するか --all を付けてください。", older: (n: number) => "  … 以前のもの " + n + " 件: --all を付けてください", state: { working: "作業中", idle: "開いています", closed: "", listening: "メッセージ待ち" }, waits: "あなたの返答待ち", denied: (x: string) => "Claude Code に止められました: " + x, background: "コマンドが実行中", reading: "この Mac のセッションを初めて読み込んでいます。1 分ほどかかります。",
    shown: "そのタブに切り替えました。", started: "このチャットのセッションを開きました。", resumed: "同じ会話の続きとして開きました。", plain: " 起動オプションの記録がないため、標準のオプションを使いました。", elsewhere: (app: string, tty: string) => "すでに" + (app ? " " + app : "別のプログラム") + (tty ? "（" + tty + "）" : "") + " で開いています。二重には開いていません。",
    gone: "そのセッションはありません。検索: shikigami sessions <語句>", moved: (d: string) => "ディレクトリがなくなっています: " + (d || "不明") + "。セッションは開始した場所でしか開けません。", args: "このバージョンが知らないオプションで起動されていました。標準のオプションで開くには --plain を付けてください。",
    unsure: "すでに開いているか確認できないため、開いていません。", blocked: "開いていますが、Rex が外部からの切り替えを許可していません。Rex の Settings > General > Client Info で Remote Control をオンにしてください。", failed: "うまくいきませんでした", pinned: "固定", follows: (c: string) => (/^oc_/.test(c) ? "チャットを担当中" : "「" + c + "」を担当中"), tabGone: "タブがなくなっています" },
  es: { none: "No se encontró nada.", old: "Ahora mismo no se pueden leer algunos registros. Lo que se muestra de ellos puede no estar al día.", hidden: (n: number) => "Hay " + n + " más sin mostrar: las ejecutó un script o apenas se usaron. Búscalas o añade --all.", older: (n: number) => "  … " + n + " más antiguas: añade --all", state: { working: "trabajando", idle: "abierta", closed: "", listening: "a la escucha" }, waits: "te espera", denied: (x: string) => "Claude Code no se lo permitió: " + x, background: "un comando sigue en marcha", reading: "Leyendo por primera vez las sesiones de este Mac. Tarda alrededor de un minuto.",
    shown: "Se cambió a su pestaña.", started: "Se abrió una sesión para este chat.", resumed: "Abierta de nuevo, con la misma conversación.", plain: " No se conocían sus opciones, así que lleva las habituales.", elsewhere: (app: string, tty: string) => "Ya está abierta en " + (app || "otro programa") + (tty ? " (" + tty + ")" : "") + ". No se abrió otra vez.",
    gone: "No existe esa sesión. Búscala con: shikigami sessions <palabras>", moved: (d: string) => "Su carpeta ya no está: " + (d || "desconocida") + ". Una sesión solo se puede abrir donde empezó.", args: "Se inició con una opción que esta versión no conoce. Para abrirla con las opciones habituales añade --plain.",
    unsure: "No se sabe si ya está abierta, así que no se abrió.", blocked: "Está abierta, pero Rex no deja que lo controlen. Activa Remote Control en Rex: Settings > General > Client Info.", failed: "No funcionó", pinned: "fijada", follows: (c: string) => (/^oc_/.test(c) ? "sigue un chat" : "sigue a " + c), tabGone: "la pestaña ya no está" },
};
const WEEK = 7 * 86_400_000;

/** `shikigami sessions [words]` and `shikigami open <id>`. chat: opens the session of a covered chat by its name; undefined when there is none. */
export async function cmdSessions(cmd: "sessions" | "open", args: string[], lang: Locale, chat?: (name: string, s: Sessions) => Promise<Where | undefined>): Promise<number> {
  const t = TEXT[lang], json = args.includes("--json"), all = args.includes("--all"), rest = args.filter((a) => !a.startsWith("--"));
  process.umask(0o077);
  const s = new Sessions();
  if (args.includes("--index")) { try { setPriority(10); } catch { /* as it is */ } s.readAll(); return 0; }
  if (cmd === "open") {
    try {
      const got = await s.open(rest[0] ?? "", args.includes("--plain"), args.includes("--behind")).catch(async (error) => {
        const other = error instanceof Trouble && error.code === "gone" && rest.length > 0 ? await chat?.(rest.join(" "), s) : undefined;
        if (other === undefined) throw error;
        return other;
      });
      console.log(json ? JSON.stringify(got) : got.how === "elsewhere" ? t.elsewhere(got.app, got.tty) : got.how === "resumed" ? t.resumed + (got.plain ? t.plain : "") : t[got.how]);
      return 0;
    } catch (error) {
      if (!(error instanceof Trouble)) throw error;
      const say = error.code === "moved" ? t.moved(error.message) : error.code === "failed" ? t.failed + (error.message ? ": " + t.tabGone : "") : t[error.code];
      console.log(json ? JSON.stringify({ error: error.code, message: say }) : say);
      return 1;
    }
  }
  if (s.reading() || s.history.pending() > 1 << 30) console.error(t.reading);
  if (!s.reading()) s.history.glance();
  // The words may be anywhere, so a search waits until everything was read.
  if (rest.length > 0) { while (s.reading()) await Bun.sleep(500); s.readAll(); } else s.refresh();
  const { items, hidden, old } = await s.list(rest.join(" "), all);
  if (old) console.error(t.old);
  if (json) { console.log(JSON.stringify({ items: items.slice(0, all ? undefined : 200).map((p) => ({ ...p, last: new Date(p.last).toISOString() })), hidden, ...(old ? { old } : {}) })); return 0; }
  if (items.length === 0) console.log(t.none);
  const by = new Map<string, Shown[]>(), waits = items.filter((p) => p.waits);
  if (waits.length > 0) by.set(t.waits, waits); // first, whatever the project
  for (const p of items) if (!p.waits) by.set(p.project, [...(by.get(p.project) ?? []), p]);
  for (const [project, list] of by) {
    const recent = all || rest.length > 0 ? list.slice(0, all ? undefined : 30) : list.filter((p) => p.pinned || p.state !== "closed" || Date.now() - p.last < WEEK);
    if (recent.length === 0) continue;
    console.log(project);
    for (const p of recent) console.log("  " + p.id.slice(0, 8) + "  " + new Date(p.last).toLocaleString("sv").slice(5, 16) + "  " + [p.title, p.agent === "codex" ? "Codex" : "", p.waits ? p.project : p.listening ? t.state.listening : t.state[p.state], p.background ? t.background : "", p.pinned ? t.pinned : "", p.chat && t.follows(p.chat), p.denied && t.denied(p.denied.slice(0, 120)), p.asks?.slice(0, 120)].filter(Boolean).join(" · "));
    if (list.length > recent.length) console.log(t.older(list.length - recent.length));
  }
  if (hidden > 0) console.log("\n" + t.hidden(hidden));
  return 0;
}