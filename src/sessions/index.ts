// Go back to a session on this Mac: to its tab when it runs, else as the same conversation in a new tab of its
// project. `shikigami sessions`, `shikigami open` and the Mac app use it (docs/sessions.md). How a tab in Rex is found
// and a session opened again is shared with on-call.
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { setPriority } from "node:os";
import { basename, dirname, join } from "node:path";
import type { Locale } from "../i18n.ts";
import { selfCommand } from "../idle.ts";
import { spawnDetached } from "../detach.ts";
import { exec, jump, type Exec } from "../platforms/lark/oncall-jump.ts";
import { inRex, once, startOf, type Start } from "../platforms/lark/reopen.ts";
import { MARK, readTabs, REX_APP, UNNAMED } from "../platforms/lark/tabs.ts";
import { History, projectOf, roots, type Agent, type Past, type Roots } from "./history.ts";
import { readState } from "../wake.ts";

/** A session that runs, and what it runs in. */
export interface Running { id: string; agent: Agent; pid: number; ppid: number; cwd: string; busy: boolean; /** It stands at a question or a permission prompt. */ waits: boolean; /** Its turn is over, and a command of it goes on. */ background: boolean; tty: string; block?: string; tmux?: { socket: string; pane: string }; host: string }
export type Where = { how: "shown" } | { how: "resumed"; plain?: true } | { how: "elsewhere"; app: string; tty: string };
/** `gone`: no such session. `moved`: its directory is gone. `args`: started with an option not known here.
 * `unsure`: cannot tell whether it runs. `blocked`: Rex does not let itself be controlled. */
export class Trouble extends Error { constructor(public code: "gone" | "moved" | "args" | "unsure" | "blocked" | "failed", message = "") { super(message); } }

/** Output, whatever the exit code; null when it did not run. */
export type Look = (...command: string[]) => string | null;
export interface Deps {
  env: NodeJS.ProcessEnv; roots: Roots; run: Exec; look: Look; now: () => number;
  start: (pid: number) => Promise<Start | null>;
  kill: (pid: number) => void; sleep: (ms: number) => Promise<void>;
  has: (program: "rex" | "tmux") => boolean; mac: boolean;
}

const rexPath = (env: NodeJS.ProcessEnv) => Bun.which("rex", { PATH: env.PATH ?? "" }) ?? (existsSync(REX_APP) ? REX_APP : null);
export const systemDeps = (env: NodeJS.ProcessEnv = process.env): Deps => ({
  env, roots: roots(env), now: Date.now, start: (pid) => startOf(pid), kill: (pid) => process.kill(pid, "SIGTERM"), sleep: Bun.sleep, mac: process.platform === "darwin",
  run: (command, ...args) => exec(command === "rex" ? rexPath(env) ?? "rex" : command!, ...args),
  look: (...command) => { try { const p = Bun.spawnSync(command, { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 10_000, maxBuffer: 64 << 20 }); return p.signalCode ? null : p.stdout.toString(); } catch { return null; } },
  has: (program) => (program === "rex" ? rexPath(env) : Bun.which(program, { PATH: env.PATH ?? "" })) !== null,
});

const HOUR = 3_600_000;
const APPS: Record<string, string> = { Apple_Terminal: "Terminal", "iTerm.app": "iTerm", vscode: "VS Code", ghostty: "Ghostty", WarpTerminal: "Warp", rex: "Rex" };

