// Late answers in a direct chat. A watch ends a day after the last answer and its chat is not read any more, but people also
// answer on Monday what was sent on Friday. For a week after a session sent something there, the chat is looked at now and then:
// one list of the chats every ten minutes says which of them have something new, and only those are read.
//
// The session is woken for a quote of its message, or for the first thing the other side says after it, once. Not when that
// was answered before, when the user or another session wrote there since, after `--once` or `unwatch`, and not in a chat
// that on-call answers or that was handed over.
import { chatPlatform } from "./platforms/index.ts";
import type { ChatSource, CliRun, Message } from "./platforms/types.ts";
import { claimOf, claimWatch, handedTo, heirOf, messageTime, noteOrphan, readState, SENT_KEEP_MS, updateState, wakeFor, whereIs, type Claim, type PollDeps, type WakeState } from "./wake.ts";
import { ONCALL } from "./things.ts";

export const LATE_MS = 10 * 60_000;
/** Chats read after one list. The others wait for the next one. */
export const LATE_READS = 6;
/** When a session was missed once, or a wake failed. */
const AGAIN_MS = 30_000;

/** What a chat's messages are compared with: up to where they were read. */
export interface LateRead {
  read: number;
  position: number;
  /** Our newest message there, once something came after it: later words are no first answer to it. */
  settled?: string;
  /** Look at this chat before the next list. */
  again?: number;
  /** An answer that found nobody: the session that sent the message is closed, and no other one wrote there. */
  unseen?: { owner: string; id: string; at: number };
}
/** Tells which chats have nothing new; `at` is when it last got an answer. */
export interface LateList { at: number; look(run: CliRun, now: number): Promise<void>; quietAt(chat: string, read: number): number }
export interface LateDeps extends Omit<PollDeps, "activity" | "full"> {
  list: LateList;
  /** When the list was last asked for; kept by the caller. */
  clock: { at: number };
  /** On-call does not answer there, and the user has not paused it. */
  free: (state: WakeState, chat: string) => boolean;
}

/** The last one first. */
const sendersIn = (state: WakeState, chat: string, now: number): Claim[] =>
  Object.entries(state.senders ?? {}).filter(([, s]) => s.chat === chat && s.got !== true && s.owner !== ONCALL && now - s.at < SENT_KEEP_MS).map(([id, s]) => ({ ...s, id })).reverse().sort((a, b) => b.at - a.at);
/** The direct chats where an answer may still come and which nobody reads. */
export function lateChats(state: WakeState, now: number): string[] {
  const read = new Set(state.watches.filter((w) => w.expires > now).map((w) => w.chat));
  return Object.keys(state.late ?? {}).filter((chat) => !read.has(chat) && handedTo(state, chat, now) === undefined && sendersIn(state, chat, now).some((s) => s.over !== true));
}
/** Answers that nobody was woken for. */
export const lateUnseen = (state: WakeState, now: number): { chat: string; owner: string; id: string; at: number }[] =>
  Object.entries(state.late ?? {}).flatMap(([chat, x]) => (x.unseen !== undefined && now - x.unseen.at < SENT_KEEP_MS && !state.watches.some((w) => w.chat === chat && w.expires > now) ? [{ chat, ...x.unseen }] : []));

const place = (m: Message): number => { const n = Number(m.message_position); return m.message_position === undefined || !Number.isFinite(n) ? -Infinity : n; };

/** One round: usually nothing at all, every ten minutes one list. */
export async function lateRound(deps: LateDeps): Promise<{ delivered: number; failed: number; active: boolean }> {
  const { env, now, clock, list } = deps, report = { delivered: 0, failed: 0 }, state = readState(env), at = now();
  const mine = [deps.selfIds.user].flat().filter((x) => x !== undefined), chats = lateChats(state, at);
  const old = Object.entries(state.late ?? {}).filter(([chat, x]) => !chats.includes(chat) && (x.unseen === undefined || at - x.unseen.at >= SENT_KEEP_MS || state.watches.some((w) => w.chat === chat && w.expires > at)));
  if (old.length > 0) updateState(env, (s) => { for (const [chat] of old) delete s.late?.[chat]; });
  if (chats.length === 0 || mine.length === 0) return { ...report, active: chats.length > 0 };
  const open = chats.filter((chat) => deps.free(state, chat)), late = state.late!;
  const due = new Set(open.filter((chat) => late[chat]!.again !== undefined && at >= late[chat]!.again!));
  if (open.length > 0 && (at - clock.at >= LATE_MS || at < clock.at)) {
    clock.at = at;
    await list.look(deps.run, at);
    // Without an answer nothing is read: this can wait another ten minutes.
    if (list.at === at) for (const chat of open.filter((c) => list.quietAt(c, late[c]!.read) === late[c]!.read).sort((a, b) => late[a]!.read - late[b]!.read).slice(0, LATE_READS)) due.add(chat);
  }
  const source = deps.source ?? chatPlatform("lark").source(deps.run);
  for (const chat of due) await lookAt(deps, source, chat, late[chat]!, new Set(mine), report);
  return { ...report, active: true };
}

