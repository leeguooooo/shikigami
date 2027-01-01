// How the AIs other than Codex are held to answering: no tools at all, so that nothing somebody else wrote can make them do
// something. Each is started without the user's instructions, hooks, skills and MCP servers, and an answer after any use of
// a tool is not used. An AI for which that cannot be had is not here: Grok Build and Gemini CLI, which bring the user's MCP
// servers along or could not be tried. They can be reached through magpie, where a request has no tools.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { agyEnv, opencodeSettings, placeOf, SERVED, type Ai, type AiId } from "./ai.ts";
import { plus, used, type Allowance } from "./ai-use.ts";
import type { Told } from "./confined.ts";

type Env = NodeJS.ProcessEnv;
export interface Other {
  /** The arguments and the environment; null when this version cannot be confined. pictures: files that go with the prompt as images, where it takes them that way; the tool list does not change. */
  ready(bin: string, env: Env, ai: Ai, pictures?: string[]): { args: string[]; env: Env } | null;
  /** What goes in, when it is not the prompt itself. */
  body?(prompt: string, ai: Ai, pictures?: string[]): string;
  read(out: string): Told;
}

/** Without what tells a program that it runs inside another session. */
export const bare = (env: Env, more: Env = {}): Env => ({ ...Object.fromEntries(Object.entries(env).filter(([k]) => !/^(?:CLAUDECODE$|CLAUDE_CODE_(?:ENTRYPOINT|SSE_PORT|SESSION|CHILD|REMOTE)|AGENT_|OCS_|REX_)/.test(k))), ...more });
const helps = new Map<string, string>();
/** Its own help, asked once for each version of it. */
function help(bin: string, env: Env, ...args: string[]): string {
  const s = statSync(bin), key = [realpathSync(bin), s.size, s.mtimeMs, ...args].join(" "), had = helps.get(key);
  if (had !== undefined) return had;
  const r = spawnSync(bin, args, { env, encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "pipe"] }), got = r.status === 0 ? r.stdout + r.stderr : "";
  if (got !== "") helps.set(key, got);
  return got;
}
const knows = (text: string, flags: readonly string[]) => flags.every((f) => new RegExp("(?:^|[\\s,])" + f + "(?![\\w-])", "m").test(text));
/** The small one for this run, else the one the user picked, else none: then it takes the one in its own settings. */
const model = (ai: Ai): string[] => { const m = ai.light ?? ai.model; return m ? ["--model", m] : []; };
const nothing = (): Told => ({ reply: "", done: false, acted: false, errors: "" });
const lines = (out: string): any[] => out.split("\n").flatMap((l) => { try { const x = JSON.parse(l); return x !== null && typeof x === "object" ? [x] : []; } catch { return []; } });
/** Other models like to think aloud and to put JSON in a block. */
export function plainReply(text: string): string {
  const t = text.replace(/^\s*<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/i, "").trim();
  return /^```(?:json)?[^\S\n]*\n([\s\S]*?)\n?```$/i.exec(t)?.[1]?.trim() ?? t;
}
const words = (x: unknown): string => (typeof x === "string" ? x : JSON.stringify(x ?? "")).replaceAll("\\", "");

export const CLAUDE = ["--safe-mode", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--no-chrome"];
/** What Claude calls a picture file, by what shikigami named it. */
const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
/** The fullest of the windows it tells of. */
function allowanceIn(x: any): Allowance | undefined {
  const all = [x, ...Object.values(x?.unifiedWindows ?? {})].flatMap((w: any) => (typeof w?.utilization === "number" && typeof w.resetsAt === "number" ? [{ used: w.utilization, until: w.resetsAt * 1000 }] : []));
  return all.sort((a, b) => b.used - a.used)[0];
}
const claude: Other = {
  ready(bin, env, ai, pictures) {
    const own = bare(env), text = help(bin, own, "--help");
    if (!knows(text, [...CLAUDE, "--tools", "--output-format"])) return null;
    // With pictures, they go in as messages in a stream; a version without that way in gets none, and says so.
    const stream = (pictures?.length ?? 0) > 0;
    if (stream && !knows(text, ["--input-format"])) return null;
    return { args: ["-p", ...model(ai), ...CLAUDE, "--tools", "", ...(stream ? ["--input-format", "stream-json"] : []), "--output-format", "stream-json", "--verbose"], env: own };
  },
  // The prompt as one user message: its text, then the pictures in order.
  body(prompt, _ai, pictures) {
    if (!pictures?.length) return prompt;
    return JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: prompt }, ...pictures.map((p) => ({ type: "image", source: { type: "base64", media_type: MIME[p.slice(p.lastIndexOf("."))] ?? "image/png", data: readFileSync(p).toString("base64") } }))] } }) + "\n";
  },
  read(out) {
    const t = nothing();
    let told = false;
    for (const e of lines(out)) {
      // It says itself what it was given.
      if (e.type === "system" && e.subtype === "init") { told = true; if (!Array.isArray(e.tools) || e.tools.length > 0 || (e.mcp_servers?.length ?? 0) > 0) t.acted = true; }
      if (e.type === "assistant" && Array.isArray(e.message?.content) && e.message.content.some((c: any) => /tool_use/.test(String(c?.type)))) t.acted = true;
      if (e.type === "rate_limit_event") t.allowance = allowanceIn(e.rate_limit_info) ?? t.allowance;
      if (e.type === "result") {
        const u = e.usage; // what was read from the cache is told apart
        t.used = used(typeof u?.input_tokens === "number" ? u.input_tokens + (u.cache_creation_input_tokens ?? 0) : undefined, 0, u?.output_tokens);
        if (t.used) t.used.read = u.cache_read_input_tokens ?? 0;
        if (e.is_error === false && e.subtype === "success" && typeof e.result === "string") { t.reply = plainReply(e.result); t.done = told; }
        else t.errors += words(e.result ?? e.errors ?? e.subtype) + "\n";
      }
    }
    return t;
  },
};

