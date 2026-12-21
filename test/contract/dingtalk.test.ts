// DingTalk through the contracts. The dws answers below follow the dws message contract (im.message-list.v1)
// and the todo command docs (dws 1.0.73 schema), NOT recordings from a real account: field names of todo
// output are undocumented, which is why src/platforms/dingtalk/normalize.ts accepts several spellings.
import { expect, test } from "bun:test";
import { runTaskContract } from "./task-contract";
import { runChatContract } from "./chat-contract";
import { DingTalkTasks } from "../../src/platforms/dingtalk/tasks.ts";
import { DINGTALK_CHAT } from "../../src/platforms/dingtalk/chat.ts";
import { toMs } from "../../src/platforms/dingtalk/normalize.ts";
import { parseDws } from "../../src/platforms/dingtalk/dws.ts";
import type { CliResult, CliRun } from "../../src/platforms/types.ts";
import { autoCleanupTempDirs } from "../tmp";

autoCleanupTempDirs();
const OWNER = "0123456789";
const CHAT = "cidAbCdEf0123456789==";
const ok = (data: unknown): CliResult => ({ code: 0, stdout: JSON.stringify(data), stderr: "" });
const expired: CliResult = { code: 2, stdout: JSON.stringify({ category: "auth", reason: "token_expired", hint: "run dws auth login" }), stderr: "" };
const message = (id: string, time: string, extra: Record<string, unknown> = {}) => ({
  messageId: id, conversationId: CHAT, senderId: "9876543210", sender: "Alice", senderType: "user", messageType: "text", text: "hi " + id, createTime: time, ...extra,
});
const chatList = {
  contractVersion: "im.message-list.v1", complete: true, hasMore: false,
  messages: [
    message("msgSent0001", "2026-12-01 10:00:00", { senderId: OWNER, text: "question?" }),
    message("msgReply0001", "2026-12-01 10:00:02", { text: "answer", quotedMessage: { messageId: "msgSent0001", text: "question?" } }),
  ],
};

function fakeDws(writes: string[][], state: { out: boolean }) {
  return (args: readonly string[]): CliResult => {
    if (state.out) return expired;
    const a = args.filter((x) => x !== "--format" && x !== "json");
    const key = a.slice(0, 3).join(" ");
    if (key === "contact user get-self") return ok({ result: { userId: OWNER, name: "Me" } });
    if (key === "todo +get-my-tasks --all") return ok({ todos: [{ taskId: "todo001", subject: "[式神] repo", executorIds: [OWNER], creatorId: OWNER, done: false }], count: 1 });
    if (key === "todo +get --task-id") {
      if (a[3] === "gone001") return { code: 1, stdout: JSON.stringify({ category: "api", reason: "TASK_NOT_FOUND", message: "待办不存在" }), stderr: "" };
      return ok({ taskId: a[3], subject: "[式神] repo", description: "d", executorIds: [OWNER], creatorId: OWNER, done: false });
    }
    if (key === "todo +list-comment --task-id") return ok({ comments: [
      { commentId: "c2", content: "second", creatorId: "9876543210", createdTime: 1764554401000 },
      { commentId: "c1", content: "first", creatorId: OWNER, createdTime: 1764554400000 },
    ], count: 2 });
    if (key === "chat +chat-messages --group") return ok(chatList);
    if (key === "chat +messages-mget --msg-ids") return ok({ messages: chatList.messages.filter((m) => String(a[3]).split(",").includes(m.messageId)) });
    if (key === "chat conversation-info --conversation-id") return ok({ conversationType: "2", title: "team" });
    if (key === "chat +thread-replies --group") return ok({ messages: [] });
    writes.push([...args]);
    if (key === "todo task create") return ok({ result: { taskId: "todo002" } });
    return ok({ success: true });
  };
}

runTaskContract("dingtalk", () => {
  const writes: string[][] = [];
  const api = new DingTalkTasks({ owner: OWNER, rules: [], lark: "/bin/sh", platform: "dingtalk" }, {});
  api.run = fakeDws(writes, { out: false });
  return { api, ids: { task: "todo001", gone: "gone001", chat: CHAT, user: "9876543210" }, writes: () => writes, createWithoutKey: true };
});

