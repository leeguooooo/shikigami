// `shikigami slack …`: message wake for Slack on the shared command layer (src/wake-cli.ts), as yourself (user token).
import { detectLang, type Locale } from "../../i18n.ts";
import { sendMessages } from "../../i18n-send.ts";
import { apartIn, outgoing, unsureWho } from "../../mark.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { WAKE_SPEC, wakeCommand, wakeCommands, type Sent, type WakeCli } from "../../wake-cli.ts";
import type { Goes } from "../oncall-gate.ts";
import { closedSessions } from "../side-faults.ts";
import type { CliRun } from "../types.ts";
import { SLACK_CHAT, SLACK_CHAT_RE, SLACK_MESSAGE_RE, SLACK_TS_RE, SLACK_USER_RE, slackChatSource, slackId, slackJson, slackRunner, slackTokenPath, splitSlackId, tsPosition } from "./chat.ts";

export const SLACK_SPEC = WAKE_SPEC;

const names = {
  id: "slack", name: { en: "Slack", zh: "Slack", ja: "Slack", es: "Slack" }, cli: "slack-token",
  install: {
    en: "connect Slack with an app of your own: shikigami slack connect (docs/platforms.md, \"Slack\")",
    zh: "先用你自己的 Slack 应用连接：shikigami slack connect，见 docs/platforms.zh-CN.md 的 Slack 一节",
    ja: "自分の Slack アプリで接続してください: shikigami slack connect。docs/platforms.md の Slack を参照",
    es: "conecta Slack con una app tuya: shikigami slack connect; ver Slack en docs/platforms.md",
  },
  login: { en: "shikigami slack connect", zh: "shikigami slack connect", ja: "shikigami slack connect", es: "shikigami slack connect" },
  idHint: {
    en: "a Slack message id: <channel>/<ts>, e.g. C0123ABCD/1712345678.123456",
    zh: " Slack 消息号（<channel>/<ts>，例如 C0123ABCD/1712345678.123456）",
    ja: "Slack のメッセージ ID（<channel>/<ts>、例: C0123ABCD/1712345678.123456）",
    es: "un identificador de mensaje de Slack (<channel>/<ts>, p. ej. C0123ABCD/1712345678.123456)",
  },
  passThrough: "--channel <C…|D…|G…> | --user <U…>  --text <text>  (reply: --reply-to <channel>/<ts> --text <text>)",
};

async function selfIds(run: CliRun) {
  const r = slackJson(await run(["auth.test"]));
  return r.ok && typeof r.value.user_id === "string" ? { user: r.value.user_id } : {};
}

/** `--name value` pairs of send/reply; unknown flags are refused rather than guessed. */
export function sendFlags(args: string[], T = sendMessages(detectLang())): { ok: true; flags: Map<string, string>; dryRun: boolean } | { ok: false; error: string } {
  const flags = new Map<string, string>();
  let dryRun = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--dry-run") { dryRun = true; continue; }
    if (!["--channel", "--user", "--text", "--reply-to"].includes(a)) return { ok: false, error: T.unknownFlag(a) };
    const v = args[i + 1];
    if (v === undefined) return { ok: false, error: T.needsValue(a) };
    flags.set(a.slice(2), v);
    i++;
  }
  return { ok: true, flags, dryRun };
}

/** Where a send or a reply goes, without sending. A direct chat that is not there yet is not made. */
export async function goes(run: CliRun, kind: "send" | "reply", args: readonly string[]): Promise<Goes> {
  const parsed = sendFlags([...args]), flags = parsed.ok ? parsed.flags : new Map<string, string>(), text = flags.get("text") ?? "";
  if (kind === "reply") { const to = splitSlackId(flags.get("reply-to") ?? ""); return { ...(to ? { chat: to.chat } : {}), text }; }
  const chat = flags.get("channel"), person = flags.get("user");
  if (chat !== undefined) return { chat, text };
  if (person === undefined || !SLACK_USER_RE.test(person)) return { text };
  const r = slackJson(await run(["conversations.open", "users=" + person, "prevent_creation=true", "return_im=true"])), id = r.ok ? (r.value.channel as { id?: unknown } | undefined)?.id : undefined;
  return { person, ...(typeof id === "string" && SLACK_CHAT_RE.test(id) ? { chat: id } : {}), text };
}

/**
 * chat.postMessage as the user. A top-level message becomes the root of its own thread: Slack answers inside the
 * thread, and those replies never show up in the channel's history, so the watch records the thread.
 * No retry: a timeout may have posted it.
 */
