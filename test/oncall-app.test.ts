import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { AppSession, PROTOCOL, testHome, type Deps } from "../src/platforms/lark/oncall-app.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { clockText, note, words } from "../src/platforms/lark/followup.ts";
import { openAsks, toChat } from "../src/platforms/lark/oncall-ask.ts";
import type { Paused } from "../src/platforms/lark/oncall-controls.ts";
import { facts, setTag } from "../src/platforms/lark/know.ts";
import type { Plan, Target } from "../src/platforms/lark/oncall-policy.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { held } from "../src/platforms/lark/routing.ts";
import { Trouble, type Sessions } from "../src/sessions/index.ts";
import { meets, OUR_APP } from "../src/signed-parent.ts";
import { readState, registerWatch, updateState } from "../src/wake.ts";
import { chatPlatform } from "../src/platforms/index.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const lin: Target = { chat: "oc_lin", scope: "person", peer: "ou_lin", name: "小林", since: 1 };
const plan: Plan = { owner: "ou_me", epoch: "one", allSince: 0, targets: { oc_lin: lin }, excluded: [] };
const before = process.env.OCS_HOME, LOOK = ["chat", "session", "open", "pin", "unpin"];
let past: Record<string, unknown>;
let desk: Desk, wechat: Desk, s: AppSession, deps: Deps, now: number, may: boolean, ran: string[][];

const deskOf = (owner: string) => {
  const api = new OncallApi(owner);
  api.identity = () => owner;
  return new Desk(api, tempDir("oncall-app-"));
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

type Answer = { id: unknown; ok?: any; ask?: { question: string; name: string; detail?: string }; error?: string };
const send = (m: object) => s.handle(JSON.stringify(m)) as Promise<Answer>;
const act = (what: string, more: object = {}) => send({ id: 1, do: "act", act: { do: what, ...more } });
const confirm = (question: unknown, more: object = {}) => send({ id: 2, do: "confirm", question, ...more });
const chat = (id: string) => (s.state() as { chats: { id: string; state: string }[] }).chats.find((c) => c.id === id);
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
  for (const [verb, id] of [["pause"], ["all"], ["trial"], ["cover", "oc_lin"], ["hold", "oc_lin"], ["off", "oc_lin"], ["leave", "oc_g"], ["review", "oc_g"], ["agree", "a1"], ["refuse", "a1"], ["later", "a1"], ["trust", "oc_lin"], ["trustall"], ["free"], ["unfree"], ["learn"], ["forget"], ["retry"], ["reopen", "claude-a"], ["close", "x"], ["unwatch", "m1@example.com"], ["mailstart"]])
    expect(await act(verb!, { id })).toMatchObject({ error: "readonly" });
  // Opening the session of a covered chat would start one.
  expect(await act("session", { id: "oc_lin" })).toMatchObject({ error: "readonly" });
  expect(desk.plan()).toEqual(plan);
  expect(openAsks(desk)).toHaveLength(1);
  expect(ran).toEqual([]);
  expect((s.state() as any).chats).toHaveLength(2);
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

test("a chat goes on after a pause without a question, a followed group keeps its session", async () => {
  await act("hold", { id: "oc_lin" });
  expect(chat("oc_lin")).toMatchObject({ state: "held" });
  expect(await act("cover", { id: "oc_lin" })).toEqual({ id: 1, ok: {} });
  expect(chat("oc_lin")).toMatchObject({ state: "covered" });
  await act("off", { id: "oc_lin" });
  expect(chat("oc_lin")).toMatchObject({ state: "off" });
  await act("hold", { id: "oc_g" });
  expect(chat("oc_g")).toMatchObject({ state: "held", followed: true });
  await act("cover", { id: "oc_g" });
  expect(chat("oc_g")).toMatchObject({ state: "covered" });
  await act("review", { id: "oc_g" });
  expect(chat("oc_g")).toMatchObject({ review: true });
  expect(await act("hold", { id: "oc_unknown" })).toMatchObject({ error: "gone" });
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
  expect((s.state() as any).rules).toEqual([{ tag: "客户", people: 1, rule: "off" }, { tag: "房东", people: 0, rule: "all" }]);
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
  expect(s.state()).toMatchObject({ fault: "lark" });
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
