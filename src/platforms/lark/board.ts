// What is open across the user's sessions and chats: who has it, whom it waits for, since when, and what comes next. It
// lies outside every session, so that nothing is lost when one forgets, and a new one can read it first (docs/oncall.md).
// Sessions write it; what Shikigami sees itself, such as a message nobody has answered, is in the list by itself.
import { randomBytes } from "node:crypto";
import { APPS, detectLang, type ChatApp, type Locale } from "../../i18n.ts";
import { redact } from "../../report.ts";
import { readState, type Watch } from "../../wake.ts";
import type { Desk } from "./oncall.ts";
import { HOME } from "./people.ts";
import { openAsks } from "./oncall-ask.ts";
import { Sessions } from "../../sessions/index.ts";
import { ONCALL } from "../../things.ts";

/** `waits`: "me" for the user, else the name of a person or a session; none while it is being worked on. */
export type Item = { id: string; what: string; owner: string; waits?: string; since: number; next?: string; chat?: string; at: number };
/** `own`: written by a session. The others are seen, and go away by themselves. `answered`: they wrote there since. */
export type Line = Item & { own: boolean; answered?: number; /** Of a chat that is watched. */ app?: ChatApp };

/** The same session, by its ID or by an address made of the start of it. */
const sameWho = (a: string, b: string) => { const id = (s: string) => s.toLowerCase().replace(/^(claude|codex)-/, "").slice(0, 8); return id(a) === id(b); };
const KEY = "board:", OVER = "board-over:", USED = "board-used", KEPT_MS = 30 * 24 * 60 * 60_000, MOST = 200, SETTLE_MS = 10 * 60_000;
const clean = (s: string, n: number) => [...redact(s.replace(/\s+/g, " ").trim()).text].slice(0, n).join("");

