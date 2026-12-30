// Is somebody there now, until when not, and how that is known. The one place that decides it; leaves are kept by away.ts, which is asked
// first. Calendars are read only when somebody asks, as far as they are open to the user anyway: nothing is requested, changed or guessed.
// What was read stays on this Mac for ten minutes, without titles, and there is no history of it.
import type { Locale } from "../../i18n.ts";
import { daytime, when } from "../../when.ts";
import { AppTrouble } from "../app-trouble.ts";
import { atClock, awayAt, backOn, dayKey, dayText, leaves, plus, spanText, untilText, type Leave } from "./away.ts";
import { why } from "./calendar.ts";
import { ME, traitsIn } from "./card.ts";
import { absent, comesUp, leftIn } from "./left.ts";
import { facts, person } from "./know.ts";
import type { Desk } from "./oncall.ts";
import { appOf, circleOf, keyOf, personOf, persons } from "./people.ts";

const MINUTE = 60_000, HOUR = 60 * MINUTE, KEEP = 10 * MINUTE, DAYS = 7;
/** Two meetings with less in between are one stretch. */
const GAP = 5 * MINUTE;

/** A time that is taken in somebody's calendar. leave: a whole day whose title, which they show, says so. */
export interface Block { at: number; end: number; whole?: true; leave?: true; /** From a status they set, not from a calendar. */ status?: true }
/** left: not in the company any more. none: that app has no calendar that can be asked. mac: the app on this Mac has not read it lately, or not that far ahead. */
export type Unknown = "left" | "hidden" | "scope" | "signin" | "failed" | "none" | "mac";
/** Thrown by an app that cannot tell. */
export class Unseen extends Error { constructor(public why: Unknown) { super("calendar: " + why); } }
export type State =
  /** noted: by the user. said: by them, in a chat. calendar: it stands there. was: what had been noted, where the calendar says otherwise. */
  | { is: "leave"; from: string; to: string; by: "noted" | "said" | "calendar"; was?: { from: string; to: string } }
  | { is: "busy"; from: number; until: number; whole?: true; status?: true }
  /** Nothing at that time; next: when something begins, on the same day. */
  | { is: "clear"; next?: number }
  /** Nothing for days. They may keep their calendar elsewhere, so it does not mean that they have time. */
  | { is: "blank" }
  | { is: "unseen"; why: Unknown };
interface Kept { read: number; from: number; to: number; blocks: Block[]; why?: Unknown }