export const agyId = (id: unknown): id is string => typeof id === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);

// agy 1.6.7 lists the global catalog even for an agent with no tools. Strict
// alone still allows search_web. Omit default components and allow no tools
// before giving it text. Rejecting unexpected steps only guards the answer.
const AGY = ["--agent", "--settings", "--no-server", "--disable-slash-commands", "--input-format", "--output-format", "--sandbox", "--conversation", "--model"];
const agy: Other = {
  ready(bin, env, ai) {
    const own = agyEnv(env);
    if (!knows(help(bin, own, "--help"), AGY)) return null;
    const dir = join(own.HOME, ".gemini", "config", "agents");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = join(dir, "shikigami-reply.md"), part = file + "." + process.pid + ".part";
    writeFileSync(part, `---
name: shikigami-reply
description: Draft text for Shikigami.
excludeDefaultComponents: true
tools: []
---
Answer in text only. Follow the requested output format.
`, { mode: 0o600 });
    renameSync(part, file);
    return { env: own, args: ["--no-server", "--sandbox", "--agent", "shikigami-reply", "--disable-slash-commands",
      ...model(ai),
      "--settings", JSON.stringify({ toolPermission: "strict", agentMode: "" }),
      "--input-format", "stream-json", "--output-format", "stream-json"] };
  },
  body: (prompt) => JSON.stringify({ event: "user", message: { content: prompt } }) + "\n",
  read(out) {
    const t = nothing();
    let strict = false, answered = false, ended = false;
    for (const line of out.split("\n")) {
      if (!line.trim()) continue;
      let e;
      try { e = JSON.parse(line); } catch { t.acted = true; break; }
      if (ended) { t.acted = true; break; }
      if (e?.event === "init" && !strict && e.init?.permission_mode === "strict" && e.init.agent === "shikigami-reply" && agyId(e.conversation_id)) {
        strict = true;
        t.session = e.conversation_id;
      }
      else if (e?.event === "step_update" && strict) {
        const step = e.step_update;
        if ((step?.conversation_id && step.conversation_id !== t.session) || !["user_input", "agent_response", "checkpoint", "system_message"].includes(step?.step_type)) t.acted = true;
        if (step?.step_type === "agent_response" && step.state === "DONE") answered = true;
      } else if (e?.event === "result") {
        ended = true;
        const r = e.result, u = r?.usage;
        t.used = used(u?.input_tokens, u?.cache_read_tokens, u?.output_tokens);
        if (strict && answered && r?.conversation_id === t.session && r?.status === "SUCCESS" && !r.error && typeof r.response === "string") {
          t.reply = plainReply(r.response);
          t.done = t.reply !== "";
        } else t.errors = words(r?.error);
      } else t.acted = true;
    }
    return t.acted ? { ...t, done: false, reply: "" } : t;
  },
};

const PI = ["--no-tools", "--no-extensions", "--no-skills", "--no-prompt-templates", "--no-context-files", "--no-session"];
const pi: Other = {
  ready(bin, env, ai) {
    const own = bare(env), text = help(bin, own, "--help");
    if (!knows(text, [...PI, "--mode"])) return null;
    // Versions without MCP and without trusted projects have nothing to switch off there.
    return { args: ["-p", "--mode", "json", ...model(ai), ...PI, ...["--no-mcp", "--no-approve"].filter((f) => knows(text, [f]))], env: own };
  },
  read(out) {
    const t = nothing();
    for (const e of lines(out)) {
      if (/^tool_/.test(String(e.type))) t.acted = true;
      if (e.type !== "message_end" || e.message?.role !== "assistant") continue;
      const parts = (Array.isArray(e.message.content) ? e.message.content : []) as any[];
      if (parts.some((c) => /tool/i.test(String(c?.type)))) t.acted = true;
      const u = e.message.usage, now = used(typeof u?.input === "number" ? u.input + (u.cacheWrite ?? 0) : undefined, 0, u?.output);
      t.used = plus(t.used, now && { ...now, read: u.cacheRead ?? 0 });
      if (e.message.stopReason === "stop") { t.reply = plainReply(parts.filter((c) => c?.type === "text").map((c) => c.text).join("")); t.done = true; }
      else t.errors += words(e.message.errorMessage ?? e.message.stopReason) + "\n";
    }
    return t;
  },
};

