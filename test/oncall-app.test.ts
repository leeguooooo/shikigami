import { afterEach, beforeEach, expect, test } from "bun:test";
import { refuse } from "../src/ai.ts";
import { aiRests, friendsRest } from "../src/platforms/lark/friends.ts";
import { tabAnswers } from "../src/platforms/lark/answer-tab.ts";
import { chmodSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { AppSession, PROTOCOL, reasonOf, testHome, type Deps } from "../src/platforms/lark/oncall-app.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { unreached } from "../src/platforms/lark/login.ts";
import { detectLang } from "../src/i18n.ts";
import { dayKey } from "../src/platforms/lark/away.ts";
import { clockText, note, words } from "../src/platforms/lark/followup.ts";
import type { Exec } from "../src/platforms/lark/oncall-jump.ts";
import { items, put } from "../src/platforms/lark/board.ts";
import { openAsks, toChat } from "../src/platforms/lark/oncall-ask.ts";
import type { Paused } from "../src/platforms/lark/oncall-controls.ts";
import { link, move, setApart } from "../src/platforms/lark/people.ts";
import { facts, setTag } from "../src/platforms/lark/know.ts";
import type { Plan, Target } from "../src/platforms/lark/oncall-policy.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { held } from "../src/platforms/lark/routing.ts";
import { hourlyOf, setLimit } from "../src/platforms/lark/party/party.ts";
import { groupLimit } from "../src/platforms/lark/wechat-limit.ts";
import { marksOf, setMark } from "../src/mark.ts";
import { chooseVoice, dropVoice, voiceCandidates, voiceOf } from "../src/voice.ts";
import { Trouble, type Sessions } from "../src/sessions/index.ts";
import { meets, OUR_APP } from "../src/signed-parent.ts";
import { noteGiven, readState, registerWatch, updateState } from "../src/wake.ts";
import { hear } from "../src/platforms/waiting.ts";
import { unclear } from "../src/unsettled.ts";
import { chatPlatform } from "../src/platforms/index.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const lin: Target = { chat: "oc_lin", scope: "person", peer: "ou_lin", name: "小林", since: 1 };
const plan: Plan = { owner: "ou_me", epoch: "one", allSince: 0, targets: { oc_lin: lin }, excluded: [] };
const before = process.env.OCS_HOME, LOOK = ["chat", "session", "open", "pin", "unpin", "rx-show"];
let past: Record<string, unknown>;
let desk: Desk, wechat: Desk, s: AppSession, deps: Deps, now: number, may: boolean, ran: string[][];

const deskOf = (owner: string) => {
  const api = new OncallApi(owner);
  api.identity = () => owner;
  api.get = async () => { throw Error("offline"); }; // never the real account
  const desk = new Desk(api, tempDir("oncall-app-"));
  desk.exec = async () => ""; // its sessions are told, never real ones
  return desk;
};
beforeEach(() => {
  process.env.OCS_HOME = tempDir("oncall-app-ocs-");
  desk = deskOf("ou_me");
  desk.set("plan", plan);
  desk.set("heartbeat", Date.now());
  desk.set("lastPoll", Date.now());
  wechat = deskOf("wxid_me");
  wechat.app = "wechat";
  wechat.wake = () => ({ ...readState(), watches: [] });
  updateState(process.env, (x) => { (x as unknown as { party: object }).party = { members: [{ chat: "oc_g", owner: "claude-a", title: "联调群" }] }; });
  now = Date.now(); may = true; ran = [];
  deps = { now: () => now, mayAct: async () => may, run: async (...c) => { ran.push(c); return ""; }, running: () => true, touched: () => {}, tabs: () => ({}), hasRex: () => true, sessions: () => past as unknown as Sessions };
  s = new AppSession(desk, deps);
});
afterEach(() => { desk.db.close(); wechat.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

type Answer = { id: unknown; ok?: any; ask?: { question: string; name: string; detail?: string }; error?: string; message?: string };
const send = (m: object) => s.handle(JSON.stringify(m)) as Promise<Answer>;
const act = (what: string, more: object = {}) => send({ id: 1, do: "act", act: { do: what, ...more } });
const confirm = (question: unknown, more: object = {}) => send({ id: 2, do: "confirm", question, ...more });
const chat = (id: string) => (s.state() as { chats: { id: string; state: string; share?: object; sparing?: boolean }[] }).chats.find((c) => c.id === id);
const ask = (id: string, text: string) => desk.set("ask:" + id, { id, owner: "claude-a", text, at: now, state: "open" });

test("hello names the protocol; another one and nonsense are refused without harm", async () => {
  expect((await send({ id: 7, do: "hello", protocol: PROTOCOL })).ok).toMatchObject({ protocol: PROTOCOL, can: expect.arrayContaining(["chat", "pause", "trust"]) });
  expect(await send({ id: 8, do: "hello", protocol: 99 })).toMatchObject({ id: 8, error: "protocol" });
  for (const line of ["nonsense", "null", "[]", "{}", JSON.stringify({ id: 1, do: "act", act: { do: "ask" } }), JSON.stringify({ id: 1, do: "act" }), "x".repeat(70_000)])
    expect(await s.handle(line)).toMatchObject({ error: "unknown" });
  expect(desk.plan()).toEqual(plan);
});

test("a program that is not ours can look, and change nothing, not even with a question from before", async () => {
  const open = (await act("all")).ask!;
  may = false;
  expect((await send({ id: 1, do: "hello", protocol: PROTOCOL })).ok.can).toEqual(LOOK);
  expect(await confirm(open.question)).toMatchObject({ error: "readonly" });
  ask("a1", "发布");
  for (const [verb, id] of [["pause"], ["all"], ["trial"], ["cover", "oc_lin"], ["hold", "oc_lin"], ["off", "oc_lin"], ["admit", "oc_lin"], ["leave", "oc_g"], ["review", "oc_g"], ["agree", "a1"], ["refuse", "a1"], ["later", "a1"], ["trust", "oc_lin"], ["trustall"], ["free"], ["unfree"], ["learn"], ["forget"], ["retry"], ["reopen", "claude-a"], ["close", "x"], ["unwatch", "m1@example.com"], ["mailstart"], ["dy-on", "a"], ["dy-send", "c"], ["dy-look", "a"], ["dy-remove", "a"], ["dy-signin", "Default"], ["pp-set", "ou_lin"], ["pp-say"], ["pp-undo", "x"], ["pp-link", "ou_lin"], ["pp-mark", "ou_lin"], ["limit", "oc_lin"], ["bd-done", "0a1b"], ["dd-done", "0a1b"], ["dd-open", "0a1b"], ["fu-move", "lark:1"], ["fu-cancel", "lark:1"]])
    expect(await act(verb!, { id })).toMatchObject({ error: "readonly" });
  // Opening the session of a covered chat would start one.
  expect(await act("session", { id: "oc_lin" })).toMatchObject({ error: "readonly" });
  expect(desk.plan()).toEqual(plan);
  expect(openAsks(desk)).toHaveLength(1);
  expect(ran).toEqual([]);
  expect((s.state() as any).chats).toHaveLength(2);
});

test("another Mac that may do everything sees what stands here, without what belongs to the screen of this Mac", async () => {
  const seen = async (more: object) => { s = new AppSession(desk, deps); await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true, ...more }); return s.state() as Record<string, unknown>; };
  const here = await seen({}), far = await seen({ far: true, phones: true });
  const ofScreen = ["weChatNews", "folder", "screen", "held", "first", "try", "update"];
  expect(Object.keys(here).filter((k) => !(k in far) && !ofScreen.includes(k))).toEqual([]);
  expect(Object.keys(far).filter((k) => ofScreen.includes(k) || !(k in here))).toEqual([]);
  expect(here).toHaveProperty("update");
  expect(s.phones).toBeUndefined();
});

test("a chat that another Mac asks for is not opened here: it gets the address", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true, far: true });
  expect((await act("chat", { id: "oc_lin", app: "lark" })).ok).toEqual({ page: expect.stringMatching(/^lark:\/\/applink\.(larksuite\.com|feishu\.cn)\/client\/chat\/open\?openChatId=oc_lin$/) });
  expect(await act("chat", { id: "x y", app: "lark" })).toMatchObject({ error: "readonly" });
  expect(await act("chat", { id: "1@chatroom", app: "wechat" })).toMatchObject({ error: "readonly" });
  expect(ran).toEqual([]);
});

test("a session that another Mac asks for: that one gets its tab, and nothing here comes to the front", async () => {
  const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0"), tab = { server: id(1), session: "session:" + id(2), window: "window:" + id(3) }, block = "block:" + id(4);
  deps.run = async (...c) => { ran.push(c); return c[1] === "whoami" ? JSON.stringify({ instance_id: tab.server }) : c[1] === "block" ? JSON.stringify({ session_id: tab.session, block: { window_id: tab.window } }) : ""; };
  deps.tabs = () => ({ "claude-a": { block, misses: 0 } });
  let there: object = { how: "there", block };
  const asked: unknown[] = [];
  past = { openThere: async (x: string) => { asked.push(x); return there; }, open: async (...x: unknown[]) => { asked.push(x); return { how: "resumed" }; }, one: () => ({ title: "Atlas" }) };
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true, far: true });
  expect(await act("open", { id: "s1" })).toEqual({ id: 1, ok: { tab } });
  ask("a1", "发布");
  expect(await act("session", { id: "a1" })).toEqual({ id: 1, ok: { tab } });
  expect(ran.every((c) => c[0] === "rex" && ["whoami", "block"].includes(c[1]!))).toBeTrue();
  // In another terminal: which one. Without Rex nothing opens where nobody sees it.
  there = { how: "elsewhere", app: "Ghostty", tty: "ttys001" };
  expect((await act("open", { id: "s1" })).ok).toEqual({ app: "Ghostty", tty: "ttys001" });
  // A question first: after the yes it opens behind, and that Mac asks for the tab again.
  past.openThere = async () => { throw new Trouble("args"); };
  const q = (await act("open", { id: "s1" })).ask!;
  asked.length = 0;
  expect(await confirm(q.question)).toMatchObject({ ok: {} });
  expect(asked).toEqual([["s1", true, true]]);
  // It is not for another Mac to have this one show a tab.
  expect(await act("rx-show", { text: JSON.stringify(tab) })).toMatchObject({ error: "unknown" });
});

test("a tab of another Mac is shown here, and that Mac becomes a host of Rex only for our own app", async () => {
  const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0"), tab = { server: id(1), session: "session:" + id(2), window: "window:" + id(3) }, got: unknown[] = [];
  deps.showTab = async (...x) => { got.push(x); return { is: "apart", can: true }; };
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect((await act("rx-show", { text: JSON.stringify(tab) })).ok).toEqual({ rex: "apart", can: true });
  await act("rx-show", { text: JSON.stringify({ ...tab, join: "Studio" }) });
  expect(got).toEqual([[tab, undefined], [tab, "Studio"]]);
  may = false;
  expect(await act("rx-show", { text: JSON.stringify({ ...tab, join: "Studio" }) })).toMatchObject({ error: "readonly" });
  for (const text of ["", "null", "{}"]) expect(await act("rx-show", { text })).toMatchObject({ error: "unknown" });
  expect(got).toHaveLength(2);
});

test("a session in Rex is shown with Rex in front, and Rex stays where it is when it did not switch", async () => {
  ask("a1", "发布");
  let fail = "";
  const run: Exec = async (...c) => { ran.push(c); return fail !== "" && c.join(" ").includes(fail) ? null : JSON.stringify({ session_id: "s", block: { window_id: "w" } }); };
  s = new AppSession(desk, { ...deps, run, tabs: () => ({ "claude-a": { block: "block:1" } }) as unknown as ReturnType<Deps["tabs"]> });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const front = ["open", "-a", "Rex"];
  for (const id of ["a1", "oc_g"]) {
    ran = [];
    expect(await act("session", { id })).toEqual({ id: 1, ok: {} });
    expect(ran.some((c) => c.join(" ") === "rex window focus w -s s")).toBeTrue();
    expect(ran.at(-1)).toEqual(front);
  }
  fail = "session.select"; ran = [];
  // Where it is, for the user to go there: the label of its tab without the sign of its state.
  const listed = { label: "work", windows: [{ label: "zsh", layers: [{ blocks: [{ block_id: "block:0" }] }] }, { label: "发布", layers: [{ blocks: [{ block_id: "block:9" }, { block_id: "block:1" }] }] }] };
  s = new AppSession(desk, { ...deps, run: async (...c) => (c.join(" ") === "rex window list -s block:1 --json" ? JSON.stringify(listed) : run(...c)), tabs: () => ({ "claude-a": { block: "block:1" } }) as unknown as ReturnType<Deps["tabs"]> });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect(await act("session", { id: "a1" })).toMatchObject({ error: "blocked", at: { window: "work", tab: 2, name: "发布" } });
  listed.windows = [];
  expect(await act("session", { id: "a1" })).not.toHaveProperty("at");
  expect(ran).not.toContainEqual(front);
  fail = "inspect"; ran = []; // the tab was closed
  expect(await act("session", { id: "a1" })).toMatchObject({ error: "gone" });
  expect(ran).not.toContainEqual(front);
});

test("a session in another terminal is shown there: from a request, a group, a covered chat and a mail, with Rex or without", async () => {
  const opened: string[] = [];
  past = { list: () => [], open: async (id: string) => { opened.push(id); return id === "claude-c" ? { how: "elsewhere", app: "Orca", tty: "" } : { how: "shown" }; } };
  ask("a1", "发布");
  desk.set("session:oc_lin", { block: "", id: "0123abcd-0000-4000-8000-000000000000" });
  for (const rex of [false, true]) {
    s = new AppSession(desk, { ...deps, hasRex: () => rex });
    await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
    expect((s.state() as any).asks[0].canOpen).toBe(false);
    expect(await act("session", { id: "a1" })).toMatchObject({ error: "gone" });
    (s as any).live = ["claude-a", "claude-c", "claude-0123abcd"].map((id) => ({ id, name: id, project: "", busy: false, keys: [id], pid: undefined }));
    expect((s.state() as any).asks[0].canOpen).toBe(true);
    may = false;
    expect(await act("session", { id: "a1" })).toMatchObject({ error: "readonly" });
    may = true;
    for (const id of ["a1", "oc_g", "oc_lin"]) expect(await act("session", { id })).toEqual({ id: 1, ok: {} });
    expect(await act("session", { id: "claude-c" })).toEqual({ id: 1, ok: { app: "Orca", tty: "" } });
    expect(opened.splice(0)).toEqual(["claude-a", "claude-a", "claude-0123abcd", "claude-c"]);
  }
  s = new AppSession(desk, { ...deps, hasRex: () => false }); // a phone
  (s as any).live = [{ id: "claude-a", name: "", project: "", busy: false, keys: ["claude-a"], pid: undefined }];
  expect(await act("session", { id: "a1" })).toMatchObject({ error: "gone" });
  expect(opened).toEqual([]);
});

