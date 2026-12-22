// Which of the owner's Lark messages an agent sent (docs/lark.md, "Learning how you write").
//
// Agents send under the owner's account, so Lark itself cannot tell them from typed ones. Every send through
// larkCliRunner lands here, whatever command made it. No text is kept: the id when Lark gave one, and a hash of
// the text for sends whose answer has no usable id (lark-cli-ext) or was lost.
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ocsHome } from "../../store.ts";

const HASH_WINDOW_MS = 10 * 60_000;
const logPath = (env: NodeJS.ProcessEnv) => join(ocsHome(env), "lark", "agent-sent.jsonl");

/** Same text in the send and in the listing: mention tags read back as @name. */
export function textHash(text: string): string {
  const plain = text.replace(/<at\b[^>]*>(.*?)<\/at>/g, "@$1").replace(/@+/g, "@").replace(/\s+/g, " ").trim();
  return createHash("sha256").update(plain).digest("hex").slice(0, 20);
}

/** Never throws: losing a record must not turn a sent message into a failed send. */
export function recordSent(env: NodeJS.ProcessEnv, sent: { ids?: readonly string[]; text?: string }, now = Date.now()): void {
  try {
    const ids = (sent.ids ?? []).filter((id) => /^om_[A-Za-z0-9]{1,128}$/.test(id));
    if (ids.length === 0 && !sent.text) return;
    if (process.env.NODE_ENV === "test" && !env.OCS_HOME) return; // bun test never writes to the real home
    mkdirSync(join(ocsHome(env), "lark"), { recursive: true, mode: 0o700 });
    appendFileSync(logPath(env), JSON.stringify({ at: now, ...(ids.length > 0 ? { ids } : {}), ...(sent.text ? { h: textHash(sent.text) } : {}) }) + "\n", { mode: 0o600 });
  } catch { /* the message is out either way */ }
}

/** The text a lark-cli / lark-cli-ext call sends; undefined when the call sends nothing. */
export function sendingText(args: readonly string[]): string | undefined {
  const im = args[0] === "im" && (args[1] === "+messages-send" || args[1] === "+messages-reply");
  if ((!im && args[0] !== "send-chat" && args[0] !== "send-person") || args.includes("--dry-run")) return undefined;
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : args.find((a) => a.startsWith(name + "="))?.slice(name.length + 1);
  };
  const content = flag("--content");
  if (content !== undefined) {
    try { const text = (JSON.parse(content) as { text?: unknown }).text; if (typeof text === "string") return text; } catch { /* not a text message */ }
  }
  return flag("--text") ?? flag("--markdown") ?? "";
}

/** Record a finished call. Only an explicit "ok": false means nothing went out. */
export function recordCall(env: NodeJS.ProcessEnv, args: readonly string[], output: string): void {
  const text = sendingText(args);
  if (text === undefined || /"ok"\s*:\s*false/.test(output)) return;
  recordSent(env, { ids: /"message_id"\s*:\s*"(om_[A-Za-z0-9]{1,128})"/.exec(output)?.slice(1, 2) ?? [], text });
}

export interface SentLog { since: number | null; has: (id: string, text: string, at: number | null) => boolean }

export function readSent(env: NodeJS.ProcessEnv): SentLog {
  const ids = new Set<string>();
  const hashes = new Map<string, number[]>();
  let since: number | null = null;
  let raw = "";
  try { raw = readFileSync(logPath(env), "utf8"); } catch { /* nothing recorded yet */ }
  for (const line of raw.split("\n")) {
    try {
      const r = JSON.parse(line) as { at: number; ids?: string[]; h?: string };
      since = Math.min(since ?? r.at, r.at);
      for (const id of r.ids ?? []) ids.add(id);
      if (r.h !== undefined) hashes.set(r.h, [...(hashes.get(r.h) ?? []), r.at]);
    } catch { /* blank or torn line */ }
  }
  return { since, has: (id, text, at) => ids.has(id) || (at !== null && (hashes.get(textHash(text)) ?? []).some((t) => Math.abs(t - at) < HASH_WINDOW_MS)) };
}
