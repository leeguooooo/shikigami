import { expect, test } from "bun:test";
import { classify, type Plan, type Target } from "../src/platforms/lark/oncall-policy.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const group: Target = { chat: "oc_group", scope: "group", name: "登录联调", since: 1 };
const person: Target = { chat: "oc_lin", scope: "person", peer: "ou_lin", name: "小林", since: 1 };
const msg = (id: string, msg_type: string, content = "x", who = "ou_lin") => ({ chat_id: "oc_x", message_id: id, msg_type, content, sender: { id: who, sender_type: "user" } }) as LarkMessage;
const kind = (messages: LarkMessage[], t = group) => classify(messages, "ou_me", t, []);

test("rich text is answered like text; a picture alone is not, and stops nothing", () => {
  expect(kind([msg("1", "post", "**登录**\n接口报错")])).toBe("draft");
  expect(kind([msg("1", "image")])).toBe("unread");
  expect(kind([msg("2", "image"), msg("1", "text", "这个怎么改")])).toBe("draft");
  expect(kind([msg("1", "sticker")])).toBe("skip");
  expect(kind([msg("1", "post", "谢谢")])).toBe("skip");
  expect(kind([msg("2", "image"), msg("1", "post", "我来", "ou_me")])).toBe("handoff");
  expect(kind([msg("1", "text", "hi", "ou_other")], person)).toBe("review");
});

function setup(t: Target) {
  const api = new OncallApi("ou_me");
  const desk = new Desk(api, tempDir("oncall-unread-"));
  const plan: Plan = { owner: "ou_me", epoch: "one", allSince: 0, targets: { [t.chat]: t }, excluded: [] };
  desk.set("plan", plan); desk.set("locale", "zh");
  let messages: LarkMessage[] = [];
  api.read = async () => ({ messages, has_more: false });
  api.identity = () => "ou_me";
  const sent: string[] = [];
  api.get = async (...args) => { sent.push(args[args.indexOf("--text") + 1]!); return {}; };
  return { desk, sent, scan: async (...m: LarkMessage[]) => { messages = m; await desk.scan(plan, t); return desk.rooms()[0]; } };
}

test("a chat goes on after a picture; the user hears of it once, and only in a direct chat", async () => {
  for (const t of [person, group]) {
    const s = setup(t);
    expect(await s.scan(msg("1", "image"))).toMatchObject({ status: "unread", why: "unread" });
    await s.desk.alerts();
    await s.scan(msg("1", "image"));
    await s.desk.alerts();
    expect(s.sent).toEqual(t === person ? ["图片或文件，等你看 · 小林"] : []);
    expect(s.desk.status().held).toEqual([]);
    expect(s.desk.status().events).toHaveLength(1);
    // The next message is looked at: here one that needs no answer.
    expect((await s.scan(msg("2", "text", "谢谢"), msg("1", "image")))?.status).toBe("skip");
    s.desk.db.close();
  }
});

test("a chat that waits for the user says why", async () => {
  const s = setup(person);
  await s.scan(msg("1", "text", "x".repeat(4100)));
  await s.desk.alerts();
  expect(s.sent[0]).toBe("自动回复已暂停，请核对最后一条消息 · 小林\n消息太长");
  expect(screen(s.desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map() }).text).toContain("待确认\n  小林 · 消息太长  [会话]");
  s.desk.db.close();
});