test("who waits: which session got it and whether it works, only as far as that is seen", async () => {
  const from = now - 10 * 60_000, given = () => (s.state() as any).waiting[0]?.given, at = new Date(now - 60_000).toISOString();
  const entry = (id: string, status?: string) => ({ id, kind: id.split("-")[0], name: "ledger", project: "ledger", capabilities: { wake: "available" }, status });
  let entries: object[] = [];
  s = new AppSession(desk, { ...deps, run: async (...c) => (c[0] === "ocs" ? JSON.stringify({ entries }) : ""), doing: (id: string) => (id === "claude-a" ? { id: "a", title: "八月对账", dir: "/work/ledger", text: "", from: "summary", at: now, last: now } : undefined) } as Deps);
  const seen = async (...list: object[]) => {
    entries = list;
    rmSync(join(process.env.OCS_HOME!, "lark", "who.json"), { force: true }); // the answer from a moment ago
    await s.lookAtSessions(); s.state(); await s.lookAtDoings();
    return given();
  };
  hear(desk, [{ chat: "oc_lin", scope: "person", name: "小林", mine: false, who: "", peer: "ou_lin", text: "对完了吗", type: "text", at: from }]);
  expect(given()).toBeUndefined();
  const give = (owner: string, when = now - 60_000) => updateState(process.env, (x) => noteGiven(x, "oc_lin", owner, "om_1", when));
  give("claude-a", from - 3_600_000); // an earlier matter
  expect(given()).toBeUndefined();
  give("claude-a");
  expect(given()).toEqual({ name: "", at, state: "" }); // nobody has looked yet
  // On a phone: the project, and nothing to open.
  expect(await seen(entry("claude-a", "busy"))).toEqual({ name: "ledger", at, state: "working" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect(await seen(entry("claude-a", "idle"))).toEqual({ name: "八月对账", at, state: "idle", session: "claude-a" });
  expect(await seen(entry("claude-a", "shell"))).toMatchObject({ state: "" });
  expect(await seen(entry("claude-b", "busy"))).toEqual({ name: "八月对账", at, state: "closed" });
  give("claude-b"); // passed on
  expect(given()).toMatchObject({ name: "ledger", state: "working", session: "claude-b" });
  updateState(process.env, (x) => unclear(x, ["om_1"], "claude-b", now));
  expect(given()).toMatchObject({ state: "unsure" });
  give("claude-c@studio"); // on another computer
  updateState(process.env, (x) => { x.unclear = {}; });
  expect(given()).toEqual({ name: "", at, state: "" });
  hear(desk, [{ chat: "oc_lin", scope: "person", name: "小林", mine: true, who: "", text: "", type: "text", at: now }]);
  expect((s.state() as any).waiting).toEqual([]);
});

test("a session without a title says where it runs, which AI it is and since when, and never its id", async () => {
  const asked: string[][] = [], hand = (kind: string, id: string, cwd: string, name = id, pid = 0) => ({ kind, id, name, cwd, project: cwd.split("/").at(-1), status: "idle", capabilities: { wake: "available" }, ...(pid ? { pid } : {}) });
  const entries = [hand("claude", "claude-1a2b3c4d", "/work/ledger", undefined, process.pid), hand("codex", "codex-1a2b3c4d", homedir()), hand("pi", "pi-1a2b3c4d", "/private/tmp/x"), hand("claude", "claude-9f8e7d6c", "/work/ledger", "八月对账")];
  s = new AppSession(desk, { ...deps, run: async (...c) => { if (c[0] === "ps") asked.push(c); return c[0] === "ocs" ? JSON.stringify({ entries }) : c[0] === "ps" ? "  " + process.pid + "  1-02:03:04\n" : ""; } });
  rmSync(join(process.env.OCS_HOME!, "lark", "who.json"), { force: true });
  await s.lookAtSessions(); await s.lookAtSessions();
  const crew = s.shown(s.state() as any).crew, word = crew[0].name;
  const began = process.platform === "win32" ? {} : { began: new Date(now - ((26 * 60 + 3) * 60 + 4) * 1000).toISOString() };
  expect(crew).toEqual([
    { id: "claude-1a2b3c4d", name: word, project: "ledger", state: "idle", untitled: true, agent: "claude", ...began },
    { id: "codex-1a2b3c4d", name: word, project: "", state: "idle", untitled: true, agent: "codex" },
    { id: "pi-1a2b3c4d", name: word, project: "", state: "idle", untitled: true, agent: "pi" },
    { id: "claude-9f8e7d6c", name: "八月对账", project: "ledger", state: "idle" },
  ]);
  expect([word.includes("1a2b"), asked.length]).toEqual([false, process.platform === "win32" ? 0 : 1]); // since when is asked once
});

test("whatever perform() wants confirmed comes back as a question, and only its ID does it, once", async () => {
  const { ask: q } = await act("all");
  expect(q!.question).toBeTruthy();
  expect(desk.plan()).toEqual(plan);
  for (const wrong of [undefined, null, "", "q1", 1, { question: q!.question }]) expect(await confirm(wrong)).toMatchObject({ error: "expired" });
  expect(desk.plan()).toEqual(plan);
  // What is sent along with the ID changes nothing: the yes is to the question that was asked.
  expect(await confirm(q!.question, { act: { do: "forget" } })).toEqual({ id: 2, ok: {} });
  expect(desk.plan().allSince).toBeGreaterThan(0);
  const epoch = desk.plan().epoch;
  expect(await confirm(q!.question)).toMatchObject({ error: "expired" });
  expect(desk.plan().epoch).toBe(epoch);
});

test("anybody in Lark is found, also by a name that does not show here", async () => {
  const calls: string[][] = [];
  desk.candidates = async (scope) => ({ items: scope === "person" ? [{ chat: "oc_recent", scope, name: "Nora Wu", peer: "ou_wu", since: 0 }] : [] });
  desk.api.get = async (...args: string[]) => {
    calls.push(args);
    if (args.includes("x")) throw Error("offline");
    return args[1] === "+search-user" ? { users: [
      { open_id: "ou_old", localized_name: "陈安", p2p_chat_id: "oc_old", match_segments: ["Nora"] },
      { open_id: "ou_lin", localized_name: "小林", p2p_chat_id: "oc_lin", match_segments: ["Nora"] },
      { open_id: "ou_never", localized_name: "Nora Zhu", p2p_chat_id: "" }, { open_id: "ou_me", localized_name: "Nora Me", p2p_chat_id: "oc_me" },
    ] } : { chats: [{ chat_id: "oc_norag", name: "Nora 项目", chat_status: "normal" }, { chat_id: "oc_other", name: "别的群", chat_status: "normal" }] };
  };
  const find = async (query: string, scope = "person") => (await send({ id: 1, do: "find", scope, query })).ok.items as { id: string; match?: string; query?: string }[];
  // The covered one comes too, for the app to show its own row; without a chat there is nothing to cover.
  expect(await find("Nora")).toMatchObject([{ id: "oc_old", name: "陈安", match: "Nora", query: "nora" }, { id: "oc_lin", match: "Nora" }, { id: "oc_recent" }]);
  expect((await find("nora", "group")).map((x) => x.id)).toEqual(["oc_norag"]);
  const n = calls.length;
  await find("nora");
  expect(calls).toHaveLength(n);
  // What was found can be covered.
  expect((await act("cover", { id: "oc_old" })).ask).toBeDefined();
  // Without Lark the recent ones are still looked through.
  expect(await find("x")).toEqual([]);
});

test("two of one name are told apart by what Lark says of them anyway; a phone gets none of it", async () => {
  desk.api.get = async (...args: string[]) => (args[1] === "+search-user" ? { users: [
    { open_id: "ou_a", localized_name: "陈安", p2p_chat_id: "oc_a", department: "账务组" }, { open_id: "ou_b", localized_name: "陈安", p2p_chat_id: "oc_b", department: "设计组" },
  ] } : { chats: [{ chat_id: "oc_x", name: "排障", chat_status: "normal", chat_mode: "group", description: "支付\n回调", owner_id: "ou_a" }, { chat_id: "oc_y", name: "排障", chat_status: "normal", chat_mode: "group", description: "", owner_id: "ou_b" }] });
  desk.candidates = async () => ({ items: [] });
  const find = async (query: string, scope: string) => (await send({ id: 1, do: "find", scope, query })).ok.items as object[];
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  for (const x of [...await find("陈安", "person"), ...await find("排障", "group")]) { expect(x).not.toHaveProperty("about"); expect(x).not.toHaveProperty("head"); }
  s = new AppSession(desk, deps);
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect(await find("陈安", "person")).toMatchObject([{ id: "oc_a", about: "账务组" }, { id: "oc_b", about: "设计组" }]);
  expect(await find("排障", "group")).toMatchObject([{ id: "oc_x", about: "支付 回调", head: "ou_a" }, { id: "oc_y", head: "ou_b" }]);
  // What is covered keeps nothing of that.
  const q = await act("cover", { id: "oc_x" });
  if (q.ask) await confirm(q.ask.question);
  expect(JSON.stringify(desk.plan())).toContain("oc_x");
  expect(JSON.stringify(desk.plan())).not.toContain("支付");
});

test("no wish that needs a yes gets by without one", async () => {
  desk.setTrial(true);
  ask("a1", "发布");
  desk.candidates = async () => ({ items: [{ chat: "oc_new", scope: "group", name: "新群", since: 0 }] });
  expect((await send({ id: 1, do: "find", scope: "group", query: "新" })).ok.items).toMatchObject([{ id: "oc_new", state: "off" }]);
  const was = desk.plan();
  for (const [verb, id] of [["all"], ["live"], ["cover", "oc_new"], ["leave", "oc_g"], ["agree", "a1"], ["trust", "oc_lin"], ["trustall"], ["free"], ["learn"], ["forget"]])
    expect((await act(verb!, { id, confirmed: true, yes: true, question: "x" })).ask, verb).toBeDefined();
  expect(desk.plan()).toEqual(was);
  expect(desk.trusted()).toEqual({});
  expect(openAsks(desk)).toHaveLength(1);
});

test("a question ends after two minutes, with any other change of the plan, and with the next question", async () => {
  let q = (await act("all")).ask!.question;
  now += 121_000;
  expect(await confirm(q)).toMatchObject({ error: "expired" });

  q = (await act("all")).ask!.question;
  await act("hold", { id: "oc_lin" });
  expect(await confirm(q)).toMatchObject({ error: "expired" });

  // Also one in another chat app, and for a yes that has nothing to do with the plan.
  wechat.set("plan", { ...plan, owner: "wxid_me", targets: {} });
  desk.others = [wechat];
  ask("a1", "发布");
  q = (await act("agree", { id: "a1" })).ask!.question;
  wechat.set("plan", { ...wechat.plan(), epoch: "two" });
  expect(await confirm(q)).toMatchObject({ error: "expired" });
  expect(openAsks(desk)).toHaveLength(1);

  q = (await act("all")).ask!.question;
  const next = (await act("agree", { id: "a1" })).ask!.question;
  expect(await confirm(q)).toMatchObject({ error: "expired" });
  expect(desk.plan().allSince).toBe(0);
  expect(await confirm(next)).toMatchObject({ ok: {} });
  expect(openAsks(desk)).toHaveLength(0);
});

test("two yeses at once count once, and two pauses keep what the first one stopped", async () => {
  ask("a1", "发布");
  const q = (await act("agree", { id: "a1" })).ask!.question;
  const got = await Promise.all([confirm(q), confirm(q)]);
  expect(got.filter((x) => x.ok)).toHaveLength(1);
  expect(got.filter((x) => x.error === "expired")).toHaveLength(1);

  await Promise.all([act("pause"), act("pause")]);
  expect(desk.get<Paused>("paused")).toMatchObject({ targets: { oc_lin: { name: "小林" } }, groups: [{ chat: "oc_g" }] });
  expect(held(readState(), "oc_g", "ou_me")).toBeTrue();
  // Shown as before the pause: they go on together.
  expect((s.state() as any).paused).toBeTrue();
  expect([chat("oc_lin")?.state, chat("oc_g")?.state]).toEqual(["covered", "covered"]);
  await Promise.all([act("resume"), act("resume")]);
  expect(Object.keys(desk.plan().targets)).toEqual(["oc_lin"]);
  expect(held(readState(), "oc_g", "ou_me")).toBeFalse();
});

test("a request is shown whole, and the first answer counts", async () => {
  const words = "把 0.9 发到生产\n影响：重启一次\n撤回：装回 0.8";
  ask("a1", words);
  const { ask: q } = await act("agree", { id: "a1" });
  expect(q!.detail).toBe(words);
  await act("refuse", { id: "a1" });
  expect(await confirm(q!.question)).toMatchObject({ error: "failed" });
  expect(desk.get<{ state: string }>("ask:a1")!.state).toBe("no");
  expect(await act("agree", { id: "a1" })).toMatchObject({ error: "gone" });
});

test("a chat is switched on again without a question, a followed group keeps its session", async () => {
  await act("hold", { id: "oc_lin" });
  expect(chat("oc_lin")).toMatchObject({ state: "held" });
  expect(await act("cover", { id: "oc_lin" })).toEqual({ id: 1, ok: {} });
  expect(chat("oc_lin")).toMatchObject({ state: "covered" });
  await act("off", { id: "oc_lin" }); // from an app on a phone that is older
  expect(chat("oc_lin")).toMatchObject({ state: "held" });
  await act("admit", { id: "oc_lin" });
  expect(desk.plan()).toMatchObject({ targets: {}, excluded: [] });
  await act("hold", { id: "oc_g" });
  expect(chat("oc_g")).toMatchObject({ state: "held", followed: true });
  await act("cover", { id: "oc_g" });
  expect(chat("oc_g")).toMatchObject({ state: "covered" });
  await act("review", { id: "oc_g" });
  expect(chat("oc_g")).toMatchObject({ review: true });
  expect(await act("hold", { id: "oc_unknown" })).toMatchObject({ error: "gone" });
});

test("what is to be asked at a time is there for every chat app, and can be moved, left out once and dropped", async () => {
  const noon = new Date(now).setHours(12, 0, 0, 0), amu: Target = { chat: "wxid_a", scope: "person", peer: "wxid_a", name: "阿木", since: 1 };
  wechat.set("plan", { owner: "wxid_me", epoch: "w", allSince: 0, targets: { wxid_a: amu }, excluded: [] });
  desk.others = [wechat];
  now = noon;
  const one = note(desk, { target: lin, time: "tomorrow 10am", wish: "接口好了没", owner: "claude-a" }, noon), two = note(wechat, { target: amu, time: "every day at 9:30", wish: "到了没" }, noon);
  expect([one.id, two.id]).toEqual(["1", "1"]); // each app counts for itself
  const list = () => (s.state() as unknown as { follow: Record<string, unknown>[] }).follow, of = (id: string) => list().find((f) => f.id === id)!;
  expect(of("lark:1")).toMatchObject({ app: "lark", chat: "oc_lin", name: "小林", scope: "person", what: "接口好了没", state: "set", halted: false, due: new Date(one.due).toISOString(), every: "", result: "" });
  expect(of("wechat:1")).toMatchObject({ app: "wechat", name: "阿木", canSkip: true });
  expect(of("wechat:1").every).toContain("09:30");
  // A phone sees it too, and no key of a person.
  expect(of("lark:1")).not.toHaveProperty("who");
  await send({ id: 9, do: "hello", protocol: PROTOCOL, people: true, locale: "zh", apps: ["lark", "wechat"] });
  expect(of("lark:1")).toHaveProperty("who");

  const [time] = of("lark:1").times as string[];
  expect(await act("fu-move", { id: "lark:1", text: time })).toMatchObject({ ok: {} });
  expect(of("lark:1").due).toBe(new Date(time!.replace(" ", "T")).toISOString());
  const kept = of("lark:1").due;
  expect(await act("fu-move", { id: "lark:1", text: "whenever" })).toMatchObject({ error: "unclear", message: expect.stringMatching(/\p{sc=Han}/u) });
  expect(of("lark:1").due).toBe(kept);

  expect(await act("fu-skip", { id: "wechat:1" })).toMatchObject({ ok: {} });
  expect(new Date(of("wechat:1").due as string).getTime()).toBe(new Date(two.due).setDate(new Date(two.due).getDate() + 1));
  expect(await act("fu-cancel", { id: "wechat:1" })).toMatchObject({ ok: {} });
  expect(list().map((f) => f.id)).toEqual(["lark:1"]); // the one of the other app with the same number stays
  for (const id of ["wechat:1", "lark:9", "nowhere:1", ""]) expect(await act("fu-cancel", { id })).toMatchObject({ error: "gone" });
  await act("pause");
  expect(of("lark:1")).toMatchObject({ halted: true });
});

test("each chat app has its own switches; pausing takes both", async () => {
  wechat.set("plan", { owner: "wxid_me", epoch: "w", allSince: 0, targets: { wxid_a: { chat: "wxid_a", scope: "person", peer: "wxid_a", name: "阿木", since: 1 } }, excluded: [] });
  desk.others = [wechat];
  expect(s.state()).toMatchObject({ weChatReady: true, all: false, weChatAll: false });
  const q = (await act("all", { app: "wechat" })).ask!.question;
  await confirm(q);
  expect([desk.plan().allSince, wechat.plan().allSince > 0]).toEqual([0, true]);
  // Only one of the two is trying things out: replies do go out.
  desk.setTrial(true);
  expect(s.state()).toMatchObject({ trial: false });
  await act("trial");
  expect(s.state()).toMatchObject({ trial: true });
  await act("pause");
  expect([desk.plan().targets, wechat.plan().allSince]).toEqual([{}, 0]);
  expect(s.state()).toMatchObject({ paused: true, weChatAll: true });
});

test("a chat in another app that only a session follows goes by its name, never by its id", async () => {
  const room = "1234567@chatroom", asked: string[] = [];
  wechat.set("plan", { owner: "wxid_me", epoch: "w", allSince: 0, targets: {}, excluded: [] });
  wechat.wake = () => ({ ...readState(), watches: [{ id: "m1", chat: room, as: "user", replies: [], owner: "claude-b", position: 1, created: now, expires: Date.now() + 3_600_000, p2p: false }] as never });
  wechat.search = async (_scope, q) => { asked.push(q); if (asked.length === 1) throw Error("closed"); return [{ chat: room, scope: "group", name: "周末爬山", since: 0 }]; };
  desk.others = [wechat];
  await send({ id: 1, do: "hello", protocol: PROTOCOL, locale: "zh" });
  await s.lookAtNames();
  expect(chat(room)).toMatchObject({ name: "微信群" });
  await s.lookAtNames();
  expect(asked).toEqual([room]); // not again at once
  now += 11 * 60_000;
  await s.lookAtNames();
  expect(chat(room)).toMatchObject({ name: "周末爬山" });
  // Elsewhere it is among those to choose from.
  wechat.app = "slack";
  s = new AppSession(desk, deps);
  await send({ id: 1, do: "hello", protocol: PROTOCOL, apps: ["slack"] });
  wechat.candidates = async () => ({ items: [{ chat: room, scope: "group", name: "#launch", since: 0 }] });
  await s.lookAtNames();
  expect(chat(room)).toMatchObject({ name: "#launch" });
});

test("two accounts in WeChat: each chat says whose it is, and each account is covered by itself", async () => {
  const B = "wxid_second", mine = "wxid_a", other = B + "~wxid_a", two = deskOf(B);
  two.app = "wechat"; two.acct = B; two.label = "客服"; two.wake = wechat.wake;
  two.holds = (c) => c.startsWith(B + "~"); wechat.holds = (c) => !c.includes("~");
  const person = (chat: string): Target => ({ chat, scope: "person", peer: chat, name: "阿木", since: 1 });
  wechat.set("plan", { owner: "wxid_me", epoch: "w", allSince: 0, targets: { [mine]: person(mine) }, excluded: [] });
  two.set("plan", { owner: B, epoch: "x", allSince: 0, targets: { [other]: person(other) }, excluded: [] });
  try {
    desk.others = [wechat];
    expect([Object.hasOwn(s.state(), "accounts"), Object.hasOwn(chat(mine)!, "account")]).toEqual([false, false]);
    wechat.label = "工作"; desk.others = [wechat, two];
    expect([chat(mine), chat(other)]).toMatchObject([{ account: "工作" }, { account: "客服" }]);
    expect(s.state()).toMatchObject({ accounts: [{ app: "wechat", id: "", name: "工作", all: false }, { app: "wechat", id: B, name: "客服", all: false }] });
    await act("hold", { id: other, app: "wechat" });
    expect([chat(mine)?.state, chat(other)?.state]).toEqual(["covered", "held"]);
    await confirm((await act("all", { app: "wechat", id: B })).ask!.question);
    expect([wechat.plan().allSince, two.plan().allSince > 0]).toEqual([0, true]);
    // One that cannot be read does not hide the other.
    wechat.candidates = async () => { throw Error("signed out"); };
    two.candidates = async () => ({ items: [{ ...person(B + "~wxid_b"), name: "阿树" }] });
    expect((await send({ id: 4, do: "find", app: "wechat", scope: "person", query: "" })).ok.items).toMatchObject([{ id: B + "~wxid_b", account: "客服", app: "wechat" }]);
    two.candidates = wechat.candidates;
    now += 10 * 60_000;
    expect(await send({ id: 5, do: "find", app: "wechat", scope: "person", query: "" })).toMatchObject({ error: "failed" });
  } finally { two.db.close(); }
});

test("an app on its first trial goes live only when it is the only one on trial", async () => {
  wechat.set("plan", { owner: "wxid_me", epoch: "w", allSince: 5, targets: {}, excluded: [] });
  wechat.set("trial", true);
  wechat.untried = () => true;
  desk.others = [wechat];
  const live = async () => confirm((await act("live")).ask!.question);
  desk.setTrial(true);
  await live();
  expect([desk.trial(), wechat.trial()]).toEqual([false, true]);
  await live();
  expect(wechat.trial()).toBeFalse();
});

test("one chat app that fails does not keep the other from pausing", async () => {
  wechat.set("plan", { owner: "wxid_me", epoch: "w", allSince: 5, targets: {}, excluded: [] });
  desk.others = [wechat];
  desk.api.identity = () => { throw Error("Lark login required"); };
  expect(await act("pause")).toMatchObject({ error: "failed" });
  expect(wechat.plan().allSince).toBe(0);
});

test("tags belong to people already known, and rules for tags nobody has yet are shown", async () => {
  await act("tag", { id: "ou_lin", tag: "客户" });
  expect(facts(desk)).toMatchObject([{ who: "ou_lin", name: "小林", text: "客户", state: "yes" }]);
  expect(await act("tag", { id: "ou_stranger", tag: "客户" })).toMatchObject({ error: "gone" });
  await act("rule", { tag: "房东", rule: "all" });
  expect((s.state() as any).rules).toEqual([{ tag: "客户", people: 1, rule: "off" }, { tag: "房东", people: 0, rule: "all", set: true }]);
  setTag(desk, "ou_kim", "Kim", "朋友", true);
  expect((s.state() as any).contacts.map((c: any) => [c.name, c.tags.length])).toEqual(expect.arrayContaining([["小林", 1], ["Kim", 1]]));
});

test("trust is asked for by name and taken back at once", async () => {
  const { ask: q } = await act("trust", { id: "oc_lin", name: "somebody else" });
  expect(q!.name).toBe("小林");
  await confirm(q!.question);
  expect(desk.trusted()).toHaveProperty("ou_lin");
  expect(await act("distrust", { id: "ou_lin" })).toMatchObject({ ok: {} });
  expect(desk.trusted()).toEqual({});
});

test("what is wrong with the service", () => {
  expect(s.state()).toMatchObject({ fault: "" });
  desk.set("lastPoll", now - 120_000);
  desk.set("error", "Lark login changed");
  expect(s.state()).toMatchObject({ fault: "lark" });
  const lark = () => (s.state() as any).apps.find((a: any) => a.app === "lark");
  expect(lark()).toMatchObject({ state: "signin" });
  // Nor is a network that is gone (#724).
  for (const e of [unreached("en"), "+messages-search failed network"]) { desk.set("error", e); expect(lark()).toMatchObject({ state: "trouble", how: unreached(detectLang()) }); }
  // No round ends and nothing says why: that is not an expired sign-in (#232).
  for (const e of [null, "Heartbeat overdue", "No round finished"]) { desk.set("error", e); expect(s.state()).toMatchObject({ fault: "stopped" }); }
  desk.set("heartbeat", now - 120_000);
  expect(s.state()).toMatchObject({ fault: "stopped" });
  desk.set("plan", null);
  expect(s.state()).toMatchObject({ fault: "setup" });
});

test("only a home that shares nothing with the user's own is one for trying things", () => {
  const mine = tempDir("oncall-app-mine-"), other = tempDir("oncall-app-other-");
  mkdirSync(join(mine, ".shikigami", "oncall"), { recursive: true });
  const env = { SHIKIGAMI_HOME: join(other, "s"), OCS_HOME: join(other, "o") }, was = process.env.SHIKIGAMI_HOME;
  const check = (e: NodeJS.ProcessEnv) => { process.env.SHIKIGAMI_HOME = e.SHIKIGAMI_HOME ?? ""; try { return testHome(e, mine); } finally { if (was === undefined) delete process.env.SHIKIGAMI_HOME; else process.env.SHIKIGAMI_HOME = was; } };
  expect(check(env)).toBeTrue();
  expect(check({})).toBeFalse();
  expect(check({ SHIKIGAMI_HOME: env.SHIKIGAMI_HOME })).toBeFalse();
  expect(check({ ...env, SHIKIGAMI_HOME: join(mine, ".shikigami") })).toBeFalse();
  expect(check({ ...env, SHIKIGAMI_HOME: join(homedir(), ".shikigami") })).toBeFalse();
  expect(check({ ...env, OCS_HOME: join(mine, ".ocs") })).toBeFalse();
  symlinkSync(join(mine, ".shikigami"), join(other, "link"));
  expect(check({ ...env, SHIKIGAMI_HOME: join(other, "link") })).toBeFalse();
  mkdirSync(join(other, "s"));
  symlinkSync(join(mine, ".shikigami", "oncall"), join(other, "s", "oncall"));
  expect(check(env)).toBeFalse();
});

test("this test is not our signed app", async () => {
  expect(await meets(process.pid, OUR_APP)).toBeFalse();
  expect(await meets(1, "anchor apple")).toBeFalse();
});

test("a session opens at once; one that works or follows a chat closes only after a yes", async () => {
  const did: string[] = [];
  let why: string | undefined = "working", args = true;
  past = {
    open: async (id: string, plain?: boolean) => { if (id === "far") return { how: "elsewhere", app: "iTerm", tty: "ttys001" }; if (id === "old") throw new Trouble("moved", "/gone"); if (args && !plain) throw new Trouble("args"); did.push("open " + id + " " + !!plain); return { how: "resumed" }; },
    one: (id: string) => ({ id, title: "登录改造" }), closing: () => ({ name: "登录改造", why, chat: "" }), close: async (id: string) => { did.push("close " + id); },
  };
  const { ask: plain } = await act("open", { id: "a" });
  expect(plain).toMatchObject({ name: "登录改造", why: "args" });
  expect(did).toEqual([]);
  await confirm(plain!.question);
  args = false;
  expect(await act("open", { id: "b" })).toEqual({ id: 1, ok: {} });
  expect(await act("open", { id: "far" })).toEqual({ id: 1, ok: { app: "iTerm", tty: "ttys001" } });
  expect(await act("open", { id: "old" })).toMatchObject({ error: "moved", message: "/gone" });
  expect(did).toEqual(["open a true", "open b false"]);

  const { ask: q } = await act("close", { id: "a" });
  expect(q).toMatchObject({ why: "working" });
  now += 121_000;
  expect(await confirm(q!.question)).toMatchObject({ error: "expired" });
  const again = (await act("close", { id: "a" })).ask!.question;
  may = false;
  expect(await confirm(again)).toMatchObject({ error: "readonly" });
  may = true;
  await confirm((await act("close", { id: "a" })).ask!.question);
  why = undefined;
  expect(await act("close", { id: "b" })).toEqual({ id: 1, ok: {} });
  expect(did.slice(2)).toEqual(["close a", "close b"]);
});

/** The command itself, over the pipe. */
function child(env: Record<string, string>) {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "../src/cli.ts"), "lark", "oncall", "app"], { stdin: "pipe", stdout: "pipe", stderr: "ignore", env: { PATH: "/usr/bin:/bin", SHIKIGAMI_NO_UPDATE_CHECK: "1", ...env } });
  const reader = p.stdout.getReader(), text = new TextDecoder();
  let rest = "";
  const next = async (is: (m: any) => boolean): Promise<any> => {
    while (true) {
      const at = rest.indexOf("\n");
      if (at >= 0) { const m = JSON.parse(rest.slice(0, at)); rest = rest.slice(at + 1); if (is(m)) return m; continue; }
      const { value, done } = await reader.read();
      if (done) throw Error("closed");
      rest += text.decode(value, { stream: true });
    }
  };
  let n = 0;
  return { p, next, send: (m: object) => { const id = ++n; p.stdin.write(JSON.stringify({ id, ...m }) + "\n"); void p.stdin.flush(); return next((x) => x.id === id); } };
}
const seeded = (dir: string) => {
  mkdirSync(dir, { recursive: true });
  const d = new Desk(new OncallApi(), join(dir, "oncall"));
  d.set("plan", plan);
  d.set("ask:a1", { id: "a1", owner: "claude-a", text: "发布", at: Date.now(), state: "open" });
  d.db.close();
};

