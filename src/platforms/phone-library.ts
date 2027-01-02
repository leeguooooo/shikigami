import { dayOf } from "../dates.ts";
// Build a separate graph from daily summaries. Desktop search, origins and
// neighbours can include transcripts, notes and recordings even for a safe title.
import { clean, flat, hash } from "../daily.ts";
import { mapSelection, progressSQL, type Progress, type Signal } from "../map-selection.ts";
import type { Matters } from "../matters.ts";
import { asked } from "../pieces.ts";
import { secretive } from "../secretive.ts";

export type LibraryPerson = { id: string; name: string; sides: readonly { key: string }[] };
export interface LibraryRequest {
  by: "list" | "detail" | "map" | "look" | "answer";
  key: string; kind: string; query: string; from: number;
}

export function libraryRequest(m: Record<string, unknown>): LibraryRequest | undefined {
  const { by, key = "", kind = "", query = "", from = 0 } = m;
  if (by !== "list" && by !== "detail" && by !== "map" && by !== "look" && by !== "answer") return;
  if (typeof key !== "string" || key.length > 200 || key.trim() !== key ||
      typeof kind !== "string" || typeof query !== "string" || query.length > 100 ||
      typeof from !== "number" || !Number.isSafeInteger(from) || from < 0) return;
  if (by !== "list" && from || by !== "map" && kind && (by !== "list" || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(kind)) || by === "detail" && !key ||
      (by === "look" || by === "answer") && (key || !query.trim()) ||
      (by === "map" || by === "detail") && query) return;
  if (by === "map" && (key ? !["matter", "person", "word", "project"].includes(kind) : kind !== "")) return;
  if (query && !plain(query)) return;
  return { by, key, kind, query: query.trim(), from };
}

const iso = (ms: number) => new Date(ms).toISOString();
const plain = (s: string) => s.normalize("NFKC").replace(/[\p{Cc}\p{Cf}]/gu, "").toLowerCase().trim();
const opaque = (kind: string, ref: string) => hash("phone-library\n" + kind + "\n" + ref);
const origins = (at: string) => [{ kind: "report", at, made: "ai" }];
type Node = {
  kind: "matter" | "person" | "word" | "project"; ref: string; name: string; at: string;
  line: string; state: string; edges: Map<Node, string>;
};

const HOME_SIZE = 10;
function mapOf(centre: Node | undefined, matters: Node[]) {
  const mote = (n: Node) => ({
    kind: n.kind, ref: n.ref, id: n.ref, name: n.name, line: n.line, state: n.state,
    n: n.kind === "matter" ? 1 : n.edges.size, at: n.at, origins: origins(n.at),
  });
  const bond = (why: string, at: string, i = 0) => ({ why, at, i, n: 1 });
  const neighbours = centre ? [...centre.edges.keys()] : matters;
  const closest = neighbours.slice(0, HOME_SIZE);
  const tied = (n: Node) => ({ ...mote(n), tie: bond(centre?.edges.get(n) ?? "recent", n.at), close: 1 });
  const outer = new Map<Node, ReturnType<typeof bond>[]>();
  closest.forEach((n, i) => {
    for (const [other, why] of n.edges) {
      if (other === centre || closest.includes(other)) continue;
      const of = outer.get(other) ?? [];
      of.push(bond(why, n.kind === "matter" ? n.at : other.at, i));
      outer.set(other, of);
    }
  });
  const far = [...outer].sort((a, b) => b[1].length - a[1].length).slice(0, 16)
    .map(([n, of]) => ({ ...mote(n), of, close: 0.5 }));
  return {
    centre: centre ? mote(centre) : { kind: "home", ref: "", id: "", name: "", n: matters.length },
    near: closest.map(tied), far, rest: neighbours.slice(HOME_SIZE, 40).map(tied), more: neighbours.length - closest.length,
  };
}

// Some cards have only an account key. Use the same opaque reference in
// the graph and the card resolver, including before accounts are merged.
export const libraryPersonRef = (id: string) => "card-" + opaque("person", id);

type Source = Pick<Matters, "ranked" | "everyLink" | "steps" | "get"> & Partial<Pick<Matters, "list" | "db">>;
type Suggestion = { id: string; a: string; b: string };
const stepRef = (root: string, step: string) => opaque("step", JSON.stringify([root, step]));

