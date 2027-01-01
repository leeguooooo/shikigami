// Runs of an AI on text that other people wrote: drafts, and what is learned from chats. They get the text and give back text.
// They have no shell, no network, no MCP servers, no hooks, no skills and none of the user's settings but the model and the
// login, and start in an empty folder. An AI that cannot be held to that is not started: there is no other way to run it.
// Which AI it is: ai.ts. How the others than Codex are held to it: confined-others.ts.
//
// The user's own sessions, which are handed a chat on purpose, are not run from here.
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { agyEnv, agyHome, aiFor, AI_NAME, allowedModel, canLink, choiceOf, codexHome, codexSettings, envFor, findAis, lacksKey, LIGHT, namedIn, ownCodexLogin, placeOf, programOf, refuse, SERVED, sorterOf, type Ai, type AiId } from "./ai.ts";
import { spareOf, stepsIn } from "./ai-spare.ts";
import { featureOf, minus, note, noteAllowance, used, type Allowance, type Feature, type Used } from "./ai-use.ts";
import { agyId, OTHERS, type Other } from "./confined-others.ts";
import { forgetOld, noteOld } from "./ai-old.ts";
import { spawnDetached } from "./detach.ts";
import { selfCommand } from "./idle.ts";
import { RUN_COMMAND } from "./run-windows.ts";
import { forgetShell } from "./shell-env.ts";
import { lately } from "./lately.ts";
import { kindOf, troubleIn, type RunTrouble } from "./run-trouble.ts";
import { PICTURE_SEEN } from "./platforms/types.ts";

/** Longest life of a run, also when the service that wanted it is gone. */
const LIFE_S = 600, DAY = 864e5, ID = /^[\w-]{8,64}$/;
/** What this Codex must know to be confined. */
const NEEDS = ["--json", "--ephemeral", "--skip-git-repo-check", "--disable", "--no-subagents", "--web-search"];
/** What of it this one does not know. */
const lacking = (help: string) => NEEDS.filter((f) => !help.includes(f));
/** Features that give nothing to act with. All others are switched off, also those that a later Codex brings. */
const PLUMBING = new Set(["enable_request_compression", "system_proxy_fallback", "fast_mode", "concurrent_reasoning_summaries", "content_item_kinds", "untrusted_as_tool_output", "unbounded_connection_retries", "api_key_model_discovery", "api_key_cyber_access_programs", "statsig_gates"]);
/** What is taken from the user's settings: which model, and where it is. */
const CHOSEN = ["model", "model_provider", "model_reasoning_effort", "model_verbosity", "service_tier", "model_catalog_json", "openai_base_url", "chatgpt_base_url", "forced_login_method", "forced_chatgpt_workspace_id"];
/** The only things a run may have done. With anything else it had a tool after all, or tried one, and its answer is not used.
 * send_message_to_user_async is another way to say something, which nobody hears here. */
const HARMLESS = new Set(["agent_message", "reasoning", "error", "todo_list"]), harmless = (i: { type?: string; tool?: unknown }) => HARMLESS.has(i.type ?? "") || (i.type === "tool_call" && i.tool === "send_message_to_user_async");

/** The features whose answer is a message to somebody. */
const WRITES: ReadonlySet<string> = new Set<Feature>(["reply", "front"]);

export class NotStarted extends Error {
  constructor(public trouble: RunTrouble) { super("The AI was not started: " + trouble); }
}
export const troubleOf = (error: unknown): RunTrouble => troubleIn(error) ?? "start";

/** The arguments, or null when this Codex cannot be confined. session: go on with that conversation. keep: it may be gone on with. pictures: files that go with the prompt as images; the session gets no tool for them. */
export function confinedArgs(help: string, features: string, how: { session?: string; keep?: boolean; schema?: string; model?: string; pictures?: string[] } = {}): string[] | null {
  const known = features.split("\n").map((l) => l.trim().split(/\s{2,}/)).filter((x) => x.length === 3) as [string, string, string][];
  if (lacking(help).length > 0 || !known.some(([name]) => name === "shell_tool")) return null;
  if (how.pictures?.length && !/-i, --image/.test(help)) return null;
  const off = known.filter(([name, stage, on]) => name === "shell_tool" || (stage !== "removed" && on === "true" && !PLUMBING.has(name))).map(([name]) => name);
  return ["exec", ...(how.session ? ["resume"] : []), "--json", "--skip-git-repo-check", ...(how.keep || how.session ? [] : ["--ephemeral"]), ...(how.session ? [] : ["--no-subagents"]), "--web-search", "disabled", ...(how.model ? ["-m", how.model, "-c", 'model_reasoning_effort="medium"'] : []),
    ...(how.pictures ?? []).flatMap((p) => ["-i", p]),
    ...['sandbox_mode="read-only"', 'approval_policy="never"', "project_doc_max_bytes=0", "skills.include_instructions=false", "skills.bundled.enabled=false", 'history.persistence="none"'].flatMap((c) => ["-c", c]),
    ...off.flatMap((f) => ["--disable", f]), ...(how.schema ? ["--output-schema", how.schema] : []), ...(how.session ? [how.session] : []), "-"];
}

