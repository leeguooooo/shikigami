// WeChat (macOS) through wechat-use (`wechat-use history|send|sent`), for message wake only: WeChat has no
// tasks, threads or reactions shikigami could use. A chat is a wxid (one-to-one) or "<n>@chatroom" (group);
// a message is its server_id. wechat-use reads the local database, so WeChat must be running and set up
// (`wechat-use init`).
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { Capabilities, ChatError, ChatPlatform, ChatResult, ChatSource, CliResult, CliRun, Message } from "../types.ts";

export const WECHAT_CHAT_RE = /^(?:\d{1,20}@chatroom|wxid_[A-Za-z0-9_-]{4,40}|[A-Za-z][A-Za-z0-9_-]{4,40})$/;
export const WECHAT_MESSAGE_RE = /^\d{1,20}$/;
/** Sender id the source gives our own messages (wechat-use marks them sender_is_self, without our wxid). */
export const WECHAT_SELF = "@self";

export const WECHAT_CAPABILITIES: Capabilities = {
  tasks: false, groups: false, attachments: false, commentImages: false,
  wake: true, threads: false, reactions: false, party: false,
};

type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const LIMIT = 200;

export function wechatCliPath(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.OCS_WECHAT_CLI;
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) ? explicit : null;
  for (const dir of [...(env.PATH ?? "").split(delimiter), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"]) {
    if (dir !== "" && existsSync(join(dir, "wechat-use"))) return join(dir, "wechat-use");
  }
  return null;
}

function error(result: CliResult): ChatError {
  const text = (result.stderr.trim() || result.stdout.trim()).slice(0, 300);
  // Not signed in, key not extracted, WeChat not running: a person has to fix it.
  const auth = /not logged in|未登录|wechat-use init|setup|key|doctor|not running|未运行/i.test(text);
  return { type: result.code === null ? "timeout" : "wechat-use", subtype: String(result.code ?? ""), message: text, exit: result.code, auth };
}

export function json(result: CliResult): ChatResult<unknown> {
  if (result.code !== 0) return { ok: false, error: error(result) };
  try { return { ok: true, value: JSON.parse(result.stdout) as unknown }; } catch { return { ok: false, error: error({ ...result, code: result.code ?? 1 }) }; }
}

export function toWechatMessage(row: Json, chat: string): Message | null {
  const id = typeof row.server_id_str === "string" ? row.server_id_str : typeof row.server_id === "number" ? String(row.server_id) : undefined;
  if (id === undefined || !WECHAT_MESSAGE_RE.test(id)) return null;
  const seconds = typeof row.create_time === "number" ? row.create_time : Number(row.create_time);
  const time = Number.isFinite(seconds) ? seconds * 1000 : undefined;
  const kind = typeof row.message_kind === "string" ? row.message_kind : "text";
  const refer = isObject(row.refer) ? row.refer : undefined;
  const quoted = refer && (typeof refer.svr_id === "string" || typeof refer.svr_id === "number") ? String(refer.svr_id) : null;
  return {
    message_id: id,
    chat_id: chat,
    content: String(row.display_text ?? row.message_content ?? ""),
    msg_type: kind === "system" ? "system" : kind,
    deleted: kind === "recalled",
    sender: {
      id: row.sender_is_self === true ? WECHAT_SELF : typeof row.sender_wxid === "string" ? row.sender_wxid : undefined,
      name: typeof row.sender_display_name === "string" ? row.sender_display_name : undefined,
    },
    reply_to: quoted,
    thread_id: null,
    // Seconds only: two messages can share a position (positionsMayTie).
    ...(time !== undefined ? { message_position: time, time } : {}),
  };
}

export async function history(run: CliRun, chat: string, sinceSeconds: number): Promise<ChatResult<{ messages: Message[]; hasMore: boolean }>> {
  const r = json(await run(["history", chat, "--since", String(Math.floor(sinceSeconds)), "--json", "-n", String(LIMIT), "--no-images", "--no-transcribe"]));
  if (!r.ok) return r;
  const rows = isObject(r.value) && Array.isArray(r.value.rows) ? r.value.rows : Array.isArray(r.value) ? r.value : [];
  const messages = rows.filter(isObject).map((x) => toWechatMessage(x, chat)).filter((m): m is Message => m !== null);
  messages.sort((a, b) => Number(a.message_position ?? 0) - Number(b.message_position ?? 0));
  // Newest first and capped: a full page may have left older messages unread.
  return { ok: true, value: { messages, hasMore: rows.length >= LIMIT } };
}

export function wechatChatSource(run: CliRun): ChatSource {
  return {
    // History is read per chat; there is no lookup by id. `shikigami wechat send` records the position itself.
    lookup: async () => ({ ok: true, value: [] }),
    chatMode: async (_as, chat) => ({ ok: true, value: chat.endsWith("@chatroom") ? "group" : "p2p" }),
    listChat: (_as, chat, start) => history(run, chat, Date.parse(start) / 1000),
    listThread: async () => ({ ok: true, value: [] }),
  };
}

const quote = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";

export const WECHAT_CHAT: ChatPlatform = {
  id: "wechat",
  name: "WeChat",
  ids: { message: WECHAT_MESSAGE_RE, chat: WECHAT_CHAT_RE, thread: /^(?!)$/ },
  capabilities: WECHAT_CAPABILITIES,
  positionsMayTie: true,
  replyCommand: (m) => "shikigami wechat send -- --recipient " + quote(String(m.chat_id)) + " --text '…'",
  source: wechatChatSource,
};

