// dws output → core shapes (src/platforms/types.ts). Field names come from the dws message contract
// (im.message-list.v1) and the todo docs; todo output is not documented field by field, so every mapping
// accepts the spellings seen across dws versions. Not yet checked against a real account.
import type { Comment, Message, Task } from "../types.ts";

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : typeof v === "number" ? String(v) : undefined);
const first = (o: Json, keys: readonly string[]): unknown => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k]; return undefined; };

/** Milliseconds from seconds, milliseconds, ISO text or "YYYY-MM-DD HH:mm[:ss]" (DingTalk's zone, UTC+8, when none is given). */
export function toMs(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v;
  if (typeof v !== "string" || v.trim() === "") return null;
  const t = v.trim();
  if (/^\d+$/.test(t)) return toMs(Number(t));
  const naive = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(t);
  const parsed = naive ? Date.parse(naive[1] + "T" + naive[2] + (naive[3] ?? ":00") + "+08:00") : Date.parse(t);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toMessage(raw: Json): Message | null {
  const id = str(first(raw, ["messageId", "openMessageId", "openMsgId", "msgId"]));
  if (id === undefined) return null;
  const time = toMs(first(raw, ["createTime", "sendTime", "createAt", "createdAt", "timestamp"]));
  const quoted = isObject(raw.quotedMessage) ? raw.quotedMessage : undefined;
  const sender = isObject(raw.sender) ? raw.sender : undefined;
  const type = str(first(raw, ["messageType", "msgType", "type"]));
  const text = first(raw, ["text", "content", "markdown"]);
  return {
    message_id: id,
    chat_id: str(first(raw, ["conversationId", "openConversationId", "cid"])),
    content: typeof text === "string" ? text : isObject(text) && typeof text.text === "string" ? text.text : text === undefined ? "" : JSON.stringify(text),
    msg_type: type === undefined ? "text" : /system|notice|tip/i.test(type) ? "system" : type,
    deleted: raw.recalled === true || raw.deleted === true || raw.isRecalled === true,
    sender: {
      id: str(first(raw, ["senderId", "senderUserId", "senderOpenDingTalkId"])) ?? (sender && str(first(sender, ["userId", "openDingTalkId", "id"]))),
      name: str(first(raw, ["senderName", "senderNick"])) ?? (typeof raw.sender === "string" ? raw.sender : sender && str(first(sender, ["name", "nick"]))),
      sender_type: str(raw.senderType),
    },
    reply_to: (quoted && str(first(quoted, ["messageId", "openMessageId", "openMsgId", "msgId"]))) ?? str(raw.quotedMessageId) ?? null,
    thread_id: str(first(raw, ["threadId", "openConvThreadId", "topicId"])) ?? null,
    // DingTalk has no sequence number: order by send time (ChatPlatform.positionsMayTie).
    ...(time !== null ? { message_position: time, thread_message_position: time, time } : {}),
  };
}

/** Executor/participant ids in any of the shapes dws prints (strings, {userId}, comma lists). */
function people(v: unknown): string[] {
  if (typeof v === "string") return v.split(",").map((s) => s.trim()).filter((s) => s !== "");
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => (typeof x === "string" ? [x] : isObject(x) ? [str(first(x, ["userId", "id", "uid"]))].filter((s): s is string => s !== undefined) : []));
}

export function toTask(raw: Json): Task | null {
  const guid = str(first(raw, ["taskId", "id", "todoId", "bizId"]));
  if (guid === undefined) return null;
  const doneRaw = first(raw, ["done", "isDone", "finished", "status"]);
  const done = doneRaw === true || doneRaw === "true" || (typeof doneRaw === "string" && /^(done|completed|finished)$/i.test(doneRaw));
  const executors = people(first(raw, ["executorIds", "executors", "executorUserIds"]));
  const participants = people(first(raw, ["participantIds", "participants", "participantUserIds"]));
  const url = isObject(raw.detailUrl) ? str(first(raw.detailUrl, ["pcUrl", "appUrl"])) : str(first(raw, ["detailUrl", "url"]));
  const due = toMs(first(raw, ["dueTime", "due", "planFinishTime"]));
  return {
    guid,
    summary: str(first(raw, ["subject", "title", "summary"])) ?? "",
    description: str(first(raw, ["description", "desc", "content"])) ?? "",
    status: done ? "done" : "todo",
    ...(done ? { completed_at: toMs(first(raw, ["finishTime", "doneTime", "completedTime"])) ?? 0 } : {}),
    updated_at: String(toMs(first(raw, ["modifiedTime", "updateTime", "gmtModified"])) ?? ""),
    ...(url !== undefined ? { url } : {}),
    creator: { id: str(first(raw, ["creatorId", "creatorUserId"])) ?? (isObject(raw.creator) ? str(first(raw.creator, ["userId", "id"])) : undefined) },
    members: [
      ...executors.map((id) => ({ id, role: "assignee", type: "user" })),
      ...participants.map((id) => ({ id, role: "follower", type: "user" })),
    ],
    ...(due !== null ? { due } : {}),
  };
}

export function toComment(raw: Json): Comment | null {
  const id = str(first(raw, ["commentId", "id"]));
  if (id === undefined) return null;
  const creator = isObject(raw.creator) ? raw.creator : undefined;
  return {
    id,
    content: str(first(raw, ["content", "text", "comment"])) ?? "",
    created_at: toMs(first(raw, ["createdTime", "createTime", "gmtCreate", "createdAt"])) ?? 0,
    creator: { id: str(first(raw, ["creatorId", "userId", "creatorUserId"])) ?? (creator && str(first(creator, ["userId", "id"]))), type: "user" },
  };
}