/** Every session that runs now. Throws `unsure` when that cannot be told: opening one twice would damage it. */
export function running(deps: Deps): Running[] {
  const found: { id: string; agent: Agent; pid: number; cwd: string; busy: boolean; waits?: boolean; background?: boolean; app?: string }[] = [];
  let names: string[] = [];
  try { names = readdirSync(join(deps.roots.claude, "sessions")); } catch { /* never used, or older than this list */ }
  for (const f of names) {
    if (!/^\d+\.json$/.test(f)) continue;
    try {
      const s = JSON.parse(readFileSync(join(deps.roots.claude, "sessions", f), "utf8"));
      if (s.pid === parseInt(f) && typeof s.sessionId === "string") found.push({ id: s.sessionId, agent: "claude", pid: s.pid, cwd: s.cwd ?? "", busy: s.status !== "idle", waits: s.status === "waiting", background: s.status === "shell", ...(s.entrypoint === "claude-desktop" ? { app: "Claude" } : {}) });
    } catch { /* ended just now */ }
  }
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
  if (found.length === 0) return [];
  const ps = deps.look("/bin/ps", "eww", "-o", "pid=,ppid=,tty=,command=", "-p", [...new Set(found.map((f) => f.pid))].join(","));
  if (ps === null) throw new Trouble("unsure");
  const by = new Map(ps.split("\n").map((l) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(l)).filter((m) => m !== null).map((m) => [Number(m[1]), m]));
  return found.flatMap((f) => {
    const m = by.get(f.pid);
    // The note of one that crashed; its number may belong to another program by now.
    if (m === undefined || !m[4]!.toLowerCase().includes(f.agent)) return [];
    // The environment comes after the arguments, and those can hold anything.
    const env = (name: string) => [...m[4]!.matchAll(new RegExp("(?:^|\\s)" + name + "=(\\S*)", "g"))].at(-1)?.[1];
    const tmux = env("TMUX"), pane = env("TMUX_PANE"), block = env("REX_BLOCK"), term = env("TERM_PROGRAM");
    return [{ id: f.id, agent: f.agent, pid: f.pid, cwd: f.cwd, busy: f.busy, waits: f.waits === true, background: f.background === true, ppid: Number(m[2]), tty: m[3]!.startsWith("?") ? "" : m[3]!,
      // Rex's mark is passed on to a tmux server started in it.
      ...(tmux && pane ? { tmux: { socket: tmux.split(",")[0]!, pane } } : block !== undefined && /^block:[0-9a-f-]{36}$/.test(block) && f.app === undefined && !m[3]!.startsWith("?") ? { block } : {}),
      host: f.app ?? (tmux && pane ? "tmux" : m[3]!.startsWith("?") ? (f.agent === "codex" ? "Codex" : "") : (term && (APPS[term] ?? term)) || "") }];
  });
}

const quote = (s: string) => (/^[\w./=-]+$/.test(s) ? s : "'" + s.replaceAll("'", "'\\''") + "'");
const commandOf = (p: Past, args: string[] = []) => (p.agent === "claude" ? ["claude", ...args, "--resume", p.id] : ["codex", "resume", p.id]);
export const typed = (p: Past, args?: string[]) => "cd " + quote(p.dir) + " && " + commandOf(p, args).map(quote).join(" ");

/** The group a session follows, by the first part of its ID. */
export function follows(env: NodeJS.ProcessEnv): Map<string, string> {
  try { return new Map(((readState(env) as { party?: { members?: { chat: string; owner: string; title?: string }[] } }).party?.members ?? []).map((m) => [m.owner.toLowerCase(), m.title || m.chat])); } catch { return new Map(); }
}
const addressOf = (p: { id: string; agent: Agent }) => p.agent + "-" + p.id.slice(0, 8);

export interface Shown extends Past { state: "working" | "idle" | "closed"; /** Nothing goes on until the user answers in its tab. An app that does not know this shows it as working. */ waits: boolean; background: boolean; app: string; chat: string; project: string; missing: boolean }

export class Sessions {
  readonly history: History;
  private seen = new Map<string, number>();
  private named = { at: 0, done: Promise.resolve() };
  constructor(private deps: Deps = systemDeps()) { this.history = new History(deps.roots); }

