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
const MAX_PAGES = 10;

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
  // Ids are 19-digit numbers: read them as text before JSON.parse rounds them (2328172313153960812 → …961000).
  const text = result.stdout.replace(/"(server_id|svr_id|msg_svr_id)"\s*:\s*(\d{16,})/g, '"$1":"$2"');
  try { return { ok: true, value: JSON.parse(text) as unknown }; } catch { return { ok: false, error: error({ ...result, code: result.code ?? 1 }) }; }
}

/** A message id as text; a number past 2^53 has already lost digits and is no id at all. */
function idText(v: unknown): string | undefined {
  if (typeof v === "string" && WECHAT_MESSAGE_RE.test(v)) return v;
  if (typeof v === "number" && Number.isSafeInteger(v)) return String(v);
  return undefined;
}

export function toWechatMessage(row: Json, chat: string): Message | null {
  const id = idText(row.server_id_str) ?? idText(row.server_id);
  if (id === undefined || !WECHAT_MESSAGE_RE.test(id)) return null;
  const seconds = typeof row.create_time === "number" ? row.create_time : Number(row.create_time);
  const time = Number.isFinite(seconds) ? seconds * 1000 : undefined;
  const kind = typeof row.message_kind === "string" ? row.message_kind : "text";
  const refer = isObject(row.refer) ? row.refer : undefined;
  const quoted = refer ? idText(refer.svr_id_str) ?? idText(refer.svr_id) ?? null : null;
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
  // wechat-use returns the newest rows first, at most LIMIT: walk back with --until until the window is covered.
  const byId = new Map<string, Message>();
  let until: number | null = null;
  let previous: number | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = json(await run(["history", chat, "--since", String(Math.floor(sinceSeconds)), ...(until !== null ? ["--until", String(until)] : []),
      "--json", "-n", String(LIMIT), "--no-images", "--no-transcribe"]));
    if (!r.ok) return r;
    const rows = (isObject(r.value) && Array.isArray(r.value.rows) ? r.value.rows : Array.isArray(r.value) ? r.value : []).filter(isObject);
    for (const m of rows.map((x) => toWechatMessage(x, chat))) if (m !== null) byId.set(String(m.message_id), m);
    if (rows.length < LIMIT) return { ok: true, value: { messages: sorted(byId), hasMore: false } };
    const oldest = Math.min(...rows.map((x) => Number(x.create_time)).filter(Number.isFinite));
    // --until is exclusive: a page of one second only would never move on.
    if (!Number.isFinite(oldest) || oldest === previous) break;
    previous = oldest;
    until = oldest + 1;
  }
  // Still more: report what was read as partial, the poller continues from the oldest unread later.
  const messages = sorted(byId);
  return { ok: true, value: { messages, hasMore: true } };
}

const sorted = (m: Map<string, Message>) => [...m.values()].sort((a, b) => Number(a.message_position ?? 0) - Number(b.message_position ?? 0));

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

