import { beforeEach, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { History, projectOf, type Roots } from "../src/sessions/history.ts";
import { running, Sessions, Trouble, type Deps } from "../src/sessions/index.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const U = (n: number) => n + "2222222-2222-4222-8222-222222222222", B = (n: number) => "block:00000000-0000-0000-0000-00000000000" + n;
const slug = (dir: string) => dir.replace(/[^a-zA-Z0-9]/g, "-");
let root: string, at: Roots, app: string, clock: number;
/** pid → what ps says after it: parent, terminal, command and environment. */
let ps: Record<number, string>, calls: string[][], killed: number[], deps: Deps;

const said = (type: "user" | "assistant", content: unknown, more: object = {}) =>
  JSON.stringify({ parentUuid: null, isSidechain: false, type, message: { role: type, content }, timestamp: new Date((clock += 1000)).toISOString(), cwd: app, entrypoint: "cli", ...(type === "user" ? { origin: { kind: "human" }, promptSource: "typed" } : {}), ...more }) + "\n";
const reply = (t: string) => said("assistant", [{ type: "text", text: t }]);
function talk(id: string, body: string, dir = app) {
  const folder = join(at.claude, "projects", slug(dir));
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, id + ".jsonl"), body);
  return join(folder, id + ".jsonl");
}
function runs(pid: number, id: string, more: { status?: string; env?: string; tty?: string; cwd?: string; entrypoint?: string } = {}) {
  mkdirSync(join(at.claude, "sessions"), { recursive: true });
  writeFileSync(join(at.claude, "sessions", pid + ".json"), JSON.stringify({ pid, sessionId: id, cwd: more.cwd ?? app, status: more.status ?? "idle", entrypoint: more.entrypoint ?? "cli" }));
  ps[pid] = "77 " + (more.tty ?? "ttys001") + " claude --verbose " + (more.env ?? "REX_BLOCK=" + B(pid));
}
beforeEach(() => {
  root = realpathSync(tempDir("sessions-")); app = join(root, "work", "app"); clock = Date.now() - 3_600_000;
  mkdirSync(app, { recursive: true });
  at = { claude: join(root, "claude"), codex: join(root, "codex"), db: join(root, "home", "sessions.sqlite") };
  ps = {}; calls = []; killed = [];
  deps = {
    env: { OCS_HOME: join(root, "ocs") }, roots: at, now: Date.now, mac: true, has: (p) => p === "rex", sleep: async () => {},
    start: async (pid) => ({ id: "", pid, cwd: app }), kill: (pid) => { killed.push(pid); delete ps[pid]; },
    look: (command, ...args) => {
      if (command.endsWith("lsof")) return "";
      if (args.includes("ppid=")) return Object.values(ps).map((l) => l.split(" ")[0]).join("\n");
      const only = args.includes("-p") ? args.at(-1)!.split(",").map(Number) : Object.keys(ps).map(Number);
      return only.filter((p) => ps[p]).map((p) => p + " " + ps[p]).join("\n");
    },
    run: async (...c) => {
      calls.push(c);
      if (c[1] === "session") return JSON.stringify({ sessions: [{ session_id: "session:1", label: "elsewhere" }] });
      if (c[1] === "block" && c[2] === "inspect") return JSON.stringify({ session_id: "session:of:" + c[3], block: { window_id: "window:1" } });
      if (c[1] === "new") return JSON.stringify({ initial_windows: [{ window_id: "window:9", block_ids: [B(9)] }] });
      return c[1] === "run" ? JSON.stringify({ window_id: "window:8", block_ids: [B(8)] }) : "";
    },
  };
});
const all = (q = "") => { const h = new History(at); h.glance(); h.read(); const l = h.list(q); h.close(); return l; };
const started = () => calls.filter((c) => c[1] === "run" || c[1] === "new" || (c.includes("Terminal") && c.length > 3) || c.includes("new-window"));
const trouble = async (p: Promise<unknown>) => { try { await p; return "none"; } catch (e) { return e instanceof Trouble ? e.code : String(e); } };

