// A split report can have several steps on the same day (day#id). Only
// count distinct report dates. No step content or per-matter reads.
export const progressSQL = `select matter, count(distinct substr(day,1,10)) as days
  from step group by matter having days > 1`;
export type Progress = { matter: string; days: number };
export type Signal = { key: string; person: boolean; at: number };
type Candidate = { id: string; from: number; to: number; state: string; signals: Signal[] };
const DAY = 86_400_000;

// Reorder only the home view. A representative is always an existing
// matter. Its evidence stays internal and never becomes a synthetic edge.
export function mapSelection<T extends Candidate>(items: T[], progress: Progress[], limit: number, now: number): T[] {
  const days = new Map(progress.map(p => [p.matter, p.days]));
  const history = new Map<string, { dates: Set<number>; first: number; last: number }>();
  for (const t of items) for (const { key, at } of t.signals) {
    const h = history.get(key) ?? { dates: new Set<number>(), first: at, last: at };
    h.dates.add(Math.floor(at / DAY));
    h.first = Math.min(h.first, at);
    h.last = Math.max(h.last, at);
    history.set(key, h);
  }
  // Prefer current work, then recent outcomes. Old unfinished work gets
  // its own opportunity below, even when it has fallen quiet.
  const tier = (t: T) => t.state === "done" ? 1 : now - t.to < 7 * DAY ? 0 : 2;
  const ordered = [...items].sort((a, b) => tier(a) - tier(b) || b.to - a.to || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const picked = new Set<T>(), covered = new Set<string>();
  const take = (score: (t: T) => number, filling = false) => {
    if (picked.size >= limit) return;
    let best: T | undefined, high = 0;
    for (const t of ordered) {
      if (picked.has(t)) continue;
      const value = score(t);
      if (!value) continue;
      let repeats = 0;
      for (const s of t.signals) if (covered.has(s.key)) repeats++;
      const adjusted = filling ? value + 1 / (1 + repeats) : value / (1 + repeats);
      if (adjusted > high) { high = adjusted; best = t; }
    }
    if (best) {
      picked.add(best);
      for (const s of best.signals) covered.add(s.key);
    }
  };
  const recurring = (person: boolean) => (t: T) => {
    let best = 0;
    for (const s of t.signals) {
      if (s.person !== person || covered.has(s.key)) continue;
      const h = history.get(s.key)!;
      const span = (h.last - h.first) / DAY;
      if (span >= 1) best = Math.max(best, Math.log2(h.dates.size) + Math.log2(1 + span / 7));
    }
    return best;
  };
  take(() => 1);
  take(t => days.get(t.id) ?? 0);
  take(t => {
    const age = (now - t.from) / DAY;
    if (t.state === "done" || (age < 7 && t.state !== "waits")) return 0;
    return (t.state === "waits" ? 2 : 1) * (1 + Math.log2(1 + Math.max(0, age)));
  });
  take(recurring(false));
  take(recurring(true));
  // Extra phone slots and missing categories favour different neighbours.
  // The number of scans is bounded by the first ring (5 or 10).
  while (picked.size < Math.min(limit, items.length)) {
    const before = picked.size;
    take(t => 3 - tier(t), true);
    if (picked.size === before) break;
  }
  return [...picked, ...ordered.filter(t => !picked.has(t))];
}
