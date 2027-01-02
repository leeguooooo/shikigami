// One person can have several accounts: Lark for work, WeChat for private life, public platforms for an audience. What is
// noted belongs to an account, never to the person, so that nothing of one side turns up on another. What is not work is
// kept under keys of its own, which nothing that writes work messages reads. Kept on this Mac.
import { randomUUID } from "node:crypto";
import type { Database } from "bun:sqlite";
import { redact } from "../../report.ts";
import { clean, key } from "./duty.ts";
import { traitsIn } from "./card.ts";
import type { CircleKind, Kind, Relation, Why } from "./relation.ts";

export const APPS = ["lark", "wechat", "dingtalk", "slack", "telegram", "whatsapp", "douyin", "xiaohongshu", "weibo", "discord", "github", "mail"] as const;
export type AppName = (typeof APPS)[number];
export const CIRCLES = ["work", "life", "fans"] as const;
export type Circle = (typeof CIRCLES)[number];
/** said: by the user. own: they named it themselves in a chat. main: where they were met first. */
export interface Account { app: AppName; /** open_id for Lark, else app:id, or app:@name while only the name is known. */ key: string; name: string; by: "said" | "own" | "main"; at: number }
export interface Person { id: string; name: string; accounts: Account[] }
type Store = { db: Database; set(key: string, value: unknown): void; get<T>(key: string): T | undefined };

const NAMES: Record<AppName, RegExp> = { lark: /^(?:lark|feishu|飞书)$/i, wechat: /^(?:wechat|weixin|微信)$/i, dingtalk: /^(?:dingtalk|钉钉)$/i, slack: /^slack$/i, telegram: /^(?:telegram|电报)$/i, whatsapp: /^whats\s?app$/i, douyin: /^(?:douyin|抖音)$/i, xiaohongshu: /^(?:xiaohongshu|rednote|xhs|小红书)$/i, weibo: /^(?:weibo|微博)$/i, discord: /^discord$/i, github: /^github$/i, mail: /^(?:mail|e-?mail|邮箱|邮件)$/i };
export const appNamed = (s: string): AppName | undefined => APPS.find((a) => NAMES[a].test(s.trim()));
export const appOf = (k: string): AppName => (k.startsWith("ou_") ? "lark" : (APPS.find((a) => k.startsWith(a + ":")) ?? "lark"));
export const keyOf = (app: AppName, id: string): string => (app === "lark" ? id : app + ":" + id);
/** The key of an account that is only known by its name. */
export const nameKey = (app: AppName, name: string): string => app + ":@" + key(name);
export const HOME: Record<AppName, Circle> = { lark: "work", mail: "work", wechat: "life", dingtalk: "work", slack: "work", telegram: "life", whatsapp: "life", douyin: "fans", xiaohongshu: "life", weibo: "life", discord: "life", github: "life" };
/** Where people have a page rather than chats that on-call answers in. */
export const social = (app: AppName): boolean => ["douyin", "xiaohongshu", "weibo", "discord", "github"].includes(app);

/** Where an account belongs: where the user moved it, else by its platform. A social account goes with the others of that
 *  person, with work before private life, so that nothing of a colleague gets into private chats. Alone, one on Douyin is a
 *  fan's: they are known from their comments. */
