import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { bar, openLink } from "../src/platforms/lark/oncall-bar.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { perform, type Paused } from "../src/platforms/lark/oncall-controls.ts";
import { classify } from "../src/platforms/lark/oncall-policy.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { answers } from "../src/platforms/lark/oncall-unsure.ts";
import { decide, openAsks, pollAsks } from "../src/platforms/lark/oncall-ask.ts";
import { handoverPrompt, note, openHandovers, say } from "../src/platforms/lark/oncall-session.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { notices } from "../src/platforms/lark/notify.ts";
import { deskSource } from "../src/platforms/oncall-dates.ts";
import { WechatApi, WechatDesk, wechatTrouble } from "../src/platforms/oncall-wechat.ts";
import { LOCALES } from "../src/i18n.ts";
import { setup } from "../src/platforms/lark/oncall-setup.ts";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lookForWaiting, waitingView, wantWaiting } from "../src/platforms/waiting.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "wxid_me0001", LIN = "wxid_lin001", GROUP = "123456@chatroom";
const before = process.env.OCS_HOME, checker = process.env.OCS_STOP_SLOP;
let busy = 0;
let calls: string[][], history: object[], account: string, resolved: string | undefined, sendResult: { code: number | null; stdout: string };
let desk: Desk, wechat: WechatDesk;
const row = (id: number, text: string, own = false, kind = "text") => ({ server_id: id, server_id_str: String(id), create_time: Math.ceil(Date.now() / 1000), display_text: text, message_kind: kind, sender_wxid: own ? ME : LIN, sender_is_self: own });
const lines = (view: { text: string }) => view.text.split("\n");

beforeEach(() => {
  process.env.OCS_HOME = tempDir("oncall-wechat-ocs-");
  // The style check for Chinese is not installed everywhere, and without it no Chinese goes out.
  const slop = process.env.OCS_STOP_SLOP = join(tempDir("slop-"), "slop");
  writeFileSync(slop, '#!/bin/sh\necho \'{"meta":{"mode":"chat"},"items":[{"id":"IM3","flagged":false}]}\'\n'); chmodSync(slop, 0o755);
  calls = []; history = []; account = ME; resolved = undefined; sendResult = { code: 0, stdout: '{"ok":true,"sent":true}' };
  const run = async (args: readonly string[]) => {
    calls.push([...args]);
    if (args[0] === "history" && busy > 0) { busy--; return { code: 1, stdout: "", stderr: "错误：暂时读不到聊天记录（错误码：receive_unavailable）\n详情：receive_unavailable: validated database generation unavailable" }; }
    const rows = args[0] === "history" ? history
      : args[0] === "contacts" ? [{ username: LIN, remark: "小林", nick_name: "Lin", display_name: "小林" }, { username: "gh_news", nick_name: "小林", display_name: "小林" }]
      : args[0] === "sessions" ? [{ username: args.includes("group") ? GROUP : LIN, display_name: args.includes("group") ? "登录联调" : "小林" }, { username: "filehelper", display_name: "文件传输助手" }, { username: "gh_news", display_name: "新闻" }] : undefined;
    return rows ? { code: 0, stdout: JSON.stringify({ meta: {}, rows }), stderr: "" } : { ...sendResult, stderr: "" };
  };
  const api = new OncallApi("ou_me");
  api.identity = () => "ou_me";
  desk = new Desk(api, tempDir("oncall-wechat-main-"));
  desk.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: { oc_a: { chat: "oc_a", scope: "person", peer: "ou_a", name: "小张", since: 1 } }, excluded: [] });
  desk.set("locale", "zh"); desk.set("heartbeat", Date.now()); desk.set("lastPoll", Date.now());
  wechat = new WechatDesk(new WechatApi("wechat-use", run, (chat) => ({ expected_account: account, resolved_wxid: resolved ?? chat }), 1), tempDir("oncall-wechat-"));
  desk.others.push(wechat);
});
afterEach(() => { desk.db.close(); wechat.db.close(); if (checker === undefined) delete process.env.OCS_STOP_SLOP; else process.env.OCS_STOP_SLOP = checker; if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("WeChat starts on standby, covers named chats only, and starts over with another account", async () => {
  await wechat.round(desk);
  expect(wechat.status().coverage.mode).toBe("standby");
  expect(calls).toEqual([]); // nobody covered: no chat is read
  await wechat.command("cover 小林");
  await wechat.command("接管群 登录联调");
  expect(Object.keys(wechat.plan().targets)).toEqual([LIN, GROUP]);
  expect(Object.keys(desk.plan().targets)).toEqual(["oc_a"]);
  account = "wxid_other1";
  await wechat.round(desk);
  expect(wechat.plan()).toMatchObject({ owner: "wxid_other1", targets: {} });
});

test("who is signed in to WeChat is remembered for a minute of reading; drafts and sending ask again, and a failure forgets it", async () => {
  let asked = 0, me = ME, failing = false;
  const api = new WechatApi("wechat-use", async (args) => failing ? { code: 1, stdout: "", stderr: "broken" } : { code: 0, stderr: "", stdout: args[0] === "send" ? '{"ok":true,"sent":true}' : JSON.stringify({ rows: [] }) },
    (chat) => { asked++; return { expected_account: me, resolved_wxid: chat }; }, 1);
  const d = new WechatDesk(api, tempDir("oncall-wechat-")), start = Date.now(), target = { chat: LIN, scope: "person" as const, peer: LIN, name: "小林", since: 1 };
  try {
    d.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: { [LIN]: target }, excluded: [] });
    for (let i = 0; i < 10; i++) { setSystemTime(start + i * 5000); await d.round(desk); }
    expect(asked).toBe(1);
    await api.membership();
    await api.say(LIN, "好");
    expect(asked).toBe(3);
    // Another account: nothing is drafted or sent from it, also before the minute is over.
    me = "wxid_other1";
    await expect(api.membership()).rejects.toThrow("account changed");
    await expect(api.say(LIN, "好")).rejects.toThrow("changed");
    me = ME; failing = true;
    await d.round(desk);
    expect(d.get<string>("error")).toBeTruthy();
    me = "wxid_other1"; failing = false;
    await d.round(desk); // seen in the next round, not after the minute
    expect(d.plan()).toMatchObject({ owner: "wxid_other1", targets: {} });
  } finally { setSystemTime(); d.db.close(); }
});

test("another WeChat account is noticed before anything it shows is used, also within the minute", async () => {
  let me = ME, asked = 0, sessions: object[] = [];
  const api = new WechatApi("wechat-use", async (args) => ({ code: 0, stderr: "", stdout: JSON.stringify({ rows: args[0] === "sessions" ? sessions : [] }) }),
    (chat) => { asked++; return { expected_account: me, resolved_wxid: chat }; }, 1);
  const d = new WechatDesk(api, tempDir("oncall-wechat-")), start = Date.now();
  try {
    d.set("plan", { owner: ME, epoch: "one", allSince: 1, targets: {}, excluded: [] });
    for (let i = 0; i < 4; i++) { setSystemTime(start + i * 5000); await d.round(desk); }
    const quiet = asked;
    setSystemTime(start + 20_000); await d.round(desk);
    expect(asked).toBe(quiet); // nothing new, nobody asked
    me = "wxid_other1"; sessions = [{ username: LIN, display_name: "小林", last_timestamp: Math.floor(start / 1000) + 20, last_msg_type: 1 }];
    setSystemTime(start + 25_000); await d.round(desk);
    expect(d.rooms()).toEqual([]);
    setSystemTime(start + 30_000); await d.round(desk);
    expect(d.plan()).toMatchObject({ owner: "wxid_other1", allSince: 0, targets: {} });
    // Seen first by the check before a send: the next round starts over too.
    me = ME; await expect(api.membership()).rejects.toThrow("account changed");
    setSystemTime(start + 35_000); await d.round(desk);
    expect(d.plan()).toMatchObject({ owner: ME });
  } finally { setSystemTime(); d.db.close(); }
});