function projection(source: Source, keys: Iterable<string>, suggestion?: Suggestion, opening = false) {
  const links = source.everyLink();
  const identifiers = new Set([...keys, ...links.filter(l => l.kind === "person").map(l => l.ref)].map(plain));
  function summary(value: string, limit: number): string {
    const s = plain(value);
    if (!s || secretive(value) || secretive(s) || !clean(value, value.length + 1)) return "";
    if (/[@/\\“”「」『』«»"\x60]|(?:\d[ .()-]*){7}|wxid[_ -]|(?:o[ucnm]|omt|cli)_|\b(?:ou|oc|om|omt|cli)[ -]|unionid|openid|(?:wechat|lark|discord|telegram|wecom|slack|whatsapp):|\b[a-z0-9_-]{32,}\b/i.test(s)) return "";
    if (identifiers.has(s) || s.split(/[^a-z0-9_.:-]+/).some(w => w && identifiers.has(w))) return "";
    return Array.from(value.trim()).slice(0, limit).join("");
  }

  const matters = new Map<string, Node>();
  const nodes = new Map<string, Node>();
  const input = opening && source.list ? source.list() : source.ranked();
  const rows = input.flatMap(t => {
    const title = summary(t.title, 160);
    if (!title) return [];
    const id = opaque("matter", t.id), outcome = summary(t.outcome, 400), to = iso(t.to);
    const n: Node = { kind: "matter", ref: id, name: title, line: outcome, state: t.state, at: to, edges: new Map() };
    nodes.set(id, n);
    matters.set(t.id, n);
    return [{ raw: t.id, n, row: { id, title, outcome, state: t.state, quiet: "quiet" in t && t.quiet === true, circle: t.circle,
      waits: t.waits === "me" ? "me" : "", from: iso(t.from), to, origins: origins(to) } }];
  });
  const side = (raw: string) => {
    const n = matters.get(raw);
    return n && { id: n.ref, title: n.name, outcome: n.line, to: n.at };
  };
  const a = suggestion && side(suggestion.a), b = suggestion && side(suggestion.b);
  const pair = a && b && a.id !== b.id && suggestion
    ? { id: opaque("pair", JSON.stringify([suggestion.id, a.id, b.id])), a, b } : undefined;
  return { summary, links, rows, matters, nodes, pair };
}

// Internal only. Compare the complete target, including steps hidden from the phone.
export function libraryTarget(source: Source, keys: Iterable<string>, verb: string, id: string, text: string, suggestion?: Suggestion) {
  const { summary, rows, pair } = projection(source, keys, suggestion);
  const snapshot = (raw: string) => [source.get(raw), source.steps(raw)];
  if (verb === "mm-same" || verb === "mm-two") {
    if (!pair || !suggestion || pair.id !== id || text) return;
    return { name: pair.a.title + " · " + pair.b.title, raw: suggestion.id, value: "",
      version: hash(JSON.stringify([snapshot(suggestion.a), snapshot(suggestion.b)])) };
  }
  const item = rows.find(r => r.row.id === id);
  if (!item) return;
  const { raw, row } = item;
  const version = hash(JSON.stringify(snapshot(raw)));
  if (verb === "mm-forget" && !text) return { name: row.title, raw, value: "", version };
  if (verb === "mm-name") {
    const value = flat(text, 60);
    if (!value || value !== text.trim() || summary(value, 60) !== value) return;
    return { name: row.title, raw, value, version };
  }
  if (verb === "mm-split") {
    const step = source.steps(raw).find(s => s.id !== raw && stepRef(raw, s.id) === text);
    const line = step && summary(step.text, 400);
    if (step && line) return { name: row.title + " · " + line, raw, value: step.id, version };
  }
}

export function phoneLibrary(source: Source, people: readonly LibraryPerson[], request: LibraryRequest, suggestion?: Suggestion) {
  const { by, key, kind, query, from } = request;
  const accounts = new Map<string, LibraryPerson>();
  for (const p of people) for (const side of p.sides) accounts.set(side.key, p);
  // A single account may itself be the fallback card ID. Never export it.
  const merged = (p: LibraryPerson) => !accounts.has(p.id) && /^[a-z0-9_-]{1,200}$/i.test(p.id);
  const personRef = (p: LibraryPerson) => merged(p) ? p.id : libraryPersonRef(p.id);
  const card = key && (by === "list" || kind === "person") ? people.find(p => p.id === key || personRef(p) === key) : undefined;
  if (by === "list" && key && !card) return;
  const home = by === "list" && !key && !kind && !query && !from;
  const opening = by === "map" && !key;
  const signals = new Map<Node, Signal[]>();
  const { summary, links, rows, matters, nodes, pair } = projection(source, accounts.keys(), home ? suggestion : undefined, opening);
  for (const l of links) {
    const m = matters.get(l.matter);
    if (!m || (l.kind !== "person" && l.kind !== "word" && l.kind !== "project")) continue;
    const p = l.kind === "person" ? accounts.get(l.ref) : undefined;
    if (l.kind === "person" && !p) continue;
    const name = summary(p?.name ?? l.name, 80);
    if (!name) continue;
    const ref = p ? personRef(p) : opaque(l.kind, l.ref);
    const n: Node = nodes.get(ref) ?? { kind: l.kind, ref, name, line: "", state: "", at: iso(l.at), edges: new Map() };
    nodes.set(ref, n);
    const why = p ? (l.why === "named" ? "named" : "with") : l.kind === "project" ? "project" : "topic";
    if (opening && !m.edges.has(n)) {
      // Only projected edges, after filtering and merging accounts.
      const group = signals.get(m) ?? [];
      group.push({ key: ref, at: l.at, person: !!p });
      signals.set(m, group);
    }
    n.edges.set(m, why);
    m.edges.set(n, why);
  }
  const selected = nodes.get(card ? personRef(card) : key);
  if (by === "map") {
    if (key && selected?.kind !== kind) return;
    if (selected) return mapOf(selected, [...matters.values()]);
    const candidates = rows.map(({ raw, n, row }) => ({
      id: raw, n, state: n.state, from: Date.parse(row.from), to: Date.parse(row.to), signals: signals.get(n) ?? [],
    }));
    const progress = source.db?.query(progressSQL).all() as Progress[] | undefined;
    return mapOf(undefined, mapSelection(candidates, progress ?? [], HOME_SIZE, Date.now()).map(t => t.n));
  }
  const brief = ({ n, row }: typeof rows[number]) => ({ ...row, people: [...n.edges.keys()]
    .filter(x => x.kind === "person").map(x => ({ id: x.ref, name: x.name })) });
  const timeline = (raw: string) => source.steps(raw).flatMap(step => {
    const text = summary(step.text, 400);
    return text ? [{ at: iso(step.at), text, ...(step.id !== raw ? { id: stepRef(raw, step.id), apart: true } : {}) }] : [];
  });
  if (by === "detail") {
    const item = rows.find(r => r.n === selected);
    if (!item) return;
    const ties = [...item.n.edges].map(([x, why]) => ({ kind: x.kind, id: x.ref, ref: x.ref, name: x.name, at: item.n.at, why }));
    return { ...brief(item), steps: timeline(item.raw), links: ties.filter(x => x.kind === "person"), words: ties.filter(x => x.kind !== "person") };
  }
  const q = plain(query);
  if (!q && (by === "look" || by === "answer")) return by === "look" ? { hits: [] } : { text: "", from: [] };
  const searchable = (n: Node) => [n.name, n.line, ...[...n.edges.keys()].map(x => x.name)].map(plain);
  if (by === "list") {
    // Months come from visible rows for this person and query only. Never
    // expose that a filtered-out private item exists in a particular month.
    const months = new Set<string>();
    const found = rows.filter(({ n, row }) => {
      if ((key && (!selected || !n.edges.has(selected))) || (q && !searchable(n).some(s => s.includes(q)))) return false;
      const month = dayOf(Date.parse(row.to)).slice(0,7);
      months.add(month);
      return !kind || month === kind;
    });
    return { ...(pair ? { pair } : {}), months:[...months].sort().reverse(), matters: found.slice(from, from + 30).map(brief), total: found.length };
  }
  // Extractive answers only. Each line is a displayed outcome or a dated
  // progress summary, with the matter that opens it. Never call desktop AI.
  const terms = asked(q.replace(/进展如何|进度如何|怎么样了|最新进展|什么进展|有进展吗|\b(?:status|update|progress|latest)\b/giu, " "));
  const score = (fields: string[]) => fields.some(s => s.includes(q)) ? terms.length + 1 :
    terms.filter(t => fields.some(s => s.includes(t))).length;
  const matches = rows.flatMap(({ n, raw }) => {
    const fields = searchable(n);
    let rank = score(fields), line = n.line, at = n.at;
    if (rank <= terms.length || !line) {
      for (const step of timeline(raw).reverse()) {
        const value = score([fields[0]!, plain(step.text), ...fields.slice(2)]);
        if (value > rank || (!line && value > 0)) { rank = value; line = step.text; at = step.at; }
      }
    }
    return rank ? [{ n, rank, line, at }] : [];
  });
  if (by === "look") for (const n of nodes.values()) {
    if (n.kind === "matter") continue;
    const rank = score([plain(n.name)]);
    if (rank) matches.push({ n, rank, line: "", at: n.at });
  }
  const hits = matches.sort((a, b) => b.rank - a.rank).map(({ n, rank, line, at}) => ({
    kind: n.kind, ref: n.ref, title: n.name, line, at, origins: origins(at), weak: rank === 1 && terms.length > 1,
  }));
  if (by === "look") return { hits: hits.slice(0, 40) };
  const sources = hits.filter(h => !h.weak && h.line).slice(0, 3);
  return { text: sources.map(h => h.title + " · " + h.line).join("\n"), from: sources };
}
