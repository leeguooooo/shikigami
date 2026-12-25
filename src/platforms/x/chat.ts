// X (x.com) for message wake (src/wake.ts): replies to the user's posts and mentions of them. No direct messages.
//
// A chat is the signed-in account, a message is a post id. Positions are the times X lists them by, in milliseconds.
import type { Capabilities, ChatPlatform, ChatResult, ChatSource, CliResult, CliRun, Message } from "../types.ts";

export const X_ID_RE = /^\d{1,20}$/;
/** A post, or what a session watches when it is not one post: "mentions", "mentions-<handle>". */
export const X_MESSAGE_RE = /^(?:\d{1,20}|mentions(?:-[a-z0-9_]{1,20})?)$/;
export const X_HANDLE_RE = /^@?[A-Za-z0-9_]{1,20}$/;

export const X_CAPABILITIES: Capabilities = {
  tasks: false, groups: false, attachments: false, commentImages: false,
  wake: true, threads: false, party: false,
};

type Json = Record<string, unknown>;
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const line = (v: unknown, n: number): string => text(v).replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim().slice(0, n);

/** The post an id or a link means. */
export function postId(given: string): string | null {
  const id = /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[A-Za-z0-9_]{1,20}(?:\/web)?\/status\/(\d{1,20})(?:[/?#].*)?$/.exec(given)?.[1] ?? given;
  return X_ID_RE.test(id) ? id : null;
}

export function toXMessage(post: Json, account: string): Message | null {
  const id = text(post.id), at = Number(post.at), handle = text(post.handle);
  if (!X_ID_RE.test(id) || !Number.isSafeInteger(at) || at <= 0) return null;
  const to = postId(text(post.reply_to)), who = X_HANDLE_RE.test(handle) ? "@" + handle : "?", name = line(post.name, 60);
  return {
    message_id: id, chat_id: account, msg_type: "text", deleted: false,
    content: [(to === null ? "Mention" : "Reply to https://x.com/i/status/" + to) + ", https://x.com/i/status/" + id, "", text(post.text)].join("\n"),
    // The handle is always shown: a display name is free text and may be somebody else's.
    sender: { id: text(post.author) || undefined, name: name === "" ? who : name + " (" + who + ")" },
    reply_to: to, thread_id: null, message_position: at, time: at, handle: handle.toLowerCase(),
    message_app_link: "https://x.com/i/status/" + id,
  };
}

export function xJson(result: CliResult): ChatResult<Json> {
  let v: Json = {};
  try { v = JSON.parse(result.stdout) as Json; } catch { /* below */ }
  if (result.code === 0) return { ok: true, value: v };
  const reason = text(v.error) || "open";
  return { ok: false, error: { type: "x", subtype: reason, message: reason + (v.stopped === true ? "; stopped" : ""), exit: result.code, auth: v.stopped === true } };
}

export function xChatSource(run: CliRun): ChatSource {
  return {
    // Whoever watches or replies records the position; a look for one post is a look too many.
    lookup: async () => ({ ok: true, value: [] }),
    // Never "p2p": everybody can write here.
    chatMode: async () => ({ ok: true, value: "group" }),
    listChat: async (_as, chat) => {
      const r = xJson(await run(["mentions", chat]));
      if (!r.ok) return r;
      // Not the time to look: nothing was read, so nothing may count as read.
      if (r.value.skipped === true) return { ok: true, value: { messages: [], hasMore: true } };
      const messages = (Array.isArray(r.value.posts) ? r.value.posts as Json[] : []).map((p) => toXMessage(p, chat)).filter((m): m is Message => m !== null);
      return { ok: true, value: { messages: messages.sort((a, b) => Number(a.message_position) - Number(b.message_position)), hasMore: false } };
    },
    listThread: async () => ({ ok: true, value: [] }),
  };
}

export const X_CHAT: ChatPlatform = {
  id: "x",
  name: "X",
  ids: { message: X_MESSAGE_RE, chat: X_ID_RE, thread: /^(?!)$/ },
  capabilities: X_CAPABILITIES,
  positionsMayTie: true,
  matches: (match, m) => match.from === undefined || m.handle === match.from.replace(/^@/, "").toLowerCase(),
  replyCommand: (m) => "shikigami x reply -- --reply-to " + String(m.message_id) + " --text '…'",
  source: xChatSource,
};