  private get lock(): string { return this.deps.roots.db + ".reading"; }
  /** Whether a process is reading the transcripts now. */
  reading(): boolean {
    try { if (Date.now() - statSync(this.lock).mtimeMs > HOUR) return false; process.kill(Number(readFileSync(this.lock, "utf8")), 0); return true; } catch (error) { return (error as { code?: string }).code === "EPERM"; }
  }
  /** Brings the list up to date. A lot of reading is left to a process of its own. */
  refresh(): void {
    if (this.reading()) return;
    if (this.history.unseen() <= 50 && this.history.pending() < 64 << 20) { this.history.glance(); return this.history.read(); }
    const [command, ...args] = selfCommand();
    spawnDetached(command!, [...args, "sessions", "--index"], { stdio: "ignore", env: this.deps.env }).unref();
  }
  /** Reads everything there is, one process at a time. */
  readAll(): void {
    if (this.reading()) return;
    writeFileSync(this.lock, String(process.pid), { mode: 0o600 });
    try { this.history.glance(); this.history.read(); } finally { rmSync(this.lock, { force: true }); }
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
      for (const w of (JSON.parse(out) as { windows?: { label?: string; layers?: { blocks?: { block_id: string }[] }[] }[] }).windows ?? []) {
        const here = w.layers?.flatMap((l) => l.blocks ?? []).map((b) => of.get(b.block_id)).filter((x) => x !== undefined) ?? [], id = here.length === 1 ? here[0] : undefined, name = (w.label ?? "").replace(MARK, "").trim();
        if (id && name && !UNNAMED.test(name)) this.history.tab(id, name);
      }
    }) ?? []);
  }

  async list(query = "", all = false): Promise<{ items: Shown[]; hidden: number; reading: boolean }> {
    let live: Running[] = [];
    try { live = running(this.deps); } catch { /* shown as closed; opening looks again */ }
    // How one was started can only be seen while it runs.
    for (const l of live) if (l.agent === "claude" && this.seen.get(l.id) !== l.pid) { this.seen.set(l.id, l.pid); const s = await this.deps.start(l.pid); if (s?.id === l.id) this.history.remember(l.id, s.cwd, s.args); }
    await this.names(live);
    const chats = follows(this.deps.env), by = new Map(live.map((l) => [l.id, l]));
    const items = this.history.list(query).map((p): Shown => {
      const l = by.get(p.id);
      return { ...p, state: l === undefined ? "closed" : l.busy && !l.background ? "working" : "idle", waits: l?.waits === true, background: l?.background === true, app: l === undefined ? "" : l.block ? "Rex" : l.host, chat: chats.get(addressOf(p)) ?? "", project: projectOf(p.dir).name, missing: !existsSync(p.dir) };
    });
    // Asked for by name it is shown, whatever it is.
    const shown = all || query.trim() !== "" ? items : items.filter((p) => p.worth || p.pinned || p.state !== "closed" || p.chat !== "");
    return { items: shown, hidden: items.length - shown.length, reading: this.reading() };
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
    if (got === "blocked") throw new Trouble("blocked");
    return { how: "shown" };
  }
  /** Where it runs; never starts a second one. */
  private async visit(l: Running): Promise<Where> {
    if (l.block) return this.show(l.block);
    if (l.tmux) {
      const tmux = (...args: string[]) => this.deps.run("tmux", "-S", l.tmux!.socket, ...args);
      await tmux("select-window", "-t", l.tmux.pane); await tmux("select-pane", "-t", l.tmux.pane);
      const client = (await tmux("list-clients", "-t", l.tmux.pane, "-F", "#{client_pid}"))?.trim().split("\n")[0];
      const env = client ? this.deps.look("/bin/ps", "eww", "-o", "command=", "-p", client) ?? "" : "", block = /(?:^|\s)REX_BLOCK=(block:[0-9a-f-]{36})(?:\s|$)/.exec(env)?.[1];
      if (block) return this.show(block);
    }
    const names: Record<string, string> = { "VS Code": "Visual Studio Code" };
    if (this.deps.mac && l.host !== "" && l.host !== "tmux") await this.deps.run("/usr/bin/open", "-a", names[l.host] ?? l.host);
    return { how: "elsewhere", app: l.host, tty: l.tty };
  }

  /** `plain`: with the usual options, when those it had are not known here. */
  async open(ref: string, plain = false): Promise<Where> {
    const p = this.one(ref), l = this.live(p);
    if (l) return this.visit(l);
    if (this.history.path(p.id) === undefined) throw new Trouble("gone", "Its transcript is gone");
    const tab = Object.values(readTabs(this.deps.env)).find((t) => t.start?.id === p.id)?.start, start = tab?.args ? tab : this.history.start(p.id) ?? tab;
    const dir = start?.cwd || p.dir;
    if (!dir || !existsSync(dir)) throw new Trouble("moved", dir);
    if (start !== undefined && start.args === undefined && !plain && p.agent === "claude") throw new Trouble("args");
    const command = commandOf(p, plain ? [] : start?.args), rex = this.deps.has("rex");
    let resumed = false;
    const where = await once(p.id, this.deps.env, this.deps.now(), async (made) => {
      // Started by hand while we looked.
      if (this.live(p)) return;
      const opened = (at: string) => { resumed = true; made(at); };
      if (rex) await inRex(command, dir, p.title, (sessions) => this.room(dir, sessions), this.deps.run, opened);
      else await this.terminal(p, command, dir, opened);
    });
    if (where === null) { const now = this.live(p); if (now) return this.visit(now); throw new Trouble("failed"); }
    if (where.startsWith("block:")) await this.show(where);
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

  /** Without Rex: a new window of a tmux someone looks at, else of the Mac's own terminal. */
  private async terminal(p: Past, command: string[], dir: string, made: (where: string) => void): Promise<void> {
    if (this.deps.has("tmux") && (await this.deps.run("tmux", "list-clients", "-F", "#{client_pid}"))?.trim()) {
      if ((await this.deps.run("tmux", "new-window", "-c", dir, "-n", p.title, "--", ...command)) !== null) return made("tmux");
    }
    if (!this.deps.mac) return;
    const script = join(dirname(this.deps.roots.db), "open-" + p.id.slice(0, 8) + ".command");
    writeFileSync(script, "#!/bin/zsh -il\nrm -f -- " + quote(script) + "\ncd " + quote(dir) + " && exec " + command.map(quote).join(" ") + "\n", { mode: 0o700 });
    if ((await this.deps.run("/usr/bin/open", "-a", "Terminal", script)) !== null) made("Terminal");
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
    if (p.agent === "claude") { const s = await this.deps.start(l.pid); if (s?.id === p.id) this.history.remember(p.id, s.cwd, s.args); }
    this.deps.kill(l.pid);
    for (let i = 0; running(this.deps).some((x) => x.id === p.id && x.pid === l.pid); i++) { if (i >= 40) throw new Trouble("failed", "It does not end"); await this.deps.sleep(250); }
    if (!l.block) return;
    // The shell it was typed into stays; it goes too when nothing else runs in it.
    const others = this.deps.look("/bin/ps", "axo", "ppid=");
    if (others !== null && l.ppid > 1 && !others.split("\n").some((x) => Number(x) === l.ppid)) await this.deps.run("rex", "block", "close", l.block, "-s", l.block);
  }
}

