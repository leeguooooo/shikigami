// Lark / Feishu messages through lark-cli: the ChatSource the wake poller reads (src/wake.ts), and the
// Lark-only pieces of `shikigami lark …` (reactions, the external-send plugin, the PostToolUse hook).
import { spawn } from "node:child_process";
import { closeSync, existsSync, openSync, readSync, realpathSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { homedir } from "node:os";
import type { ChatError, ChatPlatform, ChatResult, ChatSource, CliResult, CliRun, Identity, Message } from "../types.ts";
import { platformDir, wakeNote, type NoteText, type WakeState, type Watch } from "../../wake.ts";
import { localTime } from "../../local-time.ts";
import { LARK_CAPABILITIES } from "./tasks.ts";
import { recordCall } from "./sent-log.ts";

export const LARK_SENDER = "lark";
export const MESSAGE_ID_RE = /^om_[A-Za-z0-9]{1,128}$/;
export const CHAT_ID_RE = /^oc_[A-Za-z0-9]{1,128}$/;
export const THREAD_ID_RE = /^omt_[A-Za-z0-9]{1,128}$/;

// The wake core's types under the names the Lark code has always used.
export type LarkIdentity = Identity;
export type LarkWatch = Watch;
export type LarkState = WakeState;
export type LarkMessage = Message;
export type LarkResult = CliResult;
export type LarkRun = CliRun;
export type LarkError = ChatError;
export type LarkJson = { ok: true; data: Record<string, unknown>; identity?: string } | { ok: false; error: LarkError };
export { localTime as larkTime };
export const LARK_DEFAULT_TTL_MS = 24 * 3_600_000;
export const LARK_DEFAULT_INTERVAL_S = 5;
/** The default before 0.14.3 and in OCS. A running poller's record does not say whether someone chose it. */
export const LARK_OLD_INTERVAL_S = 20;
/** OCS_HOME/lark: the Lark poller's state, log and pid record. */
export const larkDir = (env: NodeJS.ProcessEnv = process.env) => platformDir(env, "lark");
export const larkNote = (message: Message, watch: Watch, inThread: boolean, T: NoteText) => wakeNote(message, watch, inThread, T, LARK_CHAT);

/** Every reaction emoji_type Lark accepts (open.feishu.cn, im-v1 message-reaction emojis-introduce; 182 types). Case matters. */
export const LARK_EMOJI_TYPES: ReadonlySet<string> = new Set([
  "OK", "THUMBSUP", "THANKS", "MUSCLE", "FINGERHEART", "APPLAUSE", "FISTBUMP", "JIAYI", "DONE", "SMILE", "BLUSH",
  "LAUGH", "SMIRK", "LOL", "FACEPALM", "LOVE", "WINK", "PROUD", "WITTY", "SMART", "SCOWL", "THINKING", "SOB", "CRY",
  "ERROR", "NOSEPICK", "HAUGHTY", "SLAP", "SPITBLOOD", "TOASTED", "GLANCE", "DULL", "INNOCENTSMILE", "JOYFUL", "WOW",
  "TRICK", "YEAH", "ENOUGH", "TEARS", "EMBARRASSED", "KISS", "SMOOCH", "DROOL", "OBSESSED", "MONEY", "TEASE",
  "SHOWOFF", "COMFORT", "CLAP", "PRAISE", "STRIVE", "XBLUSH", "SILENT", "WAVE", "WHAT", "FROWN", "SHY", "DIZZY",
  "LOOKDOWN", "CHUCKLE", "WAIL", "CRAZY", "WHIMPER", "HUG", "BLUBBER", "WRONGED", "HUSKY", "SHHH", "SMUG", "ANGRY",
  "HAMMER", "SHOCKED", "TERROR", "PETRIFIED", "SKULL", "SWEAT", "SPEECHLESS", "SLEEP", "DROWSY", "YAWN", "SICK",
  "PUKE", "BETRAYED", "HEADSET", "EatingFood", "MeMeMe", "Sigh", "Typing", "Lemon", "Get", "LGTM", "OnIt",
  "OneSecond", "VRHeadset", "YouAreTheBest", "SALUTE", "SHAKE", "HIGHFIVE", "UPPERLEFT", "ThumbsDown", "SLIGHT",
  "TONGUE", "EYESCLOSED", "RoarForYou", "CALF", "BEAR", "BULL", "RAINBOWPUKE", "ROSE", "HEART", "PARTY", "LIPS",
  "BEER", "CAKE", "GIFT", "CUCUMBER", "Drumstick", "Pepper", "CANDIEDHAWS", "BubbleTea", "Coffee", "Yes", "No", "OKR",
  "CheckMark", "CrossMark", "MinusOne", "Hundred", "AWESOMEN", "Pin", "Alarm", "Loudspeaker", "Trophy", "Fire",
  "BOMB", "Music", "XmasTree", "Snowman", "XmasHat", "FIREWORKS", "2022", "REDPACKET", "FORTUNE", "LUCK",
  "FIRECRACKER", "StickyRiceBalls", "HEARTBROKEN", "POOP", "StatusFlashOfInspiration", "18X", "CLEAVER", "Soccer",
  "Basketball", "GeneralDoNotDisturb", "Status_PrivateMessage", "GeneralInMeetingBusy", "StatusReading",
  "StatusInFlight", "GeneralBusinessTrip", "GeneralWorkFromHome", "StatusEnjoyLife", "GeneralTravellingCar",
  "StatusBus", "GeneralSun", "GeneralMoonRest", "MoonRabbit", "Mooncake", "JubilantRabbit", "TV", "Movie", "Pumpkin",
  "BeamingFace", "Delighted", "ColdSweat", "FullMoonFace", "Partying", "GoGoGo", "ThanksFace", "SaluteFace", "Shrug",
  "ClownFace", "HappyDragon",
]);

/** A Lark emoji_type that differs from `input` only in case (for "did you mean"); null when there is none. */
export function larkEmojiTypeLike(input: string): string | null {
  const lower = input.toLowerCase();
  return [...LARK_EMOJI_TYPES].find((e) => e.toLowerCase() === lower) ?? null;
}




export function parseLarkJson(result: LarkResult): LarkJson {
  for (const text of [result.stdout, result.stderr]) {
    const start = text.indexOf("{");
    if (start < 0) continue;
    try {
      const parsed = JSON.parse(text.slice(start)) as { ok?: boolean; identity?: string; data?: Record<string, unknown>; error?: Partial<LarkError> };
      if (parsed.ok === true) return typeof parsed.identity === "string" ? { ok: true, data: parsed.data ?? {}, identity: parsed.identity } : { ok: true, data: parsed.data ?? {} };
      if (parsed.ok === false) {
        const e = parsed.error ?? {};
        return { ok: false, error: { type: String(e.type ?? "unknown"), subtype: String(e.subtype ?? ""), message: String(e.message ?? ""), exit: result.code, code: typeof (e as { code?: unknown }).code === "number" ? (e as { code: number }).code : undefined } };
      }
    } catch { /* not JSON; try the other stream */ }
  }
  const detail = (result.stderr || result.stdout).trim().split("\n").slice(-3).join(" ").slice(0, 300);
  return { ok: false, error: { type: result.code === null ? "timeout" : "unknown", subtype: "", message: detail || "exit " + String(result.code), exit: result.code } };
}

const listArgs = (as: Identity) => ["--as", as, "--order", "asc", "--page-all", "--page-limit", "5", "--no-reactions", "--format", "json"];

function result<T>(parsed: LarkJson, value: (data: Record<string, unknown>) => T): ChatResult<T> {
  return parsed.ok ? { ok: true, value: value(parsed.data) } : { ok: false, error: parsed.error };
}

/** Reads Lark chats through lark-cli (`im +messages-mget`, `chats get`, `+chat-messages-list`, `+threads-messages-list`). */
export function larkChatSource(run: CliRun): ChatSource {
  return {
    lookup: async (as, ids) =>
      result(parseLarkJson(await run(["im", "+messages-mget", "--as", as, "--message-ids", ids.join(","), "--format", "json"])),
        (d) => (d.messages as Message[] | undefined) ?? []),
    chatMode: async (as, chat) =>
      result(parseLarkJson(await run(["im", "chats", "get", "--as", as, "--params", JSON.stringify({ chat_id: chat }), "--format", "json"])),
        (d) => (d.chat_mode === "p2p" ? "p2p" : "group")),
    listChat: async (as, chat, start) =>
      result(parseLarkJson(await run(["im", "+chat-messages-list", "--chat-id", chat, "--start", start, ...listArgs(as)])),
        (d) => ({ messages: (d.messages as Message[] | undefined) ?? [], hasMore: d.has_more === true })),
    listThread: async (as, thread) =>
      result(parseLarkJson(await run(["im", "+threads-messages-list", "--thread", thread, ...listArgs(as)])),
        (d) => (d.messages as Message[] | undefined) ?? []),
  };
}

/** What people call this chat: the group's name, or the other person's in a direct chat. Null when Lark does not say. */
export async function chatName(run: LarkRun, as: Identity, chat: string, self: () => Promise<string | undefined>): Promise<string | null> {
  const info = parseLarkJson(await run(["im", "chats", "get", "--as", as, "--params", JSON.stringify({ chat_id: chat }), "--format", "json"]));
  if (!info.ok) return null;
  if (typeof info.data.name === "string" && info.data.name.trim() !== "") return info.data.name.trim();
  if (info.data.chat_mode !== "p2p") return null;
  // A direct chat has no name; its messages carry the sender's.
  const me = await self();
  const listed = parseLarkJson(await run(["im", "+chat-messages-list", "--chat-id", chat, "--as", as, "--order", "desc", "--page-size", "50", "--no-reactions", "--format", "json"]));
  if (me === undefined || !listed.ok) return null;
  return ((listed.data.messages as LarkMessage[] | undefined) ?? []).find((m) => m.sender?.id !== undefined && m.sender.id !== me && m.sender.name)?.sender?.name ?? null;
}

export const LARK_CHAT: ChatPlatform = {
  id: "lark",
  name: "Lark",
  ids: { message: MESSAGE_ID_RE, chat: CHAT_ID_RE, thread: THREAD_ID_RE },
  capabilities: LARK_CAPABILITIES,
  replyCommand: (message, inThread) =>
    "shikigami lark reply -- --message-id " + String(message.message_id) + (inThread ? " --reply-in-thread" : "") + " --text '…'",
  source: larkChatSource,
};

/** lark-cli path: $OCS_LARK_CLI, else PATH, else the usual install dirs (launchd gives a bare PATH). */
export function larkCliPath(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.OCS_LARK_CLI;
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) && (process.platform !== "win32" || /\.exe$/i.test(explicit)) ? explicit : null;
  const dirs = [...(env.PATH ?? "").split(delimiter), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  for (const dir of dirs) {
    if (dir === "") continue;
    if (process.platform === "win32") {
      // The npm wrapper is a .cmd file. Invoke its native payload directly.
      for (const path of [join(dir,"lark-cli.exe"),join(dir,"node_modules","@larksuite","cli","bin","lark-cli.exe")])
        if (existsSync(path)) return path;
      continue;
    }
    const candidate = join(dir, "lark-cli");
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/** lark-cli is a `#!/usr/bin/env node` script: under launchd/systemd (bare PATH) node must be found next to it. */
export function larkChildEnv(bin: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const dirs = [...(env.PATH ?? "").split(delimiter), dirname(bin), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  return { ...env, PATH: [...new Set(dirs.filter((d) => d !== ""))].join(delimiter) };
}

/** The program that does the work, behind the scripts that may stand in front of it: lark-cli-ext's shim and npm's node
 * script. Each of them starts one more process, and on-call reads every few seconds. A plain send keeps the way through
 * the shim, which resends to external groups. */
export function larkCliDirect(bin: string, args: readonly string[], env: NodeJS.ProcessEnv = process.env): string {
  if (process.platform === "win32" || (args[0] === "im" && args[1] === "+messages-send")) return bin;
  try {
    let real: string | undefined = bin;
    if (isShim(bin)) real = (larkChildEnv(bin, env).PATH ?? "").split(delimiter).map((d) => join(d, "lark-cli")).find((p) => existsSync(p) && !isShim(p));
    if (real === undefined) return bin;
    const script = realpathSync(real), native = join(dirname(script), "..", "bin", "lark-cli");
    return script.endsWith(join("@larksuite", "cli", "scripts", "run.js")) && existsSync(native) ? native : real;
  } catch { return bin; }
}
function isShim(path: string): boolean {
  const fd = openSync(path, "r"), head = Buffer.alloc(256);
  try { return head.toString("utf8", 0, readSync(fd, head)).includes("# lark-cli-ext shim"); } finally { closeSync(fd); }
}

export function larkCliRunner(bin: string, env: NodeJS.ProcessEnv, timeoutMs = 60_000): LarkRun {
  const childEnv = larkChildEnv(bin, env);
  return (args) => new Promise((resolve) => {
    if(process.platform==="win32"&&!/\.exe$/i.test(bin)){resolve({code:2,stdout:"",stderr:"Native lark-cli.exe required"});return;}
    if (args.some((v,i)=>v==="--as=bot" || (v==="--as" && args[i+1]==="bot"))) {
      resolve({code:2,stdout:"",stderr:"Shikigami requires the signed-in user"});
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const child = spawn(larkCliDirect(bin, args, env), [...args], { windowsHide:true, env: childEnv, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => { child.kill("SIGTERM"); finish(null); }, timeoutMs);
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 127) recordCall(env, args, stdout + stderr);
      resolve({ code, stdout, stderr });
    };
    child.stdout.on("data", (chunk: Buffer) => { if (stdout.length < 8_000_000) stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk: Buffer) => { if (stderr.length < 1_000_000) stderr += chunk.toString("utf8"); });
    child.on("error", (error) => { stderr += String(error); finish(127); });
    child.on("close", (code) => finish(code));
  });
}

// Lark open-API codes that mean "refused because the target is an external person / external group":
// 230038 cross-tenant p2p, 230027 external group send, 232033 create/manage external chat.
export const EXTERNAL_CHAT_CODES = new Set([230038, 230027, 232033]);
export function isExternalChatError(json: LarkJson): boolean {
  return json.ok === false && json.error.code !== undefined && EXTERNAL_CHAT_CODES.has(json.error.code);
}

/** lark-cli-ext (the external-send plugin) path: $OCS_LARK_EXT, else PATH, else the usual install dirs. */
export function larkExtPath(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.OCS_LARK_EXT;
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) && (process.platform !== "win32" || /\.exe$/i.test(explicit)) ? explicit : null;
  const dirs = [...(env.PATH ?? "").split(delimiter), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  for (const dir of dirs) {
    if (dir === "") continue;
    const candidate = join(dir, process.platform==="win32"?"lark-cli-ext.exe":"lark-cli-ext");
    if (existsSync(candidate)) return candidate;
  }
  return null;
}
export function larkExtRunner(env: NodeJS.ProcessEnv = process.env, timeoutMs = 60_000): LarkRun | null {
  const bin = larkExtPath(env);
  return bin ? larkCliRunner(bin, env, timeoutMs) : null;
}

export interface HookText {
  reminder: (ids: string[], as: string) => string;
}

/**
 * PostToolUse hook for Claude Code: after a successful `lark-cli im +messages-send|+messages-reply` run
 * through the Bash tool, remind the agent that it can be woken by the reply. It never registers
 * anything itself: whether to wait for an answer (and when to stop) is the agent's call.
 * Returns the additional context, or null when the call is not a Lark send.
 */
export function larkHookContext(input: unknown, watched: ReadonlySet<string>, T: HookText): string | null {
  const sent = larkHookSends(input);
  const ids = sent?.ids.filter((id) => !watched.has(id)) ?? [];
  return sent === null || ids.length === 0 ? null : T.reminder(ids, sent.as);
}

/** The messages a Bash tool call sent through lark-cli; null when it is not a Lark send. */
export function larkHookSends(input: unknown): { ids: string[]; as: LarkIdentity } | null {
  const event = input as { tool_name?: unknown; tool_input?: { command?: unknown }; tool_response?: unknown };
  if (typeof event !== "object" || event === null || event.tool_name !== "Bash") return null;
  const command = event.tool_input?.command;
  if (typeof command !== "string" || !command.includes("lark-cli")) return null;
  if (!/\+messages-(?:send|reply)\b/.test(command) || /--dry-run\b/.test(command)) return null;
  const response = event.tool_response;
  // Claude sends { stdout, stderr }, Codex a tool-specific value: read the known text fields, else the whole value.
  let output = typeof response === "string" ? response
    : typeof response === "object" && response !== null
      ? [(response as { stdout?: unknown }).stdout, (response as { output?: unknown }).output].filter((v) => typeof v === "string").join("\n")
      : "";
  if (output === "" && response !== undefined) output = JSON.stringify(response).replace(/\\"/g, '"');
  if (!/"ok"\s*:\s*true/.test(output)) return null;
  const ids = [...new Set([...output.matchAll(/"message_id"\s*:\s*"(om_[A-Za-z0-9]{1,128})"/g)].map((m) => m[1]!))];
  return ids.length === 0 ? null : { ids, as: /"identity"\s*:\s*"bot"/.test(output) ? "bot" : "user" };
}