test("a request says when the session's own check stopped it, before and in the question", async () => {
  const root = tempDir("oncall-app-marks-"), home = join(root, "s");
  seeded(home);
  const d = new Desk(new OncallApi(), join(home, "oncall"));
  d.set("ask:a1", { id: "a1", owner: "claude-a", text: "发布", at: Date.now(), state: "open", blocked: true, readOnly: true });
  d.set("locale", "zh");
  d.db.close();
  const c = child({ HOME: root, SHIKIGAMI_HOME: home, OCS_HOME: join(root, "o") });
  await c.send({ do: "hello", protocol: PROTOCOL });
  const { text } = (await c.next((m) => m.event === "state")).state.asks[0];
  expect(text).toStartWith("发布\n\n🔍");
  expect(text).toContain("⛔");
  expect((await c.send({ do: "act", act: { do: "agree", id: "a1" } })).ask.detail).toBe(text);
  // In the app's language when it says which, and on-call keeps its own.
  await c.send({ do: "hello", protocol: PROTOCOL, locale: "en" });
  const next = (await c.next((m) => m.event === "state")).state.asks;
  expect(next[0].text).toContain("only reads");
  const after = new Desk(new OncallApi(), join(home, "oncall"));
  expect(after.get<string>("locale")).toBe("zh");
  after.db.close();
  c.p.kill();
}, 20_000);

test("what on-call wrote around a request is in the app's language; the message itself stays as it is", async () => {
  desk.set("locale", "zh");
  updateState(process.env, (x) => { (x as unknown as { party: object }).party = { members: [{ chat: "oc_g", owner: "claude-a", title: "联调群" }] }; });
  const f = note(desk, { target: lin, time: "in 30 minutes", wish: "接口好了没", owner: "claude-a" }, new Date(now).setHours(12, 0, 0, 0)); // at night it would ask back
  const put = (id: string, more: object) => desk.set("ask:" + id, { id, owner: "claude-a", at: now, state: "open", ...more });
  put("m1", { text: toChat("联调群", "zh") + "\n\n你好\n\n先给你看：图", message_for: { chat: "oc_g", hash: "h" } });
  put("f1", { text: words.zh.show("小林") + "\n\n好了没\n\n" + words.zh.because + "有图", follow: "lark:" + f.id });
  put("f2", { text: words.zh.late("小林", clockText(f.due, "zh"), f.wish), follow: "lark:" + f.id });
  const detail = async (id: string) => (await act("agree", { id })).ask!.detail;
  expect(await detail("f1")).toStartWith(words.zh.show("小林")); // no language said: on-call's
  await send({ id: 9, do: "hello", protocol: PROTOCOL, locale: "nonsense" });
  expect(await detail("f1")).toStartWith(words.zh.show("小林"));
  for (const l of ["en", "ja", "es"] as const) {
    await send({ id: 9, do: "hello", protocol: PROTOCOL, locale: l });
    expect(await detail("m1")).toBe(toChat("联调群", l) + "\n\n你好\n\n先给你看：图");
    expect(await detail("f1")).toBe(words[l].show("小林") + "\n\n好了没\n\n" + words[l].because + "有图");
    expect(await detail("f2")).toBe(words[l].late("小林", clockText(f.due, l), f.wish));
  }
  expect(desk.get<string>("locale")).toBe("zh");
});

test("a program that hangs keeps neither the greeting nor anything else waiting (#571)", async () => {
  const start = async (hang: boolean) => {
    const root = tempDir("oncall-app-hang-"), home = join(root, "s"), bin = join(root, "bin");
    seeded(home);
    mkdirSync(bin);
    if (hang) for (const name of ["wechat-use", "dws", "lark-cli", "ocs", "claude", "codex"]) writeFileSync(join(bin, name), "#!/bin/sh\nexec /bin/sleep 60\n", { mode: 0o755 });
    const at = Date.now(), c = child({ PATH: bin + ":/usr/bin:/bin", OCS_WECHAT_CLI: join(bin, "wechat-use"), HOME: root, SHIKIGAMI_HOME: home, OCS_HOME: join(root, "o") });
    await c.send({ do: "hello", protocol: PROTOCOL, people: true });
    return { c, ms: Date.now() - at };
  };
  const plain = await start(false);
  plain.c.p.kill();
  const { c, ms } = await start(true);
  // Starting the program itself takes a while on a busy computer.
  expect(ms).toBeLessThan(plain.ms + 1_000);
  for (let i = 0; i < 10; i++) {
    const at = Date.now();
    await c.send({ do: "front", on: true });
    expect(Date.now() - at).toBeLessThan(2_000);
    await Bun.sleep(300);
  }
  await c.send({ do: "hello", protocol: PROTOCOL, people: true });
  c.p.kill();
}, 60_000);

test("the command: greets, pushes the state, asks, acts on the ID and ends with the pipe", async () => {
  const root = tempDir("oncall-app-run-"), home = join(root, "s");
  seeded(home);
  const c = child({ HOME: root, SHIKIGAMI_HOME: home, OCS_HOME: join(root, "o") });
  expect((await c.send({ do: "hello", protocol: PROTOCOL })).ok.can).toContain("agree");
  expect((await c.next((m) => m.event === "state")).state.asks).toMatchObject([{ id: "a1", text: "发布" }]);
  const { ask: q } = await c.send({ do: "act", act: { do: "agree", id: "a1" } });
  expect(await c.send({ do: "confirm", question: "q1" })).toMatchObject({ error: "expired" });
  expect(q.detail).toBe("发布");
  c.p.stdin.write(JSON.stringify({ id: 99, do: "confirm", question: q.question }) + "\n");
  await c.p.stdin.flush();
  const got = [await c.next((m) => m.id === 99 || m.event === "state"), await c.next((m) => m.id === 99 || m.event === "state")];
  expect(got.find((m) => m.id === 99)).toMatchObject({ ok: {} });
  expect(got.find((m) => m.event)!.state.asks).toEqual([]);
  c.p.stdin.end();
  expect(await c.p.exited).toBe(0);
}, 20_000);

test("the command on the user's own home only looks, for anything but our signed app", async () => {
  const root = tempDir("oncall-app-own-");
  seeded(join(root, ".shikigami"));
  const c = child({ HOME: root });
  expect((await c.send({ do: "hello", protocol: PROTOCOL })).ok.can).toEqual(LOOK);
  expect((await c.next((m) => m.event === "state")).state.asks).toHaveLength(1);
  expect(await c.send({ do: "act", act: { do: "refuse", id: "a1" } })).toMatchObject({ error: "readonly" });
  c.p.kill();
}, 20_000);

test("the mails that sessions wait for are listed, and stopping one takes a yes", async () => {
  const mail = chatPlatform("mail"), hour = 3_600_000, common = { chat: "work", as: "user" as const, owner: "claude-a", chatWide: false };
  expect((s.state() as any).mail).toEqual({ trouble: "", items: [] });
  registerWatch({ ...common, id: "m1@example.com", ttlMs: hour, about: { subject: "Quote", who: "ann@example.org" } }, process.env, now, mail);
  registerWatch({ ...common, id: "filter-1", ttlMs: hour, match: { from: "@example.org" }, once: true }, process.env, now - 1000, mail);
  registerWatch({ ...common, id: "over@example.com", ttlMs: 1 }, process.env, now - 1000, mail);
  // Nothing looks for new mail here.
  expect((s.state() as any).mail).toEqual({ trouble: "stopped", items: [
    { id: "m1@example.com", new: false, subject: "Quote", who: "ann@example.org", owner: "claude-a", from: "claude-a", canOpen: false, until: new Date(now + hour).toISOString(), last: undefined, answers: 0, once: false },
    { id: "filter-1", new: true, subject: "", who: "@example.org", owner: "claude-a", from: "claude-a", canOpen: false, until: new Date(now - 1000 + hour).toISOString(), last: undefined, answers: 0, once: true },
  ] });
  const { ask: q } = await act("unwatch", { id: "m1@example.com" });
  expect(q).toMatchObject({ detail: "Quote" });
  expect(readState(process.env, mail).watches).toHaveLength(3);
  expect(await confirm(q!.question)).toMatchObject({ ok: {} });
  expect((s.state() as any).mail.items.map((x: any) => x.id)).toEqual(["filter-1"]);
  expect(await act("unwatch", { id: "m1@example.com" })).toMatchObject({ error: "gone" });
  await act("mailstart");
  expect(ran.at(-1)!.slice(-2)).toEqual(["mail", "start"]);
});