const en = {
  none: "Nothing found.", hidden: (n: number) => n + " more are hidden: run by scripts, or hardly used. Search for them, or add --all.", older: (n: number) => "  … " + n + " older ones: add --all", state: { working: "working", idle: "open", closed: "" }, waits: "waits for you", background: "a command of it still runs", reading: "Reading the sessions on this Mac for the first time. This takes about a minute.",
    shown: "Switched to its tab.", resumed: "Opened again, as the same conversation.", plain: " Its options were not known, so it has the usual ones.", elsewhere: (app: string, tty: string) => "It is already open in " + (app || "another program") + (tty ? " (" + tty + ")" : "") + ". It was not opened a second time.",
    gone: "No such session. Find it with: shikigami sessions <words>", moved: (d: string) => "Its directory is gone: " + (d || "unknown") + ". A session can only be opened where it was started.", args: "It was started with an option this version does not know. To open it with the usual options add --plain.",
    unsure: "Cannot tell whether it is open already, so it was not opened.", blocked: "It is open, but Rex does not let itself be switched. Turn on Remote Control in Rex: Settings > General > Client Info.", failed: "That did not work", pinned: "pinned", follows: (c: string) => (/^oc_/.test(c) ? "follows a chat" : "follows " + c), tabGone: "the tab is gone",
};
const TEXT: Record<Locale, typeof en> = {
  en,
  zh: { none: "没有找到。", hidden: (n: number) => "还有 " + n + " 个没列出：脚本跑的，或者几乎没内容。搜得到，加 --all 也能看。", older: (n: number) => "  … 更早的 " + n + " 个，加 --all 看", state: { working: "正在干活", idle: "开着", closed: "" }, waits: "在等你", background: "还有命令在后台跑", reading: "第一次读这台 Mac 上的会话记录，大约一分钟。",
    shown: "已经跳到它的标签。", resumed: "已经打开，接着原来的对话。", plain: "启动参数没有记录，用的是默认参数。", elsewhere: (app: string, tty: string) => "它已经开在" + (app ? " " + app + " 里" : "别的程序里") + (tty ? "（" + tty + "）" : "") + "，没有再开第二个。",
    gone: "没有这个会话。先查：shikigami sessions <词>", moved: (d: string) => "它的目录已经不在了：" + (d || "未知") + "。会话只能在原来的目录里打开。", args: "它启动时带了这个版本不认识的参数。要用默认参数打开，加 --plain。",
    unsure: "判断不了它是不是已经开着，所以没有打开。", blocked: "它开着，但 Rex 不让切换。请在 Rex 的 Settings > General > Client Info 打开 Remote Control。", failed: "没有成功", pinned: "置顶", follows: (c: string) => (/^oc_/.test(c) ? "跟进一个聊天" : "跟进「" + c + "」"), tabGone: "标签已经不在了" },
  ja: { none: "見つかりません。", hidden: (n: number) => "ほかに " + n + " 件を表示していません（スクリプトが実行したもの、ほとんど使っていないもの）。検索するか --all を付けてください。", older: (n: number) => "  … 以前のもの " + n + " 件: --all を付けてください", state: { working: "作業中", idle: "開いています", closed: "" }, waits: "あなたの返答待ち", background: "コマンドが実行中", reading: "この Mac のセッションを初めて読み込んでいます。1 分ほどかかります。",
    shown: "そのタブに切り替えました。", resumed: "同じ会話の続きとして開きました。", plain: " 起動オプションの記録がないため、標準のオプションを使いました。", elsewhere: (app: string, tty: string) => "すでに" + (app ? " " + app : "別のプログラム") + (tty ? "（" + tty + "）" : "") + " で開いています。二重には開いていません。",
    gone: "そのセッションはありません。検索: shikigami sessions <語句>", moved: (d: string) => "ディレクトリがなくなっています: " + (d || "不明") + "。セッションは開始した場所でしか開けません。", args: "このバージョンが知らないオプションで起動されていました。標準のオプションで開くには --plain を付けてください。",
    unsure: "すでに開いているか確認できないため、開いていません。", blocked: "開いていますが、Rex が外部からの切り替えを許可していません。Rex の Settings > General > Client Info で Remote Control をオンにしてください。", failed: "うまくいきませんでした", pinned: "固定", follows: (c: string) => (/^oc_/.test(c) ? "チャットを担当中" : "「" + c + "」を担当中"), tabGone: "タブがなくなっています" },
  es: { none: "No se encontró nada.", hidden: (n: number) => "Hay " + n + " más sin mostrar: las ejecutó un script o apenas se usaron. Búscalas o añade --all.", older: (n: number) => "  … " + n + " más antiguas: añade --all", state: { working: "trabajando", idle: "abierta", closed: "" }, waits: "te espera", background: "un comando sigue en marcha", reading: "Leyendo por primera vez las sesiones de este Mac. Tarda alrededor de un minuto.",
    shown: "Se cambió a su pestaña.", resumed: "Abierta de nuevo, con la misma conversación.", plain: " No se conocían sus opciones, así que lleva las habituales.", elsewhere: (app: string, tty: string) => "Ya está abierta en " + (app || "otro programa") + (tty ? " (" + tty + ")" : "") + ". No se abrió otra vez.",
    gone: "No existe esa sesión. Búscala con: shikigami sessions <palabras>", moved: (d: string) => "Su carpeta ya no está: " + (d || "desconocida") + ". Una sesión solo se puede abrir donde empezó.", args: "Se inició con una opción que esta versión no conoce. Para abrirla con las opciones habituales añade --plain.",
    unsure: "No se sabe si ya está abierta, así que no se abrió.", blocked: "Está abierta, pero Rex no deja que lo controlen. Activa Remote Control en Rex: Settings > General > Client Info.", failed: "No funcionó", pinned: "fijada", follows: (c: string) => (/^oc_/.test(c) ? "sigue un chat" : "sigue a " + c), tabGone: "la pestaña ya no está" },
};
const WEEK = 7 * 86_400_000;

