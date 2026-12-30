// `shikigami telegram …`: message wake for Telegram on the shared command layer (src/wake-cli.ts), as yourself (MTProto).
import { detectLang, type Locale } from "../../i18n.ts";
import { sendMessages } from "../../i18n-send.ts";
import { apartIn, outgoing, unsureWho } from "../../mark.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { WAKE_SPEC, wakeCommand, wakeCommands, type Sent, type WakeCli } from "../../wake-cli.ts";
import type { Goes } from "../oncall-gate.ts";
import { closedSessions } from "../side-faults.ts";
import type { CliRun } from "../types.ts";
import { TELEGRAM_CHAT, TELEGRAM_CHAT_RE, splitTelegramId, telegramId, telegramJson, type TelegramRow } from "./chat.ts";
import { closeTelegram, telegramRunner, telegramSessionPath } from "./gramjs.ts";

export const TELEGRAM_SPEC = WAKE_SPEC;

const names = {
  id: "telegram", name: { en: "Telegram", zh: "Telegram", ja: "Telegram", es: "Telegram" }, cli: "telegram.json",
  install: { en: "sign in once with shikigami telegram connect, in a terminal of your own (docs/platforms.md, \"Telegram\")",
    zh: "先在你自己的终端里运行一次 shikigami telegram connect 登录，见 docs/platforms.zh-CN.md 的 Telegram 一节",
    ja: "自分のターミナルで一度 shikigami telegram connect を実行してログインしてください。docs/platforms.md の Telegram を参照",
    es: "inicia sesión una vez con shikigami telegram connect en tu propia terminal; ver Telegram en docs/platforms.md" },
  login: { en: "shikigami telegram connect", zh: "shikigami telegram connect", ja: "shikigami telegram connect", es: "shikigami telegram connect" },
  idHint: { en: "a Telegram message id: <chat>/<id>, e.g. -1001234567890/42", zh: " Telegram 消息号（<chat>/<id>，例如 -1001234567890/42）", ja: "Telegram のメッセージ ID（<chat>/<id>、例: -1001234567890/42）", es: "un identificador de mensaje de Telegram (<chat>/<id>, p. ej. -1001234567890/42)" },
  passThrough: "--chat <id|@username> --text <text>  (reply: --reply-to <chat>/<id> --text <text>)",
};

async function selfIds(run: CliRun) {
  const r = telegramJson(await run(["me"]));
  return r.ok && typeof r.value.id === "string" ? { user: r.value.id } : {};
}

export function sendFlags(args: string[], T = sendMessages(detectLang())): { ok: true; flags: Map<string, string>; dryRun: boolean } | { ok: false; error: string } {
  const flags = new Map<string, string>();
  let dryRun = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--dry-run") { dryRun = true; continue; }
    if (!["--chat", "--text", "--reply-to"].includes(a)) return { ok: false, error: T.unknownFlag(a) };
    const v = args[i + 1];
    if (v === undefined) return { ok: false, error: T.needsValue(a) };
    flags.set(a.slice(2), v);
    i++;
  }
  return { ok: true, flags, dryRun };
}

/** Where a send or a reply goes, without sending. A direct chat has the id of the person. */
export async function goes(run: CliRun, kind: "send" | "reply", args: readonly string[]): Promise<Goes> {
  const parsed = sendFlags([...args]), flags = parsed.ok ? parsed.flags : new Map<string, string>(), text = flags.get("text") ?? "";
  let chat = kind === "reply" ? splitTelegramId(flags.get("reply-to") ?? "")?.chat : flags.get("chat");
  if (chat?.startsWith("@")) { const r = telegramJson(await run(["info", chat])); chat = r.ok && typeof r.value.id === "string" ? r.value.id : undefined; }
  if (chat === undefined || !TELEGRAM_CHAT_RE.test(chat)) return { text };
  return { chat, ...(chat.startsWith("-") ? {} : { person: chat }), text };
}