const NOTHING = { "*": "deny" };
/** Of the user's settings only the model and where it is. */
export function opencodeOwn(texts: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const text of texts) {
    let all: any;
    try { all = Bun.JSONC.parse(text); } catch { continue; }
    if (all === null || typeof all !== "object") continue;
    for (const k of ["model", "small_model", "provider", "providers", "disabled_providers", "enabled_providers"]) if (all[k] !== undefined) out[k] = all[k];
  }
  return { ...out, permission: NOTHING, share: "disabled", autoupdate: false };
}
const opencode: Other = {
  ready(bin, env, ai) {
    // An older one shares a server with the user's own settings.
    if (!knows(help(bin, bare(env), "run", "--help"), ["--standalone", "--format", "--archived"])) return null;
    const home = join(placeOf(env), "opencode"), dir = join(home, "opencode"), at = join(dir, "opencode.json"), part = at + "." + process.pid + ".part";
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(part, JSON.stringify(opencodeOwn(opencodeSettings(env).flatMap((f) => { try { return [readFileSync(f, "utf8")]; } catch { return []; } }))), { mode: 0o600 });
    renameSync(part, at);
    const own = Object.fromEntries(Object.entries(bare(env)).filter(([k]) => !k.startsWith("OPENCODE_") || k === "OPENCODE_API_KEY"));
    return { args: ["run", "--standalone", "--archived", ...model(ai), "--format", "json"], env: { ...own, XDG_CONFIG_HOME: home, OPENCODE_DISABLE_CLAUDE_CODE: "1" } };
  },
  read(out) {
    const t = nothing();
    for (const e of lines(out)) {
      if (/tool/.test(String(e.type)) || /tool/.test(String(e.part?.type)) || e.part?.reason === "tool-calls") t.acted = true;
      if (e.type === "text" && typeof e.part?.text === "string") t.reply += e.part.text;
      if (e.type === "step_finish") {
        const u = e.part?.tokens, now = used(typeof u?.input === "number" ? u.input + (u.cache?.write ?? 0) : undefined, 0, typeof u?.output === "number" ? u.output + (u.reasoning ?? 0) : undefined);
        t.used = plus(t.used, now && { ...now, read: u.cache?.read ?? 0 });
      }
      if (e.type === "step_finish" && e.part?.reason === "stop") t.done = true;
      if (e.type === "error") t.errors += words(e.error) + "\n";
    }
    t.reply = plainReply(t.reply);
    return t;
  },
};

/** A server on this Mac. curl posts the text and nothing else; there is no tool in the request that could be used. */
const server = (id: AiId): Other => ({
  ready: (_, env) => ({ args: ["-sS", "--noproxy", "*", "--max-time", "590", "-H", "content-type: application/json", "--data-binary", "@-", SERVED[id]!.at + SERVED[id]!.ask], env: bare(env) }),
  // Ollama cuts a long text off without a word unless it is given the room.
  body: (prompt, ai) => JSON.stringify({ model: ai.model, stream: false, messages: [{ role: "user", content: prompt }], ...(id === "ollama" ? { options: { num_ctx: 32_768 } } : {}) }),
  read(out) {
    const t = nothing();
    let x: any;
    try { x = JSON.parse(out); } catch { return t; }
    const m = x?.message ?? x?.choices?.[0]?.message;
    if (m?.tool_calls?.length > 0) t.acted = true;
    if (typeof m?.content === "string") { t.reply = plainReply(m.content); t.done = x.done === true || x.choices?.[0]?.finish_reason === "stop"; }
    t.used = used(x?.prompt_eval_count, 0, x?.eval_count) ?? used(x?.usage?.prompt_tokens, x?.usage?.prompt_tokens_details?.cached_tokens, x?.usage?.completion_tokens);
    if (x?.error) t.errors = words(x.error);
    return t;
  },
});

export const OTHERS: Record<Exclude<AiId, "codex">, Other> = { claude, pi, opencode, agy, ollama: server("ollama"), lmstudio: server("lmstudio"), magpie: server("magpie") };
