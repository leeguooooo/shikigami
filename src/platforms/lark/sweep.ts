// All of WeChat, learned from once the user said yes to it, with one button: who they talk with most is counted on this Mac, and only
// the chats with those go to the AI. One chat at a time, beside the answers, and it goes on where it stopped. Groups count too, also
// those nobody handed over: by who talks with the user there, not by who talks most.
import type { LarkMessage } from "./chat.ts";
import { befriend, byRemark, friend, friends, mayAsk, typedBy } from "./friends.ts";
import { groupStudied, stopGroupStudy, studyGroup, studying } from "./group-study.ts";
import { partners, type GroupReader } from "./groups.ts";
import type { Desk } from "./oncall.ts";
import { later } from "./oncall-api.ts";
import { busy, forgetLines } from "./session-lines.ts";
import { apart, keyOf, metBeside, metDirect, type Met } from "./people.ts";
import { dayOf } from "./talk.ts";
import { messageTime } from "../../wake.ts";

export interface Room { chat: string; name: string; group: boolean; /** When it was last used. */ at: number }
const DAY = 86_400_000, BACK = 180 * DAY, AGAIN = 30 * DAY, TRIES = 3;
/** The AI reads about so many people. The others only get on the page of people. */
export const MOST = 40;
/** Fewer lines than this from either side is not talking. */
const FEW = 3;
interface Seen { name: string; /** Days on which the two talked. */ days: string[]; n: number; last: number; chat?: string; cut?: number; rooms: Record<string, { name: string; n: number; cut?: number }> }
interface Job { chat: string; cut?: number; who: string[]; tries?: number }
/** left: what is still to be counted, until there is a top. looked: who was read about in a group. again: they are counted anew, as every month. */
interface Sweep { on: boolean; id: number; owner: string; left?: (Room & { tries?: number })[]; total: number; missed: number; oldest?: number; people: Record<string, Seen>; top?: string[]; jobs: Job[]; looked: string[]; again?: true; wait?: number; /** It has waited for the computer already. */ rested?: true }
const of = (main: Desk): Sweep | null => main.get<Sweep | null>("sweep") ?? null;
const fresh = (now: number): Sweep => ({ on: true, id: now, owner: "", total: 0, missed: 0, people: {}, jobs: [], looked: [] });

/** The user's yes, or their stop. What was learned stays; begun again it goes on where it stopped. */
export function sweep(main: Desk, on: boolean, now = Date.now()): void {
  const s = of(main);
  if (on) main.set("sweep", s ? { ...s, on, wait: undefined } : fresh(now)); else if (s) { stopGroupStudy(main); main.set("sweep", { ...s, on }); }
}
/** Everything that was read in WeChat goes, and what the user said stays. */
export function unsweep(main: Desk): void {
  stopGroupStudy(main); forgetLines(main.db);
  for (const f of friends(main)) if (f.auto) befriend(main, f, false);
  main.db.transaction(() => {
    for (const n of apart(main.db)) if (n.by === "read" && n.key.startsWith("wechat:")) main.db.run("delete from local where k=?", ["apart:" + n.key + "|" + n.what]);
    main.db.run("delete from local where k='sweep' or (k glob 'met:wechat:*' and json_extract(v,'$.no') is null)");
  })();
}
export const sweeping = (main: Desk, now = Date.now()): boolean => { const s = of(main); return s?.on === true && now >= (s.wait ?? 0); };

export interface Progress { on: boolean; /** Chats that were counted, while that goes on. */ counted?: [number, number]; /** Whom the AI is to read about, about whom something was learned, and about whom nothing. */ people: number; learned: number; none: number; /** The day of the oldest message there is. */ since?: string }
export function progress(main: Desk): Progress | undefined {
  const s = of(main);
  if (!s) return undefined;
  const told = new Set(apart(main.db).filter((n) => n.by === "read").map((n) => n.key)), waits = new Set(s.jobs.flatMap((j) => j.who));
  const all = (s.top ?? []).flatMap((who) => { const f = friend(main, who); return f ? [{ who, done: f.at !== undefined }] : s.looked.includes(who) || waits.has(who) ? [{ who, done: s.looked.includes(who) }] : []; }), done = all.filter((x) => x.done);
  return { on: s.on, ...(s.top ? {} : { counted: [s.total - (s.left?.length ?? 0), s.total] as [number, number] }), people: all.length, learned: done.filter((x) => told.has(x.who)).length, none: done.filter((x) => !told.has(x.who)).length, ...(s.oldest ? { since: dayOf(s.oldest) } : {}) };
}

