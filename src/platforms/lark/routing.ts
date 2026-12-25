// All local receivers share the Lark state lock. A fallback owns a batch of
// incoming message IDs, never the group's permanent session binding.
import { createHash } from "node:crypto";
import { updateState, type WakeState } from "../../wake.ts";
import type { Plan, Drill } from "./oncall-policy.ts";
export type Assignment = {
  chat: string;
  owner: string;
  title?: string;
  project?: string;
  ids: string[];
  since: number;
  key: string;
  epoch: string;
};
type Binding = { owner: string; chat: string; title?: string };
export type Health = {
  owner: string;
  misses: number;
  state: "online" | "offline" | "unknown" | "checking";
  at: number;
  project?: string;
};
type Control = {
  owner: string;
  epoch: string;
  until: number;
  since: number;
  only?: string;
  /** Chats covered one by one, and since when. */
  targets?: Record<string, number>;
  excluded: string[];
  /** Groups where the user wrote themselves. */
  held: string[];
  /** Their last message there. */
  spoke?: Record<string, { at: number; id: string }>;
  health: Record<string, Health>;
  jobs: Record<string, Assignment>;
  out: Record<string, { hash: string; at: number; id?: string }>;
};
type Shared = WakeState & {
  routing?: Control;
  party?: { members?: Binding[]; names?: string[]; sent?: string[]; mine?: string[]; pending?: Record<string, number>; asked?: Record<string, string[]> };
};
export function control(state: WakeState) {
  return (state as Shared).routing;
}
export function binding(s: WakeState, chat: string) {
  return (s as Shared).party?.members?.find((m) => m.chat === chat);
}
/** The user's names, as Lark shows them. */
export const ownNames = (s: WakeState): string[] => (s as Shared).party?.names ?? [];
/** What sessions sent from the user's account. */
export const agentSent = (s: WakeState): string[] => (s as Shared).party?.sent ?? [];
/** An answer to what a session asked somebody (oncall-deputy.ts): it goes to that session, and nobody else deals with it. */
export const isAnswer = (s: WakeState, m: { reply_to?: string | null; sender?: { id?: string } }): boolean =>
  typeof m.reply_to === "string" && (s as Shared).party?.asked?.[m.reply_to]?.includes(m.sender?.id ?? "") === true;
