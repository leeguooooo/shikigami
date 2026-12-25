// Which quiet chats have something new, from one call instead of one for each chat: Lark's list of the user's chats with
// the latest active one first. A chat with a new message goes to the front of it.
import { parseLarkJson, type LarkRun } from "./chat.ts";
import type { Activity } from "../types.ts";

/** Every chat is still read this often, whatever the list says. */
export const SURE_MS = 5 * 60_000;
/** The list is not exact for messages that come at the same time, and it cannot show that the first one got another. */
export const TOP = 5;
/** Longer than this without a look (the Mac slept, Lark did not answer): start over. */
const GAP_MS = 90_000;
/** A list that failed is left alone for a while; the chats are read one by one meanwhile. */
const FAILED_MS = 60_000;
/** Those who ask in one round share a look. */
const SAME_MS = 5000;
/** Reading fewer chats than this costs no more than the list. */
export const FEW = 4;

export class ChatActivity implements Activity {
  private order: string[] = [];
  /** The look with which an unbroken row of looks began, and the last one. */
  private since = Infinity;
  private at = 0;
  private failed = -Infinity;
  /** When a chat was last seen to move up, or stood among the first. */
  private moved = new Map<string, number>();
  private looking: Promise<void> | null = null;

  private reset(): void { this.order = []; this.since = Infinity; this.moved.clear(); }
  /** `read`, or the later look that found nothing new since. */
  quietAt(chat: string, read: number): number {
    const still = this.since <= read && this.at > read && this.at - read < SURE_MS && (this.moved.get(chat) ?? Infinity) <= read;
    return still ? this.at : read;
  }
  /** Looks again, once for all who ask in the same round. */
  look(run: LarkRun, now: number): Promise<void> {
    return this.looking ??= this.ask(run, now).finally(() => { this.looking = null; });
  }
  private async ask(run: LarkRun, now: number): Promise<void> {
    const gap = now - this.at;
    if (gap >= 0 && gap < SAME_MS) return;
    if (gap < 0 || gap > GAP_MS) this.reset();
    if (now - this.failed >= 0 && now - this.failed < FAILED_MS) return;
    const got = parseLarkJson(await run(["im", "+chat-list", "--as", "user", "--types", "p2p,group", "--sort", "active_time", "--page-size", "100", "--format", "json"]));
    const chats = got.ok && Array.isArray(got.data.chats) ? (got.data.chats as { chat_id?: unknown }[]).flatMap((c) => (typeof c.chat_id === "string" ? [c.chat_id] : [])) : [];
    if (chats.length === 0) { this.reset(); this.failed = now; return; }
    const before = new Map(this.order.map((c, i) => [c, i]));
    // From the end: a chat moved up when one that stood before it now stands after it.
    let first = Infinity;
    for (let i = chats.length - 1; i >= 0; i--) {
      const c = chats[i]!, was = before.get(c);
      if (i < TOP || was === undefined || was > first) this.moved.set(c, now);
      else if (!this.moved.has(c)) this.moved.set(c, -Infinity);
      if (was !== undefined) first = Math.min(first, was);
    }
    // Not on the page any more: nothing is known about it.
    const listed = new Set(chats);
    for (const c of this.moved.keys()) if (!listed.has(c)) this.moved.delete(c);
    this.order = chats;
    this.at = now;
    if (this.since === Infinity) this.since = now;
  }
}
