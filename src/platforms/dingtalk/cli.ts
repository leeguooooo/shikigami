// `shikigami dingtalk …`: message wake for DingTalk on the shared command layer (src/wake-cli.ts).
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import type { Locale } from "../../i18n.ts";
import { sendMessages } from "../../i18n-send.ts";
import { apartIn, isMarked, noMark, outgoingArgs, unsureWho, wentBare } from "../../mark.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { WAKE_SPEC, stamp, wakeCommand, wakeCommands, type Sent, type WakeCli } from "../../wake-cli.ts";
import { platformDir } from "../../wake.ts";
import type { Goes } from "../oncall-gate.ts";
import { closedSessions } from "../side-faults.ts";
import type { CliRun } from "../types.ts";
import { DINGTALK_CHAT, DINGTALK_CHAT_RE, DINGTALK_MESSAGE_RE, dingtalkChatSource } from "./chat.ts";
import { deepFind, dwsPath, dwsRunner, listOf, parseDws } from "./dws.ts";
import { listenDingtalk } from "./events.ts";
import { toMessage } from "./normalize.ts";

export const DINGTALK_SPEC = WAKE_SPEC;

const names = {
  id: "dingtalk", name: { en: "DingTalk", zh: "钉钉", ja: "DingTalk", es: "DingTalk" }, cli: "dws",
  install: {
    en: "set OCS_DWS_CLI, or install it: https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
    zh: "设置 OCS_DWS_CLI，或安装：https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
    ja: "OCS_DWS_CLI を設定するか、インストールしてください: https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
    es: "define OCS_DWS_CLI o instálalo: https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
  },
  login: { en: "shikigami dingtalk connect", zh: "shikigami dingtalk connect", ja: "shikigami dingtalk connect", es: "shikigami dingtalk connect" },
  idHint: { en: "a DingTalk message id", zh: "钉钉消息号", ja: "DingTalk のメッセージ ID", es: "un identificador de mensaje de DingTalk" },
  passThrough: "dws chat +messages-send|+messages-reply",
};

/** The last messages that went out through here: whoever sent those is the user. */
const sentPath = (env: NodeJS.ProcessEnv) => join(platformDir(env, "dingtalk"), "sent.json");
function sentIds(env: NodeJS.ProcessEnv): string[] {
  try { const x: unknown = JSON.parse(readFileSync(sentPath(env), "utf8")); return Array.isArray(x) ? x.filter((v): v is string => typeof v === "string" && DINGTALK_MESSAGE_RE.test(v)) : []; } catch { return []; }
}
function noteSent(id: string, env: NodeJS.ProcessEnv): void {
  // Only a help for later: a message that went out is never reported as failed because of it.
  try { mkdirSync(platformDir(env, "dingtalk"), { recursive: true, mode: 0o700 }); writeFileSync(sentPath(env), JSON.stringify([...sentIds(env), id].slice(-5)), { mode: 0o600 }); } catch { /* next time */ }
}

/** get-self only promises the userId, while messages carry the openDingTalkId of whoever wrote them. That one comes from
 * a message of ours, or else from the directory. */
export async function selfIds(run: CliRun, env: NodeJS.ProcessEnv, log: (line: string) => void = stamp): Promise<{ user?: string[]; /** One of them is an openDingTalkId. */ open?: true }> {
  const r = parseDws(await run(["contact", "user", "get-self", "--format", "json"]));
  if (!r.ok) { log("dws contact user get-self failed: " + (r.error.message || r.error.type)); return {}; }
  const ids = ["userId", "openDingTalkId", "unionId"].map((k) => deepFind(r.value, [k])).filter((v) => v !== undefined).map(String);
  let known = deepFind(r.value, ["openDingTalkId"]) !== undefined;
  const sent = sentIds(env);
  if (sent.length > 0) {
    const ours = parseDws(await run(["chat", "+messages-mget", "--msg-ids", sent.join(","), "--no-reactions", "--no-threads", "--format", "json"]));
    const from = ours.ok ? listOf(ours.value, ["messages", "items", "list"]).map(toMessage).flatMap((m) => (m !== null && sent.includes(String(m.message_id)) && m.sender?.id ? [m.sender.id] : [])) : [];
    ids.push(...from);
    known ||= from.length > 0;
  }
  const userId = deepFind(r.value, ["userId"]), name = deepFind(r.value, ["orgUserName", "name", "nick"]);
  if (userId !== undefined && typeof name === "string" && ids.every((id) => id === String(userId) || id === String(deepFind(r.value, ["unionId"])))) {
    const found = parseDws(await run(["contact", "user", "search", "--query", name, "--format", "json"]));
    const open = found.ok ? openIdOf(found.value, String(userId)) : undefined;
    if (open !== undefined) { ids.push(open); known = true; }
    else log("dws does not say under which id your own messages appear; until you send one with shikigami dingtalk send, what you type yourself may wake a session");
  }
  return { user: [...new Set(ids)], ...(known ? { open: true as const } : {}) };
}
/** The openDingTalkId in the entry of exactly this user. */
function openIdOf(v: unknown, userId: string): string | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const x = v as Record<string, unknown>;
  if (String(x.userId) === userId && typeof x.openDingTalkId === "string" && x.openDingTalkId !== "") return x.openDingTalkId;
  for (const y of Object.values(x)) { const id = openIdOf(y, userId); if (id !== undefined) return id; }
  return undefined;
}

