// Messages that ask others for something need a reason; those to a superior, or in a chat the user wants to check, need the user's yes.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OncallApi } from "../../src/platforms/lark/oncall-api.ts";
import { decide, hold, openAsks, type Ask } from "../../src/platforms/lark/oncall-ask.ts";
import { setReview, setRule, setTag, type Fact } from "../../src/platforms/lark/know.ts";
import { perform, type Act } from "../../src/platforms/lark/oncall-controls.ts";
import { screen } from "../../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../../src/platforms/lark/oncall.ts";
import { isSuperior, requestHits } from "../../src/platforms/lark/request.ts";
import { partyCommand } from "../../src/platforms/lark/party/cli.ts";
import { joinParty } from "../../src/platforms/lark/party/party.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();

const ME = "ou_me", BOSS = "ou_boss00001", KARL = "ou_karl00001", CHAT = "oc_group00001", OWNER = "claude-aaaa0001";

test("asking for something or giving work is recognised; facts, questions about facts and thanks are not", () => {
  for (const s of ["像素 ID 定了发我下", "有了给我一份", "麻烦提供一下测试账号", "帮我看下日志", "你那边确认下", "@karl 改一下按钮", "发给我们一份", "辛苦补下文案", "Could you send the ID?", "please share the file", "ping me when it is ready"]) expect([s, requestHits(s).length > 0]).toEqual([s, true]);
  for (const s of ["已经发你了", "你发我的那个包能打开", "他昨天给我发过", "麻烦了", "辛苦了", "谢谢帮忙", "哪个接口报错？", "登录修好了", "我看下", "不用给我发", "是缓存没刷新", "the file is in the group", "it sends us a webhook", "你看的是旧版本"]) expect([s, requestHits(s)]).toEqual([s, []]);
  expect(isSuperior("公司老板，定预算")).toBeTrue();
  expect(isSuperior("负责登录服务")).toBeFalse();
});

const before = process.env.OCS_HOME;
let desk: Desk, env: NodeJS.ProcessEnv, dir: string;
beforeEach(() => {
  dir = tempDir("request-");
  process.env.OCS_HOME = join(dir, "home");
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.get = async () => ({ message_id: "om_ask1" });
  desk = new Desk(api, join(dir, "shikigami", "oncall"));
  desk.exec = async () => "";
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  const cli = join(dir, "lark-cli"), slop = join(dir, "slop"), ok = (data: object) => JSON.stringify({ ok: true, data });
  for (const [id, who] of [["om_fromboss", BOSS], ["om_fromkarl", KARL]]) writeFileSync(join(dir, id!), ok({ messages: [{ message_id: id, chat_id: CHAT, sender: { id: who, sender_type: "user" }, content: "x", msg_type: "text" }] }));
  writeFileSync(join(dir, "om_intopic1"), ok({ messages: [{ message_id: "om_intopic1", chat_id: CHAT, thread_id: "omt_1", sender: { id: KARL, sender_type: "user" }, content: "x", msg_type: "text" }] }));
  writeFileSync(cli, ["#!/bin/sh", "echo \"$*\" >> '" + dir + "/args'", "echo \"$2\" >> '" + dir + "/calls'", 'case "$2" in', "  +messages-mget) cat '" + dir + "'/\"$6\" ;;", "  +chat-messages-list) echo '" + ok({ messages: [] }) + "' ;;",
    "  chat.members) echo '" + ok({ items: [{ member_id: ME, name: "leo" }, { member_id: BOSS, name: "chen" }, { member_id: KARL, name: "karl" }] }) + "' ;;",
    "  +messages-send|+messages-reply) echo '" + ok({ message_id: "om_sent0001" }) + "' ;;", "  *) echo '" + ok({}) + "' ;;", "esac"].join("\n") + "\n");
  writeFileSync(slop, "#!/bin/sh\ncat >/dev/null\necho '{\"meta\":{\"mode\":\"chat\"},\"items\":[{\"id\":\"IM3\",\"level\":\"B\",\"name\":\"n\",\"advice\":\"a\",\"flagged\":false}]}'\n");
  for (const f of [cli, slop]) chmodSync(f, 0o755);
  env = { HOME: dir, SHIKIGAMI_HOME: join(dir, "shikigami"), OCS_HOME: join(dir, "home"), OCS_LARK_CLI: cli, OCS_STOP_SLOP: slop, PATH: "/usr/bin:/bin" };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: null, keep: true, title: "投放群" }, env);
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const sent = () => { try { return readFileSync(join(dir, "calls"), "utf8").split("\n").filter((x) => /^\+messages-(?:send|reply)$/.test(x)).length; } catch { return 0; } };
const send = async (text: string, flags: Record<string, string | true> = {}) => {
  const out: string[] = [], [l, e] = [console.log, console.error];
  console.log = console.error = (...a: unknown[]) => { out.push(a.join(" ")); };
  process.exitCode = 0;
  try {
    await partyCommand(["send", CHAT, text], { positional: [], flags: new Map(Object.entries(flags)) }, "zh", env, { resolveOwner: () => OWNER, selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null,
      hold: async (m) => { const got = await hold(desk, OWNER, m); return got === "go" ? { go: true } : { go: false, id: got.id }; } });
  } finally { console.log = l; console.error = e; }
  const code = process.exitCode; process.exitCode = 0;
  return { code, out: out.join("\n") };
};
const isBoss = () => desk.set("fact:b", { id: "b", who: BOSS, name: "chen", kind: "role", text: "老板，定预算", state: "yes", first: 1, last: Date.now(), seen: 1 } satisfies Fact);