test("pictures are asked for by id; an older wechat-use has none", async () => {
  const asked: string[][] = [], api = (code: number) => new WechatApi("wechat-use", async (args) => {
    asked.push([...args]);
    return code ? { code, stdout: "", stderr: "错误：不认识的参数：--wxid" } : { code, stdout: JSON.stringify([{ username: LIN, avatar: "http://wx.qlogo.cn/a" }, { username: GROUP }, { username: "wxid_other", avatar: "http://wx.qlogo.cn/b" }]), stderr: "" };
  }, (chat) => ({ expected_account: ME, resolved_wxid: chat }), 1);
  expect(await api(2).pictures(new Set([LIN]))).toBeUndefined();
  expect(await api(0).pictures(new Set([LIN, GROUP]))).toEqual(new Map([[LIN, "http://wx.qlogo.cn/a"]]));
  expect(asked.at(-1)!.slice(0, 3)).toEqual(["contacts", "--wxid", LIN + "," + GROUP]);
  await expect(api(1).pictures(new Set([LIN]))).rejects.toThrow();
});

test("somebody without a recent chat is found in the address book, by nickname too", async () => {
  wechat.ready();
  expect(await wechat.search("person", "lin")).toEqual([{ chat: LIN, scope: "person", name: "小林", since: 0, peer: LIN, match: "Lin" }] as never);
  expect(await wechat.search("group", "lin")).toEqual([]);
});

test("only people and groups can be picked", async () => {
  wechat.ready();
  expect((await wechat.candidates("person")).items.map((t) => t.chat)).toEqual([LIN]);
  expect((await wechat.candidates("group")).items.map((t) => t.chat)).toEqual([GROUP]);
});

test("history becomes what the receiver reads: own messages, pictures, stickers, quotes", async () => {
  wechat.ready();
  const target = await wechat.api.resolve("person", "小林");
  const read = async (...rows: object[]) => { history = rows; return (await wechat.api.read(target)).messages; };
  const kind = async (...rows: object[]) => classify(await read(...rows), ME, target, []);
  expect(await kind(row(11, "登录还是 500"))).toBe("draft");
  expect(await kind(row(12, "我来看", true), row(11, "登录还是 500"))).toBe("handoff");
  expect(await kind(row(13, "[图片]", false, "image"))).toBe("unread");
  expect(await kind(row(14, "[表情]", false, "emoticon"))).toBe("skip");
  expect(await kind({ ...row(15, "这个呢", false, "appmsg"), refer: { svr_id: "11" } })).toBe("draft");
  expect((await read(row(17, "b"), row(16, "a"))).map((m) => m.message_id)).toEqual(["17", "16"]); // newest first
});

test("a reply goes to the exact account, after the last check, and an unclear result is not an error to retry", async () => {
  wechat.ready();
  const target = await wechat.api.resolve("person", "小林"), order: string[] = [];
  calls = [];
  const send = () => wechat.api.send(target, {} as never, "-1 是正常的", "id-1", async () => { order.push("guard"); }, () => { order.push("mark"); });
  await send();
  expect(order).toEqual(["guard", "mark"]);
  expect(calls).toEqual([["send", "--text=-1 是正常的", "--wxid", LIN, "--request-id", "id-1", "--json"]]);
  sendResult = { code: 1, stdout: '{"ok":false,"submitted":true}' };
  await send();
  sendResult = { code: 1, stdout: '{"ok":false,"submitted":false}' };
  await expect(send()).rejects.toThrow("Unconfirmed send");
  calls = [];
  await expect(wechat.api.send(target, {} as never, "x", "id-2", async () => { throw Error("Conversation changed"); }, () => {})).rejects.toThrow("changed");
  for (const wrong of [() => { resolved = "wxid_someone"; }, () => { resolved = undefined; account = "wxid_other1"; }]) {
    wrong(); order.length = 0;
    await expect(send()).rejects.toThrow("recipient changed");
    expect(order).toEqual(["guard"]);
  }
  expect(calls).toEqual([]);
});

test("the tab shows each app by itself and a WeChat button works on WeChat", async () => {
  await wechat.command("cover 小林");
  const links = (d: Desk) => ({ icon: () => undefined, pane: () => undefined, names: new Map<string, string>(), target: (chat: string) => d.plan().targets[chat], paused: d.get<Paused | null>("paused") });
  const show = () => screen(desk.status(), "zh", links(desk), [{ s: wechat.status(), links: links(wechat), app: "wechat" }]);
  const view = show(), at = lines(view).indexOf("━━ 微信 ━━");
  expect(lines(view).indexOf("━━ 飞书 ━━")).toBeLessThan(at);
  expect(lines(view)[at + 2]).toBe("[开全局接管]  [全部暂停]  [试写]  [接管私聊]  [接管群]");
  expect(view.text).toContain("🟢 小张  [会话]  [飞书]  [关掉]");
  expect(view.text).toContain("🟢 小林  [会话]  [关掉]");
  for (const b of view.buttons) expect(b.target.app).toBe(b.line > at ? "wechat" : undefined);
  const pause = view.buttons.filter((b) => b.line === at + 2)[1]!.target;
  if (pause.kind !== "act") throw Error("no pause");
  await perform(wechat, pause.act, undefined);
  expect(wechat.plan().targets).toEqual({});
  expect(Object.keys(desk.plan().targets)).toEqual(["oc_a"]);
  expect(show().text).toContain("🟡 已全部暂停");
  // Without WeChat the tab looks as before.
  expect(screen(desk.status(), "zh", links(desk)).text).not.toContain("━━");
});

test("the status bar and “take back” reach WeChat too", async () => {
  await wechat.command("cover 小林");
  expect(bar(desk, true)).toMatchObject({ state: "on", people: 2 });
  expect(await openLink(desk, bar(desk, true)!.toggle!)).toBeTrue();
  expect(bar(desk, true)).toMatchObject({ state: "paused", people: 0 });
  expect(await openLink(desk, bar(desk, true)!.toggle!)).toBeTrue();
  expect(bar(desk, true)).toMatchObject({ state: "on", people: 2 });
  // Lark paused by itself: WeChat still answers, and pausing it keeps what Lark had.
  await perform(desk, { do: "pause" }, undefined);
  expect(bar(desk, true)).toMatchObject({ state: "on", people: 1 });
  await openLink(desk, bar(desk, true)!.toggle!);
  expect(bar(desk, true)!.state).toBe("paused");
  await openLink(desk, bar(desk, true)!.toggle!);
  expect(bar(desk, true)).toMatchObject({ state: "on", people: 2 });
  await desk.command("我回来了");
  expect(wechat.plan().targets).toEqual({});
});

