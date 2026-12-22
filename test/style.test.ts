import { expect, test } from "bun:test";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { larkCliRunner } from "../src/platforms/lark/chat.ts";
import { readSent, sendingText } from "../src/platforms/lark/sent-log.ts";
import { readConversation, readsAsAi, styleCommand, type Author } from "../src/platforms/lark/style.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp.ts";
autoCleanupTempDirs();

const ME = "ou_me", KARL = "ou_karl";
const T0 = Date.parse("2026-12-01T10:00:00Z");
const say = (id: string, from: string, minute: number, content: string, extra = {}) =>
  ({ message_id: "om_" + id, sender: { id: from, name: from === ME ? "Leo Me" : "Karl K" }, msg_type: "text", content, time: T0 + minute * 60_000, message_position: minute, ...extra });
const read = (messages: ReturnType<typeof say>[], authors: Record<string, Author> = {}) =>
  readConversation(messages, { self: ME, scene: "group", since: null, clean: (t) => t, author: (m) => authors[String(m.message_id).slice(3)] ?? "typed" });

test("a typed turn is paired with what it answers; an agent's never is", () => {
  const r = read([say("a", KARL, 0, "包发了么"), say("b", ME, 1, "发了"), say("c", ME, 2, "群文件里"), say("d", KARL, 5, "测试呢"), say("e", ME, 6, "已完成测试"), say("f", KARL, 200, "早"), say("g", ME, 201, "嗯")], { e: "agent" });
  expect(r.samples.map((s) => [s.context, s.reply])).toEqual([[["包发了么"], ["发了", "群文件里"]], [["早"], ["嗯"]]]);
  expect(r.skipped.agent).toBe(1);
  expect(r.corrections).toEqual([]);
});

test("a quoted message is the context, bots are not, and opening a topic is no sample", () => {
  const r = read([say("a", KARL, 0, "第一个问题"), say("b", KARL, 1, "第二个问题"), say("x", "cli_bot", 2, "告警", { sender: { id: "cli_bot", sender_type: "app" } }), say("c", ME, 3, "可以", { reply_to: "om_a" }), say("d", ME, 300, "明天发版")]);
  expect(r.samples.map((s) => s.context)).toEqual([["第二个问题", "第一个问题"]]);
  expect(r.skipped.opened).toBe(1);
});

test("typing right after the agent is a correction; after someone else spoke it is an answer", () => {
  const r = read([say("a", KARL, 0, "上线了么"), say("b", ME, 1, "已经上线"), say("c", ME, 3, "不对 还没"), say("d", KARL, 60, "好"), say("e", ME, 61, "收到"), say("f", KARL, 62, "几点"), say("g", ME, 63, "三点")], { b: "agent", e: "agent" });
  expect(r.corrections.map((c) => [c.agent, c.typed])).toEqual([[["已经上线"], ["不对 还没"]]]);
  expect(r.samples.map((s) => s.reply)).toEqual([["三点"]]);
  expect(r.weeks.map((w) => w.corrected)).toEqual([1, 0]);
});

test("obvious AI shapes", () => {
  const env = { OCS_STOP_SLOP: "off" };
  for (const text of ["**结论**：没问题", "1. 先停服务\n2. 再迁移", "这个数字——远超预期", "字".repeat(121), "先确认打印机有没有通电。通电了就看网线，网线正常就看驱动版本，版本旧了要重装。只看指示灯判断不了问题。"]) expect(readsAsAi(text, env)).toBe(true);
  for (const text of ["行", "先别切 只测了预发布", "2 个都要", "左边那个是旧图， 我换一张， 然后重新导出"]) expect(readsAsAi(text, env)).toBe(false);
});

