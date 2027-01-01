// What the user can look up again (docs/memory.md): matters, and the people, sessions, chats and notes that belong to them.
// Matters come from the daily reports. Kept here are only their titles, links with the reason for each, and what the user
// changed; no text of a message. It never leaves this Mac.
import { Database } from "bun:sqlite";
import { chmodSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { flat, hash, type Matter, type Report } from "./daily.ts";
import { chosen, NONE, plain, wordTies, type Choices, type Told, type WordWhy } from "./memory-words.ts";
import { originOf, type Meeting } from "./meetings.ts";
import type { Origin } from "./memory-origin.ts";
import { apart, asked, PAIR, pieces, weigher } from "./pieces.ts";
import { secretive } from "./secretive.ts";

export { asked, pieces };

export type Circle = "work" | "life";
export type Kind = "person" | "session" | "chat" | "note" | "date" | "word" | "project" | "recording";
/** Why two things belong together. The app says it in the user's language. */
export type Why = "with" | "named" | "worked" | "asked" | "cited" | "agreed" | "about" | WordWhy;
export interface Link { kind: Kind; ref: string; app: string; name: string; at: number; why: Why }
/** One day of a matter: what came of it then. */
export interface Step { /** The matter of that day's report. */ id: string; at: number; text: string; where: string; app: string; chat: string; session: string; sessionName: string }
export interface Thing { id: string; title: string; outcome: string; state: Matter["state"]; waits: string; circle: Circle; from: number; to: number; renamed: boolean }
export interface Folk { key: string; /** All their accounts. */ keys: string[]; name: string; /** What else they are called. */ names: string[]; about: string }
export interface Page { /** Path in the notes. */ path: string; title: string; text: string; at: number }
export interface Session { id: string; /** What the reports call it. */ address: string; title: string; dir: string; last: number }
/** A date that was agreed on. chat: where, as a link has it. who: the name of whoever said it, empty for the user. */
export interface Agreed { id: string; title: string; line: string; app: string; chat: string; at: number; who?: string; /** The name of that chat. */ where?: string; /** When it is over. */ until?: number }
export interface Sources {
  reports(): Report[];
  dates?(): Agreed[];
  /** Matters that the user said are not over, by their ID, and when they said so. */
  kept?(): Map<string, number>;
  /** What the user calls words, and which they do not want. */
  choices?(): Choices;
  people(): Folk[];
  notes(): Page[];
  /** Recorded meetings that were read. */
  meetings?(): Meeting[];
  sessions(): Session[];
  /** Which sessions said something with these pieces in it, and how many of them. */
  said(pieces: string[]): Map<string, number>;
  /** Did this session say this, word for word? */
  mentions(address: string, text: string): boolean;
}
export type Hit = { kind: "matter" | Exclude<Kind, "chat">; ref: string; title: string; line: string; at: number; /** Only one word of the question fits: it may be something else. */ weak?: true; origins?: Origin[] };

const MOST = 24;

export const memoryPath = (env: NodeJS.ProcessEnv): string => join(env.SHIKIGAMI_HOME || join(env.HOME ?? "", ".shikigami"), "oncall", "memory.sqlite");
type Row = { id: string; title: string; name: string | null; outcome: string; state: string; waits: string; circle: string; since: number; until: number };
const thing = (r: Row): Thing => ({ id: r.id, title: r.name ?? r.title, outcome: r.outcome, state: r.state as Matter["state"], waits: r.waits, circle: r.circle as Circle, from: r.since, to: r.until, renamed: r.name !== null });

export class Matters {
  readonly db: Database;
  private folk: Folk[] = [];
  private dates: Agreed[] = [];
  private meetings: Meeting[] = [];
  private handed = new Map<string, string>();
  private kept = new Map<string, number>();
  private asOf = 0;
  private choices: Choices = NONE;
  constructor(path: string, private from: Sources) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new Database(path);
    if (path !== ":memory:") chmodSync(path, 0o600);
    this.db.exec("pragma busy_timeout=5000; pragma journal_mode=wal; pragma secure_delete=on");
    // name: what the user calls it. cut: links they took away. gone: matters they had forgotten, by a hash only, so that they are not made again.
    this.db.exec(`create table if not exists matter(id text primary key, title text, name text, outcome text, state text, waits text, circle text, since integer, until integer);
      create table if not exists step(matter text, day text, at integer, v text, primary key(matter, day));
      create table if not exists link(matter text, kind text, ref text, app text, name text, at integer, why text, primary key(matter, kind, ref));
      create index if not exists link_ref on link(kind, ref);
      create table if not exists cut(matter text, kind text, ref text, primary key(matter, kind, ref)); create table if not exists gone(id text primary key);
      create table if not exists marks(k text primary key, v text);
      create virtual table if not exists words using fts5(kind unindexed, ref unindexed, title, body, tokenize='unicode61')`);
    this.db.exec("insert into words(words, rank) values('secure-delete', 1)");
  }
  close(): void { this.db.close(); }
  private mark(k: string): string | undefined { return (this.db.query("select v from marks where k=?").get(k) as { v: string } | null)?.v; }
  private setMark(k: string, v: string): void { this.db.query("insert or replace into marks values(?,?)").run(k, v); }
  private index(kind: string, ref: string, title: string, body: string): void {
    this.unindex(kind, ref);
    this.db.query("insert into words values(?,?,?,?)").run(kind, ref, pieces(title).join(" "), pieces(body).join(" "));
  }
  private unindex(kind: string, ref: string): void { this.db.query("delete from words where kind=? and ref=?").run(kind, ref); }

  /** Takes in what changed since the last look. Nobody waits for an AI, and nothing runs while nobody looks. */
  sync(now = Date.now(), every = 60_000): void {
    if (this.asOf > 0 && now - this.asOf < every) return;
    const reports = this.from.reports(), choices = this.from.choices?.() ?? NONE, people = this.from.people().filter((p) => !secretive(p.name)), notes = this.from.notes().filter((n) => !secretive(n.path + "\n" + n.title)), dates = (this.from.dates?.() ?? []).filter((d) => !secretive(d.title + "\n" + d.line)), meetings = this.from.meetings?.() ?? [];
    this.db.transaction(() => {
      const changed = this.takeMatters(reports);
      this.takeList("person", people.map((p) => ({ ref: p.key, title: [p.name, ...p.names].join(" "), body: secretive(p.about) ? "" : p.about })));
      // A line with a password in it is not even indexed.
      const fresh = this.takeList("note", notes.map((n) => ({ ref: n.path, title: n.title, body: n.text.split("\n").filter((l) => !secretive(l)).join("\n") })));
      this.cite(notes, changed, fresh);
      this.takeList("recording", meetings.map((m) => ({ ref: m.id, title: m.title, body: m.items.map((x) => [x.who, x.text, x.quote].join(" ")).join("\n") })));
      const came = this.takeList("date", dates.map((d) => ({ ref: d.id, title: d.title, body: d.line })));
      if (changed.size > 0 || came.size > 0 || this.mark("agree") !== AGREE) { this.agree(dates, people); this.setMark("agree", AGREE); }
      // Everybody who has a name is nobody's word.
      const names = new Set([...people.flatMap((p) => [p.name, ...p.names]), ...reports.flatMap((r) => r.matters.flatMap((m) => [m.group ? "" : m.name, ...m.others.map((o) => o.name)]))].map(plain).filter((n) => n.length > 1)), state = WORDS + hash(JSON.stringify([choices, [...names].sort()]));
      if (changed.size > 0 || this.mark("tied") !== state) { this.tie(reports, names, choices); this.setMark("tied", state); }
    })();
    this.choices = choices;
    this.folk = people;
    this.dates = dates;
    this.meetings = meetings;
    this.kept = this.from.kept?.() ?? new Map();
    this.asOf = now;
  }
  /** Of a list, those that changed; what is no longer in it goes. */
  private takeList(kind: Kind, list: { ref: string; title: string; body: string }[]): Set<string> {
    const had = new Map(Object.entries(JSON.parse(this.mark(kind) ?? "{}") as Record<string, string>)), now: Record<string, string> = {}, fresh = new Set<string>();
    for (const x of list) { const h = now[x.ref] = hash(x.title + "\n" + x.body); if (had.get(x.ref) !== h) { this.index(kind, x.ref, x.title, x.body); fresh.add(x.ref); } }
    for (const ref of had.keys()) if (now[ref] === undefined) { this.unindex(kind, ref); this.db.query("delete from link where kind=? and ref=?").run(kind, ref); }
    if (fresh.size > 0 || had.size !== list.length) this.setMark(kind, JSON.stringify(now));
    return fresh;
  }
  private takeMatters(reports: Report[]): Set<string> {
    // Made by an older version: everything is put together anew, and what the user changed stays.
    const had = (this.mark("steps") === STEPS ? JSON.parse(this.mark("reports") ?? "{}") : {}) as Record<string, string>, now: Record<string, string> = {}, changed = new Set<string>(), days = new Map<string, { day: string; m: Matter }[]>(), moved = new Map<string, string>();
    for (const r of reports) {
      const h = now[r.day] = hash(JSON.stringify(r.matters)), fresh = had[r.day] !== h;
      if (fresh) for (const { matter } of this.db.query("select matter from step where day=?1 or day like ?1||'#%'").all(r.day) as { matter: string }[]) changed.add(matter);
      for (const m of r.matters) {
        const id = m.first ?? m.id;
        if (id !== m.id) moved.set(m.id, id);
        // Forgotten before it turned out to belong to another one: it does not come back with that.
        if (this.db.query("select 1 from gone where id=?").get(hash(m.id))) continue;
        days.set(id, [...(days.get(id) ?? []), { day: r.day, m }]); if (fresh) changed.add(id);
      }
    }
    // One that is part of another now hands on what the user called it and cut from it.
    for (const id of changed) {
      const to = moved.get(id), name = to === undefined || days.has(id) ? undefined : (this.db.query("select name from matter where id=?").get(id) as { name: string | null } | null);
      if (to === undefined || !name) continue;
      if (name.name !== null) this.handed.set(to, name.name);
      this.db.query("insert or ignore into cut select ?, kind, ref from cut where matter=?").run(to, id);
    }
    for (const id of changed) {
      const all = days.get(id)?.sort((a, b) => a.m.to - b.m.to), one = this.db.query("select 1 from gone where id=?").get(hash(id));
      this.db.query("delete from step where matter=?").run(id);
      this.db.query("delete from link where matter=? and why<>'cited'").run(id);
      if (!all || one) { this.remove(id); continue; }
      const last = all.at(-1)!.m, first = all[0]!.m;
      this.db.query("insert into matter values(?,?,null,?,?,?,?,?,?) on conflict(id) do update set title=excluded.title, outcome=excluded.outcome, state=excluded.state, waits=excluded.waits, circle=excluded.circle, since=excluded.since, until=excluded.until")
        .run(id, first.title, last.outcome, last.state, last.waits ?? "", all.some((x) => x.m.life) ? "life" : "work", first.from, last.to);
      for (const [i, { day, m }] of all.entries()) {
        this.db.query("insert or replace into step values(?,?,?,?)").run(id, all.findIndex((x) => x.day === day) === i ? day : day + "#" + m.id, m.to, JSON.stringify({ id: m.id, text: flat(m.outcome || m.title, 120), where: m.where, app: m.app, chat: m.chat, session: m.session, sessionName: m.sessionName }));
        if (m.who) this.link(id, { kind: "person", ref: m.who, app: m.app, name: m.name, at: m.to, why: "with" });
        for (const o of m.others) if (o.who) this.link(id, { kind: "person", ref: o.who, app: m.app, name: o.name, at: m.to, why: "named" });
        if (m.session) this.link(id, { kind: "session", ref: m.session, app: "", name: m.sessionName, at: m.to, why: "worked" });
        if (m.chat) this.link(id, { kind: "chat", ref: m.app + ":" + m.chat, app: m.app, name: m.where || m.name, at: m.to, why: "asked" });
      }
      const name = this.handed.get(id);
      if (name !== undefined) this.db.query("update matter set name=coalesce(name, ?) where id=?").run(name, id);
      this.words(id);
    }
    this.handed.clear();
    this.setMark("steps", STEPS);
    if (changed.size > 0 || Object.keys(had).length !== reports.length) this.setMark("reports", JSON.stringify(now));
    return changed;
  }
  /** Words are made anew all at once: one that is new may stand in any older matter. */
  private tie(reports: readonly Report[], names: ReadonlySet<string>, choices: Choices): void {
    const days = new Map<string, Matter[]>(), before = new Map<string, string>(), after = new Map<string, string>(), cut = new Set((this.db.query("select matter, ref from cut where kind in ('word','project')").all() as { matter: string; ref: string }[]).map((c) => c.matter + "\n" + c.ref));
    for (const r of reports) for (const m of r.matters) { const id = m.first ?? m.id; if (!this.db.query("select 1 from gone where id=?").get(hash(m.id))) days.set(id, [...(days.get(id) ?? []), m]); }
    const all: Told[] = this.list().flatMap((t) => { const d = days.get(t.id); return d ? [{ id: t.id, life: t.circle === "life", title: t.title, days: d.sort((a, b) => a.to - b.to) }] : []; });
    const of = (into: Map<string, string>) => { for (const l of this.db.query("select matter, name from link where kind in ('word','project') order by ref").all() as { matter: string; name: string }[]) into.set(l.matter, (into.get(l.matter) ?? "") + "\n" + l.name); };
    of(before);
    this.db.query("delete from link where kind in ('word','project')").run();
    const ties = wordTies(all, names, choices, (matter, ref) => cut.has(matter + "\n" + ref)), called = new Map<string, { kind: string; name: string }>();
    for (const [id, list] of ties) for (const w of list) { this.link(id, { ...w, app: "" }); called.set(w.ref, w); }
    of(after);
    for (const id of new Set([...before.keys(), ...after.keys()])) if (before.get(id) !== after.get(id)) this.words(id);
    this.db.query("delete from words where kind in ('word','project')").run();
    for (const [ref, w] of called) this.index(w.kind, ref, w.name, "");
  }
  private words(id: string): void {
    const t = this.get(id);
    const old = (this.db.query("select title from matter where id=?").get(id) as { title: string } | null)?.title ?? "";
    if (t) this.index("matter", id, t.title, [old, ...this.steps(id).map((s) => s.text), ...this.links(id).map((l) => l.name), t.outcome, t.waits].join("\n"));
  }
  private link(matter: string, l: Link): void {
    if (this.db.query("select 1 from cut where matter=? and kind=? and ref=?").get(matter, l.kind, l.ref)) return;
    this.db.query("insert into link values(?,?,?,?,?,?,?) on conflict(matter, kind, ref) do update set at=excluded.at, name=case when excluded.name='' then name else excluded.name end").run(matter, l.kind, l.ref, l.app, l.name, l.at, l.why);
  }
  /** A note belongs to a matter that one of its sessions wrote about by the note's path. The same words are not enough. */
  private cite(notes: Page[], matters: ReadonlySet<string>, fresh: ReadonlySet<string>): void {
    const about = new Map<Page, Set<string>>(), has = (n: Page) => { let s = about.get(n); if (!s) about.set(n, s = new Set(pieces(n.title + "\n" + n.text))); return s; };
    for (const { id } of this.db.query("select id from matter").all() as { id: string }[]) {
      const again = matters.has(id), sessions = this.links(id).filter((l) => l.kind === "session"), words = new Set(asked(this.get(id)!.title));
      if (sessions.length === 0 || words.size === 0) continue;
      for (const n of notes) {
        if (!again && !fresh.has(n.path)) continue;
        // One session does many things: the note has to be about this one, too.
        const both = [...words].filter((w) => has(n).has(w)).length;
        const fits = both >= Math.max(2, Math.ceil(words.size * 0.6)) && sessions.some((s) => this.from.mentions(s.ref, n.path));
        if (fits) this.link(id, { kind: "note", ref: n.path, app: "", name: n.title, at: n.at, why: "cited" });
        else this.db.query("delete from link where matter=? and kind='note' and ref=?").run(id, n.path);
      }
    }
  }

  /** A date belongs to a matter that it is about, whichever chat it was agreed in. In a chat of the matter, or from
   * somebody who is in it, two words of it are enough; from anywhere else it takes most of them. Words that are in many
   * matters say little. Of several matters only those that fit best get it. */
  private agree(dates: readonly Agreed[], people: readonly Folk[]): void {
    this.db.query("delete from link where kind='date'").run();
    const called = new Map(people.flatMap((p) => p.keys.map((k) => [k, [p.name, ...p.names]] as const)));
    const all = this.list().map((t) => {
      const links = this.links(t.id), first = (this.db.query("select title from matter where id=?").get(t.id) as { title: string }).title;
      const title = new Set(asked(t.title + "\n" + first)), whole = new Set([...title, ...asked(this.steps(t.id).map((s) => s.text).join("\n"))]);
      return { t, title, whole, chats: new Set(links.filter((l) => l.kind === "chat").map((l) => l.ref)), names: new Set(links.filter((l) => l.kind === "person").flatMap((l) => [l.name, ...(called.get(l.ref) ?? [])])) };
    });
    const weigh = weigher(all.map((x) => x.whole));
    for (const d of dates) {
      const words = asked(d.title), full = weigh(words), fits: { id: string; near: boolean; score: number }[] = [];
      for (const x of all) {
        if (d.at < x.t.from - MONTH || d.at > x.t.to + MONTH) continue;
        const near = x.chats.has(d.chat) || (!!d.who && x.names.has(d.who)), own = words.filter((w) => x.title.has(w)), any = words.filter((w) => x.whole.has(w));
        const score = own.length === 0 ? 0 : Math.max(weigh(own) / Math.min(full, weigh(x.title)), weigh(any) / full);
        // Two pairs of Chinese characters may be one word of three, such as "review meeting": elsewhere that is too little.
        if (near ? (any.length >= 2 && score >= 0.6) || (apart(any) >= 2 && score >= 0.35) : (any.length >= 3 || own.filter((w) => !PAIR.test(w)).length >= 2) && score >= 0.7) fits.push({ id: x.t.id, near, score });
      }
      const near = fits.some((f) => f.near), best = Math.max(...fits.filter((f) => f.near === near).map((f) => f.score));
      for (const f of fits) if (f.near === near && f.score >= best * 0.8) this.link(f.id, { kind: "date", ref: d.id, app: d.app, name: d.title, at: d.at, why: this.db.query("select 1 from link where matter=? and kind='chat' and ref=?").get(f.id, d.chat) ? "agreed" : "about" });
    }
  }

  get(id: string): Thing | undefined { const r = this.db.query("select * from matter where id=?").get(id) as Row | null; return r ? thing(r) : undefined; }
  steps(id: string): Step[] { return (this.db.query("select at, v from step where matter=? order by day").all(id) as { at: number; v: string }[]).map((r) => ({ at: r.at, ...(JSON.parse(r.v) as Omit<Step, "at">) })); }
  links(id: string): Link[] { return this.db.query("select kind, ref, app, name, at, why from link where matter=? order by at desc, rowid").all(id) as Link[]; }
  everyLink(): (Link & { matter: string })[] { return this.db.query("select * from link order by at desc, rowid").all() as (Link & { matter: string })[]; }
  /** What something other than a matter is called now, and the line that tells of it. */
  named(kind: string, ref: string): { ref: string; name: string; line?: string; at?: number } | undefined {
    if (kind === "person") { const p = this.person(ref); return p && { ref: p.key, name: p.name, line: secretive(p.about) ? "" : p.about }; }
    if (kind === "note") { const n = this.from.notes().find((x) => x.path === ref); return n && { ref, name: n.title, at: n.at }; }
    if (kind === "date") { const d = this.dates.find((x) => x.id === ref); return d && { ref, name: d.title, line: d.line, at: d.at }; }
    if (kind === "recording") { const m = this.meetings.find((x) => x.id === ref); return m && { ref, name: m.title, line: flat(m.items.map((x) => x.text).join(" · "), 200), at: m.at }; }
    if (kind !== "session") return undefined;
    const s = this.from.sessions().find((x) => x.address === ref || x.id === ref);
    return s && { ref: s.address, name: s.title, at: s.last };
  }
  /** Where a word is by now, after the user gave it another name. */
  word(ref: string): string { return chosen(this.choices, ref, "")?.ref ?? ref; }
  /** What else is this word now, because the user said so. */
  also(ref: string): { ref: string; name: string }[] { return Object.entries(this.choices.to).flatMap(([k, x]) => (k !== ref && chosen(this.choices, k, x.was)?.ref === ref ? [{ ref: k, name: x.was }] : [])); }
  /** Newest first; with a key only those of that person, whichever of their accounts it was. */
  list(who?: string): Thing[] {
    if (who === undefined) return (this.db.query("select * from matter order by until desc").all() as Row[]).map(thing);
    const keys = this.folk.find((p) => p.keys.includes(who))?.keys ?? [who];
    return (this.db.query("select * from matter where id in (select matter from link where kind='person' and ref in (" + keys.map(() => "?").join(",") + ")) order by until desc").all(...keys) as Row[]).map(thing);
  }
  /** Nothing was heard of it for long. That is not an end: it only stands further down. What waits for the user stays much
   * longer, and what has a date ahead is on its way. */
  quiet(t: Thing, now = Date.now()): boolean {
    if (t.state === "done" || now - Math.max(t.to, this.kept.get(t.id) ?? 0) < (t.waits === "me" ? MONTH : WEEK)) return false;
    return !this.links(t.id).some((l) => l.kind === "date" && (this.dates.find((d) => d.id === l.ref)?.until ?? 0) > now);
  }
  /** The newest first, and after all of them those that are quiet. */
  ranked(who?: string, now = Date.now()): (Thing & { quiet: boolean })[] {
    return this.list(who).map((t) => ({ ...t, quiet: this.quiet(t, now) })).sort((a, b) => Number(a.quiet) - Number(b.quiet));
  }
  session(address: string): Session | undefined { return this.from.sessions().find((x) => x.address === address); }
  person(key: string): Folk | undefined { return this.folk.find((p) => p.keys.includes(key)); }

  /** Where it comes from, the newest first, and before all what the user wrote. */
  origins(kind: string, ref: string, most = 3): Origin[] {
    const out = new Map<string, Origin>();
    const add = (o: Origin) => { const k = o.kind + "\n" + (o.ref ?? o.name), had = out.get(k); if (!had || (o.at ?? 0) > (had.at ?? 0)) out.set(k, o); };
    const session = (address: string, name: string, at: number, made?: "ai"): Origin => { const s = this.from.sessions().find((x) => x.address === address || x.id === address); return { kind: "session", app: address.startsWith("codex") ? "codex" : "claude", name: s?.title || name, at, ...(made ? { made } : {}), ref: s?.address ?? address, ...(s ? { id: s.id } : {}) }; };
    const matter = (id: string) => { for (const s of this.db.query("select day, at, v from step where matter=?").all(id) as { day: string; at: number; v: string }[]) {
      const v = JSON.parse(s.v) as Omit<Step, "at">;
      if (v.chat) add({ kind: "chat", app: v.app, name: v.where, at: s.at, made: "ai", ref: v.app + ":" + v.chat });
      if (v.session) add(session(v.session, v.sessionName, s.at, "ai"));
      if (!v.chat && !v.session) add({ kind: "report", name: "", at: s.at, made: "ai", ref: s.day.split("#")[0]! });
    } };
    /** What the user called it. */
    let own: string | undefined;
    if (kind === "matter") { const t = this.get(ref); if (t?.renamed) own = t.title; matter(ref); }
    else if (kind === "person") for (const t of this.list(ref).slice(0, most)) matter(t.id);
    else if (kind === "session") { const s = this.from.sessions().find((x) => x.address === ref || x.id === ref); if (s) add(session(s.address, s.title, s.last)); }
    else if (kind === "date") { const d = this.dates.find((x) => x.id === ref); if (d) add({ kind: "chat", app: d.app, name: d.where ?? "", who: d.who || "me", at: d.at, made: "ai", ref: d.chat }); }
    else if (kind === "recording") { const m = this.meetings.find((x) => x.id === ref); if (m) add(originOf(m)); }
    else if (kind === "note") {
      const n = this.from.notes().find((x) => x.path === ref), from = n && /^>\s*(?:来源|Source)[：:]\s*(.+)$/im.exec(n.text)?.[1]?.trim();
      if (n) add({ kind: "note", name: n.path, at: n.at, ref: n.path });
      if (from && !secretive(from)) add({ kind: "import", name: flat(from, 80) });
    } else if (kind === "chat") { const l = this.db.query("select app, name, at from link where kind='chat' and ref=? order by at desc limit 1").get(ref) as { app: string; name: string; at: number } | null; if (l) add({ kind: "chat", app: l.app, name: l.name, at: l.at, ref }); }
    else {
      if (this.also(ref).length > 0) own = (this.db.query("select name from link where kind=? and ref=? limit 1").get(kind, ref) as { name: string } | null)?.name;
      for (const s of this.db.query("select day, max(at) at from step where matter in (select matter from link where kind=? and ref=?) group by substr(day, 1, 10) order by at desc limit ?").all(kind, ref, most) as { day: string; at: number }[]) add({ kind: "report", name: "", at: s.at, made: "ai", ref: s.day.split("#")[0]! });
    }
    return [...(own ? [{ kind: "user" as const, name: own, made: "user" as const }] : []), ...[...out.values()].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))].slice(0, most);
  }

  /** The user's word, which no later look changes. */
  rename(id: string, name: string): boolean {
    const n = flat(name, 60);
    if (secretive(n) || this.db.query("update matter set name=? where id=?").run(n === "" ? null : n, id).changes === 0) return false;
    this.words(id);
    return true;
  }
  unlink(id: string, kind: string, ref: string): boolean {
    if (this.db.query("delete from link where matter=? and kind=? and ref=?").run(id, kind, ref).changes === 0) return false;
    this.db.query("insert or ignore into cut values(?,?,?)").run(id, kind, ref);
    this.words(id);
    return true;
  }
  /** Takes it out for good. The daily report it was in stays as it is. */
  forget(id: string): boolean {
    if (!this.get(id)) return false;
    this.db.transaction(() => { for (const x of [id, ...this.steps(id).map((s) => s.id)]) this.db.query("insert or ignore into gone values(?)").run(hash(x)); this.remove(id); })();
    // Until then the text is still in the file beside the database.
    this.db.query("pragma wal_checkpoint(TRUNCATE)").all();
    return true;
  }
  private remove(id: string): void {
    for (const t of ["step", "link", "cut"]) this.db.query("delete from " + t + " where matter=?").run(id);
    this.db.query("delete from matter where id=?").run(id);
    this.unindex("matter", id);
  }

  /** The best first. Nothing where only a word or two of the question fit. */
  search(question: string, most = 12, tied = false): Hit[] {
    const q = asked(question).slice(0, MOST);
    if (q.length === 0) return [];
    const quoted = (p: string) => '"' + p.replaceAll('"', "") + '"', need = Math.min(2, q.length);
    const rows = this.db.query("select kind, ref, title, body, bm25(words,0,0,3,1) s from words where words match ?" + (tied ? "" : " and kind not in ('word','project')") + " order by s limit 60").all(q.map(quoted).join(" OR ")) as { kind: Hit["kind"]; ref: string; title: string; body: string; s: number }[];
    const count = (r: { title: string; body: string }) => { const has = new Set((r.title + " " + r.body).split(" ")), n = q.filter((p) => has.has(p)).length; return { n, called: r.title.split(" ").filter((p) => q.includes(p)).length }; };
    // Somebody or something called by name is found whatever else is asked.
    const close = rows.filter((r) => r.s <= rows[0]!.s * 0.3), sure = close.filter((r) => { const c = count(r); return c.n >= need || c.called > 0 || q.some((p) => p.length >= 4 && r.body.split(" ").includes(p)); });
    const weak = sure.length === 0, good = weak ? close.slice(0, 3) : sure;
    const notes = new Map(this.from.notes().map((n) => [n.path, n])), out: Hit[] = [];
    for (const r of good) {
      if (r.kind === "matter") { const t = this.get(r.ref)!; out.push({ kind: "matter", ref: t.id, title: t.title, line: t.outcome, at: t.to }); }
      else if (r.kind === "date") { const d = this.dates.find((x) => x.id === r.ref); if (d) out.push({ kind: "date", ref: d.id, title: d.title, line: d.line, at: d.at }); }
      else if (r.kind === "recording") { const m = this.meetings.find((x) => x.id === r.ref); if (m) out.push({ kind: "recording", ref: m.id, title: m.title, line: bestLine(m.items.map((x) => (x.who ? x.who + ": " : "") + x.text + (x.due ? " (" + x.due + ")" : "")).join("\n"), q), at: m.at }); }
      else if (r.kind === "person") { const p = this.person(r.ref); if (p) out.push({ kind: "person", ref: p.key, title: p.name, line: secretive(p.about) ? "" : flat(p.about, 120), at: 0 }); }
      else if (r.kind === "word" || r.kind === "project") { const x = this.db.query("select name, max(at) at from link where kind=? and ref=?").get(r.kind, r.ref) as { name: string | null; at: number }; if (x.name) out.push({ kind: r.kind, ref: r.ref, title: x.name, line: "", at: x.at }); }
      else { const n = notes.get(r.ref); if (n) out.push({ kind: "note", ref: n.path, title: n.title, line: bestLine(n.text, q), at: n.at }); }
    }
    if (weak) for (const h of out) h.weak = true;
    const said = this.from.said(q);
    const sessions = this.from.sessions().map((s) => { const own = new Set(pieces(s.title)); return { s, n: Math.max(said.get(s.id) ?? 0, q.filter((p) => own.has(p)).length), named: q.filter((p) => own.has(p)).length }; })
      .filter((x) => x.n >= Math.ceil(q.length * 0.7)).sort((a, b) => b.named - a.named || b.n - a.n || b.s.last - a.s.last).slice(0, 5);
    for (const { s } of sessions) out.push({ kind: "session", ref: s.id, title: s.title, line: "", at: s.last });
    return out.slice(0, most).map((h) => ({ ...h, origins: this.origins(h.kind, h.ref) }));
  }
}
const WEEK = 7 * 86_400_000, MONTH = 30 * 86_400_000;
/** How dates are given to matters: another value has it done anew. */
const AGREE = "2";
/** How the days of matters are kept: likewise. */
const STEPS = "2";
/** How words are found: likewise. */
const WORDS = "1";
/** The line of a note that says most of what was asked, never one with a password in it. */
function bestLine(text: string, q: readonly string[]): string {
  let best = "", most = 0;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^[#>\-*\s]+/, "").trim();
    if (line === "" || secretive(line)) continue;
    const has = new Set(pieces(line)), n = q.filter((p) => has.has(p)).length;
    if (n > most) { most = n; best = line; }
  }
  return flat(best, 120);
}