const toml = (v: unknown): string => Array.isArray(v) ? "[" + v.map(toml).join(",") + "]"
  : v !== null && typeof v === "object" ? "{" + Object.entries(v).map(([k, x]) => JSON.stringify(k) + "=" + toml(x)).join(",") + "}" : JSON.stringify(v);
/** The user's choice of a model, out of their settings. */
export function chosen(text: string): string {
  const c = codexSettings(text);
  const provider = typeof c.model_provider === "string" ? c.model_providers?.[c.model_provider] : undefined;
  return CHOSEN.filter((k) => c[k] !== undefined).map((k) => k + " = " + toml(c[k]) + "\n").join("") + (provider ? "model_providers = " + toml({ [c.model_provider]: provider }) + "\n" : "");
}

/** The small model for sorting and finding. Undefined: this AI has none, the user's own is as small, or it comes from a service of theirs, which may not have it. */
export function smallOf(id: AiId, env: NodeJS.ProcessEnv): { model: string; name: string } | undefined {
  try {
    if (id === "codex") {
      const file = join(codexHome(env), "config.toml"), c = existsSync(file) ? codexSettings(readFileSync(file, "utf8")) : {};
      if ((c.model_provider ?? "openai") !== "openai" || c.model_catalog_json || c.openai_base_url || c.chatgpt_base_url || /terra|luna|mini|nano/i.test(String(c.model ?? ""))) return undefined;
    }
    if (id === "claude") {
      const file = join(env.CLAUDE_CONFIG_DIR || join(env.HOME || homedir(), ".claude"), "settings.json"), c = (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}) as { model?: unknown; env?: Record<string, unknown> }, all: Record<string, unknown> = { ...env, ...c.env };
      if (["ANTHROPIC_BASE_URL", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"].some((k) => all[k]) || /haiku/i.test(String(all.ANTHROPIC_MODEL ?? c.model ?? ""))) return undefined;
    }
    return LIGHT[id];
  } catch { return undefined; } // settings that cannot be read: nothing is changed
}

/** A folder of its own for Codex, since the user's holds more than settings: instructions, skills, hooks. The login stays
 * one and the same file: Codex renews it from time to time, and a copy would sign the user out. Where the user's is in the
 * keychain there is no file, and Codex can be signed in for this folder alone (signInScript). So it is on Windows where files
 * cannot be linked: Codex replaces the file when it renews the login, which would part a hard link without a word. */
export function ownHome(env: NodeJS.ProcessEnv): string {
  const home = join(placeOf(env), "codex"), theirs = codexHome(env), login = ownCodexLogin(env), real = join(theirs, "auth.json");
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const at = lstatSync(login, { throwIfNoEntry: false });
  // Never a link to nothing: signing in here would write through it into the user's folder.
  if (!existsSync(real)) { if (at?.isSymbolicLink()) rmSync(login, { force: true }); }
  else if (canLink(env) && (!at?.isSymbolicLink() || readlinkSync(login) !== real)) { rmSync(login, { force: true }); symlinkSync(real, login); }
  const settings = join(theirs, "config.toml"), part = join(home, "config." + process.pid + ".part");
  writeFileSync(part, existsSync(settings) ? chosen(readFileSync(settings, "utf8")) : "", { mode: 0o600 });
  renameSync(part, join(home, "config.toml"));
  return home;
}
/** What Terminal runs to sign in to an AI, or null when it has to be done in the program itself. own: for Shikigami alone, and the user's own login stays as it is. */
export function signInScript(id: string, own: boolean, env: NodeJS.ProcessEnv): string | null {
  const bin = id === "codex" || id === "claude" || id === "agy" ? programOf(id, env) : null, q = (x: string) => "'" + x.replaceAll("'", "'\\''") + "'";
  if (bin === null) return null;
  if (id === "agy") {
    const home = agyHome(env);
    mkdirSync(home, { recursive: true, mode: 0o700 });
    return `#!/bin/sh
cd ${q(home)} || exit 1
exec env -i HOME=${q(home)} PATH=${q(env.PATH ?? "/usr/bin:/bin")} ${q(bin)} login
`;
  }
  return "#!/bin/sh\nexport PATH=" + q(env.PATH ?? "/usr/bin:/bin") + "\n" + (own && id === "codex" ? "export CODEX_HOME=" + q(ownHome(env)) + "\n" : "") + "exec " + q(bin) + (id === "codex" ? " login" : " auth login") + "\n";
}
/** Without what would lead Codex elsewhere, or tell it that it runs inside another session. */
export function ownEnv(env: NodeJS.ProcessEnv, home: string): NodeJS.ProcessEnv {
  const keep = new Set(["CODEX_API_KEY", "CODEX_ACCESS_TOKEN", "CODEX_CA_CERTIFICATE", "CODEX_REFRESH_TOKEN_URL_OVERRIDE", ...namedIn("codex", env)]);
  return { ...Object.fromEntries(Object.entries(env).filter(([k]) => !/^(?:CODEX_|CLAUDE|AGENT_|OCS_|REX_)/.test(k) || keep.has(k))), CODEX_HOME: home };
}

const abilities = new Map<string, { help: string; features: string }>();
/** What this Codex can do, asked once for each version of it. */
export function abilitiesOf(bin: string, env: NodeJS.ProcessEnv): { help: string; features: string } {
  const s = statSync(bin), key = [realpathSync(bin), s.size, s.mtimeMs].join(" "), had = abilities.get(key);
  if (had) return had;
  const says = (...args: string[]) => { const r = spawnSync(bin, args, { env, encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }); return r.status === 0 ? r.stdout : ""; };
  const got = { help: says("exec", "--help"), features: says("features", "list") };
  if (got.help !== "" && got.features !== "") abilities.set(key, got);
  return got;
}

export interface Told { session?: string; reply: string; done: boolean; acted: boolean; errors: string; /** Undefined: it did not say. */ used?: Used; allowance?: Allowance }
/** What a run printed. */
export function readRun(out: string): Told {
  const t: Told = { reply: "", done: false, acted: false, errors: "" };
  for (const line of out.split("\n")) {
    let e: { type?: string; thread_id?: unknown; message?: unknown; error?: unknown; item?: { type?: string; tool?: unknown; text?: unknown }; usage?: { input_tokens?: unknown; cached_input_tokens?: unknown; output_tokens?: unknown } };
    try { e = JSON.parse(line); } catch { continue; }
    if (e.type === "thread.started" && typeof e.thread_id === "string" && ID.test(e.thread_id)) t.session = e.thread_id;
    if (e.item && !harmless(e.item)) t.acted = true;
    if (e.type === "item.completed" && e.item?.type === "agent_message" && typeof e.item.text === "string") t.reply = e.item.text;
    if (e.type === "turn.completed") { t.done = true; t.used = used(e.usage?.input_tokens, e.usage?.cached_input_tokens, e.usage?.output_tokens); }
    if (e.type === "error" || e.type === "turn.failed") t.errors += JSON.stringify(e.message ?? e.error ?? "").replaceAll("\\", "") + "\n";
  }
  return t;
}
export const whyNot = (t: Told, err: string): RunTrouble =>
  /unexpected argument|unknown (?:feature|configuration)|unrecognized/i.test(err) ? "old" : kindOf(t.errors !== "" ? t.errors : err);

const text = (file: string) => { try { return readFileSync(file, "utf8"); } catch { return ""; } };
// agy 1.6.7 sometimes concatenates identical JSON answers on schema retries.
// Accept a single JSON value. Callers check the shape as for the other providers.
export function checkedAgy(text: string): string {
  try { JSON.parse(text); return text; } catch {
    const lines = text.trim().split("\n").map(s => s.trim()).filter(Boolean);
    if (lines.length < 2 || !lines.every(line => line === lines[0])) return "";
    try { JSON.parse(lines[0]!); return lines[0]!; } catch { return ""; }
  }
}

// Never wait for cleanup in the on-call loop. Failed attempts are left to the daily sweep.
function cleanAgy(env: NodeJS.ProcessEnv, session?: string): void {
  const bin = programOf("agy", env), own = agyEnv(env);
  if (!bin || !existsSync(own.HOME) || (session !== undefined && !agyId(session))) return;
  const where = session ? [session] : ["--agent", "shikigami-reply", "--older-than", "2d"];
  try {
    // Like SCRIPT below, bound the whole group even if the service exits first.
    const script = '( /bin/sleep 5; kill -9 0 ) & "$@"; kill -9 0';
    const p = spawnDetached("/bin/sh", ["-c", script, "shikigami-clean", bin, "conversations", "clean", "--yes", ...where], {
      cwd: own.HOME, env: own, timeout: 6000, killSignal: "SIGKILL", stdio: "ignore",
    });
    p.on("error", () => {});
    p.unref();
  } catch { /* next daily sweep */ }
}

/** The program goes on when the service is started anew, and leaves its exit code. The end takes everything with it that it started. */
const SCRIPT = 'd=$1; shift; ( sleep ' + LIFE_S + '; rm -f "$d/prompt"; kill -9 0 ) & "$@" <"$d/prompt" >"$d/out" 2>"$d/err"; c=$?; rm -f "$d/prompt"; echo $c >"$d/part"; mv "$d/part" "$d/code"; kill -9 0';

/** Takes the commands of `ocs` that a draft needs and answers as it does: spawn, resume, status, result and cancel; and drop, which leaves nothing of a run that is over. */
export function confinedRuns(env: () => NodeJS.ProcessEnv = () => process.env, pick: (env: NodeJS.ProcessEnv) => Ai | undefined = aiFor) {
  const dirOf = (id: string | undefined) => { if (id === undefined || !ID.test(id)) throw Error("No such run"); return join(placeOf(env()), "runs", id); };
  /** Runs of an older shikigami do not say: they were Codex. */
  const aiOf = (dir: string): Ai => { try { const x = JSON.parse(text(join(dir, "ai"))) as Ai; return x.id in AI_NAME ? x : { id: "codex" }; } catch { return { id: "codex" }; } };
  /** Notes once what a run took, when it is first seen to be over. Codex counts a conversation from its beginning, so what stood there before is taken off. */
  const count = (dir: string, ai: Ai, u: Used | undefined, over: boolean) => {
    if (!over && u === undefined) return; // it never got to the AI
    try { renameSync(join(dir, "for"), join(dir, "counted")); } catch { return; } // counted, or begun by an older shikigami
    const light = text(join(dir, "light")), before = text(join(dir, "before"));
    note(env(), featureOf(text(join(dir, "counted"))), light ? { ...ai, light } : ai, u && before !== "" ? (before === "?" ? undefined : minus(u, JSON.parse(before))) : u);
  };
  const look = (id: string) => {
    const dir = dirOf(id);
    if (!existsSync(join(dir, "pid"))) throw Error("No such run");
    const ai = aiOf(dir), other = ai.id === "codex" ? undefined : OTHERS[ai.id], base = { id, host: ai.id, residual: false, ...(existsSync(join(dir, "light")) ? { light: true as const } : {}) }, code = text(join(dir, "code")).trim();
    const told = other ? other.read(text(join(dir, "out"))) : readRun(text(join(dir, "out")));
    let runs = code === "" && Date.now() - statSync(join(dir, "pid")).mtimeMs < (LIFE_S + 60) * 1000;
    if (runs) try { process.kill(Number(text(join(dir, "pid"))), 0); } catch { runs = text(join(dir, "code")) !== ""; }
    if (ai.id === "agy") {
      const expected = text(join(dir, "resume"));
      if (expected && expected !== told.session) { told.done = false; told.session = undefined; }
      if (code && told.done && existsSync(join(dir, "schema.json"))) told.reply = checkedAgy(told.reply);
      const keep = existsSync(join(dir, "keep"));
      if (!keep && told.session && (!runs || existsSync(join(dir, "cancelled")))) {
        try {
          writeFileSync(join(dir, "clean-requested"), "", { flag: "wx", mode: 0o600 });
          cleanAgy(env(), told.session);
        } catch { /* already requested, or left to the daily sweep */ }
      }
      if (!keep) told.session = undefined;
      else if (told.session && !expected && !existsSync(join(dir, "conversation"))) {
        writeFileSync(join(dir, "conversation"), told.session, { mode: 0o600 });
      }
    }
    if (existsSync(join(dir, "cancelled"))) { count(dir, ai, told.used, true); return { ...base, state: "cancelled", cancel: 1 }; }
    // Those that keep no conversation themselves are told it again.
    if (other && ai.id !== "agy" && existsSync(join(dir, "talk"))) told.session = id;
    const good = told.done && !told.acted && told.reply !== "", more = { ...base, cancel: 0, ...(told.session ? { session: told.session } : {}) };
    if (runs) return { ...more, state: "running", ...(good && ai.id !== "agy" ? { reply: told.reply } : {}) };
    if (existsSync(join(dir, "for"))) noteAllowance(env(), ai.id, told.allowance);
    count(dir, ai, told.used, good && code === "0");
    const why = () => {
      const w = whyNot(told, text(join(dir, "err")) + (other && told.errors === "" ? text(join(dir, "out")).slice(0, 2_000) : ""));
      if (w === "key" || w === "net" || w === "signin") forgetShell(); // the user may have set it meanwhile
      return w;
    };
    if (good && code === "0") {
      if (WRITES.has(text(join(dir, "counted"))) && /"reply"\s*:\s*"[^"]/.test(told.reply)) lately("drafted", env());
      return { ...more, state: "ended", code: 0, reply: told.reply };
    }
    const trouble = told.acted ? "failed" as const : why();
    // The account may not use the model that the user picked. From now on the usual one is taken, and whoever asked can ask again at once.
    const picked = text(join(dir, "picked"));
    if (trouble === "model" && picked !== "") {
      if (!existsSync(join(dir, "refused"))) { refuse(env(), { id: ai.id, model: picked }); writeFileSync(join(dir, "refused"), "", { mode: 0o600 }); }
      return { ...more, state: "failed", code: Number(code) || 1, reply: "", trouble, refused: true as const };
    }
    // One that used a tool did answer, and the small model has the user's own behind it.
    if (!told.acted && !(trouble === "model" && "light" in base)) lately("ai", env());
    return { ...more, state: "failed", code: Number(code) || 1, reply: "", trouble };
  };
  /** A conversation goes on with whom it was begun, and with the model that the user has for that one by now. */
  const onWith = (mine: NodeJS.ProcessEnv, was: Ai): Ai => { const now = [choiceOf(mine), spareOf(mine)].find((x) => x?.id === was.id); return now ? { id: was.id, ...(now.model ? { model: now.model } : {}) } : was; };
  /** schema: what the answer has to look like, as JSON. */
  const start = (id: string, prompt: string, { schema, light, what, spare, ...how }: { what: Feature; /** The second AI may write it while the first one's allowance is used up (ai-spare.ts). */ spare?: boolean; session?: string; from?: string; keep?: boolean; schema?: string; /** Sorting and finding: with the small model, unless the user wants their own. */ light?: boolean; /** Pictures that go with a reply's prompt as images (DingTalk); the session gets no tool for them. */ pictures?: string[] }) => {
    const mine = env(), dir = dirOf(id);
    if (existsSync(dir)) throw Error("There is such a run already");
    const second = spare && !how.session ? stepsIn(mine) : undefined, sorts = light && !how.session && !second ? sorterOf(mine) : undefined;
    const who = how.session ? onWith(mine, aiOf(dirOf(how.from!))) : second ?? (sorts && { id: sorts.id, ...(SERVED[sorts.id] ? { model: sorts.model } : {}) }) ?? pick(mine), ai = who && allowedModel(mine, who);
    if (ai === undefined) { // none, or one that is not ready: then say what it lacks
      const why = findAis(mine).find((x) => x.why)?.why;
      throw new NotStarted(why === undefined ? "start" : why === "key" ? "key" : "signin");
    }
    const e = envFor(ai.id, mine);
    if (lacksKey(ai.id, e) !== undefined) { forgetShell(); throw new NotStarted("key"); }
    const small = sorts ? (SERVED[ai.id] || sorts.own ? undefined : sorts.model ?? smallOf(ai.id, e)?.model) : light && choiceOf(mine)?.full !== true ? smallOf(ai.id, e)?.model : undefined;
    // By the user's own word, not only by ours. A server has no other to take, unless it only sorts.
    const picked = sorts?.model ?? (small || SERVED[ai.id] ? undefined : ai.model);
    if (ai.id !== "codex") return begin(id, dir, e, small ? { ...ai, light: small } : ai, OTHERS[ai.id], prompt, schema, how, what, picked);
    const bin = programOf("codex", e);
    if (bin === null) throw new NotStarted("start");
    let args: string[] | null, own: NodeJS.ProcessEnv, can: ReturnType<typeof abilitiesOf>;
    try { own = ownEnv(e, ownHome(e)); can = abilitiesOf(bin, own); args = confinedArgs(can.help, can.features, { ...how, ...(small ?? ai.model ? { model: small ?? ai.model } : {}), ...(schema ? { schema: join(dir, "schema.json") } : {}) }); } catch { throw new NotStarted("start"); }
    if (args === null) {
      if (can.help === "") forgetOld(mine); else noteOld(mine, "codex", bin, lacking(can.help)); // one that said nothing need not be old
      throw new NotStarted("old");
    }
    forgetOld(mine);
    tidy(e);
    mkdirSync(join(dir, "empty"), { recursive: true, mode: 0o700 });
    // The text goes in by a file: arguments show in the list of processes.
    writeFileSync(join(dir, "prompt"), prompt, { mode: 0o600 });
    if (schema) writeFileSync(join(dir, "schema.json"), schema, { mode: 0o600 });
    if (small) writeFileSync(join(dir, "light"), small, { mode: 0o600 });
    if (picked) writeFileSync(join(dir, "picked"), picked, { mode: 0o600 });
    if (ai.model) writeFileSync(join(dir, "ai"), JSON.stringify({ id: ai.id, model: ai.model } satisfies Ai), { mode: 0o600 });
    writeFileSync(join(dir, "for"), what, { mode: 0o600 });
    if (how.from) { const u = readRun(text(join(dirOf(how.from), "out"))).used; writeFileSync(join(dir, "before"), u ? JSON.stringify(u) : "?", { mode: 0o600 }); }
    for (const f of ["out", "err"]) writeFileSync(join(dir, f), "", { mode: 0o600 });
    return go(id, dir, bin, args, own);
  };
  const go = (id: string, dir: string, bin: string, args: string[], own: NodeJS.ProcessEnv) => {
    // On Windows not in its own folder: a folder that a process stands in cannot be removed there.
    const [self, ...rest] = selfCommand(), p = process.platform === "win32"
      ? spawnDetached(self!, [...rest, RUN_COMMAND, String(LIFE_S), dir, bin, ...args], { cwd: placeOf(env()), env: own, stdio: "ignore", windowsHide: true })
      : spawn("/bin/sh", ["-c", SCRIPT, "shikigami-run", dir, bin, ...args], { cwd: join(dir, "empty"), env: own, detached: true, stdio: "ignore" });
    p.on("error", () => {});
    if (p.pid === undefined) { rmSync(dir, { recursive: true, force: true }); throw new NotStarted("start"); }
    writeFileSync(join(dir, "pid"), String(p.pid), { mode: 0o600 });
    p.unref();
    return { id };
  };
  const begin = (id: string, dir: string, e: NodeJS.ProcessEnv, ai: Ai, other: Other, prompt: string, schema: string | undefined, how: { session?: string; from?: string; keep?: boolean; pictures?: string[] }, what: Feature, picked?: string) => {
    const bin = SERVED[ai.id] ? "curl" : programOf(ai.id, e);
    if (bin === null) throw new NotStarted("start");
    // Pictures go in with the prompt as images, where the AI takes them that way; the others are told they see none.
    const pictures = ai.id === "claude" ? (how.pictures ?? []) : [];
    let ready: ReturnType<Other["ready"]>;
    try { ready = other.ready(bin, e, ai, pictures); } catch { throw new NotStarted("start"); }
    if (ready === null) { noteOld(env(), ai.id, bin); throw new NotStarted("old"); }
    forgetOld(env());
    tidy(e);
    mkdirSync(join(dir, "empty"), { recursive: true, mode: 0o700 });
    const native = ai.id === "agy";
    if (native) {
      const stamp = join(agyHome(e), "last-clean");
      if (!existsSync(stamp) || Date.now() - statSync(stamp).mtimeMs > DAY) {
        writeFileSync(stamp, "", { mode: 0o600 });
        cleanAgy(e);
      }
      if (how.session) {
        if (!agyId(how.session)) throw new NotStarted("start");
        ready.args.push("--conversation", how.session);
        writeFileSync(join(dir, "resume"), how.session, { mode: 0o600 });
      }
      if (how.session || how.keep) writeFileSync(join(dir, "keep"), "");
      // agy 1.6.7 can report SUCCESS with plain text for --json-schema.
      // Use the shared prompt and remember that the caller expects JSON.
      if (schema) writeFileSync(join(dir, "schema.json"), schema, { mode: 0o600 });
    }
    // What was said before is told again as text: its pictures are not sent a second time.
    const before = (!native && how.from ? text(join(dirOf(how.from), "talk")) + "\n\nYour answer was:\n" + look(how.from).reply + "\n\nNow go on with this:\n" : "").replaceAll(PICTURE_SEEN, "[picture, not visible to you]");
    const all = pictures.length ? before + prompt : (before + prompt).replaceAll(PICTURE_SEEN, "[picture, not visible to you]"), asked = schema ? all + "\n\nAnswer with one JSON value and nothing else. It has to fit this JSON schema:\n" + schema : all;
    writeFileSync(join(dir, "ai"), JSON.stringify({ id: ai.id, ...(ai.model ? { model: ai.model } : {}) } satisfies Ai), { mode: 0o600 });
    if (ai.light) writeFileSync(join(dir, "light"), ai.light, { mode: 0o600 });
    if (picked) writeFileSync(join(dir, "picked"), picked, { mode: 0o600 });
    writeFileSync(join(dir, "for"), what, { mode: 0o600 });
    if (!native && (how.keep || how.from)) writeFileSync(join(dir, "talk"), all, { mode: 0o600 });
    writeFileSync(join(dir, "prompt"), other.body ? other.body(asked, ai, pictures) : asked, { mode: 0o600 });
    for (const f of ["out", "err"]) writeFileSync(join(dir, f), "", { mode: 0o600 });
    return go(id, dir, bin, ready.args, ready.env);
  };
  return (...args: string[]): any => {
    const [op, first] = args, end = args.indexOf("--"), flag = (f: string) => { const i = args.indexOf(f); return i >= 0 && i < end ? args[i + 1] : undefined; };
    if (op === "status" || op === "result") return look(first!);
    if (op === "cancel") {
      const r = look(first!), dir = dirOf(first);
      if (r.state !== "running") return r;
      writeFileSync(join(dir, "cancelled"), "", { mode: 0o600 });
      const pid = Number(text(join(dir, "pid")));
      try { process.kill(process.platform === "win32" ? pid : -pid, "SIGKILL"); } catch { /* over already */ }
      rmSync(join(dir, "prompt"), { force: true });
      return look(first!);
    }
    if (op === "drop") {
      const last = look(first!);
      if (last.state !== "running") {
        // An older run and a continuation share the same native conversation.
        // A cancellation or a failed resume may omit the session from the public status.
        const session = last.host === "agy" && (text(join(dirOf(first), "resume")) || text(join(dirOf(first), "conversation")));
        if (session) {
          const runs = join(placeOf(env()), "runs");
          const shared = readdirSync(runs).some(d => d !== first &&
            ["conversation", "resume"].some(f => text(join(runs, d, f)) === session));
          if (!shared) cleanAgy(env(), session);
        }
        remove(dirOf(first));
      }
      return { id: first };
    }
    if ((op !== "spawn" && op !== "resume") || end < 0) throw Error("Unknown command");
    try { return begun(op, first!, args, end, flag); } catch (e) { if (e instanceof NotStarted) lately("ai", env()); throw e; }
  };
  function begun(op: string, first: string, args: string[], end: number, flag: (f: string) => string | undefined) {
    const id = flag("--run-id"), prompt = args.slice(end + 1).join(" "), schema = flag("--schema");
    /** Every value of a flag that may be said more than once, before the text. */
    const each = (f: string) => args.slice(0, end).flatMap((a, i) => (a === f ? [args[i + 1]] : []));
    if (id === undefined) throw Error("--run-id is missing");
    const what = featureOf(flag("--for"));
    const pictures = each("--picture");
    if (op === "spawn") return start(id, prompt, { what, keep: args.slice(0, end).includes("--keep"), light: args.slice(0, end).includes("--light"), spare: args.slice(0, end).includes("--spare"), ...(schema ? { schema } : {}), ...(pictures.length ? { pictures } : {}) });
    const before = look(first);
    if (before.state !== "ended" || !("session" in before)) throw Error("Nothing to go on with");
    return start(id, prompt, { what, session: before.session as string, from: first, ...(pictures.length ? { pictures } : {}) });
  }
}
/** Windows removes no file that is still open, and the last processes of a run may need a moment to go. */
function remove(dir: string): void {
  for (let left = process.platform === "win32" ? 20 : 0; ; left--) try { return rmSync(dir, { recursive: true, force: true }); } catch (error) { if (left <= 0) throw error; Bun.sleepSync(100); }
}
/** Texts of others are kept no longer than they are needed. */
function tidy(env: NodeJS.ProcessEnv): void {
  const old = (path: string, ms: number) => { try { return Date.now() - statSync(path).mtimeMs > ms; } catch { return false; } };
  const runs = join(placeOf(env), "runs"), sessions = join(placeOf(env), "codex", "sessions");
  try { for (const f of readdirSync(runs)) if (old(join(runs, f), DAY)) rmSync(join(runs, f), { recursive: true, force: true }); } catch { /* none yet */ }
  try { for (const f of readdirSync(sessions, { recursive: true }) as string[]) if (f.endsWith(".jsonl") && old(join(sessions, f), 2 * DAY)) rmSync(join(sessions, f), { force: true }); } catch { /* none yet */ }
}
export const confined = confinedRuns();

