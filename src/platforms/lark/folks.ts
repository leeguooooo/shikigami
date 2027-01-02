// The people for a phone: a page of a list, and one person at a time. A phone gets lost more easily, so what goes to it
// is written anew from the few things below. Whatever a card gets later stays on the Mac until it is added here.
import { KINDS, type Kind } from "./relation.ts";
import { dayOf } from "./talk.ts";
import type { Shown } from "./people-view.ts";

const PAGE = 50;
/** What is added here also has to be named in site/privacy.ts, which test/folks.test.ts checks.
 *  For the list: what somebody is called and what they are. For the card: also where they are and how to write to them. */
const IN_LIST: readonly string[] = ["call", "mention", "title", "relation", "team"];
export const ON_CARD: readonly string[] = [...IN_LIST, "boss", "city", "office", "near", "tone", "met", "about", "pron"];

type Side = Shown["sides"][number];
type Part = { kind?: Kind; what: string; text: string; sure?: boolean; by?: string; to?: string };
const parts = (s: Side, allowed: readonly string[]) => (s.parts as Part[]).filter((p) => allowed.includes(p.what) && p.text !== "")
  .map((p) => ({ what: p.what, text: p.text, sure: p.sure === true, by: p.by, ...(p.what === "relation" && p.kind && KINDS.includes(p.kind) ? {kind:p.kind} : {}), ...(p.to === "me" ? { to: "me" } : {}) }));
const side = (s: Side, allowed: readonly string[]) => ({ circle: s.circle, ...((s as { unsorted?: true }).unsorted ? { unsorted: true as const } : {}), app: s.app, key: s.key, name: s.name, parts: parts(s, allowed) });
const slim = (p: Shown, allowed: readonly string[]) => ({ id: p.id, name: p.name, ...(p.talk ? { talk: p.talk } : {}), ...(p.groups ? { groups: p.groups } : {}), ...(p.left ? { left: p.left } : {}), sides: p.sides.map((s) => side(s, allowed)) });

const plain = (s: string) => s.normalize("NFKC").toLowerCase().trim();
/** Looks only through what the phone may show, so that finding somebody tells no more than their card does. */
// Search only by the public category on the card, never by private room names.
const circleTerms = new Map<string, string>([
  ["family","亲戚群 亲友群 家庭群 家族群 family 家族 familia"],
  ["primaryClass","小学同学群 小学群 primary school classmates 小学校の同級生 clase de primaria"],
  ["primary","小学群 primary school 小学校 primaria"],
  ["classmate","同学群 classmates 同級生 compañeros de clase"],
  ["school","学校群 school 学校 centro educativo"],
  ["parents","家长群 parents 保護者 familias del colegio"],
  ["neighbor","邻里群 业主群 neighborhood ご近所 vecindario"],
  ["work","工作群 work 仕事 trabajo"],
  ["gaming","游戏群 开黑群 gaming games ゲーム videojuegos"],
]);
const fits = (p: Shown, q: string) => q === "" || p.circleHints?.some(h => circleTerms.get(h.kind)?.includes(q)) || [p.name, ...p.sides.flatMap((s) => [s.name, ...parts(s, [...IN_LIST, "city"]).filter((x) => x.text !== "-").map((x) => x.text)])].some((x) => plain(x).includes(q));
const within = (p: Shown, circle: string) => circle === "" || p.sides.some((s) => s.circle === circle && !(s as { unsorted?: true }).unsorted);
const fan = (p: Shown) => p.sides.length > 0 && p.sides.every((s) => s.circle === "fans");

/** Who is talked with most comes first; who left the company and an audience come last. */
export function folks(all: readonly Shown[], query: string, circle: string, from: number) {
  const q = plain(query), last = (p: Shown) => p.talk?.last ?? p.talk?.group ?? "", turn = (p: Shown) => (p.left ? 5 : fan(p) ? 4 : p.talk?.ring ?? 3);
  const list = all.filter((p) => within(p, circle) && fits(p, q)).sort((a, b) => turn(a) - turn(b) || (b.talk?.days ?? 0) - (a.talk?.days ?? 0) || (last(a) < last(b) ? 1 : last(a) > last(b) ? -1 : 0));
  const at = Number.isInteger(from) && from > 0 ? from : 0;
  return { people: list.slice(at, at + PAGE).map((p) => ({ ...slim(p, IN_LIST), ...(p.seldom && !q ? { seldom: true } : {}) })), total: list.length };
}

/** One card. more: there are things on the Mac that are not in it. */
export function folk(all: readonly Shown[], id: string, details = false) {
  const p = all.find((x) => x.id === id);
  if (!p) return undefined;
  const habits = (p.own ?? []).filter(o => !o.old && (o.what === "habit" || (details && o.what === "birthday")));
  const kept = (!details && (!!p.gist || !!p.moments?.length || !!p.contacts?.length)) ||
    (p.own ?? []).some(o => o.what !== "habit" && (!details || o.what !== "birthday"));
  // Never spread a source object here. Quotes, chat names, account identifiers
  // and other profile fields must not accompany a summary or contact value.
  const quotes = details ? (p.moments ?? []).flatMap(m => m.quote ?? []).map(q => plain(q.text)).filter(Boolean) : [];
  const summary = (value: string) => {
    const line = plain(value);
    return line !== "" && !/["“”「」『』«»]/u.test(line) &&
      !quotes.some(q => line === q || (q.length >= 6 && line.includes(q)) || (line.length >= 6 && q.includes(line)));
  };
  const extra = details ? {
    ...(p.circleHints?.length ? {circleHints:p.circleHints.map(({kind,count})=>({kind,count}))} : {}),
    ...(p.kinPair ? {kinPair:{ref:p.kinPair.ref, id:p.kinPair.id, name:p.kinPair.name, role:p.kinPair.role, other:p.kinPair.other, state:p.kinPair.state}} : {}),
    ...(p.gist?.text && summary(p.gist.text) ? { gist: { text: p.gist.text } } : {}),
    moments: (p.moments ?? []).filter(m => summary(m.text)).map(({ text, sure, at }) => ({ text, sure, ...(Number.isFinite(Date.parse(at)) ? { day: dayOf(Date.parse(at)) } : {}) })),
    contacts: (p.contacts ?? []).filter(c => !c.old && (c.what === "email" || c.what === "phone"))
      .map(({ what, text, sure }) => ({ what, text, sure })),
  } : {};
  return { person: { ...slim(p, ON_CARD), ...extra, ...(p.zone ? { zone: p.zone, ...(p.zoneGuess ? { zoneGuess: true as const } : {}) } : {}),
    ...(habits.length ? { own: habits.map((o) => ({ id: o.id, what: o.what, text: o.text, sure: o.sure, by: o.by, app: o.app, at: o.at })) } : {}),
    sides: p.sides.map((s) => ({ ...side(s, ON_CARD), ...((d) => (d.length ? { duties: d } : {}))(((s as { duties?: { id: string; text: string; sure: boolean }[] }).duties ?? []).map((d) => ({ id: d.id, text: d.text, sure: d.sure }))) })) }, ...(kept ? { more: true as const } : {}) };
}
