import { expect, test } from "bun:test";
import { mkdirSync, realpathSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { argvOf, keptArgs, reopen, startOf, transcript, type ReopenDeps, type Start } from "../src/platforms/lark/reopen.ts";
import { markTabs, type Restore, type Tab, type TabDeps, type Tabs } from "../src/platforms/lark/tabs.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const U = (n: number) => n + "1111111-1111-4111-8111-111111111111", A = (n: number) => "claude-" + n + "1111111";
const B = (n: number) => "block:00000000-0000-0000-0000-00000000000" + n;

test("the same options again, without the first prompt or the choice of conversation", () => {
  expect(keptArgs(["--name", "desk", "--strict-mcp-config", "--mcp-config", "/a b.json", "--settings", "/s.json", "--add-dir", "/x", "/y", "--permission-mode", "auto", "do it"]))
    .toEqual(["--name", "desk", "--strict-mcp-config", "--mcp-config", "/a b.json", "--settings", "/s.json", "--add-dir", "/x", "/y", "--permission-mode", "auto"]);
  expect(keptArgs(["--resume", U(1), "-c", "--fork-session", "--session-id=" + U(2), "--model=opus", "--", "--verbose"])).toEqual(["--model=opus"]);
  expect(keptArgs(["-r", "--verbose"])).toEqual(["--verbose"]);
  expect(keptArgs(["--new-limit", "hi"])).toBeUndefined();
  expect(keptArgs(["-p", "hi"])).toBeUndefined();
});

test("a running process gives its arguments one by one", async () => {
  const child = Bun.spawn(["/bin/sh", "-c", "sleep 20; :", "two words", "", "中文\nline"]);
  await Bun.sleep(100);
  expect(await argvOf(child.pid)).toEqual(["/bin/sh", "-c", "sleep 20; :", "two words", "", "中文\nline"]);
  child.kill();
  expect(await argvOf(2 ** 30)).toBeNull();
});

test("the start is read from Claude's own files, with the directory the conversation began in", async () => {
  const home = tempDir("reopen-home-"), dir = join(home, ".claude", "projects", "-work-app");
  mkdirSync(join(home, ".claude", "sessions"), { recursive: true }); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, U(1) + ".jsonl"), JSON.stringify({ cwd: "/work/app" }) + "\n");
  const note = (more = {}) => writeFileSync(join(home, ".claude", "sessions", process.pid + ".json"), JSON.stringify({ pid: process.pid, sessionId: U(1), cwd: "/work/app/sub", kind: "interactive", ...more }));
  note();
  expect(transcript(U(1), home)).toBe(join(dir, U(1) + ".jsonl"));
  // This process is not Claude: known, but not to be started again.
  expect(await startOf(process.pid, undefined, home)).toEqual({ id: U(1), pid: process.pid, cwd: "/work/app" });
  note({ kind: "print" });
  expect(await startOf(process.pid, undefined, home)).toBeNull();
  expect(transcript("../../x", home)).toBeNull();
});

function setup() {
  const env = { OCS_HOME: tempDir("reopen-ocs-") }, cwd = realpathSync(tempDir("reopen-app-"));
  mkdirSync(join(env.OCS_HOME, "lark"), { recursive: true });
  const calls: string[][] = [];
  const at = { sessions: [{ session_id: "session:1", label: "app" }], live: {} as Record<string, number> | null, fail: "", file: true };
  const deps: ReopenDeps = {
    live: async () => at.live && new Map(Object.entries(at.live)), blockOf: (pid) => B(pid), sessionOf: () => ({ cwd }), transcript: () => (at.file ? "x" : null),
    run: async (...c) => {
      calls.push(c);
      if (at.fail === c[1]) return null;
      if (c[1] === "session") return JSON.stringify({ sessions: at.sessions });
      if (c[1] === "new") return JSON.stringify({ session_id: "session:9", initial_windows: [{ window_id: "window:9", block_ids: [B(9)] }] });
      return JSON.stringify({ window_id: "window:8", block_ids: [B(8)] });
    },
  };
  const tab: Tab = { misses: 3, gone: true, start: { id: U(1), pid: 1, cwd, args: ["--model", "opus"] }, place: { session: "session:1", label: "app" }, name: "登录联调" };
  return { env, calls, at, deps, tab, cwd, lock: join(env.OCS_HOME, "lark", "reopen-" + A(1) + ".lock") };
}

