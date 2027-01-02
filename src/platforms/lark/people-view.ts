// The app's page of people: who there is and through whom, what is noted on each side, and what can be changed there.
// Every change can be taken back. Work and the rest are only side by side here, on the user's own screen.
import { randomUUID } from "node:crypto";
import { CARES, cardOf, denyBoss, denyNick, ME, nickAnswered, nickAsks, setTrait, TONES, traitsIn, WHATS, type What } from "./card.ts";
import { meant, namings, PLAIN } from "./names.ts";
import { clean, key, phrase, projectKey, unphrase } from "./duty.ts";
import { amend, facts, heir, judge, reach, setTag, usable, type Fact } from "./know.ts";
import { dayFound, leftIn, loose, type Gone } from "./left.ts";
import { befriend, friend, friends, refriend } from "./friends.ts";
import { progress, rest, studied, type SideApp } from "./sweep.ts";
import { awayAt, endLeave, leaves, leaveSaid, setLeave, spanText } from "./away.ts";
import { dayOf, spoken, type Spoken } from "./talk.ts";
import { alike, APART, apart, appNamed, appOf, CIRCLES, circleOf, HIDDEN, hiddenApps, HOME, clearedIn, link, metIn, move, nameKey, part, personOf, persons, setApart, unlink, unmeet, type ApartWhat, type AppName, type Circle, placeAtWork, placedAtWork } from "./people.ts";
import { askVia, forgetHeard, heard, heardIs, heardOff, setHeard } from "../heard.ts";
import { addImpression, impressionsOf, mergeNotes, putFirst, setGist, setImpression, type ImpressionShown } from "./impression.ts";
import { addContact, CONTACT, contactsOf, setContact, type ContactShown, type ContactWhat } from "./contact.ts";
import { addOwn, OWN, ownOf, setOwn, type OwnShown, type OwnWhat } from "./own.ts";
import { askAgain, declined, nameThem } from "./no-more.ts";
import { skipDoubt } from "./reading.ts";
import { cityOf, thereOf } from "./there.ts";
import { namesIn, pronounOf, pronouns, pronounSaid, pronounWord, setPronoun } from "./pronoun.ts";
import { attachPairs, type KinPair } from "./family-pairs.ts";
import { circleHints, kindOf, type Kind, type Why } from "./relation.ts";
import { org, rank, type Node, type Org } from "./org.ts";
import type { Desk } from "./oncall.ts";
import { setMark, undoMark, type MarkChange } from "../../mark.ts";
import { chatMark, setChatMark, shownMarks } from "./mark.ts";
import { noteBack, noteOrigin } from "../../origin.ts";
import { CHAT_APPS, isChatApp, LOCALES, localeOf, type Locale } from "../../i18n.ts";

/** Somebody the app knows of from elsewhere, such as a covered chat. */
export interface Contact { key: string; app: AppName; name: string; /** Where their picture is, if that is known. */ face?: string }
interface Part { what: string; text: string; sure: boolean; by: string; to?: string; /** Other values that were found. */ also?: string[]; /** Of a relation. */ kind?: Kind; why?: Why }
interface Side { circle: Circle; /** It is private, and nothing shows yet that they are family or a friend. */ unsorted?: true; /** With work on the page only, by the user: the chats with them stay private. */ placed?: true; app: AppName; key: string; name: string; parts: Part[]; duties: { id: string; text: string; sure: boolean }[]; tags: { id: string; text: string; sure: boolean }[]; /** Only for WeChat, where it can be read. */ learn?: { on: boolean; last?: string }; /** Whether what an AI sends them is marked, where the user set it for them. */ mark?: "on" | "off" }
export interface Shown { kinPair?: KinPair; id: string; name: string; /** For apps before 0.9. */ degree: 1 | 2; /** How much the user talks to them; missing while that is not counted. */ talk?: Spoken; /** Not in private life, though the two talk with each other and nothing speaks against it: the user can put them there. */ could?: true; /** Groups with both of them. */ groups?: number; /** Shared topics only, never proof of a relationship. */ circleHints?: { kind: string; count: number }[]; /** Phone numbers and mail addresses. */ contacts?: ContactShown[]; /** Birthday, company and how to reach them, in their words. */ own?: OwnShown[]; /** Where it is known what time they have, as in "Europe/London". */ zone?: string; zoneGuess?: true; /** Who it is, in a sentence or two, and what brings them back to mind, the best first. */ gist?: { key: string; text: string; by: "said" | "read" }; moments?: ImpressionShown[]; /** Groups beside Lark in which they talk with the user. */ rooms?: { chat: string; name: string }[]; /** Known only from there: the user can have them left out. */ drop?: true; /** Never talked with alone, and only now and then in a group, or in Lark never at all: for the list, not for the graph. */ seldom?: true; sides: Side[]; accounts: { key: string; app: AppName; name: string; by: string }[]; /** Higher for who leads more. */ lead?: number; /** The day it was found out that they left the company; not the day they left. */ left?: string; /** On leave, the first and the last day. */ away?: { from: string; to: string; now: boolean }; /** What they were responsible for and nobody is now, and who may have it. */ loose?: { ids: string[]; to: string[] } }
const MOST = 1000;
/** On so many of the last 90 days two have to talk in a group to know each other. Most are met there on one day only. */
const AMONG = 3;
const company: Record<Locale, { colleague: string; former: string }> = { zh: { colleague: "同事", former: "前同事" }, en: { colleague: "Colleague", former: "Former colleague" }, ja: { colleague: "同僚", former: "元同僚" }, es: { colleague: "Compañero de trabajo", former: "Excompañero de trabajo" } };
const direct: Record<Locale, string> = { zh: "私聊", en: "Direct chat", ja: "個人チャット", es: "Chat directo" };

function grouped<T>(list: readonly T[], of: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) { const k = of(x), l = out.get(k); if (l) l.push(x); else out.set(k, [x]); }
  return out;
}
/** What a card needs: what is known of them, and of the user. */
function traitsFor(traits: ReturnType<typeof traitsIn>) {
  const by = grouped(traits, (t) => t.who), mine = by.get(ME) ?? [];
  return { by, of: (k: string) => (k === ME ? mine : [...(by.get(k) ?? []), ...mine]) };
}
/** On so many days the user has to have written to somebody. Who only sold something, or asked once, wrote on one. */
const TALKED = 2;
const TRADE: ReadonlySet<Kind> = new Set<Kind>(["colleague", "former", "client", "service", "online"]);

