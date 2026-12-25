// What a session was already told in its present context, so that rules go out once and a wake stays short.
// They are gone once the context was compacted. A Claude session's transcript says when that was; for any other
// session it cannot be told, so there they go out again after some wakes and some hours.
import type { WakeState } from "./wake.ts";

export interface Told { /** When the first of it was told. */ at: number; size: number | null; wakes: number; said: string[] }
/** A session's context: its size, when it was last compacted (0: not in what was read), and from when on that is known. */
export interface Context { size: number | null; compacted: number; from: number }

const WAKES = 30, HOURS_MS = 12 * 3_600_000, KEEP = 50;

/** What of it is still in the context. */
export function remembered(t: Told | undefined, c: Context | null, now: number): readonly string[] {
  if (t === undefined) return [];
  if (c !== null) {
    if (c.compacted >= t.at) return [];
    // Not by its size: what was told right after a compaction still has the size from before it.
    if (c.from <= t.at) return t.said;
    if (c.size !== null && t.size !== null && c.size < t.size * 0.7) return [];
  }
  return t.wakes < WAKES && now - t.at < HOURS_MS ? t.said : [];
}

/** After a wake that surely arrived. */
export function noteTold(state: WakeState, owner: string, said: readonly string[], c: Context | null, now: number): void {
  const old = state.told?.[owner], still = remembered(old, c, now), size = c?.size ?? null;
  const next: Told = still.length > 0 ? { at: old!.at, size: size ?? old!.size, wakes: old!.wakes + 1, said: [...new Set([...still, ...said])] } : { at: now, size, wakes: 0, said: [...said] };
  const { [owner]: _, ...others } = state.told ?? {};
  state.told = Object.fromEntries([...Object.entries(others), [owner, next] as const].slice(-KEEP));
}
