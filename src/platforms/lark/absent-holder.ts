// The session that a direct chat was handed to is not running any more (docs/handoff.md, "When the session is closed").
// As with groups, two looks in a row have to miss it, and nothing is deleted: the chat is nobody's until the session is back.
// Meanwhile on-call answers if it covers the chat. Else the session that handed it over is told what came.
import { handedTo, readState, updateState, type Delivered, type Sole, type WakeState, type Watch } from "../../wake.ts";
import type { handoffMessages } from "./handoff.ts";
import { answersDirect, presence } from "./routing.ts";

/** Woken this short before the last look that found it, the session may not have read the message: ocs holds one back for two minutes. */
export const UNREAD_MS = 150_000;
/** On-call covers the chat but does not begin: tell the session after all. */
const ONCALL_MS = 2 * 60_000;
type Held = Watch & { sole: Sole };

export const handed = (state: WakeState, now = Date.now()): Held[] => state.watches.filter((w): w is Held => w.sole !== undefined && w.expires > now);

export function lookAtHolders(env: NodeJS.ProcessEnv, live: ReadonlyMap<string, string> | null, now: number, log: (line: string) => void): void {
  updateState(env, (state) => {
    for (const w of handed(state, now)) {
      const s = w.sole, { misses, state: is } = presence(w.owner, live, s.misses);
      s.looked = now;
      if (is === "unknown") { if (s.gone === undefined) delete s.misses; continue; }
      s.misses = misses;
      if (is === "online") {
        if (s.gone !== undefined) log(w.owner + " is back in " + w.chat);
        s.seen = now;
        delete s.misses; delete s.gone; delete s.taken;
      } else if (is === "offline" && s.gone === undefined) {
        // It wrote after a message: that one was read.
        const wrote = Math.max(0, ...state.watches.filter((x) => x.chat === w.chat && x.owner === w.owner).map((x) => x.created));
        const known = new Set((s.waiting ?? []).map((x) => x.id));
        s.gone = now;
        s.waiting = [...(s.waiting ?? []), ...(s.sent ?? []).filter((x) => !known.has(x.id) && x.at > wrote && x.at >= (s.seen ?? s.at) - UNREAD_MS)];
        delete s.sent;
        log(w.owner + " is gone; " + w.chat + " is nobody's now");
      }
    }
  });
}

/** Tells who has to know: the session itself once it is back, else the one that handed the chat over, unless on-call answers. */
export async function passOn(env: NodeJS.ProcessEnv, me: string | undefined, live: ReadonlyMap<string, string> | null, now: number,
  deliver: (owner: string, text: string) => Promise<Delivered>, T: ReturnType<typeof handoffMessages>, log: (line: string) => void): Promise<void> {
  for (const { chat } of handed(readState(env), now)) {
    const w = handedTo(readState(env), chat, now), s = w?.sole;
    if (w === undefined || s === undefined || !s.waiting?.length) continue;
    const mark = (change: (sole: Sole) => void) => updateState(env, (state) => { const x = handedTo(state, chat, now); if (x?.sole?.at === s.at && x.owner === w.owner) change(x.sole); });
    const name = s.name ?? chat;
    if (s.gone === undefined) {
      const ids = new Set(s.waiting.map((x) => x.id)), code = await deliver(w.owner, T.back(name, chat, [...ids], s.waiting.some((x) => x.to !== undefined)));
      if (code !== null && code !== 1) mark((x) => { x.waiting = x.waiting?.filter((m) => !ids.has(m.id)); });
      continue;
    }
    const since = me === undefined ? undefined : answersDirect(readState(env), chat, me, now);
    if (since !== undefined && s.taken !== undefined) mark((x) => { for (const m of x.waiting ?? []) if (m.at >= since) m.to ??= "oncall"; });
    const left = (handedTo(readState(env), chat, now)?.sole?.waiting ?? []).filter((m) => m.to === undefined);
    if (left.length === 0 || (since !== undefined && s.taken === undefined && now - s.gone < ONCALL_MS)) continue;
    const from = s.from === undefined || s.from === w.owner ? undefined : live?.get(s.from.toLowerCase());
    if (from === undefined) continue; // `lark status` shows it
    const ids = new Set(left.map((x) => x.id)), code = await deliver(from, T.unanswered(name, chat, w.owner, [...ids], from));
    if (code === null || code === 1) continue;
    mark((x) => { for (const m of x.waiting ?? []) if (ids.has(m.id)) m.to ??= "session"; });
    log("told " + from + " that " + w.owner + " is gone and " + ids.size + " message(s) wait in " + chat);
  }
}

/** The conversation goes on under another address, after /clear in the same tab. */
export function moveHolder(env: NodeJS.ProcessEnv, chat: string, owner: string, to: string): boolean {
  return updateState(env, (state) => {
    const s = handedTo(state, chat);
    if (s?.sole === undefined || s.owner !== owner) return false;
    for (const w of state.watches) if (w.chat === chat && w.owner === owner) w.owner = to;
    delete s.sole.gone; delete s.sole.misses; delete s.sole.taken;
    return true;
  });
}