/** What is known of the organisation, in the order of the list. */
function nodesOf(traitsOf: (k: string) => ReturnType<typeof traitsIn>, traits: ReadonlyMap<string, ReturnType<typeof traitsIn>>, list: ReadonlyMap<string, ReturnType<typeof facts>>, keys: readonly string[], names: ReadonlyMap<string, string>, now: number, gone: ReadonlyMap<string, Gone>): Node[] {
  // Who left has no place in it, and nothing follows from them.
  return [ME, ...keys.filter((k) => appOf(k) === "lark" && !gone.has(k))].map((k) => {
    const c = cardOf(traitsOf(k), k, now), not = (traits.get(k) ?? []).flatMap((t) => (t.what === "boss" && t.state === "no" && t.to ? [t.to] : [])), tags = (list.get(k) ?? []).filter((f) => f.kind === "tag" && (f.state === "yes" || f.state === "guess")).map((f) => f.text);
    return { key: k, name: names.get(k) ?? "", ...(c.team ? { team: c.team.text } : {}), ...(c.title ? { title: c.title.text } : {}), ...(c.boss?.to && !gone.has(c.boss.to) ? { boss: { to: c.boss.to, sure: c.boss.sure } } : {}), ...(not.length ? { not } : {}), ...(tags.length ? { tags } : {}) };
  });
}
/** The page is asked for every few seconds, and mostly nothing has changed. */
let last: { of: string; is: Org } | undefined;
function orgOf(nodes: readonly Node[]): Org {
  const of = JSON.stringify(nodes);
  if (last?.of !== of) last = { of, is: org(nodes, ME) };
  return last.is;
}