test("the round through the mail: only for the app on this Mac, only from the signed one, and it asks first", async () => {
  const did: string[] = [];
  s = new AppSession(desk, { ...deps, round: { view: () => ({ items: [] }), act: async (verb, id, locale) => {
    if (verb === "ml-round") return { name: "", detail: "me@example.com", do: async () => { did.push("round " + locale); return undefined; } };
    did.push(verb + " " + id);
    return undefined;
  } } });
  // A phone's greeting has no people in it.
  expect((s.state() as any).mail.round).toBeUndefined();
  expect(await act("ml-round")).toMatchObject({ error: "unknown" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, locale: "ja", people: true });
  expect((s.state() as any).mail.round).toEqual({ items: [], work: true });
  const q = (await act("ml-round")).ask!;
  expect(q.detail).toBe("me@example.com");
  expect(did).toEqual([]);
  may = false;
  expect(await act("ml-dismiss", { id: "a" })).toMatchObject({ error: "readonly" });
  expect(await confirm(q.question)).toMatchObject({ error: "readonly" });
  may = true;
  await confirm((await act("ml-round")).ask!.question);
  await act("ml-dismiss", { id: "a" });
  expect(did).toEqual(["round ja", "ml-dismiss a"]);
});

test("the accounts of another site: shown when they are handed in, and covering one takes a yes", async () => {
  expect(await act("dy-on", { id: "a" })).toMatchObject({ error: "unknown" });
  expect((s.state() as any).douyin).toBeUndefined();
  const did: string[] = [];
  s = new AppSession(desk, { ...deps, accounts: {
    view: () => ({ installed: true, accounts: [], comments: [] }),
    act: async (verb, id, text) => {
      if (verb === "dy-on") return { name: "Clay", do: async () => { did.push("on " + id); return undefined; } };
      if (id === "gone") return "gone";
      did.push([verb, id, text].join(" "));
      return undefined;
    },
  } });
  expect((s.state() as any).douyin).toEqual({ installed: true, accounts: [], comments: [] });
  const q = (await act("dy-on", { id: "a" })).ask!;
  expect(q.name).toBe("Clay");
  expect(did).toEqual([]);
  may = false;
  expect(await confirm(q.question)).toMatchObject({ error: "readonly" });
  expect(did).toEqual([]);
  may = true;
  await confirm((await act("dy-on", { id: "a" })).ask!.question);
  expect(await act("dy-send", { id: "c", text: "thanks" })).toEqual({ id: 1, ok: {} });
  expect(await act("dy-send", { id: "gone", text: "thanks" })).toMatchObject({ error: "gone" });
  expect(did).toEqual(["on a", "dy-send c thanks"]);
});

test("the page of people: who only comments on Douyin is not there, whom the user moved or linked is", async () => {
  const fans = ["ann", "bea", "cleo"].map((n) => ({ key: "douyin:@" + n, app: "douyin" as const, name: n }));
  s = new AppSession(desk, { ...deps, accounts: { view: () => undefined, fans: () => fans, act: async () => undefined } });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const shown = () => ((s.state() as any).people.people as { accounts: { key: string }[]; sides: { circle: string }[] }[]).filter((p) => p.accounts.some((a) => a.key.startsWith("douyin:")));
  expect(shown()).toEqual([]);
  // Moved before, when they were all listed.
  move(desk, "douyin:@bea", "life");
  expect(shown().map((p) => [p.accounts.map((a) => a.key), p.sides[0]!.circle])).toEqual([[["douyin:@bea"], "life"]]);
  link(desk, { app: "lark", key: "ou_lin", name: "小林" }, { app: "douyin", key: "douyin:@cleo", name: "cleo" }, "said", now);
  expect(shown().flatMap((p) => p.accounts.map((a) => a.key)).sort()).toEqual(["douyin:@bea", "douyin:@cleo", "ou_lin"]);
});
test("the page of people: a change answers with how to take it back, and a sentence with what was noted", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect(s.state()).not.toHaveProperty("people"); // a phone and an older app do not ask for them
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const people = () => (s.state() as any).people.people as { id: string; name: string; sides: { parts: { what: string; text: string }[] }[] }[];
  expect(people().find((p) => p.id === "ou_lin")).toMatchObject({ name: "小林", degree: 1 });
  const { undo } = (await act("pp-set", { id: "ou_lin", tag: "tone", text: "casual" })).ok;
  expect(people().find((p) => p.id === "ou_lin")!.sides[0]!.parts).toMatchObject([{ what: "tone", text: "casual" }]);
  expect((await act("pp-undo", { id: undo })).ok).toEqual({});
  expect(people().find((p) => p.id === "ou_lin")!.sides[0]!.parts).toEqual([]);
  expect(await act("pp-undo", { id: undo })).toMatchObject({ error: "expired" });
  expect((await act("pp-say", { text: "小林坐我对面" })).ok).toMatchObject({ noted: [{ name: "小林", what: "near" }], unclear: [] });
  expect(await act("pp-set", { id: "ou_nobody", tag: "city", text: "杭州" })).toMatchObject({ error: "failed" });
  expect(ran).toEqual([]);
});

test("sessions and their chats: who is at what, without a word from the messages; a chat goes to another session only after a yes", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const moved: string[][] = [];
  let owner = "claude-a";
  desk.party = { members: () => [{ chat: "oc_g", owner, title: "联调群" }], leave: () => true, transfer: (...x) => { moved.push(x); owner = x[2]; return true; } };
  deps.run = async (...c) => { ran.push(c); return c.includes("who") ? JSON.stringify({ entries: ["a", "b"].map((x) => ({ kind: "claude", id: "claude-" + x, name: "会话" + x, project: "ledger", status: "idle", capabilities: { wake: "available" } })) }) : ""; };
  await s.lookAtSessions();
  updateState(process.env, (x) => { x.watches.push({ id: "om_1", chat: "oc_lin", as: "user", owner: "claude-a", created: now, expires: now + 1e6, position: 1, thread: null, chatWide: true, p2p: true, replies: [] } as never); });
  const web = () => (s.state() as any).people.web;
  expect(web().sessions.map((x: any) => [x.id, x.project])).toEqual([["claude-a", "ledger"], ["claude-b", "ledger"]]);
  expect(web().matters).toMatchObject([{ chat: "oc_g", name: "联调群", group: true, session: "claude-a", kind: "follows" }, { chat: "oc_lin", name: "小林", group: false, session: "claude-a", kind: "waits", who: "ou_lin" }]);
  const q = (await act("pp-hand", { id: "oc_g", person: "claude-b" })).ask!;
  expect(q).toMatchObject({ name: "联调群", detail: "会话b · ledger" });
  expect(moved).toEqual([]);
  expect((await confirm(q.question)).ok).toEqual({});
  expect(moved).toEqual([["oc_g", "claude-a", "claude-b"]]);
  const direct = (await act("pp-hand", { id: "oc_lin", person: "claude-b" })).ask!;
  await confirm(direct.question);
  expect(ran.at(-1)!.slice(-5)).toEqual(["lark", "handoff", "oc_lin", "--to", "claude-b"]);
  for (const to of ["claude-x", "claude-a"]) expect(await act("pp-hand", { id: "oc_lin", person: to })).toMatchObject({ error: "gone" });
  may = false;
  expect(await act("pp-hand", { id: "oc_lin", person: "claude-b" })).toMatchObject({ error: "readonly" });
});

test("a person's WeChat is read only where the user switches it on, and never without WeChat", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  await act("pp-say", { text: "微信里的林秋是我妈妈" });
  const mum = () => (s.state() as any).people.people.find((p: any) => p.name === "林秋").sides[0];
  const key = mum().key;
  expect(await act("pp-learn", { id: key, text: "on" })).toMatchObject({ error: "gone" });
  const found: string[] = [];
  let hit = true;
  const other = { app: "wechat", ref: "wechat", holds: () => true, plan: () => undefined, rooms: () => [], api: { resolve: async (_: string, name: string) => { found.push(name); if (!hit) throw Error("several"); return { chat: "wxid_mum" }; } } };
  desk.others.push(other as never);
  try {
    expect(mum().learn).toEqual({ on: false });
    hit = false;
    expect(await act("pp-learn", { id: key, text: "on" })).toMatchObject({ error: "failed" });
    expect(mum().learn).toEqual({ on: false });
    hit = true;
    expect(await act("pp-learn", { id: key, text: "on" })).toMatchObject({ ok: {} });
    expect(found).toEqual(["林秋", "林秋"]);
    expect(mum().learn).toEqual({ on: true });
    await act("pp-learn", { id: key, text: "off" });
    expect(mum().learn).toEqual({ on: false });
    expect(await act("pp-learn", { id: "ou_lin", text: "on" })).toMatchObject({ error: "gone" });
  } finally { desk.others.pop(); }
});

test("somebody found in WeChat by name can be named to be read, and then shows among the people", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const other = { app: "wechat", ref: "wechat", holds: () => true, plan: () => undefined, rooms: () => [], api: {} };
  desk.others.push(other as never);
  try {
    expect(await act("pp-learn", { id: "wechat:wxid_new", text: "on" })).toMatchObject({ error: "gone" });
    (s as any).found.set("wechat person 沈青", { at: now, items: [{ chat: "wxid_new", name: "沈青", scope: "person" }] });
    expect(await act("pp-learn", { id: "wechat:wxid_new", text: "on" })).toMatchObject({ ok: {} });
    expect((s.state() as any).people.people.find((p: any) => p.name === "沈青").sides[0].learn).toEqual({ on: true });
    expect(await act("pp-learn", { id: "wechat:wxid_new", text: "off" })).toMatchObject({ ok: {} });
  } finally { desk.others.pop(); }
});

test("pictures come without the learning from chats", async () => {
  desk.set("know", { on: false, at: 0, total: 0, queue: [] });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const asked: string[] = [], was = desk.api.get;
  (desk.api as any).get = async (...args: string[]) => { asked.push(args[1]!); return {}; };
  try { await s.lookAtFaces(); } finally { (desk.api as any).get = was; }
  expect(asked).toContain("+get-user");
});

test("a message that waits can go back to its session, to be written by what is noted now", async () => {
  desk.set("ask:m1", { id: "m1", owner: "claude-a", text: "To send in 小林:\n\n明天来我办公室聊", at: now, state: "open", message_for: { chat: "oc_lin", hash: "h" } });
  desk.set("ask:x1", { id: "x1", owner: "claude-a", text: "发布", at: now, state: "open" });
  const asks = () => (s.state() as any).asks as { id: string; who?: string }[];
  expect(asks().some((a) => a.who)).toBe(false); // an app or a phone that did not ask for people
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect(asks().find((a) => a.id === "m1")!.who).toBe("ou_lin");
  await act("pp-set", { id: "ou_lin", tag: "city", text: "上海" });
  expect(await act("pp-rewrite", { id: "x1" })).toMatchObject({ error: "gone" });
  may = false;
  expect(await act("pp-rewrite", { id: "m1" })).toMatchObject({ error: "readonly" });
  may = true;
  expect(await act("pp-rewrite", { id: "m1" })).toMatchObject({ ok: {} });
  expect(desk.get<any>("ask:m1")).toMatchObject({ state: "words", words: expect.stringContaining("上海") });
  expect(asks().map((a) => a.id)).toEqual(["x1"]);
  expect(await act("pp-rewrite", { id: "m1" })).toMatchObject({ error: "gone" });
});

test("dates: only for the app on this Mac, only from the signed one, and turning it on asks first", async () => {
  const did: string[] = [];
  s = new AppSession(desk, { ...deps, dates: { view: () => ({ on: false }), act: async (verb, id, words, locale) => {
    if (verb === "dt-on") return { name: "", detail: "Lark", do: async () => { did.push("on " + locale); return undefined; } };
    did.push([verb, id, words].join(" "));
    return undefined;
  } } });
  expect((s.state() as any).dates).toBeUndefined();
  expect(await act("dt-on")).toMatchObject({ error: "unknown" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, locale: "es", people: true });
  expect((s.state() as any).dates).toEqual({ on: false });
  const q = (await act("dt-on")).ask!;
  may = false;
  expect(await act("dt-yes", { id: "a", text: "Friday 3pm" })).toMatchObject({ error: "readonly" });
  expect(await confirm(q.question)).toMatchObject({ error: "readonly" });
  may = true;
  await confirm((await act("dt-on")).ask!.question);
  await act("dt-yes", { id: "a", text: "Friday 3pm" });
  expect(did).toEqual(["on es", "dt-yes a Friday 3pm"]);
});

test("to-dos: only for the app on this Mac, only from the signed one, and reading mail by itself asks first", async () => {
  const did: string[] = [];
  s = new AppSession(desk, { ...deps, todos: { view: () => ({ level: "off" }), act: async (verb, id, words, locale) => {
    if (verb === "td-level") return { name: "", detail: "me@example.com", do: async () => { did.push(words + " " + locale); return undefined; } };
    did.push(verb + " " + id);
    return undefined;
  } } });
  expect((s.state() as any).todos).toBeUndefined();
  expect(await act("td-level", { text: "auto" })).toMatchObject({ error: "unknown" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, locale: "ja", people: true });
  expect((s.state() as any).todos).toEqual({ level: "off" });
  may = false;
  expect(await act("td-done", { id: "a" })).toMatchObject({ error: "readonly" });
  expect(await act("td-open", { id: "a" })).toMatchObject({ error: "readonly" });
  may = true;
  const q = (await act("td-level", { text: "auto" })).ask!;
  expect(did).toEqual([]);
  await confirm(q.question);
  await act("td-done", { id: "a" }); await act("td-open", { id: "a" });
  expect(did).toEqual(["auto ja", "td-done a", "td-open a"]);
});

test("every step that the app can ask for is known here", async () => {
  const dir = join(import.meta.dir, "../app/desk"), files = readdirSync(dir).filter((f) => f.endsWith(".go"));
  const verbs = files.flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/\bVerb\s*=\s*"([^"]+)"/g)].map((m) => m[1]!)), { can } = (await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true })).ok;
  expect(verbs).toContain("dt-place");
  // The app renews an old service by itself, and starts it without an app that holds it up.
  expect(verbs.filter((v) => !["renew", "skip", "unskip"].includes(v) && !can.includes(v))).toEqual([]);
});

test("the mark on what an AI sends: for all, a person and a group, each taken back by its ID", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const state = () => s.state() as any, group = () => state().chats.find((c: any) => c.id === "oc_g");
  expect(state().marks).toEqual({ on: false });
  const all = await act("pp-mark", { tag: "all", text: "on" });
  expect(state().marks).toEqual({ on: true });
  const one = await act("pp-mark", { tag: "chats", id: "oc_g", text: "off" });
  expect(group().mark).toBe("off");
  await act("pp-mark", { tag: "chats", id: "oc_g", text: "" });
  expect(group().mark).toBeUndefined();
  // Changed since: the older undo has nothing to take back.
  expect(await act("pp-undo", { id: one.ok.undo })).toMatchObject({ error: "expired" });
  await act("pp-undo", { id: all.ok.undo });
  expect(state().marks).toEqual({ on: false });
  for (const bad of [{ tag: "x", text: "on" }, { tag: "all", text: "" }, { tag: "all", text: "maybe" }, { tag: "chats", id: "oc_unknown", text: "on" }]) expect(await act("pp-mark", bad)).toHaveProperty("error");
});

test("the mark of a direct chat is that of the person, the same as on their card", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect((s.state() as any).marks).toEqual({ on: false }); // a phone shows it too
  const lin = () => (chat("oc_lin") as any).mark;
  const one = await act("pp-mark", { tag: "chats", id: "oc_lin", text: "on" });
  expect(lin()).toBe("on");
  expect(marksOf()).toMatchObject({ people: { ou_lin: true }, chats: {} });
  await act("pp-undo", { id: one.ok.undo });
  expect(lin()).toBeUndefined();
  // What was set for this very chat counts first, so that is what changes.
  setMark("chats", ["oc_lin"], true);
  await act("pp-mark", { tag: "chats", id: "oc_lin", text: "off" });
  expect(lin()).toBe("off");
  expect(marksOf()).toMatchObject({ people: {}, chats: { oc_lin: false } });
});