type Row = Record<string, any>;
const LEAVE = /请假|休假|年假|调休|病假|事假|产假|陪产假|育儿假|\bOOO\b|\bout of (?:the )?office\b|\b(?:on |annual |sick |parental )?leave\b|\b(?:on )?vacation\b|\bPTO\b|\bday off\b|休暇|有休|年休|有給|(?<!\p{L})(?:de )?vacaciones(?!\p{L})|fuera de la oficina/giu;
/** Only a title that says nothing else: "Plan the leave rota" and somebody else's leave are not theirs. */
export function saysLeave(title: string, name: string): boolean {
  const left = title.replace(LEAVE, " ");
  return left !== title && !/[\p{L}]/u.test((name ? left.split(name).join(" ") : left).replace(/全天|一天|中|(?<!\p{L})(?:full|all|whole) day(?!\p{L})/giu, " "));
}
const midnight = (day: unknown) => atClock(String(day));
/** What Lark shows of somebody's own calendar. */
async function larkTaken(desk: Desk, id: string, name: string, from: number, to: number): Promise<Block[]> {
  const get = async (...args: string[]): Promise<Row> => {
    try { return (await desk.api.get(...args)) ?? {}; } catch (e) {
      const code = /failed (\d+)$/.exec(e instanceof Error ? e.message : "")?.[1];
      throw new Unseen(code === "195100" ? "left" : code === "191002" ? "hidden" : why(e).why as Unknown);
    }
  };
  let me = "";
  try { me = desk.api.identity(); } catch { /* below */ }
  if (me === "" || me !== desk.plan()?.owner) throw new Unseen("signin");
  const params = JSON.stringify({ user_id_type: "open_id" }), iso = (t: number) => new Date(t).toISOString();
  const got = await get("calendar", "freebusys", "list", "--params", params, "--data", JSON.stringify({ user_id: id, time_min: iso(from), time_max: iso(to), need_rsvp_status: true }));
  const blocks = ((got.freebusy_list ?? []) as Row[]).filter((x) => x.rsvp_status !== "decline" && x.rsvp_status !== "removed").map((x) => block(Date.parse(x.start_time), Date.parse(x.end_time))).filter((b) => b.end > b.at);
  if (!blocks.some((b) => b.whole)) return blocks;
  // What a whole day is about can be read where they share more than the times. Everywhere else it stays "taken".
  const days = (await larkShared(desk, id, from, to)).filter((x) => x.start_time?.date && x.end_time?.date && saysLeave(String(x.summary ?? ""), name));
  return [...blocks, ...days.map((x) => ({ at: midnight(x.start_time.date), end: Math.max(midnight(x.end_time.date), midnight(plus(x.start_time.date, 1))), whole: true as const, leave: true as const }))];
}
/** The entries themselves, where they show them. */
async function larkShared(desk: Desk, id: string, from: number, to: number): Promise<Row[]> {
  try {
    const r = await desk.api.get("api", "POST", "/open-apis/calendar/v4/calendars/primarys", "--params", JSON.stringify({ user_id_type: "open_id" }), "--data", JSON.stringify({ user_ids: [id] }));
    const c = (r.calendars as Row[] | undefined)?.[0]?.calendar;
    if (!["reader", "writer", "owner"].includes(c?.role)) return [];
    const v = await desk.api.get("calendar", "events", "instance_view", "--params", JSON.stringify({ calendar_id: c.calendar_id, start_time: String(Math.floor(from / 1000)), end_time: String(Math.floor(to / 1000)) }));
    return ((v.items ?? []) as Row[]).filter((x) => x.status !== "cancelled");
  } catch { return []; }
}
export const block = (at: number, end: number): Block => ({ at, end, ...(end - at >= 23 * HOUR ? { whole: true as const } : {}) });

/** The desk of the app, seen from the main one. */
const deskFor = (main: Desk, app: string): Desk | undefined => (app === "lark" ? main : main.others.find((d) => d.app === app));
/** Nothing of it is kept longer than it is good for. */
export const forget = (main: Desk, now = Date.now()): void => { main.db.run("delete from local where k glob 'free:*' and (json_extract(v,'$.read')<=? or json_extract(v,'$.read')>?)", [now - KEEP, now]); };
// ---- calendars that others share with the user in the calendar app of this Mac, from Google, iCloud or Exchange ----