test("what is worth going back to is told by who typed and how much came of it", () => {
  talk(U(1), said("user", "修登录") + reply("好") + said("user", "再改一下"));
  talk(U(2), said("user", "现在几点") + reply("三点"));
  talk(U(3), said("user", "每天跑一次", { entrypoint: "sdk-cli", origin: undefined }) + Array.from({ length: 30 }, () => reply("在跑")).join(""));
  talk(U(4), said("user", "转来的活", { isMeta: true, origin: { kind: "peer" } }) + said("user", "<task-notification>", { origin: { kind: "task-notification" } }) + reply("收到"));
  talk(U(5), said("user", "做一个大改动") + Array.from({ length: 12 }, () => reply("在做")).join(""));
  talk(U(6), "");
  talk(U(7), said("user", "以前的写法", { origin: undefined, promptSource: undefined }) + said("user", "<command-name>/clear", { origin: undefined }) + said("user", "第二句", { origin: undefined }));
  const l = all();
  expect(l.filter((p) => p.worth).map((p) => p.id[0]).sort()).toEqual(["1", "5", "7"]);
  expect(l).toHaveLength(7);
});

test("title, directory and time come from the transcript; a name given by hand wins", () => {
  const file = talk(U(1), JSON.stringify({ type: "mode", mode: "x" }) + "\n" + said("user", "修  登录\n第二行", { cwd: app }) + said("user", "进子目录", { cwd: join(app, "sub") }));
  expect(all()[0]).toMatchObject({ title: "修 登录 第二行", dir: app, last: clock });
  appendFileSync(file, JSON.stringify({ type: "ai-title", aiTitle: "自动起的" }) + "\n");
  expect(all()[0]!.title).toBe("自动起的");
  appendFileSync(file, JSON.stringify({ type: "custom-title", customTitle: "登录改造" }) + "\n" + said("user", "继续"));
  expect(all()[0]).toMatchObject({ title: "登录改造", dir: app, last: clock });
  appendFileSync(file, JSON.stringify({ type: "ai-title", aiTitle: "又自动起的" }) + "\n");
  expect(all()[0]!.title).toBe("登录改造");
});

test("only what was added is read, a half-written line waits, and a deleted transcript is forgotten", () => {
  const file = talk(U(1), said("user", "第一句 苹果") + reply("香蕉"));
  const h = new History(at), row = () => (h as any).db.query("select at,typed,replies from sessions").get();
  h.read();
  const line = said("user", "橘子");
  appendFileSync(file, line.slice(0, 30));
  h.read();
  const before = row();
  expect(before.typed).toBe(1);
  appendFileSync(file, line.slice(30));
  h.read(); h.read();
  expect(row()).toEqual({ at: statSync(file).size, typed: 2, replies: 1 });
  expect(h.pending()).toBe(0);
  for (const q of ["苹果", "香蕉 橘子", "橘子 app", "2222222".slice(0, 0) + U(1).slice(0, 8)]) expect(h.list(q), q).toHaveLength(1);
  for (const q of ["葡萄", "橘子 葡萄", "100%", "苹_"]) expect(h.list(q), q).toHaveLength(0);
  writeFileSync(file, said("user", "重写过")); // shorter than before
  h.read();
  expect([row().typed, h.list("苹果").length]).toEqual([1, 0]);
  rmSync(file);
  h.read();
  expect(h.list()).toHaveLength(0);
  expect((h as any).db.query("select count(*) n from said").get().n).toBe(0);
  expect(statSync(at.db).mode & 0o077).toBe(0);
  h.close();
});

test("the output of tools is not searched", () => {
  talk(U(1), said("user", "看一下") + said("user", [{ type: "tool_result", content: "秘密内容" }], { toolUseResult: {} }) + said("user", "好了"));
  expect(all("秘密内容")).toHaveLength(0);
});