test("how many messages an hour: on-call's own number, or that of the group a session follows", async () => {
  const limit = (id: string) => (chat(id) as any).limit;
  expect(limit("oc_lin")).toEqual({ most: 10 });
  await act("limit", { id: "oc_lin", app: "lark", text: "30" });
  expect([limit("oc_lin"), groupLimit(desk, "oc_lin")]).toEqual([{ most: 30 }, 30]);
  await act("limit", { id: "oc_lin", app: "lark", text: "" });
  expect(limit("oc_lin")).toEqual({ most: 10 });
  for (const text of ["0", "61", "1.5", "off", "-1"]) expect(await act("limit", { id: "oc_lin", app: "lark", text })).toMatchObject({ error: "unknown" });
  expect(await act("limit", { id: "oc_nobody", app: "lark", text: "20" })).toMatchObject({ error: "gone" });

  // Nothing counts by the hour in a group that a session only joined for a while.
  desk.party = { members: () => [], leave: () => true, transfer: () => true, hourly: (c) => hourlyOf(readState(), c), allow: (c, n) => { setLimit(c, n, process.env); } };
  expect(limit("oc_g")).toBeUndefined();
  expect(await act("limit", { id: "oc_g", app: "lark", text: "20" })).toMatchObject({ error: "gone" });
  const group = (fn: (m: any, p: any) => void) => updateState(process.env, (x) => { const p = (x as any).party; fn(p.members[0], p); });
  group((m) => { m.active = 1; m.keep = true; });
  expect(limit("oc_g")).toEqual({ most: 0, free: true });
  await act("limit", { id: "oc_g", app: "lark", text: "20" });
  expect(limit("oc_g")).toEqual({ most: 20, free: true });
  expect((readState() as any).party.members[0].limit).toBe(20);
  const first = Date.now() - 20 * 60_000;
  group((_, p) => { p.times = { oc_g: Array.from({ length: 20 }, (_, i) => first + i) }; });
  expect(limit("oc_g").until).toBe(new Date(Math.ceil((first + 3_600_000) / 60_000) * 60_000).toISOString());
  await act("limit", { id: "oc_g", app: "lark", text: "" });
  expect(limit("oc_g")).toEqual({ most: 0, free: true });
});

