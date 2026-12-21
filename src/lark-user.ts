import { spawnSync } from "node:child_process";
import { isAbsolute } from "node:path";
import { openSync, closeSync, readSync } from "node:fs";
import type { Config } from "./policy.ts";
export class TaskNotFound extends Error {
  constructor() {
    super("Lark task unavailable (1470404)");
  }
}
export function invoke(bin: string, args: string[], input?: string) {
  const r = spawnSync(bin, args, {
    input,
    encoding: "utf8",
    timeout: 45000,
    maxBuffer: 8 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
  if (r.status !== 0) {
    if (args[0] === "task" && args[1] === "tasks" && args[2] === "get") {
      for (const output of [r.stdout, r.stderr]) {
        let payload;
        try {
          payload = JSON.parse(output);
        } catch {
          continue;
        }
        if (payload?.ok === false && payload.error?.code === 1470404)
          throw new TaskNotFound();
      }
    }
    throw Error(
      "Command failed: " +
        bin +
        " " +
        args[0] +
        " (" +
        (r.status ?? "unknown") +
        ")",
    );
  }
  return JSON.parse(r.stdout);
}
export class User {
  constructor(public config: Config) {}
  check() {
    const config = this.config;
    if (!isAbsolute(config.lark))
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
    const r = invoke(this.config.lark, [...args, "--as", "user"]);
    if (
      args[0] === "task" &&
      args[1] === "tasks" &&
      args[2] === "get" &&
      r.ok === false &&
      r.error?.code === 1470404
    )
      throw new TaskNotFound();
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
}
