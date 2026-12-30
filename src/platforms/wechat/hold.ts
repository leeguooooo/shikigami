// What wechat-use says about itself that is neither an answer nor a fault: it is being worked on, or it cannot tell whether what it
// has is all there is. Both say nothing about new messages: no position moves, and nobody is told.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Longer than this wechat-use never asks for at once: a wrong time must not keep WeChat closed. */
const MOST_MS = 30 * 60_000;
/** wechat-use closed its WeChat for an update or a test and opens it itself. Until then nobody here does. Read anew each time: it ends
 * when the file goes or its time is over, also when whoever wrote it is gone. */
export function maintenance(now = Date.now(), home = process.env.HOME || homedir()): boolean {
  try {
    const v = JSON.parse(readFileSync(join(home, ".wx-rs", "maintenance.json"), "utf8")) as { schema?: unknown; until_unix_ms?: unknown } | null;
    return v?.schema === "wechat-use/maintenance/v1" && typeof v.until_unix_ms === "number" && v.until_unix_ms > now && v.until_unix_ms <= now + MOST_MS;
  } catch { return false; }
}
/** WeChat does not answer, or did nothing for so long that wechat-use cannot tell whether it still gets messages. */
export const STALLED = /\bwechat_(?:ui_timeout|progress_unconfirmed)\b/;
/** The second of them. A WeChat in which nobody writes looks the same. */
export const UNCONFIRMED = /\bwechat_progress_unconfirmed\b/;