test("a request goes out only with a reason; a fact goes out as before", async () => {
  const r = await send("像素 ID 定了发我下");
  expect(r.code).toBe(4);
  expect(r.out).toContain("定了发我");
  expect((await send("像素 ID 定了发我下", { need: "要" })).code).toBe(4);
  expect(sent()).toBe(0);
  expect((await send("@karl 像素 ID 你那边查一下？", { need: "配置和文档都查过，ID 只在他的广告后台" })).code).toBe(0);
  expect((await send("登录修好了")).code).toBe(0);
  expect(sent()).toBe(2);
});

test("a request to a superior waits for the user, by mention and by reply; the yes covers that text once", async () => {
  isBoss();
  const need = { need: "只有广告后台有，投放同事不在群里" };
  for (const flags of [{ ...need, "reply-to": "om_fromboss" }]) {
    const r = await send("像素 ID 方便给我一份吗", flags);
    expect(r.code).toBe(4);
    expect(r.out).toContain("上级");
  }
  expect((await send("@chen 帮我看下像素 ID", need)).code).toBe(4);
  expect(sent()).toBe(0);
  expect((await send("像素 ID 方便给我一份吗", { ...need, "reply-to": "om_fromkarl" })).code).toBe(0); // a colleague
  expect(sent()).toBe(1);
  const open = openAsks(desk);
  expect(open).toHaveLength(2);
  expect(open[0]!.text).toContain("要发到「投放群」：");
  decide(desk, open[1]!.id, "yes", "tab");
  expect((await send("@chen 帮我看下像素 ID 和密钥", need)).code).toBe(4); // other words: asked again
  expect((await send("@chen 帮我看下像素 ID", need)).code).toBe(0);
  expect((await send("@chen 帮我看下像素 ID", need)).code).toBe(4); // used up
  expect((await send("预算表更新了", { "reply-to": "om_fromboss" })).code).toBe(0); // no request: goes out
});

test("a tag with “show me everything first” holds what goes to that person, not the rest of the group", async () => {
  setTag(desk, KARL, "karl", "客户", true);
  expect((await send("@karl 登录修好了")).code).toBe(0);
  setRule(desk, "客户", "all");
  const r = await send("@karl 可以再试一次");
  expect(r.code).toBe(4);
  expect(r.out).toContain("发给这个人的消息");
  expect((await send("已经上测试环境了", { "reply-to": "om_fromkarl" })).code).toBe(4);
  expect((await send("预算表更新了", { "reply-to": "om_fromboss" })).code).toBe(0);
  expect(sent()).toBe(2);
  // The automatic answers of on-call look at the same tags.
  const careful = (reply: string, from: string) => (desk as unknown as { careful(p: object, t: object, fresh: object[], reply: string): boolean }).careful(desk.plan(), { scope: "group", chat: CHAT }, [{ sender: { id: from } }], reply);
  expect([careful("修好了", KARL), careful("修好了", BOSS)]).toEqual([true, false]);
  setTag(desk, BOSS, "chen", "老板", true);
  expect([careful("修好了", BOSS), careful("像素 ID 定了发我下", BOSS)]).toEqual([false, true]);
});

test("a message from a topic is answered in that topic; --topic opens one", async () => {
  await send("登录修好了", { "reply-to": "om_intopic1" });
  await send("缓存也清了", { "reply-to": "om_fromkarl" });
  await send("日志放这里", { "reply-to": "om_fromkarl", topic: true });
  await expect(send("没有对象", { topic: true })).rejects.toThrow();
  expect(readFileSync(join(dir, "args"), "utf8").split("\n").filter((x) => x.includes("+messages-reply")).map((x) => x.includes("--reply-in-thread"))).toEqual([true, false, true]);
});

test("“show me first” holds every message of that chat, and is switched on the row", async () => {
  const view = () => screen(desk.status(), "zh", { icon: () => "🟢", pane: () => undefined, names: new Map() });
  const act = (on: boolean) => view().buttons.flatMap((b) => (b.target.kind === "act" && b.target.act.do === "review" ? [b.target.act] : [])).find((a) => (a as Extract<Act, { do: "review" }>).on === on)!;
  expect(view().text).toContain("[先给我看]");
  await perform(desk, act(true), undefined);
  expect(view().text).toContain("[直接发]");
  const r = await send("登录修好了");
  expect(r.code).toBe(4);
  expect(r.out).toContain("用户要先看");
  expect(sent()).toBe(0);
  const a = openAsks(desk)[0]! as Ask;
  decide(desk, a.id, "no", "tab");
  expect((await send("登录修好了")).code).toBe(4);
  await perform(desk, act(false), undefined);
  expect((await send("登录修好了")).code).toBe(0);
  setReview(desk, "oc_else", true);
  expect((await send("可以了")).code).toBe(0);
});