/** One chat, counted: who talked with the user there. */
async function look(room: Room, reader: GroupReader, now: number): Promise<{ oldest: number; cut?: number; found: { who: string; seen: Omit<Seen, "rooms">; n: number }[] }> {
  const rows = (await reader.past(room.chat, 1000)).filter((m) => (messageTime(m) ?? 0) > now - BACK), cut = reader.cut?.(room.chat, rows), oldest = Math.min(now, ...rows.map((m) => messageTime(m)!));
  // What sessions wrote under the user's name is nobody's talk with them.
  const said = rows.filter((m) => !m.deleted && m.msg_type !== "system" && (m.sender?.id !== reader.owner || typedBy(reader, m, cut))), at = (m: LarkMessage) => messageTime(m)!;
  if (room.group) {
    const size = await reader.size(room.chat).catch(() => undefined);
    return { oldest, cut, found: partners(said, reader.owner, size).filter((p) => p.with >= FEW).map((p) => ({ who: keyOf("wechat", p.id), n: p.with, seen: { name: p.name, days: p.days, n: p.with, last: p.last } })) };
  }
  const mine = said.filter((m) => m.sender?.id === reader.owner), theirs = said.length - mine.length, line = [...said].sort((a, b) => at(a) - at(b));
  if (mine.length < FEW || theirs < FEW) return { oldest, found: [] };
  const turns = line.filter((m, i) => i > 0 && (m.sender?.id === reader.owner) !== (line[i - 1]!.sender?.id === reader.owner)).length;
  return { oldest, found: [{ who: keyOf("wechat", room.chat), n: turns, seen: { name: room.name, days: [...new Set(mine.map((m) => dayOf(at(m))))], n: turns, last: Math.max(...said.map(at)), chat: room.chat, ...(cut === undefined ? {} : { cut }) } }] };
}

