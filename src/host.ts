// On-call as the host of a direct chat in which sessions wait for something of their own (docs/lark.md, "Several matters in one chat").
//
// The poller stays the one that decides whose a message is. What belongs to no session's matter it notes here for on-call, which
// answers just that. Not begun within two minutes, or on-call was switched off since: a session gets it, as without on-call.
import { ONCALL, begins, moveThings, thingCame, thingUndone, thingsIn } from "./things.ts";
import { handedTo, messageTime, moveWatches, noteOrphan, ownerIs, type PollDeps, type WakeState, type Watch } from "./wake.ts";
import type { ChatPlatform, Message } from "./platforms/types.ts";

export interface Given {
  id: string; at: number;
  /** Where it stands in the chat, to be read again. */
  position?: number; time?: number;
  from?: { id: string; name: string };
  /** Since when on-call is at it. */
  taken?: number;
  /** Answered, or the user was told. */
  done?: true;
  /** The session that gets it instead. */
  to?: string;
}
const TAKE_MS = 2 * 60_000, LOOK_MS = 60_000, KEEP_MS = 24 * 3_600_000, KEEP = 50;

/** What on-call still has to see to in this chat. */
export const givenIn = (state: WakeState, chat: string): Given[] => (state.oncall?.[chat] ?? []).filter((x) => x.to === undefined && x.done !== true);
/** The session that gets this message because on-call does not answer it. */
export const givenBack = (state: WakeState, chat: string, id: string): string | undefined => state.oncall?.[chat]?.find((x) => x.id === id)?.to;

function put(state: WakeState, chat: string, x: Given, now: number): void {
  const rows = (state.oncall?.[chat] ?? []).filter((y) => y.id !== x.id && now - y.at < KEEP_MS);
  state.oncall = { ...state.oncall, [chat]: [...rows, x].slice(-KEEP) };
}
/** This message is for on-call. */
export function giveOncall(state: WakeState, m: Message, chat: string, now: number): void {
  const id = String(m.message_id), position = Number(m.message_position), time = messageTime(m);
  put(state, chat, { id, at: now, ...(Number.isFinite(position) ? { position } : {}), ...(time !== null ? { time } : {}), ...(m.sender?.id !== undefined ? { from: { id: m.sender.id, name: m.sender.name ?? "" } } : {}) }, now);
  if (!state.handled.includes(id)) state.handled.push(id);
  thingCame(state, id, chat, ONCALL, m.content ?? "", { begins: begins(m.content ?? "") }, now);
}
export const change = (state: WakeState, chat: string, ids: readonly string[], with_: Partial<Given>): void => {
  for (const x of state.oncall?.[chat] ?? []) if (ids.includes(x.id)) Object.assign(x, with_);
};
/** On-call does not answer these: the poller reads them once more and wakes that session. With no session left the user hears of it. */
export function giveBack(state: WakeState, chat: string, ids: readonly string[], to: string | undefined, now: number): void {
  const key = "user:" + chat;
  for (const x of state.oncall?.[chat] ?? []) if (ids.includes(x.id) && x.to === undefined) {
    thingUndone(state, x.id, chat, now);
    if (to === undefined || x.position === undefined || state.chats[key] === undefined) {
      x.done = true;
      noteOrphan(state, { message_id: x.id, ...(x.from ? { sender: { ...x.from } } : {}), ...(x.position !== undefined ? { message_position: x.position } : {}) } as Message, to ?? ONCALL, chat, true, now);
      continue;
    }
    x.to = to;
    state.handled = state.handled.filter((h) => h !== x.id);
    state.chats[key] = Math.min(state.chats[key]!, x.position - 1);
    if (x.time !== undefined && state.polled[key] !== undefined) state.polled[key] = Math.min(state.polled[key]!, x.time);
  }
}
/** The session that wrote there last. */
export const follower = (state: WakeState, chat: string, now: number): Watch | undefined =>
  state.watches.filter((w) => w.chat === chat && w.owner !== ONCALL && w.expires > now).sort((a, b) => b.created - a.created)[0];

/** Once a round: what on-call left lying goes to a session. */
export function givenRound(state: WakeState, now: number, answers: (chat: string) => boolean): void {
  for (const [chat, rows] of Object.entries(state.oncall ?? {})) {
    const kept = rows.filter((x) => now - x.at < KEEP_MS);
    if (kept.length === 0) { delete state.oncall![chat]; continue; }
    state.oncall![chat] = kept;
    // Nobody waits there any more: on-call reads the chat as any other.
    if (!state.watches.some((w) => w.chat === chat)) continue;
    const left = givenIn(state, chat).filter((x) => (x.taken === undefined ? now - x.at >= TAKE_MS : !answers(chat)));
    if (left.length > 0) giveBack(state, chat, left.map((x) => x.id), follower(state, chat, now)?.owner, now);
  }
}

/** Who has the chat when a session in it is closed: the session that has it as a whole, else on-call. */
export function hostOf(state: WakeState, chat: string, now: number, oncall: (chat: string) => boolean): string | undefined {
  const whole = handedTo(state, chat, now);
  return whole !== undefined ? (whole.sole!.gone === undefined ? whole.owner : undefined) : oncall(chat) ? ONCALL : undefined;
}
/** What a closed session waited for in this chat is the host's. What it was asked and had not answered, on-call answers now. */
export function inherit(state: WakeState, from: string, to: string, chat: string, now: number): void {
  const owed = thingsIn(state, chat, now).filter((t) => t.owner === from && t.waits === "us" && t.got !== undefined).map((t) => t.got!.id);
  moveWatches(state, from, to, chat);
  if (to === ONCALL) for (const id of owed) put(state, chat, { id, at: now }, now);
}
/** Once a minute: sessions that were closed with something open. Nobody need write there for the host to hear of it. */
export async function closedRound(deps: PollDeps, read: () => WakeState, write: (change: (state: WakeState) => void) => void, platform: ChatPlatform): Promise<void> {
  const now = deps.now(), before = read();
  if (deps.roster === undefined || (before.lookedAt !== undefined && now >= before.lookedAt && now - before.lookedAt < LOOK_MS)) return;
  const open = Object.values(before.things ?? {}).filter((t) => t.waits !== undefined && t.owner !== ONCALL && handedTo(before, t.chat, now)?.owner !== t.owner && before.watches.some((w) => w.chat === t.chat && w.p2p === true));
  if (open.length === 0) return;
  const owners = [...new Set(open.map((t) => t.owner))], live = await deps.roster(owners);
  let again = false;
  for (const owner of owners) {
    const at = ownerIs(deps.env, owner, live, now, platform);
    if (at === "hold") again = true;
    if (at !== "gone") continue;
    for (const chat of new Set(open.filter((t) => t.owner === owner).map((t) => t.chat))) {
      const state = read(), to = hostOf(state, chat, now, (c) => deps.oncall?.(state, c) === true), things = thingsIn(state, chat, now).filter((t) => t.owner === owner);
      if (to === undefined || to === owner || things.length === 0) continue;
      if (to !== ONCALL) { const code = await deps.deliver(to, deps.text.heir?.(owner, chat, things) ?? "", true); if (code === null || code === 1) continue; }
      write((s) => inherit(s, owner, to, chat, now));
      deps.log(owner + " is closed: what it had open in " + chat + " is with " + to);
    }
  }
  // Missed once: the next look says whether it is closed.
  if (!again) write((s) => { s.lookedAt = now; });
}
