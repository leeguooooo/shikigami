// A whole chat app beside Lark, read once the user said yes to it, with one switch: who they talk with most is counted on this Mac, and
// only the chats with those go to the AI. WeChat tells all its chats, the other apps the latest of them. One chat at a time, beside the answers, and it goes on where it stopped. Groups count too, also
// those nobody handed over: by who talks with the user there, not by who talks most.
import type { LarkMessage } from "./chat.ts";
import { aiRests, allowed, ALL, asksAgain, before, befriend, byRemark, DEEP, friends, friendsAgain, friendsRest, mayAsk, mayUse, partsFor, partsOf, passLeft, readable, readNow, spare, stopFriend, STUCK, sweepKey, typedBy, unpassed, unread, unreadable } from "./friends.ts";
import { groupStudied, stopGroupStudy, studiedChat, studyGroup, studying } from "./group-study.ts";
import { circleHints, type CircleKind } from "./relation.ts";
import { partners, type GroupReader } from "./groups.ts";
import { minutes, paused, tick } from "./know.ts";
import type { Desk } from "./oncall.ts";
import { busy, forgetLines } from "./session-lines.ts";
import { takeContacts } from "./contact.ts";
import { hasImpressions } from "./impression.ts";
import { apart, hiddenApp, type AppName, appOf, keyOf, metBeside, metDirect, notMet, type Met } from "./people.ts";
import { dayOf } from "./talk.ts";
import { messageTime } from "../../wake.ts";
import { later } from "../later.ts";
import { troubleIn } from "../../run-trouble.ts";

export interface Room { chat: string; /** Their id, where it is not the chat's. */ peer?: string; name: string; group: boolean; /** When it was last used. */ at: number }
const DAY = 86_400_000, AGAIN = 30 * DAY, TRIES = 3, REST_MS = 5 * 60_000;
/** So often it is looked up whether older messages came, in so many chats. */
const PEEK_MS = 15 * 60_000, PEEKS = 10;
/** So far back a group is looked at. */
const WINDOW = 180 * DAY;
/** Transcripts of sessions are kept for so long. What was added to them is looked up so often while the chats are counted, or for a moment now and then while there is much to read. */
const KEPT = 180 * DAY, LINES_MS = 5 * 60_000, LINES_SOON = 30_000, LINES_STEP = 5_000;
/** The AI reads about these first: those talked with on most days. The others come after them, and are looked at again less often. */
export const MOST = 40;
/** With fewer lines than this from either side the AI has nothing to read, and in a group it is not talking. */
const FEW = 3;
/** So often the user talks with somebody in a group that it says something beside their direct chat. */
const OFTEN = 10;
/** So many days of talk are enough to tell who is talked with most. */
const DAYS = 180;
/** What is counted, and how, changed so often. A count of before goes on by today's rules. */
const RULE = 3;
interface Seen { name: string; /** Days on which the two talked. */ days: string[]; n: number; last: number; chat?: string; peer?: string; cut?: number; /** Enough for the AI to read. */ ask?: true; /** So many questions the direct chat is worth. */ want?: number; /** The oldest message in the direct chat. */ start?: number; rooms: Record<string, { name: string; n: number; cut?: number }> }
interface Job { chat: string; cut?: number; who: string[]; /** On so many days the user talked with the one they talk with most there. */ days?: number; tries?: number; /** It failed: not again before. */ wait?: number; /** None of them is among those talked with most. */ far?: true }
type Left = Room & { tries?: number };
/** left: what is still to be counted, until there is a top. looked: who was read about in a group. again: they are counted anew, as every month. */
interface Sweep {
  on: boolean; id: number; owner: string; left?: Left[]; total: number; missed: number; oldest?: number; people: Record<string, Seen>; top?: string[]; jobs: Job[]; looked: string[]; again?: true; wait?: number;
  /** The transcripts on this computer are read before the AI reads. */ prep?: true; /** When the last chats were counted. */ ticks?: number[]; rule?: number;
  /** Counted before all transcripts were read: who seemed to talk there. It is looked at again after that. */ unsure?: (Left & { who: string[] })[];
  /** The AI waits for the computer until then. */ rest?: number;
  /** The user agreed to more than the first MOST. */ wide?: true; /** So many are left out without that. */ more?: number; /** And to the first pass being done at once, beside the questions of each day. */ fast?: true; /** And with nearly all of the allowance, by a button that says how much is left. */ full?: true; /** Until then with everything that is left of it, by the same button once it stood still. */ all?: number; /** When it was last looked up whether older messages came. */ peek?: number; /** Groups that could not be read, and who is in them. */ lost?: string[];
  /** Whom the user switched off one by one. */ off?: string[];
}
/** The apps that can be read whole. */
export type SideApp = Exclude<Desk["app"], "lark">;
const of = (main: Desk, app: SideApp): Sweep | null => main.get<Sweep | null>(sweepKey(app)) ?? null;
/** What the AI is asked about a group is one thing for all apps: only that of this app is meant here. */
const ofApp = (main: Desk, app: SideApp): boolean => { const c = studiedChat(main); return c !== undefined && appOf(c) === app; };
const fresh = (now: number): Sweep => ({ on: true, id: now, owner: "", total: 0, missed: 0, people: {}, jobs: [], looked: [], rule: RULE });
/** Counted from the start, with what the user said and what the AI has read kept. */
const anew = (s: Sweep, now: number): Sweep => ({ ...fresh(now), on: s.on, owner: s.owner, ...(s.wide ? { wide: true as const } : {}), ...(s.fast ? { fast: true as const } : {}), ...(s.full ? { full: true as const } : {}), ...(s.all ? { all: s.all } : {}), ...(s.off ? { off: s.off } : {}), ...(s.top ? { top: s.top, again: true as const } : {}), ...(s.unsure ? { unsure: s.unsure } : {}), ...(s.oldest ? { oldest: s.oldest } : {}) });