export async function send(run: CliRun, kind: "send" | "reply", args: string[], lang: Locale = detectLang()): Promise<Sent | null> {
  const T = sendMessages(lang), parsed = sendFlags(args, T);
  const fail = (message: string, code = 2) => { console.error("shikigami slack: " + message); process.exitCode = code; return null; };
  if (!parsed.ok) return fail(parsed.error);
  const { flags, dryRun } = parsed;
  const said = flags.get("text");
  if (said === undefined || said.trim() === "") return fail(T.required("--text"));
  let chat: string | undefined;
  let threadTs: string | null = null;
  if (kind === "reply") {
    const target = splitSlackId(flags.get("reply-to") ?? "");
    if (target === null) return fail(T.requiredReply("--reply-to <channel>/<ts>"));
    chat = target.chat;
    // A reply to a reply goes into the same thread: the thread's root ts.
    const r = await slackChatSource(run).lookup("user", [slackId(target.chat, target.ts)]);
    if (!r.ok) return fail(T.unreadable(flags.get("reply-to")!, r.error.message || r.error.type), 1);
    const m = r.value[0];
    threadTs = typeof m?.thread_id === "string" && SLACK_MESSAGE_RE.test(m.thread_id) ? m.thread_id.split("/")[1]! : target.ts;
  } else {
    chat = flags.get("channel");
    const user = flags.get("user");
    if ((chat === undefined) === (user === undefined)) return fail(T.oneOf("--channel", "--user"));
    if (user !== undefined) {
      if (!SLACK_USER_RE.test(user)) return fail(T.notId("Slack user", user));
      if (dryRun) chat = "D" + "0".repeat(8);
      else {
        const opened = slackJson(await run(["conversations.open", "users=" + user]));
        const channel = opened.ok && typeof (opened.value.channel as { id?: unknown } | undefined)?.id === "string" ? (opened.value.channel as { id: string }).id : "";
        if (!SLACK_CHAT_RE.test(channel)) return fail(T.noDirect(user, opened.ok ? "" : opened.error.message), 1);
        chat = channel;
      }
    }
  }
  if (chat === undefined || !SLACK_CHAT_RE.test(chat)) return fail(T.notId("Slack channel", String(chat)));
  let person = flags.get("user");
  if (person === undefined && chat.startsWith("D") && apartIn("slack", () => false).any) {
    const r = slackJson(await run(["conversations.info", "channel=" + chat])), user = r.ok ? (r.value.channel as { user?: unknown } | undefined)?.user : undefined;
    if (typeof user !== "string") return fail(unsureWho[lang]("--user <U…>"), 4);
    person = user;
  }
  const text = outgoing(said, { chat, person: person === undefined ? undefined : "slack:" + person });
  const call = ["chat.postMessage", "channel=" + chat, "text=" + text, ...(threadTs !== null ? ["thread_ts=" + threadTs] : [])];
  if (dryRun) { console.log(JSON.stringify({ dry_run: true, method: "chat.postMessage", channel: chat, thread_ts: threadTs, text })); return null; }
  const result = await run(call);
  const posted = slackJson(result);
  if (!posted.ok) {
    // Only an answer from Slack ({"ok":false,...}) proves nothing was posted; a timeout, a dropped connection,
    // a 5xx or a body that is not Slack's may all follow a post that went through.
    if (result.code === null || posted.error.subtype === "") return fail(T.noAnswer("Slack", posted.error.message || "timeout", "shikigami slack watch <channel>/<ts>"), 3);
    return fail(T.failed("chat.postMessage", posted.error.message), 1);
  }
  const ts = typeof posted.value.ts === "string" ? posted.value.ts : "";
  const channel = typeof posted.value.channel === "string" ? posted.value.channel : chat;
  if (!SLACK_TS_RE.test(ts) || !SLACK_CHAT_RE.test(channel)) return fail(T.noId("Slack"), 1);
  console.log(JSON.stringify({ ok: true, channel, ts, id: slackId(channel, ts), thread_ts: threadTs }));
  return { id: slackId(channel, ts), chat: channel, as: "user", position: tsPosition(ts), thread: slackId(channel, threadTs ?? ts), ...(channel.startsWith("D") ? { direct: true as const } : {}) };
}

export function slackWake(lang: Locale): WakeCli {
  return {
    platform: SLACK_CHAT,
    L: wakeMessages(lang, names),
    binary: (env) => slackTokenPath(env),
    runner: (tokenFile) => slackRunner(tokenFile),
    selfIds,
    ...closedSessions("slack", lang, selfIds),
    sent: async (sent, env) => (await import("../oncall-gate.ts")).sessionSent("slack", sent, env),
    may: async ({ env, ...c }) => (await import("../oncall-gate.ts")).gate({ ...c, P: SLACK_CHAT, lang, me: async () => { const { user } = await selfIds(c.run); return user ? [user] : []; } }, env),
    send: (run, kind, args) => send(run, kind, args, lang),
  };
}

export async function cmdSlack(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const op = parsed.positional[0] ?? "";
  // With a flag it gets no word that it knows, and says how it is used.
  if (["connect", "disconnect", "read"].includes(op)) return (await import("./setup.ts")).slackSetup(parsed.flags.size > 0 ? [] : parsed.positional, lang, env);
  if (parsed.flags.size === 0) {
    if (op === "oncall") return (await import("../oncall-slack.ts")).slackOncall(parsed.positional.slice(1), (explicit) => { const cli = slackWake(lang); return wakeCommands(cli).resolveOwner(explicit, cli.L, env); });
  }
  return wakeCommand(slackWake(lang), parsed, env);
}