// The buttons on the on-call screen: open the session behind a chat in Rex, or the chat itself in Lark.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CHAT_ID_RE } from "./chat.ts";

export type Target =
  /** The Rex pane of the session that follows a group. */
  | { kind: "pane"; block: string }
  /** The latest background run that drafted for a chat. */
  | { kind: "run"; run: string; name: string }
  | { kind: "chat"; chat: string };
export interface Button { line: number; from: number; to: number; target: Target }
/** Runs a command; null when it failed. */
export type Exec = (...command: string[]) => Promise<string | null>;
export type Outcome = "ok" | "gone" | "blocked";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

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

/** Tabs opened for a run, so a second click goes back to the same one. */
const opened = new Map<string, string>();

export async function jump(target: Target, run: Exec = exec): Promise<Outcome> {
  if (target.kind === "chat") {
    if (!CHAT_ID_RE.test(target.chat)) return "gone";
    const link = chatLink(target.chat);
    return (await run("open", "lark" + link)) !== null || (await run("open", "https" + link)) !== null ? "ok" : "gone";
  }
  if (target.kind === "pane") return show(target.block, run);
  const before = opened.get(target.run);
  if (before !== undefined) {
    const again = await show(before, run);
    if (again !== "gone") return again;
  }
  const out = await run("ocs", "status", target.run);
  if (out === null) return "gone";
  const status = JSON.parse(out) as { host?: string; session?: string; cwd?: string };
  if (status.host !== "codex" || !UUID.test(status.session ?? "") || !status.cwd) return "gone";
  // A copy: the receiver may resume the original at any moment, and two writers would mix.
  const tab = await run("rex", "run", "--json", "--interactive", "--cwd", status.cwd, "--", "codex", "fork", status.session!);
  if (tab === null) return "gone";
  const made = JSON.parse(tab) as { window_id: string; block_ids?: string[] };
  const block = made.block_ids?.[0];
  if (block !== undefined) {
    opened.set(target.run, block);
    await run("rex", "window", "rename", made.window_id, "-s", block, "--", target.name);
  }
  return "ok";
}
