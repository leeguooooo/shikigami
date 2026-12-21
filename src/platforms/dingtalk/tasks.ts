// DingTalk todos as a TaskPlatform (`"platform": "dingtalk"` in config.json), through dws.
//
// Differences from Lark the engine has to live with:
// - a todo has a title but no description field: the description goes in as the first comment;
// - `todo task create` takes no idempotency key: before creating, an open todo with the same title is reused;
// - there are no followers: addFollowers only logs.
// Writes use dws' atomic commands, which need no interactive confirmation.
import type { Config } from "../../policy.ts";
import { TaskNotFound, type Comment, type Message, type SendTarget, type Task, type TaskPlatform } from "../types.ts";
import { DINGTALK_CAPABILITIES, DINGTALK_CHAT_RE, DINGTALK_USER_RE } from "./chat.ts";
import { deepFind, dwsPath, dwsSync, listOf, parseDws } from "./dws.ts";
import { toComment, toMessage, toTask } from "./normalize.ts";
import type { CliResult } from "../types.ts";

// Only "gone". A permission error may be a revoked CLI grant and must not obsolete the task's outbox.
const NOT_FOUND = /not.?found|不存在|已删除|已被删除|deleted/i;

export class DingTalkTasks implements TaskPlatform {
  readonly id = "dingtalk";
  readonly capabilities = DINGTALK_CAPABILITIES;
  /** Runs dws; tests replace it. */
  run: (args: readonly string[]) => CliResult;

  constructor(readonly config: Config, env: NodeJS.ProcessEnv = process.env) {
    const bin = dwsPath(env, config.dws);
    this.run = bin === null ? () => ({ code: 127, stdout: "", stderr: "dws not found (set \"dws\" in config.json or install it)" }) : dwsSync(bin, env);
  }

  private call(args: string[]): Record<string, unknown> {
    const r = parseDws(this.run([...args, "--format", "json"]));
    if (r.ok) return r.value;
    throw Object.assign(new Error("dws " + args.slice(0, 3).join(" ") + ": " + (r.error.message || r.error.type)), { dws: r.error });
  }

  check() {
    const me = this.call(["contact", "user", "get-self"]);
    const ids = ["userId", "openDingTalkId", "unionId"].map((k) => deepFind(me, [k])).filter((v) => v !== undefined).map(String);
    if (!ids.includes(this.config.owner)) throw new Error("dws is signed in as " + (ids[0] ?? "nobody") + ", not the owner " + this.config.owner);
    return { status: "ready" };
  }

  isUserId(id: string) { return DINGTALK_USER_RE.test(id) && !DINGTALK_CHAT_RE.test(id); }
  isChatId(id: string) { return DINGTALK_CHAT_RE.test(id); }

  listTasks(): Task[] {
    const r = this.call(["todo", "+get-my-tasks", "--all", "--status", "false"]);
    return listOf(r, ["todos", "tasks", "items", "list"]).map(toTask).filter((t): t is Task => t !== null);
  }

  getTask(id: string): Task {
    let r: Record<string, unknown>;
    try {
      r = this.call(["todo", "+get", "--task-id", id]);
    } catch (error) {
      const e = (error as { dws?: { type: string; subtype: string; message: string; auth?: boolean } }).dws;
      if (e !== undefined && e.auth !== true && NOT_FOUND.test(e.subtype + " " + e.message)) throw new TaskNotFound(e.subtype || "not_found");
      throw error;
    }
    const raw = (["task", "todo"].map((k) => r[k]).find((v) => typeof v === "object" && v !== null) ?? r) as Record<string, unknown>;
    const task = toTask(raw);
    if (task === null) throw new TaskNotFound("empty");
    return task;
  }

  listComments(task: string): Comment[] {
    const all: Comment[] = [];
    for (let page = 1; page <= 50; page++) {
      const r = this.call(["todo", "+list-comment", "--task-id", task, "--page", String(page), "--size", "20"]);
      const batch = listOf(r, ["comments", "items", "list"]).map(toComment).filter((c): c is Comment => c !== null);
      all.push(...batch);
      if (batch.length < 20) break;
    }
    return all.sort((a, b) => Number(a.created_at ?? 0) - Number(b.created_at ?? 0));
  }

  comment(task: string, text: string) {
    this.call(["todo", "comment", "add", "--task-id", task, "--content", text]);
  }

  complete(task: string) {
    this.call(["todo", "task", "done", "--task-id", task, "--status", "true"]);
  }

  createTask(input: { summary: string; description: string; assignee: string; follower?: string; key: string }) {
    const existing = this.listTasks().find((t) => t.summary === input.summary);
    if (existing !== undefined) return { guid: existing.guid };
    const r = this.call(["todo", "task", "create", "--title", input.summary, "--executors", input.assignee]);
    const guid = String(deepFind(r, ["taskId", "id", "todoId"]) ?? "");
    if (guid === "") throw new Error("dws todo task create returned no task id");
    if (input.description.trim() !== "") this.comment(guid, input.description);
    return { guid };
  }

  addFollowers(task: string, users: string[]) {
    if (users.length > 0) console.error("dingtalk: todos have no followers; not adding " + users.join(", ") + " to " + task);
  }

  sendText(to: SendTarget, text: string, key: string) {
    const target = "chat" in to ? ["--conversation-id", to.chat] : ["--user", to.user];
    this.call(["chat", "message", "send", ...target, "--content", text, "--idempotency-key", key]);
  }

  listChat(chat: string, since: string): Message[] {
    const r = this.call(["chat", "+chat-messages", "--group", chat, "--start", since, "--order", "asc", "--page-all", "--page-limit", "5", "--no-reactions"]);
    return listOf(r, ["messages", "items"]).map(toMessage).filter((m): m is Message => m !== null);
  }

  quoted(m: Message): Message | undefined {
    if (typeof m.reply_to !== "string" || m.reply_to === "") return undefined;
    const r = this.call(["chat", "+messages-mget", "--msg-ids", m.reply_to, "--no-reactions", "--no-threads"]);
    const q = listOf(r, ["messages", "items"]).map(toMessage).find((x) => x?.message_id === m.reply_to);
    return q && q.chat_id === m.chat_id ? q : undefined;
  }

  messageText(content: unknown) { return typeof content === "string" ? content : ""; }
  images() { return []; }
  commentHasImage() { return false; }
}