test("the same conversation opens in a tab beside the old one, once", async () => {
  const s = setup();
  expect(await Promise.all([reopen(A(1), s.tab, "群", s.env, s.deps), reopen(A(1), s.tab, "群", s.env, s.deps)])).toContain(B(8));
  const opened = s.calls.filter((c) => c[1] === "run");
  expect(opened).toEqual([["rex", "run", "-s", "session:1", "--focus=false", "--json", "--cwd", s.cwd, "--interactive", "--", "claude", "--model", "opus", "--resume", U(1)]]);
  expect(s.calls.at(-1)).toEqual(["rex", "window", "rename", "window:8", "-s", B(8), "--", "登录联调"]);
  expect(await reopen(A(1), s.tab, "群", s.env, s.deps)).toBe(B(8)); // a second tap goes to the new tab
  utimesSync(s.lock, 1, 1);
  await reopen(A(1), s.tab, "群", s.env, s.deps);
  expect(s.calls.filter((c) => c[1] === "run")).toHaveLength(2);
});

test("after a restart of Rex: the session with the old name, else its project, else a new one", async () => {
  const where = async (change: (s: ReturnType<typeof setup>) => void) => { const s = setup(); change(s); await reopen(A(1), s.tab, "群", s.env, s.deps); return s.calls.find((c) => c[1] === "run" || c[1] === "new")!.slice(1, 4); };
  expect(await where((s) => { s.at.sessions = [{ session_id: "session:5", label: "app" }]; })).toEqual(["run", "-s", "session:5"]);
  expect(await where((s) => { s.at.sessions = []; s.at.live = { [A(4)]: 4 }; })).toEqual(["run", "-s", B(4)]);
  expect(await where((s) => { s.at.sessions = []; })).toEqual(["new", "app", "--json"]);
});

test("nothing opens when the session runs, cannot be judged or cannot be restored; a failure can be tried again", async () => {
  const none = async (change: (s: ReturnType<typeof setup>) => void) => { const s = setup(); change(s); const got = await reopen(A(1), s.tab, "群", s.env, s.deps); expect(s.calls.filter((c) => c[1] === "run")).toEqual([]); return got; };
  expect(await none((s) => { s.at.live = { [A(1)]: 3 }; })).toBe(B(3));
  expect(await none((s) => { s.at.live = null; })).toBeNull();
  expect(await none((s) => { s.at.file = false; })).toBeNull();
  expect(await none((s) => { delete s.tab.start!.args; })).toBeNull();
  const s = setup();
  s.at.fail = "run";
  expect(await reopen(A(1), s.tab, "群", s.env, s.deps)).toBeNull();
  s.at.fail = "";
  expect(await reopen(A(1), s.tab, "群", s.env, s.deps)).toBe(B(8));
});

