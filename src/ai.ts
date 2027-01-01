// Which AI writes the drafts and reads what is learned from: whatever the user has. Found on this computer, never assumed.
// Only those that can be held to answering are offered (confined.ts). Once one was used it stays, also when another is
// installed or signed in later: what others wrote goes to the maker of that AI, and only the user sends it elsewhere.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { RunTrouble } from "./run-trouble.ts";
import { saidBy } from "./said.ts";
import { forgetShell, withShell } from "./shell-env.ts";

/** In the order they are taken when the user has not chosen: programs with an account, then what runs on this Mac, then magpie, where any model may cost. */
export const AIS = ["codex", "claude", "opencode", "pi", "agy", "ollama", "lmstudio", "magpie"] as const;
export type AiId = (typeof AIS)[number];
export const AI_NAME: Record<AiId, string> = { codex: "Codex", claude: "Claude Code", opencode: "OpenCode", pi: "Pi", ollama: "Ollama", lmstudio: "LM Studio", magpie: "magpie", agy: "Antigravity CLI" };
/** Those asked over HTTP on this Mac. A request without tools can only be answered. */
export const SERVED: Partial<Record<AiId, { at: string; list: string; ask: string }>> = {
  ollama: { at: "http://127.0.0.1:11434", list: "/api/tags", ask: "/api/chat" },
  lmstudio: { at: "http://127.0.0.1:1234", list: "/v1/models", ask: "/v1/chat/completions" },
  magpie: { at: "http://127.0.0.1:3425", list: "/v1/models", ask: "/v1/chat/completions" },
};
/** The model that sorts and finds: the daily report, dates and mail. In a trial of December 2026 Terra and Haiku missed nothing; GPT-6 Luna, cheaper still, missed deadlines. */
export const LIGHT: Partial<Record<AiId, { model: string; name: string }>> = { agy: { model: "gemini-helium-low", name: "Gemini Helium (Low)" }, codex: { model: "gpt-6.1-terra", name: "GPT-6.1 Terra" }, claude: { model: "haiku", name: "Haiku" } };
export interface Ai { id: AiId; /** Those that are served need one. For the others it is the user's choice, and without it the program takes its own. */ model?: string; /** The small model, for this run. */ light?: string }
export interface Choice extends Ai { /** first: taken because it was there. */ by: "user" | "first"; /** The user wants their own model for sorting and finding too. */ full?: true; /** Who sorts and finds, where the user named somebody. */ sort?: Sorter }
/** Without a model: the small one it has. own: the one set in the program itself. */
export interface Sorter extends Ai { own?: true }
export interface FoundAi { id: AiId; name: string; /** Signed in, or there is a model. */ ready: boolean; models?: string[]; /** Why it is not ready. keychain: its login is where only the program itself gets at it. */ why?: Lack; /** The variable with the key that is not there; for "failed" what the program said. */ lacks?: string }
export type Lack = Extract<RunTrouble, "key" | "signin"> | "keychain" | /** Whether it is signed in could not be found out. */ "failed";
type Env = NodeJS.ProcessEnv;

/** Codex in the folder where npm installs for all projects. */
const CODEX_IN_NPM = [["x64", "x86_64"], ["arm64", "aarch64"]].flatMap(([arch, cpu]) => [join("@openai", "codex", "node_modules"), ""].map((within) => join("node_modules", within, "@openai", "codex-win32-" + arch, "vendor", cpu + "-pc-windows-msvc", "bin", "codex.exe")));

export const homeOf = (env: Env) => env.HOME || homedir();
export const placeOf = (env: Env) => join(env.SHIKIGAMI_HOME || join(homeOf(env), ".shikigami"), "oncall");
/** Keep personal agents, MCP servers and hooks out of the on-call profile. */
export const agyHome = (env: Env) => join(placeOf(env), "agy");
export function agyEnv(env: Env) {
  const { PATH, LANG, TMPDIR } = env;
  return { PATH, LANG, TMPDIR, HOME: agyHome(env) };
}
/** The service is not started from a shell, so also where installers put programs. */
export function programOf(id: AiId, env: Env): string | null {
  if (SERVED[id]) return null;
  if (id === "agy" && process.platform !== "darwin") return null;
  const home = homeOf(env);
  if (process.platform === "win32") {
    // Only a program: what npm puts on the PATH is a script for cmd.exe, which cuts arguments at line breaks. The packages have the program inside.
    for (const dir of [...(env.PATH ?? "").split(delimiter), join(home, ".local", "bin"), join(home, ".opencode", "bin"), join(home, ".bun", "bin")])
      for (const at of [id + ".exe", ...(id === "claude" ? [join("node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe")] : id === "codex" ? CODEX_IN_NPM : [])])
        if (dir !== "" && existsSync(join(dir, at))) return join(dir, at);
    return null;
  }
  for (const dir of [...(env.PATH ?? "").split(delimiter), join(home, ".local", "bin"), join(home, ".opencode", "bin"), join(home, ".bun", "bin"), "/opt/homebrew/bin", "/usr/local/bin"])
    if (dir !== "" && existsSync(join(dir, id))) return join(dir, id);
  return null;
}
const read = (file: string): string => { try { return readFileSync(file, "utf8"); } catch { return ""; } };
const filled = (file: string): boolean => { try { const x = JSON.parse(read(file)); return x !== null && typeof x === "object" && Object.keys(x).length > 0; } catch { return false; } };
/** Where OpenCode keeps the user's settings. */
export const opencodeSettings = (env: Env): string[] => ["config.json", "opencode.json", "opencode.jsonc"].map((f) => join(env.XDG_CONFIG_HOME || join(homeOf(env), ".config"), "opencode", f));

