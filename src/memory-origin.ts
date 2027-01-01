// Where something that is remembered comes from (docs/memory.md): which chat, recording, session or note, who said it, when,
// and whether these are their words, an AI's or the user's. What is not known is left out, and never guessed.
import type { Locale } from "./i18n.ts";

export interface Origin {
  kind: "recording" | "chat" | "mail" | "session" | "note" | "report" | "import" | "user";
  /** The app it was in, such as lark, codex or wetype. */
  app?: string;
  /** Which chat, recording, session or note. */
  name: string;
  /** Who said it; "me" is the user. */
  who?: string;
  at?: number;
  /** Only when it was written down is known, not when it was said. */
  exact?: false;
  place?: string;
  /** Somebody's own words, put together by an AI, or written by the user. */
  made?: "said" | "ai" | "user";
  /** What leads back there: as a link of a matter has it. */
  ref?: string;
  /** Of a session: what opens it, where ref is its address. */
  id?: string;
}

const APPS: Record<string, string | [zh: string, other: string]> = { lark: ["飞书", "Lark"], wechat: ["微信", "WeChat"], dingtalk: ["钉钉", "DingTalk"], wetype: ["微信输入法", "WeType"], slack: "Slack", telegram: "Telegram", whatsapp: "WhatsApp", claude: "Claude Code", codex: "Codex" };
const words: Record<Locale, { from: string; me: string; nowhere: string; about: string; heard: string; report: string; mail: string; mine: string; brought: string; made: Record<"said" | "ai" | "user", string> }> = {
  zh: { from: "来自", me: "你", nowhere: "不知道地点", about: "左右", heard: "录音转文字后整理", report: "式神日报", mail: "邮件", mine: "你自己写的", brought: "导入", made: { said: "原话", ai: "AI 整理", user: "你自己写的" } },
  en: { from: "From", me: "you", nowhere: "place not known", about: "about", heard: "put together from a recording", report: "Daily report", mail: "Mail", mine: "written by you", brought: "imported", made: { said: "their words", ai: "put together by AI", user: "written by you" } },
  ja: { from: "出典", me: "あなた", nowhere: "場所は不明", about: "ごろ", heard: "録音の文字起こしから整理", report: "式神日報", mail: "メール", mine: "あなたが書いた", brought: "取り込み", made: { said: "発言のまま", ai: "AI が整理", user: "あなたが書いた" } },
  es: { from: "De", me: "tú", nowhere: "lugar desconocido", about: "aprox.", heard: "resumido de una grabación", report: "Informe diario", mail: "Correo", mine: "escrito por ti", brought: "importado", made: { said: "palabras textuales", ai: "resumido por IA", user: "escrito por ti" } },
};
const two = (n: number): string => String(n).padStart(2, "0");
/** One line of it, such as "来自：飞书 · 支付对接群 · 2026-12-30 14:05 · AI 整理". */
export function originLine(o: Origin, lang: Locale): string {
  const w = words[lang], app = APPS[o.app ?? ""], d = o.at ? new Date(o.at) : undefined, time = d && d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes());
  const when = time && o.exact === false ? (lang === "zh" || lang === "ja" ? time + " " + w.about : w.about + " " + time) : time;
  return w.from + (lang === "zh" || lang === "ja" ? "：" : ": ") + [
    Array.isArray(app) ? app[lang === "zh" ? 0 : 1] : app ?? o.app, o.kind === "report" ? w.report : o.kind === "mail" ? w.mail : o.kind === "import" ? w.brought : "", o.name, o.who === "me" ? w.me : o.who, when,
    o.place || (o.kind === "recording" ? w.nowhere : ""), o.kind === "recording" && o.made === "ai" ? w.heard : o.kind === "user" ? w.mine : o.made ? w.made[o.made] : "",
  ].filter(Boolean).join(" · ");
}