/** Send as you; reply quotes the message. No retry: a timeout may have sent it. */
export async function send(run: CliRun, kind: "send" | "reply", args: string[], lang: Locale = detectLang()): Promise<Sent | null> {
  const T = sendMessages(lang), parsed = sendFlags(args, T);
  const fail = (message: string, code = 2) => { console.error("shikigami telegram: " + message); process.exitCode = code; return null; };
  if (!parsed.ok) return fail(parsed.error);
  const { flags, dryRun } = parsed;
  const said = flags.get("text");
  if (said === undefined || said.trim() === "") return fail(T.required("--text"));
  let chat: string;
  let replyTo: number | null = null;
  if (kind === "reply") {
    const target = splitTelegramId(flags.get("reply-to") ?? "");
    if (target === null) return fail(T.requiredReply("--reply-to <chat>/<id>"));
    if (flags.has("chat")) return fail(T.replyChat);
    chat = target.chat;
    replyTo = target.id;
  } else {
    const given = flags.get("chat");
    if (given === undefined || !(TELEGRAM_CHAT_RE.test(given) || /^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(given))) return fail(T.required("--chat <id|@username>"));
    chat = given;
    if (flags.has("reply-to")) return fail(T.useReply);
  }
  // Only a name has to be looked up: a direct chat has the id of the person.
  const at = chat.startsWith("@") && apartIn("telegram", (k) => TELEGRAM_CHAT_RE.test(k)).any ? (await goes(run, kind, args)).chat : chat;
  if (at === undefined) return fail(unsureWho[lang]("--chat <id>"), 4);
  const text = outgoing(said, { chat: at, person: at.startsWith("-") ? undefined : "telegram:" + at });
  if (dryRun) { console.log(JSON.stringify({ dry_run: true, chat, reply_to: replyTo, text })); return null; }
  const result = await run(["send", chat, text, ...(replyTo !== null ? [String(replyTo)] : [])]);
  const r = telegramJson(result);
  if (!r.ok) {
    // Only an error from Telegram itself proves nothing was sent; a timeout or a dropped connection may follow a send.
    if (result.code === null || r.error.subtype === "") return fail(T.noAnswer("Telegram", r.error.message || "timeout", "shikigami telegram watch <chat>/<id>"), 3);
    return fail(T.failed("send", r.error.message), 1);
  }
  const row = r.value.message as TelegramRow | undefined;
  const sentChat = typeof r.value.chat === "string" ? r.value.chat : chat;
  if (row === undefined || !Number.isInteger(row.id) || !TELEGRAM_CHAT_RE.test(sentChat)) return fail(T.noId("Telegram"), 1);
  const id = telegramId(sentChat, row.id);
  console.log(JSON.stringify({ ok: true, chat: sentChat, message_id: row.id, id, reply_to: replyTo }));
  return { id, chat: sentChat, as: "user", position: row.id, thread: null, ...(sentChat.startsWith("-") ? {} : { direct: true as const }) };
}

export function telegramWake(lang: Locale): WakeCli {
  return {
    platform: TELEGRAM_CHAT,
    L: wakeMessages(lang, names),
    binary: (env) => telegramSessionPath(env),
    runner: (path) => telegramRunner(path),
    selfIds,
    ...closedSessions("telegram", lang, selfIds),
    sent: async (sent, env) => (await import("../oncall-gate.ts")).sessionSent("telegram", sent, env),
    may: async ({ env, ...c }) => (await import("../oncall-gate.ts")).gate({ ...c, P: TELEGRAM_CHAT, lang, me: async () => { const { user } = await selfIds(c.run); return user ? [user] : []; } }, env),
    send: (run, kind, args) => send(run, kind, args, lang),
  };
}

export async function cmdTelegram(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  try {
    const op = parsed.positional[0] ?? "";
    if (["connect", "login", "disconnect", "read"].includes(op)) return await (await import("./setup.ts")).telegramSetup(parsed.positional, parsed.flags, lang, env);
    if (op === "oncall" && parsed.flags.size === 0) return await (await import("../oncall-telegram.ts")).telegramOncall(parsed.positional.slice(1), (explicit) => { const cli = telegramWake(lang); return wakeCommands(cli).resolveOwner(explicit, cli.L, env); });
    return await wakeCommand(telegramWake(lang), parsed, env);
  } finally {
    await closeTelegram();
  }
}