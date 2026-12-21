// `shikigami slack …`: message wake for Slack on the shared command layer (src/wake-cli.ts), as yourself (user token).
import type { Lang } from "../../i18n.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { WAKE_SPEC, wakeCommand, type Sent, type WakeCli } from "../../wake-cli.ts";
import type { CliRun } from "../types.ts";
import { SLACK_CHAT, SLACK_CHAT_RE, SLACK_MESSAGE_RE, SLACK_TS_RE, SLACK_USER_RE, slackChatSource, slackId, slackJson, slackRunner, slackTokenPath, splitSlackId, tsPosition } from "./chat.ts";

export const SLACK_SPEC = WAKE_SPEC;

const names = {
  id: "slack", name: "Slack", nameZh: "Slack", cli: "slack-token",
  install: "save a user token (xoxp-…) of your own internal Slack app to ~/.config/shikigami/slack-token with mode 600 (docs/platforms.md, \"Slack\")",
  login: "(umask 077; pbpaste > ~/.config/shikigami/slack-token) with a new user token copied",
  idHint: "a Slack message id: <channel>/<ts>, e.g. C0123ABCD/1712345678.123456",
  passThrough: "--channel <C…|D…|G…> | --user <U…>  --text <text>  (reply: --reply-to <channel>/<ts> --text <text>)",
};

async function selfIds(run: CliRun) {
  const r = slackJson(await run(["auth.test"]));
  return r.ok && typeof r.value.user_id === "string" ? { user: r.value.user_id } : {};
}

/** `--name value` pairs of send/reply; unknown flags are refused rather than guessed. */
export function sendFlags(args: string[]): { ok: true; flags: Map<string, string>; dryRun: boolean } | { ok: false; error: string } {
  const flags = new Map<string, string>();
  let dryRun = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--dry-run") { dryRun = true; continue; }
    if (!["--channel", "--user", "--text", "--reply-to"].includes(a)) return { ok: false, error: "unknown flag " + a };
    const v = args[i + 1];
    if (v === undefined) return { ok: false, error: a + " needs a value" };
    flags.set(a.slice(2), v);
    i++;
  }
  return { ok: true, flags, dryRun };
}

/**
 * chat.postMessage as the user. A top-level message becomes the root of its own thread: Slack answers inside the
 * thread, and those replies never show up in the channel's history, so the watch records the thread.
 * No retry: a timeout may have posted it.
 */
export async function send(run: CliRun, kind: "send" | "reply", args: string[]): Promise<Sent | null> {
  const parsed = sendFlags(args);
  const fail = (message: string, code = 2) => { console.error("shikigami slack: " + message); process.exitCode = code; return null; };
  if (!parsed.ok) return fail(parsed.error);
  const { flags, dryRun } = parsed;
  const text = flags.get("text");
  if (text === undefined || text.trim() === "") return fail("--text is required");
  let chat: string | undefined;
  let threadTs: string | null = null;
  if (kind === "reply") {
    const target = splitSlackId(flags.get("reply-to") ?? "");
    if (target === null) return fail("--reply-to <channel>/<ts> is required for reply");
    chat = target.chat;
    // A reply to a reply goes into the same thread: the thread's root ts.
    const r = await slackChatSource(run).lookup("user", [slackId(target.chat, target.ts)]);
    if (!r.ok) return fail("could not read " + flags.get("reply-to") + ": " + (r.error.message || r.error.type), 1);
    const m = r.value[0];
    threadTs = typeof m?.thread_id === "string" && SLACK_MESSAGE_RE.test(m.thread_id) ? m.thread_id.split("/")[1]! : target.ts;
  } else {
    chat = flags.get("channel");
    const user = flags.get("user");
    if ((chat === undefined) === (user === undefined)) return fail("give exactly one of --channel or --user");
    if (user !== undefined) {
      if (!SLACK_USER_RE.test(user)) return fail("not a Slack user id: " + user);
      if (dryRun) chat = "D" + "0".repeat(8);
      else {
        const opened = slackJson(await run(["conversations.open", "users=" + user]));
        const channel = opened.ok && typeof (opened.value.channel as { id?: unknown } | undefined)?.id === "string" ? (opened.value.channel as { id: string }).id : "";
        if (!SLACK_CHAT_RE.test(channel)) return fail("could not open a direct message with " + user + (opened.ok ? "" : ": " + opened.error.message), 1);
        chat = channel;
      }
    }
  }
  if (chat === undefined || !SLACK_CHAT_RE.test(chat)) return fail("not a Slack channel id: " + String(chat));
  const call = ["chat.postMessage", "channel=" + chat, "text=" + text, ...(threadTs !== null ? ["thread_ts=" + threadTs] : [])];
  if (dryRun) { console.log(JSON.stringify({ dry_run: true, method: "chat.postMessage", channel: chat, thread_ts: threadTs, text })); return null; }
  const result = await run(call);
  const posted = slackJson(result);
  if (!posted.ok) {
    // Only an answer from Slack ({"ok":false,...}) proves nothing was posted; a timeout, a dropped connection,
    // a 5xx or a body that is not Slack's may all follow a post that went through.
    if (result.code === null || posted.error.subtype === "") return fail("no answer from Slack (" + (posted.error.message || "timeout") + "): the message may have been posted; it is not sent again. Check the channel, then watch it with shikigami slack watch <channel>/<ts>", 3);
    return fail("chat.postMessage failed: " + posted.error.message + "; nothing was registered", 1);
  }
  const ts = typeof posted.value.ts === "string" ? posted.value.ts : "";
  const channel = typeof posted.value.channel === "string" ? posted.value.channel : chat;
  if (!SLACK_TS_RE.test(ts) || !SLACK_CHAT_RE.test(channel)) return fail("posted, but Slack returned no ts; nothing was registered", 1);
  console.log(JSON.stringify({ ok: true, channel, ts, id: slackId(channel, ts), thread_ts: threadTs }));
  return { id: slackId(channel, ts), chat: channel, as: "user", position: tsPosition(ts), thread: slackId(channel, threadTs ?? ts) };
}

export function slackWake(lang: Lang): WakeCli {
  return {
    platform: SLACK_CHAT,
    L: wakeMessages(lang, names),
    binary: (env) => slackTokenPath(env),
    runner: (tokenFile) => slackRunner(tokenFile),
    selfIds,
    send: (run, kind, args) => send(run, kind, args),
  };
}

export function cmdSlack(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Lang, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  return wakeCommand(slackWake(lang), parsed, env);
}
