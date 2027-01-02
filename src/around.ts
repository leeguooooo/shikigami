// The map on the page of memory (docs/memory.md): one thing in the middle, around it what belongs to it, and further out what
// that brings to mind. Every line has its reason, and nothing is drawn without one. No AI is asked.
import { meetingAbout, type Kind, type Matters, type Thing, type Why } from "./matters.ts";
import { mapSelection, progressSQL, type Progress } from "./map-selection.ts";

export type NodeKind = "matter" | Kind;
export interface Node { kind: NodeKind; ref: string; name: string; /** How many matters it is in. */ n: number; line?: string; state?: Thing["state"]; waits?: string; at?: number }
/** recent: one of those in mind of late. together: both are in n matters. */
export interface Line { why: Why | "attended" | "assigned" | "recent" | "together"; at: number; n?: number }
export interface Near extends Node { tie: Line; /** 0 to 1. */ close: number }
export interface Far extends Node { /** What it hangs on, by its place in near. */ of: (Line & { i: number })[] }
export interface Around {
  /** Without a ref it is what was in mind of late. */
  centre: Node & { from?: number; /** Words that often come along. */ with?: string[]; /** Other names that are this word now, by the user's choice. */ also?: { ref: string; name: string }[] };
  near: Near[]; far: Far[];
  /** What belongs to it as well and is not drawn, the closest first. */
  rest: Near[]; more: number;
}
const NEAR = 8, FAR = 14, MIND = 5, REST = 60, DAY = 86_400_000;
/** How much a reason says. */
const SAYS: Record<Why, number> = { with: 3, worked: 3, agreed: 3, cited: 3, about: 2, asked: 2, topic: 2, given: 2, named: 1.5, project: 1.5, titled: 1.5, written: 1 };
/** Half as close after a month, and never quite gone. */
const fresh = (at: number, now: number) => Math.max(0.25, 0.5 ** (Math.max(0, now - at) / (30 * DAY)));

interface Tie { matter: string; key: string; why: Why; at: number }
const keyOf = (kind: string, ref: string) => kind + "\n" + ref;

