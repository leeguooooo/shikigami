// The seam between shikigami's core and a chat or task platform (docs/platforms.md).
//
// Core code (engine, service, policy, wake) talks to a platform only through the interfaces in this
// file and the registry in ./index.ts. Everything a platform's CLI prints, its id formats and its
// error codes stay inside src/platforms/<id>/.
import type { Config } from "../policy.ts";

/** What a platform can do. Core checks these instead of asking which platform it is. */
export interface Capabilities {
  /** Tasks with comments: `shikigami serve|once` can run on this platform. */
  tasks: boolean;
  /** Questions in configured groups are answered or turned into tasks (`groups` in config.json). */
  groups: boolean;
  /** Images in a group message are copied to the task it creates. */
  attachments: boolean;
  /** Images pasted into task comments are exported through the browser (`browser` in config.json). */
  commentImages: boolean;
  /** Message wake: `shikigami <platform> send|reply|watch`. */
  wake: boolean;
  /** Replies inside a thread are followed. */
  threads: boolean;
  /** Agent party groups (`shikigami lark party`). */
  party: boolean;
}

/** The task is gone or no longer visible to the signed-in user. `code` is the platform's own reason, kept for the audit log. */
export class TaskNotFound extends Error {
  constructor(public code = "unavailable") {
    super("Task unavailable (" + code + ")");
  }
}

/**
 * A task as core reads it. The field names follow the Lark task API, the first platform; other
 * platforms map their own fields onto these. `policy.snapshot` hashes the values (not the names), so a
 * platform must keep this mapping stable: a changed value invalidates pending /启动 and /批准 codes.
 */
export interface Task {
  guid: string;
  summary?: string;
  description?: string;
  /** "todo" while open, anything else once done. */
  status?: string;
  completed_at?: string | number;
  updated_at?: string;
  url?: string;
  creator?: { id?: string };
  /** Assignees (role "assignee") and followers; type "user", or "app" for an app the task is assigned to. */
  members?: { id: string; role: string; type: string }[];
  parent_task_guid?: string;
  repeat_rule?: string;
  reminders?: unknown[];
  attachments?: unknown;
  source?: unknown;
  [key: string]: unknown;
}

/** A task comment. created_at is milliseconds since the epoch (number or string). */
export interface Comment {
  id: string;
  content: string;
  created_at?: string | number;
  creator?: { id?: string; type?: string };
  [key: string]: unknown;
}

/** A chat message as core reads it (Lark field names, as for Task). */
export interface Message {
  message_id?: string;
  chat_id?: string;
  /** Plain text for "text" messages; platform-specific JSON otherwise. */
  content?: string;
  msg_type?: string;
  deleted?: boolean;
  sender?: { id?: string; name?: string; sender_type?: string };
  /** Id of the message this one quotes or replies to. */
  reply_to?: string | null;
  thread_id?: string | null;
  /** Order of the message in its chat: larger is later. */
  message_position?: string | number;
  /** Order of the message in its thread: larger is later. */
  thread_message_position?: string | number;
  /** Local "YYYY-MM-DD HH:MM[:SS]" as lark-cli prints it. */
  create_time?: string;
  /** Milliseconds since the epoch; preferred over create_time when present. */
  time?: number;
  /** Link that opens the message in the platform's app. */
  message_app_link?: string;
  [key: string]: unknown;
}

/** A logged-in browser profile used to read what the API hides (`browser` in config.json). */
export type BrowserSettings = { bin: string; profile: string; origin: string };

export type SendTarget = { user: string } | { chat: string };

/**
 * The task side of a platform, used by the engine (`shikigami serve|once`). Synchronous on purpose: the
 * engine runs each step inside a SQLite transaction. Every write takes an idempotency key where the
 * platform supports one; the outbox retries after a crash with the same key.
 */
