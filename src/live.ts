// Which sessions run: what `ocs who --json` prints, shared by the programs that ask all day (the poller, on-call, the
// Mac app). Asking costs a second or more of CPU, and the answer rarely changes.
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { roots } from "./sessions/history.ts";
import { ocsHome } from "./store.ts";

/** Asked again after this long whatever the signs say: sessions on other computers leave none here. */
export const WHO_MS = 2 * 60_000;
/** An address that is missing, and whose kind leaves no sure sign on this Mac, is asked for this often. */
const MISSING_MS = 20_000;
export const ADDRESS_KEYS = ["id", "name", "workspaceAlias", "address", "target", "threadId"] as const;

type Entry = Record<string, unknown>;
type Shared = { at: number; signs: string; data: { entries: Entry[] } };
const path = (env: NodeJS.ProcessEnv) => join(ocsHome(env), "lark", "who.json");
const alive = (pid: unknown): boolean => { try { process.kill(pid as number, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; } };
const list = (dir: string): string[] => { try { return readdirSync(dir).sort(); } catch { return []; } };

/** What changes when a session starts, ends, gets another conversation or another name. Reads a few small files, starts nothing. */
function look(env: NodeJS.ProcessEnv, now: number): { signs: string; status: Map<number, unknown> } {
  const r = roots(env), home = ocsHome(env), status = new Map<number, unknown>(), signs: unknown[] = [];
  for (const f of list(join(r.claude, "sessions"))) {
    if (!/^\d+\.json$/.test(f)) continue;
    try {
      const s = JSON.parse(readFileSync(join(r.claude, "sessions", f), "utf8")) as Entry;
      if (s.pid !== parseInt(f) || !alive(s.pid)) continue;
      signs.push([s.pid, s.procStart, s.sessionId, s.name, s.cwd]);
      status.set(s.pid as number, s.status);
    } catch { signs.push(f); /* being written: other signs in a moment */ }
  }
  const d = new Date(now), pad = (n: number) => String(n).padStart(2, "0");
  // A new Codex conversation is a new file in the folder of the day.
  signs.push(list(join(r.codex, "sessions", String(d.getFullYear()), pad(d.getMonth() + 1), pad(d.getDate()))));
  for (const dir of ["pi-sessions", "opencode-sessions", "agy-windows", "agy", "cursor"]) signs.push(list(join(home, dir)));
  signs.push(list(join(home, "names")).map((f) => { try { return [f, statSync(join(home, "names", f)).mtimeMs]; } catch { return f; } }));
  return { signs: JSON.stringify(signs), status };
}

/** Since when the Claude session behind an address (claude-<8 hex>) has rested, its last turn over. Null while it works or
 * waits for the user, and when this Mac cannot tell. */
export function restedSince(owner: string, env: NodeJS.ProcessEnv): number | null {
  const id = /^claude-([0-9a-f]{8})$/i.exec(owner)?.[1]?.toLowerCase(), dir = join(roots(env).claude, "sessions");
  if (id === undefined) return null;
  const found = list(dir).flatMap((f) => {
    if (!/^\d+\.json$/.test(f)) return [];
    try { const s = JSON.parse(readFileSync(join(dir, f), "utf8")) as Entry; return s.pid === parseInt(f) && alive(s.pid) && String(s.sessionId).toLowerCase().startsWith(id + "-") ? [s] : []; } catch { return []; }
  });
  const s = found.length === 1 ? found[0]! : undefined;
  return s?.status === "idle" && typeof s.statusUpdatedAt === "number" ? s.statusUpdatedAt : null;
}

function read(env: NodeJS.ProcessEnv): Shared | null {
  try {
    const s = JSON.parse(readFileSync(path(env), "utf8")) as Shared;
    return typeof s.at === "number" && typeof s.signs === "string" && Array.isArray(s.data?.entries) ? s : null;
  } catch { return null; }
}

/** Whole or not at all, and without a lock: two that ask at once both write the truth. */
function keep(env: NodeJS.ProcessEnv, shared: Shared): void {
  const tmp = path(env) + "." + process.pid + "." + Math.random().toString(36).slice(2);
  try {
    mkdirSync(join(ocsHome(env), "lark"), { recursive: true, mode: 0o700 });
    writeFileSync(tmp, JSON.stringify(shared), { mode: 0o600 });
    renameSync(tmp, path(env));
  } catch { try { unlinkSync(tmp); } catch { /* never written */ } }
}

/** `ask` runs `ocs who --json`; null when it failed. `shared`: an earlier answer will do while nothing has changed, and
 * these addresses matter. `sure`: one that is missing without a sure sign is asked for now, as its chats go to somebody else. Without it ocs is asked: before anything that depends on it, such as opening a session again. */
export async function who(env: NodeJS.ProcessEnv, ask: () => Promise<string | null>, shared?: { need: readonly string[]; sure?: boolean }, now = Date.now()): Promise<{ entries: Entry[] } | null> {
  const { signs, status } = look(env, now), old = shared && read(env), age = old ? now - old.at : Infinity;
  if (old && age >= 0 && age < WHO_MS && old.signs === signs && old.data.entries.every((e) => [e.pid, e.livePid].every((p) => typeof p !== "number" || p <= 0 || alive(p)))) {
    const known = new Set(old.data.entries.flatMap((e) => ADDRESS_KEYS.flatMap((k) => (typeof e[k] === "string" ? [(e[k] as string).toLowerCase()] : []))));
    // A Claude session by its id is in the signs. Of the others a new one may have been missed.
    if ((!shared!.sure && age < MISSING_MS) || shared!.need.every((a) => known.has(a.toLowerCase()) || /^claude-[0-9a-f]{8}$/i.test(a)))
      return { entries: old.data.entries.map((e) => (e.kind === "claude" && status.has(e.pid as number) ? { ...e, status: status.get(e.pid as number) } : e)) };
  }
  const out = await ask();
  if (out === null) return null;
  try {
    const data = JSON.parse(out) as { entries?: Entry[] };
    if (!Array.isArray(data.entries)) return null;
    keep(env, { at: now, signs, data: { entries: data.entries } });
    return { entries: data.entries };
  } catch { return null; }
}