export function around(m: Matters, kind: string, ref: string, now = Date.now()): Around | undefined {
  const things = new Map(m.list().map((t) => [t.id, t])), of = new Map<string, Tie[]>(), names = new Map<string, string>();
  const add = (k: string, t: Tie) => { const l = of.get(k); if (l) l.push(t); else of.set(k, [t]); };
  const people = new Map<string, ReturnType<Matters["person"]>>();
  for (const l of m.everyLink()) {
    if (!things.has(l.matter)) continue;
    // One person with several accounts, and one tie to each matter for the best reason.
    if (l.kind === "person" && !people.has(l.ref)) people.set(l.ref, m.person(l.ref));
    const person = l.kind === "person" ? people.get(l.ref) : undefined;
    const key = keyOf(l.kind, person?.key ?? l.ref), mine = keyOf("matter", l.matter), had = of.get(mine)?.find((t) => t.key === key);
    if (l.name) names.set(key, l.name);
    else if (person?.name && !names.has(key)) names.set(key, person.name);
    if (had) { if (SAYS[l.why] > SAYS[had.why]) had.why = l.why; had.at = Math.max(had.at, l.at); continue; }
    const t: Tie = { matter: l.matter, key, why: l.why, at: l.at };
    add(mine, t); add(key, t);
  }
  const node = (key: string): Node | undefined => {
    const [kind, ref] = key.split("\n") as [NodeKind, string], n = kind === "matter" ? 1 : of.get(key)?.length ?? 0;
    if (kind === "matter") { const t = things.get(ref); return t && { kind, ref, name: t.title, n, line: t.outcome, state: t.state, ...(t.waits ? { waits: t.waits } : {}), at: t.to }; }
    const x = m.named(kind, ref), name = x?.name || names.get(key);
    return name ? { kind, ref, name, n, ...(x?.line ? { line: x.line } : {}), ...(x?.at ? { at: x.at } : {}) } : undefined;
  };
  /** What is in many matters says little of each, and what is in one only leads nowhere. */
  const rare = (key: string) => { const n = of.get(key)?.length ?? 1; return n === 1 ? 0.5 : 1 / (1 + Math.log(n)); };
  const worth = (t: Tie) => SAYS[t.why] * fresh(t.at, now);
  type Found = { key: string; score: number; line: Line };
  const direct = new Map<string, Found[]>();
  const connect = (left: string, right: string, at: number, why: Line["why"]) => {
    for (const [from, to] of [[left, right], [right, left]] as const) {
      const edges = direct.get(from) ?? [];
      if (!edges.some(e => e.key === to)) edges.push({ key: to, score: 2 * fresh(at, now), line: { why, at } });
      direct.set(from, edges);
    }
  };
  for (const link of m.recordingOwners()) {
    const person = keyOf("person", link.person), recording = keyOf("recording", link.recording);
    connect(person, recording, link.at, link.attended ? "attended" : "assigned");
    // A person can have many unrelated chats. Only join an explicitly named
    // matter with that same person close in time. Its chats are one step away.
    for (const tie of of.get(person) ?? []) {
      const t = things.get(tie.matter);
      if (t && meetingAbout(t, link)) connect(recording, keyOf("matter", t.id), link.at, "about");
    }
  }
  /** What a matter has, or in what matters a thing is. */
  const throughMatter = (key: string): Found[] => (of.get(key) ?? []).map((t) => (key.startsWith("matter\n") ? { key: t.key, score: worth(t) * rare(t.key), line: { why: t.why, at: t.at } } : { key: keyOf("matter", t.matter), score: worth(t), line: { why: t.why, at: t.at } }));
  const next = (key: string): Found[] => [...throughMatter(key), ...(direct.get(key) ?? [])];
  const beside = (key: string): Found[] => {
    const n = new Map<string, Found & { line: { n: number } }>();
    for (const a of of.get(key) ?? []) for (const b of of.get(keyOf("matter", a.matter)) ?? []) if (b.key !== key) {
      const x = n.get(b.key) ?? { key: b.key, score: 0, line: { why: "together" as const, at: 0, n: 0 } };
      x.score += Math.min(worth(a), worth(b)) * rare(b.key); x.line.n++; x.line.at = Math.max(x.line.at, a.at, b.at);
      n.set(b.key, x);
    }
    return [...n.values()].filter((x) => x.line.n >= 2);
  };
  /** The closest first, but not all of one kind while there are others. */
  const pick = (list: Found[], most: number, each: (kind: string) => number): Found[] => {
    const seen = new Map<string, number>(), first = list.filter((x) => { const k = x.key.split("\n")[0]!, n = (seen.get(k) ?? 0) + 1; seen.set(k, n); return n <= each(k); }).slice(0, most), got = new Set(first);
    for (const x of list) { if (got.size >= most) break; got.add(x); }
    return list.filter((x) => got.has(x));
  };
  const open = kind === "", mid = open ? "" : keyOf(kind, kind === "person" ? m.person(ref)?.key ?? ref : kind === "session" ? m.named("session", ref)?.ref ?? ref : kind === "word" || kind === "project" ? m.word(ref) : ref);
  const centre: Around["centre"] | undefined = open ? { kind: "matter", ref: "", name: "", n: things.size } : node(mid);
  if (!centre) return undefined;
  let all: Found[];
  if (open) {
    const candidates = [...things.values()].map(t => ({
      id: t.id, state: t.state, from: t.from, to: t.to,
      signals: (of.get(keyOf("matter", t.id)) ?? []).flatMap(({ key, at }) =>
        /^(person|word|project)\n/.test(key) && names.has(key) ? [{ key, at, person: key.startsWith("person\n") }] : []),
    }));
    const on = mapSelection(candidates, m.db.query(progressSQL).all() as Progress[], MIND, now);
    all = on.map((t) => ({ key: keyOf("matter", t.id), score: fresh(t.to, now), line: { why: "recent", at: t.to } }));
  } else {
    // Around somebody stands what they and the user went through: what still runs first, and no words, which are everywhere. Those are further out.
    const who = kind === "person", runs = (x: Found) => { const t = x.key.startsWith("matter\n") ? things.get(x.key.slice(7)) : undefined; return !!t && t.state !== "done" && !m.quiet(t, now); };
    all = [...next(mid), ...(kind === "matter" ? [] : beside(mid).filter((x) => !who || !/^(?:word|project)\n/.test(x.key)))].map((x) => (who && runs(x) ? { ...x, score: x.score * 2 } : x)).sort((a, b) => b.score - a.score);
  }
  all = all.filter((x) => node(x.key));
  const chosen = open ? all.slice(0, MIND) : pick(all, NEAR, (k) => (kind === "matter" ? 3 : k === "matter" ? 5 : 2)), top = Math.max(...chosen.map((x) => x.score), 1e-9), inside = new Set([mid, ...chosen.map((x) => x.key)]);
  const near = (x: Found): Near => ({ ...node(x.key)!, tie: x.line, close: Math.round((x.score / top) * 100) / 100 });
  const far = new Map<string, Found & { of: Far["of"] }>();
  for (const [i, x] of chosen.entries()) for (const y of next(x.key)) {
    if (inside.has(y.key)) continue;
    const had = far.get(y.key) ?? { ...y, score: 0, of: [] };
    had.score += (x.score / top) * y.score; had.of.push({ i, ...y.line });
    far.set(y.key, had);
  }
  const outer = [...far.values()].filter((x) => node(x.key)).sort((a, b) => b.score - a.score), share = Math.ceil(FAR / Math.max(1, chosen.length)) + 1, taken = new Map<number, number>(), kept = new Set<Found>();
  // Each of the first ring gets its share before any gets more.
  for (const fair of [true, false]) for (const x of outer) { const i = x.of[0]!.i, n = taken.get(i) ?? 0; if (kept.size >= FAR || kept.has(x) || (fair && n >= share)) continue; taken.set(i, n + 1); kept.add(x); }
  const rest = all.filter((x) => !inside.has(x.key));
  if (!open && kind !== "matter") {
    const at = (of.get(mid) ?? []).map((t) => t.at);
    if (at.length > 0) { centre.from = Math.min(...at); centre.at = Math.max(...at); }
    if (kind === "word" || kind === "project") { centre.with = beside(mid).filter((x) => x.key.startsWith("word\n")).sort((a, b) => b.line.n! - a.line.n!).slice(0, 2).flatMap((x) => node(x.key)?.name ?? []); const also = m.also(centre.ref); if (also.length > 0) centre.also = also; }
  }
  return { centre, near: chosen.map(near), far: outer.filter((x) => kept.has(x)).map((x) => ({ ...node(x.key)!, of: x.of.slice(0, 3) })), rest: rest.slice(0, REST).map(near), more: rest.length };
}
