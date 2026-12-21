// Running the DingTalk Workspace CLI (dws, github.com/DingTalk-Real-AI/dingtalk-workspace-cli) and reading
// its JSON. Everything dws-specific about errors and output envelopes is here.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import type { ChatError, ChatResult, CliResult, CliRun } from "../types.ts";

/** dws exit codes (docs: dingtalk-shared/references/error-codes.md): 2 auth, 4 personal-access-token interception. */
const AUTH_EXITS = new Set([2, 4]);

export function dwsPath(env: NodeJS.ProcessEnv = process.env, configured?: string): string | null {
  const explicit = env.OCS_DWS_CLI || configured;
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) ? explicit : null;
  const dirs = [...(env.PATH ?? "").split(delimiter), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  for (const dir of dirs) {
    if (dir === "") continue;
    const candidate = join(dir, "dws");
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function childEnv(bin: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const dirs = [...(env.PATH ?? "").split(delimiter), dirname(bin), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  // No skill install prompts or update checks from a background poller.
  return { ...env, PATH: [...new Set(dirs.filter((d) => d !== ""))].join(delimiter), DWS_NO_SKILLS: env.DWS_NO_SKILLS ?? "1" };
}

/** Shikigami always acts as the signed-in person, never as a bot or webhook. */
function asSomeoneElse(args: readonly string[]): boolean {
  return args.some((v, i) => /^--(as|identity)=(?!user$)/.test(v) || ((v === "--as" || v === "--identity") && args[i + 1] !== "user"));
}

export function dwsRunner(bin: string, env: NodeJS.ProcessEnv, timeoutMs = 60_000): CliRun {
  const e = childEnv(bin, env);
  return (args) => new Promise((resolve) => {
    if (asSomeoneElse(args)) { resolve({ code: 3, stdout: "", stderr: "Shikigami requires the signed-in user" }); return; }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const child = spawn(bin, [...args], { env: e, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => { child.kill("SIGTERM"); finish(null); }, timeoutMs);
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    };
    child.stdout.on("data", (chunk: Buffer) => { if (stdout.length < 8_000_000) stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk: Buffer) => { if (stderr.length < 1_000_000) stderr += chunk.toString("utf8"); });
    child.on("error", (error) => { stderr += String(error); finish(127); });
    child.on("close", (code) => finish(code));
  });
}

/** The same, synchronous, for the task engine. */
export function dwsSync(bin: string, env: NodeJS.ProcessEnv = process.env): (args: readonly string[]) => CliResult {
  const e = childEnv(bin, env);
  return (args) => {
    if (asSomeoneElse(args)) return { code: 3, stdout: "", stderr: "Shikigami requires the signed-in user" };
    const r = spawnSync(bin, [...args], { env: e, encoding: "utf8", timeout: 45_000, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  };
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function parseJson(text: string): unknown {
  const t = text.trim();
  if (t === "") return undefined;
  try { return JSON.parse(t); } catch { /* fall through */ }
  const start = t.indexOf("{");
  if (start > 0) try { return JSON.parse(t.slice(start)); } catch { /* not JSON */ }
  return undefined;
}

/** The payload of a dws -f json answer: the object itself, or its data/result when it is wrapped. */
export function body(v: unknown): Json {
  let x: unknown = v;
  for (let i = 0; i < 2 && isObject(x); i++) {
    const inner = x.data ?? x.result;
    if (!isObject(inner)) break;
    x = inner;
  }
  return isObject(x) ? x : {};
}

function errorOf(result: CliResult, json: unknown): ChatError {
  const e = isObject(json) && isObject(json.error) ? json.error : isObject(json) ? json : {};
  const category = String(e.category ?? e.type ?? (result.code === null ? "timeout" : "dws"));
  const reason = String(e.reason ?? e.code ?? e.subtype ?? "");
  const message = String(e.message ?? e.hint ?? e.msg ?? (result.stderr.trim() || result.stdout.trim()).slice(0, 300));
  const auth = (result.code !== null && AUTH_EXITS.has(result.code)) || /^(auth|authentication|permission|pat)$/i.test(category) ||
    /token.?expired|not.?logged|unauthori[sz]ed|auth_required|login/i.test(reason) ||
    /access token|not logged in|未登录|登录已过期|dws auth login/i.test(message); // signed out: dws 1.0.73 says "resolve access token: …"
  return { type: category, subtype: reason, message, exit: result.code, auth };
}

/** Exit 0 with JSON = ok; anything else is an error with dws' category/reason when it printed one. */
export function parseDws(result: CliResult): ChatResult<Json> {
  const json = parseJson(result.stdout) ?? parseJson(result.stderr);
  if (result.code === 0 && json !== undefined && !(isObject(json) && (json.success === false || json.ok === false))) return { ok: true, value: body(json) };
  return { ok: false, error: errorOf(result, json) };
}

/** First value under any of `keys`, searched depth-first (receipts and envelopes nest differently by version). */
export function deepFind(v: unknown, keys: readonly string[], depth = 0): unknown {
  if (depth > 6) return undefined;
  if (Array.isArray(v)) {
    for (const x of v) { const r = deepFind(x, keys, depth + 1); if (r !== undefined) return r; }
    return undefined;
  }
  if (!isObject(v)) return undefined;
  for (const k of keys) if (v[k] !== undefined && v[k] !== null && v[k] !== "") return v[k];
  for (const x of Object.values(v)) { const r = deepFind(x, keys, depth + 1); if (r !== undefined) return r; }
  return undefined;
}

/** The first array under any of `keys` (messages, todos, comments…). */
export function listOf(v: Json, keys: readonly string[]): Json[] {
  for (const k of keys) {
    const x = v[k];
    if (Array.isArray(x)) return x.filter(isObject);
    if (isObject(x)) for (const inner of ["items", "list", "records"]) if (Array.isArray(x[inner])) return (x[inner] as unknown[]).filter(isObject);
  }
  return [];
}