test("a handed-over chat gets a session that reads and answers in WeChat; its own replies do not end the coverage", async () => {
  await wechat.command("cover 小林");
  let prompt = "";
  await openHandovers(wechat, async (...c) => { if (c[1] === "run") { prompt = c.at(-1)!; return JSON.stringify({ window_id: "w", block_ids: ["block:1"] }); } return ""; });
  expect(prompt).toContain("wechat-use history " + LIN);
  expect(prompt).toContain("wechat oncall say " + LIN);
  expect(prompt).not.toMatch(/lark-cli|飞书|Lark/);
  expect(handoverPrompt("oc_1", "A", "en", "shikigami")).toContain("lark oncall say oc_1");
  await say(wechat, LIN, "查到了");
  expect(calls.at(-1)).toContain("--text=查到了");
  history = [row(21, "查到了", true)];
  await wechat.scan(wechat.plan(), wechat.plan().targets[LIN]!);
  expect(wechat.rooms()[0]?.status).toBe("skip");
  history = [row(22, "我自己来", true), ...history];
  await wechat.scan(wechat.plan(), wechat.plan().targets[LIN]!);
  expect(wechat.rooms()[0]?.status).toBe("handoff");
});

test("a WeChat chat that needs the user is told through Lark", async () => {
  await wechat.command("cover 小林");
  history = [row(31, "[图片]", false, "image")];
  await wechat.round(desk);
  const alert = desk.db.query("select v from local where k=?").get("alert:wechat:" + LIN) as { v: string };
  expect(JSON.parse(alert.v)).toMatchObject({ name: "微信 小林", why: "unread", owner: "ou_me" });
  expect(wechat.get("alert:" + LIN)).toBeUndefined();
});

test("cover all: direct chats the user has written in, never official accounts or strangers; chosen groups stay", async () => {
  const at = Math.floor(Date.now() / 1000), OLD = "wxid_old001", NEWS = "ifeng", BAD = "wxid_bad001", STRANGER = "wxid_new001";
  let broken = 0, asked = 0;
  const chats: Record<string, object[]> = {
    [LIN]: [row(41, "在吗"), row(40, "好", true)], [NEWS]: [row(42, "[链接]", false, "url")], [STRANGER]: [row(43, "你好")], [OLD]: [row(39, "嗯", true)], [GROUP]: [],
  };
  const api = new WechatApi("wechat-use", async (args) => {
    if (args[0] === "history") {
      asked++;
      if (args[1] === BAD) { broken++; return { code: 2, stdout: "", stderr: "" }; }
      return { code: 0, stdout: JSON.stringify({ rows: chats[args[1]!] }), stderr: "" };
    }
    const rows = args.includes("group") ? [{ username: GROUP, display_name: "登录联调", last_timestamp: at, last_msg_type: 1 }]
      : [[LIN, "小林", 1, at], [NEWS, "新闻", 49, at], [STRANGER, "路人", 1, at], [BAD, "坏的", 49, at], [OLD, "老友", 1, at - 9999]].map(([username, display_name, last_msg_type, last_timestamp]) => ({ username, display_name, last_msg_type, last_timestamp }));
    return { code: 0, stdout: JSON.stringify(args[0] === "contacts" ? [] : { rows }), stderr: "" };
  }, (chat) => ({ expected_account: ME, resolved_wxid: chat }));
  const all = new WechatDesk(api, tempDir("oncall-wechat-all-"));
  all.ready();
  expect((await all.candidates("person")).items.map((t) => t.chat)).toEqual([LIN, STRANGER, OLD]);
  await all.command("接管群 登录联调");
  await all.command("接管整个微信");
  expect(all.plan().allSince).toBeGreaterThan(0);
  expect(Object.keys(all.plan().targets)).toEqual([GROUP]);
  broken = 0;
  await expect(api.discover((at - 60) * 1000)).rejects.toThrow("history failed");
  await expect(api.discover((at - 60) * 1000)).rejects.toThrow("history failed");
  const found = await api.discover((at - 60) * 1000);
  expect(found.map((t) => t.chat)).toEqual([LIN]);
  expect(found[0]).toMatchObject({ scope: "person", peer: LIN });
  asked = 0;
  await api.discover((at - 60) * 1000);
  expect(asked).toBe(1); // only the broken one: the others are remembered
  await perform(all, { do: "unall" }, undefined);
  expect(all.plan().allSince).toBe(0);
  expect(Object.keys(all.plan().targets)).toEqual([GROUP]);
  await all.command("我回来了");
  expect(all.status().coverage.mode).toBe("standby");
  all.db.close();
});

/** Drafts come back at once with this answer. */
function drafts(answer: () => object) {
  const prompts: string[] = [];
  let id = "";
  wechat.agent = (...args: string[]) => {
    if (args[0] === "result") return { id, state: "ended", code: 0, residual: false, reply: JSON.stringify(answer()) };
    if (args[0] === "spawn" || args[0] === "resume") { prompts.push(args.at(-1)!); id = args[args.indexOf("--run-id") + 1]!; return { id }; }
    return {};
  };
  return prompts;
}
const target = () => wechat.plan().targets[LIN]!;
const scan = () => wechat.scan(wechat.plan(), target());

test("a short gap in reading is bridged; one that lasts is reported with its code", async () => {
  await wechat.command("cover 小林");
  busy = 2;
  await wechat.round(desk);
  expect(wechat.get("error")).toBeNull();
  busy = 99;
  await wechat.round(desk);
  expect(wechat.get("error")).toBeNull();
  wechat.set("failing", Date.now() - 61_000);
  wechat.set("lastPoll", Date.now()); // another chat could be read
  await wechat.round(desk);
  expect(wechat.get("error")).toBe("WeChat history failed (receive_unavailable)");
  busy = 0;
  await wechat.round(desk);
  expect(wechat.status()).toMatchObject({ online: true, health: { observedMinutes: expect.any(Number) } });
  expect(wechat.get("error")).toBeNull();
});

test("a send that WeChat refuses keeps the reply and goes out later, without a new draft", async () => {
  await wechat.command("cover 小林");
  history = [row(51, "Is login back?")];
  const prompts = drafts(() => ({ reply: "Yes, it works again", why: "" }));
  sendResult = { code: 2, stdout: '{"ok":false,"error":{"code":"wechat_in_foreground"}}' };
  await scan(); await scan();
  expect(wechat.rooms()[0]).toMatchObject({ status: "waiting", ready: { text: "Yes, it works again" } });
  calls = [];
  await scan();
  expect(calls.some((c) => c[0] === "send")).toBeFalse(); // not every round
  const later = () => { const r = wechat.rooms()[0]!; wechat.set("room:" + LIN, { ...r, at: r.at - 16_000 }); };
  later(); await scan();
  expect(wechat.rooms()[0]!.status).toBe("waiting");
  expect(wechat.db.query("select state from events where state in ('sending','waiting')").all()).toEqual([{ state: "waiting" }]);
  sendResult = { code: 0, stdout: '{"ok":true}' };
  later(); await scan();
  expect(wechat.rooms()[0]!.status).toBe("sending");
  expect(prompts).toHaveLength(1);
  history = [row(52, "Yes, it works again", true), ...history];
  await scan();
  expect(wechat.rooms()[0]!.status).toBe("delivered");
  // The session is told what to do, and an unclear result names the request.
  wechat.set("session:" + LIN, { block: "b" });
  sendResult = { code: 2, stdout: '{"ok":false,"error":{"code":"wechat_in_foreground"}}' };
  await expect(say(wechat, LIN, "x")).rejects.toThrow("Switch to another window");
  sendResult = { code: 1, stdout: '{"ok":false,"error":{"code":"dispatch_unavailable"}}' };
  await expect(say(wechat, LIN, "x")).rejects.toThrow(/dispatch_unavailable.*Request [0-9a-f-]{36}/);
});

