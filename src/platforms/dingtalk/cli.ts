// `shikigami dingtalk …`: message wake for DingTalk on the shared command layer (src/wake-cli.ts).
import type { Locale } from "../../i18n.ts";
import { sendMessages } from "../../i18n-send.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { WAKE_SPEC, stamp, wakeCommand, type Sent, type WakeCli } from "../../wake-cli.ts";
import type { CliRun } from "../types.ts";
import { DINGTALK_CHAT, DINGTALK_CHAT_RE, DINGTALK_MESSAGE_RE } from "./chat.ts";
import { deepFind, dwsPath, dwsRunner, parseDws } from "./dws.ts";

export const DINGTALK_SPEC = WAKE_SPEC;

const names = {
  id: "dingtalk", name: { en: "DingTalk", zh: "钉钉", ja: "DingTalk", es: "DingTalk" }, cli: "dws",
  install: {
    en: "set OCS_DWS_CLI, or install it: https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
    zh: "设置 OCS_DWS_CLI，或安装：https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
    ja: "OCS_DWS_CLI を設定するか、インストールしてください: https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
    es: "define OCS_DWS_CLI o instálalo: https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli",
  },
  login: { en: "dws auth login", zh: "dws auth login", ja: "dws auth login", es: "dws auth login" },
  idHint: { en: "a DingTalk message id", zh: "钉钉消息号", ja: "DingTalk のメッセージ ID", es: "un identificador de mensaje de DingTalk" },
  passThrough: "dws chat +messages-send|+messages-reply",
};

async function selfIds(run: CliRun) {
  const r = parseDws(await run(["contact", "user", "get-self", "--format", "json"]));
  if (!r.ok) { stamp("dws contact user get-self failed: " + (r.error.message || r.error.type)); return {}; }
  const ids = ["userId", "openDingTalkId", "unionId"].map((k) => deepFind(r.value, [k])).filter((v) => v !== undefined).map(String);
  return { user: ids };
}

/**
 * Run +messages-send / +messages-reply with the caller's flags. dws answers with a send task id, not the
 * message: --wait-delivery asks it for the receipt, and query-send-status is the fallback.
 */
async function send(run: CliRun, kind: "send" | "reply", args: string[], T: ReturnType<typeof sendMessages>): Promise<Sent | null> {
  const flags = args.includes("--wait-delivery") ? args : [...args, "--wait-delivery"];
  const result = await run(["chat", kind === "send" ? "+messages-send" : "+messages-reply", ...flags, "--format", "json"]);
  process.stdout.write(result.stdout);
  if (result.stderr !== "") process.stderr.write(result.stderr);
  const parsed = parseDws(result);
  if (!parsed.ok) { console.error(T.failed("dws", "")); process.exitCode = result.code || 1; return null; }
  if (args.includes("--dry-run")) return null;
  let found: Record<string, unknown> = parsed.value;
  const task = deepFind(found, ["openTaskId"]);
  for (let i = 0; deepFind(found, ["openMessageId", "messageId"]) === undefined && task !== undefined && i < 5; i++) {
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    const status = parseDws(await run(["chat", "+messages-query-send-status", "--open-task-id", String(task), "--format", "json"]));
    if (status.ok) found = status.value;
  }
  const id = String(deepFind(found, ["openMessageId", "messageId"]) ?? "");
  const chatFlag = args.indexOf("--group");
  const chat = String(deepFind(found, ["openConversationId", "conversationId"]) ?? (chatFlag >= 0 ? args[chatFlag + 1] : ""));
  if (!DINGTALK_MESSAGE_RE.test(id) || !DINGTALK_CHAT_RE.test(chat)) {
    console.error(T.dingtalkLater);
    return null;
  }
  // Position null: the poller reads the message's own createTime from +messages-mget (local clocks drift).
  return { id, chat, as: "user", position: null, thread: null };
}

export function dingtalkWake(lang: Locale): WakeCli {
  return {
    platform: DINGTALK_CHAT,
    L: wakeMessages(lang, names),
    binary: (env) => dwsPath(env),
    runner: (bin, env) => dwsRunner(bin, env),
    selfIds,
    send: (run, kind, args) => send(run, kind, args, sendMessages(lang)),
  };
}

export function cmdDingtalk(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  return wakeCommand(dingtalkWake(lang), parsed, env);
}