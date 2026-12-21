// DingTalk messages for message wake (src/wake.ts), read through dws.
import type { Capabilities, ChatPlatform, ChatResult, ChatSource, CliRun, Message } from "../types.ts";
import { deepFind, listOf, parseDws } from "./dws.ts";
import { toMessage } from "./normalize.ts";

/** openConversationId: "cid…". */
export const DINGTALK_CHAT_RE = /^cid[A-Za-z0-9+/=_.-]{4,200}$/;
/** openMessageId / threadId: opaque; no spaces, quotes or path separators beyond base64's "/". */
export const DINGTALK_MESSAGE_RE = /^[A-Za-z0-9+/=_.:-]{6,200}$/;
/** userId (staff id) or openDingTalkId. */
export const DINGTALK_USER_RE = /^[A-Za-z0-9_$.-]{1,80}$/;

export const DINGTALK_CAPABILITIES: Capabilities = {
  tasks: true, groups: true, attachments: false, commentImages: false,
  wake: true, threads: true, reactions: false, party: false,
};

const PAGE = ["--page-all", "--page-limit", "5"];

function messages(r: ChatResult<Record<string, unknown>>): ChatResult<{ messages: Message[]; hasMore: boolean }> {
  if (!r.ok) return r;
  const list = listOf(r.value, ["messages", "replies", "items", "list"]).map(toMessage).filter((m): m is Message => m !== null);
  list.sort((a, b) => Number(a.message_position ?? 0) - Number(b.message_position ?? 0));
  const hasMore = r.value.hasMore === true || r.value.complete === false;
  return { ok: true, value: { messages: list, hasMore } };
}

export function dingtalkChatSource(run: CliRun): ChatSource {
  const call = async (args: string[]) => parseDws(await run([...args, "--format", "json"]));
  return {
    lookup: async (_as, ids) => {
      const r = messages(await call(["chat", "+messages-mget", "--msg-ids", ids.join(","), "--no-reactions", "--no-threads"]));
      return r.ok ? { ok: true, value: r.value.messages } : r;
    },
    chatMode: async (_as, chat) => {
      const r = await call(["chat", "conversation-info", "--conversation-id", chat]);
      if (!r.ok) return r;
      const kind = String(deepFind(r.value, ["conversationType", "chatType", "type", "singleChat"]) ?? "");
      return { ok: true, value: /^(1|true|single|singlechat|p2p|private)$/i.test(kind) ? "p2p" : "group" };
    },
    listChat: async (_as, chat, start) => messages(await call(["chat", "+chat-messages", "--group", chat, "--start", start, "--order", "asc", ...PAGE, "--no-reactions"])),
    listThread: async (_as, thread, chat) => {
      const r = messages(await call(["chat", "+thread-replies", "--group", chat, "--thread-id", thread, "--order", "asc", ...PAGE]));
      return r.ok ? { ok: true, value: r.value.messages } : r;
    },
  };
}

const quote = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";

export const DINGTALK_CHAT: ChatPlatform = {
  id: "dingtalk",
  name: "DingTalk",
  ids: { message: DINGTALK_MESSAGE_RE, chat: DINGTALK_CHAT_RE, thread: DINGTALK_MESSAGE_RE },
  capabilities: DINGTALK_CAPABILITIES,
  positionsMayTie: true,
  replyCommand: (m, inThread) => "shikigami dingtalk reply -- --message-id " + quote(String(m.message_id)) + (inThread ? " --reply-in-thread" : "") +
    " --content '…' --yes   (dws asks for --yes on every send: add it once your user is fine with you answering)",
  source: dingtalkChatSource,
};
