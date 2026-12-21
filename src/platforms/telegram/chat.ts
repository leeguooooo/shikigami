// Telegram messages for message wake (src/wake.ts), read as you through MTProto (GramJS, see gramjs.ts).
//
// The "CLI" is gramjs.ts: a CliRun whose operations print plain JSON rows (TelegramRow). Everything here is pure,
// so the contract tests drive it with a fake runner and never load GramJS.
import type { Capabilities, ChatError, ChatPlatform, ChatResult, ChatSource, CliResult, CliRun, Message } from "../types.ts";

/** A chat as Telegram's marked peer id: a user (positive), a basic group (-n) or a channel/supergroup (-100n). */
export const TELEGRAM_CHAT_RE = /^-?[1-9]\d{0,15}$/;
/** A message: its chat and its id ("-1001234567890/42"); message ids are only unique within a chat. */
export const TELEGRAM_MESSAGE_RE = /^-?[1-9]\d{0,15}\/[1-9]\d{0,11}$/;

export const TELEGRAM_CAPABILITIES: Capabilities = {
  tasks: false, groups: false, attachments: false, commentImages: false,
  wake: true, threads: false, reactions: false, party: false,
};

/** What gramjs.ts prints for one message. */
export interface TelegramRow {
  id: number;
  /** Seconds since the epoch. */
  date: number;
  text: string;
  /** Sent by this account. */
  out: boolean;
  sender: { id?: string; name?: string; bot?: boolean };
  /** The message this one quotes, in the same chat. */
  reply_to: number | null;
  /** A service message (joined, pinned, title changed…). */
  service: boolean;
}

export const telegramId = (chat: string, id: number | string) => chat + "/" + id;
export function splitTelegramId(id: string): { chat: string; id: number } | null {
  if (!TELEGRAM_MESSAGE_RE.test(id)) return null;
  const [chat, n] = id.split("/") as [string, string];
  return { chat, id: Number(n) };
}

/** A person has to fix these: sign in again (shikigami telegram login). */
const AUTH = /^(not_authed|session_invalid|AUTH_KEY_UNREGISTERED|AUTH_KEY_INVALID|AUTH_KEY_DUPLICATED|AUTH_KEY_PERM_EMPTY|SESSION_REVOKED|SESSION_EXPIRED|SESSION_PASSWORD_NEEDED|USER_DEACTIVATED|USER_DEACTIVATED_BAN|API_ID_INVALID|API_ID_PUBLISHED_FLOOD|PHONE_NUMBER_BANNED)$/;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

export function telegramJson(result: CliResult): ChatResult<Json> {
  let value: unknown = null;
  try { value = JSON.parse(result.stdout); } catch { /* below */ }
  if (result.code === 0 && isObject(value)) return { ok: true, value };
  const code = isObject(value) && typeof value.error === "string" ? value.error : "";
  const message = isObject(value) && typeof value.message === "string" ? value.message : "";
  const error: ChatError = {
    type: result.code === null ? "timeout" : "telegram", subtype: code, exit: result.code,
    message: (message || code || result.stderr || result.stdout).slice(0, 300), auth: AUTH.test(code),
  };
  return { ok: false, error };
}

function rows(value: Json): TelegramRow[] {
  return Array.isArray(value.messages) ? value.messages.filter((m): m is TelegramRow => isObject(m) && Number.isInteger(m.id) && (m.id as number) > 0) : [];
}

export function toTelegramMessage(row: TelegramRow, chat: string): Message {
  return {
    message_id: telegramId(chat, row.id),
    chat_id: chat,
    content: row.text,
    msg_type: row.service ? "system" : "text",
    deleted: false,
    sender: { id: row.sender.id, name: row.sender.name, sender_type: row.sender.bot === true ? "bot" : "user" },
    reply_to: row.reply_to !== null && row.reply_to > 0 ? telegramId(chat, row.reply_to) : null,
    thread_id: null,
    // Message ids grow within a chat; two messages never share one.
    message_position: row.id,
    time: row.date * 1000,
  };
}

const LIMIT = 200;

export function telegramChatSource(run: CliRun): ChatSource {
  return {
    lookup: async (_as, ids) => {
      const byChat = new Map<string, number[]>();
      for (const id of ids) {
        const parts = splitTelegramId(id);
        if (parts !== null) byChat.set(parts.chat, [...(byChat.get(parts.chat) ?? []), parts.id]);
      }
      const found: Message[] = [];
      for (const [chat, list] of byChat) {
        const r = telegramJson(await run(["get", chat, ...list.map(String)]));
        if (!r.ok) return r;
        found.push(...rows(r.value).map((row) => toTelegramMessage(row, chat)));
      }
      return { ok: true, value: found };
    },
    chatMode: async (_as, chat) => {
      const r = telegramJson(await run(["info", chat]));
      if (!r.ok) return r;
      return { ok: true, value: r.value.kind === "user" ? "p2p" : "group" };
    },
    listChat: async (_as, chat, start) => {
      const since = Math.max(0, Math.floor(Date.parse(start) / 1000));
      const r = telegramJson(await run(["history", chat, String(since), String(LIMIT)]));
      if (!r.ok) return r;
      const messages = rows(r.value).map((row) => toTelegramMessage(row, chat)).sort((a, b) => Number(a.message_position) - Number(b.message_position));
      return { ok: true, value: { messages, hasMore: r.value.more === true } };
    },
    // Replies are quotes in the chat itself (reply_to), so there is no separate thread to read.
    listThread: async () => ({ ok: true, value: [] }),
  };
}

const quote = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";

export const TELEGRAM_CHAT: ChatPlatform = {
  id: "telegram",
  name: "Telegram",
  ids: { message: TELEGRAM_MESSAGE_RE, chat: TELEGRAM_CHAT_RE, thread: /^(?!)$/ },
  capabilities: TELEGRAM_CAPABILITIES,
  replyCommand: (m) => "shikigami telegram reply -- --reply-to " + quote(String(m.message_id)) + " --text '…'",
  source: telegramChatSource,
};