test("a worktree belongs to its repository, also once it is gone", () => {
  const tree = join(root, "work", "app-login");
  mkdirSync(join(app, ".git")); mkdirSync(join(tree, "src"), { recursive: true });
  writeFileSync(join(tree, ".git"), "gitdir: " + app + "/.git/worktrees/app-login\n");
  expect([projectOf(join(tree, "src")).dir, projectOf(join(app, ".claude", "worktrees", "x", "src")).dir, projectOf(join(root, "nowhere")).name]).toEqual([app, app, "nowhere"]);
});

test("what runs is told from the process, not from a note it left behind", () => {
  runs(1, U(1)); runs(2, U(2), { status: "busy", env: "TERM_PROGRAM=iTerm.app" }); runs(3, U(3)); delete ps[3];
  runs(4, U(4)); ps[4] = "1 ?? /usr/bin/vim";
  runs(5, U(5), { env: "REX_BLOCK=" + B(5) + " TMUX=/tmp/t,1,0 TMUX_PANE=%3" });
  runs(6, U(6), { env: "REX_BLOCK=" + B(1) + " --x REX_BLOCK=" + B(6) });
  expect(running(deps).sort((a, b) => a.pid - b.pid).map((r) => [r.pid, r.block, r.host, r.busy])).toEqual([[1, B(1), "", false], [2, undefined, "iTerm", true], [5, undefined, "tmux", false], [6, B(6), "", false]]);
  expect(() => running({ ...deps, look: () => null })).toThrow(Trouble);
});

test("an open session is shown where it is and never opened again", async () => {
  talk(U(1), said("user", "一")); talk(U(2), said("user", "二")); talk(U(3), said("user", "三"));
  runs(1, U(1)); runs(2, U(2), { env: "TERM_PROGRAM=Apple_Terminal" });
  ps[3] = "1 ttys009 claude --resume " + U(3); // one that left no note
  const s = new Sessions(deps);
  expect(await s.open(U(1).slice(0, 8))).toEqual({ how: "shown" });
  expect(calls).toContainEqual(["rex", "window", "focus", "window:1", "-s", "session:of:" + B(1)]);
  expect(await s.open("claude-" + U(2).slice(0, 8))).toEqual({ how: "elsewhere", app: "Terminal", tty: "ttys001" });
  expect(await s.open(U(3))).toMatchObject({ how: "elsewhere", tty: "ttys009" });
  expect(await trouble(new Sessions({ ...deps, look: () => null }).open(U(1)))).toBe("unsure");
  expect(started()).toEqual([]);
});

test("a closed one opens in its directory, beside a tab of the same project, once", async () => {
  talk(U(1), JSON.stringify({ type: "custom-title", customTitle: "登录改造" }) + "\n" + said("user", "一"));
  talk(U(2), said("user", "二")); runs(2, U(2));
  const s = new Sessions(deps), got = await Promise.all([s.open(U(1)), s.open(U(1)).catch((e) => e.code)]);
  expect(got).toContainEqual({ how: "resumed", plain: true });
  expect(started()).toEqual([["rex", "run", "-s", "session:of:" + B(2), "--focus=false", "--json", "--cwd", app, "--interactive", "--", "claude", "--resume", U(1)]]);
  expect(calls).toContainEqual(["rex", "window", "rename", "window:8", "-s", B(8), "--", "登录改造"]);
  await s.open(U(1)); // before it shows itself as running
  expect(started()).toHaveLength(1);
});

test("without a tab of the project: a Rex session with its name, else a new one", async () => {
  talk(U(1), said("user", "一")); talk(U(2), said("user", "二"));
  await new Sessions(deps).open(U(1));
  expect(started()[0]!.slice(0, 3)).toEqual(["rex", "new", "app"]);
  calls = [];
  const run = deps.run;
  await new Sessions({ ...deps, run: async (...c) => { const out = await run(...c); return c[1] === "session" ? JSON.stringify({ sessions: [{ session_id: "session:4", label: "app" }] }) : out; } }).open(U(2));
  expect(started()[0]!.slice(0, 4)).toEqual(["rex", "run", "-s", "session:4"]);
});

