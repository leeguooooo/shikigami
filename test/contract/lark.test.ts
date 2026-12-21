// Lark through the contracts. The CLI answers are shaped like lark-cli 1.x output (as in test/lark.test.ts).
import { runTaskContract } from "./task-contract";
import { runChatContract } from "./chat-contract";
import { User } from "../../src/platforms/lark/tasks.ts";
import { LARK_CHAT } from "../../src/platforms/lark/chat.ts";
import { TaskNotFound } from "../../src/platforms/types.ts";
import type { CliRun } from "../../src/platforms/types.ts";
import { autoCleanupTempDirs } from "../tmp";

autoCleanupTempDirs();
const OWNER = "ou_owner01";
const cfg = { owner: OWNER, rules: [], lark: "/bin/sh" };
const task = { guid: "task-guid-1", summary: "[式神] repo", description: "d", status: "todo", creator: { id: OWNER },
  members: [{ id: OWNER, role: "assignee", type: "user" }], url: "https://applink.larksuite.com/t" };
const comments = [
  { id: "7001", content: "first", created_at: "1764547200000", creator: { id: OWNER, type: "user" } },
  { id: "7002", content: "second", created_at: "1764547201000", creator: { id: "ou_other01", type: "user" } },
];
const messages = [
  { message_id: "om_m1", chat_id: "oc_team01", msg_type: "text", content: "hi", sender: { id: "ou_other01", sender_type: "user" } },
  { message_id: "om_m2", chat_id: "oc_team01", msg_type: "text", content: "re", reply_to: "om_m1", sender: { id: OWNER, sender_type: "user" } },
];

class Recorded extends User {
  writes: string[][] = [];
  override call(...a: string[]): any {
    if (a[0] === "task" && a[1] === "tasks" && a[2] === "list") return { items: [task], has_more: false };
    if (a[0] === "task" && a[1] === "tasks" && a[2] === "get") {
      if (a[4] === "gone-guid") throw new TaskNotFound("1470404");
      return { task };
    }
    if (a[0] === "api" && a[2] === "/open-apis/task/v2/comments") return { items: comments, has_more: false };
    if (a[1] === "+chat-messages-list") return { messages, has_more: false };
    if (a[1] === "+messages-mget") return { messages: messages.filter((m) => a.includes(m.message_id)) };
    this.writes.push(a);
    if (a[1] === "+create") return { guid: "new-guid" };
    return {};
  }
}

runTaskContract("lark", () => {
  const api = new Recorded(cfg);
  return { api, ids: { task: task.guid, gone: "gone-guid", chat: "oc_team01", user: "ou_other01" }, writes: () => api.writes };
});

const T0 = new Date(2026, 11, 1, 10, 0, 0).getTime();
const local = (t: number) => { const d = new Date(t); const p = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()); };

runChatContract("lark", () => {
  let out = false;
  const chat = [
    { message_id: "om_sent01", chat_id: "oc_team01", content: "question?", message_position: "10", create_time: local(T0), sender: { id: OWNER } },
    { message_id: "om_reply01", chat_id: "oc_team01", content: "answer", message_position: "11", create_time: local(T0 + 2000), reply_to: "om_sent01", sender: { id: "ou_other01", name: "Other" } },
  ];
  const ok = (data: unknown) => ({ code: 0, stdout: JSON.stringify({ ok: true, data }), stderr: "" });
  const run: CliRun = async (args) => {
    if (out) return { code: 3, stdout: JSON.stringify({ ok: false, error: { type: "auth", subtype: "token_expired", message: "expired" } }), stderr: "" };
    if (args[1] === "+messages-mget") return ok({ messages: chat.filter((m) => String(args[args.indexOf("--message-ids") + 1]).split(",").includes(m.message_id)) });
    if (args[1] === "chats") return ok({ chat_mode: "group" });
    if (args[1] === "+chat-messages-list") return ok({ messages: chat, has_more: false });
    if (args[1] === "+threads-messages-list") return ok({ messages: [] });
    throw Error("unexpected " + args.join(" "));
  };
  return { platform: LARK_CHAT, run, sent: { id: "om_sent01", chat: "oc_team01", position: 10, at: T0 }, reply: "om_reply01", self: OWNER, logout: () => { out = true; } };
});
