// Name the Rex terminal session after the chat its agent follows (docs/lark.md). Without Rex nothing happens.
import { spawnSync } from "node:child_process";

/** True when this process runs in a Rex pane. */
export const inRex = (env: NodeJS.ProcessEnv): boolean => (env.REX_BLOCK ?? "") !== "";

/** Best effort: a label is a convenience, so a missing or failing rex never reaches the caller. */
export function nameRexSession(label: string, env: NodeJS.ProcessEnv): boolean {
  const name = label.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!inRex(env) || name === "") return false;
  try {
    // Without a SESSION argument rex takes the session that holds REX_BLOCK, which is the caller's own.
    return spawnSync("rex", ["session", "rename", "--autostart=false", "--timeout", "3s", "--", [...name].slice(0, 60).join("")], { env, stdio: "ignore", timeout: 5_000 }).status === 0;
  } catch { return false; }
}