/** One group, followed by session 1 (process 1, pane 1). */
function poller() {
  const at = { live: { [A(1)]: 1 } as Record<string, number>, blocks: { 1: B(1) } as Record<number, string>, sessions: { 1: { id: U(1), cwd: "/app" } } as Record<number, { id: string; cwd: string }>,
    running: [1], server: "one" as string | null, began: null as number | null, opened: 0, clock: 1000, owner: A(1), paused: false, label: "群", tabs: {} as Tabs };
  const restore: Restore = {
    server: () => at.server, session: (pid) => at.sessions[pid] ?? null, now: () => at.clock, began: () => at.began, running: (pid) => at.running.includes(pid),
    start: async (pid): Promise<Start | null> => (at.sessions[pid] ? { ...at.sessions[pid]!, pid, args: [] } : null), place: () => ({ session: "session:1" }),
    transfer: (_, from, to) => { expect(from).toBe(at.owner); at.owner = to; return true; },
    open: async () => { at.opened++; return B(5); },
  };
  const deps: TabDeps = {
    roster: async () => new Map(Object.entries(at.live)), blockOf: (pid) => at.blocks[pid] ?? null, title: async () => "群", restore,
    rex: (...args) => { if (args[1] === "rename") { at.label = args.at(-1)!; return ""; } return JSON.stringify({ windows: [{ window_id: "w", label: at.label, layers: [{ blocks: [{ block_id: args[3] }] }] }] }); },
  };
  const look = async (n = 1) => { for (let i = 0; i < n; i++) at.tabs = await markTabs(at.tabs, [{ chat: "oc_1", owner: at.owner, title: "群", paused: at.paused }], [], deps); };
  return { at, look };
}

test("/clear or a fresh start in the tab takes the group along", async () => {
  const s = poller();
  await s.look();
  s.at.live = { [A(2)]: 1 }; s.at.sessions[1] = { id: U(2), cwd: "/elsewhere" };
  await s.look();
  expect(s.at.owner).toBe(A(2));
  expect(Object.keys(s.at.tabs)).toEqual([A(2)]);
  expect(s.at.label).toBe("🟢 群");
  s.at.live = { [A(3)]: 7 }; s.at.sessions = { 7: { id: U(3), cwd: "/elsewhere" } }; s.at.blocks[7] = B(1); s.at.running = [7];
  await s.look(2);
  expect(s.at.owner).toBe(A(3));
  expect(s.at.tabs[A(3)]).toMatchObject({ misses: 0, start: { id: U(3), pid: 7 } });
});

test("another tab, another project, an older conversation or a helper of the running session does not", async () => {
  for (const change of [
    (s: ReturnType<typeof poller>) => { s.at.blocks[7] = B(2); },
    (s: ReturnType<typeof poller>) => { s.at.sessions[7]!.cwd = "/other"; },
    (s: ReturnType<typeof poller>) => { s.at.began = 10; },
    (s: ReturnType<typeof poller>) => { s.at.running = [1, 7]; },
  ]) {
    const s = poller();
    await s.look();
    s.at.live = { [A(3)]: 7 }; s.at.sessions = { 7: { id: U(3), cwd: "/app" } }; s.at.blocks[7] = B(1); s.at.running = [7];
    change(s);
    await s.look(4);
    expect(s.at.owner).toBe(A(1));
    expect(s.at.tabs[A(1)]).toMatchObject({ gone: true, closed: true });
    expect(s.at.opened).toBe(0);
  }
});

test("a restart of Rex reopens the session once, after three looks; a session closed before it stays closed", async () => {
  const s = poller();
  await s.look();
  s.at.live = {}; s.at.sessions = {}; s.at.running = []; s.at.server = null;
  await s.look(5); // Rex is not back yet
  expect(s.at.opened).toBe(0);
  s.at.server = "two";
  await s.look();
  expect(s.at.opened).toBe(1);
  expect(s.at.tabs[A(1)]).toMatchObject({ block: B(5), misses: 0 });
  await s.look(10);
  expect(s.at.opened).toBe(1);

  const closed = poller();
  await closed.look();
  closed.at.live = {}; closed.at.running = [];
  await closed.look(3);
  closed.at.server = "two";
  await closed.look(5);
  expect(closed.at.opened).toBe(0);

  const paused = poller();
  await paused.look();
  paused.at.live = {}; paused.at.running = []; paused.at.server = "two"; paused.at.paused = true;
  await paused.look(5);
  expect(paused.at.opened).toBe(0);
});