/** Those whose boss left, by that boss: one question for all of them, with whom to offer. */
interface Orphans { boss: string; keys: string[]; to: string[] }
function orphansOf(traits: ReturnType<typeof traitsIn>, nodes: readonly Node[], o: Org, gone: ReadonlyMap<string, Gone>, now: number): Orphans[] {
  const by = new Map<string, string[]>(), here = new Set(nodes.map((n) => n.key));
  for (const n of nodes) { const b = cardOf(traits, n.key, now).boss?.to; if (b && gone.has(b)) by.set(b, [...(by.get(b) ?? []), n.key]); }
  return [...by].map(([boss, keys]) => {
    const points = new Map<string, number>(), up = cardOf(traits, boss, now).boss?.to;
    // The boss of the one who left first, then who is likely for most of them.
    if (up && here.has(up)) points.set(up, 100);
    for (const k of keys) (o.likely.get(k) ?? []).forEach((l, i) => points.set(l.to, (points.get(l.to) ?? 0) + (l.why === "lately" ? 0.1 : l.why === "mate" ? 1 : 4) * (3 - i)));
    const one = keys.length === 1;
    return { boss, keys, to: [...points].filter(([k]) => !(one && k === keys[0])).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k) };
  }).sort((a, b) => b.keys.length - a.keys.length);
}
export function peopleView(desk: Desk, contacts: readonly Contact[], now = Date.now(), lang: Locale = localeOf(desk.get("locale")), beside: ReadonlySet<string> = new Set(desk.others.map((d) => d.app)), /** The apps whose people are not wanted here. */ shut: ReadonlySet<AppName> = new Set(hiddenApps(desk))) {
  const traits = traitsIn(desk.db), list = facts(desk), notes = apart(desk.db), met = metIn(desk.db), all = persons(desk.db), use = usable(list, traits, now), gone = leftIn(desk.db);
  // By person, once: looked through for each of them, all this takes a second with hundreds.
  const { by: traitBy, of: traitsOf } = traitsFor(traits), factBy = grouped(list, (f) => f.who), noteBy = grouped(notes, (n) => n.key), useBy = grouped(use, (u) => u.f.who), used = new Set(use.map((u) => u.f.id)), whose = new Map(all.flatMap((p) => p.accounts.map((a) => [a.key, p] as const))), listed = new Set(contacts.map((c) => c.key));
  const mine = traitBy.get(ME) ?? [], noted = (k: string) => noteBy.get(k) ?? [], sorted = desk.get<Record<string, Circle | "none"> | null>("circles") ?? {}, wiped = clearedIn(desk.db), placed = placedAtWork(desk);
  // Hundreds of people, and this is asked for every few seconds.
  const metBy = new Map(met.map((m) => [m.who, m])), friendBy = new Map(friends(desk).map((f) => [f.key, f]));
  const names = new Map<string, string>(), put = (k: string, n: string) => { if (k !== ME && n && !names.has(k) && !shut.has(appOf(k))) names.set(k, n); };
  for (const c of contacts) put(c.key, c.name);
  for (const m of [...met].sort((a, b) => b.last - a.last)) put(m.who, m.name);
  for (const t of traits) if (t.state === "on") put(t.who, t.name);
  for (const f of list) if (f.state === "yes" || (f.state === "guess" && used.has(f.id))) put(f.who, f.name);
  for (const n of notes) put(n.key, n.name);
  const says = pronouns(desk.db);
  for (const p of says) if (p.said) put(p.key, p.name);
  for (const f of friends(desk)) put(f.key, f.name);
  for (const p of all) for (const a of p.accounts) put(a.key, a.name);
  const talk = spoken(desk, now), swept = progress(desk, now);
  for (const [k, name] of talk.names) put(k, name);
  const moved = sorted, oneToOne = (k: string): boolean => metBy.get(k)?.direct === true || friendBy.has(k);
  /** Does it show that they belong to private life? The user said so, or the chat with them tells: the app does not, nor a group that both are in. */
  const close = (k: string): boolean => {
    const n = noted(k).find((x) => x.what === "relation"), kind = n && (n.kind ?? kindOf(n.text));
    if (moved[k] !== undefined) return moved[k] === "life";
    return kind === "family" || (kind === "friend" && (n!.by !== "read" || oneToOne(k))) || (kind === "classmate" && (n!.by !== "read" || n!.why?.signs.includes("remark") === true)) || (often(k) && !trade(k));
  };
  /** Nothing is said by this of what they are to the user: only that the two talk with each other, in an app for private life. */
  const chatted = (k: string): boolean => isChatApp(appOf(k)) && HOME[appOf(k)] === "life" && (metBy.get(k)?.direct === true || talk.of([k])?.ring === 1), often = (k: string): boolean => chatted(k) && ((metBy.get(k)?.direct ? metBy.get(k)!.days?.length ?? 0 : 0) >= TALKED || talk.of([k])?.ring === 1);
  /** It shows that they are there for work, for a trade, or as a follower. Accounts of companies in WeChat end like this. */
  const trade = (k: string): boolean => {
    const n = noted(k).find((x) => x.what === "relation"), kind = n && (n.kind ?? kindOf(n.text));
    return k.endsWith("@openim") || (kind !== undefined && TRADE.has(kind)) || (whose.get(k)?.accounts ?? []).some((a) => HOME[a.app] === "work" && !gone.has(a.key));
  };
  const studies = new Map<AppName, ReturnType<typeof studied>>(), studyOf = (k: string) => { const app = appOf(k); if (app === "lark" || !beside.has(app)) return undefined; const s = studies.get(app) ?? studied(desk, app as SideApp); studies.set(app, s); return s(k); };
  const near = (k: string): boolean => moved[k] !== "none" && (whose.get(k)?.accounts.map((a) => a.key) ?? [k]).some(close);
  const marks = shownMarks()?.people ?? {};
  const roomsOf = (k: string) => Object.entries(metBy.get(k)?.groups ?? {}).map(([chat, name]) => ({ chat, name })), larkRooms = (k: string) => Object.entries(metBy.get(k)?.rooms ?? {}).map(([chat, name]) => ({ chat, name }));
  /** Where they are known from, unless something is noted about that. */
  const fromGroup = (k: string): Part[] => { const text = [...(metBy.get(k)?.groups && metBy.get(k)!.direct ? [direct[lang]] : []), ...roomsOf(k).map((r) => r.name).filter(Boolean).slice(-2)].join(lang === "zh" || lang === "ja" ? "、" : ", "); return text === "" || noted(k).some((n) => n.what === "met") ? [] : [{ what: "met", text, sure: true, by: "group" }]; };
  /** What somebody is to the user: their word, then an explicit remark, then the same person in the company, then what was read. Looked at, and nothing found: that is said. */
  const relation = (k: string): Part[] => {
    const n = noted(k).find((x) => x.what === "relation"), kind = n && (n.kind ?? kindOf(n.text));
    if (n && n.by !== "read") return [{ what: "relation", text: n.text, sure: true, by: "said", ...(kind ? { kind } : {}) }];
    if (n?.why?.signs.includes("remark")) return [{ what: "relation", text: n.text, sure: false, by: "read", ...(kind ? { kind } : {}), why: n.why }];
    const cleared = wiped.has("apart:" + k + "|relation") && !n, works = cleared ? [] : (whose.get(k)?.accounts ?? []).filter((a) => a.app === "lark").map((a) => a.key);
    const at: Kind | undefined = works.some((w) => (traitBy.get(w) ?? []).some((t) => t.by === "book" && t.state === "on") && !gone.has(w)) ? "colleague" : works.some((w) => gone.has(w)) ? "former" : undefined;
    if (at) return [{ what: "relation", text: company[lang][at], sure: false, by: "company", kind: at }];
    if (n) return [{ what: "relation", text: n.text, sure: false, by: "read", ...(kind ? { kind } : {}), ...(n.why ? { why: n.why } : {}) }];
    if (cleared) return [];
    // Not read yet, could not be read, and read without finding anything are three things.
    const x = studyOf(k), by = x === undefined ? friendBy.get(k)?.at !== undefined ? "unclear" : undefined : x.state === "fail" ? (x.why === "ai" ? "noanswer" : "unread") : x.state === "none" ? "unclear" : x.state;
    return by === undefined ? [] : [{ what: "relation", text: "", sure: false, by }];
  };
  const side = (k: string, name: string): Side => {
    const own = traitBy.get(k) ?? [], c = cardOf(traitsOf(k), k, now), lark = appOf(k) === "lark";
    const f = friendBy.get(k), pron = k === ME ? undefined : pronounOf(says, all, k);
    const circle = circleOf(desk, k, all, sorted);
    return { ...(placed[k] ? { circle: "work" as const, placed: true as const } : { circle, ...(circle === "life" && !near(k) ? { unsorted: true as const } : {}) }), app: appOf(k), key: k, name, ...(beside.has(appOf(k)) ? { learn: { on: f !== undefined && (!f.auto || swept?.on === true), ...(f?.at ? { last: new Date(f.at).toISOString() } : {}) } } : {}), ...(marks[k] === undefined ? {} : { mark: marks[k] ? "on" as const : "off" as const }),
      parts: [...(lark ? WHATS.flatMap((w): Part[] => {
        const nick = w === "call" || w === "mention", seen = nick ? own.filter((t) => t.what === w && t.state !== "no" && t.text !== PLAIN).sort((a, b) => b.last - a.last) : [], once = c[w] ? undefined : seen.find((t) => t.state === "on" && t.by === "read");
        const also = [...new Set(seen.map((t) => t.text))].filter((x) => x !== c[w]?.text).slice(0, 4), more = also.length ? { also } : {};
        // Heard on one day only: shown, and not used yet.
        return c[w] ? [{ what: w, text: c[w].text, sure: c[w].sure, by: c[w].by, ...(c[w].to ? { to: c[w].to } : {}), ...more }] : once ? [{ what: w, text: once.text, sure: false, by: "once", ...more }] : [];
      }) : [...relation(k), ...noted(k).filter((n) => n.what !== "relation").map((n) => ({ what: n.what, text: n.text, sure: n.by !== "read", by: n.by ?? "said" }))]), ...(pron ? [{ what: "pron", text: pron.text, sure: pron.by === "said", by: pron.by }] : []), ...fromGroup(k)],
      duties: (useBy.get(k) ?? []).filter(({ f }) => f.kind === "role").map(({ f, sure }) => ({ id: f.id, text: phrase(f, lang), sure })),
      tags: (factBy.get(k) ?? []).filter((f) => f.kind === "tag" && (f.state === "yes" || f.state === "guess")).map((f) => ({ id: f.id, text: f.text, sure: f.state === "yes" })) };
  };
  const recalled = impressionsOf(desk.db), selves = ownOf(desk.db, lang), numbers = contactsOf(desk.db, (a, b) => whose.get(a)?.accounts.some((x) => x.key === b) === true);
  const done = new Set<string>(), people: Shown[] = [];
  for (const [k, name] of names) {
    if (done.has(k)) continue;
    const p = whose.get(k), accounts = (p?.accounts ?? [{ key: k, app: appOf(k), name, by: "main" as const, at: 0 }]).filter((a) => !shut.has(appOf(a.key)));
    for (const a of accounts) done.add(a.key);
    const mets = accounts.flatMap((a) => metBy.get(a.key) ?? []), beside = mets.filter((m) => m.groups), grouped = beside.filter((m) => Object.keys(m.groups!).length > 0).map((m) => m.last), talks = beside.filter((m) => m.direct), rooms = accounts.flatMap((a) => [...roomsOf(a.key), ...larkRooms(a.key)]);
    const hints = circleHints([...rooms, ...mets.flatMap(m => Object.entries(m.circleRooms ?? {}).map(([chat,category])=>({chat,name:"",category})))]);
    const said = talk.of(accounts.map((a) => a.key), grouped.length ? Math.max(...grouped) : undefined, talks.length ? { days: talks.flatMap((m) => m.days ?? []), last: Math.max(...talks.map((m) => m.last)) } : undefined), groups = Math.max(0, ...mets.map((m) => m.chats.length - (m.direct ? 1 : 0)));
    const from = dayOf(now - 90 * 86_400_000), among = new Set(beside.flatMap((m) => m.among ?? []).filter((d) => d >= from)).size >= AMONG;
    const self = selves(accounts.map((a) => a.key)), shownOf = recalled(accounts.map((a) => a.key)), byUser = shownOf.moments.some((m) => m.by === "said") || shownOf.gist?.by === "said" || self.some((o) => o.by === "said");
    const seldom = beside.length > 0 && !p && !talks.length && !said?.last && !among && !listed.has(k) && !friendBy.has(k) && moved[k] === undefined && !placed[k] && !noted(k).some((n) => n.by !== "read") && !byUser;
    // In a large group in Lark most only read the same messages. Who is above or below the user is known for that, also when they never talked.
    const passing = !p && appOf(k) === "lark" && said?.ring === 3 && mets.length > 0 && !mets.some((m) => m.direct || m.among?.some((d) => d >= from)) && !listed.has(k) && moved[k] === undefined && !(traitBy.get(k) ?? []).some((t) => t.by === "said" || (t.what === "boss" && t.state === "on" && t.to === ME)) && !mine.some((t) => t.what === "boss" && t.state === "on" && t.to === k) && !(factBy.get(k) ?? []).some((f) => f.state === "yes") && !byUser;
    const could = accounts.some((a) => chatted(a.key)) && !accounts.some((a) => trade(a.key) || moved[a.key] !== undefined || placed[a.key]);
    people.push({ id: p?.id ?? k, name: p?.name ?? name, degree: said?.ring === 3 ? 2 : 1, ...(said ? { talk: said } : {}), ...(groups > 0 ? { groups } : {}), ...(rooms.length ? { rooms } : {}), ...(hints.length ? { circleHints: hints } : {}), ...(beside.length && !p && !listed.has(k) && (friendBy.get(k)?.auto || !friendBy.has(k)) ? { drop: true as const } : {}), ...(seldom || passing ? { seldom: true as const } : {}), ...(could && !accounts.some((a) => near(a.key)) ? { could: true as const } : {}), ...((n) => (n.length ? { contacts: n } : {}))(numbers(accounts.map((a) => a.key))), ...(self.length ? { own: self } : {}), ...((t) => (t ? { zone: t.zone, ...(t.guess ? { zoneGuess: true as const } : {}) } : {}))(thereOf(accounts.flatMap((a) => cityOf(a.key, traitsOf(a.key), noted(a.key), now)))), ...(({ gist, moments }) => ({ ...(gist ? { gist } : {}), ...(moments.length ? { moments } : {}) }))(shownOf), sides: accounts.map((a) => side(a.key, a.name)), accounts: accounts.map(({ key: x, app, name: n, by }) => ({ key: x, app, name: n, by })) });
  }
  // Whoever the user talks to more comes first: alone, the last month counting twice. A word in a group is less than any of that.
  const weight = (x: Shown) => (x.talk?.days ?? 0) + (x.talk?.long ?? 0);
  people.sort((a, b) => (a.talk?.ring ?? 0) - (b.talk?.ring ?? 0) || weight(b) - weight(a) || (b.talk?.last ?? "").localeCompare(a.talk?.last ?? "") || (b.talk?.group ?? "").localeCompare(a.talk?.group ?? "") || a.name.localeCompare(b.name));
  const far = reach(desk), nodes = nodesOf(traitsOf, traitBy, factBy, people.flatMap((p) => p.accounts.map((a) => a.key)), names, now, gone), o = orgOf(nodes), high = rank(o, nodes), orphans = orphansOf(traits, nodes, o, gone, now), alone = new Set(orphans.flatMap((x) => x.keys));
  const guessed = (k: string, parts: Part[]): Part[] => { const g = alone.has(k) ? undefined : o.guess.get(k); return g ? [...parts, { what: "boss", text: g.to === ME ? "me" : names.get(g.to) ?? "", sure: false, by: g.by, to: g.to }] : parts; };
  const roles = use.filter(({ f }) => f.kind === "role").map(({ f }) => f), free = loose(roles, gone, desk.get<string[] | null>("heirless") ?? []);
  /** Who works on the same projects, then in the same team, then whom the user talks to most. */
  const heirs = (open: readonly Fact[], who: string): string[] => {
    const team = key(cardOf(traits, who, now).team?.text ?? ""), on = new Set(open.map((f) => projectKey(f.project)).filter(Boolean));
    const points = (k: string) => (roles.some((f) => f.who === k && on.has(projectKey(f.project))) ? 4 : 0) + (team !== "" && key(cardOf(traits, k, now).team?.text ?? "") === team ? 2 : 0);
    return people.flatMap((p) => p.accounts.map((a) => a.key)).filter((k) => appOf(k) === "lark" && !gone.has(k)).map((k) => ({ k, n: points(k) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.k);
  };
  const off = new Map(leaves(desk.db, now).map((l) => [l.who, l])), today = awayAt(desk.db, now);
  for (const p of people) {
    const l = p.accounts.flatMap((a) => off.get(a.key) ?? [])[0];
    if (l) p.away = { from: l.from, to: l.to, now: today.has(l.who) };
    for (const x of p.sides) x.parts = guessed(x.key, x.parts);
    const lead = Math.max(0, ...p.accounts.map((a) => high.get(a.key) ?? 0));
    if (lead > 0) p.lead = lead;
    const out = p.accounts.find((a) => gone.has(a.key));
    if (!out) continue;
    p.left = dayFound(gone.get(out.key)!);
    const open = free.filter((f) => f.who === out.key).slice(0, 9);
    if (open.length > 0) p.loose = { ids: open.map((f) => f.id), to: heirs(open, out.key) };
  }
  attachPairs(desk, people, MOST);
  const nicks = nickAsks(desk).filter((a) => !a.no).map((a) => ({ text: a.text, who: a.who.filter((w) => names.has(w)) })).filter((a) => a.who.length > 0);
  return { declined: declined(desk, (k) => names.get(k)), nicks: nicks.slice(0, 3), ...(gone.size ? { gone: Object.fromEntries([...gone].map(([k, x]) => [k, dayFound(x)])) } : {}), org: { ...(o.top ? { top: o.top } : {}), asks: o.asks.map((a) => ({ ...a, keys: a.keys.filter((k) => !alone.has(k)) })).filter((a) => a.keys.length > 1), ...(orphans.length ? { orphans: orphans.slice(0, 5) } : {}), likely: Object.fromEntries(o.likely) }, me: guessed(ME, side(ME, "me").parts), mine: use.filter(({ f }) => f.who === ME && f.kind !== "tag").map(({ f, sure }) => ({ id: f.id, text: phrase(f, lang), sure })), people: people.slice(0, MOST), heard: heardOf(desk, now, shut, near), ...(heardOff(desk) ? { heardOff: true } : {}), ...(swept ? { sweep: swept } : {}), counted: talk.counted, hidden: Math.max(0, people.length - MOST), hiddenIn: hiddenIn(people.slice(MOST)),
    asks: alike(desk, [...names].map(([k, name]) => ({ key: k, app: appOf(k), name }))).slice(0, 5).map((x) => ({ a: x.a, b: x.b, name: names.get(x.a)!, other: names.get(x.b)! })), ...(far ? { back: new Date(far.back).toISOString(), whole: far.whole } : {}) };
}

/** Of those who are not sent, how many are in each circle, as the app counts them. */
function hiddenIn(rest: readonly Shown[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of rest) for (const c of p.sides.every((s) => s.unsorted) ? ["none"] : new Set(p.sides.filter((s) => !s.unsorted).map((s) => s.circle))) out[c] = (out[c] ?? 0) + 1;
  return out;
}

/** Those the user only hears about, with whom each word is from. */
function heardOf(desk: Desk, now: number, shut: ReadonlySet<AppName>, near: (k: string) => boolean) {
  const seen = heard(desk.db, now).map((h) => ({ ...h, via: h.via.filter((v) => !shut.has(appOf(v.key))), words: h.words.filter((w) => !shut.has(w.app)) })).filter((h) => h.via.length > 0);
  return seen.slice(0, 100).map((h) => ({ id: h.id, name: h.name, ...(h.side ? { side: h.side } : {}), ...(h.does ? { does: h.does } : {}), circle: h.circle, ...(h.circle === "life" && !h.via.some((v) => near(v.key)) ? { unsorted: true as const } : {}), via: h.via, last: new Date(h.last).toISOString(),
    words: h.words.slice(-12).reverse().map((w) => ({ by: h.via.find((x) => x.key === w.by)?.name ?? h.via[0]?.name ?? "", app: w.app, where: w.where, at: new Date(w.at).toISOString(), kind: w.kind, text: w.text, ...(w.due ? { due: w.due } : {}), ...(w.over ? { done: true } : {}) })) }));
}
type Row = { k: string; v: string };
type Change = { id: string; before: Row[]; after: Row[] };
const LIKE = "k glob 'trait:*' or k glob 'person:*' or k glob 'apart:*' or k glob 'pron:*' or k glob 'contact:*' or k glob 'own:*' or k glob 'impress:*' or k glob 'impress-gone:*' or k glob 'gist:*' or k glob 'fact:*' or k glob 'away:*' or k glob 'met:*' or k glob 'heard:*' or k in ('circles','placed-work','people-hidden','unlinked','nickasks','heirless','heard-no','heard-gone','heard-off','no-names','doubts-no')";
const rows = (desk: Desk) => desk.db.query("select k,v from local where " + LIKE + " order by rowid").all() as Row[];
export interface Heard { name: string; what: string; text: string }
/** A name without its scene: is it to their face, or when speaking to others? */
export interface Which { key: string; name: string; text: string }

class Mixed extends Error {}
/** Changes from the page, and taking them back while the app is open. */
export class People {
  private changes: Change[] = [];
  private marks = new Map<string, MarkChange>();
  /** What goes with a change beside what is noted. */
  private also = new Map<string, () => void>();
  constructor(private desk: Desk, private contacts: () => readonly Contact[], private now: () => number = Date.now, /** Whom an app found by name: its name for them. */ private met: (key: string) => string | undefined = () => undefined) {}

  /** Runs one change, all of it or nothing, and says how it can be taken back. */
  private change<T>(work: () => T): { undo: string; got: T } {
    const was = rows(this.desk);
    const got = this.desk.db.transaction(() => { const done = work(); mergeNotes(this.desk, this.now()); return done; })();
    const is = rows(this.desk), a = new Map(was.map((r) => [r.k, r.v])), b = new Map(is.map((r) => [r.k, r.v]));
    const c: Change = { id: randomUUID(), before: was.filter((r) => b.get(r.k) !== r.v), after: is.filter((r) => a.get(r.k) !== r.v) };
    this.changes = [...this.changes, c].slice(-50);
    return { undo: c.id, got };
  }
  /** Only what this change wrote, and only where nothing else has written since. */
  undo(id: string): boolean {
    const m = this.marks.get(id);
    if (m) {
      this.marks.delete(id);
      if (!undoMark(m)) return false;
      if (m.kind === "chats") for (const chat of m.ids) noteBack("mark", chat, false);
      return true;
    }
    const c = this.changes.find((x) => x.id === id);
    if (!c) return false;
    this.changes = this.changes.filter((x) => x !== c);
    const now = new Map(rows(this.desk).map((r) => [r.k, r.v])), before = new Map(c.before.map((r) => [r.k, r.v])), after = new Map(c.after.map((r) => [r.k, r.v]));
    const keys = [...new Set([...before.keys(), ...after.keys()])];
    if (keys.some((k) => now.get(k) !== after.get(k))) return false;
    this.desk.db.transaction(() => { for (const k of keys) { const v = before.get(k); if (v === undefined) this.desk.db.run("delete from local where k=?", [k]); else this.desk.db.run("insert into local(k,v) values(?,?) on conflict(k) do update set v=excluded.v", [k, v]); } })();
    this.also.get(id)?.();
    this.also.delete(id);
    return true;
  }
  /** The mark on what an AI sends: for everybody, for all accounts of somebody, or for one chat. `to` null: as for everybody. */
  mark(kind: "all" | "people" | "chats", id: string, to: boolean | null): { undo: string } {
    if (kind === "people") this.name(id);
    if (kind !== "all" && id === "") throw Error("Whose?");
    const undo = randomUUID(), was = kind === "chats" ? chatMark(id) : null;
    this.marks.set(undo, kind === "chats" ? setChatMark(id, to) : setMark(kind, kind === "all" ? [] : personOf(persons(this.desk.db), id)?.accounts.map((a) => a.key) ?? [id], to));
    if (kind === "chats") noteOrigin({ rule: "mark", chat: id, was, now: to, by: "user" });
    return { undo };
  }
  /** Somebody known by exactly this name. */
  known(name: string): { key: string; name: string } | "several" | undefined { return this.find(clean(name)); }
  /** The names people are known by, for finding one in a sentence. */
  called(): string[] { return this.names(); }
  name(k: string): string {
    const all = [...this.contacts(), ...friends(this.desk), ...metIn(this.desk.db).map((m) => ({ key: m.who, name: m.name })), ...traitsIn(this.desk.db).map((t) => ({ key: t.who, name: t.name })), ...facts(this.desk).map((f) => ({ key: f.who, name: f.name })), ...apart(this.desk.db), ...pronouns(this.desk.db), ...persons(this.desk.db).flatMap((p) => p.accounts)];
    const n = all.find((x) => x.key === k)?.name ?? this.met(k);
    if (n === undefined) throw Error("Nobody of that kind is noted");
    return n;
  }
  /** One part, for one or several people: all of them or none. */
  set(keys: readonly string[], what: string, text: string, boss?: string) {
    // moment: an impression by its id, without text to be gone. recall: a new one, by whose it is.
    if (what === "moment") return this.change(() => { for (const id of keys) setImpression(this.desk, id, text, this.now()); });
    if (what === "moment-first") return this.change(() => { for (const id of keys) putFirst(this.desk, id, this.now()); });
    if (what === "recall") return this.change(() => { for (const k of keys) addImpression(this.desk, k, this.name(k), text, this.now()); });
    if (what === "gist") return this.change(() => { for (const k of keys) setGist(this.desk, k, this.name(k), text, this.now()); });
    if (what === "contact") return this.change(() => { for (const id of keys) setContact(this.desk, id, text, this.now()); });
    if (what === "own") return this.change(() => { for (const id of keys) setOwn(this.desk, id, text, this.now()); });
    if ((OWN as readonly string[]).includes(what)) return this.change(() => { for (const k of keys) addOwn(this.desk, k, this.name(k), what as OwnWhat, text, this.now()); });
    if ((CONTACT as readonly string[]).includes(what)) return this.change(() => { for (const k of keys) addContact(this.desk, k, this.name(k), what as ContactWhat, text, this.now()); });
    if (what === "duty") return this.change(() => { for (const id of keys) this.duty(id, text); });
    const was = what === "boss" ? this.guesses() : undefined;
    return this.change(() => {
      for (const k of keys) {
        this.put(k, what, text, boss);
        const g = was?.get(k)?.to;
        if (g !== undefined && g !== boss) this.deny(k, g);
      }
    });
  }
  /** What somebody takes care of: as it stands it is right, without text it is wrong, and anything else is what the user makes of it. */
  private duty(id: string, text: string): void {
    const f = facts(this.desk).find((x) => x.id === id && x.kind !== "tag" && (x.state === "yes" || x.state === "guess"));
    if (!f) throw Error("No such duty: " + id);
    if (text === "" || LOCALES.some((l) => clean(text) === clean(phrase(f, l)))) judge(this.desk, id, text !== "", this.now());
    else amend(this.desk, id, f.kind === "style" ? { text } : unphrase(text, f), this.now());
  }
  /** The answer to a guess about several: these report there, and those do not. */
  settle(yes: readonly string[], no: readonly string[], boss: string) {
    return this.change(() => { for (const k of yes) this.put(k, "boss", "-", boss); for (const k of no) this.deny(k, boss); });
  }
  /** Who has now what somebody had who left; without a key nobody needs to. */
  inherit(ids: readonly string[], who: string) {
    return this.change(() => {
      if (who === "") return this.desk.set("heirless", [...new Set([...(this.desk.get<string[] | null>("heirless") ?? []), ...ids])].slice(-300));
      const name = who === ME ? "me" : this.name(who);
      for (const id of ids) heir(this.desk, id, who, name, this.now());
    });
  }
  /** Whom a nickname means that fits several people; without a key none of them. */
  nick(k: string, text: string) {
    return this.change(() => { if (k !== "") this.put(k, "mention", text); nickAnswered(this.desk, text, k === ""); });
  }
  private deny(k: string, to: string): void { denyBoss(this.desk, k, k === ME ? "me" : this.name(k), to, to === ME ? "me" : this.name(to), this.now()); }
  private guesses() {
    const traits = traitsIn(this.desk.db), { by, of } = traitsFor(traits), all = [...new Set([...this.contacts().map((c) => c.key), ...metIn(this.desk.db).map((m) => m.who), ...traits.filter((t) => t.state === "on").map((t) => t.who)])].filter((k) => k !== ME);
    return org(nodesOf(of, by, grouped(facts(this.desk), (f) => f.who), all, new Map(), this.now(), leftIn(this.desk.db)), ME).guess;
  }
  private put(k: string, what: string, text: string, boss?: string): void {
    const name = k === ME ? "me" : this.name(k), now = this.now();
    if (what === "pron") return setPronoun(this.desk, k, name, text, now);
    if (appOf(k) !== "lark") {
      if (!(APART as readonly string[]).includes(what)) throw Error("Not noted outside work: " + what);
      return setApart(this.desk, k, name, what as ApartWhat, text, now);
    }
    if (what === "relation") return setTag(this.desk, k, name, text, true, now);
    if (!(WHATS as readonly string[]).includes(what)) throw Error("Unknown: " + what);
    if (what === "boss" && text !== "") { if (!boss) throw Error("Whom?"); setTrait(this.desk, k, name, "boss", boss === ME ? "me" : this.name(boss), now, boss); return; }
    setTrait(this.desk, k, name, what as What, text, now);
    if ((what === "call" || what === "mention") && text !== "") nickAnswered(this.desk, text, false);
  }
  link(a: string, b: string) {
    return this.change(() => { if (!link(this.desk, { app: appOf(a), key: a, name: this.name(a) }, { app: appOf(b), key: b, name: this.name(b) }, "said", this.now())) throw Error("One account"); });
  }
  /** Another account, by the name it goes by there. */
  account(k: string, app: string, called: string) {
    const to = appNamed(app), name = clean(called), a = { app: appOf(k), key: k, name: this.name(k) };
    if (!to || to === "lark" || !name || name.length > 60) throw Error("Which account?");
    const b = this.find(name, to);
    if (b === "several") throw Error("Several are called " + name);
    return this.change(() => { if (!link(this.desk, a, b ? { app: to, ...b } : { app: to, key: nameKey(to, name), name }, "said", this.now())) throw Error("One account"); });
  }
  /** What the user says about somebody they only hear about: whom to ask, that it is somebody they know, or not wanted. */
  heard(id: string, what: string, other = "") {
    return this.change(() => {
      const d = this.desk;
      const done = what === "on" || what === "off" ? (setHeard(d, what === "on"), true)
        : what === "via" ? askVia(d, id, { key: other, name: this.name(other) })
        : what === "is" ? (this.name(other), heardIs(d, id, other))
        : what === "drop" ? forgetHeard(d, id) : false;
      if (!done) throw Error("Nobody of that kind is noted");
    });
  }
  part(a: string, b: string) { const who = { [a]: this.name(a), [b]: this.name(b) }; return this.change(() => { part(this.desk, a, b); nameThem(this.desk, who); }); }
  unlink(k: string) {
    return this.change(() => {
      const was = personOf(persons(this.desk.db), k);
      if (!was || !unlink(this.desk, k)) throw Error("Not linked");
      nameThem(this.desk, Object.fromEntries(was.accounts.map((a) => [a.key, a.name])));
    });
  }
  /** Nobody knows whether they report there: not asked again. */
  skip(k: string, boss: string) { const t = traitsIn(this.desk.db).find((t) => t.who === k && t.what === "boss" && t.to === boss), who = { [k]: t?.name ?? "", [boss]: boss === ME ? "" : t?.text ?? "" }; return this.change(() => { skipDoubt(this.desk, k, boss); nameThem(this.desk, who); }); }
  /** What was refused may be asked or noted again. */
  again(id: string) { return this.change(() => { if (!askAgain(this.desk, id)) throw Error("Not refused"); }); }
  /** One or several: all of them or none. none: out of private life, and nobody of work either. */
  move(keys: readonly string[], to: string) {
    if (!([...CIRCLES, "none"] as readonly string[]).includes(to) || keys.some((k) => appOf(k) === "lark")) throw Error("Work is what comes from Lark");
    for (const k of keys) this.name(k);
    return this.change(() => { for (const k of keys) {
      // A private app: only the page shows them with work.
      const only = to === "work" && HOME[appOf(k)] !== "work";
      placeAtWork(this.desk, k, only);
      if (!only) move(this.desk, k, to as Circle | "none");
    } });
  }
  /** The people of a whole app: not wanted on the page, and no chat there is read to know them. What is noted stays for when they are. */
  hide(app: string, on: boolean) {
    const a = appNamed(app);
    if (!a || !(CHAT_APPS as readonly string[]).includes(a)) throw Error("Which app?");
    const done = this.change(() => this.desk.set(HIDDEN, [...hiddenApps(this.desk).filter((x) => x !== a), ...(on ? [a] : [])]));
    if (on && a !== "lark") rest(this.desk, a as Parameters<typeof rest>[1]);
    return done;
  }

  /** Somebody who is known from a group only is taken off the page, and not put there again. */
  drop(k: string) {
    if (appOf(k) === "lark" || personOf(persons(this.desk.db), k) || !metIn(this.desk.db).some((m) => m.who === k)) throw Error("Only for people from a group");
    const f = friend(this.desk, k);
    if (f) befriend(this.desk, f, false);
    const name = this.name(k), done = this.change(() => { unmeet(this.desk, k); nameThem(this.desk, { [k]: name }); });
    if (f) this.also.set(done.undo, () => refriend(this.desk, f));
    return done;
  }

  /** A sentence of the user's, or several. What is not plain is left out and handed back. */
  /** `known`: from a note to oneself, where a sentence may mean something else: only about people that are known, and all of it or nothing. */
  /** `chosen`: whose card is open, for a sentence that only says "them". */
  hear(text: string, known = false, chosen = ""): { undo?: string; noted: Heard[]; unclear: string[]; which?: Which } {
    const parts = text.split(/[。；;\n]|(?<=[^\d])\.(?=\s|$)|[，,](?=[^，,]{1,20}(?:是我|坐我|和我|跟我|的(?:抖音|小红书|微信)))/u).map((s) => s.trim()).filter(Boolean).slice(0, 20), noted: Heard[] = [], unclear: string[] = [];
    let undo: string | undefined, which: Which | undefined;
    try {
      undo = this.change(() => {
        for (const s of parts) {
          const names = this.naming(s, chosen, !known);
          if (names) { noted.push(...names.noted); which ??= names.which; continue; }
          const got = known && !this.about(s) ? undefined : this.one(s); if (got) noted.push(got); else unclear.push(s);
        }
        if (known && unclear.length > 0) throw new Mixed();
      }).undo;
    } catch (e) { if (!(e instanceof Mixed)) throw e; return { noted: [], unclear: parts }; }
    return { ...(noted.length ? { undo } : {}), noted, unclear, ...(which ? { which } : {}) };
  }
  /** What the user calls somebody, if that is what the sentence is about. */
  private naming(s: string, chosen: string, loose: boolean): { noted: Heard[]; which?: Which } | undefined {
    const at = /^(飞书|lark|feishu|微信|wechat|钉钉|dingtalk|slack|telegram|电报|whatsapp)\s*(?:里|上|里面)?的?\s*(.+)$/iu.exec(s.trim()), app = at ? appNamed(at[1]!) : undefined;
    const known = (w: string) => { const a = this.find(clean(w), app); return a && a !== "several" ? a.key : undefined; }, got = namings(at ? at[2]! : s, known, loose);
    if (!got) return undefined;
    const all = got.list.map((x) => ({ ...x, key: x.who === "" ? chosen : known(x.who) ?? "" }));
    if (all.some((x) => x.key === "" || x.key === ME)) return undefined;
    const noted: Heard[] = [];
    let which: Which | undefined;
    for (const x of all) {
      const name = this.name(x.key);
      if (x.what === undefined) which ??= { key: x.key, name, text: x.nick };
      else if (x.what === "not") {
        if (appOf(x.key) === "lark") denyNick(this.desk, x.key, name, x.nick, this.now());
        else for (const n of apart(this.desk.db)) if (n.key === x.key && (n.what === "call" || n.what === "mention") && key(n.text) === key(x.nick)) this.put(x.key, n.what, "");
        noted.push({ name, what: "not", text: x.nick });
      } else { this.put(x.key, x.what, x.nick); noted.push({ name, what: x.what, text: x.nick }); }
    }
    return { noted, ...(which ? { which } : {}) };
  }
  /** Does the sentence begin with somebody who is known, or with "I"? */
  private about(s: string): boolean {
    const t = key(s.replace(/^(?:飞书|微信|钉钉|抖音|小红书|微博|lark|feishu|wechat|dingtalk|slack|telegram|电报|whatsapp|discord)\s*(?:里|上|里面)?的?\s*/iu, ""));
    if (/^(?:我(?:调到|搬到|搬去|人在|常驻|是|做))/u.test(s)) return true;
    return this.names().some((n) => key(n).length >= 2 && t.startsWith(key(n)));
  }
  private names(): string[] { return [...this.contacts(), ...metIn(this.desk.db), ...traitsIn(this.desk.db), ...facts(this.desk), ...apart(this.desk.db), ...pronouns(this.desk.db), ...persons(this.desk.db).flatMap((p) => p.accounts)].map((x) => x.name).filter((n) => n !== "me"); }
  /** Those of that name, the ones from Lark first. */
  private find(name: string, app?: AppName): { key: string; name: string } | "several" | undefined {
    const want = key(name), seen = new Map<string, string>();
    for (const x of [...this.contacts(), ...metIn(this.desk.db).map((m) => ({ key: m.who, name: m.name })), ...traitsIn(this.desk.db).map((t) => ({ key: t.who, name: t.name })), ...facts(this.desk).map((f) => ({ key: f.who, name: f.name })), ...apart(this.desk.db), ...pronouns(this.desk.db), ...persons(this.desk.db).flatMap((p) => p.accounts)])
      if (x.key !== ME && key(x.name) === want && (app === undefined || appOf(x.key) === app)) seen.set(x.key, x.name);
    const gone = leftIn(this.desk.db), work = [...seen].filter(([k]) => appOf(k) === "lark"), here = work.filter(([k]) => !gone.has(k)), list = here.length ? here : work.length ? work : [...seen];
    if (list.length === 0 && (app === undefined || app === "lark")) { // by what the user or others call them
      const who = meant(traitsIn(this.desk.db), name);
      if (who.length === 1) return { key: who[0]!, name: this.name(who[0]!) };
      if (who.length > 1) return "several";
    }
    return list.length === 0 ? undefined : list.length === 1 ? { key: list[0]![0], name: list[0]![1] } : "several";
  }
  /** The leave a sentence is about: the name first, then the days. */
  private leave(s: string): { key: string; name: string; is: NonNullable<ReturnType<typeof leaveSaid>> } | undefined {
    for (const n of [...new Set(this.names())].sort((a, b) => b.length - a.length)) {
      if (n.length < 2 || !s.toLowerCase().startsWith(n.toLowerCase())) continue;
      const rest = s.slice(n.length), is = /^[a-z]/i.test(rest) && /[a-z]$/i.test(n) ? undefined : leaveSaid(rest, this.now()), a = is && this.find(n);
      if (is && a && a !== "several" && CHAT_APPS.some((x) => x === appOf(a.key)) && !a.key.includes(":@")) return { ...a, is };
    }
    return undefined;
  }
  /** Whose leave a sentence is about that does not say until when. */
  openLeave(text: string): string | undefined { const l = this.leave(text.trim()); return l?.is === "open" ? l.name : undefined; }
  /** "Use she for Nora", for one or several people who are all known. */
  private pronoun(raw: string): Heard | undefined {
    const said = pronounSaid(raw), whole = said && this.find(clean(said.who)), list = !said ? [] : whole ? [whole] : namesIn(said.who).map((n) => this.find(clean(n)));
    const sure = list.flatMap((a) => (a && a !== "several" ? [a] : []));
    if (!said || sure.length === 0 || sure.length < list.length) return undefined;
    for (const a of sure) this.put(a.key, "pron", said.is);
    const lang = localeOf(this.desk.get("locale"));
    return { name: sure.map((a) => a.name).join(lang === "zh" || lang === "ja" ? "、" : ", "), what: "pron", text: pronounWord(lang, said.is) };
  }
  private one(raw: string): Heard | undefined {
    const off = this.leave(raw.trim());
    if (off) {
      if (off.is === "open") return undefined;
      if (off.is === "back") return endLeave(this.desk, off.key) && { name: off.name, what: "back", text: "" };
      return { name: off.name, what: "away", text: spanText(setLeave(this.desk, off.key, off.name, off.is, "", this.now()), localeOf(this.desk.get("locale"))) };
    }
    const pron = this.pronoun(raw);
    if (pron) return pron;
    const s = raw.replace(/[.!！。]+$/u, ""), at = /^(飞书|lark|feishu|微信|wechat|钉钉|dingtalk|slack|telegram|电报|whatsapp|抖音|小红书|微博|discord)\s*(?:里|上|里面)?的?\s*(.+)$/iu, where = (x: string) => { const m = at.exec(x.trim()), app = m ? appNamed(m[1]!) : undefined; return { app, name: clean(app ? m![2]! : x) }; };
    let m = /^(.+?)\s*的\s*(抖音|小红书|微信|钉钉|slack|telegram|电报|whatsapp|微博|discord|github)\s*(?:号|账号)?\s*(?:是|叫)\s*(.+)$/iu.exec(s) ?? /^(.+?)['’]s\s+(douyin|xiaohongshu|rednote|wechat|dingtalk|slack|telegram|whatsapp|weibo|discord|github)(?:\s+(?:account|handle))?\s+is\s+(.+)$/iu.exec(s);
    if (m) {
      const who = where(m[1]!), a = this.find(who.name, who.app), app = appNamed(m[2]!)!, name = clean(m[3]!);
      if (!a || a === "several" || name.length > 60) return undefined;
      const b = this.find(name, app);
      if (b === "several") return undefined;
      link(this.desk, { app: appOf(a.key), key: a.key, name: a.name }, b ? { app, key: b.key, name: b.name } : { app, key: nameKey(app, name), name }, "said", this.now());
      return { name: a.name, what: "account", text: m[2]! + " " + name };
    }
    m = /^(.+?)\s*(?:是|就是)\s*我(?:的)?\s*(\S{1,8})$/u.exec(s) ?? /^(.+?)\s+is\s+my\s+(.{2,16})$/iu.exec(s) ?? /^(.+?)\s+es\s+mi\s+(.{2,16})$/iu.exec(s) ?? /^(.+?)\s*は\s*(?:私の)?\s*(.{1,6}?)(?:です|だ)$/u.exec(s);
    if (m) {
      const who = where(m[1]!), rel = clean(m[2]!), home = /^(?:妈妈|妈|母亲|爸爸|爸|父亲|姐姐|妹妹|哥哥|弟弟|老公|老婆|妻子|丈夫|女朋友|男朋友|儿子|女儿|爷爷|奶奶|外公|外婆|舅舅|阿姨|叔叔|家人|亲戚|朋友|同学|邻居|房东|教练|mother|mom|father|dad|sister|brother|wife|husband|son|daughter|friend|classmate|neighbou?r|landlord|coach|母|父|妻|夫|姉|妹|兄|弟|息子|娘|友だち|友達|いとこ|madre|padre|hermana|hermano|mujer|esposa|marido|hija|hijo|amigo|amiga|primo|prima|vecino|vecina)$/iu.test(rel);
      const work = /^(?:同事|老板|上级|领导|leader|下属|客户|供应商|boss|manager|colleague|client|customer|supplier|同僚|上司|部下|jefe|jefa|compañero|compañera|cliente|proveedor)$/iu.test(rel);
      if ((!home && !work) || !who.name || who.name.length > 30) return undefined;
      const a = this.find(who.name, who.app ?? (work ? "lark" : undefined));
      if (a === "several") return undefined;
      if (work) { if (!a || appOf(a.key) !== "lark") return undefined; setTag(this.desk, a.key, a.name, rel, true, this.now()); return { name: a.name, what: "relation", text: rel }; }
      // Private life: never onto the card for work, also when the name is known from there.
      const k = a && appOf(a.key) !== "lark" ? a.key : nameKey(who.app && who.app !== "lark" ? who.app : "wechat", who.name);
      setApart(this.desk, k, a?.name ?? who.name, "relation", rel, this.now());
      if (circleOf(this.desk, k) === "fans") move(this.desk, k, "life");
      return { name: a?.name ?? who.name, what: "relation", text: rel };
    }
    const near = /^(.+?)\s*(?:就)?坐(?:在)?我(?:的)?(?:对面|旁边|隔壁|后面|前面)$/u.exec(s) ?? /^(.+?)\s*(?:和|跟)我(?:在)?同?一(?:个|间)办公室$/u.exec(s) ?? /^(.+?)\s+(?:sits (?:opposite|next to) me|is in my office)$/iu.exec(s);
    const far = /^(.+?)\s*(?:和|跟)我不在(?:同)?一(?:个|间|处|起)?(?:办公室|地方|城市)?$/u.exec(s) ?? /^(.+?)\s+is not in my office$/iu.exec(s);
    const city = /^(.+?)\s*(?:调到|搬到|搬去|人在|常驻)\s*([\p{Script=Han}]{2,6}?)(?:了|工作|上班)?$/u.exec(s) ?? /^(.+?)\s+(?:moved to|works in|is based in)\s+([A-Z][\w ]{2,18})$/u.exec(s);
    const title = /^(.+?)\s*(?:是|做)\s*(.{2,20}?(?:leader|负责人|工程师|设计师|经理|总监|主管|测试|前端|后端|运营))$/iu.exec(s);
    const hit = near ?? far ?? city ?? title;
    if (!hit) return undefined;
    const who = where(hit[1]!), a = /^(?:我|me|I)$/i.test(who.name) ? { key: ME, name: "me" } : this.find(who.name, who.app);
    if (!a || a === "several") return undefined;
    const [what, value] = near ? ["near", "yes"] : far ? ["near", "no"] : city ? ["city", city[2]!] : ["title", title![2]!];
    if (appOf(a.key) !== "lark" && what !== "city") return undefined;
    try { this.put(a.key, what!, value!); } catch { return undefined; }
    return { name: a.name, what: what!, text: value! };
  }
}
export { CARES, TONES };
