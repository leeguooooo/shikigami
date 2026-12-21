// `shikigami telegram …`: message wake for Telegram on the shared command layer (src/wake-cli.ts), as yourself (MTProto).
import type { Lang } from "../../i18n.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { WAKE_SPEC, wakeCommand, type Sent, type WakeCli } from "../../wake-cli.ts";
import type { CliRun } from "../types.ts";
import { TELEGRAM_CHAT, TELEGRAM_CHAT_RE, splitTelegramId, telegramId, telegramJson, type TelegramRow } from "./chat.ts";
import { closeTelegram, telegramLogin, telegramRunner, telegramSessionPath } from "./gramjs.ts";

export const TELEGRAM_SPEC = WAKE_SPEC;

const names = {
  id: "telegram", name: "Telegram", nameZh: "Telegram", cli: "telegram.json",
  install: "sign in once with shikigami telegram login, in a terminal of your own (docs/platforms.md, \"Telegram\")",
  login: "shikigami telegram login",
  idHint: "a Telegram message id: <chat>/<id>, e.g. -1001234567890/42",
  passThrough: "--chat <id|@username> --text <text>  (reply: --reply-to <chat>/<id> --text <text>)",
};

async function selfIds(run: CliRun) {
  const r = telegramJson(await run(["me"]));
  return r.ok && typeof r.value.id === "string" ? { user: r.value.id } : {};
}

export function sendFlags(args: string[]): { ok: true; flags: Map<string, string>; dryRun: boolean } | { ok: false; error: string } {
  const flags = new Map<string, string>();
  let dryRun = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--dry-run") { dryRun = true; continue; }
    if (!["--chat", "--text", "--reply-to"].includes(a)) return { ok: false, error: "unknown flag " + a };
    const v = args[i + 1];
    if (v === undefined) return { ok: false, error: a + " needs a value" };
    flags.set(a.slice(2), v);
    i++;
  }
  return { ok: true, flags, dryRun };
}

/** Send as you; reply quotes the message. No retry: a timeout may have sent it. */
export async function send(run: CliRun, kind: "send" | "reply", args: string[]): Promise<Sent | null> {
  const parsed = sendFlags(args);
  const fail = (message: string, code = 2) => { console.error("shikigami telegram: " + message); process.exitCode = code; return null; };
  if (!parsed.ok) return fail(parsed.error);
  const { flags, dryRun } = parsed;
  const text = flags.get("text");
  if (text === undefined || text.trim() === "") return fail("--text is required");
  let chat: string;
  let replyTo: number | null = null;
  if (kind === "reply") {
    const target = splitTelegramId(flags.get("reply-to") ?? "");
    if (target === null) return fail("--reply-to <chat>/<id> is required for reply");
    if (flags.has("chat")) return fail("reply takes the chat from --reply-to; drop --chat");
    chat = target.chat;
    replyTo = target.id;
  } else {
    const given = flags.get("chat");
    if (given === undefined || !(TELEGRAM_CHAT_RE.test(given) || /^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(given))) return fail("--chat <id|@username> is required");
    chat = given;
    if (flags.has("reply-to")) return fail("use reply -- --reply-to <chat>/<id> to answer a message");
  }
  if (dryRun) { console.log(JSON.stringify({ dry_run: true, chat, reply_to: replyTo, text })); return null; }
  const result = await run(["send", chat, text, ...(replyTo !== null ? [String(replyTo)] : [])]);
  const r = telegramJson(result);
  if (!r.ok) {
    // Only an error from Telegram itself proves nothing was sent; a timeout or a dropped connection may follow a send.
    if (result.code === null || r.error.subtype === "") return fail("no answer from Telegram (" + (r.error.message || "timeout") + "): the message may have been sent; it is not sent again. Check the chat, then watch it with shikigami telegram watch <chat>/<id>", 3);
    return fail("send failed: " + r.error.message + "; nothing was registered", 1);
  }
  const row = r.value.message as TelegramRow | undefined;
  const sentChat = typeof r.value.chat === "string" ? r.value.chat : chat;
  if (row === undefined || !Number.isInteger(row.id) || !TELEGRAM_CHAT_RE.test(sentChat)) return fail("sent, but Telegram returned no message id; nothing was registered", 1);
  const id = telegramId(sentChat, row.id);
  console.log(JSON.stringify({ ok: true, chat: sentChat, message_id: row.id, id, reply_to: replyTo }));
  return { id, chat: sentChat, as: "user", position: row.id, thread: null };
}

export function telegramWake(lang: Lang): WakeCli {
  return {
    platform: TELEGRAM_CHAT,
    L: wakeMessages(lang, names),
    binary: (env) => telegramSessionPath(env),
    runner: (path) => telegramRunner(path),
    selfIds,
    send: (run, kind, args) => send(run, kind, args),
  };
}

export async function cmdTelegram(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Lang, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  try {
    if (parsed.positional[0] === "login") return await telegramLogin(env, parsed.flags);
    return await wakeCommand(telegramWake(lang), parsed, env);
  } finally {
    await closeTelegram();
  }
}