test("a reply that waited is dropped when the chat goes on, and given up after half an hour", async () => {
  await wechat.command("cover 小林");
  history = [row(61, "Is login back?")];
  const prompts = drafts(() => ({ reply: "Yes, it works again" }));
  sendResult = { code: 2, stdout: '{"ok":false,"status":"send_failed","reason":"wechat_in_foreground","sent":false,"retryable":false}' };
  await scan(); await scan();
  history = [row(62, "And the export?"), ...history];
  await scan();
  expect(prompts).toHaveLength(2);
  await scan();
  const r = wechat.rooms()[0]!;
  expect(r.status).toBe("waiting");
  wechat.set("room:" + LIN, { ...r, ready: { ...r.ready!, since: Date.now() - 31 * 60_000 } });
  await scan();
  expect(wechat.rooms()[0]).toMatchObject({ status: "review", why: "front" });
});

test("a message left without an answer wakes the chat's session, or reaches the user in Lark", async () => {
  await wechat.command("cover 小林");
  const said: string[][] = [];
  let wake: string | null = "sent", answer: object = { reply: null, why: "要钱", waiting: true }, id = 80;
  wechat.exec = async (...c) => { said.push(c); return wake === null ? null : JSON.stringify({ v: 1, stored: true, wake }); };
  drafts(() => answer);
  const lark = () => desk.get<{ name: string; why: string }>("alert:wechat:" + LIN);
  const ask = async () => { desk.set("alert:wechat:" + LIN, null); history = [row(++id, "Can you lend me 500?"), ...history]; await wechat.round(desk); await wechat.round(desk); };
  wechat.set("session:" + LIN, { block: "b", id: "7a4bf056-0000-4000-8000-000000000000", cwd: "/" });
  await ask();
  expect(wechat.rooms()[0]!.status).toBe("silent");
  expect(said).toHaveLength(1);
  expect(said[0]).toContain("claude-7a4bf056");
  expect(said[0]!.at(-1)).not.toContain("500"); // the message itself stays in the chat
  expect(lark()).toBeNull();
  // Nobody there to wake: parked, failed, or no session at all.
  for (const none of ["parked", null]) { wake = none; await ask(); expect(lark()).toMatchObject({ name: "微信 小林", why: "open" }); }
  wechat.set("session:" + LIN, null);
  said.length = 0;
  await ask();
  expect(said).toEqual([]);
  expect(lark()).toMatchObject({ why: "open" });
  // A draft that forgets to say counts as waiting; settled small talk bothers nobody.
  answer = { reply: null, why: "?" };
  await ask();
  expect(lark()).toMatchObject({ why: "open" });
  answer = { reply: null, why: "聊完了", waiting: false };
  await ask();
  expect(wechat.rooms()[0]!.status).toBe("silent");
  expect(lark()).toBeNull();
});

test("the user's wish and earlier messages reach the draft; a silent end says why", async () => {
  await wechat.command("cover 小林");
  await expect(note(wechat, ["wxid_nobody", "x"])).rejects.toThrow("not covered");
  wechat.set("plan", { ...wechat.plan(), allSince: 1 });
  wechat.set("room:wxid_met", { target: { chat: "wxid_met", scope: "person", peer: "wxid_met", name: "Met", since: 1 }, since: 1, own: [], turns: 0, status: "idle", at: 1 });
  await note(wechat, ["wxid_met", "short"]);
  await note(wechat, ["wxid_met", ""]);
  await expect(note(wechat, ["wxid_nobody", "x"])).rejects.toThrow("not covered");
  wechat.set("room:wxid_met", null); wechat.set("plan", { ...wechat.plan(), allSince: 0 });
  await note(wechat, [LIN, "just banter, joke back"]);
  history = [row(73, "What about you?"), row(72, "Good one", true), row(71, "My cat ate the router")];
  wechat.set("room:" + LIN, { target: target(), since: 1, status: "idle", at: 0, turns: 0, own: [], cursor: "72" });
  const prompts = drafts(() => ({ reply: null, why: "只是闲聊" }));
  await scan(); await scan();
  expect(prompts[0]).toContain("just banter, joke back");
  expect(prompts[0]).toContain('[{"from":"other","text":"My cat ate the router"},{"from":"owner","text":"Good one"}]');
  expect(prompts[0]!.endsWith('["What about you?"]')).toBeTrue();
  const view = () => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map() }, [{ s: wechat.status(), links: { icon: () => undefined, pane: () => undefined, names: new Map([[LIN, "小林"]]), target: (chat) => wechat.plan().targets[chat] }, app: "wechat" }]).text;
  expect(view()).toContain("小林 · 只是闲聊");
  expect(view()).toContain("小林 · 📝 just banter");
  await perform(wechat, { do: "hold", target: target() }, undefined);
  expect(wechat.status().notes[LIN]).toBe("just banter, joke back"); // kept for when it is on again
  await wechat.command("cover 小林");
  await wechat.command("take back 小林", "session");
  expect(wechat.status().notes).toEqual({});
});

test("WeChat is read once before a draft and once before sending; what came meanwhile still stops the reply", async () => {
  await wechat.command("cover 小林");
  history = [row(83, "Is login back?"), { ...row(82, "Fixing it", true), create_time: 1000 + Math.floor(Date.now() / 1000) - 2000 }];
  const prompts: string[] = [];
  let id = "", answer: string | null = null, state = "running", over = false;
  wechat.agent = (...args: string[]) => {
    if (args[0] === "result") return { id, state, code: over ? 0 : null, residual: !over, reply: answer };
    if (args[0] === "status") return { state: over ? "ended" : "running" };
    if (args[0] === "spawn" || args[0] === "resume") { prompts.push(args[0] + " " + args.at(-1)!); id = args[args.indexOf("--run-id") + 1]!; answer = null; state = "running"; over = false; return { id }; }
    return {};
  };
  const reads = () => calls.filter((c) => c[0] === "history").length;
  calls = [];
  await scan();
  expect(reads()).toBe(1);
  expect(prompts[0]).toContain('[{"from":"owner","text":"Fixing it"}]'); // older than the hand-over: context, not a message to answer
  expect(prompts[0]!.endsWith('["Is login back?"]')).toBeTrue();
  await scan(); await scan();
  expect(reads()).toBe(1); // nothing is read while the draft is written
  // Someone wrote during the draft: it is dropped and a new one covers both messages.
  answer = '{"reply":"Yes, it works again"}';
  history = [row(84, "And the export?"), ...history];
  await scan();
  expect(calls.some((c) => c[0] === "send")).toBeFalse();
  expect(prompts).toHaveLength(2);
  expect(prompts[1]!.endsWith('["Is login back?","And the export?"]')).toBeTrue();
  // The answer counts although the process has not ended.
  answer = '{"reply":"Both work again"}';
  calls = [];
  await scan();
  expect(calls.map((c) => c[0])).toEqual(["history", "send"]);
  expect(wechat.rooms()[0]!.status).toBe("sending");
  history = [row(85, "Both work again", true), ...history];
  await scan();
  expect(wechat.rooms()[0]!.status).toBe("delivered");
  // It cannot be continued yet, so the next draft starts anew; later ones go on from there.
  history = [row(86, "Thanks, and the import?"), ...history];
  await scan();
  expect(prompts[2]).toStartWith("spawn ");
  answer = '{"reply":null}'; state = "ended"; over = true;
  await scan();
  expect(wechat.rooms()[0]!.status).toBe("silent");
  history = [row(87, "Anyone?"), ...history];
  await scan();
  expect(prompts[3]).toStartWith("resume ");
});

