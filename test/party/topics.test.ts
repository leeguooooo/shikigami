// Topics (threads): replies in one wake the session that follows the group, are shown by party read, and are answered in the topic.
import { expect, test } from "bun:test";
import type { LarkMessage, LarkRun } from "../../src/platforms/lark/chat.ts";
import { partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { joinParty, pollParty, type JoinInput } from "../../src/platforms/lark/party/party.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();
const ME = "ou_me", KARL = "ou_karl", CHAT = "oc_group00001", T0 = 1_800_000_000_000;
const two = (n: number) => String(n).padStart(2, "0"), local = (t: number) => { const d = new Date(t); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };

function group(over: Partial<JoinInput> = {}) {
  const env = { OCS_HOME: tempDir("topics-") }, roots: (LarkMessage & { thread_replies?: LarkMessage[] })[] = [], woken: string[] = [], codes: number[] = [];
  let clock = T0, n = 0, window = 50, threadCalls = 0;
  const run: LarkRun = async (args) => {
    const ok = (messages: LarkMessage[]) => ({ code: 0, stdout: JSON.stringify({ ok: true, data: { messages } }), stderr: "" });
    if (args[1] === "+chat-messages-list") return ok(args.includes("desc") ? [...roots].reverse().slice(0, window) : roots);
    if (args[1] === "+threads-messages-list") { threadCalls++; return ok([...(roots.find((r) => r.thread_id === args[3])?.thread_replies ?? [])].reverse()); }
    return ok([]);
  };
  joinParty({ chat: CHAT, owner: "claude-aaaa0001", cursor: 0, tenant: null, keep: true, mentionOnly: true, ...over }, env, T0);
  const make = (from: string, content: string, more: object): LarkMessage => ({ message_id: "om_m" + String(++n).padStart(6, "0"), chat_id: CHAT, msg_type: "text", content, create_time: local(clock), sender: { id: from, name: from.slice(3), sender_type: "user" }, ...more }) as unknown as LarkMessage;
  const post = (from: string, content: string, more: object = {}) => { const m = make(from, content, { message_position: String(roots.length + 1), ...more }); roots.push(m); return m as (typeof roots)[number]; };
  const reply = (root: (typeof roots)[number], from: string, content: string, more: object = {}) => {
    root.thread_id ??= "omt_" + root.message_id!.slice(3); root.thread_replies ??= [];
    const m = make(from, content, { thread_id: root.thread_id, thread_message_position: String(root.thread_replies.length + 1), ...more });
    root.thread_replies.push(m); return m;
  };
  const poll = async (ms = 31_000) => { clock += ms; await pollParty({ env, run, now: () => clock, log: () => {}, text: partyNoteText("zh"), selfUser: ME, deliver: async (_o, note) => { woken.push(note); return codes.shift() ?? 0; } }); };
  return { env, woken, codes, post, reply, poll, calls: () => threadCalls, scroll: (w: number) => { window = w; } };
}

test("replies in a topic that concerns the user wake once, with the topic named; old ones and other people's topics do not", async () => {
  const g = group();
  const mine = g.post(ME, "周五上线行吗"), other = g.post(KARL, "午饭吃啥"), asked = g.post(KARL, "@me 截图放话题里", { mentions: [{ id: ME, name: "me" }] });
  g.reply(mine, KARL, "这条在加入之前");
  await g.poll();
  expect(g.woken).toHaveLength(1); // the @-mention itself
  g.post(ME, "好");
  g.reply(other, KARL, "面");
  await g.poll();
  expect(g.woken).toHaveLength(1);
  g.reply(mine, KARL, "可以，周五下午");
  g.reply(asked, KARL, "[Image: img_1]");
  await g.poll();
  expect(g.woken).toHaveLength(2);
  expect(g.woken[1]).toContain("（话题「周五上线行吗」里）可以，周五下午");
  expect(g.woken[1]).toContain("[Image: img_1]");
  expect(g.woken[1]).not.toContain("加入之前");
  await g.poll();
  expect(g.woken).toHaveLength(2);
});

test("an answer in the topic under a message is an answer to it: no reminder", async () => {
  const g = group(), asked = g.post(KARL, "@me 看下", { mentions: [{ id: ME, name: "me" }] });
  await g.poll();
  g.reply(asked, ME, "在看");
  await g.poll();
  await g.poll();
  expect(g.woken).toHaveLength(1);
  g.post(KARL, "@me 这个呢", { mentions: [{ id: ME, name: "me" }] });
  for (let i = 0; i < 4; i++) await g.poll();
  expect(g.woken).toHaveLength(3); // the wake and one reminder
  expect(g.woken[2]).toContain("还没人应声");
});

test("a topic concerns the user once they wrote in it or are named in it; what they answered already does not wake", async () => {
  const g = group();
  const root = g.post(KARL, "接口报错");
  await g.poll();
  g.reply(root, KARL, "@me 看下", { mentions: [{ id: ME, name: "me" }] });
  await g.poll();
  expect(g.woken).toHaveLength(1);
  g.reply(root, KARL, "补一句");
  g.reply(root, ME, "看到了");
  await g.poll();
  expect(g.woken).toHaveLength(1);
  g.reply(root, KARL, "好了吗");
  await g.poll();
  expect(g.woken).toHaveLength(2);
  expect(g.woken[1]).toContain("好了吗");
});

test("--all takes every topic; a topic under an older message is still read; a failed wake is tried again", async () => {
  const g = group({ all: true, mentionOnly: undefined });
  const root = g.post(KARL, "旧消息");
  g.reply(root, KARL, "一");
  await g.poll();
  const seen = g.woken.length;
  for (let i = 0; i < 5; i++) g.post(ME, "x" + i);
  g.scroll(3);
  g.codes.push(1);
  g.reply(root, KARL, "二");
  await g.poll();
  await g.poll();
  expect(g.woken).toHaveLength(seen + 2);
  expect(g.woken.at(-1)).toContain("二");
  await g.poll();
  expect(g.woken).toHaveLength(seen + 2);
  const calls = g.calls();
  await g.poll(1000); // not again within half a minute
  expect(g.calls()).toBe(calls);
});
