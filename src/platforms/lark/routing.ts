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
  excluded: string[];
  held: string[];
  health: Record<string, Health>;
  jobs: Record<string, Assignment>;
  out: Record<string, { hash: string; at: number; id?: string }>;
};
type Shared = WakeState & {
  routing?: Control;
  party?: { members?: Binding[] };
};
export function control(state: WakeState) {
  return (state as Shared).routing;
}
export function binding(s: WakeState, chat: string) {
  return (s as Shared).party?.members?.find((m) => m.chat === chat);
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
      excluded: p.excluded,
      held: same ? old.held : [],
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
export function held(s: WakeState, chat: string, me: string) {
  const c = control(s);
  return (
    !!c &&
    c.owner === me &&
    (!c.only || c.only === chat) &&
    (c.excluded.includes(chat) || c.held.includes(chat))
  );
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
  const k = m.owner.toLowerCase(),
    last = c.health[m.chat];
  const previous = last?.owner === m.owner ? last : undefined;
  const unknown = !live || k.includes("@") || ["agy", "cursor"].includes(k);
  const found = live?.has(k);
  const misses = unknown || found ? 0 : 1 + (previous?.misses ?? 0);
  const state = unknown
    ? "unknown"
    : found
      ? "online"
      : misses >= 2
        ? "offline"
        : "checking";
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
  if (!c.held.includes(chat)) c.held.push(chat);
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
  if (!c || !covered(s, m.chat, me, now) || held(s, m.chat, me)) return false;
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
) {
  return updateState(env, (s) => {
    const k = "answered:" + parent;
    const own = by !== "" && s.handled.includes(k + "@" + by);
    if (held(s, chat, me) || (s.handled.includes(k) && !own) || s.inflight.includes(k))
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