/** slow: no answer in time. */
export type Refusal = RunTrouble | "slow" | "stopped";
export type Answer = { ok: true; text: string; /** The small model said it. */ light?: true } | { ok: false; why: Refusal };
export type Asker = (prompt: string, schema: object, signal: AbortSignal) => Promise<Answer>;
/** One question that is waited for. Nothing of it stays on the disk. light: for sorting and finding. An account that may not use the small model gets its own, and the small one is tried again the next day. */
export function asking(run = confined, patienceMs = 5 * 60_000, light = false, what: Feature = "other"): Asker {
  let without = 0;
  const ask = async (prompt: string, schema: object, signal: AbortSignal, light: boolean, refused = 0): Promise<Answer> => {
    if (signal.aborted) return { ok: false, why: "stopped" };
    const id = randomUUID(), until = Date.now() + patienceMs;
    try { run("spawn", "--run-id", id, "--for", what, ...(light ? ["--light"] : []), "--schema", JSON.stringify(schema), "--", prompt); } catch (e) { return { ok: false, why: troubleOf(e) }; }
    try {
      for (;;) {
        const r = run("result", id);
        if (r.state === "ended") return { ok: true, text: r.reply, ...(r.light ? { light: true as const } : {}) };
        // The model that the user picked may not be used: the usual one is asked, which is not refused this way again.
        if (r.state !== "running" && r.refused && refused < 2) return ask(prompt, schema, signal, light, refused + 1);
        if (r.state !== "running" && r.light && r.trouble === "model") { without = Date.now() + DAY; break; }
        if (r.state !== "running") return { ok: false, why: r.trouble ?? "failed" };
        if (signal.aborted || Date.now() > until) { run("cancel", id); return { ok: false, why: signal.aborted ? "stopped" : "slow" }; }
        await Bun.sleep(300);
      }
    } finally { try { run("drop", id); } catch { /* gone already */ } }
    return ask(prompt, schema, signal, false);
  };
  return (prompt, schema, signal) => ask(prompt, schema, signal, light && Date.now() >= without);
}
/** For the daily report, dates, mail and whose a message is. */
export const sorter = (what: Feature, run = confined, patienceMs?: number): Asker => asking(run, patienceMs, true, what);
/** Whether the AI answers at all, with nothing of the user in it. Tells a text that breaks the answer from an AI that is out of order. */
export const TRIAL = 'This is a test. Answer with {"ok":true} and nothing else.';
export const answers = (ask: Asker, signal: AbortSignal = new AbortController().signal): Promise<Answer> =>
  ask(TRIAL, { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false }, signal);
