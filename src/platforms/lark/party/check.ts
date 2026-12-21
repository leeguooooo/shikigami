export { checkProfile, slopHits } from "../../../chat-check.ts";
import { parseLarkJson, type LarkMessage, type LarkRun } from "../chat.ts";

export async function recentOwn(run: LarkRun, chat: string, me: string): Promise<LarkMessage[]> {
  const listed = parseLarkJson(await run(["im", "+chat-messages-list", "--chat-id", chat, "--as", "user",
    "--order", "desc", "--page-size", "50", "--no-reactions", "--format", "json"]));
  if (!listed.ok || !Array.isArray(listed.data.messages)) throw new Error("Cannot check recent messages");
  return (listed.data.messages as LarkMessage[]).filter(m =>
    (!m.chat_id || m.chat_id === chat) && m.sender?.id === me && !m.deleted &&
    (!m.msg_type || m.msg_type === "text" || m.msg_type === "post") &&
    typeof m.content === "string" && m.content.trim()
  ).slice(0, 10).reverse();
}
