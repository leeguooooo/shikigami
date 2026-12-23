import { afterEach, beforeEach, expect, test } from "bun:test";
import { bar, openLink } from "../src/platforms/lark/oncall-bar.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { perform, type Paused } from "../src/platforms/lark/oncall-controls.ts";
import { classify } from "../src/platforms/lark/oncall-policy.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { handoverPrompt, openHandovers, say } from "../src/platforms/lark/oncall-session.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { WechatApi, WechatDesk } from "../src/platforms/oncall-wechat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "wxid_me0001", LIN = "wxid_lin001", GROUP = "123456@chatroom";
const before = process.env.OCS_HOME;
let calls: string[][], history: object[], account: string, resolved: string | undefined, sendResult: { code: number; stdout: string };
let desk: Desk, wechat: WechatDesk;
const row = (id: number, text: string, own = false, kind = "text") => ({ server_id: id, server_id_str: String(id), create_time: Math.floor(Date.now() / 1000), display_text: text, message_kind: kind, sender_wxid: own ? ME : LIN, sender_is_self: own });
const lines = (view: { text: string }) => view.text.split("\n");

beforeEach(() => {
  process.env.OCS_HOME = tempDir("oncall-wechat-ocs-");
  calls = []; history = []; account = ME; resolved = undefined; sendResult = { code: 0, stdout: '{"ok":true,"sent":true}' };
  const run = async (args: readonly string[]) => {
    calls.push([...args]);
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
  wechat = new WechatDesk(new WechatApi("wechat-use", run, (chat) => ({ expected_account: account, resolved_wxid: resolved ?? chat })), tempDir("oncall-wechat-"));
  desk.others.push(wechat);
});
afterEach(() => { desk.db.close(); wechat.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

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
  const show = () => screen(desk.status(), "zh", links(desk), [{ s: wechat.status(), links: links(wechat) }]);
  const view = show(), at = lines(view).indexOf("━━ 微信 ━━");
  expect(lines(view).indexOf("━━ 飞书 ━━")).toBeLessThan(at);
  expect(lines(view)[at + 2]).toBe("[开全局接管]  [全部暂停]  [接管私聊]  [接管群]");
  expect(view.text).toContain("🟢 小张  [会话]  [飞书]  [暂停]  [关闭]");
  expect(view.text).toContain("🟢 小林  [会话]  [暂停]  [关闭]");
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
