// An in-memory platform: the reference implementation of the interfaces in ../types.ts.
// Use it to try core changes without any account, and copy it when you add a platform (docs/platforms.md).
import type { Config } from "../../policy.ts";
import {
  TaskNotFound, type Capabilities, type ChatPlatform, type ChatResult, type ChatSource, type Comment, type Message,
  type SendTarget, type Task, type TaskPlatform,
} from "../types.ts";

export const FAKE_CAPABILITIES: Capabilities = {
  tasks: true, groups: true, attachments: false, commentImages: false,
  wake: true, threads: true, reactions: false, party: false,
};

/** Everything the fake platform knows; tests change it directly. */
export interface FakeWorld {
  tasks: Task[];
  comments: Record<string, Comment[]>;
  messages: Message[];
  /** Ids of tasks that are gone (getTask throws TaskNotFound). */
  gone: string[];
  /** Every write, in order: [kind, ...args]. */
  writes: string[][];
  /** Make every call fail as if the login expired. */
  loggedOut?: boolean;
}

export const emptyWorld = (): FakeWorld => ({ tasks: [], comments: {}, messages: [], gone: [], writes: [] });

const USER_RE = /^fu_[a-z0-9]{1,64}$/;
const CHAT_RE = /^fc_[a-z0-9]{1,64}$/;
const MESSAGE_RE = /^fm_[a-z0-9]{1,64}$/;
const THREAD_RE = /^ft_[a-z0-9]{1,64}$/;

export class FakeTasks implements TaskPlatform {
  readonly id = "fake";
  readonly capabilities = FAKE_CAPABILITIES;
  constructor(public config: Config, public world: FakeWorld = emptyWorld()) {}
  private online() {
    if (this.world.loggedOut) throw Error("Wrong or expired user identity");
  }
  check() {
    this.online();
    return { status: "ready" };
  }
  isUserId(id: string) { return USER_RE.test(id); }
  isChatId(id: string) { return CHAT_RE.test(id); }
  listTasks() {
    this.online();
    return this.world.tasks.filter((t) => !this.world.gone.includes(t.guid));
  }
  getTask(id: string) {
    this.online();
    const t = this.world.tasks.find((x) => x.guid === id);
    if (!t || this.world.gone.includes(id)) throw new TaskNotFound("fake-gone");
    return t;
  }
  listComments(task: string) {
    this.online();
    return [...(this.world.comments[task] ?? [])];
  }
  comment(task: string, text: string) {
    this.online();
    this.world.writes.push(["comment", task, text]);
    (this.world.comments[task] ??= []).push({ id: "c" + this.world.writes.length, content: text, created_at: Date.now(), creator: { id: this.config.owner, type: "user" } });
  }
  complete(task: string) {
    this.online();
    this.world.writes.push(["complete", task]);
    const t = this.world.tasks.find((x) => x.guid === task);
    if (t) t.status = "done";
  }
  createTask(input: { summary: string; description: string; assignee: string; follower?: string; key: string }) {
    this.online();
    const existing = this.world.writes.find((w) => w[0] === "create" && w[1] === input.key);
    const guid = existing?.[2] ?? "ft" + (this.world.tasks.length + 1);
    if (!existing) {
      this.world.writes.push(["create", input.key, guid]);
      this.world.tasks.push({ guid, summary: input.summary, description: input.description, status: "todo", creator: { id: this.config.owner },
        members: [{ id: input.assignee, role: "assignee", type: "user" }, ...(input.follower ? [{ id: input.follower, role: "follower", type: "user" }] : [])] });
    }
    return { guid };
  }
  addFollowers(task: string, users: string[], key: string) {
    this.online();
    this.world.writes.push(["followers", task, users.join(","), key]);
  }
  sendText(to: SendTarget, text: string, key: string) {
    this.online();
    if (this.world.writes.some((w) => w[0] === "send" && w[3] === key)) return; // idempotent, like the real ones
    this.world.writes.push(["send", "user" in to ? "user:" + to.user : "chat:" + to.chat, text, key]);
  }
  listChat(chat: string, since: string) {
    this.online();
    const from = Date.parse(since);
    return this.world.messages.filter((m) => m.chat_id === chat && (m.time ?? 0) >= from);
  }
  quoted(m: Message) {
    const q = this.world.messages.find((x) => x.message_id === m.reply_to);
    return q && q.chat_id === m.chat_id ? q : undefined;
  }
  messageText(content: unknown) {
    return typeof content === "string" ? content : "";
  }
  images() {
    return [];
  }
  commentHasImage() {
    return false;
  }
}

const ok = <T>(value: T): ChatResult<T> => ({ ok: true, value });
const loggedOut = { ok: false as const, error: { type: "auth", subtype: "expired", message: "login expired", auth: true } };

/** Reads chats straight from a FakeWorld. */
export function fakeChatSource(world: FakeWorld): ChatSource {
  return {
    lookup: async (_as, ids) => (world.loggedOut ? loggedOut : ok(world.messages.filter((m) => ids.includes(String(m.message_id))))),
    chatMode: async (_as, chat) => (world.loggedOut ? loggedOut : ok(chat.endsWith("p2p") ? "p2p" : "group")),
    listChat: async (_as, chat, start) => world.loggedOut ? loggedOut
      : ok({ messages: world.messages.filter((m) => m.chat_id === chat && !m.thread_id && (m.time ?? 0) >= Date.parse(start)), hasMore: false }),
    listThread: async (_as, thread) => (world.loggedOut ? loggedOut : ok(world.messages.filter((m) => m.thread_id === thread))),
  };
}

/** The fake chat platform. Its source ignores the CLI runner and reads `world`. */
export function fakeChatPlatform(world: FakeWorld): ChatPlatform {
  return {
    id: "fake",
    name: "Fake",
    ids: { message: MESSAGE_RE, chat: CHAT_RE, thread: THREAD_RE },
    capabilities: FAKE_CAPABILITIES,
    replyCommand: (message) => "shikigami fake reply " + String(message.message_id),
    source: () => fakeChatSource(world),
  };
}
