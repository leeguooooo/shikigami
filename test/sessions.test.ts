import { beforeEach, expect, test } from "bun:test";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, utimesSync, renameSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { asksFirst, History, projectOf, type Roots } from "../src/sessions/history.ts";
import { knowers, lastTyped, terms } from "../src/sessions/near.ts";
import { running, Sessions, Trouble, type Deps } from "../src/sessions/index.ts";
import { taskSession } from "../src/sessions/task.ts";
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

test("a directory that cannot be read for a moment takes nothing out of the list; a deleted transcript goes", async () => {
  if (process.platform === "win32" || process.getuid?.() === 0) return;
  const file = talk(U(1), said("user", "苹果")), day = join(at.codex, "sessions", "2026", "12", "01");
  talk(U(2), said("user", "香蕉"));
  mkdirSync(day, { recursive: true });
  writeFileSync(join(day, "rollout-" + U(3) + ".jsonl"), "");
  mkdirSync(join(at.codex, "sessions", "2026", "12", "02"));
  writeFileSync(join(at.codex, "sessions", "2026", "12", "02", "rollout-" + U(4) + ".jsonl"), "");
  const s = new Sessions(deps), h = s.history, ids = () => h.list().map((p) => p.id[0]).sort();
  h.read();
  expect(ids()).toEqual(["1", "2", "3", "4"]);
  const closed = [join(file, ".."), day];
  for (const d of closed) chmodSync(d, 0o000);
  try {
    h.pending(); h.glance(); h.read();
    expect(ids()).toEqual(["1", "2", "3", "4"]);
    expect(h.list("苹果")).toHaveLength(1);
    expect((await s.list()).old).toBe(true);
  } finally { for (const d of closed) chmodSync(d, 0o755); }
  appendFileSync(file, said("user", "橘子"));
  h.read();
  expect(h.list("橘子")).toHaveLength(1);
  expect((await s.list()).old).toBe(false);
  rmSync(file); rmSync(join(day, "rollout-" + U(3) + ".jsonl"));
  h.pending();
  expect(ids()).toEqual(["2", "4"]);
  h.close();
});

test("a transcript that was written anew is read anew: same length, shorter, longer, or another file in its place", () => {
  const title = (t: string) => JSON.stringify({ type: "custom-title", customTitle: t }) + "\n", recap = (t: string) => JSON.stringify({ type: "system", subtype: "away_summary", content: t, timestamp: new Date(clock).toISOString() }) + "\n";
  let tick = 0;
  const put = (body: string, how: "over" | "place" = "over") => { const to = how === "over" ? file : file + ".new"; writeFileSync(to, body); utimesSync(to, new Date(), new Date(Date.now() + 5_000 * ++tick)); if (how === "place") renameSync(to, file); };
  const file = talk(U(1), title("QQOLD") + said("user", "苹果") + recap("old work")), h = new History(at), now = () => { h.read(); return h.list()[0]!; }, doing = () => h.doing(U(1), Date.now(), true)?.text;
  expect(now()).toMatchObject({ title: "QQOLD" });
  expect(doing()).toBe("old work");
  expect(h.statuses(U(1)).map((x) => x.text)).toEqual(["old work"]);
  put(title("QQNEW") + said("user", "香蕉") + recap("new work"));
  expect(h.pending()).toBe(statSync(file).size);
  expect(now()).toMatchObject({ title: "QQNEW" });
  expect([h.list("苹果").length, h.list("QQOLD").length, h.list("香蕉").length]).toEqual([0, 0, 1]);
  expect(doing()).toBe("new work");
  expect(h.statuses(U(1)).map((x) => x.text)).toEqual(["new work"]);
  put(said("user", "梨"));
  expect(now().title).toBe("梨"); // no title of the text before
  expect(h.list("香蕉")).toHaveLength(0);
  const longer = title("LONG") + Array.from({ length: 5 }, (_, i) => said("user", "葡萄" + i)).join("") + recap("long work");
  put(longer);
  expect(now()).toMatchObject({ title: "LONG" });
  expect(h.list("梨")).toHaveLength(0);
  expect(doing()).toBe("long work");
  put(longer.replaceAll("葡萄", "西瓜"), "place");
  now();
  expect([h.list("葡萄").length, h.list("西瓜").length]).toEqual([0, 1]);
  // Added to, it is still only read on, and half a line waits.
  const line = said("user", "橘子"), at0 = statSync(file).size;
  appendFileSync(file, line.slice(0, 30));
  now();
  expect((h as any).db.query("select at from sessions").get().at).toBe(at0);
  appendFileSync(file, line.slice(30));
  now();
  expect((h as any).db.query("select typed from sessions").get().typed).toBe(6);
  expect(h.list("橘子")).toHaveLength(1);
  h.close();
});