test("the runner records every send, and not what failed or was a dry run", async () => {
  const dir = tempDir("shikigami-style-");
  const bin = join(dir, "lark-cli");
  writeFileSync(bin, '#!/bin/sh\ncase "$*" in *refused*) echo \'{"ok":false}\';; *lost*) exit 1;; *) echo \'{"ok":true,"data":{"message_id":"om_sent1"}}\';; esac\n');
  chmodSync(bin, 0o755);
  const env = { OCS_HOME: join(dir, "ocs"), PATH: process.env.PATH };
  const run = larkCliRunner(bin, env);
  const send = (text: string, ...more: string[]) => run(["im", "+messages-send", "--as", "user", "--chat-id", "oc_x", "--text", text, ...more]);
  expect(readSent(env).since).toBeNull();
  await send("hello"); await send("refused"); await send("lost"); await send("rehearsal", "--dry-run");
  await run(["im", "+chat-messages-list", "--chat-id", "oc_x"]);
  const log = readSent(env), now = Date.now();
  expect(log.has("om_sent1", "", null)).toBe(true);
  expect(log.has("om_x", "lost", now)).toBe(true);
  expect(log.has("om_x", "lost", now - 3_600_000)).toBe(false);
  expect(log.has("om_x", "refused", now)).toBe(false);
  expect(log.has("om_x", "rehearsal", now)).toBe(false);
  expect(readFileSync(join(env.OCS_HOME, "lark", "agent-sent.jsonl"), "utf8")).not.toContain("hello");
  expect(sendingText(["im", "+messages-reply", "--content", '{"text":"hi"}'])).toBe("hi");
});

test("direct chats are searched page by page, and one that cannot be read is reported", async () => {
  const env = { OCS_HOME: tempDir("shikigami-style-"), OCS_STOP_SLOP: "off" };
  const tokens: string[] = [];
  const run = async (args: readonly string[]) => {
    const reply = (json: unknown) => ({ code: 0, stdout: JSON.stringify(json), stderr: "" });
    if (args[1] === "+messages-search") {
      const token = args.includes("--page-token") ? args[args.indexOf("--page-token") + 1]! : "";
      tokens.push(token);
      return reply({ ok: true, data: token ? { messages: [{ chat_id: "oc_two" }], has_more: false } : { messages: [{ chat_id: "oc_one" }], has_more: true, page_token: "p2" } });
    }
    if (args.includes("oc_two")) return reply({ ok: false, error: { type: "timeout" } });
    return reply({ ok: true, data: { messages: [say("a", KARL, 0, "吃了么"), say("b", ME, 1, "没")], has_more: false } });
  };
  const out = await styleCommand(["samples"], new Map([["direct", true as const]]), "en", env, run, ME, new Set(), T0 + 86_400_000);
  expect(tokens).toEqual(["", "p2"]);
  expect(out).toMatchObject({ chats: { direct: 2 }, samples: [{ scene: "direct", reply: ["没"] }], incomplete: ["a direct chat could not be read"] });
});

test("samples: only the named chats, names and ids removed, agent and template messages left out", async () => {
  const dir = tempDir("shikigami-style-");
  const env = { OCS_HOME: dir, OCS_STOP_SLOP: "off" };
  const calls: string[] = [];
  const template = [10, 20, 30].flatMap((n) => [say("q" + n, KARL, n, "日报"), say("t" + n, ME, n + 1, "今天的日报已经发了")]);
  const messages = [say("a", KARL, 0, "@Leo 看下 om_abc123def456"), say("b", ME, 1, "Karl K 说的那个 好了"), ...template];
  const run = async (args: readonly string[]) => {
    calls.push(args[1] + " " + (args[args.indexOf("--chat-id") + 1] ?? ""));
    const data = args[1] === "chats" ? { chat_mode: "group" } : { messages, has_more: false };
    return { code: 0, stdout: JSON.stringify({ ok: true, data }), stderr: "" };
  };
  const out = await styleCommand(["samples", "oc_one"], new Map([["days", "30"]]), "en", env, run, ME, new Set(), T0 + 86_400_000) as { samples: unknown[]; skipped: { template: number } };
  expect(out.samples).toMatchObject([{ context: ["@[name] 看下 [id]"], reply: ["[name] 说的那个 好了"], basis: "filtered" }]);
  expect(out.skipped.template).toBe(3);
  expect(calls.filter((c) => c.startsWith("+chat-messages-list"))).toEqual(["+chat-messages-list oc_one"]);
  expect(calls.some((c) => c.startsWith("+messages-search"))).toBe(false);
  await expect(styleCommand(["samples"], new Map(), "en", env, run, ME, new Set())).rejects.toThrow("usage");
});