const MAC = "mac:";
/** The app reads so far ahead. */
const AHEAD = 31, MOST_SHELVES = 200, MOST_ITEMS = 2_000;
/** A calendar on this Mac that may be somebody else's. from: the account it is in. */
export interface Shelf { id: string; title: string; from: string }
const shelves = (main: Desk): Shelf[] => main.get<Shelf[] | null>("macList") ?? [];
const chosen = (main: Desk): Record<string, string> => main.get<Record<string, string> | null>("macWith") ?? {};
/** Whose calendar it is, macOS does not tell. So it is theirs where the user says so, or where it is called by a mail address of theirs, as Google does. */
function shelfOf(main: Desk, keys: readonly string[]): string | undefined {
  const me = main.plan()?.owner, said = chosen(main);
  if (me !== undefined && keys.includes(me)) return undefined;
  for (const k of keys) if (Object.hasOwn(said, k)) return said[k] || undefined;
  const mails = keys.filter((k) => k.startsWith("mail:")).map((k) => k.slice(5).toLowerCase()), hits = mails.length === 0 ? [] : shelves(main).filter((s) => mails.includes(s.title.trim().toLowerCase()));
  return hits.length === 1 ? hits[0]!.id : undefined;
}
/** The user says which one is somebody's. Empty: none is. False: there is no such calendar. */
export function shelve(main: Desk, keys: readonly string[], shelf: string): boolean {
  if (keys.length === 0 || (shelf !== "" && !shelves(main).some((s) => s.id === shelf))) return false;
  const rest = Object.fromEntries(Object.entries(chosen(main)).filter(([k]) => !keys.includes(k)));
  main.set("macWith", { ...rest, [keys[0]!]: shelf });
  return true;
}
type Whose = { name: string; keys: string[] };
/** What there is to choose from, and which is whose. */
export const shelved = (main: Desk, all: readonly Whose[]) => ({ list: shelves(main), of: all.map((p) => shelfOf(main, p.keys)) });
/** The app says which calendars there are and hears which to read. Those of nobody are not read. */
export function wanted(main: Desk, list: unknown, all: readonly Whose[], now = Date.now()): { ask: string[]; from: string; to: string } {
  const known = (Array.isArray(list) ? list : []).slice(0, MOST_SHELVES).flatMap((x: Row) => (typeof x?.id === "string" && x.id !== "" && typeof x.title === "string" ? [{ id: x.id.slice(0, 200), title: x.title.slice(0, 120), from: String(x.from ?? "").slice(0, 120) }] : []));
  if (JSON.stringify(known) !== JSON.stringify(shelves(main))) main.set("macList", known);
  const ids = new Set(shelved(main, all).of);
  return { ask: known.map((s) => s.id).filter((id) => ids.has(id)), from: new Date(atClock(dayKey(now))).toISOString(), to: new Date(atClock(plus(dayKey(now), AHEAD))).toISOString() };
}
/** What stands in one of them. Titles stay in memory, as everywhere here. */
export function onShelf(main: Desk, id: string, items: unknown, all: readonly Whose[], now = Date.now()): void {
  forget(main, now);
  const owner = all[shelved(main, all).of.indexOf(id)], from = atClock(dayKey(now)), to = atClock(plus(dayKey(now), AHEAD));
  if (!owner || !Array.isArray(items)) return;
  const read = items.slice(0, MOST_ITEMS).flatMap((x: Row) => {
    const b = block(Date.parse(x?.from), Date.parse(x?.to)), title = typeof x?.title === "string" ? x.title.slice(0, 80) : "";
    if (!(b.end > b.at)) return [];
    if (x.whole === true) b.whole = true;
    if (b.whole && saysLeave(title, owner.name)) b.leave = true;
    // A day off is often entered as time that is free. Nothing else that is free takes any.
    return x.free === true && !b.leave ? [] : [{ b, title }];
  }).sort((a, b) => a.b.at - b.b.at);
  main.set("free:" + MAC + id, { read: now, from, to, blocks: read.map((x) => x.b) } satisfies Kept);
  titled.set(MAC + id, { read: now, items: read.flatMap((x) => (x.title ? [{ at: x.b.at, end: x.b.end, title: x.title }] : [])) });
}
function onMac(main: Desk, key: string, at: number, now: number): Kept {
  const had = main.get<Kept | null>("free:" + key);
  return had && had.from <= at && at < had.to ? had : { read: now, from: at, to: at, blocks: [], why: shelves(main).some((s) => MAC + s.id === key) ? "mac" : "hidden" };
}

async function taken(main: Desk, who: string, name: string, at: number, now: number): Promise<Kept> {
  forget(main, now);
  if (who.startsWith(MAC)) return onMac(main, who, at, now);
  const had = main.get<Kept | null>("free:" + who), from = atClock(dayKey(at)), to = atClock(plus(dayKey(at), DAYS + 1));
  if (had && had.from <= at && atClock(plus(dayKey(at), 1)) <= had.to) return had;
  const app = appOf(who), desk = deskFor(main, app), id = app === "lark" ? who : who.slice(app.length + 1);
  const keep: Kept = { read: now, from, to, blocks: [] };
  try {
    if (app === "lark" && leftIn(main.db).has(who)) throw new Unseen("left");
    if (!desk?.plan()) throw new Unseen(app === "lark" || app === "dingtalk" ? "signin" : "none");
    if (app === "lark") keep.blocks = await larkTaken(desk, id, name, from, to);
    else if (desk.api.taken) { if (!desk.api.owner) desk.ready(); keep.blocks = await desk.api.taken(id, name, from, to); }
    else throw new Unseen("none");
    keep.blocks.sort((a, b) => a.at - b.at);
  } catch (e) { keep.why = e instanceof Unseen ? e.why : e instanceof AppTrouble && e.login ? "signin" : "failed"; }
  main.set("free:" + who, keep);
  return keep;
}

