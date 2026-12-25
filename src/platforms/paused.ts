// "Pause everything" of on-call, for platforms that have no on-call of their own: while it is on, they send nothing either.
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Lark and WeChat each have the switch; one of them is enough. What cannot be read counts as paused. */
export function everythingPaused(env: NodeJS.ProcessEnv): boolean {
  const home = join(env.SHIKIGAMI_HOME || join(env.HOME || homedir(), ".shikigami"), "oncall");
  return [join(home, "desk.sqlite"), join(home, "wechat", "desk.sqlite")].some((path) => {
    if (!existsSync(path)) return false;
    try {
      const db = new Database(path, { readonly: true });
      try {
        const row = db.query("select v from local where k='paused'").get() as { v: string } | null;
        return row !== null && JSON.parse(row.v) !== null;
      } finally { db.close(); }
    } catch { return true; }
  });
}
