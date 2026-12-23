// People the user trusts: what they ask for may be agreed to and done without asking the user first. Chosen on the
// on-call tab, separately for Lark and WeChat. Everybody else stays limited.
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** `owner`: the user's account it was chosen for. Keys: open_id in Lark, wxid in WeChat. */
export type Trusted = { owner: string; people: Record<string, { name: string; at: number }> };
export const TRUSTED = "trusted";

/** For the group commands, which run outside the on-call service. Anything unreadable trusts nobody. */
export function trustedPeople(env: NodeJS.ProcessEnv, owner: string | null | undefined): ReadonlySet<string> {
  const path = join(env.SHIKIGAMI_HOME || join(env.HOME || homedir(), ".shikigami"), "oncall", "desk.sqlite");
  if (!owner || !existsSync(path)) return new Set();
  try {
    const db = new Database(path, { readonly: true });
    try {
      const row = db.query("select v from local where k=?").get(TRUSTED) as { v: string } | null;
      const saved = row === null ? null : JSON.parse(row.v) as Trusted | null;
      return new Set(saved?.owner === owner ? Object.keys(saved.people) : []);
    } finally { db.close(); }
  } catch { return new Set(); }
}
