// Slack messages for message wake (src/wake.ts), read through the Slack Web API with your own user token.
//
// There is no Slack CLI to drive, so the "CLI" here is the Web API itself: a CliRun whose first argument is the
// method (conversations.history) and the rest key=value parameters. The token lives in a file of its own
// (~/.config/shikigami/slack-token, or OCS_SLACK_TOKEN_FILE), never in argv, the environment of children or a log.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Capabilities, ChatError, ChatPlatform, ChatResult, ChatSource, CliResult, CliRun, Message } from "../types.ts";

/** Channel (C…), private group (G…) or direct message (D…). */
export const SLACK_CHAT_RE = /^[CDG][A-Z0-9]{6,20}$/;
export const SLACK_TS_RE = /^\d{9,11}\.\d{6}$/;
/** A message: its channel and its ts ("C0123ABCD/1712345678.123456"); a ts is only unique within a channel. */
export const SLACK_MESSAGE_RE = /^[CDG][A-Z0-9]{6,20}\/\d{9,11}\.\d{6}$/;
export const SLACK_USER_RE = /^[UW][A-Z0-9]{6,20}$/;

export const SLACK_CAPABILITIES: Capabilities = {
  tasks: false, groups: false, attachments: false, commentImages: false,
  wake: true, threads: true, reactions: false, party: false,
};

const API = "https://slack.com/api/";
const LIMIT = 200;
const MAX_PAGES = 5;

export const slackId = (chat: string, ts: string) => chat + "/" + ts;
export function splitSlackId(id: string): { chat: string; ts: string } | null {
  if (!SLACK_MESSAGE_RE.test(id)) return null;
  const [chat, ts] = id.split("/") as [string, string];
  return { chat, ts };
}
/** A ts as whole microseconds: exact in a double (1.7e15 < 2^53), unlike the float seconds. */
export function tsPosition(ts: string): number {
  const [s, f] = ts.split(".");
  return Number(s) * 1_000_000 + Number((f ?? "0").padEnd(6, "0").slice(0, 6));
}

export function slackTokenPath(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.OCS_SLACK_TOKEN_FILE;
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) ? explicit : null;
  const path = join(env.HOME || homedir(), ".config", "shikigami", "slack-token");
  return existsSync(path) ? path : null;
}