const flagOf = (args: readonly string[], ...names: string[]): string | undefined => {
  for (const [i, a] of args.entries()) for (const n of names) { if (a === n) return args[i + 1]; if (a.startsWith(n + "=")) return a.slice(n.length + 1); }
  return undefined;
};

/** Where a send goes. A reply names only the message; for a person the chat is looked up. */
export async function goes(run: CliRun, kind: "send" | "reply", args: readonly string[]): Promise<Goes> {
  const file = (v: string) => { try { return v.startsWith("@") && !/\s/.test(v) ? readFileSync(v.slice(1), "utf8") : v; } catch { return v; } };
  const text = file(flagOf(args, "--text", "--markdown", "--content") ?? ""), person = flagOf(args, "--open-dingtalk-id", "--user-id", "--user"), message = flagOf(args, "--message-id", "--msg-id");
  let chat = flagOf(args, "--group", "--chat-id", "--conversation-id");
  if (chat === undefined && kind === "reply" && message !== undefined) { const r = await dingtalkChatSource(run).lookup("user", [message]); if (r.ok) chat = r.value.find((m) => m.message_id === message)?.chat_id; }
  if (chat === undefined && flagOf(args, "--open-dingtalk-id") !== undefined) {
    const r = parseDws(await run(["chat", "conversation-info", "--open-dingtalk-id", person!, "--format", "json"]));
    if (r.ok) chat = deepFind(r.value, ["openConversationId"]) as string | undefined;
  }
  // Without a text, what goes out is known by the flags alone.
  return { ...(chat !== undefined && DINGTALK_CHAT_RE.test(chat) ? { chat } : {}), ...(person ? { person } : {}), text: text || "[" + args.filter((a) => !a.startsWith("--uuid")).join(" ") + "]" };
}

/**
 * Run +messages-send / +messages-reply with the caller's flags. dws answers with a send task id, not the
 * message: --wait-delivery asks it for the receipt, and query-send-status is the fallback.
 */
