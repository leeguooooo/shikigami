// The buttons on the on-call screen: open the session behind a chat in Rex, or the chat itself in Lark.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ChatApp } from "../../i18n.ts";
import { thaw } from "../../live.ts";
import { ownRunner } from "../../own-process.ts";
import { cliRunner } from "../run.ts";
import type { CliResult } from "../types.ts";
import { CHAT_ID_RE } from "./chat.ts";
import type { Act } from "./oncall-controls.ts";
import { rexPath } from "./tabs.ts";

/** `app`: the chat app whose desk the button belongs to; Lark when absent. */
export type Target = { app?: Exclude<ChatApp, "lark">; account?: string } & (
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

/** Only what opens a tab may start Rex: whoever closed it did not ask for it again because on-call looks for one. */
export function rexArgs(args: readonly string[]): string[] {
  if (["run", "new"].includes(args[0] ?? "") || (args[0] === "session" && args[1] === "new")) return [...args];
  const dash = args.indexOf("--"), at = dash < 0 ? args.length : dash;
  return [...args.slice(0, at), "--autostart=false", ...args.slice(at)];
}
/** Rex answers for itself. A server that on-call or the app started would otherwise make macOS ask in their name
 * about all that runs in every tab (#351). */
export async function rexSays(args: readonly string[], env = process.env): Promise<CliResult | null> {
  const bin = rexPath(env);
  return bin === null ? null : ownRunner(bin, env, 10_000, cliRunner(bin, env, 10_000))(rexArgs(args));
}
async function rex(args: readonly string[]): Promise<string | null> {
  const r = await rexSays(args);
  return r?.code === 0 ? r.stdout : null;
}
export const exec: Exec = async (...command) => {
  try {
    if (command[0] === "rex") return await rex(command.slice(1));
    if (command[0] === "ocs" && command[1] === "dm") thaw(command[command.indexOf("--") + 1] ?? "");
    // Bun gives a program the settings this one was started with, not those it has now, unless they are named.
    const p = Bun.spawn(command, { env: process.env, stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 10_000, killSignal: "SIGKILL" });
    // What the program started may keep the output open long after it has ended itself: that is not waited for.
    let out = "";
    const words = new TextDecoder(), read = (async () => { for await (const chunk of p.stdout) out += words.decode(chunk, { stream: true }); })().catch(() => {});
    const code = await p.exited;
    await Promise.race([read, Bun.sleep(500)]);
    return code === 0 ? out : null;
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
export function chatLink(chat: string, home = homedir()): string {
  let host = "larksuite.com";
  try { if (/"brand"\s*:\s*"feishu"/.test(readFileSync(join(home, ".lark-cli", "config.json"), "utf8"))) host = "feishu.cn"; } catch { /* the default */ }
  return "://applink." + host + "/client/chat/open?openChatId=" + encodeURIComponent(chat);
}

export type RexClient = { client_id?: string; info?: { kind?: string; platform?: string; label?: string; version?: string }; principal?: { transport?: string; pid?: number }; connection_state?: string };
/** The apps in what `rex client ls --json` printed. */
export const appsOf = (out: string): RexClient[] => (JSON.parse(out) as { clients: RexClient[] }).clients.filter(c => c.info?.kind === "app" && c.connection_state === "connected");
/** Those that run on this Mac. The Rex of another computer that comes in over ssh looks local too: behind it is sshd, not the app. */
export async function appsHere(apps: RexClient[], run: Exec): Promise<RexClient[]> {
  const local = apps.filter(c => c.principal?.transport === "unix");
  if (local.length === 0) return [];
  const ps = await run("ps", "-o", "pid=,comm=", "-p", local.map(c => c.principal?.pid ?? 0).join(","));
  const here = new Set([...(ps ?? "").matchAll(/^\s*(\d+)\s+\/.*\.app\/Contents\/MacOS\/[^/]+$/gm)].map(m => Number(m[1])));
  return local.filter(c => here.has(c.principal?.pid ?? 0));
}
// Rex cannot infer a target with multiple apps. Keep explicit targets and single-app defaults.
async function clientArgs(run: Exec): Promise<string[]> {
  if (process.env.REX_CLIENT) return [];
  const out = await run("rex", "client", "ls", "--json");
  if (!out) return [];
  try {
    const apps = appsOf(out);
    let local = apps.filter(c => c.principal?.transport === "unix");
    if (local.length > 1) local = await appsHere(local, run);
    const id = local[0]?.client_id;
    if (apps.length > 1 && local.length === 1 && typeof id === "string" && id) return ["-C", id];
  } catch { /* Older Rex versions may return a different listing. */ }
  return [];
}

async function show(block: string, run: Exec): Promise<Outcome> {
  const out = await run("rex", "block", "inspect", block, "-s", block, "--json");
  if (out === null) return "gone";
  const found = JSON.parse(out) as { session_id: string; block: { window_id: string } };
  if ((await run("rex", "window", "focus", found.block.window_id, "-s", found.session_id)) === null) return "gone";
  // Another Rex session: only the app can switch to it, and it may refuse (Remote Control).
  return (await run("rex", ...await clientArgs(run), "do", "session.select", "session_id=" + found.session_id, "window_id=" + found.block.window_id)) === null ? "blocked" : "ok";
}

/** Brings a chat to the front. DingTalk, Telegram and WeChat can only be opened themselves. `wechat` opens the one that on-call works with. */
export async function openChat(app: ChatApp, chat: string, address: string | undefined, wechat: () => Promise<boolean>, run: Exec = exec): Promise<boolean> {
  const open = async (...what: string[]) => (await run("open", ...what)) !== null;
  switch (app) {
    case "wechat": return wechat();
    case "dingtalk": return (await open("-a", "DingTalk")) || open("-b", "dd.work.exclusive4antding");
    case "telegram": return (await open("-a", "Telegram")) || open("-a", "Telegram Desktop");
    case "slack": case "whatsapp": return address !== undefined && open(address);
    case "lark": return (await jump({ kind: "chat", chat }, async () => null, run)) === "ok";
    default: return false;
  }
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