test("the user's own answer during a draft stops the WeChat reply", async () => {
  await wechat.command("cover 小林");
  history = [row(91, "Is login back?")];
  drafts(() => ({ reply: "Yes, it works again" }));
  await scan();
  history = [row(92, "Looking", true), ...history];
  await scan();
  expect(wechat.rooms()[0]!.status).toBe("handoff");
  expect(calls.some((c) => c[0] === "send")).toBeFalse();
});

test("a request is not met with “I'll have a look”: the chat's session looks into it, or the user is told", async () => {
  await wechat.command("cover 小林");
  const said: string[][] = [];
  wechat.exec = async (...c) => { said.push(c); return JSON.stringify({ v: 1, stored: true, wake: "sent" }); };
  let answer: object = { reply: "Let me have a look", look: true };
  const prompts = drafts(() => answer);
  const lark = () => desk.get<{ why: string }>("alert:wechat:" + LIN);
  const ask = async (id: number, reply: string) => {
    history = [row(id, "The export fails, can you check?"), ...history];
    await wechat.round(desk); await wechat.round(desk);
    if (reply === "") return expect([calls.filter((c) => c[0] === "send" && c.some((x) => x.includes(String(answer && (answer as { reply?: string }).reply)))), wechat.rooms()[0]!.status]).toEqual([[], "silent"]);
    expect(calls.some((c) => c[0] === "send" && c.includes("--text=" + reply))).toBeTrue();
    expect(said).toEqual([]); expect(lark() ?? null).toBeNull(); // not before it is out
    history = [row(id + 1, reply, true), ...history];
    await wechat.round(desk);
    expect(wechat.rooms()[0]!.status).toBe("delivered");
  };
  wechat.set("session:" + LIN, { block: "b", id: "7a4bf056-0000-4000-8000-000000000000", cwd: "/" });
  await ask(101, "");
  await wechat.alerts();
  expect(prompts[0]).toContain('"look":true');
  expect(said).toHaveLength(1);
  expect(said[0]!.at(-1)).toContain("能查的先查清楚");
  said.length = 0;
  answer = { reply: "The export works again" };
  await ask(103, "The export works again");
  expect(said).toEqual([]); // an ordinary answer asks nobody
  wechat.set("session:" + LIN, null);
  answer = { reply: "One sec, checking", look: true };
  await ask(105, "");
  await wechat.alerts();
  expect(lark()).toMatchObject({ why: "open" });
});

/** What wechat-use 1.19.45 prints for `send … --dry-run --json` while WeChat is closed. It exits with 2. */
const CLOSED_OUT = '{"error":"live account identity unavailable","exit_code":2,"ok":false}', CLOSED_ERR = "错误：命令没有完成。\n详情（反馈问题时请一并附上）：live account identity unavailable";
/** A stand-in for wechat-use that only prints and exits. */
function fake(out: string, err: string, code: number): string {
  const dir = tempDir("fake-wechat-"), bin = join(dir, "wechat-use");
  writeFileSync(join(dir, "out"), out); writeFileSync(join(dir, "err"), err);
  writeFileSync(bin, '#!/bin/sh\ncat "' + dir + '/out"\ncat "' + dir + '/err" >&2\nexit ' + code + "\n");
  chmodSync(bin, 0o755);
  return bin;
}
test("WeChat that is closed is said so, and other errors of wechat-use are not taken for it", async () => {
  for (const [out, err] of [[CLOSED_OUT, CLOSED_ERR], ["", "错误：独立微信 4.1.9 未启动。请打开它并登录，然后重试；不会改用主微信"], ["", "错误：专用微信没有运行，请先打开并登录（错误码：managed_wechat_unavailable）"]] as const)
    for (const l of LOCALES) expect(wechatTrouble(out, err).text(l)).toBe(setup[l].wechat);
  for (const [out, err, detail] of [
    ["", "错误：不认识的参数：--wxid\n用法：运行 `wechat-use <命令> --help` 查看说明\n详情：unexpected argument '--wxid' found", "unexpected argument '--wxid' found"],
    ['{"error":"profile_expired","exit_code":2,"ok":false}', "", "profile_expired"],
    ["", "错误：暂时读不到聊天记录（错误码：receive_unavailable）\n详情：database generation unavailable", "receive_unavailable, database generation unavailable"],
    ["", "", "no output"],
  ] as const) for (const l of LOCALES) expect(wechatTrouble(out, err).text(l)).toBe(setup[l].wechatTool(detail));

  // The tab gets the reason in its own language; what is covered stays.
  const dir = tempDir("oncall-wechat-"), shut = new WechatDesk(new WechatApi(fake(CLOSED_OUT, CLOSED_ERR, 2)), dir);
  shut.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: { [LIN]: { chat: LIN, scope: "person", peer: LIN, name: "小林", since: 1 } }, excluded: [] });
  try {
    await shut.round(desk);
    expect(shut.get<string>("error")).toBe(setup.zh.wechat);
    shut.set("error", null); shut.set("locale", "zh");
    expect(shut.checked()).toMatchObject({ error: setup.zh.wechat, coverage: { mode: "selected" } });
    await expect(shut.command("cover 小林")).rejects.toThrow(setup.en.wechat);
  } finally { shut.db.close(); }
  const open = new WechatDesk(new WechatApi(fake('{"expected_account":"' + ME + '"}', "", 0)), tempDir("oncall-wechat-"));
  try { expect(open.checked()).toMatchObject({ coverage: { mode: "standby" } }); expect(open.checked().error).toBeFalsy(); } finally { open.db.close(); }
});
test("a closed WeChat is opened while somebody is covered, and a missing sign-in is told once", async () => {
  let running = false, shut = true;
  const opened: string[] = [], asked: string[] = [];
  const api = new WechatApi("wechat-use", async (args) => {
    asked.push(args[0]!);
    const out = args[0] === "setup" ? { service: { wechat_running: running } } : args[0] === "clone" ? { managed: { app_path: "/Users/me/Applications/WeChat-tool.app" } } : { rows: [] };
    return { code: 0, stdout: JSON.stringify(out), stderr: "" };
  }, (chat) => { if (shut) throw wechatTrouble(CLOSED_OUT, CLOSED_ERR); return { expected_account: ME, resolved_wxid: chat }; }, 1, (app) => { opened.push(app); return true; });
  const d = new WechatDesk(api, tempDir("oncall-wechat-"));
  const plan = { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] };
  const told = () => desk.get<{ text: string } | null>("alert:wechat:login")?.text;
  try {
    d.set("plan", plan);
    await d.round(desk);
    expect([opened, asked]).toEqual([[], []]); // nobody covered, or paused: WeChat stays closed
    d.set("plan", { ...plan, targets: { [LIN]: { chat: LIN, scope: "person", peer: LIN, name: "小林", since: 1 } } });
    await d.round(desk);
    expect(opened).toEqual(["/Users/me/Applications/WeChat-tool.app"]);
    expect(d.get<string>("error")).toBe(setup.zh.wechatOpening);
    await d.round(desk);
    expect(opened).toHaveLength(1); // quit again by the user: not reopened at once
    expect(d.get<string>("error")).toBe(setup.zh.wechat);

    running = true;
    await d.round(desk);
    expect(d.get<string>("error")).toBe(setup.zh.wechatLogin);
    expect(told()).toBeUndefined(); // it may still sign in by itself
    const ago = Date.now() - 5 * 60_000;
    d.set("opened", ago); d.set("failing", ago);
    await d.round(desk);
    expect(told()).toBe(setup.zh.wechatLogin);
    const sent: string[] = [];
    desk.set("notify", { from: 0, to: 0 }); // at any hour
    desk.api.get = (async (...args: string[]) => { sent.push(args[args.indexOf("--text") + 1]!); return {}; }) as typeof desk.api.get;
    await desk.alerts();
    expect(sent).toEqual([setup.zh.wechatLogin]);
    await d.round(desk);
    expect(told()).toBeUndefined(); // once per outage

    shut = false;
    await d.round(desk);
    expect([d.get("error"), d.get("asked-login")]).toEqual([null, null]);
    shut = true; running = false; d.set("opened", Date.now() - 31 * 60_000);
    setSystemTime(Date.now() + 61_000); // who is signed in is remembered for a minute
    await d.round(desk);
    expect(opened).toHaveLength(2);
  } finally { setSystemTime(); d.db.close(); }
});
test("asked for by the user it comes to the front, and it is always the one of its own", async () => {
  const opened: unknown[] = [], app = "/Users/me/Applications/WeChat-tool.app";
  let managed: unknown = { app_path: app };
  const api = new WechatApi("wechat-use", async () => ({ code: 0, stdout: JSON.stringify({ managed }), stderr: "" }), undefined, 1, (a, front) => { opened.push([a, front]); return true; });
  expect([await api.open(true), await api.open()]).toEqual([true, true]);
  managed = null;
  expect(await api.open(true)).toBeFalse();
  expect(opened).toEqual([[app, true], [app, false]]);
});
test.skipIf(process.platform !== "darwin")("shikigami wechat oncall status works while WeChat is closed", () => {
  const home = tempDir("wechat-status-");
  const run = (bin: string) => Bun.spawnSync([process.execPath, join(import.meta.dir, "../src/cli.ts"), "wechat", "oncall", "status"], {
    env: { HOME: home, PATH: "/usr/bin:/bin", SHIKIGAMI_HOME: join(home, "s"), OCS_HOME: join(home, "o"), SHIKIGAMI_NO_UPDATE_CHECK: "1", SHIKIGAMI_LANG: "es", OCS_WECHAT_CLI: bin }, cwd: home, stdout: "pipe", stderr: "pipe" });
  const r = run(fake(CLOSED_OUT, CLOSED_ERR, 2));
  expect([r.exitCode, r.stderr.toString()]).toEqual([0, ""]);
  expect(JSON.parse(r.stdout.toString())).toMatchObject({ error: setup.es.wechat, online: false, coverage: { mode: "standby" }, followups: { list: [] } });
  expect(JSON.parse(run(fake("", "错误：需要先激活订阅", 2)).stdout.toString()).error).toBe(setup.es.wechatTool("需要先激活订阅"));
}, 60_000);