/** One stretch without a real break, around that moment. */
function stretch(blocks: readonly Block[], at: number): { from: number; until: number } | undefined {
  let hit: { from: number; until: number } | undefined;
  for (const b of blocks.filter((x) => !x.whole).sort((x, y) => x.at - y.at)) {
    if (hit && b.at <= hit.until + GAP) hit.until = Math.max(hit.until, b.end);
    else if (hit && hit.until > at) break;
    else hit = { from: b.at, until: b.end };
  }
  return hit && hit.from <= at && hit.until > at ? hit : undefined;
}
/** Their leave in the calendar: days that follow each other are one. */
function leaveIn(blocks: readonly Block[], near: (from: string, to: string) => boolean): { from: string; to: string } | undefined {
  const all: { from: string; to: string }[] = [];
  for (const b of blocks.filter((x) => x.leave).sort((x, y) => x.at - y.at)) {
    const from = dayKey(b.at), to = dayKey(b.end - 1), last = all.at(-1);
    if (last && from <= backOn(last)) last.to = to > last.to ? to : last.to; else all.push({ from, to });
  }
  return all.find((x) => near(x.from, x.to));
}
function judge(noted: Leave | undefined, seen: Kept, at: number): State {
  const day = dayKey(at), now = leaveIn(seen.blocks, (from, to) => from <= day && day <= to);
  // Read from the first day on only, so an earlier beginning is taken from the note.
  if (now) {
    const from = noted && noted.from < now.from && now.from === dayKey(seen.from) ? noted.from : now.from;
    // Nor is seen what comes after the last day that was read.
    const to = noted && noted.to > now.to && now.to >= dayKey(seen.to - 1) ? noted.to : now.to;
    return { is: "leave", from, to, by: "calendar", ...(noted && (noted.to !== to || noted.from !== from) ? { was: { from: noted.from, to: noted.to } } : {}) };
  }
  // The same leave, on other days than noted: theirs counts. A calendar that says nothing of it changes nothing.
  if (noted && !leaveIn(seen.blocks, (from, to) => from <= noted.to && to >= noted.from)) return { is: "leave", from: noted.from, to: noted.to, by: noted.said ? "said" : "noted" };
  if (seen.why) return { is: "unseen", why: seen.why };
  const b = stretch(seen.blocks, at), whole = seen.blocks.find((x) => x.whole && !x.leave && x.at <= at && x.end > at);
  if (b) return { is: "busy", from: b.from, until: b.until, ...(seen.blocks.some((x) => x.status) ? { status: true as const } : {}) };
  if (whole) return { is: "busy", from: whole.at, until: whole.end, whole: true };
  if (seen.blocks.length === 0) return { is: "blank" };
  const next = seen.blocks.find((x) => x.at > at && dayKey(x.at) === day)?.at;
  return { is: "clear", ...(next ? { next } : {}) };
}
/** The accounts of one person whose calendar can be asked, the given one first. */
function accounts(main: Desk, who: string): string[] {
  const all = [...new Set([who, ...(personOf(persons(main.db), who)?.accounts ?? []).map((a) => a.key)])], shelf = shelfOf(main, all);
  return [...all.filter((k, i) => i === 0 || ["lark", "dingtalk", "slack"].includes(appOf(k))), ...(shelf ? [MAC + shelf] : [])];
}

/** Are they there at that time? `who` is a key of people.ts, `main` the desk that keeps them. Never throws. */
export const stateOf = async (main: Desk, who: string, name: string, at = Date.now(), now = at): Promise<State> => (await best(main, who, name, at, now)).state;
/** By the account whose calendar tells most. */
async function best(main: Desk, who: string, name: string, at: number, now: number): Promise<{ key: string; seen: Kept; state: State }> {
  const noted = awayAt(main.db, at).get(who);
  let first: { key: string; seen: Kept; state: State } | undefined;
  for (const key of accounts(main, who)) {
    const seen = await taken(main, key, name, at, now), state = judge(noted, seen, at);
    if (state.is !== "unseen" && state.is !== "blank") return { key, seen, state };
    if (first === undefined || (first.state.is === "unseen" && (state.is === "blank" || first.state.why === "none"))) first = { key, seen, state };
  }
  return first!;
}
/** Busy or away. False also where it cannot be seen. */
export const taker = (s: State): boolean => s.is === "leave" || s.is === "busy";