export const codexHome = (env: Env): string => env.CODEX_HOME || join(homeOf(env), ".codex");
/** Codex signed in for Shikigami alone, where its usual login is out of reach (confined.ts). */
export const ownCodexLogin = (env: Env): string => join(placeOf(env), "codex", "auth.json");
/** Whether files can be linked here, asked once. Windows allows that only to administrators and in developer mode. */
export const linking: { able?: boolean } = {};
export function canLink(env: Env): boolean {
  if (process.platform !== "win32" && linking.able === undefined) return true;
  return linking.able ??= (() => {
    const dir = join(placeOf(env), "codex"), at = join(dir, "link." + process.pid);
    try { mkdirSync(dir, { recursive: true, mode: 0o700 }); symlinkSync(join(dir, "nothing"), at, "file"); return true; } catch { return false; } finally { rmSync(at, { force: true }); }
  })();
}
/** The settings that hold, with those of the profile in use. */
export function codexSettings(text: string): Record<string, any> {
  const all = Bun.TOML.parse(text) as Record<string, any>;
  return { ...all, ...(typeof all.profile === "string" ? all.profiles?.[all.profile] : undefined) };
}
/** How the user's Codex reaches its model: by a provider of their own, and with whose key. */
function codexWay(env: Env): { own: boolean; login: boolean; key?: string; names: string[] } {
  let c: Record<string, any> = {};
  try { c = codexSettings(read(join(codexHome(env), "config.toml"))); } catch { /* Codex says so itself */ }
  const id = c.model_provider, p = typeof id === "string" ? c.model_providers?.[id] : undefined, key = typeof p?.env_key === "string" && p.env_key !== "" ? p.env_key as string : undefined;
  const more = p?.env_http_headers !== null && typeof p?.env_http_headers === "object" ? Object.values(p.env_http_headers).filter((x): x is string => typeof x === "string") : [];
  return { own: typeof id === "string" && id !== "openai", login: p?.requires_openai_auth === true, ...(key ? { key } : {}), names: [...(key ? [key] : []), ...more] };
}
/** The variables that the user's settings of an AI name for a key. */
export function namedIn(id: AiId, env: Env): string[] {
  if (id === "codex") return codexWay(env).names;
  if (id === "opencode") return opencodeSettings(env).flatMap((f) => [...read(f).matchAll(/\{env:([A-Za-z_]\w*)\}/g)].map((m) => m[1]!));
  // Pi takes the name of a variable where a key can stand. A key itself must not be taken for one.
  if (id === "pi") return [...read(join(env.PI_CODING_AGENT_DIR || join(homeOf(env), ".pi", "agent"), "models.json")).matchAll(/"\$?\{?([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*_(?:KEY|TOKEN|SECRET|AUTH))\}?"/g)].map((m) => m[1]!);
  return [];
}
/** What this AI is started with: the environment, and what the user sets only in their shell. */
export const envFor = (id: AiId, env: Env): Env => (SERVED[id] ? env : withShell(env, namedIn(id, env)));
/** The key that Codex is told to take from a variable that is not there. */
export function lacksKey(id: AiId, env: Env): string | undefined {
  const key = id === "codex" ? codexWay(env).key : undefined;
  return key !== undefined && !env[key] ? key : undefined;
}