test("what is allowed, the plugins and who is left out are listed on the Mac and can be taken back", async () => {
  let open = true, list = [{ name: "crew", description: "d", when: "w", ready: true, added: "2026-12-01T00:00:00.000Z" }];
  s = new AppSession(desk, { ...deps, inbound: { on: () => open, off: () => { open = false; return true; } }, plugins: { list: () => list, drop: (n) => { list = list.filter((p) => p.name !== n); return true; } } });
  expect(s.state() as any).toMatchObject({ allowed: [{ kind: "inbound" }] }); // a phone
  expect((s.state() as any).plugins).toBeUndefined();
  expect(await act("pl-drop", { id: "crew" })).toMatchObject({ error: "unknown" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const until = now + 3_600_000;
  desk.set("mandate:m1", { id: "m1", owner: "claude-a", with: ["claude-b"], text: "改测试环境", by: desk.me(), at: now, until, did: [{ at: now, by: "claude-a", what: "x", undo: "y" }] });
  desk.set("mandate:free", { id: "free", owner: "*", with: [], text: "", by: desk.me(), at: now, until, did: [] }); // a setting of its own
  desk.set("reads:claude-a", { owner: "claude-a", by: desk.me(), at: now, until });
  desk.set("memo:n1", { id: "n1", path: "net.md", heading: "VPN", to: "colleagues", state: "on", ask: "q", at: now });
  desk.set("memo:n2", { id: "n2", path: "net.md", to: "colleagues", state: "asked", ask: "q2", at: now });
  desk.set("trusted", { owner: desk.me(), people: {}, all: { tenant: "t", at: now }, except: { ou_x: { name: "某人", at: now } } });
  const seen = () => s.state() as any;
  expect(seen().allowed.map((p: any) => [p.kind, p.id, p.text])).toEqual([["mandate", "m1", "改测试环境"], ["reads", "claude-a", ""], ["note", "n1", "net.md#VPN"], ["inbound", "claude", ""]]);
  expect(seen().allowed[0]).toMatchObject({ count: 1, until: new Date(until).toISOString() });
  for (const [tag, id] of [["mandate", "m1"], ["reads", "claude-a"], ["note", "n1"], ["inbound", "claude"]]) {
    expect(await act("pm-end", { id, tag })).toEqual({ id: 1, ok: {} });
    expect(await act("pm-end", { id, tag })).toMatchObject({ error: "gone" });
  }
  expect(seen().allowed).toEqual([]);
  expect(await act("pm-end", { id: "free", tag: "mandate" })).toMatchObject({ error: "gone" });
  expect(seen().free.on).toBeTrue();

  const q = await act("pl-drop", { id: "crew" });
  expect(seen().plugins).toHaveLength(1); // asked first
  await confirm(q.ask!.question);
  expect(seen().plugins).toEqual([]);

  expect(seen().except).toEqual([{ id: "ou_x", name: "某人", app: "lark" }]);
  await confirm((await act("unexcept", { id: "ou_x" })).ask!.question);
  expect(seen().except).toEqual([]);
  expect(desk.trusted()).toEqual({}); // covered as a colleague, not named
});

test("the page of a connection is put aside from the Mac only", async () => {
  s = new AppSession(desk, deps);
  expect((s.state() as any).aside).toBeUndefined();
  expect(await act("cn-aside", { id: "mail", text: "on" })).toMatchObject({ error: "unknown" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect((s.state() as any).aside).toEqual([]);
  expect(await act("cn-aside", { id: "lark", text: "on" })).toMatchObject({ error: "unknown" });
  await act("cn-aside", { id: "mail", text: "on" });
  await act("cn-aside", { id: "mail", text: "on" });
  await act("cn-aside", { id: "wecom", text: "on" });
  expect((s.state() as any).aside).toEqual(["mail", "wecom"]);
  await act("cn-aside", { id: "mail", text: "off" });
  expect((s.state() as any).aside).toEqual(["wecom"]);
  may = false;
  expect(await act("cn-aside", { id: "wecom", text: "off" })).toMatchObject({ error: "readonly" });
});

test("what reads the chats for sessions is set from the Mac only", async () => {
  const did: unknown[][] = [];
  s = new AppSession(desk, { ...deps, receiving: { view: (apps) => ({ apps }), act: (...x) => { did.push(x); return x[1] !== "none"; }, changed: () => {} } });
  expect((s.state() as any).receive).toBeUndefined();
  expect(await act("in-hook", { id: "claude", text: "on" })).toMatchObject({ error: "unknown" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect((s.state() as any).receive.apps).toContain("lark");
  expect(await act("in-hook", { id: "claude", text: "on" })).toEqual({ id: 1, ok: {} });
  expect(await act("in-auto", { id: "none", text: "off" })).toMatchObject({ error: "failed" });
  may = false;
  expect(await act("in-x", { id: "x", text: "on" })).toMatchObject({ error: "readonly" });
  expect(did).toEqual([["in-hook", "claude", true], ["in-auto", "none", false]]);
});

test("the rules that a session follows a group by have an origin and go back to the usual", async () => {
  const { noteOrigin } = await import("../src/origin.ts"), { party, setAcks, setHold, setTrusted } = await import("../src/platforms/lark/party/party.ts"), { followRule, followRules, setFollowRule } = await import("../src/platforms/lark/party/follow.ts");
  desk.party = { members: () => party(readState()).members, leave: () => true, transfer: () => true, followed: (c, l, x) => followRules(x ?? readState(), c, l), rule: (r, c, x) => followRule(x ?? readState(), r, c), setRule: (r, c, to) => setFollowRule(r, c, to, process.env) };
  const g = () => chat("oc_g") as any;
  updateState(process.env, (x) => { party(x).members = [{ chat: "oc_g", owner: "claude-a", title: "联调群", joined: 1, active: now, tenant: null }]; });
  expect(g().follow).toMatchObject({ wakes: "mine", told: "" }); // a phone: the rules, not what the session was told
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect(g().follow.told).not.toBe("");
  expect(g().follow).toMatchObject({ wakes: "mine", acks: false, results: 0, trusted: false, wish: "" });
  expect(g().origins).toEqual({});
  setAcks("oc_g", true, process.env); setHold("oc_g", 5, process.env); setTrusted("oc_g", true, process.env);
  noteOrigin({ rule: "results", chat: "oc_g", was: null, now: 5, by: "session", who: "claude-a" });
  expect([g().origins.acks.by, g().origins.results.by, g().origins.trust.by]).toEqual(["", "session", ""]);
  await act("ch-back", { id: "oc_g", app: "lark", text: "results" });
  expect(g().follow.results).toBe(0);
  for (const text of ["acks", "trust"]) expect(await act("ch-plain", { id: "oc_g", app: "lark", text })).toEqual({ id: 1, ok: {} });
  expect(await act("ch-plain", { id: "oc_g", app: "lark", text: "trust" })).toMatchObject({ error: "gone" });
  expect(await act("ch-plain", { id: "oc_g", app: "lark", text: "limit" })).toMatchObject({ error: "gone" });
  expect(g().follow).toMatchObject({ acks: false, trusted: false });
  expect(g().origins).toEqual({});
});

test("who set a rule: the user or a session, which can be taken back or kept", async () => {
  const { note } = await import("../src/platforms/lark/oncall-session.ts"), of = (id: string) => (chat(id) as any).origins;
  expect(of("oc_lin")).toEqual({});
  desk.set("send-limit:oc_lin", 25); // from before there were notes
  expect(of("oc_lin")).toEqual({ limit: { by: "" } });
  await act("limit", { id: "oc_lin", app: "lark", text: "30" });
  await act("ch-wish", { id: "oc_lin", app: "lark", text: "别聊价格" });
  await act("pp-mark", { id: "oc_g", tag: "chats", text: "on" });
  expect([of("oc_lin").limit.by, of("oc_lin").wish.by, of("oc_g").mark.by]).toEqual(["user", "user", "user"]);

  await note(desk, ["oc_lin", "价格随便聊"], () => "claude-aaaa0001");
  expect(chat("oc_lin")).toMatchObject({ wish: "价格随便聊", origins: { wish: { by: "session" } } });
  // Words let nothing more out: they are marked and not brought up.
  expect((s.state() as any).loosened).toEqual([]);
  await act("ch-back", { id: "oc_lin", app: "lark", text: "wish" });
  expect(chat("oc_lin")).toMatchObject({ wish: "别聊价格", origins: { wish: { by: "user" } } });
  expect(await act("ch-back", { id: "oc_lin", app: "lark", text: "wish" })).toMatchObject({ error: "gone" });
  expect(note(desk, ["oc_lin", "价格随便聊"], () => "claude-aaaa0001")).rejects.toThrow("took exactly this back");
  await note(desk, ["oc_lin", "回短一点"], () => "claude-aaaa0001");
  await act("ch-keep", { id: "oc_lin", app: "lark", text: "wish" });
  expect(chat("oc_lin")).toMatchObject({ wish: "回短一点", origins: { wish: { by: "user" } } });

  const { noteOrigin } = await import("../src/origin.ts");
  desk.party = { members: () => (readState() as any).party.members, leave: () => true, transfer: () => true, hourly: (c) => hourlyOf(readState(), c), allow: (c, n) => { setLimit(c, n, process.env); } };
  updateState(process.env, (x) => { const m = (x as any).party.members[0]; m.active = 1; m.keep = true; m.limit = 40; });
  noteOrigin({ rule: "limit", chat: "oc_g", was: 10, now: 40, by: "session", who: "claude-aaaa0001", looser: { from: 10, to: 40 } });
  expect((s.state() as any).loosened).toMatchObject([{ chat: "oc_g", app: "lark", rule: "limit", from: "10", to: "40" }]);
  await act("ch-back", { id: "oc_g", app: "lark", text: "limit" });
  expect([(s.state() as any).loosened, (readState() as any).party.members[0].limit]).toEqual([[], 10]);
});

test("how freely a chat is answered: a level the user picks, with its own number", async () => {
  expect(chat("oc_lin")).toMatchObject({ level: "normal", levels: ["careful", "normal"], review: false });
  await act("limit", { id: "oc_lin", app: "lark", text: "30" });
  await act("level", { id: "oc_lin", app: "lark", text: "careful" });
  expect(chat("oc_lin")).toMatchObject({ level: "careful", review: true, limit: { most: 10 } });
  // Small talk is for groups, and a session that follows one goes by its own settings.
  for (const id of ["oc_lin", "oc_g"]) expect(await act("level", { id, app: "lark", text: "casual" })).toMatchObject({ error: "unknown" });
  expect(await act("level", { id: "oc_nobody", app: "lark", text: "careful" })).toMatchObject({ error: "gone" });
  await act("review", { id: "oc_g" });
  expect(chat("oc_g")).toMatchObject({ level: "careful", levels: ["careful", "normal"] });
  await act("level", { id: "oc_g", app: "lark", text: "normal" });
  expect(chat("oc_g")).toMatchObject({ level: "normal", review: false });
  const p = desk.plan();
  desk.set("plan", { ...p, targets: { ...p.targets, oc_ride: { chat: "oc_ride", scope: "group", name: "周末骑行", since: 1 } } });
  await act("level", { id: "oc_ride", app: "lark", text: "casual" });
  expect(chat("oc_ride")).toMatchObject({ level: "casual", levels: ["careful", "normal", "casual"], sparing: false, limit: { most: 20 } });
  // A phone with an older app does not know this one, and shows the usual one instead of a wrong one.
  await act("level", { id: "oc_ride", app: "lark", text: "sparing" });
  expect(chat("oc_ride")).toMatchObject({ level: "normal", levels: ["careful", "normal", "casual"], sparing: true, limit: { most: 10 } });
  expect(chat("oc_ride")!.share).toBeUndefined();
  for (const id of ["oc_lin", "oc_g"]) { expect(chat(id)!.sparing).toBeUndefined(); expect(await act("level", { id, app: "lark", text: "sparing" })).toMatchObject({ error: "unknown" }); }
});

test("how the user writes in one chat: set by them, taken back, and nothing lost by a text that does not fit", async () => {
  expect((s.state() as any).usual).toBeString();
  expect(chat("oc_lin")).toMatchObject({ wish: "" });
  await act("ch-voice", { id: "oc_lin", app: "lark", text: "很短" });
  await act("ch-voice", { id: "oc_lin", app: "lark", text: "更短" });
  await act("ch-wish", { id: "oc_lin", app: "lark", text: "别聊价格" });
  expect(chat("oc_lin")).toMatchObject({ voice: { text: "更短", before: "很短" }, wish: "别聊价格" });
  expect(desk.get<string>("note:oc_lin")).toBe("别聊价格");
  for (const [verb, text] of [["ch-voice", "字".repeat(201)], ["ch-wish", "x".repeat(501)], ["ch-voice", undefined]] as const) expect(await act(verb, { id: "oc_lin", app: "lark", text })).toMatchObject({ error: "unknown" });
  expect(chat("oc_lin")).toMatchObject({ voice: { text: "更短" }, wish: "别聊价格" });
  // One that a session follows has no note, but a way of writing.
  expect(await act("ch-wish", { id: "oc_g", app: "lark", text: "x" })).toMatchObject({ error: "gone" });
  await act("ch-voice", { id: "oc_g", app: "lark", text: "short" });
  expect(chat("oc_g")).toMatchObject({ voice: { text: "short" } });
  expect(chat("oc_g")).not.toHaveProperty("wish");
  expect(await act("ch-voice", { id: "oc_nobody", app: "lark", text: "x" })).toMatchObject({ error: "gone" });
  await act("ch-voice", { id: "oc_lin", app: "lark", text: "" });
  await act("ch-wish", { id: "oc_lin", app: "lark", text: "" });
  expect(chat("oc_lin")).toMatchObject({ voice: { text: "", before: "更短" }, wish: "" });
});

test("learning from a chat: for one that is covered and without the mark, and a stop leaves nothing", async () => {
  const waits = Promise.withResolvers<never>();
  desk.style = () => ({ self: "ou_me", isChat: () => true, kind: async () => "direct", direct: async () => ({ chats: [], more: false }), read: () => waits.promise });
  expect(await act("ch-learn", { id: "oc_nobody", app: "lark" })).toMatchObject({ error: "gone" });
  setMark("chats", ["oc_lin"], true, process.env);
  expect(await act("ch-learn", { id: "oc_lin", app: "lark" })).toMatchObject({ error: "unknown" });
  setMark("chats", ["oc_lin"], null, process.env);
  await act("ch-learn", { id: "oc_lin", app: "lark" });
  expect(chat("oc_lin")).toMatchObject({ learn: { state: "reading" } });
  for (const text of ["use", "drop x", "nonsense"]) expect(await act("ch-learn", { id: "oc_lin", app: "lark", text })).toMatchObject({ error: "gone" });
  await act("ch-learn", { id: "oc_lin", app: "lark", text: "stop" });
  expect(chat("oc_lin")).not.toHaveProperty("learn");
});

test("what was read for learning is shown only where it was pressed for; elsewhere, that it goes on and where to look", async () => {
  const phone = new AppSession(desk, deps), at = now - 86_400_000 * 20, WORDS = /圈几点|七点|收到了呢|很短/;
  const line = (i: number, mine: boolean) => ({ message_id: (mine ? "a" : "q") + i, content: mine ? "七点" + "甲乙丙丁戊己"[i % 6] + "子丑寅卯辰巳午"[i % 7] : "第" + "一二三四五六七"[i % 7] + "圈几点" + "啊哦呀呢吧"[i % 5] + "?", msg_type: "text", sender: { id: mine ? "ou_me" : "ou_lin" }, create_time: String(at + i * 3_600_000 + (mine ? 60_000 : 0)) });
  desk.style = () => ({ self: "ou_me", recorded: false, isChat: () => true, kind: async () => "direct", direct: async () => ({ chats: [], more: false }), read: async () => ({ messages: Array.from({ length: 40 }, (_, i) => [line(i, false), line(i, true)]).flat() as never, complete: true }) });
  const runs = new Map<string, string>();
  desk.agent = ((what: string, ...rest: string[]) => {
    if (what === "result") return { id: rest[0], state: "ended", code: 0, residual: false, reply: runs.get(rest[0]!)!.startsWith("Describe") ? '{"rules":"很短","examples":[1,2]}' : '{"replies":["收到了呢","收到了呢","收到了呢"]}' };
    const id = rest[rest.indexOf("--run-id") + 1]!;
    runs.set(id, rest.at(-1)!);
    return { id };
  }) as never;
  const hello = (x: AppSession, more: object) => x.handle(JSON.stringify({ id: 1, do: "hello", protocol: PROTOCOL, ...more }));
  await hello(s, { people: true }); await hello(phone, {});
  const learn = (x: AppSession) => (x.state() as { chats: { id: string; learn?: object }[] }).chats.find((c) => c.id === "oc_lin")?.learn as { state: string; on?: string } | undefined;
  const press = (x: AppSession, text = "") => x.handle(JSON.stringify({ id: 1, do: "act", act: { do: "ch-learn", id: "oc_lin", app: "lark", text } }));
  const ready = async (x: AppSession) => { while (learn(x)?.state !== "ready") await Bun.sleep(20); };
  for (const [here, there, on] of [[s, phone, "mac"], [phone, s, "phone"]] as const) {
    await press(here);
    expect(learn(there)).toEqual({ state: "writing", on });
    await ready(here);
    expect(learn(here)).toMatchObject({ n: 40, tries: [{ then: "收到了呢" }, {}, {}] });
    expect(learn(there)).toEqual({ state: "ready", on });
    expect(JSON.stringify(there.state())).not.toMatch(WORDS);
    expect(JSON.stringify(desk.get("learning"))).not.toMatch(WORDS);
    expect(await press(there, "use")).toMatchObject({ error: "gone" });
    await press(here, "stop");
    expect([learn(here), learn(there)]).toEqual([undefined, undefined]);
  }
  // Kept, the examples stay on the Mac too: a phone is told how many there are.
  const voice = (x: AppSession) => (x.state() as { chats: { id: string; voice?: object }[] }).chats.find((c) => c.id === "oc_lin")!.voice;
  await press(s); await ready(s); await press(s, "use");
  expect(voice(s)).toMatchObject({ text: expect.stringContaining(" → 七点"), learnt: 40 });
  expect(voice(phone)).toMatchObject({ text: "很短", hidden: 5, learnt: 40 });
  await act("ch-voice", { id: "oc_lin", app: "lark", text: "更短" });
  expect(voice(s)).toMatchObject({ before: expect.stringContaining(" → 七点") });
  expect(voice(phone)).toMatchObject({ text: "更短", before: "" });
  expect(JSON.stringify(phone.state())).not.toMatch(/圈几点|七点/);
  // A window that was closed in the middle is no more.
  desk.set("learning", { id: "x", pid: 2 ** 30, chat: "oc_lin", ready: true, on: "mac" });
  expect(learn(phone)).toBeUndefined();
}, 30_000);

test("sessions go by their title and say what they do, for the window on this Mac and never for a phone", async () => {
  deps.doing = (id) => (id === "claude-a" ? { id: "a", title: "八月对账", dir: "/work/ledger", text: "差三笔，等补单", from: "summary", at: now - 7_200_000, last: now, stale: true } : undefined);
  (s as any).live = [{ id: "claude-a", name: "ledger-a9", project: "ledger", busy: false, keys: ["claude-a"] }];
  ask("a1", "发布");
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect(JSON.stringify(s.state())).not.toMatch(/八月对账|差三笔/);
  expect((s.state() as any).asks[0].from).toBe("ledger-a9");
  expect(chat("oc_g")).toMatchObject({ sessionName: "ledger", session: "idle" }); // the phone gets the project
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  s.state();
  await s.lookAtDoings();
  const x = s.state() as any;
  expect(x.asks[0].from).toBe("八月对账");
  expect(chat("oc_g")).toMatchObject({ sessionName: "八月对账" });
  expect(x.people.web.sessions.find((w: any) => w.id === "claude-a")).toMatchObject({ name: "八月对账", code: "ledger-a9", doing: "差三笔，等补单", since: expect.any(String), last: expect.any(String) });
});

test("the user chooses among the AIs that are there, and what rested goes on", async () => {
  const home = process.env.SHIKIGAMI_HOME;
  process.env.SHIKIGAMI_HOME = tempDir("oncall-app-ai-");
  try {
    deps.ask = async () => ({ wacli: false, ais: [{ id: "claude", name: "Claude Code", ready: true }, { id: "pi", name: "Pi", ready: false }, { id: "ollama", name: "Ollama", ready: true, models: ["a", "b"] }, { id: "agy", name: "Antigravity CLI", ready: true }] });
    const ai = () => (s.state() as any).ai;
    await send({ id: 1, do: "hello", protocol: PROTOCOL });
    await act("ai-look");
    expect(ai()).toBeUndefined(); // a phone
    await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
    expect(ai()).toMatchObject({ on: "claude", name: "Claude Code", model: "", chosen: false });
    for (const [id, text] of [["pi", ""], ["codex", ""], ["ollama", ""], ["ollama", "c"]] as const) expect(await act("ai-set", { id, text })).toMatchObject({ error: "gone" });
    expect(await act("ai-set", { id: "ollama", text: "b" })).toEqual({ id: 1, ok: {} });
    expect(ai()).toMatchObject({ on: "ollama", name: "Ollama", model: "b", chosen: true });
    expect(ai()).toMatchObject({ small: "", saves: true }); // a server has no smaller one
    expect(await act("ai-set", { id: "agy" })).toEqual({ id: 1, ok: {} });
    expect(ai()).toMatchObject({ on: "agy", model: "", small: "Gemini Helium (Low)", chosen: true });
    await act("ai-small", { text: "off" });
    expect(ai()).toMatchObject({ on: "agy", model: "", saves: false });
    await act("ai-small", { text: "on" });
    expect(ai()).toMatchObject({ on: "agy", model: "", saves: true, small: "Gemini Helium (Low)" });
    expect(ai().found.find((x: any) => x.id === "agy").models).toBeUndefined();
    expect(await act("ai-set", { id: "claude" })).toEqual({ id: 1, ok: {} });
    expect(await act("ai-small", { text: "maybe" })).toMatchObject({ error: "unknown" });
    expect(await act("ai-small", { text: "off" })).toEqual({ id: 1, ok: {} });
    expect(ai()).toMatchObject({ on: "claude", chosen: true, saves: false });
    expect(await act("ai-small", { text: "on" })).toEqual({ id: 1, ok: {} });
    expect(ai().saves).toBeTrue();
    // A second one for when the allowance is used up: only one that is ready, and never the first itself.
    expect(ai().spare).toBeUndefined();
    for (const id of ["pi", "claude", "codex"]) expect(await act("ai-spare", { id })).toMatchObject({ error: "gone" });
    expect(await act("ai-spare", { id: "ollama", text: "b" })).toEqual({ id: 1, ok: {} });
    expect(ai().spare).toEqual({ id: "ollama", name: "Ollama", model: "b" });
    // A chat can be kept to the first one; a phone is not told of any of it.
    const inGroup = () => (s.state() as any).chats.filter((c: any) => c.spare !== undefined);
    const one = inGroup()[0];
    if (one) {
      expect(one.spare).toBe("on");
      expect(await act("ch-spare", { id: one.id, app: one.app, text: "maybe" })).toMatchObject({ error: "unknown" });
      expect(await act("ch-spare", { id: one.id, app: one.app, text: "off" })).toEqual({ id: 1, ok: {} });
      expect(inGroup().find((c: any) => c.id === one.id).spare).toBe("off");
    }
    expect(one).toBeDefined();
    expect(await act("ai-spare", { id: "" })).toEqual({ id: 1, ok: {} });
    expect(inGroup()).toEqual([]);
    expect(ai().spare).toBeUndefined();
    expect(ai().sort).toBe("hint"); // whose a message is: nothing is set at first
    expect(await act("ai-sort", { text: "maybe" })).toMatchObject({ error: "unknown" });
    for (const to of ["off", "auto", "hint"]) { expect(await act("ai-sort", { text: to })).toEqual({ id: 1, ok: {} }); expect(ai().sort).toBe(to); }
    // The models that a program lists for this account, for replies and for sorting.
    deps.models = async () => ({ claude: { list: [{ id: "opus", name: "Opus 5.6", kind: "strong" }, { id: "haiku", name: "Haiku 5.5", kind: "quick" }], own: "Opus 5.6" } });
    await act("ai-look");
    await Bun.sleep(1);
    expect(ai().found.find((x: any) => x.id === "claude")).toMatchObject({ own: "Opus 5.6", light: "Haiku", offers: [{ id: "opus" }, { id: "haiku" }] });
    for (const text of ["gone", "--tools"]) expect(await act("ai-set", { id: "claude", text })).toMatchObject({ error: "gone" });
    expect(await act("ai-set", { id: "claude", text: "opus" })).toEqual({ id: 1, ok: {} });
    expect(ai()).toMatchObject({ on: "claude", model: "opus", sorter: { id: "claude", model: "", own: false }, refused: [] });
    expect(await act("ai-tidy", { id: "claude", text: "=" })).toEqual({ id: 1, ok: {} });
    expect(ai()).toMatchObject({ saves: false, sorter: { id: "claude", own: true } });
    expect(await act("ai-tidy", { id: "ollama", text: "a" })).toEqual({ id: 1, ok: {} });
    expect(ai()).toMatchObject({ on: "claude", model: "opus", sorter: { id: "ollama", name: "Ollama", model: "a", own: false } });
    for (const [id, text] of [["ollama", ""], ["pi", ""], ["claude", "c"]] as const) expect(await act("ai-tidy", { id, text })).toMatchObject({ error: "gone" });
    refuse(process.env, { id: "claude", model: "opus" });
    expect(ai().refused).toEqual([{ name: "Claude Code", model: "Opus 5.6" }]);
    expect(await act("ai-set", { id: "claude", text: "opus" })).toEqual({ id: 1, ok: {} }); // picked once more
    expect(ai().refused).toEqual([]);
    expect(await act("ai-tidy", { id: "claude" })).toEqual({ id: 1, ok: {} });
    expect(ai()).toMatchObject({ sorter: { id: "claude", model: "", own: false }, saves: true });
    expect(await act("all-go", { app: "wechat", id: "" })).toMatchObject({ error: "gone" }); // nothing stands still
    may = false;
    expect(await act("ai-small", { text: "off" })).toMatchObject({ error: "readonly" });
    expect(await act("ai-set", { id: "claude" })).toMatchObject({ error: "readonly" });
  } finally { if (home === undefined) delete process.env.SHIKIGAMI_HOME; else process.env.SHIKIGAMI_HOME = home; }
});

test("the Skill that gives the voice is shared with the command line, never shown to a phone", async () => {
  const kept = ["HOME", "SHIKIGAMI_HOME", "CLAUDE_CONFIG_DIR", "CODEX_HOME", "PI_CODING_AGENT_DIR"], had = Object.fromEntries(kept.map((k) => [k, process.env[k]]));
  const root = tempDir("oncall-app-voice-");
  for (const k of kept) delete process.env[k];
  Object.assign(process.env, { HOME: root, SHIKIGAMI_HOME: join(root, "shiki") });
  try {
    const dir = join(root, ".claude", "skills", "mine");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "SKILL.md"), "---\nname: mine\n---\nShort.");
    const voice = () => (s.state() as any).voice;
    await send({ id: 1, do: "hello", protocol: PROTOCOL });
    expect(voice()).toBeUndefined(); // a phone
    expect(await act("vo-set", { id: "anything" })).toMatchObject({ error: "unknown" });
    await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
    expect(voice()).toMatchObject({ on: false, state: "off", found: [{ name: "mine" }] });
    const id = voice().found[0].id;
    expect(await act("vo-set", { id })).toEqual({ id: 1, ok: {} });
    expect(voice()).toMatchObject({ on: true, name: "mine", state: "ok", cut: false });
    expect(voiceOf(process.env).state).toBe("ok");
    expect(await act("vo-set", { id: "000000000000" })).toMatchObject({ error: "gone" });
    expect(voice()).toMatchObject({ on: true, name: "mine" });
    // As the command line leaves it.
    dropVoice(process.env);
    expect(voice()).toMatchObject({ on: false });
    chooseVoice(process.env, voiceCandidates(process.env)[0]!.path);
    unlinkSync(join(dir, "SKILL.md"));
    expect(voice()).toMatchObject({ on: true, state: "missing" });
    expect(await act("vo-set", { id })).toMatchObject({ error: "gone" });
    may = false;
    expect(await act("vo-off")).toMatchObject({ error: "readonly" });
    may = true;
    expect(await act("vo-off")).toEqual({ id: 1, ok: {} });
    expect(voice()).toMatchObject({ on: false, found: [] });
  } finally { for (const k of kept) if (had[k] === undefined) delete process.env[k]; else process.env[k] = had[k]; }
});

test("a direct chat in which a session waits for an answer is in the list with that session, and can be stopped", async () => {
  const watch = (id: string, owner: string, created: number, more: object = {}) => ({ id, chat: "oc_nora", as: "user", replies: [], owner, position: 1, created, expires: now + 3_600_000, p2p: true, ...more });
  updateState(process.env, (x) => { x.watches.push(watch("om_1", "claude-b", now - 2_000) as never, watch("om_2", "claude-c", now - 1_000) as never); });
  desk.set("name:oc_nora", { name: "Nora", at: now, by: "ou_me", session: "" });
  expect(chat("oc_nora")).toMatchObject({ state: "covered", scope: "person", followed: true });
  expect(desk.status().coverage.separate.find((c) => c.chat === "oc_nora")).toMatchObject({ party: false, by: "claude-c" });
  // The one it was handed to counts, whoever wrote last.
  updateState(process.env, (x) => { x.watches.push(watch("om_0", "claude-d", now - 9_000, { sole: { at: now - 9_000 } }) as never); });
  expect(desk.status().coverage.separate.find((c) => c.chat === "oc_nora")).toMatchObject({ by: "claude-d" });
  desk.exec = async () => "";
  expect(await act("hold", { id: "oc_nora" })).toEqual({ id: 1, ok: {} });
  expect(readState().watches).toEqual([]);
  expect(chat("oc_nora")).toMatchObject({ state: "held" }); // stays in the list, to be switched on again
});

test("a session that stopped for the user gets their answer once, marked as passed on; one that goes on gets none", async () => {
  const sent: string[][] = [], at = now - 60_000;
  let waits = [{ id: "claude-bbbbbbbb", title: "分页", text: "选一种分页", at, picks: ["1. 按页", "2. 按游标"] }], out: string | null = '{"v":1,"wake":"accepted","channel":"dm-x","seq":1}';
  s = new AppSession(desk, { ...deps, run: async (...c: string[]) => { if (c[0] === "ocs" && c[1] === "dm") { sent.push(c); return out; } return null; }, blocked: () => [{ id: "x1", title: "对账", text: "想跑一次", at }], awaits: async () => waits });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  await s.lookAtSessions();
  expect((s.state() as any).awaits).toMatchObject([{ id: "claude-bbbbbbbb", can: true, picks: "1. 按页\n2. 按游标" }]);
  expect((s.state() as any).blocked[0].can).toBeUndefined();
  const say = (id: string, tag: number, words = "2. 按游标") => act("aw-say", { id, tag: String(tag), text: words });
  expect(await say("claude-bbbbbbbb", at - 1)).toMatchObject({ error: "gone" }); // it asked something else before
  expect(await say("x1", at)).toMatchObject({ error: "gone" }); // a permission check is not answered from here
  expect(sent).toEqual([]);
  out = '{"v":1,"wake":"failed"}';
  expect(await say("claude-bbbbbbbb", at)).toMatchObject({ error: "failed" });
  expect((s.state() as any).awaits).toHaveLength(1);
  out = '{"v":1,"wake":"accepted","channel":"dm-x","seq":2}';
  expect((await say("claude-bbbbbbbb", at)).error).toBeUndefined();
  expect(sent).toHaveLength(2);
  expect(sent[1]!.at(-1)).toMatch(/2\. 按游标[\s\S]*oncall asked [0-9a-f]{8}/);
  expect(tabAnswers(desk)).toMatchObject([{ owner: "claude-bbbbbbbb", words: "2. 按游标", via: "app" }]);
  expect((s.state() as any).awaits).toEqual([]);
  waits = [];
  expect(await say("claude-bbbbbbbb", at)).toMatchObject({ error: "gone" });
});

test("what a session cannot do without the user, and what is open, are in the state; one of a session can be ticked off", async () => {
  const item = put(desk, undefined, { what: "对字段", owner: "claude-aaaaaaaa", waits: "小林", next: "改脚本" }, now - 60_000);
  let stopped = now;
  s = new AppSession(desk, { ...deps, blocked: () => [{ id: "x1", title: "对账", text: "想在测试环境跑一次", at: now }], awaits: async () => [{ id: "claude-bbbbbbbb", title: "分页", text: "选一种分页", at: stopped }] });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  await s.lookAtSessions();
  expect(s.state()).toMatchObject({ board: [{ id: item.id, what: "对字段", waits: "小林", next: "改脚本" }], blocked: [{ id: "x1", name: "对账", text: "想在测试环境跑一次" }], awaits: [{ id: "claude-bbbbbbbb", name: "分页", text: "选一种分页" }] });
  // Seen, it is gone until the session stops anew.
  expect((await act("aw-seen", { id: "claude-bbbbbbbb" })).error).toBeUndefined();
  expect((s.state() as any).awaits).toEqual([]);
  stopped = now + 60_000;
  await s.lookAtSessions();
  expect((s.state() as any).awaits).toHaveLength(1);
  expect(await act("aw-seen", { id: "claude-cccccccc" })).toMatchObject({ error: "gone" });
  expect((await act("bd-done", { id: item.id })).error).toBeUndefined();
  expect(items(desk)).toEqual([]);
  expect(await act("bd-done", { id: item.id })).toMatchObject({ error: "gone" });
});

test("the user marks something in a daily report as done, and takes it back", async () => {
  const marks: [string, boolean][] = [];
  s = new AppSession(desk, { ...deps, daily: { latest: () => ({}), view: () => ({}), year: () => undefined, mark: (id, over) => { marks.push([id, over]); return id === "0a1b2c3d4e5f"; } } });
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect((await act("dd-done", { id: "0a1b2c3d4e5f" })).error).toBeUndefined();
  expect((await act("dd-open", { id: "0a1b2c3d4e5f" })).error).toBeUndefined();
  expect(await act("dd-done", { id: "x" })).toMatchObject({ error: "gone" });
  expect(marks).toEqual([["0a1b2c3d4e5f", true], ["0a1b2c3d4e5f", false], ["x", true]]);
});

test("the button beside a fault ends a receiver that stands still; signing in works without Rex", async () => {
  const old = process.env.SHIKIGAMI_HOME;
  process.env.SHIKIGAMI_HOME = tempDir("oncall-app-home-");
  mkdirSync(join(process.env.SHIKIGAMI_HOME, "oncall"));
  try {
    desk.set("lastPoll", now - 120_000);
    desk.set("pid", 4711);
    expect((await act("retry")).error).toBeUndefined();
    expect(desk.get("pid")).toBe(0);
    desk.set("error", "Lark login changed");
    const file = join(process.env.SHIKIGAMI_HOME, "oncall", "lark-login.command");
    for (const rex of [false, true]) {
      ran = [];
      s = new AppSession(desk, { ...deps, hasRex: () => rex, run: async (...c) => { ran.push(c); return c[0] === "rex" ? null : ""; } });
      expect((await act("retry")).error).toBeUndefined();
      expect(ran.at(-1)).toEqual(["open", "-a", "Terminal", file]);
      expect(readFileSync(file, "utf8")).toContain("exec lark-cli auth login");
    }
    s = new AppSession(desk, { ...deps, run: async (...c) => { ran.push(c); return ""; } });
    ran = [];
    // Without a network there is nothing to sign in to.
    desk.set("error", unreached("en"));
    expect((await act("retry")).error).toBeUndefined();
    expect(ran).toEqual([]);
    desk.set("error", "Lark login changed");
    await act("retry");
    expect(ran.map((c) => c[0])).toEqual(["rex", "open"]);
  } finally { if (old === undefined) delete process.env.SHIKIGAMI_HOME; else process.env.SHIKIGAMI_HOME = old; }
});

test("a live Codex task overrides a stale closed tab; reopen uses the group's owner, never a caller's guess", async () => {
  const owner = "codex-de08bff7";
  updateState(process.env, x => { (x as any).party.members[0].owner = owner; });
  deps.tabs = () => ({ [owner]: { gone: true, misses: 3 } });
  deps.run = async () => JSON.stringify({ entries: [{ kind: "codex-task", target: owner, livePid: process.pid, capabilities: { wake: "available" } }] });
  const opened: string[] = [];
  let got: object = { how: "resumed" };
  past = { open: async (id: string) => { opened.push(id); return got; } };
  expect(chat("oc_g")?.state).toBe("stuck");
  may = false;
  expect(await act("reopen", { id: "oc_g" })).toMatchObject({ error: "readonly" });
  may = true;
  expect(await act("reopen", { id: owner })).toMatchObject({ error: "gone" });
  expect(await act("reopen", { id: "oc_g" })).not.toHaveProperty("error");
  got = { how: "elsewhere", app: "tmux", tty: "ttys009" };
  expect(await act("reopen", { id: "oc_g" })).toMatchObject({ ok: { app: "tmux", tty: "ttys009" } });
  expect(opened).toEqual([owner, owner]);
  await s.lookAtSessions();
  expect(chat("oc_g")).toMatchObject({ state: "covered", session: "idle" });
});

test("behind other windows the app gets few snapshots, and a new request or its return one at once", async () => {
  let made = 0;
  s.changed = () => { s.state(); made++; };
  const minutes = (n: number) => { made = 0; for (let i = 0; i < n * 20; i++) { now += 3_000; desk.set("heartbeat", now); desk.set("lastPoll", now); s.beat(); } return made; };
  expect(minutes(5)).toBeLessThanOrEqual(51);
  expect(await send({ id: 1, do: "front", on: false })).toEqual({ id: 1, ok: {} });
  expect(minutes(5)).toBeLessThanOrEqual(6);
  made = 0;
  ask("a1", "发布"); s.beat();
  expect(made).toBe(1);
  s.beat();
  expect(made).toBe(1);
  await send({ id: 2, do: "front", on: true });
  expect(made).toBe(2);
  await send({ id: 3, do: "front", on: true });
  expect(made).toBe(2);
});

test("one snapshot reads a desk once, however many chats and requests there are", () => {
  updateState(process.env, (x) => { (x as unknown as { party: object }).party = { members: Array.from({ length: 30 }, (_, i) => ({ chat: "oc_g" + i, owner: "claude-a", title: "群" + i })) }; });
  for (let i = 0; i < 10; i++) ask("a" + i, "发布");
  let statuses = 0, rooms = 0;
  const [status, all] = [desk.status.bind(desk), desk.rooms.bind(desk)];
  desk.status = () => { statuses++; return status(); };
  desk.rooms = () => { rooms++; return all(); };
  s.state();
  expect(statuses).toBe(1);
  expect(rooms).toBeLessThanOrEqual(3);
});

test("another Mac can tell the same account, on duty or not, and learns no ID", async () => {
  const duty = () => (s.state() as { duty: { app: string; who: string; on: boolean }[] }).duty.find((d) => d.app === "lark");
  desk.set("self", "oc_self_chat");
  const plan = desk.plan();
  desk.set("plan", { ...plan, allSince: 1 });
  const on = duty()!;
  expect(on.on).toBe(true);
  expect(on.who).toMatch(/^[0-9a-f]{16}$/);
  desk.set("plan", { ...plan, owner: "ou_the_same_user_in_another_app", allSince: 0, targets: {} });
  expect(duty()).toMatchObject({ who: on.who, on: false });
  desk.set("self", "oc_somebody_else");
  expect(duty()!.who).not.toBe(on.who);
});

test("who connected WeChat before is told once what it announced, and who connects it now read it already", async () => {
  const news = () => (s.state() as { weChatNews?: boolean }).weChatNews;
  const lines = { id: 1, do: "hello", protocol: PROTOCOL, people: true };
  await send(lines);
  expect(news()).toBeUndefined(); // no WeChat
  wechat.set("plan", { owner: "wxid_me", epoch: "w", allSince: 0, targets: {}, excluded: [] });
  desk.others = [wechat];
  expect(news()).toBe(true);
  may = false;
  expect(await act("wx-seen")).toMatchObject({ error: "readonly" });
  may = true;
  expect(await act("wx-seen")).toEqual({ id: 1, ok: {} });
  expect(news()).toBeUndefined();
  s = new AppSession(desk, deps);
  await send(lines);
  expect(news()).toBeUndefined();
  // Another computer, where the app says it before it connects.
  desk.set("wechat-news", null);
  s = new AppSession(desk, { ...deps, apps: async () => [{ app: "wechat", state: "missing" }] });
  await send(lines);
  await act("connect", { app: "wechat" });
  expect(desk.get<number | null>("wechat-news")).toBe(now);
});

test("why something failed is told without keys, and for the log without names", async () => {
  const told = reasonOf("Lark refused 小林 the matter 周报 with k-secret-1 and token=abcdef from " + homedir() + "/x @小林", { do: "join", key: "id-7\nk-secret-1", act: { do: "pp-set", text: "周报" } }, () => ["小林"]);
  expect(told.message).toBe("Lark refused 小林 the matter 周报 with [secret] and token=[redacted] from ~/x @小林");
  expect(told.note).not.toMatch(/小林|周报|k-secret|abcdef/);
  const fails = async (e: Error) => { s = new AppSession(desk, { ...deps, sessions: () => { throw e; } }); await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true }); return send({ id: 1, do: "sessions", query: "" }); };
  expect(await fails(Error("database is locked"))).toMatchObject({ error: "failed", message: "database is locked", note: "database is locked" });
  expect(await fails(Error("database is locked"))).not.toHaveProperty("maybe");
  // Without an answer nobody knows whether it was done.
  expect(await fails(Error("lark-cli: exit null"))).toMatchObject({ error: "failed", maybe: true });
});

test("the directory finds who the user never wrote with, by department, and is no error without Lark", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const calls: string[][] = [];
  let down = false;
  desk.api.get = async (...args: string[]) => {
    calls.push(args);
    if (down) throw Error("not signed in");
    return { users: [{ open_id: "ou_wen", localized_name: "温以宁", department: "设计部" }, { open_id: "ou_wen2", localized_name: "温以宁", department: "财务部", p2p_chat_id: "oc_w" }, { open_id: "ou_me", localized_name: "温我" }, { open_id: "bad", localized_name: "温" }] };
  };
  const folk = async (query: string, app = "lark") => (await send({ id: 1, do: "folk", app, query })).ok;
  expect(await folk("温")).toEqual({ in: "directory", items: [{ key: "ou_wen", name: "温以宁", app: "lark", team: "设计部", never: true }, { key: "ou_wen2", name: "温以宁", app: "lark", team: "财务部" }] });
  await folk("温");
  expect(calls).toHaveLength(1);
  expect(await folk("温", "slack")).toEqual({ items: [], in: "" });

  // They can be noted, under the name that Lark gave and not the one sent along. Nobody who was not found can.
  const from = dayKey(now), to = dayKey(now + 2 * 86_400_000);
  expect(await act("lv-note", { id: "ou_wen", name: "别人", text: from + " " + to })).toEqual({ id: 1, ok: {} });
  expect((s.state() as any).absent).toMatchObject([{ id: "ou_wen", name: "温以宁" }]);
  expect(await act("lv-note", { id: "ou_nobody", name: "别人", text: from + " " + to })).toMatchObject({ error: "gone" });
  // And named for the user's own leave.
  const set = (id: string) => act("leave-set", { text: JSON.stringify({ from, to, mark: true, rules: [{ scope: "all", people: [id] }] }) });
  expect((await set("ou_wen2")).ask!.detail).toContain("温以宁");
  expect(await set("ou_nobody")).toMatchObject({ error: "gone" });
  // Something can be noted about them, and then they are on the page of people.
  expect(await act("pp-set", { id: "ou_wen2", tag: "title", text: "会计" })).toMatchObject({ ok: { undo: expect.any(String) } });
  expect((s.state() as any).people.people.map((p: { name: string }) => p.name)).toContain("温以宁");
  expect((await act("pp-set", { id: "ou_nobody", tag: "title", text: "会计" })).error).toBeDefined();

  down = true;
  // Signed out, without the permission, or something else: each is said.
  expect(await folk("顾")).toEqual({ items: [], in: "failed", why: "signin", say: "not signed in" });
  desk.api.get = async () => { throw Error("missing required scope(s): contact:user:search"); };
  expect(await folk("顾")).toMatchObject({ in: "failed", why: "scope" });
  desk.api.get = async () => { throw Error("internal error 2200 at https://example.com/a?b=c"); };
  expect(await folk("顾")).toEqual({ items: [], in: "failed", why: "failed", say: "internal error 2200 at [url]" });
  // A phone cannot look.
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect(await send({ id: 1, do: "folk", app: "lark", query: "温" })).toMatchObject({ error: "unknown" });
});

test("the days of colleagues beside each other: who the user talks to, or whom they chose, five at most", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect(await send({ id: 2, do: "free", ids: [] })).toMatchObject({ error: "unknown" }); // a phone
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const ask = async (m: object) => (await send({ id: 2, do: "free", ...m })).ok.people as { id: string; name: string; state: string; slots: unknown[] }[];
  expect((await ask({ ids: ["ou_lin"] })).map((p) => [p.name, p.state, p.slots])).toEqual([["小林", "unseen", []]]);
  expect((await ask({ ids: ["ou_lin"], keep: true })).map((p) => p.name)).toEqual(["", "小林"]);
  expect((await ask({ ids: [] })).map((p) => p.name)).toEqual(["", "小林"]);
  expect(await ask({ ids: ["ou_nobody"] })).toEqual([]);
  desk.set("freeWith", null);
  expect((await ask({ ids: [] })).map((p) => p.id)).toEqual(["me"]); // a calendar that says nothing is not picked
  may = false;
  expect(await send({ id: 3, do: "free", ids: [], keep: true })).toMatchObject({ error: "readonly" });
  may = true;
  expect((await ask({ ids: [], keep: true })).map((p) => p.id)).toEqual(["me"]);
  expect((await ask({ ids: [] })).map((p) => p.id)).toEqual(["me"]); // chosen: nobody
});

