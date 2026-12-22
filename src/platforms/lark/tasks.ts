// Lark / Feishu tasks and messages through lark-cli, as the signed-in user (docs/configuration.md).
import { isAbsolute } from "node:path";
import { openSync, closeSync, readSync } from "node:fs";
import type { Config } from "../../policy.ts";
import { invoke } from "../../invoke.ts";
import { TaskNotFound, type Capabilities, type Comment, type Message, type SendTarget, type Task, type TaskPlatform, type BrowserSettings } from "../types.ts";
import { reference, sourceText, images, transfer } from "./source.ts";
import { recordSent } from "./sent-log.ts";
import { exportComment, hasImage } from "./comment-images.ts";

/** Lark's "task not found or no permission" code. */
const TASK_GONE = 1470404;
export const LARK_USER_RE = /^ou_[a-zA-Z0-9]+$/;
export const LARK_CHAT_RE = /^oc_[a-z0-9]+$/i;

export const LARK_CAPABILITIES: Capabilities = {
  tasks: true, groups: true, attachments: true, commentImages: true,
  wake: true, threads: true, reactions: true, party: true,
};

const isTaskGet = (args: string[]) => args[0] === "task" && args[1] === "tasks" && args[2] === "get";

/** lark-cli with `--as user`. Kept under the name User: tests and older code subclass it. */
export class User implements TaskPlatform {
  readonly id = "lark";
  readonly capabilities = LARK_CAPABILITIES;
  constructor(public config: Config) {}
  check() {
    const config = this.config;
    if (!isAbsolute(config.lark) || (process.platform==="win32"&&!/\.exe$/i.test(config.lark)))
      throw Error("Use absolute upstream lark-cli path");
    const fd = openSync(config.lark, "r"),
      head = Buffer.alloc(512);
    try {
      readSync(fd, head);
    } finally {
      closeSync(fd);
    }
    if (head.toString().includes("lark-cli-ext"))
      throw Error("Cannot use external fallback shim");
    const identity = () =>
      invoke(config.lark, ["auth", "status", "--json"]).identities?.user;
    let user = identity();
    // auth status can report a renewable session without renewing it.
    // Ask the official CLI for one read, then verify the owner again before any write.
    if (
      config.owner &&
      user?.openId === config.owner &&
      user?.status === "needs_refresh"
    ) {
      const read = invoke(config.lark, [
        "task",
        "tasks",
        "list",
        "--page-size",
        "1",
        "--as",
        "user",
      ]);
      if (read.ok !== true || read.identity !== "user")
        throw Error("User session refresh failed");
      user = identity();
    }
    if (
      user?.status !== "ready" ||
      !this.config.owner ||
      user.openId !== this.config.owner
    )
      throw Error("Wrong or expired user identity");
    return user;
  }
  call(...args: string[]) {
    this.check();
    const r = invoke(this.config.lark, [...args, "--as", "user"], undefined, (outputs) => {
      if (!isTaskGet(args)) return;
      for (const output of outputs) {
        let payload;
        try {
          payload = JSON.parse(output);
        } catch {
          continue;
        }
        if (payload?.ok === false && payload.error?.code === TASK_GONE)
          throw new TaskNotFound(String(TASK_GONE));
      }
    });
    if (isTaskGet(args) && r.ok === false && r.error?.code === TASK_GONE)
      throw new TaskNotFound(String(TASK_GONE));
    if (!r.ok || r.identity !== "user") throw Error("Expected user response");
    return r.data;
  }
  *list(field: string, ...args: string[]): Generator<any> {
    let cursor = "";
    const seen = new Set<string>();
    do {
      const data =
        args[0] === "task" && args[1] === "comments"
          ? this.call(
              "api",
              "GET",
              "/open-apis/task/v2/comments",
              "--params",
              JSON.stringify({
                resource_type: "task",
                resource_id: args[4],
                direction: "asc",
                page_size: 100,
                ...(cursor ? { page_token: cursor } : {}),
              }),
            )
          : this.call(...args, ...(cursor ? ["--page-token", cursor] : []));
      if (!Array.isArray(data[field])) throw Error("Invalid list");
      yield* data[field];
      if (!data.has_more) return;
      cursor = data.page_token;
      if (!cursor || seen.has(cursor)) throw Error("Invalid page token");
      seen.add(cursor);
    } while (cursor);
  }
  task(id: string) {
    return this.call("task", "tasks", "get", "--task-guid", id).task;
  }
  comment(id: string, text: string) {
    return this.call("task", "+comment", "--task-id", id, "--content", text);
  }

  // TaskPlatform
  isUserId(id: string) {
    return LARK_USER_RE.test(id);
  }
  isChatId(id: string) {
    return LARK_CHAT_RE.test(id);
  }
  listTasks(): Iterable<Task> {
    return this.list("items", "task", "tasks", "list", "--page-size", "100");
  }
  getTask(id: string): Task {
    return this.task(id);
  }
  listComments(task: string): Iterable<Comment> {
    return this.list("items", "task", "comments", "list", "--resource-id", task, "--direction", "asc");
  }
  complete(task: string) {
    this.call("task", "+complete", "--task-id", task);
  }
  createTask(input: { summary: string; description: string; assignee: string; follower?: string; key: string }) {
    return this.call(
      "task",
      "+create",
      "--summary",
      input.summary,
      "--description",
      input.description,
      "--assignee",
      input.assignee,
      ...(input.follower ? ["--follower", input.follower] : []),
      "--idempotency-key",
      input.key,
    );
  }
  addFollowers(task: string, users: string[], key: string) {
    this.call("task", "+followers", "--add", users.join(","), "--task-id", task, "--idempotency-key", key);
  }
  sendText(to: SendTarget, text: string, key: string) {
    const sent = this.call(
      "im",
      "+messages-send",
      ...("user" in to ? ["--user-id", to.user] : ["--chat-id", to.chat]),
      "--text",
      text,
      "--idempotency-key",
      key,
    );
    recordSent(process.env, { ids: [String(sent?.message_id ?? sent?.data?.message_id ?? "")], text });
  }
  listChat(chat: string, since: string): Iterable<Message> {
    return this.list("messages", "im", "+chat-messages-list", "--chat-id", chat, "--start", since, "--order", "asc", "--no-reactions");
  }
  quoted(m: Message): Message | undefined {
    return reference(this, m);
  }
  messageText(content: unknown) {
    return sourceText(content);
  }
  images(content: unknown) {
    return images(content);
  }
  commentHasImage(content: unknown) {
    return hasImage(content);
  }
  transferImage(task: string, message: string, key: string) {
    transfer(this, task, message, key);
  }
  exportCommentImages(task: string, comment: string, browser: BrowserSettings) {
    return exportComment(this, task, comment, browser);
  }
}
export { User as LarkTasks };