test("in WeChat too: five minutes after the user's own message it goes on, and a message during a pause is told through Lark once", async () => {
  await wechat.command("cover 小林");
  const at = Date.now();
  history = [row(301, "Looking", true)];
  drafts(() => ({ reply: "Yes, it works again" }));
  await scan();
  expect(wechat.rooms()[0]!.status).toBe("handoff");
  history = [row(302, "Is login back?"), ...history];
  const reads = calls.length;
  await scan();
  expect(calls).toHaveLength(reads); // reading takes WeChat seconds
  try {
    setSystemTime(at + 6 * 60_000);
    await scan(); await scan(); await scan();
    expect(calls.filter((c) => c[0] === "send").map((c) => c[1])).toEqual(["--text=Yes, it works again"]);
  } finally { setSystemTime(); }
});

/** The group covered, with a session, and what reached that session. */
async function group(answer: () => object = () => ({ reply: null, why: "闲聊", waiting: false })) {
  await wechat.command("接管群 登录联调");
  const woken: string[] = [], at = { wake: "sent" };
  wechat.exec = async (...c) => { if (c[0] === "ocs") woken.push(c.at(-1)!); return JSON.stringify({ v: 1, stored: true, wake: at.wake }); };
  wechat.knowers = async () => [];
  wechat.set("session:" + GROUP, { block: "b", id: "7a4bf056-0000-4000-8000-000000000000", cwd: "/" });
  const prompts = drafts(answer);
  const come = async (...rows: object[]) => { history = [...rows, ...history]; await wechat.round(desk); await wechat.round(desk); };
  return { woken, prompts, come, at, room: () => wechat.rooms().find((r) => r.target.chat === GROUP)! };
}

test("in a group the session gets what is said to the user at once, and of the rest what is worth an answer", async () => {
  let answer: object = { reply: null, why: "闲聊", waiting: false };
  const { woken, prompts, come, at, room } = await group(() => answer);
  wechat.set("note:" + GROUP, "别开玩笑");
  await come({ ...row(201, "@我 登录接口好了吗"), is_mentioned: true, sender_display_name: "林知夏" });
  expect(prompts).toEqual([]);
  expect(woken).toHaveLength(1);
  for (const part of ["登录接口好了吗", "林知夏", "wechat oncall say " + GROUP, " oncall ask", "别开玩笑"]) expect(woken[0]).toContain(part);
  expect(room()).toMatchObject({ status: "silent", cursor: "201" });
  await wechat.round(desk);
  expect(woken).toHaveLength(1);
  // A reply to the user, also to something older than the page.
  await come({ ...row(202, "那什么时候好", false, "appmsg"), refer: { svr_id: "1", chat_user: ME, from_user: GROUP } });
  expect(prompts).toEqual([]);
  expect(woken).toHaveLength(2);
  // Talk among others is only looked at.
  await come(row(203, "中午吃什么"));
  expect(prompts).toHaveLength(1);
  expect(woken).toHaveLength(2);
  answer = { reply: "看下网关日志", why: "" };
  await come(row(204, "有人知道登录 500 怎么查吗"));
  expect(woken).toHaveLength(3);
  expect(calls.some((c) => c[0] === "send")).toBeFalse(); // the session answers, not the draft
  // Nobody there: on-call answers itself, as before.
  at.wake = "parked";
  await come({ ...row(205, "@我 登录 500 怎么查"), is_mentioned: true });
  expect(calls.filter((c) => c[0] === "send").at(-1)).toContain("--text=看下网关日志");
});