export interface TaskPlatform {
  readonly id: string;
  readonly capabilities: Capabilities;
  readonly config: Config;
  /** The signed-in user must be config.owner; throws otherwise. */
  check(): { status: string };
  isUserId(id: string): boolean;
  isChatId(id: string): boolean;
  /** Open tasks assigned to the owner (or the agent), newest platform order. */
  listTasks(): Iterable<Task>;
  /** Throws TaskNotFound when the task is gone; any other error means "unknown", never "deleted". */
  getTask(id: string): Task;
  /** Oldest first. */
  listComments(task: string): Iterable<Comment>;
  comment(task: string, text: string): void;
  complete(task: string): void;
  createTask(input: { summary: string; description: string; assignee: string; follower?: string; key: string }): { guid: string };
  addFollowers(task: string, users: string[], key: string): void;
  sendText(to: SendTarget, text: string, key: string): void;
  /** Messages of a chat from `since` (ISO time) on, oldest first. */
  listChat(chat: string, since: string): Iterable<Message>;
  /** The message `m` quotes, only when it is in the same chat. */
  quoted(m: Message): Message | undefined;
  /** Readable text of a message's content. */
  messageText(content: unknown): string;
  /** Image keys in a message's content (at most 8). */
  images(content: unknown): string[];
  /** Whether a comment holds an image the API returns only as a placeholder. */
  commentHasImage(content: unknown): boolean;
  /** Copies an image of a message to the task's attachments (capabilities.attachments). */
  transferImage?(task: string, message: string, key: string): void;
  /** Exports the images of one of the owner's comments through the browser (capabilities.commentImages). */
  exportCommentImages?(task: string, comment: string, browser: BrowserSettings): number;
}

/** A problem reading from a chat platform. `auth` = a person has to fix the login or permissions. */
export interface ChatError {
  type: string;
  subtype: string;
  message: string;
  exit?: number | null;
  code?: number;
  auth?: boolean;
}

export type ChatResult<T> = { ok: true; value: T } | { ok: false; error: ChatError };
export type Identity = "user" | "bot";

/**
 * The read side of message wake, used by the poller (`shikigami <platform> serve`). Asynchronous: one
 * poller round may wait on many CLI calls. Message positions only need to grow within a chat or thread.
 */
export interface ChatSource {
  /** Position and thread of messages we sent or were asked to watch; missing ids are simply left out. */
  lookup(as: Identity, ids: string[]): Promise<ChatResult<Message[]>>;
  /** Whether a chat is one-to-one: there every later message from the other side is an answer. */
  chatMode(as: Identity, chat: string): Promise<ChatResult<"p2p" | "group">>;
  /** Messages from `start` (ISO) on, oldest first; `hasMore` when more pages were left unread. */
  listChat(as: Identity, chat: string, start: string): Promise<ChatResult<{ messages: Message[]; hasMore: boolean }>>;
  /** Replies in a thread, oldest first. */
  listThread(as: Identity, thread: string, chat: string): Promise<ChatResult<Message[]>>;
}

/** Output of one run of a platform's CLI. code null = it timed out. */
export interface CliResult { code: number | null; stdout: string; stderr: string }
export type CliRun = (args: readonly string[]) => Promise<CliResult>;

/** Tells which chats have nothing new without reading each of them. Whatever it cannot tell is read as usual. */
export interface Activity {
  /** `read`: when the chat was last read. That, or the later moment up to which nothing new came since. */
  quietAt(chat: string, read: number): number;
  look(run: CliRun, now: number): Promise<void>;
}

/** The message side of a platform, used by the wake core (src/wake.ts) and `shikigami <platform> …`. */
export interface ChatPlatform {
  /** Also the state directory under OCS_HOME, the ocs sender name and the CLI subcommand. */
  id: string;
  /** Display name for notes and errors. */
  name: string;
  ids: { message: RegExp; chat: RegExp; thread: RegExp };
  capabilities: Capabilities;
  /** Positions come from send times and two messages can share one: the poller then re-reads the last position
   * and relies on its handled list, instead of skipping everything at the cursor. */
  positionsMayTie?: boolean;
  /** Whether a message fits a watch's conditions (Watch.match), for platforms that can watch for new messages and not
   * only for replies. The keys are the platform's own. */
  matches?(match: Readonly<Record<string, string>>, message: Message): boolean;
  /** How an agent answers a message, shown in the wake note. */
  replyCommand(message: Message, inThread: boolean): string;
  /** Reads chats through the platform's CLI. */
  source(run: CliRun): ChatSource;
}