test("a sentence is read and nothing is kept, for the Mac alone", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect(await send({ id: 2, do: "draft", text: "明天下午三点过方案" })).toMatchObject({ error: "unknown" }); // a phone
  expect(await send({ id: 2, do: "taken", at: "2026-12-30T10:00:00Z" })).toMatchObject({ error: "unknown" });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect((await send({ id: 2, do: "draft", text: "过方案" })).ok).toEqual({ title: "过方案", doubt: "time" });
  expect((await send({ id: 2, do: "draft", text: "过方案", at: "2099-12-30T10:00:00Z" })).ok).toEqual({ title: "过方案", at: "2099-12-30T10:00:00.000Z" });
  expect((await send({ id: 2, do: "taken", at: "2099-12-30T10:00:00Z" })).ok).toEqual({ titles: [] }); // the calendar cannot be read here
  expect(await send({ id: 2, do: "taken", at: "soon" })).toMatchObject({ error: "unknown" });
});

test("a phone gets one day: the user's calendar, dates and leave, not what others wrote nor when they are taken", async () => {
  const { setLeave } = await import("../src/platforms/lark/away.ts"), at = new Date(2026, 11, 28, 15).getTime(), secs = (x: number) => ({ timestamp: String(x / 1000) }), undone: string[] = [];
  const plan = { id: "p1", title: "过方案", where: "联调群", who: "小林", quote: "周一下午三点见", said: new Date(at).toISOString(), at: new Date(at).toISOString() };
  desk.api.identity = () => "ou_me";
  desk.api.get = async (...a: string[]) => {
    if (a[2] === "primary") return { calendars: [{ calendar: { calendar_id: "main" } }] };
    if (a[2] === "instance_view") return { items: [{ summary: "周会", start_time: secs(at - 7_200_000), end_time: secs(at - 3_600_000), location: { name: "3 楼" }, event_organizer: { user_id: "ou_lin", display_name: "小林" }, description: "带上合同" }] };
    throw Error("unexpected " + a.join(" "));
  };
  setLeave(desk, "ou_wen", "温以宁", { from: "2026-12-28", to: "2026-12-29" }, "", new Date(2026, 11, 28, 9).getTime());
  s = new AppSession(desk, { ...deps, dates: { within: () => ({ plans: [plan] }), act: async (verb: string, id: string) => { undone.push(verb + " " + id); return undefined; } } as never });
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  const day = (m: object = {}) => send({ id: 2, do: "agenda", from: "2026-12-28", days: 1, ids: ["*"], ...m }), x = (await day()).ok;
  expect(x).toMatchObject({ lark: true, why: "", colleagues: false, people: [], before: [], ahead: [], leaves: [{ name: "温以宁", day: "2026-12-28", last: "2026-12-29" }] });
  expect(x.events).toEqual([{ title: "周会", from: new Date(at - 7_200_000).toISOString(), to: new Date(at - 3_600_000).toISOString(), where: "3 楼", by: "小林" }]);
  expect(x.plans).toMatchObject([{ title: "过方案", who: "小林", quote: "", where: "" }]);
  for (const kept of ["带上合同", "三点见", "联调群"]) expect(JSON.stringify(x)).not.toContain(kept);
  expect(x.circle).toBeUndefined();
  expect(await day({ days: 7 })).toMatchObject({ error: "unknown" });
  expect(await day({ keep: ["ou_lin"] })).toMatchObject({ error: "unknown" });
  // It can take back a date that it sees, and add or look for none.
  expect(await send({ id: 3, do: "act", act: { do: "dt-undo", id: "p1", app: "lark" } })).toEqual({ id: 3, ok: {} });
  for (const verb of ["dt-on", "dt-off", "dt-new", "dt-place"]) expect(await send({ id: 3, do: "act", act: { do: verb, id: "p1", app: "lark" } })).toMatchObject({ error: "unknown" });
  expect(undone).toEqual(["dt-undo p1"]);
});