runChatContract("dingtalk", () => {
  const state = { out: false };
  const dws = fakeDws([], state);
  const run: CliRun = async (args) => dws(args);
  return { platform: DINGTALK_CHAT, run, sent: { id: "msgSent0001", chat: CHAT, position: toMs("2026-12-01 10:00:00")! - 5000, at: toMs("2026-12-01 10:00:00")! },
    reply: "msgReply0001", self: OWNER, logout: () => { state.out = true; } };
});

test("dingtalk · create reuses an open todo with the same title (dws has no idempotency key) and files the description as a comment", () => {
  const writes: string[][] = [];
  const api = new DingTalkTasks({ owner: OWNER, rules: [], lark: "/bin/sh", platform: "dingtalk" }, {});
  api.run = fakeDws(writes, { out: false });
  expect(api.createTask({ summary: "[式神] repo", description: "d", assignee: OWNER, key: "k1" }).guid).toBe("todo001");
  expect(writes).toEqual([]);
  expect(api.createTask({ summary: "[式神] new", description: "details", assignee: OWNER, key: "k2" }).guid).toBe("todo002");
  expect(writes.map((w) => w.slice(0, 3).join(" "))).toEqual(["todo task create", "todo comment add"]);
});

test("dingtalk · a permission error is not a deleted task", () => {
  const api = new DingTalkTasks({ owner: OWNER, rules: [], lark: "/bin/sh", platform: "dingtalk" }, {});
  api.run = () => ({ code: 1, stdout: JSON.stringify({ category: "api", reason: "NO_PERMISSION", message: "无权限访问该待办" }), stderr: "" });
  let error: unknown;
  try { api.getTask("todo001"); } catch (e) { error = e; }
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message).not.toContain("Task unavailable");
});

test("dingtalk · the digest of a mapped todo is pinned (a mapping change would void pending /start and /approve codes)", async () => {
  const { snapshot } = await import("../../src/policy.ts");
  const { toTask } = await import("../../src/platforms/dingtalk/normalize.ts");
  const task = toTask({ taskId: "todo001", subject: "[Shikigami] repo", description: "d", executorIds: [OWNER], creatorId: OWNER, done: false, modifiedTime: 1764554400000 })!;
  expect(snapshot(task)).toBe(snapshot(toTask({ taskId: "todo001", subject: "[Shikigami] repo", description: "d", executorIds: [OWNER], creatorId: OWNER, done: false, modifiedTime: 1764554400000 })!));
  expect(snapshot(task)).toMatchSnapshot();
});

test("dingtalk · times: naive text is UTC+8, seconds become milliseconds", () => {
  expect(toMs("2026-12-01 10:00:00")).toBe(Date.parse("2026-12-01T02:00:00Z"));
  expect(toMs(1764554400)).toBe(1764554400000);
  expect(toMs("1764554400000")).toBe(1764554400000);
  expect(toMs("2026-12-01T10:00:00+08:00")).toBe(Date.parse("2026-12-01T02:00:00Z"));
});

test("dingtalk · exit 2 and 4 are auth errors; a wrapped payload is unwrapped", () => {
  const r = parseDws(expired);
  expect(r.ok === false && r.error.auth === true).toBeTrue();
  const pat = parseDws({ code: 4, stdout: "", stderr: JSON.stringify({ category: "pat", reason: "pat_required" }) });
  expect(pat.ok === false && pat.error.auth === true).toBeTrue();
  // Recorded from dws 1.0.73 with no login: exit 5, category internal; the message is what says "signed out".
  const signedOut = parseDws({ code: 5, stderr: "", stdout: JSON.stringify({ error: { category: "internal", code: 5,
    message: "[UNCLASSIFIED] resolve access token: load access token: reading secure data file: open /x/.data: no such file or directory" } }) });
  expect(signedOut.ok === false && signedOut.error.auth === true).toBeTrue();
  // Recorded: a send without --yes in a non-interactive shell is a validation error, not an auth one.
  const unconfirmed = parseDws({ code: 3, stderr: "", stdout: JSON.stringify({ error: { category: "validation", code: 3, reason: "confirmation_required",
    hint: "非交互环境（agent/CI）必须显式传入 --yes，不能依赖 stdin 提示", message: "dws chat +messages-send 需要用户确认" } }) });
  expect(unconfirmed.ok === false && unconfirmed.error.auth === false && unconfirmed.error.subtype === "confirmation_required").toBeTrue();
  const wrapped = parseDws(ok({ success: true, data: { messages: [] } }));
  expect(wrapped.ok && Array.isArray(wrapped.value.messages)).toBeTrue();
});