// ---- what is said about it ----

const clock = (at: number, l: Locale): string => new Date(at).toLocaleTimeString(l, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
type Words = {
  busy: (from: string, to: string) => string; status: (to: string) => string; whole: string; clear: string; next: (t: string) => string; blank: string; why: Record<Unknown, string>;
  leave: (days: string, by: "noted" | "said" | "calendar") => string; was: (days: string) => string; mate: (t: string) => string; mateWhole: string; mateClear: (t: string) => string; out: string;
};
const words: Record<Locale, Words> = {
  zh: {
    busy: (a, b) => "日历上 " + a + "–" + b + " 在忙", status: (t) => "状态写着在忙，到 " + t, whole: "日历上今天整天都占着，看不到是什么事", clear: "日历上这会儿没有安排", next: (t) => "，下一件事 " + t + " 开始", blank: "日历上这几天什么都没写，说不准有没有空",
    why: { left: "已离职", hidden: "看不到对方的日历", scope: "看不到对方的日历：还没给式神看日历的权限", signin: "看不到对方的日历：那个软件没登录，或者换了账号", failed: "没查到对方的日历，过会儿再试", none: "看不到对方的日历：这个软件没有能查的日历", mac: "看不到对方的日历：要开着式神 App 才能读，而且只读得到一个月内的" },
    leave: (d, by) => d + "休假（" + { noted: "你记的", said: "本人在聊天里说的", calendar: "日历上写的" }[by] + "）", was: (d) => "，和之前记的 " + d + " 不一样，以本人的日历为准",
    mate: (t) => "现在在忙，" + t + " 之后再找", mateWhole: "今天可能不方便", mateClear: (t) => "日历上 " + t + " 之前没有安排", out: "现在不在，晚点回",
  },
  en: {
    busy: (a, b) => "Their calendar is taken " + a + "–" + b, status: (t) => "Their status says busy until " + t, whole: "Their calendar is taken all day; it does not show with what", clear: "Nothing in their calendar right now", next: (t) => ", the next thing starts at " + t, blank: "Their calendar is empty for days, so it cannot tell whether they have time",
    why: { left: "They have left the company", hidden: "Their calendar is not visible", scope: "Their calendar is not visible: Shikigami may not read calendars yet", signin: "Their calendar is not visible: that app is signed out, or in with another account", failed: "Their calendar could not be read; try again later", none: "Their calendar is not visible: this app has none that can be asked", mac: "Their calendar is not visible: the Shikigami app has to be open to read it, and reads one month ahead" },
    leave: (d, by) => "On leave " + d + " (" + { noted: "you noted it", said: "they said so in a chat", calendar: "from their calendar" }[by] + ")", was: (d) => "; noted before as " + d + ", their calendar counts",
    mate: (t) => "Busy right now, better after " + t, mateWhole: "Today may not suit them", mateClear: (t) => "Nothing in the calendar until " + t, out: "Not here right now, will answer later",
  },
  ja: {
    busy: (a, b) => "カレンダーでは " + a + "–" + b + " が埋まっています", status: (t) => "ステータスは " + t + " まで取り込み中です", whole: "カレンダーは終日埋まっています。内容は見えません", clear: "カレンダーでは今の時間に予定はありません", next: (t) => "。次の予定は " + t + " からです", blank: "カレンダーに数日間何も書かれていないため、空いているかは分かりません",
    why: { left: "退職済みです", hidden: "カレンダーを見られません", scope: "カレンダーを見られません。式神にカレンダーの権限がまだありません", signin: "カレンダーを見られません。アプリがログアウト中か、別のアカウントです", failed: "カレンダーを読めませんでした。後でもう一度お試しください", none: "カレンダーを見られません。このアプリには調べられるカレンダーがありません", mac: "カレンダーを見られません。読むには式神アプリを開いておく必要があり、1 か月先までです" },
    leave: (d, by) => d + " は休暇です（" + { noted: "あなたが登録", said: "本人がチャットで発言", calendar: "本人のカレンダー" }[by] + "）", was: (d) => "。以前の登録 " + d + " と違うため、本人のカレンダーを優先します",
    mate: (t) => "今は取り込み中です。" + t + " 以降にお願いします", mateWhole: "今日は難しいかもしれません", mateClear: (t) => "カレンダーでは " + t + " まで予定はありません", out: "今は席を外しています。後ほど返信します",
  },
  es: {
    busy: (a, b) => "Su calendario está ocupado de " + a + " a " + b, status: (t) => "Su estado dice que está con algo hasta las " + t, whole: "Su calendario está ocupado todo el día; no se ve con qué", clear: "No tiene nada en el calendario ahora mismo", next: (t) => "; lo siguiente empieza a las " + t, blank: "Su calendario lleva días vacío, así que no dice si tiene tiempo",
    why: { left: "Ya no está en la empresa", hidden: "Su calendario no es visible", scope: "Su calendario no es visible: Shikigami aún no puede leer calendarios", signin: "Su calendario no es visible: esa app no tiene la sesión iniciada, o es otra cuenta", failed: "No se pudo leer su calendario; prueba más tarde", none: "Su calendario no es visible: esta app no tiene ninguno que se pueda consultar", mac: "Su calendario no es visible: la app de Shikigami tiene que estar abierta para leerlo, y lee un mes por delante" },
    leave: (d, by) => "De vacaciones " + d + " (" + { noted: "lo anotaste tú", said: "lo dijo en un chat", calendar: "según su calendario" }[by] + ")", was: (d) => "; antes anotado como " + d + ", cuenta su calendario",
    mate: (t) => "Ahora está con algo, mejor después de las " + t, mateWhole: "Hoy puede que no le venga bien", mateClear: (t) => "No hay nada en el calendario hasta las " + t, out: "Ahora no está, responderá más tarde",
  },
};
/** user: for themselves only. colleague: whether and until when. outside: people outside the company and the front desk of a group. */
export type Audience = "user" | "colleague" | "outside";
/** Empty: there is nothing that may be said, or nothing that is known. It must not be made up for. */
export function sayState(s: State, to: Audience, l: Locale): string {
  const w = words[l];
  if (to === "outside") return taker(s) ? w.out : "";
  if (to === "colleague") {
    if (s.is === "leave") return untilText(s, l);
    if (s.is === "busy") return s.whole ? w.mateWhole : w.mate(clock(s.until, l));
    return s.is === "clear" && s.next ? w.mateClear(clock(s.next, l)) : "";
  }
  switch (s.is) {
    case "leave": return w.leave(spanText(s, l), s.by) + (s.was ? w.was(spanText(s.was, l)) : "");
    case "busy": return s.whole ? w.whole : s.status ? w.status(clock(s.until, l)) : w.busy(clock(s.from, l), clock(s.until, l));
    case "clear": return w.clear + (s.next ? w.next(clock(s.next, l)) : "");
    case "blank": return w.blank;
    case "unseen": return w.why[s.why];
  }
}

// ---- drafts ----

/** Somebody asks whether a person is there. */
const WONDERS = /在吗|在不在|在么|有空|空不空|忙|开会|開会|方便|几点|什么时候|哪天|找(?:得|不)到|不回|没回|\b(?:around|available|free|busy|online|there|in a meeting|reach|when)\b|空いて|いますか|いつ|忙し|会議|(?<!\p{L})(?:libre|ocupad[oa]|disponible|está|cuándo|reunión)(?!\p{L})/iu;
type Chat = { chat: string; peer?: string };
const keeps = (desk: Desk): Desk | undefined => (desk.app === "lark" ? desk : (desk as { main?: Desk }).main);
/** People at work who come up, in the circle of this chat. */
function comeUp(main: Desk, desk: Desk, t: Chat, about: string, writers: ReadonlySet<string>): { who: string; name: string }[] {
  if (!WONDERS.test(about)) return [];
  const circle = desk.app === "lark" ? "work" : circleOf(main, keyOf(desk.app, t.peer ?? t.chat)), me = main.plan()?.owner, here = new Set([...writers].map((w) => keyOf(desk.app, w)));
  const all = persons(main.db), shared = Object.keys(chosen(main)).length > 0 || shelves(main).length > 0;
  const tells = (k: string) => ["lark", "dingtalk", "slack"].includes(appOf(k)) || (shared && shelfOf(main, [k, ...(personOf(all, k)?.accounts ?? []).map((a) => a.key)]) !== undefined);
  const names = new Map([...facts(main), ...traitsIn(main.db)].filter((x) => x.who !== ME && x.who !== me && !here.has(x.who) && circleOf(main, x.who) === circle && tells(x.who)).map((x) => [x.who, { name: x.name, at: 0 }]));
  return absent(main.db, names).filter((a) => about.includes(a.who) || comesUp(about, a)).slice(0, 3).map((a) => ({ who: a.who, name: a.name }));
}
/** Before a draft: looks at the calendars of those who are asked about, so that hereNow knows. */
export async function lookUp(desk: Desk, t: Chat, about: string, writers: ReadonlySet<string>, now = Date.now()): Promise<void> {
  const main = keeps(desk), who = main ? comeUp(main, desk, t, about, writers) : [];
  if (!main || who.length === 0) return;
  if (desk.app === "lark" && desk.get("inside:" + t.chat) === undefined) try {
    const info = await desk.api.get("im", "chats", "get", "--params", JSON.stringify({ chat_id: t.chat }));
    if (typeof info.external === "boolean") desk.set("inside:" + t.chat, !info.external);
  } catch { /* then it counts as outside */ }
  await Promise.all(who.map((p) => stateOf(main, p.who, p.name, now)));
}
/** What a draft may say of them: to colleagues until when, to others only that they are not here. Asks nothing, so without lookUp() it is silent. */
export function hereNow(desk: Desk, t: Chat, about: string, writers: ReadonlySet<string>, now = Date.now()): string {
  const main = keeps(desk);
  if (!main) return "";
  const to: Audience = (desk.app === "lark" ? desk.get("inside:" + t.chat) === true : circleOf(main, keyOf(desk.app, t.peer ?? t.chat)) === "work") ? "colleague" : "outside", noted = awayAt(main.db, now);
  const said = comeUp(main, desk, t, about, writers).flatMap(({ who, name }) => {
    if (noted.has(who)) return []; // told as a leave already
    for (const k of accounts(main, who)) {
      const seen = main.get<Kept | null>("free:" + k), line = seen && now - seen.read < KEEP ? sayState(judge(undefined, seen, now), to, "en") : "";
      if (line) return [name + ": " + line];
    }
    return [];
  });
  return said.length === 0 ? "" : "Whether people who come up here are there right now: " + JSON.stringify(said) + ". If that is asked, say just this much, in the language of the chat. Never say how it is known, what they are doing, where or with whom. ";
}

// ---- the app ----

/** At most so many beside each other. */
export const BESIDE = 5;
/** Titles are for the user's own eyes: never written down, and gone with the service. */
const titled = new Map<string, { read: number; items: { at: number; end: number; title: string }[] }>();
export interface Today { state: State["is"]; line: string; slots: { from: string; to: string; whole?: true; title?: string }[] }
/** Somebody's day for the page of the app, with titles where they show them to the user. */
export async function today(main: Desk, who: string, name: string, l: Locale, now = Date.now()): Promise<Today> {
  const { key, seen, state } = await best(main, who, name, now, now), from = atClock(dayKey(now)), to = atClock(plus(dayKey(now), 1)), day = seen.blocks.filter((b) => b.end > from && b.at < to);
  for (const [k, x] of titled) if (now - x.read >= KEEP) titled.delete(k);
  if (day.length > 0 && !key.startsWith(MAC) && appOf(key) === "lark" && !titled.has(key)) {
    const time = (t: Row | undefined) => (t?.date ? midnight(t.date) : Number(t?.timestamp) * 1000);
    titled.set(key, { read: now, items: (await larkShared(main, key, from, to)).flatMap((x) => (x.summary ? [{ at: time(x.start_time), end: time(x.end_time), title: String(x.summary).slice(0, 80) }] : [])) });
  }
  const titles = titled.get(key)?.items ?? [], iso = (t: number) => new Date(t).toISOString();
  // A leave is beside the whole day that it is.
  const slots = day.filter((b, i) => day.findIndex((x) => x.at === b.at && x.end === b.end) === i).map((b) => { const title = titles.find((x) => x.at === b.at && x.end === b.end)?.title; return { from: iso(Math.max(b.at, from)), to: iso(Math.min(b.end, to)), ...(b.whole ? { whole: true as const } : {}), ...(title ? { title } : {}) }; });
  return { state: state.is, line: sayState(state, "user", l), slots };
}

// ---- the command ----

const MOST = 10, SLOT = 30 * MINUTE, FROM = 9, TILL = 18, SHOWN = 6;
/** Working hours in which none of them has anything, on this Mac's clock. */
function together(all: readonly Kept[], off: (day: string) => boolean, from: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [], busy = all.flatMap((k) => k.blocks).sort((a, b) => a.at - b.at);
  for (let day = dayKey(from), n = 0; n < DAYS && out.length < SHOWN; day = plus(day, 1), n++) {
    if ([0, 6].includes(new Date(atClock(day, 12)).getDay()) || off(day)) continue;
    let at = Math.max(from, atClock(day, FROM));
    const end = atClock(day, TILL), add = (to: number) => { if (to - at >= SLOT && out.length < SHOWN) out.push({ from: at, to }); };
    for (const b of busy) { if (b.end <= at || b.at >= end) continue; add(Math.min(b.at, end)); at = Math.max(at, b.end); }
    add(end);
  }
  return out;
}
const usage = "free '<name>'[ '<name>' …] [--at '<time, such as 15:00 or tomorrow 3pm>']";
/** `oncall free …`, for sessions: is somebody there, and when do several have time? */
export async function free(main: Desk, args: string[], now = Date.now(), side?: Desk): Promise<void> {
  const names = [...args], i = names.indexOf("--at"), time = i < 0 ? undefined : names.splice(i, 2)[1];
  if (names.length === 0 || names.length > MOST || names.some((n) => !n.trim() || n.startsWith("--")) || (i >= 0 && !time)) throw Error(usage + ". At most " + MOST + " people");
  const at = time === undefined ? now : when(time, now).at, l = main.get<string>("locale"), lang: Locale = l === "zh" || l === "ja" || l === "es" ? l : "en", iso = (t: number) => new Date(t).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });
  if (side && !main.others.includes(side)) main.others.push(side);
  const found: { who: string; name: string }[] = [];
  for (const n of names) {
    const [who, name] = side && !/^(?:me|我)$/i.test(n.trim()) ? await side.api.resolve("person", n.trim()).then((t) => [keyOf(side.app, t.peer ?? t.chat), t.name] as const) : await person(main, n);
    if (who === ME && !main.plan()) throw Error("The user's own calendar can be read only with Lark");
    found.push(who === ME ? { who: main.plan().owner, name } : { who, name });
  }
  const people = [];
  for (const p of found) {
    const s = await stateOf(main, p.who, p.name, at, now);
    people.push({ name: p.name, state: s.is, ...(s.is === "busy" ? { from: iso(s.from), until: iso(s.until) } : s.is === "leave" ? { from: s.from, to: s.to, back: backOn(s) } : s.is === "clear" && s.next ? { next: iso(s.next) } : s.is === "unseen" ? { why: s.why } : {}), forUser: sayState(s, "user", lang), forColleagues: sayState(s, "colleague", lang), forOthers: sayState(s, "outside", lang) });
  }
  let common = {};
  if (found.length > 1) {
    const read = [];
    for (const p of found) {
      let k: Kept | undefined;
      for (const a of accounts(main, p.who)) { const x = await taken(main, a, p.name, at, now); if (!x.why && x.blocks.length > 0) { k = x; break; } }
      read.push({ ...p, k });
    }
    const known = read.flatMap((x) => (x.k ? [x.k] : [])), unsure = read.filter((x) => !x.k).map((x) => x.name), keys = new Set(found.map((p) => p.who)), off = leaves(main.db, now).filter((x) => keys.has(x.who));
    common = { together: known.length === 0 ? [] : together(known, (d) => off.some((x) => x.from <= d && d <= x.to), Math.max(at, now)).map((x) => ({ from: iso(x.from), to: iso(x.to) })), ...(unsure.length ? { notCounted: unsure } : {}) };
  }
  console.log(JSON.stringify({ at: iso(at), ...(daytime(at) ? {} : { offHours: true }), people, ...common }));
  console.log("forUser is for the user only. To colleagues say forColleagues, to anybody else forOthers, and nothing where it is empty. blank and unseen do not mean that they have time." + (found.length > 1 ? " together leaves out notCounted: ask those people." : ""));
}