test("a wake with long messages, a long wish and sessions to ask still fits", async () => {
  const { woken, come } = await group();
  wechat.set("note:" + GROUP, "要求".repeat(250));
  wechat.knowers = async () => [{ address: "claude-11111111", title: "登录".repeat(60) }, { address: "claude-22222222", title: "网关".repeat(60), closed: true }];
  await come(...Array.from({ length: 12 }, (_, i) => ({ ...row(230 - i, "长".repeat(300)), is_mentioned: true })));
  expect(woken).toHaveLength(1);
  expect(Buffer.byteLength(woken[0]!)).toBeLessThan(4096);
  expect(woken[0]).toContain("claude-11111111");
  expect(woken[0]).toContain("open claude-22222222 --behind");
});

test("what the group's session writes is held to the rules of a draft", async () => {
  const { come } = await group();
  const send = (text: string, agreed = false) => say(wechat, GROUP, text, agreed), out = () => calls.filter((c) => c[0] === "send" && !c.includes("--dry-run")).length;
  await come({ ...row(241, "@我 能帮忙看下吗"), is_mentioned: true });
  await send("看的是哪个环境");
  expect(out()).toBe(1);
  await expect(send("我来改这个接口")).rejects.toThrow("promises");
  await send("我来改这个接口", true);
  expect(out()).toBe(2);
  // Somebody went on meanwhile: read that first, once.
  history = [row(242, "不用了，好了"), ...history];
  await expect(send("日志里是超时")).rejects.toThrow("不用了，好了");
  await send("日志里是超时");
  expect(out()).toBe(3);
  // The user is there themselves.
  history = [row(243, "我在看", true), ...history];
  await expect(send("应该是缓存")).rejects.toThrow("themselves");
  wechat.shut(wechat.plan().targets[GROUP]!);
  await expect(send("应该是缓存")).rejects.toThrow("用户关了「登录联调」");
  await expect(send("应该是缓存", true)).rejects.toThrow("用户关了「登录联调」"); // whatever the session says the user agreed to
  expect(out()).toBe(3);
});

test("only WeChat group drafts choose one message when topics differ", async () => {
  const { come, prompts } = await group();
  await come(row(610, "有人知道导出在哪吗"));
  const rule = "answer only the most important message";
  expect(prompts[0]).toContain(rule);
  const other = { ...wechat.plan().targets[GROUP]!, chat: "oc_group" };
  expect(desk["prompt"](other, "hello", "", false, new Set())).not.toContain(rule);
  expect(wechat["prompt"]({ ...other, scope: "person" }, "hello", "", false, new Set())).not.toContain(rule);
});

test("the session of a group is told to answer by itself", () => {
  for (const lang of LOCALES) {
    const text = handoverPrompt(GROUP, "登录联调", lang, "shikigami", "wechat");
    expect(text).toContain("wechat oncall say " + GROUP);
    if (lang === "zh") expect(text).toContain("一条只回一个人的一件事");
    if (lang === "en") expect(text).toContain("one person about one thing");
    expect(handoverPrompt("oc_group", "Test", lang, "shikigami", "lark")).not.toMatch(/一条只回一个人|one person about one thing/);
    expect(text).toContain("--agreed");
    expect(text).toContain(" oncall ask");
  }
});

test("what only the user can say is put to them, and their sentence in Lark becomes the reply", async () => {
  await wechat.command("cover 小林");
  let answer: object = { reply: null, waiting: true, look: true, why: "想要安装包，不确定给不给" };
  const prompts = drafts(() => answer), told: string[] = [];
  let mine: object[] = [];
  desk.api.get = (async (...args: string[]) => { if (args[1] === "reactions") return { items: [] }; told.push(args[args.indexOf("--text") + 1]!); return { message_id: "om_t" + told.length }; }) as never;
  desk.api.self = (async () => mine) as never;
  desk.present = async () => false;
  desk.set("notify", { from: 0, to: 0 });
  const look = async () => { await desk.alerts(); await pollAsks(desk); await answers(desk); };
  history = [row(301, "那个安装包能发我一份吗")];
  await wechat.round(desk); await wechat.round(desk);
  expect(prompts[0]).toContain("get back to them");
  expect(calls.filter((c) => c[0] === "send")).toEqual([]);
  await look();
  expect(told).toHaveLength(1);
  for (const part of ["微信 小林", "> 那个安装包能发我一份吗", "想要安装包，不确定给不给", "直接回复这条消息"]) expect(told[0]).toContain(part);
  // A time in their answer is part of the answer, not a wish to be asked later.
  mine = [{ message_id: "om_m1", reply_to: "om_t1", msg_type: "text", content: "可以，明天早上发他", sender: { id: "ou_me" } }];
  answer = { reply: "可以，明早发你", why: "" };
  await look();
  await wechat.round(desk); await wechat.round(desk);
  expect(prompts.at(-1)).toContain("可以，明天早上发他");
  expect(prompts.at(-1)).toContain("那个安装包能发我一份吗");
  expect(calls.at(-1)).toContain("--text=可以，明早发你");
  history = [row(303, "可以，明早发你", true), ...history];
  await wechat.round(desk);
  await look();
  expect(told).toHaveLength(2);
  expect(told[1]).toBe("已经回了「小林」：可以，明早发你");
  const sends = calls.filter((c) => c[0] === "send" && c.some((x) => x.startsWith("--text="))).length;
  await wechat.round(desk); await look();
  expect(told).toHaveLength(2);
  expect(calls.filter((c) => c[0] === "send" && c.some((x) => x.startsWith("--text="))).length).toBe(sends);
});

test("an answer is not sent once the user has written there themselves, and one that cannot be written is said so", async () => {
  await wechat.command("cover 小林");
  const told: string[] = [];
  desk.api.get = (async (...args: string[]) => { told.push(args[args.indexOf("--text") + 1]!); return { message_id: "om_t" + told.length }; }) as never;
  desk.present = async () => false;
  desk.set("notify", { from: 0, to: 0 });
  drafts(() => ({ reply: null, why: "要借钱", waiting: true }));
  history = [row(311, "能借我五百吗")];
  await wechat.round(desk); await wechat.round(desk);
  await desk.alerts();
  expect(told[0]).toContain("能借我五百吗");
  const [a] = openAsks(desk);
  expect(a?.reply).toMatchObject({ app: "wechat", chat: LIN });
  decide(desk, a!.id, "words", "lark", "说我手头紧");
  history = [row(312, "手头有点紧", true), ...history];
  await wechat.round(desk);
  await answers(desk);
  await answers(desk);
  expect(told[1]).toContain("没有再替你发");
  expect(calls.some((c) => c[0] === "send" && !c.includes("--dry-run"))).toBeFalse();
  // Nothing usable comes back: three tries, then the user hears of it.
  wechat.set("told:" + LIN, { words: "好", at: Date.now() });
  wechat.set("room:" + LIN, { ...wechat.rooms()[0]!, status: "idle", spoke: undefined, cursor: "312" });
  drafts(() => ({ reply: "" }));
  for (let i = 0; i < 8; i++) await wechat.round(desk);
  await answers(desk);
  expect(told.at(-1)).toContain("没发出去");
});