export function circleOf(desk: Store, k: string, all?: readonly Person[], circles: Record<string, Circle | "none"> = desk.get<Record<string, Circle | "none"> | null>("circles") ?? {}): Circle {
  const moved = (who: string): Circle | undefined => (circles[who] === "none" ? "life" : circles[who] as Circle | undefined), own = moved(k) ?? HOME[appOf(k)];
  if (moved(k) || !social(appOf(k))) return own;
  const rest = (personOf(all ?? persons(desk.db), k)?.accounts ?? []).filter((a) => !social(a.app)).map((a) => moved(a.key) ?? HOME[a.app]);
  return rest.includes("work") ? "work" : rest.includes("life") ? "life" : own;
}
/** Whom the user put with work on the page, though their chats stay private: circleOf does not know of it, so no session and no draft for work gets to see more. */
const PLACED = "placed-work";
export const placedAtWork = (desk: Store): Record<string, true> => desk.get<Record<string, true> | null>(PLACED) ?? {};
export function placeAtWork(desk: Store, k: string, on: boolean): void {
  const { [k]: was, ...rest } = placedAtWork(desk);
  if ((was === true) !== on) desk.set(PLACED, on ? { ...rest, [k]: true } : rest);
}
/** none: the user took them out of private life again. Nobody at work gets to know more for it. */
export function move(desk: Store, k: string, to: Circle | "none"): void { desk.set("circles", { ...(desk.get<Record<string, Circle | "none"> | null>("circles") ?? {}), [k]: to }); }

/** The chat apps whose people the user does not want to see: they are on no page about people, and no chat there is read to know them. What was noted stays. */
export const HIDDEN = "people-hidden";
export const hiddenApps = (desk: Store): AppName[] => desk.get<AppName[] | null>(HIDDEN) ?? [];
export const hiddenApp = (desk: Store, app: AppName): boolean => hiddenApps(desk).includes(app);