/** Everybody counted gets on the page of people. Those talked with on most days are read about. */
function choose(main: Desk, s: Sweep, now: number, remarks?: ReadonlyMap<string, string>): Sweep {
  const no = new Set((main.db.query("select v from local where k glob 'met:wechat:*'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Met).filter((m) => m.no).map((m) => m.who));
  // Whom the user switched off one by one stays off.
  const all = Object.entries(s.people).filter(([who, p]) => !no.has(who) && !(p.chat !== undefined && s.top?.includes(who) && !friend(main, who))).sort(([, a], [, b]) => b.days.length - a.days.length || b.n - a.n || b.last - a.last), top = all.slice(0, MOST), jobs = new Map<string, Job>();
  main.db.transaction(() => {
    for (const [who, p] of all) {
      for (const [chat, r] of Object.entries(p.rooms)) metBeside(main, keyOf("wechat", chat), r.name, [{ who, name: p.name, last: p.last }]);
      if (p.chat !== undefined) { metDirect(main, { who, name: p.name, last: p.last }, keyOf("wechat", p.chat)); byRemark(main, who, p.name, remarks?.get(p.chat), now); }
    }
    for (const [who, p] of top) {
      if (p.chat !== undefined) { befriend(main, { key: who, chat: p.chat, name: p.name, auto: true, days: p.days, ...(p.cut === undefined ? {} : { cut: p.cut }) }, true, now); continue; }
      const [chat, r] = Object.entries(p.rooms).sort(([, a], [, b]) => b.n - a.n)[0]!, job = jobs.get(chat) ?? { chat, ...(r.cut === undefined ? {} : { cut: r.cut }), who: [] };
      job.who.push(who); jobs.set(chat, job);
    }
  })();
  return { ...s, id: now, left: undefined, people: {}, top: top.map(([who]) => who), jobs: [...jobs.values()], looked: [] };
}

/** One step: the list of chats, one chat counted, or one group read about. The direct chats are read in friends.ts. */
export async function sweepStep(main: Desk, reader: GroupReader, list: () => Promise<Room[]>, now = Date.now(), full = busy): Promise<void> {
  const was = of(main);
  if (!was?.on || now < (was.wait ?? 0) || reader.owner === "") return;
  if (was.owner !== "" && was.owner !== reader.owner) return; // another account is signed in now
  const still = (): Sweep | null => { const s = of(main); return s?.on && s.id === was.id ? s : null; }, put = (c: Partial<Sweep>) => { const s = still(); if (s) main.set("sweep", { ...s, ...c } satisfies Sweep); };
  const over = groupStudied(main, now);
  if (over) {
    const job = was.jobs.find((j) => keyOf("wechat", j.chat) === over.chat), rest = was.jobs.filter((j) => j !== job);
    if (job) return put(over.ok ? { jobs: rest, looked: [...was.looked, ...job.who] } : { jobs: (job.tries ?? 0) + 1 < TRIES ? [...rest, { ...job, tries: (job.tries ?? 0) + 1 }] : rest });
    return;
  }
  // A computer that always has much to do gets one step every five minutes.
  if (full() && !was.rested) return put({ wait: now + 5 * 60_000, rested: true });
  if (was.rested) put({ rested: undefined });
  if (was.top && now - was.id > AGAIN) return main.set("sweep", { ...fresh(now), owner: was.owner, top: was.top, again: true } satisfies Sweep);
  if (!was.left && (!was.top || was.again)) {
    let rooms: Room[];
    try { rooms = (await list()).filter((r) => now - r.at < BACK); } catch { return put({ wait: now + 10 * 60_000 }); }
    // Direct chats first: they say most.
    return put({ owner: reader.owner, left: rooms.sort((a, b) => Number(a.group) - Number(b.group) || b.at - a.at), total: rooms.length, missed: 0, people: {}, again: undefined });
  }
  if (was.left) {
    const [room, ...rest] = was.left;
    if (!room) {
      const remarks = await reader.remarks?.(Object.values(was.people).flatMap((p) => p.chat ?? [])).catch(() => undefined), s = still();
      if (s) main.set("sweep", choose(main, s, now, remarks));
      return;
    }
    try { if (reader.ready && !(await reader.ready(now - BACK))) return; } catch { return put({ wait: now + 10 * 60_000 }); }
    let got: Awaited<ReturnType<typeof look>>;
    try { got = await look(room, reader, now); }
    catch (e) { const tries = (room.tries ?? 0) + (later(e) ? 0 : 1); return put({ wait: now + 60_000, ...(tries < TRIES ? { left: [...rest, { ...room, tries }] } : { left: rest, missed: was.missed + 1 }) }); }
    const s = still();
    if (!s) return;
    const people = { ...s.people };
    for (const { who, seen, n } of got.found) {
      const old = people[who], rooms = { ...old?.rooms, ...(room.group ? { [room.chat]: { name: room.name, n, ...(got.cut === undefined ? {} : { cut: got.cut }) } } : {}) };
      // Their name in the direct chat is the one the user gave them.
      people[who] = { ...old, ...seen, name: old?.chat !== undefined ? old.name : seen.name, days: [...new Set([...(old?.days ?? []), ...seen.days])].sort(), n: (old?.n ?? 0) + n, last: Math.max(old?.last ?? 0, seen.last), rooms };
    }
    return put({ left: rest, people, oldest: Math.min(s.oldest ?? now, got.oldest) });
  }
  // The direct chats come first.
  const job = was.jobs[0];
  if (!job || studying(main) || !mayAsk(main, now) || friends(main).some((f) => f.auto && f.at === undefined && now >= (f.wait ?? 0))) return;
  try {
    const rows = (await reader.past(job.chat, 1000)).filter((m) => (messageTime(m) ?? 0) > now - BACK && messageTime(m)! < was.id), names = new Map((main.db.query("select v from local where k glob 'met:wechat:*'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Met).filter((m) => !m.no && m.groups?.[keyOf("wechat", job.chat)] !== undefined).map((m) => [m.who, m.name]));
    if (!still()) return;
    if (!studyGroup(main, reader, keyOf("wechat", job.chat), rows, [...names].map(([who, name]) => ({ who, name })), job.cut, now)) put({ jobs: was.jobs.slice(1), looked: [...was.looked, ...job.who] });
  } catch (e) { put({ wait: now + 10 * 60_000, jobs: later(e) ? was.jobs : (job.tries ?? 0) + 1 < TRIES ? [...was.jobs.slice(1), { ...job, tries: (job.tries ?? 0) + 1 }] : was.jobs.slice(1) }); }
}
