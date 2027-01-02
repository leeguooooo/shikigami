// The App for somebody who has never connected Lark: it shows and does what works, and says what needs Lark.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { helping } from "../src/platforms/oncall-apps.ts";
import { whileUpgrading } from "../src/tool-hold.ts";
import { wechatSetup } from "../src/platforms/wechat/wechat-setup.ts";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AppSession, PROTOCOL } from "../src/platforms/lark/oncall-app.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { bar } from "../src/platforms/lark/oncall-bar.ts";
import { ask, openAsks } from "../src/platforms/lark/oncall-ask.ts";
import { isFree } from "../src/platforms/lark/oncall-mandate.ts";
import { noticeOf } from "../src/platforms/lark/notify.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { LOCALES } from "../src/i18n.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const before = process.env.OCS_HOME, ZHOU = "wxid_zhou1";
let desk: Desk, wechat: Desk, s: AppSession, asked: string[], ran: string[], standing: { app: string; state: string; how?: string }[];
const deskOf = (owner: string) => {
  const api = new OncallApi(owner);
  api.identity = () => { asked.push(owner); return owner; };
  api.get = async () => { asked.push("get"); throw Error("offline"); };
  return new Desk(api, tempDir("no-lark-app-"));
};
beforeEach(() => {
  process.env.OCS_HOME = tempDir("no-lark-app-ocs-");
  asked = []; ran = []; standing = [{ app: "lark", state: "missing" }, { app: "wechat", state: "ready" }];
  desk = deskOf("ou_me");
  wechat = deskOf("wxid_me");
  wechat.app = "wechat";
  desk.others.push(wechat);
  s = new AppSession(desk, { now: Date.now, mayAct: async () => true, run: async (...c) => { ran.push(c.join(" ")); return ""; }, running: () => true, touched: () => {}, tabs: () => ({}), hasRex: () => false, sessions: () => { throw Error("none"); }, apps: async () => standing });
});
afterEach(() => { desk.db.close(); wechat.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const beat = () => { desk.set("heartbeat", Date.now()); desk.set("lastPoll", Date.now()); };
const cover = () => wechat.set("plan", { owner: "wxid_me", epoch: "e", allSince: 0, targets: { [ZHOU]: { scope: "person", name: "小周", chat: ZHOU, peer: ZHOU, since: 1 } }, excluded: [] });
const send = (m: object) => s.handle(JSON.stringify(m)) as Promise<any>;
const act = (what: string, more: object = {}) => send({ id: 1, do: "act", act: { do: what, ...more } });
const state = () => s.state() as any;

test("not set up is still said as that", () => {
  expect(state()).toEqual({ version: expect.any(String), fault: "setup" });
  expect(bar(desk, true)).toBeNull();
});

test("everything shows without Lark, which is never asked, and is no fault", async () => {
  desk.prepare(); beat(); cover();
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  await s.lookAtApps();
  await s.lookAtNames();
  expect(state()).toMatchObject({ fault: "", paused: false, all: false, weChatReady: true, apps: [{ app: "lark", connected: false, state: "missing" }, { app: "wechat", connected: true, state: "ready" }, { app: "dingtalk", connected: false }], chats: [{ id: ZHOU, app: "wechat", state: "covered" }], delegates: [], learning: { on: false } });
  expect(bar(desk, true)).toMatchObject({ state: "on", people: 1 });
  desk.set("heartbeat", 0);
  expect(state().fault).toBe("stopped");
  desk.set("heartbeat", Date.now()); desk.set("lastPoll", 1);
  expect(state().fault).toBe("stopped"); // never the sign-in to Lark
  expect(asked).toEqual([]);
});

test("pausing, going on and the trial are about the app that is connected", async () => {
  desk.prepare(); beat(); cover();
  expect(await act("pause")).toEqual({ id: 1, ok: {} });
  expect(state()).toMatchObject({ paused: true });
  expect(bar(desk, true)).toMatchObject({ state: "paused" });
  expect(await act("resume")).toEqual({ id: 1, ok: {} });
  expect(state()).toMatchObject({ paused: false, chats: [{ state: "covered" }] });
  expect(await act("trial")).toEqual({ id: 1, ok: {} });
  expect(state().trial).toBeTrue();
  expect(desk.trial()).toBeFalse();
  expect(asked).not.toContain("ou_me");
});

test("take back ends the answering in every app, and says so when one goes on", async () => {
  desk.prepare(); beat(); cover();
  await desk.command("take back");
  expect(wechat.plan()).toMatchObject({ allSince: 0, targets: {} });
  cover();
  wechat.applySelection = () => { throw Error("locked"); };
  expect(await desk.command("我来接手")).toMatchObject({ stillAnswering: [{ app: "wechat", why: "locked" }] });
  expect(noticeOf(desk, "still-on")).toMatchObject({ tier: "fault" });
  await expect(desk.command("cover Owen")).rejects.toThrow();
  expect(asked).toEqual([]);
});

test("requests are answered and the free hand is given; what is about Lark is refused", async () => {
  desk.prepare(); beat();
  const a = await ask(desk, "claude-aaaa0001", "Restart the test server");
  const q = await act("agree", { id: a.id });
  expect(await send({ id: 2, do: "confirm", question: q.ask.question })).toEqual({ id: 2, ok: {} });
  expect(openAsks(desk)).toHaveLength(0);
  const f = await act("free");
  await send({ id: 2, do: "confirm", question: f.ask.question });
  expect(isFree(desk)).toBeTrue();
  for (const verb of ["learn", "readnow", "trustall", "all", "pause", "trial"]) expect(await act(verb)).toMatchObject({ error: "gone" });
  expect(asked).toEqual([]);
  // Any app will do for learning who does what.
  cover();
  const l = await act("learn");
  expect(l).toMatchObject({ ask: {} });
  await send({ id: 2, do: "confirm", question: l.ask.question });
  expect(state().learning).toMatchObject({ on: true });
});

test("Lark is connected with a click: first the sign-in, then the set-up", async () => {
  desk.prepare(); beat(); cover();
  const own = process.env.SHIKIGAMI_HOME; // the preload's: without it the next test would find the user's
  process.env.SHIKIGAMI_HOME = tempDir("no-lark-app-home-");
  mkdirSync(join(process.env.SHIKIGAMI_HOME, "oncall"));
  try {
    for (const now of ["missing", "signin"]) {
      standing = [{ app: "lark", state: now, how: "Sign in" }]; ran = [];
      expect(await act("connect", { app: "lark" })).toEqual({ id: 1, ok: {} });
      expect(ran.some((c) => c.startsWith("open -a Terminal"))).toBeTrue();
    }
    const script = readFileSync(join(process.env.SHIKIGAMI_HOME, "oncall", "lark-setup.command"), "utf8");
    // Nothing is installed before the signature is Lark's own.
    expect(script.indexOf("codesign --verify")).toBeGreaterThan(0);
    expect(script.indexOf("codesign --verify")).toBeLessThan(script.indexOf("install -m 755"));
    expect(spawnSync("sh", ["-n"], { input: script }).status).toBe(0);
  } finally { process.env.SHIKIGAMI_HOME = own; }
  expect(desk.plan()).toBeFalsy();
  standing = [{ app: "lark", state: "ready" }];
  desk.configure = async () => { throw Error("Write yourself a message first"); };
  expect(await act("connect", { app: "lark" })).toMatchObject({ error: "failed" });
  expect(state().apps[0]).toMatchObject({ connected: false, how: "Write yourself a message first" });
  desk.configure = async () => { desk.set("plan", { owner: "ou_me", epoch: "n", allSince: 0, targets: {}, excluded: [] }); };
  expect(await act("connect", { app: "lark" })).toEqual({ id: 1, ok: {} });
  expect(state().apps[0]).toEqual({ app: "lark", connected: true, state: "ready" });
  expect(Object.keys(wechat.plan().targets)).toEqual([ZHOU]);
});

test("WeChat that is closed is opened, and set up where it never was; then it is looked at until it is signed in", async () => {
  desk.prepare(); beat(); cover();
  const own = process.env.SHIKIGAMI_HOME, shown: string[] = [];
  process.env.SHIKIGAMI_HOME = tempDir("no-lark-app-home-");
  mkdirSync(join(process.env.SHIKIGAMI_HOME, "oncall"));
  let there = true, now = 1_000_000;
  const deps = (s as any).deps;
  deps.now = () => now;
  deps.help = { show: async (app: string, chat = "") => { shown.push(app + chat); return there; }, setup: (app: string) => (app === "wechat" ? "#!/bin/sh\n" : undefined) };
  const scripts = () => ran.filter((c) => c.startsWith("open -a Terminal") && c.endsWith("wechat-setup.command")).length;
  try {
    standing = [{ app: "wechat", state: "ready" }];
    await act("connect", { app: "wechat" });
    expect([shown, scripts(), s.waits]).toEqual([[], 0, false]); // nothing to do
    standing = [{ app: "wechat", state: "signin", how: "closed" }];
    expect(await act("connect", { app: "wechat" })).toEqual({ id: 1, ok: {} });
    expect([shown, scripts(), s.waits]).toEqual([["wechat"], 0, true]);
    now += 11 * 60_000;
    expect(s.waits).toBeFalse();
    there = false; // no WeChat of its own yet
    await act("connect", { app: "wechat" });
    standing = [{ app: "wechat", state: "missing" }];
    await act("connect", { app: "wechat" });
    expect([shown, scripts(), s.waits]).toEqual([["wechat", "wechat"], 2, true]);
    // Opening it is no help for these, nor when signing in there failed.
    there = true; shown.length = 0;
    for (const [step, more, want] of [["code", {}, 3], ["renew", {}, 4], ["copy", {}, 5], ["finish", {}, 6], ["scan", {}, 6], ["scan", { text: "stuck" }, 7]] as const) {
      standing = [{ app: "wechat", state: "signin", step } as typeof standing[number]];
      await act("connect", { app: "wechat", ...more });
      expect([step, scripts()]).toEqual([step, want]);
    }
    expect(shown).toEqual(["wechat"]);
    // An upgrade is said at once, and for as long as it takes; nothing is opened meanwhile.
    const step = () => state().apps.find((a: { app: string }) => a.app === "wechat").step;
    await whileUpgrading(["wechat-use"], 60_000, async () => { expect(step()).toBe("held"); await act("connect", { app: "wechat", text: "stuck" }); });
    expect([step(), scripts(), shown]).toEqual(["scan", 7, ["wechat"]]);
    standing = [{ app: "wechat", state: "signin", step: "identity" } as typeof standing[number]];
    await act("connect", { app: "wechat", text: "stuck" });
    expect([step(), scripts(), shown]).toEqual(["identity", 8, ["wechat"]]);
    // Another app is only looked at.
    ran = []; standing = [{ app: "dingtalk", state: "missing" }];
    await act("connect", { app: "dingtalk" });
    expect(ran).toEqual([]);
    // Opening a chat goes to the same WeChat, never to the user's own.
    there = true; shown.length = 0;
    expect(await act("chat", { app: "wechat", id: ZHOU })).toEqual({ id: 1, ok: {} });
    expect([shown, ran]).toEqual([["wechat" + ZHOU], []]);
  } finally { process.env.SHIKIGAMI_HOME = own; }
});

test("DingTalk that lost its sign-in is signed in to in a terminal, and nothing else starts one", () => {
  const own = process.env.OCS_DWS_CLI, bin = join(tempDir("dws-it's-"), "dws");
  writeFileSync(bin, "#!/bin/sh\necho ran $*\n", { mode: 0o755 });
  process.env.OCS_DWS_CLI = bin;
  try {
    const { setup } = helping(desk), script = setup("dingtalk", "en", "signin")!;
    expect(spawnSync("sh", [], { input: script, encoding: "utf8" }).stdout).toBe("ran auth login\n");
    for (const state of ["ready", "missing", "trouble", "unclear"]) expect(setup("dingtalk", "en", state)).toBeUndefined();
    expect(setup("slack", "en", "signin")).toBeUndefined();
    process.env.OCS_DWS_CLI = join(bin, "gone");
    expect(setup("dingtalk", "en", "signin")).toBeUndefined();
  } finally { if (own === undefined) delete process.env.OCS_DWS_CLI; else process.env.OCS_DWS_CLI = own; }
});

test("what Terminal runs for WeChat reads as a script, and leaves alone what is there", () => {
  for (const l of LOCALES) {
    const script = wechatSetup(l, "/usr/bin:/a 'b'");
    expect(spawnSync("sh", ["-n"], { input: script }).status).toBe(0);
    const bin = tempDir("wechat-setup-");
    writeFileSync(join(bin, "wechat-use"), "#!/bin/sh\necho ran $*\n", { mode: 0o755 });
    writeFileSync(join(bin, "curl"), "#!/bin/sh\necho fetched\n", { mode: 0o755 });
    const out = spawnSync("sh", [], { input: wechatSetup(l, bin + ":/usr/bin:/bin"), env: { HOME: bin }, encoding: "utf8" }).stdout;
    expect(out).toContain("ran setup");
    expect(out).not.toContain("fetched");
  }
});

test("the first use starts in the app, and every app that is connected then writes drafts first", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  s = new AppSession(desk, { ...(s as any).deps, prepare: async () => desk.prepare() });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect(await act("first", { text: "ai" })).toMatchObject({ error: "gone" });
  expect(await act("begin")).toEqual({ id: 1, ok: {} });
  expect(state().first).toBe("app");
  expect(await act("first", { text: "elsewhere" })).toMatchObject({ error: "gone" });
  expect(wechat.trial()).toBeFalse();
  wechat.set("plan", { owner: "wxid_me", epoch: "e", allSince: 0, targets: {}, excluded: [] });
  await s.lookAtApps();
  expect(wechat.trial()).toBeTrue();
  wechat.setTrial(false); // the user's own choice stays
  await s.lookAtApps();
  expect(wechat.trial()).toBeFalse();
  desk.configure = async () => { desk.set("plan", { owner: "ou_me", epoch: "n", allSince: 0, targets: {}, excluded: [] }); };
  standing = [{ app: "lark", state: "ready" }];
  expect(await act("connect", { app: "lark" })).toEqual({ id: 1, ok: {} });
  expect(desk.trial()).toBeTrue();
  for (const to of ["ai", "chats", "done"]) { await act("first", { text: to }); expect(state().first).toBe(to); }
  await act("first", { text: "" });
  expect(state().first).toBeUndefined();
});

test("the first use begins with what is recommended, and with the chat apps where nothing is missing", async () => {
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  const got: string[][] = []; let items: object[] = [];
  const again = async (people: boolean) => { s = new AppSession(desk, { ...(s as any).deps, prepare: async () => desk.prepare(), extras: { look: () => {}, view: () => ({ looked: true, busy: false, items }), install: (ids: readonly string[]) => { got.push([...ids]); return ids[0] === "rex"; } } }); await send({ id: 1, do: "hello", protocol: PROTOCOL, people }); };
  await again(true);
  items = [{ id: "rex" }];
  expect(await act("begin")).toEqual({ id: 1, ok: {} });
  expect([state().first, state().extras.items.length]).toEqual(["extras", 1]);
  expect(await act("rc-install", { text: "rex ocs" })).toEqual({ id: 1, ok: {} });
  expect(got).toEqual([["rex", "ocs"]]);
  expect(await act("rc-install", { text: "nonsense" })).toMatchObject({ error: "gone" });
  await act("first", { text: "app" });
  expect(state().first).toBe("app");
  await again(false); // a phone installs nothing on the Mac
  expect(state().extras).toBeUndefined();
  expect(await act("rc-install", { text: "rex" })).toMatchObject({ error: "unknown" });
});

test("an AI that was just installed is looked at, so that the user can sign in to it", async () => {
  desk.prepare(); beat(); cover();
  let found: object[] = [], looks = 0; const items = [{ id: "codex", state: "works" }];
  s = new AppSession(desk, { ...(s as any).deps, prepare: async () => desk.prepare(), ask: async () => { looks++; return { ais: found, wacli: false }; }, extras: { look: () => {}, view: () => ({ looked: true, busy: false, items }), install: () => true, no: () => {} } });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  await s.lookAtAis();
  expect(state().ai).toMatchObject({ on: "", found: [] });
  s.extrasChanged();
  expect(looks).toBe(1);
  found = [{ id: "codex", name: "Codex", ready: false, why: "signin" }]; items[0]!.state = "here";
  s.extrasChanged(); s.extrasChanged();
  await s.lookAtAis();
  expect(looks).toBe(2);
  expect(state().ai.found).toMatchObject(found);
});

test("without Rex, what needs a tab offers it, and goes to the terminal where it cannot be had or is not wanted", async () => {
  desk.prepare(); beat(); cover();
  let items: object[] = [], said = 0;
  const started: { id: string; title: string; command: string[] }[] = [], mails: string[] = [];
  const again = async (rex: boolean, people = true) => {
    s = new AppSession(desk, { ...(s as any).deps, hasRex: () => rex, sessions: () => ({ start: async (id: string, title: string, command: string[]) => { started.push({ id, title, command }); return "Terminal"; } }),
      round: { view: () => ({ items: [] }), act: async (_v: string, _id: string, _l: string, room: any) => { mails.push(room.open ? String(await room.open("mail", "look at it", "/tmp")) : "rex"); return undefined; } },
      extras: { look: () => {}, view: () => ({ looked: true, busy: false, items }), install: () => true, no: () => { said++; } } });
    await send({ id: 1, do: "hello", protocol: PROTOCOL, people });
  };
  items = [{ id: "rex", state: "missing" }];
  await again(false);
  expect(state().rex).toBeFalse();
  expect(await act("session", { app: "wechat", id: ZHOU })).toMatchObject({ error: "rex" });
  expect(await act("ml-work", { id: "m1" })).toMatchObject({ error: "rex" });
  expect(await act("session", { app: "wechat", id: "nobody" })).toMatchObject({ error: "gone" });
  expect(started).toEqual([]);
  expect(await act("rc-no")).toEqual({ id: 1, ok: {} });
  expect(said).toBe(1);
  items = [{ id: "rex", state: "missing", declined: true }]; // not wanted
  expect(await act("session", { app: "wechat", id: ZHOU })).toEqual({ id: 1, ok: {} });
  expect(started[0]!.title).toBe("小周");
  expect(started[0]!.command.at(-1)).toContain(ZHOU);
  expect(wechat.get<{ block: string }>("session:" + ZHOU)!.block).toBe("");
  items = []; // an older Mac, or an Intel one
  expect(await act("ml-work", { id: "m1" })).toEqual({ id: 1, ok: {} });
  expect(started[1]!.command.at(-1)).toBe("look at it");
  await again(false, false); // a phone opens no terminal
  expect(await act("session", { app: "wechat", id: ZHOU })).toMatchObject({ error: "gone" });
  await again(true);
  expect(await act("ml-work", { id: "m1" })).toEqual({ id: 1, ok: {} });
  expect(mails).toEqual(["true", "rex"]);
});

test("whoever is set up already never sees the first use, and no trial starts for them", async () => {
  desk.prepare(); beat(); cover();
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect(await act("begin")).toEqual({ id: 1, ok: {} });
  await s.lookAtApps();
  expect(state().first).toBeUndefined();
  expect(wechat.trial()).toBeFalse();
  expect(desk.get("begun") ?? null).toBeNull();
});

test("WeChat: confirming on-call supersedes the pending handoff for that chat", async () => {
  const { note, givingOf } = await import("../src/platforms/give.ts");
  desk.prepare(); beat(); cover();
  const plan = wechat.plan();
  wechat.set("plan", { ...plan, targets: {}, excluded: [ZHOU], exceptions: plan.targets });
  const pending = { kind: "host", app: "wechat", chat: ZHOU, id: ZHOU, to: "other", from: "old", state: "after", at: Date.now() } as const;
  note(desk, pending);
  const choose = () => act("mv-host", { app: "wechat", id: ZHOU, text: "oncall" });
  const got = await choose();
  expect(got.ask).toMatchObject({ why: "cover" });
  expect(givingOf(desk, pending)).toEqual(pending);
  expect(await send({ id: 2, do: "confirm", question: got.ask.question })).toMatchObject({ ok: {} });
  expect(givingOf(desk, pending)).toBeUndefined();
  expect(await choose()).toMatchObject({ ok: { from: "oncall" } });
  expect(ran).toEqual([]);
});