test("the options it had come back; one that is not known here is not dropped in silence", async () => {
  talk(U(1), said("user", "一")); talk(U(2), said("user", "二"));
  runs(1, U(1)); runs(2, U(2));
  const s = new Sessions({ ...deps, start: async (pid) => ({ id: U(pid), pid, cwd: app, ...(pid === 1 ? { args: ["--model", "opus"] } : {}) }) });
  await s.list();
  ps = {};
  expect(await s.open(U(1))).toEqual({ how: "resumed" });
  expect(started()[0]!.slice(-5)).toEqual(["claude", "--model", "opus", "--resume", U(1)]);
  expect(await trouble(s.open(U(2)))).toBe("args");
  expect(started()).toHaveLength(1);
  expect(await s.open(U(2), true)).toEqual({ how: "resumed", plain: true });
});

test("nothing opens somewhere else when the directory is gone", async () => {
  const tree = join(root, "work", "gone");
  talk(U(1), said("user", "一", { cwd: tree }), tree);
  const s = new Sessions(deps);
  expect(await trouble(s.open(U(1)))).toBe("moved");
  expect((await s.list("", true)).items[0]).toMatchObject({ missing: true });
  expect(await trouble(s.open(U(9)))).toBe("gone");
  expect(await trouble(s.open("../../x"))).toBe("gone");
  expect(started()).toEqual([]);
});

test("without Rex: tmux when someone looks at one, else the Mac's terminal", async () => {
  talk(U(1), said("user", "一")); talk(U(2), said("user", "二"));
  await new Sessions({ ...deps, has: () => false }).open(U(1));
  expect(started()).toEqual([["/usr/bin/open", "-a", "Terminal", join(root, "home", "open-" + U(1).slice(0, 8) + ".command")]]);
  calls = [];
  const run = deps.run;
  await new Sessions({ ...deps, has: (p) => p === "tmux", run: async (...c) => { await run(...c); return c[1] === "list-clients" ? "123\n" : ""; } }).open(U(2));
  expect(started()).toEqual([["tmux", "new-window", "-c", app, "-n", "二", "--", "claude", "--resume", U(2)]]);
});

test("closing: at once when idle, asked first when it works or follows a chat; the transcript stays", async () => {
  const file = talk(U(1), said("user", "一")); talk(U(2), said("user", "二")); talk(U(3), said("user", "三"));
  runs(1, U(1)); runs(2, U(2), { status: "busy" }); runs(3, U(3), { env: "TERM_PROGRAM=iTerm.app" });
  mkdirSync(join(root, "ocs"), { recursive: true });
  const s = new Sessions(deps);
  expect(s.closing(U(1)).why).toBeUndefined();
  expect(s.closing(U(2)).why).toBe("working");
  await s.close(U(1));
  expect(killed).toEqual([1]);
  // Something else still runs in that shell.
  expect(calls.some((c) => c[2] === "close")).toBeFalse();
  delete ps[3];
  await s.close(U(2));
  expect(calls).toContainEqual(["rex", "block", "close", B(2), "-s", B(2)]);
  expect(statSync(file).size).toBeGreaterThan(0);
  expect((await s.list("", true)).items.find((p) => p.id === U(1))).toMatchObject({ state: "closed" });
  expect(() => s.closing(U(1))).toThrow(Trouble);
});

test("the list hides what is not worth it, unless it runs, is pinned or was searched for", async () => {
  talk(U(1), said("user", "问一句 香蕉") + reply("答"));
  const s = new Sessions(deps); s.refresh();
  expect(await s.list()).toMatchObject({ items: [], hidden: 1 });
  expect((await s.list("香蕉")).items).toHaveLength(1);
  expect((await s.list("", true)).items).toHaveLength(1);
  s.history.pin(U(1), true);
  expect((await s.list()).items).toMatchObject([{ pinned: true, project: "app", state: "closed" }]);
  s.history.pin(U(1), false);
  runs(1, U(1));
  expect((await s.list()).items).toMatchObject([{ state: "idle", app: "Rex" }]);
});

