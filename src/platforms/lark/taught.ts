// What the user once said to answer, so that they need not say it again: when somebody asks nearly the same in a direct chat,
// the request to the user shows it with its day, and a yes sends that. Nothing goes out from here without their yes.
// Only their own words are kept, never what an AI made of them, on this computer and for a while (docs/oncall.md).
import { randomUUID } from "node:crypto";
import { delicate } from "../../front/delicate.ts";
import type { Locale } from "../../i18n.ts";
import { asked } from "../../matters.ts";
import { refusal } from "./memory.ts";
import type { Desk } from "./oncall.ts";
import { circleOf, keyOf } from "./people.ts";

/** `who`: the key of whom it was said to. `at`: when the user last stood by it. */
export type Taught = { id: string; asked: string; words: string; who: string; name: string; at: number };
/** What a request to the user knows of it, and the reply that comes of it. */
export type Lesson = { asked: string; /** The answer that was shown, and which. */ old?: { id: string; words: string } };

/** After so long it may not be true any more. */
export const FRESH_MS = 60 * 86_400_000;
const MOST = 200;
/** Money, secrets, accounts, family, health, papers and addresses: of one person, or nothing to have lying about. */
const personal = (text: string): boolean => delicate(text) || refusal({ path: "", trail: [], text }) !== undefined || /@|\d{6,}/.test(text);
/** It was an answer for that day only. */
const PASSING = /今天|明天|后天|今晚|明早|明晚|今早|上午|下午|晚上|刚才|待会|等会|等下|稍后|马上|这周|下周|本周|周[一二三四五六日末]|星期|\d\s*点|\d{1,2}[:：]\d{2}|今日|明日|明後日|今夜|来週|今週|[月火水木金土日]曜|あとで|(?<!\p{L})(?:today|tomorrow|tonight|this (?:week|morning|afternoon|evening)|next week|later|soon|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{1,2}\s*[ap]m|hoy|mañana|esta (?:tarde|noche|semana)|luego|pronto|lunes|martes|miércoles|jueves|viernes|sábado|domingo)(?!\p{L})/iu;
const PAIR = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]{2}$/u;

const list = (main: Desk): Taught[] => (main.db.query("select v from local where k glob 'taught:*' and v!='null' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Taught);
const drop = (main: Desk, id: string) => main.db.run("delete from local where k=?", ["taught:" + id]);
/** Whom a direct chat is with; undefined for a group. */
function peerIn(desk: Desk, chat: string): string | undefined {
  const t = desk.get<{ target: { scope: string; peer?: string } } | null>("room:" + chat)?.target;
  return t?.scope === "person" ? keyOf(desk.app, t.peer ?? chat) : undefined;
}
/** How many words two questions share, or 0 when that is not enough. Three pairs of Chinese characters are about one word and a half. */
function shared(a: readonly string[], b: ReadonlySet<string>): number {
  const both = a.filter((x) => b.has(x));
  return both.length >= Math.max(both.some((x) => PAIR.test(x)) ? 3 : 2, Math.ceil(Math.min(a.length, b.size) / 2)) ? both.length : 0;
}

/** What the user answered to nearly the same question, to somebody of the same circle: work stays out of private life, and the other way round. */
export function taughtFor(main: Desk, desk: Desk, chat: string, question: string, now = Date.now()): Taught | undefined {
  for (const t of list(main)) if (now - t.at > FRESH_MS) drop(main, t.id);
  const who = peerIn(desk, chat);
  if (who === undefined || personal(question)) return undefined;
  const words = new Set(asked(question)), circle = circleOf(main, who);
  return list(main).filter((t) => circleOf(main, t.who) === circle && (t.who === who || !t.name || !t.words.includes(t.name)))
    .map((t) => ({ t, n: shared(asked(t.asked), words) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || b.t.at - a.t.at)[0]?.t;
}

/** The answer went out. Their words are kept; one that they stood by again counts from today. */
export function learnt(main: Desk, desk: Desk, chat: string, name: string, words: string | null, l: Lesson, now = Date.now()): void {
  const old = l.old && main.get<Taught | null>("taught:" + l.old.id);
  if (old && words === old.words) return main.set("taught:" + old.id, { ...old, at: now } satisfies Taught);
  const who = peerIn(desk, chat);
  if (words === null || who === undefined || personal(l.asked + "\n" + words) || PASSING.test(words) || asked(l.asked).length < 2 || asked(words).length < 2) return;
  const id = randomUUID();
  main.set("taught:" + id, { id, asked: l.asked, words, who, name, at: now } satisfies Taught);
  for (const t of list(main).sort((a, b) => b.at - a.at).slice(MOST)) drop(main, t.id);
}

const DAYS: Record<Locale, string> = { zh: "zh-CN", en: "en-US", ja: "ja-JP", es: "es-ES" };
const says: Record<Locale, (day: string, name: string, words: string) => string> = {
  zh: (d, n, w) => d + "你回「" + n + "」时答过：「" + w + "」\n同意就照这句回，不合适就写一句新的。",
  en: (d, n, w) => "On " + d + " you answered " + n + ": “" + w + "”\nA yes sends that again. If it does not fit, write a new answer.",
  ja: (d, n, w) => d + "に「" + n + "」へこう答えています:「" + w + "」\n承諾するとこの内容で返信します。合わなければ新しい答えを書いてください。",
  es: (d, n, w) => "El " + d + " respondiste a " + n + ": «" + w + "»\nUn sí vuelve a enviar eso. Si no encaja, escribe otra respuesta.",
};
/** For the request to the user. */
export const taughtLine = (t: Taught, l: Locale): string => says[l](new Date(t.at).toLocaleDateString(DAYS[l], { month: l === "zh" || l === "ja" ? "long" : "short", day: "numeric" }), t.name, t.words.replace(/\s+/g, " "));