/** The user's yes, or their stop. What was learned stays; begun again it goes on where it stopped. */
export function sweep(main: Desk, on: boolean, now = Date.now(), app: SideApp = "wechat"): void {
  const s = of(main, app);
  if (on) main.set(sweepKey(app), s ? { ...s, on, wait: undefined, rest: undefined, ticks: undefined, ...agree(s), fast: true, ...(s.on && s.more ? { full: true as const } : {}) } : { ...fresh(now), wide: true, fast: true }); else if (s) { if (ofApp(main, app)) stopGroupStudy(main); main.set(sweepKey(app), { ...s, on }); }
}
/** The first pass is not over, and shares the questions of each day: the user wants it done at once, and with those left out so far. False: it is over, or that was agreed to already. */
export function hurry(main: Desk, app: SideApp): boolean {
  const s = of(main, app);
  if (!s?.on || (!s.more && (s.full || firstLeft(main, app, s) === 0))) return false;
  main.set(sweepKey(app), { ...s, ...(s.more ? agree(s) : {}), wait: undefined, fast: true, full: true } satisfies Sweep);
  return true;
}
/** It stands still to leave the rest of the allowance to the user, or for today, and they want it read all the same: on until nothing is left, or the allowance is a new one. False: nothing is left to read. */
export function goOn(main: Desk, app: SideApp, now = Date.now()): boolean {
  const s = of(main, app);
  if (!s?.on || firstLeft(main, app, s) === 0) return false;
  main.set(sweepKey(app), { ...s, ...(s.more ? agree(s) : {}), wait: undefined, rest: undefined, fast: true, full: true, all: allowed(now)?.until ?? now + DAY } satisfies Sweep);
  friendsAgain(main);
  return true;
}
/** So many questions are left of the first pass. */
const firstLeft = (main: Desk, app: SideApp, s: Sweep): number => friends(main).filter((f) => appOf(f.key) === app && (f.fail?.n ?? 0) < STUCK).reduce((n, f) => n + passLeft(f), s.jobs.length);
/** Nothing in that app is asked about any more, for as long as its people are hidden. The switch stays as it is. */
export function rest(main: Desk, app: SideApp): void { if (ofApp(main, app)) stopGroupStudy(main); stopFriend(main, app); }
/** The yes is for everybody worth it. Those left out until now are found by counting again, which takes no AI. */
const agree = (s: Sweep): Partial<Sweep> => (s.wide ? {} : { wide: true, more: undefined, ...(s.top && !s.left && s.more ? { again: true } : {}) });
/** The user has more chats on this computer now, such as those moved over from the phone. */
export function recount(main: Desk, now = Date.now(), app: SideApp = "wechat"): boolean {
  const s = of(main, app);
  if (!s?.on) return false;
  main.set(sweepKey(app), { ...anew(s, now), looked: s.looked } satisfies Sweep);
  return true;
}
/** Everything that was read in that app goes, and what the user said stays. */
export function unsweep(main: Desk, app: SideApp = "wechat"): void {
  if (ofApp(main, app)) stopGroupStudy(main);
  if (app === "wechat") forgetLines(main.db);
  for (const f of friends(main)) if (f.auto && appOf(f.key) === app) befriend(main, f, false);
  main.db.transaction(() => {
    for (const n of apart(main.db)) if (n.by === "read" && appOf(n.key) === app) main.db.run("delete from local where k=?", ["apart:" + n.key + "|" + n.what]);
    main.db.run("delete from local where k glob ? and json_extract(v,'$.by')<>'said' and json_extract(v,'$.no') is null", ["contact:" + app + ":*"]);
    main.db.run("delete from local where k glob ? and json_extract(v,'$.by')='read' and json_extract(v,'$.no') is null", ["own:" + app + ":*"]);
    main.db.run("delete from local where (k glob 'impress:*' or k glob 'gist:*') and json_extract(v,'$.by')='read' and json_extract(v,'$.key') glob ?", [app + ":*"]);
    main.db.run("delete from local where k=? or (k glob ? and json_extract(v,'$.no') is null)", [sweepKey(app), "met:" + app + ":*"]);
  })();
}
export const sweeping = (main: Desk, app: SideApp = "wechat", now = Date.now()): boolean => { const s = of(main, app); return s?.on === true && now >= (s.wait ?? 0); };
/** How far the counting is, while it goes on: another step has something to do as long as this changes. */
export function counting(main: Desk, app: SideApp, now = Date.now()): string | undefined {
  const s = sweeping(main, app, now) ? of(main, app)! : undefined;
  return !s || (s.top && !s.left && !s.again && s.rule === RULE) || s.prep ? undefined : [s.id, s.rule, s.total, s.left?.length, s.unsure?.length].join(" ");
}
/** Only the AI waits for a computer that has much to do. One that always has gets a reading every five minutes. */
export function resting(main: Desk, app: AppName, now = Date.now(), full = busy): boolean {
  const s = app === "lark" ? null : of(main, app as SideApp), put = (rest: number | undefined) => main.set(sweepKey(app), { ...s!, rest } satisfies Sweep);
  if (!s?.on || (s.rest !== undefined && now < s.rest)) return s?.on === true;
  if (s.rest === undefined && full()) { put(now + REST_MS); return true; }
  if (s.rest !== undefined) put(undefined);
  return false;
}

