// Which models the user can choose in each AI, from what the program itself lists for this account. No model is asked anything
// for it. The idea to take the list from the program, not from one kept here, is from magpie (MIT, github.com/yetone/magpie);
// none of its code is used.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { agyEnv, agyHome, AIS, codexHome, codexSettings, envFor, homeOf, LIGHT, opencodeSettings, placeOf, programOf, SERVED, type AiId } from "./ai.ts";
import { ownEnv, ownHome } from "./confined.ts";
import { bare, CLAUDE } from "./confined-others.ts";

type Env = NodeJS.ProcessEnv;
/** How it compares with the others of its maker: the strongest, strong, in between, quick and sparing. */
export type Kind = "top" | "strong" | "even" | "quick";
export interface Offer { id: string; name: string; kind?: Kind }
/** own: the model set in the program itself, as far as its settings say. */
export interface Offered { list: Offer[]; own?: string }
export type Models = Partial<Record<AiId, Offered>>;
/** The hidden command that prints them. */
export const MODELS_COMMAND = "_models";

/** By the names that the makers give their sizes. Undefined: nothing is said about it. */
export function kindOfModel(name: string): Kind | undefined {
  const s = name.toLowerCase();
  if (/haiku|luna|terra|helium|(?<![a-z])(?:mini|nano|lite|small|tiny)(?![a-z])/.test(s)) return "quick";
  if (/fable|astra/.test(s)) return "top";
  if (/opus|(?<![a-z])pro(?![a-z])/.test(s)) return "strong";
  return /sonnet|flash|(?<![a-z])sol(?![a-z])/.test(s) ? "even" : undefined;
}
/** It goes into the arguments of a program. */
export const modelId = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9][\w.:/@#[\]+~-]{0,199}$/.test(x);
const offer = (id: unknown, name?: unknown): Offer[] => {
  if (!modelId(id)) return [];
  const said = typeof name === "string" && name.trim() !== "" ? name.trim().slice(0, 100) : id, kind = kindOfModel(said) ?? kindOfModel(id);
  return [{ id, name: said, ...(kind ? { kind } : {}) }];
};
const once = (list: Offer[]): Offer[] => list.filter((x, i) => list.findIndex((y) => y.id === x.id) === i).slice(0, 300);
const json = (text: string): any => { try { return JSON.parse(text); } catch { return undefined; } };
/** They answer no questions. */
const OTHER = /embed|whisper|(?<![a-z])(?:tts|image|video|live|audio|rerank|moderation)(?![a-z])|deep-research/i;

/** What `codex debug models` prints. Without those it hides and those it calls legacy or of a former generation. */
export function codexOffers(out: string): Offer[] {
  const all = json(out)?.models;
  return once((Array.isArray(all) ? all : []).filter((m: any) => m?.visibility === "list" && !/previous generation|legacy/i.test(String(m.description ?? ""))).sort((a: any, b: any) => (a.priority ?? 99) - (b.priority ?? 99)).flatMap((m: any) => offer(m.slug, m.display_name)));
}
/** What Claude Code answers when a program connects to it. usual: what it takes when nothing is set. */
export function claudeOffers(out: string): { list: Offer[]; usual?: string; named: (model: string) => string } {
  const all = out.split("\n").map(json).find((x) => Array.isArray(x?.response?.response?.models))?.response.response.models as any[] | undefined ?? [];
  const name = (model: unknown) => all.find((m) => m?.value !== "default" && (m?.value === model || m?.resolvedModel === model))?.displayName;
  const usual = name(all.find((m) => m?.value === "default")?.resolvedModel);
  return { list: once(all.filter((m) => m?.value !== "default" && m?.overflow !== true).flatMap((m) => offer(m?.value, m?.displayName))), ...(typeof usual === "string" ? { usual } : {}), named: (model) => String(name(model) ?? model) };
}
/** A line of `agy models`: an id, a name, or both. */
export function agyOffers(out: string): Offer[] {
  return once(out.split("\n").flatMap((l) => {
    const line = l.replace(/^[\s*•>-]+/, "").trim(), both = /^([a-z0-9][\w.:-]*-[\w.:-]*)(?:\s{2,}|\t|\s+-\s+)(\S.*)$/.exec(line);
    if (both) return offer(both[1], both[2]);
    if (/^[a-z0-9][\w.:-]*-[\w.:-]*$/.test(line)) return offer(line);
    return /^(?:Gemini|Claude|GPT)[ -][\w. -]+(?:\([\w ]+\))?$/.test(line) ? offer(line.toLowerCase().replace(/[()]/g, "").trim().replace(/\s+/g, "-"), line) : [];
  }));
}
/** The table of `pi --list-models`: the provider, the model, and what it can do. */
export const piOffers = (out: string): Offer[] => once(out.split("\n").slice(1).flatMap((l) => { const [provider, model, context] = l.trim().split(/\s+/); return context && !OTHER.test(model!) ? offer(provider + "/" + model) : []; }));
export const opencodeOffers = (out: string): Offer[] => once(out.split("\n").map((l) => l.trim()).filter((l) => /^[\w.-]+\/\S+$/.test(l) && !OTHER.test(l)).flatMap((l) => offer(l)));

/** What a program prints, or nothing. It gets no longer than this. */
function says(bin: string, args: string[], env: Env, cwd: string, input?: string, until?: RegExp): Promise<string> {
  return new Promise((done) => {
    let out = "", over = false;
    const p = spawn(bin, args, { env, cwd, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "ignore"], windowsHide: true });
    const end = (text: string) => { if (over) return; over = true; clearTimeout(late); p.kill("SIGKILL"); done(text); }, late = setTimeout(() => end(""), 20_000);
    p.on("error", () => end(""));
    p.stdout!.setEncoding("utf8").on("data", (x: string) => { if ((out += x).length > 16 << 20) end(""); else if (until?.test(out)) end(out); });
    p.on("close", (code) => end(code === 0 ? out : ""));
    if (input !== undefined) { p.stdin!.on("error", () => {}); p.stdin!.end(input); }
  });
}
const text = (file: string): string => { try { return readFileSync(file, "utf8"); } catch { return ""; } };
const word = (x: unknown): string | undefined => (typeof x === "string" && x !== "" ? x.slice(0, 200) : undefined);