export const items = (desk: Desk): Item[] =>
  (desk.db.query("select v from local where k glob 'board:*' and v!='null' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Item);

export type Change = { what?: string; owner?: string; waits?: string | null; next?: string | null; chat?: string | null };
/** Adds one, or changes the one with this ID. How long it waits counts from when it began to wait for this one. */
export function put(desk: Desk, id: string | undefined, c: Change, at = Date.now()): Item {
  return desk.db.transaction(() => {
    const all = items(desk), old = id === undefined ? undefined : all.find((x) => x.id === id);
    if (id !== undefined && !old) throw Error("No such item: " + id);
    if (!old && all.length >= MOST) throw Error("There are " + MOST + " items already. Finish some first: shikigami oncall board done <id>");
    const what = c.what === undefined ? old?.what ?? "" : clean(c.what, 200);
    if (what === "") throw Error("Say what it is about");
    const pick = (now: string | null | undefined, was: string | undefined, n: number) => (now === undefined ? was : now === null ? undefined : clean(now, n) || undefined);
    const waits = pick(c.waits, old?.waits, 60), next = pick(c.next, old?.next, 200), chat = c.chat === undefined ? old?.chat : c.chat ?? undefined;
    if (chat !== undefined && !/^[\w@.:-]{1,100}$/.test(chat)) throw Error("Not the ID of a chat: --chat"); // kept as it is, to be compared
    let fresh = old?.id;
    // Reports of long ago still speak of an item by its ID, so none is given twice.
    const used = new Set([...(desk.get<string[]>(USED) ?? []), ...all.map((x) => x.id), ...finished(desk).map((x) => x.id)]);
    while (fresh === undefined || (!old && used.has(fresh))) fresh = randomBytes(2).toString("hex");
    if (!old) desk.set(USED, [...used, fresh].slice(-30_000));
    const item: Item = { id: fresh, what, owner: c.owner || old?.owner || "", ...(waits ? { waits } : {}), since: old && old.waits === waits ? old.since : at, ...(next ? { next } : {}), ...(chat ? { chat } : {}), at };
    desk.set(KEY + item.id, item);
    return item;
  }).immediate();
}
/** What was finished stays known for a month: the daily report looks at it, and it can be put back. */
export type Over = Item & { over: number };
export const finished = (desk: Desk): Over[] => (desk.db.query("select v from local where k glob 'board-over:*' order by rowid").all() as { v: string }[]).flatMap((r) => { const x = JSON.parse(r.v) as Over | null; return x ? [x] : []; });
export function finish(desk: Desk, id: string, at = Date.now()): boolean {
  if (!/^[0-9a-f]{4}$/.test(id)) return false;
  return desk.db.transaction(() => {
    const x = items(desk).find((i) => i.id === id);
    if (!x) return false;
    for (const old of finished(desk)) if (at - old.over > KEPT_MS) desk.db.run("delete from local where k=?", [OVER + old.id]);
    desk.set(OVER + id, { ...x, over: at });
    return desk.db.run("delete from local where k=?", [KEY + id]).changes > 0;
  }).immediate();
}
/** Takes that back, unless there is another one by that ID now. */
export function unfinish(desk: Desk, id: string): boolean {
  return desk.db.transaction(() => {
    const x = finished(desk).find((i) => i.id === id);
    if (!x || items(desk).some((i) => i.id === id)) return false;
    const { over: _, ...item } = x;
    desk.set(KEY + id, item);
    desk.db.run("delete from local where k=?", [OVER + id]);
    return true;
  }).immediate();
}

/** What sessions wait for, in every chat app. */
export interface Waits { watches: readonly (Watch & { app?: ChatApp })[] }
export function waits(desk: Desk): Waits {
  const beside = desk.others.flatMap((d) => { try { return d.wake().watches.map((w: Watch) => ({ ...w, app: d.app })); } catch { return []; } });
  // What on-call has from a closed session waits for no session.
  return { watches: [...readState().watches, ...beside].filter((w) => w.owner !== ONCALL) };
}
/** What a chat in another app for work is called there. Sessions see this list, so whom the user talks to in private is not named. */
export const nameBeside = (desk: Desk, chat: string): string => { for (const d of desk.others) { const t = HOME[d.app as ChatApp] === "work" && d.plan() ? d.plan().targets[chat] ?? d.rooms().find((r) => r.target.chat === chat)?.target : undefined; if (t) return t.name; } return ""; };

export interface Seen {
  state: Waits;
  /** The name of a chat. */
  chat: (id: string) => string;
  blocked: { id: string; title: string; text: string; at: number }[];
  /** Sessions that said they wait for the user, by address. */
  awaits?: Seen["blocked"];
}
/** Without those that asked properly or have it on the board: that is listed already. */
export const unasked = (desk: Desk, awaits: Seen["blocked"]): Seen["blocked"] => {
  if (awaits.length === 0) return awaits;
  const listed = [...openAsks(desk).map((a) => a.owner), ...items(desk).filter((x) => x.waits === "me").map((x) => x.owner)];
  return awaits.filter((a) => !listed.some((o) => sameWho(o, a.id)));
};
/** All of it, whatever waits longest first. */
export function lines(desk: Desk, seen: Seen, at = Date.now(), lang: Locale = detectLang()): Line[] {
  const l = localeWords[lang], live = seen.state.watches.filter((w) => w.expires > at);
  const own = items(desk).map((x): Line => {
    const answered = x.chat === undefined || x.waits === undefined || x.waits === "me" ? undefined : Math.max(0, ...live.filter((w) => w.chat === x.chat).map((w) => w.answered ?? 0));
    return { ...x, own: true, ...(answered !== undefined && answered > x.since ? { answered } : {}) };
  });
  const out = [...own], here = new Set(own.map((x) => x.chat).filter(Boolean));
  // A message that a session watches and nobody answered. A chat that was handed to a session as a whole is no question.
  const open = new Map<string, Line>();
  for (const w of live) {
    if (w.answered !== undefined || w.sole !== undefined || here.has(w.chat) || at - w.created < SETTLE_MS || live.some((x) => x.chat === w.chat && (x.answered ?? 0) > w.created)) continue;
    const k = w.owner + " " + w.chat, name = seen.chat(w.chat) || (w.app && w.app !== "lark" ? APPS[w.app][lang] : ""), old = open.get(k);
    if (old) old.since = Math.min(old.since, w.created);
    else open.set(k, { id: "", own: false, what: l.reply(name || w.chat), owner: w.owner, waits: name || w.chat, since: w.created, chat: w.chat, at: w.created, ...(w.app ? { app: w.app } : {}) });
  }
  out.push(...open.values());
  for (const a of openAsks(desk)) if (!a.left && !a.phone && !a.reply && !own.some((x) => x.waits === "me" && sameWho(x.owner, a.owner)))
    out.push({ id: "", own: false, what: clean((a.text.split("\n")[0] ?? ""), 120), owner: a.owner, waits: "me", since: a.at, at: a.at });
  for (const b of seen.blocked) if (!own.some((x) => x.waits === "me" && sameWho(x.owner, b.id))) out.push({ id: "", own: false, what: l.stopped(clean(b.text, 120)), owner: "claude-" + b.id.slice(0, 8), waits: "me", since: b.at, at: b.at });
  for (const a of unasked(desk, seen.awaits ?? [])) out.push({ id: "", own: false, what: l.awaits(clean(a.text, 120)), owner: a.id, waits: "me", since: a.at, at: a.at });
  return out.sort((a, b) => Number(a.waits === undefined) - Number(b.waits === undefined) || a.since - b.since);
}

const localeWords: Record<Locale, { reply: (n: string) => string; stopped: (t: string) => string; awaits: (t: string) => string; none: string; me: string; waits: (n: string) => string; busy: string; next: string; answered: string; ago: (ms: number) => string; done: string; noted: string }> = {
  zh: { reply: (n) => "等「" + n + "」回复", stopped: (t) => "被 Claude Code 拦下，要你在它的标签里说一句：" + t, awaits: (t) => "停在它的标签里等你：" + t, none: "手上没有没完的事。", me: "你", waits: (n) => "在等 " + n, busy: "在做", next: "下一步：", answered: "对方已经回了", ago: (ms) => span(ms, " 天", " 小时", " 分钟"), done: "已划掉", noted: "已记下" },
  en: { reply: (n) => "An answer from " + n, stopped: (t) => "Claude Code did not let it, and it needs your word in its tab: " + t, awaits: (t) => "Waits for you in its tab: " + t, none: "Nothing is open.", me: "you", waits: (n) => "waits for " + n, busy: "in work", next: "next: ", answered: "they have answered", ago: (ms) => span(ms, " d", " h", " min"), done: "Done", noted: "Noted" },
  ja: { reply: (n) => "「" + n + "」の返事", stopped: (t) => "Claude Code に止められました。タブでひとこと必要です: " + t, awaits: (t) => "タブであなたを待っています: " + t, none: "未完了のものはありません。", me: "あなた", waits: (n) => n + " 待ち", busy: "作業中", next: "次: ", answered: "返事が来ています", ago: (ms) => span(ms, " 日", " 時間", " 分"), done: "完了にしました", noted: "記録しました" },
  es: { reply: (n) => "Una respuesta de " + n, stopped: (t) => "Claude Code no se lo permitió y necesita tu palabra en su pestaña: " + t, awaits: (t) => "Te espera en su pestaña: " + t, none: "No hay nada pendiente.", me: "ti", waits: (n) => "espera a " + n, busy: "en curso", next: "después: ", answered: "ya han respondido", ago: (ms) => span(ms, " d", " h", " min"), done: "Hecho", noted: "Anotado" },
};
function span(ms: number, d: string, h: string, m: string): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  return min >= 2880 ? Math.floor(min / 1440) + d : min >= 120 ? Math.floor(min / 60) + h : min + m;
}

const USAGE = `shikigami oncall board [--by person] [--json]
shikigami oncall board add "<what>" [--waits me|<name>] [--next "<step>"] [--session <address>] [--chat <oc_…>]
shikigami oncall board set <id> ["<what>"] [the same options; an empty value removes one]
shikigami oncall board done <id>`;

/** `shikigami oncall board` */
export async function board(desk: Desk, args: string[], session?: (explicit?: string) => string): Promise<void> {
  const l = localeWords[detectLang()], opts: Record<string, string> = {}, rest: string[] = [];
  let json = false;
  for (let i = 0; i < args.length; i++) {
    const m = /^--(by|waits|next|session|chat|json)$/.exec(args[i]!);
    if (args[i] === "--json") json = true;
    else if (m) { if (args[i + 1] === undefined) throw Error(USAGE); opts[m[1]!] = args[++i]!; }
    else if (args[i]!.startsWith("--")) throw Error(USAGE);
    else rest.push(args[i]!);
  }
  const [op, ...more] = rest, or = (s: string | undefined) => (s === undefined ? undefined : s.trim() === "" ? null : s);
  if (op === "done") {
    if (more.length !== 1 || !finish(desk, more[0]!)) throw Error("No such item: " + (more[0] ?? "") + "\n" + USAGE);
    console.log(l.done);
    return;
  }
  if (op === "add" || op === "set") {
    const id = op === "set" ? more.shift() : undefined;
    if (more.length > 1 || (op === "add" && more.length === 0) || (op === "set" && id === undefined) || opts.by) throw Error(USAGE);
    let owner: string | undefined = opts.session;
    if (op === "add" && !owner) try { owner = session?.(); } catch { /* by hand */ }
    const item = put(desk, id, { ...(owner ? { owner } : {}), what: more[0], waits: or(opts.waits), next: or(opts.next), chat: or(opts.chat) });
    console.log(json ? JSON.stringify(item) : l.noted + " (" + item.id + ")");
    return;
  }
  if (op !== undefined || (opts.by !== undefined && opts.by !== "person")) throw Error(USAGE);
  const at = Date.now(), s = new Sessions(), names = new Map<string, string>();
  for (const x of (await desk.details(desk.status())).coverage.separate) if (x.name) names.set(x.chat, x.name);
  await s.tabs();
  const title = (owner: string) => { try { return s.history.doing(owner)?.title ?? ""; } catch { return ""; } };
  let blocked: Seen["blocked"] = [], awaits: Seen["blocked"] = [];
  try { blocked = s.blocked(); awaits = await s.awaits(); } catch { /* which run cannot be told */ }
  const all = lines(desk, { state: waits(desk), chat: (c) => names.get(c) || nameBeside(desk, c), blocked, awaits }, at);
  if (json) { console.log(JSON.stringify(all.map((x) => ({ ...x, session: title(x.owner), since: new Date(x.since).toISOString(), at: new Date(x.at).toISOString(), ...(x.answered ? { answered: new Date(x.answered).toISOString() } : {}) })))); return; }
  if (all.length === 0) { console.log(l.none); return; }
  const line = (x: Line) => "  " + (x.id || "·   ") + "  " + [x.what, x.waits === undefined ? l.busy : l.waits(x.waits === "me" ? l.me : x.waits), l.ago(at - x.since), x.answered && l.answered, [title(x.owner), x.owner].filter(Boolean).join(" "), x.next && l.next + x.next].filter(Boolean).join(" · ");
  if (opts.by !== "person") { for (const x of all) console.log(line(x)); return; }
  const by = new Map<string, Line[]>();
  for (const x of all) { const k = x.waits === undefined ? l.busy : x.waits === "me" ? l.me : x.waits; by.set(k, [...(by.get(k) ?? []), x]); }
  for (const [who, list] of [...by].sort((a, b) => b[1].length - a[1].length)) { console.log(who + " (" + list.length + ")"); for (const x of list) console.log(line(x)); }
}