export interface Progress {
  on: boolean; /** Chats that were counted, while that goes on. */ counted?: [number, number]; /** So many people of this app are on the page. */ shown: number;
  /** Whom the AI is to read about, about whom something was learned, and about whom nothing. */ people: number; learned: number; none: number;
  /** Whose chat the AI reads now, or the name of the group. */ now?: string; /** So many more could be read about, if the user agrees. */ more?: number;
  /** Why it stands still: everything is paused, the computer has much to do, what sessions sent is looked up first, the app cannot be read or has another account, the questions of today are used up, the rest of the allowance is left to the user, or there is no rest. */ why?: "paused" | "busy" | "records" | "unread" | "account" | "today" | "spare" | "used";
  /** When it goes on, if that is known. */ next?: number; /** How long the counting takes. */ minutes?: number; /** When somebody was last read about. */ last?: number; /** So many questions the first pass still takes, where the user can have it done at once. */ first?: number; /** So many it takes at all. */ left?: number; /** The first pass had its questions for today. */ cap?: true; /** So many could not be read, though tried again and again. */ lost?: number; /** The day of the oldest message there is. */ since?: string;
}
export function progress(main: Desk, now = Date.now(), app: SideApp = "wechat"): Progress | undefined {
  const s = of(main, app);
  if (!s) return undefined;
  const told = new Set([...apart(main.db).filter((n) => n.by === "read").map((n) => n.key), ...hasImpressions(main.db)]), jobs = new Set(s.jobs.flatMap((j) => j.who)), looked = new Set(s.looked), lost = new Set(s.lost), by = new Map(friends(main).map((f) => [f.key, f])), counts = !s.top || s.left !== undefined || s.again === true;
  const all = (s.top ?? []).flatMap((who) => { const f = by.get(who); return f ? [{ who, done: !unpassed(f) || (f.fail?.n ?? 0) >= STUCK, lost: unpassed(f) }] : looked.has(who) || jobs.has(who) ? [{ who, done: looked.has(who), lost: false }] : lost.has(who) ? [{ who, done: true, lost: true }] : []; }), done = all.filter((x) => x.done);
  const desk = main.others.find((d) => d.ref === app), me = desk?.plan()?.owner, open = counts || done.length < all.length, shut = unreadable(main, app, now), waits = now < (s.wait ?? 0) || shut !== undefined, left = firstLeft(main, app, s), most = mayUse(s, now), full = !mayAsk(main, now, s.fast && left > 0 ? most : undefined), near = s.fast && left > 0 ? spare(now, most) : undefined, here = met(main, app).filter((m) => !m.no);
  const run = readNow(main), group = ofApp(main, app) ? studiedChat(main) : undefined, reads = run && appOf(run.key) === app ? run.name : group && here.find((m) => m.groups?.[group])?.groups?.[group];
  const why = !s.on ? undefined : paused(main, desk) ? "paused" : !open ? undefined : !desk?.plan() || desk.get("error") ? "unread" : s.owner !== "" && me && me !== s.owner ? "account"
    : s.prep ? "records" : counts ? (waits ? "unread" : undefined) : reads ? undefined : waits ? "unread" : near !== undefined ? (most === ALL ? "used" : "spare") : full ? "today" : now < (s.rest ?? 0) ? "busy" : undefined;
  const next = why === "today" ? asksAgain(main) : why === "spare" || why === "used" ? near : why === "busy" ? s.rest : why === "unread" && waits ? Math.max(s.wait ?? 0, shut ?? 0) : undefined, still = why || !s.on ? undefined : counts ? minutes(s.ticks, s.left?.length ?? 0) : s.fast && left > 0 ? Math.ceil((left * EACH_MS) / 60_000) : undefined;
  const last = Math.max(0, ...(s.top ?? []).map((who) => by.get(who)?.at ?? 0));
  return { on: s.on, shown: here.length, ...(next ? { next } : {}), ...(still ? { minutes: still } : {}), ...(last ? { last } : {}), ...(counts ? { counted: [s.total - (s.left?.length ?? 0), s.total] as [number, number] } : {}), people: all.length, learned: done.filter((x) => told.has(x.who)).length, none: done.filter((x) => !told.has(x.who)).length, ...((n) => (n ? { lost: n } : {}))(done.filter((x) => x.lost).length), ...(s.on && !counts && (s.more || (left > 0 && !s.full && (!s.fast || near !== undefined))) ? { first: left + (s.more ?? 0) } : {}), ...(why === "today" && s.fast && left > 0 ? { cap: true as const } : {}), ...(s.on && !counts && left > 0 ? { left } : {}),
    ...(reads && s.on ? { now: reads } : {}), ...(s.more && !counts ? { more: s.more } : {}), ...(why ? { why } : {}), ...(s.oldest ? { since: dayOf(s.oldest) } : {}) };
}