async function ask(id: AiId, bin: string, env: Env): Promise<Offered> {
  const e = envFor(id, env), home = homeOf(e), here = placeOf(env);
  mkdirSync(here, { recursive: true, mode: 0o700 });
  if (id === "codex") {
    let c: Record<string, any> = {};
    try { c = codexSettings(text(join(codexHome(e), "config.toml"))); } catch { /* Codex says so itself */ }
    // With a provider of their own the list would be that of another one.
    const foreign = (c.model_provider ?? "openai") !== "openai" || c.openai_base_url || c.chatgpt_base_url;
    const list = foreign && !c.model_catalog_json ? [] : codexOffers(await says(bin, ["debug", "models"], ownEnv(e, ownHome(e)), here)), own = word(c.model);
    return { list, ...(own ? { own: list.find((x) => x.id === own)?.name ?? own } : !foreign && list[0] ? { own: list[0].name } : {}) };
  }
  if (id === "claude") {
    const got = claudeOffers(await says(bin, ["-p", ...CLAUDE, "--tools", "", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"], bare(e), here, JSON.stringify({ type: "control_request", request_id: "models", request: { subtype: "initialize" } }) + "\n", /"control_response"[^\n]*\n/));
    const c = json(text(join(e.CLAUDE_CONFIG_DIR || join(home, ".claude"), "settings.json")), ), set = word(e.ANTHROPIC_MODEL) ?? word(c?.env?.ANTHROPIC_MODEL) ?? word(c?.model), own = set && set !== "default" ? got.named(set) : got.usual;
    return { list: got.list, ...(own ? { own } : {}) };
  }
  if (id === "agy") return { list: agyOffers(await says(bin, ["models"], agyEnv(e), agyHome(e))) };
  if (id === "pi") {
    const c = json(text(join(e.PI_CODING_AGENT_DIR || join(home, ".pi", "agent"), "settings.json"))), own = word(c?.defaultModel);
    return { list: piOffers(await says(bin, ["--list-models"], bare(e), here)), ...(own ? { own: c.defaultProvider ? c.defaultProvider + "/" + own : own } : {}) };
  }
  let own: string | undefined;
  for (const f of opencodeSettings(e)) try { own = word((Bun.JSONC.parse(text(f)) as any)?.model) ?? own; } catch { /* OpenCode says so itself */ }
  return { list: opencodeOffers(await says(bin, ["models"], bare(e), here)), ...(own ? { own } : {}) };
}
/** Where a program cannot say: names that it always knows. */
const KNOWN: Models = { claude: { list: [["fable", "Fable"], ["opus", "Opus"], ["sonnet", "Sonnet"], ["haiku", "Haiku"]].flatMap(([id, name]) => offer(id, name)) } };
export const orKnown = (id: AiId, got: Offered): Offered => (got.list.length > 0 ? got : { ...got, list: KNOWN[id]?.list ?? (LIGHT[id] ? offer(LIGHT[id]!.model, LIGHT[id]!.name) : []) });

/** A list holds for half a day, and until the program is another one. An empty one is asked for again soon. */
const HOLDS_MS = 12 * 3_600_000, SOON_MS = 10 * 60_000;
interface Kept { at: number; of: string; is: Offered }
const file = (env: Env) => join(placeOf(env), "ai-models.json");
/** All of them beside each other, each with its own time limit. */
export async function askModels(env: Env = process.env, now = Date.now(), ids: readonly AiId[] = AIS): Promise<Models> {
  const had = (json(text(file(env))) ?? {}) as Partial<Record<AiId, Kept>>, out: Models = {}, keep: Partial<Record<AiId, Kept>> = {};
  await Promise.all(ids.map(async (id) => {
    const bin = SERVED[id] ? null : programOf(id, env);
    if (bin === null) return;
    const e = envFor(id, env), set = [join(codexHome(e), "config.toml"), join(e.CLAUDE_CONFIG_DIR || join(homeOf(e), ".claude"), "settings.json"), join(e.PI_CODING_AGENT_DIR || join(homeOf(e), ".pi", "agent"), "settings.json"), ...opencodeSettings(e)];
    const stamp = (f: string) => { try { const s = statSync(f); return s.size + ":" + s.mtimeMs; } catch { return ""; } };
    const of = [realpathSync(bin), stamp(bin), ...set.map(stamp)].join(" "), was = had[id];
    const good = was?.of === of && now >= was.at && now - was.at < (was.is.list.length > 0 ? HOLDS_MS : SOON_MS);
    const got = good ? was! : { at: now, of, is: await ask(id, bin, env).catch((): Offered => ({ list: [] })) };
    keep[id] = got;
    out[id] = orKnown(id, got.is);
  }));
  try { const part = file(env) + "." + process.pid + ".part"; writeFileSync(part, JSON.stringify(keep), { mode: 0o600 }); renameSync(part, file(env)); } catch { /* asked again next time */ }
  return out;
}
