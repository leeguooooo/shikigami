// A second AI for the replies of on-call, for as long as the allowance of the first is used up. What others wrote then goes
// to the maker of that one too, so there is none until the user names it, and a chat can be kept out of it. Only replies:
// what is learned, sorted and summed up waits for the first AI, as it always did.
import { readFileSync, renameSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { AIS, choiceOf, placeOf, type Ai, type AiId } from "./ai.ts";
import type { RunTrouble } from "./run-trouble.ts";

type Env = NodeJS.ProcessEnv;
/** The first is asked again after so long. Whether its allowance is back shows only then. */
export const REST_MS = 30 * 60_000;
/** out: whose allowance is used up or who cannot answer, until when. since: the spare one writes since then. */
interface Now { out?: Partial<Record<AiId, number>>; since?: number }
const file = (env: Env, name: string) => join(placeOf(env), name);
const read = <T>(path: string): T | undefined => { try { const x = JSON.parse(readFileSync(path, "utf8")) as T | null; return x !== null && typeof x === "object" ? x : undefined; } catch { return undefined; } };
function put(env: Env, name: string, value: object): void {
  mkdirSync(placeOf(env), { recursive: true, mode: 0o700 });
  const part = file(env, name) + "." + process.pid + ".part";
  writeFileSync(part, JSON.stringify(value), { mode: 0o600 });
  renameSync(part, file(env, name));
}
const nowOf = (env: Env): Now => read<Now>(file(env, "ai-out.json")) ?? {};

/** The one the user named, unless it is the first by now. */
export function spareOf(env: Env): Ai | undefined {
  const s = read<Ai>(file(env, "ai-spare.json"));
  return s && AIS.includes(s.id) && s.id !== choiceOf(env)?.id ? { id: s.id, ...(typeof s.model === "string" ? { model: s.model } : {}) } : undefined;
}
export function setSpare(env: Env, to: Ai | undefined): void {
  if (to) put(env, "ai-spare.json", { id: to.id, ...(to.model ? { model: to.model } : {}) });
  else rmSync(file(env, "ai-spare.json"), { force: true });
  rmSync(file(env, "ai-out.json"), { force: true }); // both are asked anew
}
/** The spare one, if it gets the next reply. */
export function stepsIn(env: Env, at = Date.now()): Ai | undefined {
  const first = choiceOf(env)?.id, spare = spareOf(env), out = nowOf(env).out ?? {};
  return first && spare && at < (out[first] ?? 0) && at >= (out[spare.id] ?? 0) ? spare : undefined;
}
/** A reply could not be written. True: the spare one can take it at once. */
export function gaveOut(env: Env, id: string | undefined, why: RunTrouble | undefined, at = Date.now()): boolean {
  const first = choiceOf(env)?.id, spare = spareOf(env);
  if (!first || !spare || (id !== first && id !== spare.id)) return false;
  // Only for want of allowance does the first one hand over; the spare one is left alone whatever it lacks.
  if (id === first && why !== "quota") return false;
  const now = nowOf(env);
  put(env, "ai-out.json", { ...now, out: { ...now.out, [id]: at + REST_MS } } satisfies Now);
  return stepsIn(env, at) !== undefined;
}
/** A reply was written, by this one. Says when that is a change the user should hear of. */
export function wrote(env: Env, id: string | undefined, at = Date.now()): "spare" | "first" | undefined {
  const now = nowOf(env);
  if (id !== undefined && id === spareOf(env)?.id) { if (now.since !== undefined) return undefined; put(env, "ai-out.json", { ...now, since: at } satisfies Now); return "spare"; }
  if (id === undefined || id !== choiceOf(env)?.id || now.since === undefined) return undefined;
  put(env, "ai-out.json", {});
  return "first";
}
/** Since when the spare one writes. */
export const spareSince = (env: Env): number | undefined => (spareOf(env) ? nowOf(env).since : undefined);
