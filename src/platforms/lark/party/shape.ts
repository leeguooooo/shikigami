// What the check of a draft will hold against it, told with the wake, so that the first draft can already be right.
// The check itself (stop-slop's IM10: the same shape as our last messages) stays what decides.
import { unmark } from "../mark.ts";
import type { LarkMessage } from "../chat.ts";

/** Of one of our messages: how it opens and ends, and whether it has three paragraphs or more. Short ones are not compared. */
export interface Shape { id: string; open: string; close: string; many: boolean }
const KEPT = 10, LONG = 20;

export function shapeOf(m: LarkMessage): Shape | null {
  if (typeof m.message_id !== "string" || typeof m.content !== "string" || m.deleted === true || (m.msg_type !== undefined && m.msg_type !== "text" && m.msg_type !== "post")) return null;
  const text = unmark(m.content), letters = (s: string) => [...s.replace(/[^\p{L}\p{N}]/gu, "")];
  const said = letters(text.trim().replace(/^(?:@\S+\s+)+/, "")), all = letters(text);
  if (said.length < LONG || !/\p{Script=Han}/u.test(text)) return null;
  return { id: m.message_id, open: said.slice(0, 4).join(""), close: all.slice(-4).join(""), many: text.split("\n").filter((l) => l.trim() !== "").length >= 3 };
}

/** With the ones before it, oldest first. A message that is read twice counts once. */
export const withShape = (kept: readonly Shape[] | undefined, s: Shape): Shape[] => [...(kept ?? []).filter((x) => x.id !== s.id), s].slice(-KEPT);

const often = (words: readonly string[]): string[] => [...new Set(words.filter((w, i) => words.indexOf(w) !== i))];
/** What the next message must not do again; null when nothing is worn out. */
export function worn(kept: readonly Shape[] | undefined): { many: boolean; open: string[]; close: string[] } | null {
  const own = kept ?? [], many = own.filter((x) => x.many).length >= 2, open = often(own.map((x) => x.open)).slice(-3), close = often(own.map((x) => x.close)).slice(-3);
  return many || open.length > 0 || close.length > 0 ? { many, open, close } : null;
}