/** The Web API as a CliRun: `["conversations.history", "channel=C…", "limit=200"]`. Exit 0 = {"ok":true}. */
export function slackRunner(tokenFile: string, fetchImpl: typeof fetch = fetch, timeoutMs = 30_000): CliRun {
  return async (args): Promise<CliResult> => {
    const [method, ...params] = args;
    if (method === undefined || !/^[a-z]+(\.[A-Za-z]+)+$/.test(method)) return { code: 2, stdout: "", stderr: "not a Slack API method: " + String(method) };
    let token: string;
    try { token = readFileSync(tokenFile, "utf8").trim(); } catch { return { code: 1, stdout: JSON.stringify({ ok: false, error: "not_authed" }), stderr: "" }; }
    const body = new URLSearchParams();
    for (const p of params) { const i = p.indexOf("="); if (i > 0) body.append(p.slice(0, i), p.slice(i + 1)); }
    try {
      const res = await fetchImpl(API + method, {
        method: "POST", body, signal: AbortSignal.timeout(timeoutMs),
        headers: { authorization: "Bearer " + token, "content-type": "application/x-www-form-urlencoded; charset=utf-8" },
      });
      const text = await res.text();
      if (res.status === 429) return { code: 1, stdout: JSON.stringify({ ok: false, error: "ratelimited", retry_after: Number(res.headers.get("retry-after") ?? 0) }), stderr: "" };
      let ok = false;
      try { ok = (JSON.parse(text) as { ok?: unknown }).ok === true; } catch { /* not JSON */ }
      return { code: ok ? 0 : 1, stdout: text, stderr: ok ? "" : "HTTP " + res.status };
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      return { code: timedOut ? null : 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
    }
  };
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
/** A person has to fix these: the token, its scopes or the app's installation. */
const AUTH = /^(not_authed|invalid_auth|token_revoked|token_expired|account_inactive|missing_scope|no_permission|not_allowed_token_type|ekm_access_denied|team_access_not_granted|org_login_required)$/;

export function slackJson(result: CliResult): ChatResult<Json> {
  let value: unknown = null;
  try { value = JSON.parse(result.stdout); } catch { /* below */ }
  if (result.code === 0 && isObject(value) && value.ok === true) return { ok: true, value };
  const code = isObject(value) && typeof value.error === "string" ? value.error : "";
  const error: ChatError = {
    type: result.code === null ? "timeout" : "slack", subtype: code, exit: result.code,
    message: (code || result.stderr || result.stdout).slice(0, 300), auth: AUTH.test(code),
  };
  return { ok: false, error };
}

/** Message subtypes that are someone writing; every other subtype is the channel talking about itself. */
const WRITTEN = new Set(["", "thread_broadcast", "file_share", "me_message", "bot_message"]);

export function toSlackMessage(raw: Json, chat: string, threadOfSelf = false): Message | null {
  const ts = typeof raw.ts === "string" ? raw.ts : "";
  if (!SLACK_TS_RE.test(ts)) return null;
  const subtype = typeof raw.subtype === "string" ? raw.subtype : "";
  const threadTs = typeof raw.thread_ts === "string" && SLACK_TS_RE.test(raw.thread_ts) ? raw.thread_ts : null;
  const profile = isObject(raw.user_profile) ? raw.user_profile : {};
  const name = [profile.display_name, profile.real_name, raw.username].find((v) => typeof v === "string" && v !== "") as string | undefined;
  const position = tsPosition(ts);
  return {
    message_id: slackId(chat, ts),
    chat_id: chat,
    content: typeof raw.text === "string" ? raw.text : "",
    msg_type: WRITTEN.has(subtype) ? "text" : "system",
    deleted: subtype === "tombstone" || subtype === "message_deleted",
    sender: { id: typeof raw.user === "string" ? raw.user : typeof raw.bot_id === "string" ? raw.bot_id : undefined, name, sender_type: typeof raw.bot_id === "string" ? "bot" : "user" },
    // Slack has no quotes: an answer is a reply in the message's thread.
    reply_to: null,
    // Every message can grow a thread: a lookup gives a message its own thread so the poller reads its replies.
    thread_id: threadTs !== null ? slackId(chat, threadTs) : threadOfSelf ? slackId(chat, ts) : null,
    message_position: position,
    thread_message_position: position,
    time: Math.floor(position / 1000),
  };
}

/** Display names by user id, kept for the poller's lifetime (history rows carry only the id). */
const names = new Map<string, string>();

/** Fill in sender names with users.info (users:read); a failure keeps the id, which the wake note shows instead. */
async function withNames(run: CliRun, messages: Message[]): Promise<Message[]> {
  for (const m of messages) {
    const id = m.sender?.id;
    if (m.sender === undefined || m.sender.name || typeof id !== "string" || !SLACK_USER_RE.test(id)) continue;
    if (!names.has(id)) {
      const r = slackJson(await run(["users.info", "user=" + id]));
      const user = r.ok && isObject(r.value.user) ? r.value.user : null;
      const profile = user !== null && isObject(user.profile) ? user.profile : {};
      const name = [profile.display_name, profile.real_name, user?.real_name, user?.name].find((v) => typeof v === "string" && v !== "");
      if (typeof name !== "string") continue;
      names.set(id, name);
    }
    m.sender = { ...m.sender, name: names.get(id) };
  }
  return messages;
}

function rawMessages(value: Json): Json[] {
  return Array.isArray(value.messages) ? value.messages.filter(isObject) : [];
}

/** All pages of a cursor-paged method (at most MAX_PAGES); `hasMore` when pages were left unread. */
async function paged(run: CliRun, method: string, params: string[]): Promise<ChatResult<{ messages: Json[]; hasMore: boolean }>> {
  const all: Json[] = [];
  let cursor = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = slackJson(await run([method, ...params, "limit=" + LIMIT, ...(cursor !== "" ? ["cursor=" + cursor] : [])]));
    if (!r.ok) return r;
    all.push(...rawMessages(r.value));
    const meta = isObject(r.value.response_metadata) ? r.value.response_metadata : {};
    cursor = typeof meta.next_cursor === "string" ? meta.next_cursor : "";
    if (cursor === "" || r.value.has_more === false) return { ok: true, value: { messages: all, hasMore: false } };
  }
  return { ok: true, value: { messages: all, hasMore: true } };
}

const byPosition = (a: Message, b: Message) => Number(a.message_position) - Number(b.message_position);

/** One message by id: from the channel, or (a reply in a thread) from its thread. */
async function one(run: CliRun, id: string): Promise<ChatResult<Message | null>> {
  const parts = splitSlackId(id);
  if (parts === null) return { ok: true, value: null };
  const window = ["channel=" + parts.chat, "oldest=" + parts.ts, "latest=" + parts.ts, "inclusive=true"];
  // history holds top-level messages only. replies takes the ts of a root or of any reply and always puts the
  // thread's root first, so it gets room for the root plus the message itself.
  const calls = [["conversations.history", ...window, "limit=1"], ["conversations.replies", ...window, "ts=" + parts.ts, "limit=10"]];
  for (const call of calls) {
    const method = call[0];
    const r = slackJson(await run(call));
    if (!r.ok) {
      // A ts outside any thread: replies answers thread_not_found, which only means "not here".
      if (method === "conversations.replies" && r.error.subtype === "thread_not_found") return { ok: true, value: null };
      return r;
    }
    const hit = rawMessages(r.value).find((m) => m.ts === parts.ts);
    if (hit !== undefined) return { ok: true, value: toSlackMessage(hit, parts.chat, true) };
  }
  return { ok: true, value: null };
}

export function slackChatSource(run: CliRun): ChatSource {
  return {
    lookup: async (_as, ids) => {
      const found: Message[] = [];
      for (const id of ids) {
        const r = await one(run, id);
        if (!r.ok) return r;
        if (r.value !== null) found.push(r.value);
      }
      return { ok: true, value: found };
    },
    chatMode: async (_as, chat) => {
      const r = slackJson(await run(["conversations.info", "channel=" + chat]));
      if (!r.ok) return r;
      const channel = isObject(r.value.channel) ? r.value.channel : {};
      return { ok: true, value: channel.is_im === true ? "p2p" : "group" };
    },
    listChat: async (_as, chat, start) => {
      const oldest = (Math.max(0, Date.parse(start)) / 1000).toFixed(6);
      const r = await paged(run, "conversations.history", ["channel=" + chat, "oldest=" + oldest]);
      if (!r.ok) return r;
      const messages = r.value.messages.map((m) => toSlackMessage(m, chat)).filter((m): m is Message => m !== null).sort(byPosition);
      return { ok: true, value: { messages: await withNames(run, messages), hasMore: r.value.hasMore } };
    },
    listThread: async (_as, thread, chat) => {
      const parts = splitSlackId(thread);
      if (parts === null) return { ok: true, value: [] };
      const r = await paged(run, "conversations.replies", ["channel=" + chat, "ts=" + parts.ts]);
      if (!r.ok) return r.error.subtype === "thread_not_found" ? { ok: true, value: [] } : r;
      // The first message is the thread's root, not a reply.
      const messages = r.value.messages.filter((m) => m.ts !== parts.ts).map((m) => toSlackMessage(m, chat)).filter((m): m is Message => m !== null).sort(byPosition);
      return { ok: true, value: await withNames(run, messages) };
    },
  };
}

const quote = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";

export const SLACK_CHAT: ChatPlatform = {
  id: "slack",
  name: "Slack",
  ids: { message: SLACK_MESSAGE_RE, chat: SLACK_CHAT_RE, thread: SLACK_MESSAGE_RE },
  capabilities: SLACK_CAPABILITIES,
  replyCommand: (m) => "shikigami slack reply -- --reply-to " + quote(String(m.message_id)) + " --text '…'",
  source: slackChatSource,
};
