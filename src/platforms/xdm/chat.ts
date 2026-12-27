// Separate platform and state: no private event can route to a public X watch or reply.
import type { ChatPlatform, Message } from "../types.ts";

export const ACCOUNT = /^[1-9]\d{0,19}$/;
export const XDM: ChatPlatform = {
  id: "xdm", name: "X DM",
  ids: { message: /^inbox-[1-9]\d{0,19}$/, chat: ACCOUNT, thread: /^(?!)$/ },
  capabilities: { tasks: false, groups: false, attachments: false, commentImages: false, wake: true, threads: false, party: false },
  positionsMayTie: true,
  replyCommand: () => "https://x.com/messages",
  source: (run) => ({
    lookup: async () => ({ ok: true, value: [] }),
    chatMode: async () => ({ ok: true, value: "group" }),
    listThread: async () => ({ ok: true, value: [] }),
    listChat: async (_, chat, start) => {
      const r = await run(["inbox", chat, start]);
      if (r.code !== 0) {
        const reason = r.stderr;
        return { ok: false, error: { type: "xdm", subtype: reason, message: reason, auth: reason === "token" || reason === "account" } };
      }
      return { ok: true, value: { messages: JSON.parse(r.stdout) as Message[], hasMore: false } };
    },
  }),
};