test("Claude Code's summary is found whatever the order of its fields, and not that of a side conversation", () => {
  const at0 = new Date(clock).toISOString(), more = { subtype: "away_summary", content: "useful summary", timestamp: at0 };
  talk(U(1), JSON.stringify({ type: "system", ...more }) + "\n");
  talk(U(2), JSON.stringify({ ...more, type: "system" }) + "\n");
  talk(U(3), JSON.stringify({ type: "system", isSidechain: true, ...more }) + "\n");
  const h = new History(at);
  h.read();
  expect([1, 2, 3].map((n) => { const d = h.doing(U(n)); return [d?.from, d?.text]; })).toEqual([["summary", "useful summary"], ["summary", "useful summary"], ["", ""]]);
  h.close();
});

test("typing asks for one look at the transcripts, and the words may come in any order", async () => {
  for (let i = 1; i < 8; i++) talk(U(i), said("user", "苹果 " + (i % 2 ? "香蕉" : "橘子") + " 第" + i + "号") + said("user", "再来"));
  let now = Date.now(), looks = 0;
  const s = new Sessions({ ...deps, now: () => now }), h = s.history as any, stale = h.stale.bind(h);
  h.stale = () => { looks++; return stale(); };
  const ask = async (q: string, most?: number) => { s.refresh(); return s.list(q, false, most); };
  const found = async (q: string) => (await ask(q)).items.map((p) => p.id[0]).join("");
  expect([await found("苹"), await found("苹果"), await found("苹果 香蕉"), await found("香蕉 苹果"), await found("第3号 苹果 香蕉"), await found("苹果 没有")]).toEqual(["7654321", "7654321", "7531", "7531", "3", ""]);
  expect(looks).toBe(1);
  expect(await ask("苹果", 3)).toMatchObject({ more: 4, hidden: 0, items: [{ id: U(7) }, { id: U(6) }, { id: U(5) }] });
  talk(U(8), said("user", "苹果 葡萄"));
  now += 1_500;
  expect(await found("葡萄")).toBe("8");
  expect(looks).toBe(2);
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
  expect([projectOf(join(tree, "src")).dir, projectOf(join(app, ".claude", "worktrees", "x", "src")).dir, projectOf(app + "-old-look").dir, projectOf(join(root, "nowhere")).name]).toEqual([app, app, app, "nowhere"]);
});

test("where macOS would ask the user, a project goes by its path and nothing is looked at", () => {
  const docs = "/Users/ann/Documents";
  expect([docs, docs + "/shop", docs.toLowerCase() + "/shop", "/Users/ann/Desktop/x", "/Users/ann/Downloads/x"].map((d) => asksFirst(d, "/Users/ann", true))).toEqual([true, true, true, true, true]);
  expect([docs + "-old/shop", "/Users/ann/code/Documents/shop", "/Users/bob/Documents/shop"].map((d) => asksFirst(d, "/Users/ann", true))).toEqual([false, false, false]);
  expect(asksFirst(docs + "/shop", "/Users/ann", false)).toBeFalse();
  // There is a repository above, and looking would have found it.
  mkdirSync(join(app, ".git")); mkdirSync(join(app, "src"), { recursive: true });
  expect([projectOf(join(app, "src"), true).dir, projectOf(join(app, ".claude", "worktrees", "x", "lib"), true).dir]).toEqual([join(app, "src"), app]);
});