test("a session is called what its tab is called, also after it closed", async () => {
  talk(U(1), said("user", "很长的第一句话") + reply("好") + said("user", "继续")); talk(U(2), said("user", "二") + said("user", "二"));
  runs(1, U(1)); runs(2, U(2));
  const run = deps.run, tab = (label: string, ...ids: number[]) => ({ window_id: "window:" + label, label, layers: [{ blocks: ids.map((n) => ({ block_id: B(n) })) }] });
  let windows = [tab("🟢 登录改造", 1), tab("Window 0a1b2c", 2)];
  deps.run = async (...c) => (c[1] === "window" && c[2] === "list" ? JSON.stringify({ windows }) : run(...c));
  const s = new Sessions({ ...deps, now: () => (clock += 60_000) }); s.refresh();
  const names = async (q = "") => (await s.list(q)).items.map((p) => p.title).sort();
  expect(await names()).toEqual(["二", "登录改造"]);
  windows = [tab("两个窗格", 1, 2)];
  expect(await names()).toEqual(["二", "登录改造"]);
  ps = {};
  expect(await names("登录")).toEqual(["登录改造"]);
});

test("Codex: its own titles, no subagents, resumed its own way", async () => {
  const { Database } = await import("bun:sqlite");
  const dir = join(at.codex, "sessions", "2026", "01", "02"); mkdirSync(dir, { recursive: true });
  const m = (role: string, text: string) => JSON.stringify({ timestamp: new Date((clock += 1000)).toISOString(), type: "response_item", payload: { type: "message", role, content: [{ type: "input_text", text }] } }) + "\n";
  const file = (n: number) => join(dir, "rollout-2026-01-02T10-00-00-" + U(n) + ".jsonl");
  writeFileSync(file(1), m("user", "<environment_context>") + m("user", "查一下账单") + m("assistant", "好") + m("user", "再查"));
  writeFileSync(file(2), m("user", "子任务"));
  const db = new Database(join(at.codex, "state_5.sqlite"), { create: true });
  db.exec("create table threads(id,cwd,title,first_user_message,source,thread_source,archived,name)");
  db.query("insert into threads values(?,?,?,?,?,?,?,?)").run(U(1), app, "账单", "查一下账单", "cli", "user", 0, null);
  db.query("insert into threads values(?,?,?,?,?,?,?,?)").run(U(2), app, "", "", '{"subagent":{}}', "subagent", 0, null);
  db.close();
  const s = new Sessions(deps); s.refresh();
  expect((await s.list()).items).toMatchObject([{ id: U(1), agent: "codex", title: "账单", worth: true }]);
  await s.open(U(1));
  expect(started()[0]!.slice(-4)).toEqual(["--", "codex", "resume", U(1)]);
  const held = new Sessions({ ...deps, look: (c, ...a) => (c.endsWith("lsof") ? "p7\nn" + file(1) + "\n" : a.includes("-p") ? "7 1 ttys003 codex resume" : "") });
  expect((await held.list()).items[0]).toMatchObject({ state: "idle" });
  expect(held.closing(U(1)).why).toBe("unknown");
});

test("one that stands at a question is told apart from one that works, and from one with a command left running", async () => {
  for (const [n, status] of [[1, "waiting"], [2, "busy"], [3, "shell"], [4, "idle"]] as const) { talk(U(n), said("user", "第" + n)); runs(n, U(n), { status }); }
  const s = new Sessions(deps); s.refresh();
  const by = Object.fromEntries((await s.list("", true)).items.map((p) => [p.id[0], [p.state, p.waits, p.background]]));
  expect(by).toEqual({ 1: ["working", true, false], 2: ["working", false, false], 3: ["idle", false, true], 4: ["idle", false, false] });
  // Closing any of the first three would lose something.
  expect([1, 2, 3, 4].map((n) => s.closing(U(n)).why)).toEqual(["working", "working", "working", undefined]);
});