export const persons = (db: Database): Person[] => (db.query("select v from local where k glob 'person:*' and v!='null' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Person);
export const personOf = (all: readonly Person[], k: string): Person | undefined => all.find((p) => p.accounts.some((a) => a.key === k));
const drop = (desk: Store, id: string) => desk.db.run("delete from local where k=?", ["person:" + id]);
type Apart = [string, string][];
const pairs = (desk: Store): Apart => desk.get<Apart | null>("unlinked") ?? [];
const together = (x: readonly [string, string], a: string, b: string) => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a);
export const parted = (desk: Store, a: string, b: string): boolean => pairs(desk).some((x) => together(x, a, b));

/** Two accounts of one person. False: the user said they are two, and this is not their word. */
export function link(desk: Store, a: Omit<Account, "at" | "by">, b: Omit<Account, "at" | "by">, by: "said" | "own", now = Date.now()): boolean {
  if (a.key === b.key) return false;
  let ok = true;
  desk.db.transaction(() => {
    const all = persons(desk.db), p = personOf(all, a.key), q = personOf(all, b.key), one = p?.accounts ?? [{ ...a, by: "main" as const, at: now }], other = q?.accounts ?? [{ ...b, by, at: now }];
    if (p && p === q) return;
    if (by !== "said" && one.some((x) => other.some((y) => parted(desk, x.key, y.key)))) { ok = false; return; }
    // Two people that somebody else's message would make one: only the user can say that.
    if (by !== "said" && p && q) { ok = false; return; }
    if (by === "said") desk.set("unlinked", pairs(desk).filter((x) => !one.some((m) => other.some((n) => together(x, m.key, n.key)))));
    if (q) drop(desk, q.id);
    const id = p?.id ?? randomUUID().slice(0, 8);
    desk.set("person:" + id, { id, name: p?.name ?? a.name, accounts: [...one, ...other.map((x) => (x.by === "main" ? { ...x, by, at: now } : x))] } satisfies Person);
  })();
  return ok;
}
/** Not the same person after all. It is not linked again but by the user. */
export function unlink(desk: Store, k: string): boolean {
  const p = personOf(persons(desk.db), k);
  if (!p) return false;
  desk.db.transaction(() => {
    const rest = p.accounts.filter((a) => a.key !== k);
    desk.set("unlinked", [...pairs(desk), ...rest.map((a) => [a.key, k] as [string, string])].slice(-500));
    if (rest.length < 2) drop(desk, p.id); else desk.set("person:" + p.id, { ...p, accounts: rest.map((a, i) => (i === 0 ? { ...a, by: "main" as const } : a)) } satisfies Person);
  })();
  return true;
}
/** The user says that two accounts that look alike belong to two people. */
export const part = (desk: Store, a: string, b: string): void => { if (!parted(desk, a, b)) desk.set("unlinked", [...pairs(desk), [a, b] as [string, string]].slice(-500)); };

/** An account that somebody names as their own: "my Douyin is …", or their profile's link after "my". */
export function ownAccounts(text: string): { app: AppName; key: string; name: string }[] {
  const out: { app: AppName; key: string; name: string }[] = [], add = (app: AppName, k: string, name: string) => { if (!out.some((x) => x.app === app)) out.push({ app, key: k, name }); };
  if (/["“「『].*(?:我的|my )/iu.test(text) || /(?:不是|别加|忘了|not )\s*(?:我的|my )/iu.test(text)) return out; // a quote, or the opposite
  const mine = /我的|我自己的|\bmy\b|私の|\bmi\b/iu.test(text);
  for (const [app, re] of [["douyin", /douyin\.com\/user\/([\w-]{6,120})/i], ["xiaohongshu", /xiaohongshu\.com\/user\/profile\/(\w{6,60})/i], ["weibo", /weibo\.com\/u\/(\d{5,20})/i], ["github", /github\.com\/([\w-]{1,39})(?=[\s?#）)]|$)/i]] as const) {
    const m = re.exec(text);
    if (mine && m) add(app, keyOf(app, m[1]!), m[1]!.slice(0, 40));
  }
  const said = /(?:我的|我自己的|\bmy\s+)(抖音|小红书|微博|douyin|xiaohongshu|rednote|weibo|discord|github)\s*(?:号|账号|帐号|id|主页|account|handle)?\s*(?:是|叫|is|[:：])\s*@?([\p{L}\p{N}_.\-·]{2,30})(?=$|[\s，,。.!！?？])/iu.exec(text);
  if (said && !/^(?:https?|什么|哪个|多少|这个|那个|what|not)/iu.test(said[2]!)) { const app = appNamed(said[1]!)!; add(app, nameKey(app, said[2]!), said[2]!); }
  return out;
}

/** What the user says about somebody outside work. */
export const APART = ["relation", "city", "met", "about", "tone", "call", "mention", "care"] as const;
export type ApartWhat = (typeof APART)[number];
/** read: found in a chat the user named for it. Without it, the user said it. */
export interface ApartNote { key: string; name: string; what: ApartWhat; text: string; at: number; by?: "read"; /** Of a relation: which kind, and what shows it. */ kind?: Kind; why?: Why }
const SIZE: Record<ApartWhat, number> = { relation: 24, city: 20, met: 40, about: 60, tone: 120, call: 12, mention: 12, care: 8 };
/** Health, money, papers and addresses are nobody's business here. */
const PRIVATE = /病|药|医院|住院|手术|抑郁|怀孕|离婚|工资|收入|欠|贷款|身份证|住址|小区|号楼|[路街巷弄道]\s*\d|\d+\s*(?:号|弄|室)|入院|手術|妊娠|離婚|うつ|給料|給与|年収|借金|住所|丁目|番地|マンション|アパート|マイナンバー|パスポート|salario|sueldo|ingresos|enferm[oea]|embaraz|divorci|pasaporte|domicilio|(?<!\p{L})calle \p{L}|salary|income|illness|hospital|pregnan|divorce|passport|street \d|\d+ .*(?:street|road|avenue)/iu;
export const delicate = (text: string): boolean => PRIVATE.test(text);
export const apart = (db: Database): ApartNote[] => (db.query("select v from local where k glob 'apart:*' and v!='null' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as ApartNote).filter((n) => n.text !== "");
/** What the user cleared: no reading brings it back. */
export const clearedIn = (db: Database): Set<string> => new Set((db.query("select k,v from local where k glob 'apart:*' and v!='null'").all() as { k: string; v: string }[]).filter((r) => (JSON.parse(r.v) as ApartNote).text === "").map((r) => r.k));
export function setApart(desk: Store, k: string, name: string, what: ApartWhat, value: string, now = Date.now(), by?: "read", more?: Pick<Relation, "kind" | "why">): void {
  if (appOf(k) === "lark") throw Error("Work is noted with know set");
  const text = clean(value), at = "apart:" + k + "|" + what;
  // The user's word stays, also that there is nothing to note: no reading brings back what they cleared.
  const old = desk.get<ApartNote | null>(at);
  if (by === "read" && old && old.by !== "read") return;
  if (text === "") { if (old) desk.set(at, { key: k, name, what, text, at: now } satisfies ApartNote); return; }
  if (text.length > SIZE[what]) throw Error("At most " + SIZE[what] + " characters for " + what);
  if (PRIVATE.test(text) || redact(text).text !== text) throw Error("Health, money, papers and addresses are not noted");
  // Confirmed as it was, it stays of that kind.
  const kind = more?.kind ?? (by === undefined && old?.text === text ? old.kind : undefined);
  desk.set(at, { key: k, name, what, text, at: now, ...(by ? { by } : {}), ...(kind ? { kind } : {}), ...(more ? { why: more.why } : {}) } satisfies ApartNote);
}

/** Who was in the chats that were read: directly, or only among others. */
export interface Met { circleRooms?: Record<string,CircleKind>; who: string; name: string; chats: string[]; direct: boolean; last: number; /** Beside Lark: the names of those groups. */ groups?: Record<string, string>; /** In Lark: the names of those groups, as they were read. */ rooms?: Record<string, string>; /** There, on which of the last days the user wrote to them directly. */ days?: string[]; /** And on which they talked with each other in a group. */ among?: string[]; /** The user does not want them noted. */ no?: true }
/** When the user had everything forgotten: nothing from before is read out of a group again. */
export const FORGOT = "forgot";
/** spoke: on which days somebody turned to the user there, by a mention or an answer. */
export function meeting(desk: Store, people: { who: string; name: string }[], chat: string, at: number, spoke?: ReadonlyMap<string, readonly string[]>, /** Of the group. */ name = ""): void {
  const others = people.filter((p) => p.who !== "me" && p.who.startsWith("ou_"));
  for (const p of others) {
    const old = desk.get<Met | null>("met:" + p.who);
    const chats = [...new Set([...(old?.chats ?? []), chat])].slice(-20), rooms = Object.fromEntries(Object.entries({ ...old?.rooms, ...(name ? { [chat]: name } : {}) }).filter(([c]) => chats.includes(c)));
    desk.set("met:" + p.who, { ...(old?.circleRooms ? {circleRooms:old.circleRooms} : {}), who: p.who, name: at >= (old?.last ?? 0) ? p.name : old!.name, chats, ...(Object.keys(rooms).length ? { rooms } : {}), direct: old?.direct === true || (others.length === 1 && people.length === 2), last: Math.max(old?.last ?? 0, at), ...(old?.among || spoke?.has(p.who) ? { among: ninety(old?.among, spoke?.get(p.who)) } : {}) } satisfies Met);
  }
}
/** Those who talk with the user in a group beside Lark (groups.ts). */
export function metBeside(desk: Store, chat: string, name: string, people: { who: string; name: string; last: number; days?: readonly string[] }[]): void {
  for (const p of people) {
    const old = desk.get<Met | null>("met:" + p.who);
    if (old?.no) continue;
    const chats = [...new Set([...(old?.chats ?? []), chat])].slice(-20);
    desk.set("met:" + p.who, { ...(old?.circleRooms ? {circleRooms:old.circleRooms} : {}), who: p.who, name: p.name, chats, direct: old?.direct === true, last: Math.max(old?.last ?? 0, p.last), groups: Object.fromEntries(chats.filter((c) => c === chat || old?.groups?.[c] !== undefined).map((c) => [c, c === chat ? name : old?.groups?.[c] ?? ""])), ...(old?.days ? { days: old.days } : {}), among: ninety(old?.among, p.days) } satisfies Met);
  }
}
const ninety = (a: readonly string[] = [], b: readonly string[] = []): string[] => [...new Set([...a, ...b])].sort().slice(-90);
/** Somebody the user talks with in a direct chat beside Lark. */
export function metDirect(desk: Store, p: { who: string; name: string; last: number; days?: readonly string[] }, chat: string): void {
  const old = desk.get<Met | null>("met:" + p.who);
  if (old?.no) return;
  desk.set("met:" + p.who, { ...(old?.circleRooms ? {circleRooms:old.circleRooms} : {}), who: p.who, name: p.name, chats: [...new Set([...(old?.chats ?? []), chat])].slice(-20), direct: true, last: Math.max(old?.last ?? 0, p.last), groups: old?.groups ?? {}, days: ninety(old?.days, p.days), ...(old?.among ? { among: old.among } : {}) } satisfies Met);
}
/** It turned out that only sessions wrote to them in that chat. */
export function notMet(desk: Store, who: string, chat: string): void {
  const old = desk.get<Met | null>("met:" + who);
  if (!old || old.no || !old.chats.includes(chat)) return;
  const chats = old.chats.filter((c) => c !== chat), { [chat]: _gone, ...groups } = old.groups ?? {}, direct = old.direct && old.groups?.[chat] !== undefined;
  if (chats.length === 0) desk.db.run("delete from local where k=?", ["met:" + who]);
  else desk.set("met:" + who, { ...old, chats, groups, direct, ...(direct ? {} : { days: undefined }) } satisfies Met);
}
/** Somebody out of a group is not to be noted, also not when that group is read again. */
export function unmeet(desk: Store, who: string): void {
  desk.db.run("delete from local where substr(k,1,length(?1))=?1 or substr(k,1,length(?3))=?3 or substr(k,1,length(?7))=?7 or k in (?2,?4,?5) or (k glob 'impress:*' and json_extract(v,'$.key')=?6)", ["apart:" + who + "|", "pron:" + who, "contact:" + who + "|", "gist:" + who, "impress-gone:" + who, who, "own:" + who + "|"]);
  desk.set("met:" + who, { who, name: "", chats: [], direct: false, last: 0, no: true } satisfies Met);
}
export const metIn = (db: Database): Met[] => (db.query("select v from local where k glob 'met:*' and v!='null' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Met).filter((m) => !m.no);
/** A name good enough to ask about: a full name, not "Li" or "admin". */
const telling = (n: string) => { const k = key(n); return (k.match(/\p{Script=Han}/gu) ?? []).length >= 2 || (/\s/.test(n.trim()) && k.length >= 6); };
/** Accounts of the same name on two apps, each the only one of that name there. Asked about, never linked by themselves. */
export function alike(desk: Store, accounts: readonly { app: AppName; key: string; name: string }[]): { a: string; b: string }[] {
  const all = persons(desk.db), by = new Map<string, { app: AppName; key: string; name: string }[]>();
  for (const x of accounts) if (telling(x.name)) by.set(key(x.name), [...(by.get(key(x.name)) ?? []), x]);
  return [...by.values()].flatMap((l) => {
    const [a, b] = l;
    if (l.length !== 2 || a!.app === b!.app || parted(desk, a!.key, b!.key)) return [];
    const p = personOf(all, a!.key);
    if (p && p === personOf(all, b!.key)) return [];
    return [a!.app === "lark" ? { a: a!.key, b: b!.key } : { a: b!.key, b: a!.key }];
  });
}
/** Work names only: what a session or a draft may look somebody up by. */
export const workNames = (db: Database): Map<string, string> => new Map(traitsIn(db).map((t) => [t.who, t.name]));