/** Where the reading of one person's chats is, for the card: still to come, could not be read and why, or read without finding anything. */
export type Study = { state: "queue" | "now" | "none" } | { state: "fail"; why: "unread" | "ai" };
export function studied(main: Desk, app: SideApp): (who: string) => Study | undefined {
  const s = of(main, app), by = new Map(friends(main).map((f) => [f.key, f])), run = readNow(main)?.key, jobs = new Set(s?.jobs.flatMap((j) => j.who)), looked = new Set(s?.looked), lost = new Set(s?.lost);
  return (who) => {
    const f = by.get(who);
    if (f && (s?.on || !f.auto)) return f.kin ? undefined : run === who ? { state: "now" } : f.fail ? { state: "fail", why: f.fail.why } : f.at === undefined || (s?.on && unpassed(f)) ? { state: "queue" } : { state: "none" };
    return !s?.on ? undefined : jobs.has(who) ? { state: "queue" } : lost.has(who) ? { state: "fail", why: "unread" } : looked.has(who) ? { state: "none" } : undefined;
  };
}
/** One question of the first pass takes about so long, with the look that begins it. */
const EACH_MS = 60_000;

/** What WeChat writes by itself when somebody is added. The words that came with the request stand right before it, as if they had been said. */
const ADDED = /^(?:我通过了你的(?:朋友|好友)验证请求|我通過了你的(?:朋友|好友)驗證請求|I['’]ve accepted your friend request)/i;
/** Without what only comes of adding each other. */
function talked(line: readonly LarkMessage[]): LarkMessage[] {
  const drop = new Set<LarkMessage>();
  line.forEach((m, i) => {
    if (!ADDED.test(m.content?.trim() ?? "")) return;
    drop.add(m);
    const greeting = line.slice(0, i).findLast((x) => x.sender?.id !== m.sender?.id);
    if (greeting && messageTime(m)! - messageTime(greeting)! < 2 * 60_000) drop.add(greeting);
  });
  return line.filter((m) => !drop.has(m));
}
/** One chat, counted: who talked with the user there, however long ago. ask: there is something for the AI to read. */
async function look(app: SideApp, room: Room, reader: GroupReader, now: number): Promise<{ roster?: string[]; oldest: number; rows: readonly LarkMessage[]; cut?: number; found: { who: string; seen: Omit<Seen, "rooms">; n: number }[] }> {
  const at = (m: LarkMessage) => messageTime(m)!, rows = (await (room.group ? reader.group(room.chat, now - WINDOW) : reader.past(room.chat, DEEP, room.peer))).filter((m) => (messageTime(m) ?? 0) > (room.group ? now - WINDOW : 0)), cut = reader.cut?.(room.chat, rows), oldest = rows.reduce((a, m) => Math.min(a, at(m)), now);
  // What sessions wrote under the user's name is nobody's talk with them.
  const said = rows.filter((m) => !m.deleted && m.msg_type !== "system" && (m.sender?.id !== reader.owner || typedBy(reader, m, cut)));
  if (room.group) {
    // The same membership read previously used only for the group size.
    const roster = await reader.roster?.(room.chat).catch(() => undefined);
    const size = reader.roster ? roster?.length : await reader.size(room.chat).catch(() => undefined);
    return { roster, oldest, rows, cut, found: partners(said, reader.owner, size).filter((p) => p.with >= FEW).map((p) => ({ who: keyOf(app, p.id), n: p.with, seen: { name: p.name, days: p.days, n: p.with, last: p.last, ask: true as const } })) };
  }
  const line = talked([...said].sort((a, b) => at(a) - at(b))), mine = line.filter((m) => m.sender?.id === reader.owner), theirs = line.length - mine.length;
  if (mine.length === 0 || theirs === 0) return { oldest, rows: [], found: [] };
  const turns = line.filter((m, i) => i > 0 && (m.sender?.id === reader.owner) !== (line[i - 1]!.sender?.id === reader.owner)).length;
  const days = [...new Set(mine.map((m) => dayOf(at(m))))].slice(-DAYS), want = partsOf(line.filter((m) => m.msg_type === "text" && m.content?.trim()).reverse(), partsFor(days.length)).length;
  return { oldest, rows, found: [{ who: keyOf(app, room.peer ?? room.chat), n: turns, seen: { name: room.name, days, want, start: oldest, n: turns, last: at(line.at(-1)!), chat: room.chat, ...(mine.length < FEW || theirs < FEW ? {} : { ask: true as const }), ...(room.peer === undefined ? {} : { peer: room.peer }), ...(cut === undefined ? {} : { cut }) } }] };
}

// Only annotate already known direct contacts. Membership is not conversation:
// never create a person, change closeness, or feed a silent member to the AI.
export function recordCircle(main:Desk,room:Pick<Room,"chat"|"name">,ids:readonly string[],excluded:ReadonlySet<string>,category?:CircleKind):void {
  const chat=keyOf("wechat",room.chat);
  const kind=category ?? circleHints([{chat,name:room.name}])[0]?.kind;
  const roster=new Set(ids.map(id=>keyOf("wechat",id)));
  for (const m of met(main,"wechat")) {
    if (!m.direct || m.no) continue;
    const next=roster.has(m.who) && !excluded.has(m.who) ? kind : undefined;
    if (m.circleRooms?.[chat]===next) continue;
    const rooms={...m.circleRooms};
    if (next) rooms[chat]=next;
    else delete rooms[chat];
    main.set("met:"+m.who,{...m,circleRooms:Object.fromEntries(Object.entries(rooms).slice(-60))});
  }
}

/** Whoever was found in a chat is on the page of people at once. */
function show(main: Desk, app: SideApp, room: Pick<Room, "chat" | "name" | "group">, found: readonly { who: string; seen: Omit<Seen, "rooms"> }[]): void {
  const at = keyOf(app, room.chat);
  if (room.group) metBeside(main, at, room.name, found.map(({ who, seen }) => ({ who, name: seen.name, last: seen.last, days: seen.days })));
  else for (const { who, seen } of found) metDirect(main, { who, name: seen.name, last: seen.last, days: seen.days }, at);
}
const met = (main: Desk, app: SideApp): Met[] => (main.db.query("select v from local where k glob ?").all("met:" + app + ":*") as { v: string }[]).map((r) => JSON.parse(r.v) as Met);
/** All are counted: those talked with on most days are read about first. The few lines of the others need no AI. */
function choose(main: Desk, app: SideApp, s: Sweep, now: number, remarks?: ReadonlyMap<string, string>): Sweep {
  const no = new Set(met(main, app).filter((m) => m.no).map((m) => m.who)), here = new Set(friends(main).map((f) => f.key)), looked = new Set(s.looked), before = new Set(s.top);
  // Whom the user switched off one by one stays off, however often they are counted.
  const off = new Set([...(s.off ?? []).filter((who) => !here.has(who)), ...Object.entries(s.people).flatMap(([who, p]) => (p.chat !== undefined && before.has(who) && !here.has(who) ? [who] : []))]);
  const all = Object.entries(s.people).filter(([who, p]) => p.ask && !no.has(who) && !off.has(who)).sort(([, a], [, b]) => b.days.length - a.days.length || b.n - a.n || b.last - a.last), top = s.wide ? all : all.slice(0, MOST), jobs = new Map<string, Job>();
  main.db.transaction(() => {
    for (const [who, p] of Object.entries(s.people)) if (p.chat !== undefined && !no.has(who)) byRemark(main, who, p.name, remarks?.get(p.chat), now);
    for (const [i, [who, p]] of top.entries()) {
      const far = i >= MOST ? { far: true as const } : {};
      if (p.chat !== undefined) { befriend(main, { key: who, chat: p.chat, ...(p.peer === undefined ? {} : { peer: p.peer }), name: p.name, auto: true, days: p.days, ...(p.want ? { want: p.want } : {}), ...(p.start ? { start: p.start } : {}), ...far, ...(p.cut === undefined ? {} : { cut: p.cut }) }, true, now); }
      const [chat, r] = Object.entries(p.rooms).sort(([, a], [, b]) => b.n - a.n)[0] ?? [];
      // Who also has a direct chat is read about in the group where the two talk a lot.
      if (chat === undefined || looked.has(who) || (p.chat !== undefined && r!.n < OFTEN)) continue;
      const job = jobs.get(chat) ?? { chat, ...(r!.cut === undefined ? {} : { cut: r!.cut }), who: [], days: p.days.length, ...far };
      job.who.push(who); jobs.set(chat, job);
    }
  })();
  return { ...s, id: now, left: undefined, again: undefined, unsure: undefined, people: {}, top: top.map(([who]) => who), more: all.length - top.length || undefined, off: off.size ? [...off] : undefined, lost: undefined, jobs: [...jobs.values()] };
}

/** Which transcripts were read, and when to look again. */
const lines = new WeakMap<Desk, { ok: boolean; next: number }>();
/** Is it known what sessions sent? ms: how long this may take now. */
async function known(main: Desk, reader: GroupReader, now: number, ms?: number): Promise<boolean> {
  if (!reader.ready) return true;
  const was = lines.get(main);
  if (was && now < was.next && now >= was.next - LINES_MS && (was.ok || ms !== undefined)) return was.ok;
  const ok = await reader.ready(now - KEPT, ms);
  lines.set(main, { ok, next: now + (ok ? LINES_MS : LINES_SOON) });
  return ok;
}

/** One step: the list of chats, one chat counted, or one group read about. The direct chats are read in friends.ts. */
export async function sweepStep(main: Desk, reader: GroupReader, list: () => Promise<Room[]>, now = Date.now(), full = busy, app: SideApp = "wechat"): Promise<void> {
  const was = of(main, app), slot = sweepKey(app);
  if (!was?.on || now < (was.wait ?? 0) || reader.owner === "") return;
  if (was.owner !== "" && was.owner !== reader.owner) return; // another account is signed in now
  const still = (): Sweep | null => { const s = of(main, app); return s?.on && s.id === was.id ? s : null; }, put = (c: Partial<Sweep>) => { const s = still(); if (s) main.set(slot, { ...s, ...c } satisfies Sweep); };
  const over = ofApp(main, app) ? groupStudied(main, now) : undefined;
  /** It is tried again soon and keeps its place, and is given up after so many times. */
  const failed = (job: Job): Partial<Sweep> => { const tries = (job.tries ?? 0) + 1; return tries < TRIES ? { jobs: was.jobs.map((j) => (j === job ? { ...job, tries, wait: now + REST_MS } : j)) } : { jobs: was.jobs.filter((j) => j !== job), lost: [...new Set([...(was.lost ?? []), ...job.who])] }; };
  if (over) {
    const job = was.jobs.find((j) => keyOf(app, j.chat) === over.chat);
    if (over.again) return;
    if (over.why !== undefined && over.why !== "failed") return friendsRest(main, over.why, now); // it says nothing about the group
    return job && put(over.ok ? { jobs: was.jobs.filter((j) => j !== job), looked: [...was.looked, ...job.who] } : failed(job));
  }
  if (was.rule !== RULE) return renew(main, app, was, now, list, put);
  if (was.top && !was.left && !was.again && now - was.id > AGAIN) return main.set(slot, anew(was, now) satisfies Sweep);
  if (was.top && !was.left && !was.again && reader.older && now - (was.peek ?? was.id) > PEEK_MS && unreadable(main, app, now) === undefined) {
    // Moved over from the phone, older chats are there without a word. A few chats are looked at each time, one after the other.
    put({ peek: now });
    const all = friends(main).filter((f) => appOf(f.key) === app && f.start !== undefined && !f.kin && reader.holds?.(f.chat) !== false), from = all.length ? (Math.floor(now / PEEK_MS) * PEEKS) % all.length : 0;
    for (const f of [...all.slice(from), ...all.slice(0, from)].slice(0, PEEKS)) try { if (await reader.older(f.chat, f.start! - DAY)) { recount(main, now, app); return; } } catch { return; }
    if (!still()) return;
  }
  if (!was.left && (!was.top || was.again)) {
    let rooms: Room[];
    try { rooms = await list(); } catch { return put({ wait: now + 10 * 60_000 }); }
    return put({ owner: reader.owner, left: inTurn(rooms), total: rooms.length, missed: 0, people: {}, again: undefined });
  }
  if (was.left) {
    const all = was.left.length === 0, room: Left | undefined = was.left[0] ?? was.unsure?.[0];
    let sure: boolean;
    try { sure = await known(main, reader, now, all ? undefined : LINES_STEP); } catch { if (all) return put({ wait: now + 10 * 60_000 }); sure = false; }
    // The page has everybody by now. The AI needs to know who wrote what.
    if (all && !sure) return was.prep ? undefined : put({ prep: true });
    if (was.prep) put({ prep: undefined });
    if (!room) {
      const remarks = await reader.remarks?.(Object.values(was.people).flatMap((p) => p.chat ?? [])).catch(() => undefined), s = still();
      if (s) main.set(slot, choose(main, app, s, now, remarks));
      return;
    }
    const rest = all ? { unsure: was.unsure!.slice(1) } : { left: was.left.slice(1) };
    let got: Awaited<ReturnType<typeof look>>;
    try { got = await look(app, room, reader, now); }
    catch (e) {
      // A chat app that is closed says nothing about the chat.
      const tries = (room.tries ?? 0) + (later(e) || (e as { closed?: unknown }).closed === true ? 0 : 1), again = { ...room, tries };
      return put({ wait: now + 60_000, ...(tries >= TRIES ? { ...rest, missed: was.missed + 1 } : all ? { unsure: [...rest.unsure!, again as Left & { who: string[] }] } : { left: [...rest.left!, again] }) });
    }
    const s = still();
    if (!s) return;
    // How far back it goes is told by the direct chats: a group has old messages of others too.
    const oldest = room.group ? s.oldest : Math.min(s.oldest ?? now, got.oldest), ticks = all ? s.ticks : tick(s.ticks, now);
    main.db.transaction(() => {
      show(main, app, room, got.found);
      if (app==="wechat" && room.group && got.roster?.length && got.roster.every(Boolean) && reader.owner===s.owner) {
        recordCircle(main, room, got.roster, new Set(s.off ?? []));
      }
      takeContacts(main, app, got.rows, reader.owner, { name: room.name, direct: !room.group, ...(room.group ? {} : { who: keyOf(app, room.peer ?? room.chat) }) });
      const here = got.found.map((f) => f.who), old = s.unsure?.find((r) => r.chat === room.chat)?.who ?? [], unsure = s.unsure?.filter((r) => r.chat !== room.chat) ?? [];
      if (!sure && here.length > 0) return put({ ...rest, oldest, ticks, unsure: [...unsure, { ...room, who: [...new Set([...old, ...here])] }] });
      // Only sessions wrote to them there.
      if (sure) for (const who of old) if (!here.includes(who)) notMet(main, who, keyOf(app, room.chat));
      const people = { ...s.people };
      for (const { who, seen, n } of got.found) {
        const old = people[who], rooms = { ...old?.rooms, ...(room.group ? { [room.chat]: { name: room.name, n, ...(got.cut === undefined ? {} : { cut: got.cut }) } } : {}) };
        // Their name in the direct chat is the one the user gave them.
        people[who] = { ...old, ...seen, name: old?.chat !== undefined ? old.name : seen.name, days: [...new Set([...(old?.days ?? []), ...seen.days])].sort().slice(-DAYS), n: (old?.n ?? 0) + n, last: Math.max(old?.last ?? 0, seen.last), rooms };
      }
      put({ ...rest, people, ticks, oldest, ...(sure ? { unsure } : {}) });
    })();
    return;
  }
  // Direct chats and groups have one order: whom the user talks with on most days, first.
  const job = was.jobs.filter((j) => now >= (j.wait ?? 0)).sort((a, b) => (b.days ?? 0) - (a.days ?? 0))[0];
  if (!job || studying(main) || readNow(main) || aiRests(main, now) || unreadable(main, app, now) !== undefined || !mayAsk(main, now, was.fast ? mayUse(was, now) : undefined) || before(main, app, job.days ?? 0, now) || resting(main, app, now, full)) return;
  try {
    if (!(await known(main, reader, now))) return;
    const rows = (await reader.group(job.chat, now - WINDOW)).filter((m) => (messageTime(m) ?? 0) > now - WINDOW && messageTime(m)! < was.id), names = new Map(met(main, app).filter((m) => !m.no && m.groups?.[keyOf(app, job.chat)] !== undefined).map((m) => [m.who, m.name]));
    readable(main, app);
    if (!still()) return;
    if (!studyGroup(main, reader, keyOf(app, job.chat), rows, [...names].map(([who, name]) => ({ who, name })), job.cut, now, was.fast)) put({ jobs: was.jobs.filter((j) => j !== job), looked: [...was.looked, ...job.who] });
  } catch (e) {
    const why = troubleIn(e);
    if (why !== undefined && why !== "failed") return friendsRest(main, why, now);
    if (unread(main, app, keyOf(app, job.chat), e, now)) put(failed(job));
  }
}
/** Direct chats first: they say most. Then the latest. */
const inTurn = (rooms: readonly Room[]): Room[] => [...rooms].sort((a, b) => Number(a.group) - Number(b.group) || b.at - a.at);
/** A count begun by the rules of before: whom it found is shown at once, and it goes on. What it passed over comes after the rest, so the number of chats grows and none is lost. */
async function renew(main: Desk, app: SideApp, was: Sweep, now: number, list: () => Promise<Room[]>, put: (c: Partial<Sweep>) => void): Promise<void> {
  if (!was.left) return put({ rule: RULE, prep: undefined, wait: undefined, looked: [], oldest: undefined, ...(was.top ? { again: true } : {}) });
  let rooms: Room[];
  try { rooms = await list(); } catch { return put({ wait: now + 60_000 }); }
  const people = Object.fromEntries(Object.entries(was.people).map(([who, p]) => [who, { ...p, ask: true as const }])), had = new Set([...was.left.map((r) => r.chat), ...Object.values(people).flatMap((p) => [...(p.chat === undefined ? [] : [p.chat]), ...Object.keys(p.rooms)])]), more = inTurn(rooms.filter((r) => !had.has(r.chat)));
  main.db.transaction(() => {
    for (const [who, p] of Object.entries(people)) {
      for (const [chat, r] of Object.entries(p.rooms)) show(main, app, { chat, name: r.name, group: true }, [{ who, seen: p }]);
      if (p.chat !== undefined) show(main, app, { chat: p.chat, name: p.name, group: false }, [{ who, seen: p }]);
    }
    put({ rule: RULE, prep: undefined, wait: undefined, people, left: [...was.left!, ...more], total: was.total + more.length });
  })();
}

// A completed sweep used to retain only speakers. Backfill known contacts
// without replaying group conversations or starting another AI pass.
// Queue only identifiers and categories in memory, one group per idle tick.
type RosterQueue = { owner: string; sweep: number; after: number; pending: { chat: string; category: CircleKind }[] };
const rosterQueues = new WeakMap<Desk,RosterQueue>();
export async function refreshCircles(main: Desk, desk: Desk, reader: GroupReader, list: () => Promise<Room[]>, now = Date.now()): Promise<void> {
  const s = of(main,"wechat"), owner = reader.owner;
  if (!reader.roster || !owner || desk.ref !== "wechat" || !s?.on || s.owner !== owner || s.left || !s.top || s.again) return;
  const allowed = () => {
    const current = of(main,"wechat");
    return !main.stopping && !paused(main,desk) && !hiddenApp(main,"wechat") && current?.on &&
      current.id === s.id && current.owner === owner && reader.owner === owner ? current : undefined;
  };
  if (!allowed()) return;
  let queue = rosterQueues.get(main);
  if (!queue || queue.owner !== owner || queue.sweep !== s.id || (queue.pending.length===0 && now>=queue.after)) {
    queue={owner,sweep:s.id,after:now+10*60_000,pending:[]};
    rosterQueues.set(main,queue);
    const rooms=await list();
    if (!allowed() || rosterQueues.get(main)!==queue) return;
    const topics = new Map<string,CircleKind>();
    for(const room of rooms) if(room.group && room.chat && reader.holds?.(room.chat)!==false){
      const category=circleHints([room])[0]?.kind;
      if(category)topics.set(room.chat,category);
    }
    queue.pending=Array.from(topics,([chat,category])=>({chat,category}));
    queue.after=now+DAY;
  }
  const next=queue.pending.shift();
  if(!next || reader.holds?.(next.chat)===false)return;
  const ids=await reader.roster(next.chat);
  if (!ids.length || !ids.every(Boolean) || rosterQueues.get(main)!==queue) return;
  main.db.transaction(()=>{
    const current=allowed();
    if(current && reader.holds?.(next.chat)!==false) recordCircle(main,{chat:next.chat,name:""},ids,new Set(current.off??[]),next.category);
  }).immediate();
}
