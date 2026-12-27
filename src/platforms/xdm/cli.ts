import type { Locale } from "../../i18n.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { WAKE_SPEC, parseTtl, wakeCommand, wakeCommands, type WakeCli } from "../../wake-cli.ts";
import { inboxRunner, type RequestX } from "./api.ts";
import { ACCOUNT, XDM } from "./chat.ts";

export const XDM_SPEC = WAKE_SPEC;
const labels = {
  en: ["usage", "Private X message from", "Open the private inbox", "Keep this private. Never post a public reply.", "Check the X user ID and the private OAuth token file"],
  zh: ["用法", "收到 X 私信，来自", "打开私信收件箱", "请保护私信内容，禁止公开回复。", "请核对 X 用户 ID 和私有 OAuth 令牌文件"],
  ja: ["使い方", "X の非公開メッセージの送信者", "受信箱を開く", "内容を公開したり、公開返信したりしないでください。", "X のユーザー ID と非公開の OAuth トークンファイルを確認してください"],
  es: ["uso", "Mensaje privado de X de", "Abrir los mensajes privados", "Mantén el mensaje privado. Nunca respondas en público.", "Comprueba el ID de X y el archivo privado del token OAuth"],
};
const all = (value: string) => ({ en: value, zh: value, ja: value, es: value });

export function dmWake(lang: Locale, request?: RequestX): WakeCli {
  const [usage, from, open, confidential, check] = labels[lang];
  const token = "OCS_HOME/xdm/token";
  const L = wakeMessages(lang, {
    id: "xdm", name: all("X DM"), cli: "X API", install: all(token), login: all(token), idHint: all("inbox-<id>"), passThrough: "",
  });
  return {
    platform: XDM,
    L: {
      ...L,
      usage: usage + ": shikigami xdm watch <account-id> [--to <ocs>] [--for <30m|8h|7d>] [--once]\n" +
        "       shikigami xdm unwatch inbox-<account-id> | list [--json] | status [--json] | start | serve [--once] | stop | autostart on|off\n" +
        "       " + token + " (0600, OAuth 2.0 dm.read tweet.read users.read)",
      replied: (name) => "[X DM] " + from + " " + name,
      replyHint: open, onlyLark: confidential, replyStyle: "", styleAgain: "",
      authFailed: (detail) => "[X DM] " + check + " " + token + " (" + detail + ")",
    },
    binary: () => "X API", runner: (_, env) => inboxRunner(env, request),
    selfIds: async () => ({}), interval: 300, steady: true, privateReceipts: true,
    allowWatch: (state, watch, message) => state.watches.some((w) =>
      w.id === watch.id && w.owner === watch.owner && w.chat === message.chat_id && w.expires > Date.now()
      && Number(message.message_position) > Number(w.position)),
  };
}

export async function cmdDM(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Locale, env: NodeJS.ProcessEnv = process.env, request?: RequestX): Promise<void> {
  const cli = dmWake(lang, request), { L } = cli;
  const [verb, account] = parsed.positional;
  if (verb !== "watch") return wakeCommand(cli, parsed, env);
  if (process.platform === "win32") throw Error(L.windows);
  if (parsed.positional.length !== 2 || !ACCOUNT.test(account) || [...parsed.flags.keys()].some((k) => !["once", "for", "to"].includes(k))) throw Error(L.usage);
  const flag = (k: string) => { const value = parsed.flags.get(k); return typeof value === "string" ? value : undefined; };
  const W = wakeCommands(cli), owner = W.resolveOwner(flag("to"), L, env), ttlMs = parseTtl(flag("for"), L);
  const result = await inboxRunner(env, request)(["verify", account]);
  if (result.code !== 0) throw Error(L.authFailed(result.stderr));
  await W.watch({ id: "inbox-" + account, chat: account, as: "user", owner, ttlMs, chatWide: true,
    position: Date.now(), thread: null, once: parsed.flags.has("once") }, L, env);
}