/** `shikigami sessions [words]` and `shikigami open <id>` */
export async function cmdSessions(cmd: "sessions" | "open", args: string[], lang: Locale): Promise<number> {
  const t = TEXT[lang], json = args.includes("--json"), all = args.includes("--all"), rest = args.filter((a) => !a.startsWith("--"));
  process.umask(0o077);
  const s = new Sessions();
  if (args.includes("--index")) { try { setPriority(10); } catch { /* as it is */ } s.readAll(); return 0; }
  if (cmd === "open") {
    try {
      const got = await s.open(rest[0] ?? "", args.includes("--plain"));
      console.log(json ? JSON.stringify(got) : got.how === "elsewhere" ? t.elsewhere(got.app, got.tty) : got.how === "resumed" ? t.resumed + (got.plain ? t.plain : "") : t.shown);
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
  const { items, hidden } = await s.list(rest.join(" "), all);
  if (json) { console.log(JSON.stringify({ items: items.slice(0, all ? undefined : 200).map((p) => ({ ...p, last: new Date(p.last).toISOString() })), hidden })); return 0; }
  if (items.length === 0) console.log(t.none);
  const by = new Map<string, Shown[]>(), waits = items.filter((p) => p.waits);
  if (waits.length > 0) by.set(t.waits, waits); // first, whatever the project
  for (const p of items) if (!p.waits) by.set(p.project, [...(by.get(p.project) ?? []), p]);
  for (const [project, list] of by) {
    const recent = all || rest.length > 0 ? list.slice(0, all ? undefined : 30) : list.filter((p) => p.pinned || p.state !== "closed" || Date.now() - p.last < WEEK);
    if (recent.length === 0) continue;
    console.log(project);
    for (const p of recent) console.log("  " + p.id.slice(0, 8) + "  " + new Date(p.last).toLocaleString("sv").slice(5, 16) + "  " + [p.title, p.agent === "codex" ? "Codex" : "", p.waits ? p.project : t.state[p.state], p.background ? t.background : "", p.pinned ? t.pinned : "", p.chat && t.follows(p.chat)].filter(Boolean).join(" · "));
    if (list.length > recent.length) console.log(t.older(list.length - recent.length));
  }
  if (hidden > 0) console.log("\n" + t.hidden(hidden));
  return 0;
}