// Whom the user trusts: what they ask for may be agreed to and done without asking the user first. Chosen on the
// on-call tab, separately for Lark and WeChat. Everybody else stays limited.
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { LarkMessage } from "./chat.ts";

type Named = Record<string, { name: string; at: number }>;
export type Trusted = {
  /** The user's account it was chosen for. */
  owner: string;
  /** People (open_id, wxid) and chats: in a trusted chat everybody counts. */
  people: Named;
  /** Everybody of the user's own organisation in Lark. */
  all?: { tenant: string; at: number };
  /** People and chats that `all` does not cover. */
  except?: Named;
};
export const TRUSTED = "trusted";
/** Stands for everybody of the user's organisation. */
export const EVERYBODY = "*";

/** Judged by account and organisation, never by name. Bots are not people. */
export function trusts(t: Trusted | null, chat: string, m: LarkMessage): boolean {
  const from = m.sender?.id, own = (x: Named | undefined, id: string) => x !== undefined && Object.hasOwn(x, id);
  if (t === null || from === undefined || (m.sender as { sender_type?: string }).sender_type === "app") return false;
  if (own(t.people, from)) return true;
  if (own(t.except, from)) return false;
  if (own(t.people, chat)) return true;
  const tenant = (m.sender as { tenant_key?: string }).tenant_key;
  return t.all !== undefined && !own(t.except, chat) && tenant !== undefined && tenant === t.all.tenant;
}

/** For the group commands, which run outside the on-call service. Anything unreadable trusts nobody. */
export function readTrusted(env: NodeJS.ProcessEnv, owner: string | null | undefined): Trusted | null {
  const path = join(env.SHIKIGAMI_HOME || join(env.HOME || homedir(), ".shikigami"), "oncall", "desk.sqlite");
  if (!owner || !existsSync(path)) return null;
  try {
    const db = new Database(path, { readonly: true });
    try {
      const row = db.query("select v from local where k=?").get(TRUSTED) as { v: string } | null;
      const saved = row === null ? null : JSON.parse(row.v) as Trusted | null;
      return saved?.owner === owner ? saved : null;
    } finally { db.close(); }
  } catch { return null; }
}