async function lookAt(deps: LateDeps, source: ChatSource, chat: string, last: LateRead, mine: ReadonlySet<string>, report: { delivered: number; failed: number }): Promise<void> {
  const { env, now } = deps, began = now(), before = readState(env), senders = sendersIn(before, chat, began), newest = senders[0];
  if (newest === undefined) return;
  const over = newest.over === true || last.settled === newest.id, from = over ? last.read : Math.min(last.read, newest.at);
  const got = await source.listChat("user", chat, new Date(from - 10 * 60_000).toISOString());
  if (!got.ok) { deps.log("late answers: " + chat + " could not be read (" + (got.error.message || got.error.type) + ")"); return; }
  const said = got.value.messages.filter((m) => typeof m.message_id === "string" && m.msg_type !== "system").sort((a, b) => place(a) - place(b));
  const own = (m: Message) => m.sender?.id !== undefined && mine.has(m.sender.id), isNew = (m: Message) => place(m) > last.position;
  const lastOwn = said.findLastIndex(own), after = said.slice(lastOwn + 1).filter((m) => m.deleted !== true);
  // Whatever stands before something written from this account was dealt with.
  const jobs = new Map<string, { claim: Claim; messages: Message[] }>();
  const add = (claim: Claim, m: Message) => { const x = jobs.get(claim.id) ?? { claim, messages: [] }; x.messages.push(m); jobs.set(claim.id, x); };
  // The first words since our newest message, and nothing of them seen before: they answer it. With more to read, nobody can tell.
  const first = !got.value.hasMore && !over && lastOwn >= 0 && said[lastOwn]!.message_id === newest.id && after.every((m) => isNew(m) && !before.handled.includes(m.message_id!));
  for (const m of got.value.hasMore ? [] : after) {
    if (!isNew(m) || before.handled.includes(m.message_id!)) continue;
    const quoted = claimOf(before, chat, [m.reply_to], began);
    if (quoted !== undefined) add(quoted, m); else if (first) add(newest, m);
  }
  const again = () => updateState(env, (s) => { const x = s.late?.[chat]; if (x) x.again = now() + AGAIN_MS; });
  let unseen: LateRead["unseen"];
  for (const { claim, messages } of jobs.values()) {
    const others = [...new Set(senders.filter((s) => s.over !== true && s.owner !== claim.owner).map((s) => s.owner))];
    const live = await deps.roster?.([claim.owner, ...others]) ?? null;
    if (deps.roster !== undefined && live === null) return again();
    const there = whereIs(env, claim, live, now());
    if (there === "hold") return again();
    const next = there === "here" ? claim.owner : others.find((o) => live?.has(o.toLowerCase())) ?? await heirOf(claim.owner, live, deps.spawner);
    if (next === undefined) {
      unseen = { owner: claim.owner, id: messages.at(-1)!.message_id!, at: now() };
      updateState(env, (s) => { for (const m of messages) noteOrphan(s, m, claim.owner, chat, true, now()); });
      deps.log("late answer " + unseen.id + " in " + chat + ": " + claim.owner + " is closed and nobody else wrote there");
      continue;
    }
    // Several messages in a row are one answer.
    const m = { ...messages.at(-1)!, content: messages.map((x) => x.content ?? "").join("\n") };
    // Somebody may have sent, handed over or begun to cover it while this was read.
    const s = readState(env);
    if (!lateChats(s, now()).includes(chat) || !deps.free(s, chat) || sendersIn(s, chat, now())[0]?.id !== newest.id) return;
    const watch = { ...claimWatch(s, claim, "user"), owner: next };
    if ((await wakeFor(deps, report, m, watch, false, there === "gone" ? claim.owner : undefined)) === "retry") return again();
    updateState(env, (x) => { for (const y of messages) if (!x.handled.includes(y.message_id!)) x.handled.push(y.message_id!); });
  }
  updateState(env, (s) => {
    if (s.late?.[chat] === undefined) return;
    const read = got.value.hasMore ? Math.max(last.read, ...said.map((m) => messageTime(m) ?? 0)) : began, seen = unseen ?? (said.some((m) => own(m) && isNew(m)) ? undefined : last.unseen);
    const settled = got.value.hasMore || after.length > 0 || (lastOwn >= 0 && said[lastOwn]!.message_id !== newest.id) ? newest.id : last.settled;
    s.late[chat] = { read, position: Math.max(last.position, ...said.map(place)), ...(settled !== undefined ? { settled } : {}), ...(seen !== undefined ? { unseen: seen } : {}) };
  });
}
