// Name the Rex session and tab after the chat their agent follows (docs/lark.md). Without Rex nothing happens.
import { spawnSync } from "node:child_process";

/** True when this process runs in a Rex pane. */
export const inRex = (env: NodeJS.ProcessEnv): boolean => (env.REX_BLOCK ?? "") !== "";

/** Name only the caller's own tab; the session keeps its name. */
export function nameRexTab(label: string, env: NodeJS.ProcessEnv): void {
  if (inRex(env)) spawnSync("rex", ["window", "rename", "--autostart=false", "--timeout", "3s", "--", label], { env, stdio: "ignore", timeout: 5_000 });
}

/** Best effort: a label is a convenience, so a missing or failing rex never reaches the caller. */
export function nameRexSession(label: string, env: NodeJS.ProcessEnv): boolean {
  const name = label.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!inRex(env) || name === "") return false;
  try {
    // Without a target rex takes the session and window (shown as a tab) that hold REX_BLOCK, which are the caller's own.
    const rex = (...args: string[]) => spawnSync("rex", args, { env, encoding: "utf8", timeout: 5_000 });
    const rename = (what: string) => rex(what, "rename", "--autostart=false", "--timeout", "3s", "--", [...name].slice(0, 60).join("")).status === 0;
    if (!rename("window")) return false;
    // Several tabs are one project: its session name must not follow whichever chat spoke last.
    const seen = rex("session", "inspect", "--autostart=false", "--timeout", "3s", "--json");
    const windows = (JSON.parse(seen.stdout) as { windows?: unknown[] }).windows;
    return windows?.length === 1 ? rename("session") : true;
  } catch { return false; }
}