test("for dates covered chats and groups are read, but only those used lately", async () => {
  const source = deskSource(desk, wechat), since = Date.now() - 3_600_000, read = () => source.read(since, new AbortController().signal, []);
  expect(await read()).toEqual([]);
  expect(calls).toEqual([]); // nobody covered
  await wechat.command("cover 小林");
  await wechat.command("接管群 登录联调");
  wechat.api.wrote("我查一下");
  history = [row(3, "周五三点开会"), row(2, "我查一下", true), row(1, "好", true)];
  const got = (await read())!;
  expect(got.filter((m) => m.chat === LIN).map((m) => [m.text, m.mine, m.known, m.aside ?? false])).toEqual([["周五三点开会", false, true, false], ["我查一下", true, false, true], ["好", true, false, false]]);
  // In a group nobody is known for being there.
  expect(got.filter((m) => m.chat === GROUP).map((m) => [m.where, m.direct, m.known])[0]).toEqual(["登录联调", false, false]);
  wechat.api.lately = async () => new Set([GROUP]);
  expect((await read())!.some((m) => m.chat === LIN)).toBeFalse();
});

test("who waits comes from the list of chats; where the user has read the last message, that chat is read once for it", async () => {
  let unread = 1, at = Math.floor(Date.now() / 1000), said: object[] = [];
  const line = (n: number, message_content: string, own: boolean, before = 0) => ({ ...row(n, message_content, own), create_time: at - before });
  const seen: string[][] = [];
  const api = new WechatApi("wechat-use", async (args) => { seen.push([...args]); return { code: 0, stderr: "", stdout: JSON.stringify({ rows: args[0] === "sessions" ? [{ username: LIN, display_name: "小林", last_timestamp: at, last_msg_type: 1, unread_count: unread, summary: "周六来吃饭吗" }, { username: "wxid_ads01", display_name: "资讯", last_timestamp: at, last_msg_type: 49, unread_count: 3, summary: "头条" }] : said }) }; },
    (chat) => ({ expected_account: ME, resolved_wxid: chat }), 1), d = new WechatDesk(api, tempDir("oncall-wechat-"));
  desk.others.splice(0, Infinity, d);
  desk.api.glance = async () => {};
  const start = Date.now(), view = () => waitingView([d], Date.now(), () => [], new Set()).map((x) => [x.name, x.text]);
  const look = async (after: number) => { setSystemTime(start + after); wantWaiting(desk, Date.now()); await lookForWaiting(desk); };
  try {
    d.ready();
    await look(0);
    expect(view()).toEqual([["小林", "周六来吃饭吗"]]);
    await look(4 * 60_000);
    expect(seen).toHaveLength(1);
    // They went on in WeChat itself, so it is no longer unread.
    unread = 0; at += 120; said = [line(2, "来", true)];
    await look(6 * 60_000);
    expect([seen.map((c) => c[0]), view()]).toEqual([["sessions", "sessions", "history"], []]);
    await look(12 * 60_000);
    expect(seen).toHaveLength(4); // nothing new there
    // Read, and not answered.
    at += 600; said = [line(3, "带点什么？", false), ...said];
    await look(18 * 60_000);
    expect([seen.length, view()]).toEqual([6, [["小林", "带点什么？"]]]);
    // Under cover all, a chat that is shut is listed as well.
    d.set("plan", { ...d.plan(), allSince: start, excluded: [LIN] });
    at += 600; said = [line(5, "几点到？", false), line(4, "水果", true), ...said];
    await look(24 * 60_000);
    expect(view()).toEqual([["小林", "几点到？"]]);
  } finally { setSystemTime(); d.db.close(); }
});

test("WeChat hourly limits are per group, including agreed sends, and failed sends release their slot", async () => {
  const { come } = await group();
  await come({ ...row(341, "@我 在吗"), is_mentioned: true });
  const { groupLimit, changeLimit } = await import("../src/platforms/lark/wechat-limit.ts");
  expect(groupLimit(wechat, GROUP)).toBe(10);
  expect(() => changeLimit(wechat, GROUP, "50", () => "session")).toThrow("Only the user");
  wechat.set("send-limit:" + GROUP, 1);
  expect(groupLimit(wechat, "234@chatroom")).toBe(10);
  sendResult = { code: 2, stdout: '{"ok":false,"status":"send_failed","reason":"wechat_in_foreground","sent":false,"retryable":false}' };
  await expect(say(wechat, GROUP, "在的")).rejects.toThrow("Switch");
  expect(wechat.get("sends:" + GROUP)).toBeUndefined();
  sendResult = { code: 0, stdout: '{"sent":true}' };
  await say(wechat, GROUP, "在的");
  await expect(say(wechat, GROUP, "怎么了", true)).rejects.toThrow("Try again at");
});

test("a pending WeChat send holds the last slot and old timestamps expire", async () => {
  const { withGroupLimit } = await import("../src/platforms/lark/wechat-limit.ts");
  wechat.set("send-limit:" + GROUP, 1);
  wechat.set("sends:" + GROUP, [Date.now() - 3600000]);
  let finish!: () => void;
  const first = withGroupLimit(wechat, GROUP, () => new Promise<void>(resolve => { finish = resolve; }));
  await expect(withGroupLimit(wechat, GROUP, async () => {})).rejects.toThrow("pending");
  finish();
  await first;
  expect(wechat.get("sends:" + GROUP)).toHaveLength(1);
});

test("WeChat group quota charges uncertain sends and refunds only definite refusals", async () => {
  const { come } = await group();
  await come({ ...row(342, "@我 在吗"), is_mentioned: true });
  const send = () => say(wechat, GROUP, "在的", true);
  const count = () => wechat.get<number[]>("sends:" + GROUP)?.length ?? 0;
  resolved = LIN;
  await expect(send()).rejects.toThrow("changed");
  resolved = undefined;
  for (const stdout of [
    '{"error":{"code":"invalid_arguments"}}',
    '{"error":{"code":"wechat_in_foreground"}}',
    '{"status":"send_failed","reason":"invalid_send_request","sent":false}',
    '{"submitted":false,"submission_state":"not_submitted"}',
  ]) {
    sendResult = { code: 2, stdout };
    await expect(send()).rejects.toThrow("Not sent");
  }
  expect(count()).toBe(0);
  const uncertain = [
    { code: null, stdout: "" }, // timeout or signal
    { code: 1, stdout: '{"submitted":false}' },
    { code: 137, stdout: "" },
    { code: 2, stdout: "bad JSON wechat_in_foreground" },
    { code: 3, stdout: '{"submission_state":"unknown","reason":"wechat_in_foreground"}' },
    { code: 2, stdout: '{"request_id":"other","reason":"wechat_in_foreground"}' },
  ];
  for (const result of uncertain) {
    const before = count();
    sendResult = result;
    await expect(send()).rejects.toThrow("Unconfirmed send");
    expect(count()).toBe(before + 1);
  }
  sendResult = { code: 3, stdout: '{"submitted":true}' };
  await send();
  expect(count()).toBe(uncertain.length + 1);
});

test("an interrupted WeChat sender holds quota until its original hour expires", async () => {
  const { withGroupLimit } = await import("../src/platforms/lark/wechat-limit.ts");
  wechat.set("send-limit:" + GROUP, 1);
  const at = Date.now();
  wechat.set("sending-group:" + GROUP, { interrupted: at });
  const attempt = () => withGroupLimit(wechat, GROUP, async () => { throw Error("timeout"); });
  await expect(attempt()).rejects.toThrow("Try again at");
  try {
    setSystemTime(at + 3600000);
    await expect(attempt()).rejects.toThrow("timeout");
    expect(wechat.get("sending-group:" + GROUP)).toEqual({});
    expect(wechat.get("sends:" + GROUP)).toHaveLength(1);
  } finally { setSystemTime(); }
});
