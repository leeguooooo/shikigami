export { checkProfile, slopHits } from "../../../chat-check.ts";
import { unmark } from "../mark.ts";
import { parseLarkJson, type LarkMessage, type LarkRun } from "../chat.ts";

/** The latest texts in the group: ours (oldest first, at most ten) and those of the other people (newest first). */
export async function recentTexts(run: LarkRun, chat: string, me: string): Promise<{ own: LarkMessage[]; others: string[]; mine: number; total: number }> {
  const listed = parseLarkJson(await run(["im", "+chat-messages-list", "--chat-id", chat, "--as", "user",
    "--order", "desc", "--page-size", "50", "--no-reactions", "--format", "json"]));
  if (!listed.ok || !Array.isArray(listed.data.messages)) throw new Error("Cannot check recent messages");
  const texts = (listed.data.messages as LarkMessage[]).filter(m =>
    (!m.chat_id || m.chat_id === chat) && m.sender?.id && (!m.sender.sender_type || m.sender.sender_type === "user") && !m.deleted &&
    (!m.msg_type || m.msg_type === "text" || m.msg_type === "post") &&
    typeof m.content === "string" && m.content.trim()
  ).map((m) => ({ ...m, content: unmark(m.content!) }));
  const last = texts.slice(0, 20);
  return { own: texts.filter((m) => m.sender!.id === me).slice(0, 10).reverse(), others: texts.filter((m) => m.sender!.id !== me).slice(0, 20).map((m) => m.content),
    mine: last.filter((m) => m.sender!.id === me).length, total: last.length };
}

const size = (text: string) => [...text.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim()].length;
/** Several times longer than what people write in this group (#47)? Needs a few messages to compare with. */
export function outOfScale(body: string, others: readonly string[]): { chars: number; usual: number } | null {
  if (others.length < 5) return null;
  const sizes = others.map(size).sort((a, b) => a - b), usual = sizes[Math.floor(sizes.length / 2)]!, chars = size(body);
  return chars > Math.max(/\p{Script=Han}/u.test(body) ? 60 : 160, 4 * usual) ? { chars, usual } : null;
}
