// What every TaskPlatform must do (src/platforms/types.ts). A platform test calls runTaskContract with a
// fixture: the platform on top of a fake CLI that answers from recorded or documented output.
import { expect, test } from "bun:test";
import { snapshot } from "../../src/policy.ts";
import { TaskNotFound, type TaskPlatform } from "../../src/platforms/types.ts";

export interface TaskFixture {
  api: TaskPlatform;
  ids: {
    /** An open task assigned to the owner, with at least one comment. */
    task: string;
    /** A task the platform reports as gone. */
    gone: string;
    /** A group chat with at least one message. */
    chat: string;
    /** A user other than the owner. */
    user: string;
  };
  /** Every write the fake CLI received, as argv. */
  writes(): string[][];
  /** The platform cannot pass an idempotency key when creating (it must dedupe another way; test that separately). */
  createWithoutKey?: boolean;
}

export function runTaskContract(name: string, setup: () => TaskFixture) {
  test(name + " · capabilities match the optional methods", () => {
    const { api } = setup();
    expect(api.capabilities.tasks).toBeTrue();
    expect(typeof api.transferImage === "function").toBe(api.capabilities.attachments);
    expect(typeof api.exportCommentImages === "function").toBe(api.capabilities.commentImages);
  });

  test(name + " · id checks accept the platform's ids and nothing else", () => {
    const { api, ids } = setup();
    expect(api.isUserId(ids.user)).toBeTrue();
    expect(api.isChatId(ids.chat)).toBeTrue();
    expect(api.isChatId(ids.user)).toBeFalse();
    for (const bad of ["", " ", "../x", "a b", ids.chat + "\n"]) {
      expect(api.isChatId(bad)).toBeFalse();
      expect(api.isUserId(bad)).toBeFalse();
    }
  });

  test(name + " · tasks: list, get, stable digest, gone", () => {
    const { api, ids } = setup();
    const listed = [...api.listTasks()];
    expect(listed.every((t) => typeof t.guid === "string" && t.guid !== "")).toBeTrue();
    expect(listed.map((t) => t.guid)).toContain(ids.task);
    const a = api.getTask(ids.task);
    expect(a.guid).toBe(ids.task);
    expect(typeof a.summary).toBe("string");
    expect(snapshot(api.getTask(ids.task))).toBe(snapshot(a));
    expect(a.members?.some((m) => m.role === "assignee" && m.id === api.config.owner)).toBeTrue();
    expect(() => api.getTask(ids.gone)).toThrow(TaskNotFound);
  });

  test(name + " · comments are oldest first with author and millisecond time", () => {
    const { api, ids } = setup();
    const comments = [...api.listComments(ids.task)];
    expect(comments.length).toBeGreaterThan(0);
    for (const c of comments) {
      expect(typeof c.id).toBe("string");
      expect(typeof c.content).toBe("string");
      expect(typeof c.creator?.id).toBe("string");
      expect(Number(c.created_at)).toBeGreaterThan(1e12);
    }
    const times = comments.map((c) => Number(c.created_at));
    expect(times).toEqual([...times].sort((x, y) => x - y));
  });

  test(name + " · writes carry the idempotency key", () => {
    const { api, ids, writes, createWithoutKey } = setup();
    api.sendText({ chat: ids.chat }, "hello", "key-send-0001");
    api.sendText({ user: api.config.owner }, "hi me", "key-send-0002");
    api.comment(ids.task, "progress");
    api.complete(ids.task);
    const created = api.createTask({ summary: "[式神] s", description: "d", assignee: api.config.owner, key: "key-create-0001" });
    expect(typeof created.guid).toBe("string");
    const flat = writes().map((w) => w.join(" "));
    expect(flat.some((w) => w.includes("key-send-0001") && w.includes(ids.chat))).toBeTrue();
    expect(flat.some((w) => w.includes("key-send-0002"))).toBeTrue();
    if (!createWithoutKey) expect(flat.some((w) => w.includes("key-create-0001"))).toBeTrue();
  });

  test(name + " · chat messages in the core shape", () => {
    const { api, ids } = setup();
    const messages = [...api.listChat(ids.chat, new Date(0).toISOString())];
    expect(messages.length).toBeGreaterThan(0);
    for (const m of messages) {
      expect(typeof m.message_id).toBe("string");
      expect(m.chat_id).toBe(ids.chat);
      expect(typeof m.sender?.id).toBe("string");
      expect(typeof m.content).toBe("string");
    }
    for (const m of messages) {
      const q = api.quoted(m);
      if (q !== undefined) expect(q.chat_id).toBe(ids.chat);
    }
    expect(api.messageText("plain")).toBe("plain");
  });
}