/** A question to these people is going out, or went out as `id`: the group's session must not take it for the user speaking. */
export function asking(env: NodeJS.ProcessEnv, chat: string | undefined, to: string[], id?: string, at = Date.now()): void {
  updateState(env, (s) => {
    const p = ((s as Shared).party ??= {});
    if (id === undefined) { if (chat) p.pending = { ...p.pending, [chat]: at }; return; }
    if (chat && p.pending) delete p.pending[chat];
    p.sent = [...(p.sent ?? []), id].slice(-2000);
    p.mine = [...(p.mine ?? []), id].slice(-2000);
    p.asked = Object.fromEntries([...Object.entries(p.asked ?? {}), [id, to] as const].slice(-100));
  });
}
export function publish(
  env: NodeJS.ProcessEnv,
  p: Plan,
  d?: Drill,
  at = Date.now(),
) {
  updateState(env, (s) => {
    const old = control(s);
    const same =
      old?.owner === p.owner &&
      old.since === p.allSince &&
      old.only === d?.group;
    const jobs: Control["jobs"] = {};
    if (same)
      for (const [chat, job] of Object.entries(old.jobs))
        if (!p.excluded.includes(chat)) jobs[chat] = { ...job, epoch: p.epoch };
    (s as Shared).routing = {
      owner: p.owner,
      epoch: p.epoch,
      until: at + 90000,
      since: p.allSince,
      only: d?.group,
      targets: Object.fromEntries(Object.values(p.targets).map((t) => [t.chat, t.since])),
      excluded: p.excluded,
      held: same ? old.held : [],
      spoke: same ? old.spoke : {},
      health: old?.owner === p.owner ? old.health : {},
      jobs,
      out: old?.owner === p.owner ? old.out : {},
    };
  });
}
export function covered(
  s: WakeState,
  chat: string,
  me: string,
  now = Date.now(),
) {
  const c = control(s);
  return (
    !!c &&
    c.owner === me &&
    c.until > now &&
    c.since > 0 &&
    (!c.only || c.only === chat)
  );
}
/** Since when on-call answers a direct chat that no session has; undefined: it does not. */
export function answersDirect(s: WakeState, chat: string, me: string, now = Date.now()): number | undefined {
  const c = control(s);
  if (!c || c.owner !== me || c.until <= now || c.only || c.excluded.includes(chat)) return undefined;
  return c.targets?.[chat] ?? (c.since > 0 ? c.since : undefined);
}
/** After the user's own message a session keeps quiet for this long, and then goes on by itself. */
export const REST_MS = 5 * 60_000;
/** Until when the group is the user's, because they wrote there. */
export function restsUntil(c: Control | undefined, chat: string, now = Date.now()): number | undefined {
  if (!c?.held.includes(chat)) return undefined;
  const until = (c.spoke?.[chat]?.at ?? 0) + REST_MS;
  return until > now ? until : undefined;
}
/** Why a session may not write there now: the user paused the group, or wrote there a moment ago. */
export function heldBy(s: WakeState, chat: string, me: string, now = Date.now()): "paused" | "rest" | undefined {
  const c = control(s);
  if (!c || c.owner !== me || (c.only && c.only !== chat)) return undefined;
  if (c.excluded.includes(chat)) return "paused";
  return restsUntil(c, chat, now) === undefined ? undefined : "rest";
}
export const held = (s: WakeState, chat: string, me: string, now = Date.now()): boolean => heldBy(s, chat, me, now) !== undefined;
/** The user took their message back: it stops nothing any more. */
export function unspeak(s: WakeState, chat: string): void {
  const c = control(s);
  if (!c) return;
  c.held = c.held.filter((x) => x !== chat);
  delete c.spoke?.[chat];
}
/** One look at the roster: gone after two misses in a row; a roster that could not be read says nothing. */
export function presence(owner: string, live: ReadonlyMap<string, string> | null, before = 0): { misses: number; state: Health["state"] } {
  const k = owner.toLowerCase();
  if (!live || k.includes("@") || ["agy", "cursor"].includes(k)) return { misses: 0, state: "unknown" };
  if (live.has(k)) return { misses: 0, state: "online" };
  return { misses: before + 1, state: before >= 1 ? "offline" : "checking" };
}
export function probe(
  s: WakeState,
  m: Binding,
  live: Map<string, string> | null,
  now: number,
  project?: string,
) {
  const c = control(s);
  if (!c) return;
  const last = c.health[m.chat];
  const previous = last?.owner === m.owner ? last : undefined;
  const { misses, state } = presence(m.owner, live, previous?.misses);
  return (c.health[m.chat] = {
    owner: m.owner,
    misses,
    state,
    at: now,
    project: project ?? previous?.project,
  });
}
export const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
export function markHuman(
  s: WakeState,
  chat: string,
  me: string,
  id: string,
  body: string,
  now: number,
  /** When they wrote it. */
  said = now,
) {
  const c = control(s);
  if (!c || !covered(s, chat, me, now)) return;
  const out = c.out[chat];
  if (
    out &&
    (out.id === id ||
      (!out.id && now - out.at < 120000 && out.hash === digest(body)))
  ) {
    out.id = id;
    return;
  }
  if (now - said >= REST_MS) return; // read late: they are long done
  if (!c.held.includes(chat)) c.held.push(chat);
  c.spoke = { ...c.spoke, [chat]: { at: said, id } };
  delete c.jobs[chat];
}
export function enqueue(
  s: WakeState,
  m: Binding,
  me: string,
  ids: string[],
  now: number,
) {
  const c = control(s);
  if (!c || !covered(s, m.chat, me, now) || held(s, m.chat, me, now)) return false;
  const h = c.health[m.chat];
  if (!h || h.owner !== m.owner || h.state !== "offline" || now - h.at > 90000)
    return false;
  const prev = c.jobs[m.chat];
  const all = [
    ...new Set([...(prev?.owner === m.owner ? prev.ids : []), ...ids]),
  ].slice(-50);
  c.jobs[m.chat] = {
    chat: m.chat,
    owner: m.owner,
    title: m.title,
    project: h.project,
    ids: all,
    key: ids.at(-1)!,
    since: Math.max(c.since, prev?.since ?? now - 600000),
    epoch: c.epoch,
  };
  s.handled.push(
    ...ids,
    ...ids.map((id) => "p:" + id + "@" + m.chat),
    ...ids.map((id) => "answered:" + id),
  );
  return true;
}

// Keep the reservation through a timeout. Only a definite refusal frees it.
export function reserveReply(
  env: NodeJS.ProcessEnv,
  chat: string,
  me: string,
  parent: string,
  /** The session that wants to reply. It may add to its own answer (#36). */
  by = "",
  /** A correction of the session's own message goes out while the user is writing. */
  fix = false,
) {
  return updateState(env, (s) => {
    const k = "answered:" + parent;
    const own = by !== "" && s.handled.includes(k + "@" + by);
    if ((!fix && held(s, chat, me)) || (s.handled.includes(k) && !own) || s.inflight.includes(k))
      return false;
    s.inflight.push(k);
    return true;
  });
}
export function settleReply(
  env: NodeJS.ProcessEnv,
  parent: string,
  rejected: boolean,
  by = "",
) {
  updateState(env, (s) => {
    const key = "answered:" + parent;
    s.inflight = s.inflight.filter((x) => x !== key);
    if (rejected) return;
    for (const k of by === "" ? [key] : [key, key + "@" + by]) if (!s.handled.includes(k)) s.handled.push(k);
  });
}
