// How big a Claude session's context is right now, read from its own transcript: the input of the last model call
// (fresh + cache read + cache write). Every wake re-reads that much, so `shikigami lark status` shows it for long-lived
// wake targets. Read-only and best effort: anything unclear gives null and nothing is shown.
import { closeSync, constants, fstatSync, openSync, readdirSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CLAUDE_PROJECTS_DIR_ENV, readRecordTail } from "./seen-wakes.ts";

const TAIL_BYTES = 2 * 1024 * 1024;

const HEAD_BYTES = 2 * 1024 * 1024;

function contextOf(line: string): number | null {
  if (!line.includes('"usage"')) return null;
  let record: { type?: unknown; message?: { usage?: Record<string, unknown> } };
  try { record = JSON.parse(line) as typeof record; } catch { return null; }
  const u = record.type === "assistant" ? record.message?.usage : undefined;
  if (u === undefined || u === null || typeof u !== "object") return null;
  const n = (k: string) => (typeof u[k] === "number" ? (u[k] as number) : 0);
  const total = n("input_tokens") + n("cache_read_input_tokens") + n("cache_creation_input_tokens");
  return total > 0 ? total : null;
}

/** The context size of the first assistant entry with usage: what the session cost before it did anything. */
export function firstContextTokens(lines: readonly string[]): number | null {
  for (const line of lines) {
    const n = contextOf(line);
    if (n !== null) return n;
  }
  return null;
}

/** The first whole lines of a transcript, with the same care as readRecordTail (no symlinks, no pipes, own files only). */
function readRecordHead(path: string, maxBytes = HEAD_BYTES): string[] {
  let fd: number;
  try { fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK); } catch { return []; }
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || (typeof process.getuid === "function" && stat.uid !== process.getuid())) return [];
    const buffer = Buffer.alloc(Math.min(stat.size, maxBytes));
    let read = 0;
    while (read < buffer.length) {
      const n = readSync(fd, buffer, read, buffer.length - read, read);
      if (n <= 0) break;
      read += n;
    }
    const lines = buffer.subarray(0, read).toString("utf8").split("\n");
    // The last line may be cut off by the byte limit.
    return read < stat.size ? lines.slice(0, -1) : lines;
  } catch { return []; } finally { closeSync(fd); }
}

/** The context size of the last assistant entry with usage in these transcript lines; null when there is none. */
export function lastContextTokens(lines: readonly string[]): number | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const n = contextOf(lines[i]!);
    if (n !== null) return n;
  }
  return null;
}

/** Context tokens of the Claude session whose id starts with `shortId` (the 8 hex of claude-<8hex>). Null when no
 * transcript, or more than one, matches. */
export function claudeContextTokens(shortId: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): number | null {
  return claudeContext(shortId, env, home)?.now ?? null;
}

/** Now and at the session's first model call. A fresh session already starts large (instructions, skills, MCP
 * tools), so the growth since then, not the size, says whether a fresh one would be cheaper. */
export function claudeContext(shortId: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): { now: number; start: number | null } | null {
  if (!/^[0-9a-f]{8}$/.test(shortId)) return null;
  const override = env[CLAUDE_PROJECTS_DIR_ENV];
  const config = env.CLAUDE_CONFIG_DIR;
  const root = typeof override === "string" && override !== ""
    ? override
    : join(typeof config === "string" && config !== "" ? config : join(home, ".claude"), "projects");
  const list = (dir: string) => { try { return readdirSync(dir); } catch { return []; } };
  const re = new RegExp("^" + shortId + "-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.jsonl$");
  const hits = list(root).flatMap((project) => list(join(root, project)).filter((f) => re.test(f)).map((f) => join(root, project, f)));
  if (hits.length !== 1) return null;
  const now = lastContextTokens(readRecordTail(hits[0]!, TAIL_BYTES));
  return now === null ? null : { now, start: firstContextTokens(readRecordHead(hits[0]!)) };
}