export async function send(run: CliRun, kind: "send" | "reply", args: string[], lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<Sent | null> {
  const T = sendMessages(lang), chatArg = flagOf(args, "--group", "--chat-id", "--conversation-id"), open = flagOf(args, "--open-dingtalk-id"), differs = apartIn("dingtalk", (k) => DINGTALK_CHAT_RE.test(k), env);
  // A reply names only the message, and a chat does not say who is in it: looked up when it makes a difference.
  const goal = chatArg ?? (differs.any ? (await goes(run, kind, args)).chat : undefined);
  let person = open, unsure = differs.any && open === undefined && goal === undefined;
  if (open === undefined && goal !== undefined && differs.people.length > 0) {
    const mode = await dingtalkChatSource(run).chatMode("user", goal);
    if (!mode.ok || mode.value !== "group") for (const id of differs.people) {
      const theirs = (await goes(run, "send", ["--open-dingtalk-id", id])).chat;
      if (theirs === goal) { person = id; unsure = false; break; }
      if (theirs === undefined) unsure = true;
    }
  }
  if (unsure) { console.error("shikigami dingtalk: " + unsureWho[lang]("--group <cid…> | --open-dingtalk-id <id>")); process.exitCode = 4; return null; }
  const to = { chat: goal, person: person === undefined ? undefined : "dingtalk:" + person };
  const out = outgoingArgs(args, to, env);
  if (out.bare) {
    // A picture goes into --markdown, and a card has text of its own. Files, contacts and invitations stand alone.
    const alone = flagOf(args, "--file", "--file-path", "--contact-id", "--share-chat-id") !== undefined;
    console.error("shikigami dingtalk: " + (alone ? wentBare : noMark)[lang]);
    if (!alone) { process.exitCode = 4; return null; }
  }
  // DingTalk's own "sent by AI" badge is on unless it is refused: it follows the same setting as the mark in the text.
  const flags = [...out.args.filter((a) => a !== "--ai-tag" && !a.startsWith("--ai-tag=")), "--ai-tag=" + isMarked(to, env)];
  if (!args.includes("--wait-delivery")) flags.push("--wait-delivery");
  const given = flagOf(args, "--uuid", "--idempotency-key"), key = given ?? randomUUID();
  if (given === undefined) flags.push("--uuid", key);
  const result = await run(["chat", kind === "send" ? "+messages-send" : "+messages-reply", ...flags, "--format", "json"]);
  process.stdout.write(result.stdout);
  if (result.stderr !== "") process.stderr.write(result.stderr);
  const parsed = parseDws(result);
  if (!parsed.ok) {
    const why = parsed.error.subtype || parsed.error.type;
    // Nobody knows whether it arrived: "failed" would have it sent twice.
    if (result.code === null || /time.?out|network|connection|incomplete/i.test(parsed.error.type + " " + parsed.error.subtype)) console.error(T.noAnswer("dws", why, "shikigami dingtalk watch <id>") + "\n" + T.dingtalkAgain(key));
    else console.error(T.failed("dws", ""));
    process.exitCode = result.code || 1;
    return null;
  }
  if (args.includes("--dry-run")) return null;
  let found: Record<string, unknown> = parsed.value;
  const task = deepFind(found, ["openTaskId"]);
  for (let i = 0; deepFind(found, ["openMessageId", "messageId"]) === undefined && task !== undefined && i < 5; i++) {
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    const status = parseDws(await run(["chat", "+messages-query-send-status", "--open-task-id", String(task), "--format", "json"]));
    if (status.ok) found = status.value;
  }
  const id = String(deepFind(found, ["openMessageId", "messageId"]) ?? "");
  const chat = String(deepFind(found, ["openConversationId", "conversationId"]) ?? chatArg ?? "");
  if (DINGTALK_MESSAGE_RE.test(id)) noteSent(id, env);
  if (!DINGTALK_MESSAGE_RE.test(id) || !DINGTALK_CHAT_RE.test(chat)) {
    console.error(T.dingtalkLater);
    return null;
  }
  // Position null: the poller reads the message's own createTime from +messages-mget (local clocks drift).
  return { id, chat, as: "user", position: null, thread: null, ...(flagOf(args, "--open-dingtalk-id", "--user-id", "--user") !== undefined ? { direct: true as const } : {}) };
}

export function dingtalkWake(lang: Locale, env: NodeJS.ProcessEnv = process.env): WakeCli {
  return {
    platform: DINGTALK_CHAT,
    L: wakeMessages(lang, names),
    binary: (env) => dwsPath(env),
    runner: (bin, env) => dwsRunner(bin, env),
    selfIds: async (run) => ({ user: (await selfIds(run, env)).user }),
    ...closedSessions("dingtalk", lang, async (run) => ({ user: (await selfIds(run, env)).user })),
    listen: listenDingtalk,
    sent: async (sent, env) => (await import("../oncall-gate.ts")).sessionSent("dingtalk", sent, env),
    may: async ({ env, ...c }) => (await import("../oncall-gate.ts")).gate({ ...c, P: DINGTALK_CHAT, lang, me: async () => (await selfIds(c.run, env)).user ?? [] }, env),
    send: (run, kind, args) => send(run, kind, args, lang, env),
  };
}

const own: Record<Locale, string> = {
  en: "run shikigami dingtalk connect in a terminal of your own: signing in is yours to do", zh: "请在自己的终端里运行 shikigami dingtalk connect：登录要由你本人来",
  ja: "自分のターミナルで shikigami dingtalk connect を実行してください。ログインはご本人の操作が必要です", es: "ejecuta shikigami dingtalk connect en tu propio terminal: iniciar sesión te toca a ti",
};
/** Installs dws where it is missing, and signs in. */
async function connect(lang: Locale, intl: boolean, env: NodeJS.ProcessEnv): Promise<void> {
  if (process.stdin.isTTY !== true) throw Error(own[lang]);
  const { DingtalkSignIn, signInDeps, walk } = await import("./signin.ts"), { dingtalkDesk } = await import("../oncall-dingtalk.ts");
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    if (!(await walk(new DingtalkSignIn(() => { const d = dingtalkDesk(env); if (!d) throw Error("no dws"); d.sameOnly(false); d.ready(); }, signInDeps(env)), lang, intl, (q) => rl.question(q), (t) => console.error(t)))) process.exitCode = 1;
  } finally { rl.close(); }
}

export async function cmdDingtalk(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (parsed.positional[0] === "oncall" && parsed.flags.size === 0) return (await import("../oncall-dingtalk.ts")).dingtalkOncall(parsed.positional.slice(1), (explicit) => { const cli = dingtalkWake(lang); return wakeCommands(cli).resolveOwner(explicit, cli.L, env); });
  if (parsed.positional[0] === "connect" && parsed.positional.length === 1 && [...parsed.flags.keys()].every((f) => f === "intl")) return connect(lang, parsed.flags.has("intl"), env);
  return wakeCommand(dingtalkWake(lang, env), parsed, env);
}