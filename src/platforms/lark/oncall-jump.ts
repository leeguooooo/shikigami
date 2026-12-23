// The buttons on the on-call screen: open the session behind a chat in Rex, or the chat itself in Lark.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CHAT_ID_RE } from "./chat.ts";
import type { Act } from "./oncall-controls.ts";

/** `app`: the chat app whose desk the button belongs to; Lark when absent. */
export type Target = { app?: "wechat" } & (
  /** The Rex pane of the session that follows a group. */
  | { kind: "pane"; block: string }
  /** The session for a covered chat; opened when there is none. */
  | { kind: "session"; chat: string; name: string }
  | { kind: "chat"; chat: string }
  /** The closed session of a group. */
  | { kind: "reopen"; owner: string; name: string }
  /** A switch on the tab itself. */
  | { kind: "act"; act: Act });
export interface Button { line: number; from: number; to: number; target: Target }
/** Runs a command; null when it failed. */
export type Exec = (...command: string[]) => Promise<string | null>;
export type Outcome = "ok" | "gone" | "blocked";

export const exec: Exec = async (...command) => {
  try {
    const p = Bun.spawn(command, { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 10_000 });
    const out = await new Response(p.stdout).text();
    return (await p.exited) === 0 ? out : null;
  } catch { return null; }
};

/** Left clicks in a chunk of terminal input (SGR mouse reports), 1-based. */
export function clicks(input: string): { column: number; row: number }[] {
  return [...input.matchAll(/\x1b\[<0;(\d+);(\d+)M/g)].map((m) => ({ column: Number(m[1]), row: Number(m[2]) }));
}

/** The button under a click. Long lines wrap, and a screen taller than the terminal has scrolled. */
export function hit(text: string, buttons: readonly Button[], at: { column: number; row: number }, columns: number, rows: number): Target | undefined {
  const heights = text.split("\n").map((l) => Math.max(1, Math.ceil(Bun.stringWidth(l) / columns)));
  const total = heights.reduce((a, b) => a + b, 0) + 1; // the cursor's own line
  let row = at.row + Math.max(0, total - rows);
  for (const [line, height] of heights.entries()) {
    if (row <= height) {
      const column = (row - 1) * columns + at.column;
      return buttons.find((b) => b.line === line && column >= b.from && column <= b.to)?.target;
    }
    row -= height;
  }
  return undefined;
}

/** The part after the scheme: `lark` opens the desktop app, `https` a page that offers it. */
function chatLink(chat: string, home = homedir()): string {
  let host = "larksuite.com";
  try { if (/"brand"\s*:\s*"feishu"/.test(readFileSync(join(home, ".lark-cli", "config.json"), "utf8"))) host = "feishu.cn"; } catch { /* the default */ }
  return "://applink." + host + "/client/chat/open?openChatId=" + encodeURIComponent(chat);
}

async function show(block: string, run: Exec): Promise<Outcome> {
  const out = await run("rex", "block", "inspect", block, "-s", block, "--json");
  if (out === null) return "gone";
  const found = JSON.parse(out) as { session_id: string; block: { window_id: string } };
  if ((await run("rex", "window", "focus", found.block.window_id, "-s", found.session_id)) === null) return "gone";
  // Another Rex session: only the app can switch to it, and it may refuse (Remote Control).
  return (await run("rex", "do", "session.select", "session_id=" + found.session_id, "window_id=" + found.block.window_id)) === null ? "blocked" : "ok";
}

export async function jump(target: Exclude<Target, { kind: "act" }>, session: (chat: string, name: string) => Promise<string | null>, run: Exec = exec, again: (owner: string, name: string) => Promise<string | null> = async () => null): Promise<Outcome> {
  if (target.kind === "chat") {
    if (!CHAT_ID_RE.test(target.chat)) return "gone";
    const link = chatLink(target.chat);
    return (await run("open", "lark" + link)) !== null || (await run("open", "https" + link)) !== null ? "ok" : "gone";
  }
  const block = target.kind === "pane" ? target.block : target.kind === "reopen" ? await again(target.owner, target.name) : await session(target.chat, target.name);
  return block === null ? "gone" : show(block, run);
}