test("the days of the page: whom to show beside them, for the Mac alone", async () => {
  const ask = (m: object) => send({ id: 2, do: "agenda", from: "2026-12-28", days: 7, ids: [], ...m });
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect(await ask({})).toMatchObject({ error: "unknown" }); // a phone
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  for (const from of ["", "tomorrow", "2026-13-41"]) expect(await ask({ from })).toMatchObject({ error: "unknown" });
  expect((await ask({})).ok).toMatchObject({ lark: true, people: [], events: [], plans: [], ahead: [] });
  expect((await ask({ ids: ["ou_lin"] })).ok.people).toMatchObject([{ name: "小林", slots: [] }]);
  may = false;
  expect(await ask({ keep: ["ou_lin"] })).toMatchObject({ error: "readonly" });
  may = true;
  expect((await ask({ keep: ["ou_lin"] })).ok).toMatchObject({ people: [], circle: [{ name: "小林" }] });
  expect((await ask({ ids: ["*"], days: 1 })).ok.people).toMatchObject([{ name: "小林" }]);
  expect((await ask({ keep: [], ids: ["*"] })).ok).toMatchObject({ people: [], circle: [] });
});

test("what became of a plugin run is for the Mac, not for a phone", async () => {
  desk.set("ask:0a1b2c3d", { id: "0a1b2c3d", owner: "claude-aaaa0001", text: "Start", at: 1, state: "yes", via: "tab", decided: deps.now(), run_for: { hash: "h", used: true } });
  s = new AppSession(desk, { ...deps, outcomes: (ids) => ids.map((id) => ({ id, plugin: "crew", title: "Fix it", state: "accepted", at: "2026-01-01T00:00:00.000Z" })) });
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect((s.state() as any).runs).toBeUndefined();
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect((s.state() as any).runs).toMatchObject([{ id: "0a1b2c3d", state: "accepted" }]);
});

test("tells the app in which chat apps learning stands still, and why", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  const learning = () => (s.state() as any).learning;
  wechat.set("plan", { ...plan, owner: "wxid_me", targets: {} });
  desk.others.push(wechat);
  await confirm((await act("learn")).ask!.question);
  expect(learning()).toMatchObject({ on: true, waits: {} });
  expect(learning()).not.toHaveProperty("why");
  wechat.set("error", "closed");
  expect(learning().waits).toEqual({ wechat: "unread" });
  wechat.set("error", null);
  await act("pause");
  expect(learning()).toMatchObject({ on: true, why: "paused", waits: { wechat: "paused" } });
  await act("resume");
  expect(learning()).not.toHaveProperty("why");
});

test("a phone asks for people by the page, and gets none unasked", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, folks: true });
  expect(s.state() as any).toMatchObject({ folks: true });
  expect(s.state() as any).not.toHaveProperty("people");
  expect(await send({ id: 2, do: "folks", query: "", circle: "", from: 0 })).toMatchObject({ id: 2, ok: { people: expect.any(Array), total: expect.any(Number) } });
  expect(await send({ id: 3, do: "person", key: "nobody" })).toMatchObject({ id: 3, error: "gone" });
  await send({ id: 4, do: "hello", protocol: PROTOCOL });
  expect(s.state() as any).not.toHaveProperty("folks");
});

test("paired phone can only ask for a read-only page, not Mac memory or AI answers", async () => {
  const seen: unknown[] = [];
  const memory = { phone: (...args: unknown[]) => { seen.push(args); return { matters: [], total: 0 }; } } as unknown as NonNullable<Deps["memory"]>;
  s = new AppSession(desk, { ...deps, memory });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, folks: true });
  expect(s.state()).toMatchObject({ phoneMemory: true });
  expect(s.state()).not.toHaveProperty("memory");
  expect(await send({ id: 2, do: "memory", answer: true })).toMatchObject({ error: "unknown" });
  expect(await send({ id: 3, do: "phone-memory", key: "unknown" })).toMatchObject({ error: "gone" });
  expect(await send({ id: 4, do: "phone-memory", query: "refund", from: 30 })).toMatchObject({ ok: { total: 0 } });
  for (const bad of [{ query: "a".repeat(101) }, { key: "b".repeat(201) }, { key: 1 }, { query: [] }, { from: -1 }]) {
    expect(await send({ id: 7, do: "phone-memory", ...bad })).toMatchObject({ error: "unknown" });
  }
  expect(seen).toEqual([["", "refund", 30]]);
  await send({ id: 5, do: "hello", protocol: PROTOCOL });
  expect(await send({ id: 6, do: "phone-memory" })).toMatchObject({ error: "unknown" });
});

test("phone-library requires a phone hello and never falls back to desktop memory", async () => {
  const seen: unknown[] = [];
  const memory = { library(request: { key: string }) {
    seen.push(request);
    if (request.key === "missing") return;
    if (request.key === "broken") throw Error("/private/path");
    return { matters: [], total: 0 };
  } } as unknown as NonNullable<Deps["memory"]>;
  s = new AppSession(desk, { ...deps, memory });
  const list = { id: 2, do: "phone-library", by: "list" };
  expect(await send(list)).toMatchObject({ error: "unknown" });
  for (const hello of [{ protocol: 0, folks: true }, { protocol: PROTOCOL, people: true, folks: true }, { protocol: PROTOCOL }]) {
    await send({ id: 1, do: "hello", ...hello });
    expect(s.state()).not.toHaveProperty("phoneLibrary");
    expect(await send(list)).toMatchObject({ error: "unknown" });
  }
  await send({ id: 1, do: "hello", protocol: PROTOCOL, folks: true });
  expect(s.state()).toMatchObject({ phoneLibrary: true });
  expect(s.state()).not.toHaveProperty("memory");
  for (const bad of [{ by: "forget" }, { by: "detail" }, { by: "map", kind: "session", key: "a" },
    { by: "map", key: "a" }, { by: "answer", query: " " }, { key: null }, { key: " " }, { query: [] },
    { query: "x".repeat(101) }, { from: -1 }, { from: 1.2 }]) {
    expect(await send({ ...list, ...bad })).toMatchObject({ error: "unknown" });
  }
  expect(await send({ ...list, query: "test", from: 30 })).toMatchObject({ ok: { total: 0 } });
  expect(seen).toEqual([{ by: "list", key: "", kind: "", query: "test", from: 30 }]);
  expect(await send({ ...list, key: "missing" })).toMatchObject({ error: "gone" });
  expect(await send({ ...list, key: "broken" })).toMatchObject({ error: "failed", message: "failed" });
  await send({ id: 3, do: "hello", protocol: PROTOCOL });
  expect(await send(list)).toMatchObject({ error: "unknown" });
});

const phoneHello = (more: object = {}) => send({ id: 1, do: "hello", protocol: PROTOCOL, folks: true, ...more });
const edit = (act: object) => send({ id: 7, do: "phone-edit", act });
const city = { do: "pp-set", id: "ou_lin", tag: "city", text: "杭州" };

test("phone-edit requires a writable paired phone and never falls through to act", async () => {
  expect(await edit(city)).toHaveProperty("error");
  for (const hello of [{ protocol: 0 }, { people: true }, { far: true }, { folks: false }]) {
    await phoneHello(hello);
    expect(s.state()).not.toHaveProperty("phoneEdit");
    expect(await edit(city)).toHaveProperty("error");
  }
  may = false;
  await phoneHello();
  expect(s.state()).not.toHaveProperty("phoneEdit");
  expect(await edit(city)).toMatchObject({ error: "readonly" });
  may = true;
  await phoneHello();
  expect(s.state()).toMatchObject({ phoneEdit: true });
  for (const verb of ["pp-set", "pp-say", "pp-link", "pp-part", "pp-unlink", "pp-undo", "mm-name", "mm-forget"])
    expect(await act(verb, { id: city.id, tag: city.tag, text: city.text })).toHaveProperty("error");
  for (const bad of [{ tag: "care" }, { tag: "gist" }, { tag: "moment" }, { tag: "own" }, { tag: "contact" },
    { id: "ou_lin,ou_lin" }, { id: "gone" }, { text: null }, { text: "x".repeat(201) }, { person: "ou_lin" }, { confirmed: true }])
    expect(await edit({ ...city, ...bad })).toHaveProperty("error");
});

test("phone-edit writes the card and confirms only the unchanged value once", async () => {
  await phoneHello();
  const parts = async () => (await send({ id: 3, do: "person", key: city.id, details: true })).ok.person.sides[0].parts;
  for (const [tag, text] of [["recall", "一起去过杭州"], ["phone", "13812345678"], ["email", "lin@example.com"], ["birthday", "5月8日"], ["city", city.text]])
    expect(await edit({ ...city, tag, text }), tag).toEqual({ id: 7, ok: {} });
  expect(await parts()).toContainEqual(expect.objectContaining({ what: "city", text: city.text }));
  const clear = async () => (await edit({ ...city, text: "  " })).ask!.question;
  const stale = await clear();
  await edit({ ...city, text: "上海" });
  expect(await confirm(stale)).toHaveProperty("error");
  const q = await clear();
  expect(await parts()).toContainEqual(expect.objectContaining({ text: "上海" }));
  expect(await confirm(q, { act: city })).toEqual({ id: 2, ok: {} });
  expect(await confirm(q)).toMatchObject({ error: "expired" });
  expect(await parts()).not.toContainEqual(expect.objectContaining({ what: "city" }));
});

test("phone-edit joins two real cards and detaches only a second account on the same card", async () => {
  desk.set("plan", { ...plan, targets: { ...plan.targets, oc_b: { ...lin, chat: "oc_b", peer: "ou_b", name: "小白" } } });
  await phoneHello();
  const pair = { id: "ou_lin", person: "ou_b" };
  const join = () => edit({ do: "pp-link", ...pair }), part = () => edit({ do: "pp-part", ...pair });
  const count = async () => (await send({ do: "folks" })).ok.total;
  expect(await part()).toHaveProperty("error");
  const q = (await join()).ask!;
  expect(await count()).toBe(2);
  expect(await confirm(q.question)).toHaveProperty("ok");
  expect(await count()).toBe(1);
  expect(await join()).toHaveProperty("error");
  const apart = (await part()).ask!;
  expect(await count()).toBe(1);
  expect(await confirm(apart.question)).toHaveProperty("ok");
  expect(await count()).toBe(2);
});

test("phone-edit gates memory changes, rechecks permission, expiry and greeting, and hides failures", async () => {
  const applied: string[] = [];
  deps.memory = { editPhone: (a: { do: string; id: string }) => ({ name: "计划", apply() {
    if (a.id === "broken") throw Error("private note");
    if (a.id === "stale") return false;
    applied.push(a.do);
    return true;
  } }) } as unknown as NonNullable<Deps["memory"]>;
  await phoneHello();
  const request = (verb = "mm-forget", id = "opaque") => edit({ do: verb, id, text: verb === "mm-split" ? "step" : "" });
  expect(await request("mm-cut")).toHaveProperty("error");
  expect(await edit({ do: "mm-name", id: "opaque", text: "行程" })).toHaveProperty("ok");
  for (const verb of ["mm-forget", "mm-same", "mm-two", "mm-split", "mm-name"]) {
    const n = applied.length, q = (await request(verb)).ask!;
    expect(applied).toHaveLength(n);
    expect(await confirm(q.question)).toHaveProperty("ok");
    expect(applied[n]).toBe(verb);
  }
  const q = (await request()).ask!;
  may = false;
  expect(await confirm(q.question)).toMatchObject({ error: "readonly" });
  may = true;
  await phoneHello();
  const old = (await request()).ask!;
  now += 120_001;
  expect(await confirm(old.question)).toMatchObject({ error: "expired" });
  const next = (await request()).ask!;
  await phoneHello();
  expect(await confirm(next.question)).toMatchObject({ error: "expired" });
  expect(await confirm((await request("mm-forget", "stale")).ask!.question)).toHaveProperty("error");
  expect(await confirm((await request("mm-forget", "broken")).ask!.question)).toEqual({ id: 2, error: "failed", message: "failed" });
  expect(applied).toHaveLength(6);
});

test("phone-edit expires even when permission checks finish after the deadline", async () => {
  await phoneHello();
  await edit(city);
  const q = (await edit({ ...city, text: "" })).ask!;
  deps.mayAct = async () => { now += 120_001; return true; };
  expect(await confirm(q.question)).toMatchObject({ error: "expired" });
  const card = await send({ do: "person", key: city.id });
  expect(card.ok.person.sides[0].parts).toContainEqual(expect.objectContaining({ text: city.text }));
});

test("signing in to an AI watches for completion, refreshes on return to front, and stops once ready", async () => {
  const prevHome = process.env.SHIKIGAMI_HOME, prevPath = process.env.PATH;
  const dir = tempDir("oncall-app-ai-signin-"), binDir = join(dir, "bin");
  mkdirSync(binDir, { recursive: true });
  mkdirSync(join(dir, "shiki", "oncall"), { recursive: true });
  const bin = join(binDir, process.platform === "win32" ? "claude.exe" : "claude");
  writeFileSync(bin, "#!/bin/sh\nexit 0\n");
  chmodSync(bin, 0o755);
  process.env.SHIKIGAMI_HOME = join(dir, "shiki");
  process.env.PATH = binDir + (process.platform === "win32" ? ";" : ":") + (prevPath ?? "");
  try {
    let signedIn = false, modelCalls = 0, pushed = 0;
    deps.ask = async () => ({ wacli: false, ais: [{ id: "codex", name: "Codex", ready: true }, { id: "claude", name: "Claude Code", ready: signedIn, ...(signedIn ? {} : { why: "signin" as const }) }] });
    deps.models = async () => { modelCalls++; return signedIn ? { claude: { list: [{ id: "opus", name: "Opus", kind: "strong" }] } } : {}; };
    s.changed = () => { pushed++; };
    await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
    await s.lookAtAis();
    expect(s.waitsAi).toBeFalse();
    expect(await act("ai-login", { id: "claude" })).toEqual({ id: 1, ok: {} });
    expect(s.waitsAi).toBeTrue();
    // Still unsigned on first poll: keeps waiting, no extra snapshot push, and does not clear active AI backoff.
    friendsRest(desk, "failed", now);
    expect(aiRests(desk, now)).toBeTrue();
    pushed = 0;
    await s.lookAtSigningAi();
    expect(s.waitsAi).toBeTrue();
    expect(pushed).toBe(0);
    expect(aiRests(desk, now)).toBeTrue();
    // Overlapping model lookup: an in-flight writer that writes back a stale empty cache entry
    // must still have its empty entry cleared before the queued follow-up lookup runs.
    let finishFirst!: () => void;
    const first = new Promise<void>((r) => { finishFirst = r; });
    const cacheFile = join(process.env.SHIKIGAMI_HOME!, "oncall", "ai-models.json");
    deps.models = async () => {
      modelCalls++;
      if (modelCalls === 2) {
        await first;
        writeFileSync(cacheFile, JSON.stringify({ claude: { at: now, of: "x", is: { list: [] } } }));
        return {};
      }
      const cache = JSON.parse(readFileSync(cacheFile, "utf8"));
      expect(cache.claude).toBeUndefined();
      return { claude: { list: [{ id: "opus", name: "Opus", kind: "strong" }] } };
    };
    await s.lookAtAis(true); // starts in-flight model call #2
    signedIn = true;
    await send({ id: 2, do: "front", on: false });
    await send({ id: 3, do: "front", on: true });
    await Bun.sleep(10);
    finishFirst();
    await Bun.sleep(20);
    expect(s.waitsAi).toBeFalse();
    expect((s.state() as any).ai.found.find((x: any) => x.id === "claude")).toMatchObject({ ready: true, offers: [{ id: "opus" }] });
    expect(modelCalls).toBe(3);
    expect(pushed).toBeGreaterThanOrEqual(1);
  } finally {
    if (prevHome === undefined) delete process.env.SHIKIGAMI_HOME; else process.env.SHIKIGAMI_HOME = prevHome;
    if (prevPath === undefined) delete process.env.PATH; else process.env.PATH = prevPath;
  }
});

test("manual AI refresh joins an unchanged sign-in poll and still looks for models", async () => {
  let calls = 0;
  deps.ask = async () => ({ wacli: false, ais: [] });
  deps.models = async () => { calls++; return {}; };
  await s.lookAtAis();
  await Bun.sleep(0);
  expect(calls).toBe(1);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  deps.ask = async () => { await gate; return { wacli: false, ais: [] }; };
  const poll = s.lookAtAis(false);
  const refresh = s.lookAtAis(true);
  release();
  await Promise.all([poll, refresh]);
  expect(calls).toBe(2);
});

test("family confirmation is shared by the two cards; stale decisions cannot merge accounts",async()=>{
  const a="wechat:wxid_one",b="wechat:wxid_two";
  setApart(desk,a,"林","relation","大姨",now);
  setApart(desk,b,"周","relation","姨夫",now);
  await phoneHello();
  const read=async(key:string)=>(await send({do:"person",key,details:true})).ok.person;
  const proposal=(await read(a)).kinPair;
  expect(proposal).toMatchObject({state:"ask",id:b});
  const answer=(text:string)=>edit({do:"pp-kin",id:proposal.ref,text});
  expect(await answer("yes")).toHaveProperty("ok");
  expect((await read(b)).kinPair).toMatchObject({state:"yes",id:a});
  expect(await answer("no")).toHaveProperty("error");
  const reset=await answer("reset");
  expect((await read(a)).kinPair.state).toBe("yes");
  expect(await confirm(reset.ask!.question)).toHaveProperty("ok");
  await send({id:1,do:"hello",protocol:PROTOCOL,people:true});
  expect(await act("pp-kin",{id:proposal.ref,text:"no"})).toHaveProperty("ok");
  await phoneHello();
  expect((await read(b)).kinPair.state).toBe("no");
  expect((await read(b)).id).toBe(b);
});