test("what runs is told from the process, not from a note it left behind", () => {
  runs(1, U(1)); runs(2, U(2), { status: "busy", env: "TERM_PROGRAM=iTerm.app" }); runs(3, U(3)); delete ps[3];
  runs(4, U(4)); ps[4] = "1 ?? /usr/bin/vim";
  runs(5, U(5), { env: "REX_BLOCK=" + B(5) + " TMUX=/tmp/t,1,0 TMUX_PANE=%3" });
  runs(6, U(6), { env: "REX_BLOCK=" + B(1) + " --x REX_BLOCK=" + B(6) });
  expect(running(deps).sort((a, b) => a.pid - b.pid).map((r) => [r.pid, r.block, r.host, r.busy])).toEqual([[1, B(1), "", false], [2, undefined, "iTerm", true], [5, undefined, "tmux", false], [6, B(6), "", false]]);
  expect(() => running({ ...deps, look: () => null })).toThrow(Trouble);
  runs(7, U(7), { env: "TERM_PROGRAM=ghostty __CFBundleIdentifier=com.cmuxterm.app" });
  expect(running(deps).find((r) => r.pid === 7)!.host).toBe("cmux");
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

test("for another Mac a session is found or opened, and nothing here comes to the front", async () => {
  for (const n of [1, 2, 3, 4]) talk(U(n), said("user", "第" + n));
  runs(1, U(1)); runs(2, U(2), { env: "TERM_PROGRAM=Apple_Terminal" }); runs(3, U(3), { env: "TMUX=/tmp/t,1,0 TMUX_PANE=%3" });
  ps[123] = "1 ttys002 tmux attach REX_BLOCK=" + B(5);
  const run = deps.run, s = new Sessions({ ...deps, run: async (...c) => { const out = await run(...c); return c.includes("list-clients") ? "123\n" : out; } });
  expect(await s.openThere(U(1))).toEqual({ how: "there", block: B(1) });
  expect(await s.openThere(U(2))).toEqual({ how: "elsewhere", app: "Terminal", tty: "ttys001" });
  expect(await s.openThere(U(3))).toEqual({ how: "there", block: B(5) });
  expect(started()).toEqual([]);
  // A closed one is opened once, and its tab is told each time.
  expect(await s.openThere(U(4))).toEqual({ how: "there", block: B(8) });
  expect(await s.openThere(U(4))).toEqual({ how: "there", block: B(8) });
  expect(started()).toHaveLength(1);
  expect(calls.some((c) => c.includes("session.select") || c.includes("focus") || c[0] === "open")).toBeFalse();
  // Without Rex it would open in a terminal that nobody sees.
  calls = []; ps = {};
  talk(U(5), said("user", "第5"));
  expect(await new Sessions({ ...deps, has: () => false }).openThere(U(5))).toEqual({ how: "elsewhere", app: "", tty: "" });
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

test("without Rex a session opens in the terminal it was in, else in the one used last", async () => {
  for (const n of [1, 2, 3]) talk(U(n), said("user", "一" + n));
  runs(1, U(1), { env: "TERM_PROGRAM=iTerm.app", tty: "ttys001" }); runs(2, U(2), { env: "TERM_PROGRAM=ghostty", tty: "ttys002" });
  const run = deps.run, d: Deps = { ...deps, has: (p) => p === "tmux", run: async (...c) => { await run(...c); return c[1] === "list-clients" ? null : ""; } }, s = new Sessions(d);
  await s.list();
  ps = {}; calls = [];
  const inside = () => calls.flatMap((c) => (c[0] === "/usr/bin/osascript" ? [/application "(\w+)"/.exec(c[2]!)![1]] : c[1] === "-a" && c.length > 3 ? ["file in " + c[2]] : []));
  for (const n of [1, 2, 3]) await s.open(U(n));
  expect(calls.find((c) => c[0] === "/usr/bin/osascript")!.at(-1)).toBe("'" + join(root, "home", "open-" + U(1).slice(0, 8) + ".command") + "'");
  expect(inside()).toEqual(["iTerm", "Ghostty", "Ghostty"]);
  // Not allowed, and then not on this Mac any more.
  talk(U(5), said("user", "五")); calls = [];
  await new Sessions({ ...d, run: async (...c) => { await run(...c); return c[0] === "/usr/bin/osascript" || c[1] === "list-clients" ? null : ""; } }).open(U(5));
  expect(inside()).toEqual(["Ghostty", "file in Ghostty"]);
  talk(U(4), said("user", "四")); calls = [];
  await new Sessions({ ...d, run: async (...c) => { await run(...c); return c[0] === "/usr/bin/osascript" || c[2] === "Ghostty" || c[1] === "list-clients" ? null : ""; } }).open(U(4));
  expect(inside()).toEqual(["Ghostty", "file in Ghostty", "file in Terminal"]);
});

test.skipIf(process.platform === "win32")("a task gets a new session in the terminal the user's sessions run in; with Rex, or Codex, ocs opens it", async () => {
  const bin = tempDir("sessions-ocs-"), env = { PATH: bin + ":/usr/bin:/bin" };
  writeFileSync(join(bin, "ocs"), '#!/bin/sh\necho "$@" > "' + bin + '/said"\necho \'{"address":"x-1"}\'\n', { mode: 0o755 });
  const run = deps.run, d: Deps = { ...deps, has: () => false }, asked = () => { const f = join(bin, "said"), x = existsSync(f) ? readFileSync(f, "utf8").trim() : ""; rmSync(f, { force: true }); return x; };
  const open = (more: Partial<Deps> = {}, ai?: "claude" | "codex") => { calls = []; return taskSession("修登录", "先看 README", app, env, ai, new Sessions({ ...d, ...more })) as Promise<{ address: string }>; };
  // Nothing was seen yet: the Mac's own.
  expect((await open()).address).toMatch(/^claude-[0-9a-f]{8}$/);
  expect(calls.at(-1)!.slice(0, 3)).toEqual(["/usr/bin/open", "-a", "Terminal"]);
  // Nobody has opened the list: what runs is looked at now, and the session used last counts.
  talk(U(2), said("user", "二")); talk(U(1), said("user", "一"));
  runs(1, U(1), { env: "TERM_PROGRAM=ghostty", tty: "ttys001" }); runs(2, U(2), { env: "TERM_PROGRAM=iTerm.app", tty: "ttys002" });
  const { address } = await open({}, "claude"), script = calls.at(-1)!.at(-1)!.slice(1, -1);
  expect(calls.at(-1)![2]).toContain('application "Ghostty"');
  expect(readFileSync(script, "utf8")).toContain("exec claude --session-id " + address.slice(7));
  expect(readFileSync(script, "utf8")).toContain("cd " + app + " && ");
  expect(readFileSync(script, "utf8")).toContain("'先看 README'");
  expect(asked()).toBe("");
  for (const [more, ai, via] of [[{}, "codex", " --via ghostty"], [{ has: (p: string) => p === "rex" }, undefined, ""], [{ mac: false }, "claude", ""]] as const) {
    expect(await open(more, ai)).toEqual({ address: "x-1" });
    expect(asked()).toBe("spawn " + app + (ai ? " --host " + ai : "") + via + " --no-report --json --title 修登录 -- 先看 README");
  }
  // Rex gives no answer. Its server decides: it is there, it is not, or that cannot be told.
  const silent = (servers: string | null) => open({ has: (p) => p === "rex", run: async (...c) => { await run(...c); return c[0] === "rex" ? null : ""; }, look: (...c) => (c.includes("-xww") ? servers : deps.look(...c)) });
  for (const servers of ["-zsh\n/Users/x/Library/Application Support/Rex Server.app/Contents/MacOS/rex server run --listen unix:///x\n", null]) {
    expect(await silent(servers)).toEqual({ address: "x-1" });
    expect(asked()).toStartWith("spawn " + app);
  }
  expect((await silent("-zsh\nrex server logs\nvim /x/rex server running.md\n")).address).toMatch(/^claude-/);
  expect(asked()).toBe("");
});

test("Terminal, iTerm and Ghostty show the tab with its tty; without an answer the program comes to the front", async () => {
  for (const n of [1, 2, 3, 4]) talk(U(n), said("user", "一" + n));
  ["Apple_Terminal", "iTerm.app", "ghostty", "WarpTerminal"].forEach((t, i) => runs(i + 1, U(i + 1), { env: "TERM_PROGRAM=" + t, tty: "ttys00" + (i + 1) }));
  let said_: string | null = "shown\n";
  const s = new Sessions({ ...deps, run: async (...c) => { calls.push(c); return c[0] === "/usr/bin/osascript" ? said_ : ""; } });
  for (const n of [1, 2, 3]) expect(await s.open(U(n))).toEqual({ how: "shown" });
  expect(await s.open(U(4))).toEqual({ how: "elsewhere", app: "Warp", tty: "ttys004" });
  expect(calls.filter((c) => c[0] === "/usr/bin/osascript").map((c) => c.at(-1))).toEqual(["/dev/ttys001", "/dev/ttys002", "/dev/ttys003"]);
  said_ = null; // not allowed
  expect(await s.open(U(2))).toEqual({ how: "elsewhere", app: "iTerm", tty: "ttys002" });
  expect(calls.at(-1)).toEqual(["/usr/bin/open", "-a", "iTerm"]);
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

test("a subject finds the open session that works on it, the one used last if two do, and a closed one only without them", async () => {
  const gateway = join(root, "work", "gateway"), shop = join(root, "work", "shop");
  for (const d of [gateway, shop]) mkdirSync(join(d, ".git"), { recursive: true });
  const work = (n: number, text: string, dir: string) => talk(U(n), said("user", text, { cwd: dir }) + reply("好") + said("user", "继续", { cwd: dir }), dir);
  work(1, "网关超时排查", gateway); work(2, "网关限流", gateway); work(3, "首页改版", shop); work(4, "会员积分规则", shop);
  runs(1, U(1), { cwd: gateway }); runs(2, U(2), { cwd: gateway }); runs(3, U(3), { cwd: shop });
  const ask = async (q: string, skip: string[] = []) => (await knowers(q, skip, deps)).map((k) => k.address + (k.closed ? " closed" : ""));
  expect(await ask("gateway 又报错了")).toEqual(["claude-22222222", "claude-12222222"]);
  expect((await ask("网关超时是怎么回事"))[0]).toBe("claude-12222222");
  expect(await ask("首页什么时候改版", [U(3)])).toEqual([]);
  expect(await ask("会员积分怎么算")).toEqual(["claude-42222222 closed"]);
  expect(await ask("大家中午吃什么")).toEqual([]);
  expect(await ask("https://example.com/gateway")).toEqual([]);
  expect([...terms("看下 Login-API 的问题")]).toContain("login");
});

test("a tab opens beside the session the user typed in last", async () => {
  talk(U(1), said("user", "修登录")); talk(U(2), said("user", "改首页"));
  appendFileSync(join(at.claude, "projects", slug(app), U(1) + ".jsonl"), said("user", "[ocs] 转来的话", { origin: { kind: "peer" } }));
  runs(1, U(1)); runs(2, U(2)); runs(3, U(3), { env: "TERM_PROGRAM=ghostty" });
  expect(lastTyped(deps)).toBe(B(2));
  ps = {};
  expect(lastTyped(deps)).toBeUndefined();
});

test("a closed session can be opened without taking the screen", async () => {
  talk(U(1), said("user", "修登录") + reply("好"));
  await new Sessions(deps).open(U(1), true, true);
  expect(started()).toHaveLength(1);
  expect(calls.some((c) => c.includes("session.select") || c.includes("focus"))).toBeFalse();
});

test("a closed Codex group resumes by its hashed OCS address with its matching local profile", async () => {
  const { Database } = await import("bun:sqlite");
  const dir = join(at.codex, "sessions");
  mkdirSync(dir, { recursive: true });
  const db = new Database(join(at.codex, "state_5.sqlite"), { create: true });
  db.exec("create table threads(id,cwd,title,first_user_message,source,thread_source,archived,name)");
  const context = (id: string) => JSON.stringify({ type: "turn_context", payload: { active_permission_profile: { id } } }) + "\n";
  for (const id of [U(1), U(2), U(3)]) {
    db.query("insert into threads values(?,?,?,?,?,?,?,?)").run(id, app, "Notes", "", "cli", "user", 0, null);
    writeFileSync(join(dir, "rollout-" + id + ".jsonl"), context("old") + context(id === U(2) ? "../desk" : "desk") + JSON.stringify({ type: "event_msg", payload: "x".repeat(70000) }) + "\n");
  }
  db.close();
  writeFileSync(join(at.codex, "desk.config.toml"), 'default_permissions = "desk"\n[permissions.desk.filesystem]\n":root" = "read"\n');
  const s = new Sessions(deps); s.refresh();
  expect(await trouble(s.open("codex-12222222"))).toBe("gone");
  expect(s.one("codex-de08bff7").id).toBe(U(1));
  expect(await s.open("codex-de08bff7")).toEqual({ how: "resumed" });
  expect(started()[0]!.slice(-6)).toEqual(["--", "codex", "-p", "desk", "resume", U(1)]);
  await s.open(U(2));
  expect(started()[1]!.slice(-4)).toEqual(["--", "codex", "resume", U(2)]);
  writeFileSync(join(at.codex, "desk.config.toml"), 'default_permissions = "other"\n[permissions.desk.filesystem]\n":root" = "read"\n');
  await s.open(U(3));
  expect(started()[2]!.slice(-4)).toEqual(["--", "codex", "resume", U(3)]);
  s.history.close();
});

test("a closed Codex session is offered by the address that opens it", async () => {
  const { larkMessages } = await import("../src/platforms/lark/i18n.ts");
  const says = (owner: string) => /shikigami open (\S+)/.exec(larkMessages("en").senderGone(owner))?.[1];
  expect([says("codex-de08bff7"), says("claude-1a2b3c4d"), says("hermes-1a2b3c4d")]).toEqual(["codex-de08bff7", "1a2b3c4d", undefined]);
});

test("a Codex desktop or IDE session is found by its hashed OCS address, while subagents stay out", async () => {
  const { Database } = await import("bun:sqlite");
  const { codexAddress } = await import("../src/sessions/address.ts");
  const dir = join(at.codex, "sessions");
  mkdirSync(dir, { recursive: true });
  const m = (role: string, text: string) => JSON.stringify({ timestamp: new Date((clock += 1000)).toISOString(), type: "response_item", payload: { type: "message", role, content: [{ type: "input_text", text }] } }) + "\n";
  writeFileSync(join(dir, "rollout-" + U(1) + ".jsonl"), m("user", "查一下对账") + m("assistant", "好"));
  writeFileSync(join(dir, "rollout-" + U(2) + ".jsonl"), m("user", "子任务"));
  const db = new Database(join(at.codex, "state_5.sqlite"), { create: true });
  db.exec("create table threads(id,cwd,title,first_user_message,source,thread_source,archived,name)");
  db.query("insert into threads values(?,?,?,?,?,?,?,?)").run(U(1), app, "账单核对", "查一下对账", "vscode", "user", 0, null);
  db.query("insert into threads values(?,?,?,?,?,?,?,?)").run(U(2), app, "子代理", "子任务", '{"subagent":{}}', "subagent", 0, null);
  db.close();
  const h = new History(at);
  h.read();
  expect(h.find(codexAddress(U(1)))).toMatchObject([{ id: U(1), title: "账单核对" }]);
  expect(h.doing(codexAddress(U(1)))).toMatchObject({ id: U(1), title: "账单核对" });
  expect(h.find(codexAddress(U(2)))).toEqual([]);
  h.close();
});

test("one that said it waits for the user is listed with its words; one that another session opened only after ten minutes", async () => {
  const says = (min: number) => JSON.stringify({ type: "assistant", timestamp: new Date(Date.now() - min * 60_000).toISOString(), message: { role: "assistant", content: [{ type: "text", text: "好了。\n\n[ocs-status: needs-user] 选一种分页" }] } }) + "\n";
  for (const [n, min] of [[1, 2], [2, 2], [3, 11], [4, 2]] as const) { talk(U(n), said("user", "第" + n) + says(min)); runs(n, U(n), n === 4 ? { status: "busy" } : {}); }
  const run = deps.run;
  deps.run = async (...c) => (c[0] === "ocs" ? JSON.stringify([2, 3].map((n) => ({ address: "claude-" + U(n).slice(0, 8), spawner: "claude-aaaaaaaa" }))) : run(...c));
  const s = new Sessions(deps); s.refresh();
  expect((await s.awaits()).map((a) => [a.id, a.text]).sort()).toEqual([1, 3].map((n) => ["claude-" + U(n).slice(0, 8), "选一种分页"]));
  const by = Object.fromEntries((await s.list("", true)).items.map((p) => [p.id[0], [p.waits, p.asks]]));
  expect(by).toEqual({ 1: [true, "选一种分页"], 2: [false, undefined], 3: [true, "选一种分页"], 4: [false, undefined] });
});
