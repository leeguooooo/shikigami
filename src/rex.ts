// Name the Rex session and tab after the chat their agent follows (docs/lark.md). Without Rex nothing happens.
import { spawnSync } from "node:child_process";

/** True when this process runs in a Rex pane. */
export const inRex = (env: NodeJS.ProcessEnv): boolean => (env.REX_BLOCK ?? "") !== "";

/** Best effort: a label is a convenience, so a missing or failing rex never reaches the caller. */
export function nameRexSession(label: string, env: NodeJS.ProcessEnv): boolean {
  const name = label.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!inRex(env) || name === "") return false;
  try {
    // Without a target rex takes the session and window (shown as a tab) that hold REX_BLOCK, which are the caller's own.
    return ["session", "window"].map((what) =>
      spawnSync("rex", [what, "rename", "--autostart=false", "--timeout", "3s", "--", [...name].slice(0, 60).join("")], { env, stdio: "ignore", timeout: 5_000 }).status === 0).every(Boolean);
  } catch { return false; }
}