/** No yes from a program that was asked whether it is signed in: a no, or it broke. */
function unsigned(r: { status: number | null; stdout?: string | null; stderr?: string | null; error?: Error }): { why: Lack; lacks?: string } {
  const said = saidBy(r.stderr || r.stdout || "") || (r.error ? saidBy(r.error.message) : r.status === null ? "no answer" : "");
  return said === "" || (r.status !== null && /not (?:logged|signed) in|log(?:ged)?[ -]?(?:in|out)|sign(?:ed)?[ -]?(?:in|out)|unauthenticated/i.test(said)) ? { why: "signin" } : { why: "failed", lacks: said };
}
/** What keeps it from being used, if anything. Without one of its own keys being read further than to see that it is there. */
function lackOf(id: AiId, bin: string, env: Env): { why: Lack; lacks?: string } | undefined {
  if (id !== "codex") return signedIn(id, bin, env);
  const way = codexWay(env), key = lacksKey(id, env);
  if (key !== undefined) return { why: "key", lacks: key };
  const theirs = filled(join(codexHome(env), "auth.json"));
  if ((way.own && !way.login) || env.CODEX_API_KEY || env.CODEX_ACCESS_TOKEN || (theirs && canLink(env)) || filled(ownCodexLogin(env))) return undefined;
  // Signed in, and out of reach: the file cannot be shared (ownHome in confined.ts), or there is none and it is in the keychain.
  if (theirs) return { why: "keychain" };
  const r = spawnSync(bin, ["login", "status"], { env, encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  return r.status === 0 ? { why: "keychain" } : unsigned(r);
}
function signedIn(id: Exclude<AiId, "codex">, bin: string, env: Env): { why: Lack; lacks?: string } | undefined {
  const home = homeOf(env), is = (yes: boolean) => (yes ? undefined : { why: "signin" as const });
  if (id === "agy") {
    if (!existsSync(agyHome(env))) return is(false);
    const r = spawnSync(bin, ["login", "--status"], { env: agyEnv(env), cwd: agyHome(env), encoding: "utf8", timeout: 10_000, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "pipe"] });
    return r.status === 0 ? undefined : unsigned(r);
  }
  if (id === "claude") {
    const r = spawnSync(bin, ["auth", "status"], { env, encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    try { const { loggedIn } = JSON.parse(r.stdout); if (typeof loggedIn === "boolean") return is(loggedIn); } catch { /* no answer to that */ }
    return unsigned(r);
  }
  // OpenCode answers without an account too, from free models that may keep what they are sent. Those are not taken by themselves.
  if (id === "opencode") return is(filled(join(env.XDG_DATA_HOME || join(home, ".local", "share"), "opencode", "auth.json")) || opencodeSettings(env).some((f) => /"providers?"\s*:/.test(read(f))));
  const pi = env.PI_CODING_AGENT_DIR || join(home, ".pi", "agent");
  return is(filled(join(pi, "auth.json")) || filled(join(pi, "models.json")));
}
/** The models of a server on this Mac, or undefined when it does not run. */
function served(id: AiId): string[] | undefined {
  const s = SERVED[id]!, r = spawnSync("curl", ["-s", "--noproxy", "*", "-m", "2", s.at + s.list], { encoding: "utf8", timeout: 4_000, maxBuffer: 16 << 20 });
  try {
    const got = JSON.parse(r.stdout) as { models?: { name?: unknown }[]; data?: { id?: unknown; magpie_label?: unknown }[] };
    // Something else may have the port.
    if (id === "magpie" && !got.data?.some((m) => m.magpie_label !== undefined)) return undefined;
    return (got.models?.map((m) => m.name) ?? got.data?.map((m) => m.id) ?? []).filter((m): m is string => typeof m === "string" && m !== "" && m.length <= 200 && !/embed|whisper|tts|rerank/i.test(m)).slice(0, 200);
  } catch { return undefined; }
}
export type Look = (env: Env) => FoundAi[];
/** What is on this computer, in the order of AIS. Takes a moment. */
export const findAis: Look = (env) => { forgetShell(); return AIS.flatMap((id): FoundAi[] => {
  if (SERVED[id]) { const models = served(id); return models ? [{ id, name: AI_NAME[id], ready: models.length > 0, models }] : []; }
  const bin = programOf(id, env);
  if (bin === null) return [];
  const lack = lackOf(id, bin, envFor(id, env));
  return [{ id, name: AI_NAME[id], ready: lack === undefined, ...lack }];
}); };

const file = (env: Env) => join(placeOf(env), "ai.json");
export function choiceOf(env: Env): Choice | undefined {
  try {
    const c = JSON.parse(read(file(env))) as Choice;
    return AIS.includes(c.id) && (c.by === "user" || c.by === "first") ? { id: c.id, by: c.by, ...(typeof c.model === "string" ? { model: c.model } : {}), ...(c.full === true ? { full: true as const } : {}), ...(c.sort && AIS.includes(c.sort.id) ? { sort: { id: c.sort.id, ...(typeof c.sort.model === "string" ? { model: c.sort.model } : {}), ...(c.sort.own === true ? { own: true as const } : {}) } } : {}) } : undefined;
  } catch { return undefined; }
}
export function choose(env: Env, to: Ai, by: Choice["by"] = "user", full = choiceOf(env)?.full === true, sort: Sorter | null = keptSorter(env, to.id)): void {
  mkdirSync(placeOf(env), { recursive: true, mode: 0o700 });
  const part = file(env) + "." + process.pid + ".part";
  writeFileSync(part, JSON.stringify({ id: to.id, by, ...(to.model ? { model: to.model } : {}), ...(full ? { full: true as const } : {}), ...(sort ? { sort } : {}) } satisfies Choice), { mode: 0o600 });
  renameSync(part, file(env));
}
/** Another AI that sorts stays. One that only was a model of the AI that is left now goes with it. */
function keptSorter(env: Env, to: AiId): Sorter | null { const had = choiceOf(env); return had?.sort && (had.sort.id !== had.id || had.id === to) ? had.sort : null; }

/** Models that the account was refused: asked for again after a day, or when the user picks them once more. told: the user heard of it. */
interface No { at: number; told?: true }
const noFile = (env: Env) => join(placeOf(env), "ai-refused.json"), AGAIN_MS = 86_400_000;
const noes = (env: Env): Record<string, No> => { try { const x = JSON.parse(read(noFile(env))); return x !== null && typeof x === "object" ? x : {}; } catch { return {}; } };
function putNoes(env: Env, all: Record<string, No>): void {
  mkdirSync(placeOf(env), { recursive: true, mode: 0o700 });
  const part = noFile(env) + "." + process.pid + ".part";
  writeFileSync(part, JSON.stringify(all), { mode: 0o600 });
  renameSync(part, noFile(env));
}
const noKey = (x: Ai) => x.id + "/" + x.model;
export const refused = (env: Env, x: Ai, now = Date.now()): boolean => { const n = x.model === undefined ? undefined : noes(env)[noKey(x)]; return n !== undefined && now - n.at < AGAIN_MS; };
/** This account may not use it: the one set in the program does it from now on. */
export function refuse(env: Env, x: Ai, now = Date.now()): void { if (x.model !== undefined) { const all = noes(env); putNoes(env, { ...all, [noKey(x)]: { ...all[noKey(x)], at: now } }); } }
/** The user picked it, again or for the first time. */
export function permit(env: Env, x: Ai): void { const all = noes(env); if (all[noKey(x)]) { delete all[noKey(x)]; putNoes(env, all); } }
/** Those the user has not heard of yet. Each is given once. */
export function newlyRefused(env: Env): Ai[] {
  const all = noes(env), fresh = Object.entries(all).filter(([, n]) => !n.told);
  if (fresh.length === 0) return [];
  putNoes(env, Object.fromEntries(Object.entries(all).map(([k, n]) => [k, { ...n, told: true as const }])));
  return fresh.flatMap(([k]) => { const at = k.indexOf("/"), id = k.slice(0, at) as AiId; return AIS.includes(id) ? [{ id, model: k.slice(at + 1) }] : []; });
}
/** The AI with the model that the user picked, or without it while the account is refused that one. A server has nothing else to take. */
export const allowedModel = <T extends Ai>(env: Env, x: T): T => { if (SERVED[x.id] || !refused(env, x)) return x; const { model: _, ...rest } = x; return rest as T; };
/** Who sorts and finds, where the user named somebody. Undefined: the AI that writes does, with its small model. */
export function sorterOf(env: Env): Sorter | undefined {
  const s = choiceOf(env)?.sort;
  return s === undefined || (SERVED[s.id] && (s.model === undefined || refused(env, s))) ? undefined : allowedModel(env, s);
}
export function setSorter(env: Env, to: Sorter | undefined, full: boolean): void {
  const had = choiceOf(env);
  if (!had) return;
  if (to) permit(env, to);
  choose(env, had, had.by, full, to ?? null);
}
/** The AI that the user picked, where a session of its own can be opened with it. */
export function sessionAi(env: Env): "claude" | "codex" | undefined {
  const c = choiceOf(env);
  return c?.by === "user" && (c.id === "claude" || c.id === "codex") ? c.id : undefined;
}
/** The first that is ready. A server needs a model named. */
export function firstOf(found: readonly FoundAi[]): Ai | undefined {
  const f = found.find((x) => x.ready);
  return f && { id: f.id, ...(f.models?.[0] ? { model: f.models[0] } : {}) };
}
/** Who gets the next text. The first use settles it. */
export function aiFor(env: Env, look: Look = findAis): Ai | undefined {
  const had = choiceOf(env);
  if (had) return had;
  const first = firstOf(look(env));
  if (first) choose(env, first, "first");
  return first;
}
