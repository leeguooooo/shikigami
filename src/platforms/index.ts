// Platform registry: the only place core code learns which platforms exist (docs/platforms.md).
import type { Config } from "../policy.ts";
import type { Locale } from "../i18n.ts";
import type { ChatPlatform, TaskPlatform } from "./types.ts";
import { LARK_CHAT } from "./lark/chat.ts";
import { User as LarkTasks, LARK_CHAT_RE } from "./lark/tasks.ts";
import { DINGTALK_CHAT, DINGTALK_CHAT_RE } from "./dingtalk/chat.ts";
import { DingTalkTasks } from "./dingtalk/tasks.ts";
import { WECHAT_CHAT } from "./wechat/chat.ts";
import { SLACK_CHAT } from "./slack/chat.ts";
import { TELEGRAM_CHAT } from "./telegram/chat.ts";
import { MAIL_CHAT } from "./mail/chat.ts";
import { XDM } from "./xdm/chat.ts";
import { X_CHAT } from "./x/chat.ts";

export type PlatformId = "lark" | "dingtalk" | "wechat" | "slack" | "telegram" | "mail" | "x" | "xdm";

/** `platform` in config.json; Lark when absent (configurations written before there was a choice). */
export function platformId(cfg: Pick<Config, "platform">): string {
  return cfg.platform ?? "lark";
}

const taskPlatforms: Record<string, (cfg: Config) => TaskPlatform> = {
  lark: (cfg) => new LarkTasks(cfg),
  dingtalk: (cfg) => new DingTalkTasks(cfg),
};

/** Register a task platform. Built-in platforms register themselves at the bottom of this file. */
export function registerTaskPlatform(id: string, create: (cfg: Config) => TaskPlatform) {
  taskPlatforms[id] = create;
}

const chatIds: Record<string, RegExp> = { lark: LARK_CHAT_RE, dingtalk: DINGTALK_CHAT_RE };

/** Whether `id` is a chat id of `platform`, without signing in (the executor checks approved external sends with it). */
export function isChatIdOf(platform: string, id: string): boolean {
  return chatIds[platform]?.test(id) === true;
}

const chatPlatforms: Record<string, ChatPlatform> = {};
const builtIn = (): Record<string, ChatPlatform> => ({ lark: LARK_CHAT, dingtalk: DINGTALK_CHAT, wechat: WECHAT_CHAT, slack: SLACK_CHAT, telegram: TELEGRAM_CHAT, mail: MAIL_CHAT, x: X_CHAT, xdm: XDM });

export function registerChatPlatform(platform: ChatPlatform) {
  chatPlatforms[platform.id] = platform;
}

/** The message side of a platform, for `shikigami <platform> …` and its poller. */
export function chatPlatform(id: string): ChatPlatform {
  const platform = chatPlatforms[id] ?? builtIn()[id];
  if (!platform) throw Error("Unknown chat platform: " + id);
  return platform;
}

export function chatPlatformIds(): string[] {
  return [...new Set([...Object.keys(builtIn()), ...Object.keys(chatPlatforms)])];
}

/** A platform's `shikigami <id> …` command: its flags and entry point. Loaded on demand. */
export interface PlatformCommand {
  spec: { value: readonly string[]; bool: readonly string[] };
  run(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Locale): Promise<void>;
  /** What `--help` prints; `words` are the subcommands before it. */
  help(words: string[], lang: Locale): string;
}

const WECHAT_ONCALL: Record<Locale, string> = {
  en: "status | cover <name> | cover group <name> | cover all | take back [<name>] | note <chat> <text> | followup …",
  zh: "status | cover <名字> | cover group <群名> | cover all | take back [<名字>] | note <会话> <内容> | followup …",
  ja: "status | cover <名前> | cover group <グループ名> | cover all | take back [<名前>] | note <チャット> <内容> | followup …",
  es: "status | cover <nombre> | cover group <nombre> | cover all | take back [<nombre>] | note <chat> <texto> | followup …",
};
const commands: Record<string, () => Promise<PlatformCommand>> = {
  lark: async () => {
    const m = await import("./lark/cli.ts");
    return { spec: m.LARK_SPEC, run: m.cmdLark, help: m.larkHelp };
  },
  dingtalk: async () => {
    const m = await import("./dingtalk/cli.ts");
    return { spec: m.DINGTALK_SPEC, run: m.cmdDingtalk, help: (_, lang) => m.dingtalkWake(lang).L.usage };
  },
  wechat: async () => {
    const m = await import("./wechat/cli.ts");
    return { spec: m.WECHAT_SPEC, run: m.cmdWechat, help: (_, lang) => m.wechatWake(lang).L.usage + "\n       shikigami wechat oncall " + WECHAT_ONCALL[lang] };
  },
  slack: async () => {
    const m = await import("./slack/cli.ts");
    return { spec: m.SLACK_SPEC, run: m.cmdSlack, help: (_, lang) => m.slackWake(lang).L.usage };
  },
  telegram: async () => {
    const m = await import("./telegram/cli.ts");
    return { spec: m.TELEGRAM_SPEC, run: m.cmdTelegram, help: (_, lang) => m.telegramWake(lang).L.usage };
  },
  mail: async () => {
    const m = await import("./mail/cli.ts");
    return { spec: m.MAIL_SPEC, run: m.cmdMail, help: (_, lang) => m.mailWake(lang).L.usage };
  },
  xdm: async () => {
    const m = await import("./xdm/cli.ts");
    return { spec: m.XDM_SPEC, run: m.cmdDM, help: (_, lang) => m.dmWake(lang).L.usage };
  },
  x: async () => {
    const m = await import("./x/cli.ts");
    return { spec: m.X_SPEC, run: m.cmdX, help: (_, lang) => m.xWake(lang).L.usage };
  },
  // Only looked at by hand: no wake, no poller, nothing is sent.
  xiaohongshu: async () => {
    const [m, { XIAOHONGSHU }] = await Promise.all([import("./check.ts"), import("./xiaohongshu/site.ts")]);
    return { spec: m.CHECK_SPEC, run: (parsed, lang) => m.cmdCheck(XIAOHONGSHU, parsed, lang), help: (_, lang) => m.checkTexts[lang].usage("xiaohongshu") };
  },
  douyin: async () => {
    const [m, { DOUYIN }] = await Promise.all([import("./check.ts"), import("./douyin/site.ts")]);
    return { spec: m.CHECK_SPEC, run: (parsed, lang) => m.cmdCheck(DOUYIN, parsed, lang), help: (_, lang) => m.checkTexts[lang].usage("douyin") };
  },
};

export function platformCommand(id: string): (() => Promise<PlatformCommand>) | undefined {
  return Object.hasOwn(commands, id) ? commands[id] : undefined;
}

export function createTaskPlatform(cfg: Config): TaskPlatform {
  const create = taskPlatforms[platformId(cfg)];
  if (!create) throw Error("Unknown platform: " + platformId(cfg) + " (known: " + Object.keys(taskPlatforms).join(", ") + ")");
  const api = create(cfg);
  if (!api.capabilities.tasks) throw Error("Platform " + api.id + " has no tasks; it supports message wake only");
  return api;
}