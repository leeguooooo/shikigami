import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { platformDir } from "../../wake.ts";
import type { CliRun, Message } from "../types.ts";
import { ACCOUNT } from "./chat.ts";

export type RequestX = (url: URL, init: RequestInit) => Promise<Response>;
type Json = Record<string, unknown>;
const object = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === "string" && ACCOUNT.test(v);
class Failure {
  constructor(readonly reason: "account" | "token" | "limited" | "response" | "backlog" | "network") {}
}

// Never pass the user's access token on the command line or to a browser subprocess.
function credential(env: NodeJS.ProcessEnv): string {
  try {
    const fd = openSync(join(platformDir(env, "xdm"), "token"), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const file = fstatSync(fd);
      if (!file.isFile() || file.uid !== process.getuid?.() || (file.mode & 0o077) !== 0 || file.size > 8192) throw new Failure("token");
      const token = readFileSync(fd, "utf8").trim();
      if (/^[\x21-\x7e]+$/.test(token)) return token;
    } finally { closeSync(fd); }
  } catch { /* keep file and token details out of the log */ }
  throw new Failure("token");
}

export function inboxRunner(env: NodeJS.ProcessEnv, request: RequestX = fetch): CliRun {
  return async ([verb, account, since]) => {
    try {
      if (!id(account) || !["verify", "inbox"].includes(verb)) throw new Failure("account");
      const token = credential(env);
      const signal = AbortSignal.timeout(30_000);
      async function get(url: URL): Promise<Json> {
        const res = await request(url, { method: "GET", redirect: "error", signal, headers: { Authorization: "Bearer " + token } });
        if (!res.ok) throw new Failure(res.status === 401 || res.status === 403 ? "token" : res.status === 429 ? "limited" : "network");
        const body: unknown = await res.json();
        if (!object(body) || body.errors !== undefined) throw new Failure("response");
        return body;
      }
      const me = (await get(new URL("https://api.x.com/2/users/me"))).data;
      if (!object(me) || me.id !== account) throw new Failure("account");
      if (verb === "verify") return { code: 0, stdout: "[]", stderr: "" };
      const from = Date.parse(since);
      if (!Number.isFinite(from)) throw new Failure("response");
      const url = new URL("https://api.x.com/2/dm_events");
      url.searchParams.set("event_types", "MessageCreate");
      url.searchParams.set("dm_event.fields", "created_at,dm_conversation_id,event_type,text,id");
      url.searchParams.set("expansions", "sender_id");
      url.searchParams.set("max_results", "100");
      const messages = new Map<string, Message>(), pages = new Set<string>();
      for (;;) {
        const page = await get(url);
        const meta = page.meta;
        if (!object(meta)) throw new Failure("response");
        const events = page.data ?? (meta.result_count === 0 ? [] : null);
        if (!Array.isArray(events) || events.length !== meta.result_count) throw new Failure("response");
        let older = false;
        for (const event of events) {
          if (!object(event) || event.event_type !== "MessageCreate" || !id(event.id) || !id(event.sender_id)
            || typeof event.created_at !== "string" || typeof event.dm_conversation_id !== "string"
            || !/^\d{1,20}(-\d{1,20})?$/.test(event.dm_conversation_id)
            || (event.text !== undefined && typeof event.text !== "string")) throw new Failure("response");
          const at = Date.parse(event.created_at);
          if (!Number.isFinite(at)) throw new Failure("response");
          if (at < from) { older = true; continue; }
          if (event.sender_id === account) continue;
          messages.set(event.id, {
            message_id: "dm-" + event.id, chat_id: account, msg_type: "text", deleted: false,
            content: "[X DM " + event.dm_conversation_id + "]\n" + (event.text || "[media]"),
            sender: { id: event.sender_id }, reply_to: null, thread_id: null, time: at, message_position: at,
          });
        }
        const next = meta.next_token;
        if (older || next === undefined) break;
        // Never commit the newest page without older unread messages.
        if (typeof next !== "string" || !next || pages.has(next) || pages.size >= 9) throw new Failure("backlog");
        pages.add(next);
        url.searchParams.set("pagination_token", next);
      }
      return { code: 0, stdout: JSON.stringify([...messages.values()]), stderr: "" };
    } catch (error) {
      return { code: 1, stdout: "", stderr: error instanceof Failure ? error.reason : "network" };
    }
  };
}
