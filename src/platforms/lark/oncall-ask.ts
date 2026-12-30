// Decisions that a session needs from the user: a production release, deleting data and the like. The request goes to
// the user's own Lark chat and onto the on-call tab. Only the user's own answer counts, it goes back to that
// session, and it holds for that one request. The host's permission checks stay as they are.
import { randomUUID } from "node:crypto";
import type { Desk } from "./oncall.ts";
import type { LarkMessage } from "./chat.ts";
import { option, type Choice } from "../../choices.ts";
import { localeOf, promptLocale, type Locale } from "../../i18n.ts";
import { selfTyped } from "../../idle.ts";
import { reaches } from "../../sessions/put-state.ts";
import { canWait } from "../../wake.ts";
import { verdict } from "./verdict.ts";
import { ME } from "./card.ts";
import { textHash } from "./sent-log.ts";
import type { Lesson } from "./taught.ts";
import { postponed } from "./oncall-later.ts";
import { alive, asleep, choice, gist, noticeOf, plain, raise, reached, startApp, tell, toSelf } from "./notify.ts";
import { delegateWords, isGrave, keyOf, ONLY, settings, still, widenTo, type Asked, type By, type Widen } from "./oncall-delegate.ts";
import { agrees, card, check, keptSince, leaveEnded, leaveNow, nextTen, setOwn, setText, ten, words as leaveWords, type Plan } from "./own-leave.ts";
import { active, digest, end, freeWords, grant, isFree, isStop, mandateWords, setFree, type Names, type Part } from "./oncall-mandate.ts";
import { History } from "../../sessions/history.ts";

import { workWords } from "./ask-less.ts";
export { asleep, tell };
export type Ask = {
  id: string;
  /** The session that waits. */
  owner: string;
  text: string;
  /** The same in one sentence, by the session: for a notification. */
  short?: string;
  at: number;
  /** The message in Lark; absent when it could not be sent and only the tab shows the request. */
  message?: string;
  /** Every message in Lark that shows it, with its number where several are listed. */
  shown?: { id: string; n?: number }[];
  /** Waits to be listed together with others. */
  pooled?: boolean;
  /** A yes covers a kind of work for some hours, of this session and these others (oncall-mandate.ts). */
  mandate?: { hours: number; with: string[] };
  state: "open" | "yes" | "no" | "words" | "expired";
  /** A chat message that waits for the user's yes: it covers this text in this chat, once. */
  message_for?: { chat: string; hash: string; used?: boolean; /** What it is called, for a chat that is not in Lark. */ title?: string };
  /** A plugin run that waits for the user's yes: it covers exactly that run, once (src/plugins.ts). */
  run_for?: { hash: string; used?: boolean };
  /** About a follow-up ("lark:3"): the service acts on the answer itself, no session is told. */
  follow?: string;
  /** Somebody waits for an answer that only the user has: what they say becomes the reply (oncall-unsure.ts), no session is told. */
  reply?: { app: Desk["app"]; chat: string; name: string; /** What they asked, and what the user once answered to that: a yes sends it (taught.ts). */ lesson?: Lesson };
  /** A phone that wants to be paired: the Mac app acts on the answer, no session is told. */
  phone?: { key: string; name: string; code: string; until: number; /** It is another Mac of the user. */ mac?: boolean };
  /** The user's own leave (own-leave.ts): a yes makes it hold. Nobody else can say it. */
  leave?: Plan;
  /** The options that somebody else was given, and the one they named. */
  choice?: Choice; picked?: number;
  /** The user was told what came of it. */
  back?: true;
  /** What the user wrote instead of a plain yes or no. */
  words?: string;
  /** standing: agreed at once, because the user lets this session look things up without asking. */
  via?: "lark" | "tab" | "chat" | "standing";
  /** Without Lark: put to the user in their own chat of this app, under this number. there: only the app takes the answer. */
  own?: { app: Desk["app"]; n: number; at: number; there?: true };
  /** The session says that it only looks. */
  readOnly?: boolean;
  /** What of it cannot be undone, in the session's words. */
  final?: string;
  /** Several such things of this session, put as one question: one answer holds for all. text, short and final have them all. */
  parts?: Part[];
  /** Until then more of them may be added, so nobody sees it yet: what the user agrees to must not grow after they read it. */
  gather?: number;
  /** Why nothing that can be undone does, in the session's words. */
  noWay?: string;
  /** What the session looked up before it asked, and what it advises (ask-less.ts). */
  checked?: string; advise?: string;
  /** Was in a summary that has no message to answer to. */
  summed?: true;
  /** Left undone while the user gives sessions a free hand: a notification on the Mac, and in Lark only the next summary. */
  left?: boolean;
  /** The Mac was given a notification for one that was left. */
  seen?: true;
  /** The permission check of the session's own host stopped it. */
  blocked?: boolean;
  /** A question without hurry: no message and no notification, only on the list, after the others. */
  calm?: boolean;
  /** The user can answer it with "and do not ask again for read-only work". */
  offer?: boolean;
  /** They did. */
  always?: boolean;
  /** The user can answer it with "and this person decides in our direct chat too". */
  widen?: Widen;
  /** They did, and it is set. */
  wide?: boolean;
  /** So far only a notification on the Mac: it goes to Lark then, unless it is answered. Kept here, so a restart loses nothing. */
  lark?: { at: number; key: string; tries?: number };
  /** The user wants to be asked again then. Until then it waits, without a yes or a no. */
  later?: number;
  /** When it was put to them again. */
  again?: number;
  /** Their replies that only said "later". */
  heard?: string[];
  decided?: number;
  /** It went to people who decide for the user (oncall-deputy.ts). */
  to?: Asked;
  /** It was meant for them, and the user is asked after all: they could not be, or one agreed and another objected. */
  moved?: { names: string; yes?: string; no?: string; said?: string };
  /** Who answered it; absent when nobody but the user could. */
  by?: By;
  /** An answer that no longer counts. */
  before?: { state: string; words?: string; by?: By; decided?: number };
  /** The session said that it starts now. */
  begun?: number;
  /** Somebody objected after that. */
  objected?: { by: By; said?: string; at: number };
  told?: boolean;
  tries?: number;
  tried?: number;
};
const OPEN_MS = 3 * 86_400_000, CALM_MS = 14 * 86_400_000, CALM_MAX = 10, KEEP_MS = 14 * 86_400_000, AGAIN_MS = 60_000, TRIES = 10;
export const MAX_ASK = 1000, MAX_SHORT = 80;
/** The user is at the Mac: how long the notification there has before Lark. */
const MAC_MS = 5 * 60_000, LARK_TRIES = 5;
/** One message for single requests in this time; what comes meanwhile is listed in the next one. Longer while the last one is unanswered. */
const POOL_MS = 30 * 60_000, UNANSWERED_MS = 2 * 3_600_000, LISTED = 12;
const READS_MS = 7 * 86_400_000;
/** The reaction for "yes, and no more questions about read-only work". Not one that counts as a plain yes anywhere. */
const ALWAYS = "Pin";
/** The one for "yes, and they decide in our direct chat too": a handshake. Neither a yes nor a no elsewhere. */
export const WIDEN = "SHAKE";
/** A session that may look things up without asking. By its address: another session does not inherit it. */
type Reads = { owner: string; by: string; at: number; until: number };
const reads = (desk: Desk, owner: string, at: number): Reads | undefined => {
  const r = desk.get<Reads | null>("reads:" + owner);
  return r && r.until > at && (r.by === desk.me() || r.by === ME) ? r : undefined;
};
/** What the tab shows of them, with what each did since. */
export function standing(desk: Desk, at = Date.now()): { owner: string; until: number; count: number; last: { at: number; text: string }[] }[] {
  const rows = (desk.db.query("select v from local where k glob 'reads:*' and v!='null' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Reads);
  return rows.filter((r) => reads(desk, r.owner, at)).sort((a, b) => a.at - b.at).map((r) => {
    const done = all(desk).filter((a) => a.via === "standing" && a.owner === r.owner && a.at >= r.at);
    return { owner: r.owner, until: r.until, count: done.length, last: done.slice(-3).reverse().map((a) => ({ at: a.at, text: a.text })) };
  });
}
/** The user takes it back. */
export const recall = (desk: Desk, owner: string): void => { desk.db.run("delete from local where k=?", ["reads:" + owner]); };

export const all = (desk: Desk): Ask[] =>
  (desk.db.query("select v from local where k glob 'ask:*' and v!='null' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask).sort((a, b) => a.at - b.at);
export const save = (desk: Desk, a: Ask) => desk.set("ask:" + a.id, a);
/** After an await a request read before is old: change what is recorded now, in one transaction. */
const amendAsk = (desk: Desk, id: string, to: (now: Ask) => Ask): void => desk.db.transaction(() => {
  const now = desk.get<Ask | null>("ask:" + id);
  if (now) save(desk, to(now));
}).immediate();
export const phoneAsks = (desk: Desk) => all(desk).filter((a): a is Ask & { phone: NonNullable<Ask["phone"]> } => a.phone !== undefined);
/** Those that the user can see and answer. */
export const openAsks = (desk: Desk): Ask[] => // The answered ones stay for days, and this is asked every second.
  (desk.db.query("select v from local where k glob 'ask:*' and v glob '*\"state\":\"open\"*' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask).sort((a, b) => a.at - b.at).filter((a) => a.state === "open" && a.gather === undefined);

const words = {
  zh: { title: (o: string) => "🙋 等你决定（" + o + "）", how: "👍 同意，👎 不同意，也可以直接回复这条消息。只对这一件事有效。不急就回「明早再说」。", told: "有会话在等你决定", message: (t: string) => "要发到「" + t + "」：" },
  en: { title: (o: string) => "🙋 Waiting for you (" + o + ")", how: "👍 yes, 👎 no, or reply to this message. It holds for this one request. Not now? Reply “ask me tomorrow”.", told: "A session is waiting for your decision", message: (t: string) => "To send in " + t + ":" },
  ja: { title: (o: string) => "🙋 判断待ち（" + o + "）", how: "👍 承認、👎 却下。このメッセージへの返信でも構いません。この件だけに有効です。急がないときは「明日また聞いて」と返信してください。", told: "セッションが判断を待っています", message: (t: string) => "「" + t + "」に送る内容:" },
  es: { title: (o: string) => "🙋 Esperan tu decisión (" + o + ")", how: "👍 sí, 👎 no, o responde a este mensaje. Vale solo para esta petición. ¿Ahora no? Responde «pregúntame mañana».", told: "Una sesión espera tu decisión", message: (t: string) => "Para enviar en " + t + ":" },
} satisfies Record<Locale, unknown>;
export const askWords: Record<Locale, { readOnly: string; blocked: string; always: string; button: string; confirm: string; list: string; until: (t: string, n: number) => string; recall: string }> = {
  zh: { readOnly: "🔍 会话说明这件事只读：不写、不删、不发消息、不发布、不花钱、不读密钥的值。", blocked: "⛔ 那个会话自己的权限检查拦下了这一步，所以来问。你同意后它再试一次，还是不行，就要你到那个会话里点同意或者说一句。", always: "📌 同意，而且这个会话 7 天内的只读操作不用再问。", button: "这个会话的只读操作，以后不用问", confirm: "同意下面这件事，而且这个会话 7 天内的只读操作都不用再问？只读是指不写、不删、不发消息、不发布、不花钱、不读密钥的值。随时可以在这个标签上收回。", list: "只读操作不用问的会话", until: (t, n) => "到 " + t + "，用了 " + n + " 次", recall: "收回" },
  en: { readOnly: "🔍 The session says this only reads: no writing, deleting, messages, releases, spending or values of secrets.", blocked: "⛔ The session's own permission check stopped this, so it asks you. After a yes it tries once more. If that is refused too, approve it or say so in that session.", always: "📌 yes, and no more questions about read-only work of this session for 7 days.", button: "Stop asking for this session's read-only work", confirm: "Agree to this, and to all read-only work of this session for 7 days without asking? Read-only means no writing, deleting, messages, releases, spending or values of secrets. You can take it back on this tab at any time.", list: "Sessions that need not ask for read-only work", until: (t, n) => "until " + t + ", used " + n + (n === 1 ? " time" : " times"), recall: "Take back" },
  ja: { readOnly: "🔍 セッションの説明では読み取りだけです。書き込み、削除、メッセージ送信、リリース、支払い、秘密情報の値の読み取りはしません。", blocked: "⛔ セッション自身の権限チェックで止まったため、確認しています。承認するともう一度試します。それでも止まる場合は、そのセッションで承認するか、ひと言伝えてください。", always: "📌 承認し、このセッションの読み取りは 7 日間確認しない。", button: "このセッションの読み取りは今後確認しない", confirm: "次のことを承認し、このセッションの読み取りは 7 日間確認なしにしますか？読み取りとは、書き込み、削除、メッセージ送信、リリース、支払い、秘密情報の値の読み取りをしないことです。このタブでいつでも取り消せます。", list: "読み取りの確認が不要なセッション", until: (t, n) => t + " まで、" + n + " 回使用", recall: "取り消す" },
  es: { readOnly: "🔍 La sesión dice que solo lee: no escribe, borra, envía mensajes, publica, gasta ni lee valores secretos.", blocked: "⛔ El control de permisos de la propia sesión lo paró, por eso pregunta. Con tu sí lo intenta otra vez. Si se vuelve a parar, apruébalo o dilo en esa sesión.", always: "📌 sí, y no preguntar más por lecturas de esta sesión durante 7 días.", button: "No preguntar más por lecturas de esta sesión", confirm: "¿Aceptar esto y todas las lecturas de esta sesión durante 7 días sin preguntar? Solo leer significa no escribir, borrar, enviar mensajes, publicar, gastar ni leer valores secretos. Puedes retirarlo en esta pestaña cuando quieras.", list: "Sesiones que no preguntan por lecturas", until: (t, n) => "hasta " + t + ", usado " + n + (n === 1 ? " vez" : " veces"), recall: "Retirar" },
};
export const laterWords: Record<Locale, { hour: string; morning: string; at: (t: string) => string; ok: (t: string, n: number) => string }> = {
  zh: { hour: "1 小时后再问", morning: "明早再问", at: (t) => "⏰ " + t + " 再问你", ok: (t, n) => "好，" + (n > 1 ? "这 " + n + " 件" : "") + t + " 再问你。想提前决定，随时点 👍 或 👎。" },
  en: { hour: "Ask in an hour", morning: "Ask tomorrow", at: (t) => "⏰ Asks you again " + t, ok: (t, n) => "OK, " + (n > 1 ? "these " + n + " come" : "it comes") + " up again " + t + ". 👍 or 👎 still works before that." },
  ja: { hour: "1 時間後に聞く", morning: "明日の朝に聞く", at: (t) => "⏰ " + t + " にもう一度確認します", ok: (t, n) => "わかりました。" + (n > 1 ? "この " + n + " 件は" : "") + t + " にもう一度確認します。それまでも 👍 か 👎 で答えられます。" },
  es: { hour: "En una hora", morning: "Mañana por la mañana", at: (t) => "⏰ Vuelve a preguntar: " + t, ok: (t, n) => "Vale, " + (n > 1 ? "estas " + n + " vuelven" : "vuelve") + " a salir: " + t + ". Hasta entonces 👍 o 👎 también valen." },
};
export const laterTime = (at: number, l: Locale): string => new Date(at).toLocaleString(l, { month: l === "zh" || l === "ja" ? "numeric" : "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const phoneWords: Record<Locale, { title: string; text: (name: string, code: string) => string; how: string; told: string }> = {
  zh: { title: "📱 有手机要连接你的 Mac", text: (n, c) => "「" + n + "」要连接你的 Mac，它显示的数字应该是：" + c + "\n连上以后，它可以开关值班、替你同意请示。以后可以在 Mac 上式神的「设置 > 设备」里断开。", how: "数字和手机上一样，👍 同意，或者直接回复这 6 位数字。不一样，或者不是你在连，就 👎。30 分钟内有效。", told: "有手机要连接你的 Mac" },
  en: { title: "📱 A phone wants to connect to your Mac", text: (n, c) => "“" + n + "” wants to connect to your Mac. It should show: " + c + "\nIt can then switch on-call and agree to requests for you. Disconnect it later in Shikigami on the Mac, under Settings > Devices.", how: "If the phone shows the same number, 👍 or reply with the six digits. If not, or if this is not you, 👎. Valid for 30 minutes.", told: "A phone wants to connect to your Mac" },
  ja: { title: "📱 スマホが Mac への接続を求めています", text: (n, c) => "「" + n + "」が Mac への接続を求めています。スマホに表示される数字: " + c + "\n接続すると、当番の切り替えや依頼への同意ができるようになります。あとから Mac の式神の「設定 > デバイス」で接続を解除できます。", how: "スマホの数字と同じなら 👍、またはこの 6 桁を返信してください。違うとき、心当たりがないときは 👎。30 分間有効です。", told: "スマホが Mac への接続を求めています" },
  es: { title: "📱 Un teléfono quiere conectarse a tu Mac", text: (n, c) => "«" + n + "» quiere conectarse a tu Mac. Debería mostrar: " + c + "\nPodrá controlar la guardia y aceptar solicitudes por ti. Puedes desconectarlo después en Shikigami en el Mac, en Ajustes > Dispositivos.", how: "Si el teléfono muestra el mismo número, 👍 o responde con los seis dígitos. Si no, o si no eres tú, 👎. Vale 30 minutos.", told: "Un teléfono quiere conectarse a tu Mac" },
};
const macWords: typeof phoneWords = {
  zh: { title: "💻 另一台 Mac 要连接这台 Mac", text: (n, c) => "「" + n + "」要连接你的这台 Mac，它显示的数字应该是：" + c + "\n连上以后，两台可以互相切换，各自能开关对方的值班、同意对方的请示。以后可以在式神的「设置 > 设备」里断开。", how: "数字和那台 Mac 上一样，👍 同意，或者直接回复这 6 位数字。不一样，或者不是你在连，就 👎。30 分钟内有效。", told: "另一台 Mac 要连接这台 Mac" },
  en: { title: "💻 Another Mac wants to connect to this Mac", text: (n, c) => "“" + n + "” wants to connect to this Mac of yours. It should show: " + c + "\nYou can then switch between the two, and each can control on-call and agree to requests on the other. Disconnect it later in Shikigami, under Settings > Devices.", how: "If that Mac shows the same number, 👍 or reply with the six digits. If not, or if this is not you, 👎. Valid for 30 minutes.", told: "Another Mac wants to connect to this Mac" },
  ja: { title: "💻 別の Mac がこの Mac への接続を求めています", text: (n, c) => "「" + n + "」がこの Mac への接続を求めています。その Mac に表示される数字: " + c + "\n接続すると 2 台を互いに切り替えられ、相手の当番の切り替えや依頼への同意もできるようになります。あとから式神の「設定 > デバイス」で接続を解除できます。", how: "その Mac の数字と同じなら 👍、またはこの 6 桁を返信してください。違うとき、心当たりがないときは 👎。30 分間有効です。", told: "別の Mac がこの Mac への接続を求めています" },
  es: { title: "💻 Otro Mac quiere conectarse a este Mac", text: (n, c) => "«" + n + "» quiere conectarse a este Mac tuyo. Debería mostrar: " + c + "\nPodrás cambiar entre los dos, y cada uno podrá controlar la guardia y aceptar solicitudes en el otro. Puedes desconectarlo después en Shikigami, en Ajustes > Dispositivos.", how: "Si ese Mac muestra el mismo número, 👍 o responde con los seis dígitos. Si no, o si no eres tú, 👎. Vale 30 minutos.", told: "Otro Mac quiere conectarse a este Mac" },
};
const deviceWords = (p: NonNullable<Ask["phone"]>, l: Locale) => (p.mac ? macWords : phoneWords)[l];
const calmWords: Record<Locale, { mark: string; more: (n: number) => string }> = {
  zh: { mark: "☕ 不急，有空再答。", more: (n) => "另外有 " + n + " 个不急的问题，在 App 的总览里，几个可以一起答。" },
  en: { mark: "☕ No hurry, answer when you have time.", more: (n) => (n === 1 ? "One question without hurry is" : n + " questions without hurry are") + " in the app, on the Overview." },
  ja: { mark: "☕ 急ぎではありません。時間のあるときに答えてください。", more: (n) => "ほかに急ぎでない質問が " + n + " 件、アプリの概要にあります。" },
  es: { mark: "☕ Sin prisa, responde cuando puedas.", more: (n) => (n === 1 ? "Hay una pregunta sin prisa" : "Hay " + n + " preguntas sin prisa") + " en la app, en el resumen." },
};
/** Whose answer is waited for: in a direct round those who were asked so far. */
export const waitsFor = (to: Asked): string => to.people.filter((p) => to.posts.some((x) => x.to.includes(p.id))).map((p) => p.name).join(", ");
/** What the user should know about a request besides its text. */
export const marks = (a: Pick<Ask, "readOnly" | "blocked" | "mandate" | "final" | "left" | "to" | "moved" | "calm" | "checked" | "advise"> & { owner?: string }, l: Locale): string[] => [...(a.checked ? [workWords[l].checked + a.checked] : []), ...(a.advise ? [workWords[l].advise + a.advise] : []), ...(a.to ? [delegateWords[l].waits(waitsFor(a.to), a.to.title)] : []), ...(a.moved ? [a.moved.no ? delegateWords[l].objected(a.moved.yes ?? "", a.moved.no, a.moved.said) : delegateWords[l].moved(a.moved.names)] : []), ...(a.mandate ? [mandateWords[l].terms(a.mandate.hours, [...(a.owner ? [a.owner] : []), ...a.mandate.with])] : []), ...(a.final ? [freeWords[l].final + a.final] : []), ...(a.left ? [freeWords[l].noted] : []), ...(a.readOnly ? [askWords[l].readOnly] : []), ...(a.blocked ? [askWords[l].blocked] : []), ...(a.calm ? [calmWords[l].mark] : [])];
/** What comes before a message that waits for a yes. */
export const toChat = (title: string, l: Locale): string => words[l].message(title);
const lang = (desk: Desk): Locale => localeOf(desk.get("locale"));

/** `relayed`: another session asks for the owner. Then what the user allowed the owner does not answer it, and it cannot be allowed for good. */
export type About = { short?: string; calm?: boolean; readOnly?: boolean; final?: string; noWay?: string; blocked?: boolean; relayed?: boolean; follow?: string; reply?: Ask["reply"]; phone?: Ask["phone"]; mandate?: Ask["mandate"]; widen?: Widen; leave?: Plan; choice?: Choice; checked?: string; advise?: string; run?: Ask["run_for"] };
/** Only reads, and the user agreed to that beforehand. */
export const stands = (desk: Desk, owner: string, about: About, at: number): boolean => about.readOnly === true && !about.blocked && ((!about.relayed && reads(desk, owner, at) !== undefined) || isFree(desk, at));
/** Put a request to the user. The same open request of the same session is not sent twice. */
export async function ask(desk: Desk, owner: string, text: string, at = Date.now(), to?: Ask["message_for"], about: About = {}): Promise<Ask> {
  const p = about.phone && deviceWords(about.phone, lang(desk)), body = p ? p.text(about.phone!.name, about.phone!.code.slice(0, 3) + " " + about.phone!.code.slice(3)) : text.trim();
  if (body === "" || body.length > (to || about.run || about.follow || about.reply || about.leave ? 4 * MAX_ASK : MAX_ASK)) throw Error("ask <what you want to do, its effect and how to undo it, at most " + MAX_ASK + " characters> [<session>]");
  if (!desk.isSetUp()) throw Error("On-call is not set up: ask the user in this session");
  const same = all(desk).find((a) => a.state === "open" && a.owner === owner && (a.text === body || a.parts?.some((x) => x.text === body)) && a.follow === about.follow && a.run_for?.hash === about.run?.hash);
  if (same) return same;
  const a: Ask = { id: randomUUID().slice(0, 8), owner, text: body, at, state: "open", ...(about.short ? { short: about.short } : {}), ...(to ? { message_for: to } : {}), ...(about.follow ? { follow: about.follow } : {}), ...(about.reply ? { reply: about.reply } : {}), ...(about.phone ? { phone: about.phone } : {}), ...(about.mandate ? { mandate: about.mandate } : {}), ...(about.final ? { final: about.final } : {}), ...(about.noWay ? { noWay: about.noWay } : {}), ...(about.readOnly ? { readOnly: true } : {}), ...(about.blocked ? { blocked: true } : {}), ...(about.widen ? { widen: about.widen } : {}), ...(about.leave ? { leave: about.leave } : {}), ...(about.checked ? { checked: about.checked } : {}), ...(about.advise ? { advise: about.advise } : {}), ...(about.run ? { run_for: about.run } : {}) };
  if (about.calm) {
    if (openAsks(desk).filter((x) => x.calm && x.owner === owner).length >= CALM_MAX) throw Error("Not noted: " + CALM_MAX + " questions of this session wait already. Take back what is settled with oncall ask --drop <id>, or put related ones into one");
    save(desk, { ...a, calm: true });
    return { ...a, calm: true };
  }
  // A yes from here does not lift a check of the host, so what the host stopped always goes to the user.
  const own = about.readOnly === true && !about.blocked && !about.relayed && to === undefined;
  if (to === undefined && stands(desk, owner, about, at)) {
    const done: Ask = { ...a, state: "yes", via: "standing", decided: at, told: true };
    save(desk, done);
    return done;
  }
  if (own) a.offer = true;
  const single = !p && !to && !about.follow && !about.reply && !about.mandate && !about.blocked && !about.widen && !about.leave && !about.run && !own;
  const free = !!about.final && !about.blocked && to === undefined && isFree(desk, at);
  if (about.final && single && !about.choice) return gathered(desk, free ? { ...a, left: true } : a, at);
  if (free) { save(desk, { ...a, left: true }); return { ...a, left: true }; }
  const off = !p && !about.leave && !about.follow && leaveNow(desk, at) !== undefined;
  if (single && (off || !due(desk, at) || asleep(at, desk))) { save(desk, { ...a, pooled: true }); return { ...a, pooled: true }; }
  save(desk, a); // on the tab from here on, also when Lark is out of reach
  // On leave the user is asked once a day. What needs a message of its own comes at that time too.
  if (off && choice(desk).lark) { save(desk, { ...a, lark: { at: nextTen(at), key: randomUUID() } }); return a; }
  if (about.reply && asleep(at, desk)) { save(desk, { ...a, lark: { at, key: randomUUID() } }); return a; } // in the morning
  // One sentence as the answer is written in Lark, also by somebody at the Mac.
  if (!p && !(about.leave && owner === SELF && desk.plan()) && !(about.reply && choice(desk).lark) && (await atTheMac(desk))) { await showFirst(desk, [a.id], at); return desk.get<Ask>("ask:" + a.id)!; }
  try {
    const message = await toSelf(desk, alone(a, lang(desk)));
    if (message !== undefined) {
      a.message = message;
      amendAsk(desk, a.id, (now) => ({ ...now, message, shown: [{ id: message }] })); // may have been answered on the tab meanwhile
      if (single) desk.set("asked-at", at);
    }
  } catch { if (choice(desk).decide !== "off") raise(desk, notice(a.id, at)); /* the Mac has it, and the tab */ }
  return a;
}
/** A session often has several things that cannot be undone at about the same time. They become one question, which nobody sees before the time is over. */
const GATHER_MS = 3 * 60_000, PARTS = 6;
const together: Record<Locale, (n: number) => string> = { zh: (n) => n + " 件撤不回的事，一起定", en: (n) => n + " things that cannot be undone, one answer", ja: (n) => "元に戻せないこと " + n + " 件、まとめて判断", es: (n) => n + " cosas que no se pueden deshacer, una respuesta" };
function gathered(desk: Desk, a: Ask, at: number): Ask {
  return desk.db.transaction(() => {
    const was = all(desk).find((x) => x.state === "open" && x.owner === a.owner && x.gather !== undefined && x.gather > at);
    const part = (x: Ask): Part => ({ text: x.text, final: x.final!, ...(x.short ? { short: x.short } : {}) });
    const parts = was ? [...(was.parts ?? [part(was)]), part(a)] : [], each = (f: (p: Part) => string, by: string) => parts.map((p, i) => i + 1 + ". " + f(p)).join(by);
    const text = each((p) => p.text, "\n\n");
    const next: Ask = was && parts.length <= PARTS && text.length <= 2 * MAX_ASK
      ? { ...was, text, parts, final: each((p) => p.final, l10n(desk)), short: together[lang(desk)](parts.length), ...(a.left ? { left: true } : {}), ...(was.noWay || a.noWay ? { noWay: [was.noWay, a.noWay].filter(Boolean).join("\n") } : {}) }
      : { ...a, gather: at + GATHER_MS };
    save(desk, next);
    return next;
  }).immediate();
}
const l10n = (desk: Desk): string => (lang(desk) === "zh" || lang(desk) === "ja" ? "；" : "; ");
/** Their time is over: from here on they are like any other. */
function release(desk: Desk, at: number): void {
  desk.db.transaction(() => { for (const a of all(desk)) if (a.state === "open" && a.gather !== undefined && a.gather <= at) save(desk, { ...a, gather: undefined, ...(a.left || isFree(desk, at) ? { left: true } : { pooled: true }) }); }).immediate();
}
/** The titles that the user knows sessions by. */
export function titles<T>(use: (names: Names) => T, open: () => Pick<History, "doing" | "close"> = () => new History()): T {
  let history: Pick<History, "doing" | "close"> | undefined;
  try { return use((owner) => { try { return (history ??= open()).doing(owner)?.title || undefined; } catch { return undefined; } }); } finally { history?.close(); }
}
/** The user's own sentence has no session that waits. */
const SELF = "shikigami";
/** Puts a leave to the user, all of it on one card. A newer one replaces the one before. */
export async function proposeLeave(desk: Desk, p: Plan, owner = SELF, at = Date.now()): Promise<Ask> {
  check(p, at);
  replaced(desk, at);
  return ask(desk, owner, cardFor(desk, p, at), at, undefined, { leave: p });
}
const replaced = (desk: Desk, at: number): void => desk.db.transaction(() => { for (const a of openAsks(desk)) if (a.leave) save(desk, { ...a, state: "expired", decided: at, told: true, back: true }); }).immediate();
/** What the user set otherwise, in every app. */
export const inUse = (desk: Desk) => [desk, ...desk.others.filter((d) => d.plan())].flatMap(settings);
export function cardFor(desk: Desk, p: Plan, at = Date.now(), l?: Locale): string {
  const named = new Set(p.rules.map((r) => keyOf(r.scope)));
  return card(desk, p, { free: isFree(desk, at), kept: inUse(desk).filter((s) => !named.has(s.key)).length }, l);
}
/** The user read the whole card in the app and pressed yes. One that still waits for an answer is replaced by it. */
export function agreedInApp(desk: Desk, p: Plan, at = Date.now()): void { check(p, at); replaced(desk, at); setOwn(desk, p, at); }
/** The session takes back a question of its own: it is settled, or no longer matters. Nobody is told. */
export function drop(desk: Desk, id: string, owner: string, at = Date.now()): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state !== "open" || !a.calm || a.owner !== owner) return false;
    save(desk, { ...a, state: "expired", decided: at, told: true });
    return true;
  }).immediate();
}
/** Requests come up on the Mac first: the user is there, or wants nothing in Lark. */
const atTheMac = async (desk: Desk): Promise<boolean> => !choice(desk).lark || (await desk.present().catch(() => false));
const notice = (id: string, at: number) => ({ id: "ask:" + id, tier: "decide" as const, title: "", text: "", at, open: { page: "home" as const, ask: id } });
/** Shows them there. The service has the time for Lark before that, whatever happens to this process. */
async function showFirst(desk: Desk, ids: string[], at: number, again = false): Promise<void> {
  const { lark, decide } = choice(desk);
  desk.db.transaction(() => {
    for (const id of ids) {
      const now = desk.get<Ask>("ask:" + id)!;
      if (now.state !== "open") continue;
      save(desk, { ...now, ...(again ? { later: undefined, again: at, own: undefined } : {}), pooled: false, lark: lark ? { at: at + MAC_MS, key: randomUUID() } : undefined });
      if (decide !== "off") raise(desk, notice(id, at));
      if (listed(now)) desk.set("asked-at", at); // what comes next is listed, as after a message
    }
  }).immediate();
  if (decide !== "off" && !alive(desk)) await startApp(desk, at).catch(() => {});
}
/** What cannot be undone waits for nobody but the user, so the Mac says so at once, also with a free hand: once for each. */
async function showLeft(desk: Desk, at: number): Promise<void> {
  if (choice(desk).decide === "off") return;
  const fresh = openAsks(desk).filter((a) => a.left && !a.later && !a.seen);
  if (fresh.length === 0) return;
  desk.db.transaction(() => { for (const { id } of fresh) { const now = desk.get<Ask>("ask:" + id)!; if (now.state === "open") { save(desk, { ...now, seen: true }); raise(desk, notice(id, at)); } } }).immediate();
  if (!alive(desk) && (await desk.present().catch(() => false))) await startApp(desk, at);
}
/** Sends to Lark what nobody answered at the Mac. No second notification. */
async function sendLate(desk: Desk, at: number): Promise<void> {
  const missed = (a: Ask) => a.lark!.tries === undefined && noticeOf(desk, "ask:" + a.id) !== undefined && reached(desk, "ask:" + a.id, at) === "failed";
  const late = openAsks(desk).filter((x) => x.lark !== undefined && (x.lark.at <= at || missed(x)));
  // By now it is night: it comes with the list in the morning, like all that can wait.
  const wait = asleep(at, desk) ? late.filter((a) => listed(a) || a.widen !== undefined) : [], go = late.filter((a) => !wait.includes(a) && !(a.reply && asleep(at, desk))), some = go.filter(listed).slice(0, LISTED);
  for (const a of wait) change(desk, a.id, (now) => ({ ...now, lark: undefined, widen: undefined, pooled: true }));
  if (go.length === 0 || !desk.isMe()) return;
  if (!desk.plan()) return showFirst(desk, go.map((a) => a.id), at); // put off for the night, and there is no Lark
  const tried = (a: Ask) => { const lark = a.lark!, tries = (lark.tries ?? 0) + 1; return change(desk, a.id, (now) => ({ ...now, lark: { ...lark, at: at + AGAIN_MS, tries } })) ? tries : undefined; };
  const stop = (a: Ask, tries: number) => { if (tries >= LARK_TRIES) change(desk, a.id, (now) => ({ ...now, lark: undefined })); }; // the tab shows it
  // The same key again after a failure or a restart: Lark does not show it twice.
  if (some.length > 1) {
    const counts = some.map((a) => ({ a, tries: tried(a) })).filter((x) => x.tries !== undefined);
    if (counts.length > 0 && !(await sendList(desk, counts.map((x) => desk.get<Ask>("ask:" + x.a.id)!), at, false, some[0]!.lark!.key).catch(() => false))) for (const x of counts) stop(x.a, x.tries!);
  }
  for (const a of some.length > 1 ? go.filter((x) => !listed(x)) : go) {
    const tries = tried(a);
    if (tries === undefined) continue; // answered a moment ago
    const id = await toSelf(desk, alone(a, lang(desk)), a.lark!.key).catch(() => undefined);
    if (id !== undefined) {
      amendAsk(desk, a.id, (now) => ({ ...now, lark: undefined, message: id, shown: [{ id }] }));
      if (listed(a)) desk.set("asked-at", at);
    } else stop(a, tries);
  }
}
/** Changes a request that is still open. */
const change = (desk: Desk, id: string, to: (now: Ask) => Ask): boolean => desk.db.transaction(() => {
  const now = desk.get<Ask | null>("ask:" + id);
  if (now?.state !== "open" || now.lark === undefined) return false;
  save(desk, to(now));
  return true;
}).immediate();
const yours: Record<Locale, string> = { zh: "要你定", en: "your decision", ja: "判断待ち", es: "decides tú" };
/** Title and text of the notification for a request. */
export function noticeText(a: Ask, name: string, l: Locale): { title: string; text: string } {
  if (a.phone) return { title: deviceWords(a.phone, l).told, text: a.phone.name };
  if (a.leave) return { title: leaveWords[l].notice, text: plain(a.text.split("\n")[0]!) };
  return { title: name + " · " + yours[l], text: a.message_for || a.follow ? plain(a.text) : a.short ? plain(a.short) : gist(a.text) };
}
/** May the notification itself take a yes? Only if it says all there is, and nothing about it is risky or hard to undo. */
export function yesAtOnce(a: Ask): boolean {
  if (a.state !== "open" || a.phone || a.run_for || a.leave || a.mandate || a.final || a.blocked || a.widen || a.calm || a.to || a.left || a.reply || isGrave(a.text) || (a.short !== undefined && isGrave(a.short))) return false;
  return (a.short !== undefined && !a.message_for && !a.follow) || a.text.replace(/\s+/g, " ").trim().replace(/[。；;.]$/, "") === noticeText(a, "", "en").text.replace(/[。；;.]$/, "");
}
const replyHow: Record<Locale, string> = {
  zh: "直接回复这条消息，说怎么答，我来写好发过去。👍 是答应，👎 是不用回。",
  en: "Reply to this message with what to say, and I write it and send it. 👍 means yes to them, 👎 means no answer is needed.",
  ja: "このメッセージに返信して、どう答えるか教えてください。文面にして送ります。👍 は承諾、👎 は返信不要です。",
  es: "Responde a este mensaje con lo que hay que decir: lo redacto y lo envío. 👍 es decirle que sí, 👎 es no responder.",
};
/** The same where an earlier answer is shown. */
const replyAgain: Record<Locale, string> = {
  zh: "👍 照上次的回，👎 不用回。想换个说法，就直接回复这条消息，我来写好发过去。",
  en: "👍 sends the earlier answer, 👎 means no answer is needed. To say something else, reply to this message, and I write it and send it.",
  ja: "👍 は前回と同じ内容で返信、👎 は返信不要です。別の答えにするときは、このメッセージに返信してください。文面にして送ります。",
  es: "👍 envía la respuesta anterior, 👎 es no responder. Para decir otra cosa, responde a este mensaje: lo redacto y lo envío.",
};
/** The message for one request. */
function alone(a: Ask, l: Locale): string {
  const w = a.phone ? undefined : a.mandate ? mandateWords[l] : words[l];
  if (a.leave) return [a.text, "", leaveWords[l].how].join("\n");
  if (a.reply) return ["🙋 " + a.text, "", (a.reply.lesson?.old ? replyAgain : replyHow)[l]].join("\n");
  return [w ? w.title(a.owner) : deviceWords(a.phone!, l).title, "", a.text, "", ...marks(a, l), w ? w.how : deviceWords(a.phone!, l).how, ...(a.offer ? [askWords[l].always] : []), ...(a.widen ? [delegateWords[l].widen(a.widen)] : [])].join("\n");
}

/** Requests that are listed together: not those with an answer of their own kind. */
const listed = (a: Ask) => !a.to && !a.phone && !a.leave && !a.run_for && !a.message_for && !a.follow && !a.reply && !a.mandate && !a.blocked && !a.offer && !a.widen && !a.left && !a.calm;
const due = (desk: Desk, at: number): boolean => (leaveNow(desk, at) ? at >= ten(at) && (desk.get<number>("asked-at") ?? 0) < ten(at) && openAsks(desk).some((a) => listed(a) && a.pooled && a.at < ten(at)) : at - (desk.get<number>("asked-at") ?? 0) >= (openAsks(desk).some((a) => listed(a) && a.message && !a.later) ? UNANSWERED_MS : POOL_MS));
const pool: Record<Locale, { title: (n: number) => string; how: string; part: (n: number) => string }> = {
  zh: { title: (n) => "🙋 有 " + n + " 件事等你决定", how: "👍 全部同意，👎 全部不同意。只同意几件，就回复编号，比如「1 3」，没写到的算不同意。都不急就回「明早再说」。", part: (n) => "（用户回复的是一条汇总，你的是第 " + n + " 件）" },
  en: { title: (n) => "🙋 " + n + " things wait for you", how: "👍 yes to all, 👎 no to all. To agree to some, reply with their numbers, such as “1 3”; the others count as a no. Not now? Reply “ask me tomorrow”.", part: (n) => "(The user replied to a list; yours is number " + n + ")" },
  ja: { title: (n) => "🙋 判断待ちが " + n + " 件あります", how: "👍 すべて承認、👎 すべて却下。一部だけ承認するときは「1 3」のように番号を返信してください。書かなかったものは却下になります。急がないときは「明日また聞いて」と返信してください。", part: (n) => "（一覧への返信です。あなたの件は " + n + " 番）" },
  es: { title: (n) => "🙋 " + n + " cosas esperan tu decisión", how: "👍 sí a todo, 👎 no a todo. Para aceptar algunas, responde con sus números, como «1 3»; las demás cuentan como un no. ¿Ahora no? Responde «pregúntame mañana».", part: (n) => "(El usuario respondió a una lista; lo tuyo es el número " + n + ")" },
};
/** Lists what waits in one message, with what an earlier one showed and nobody answered. */
async function sendPool(desk: Desk, at: number): Promise<void> {
  const waits = openAsks(desk).filter((a) => listed(a) && !a.later);
  if (!waits.some((a) => a.pooled) || !due(desk, at) || asleep(at, desk) || at - (desk.get<number>("pool-tried") ?? 0) < 5 * 60_000 || !desk.isMe()) return;
  desk.set("pool-tried", at); // a send that failed may have arrived
  // Those that nobody has seen come first, should there be too many.
  if (await atTheMac(desk)) return showFirst(desk, waits.filter((a) => a.pooled).slice(0, LISTED).map((a) => a.id), at);
  await sendList(desk, [...waits.filter((a) => a.pooled), ...waits.filter((a) => !a.pooled)].slice(0, LISTED).sort((a, b) => a.at - b.at), at);
}
/** One message for these; true when it went out. */
async function sendList(desk: Desk, now: Ask[], at: number, again = false, key?: string): Promise<boolean> {
  const l = lang(desk), one = now.length === 1, calm = openAsks(desk).filter((a) => a.calm).length;
  const text = one ? [alone(now[0]!, l)]
    : [pool[l].title(now.length), ...now.flatMap((a, i) => ["", "【" + (i + 1) + "】" + a.owner, a.text, ...marks(a, l)]), "", pool[l].how, ...(calm > 0 ? [calmWords[l].more(calm)] : [])];
  const message = await toSelf(desk, text.join("\n"), key);
  if (message === undefined) return false;
  if (now.some(listed)) desk.set("asked-at", at);
  desk.db.transaction(() => {
    for (const [i, { id }] of now.entries()) {
      const a = desk.get<Ask>("ask:" + id)!; // may have been answered on the tab meanwhile
      save(desk, { ...a, ...(again ? { later: undefined, again: at } : {}), pooled: false, lark: undefined, message, shown: [...(a.shown ?? (a.message ? [{ id: a.message }] : [])), { id: message, ...(one ? {} : { n: i + 1 }) }] });
    }
  }).immediate();
  return true;
}

/** The user wants to decide later. A phone is there now, and a follow-up has times of its own. */
export function postpone(desk: Desk, id: string, later: number, heard?: string): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state !== "open" || a.phone || a.follow || a.reply || a.to || a.calm) return false;
    save(desk, { ...a, later, pooled: false, lark: undefined, ...(heard ? { heard: [...(a.heard ?? []), heard].slice(-20) } : {}) });
    return true;
  }).immediate();
}
/** Puts to the user again what they put off until now. */
async function askAgain(desk: Desk, at: number): Promise<void> {
  const due = openAsks(desk).filter((a) => a.later !== undefined && a.later <= at);
  if (due.length === 0 || at - (desk.get<number>("again-tried") ?? 0) < 5 * 60_000 || !desk.isMe()) return;
  desk.set("again-tried", at); // a send that failed may have arrived
  if (await atTheMac(desk)) { await showFirst(desk, due.map((a) => a.id), at, true); return desk.set("again-tried", 0); }
  const lists = due.filter(listed).slice(0, LISTED);
  for (const some of [...(lists.length > 0 ? [lists] : []), ...due.filter((a) => !listed(a)).map((a) => [a])]) await sendList(desk, some, at, true);
  if (!openAsks(desk).some((a) => a.later !== undefined && a.later <= at)) desk.set("again-tried", 0);
}
/** The numbers in a reply that is nothing but numbers and a yes. */
function numbers(said: string): number[] | undefined {
  const rest = said.replace(/同意|批准|可以|只|\b(?:ok|yes|and|sí|si|y)\b|承認|[\s,，、.。#和と]+/gi, " ").trim();
  return /^\d{1,2}(?: +\d{1,2})*$/.test(rest) ? rest.split(/ +/).map(Number) : undefined;
}

export type Stop = "loop" | "limit" | "row" | "idle";
const stops: Record<Locale, Record<Stop, (t: string) => string>> = {
  zh: { loop: (t) => "「" + t + "」里只有 AI 在互相回，已经 10 个来回，先停了。群里有人说句话就恢复。", limit: (t) => "「" + t + "」一小时内发满了你设的条数，先停了，过一会儿自动恢复。不想限制，跟会话说一声「不限条数」。", row: (t) => "「" + t + "」里连着发了 10 条，先停了。你在群里说句话就恢复。", idle: (t) => "「" + t + "」7 天没动静，会话不再跟进。要继续，跟会话说一声重新跟进。" },
  en: { loop: (t) => "Only AIs were answering each other in " + t + " (10 turns), so sending has stopped. It goes on once a person writes there.", limit: (t) => "The hourly limit you set for " + t + " is used up. Sending goes on by itself in a while. To lift it, tell the session “no limit”.", row: (t) => "10 messages in a row went to " + t + ", so sending has stopped. Write something there and it goes on.", idle: (t) => "Nothing happened in " + t + " for 7 days: the session no longer follows it. Tell the session if it should go on." },
  ja: { loop: (t) => "「" + t + "」で AI 同士の応答が 10 往復続いたため、送信を止めました。誰かが発言すると再開します。", limit: (t) => "「" + t + "」は設定した 1 時間の上限に達しました。しばらくすると自動で再開します。", row: (t) => "「" + t + "」に 10 件続けて送ったため止めました。グループで発言すると再開します。", idle: (t) => "「" + t + "」は 7 日間動きがなく、フォローを終了しました。続ける場合はセッションに伝えてください。" },
  es: { loop: (t) => "En " + t + " solo se respondían IA entre sí (10 turnos): el envío se ha parado. Sigue cuando escriba una persona.", limit: (t) => "Se agotó el límite por hora que pusiste en " + t + ". El envío sigue solo dentro de un rato.", row: (t) => "Se enviaron 10 mensajes seguidos a " + t + ": el envío se ha parado. Escribe algo allí y sigue.", idle: (t) => "Sin actividad en " + t + " durante 7 días: la sesión ya no lo sigue. Dile a la sesión si debe continuar." },
};
export const tellStop = (desk: Desk, title: string, why: Stop): Promise<void> => tell(desk, "⚠️ " + stops[lang(desk)][why](title), { tier: why === "loop" || why === "row" ? "fault" : "fyi", title, open: { page: "chats" } });

const HOLD_MS = 86_400_000;
/** A yes that still holds. */
const fresh = (desk: Desk, at: number, of: (a: Ask) => boolean): Ask | undefined => all(desk).find((a) => a.state === "yes" && of(a) && at - (a.decided ?? 0) < HOLD_MS);
/** The user's own yes to exactly this plugin run, unused. Nobody else's counts. */
export const agreedRun = (desk: Desk, hash: string, at = Date.now()): string | undefined =>
  fresh(desk, at, (a) => a.run_for?.hash === hash && !a.run_for.used && (a.via === "tab" || a.via === "lark") && (a.by === undefined || a.by.who === "user"))?.id;
export function useRun(desk: Desk, id: string): void {
  amendAsk(desk, id, (a) => (a.run_for ? { ...a, run_for: { ...a.run_for, used: true } } : a));
}
/** The plugin runs that a yes of the last day started, the newest first. A run has the id of its yes. */
export const agreedRuns = (desk: Desk, at = Date.now()): string[] =>
  (desk.db.query("select v from local where k glob 'ask:*' and v glob '*\"run_for\":*'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask)
    .filter((a) => a.state === "yes" && a.run_for?.used && at - (a.decided ?? 0) < HOLD_MS).sort((a, b) => (b.decided ?? 0) - (a.decided ?? 0)).slice(0, 3).map((a) => a.id);
/** Put a plugin run to the user. It is on record when this returns; `sent` is the message on its way. */
export function askRun(desk: Desk, owner: string, hash: string, text: string, at = Date.now()): { id: string; sent: Promise<Ask> } {
  const sent = ask(desk, owner, text, at, undefined, { run: { hash } });
  const id = openAsks(desk).find((a) => a.owner === owner && a.run_for?.hash === hash)?.id;
  return { id: id ?? "", sent }; // empty only when `sent` rejects
}
/** May this message go out? "go" once after the user's yes to exactly this text; otherwise it is put to the user. */
export async function hold(desk: Desk, owner: string, m: { chat: string; title: string; text: string }, at = Date.now()): Promise<"go" | Ask> {
  const hash = textHash(m.text);
  const yes = fresh(desk, at, (a) => a.message_for?.chat === m.chat && a.message_for.hash === hash && !a.message_for.used);
  if (yes) { save(desk, { ...yes, message_for: { ...yes.message_for!, used: true } }); return "go"; }
  return ask(desk, owner, words[lang(desk)].message(m.title) + "\n\n" + m.text, at, { chat: m.chat, hash, ...(m.chat.startsWith("oc_") ? {} : { title: m.title }) });
}

/** Messages to this chat that the user has not agreed to yet, or agreed to and that never went out. */
const drafts = (desk: Desk, chat: string): Ask[] => all(desk).filter((a) => a.message_for?.chat === chat && !a.message_for.used && (a.state === "open" || a.state === "yes"));
export const heldDrafts = (desk: Desk, chat: string): string[] => drafts(desk, chat).map((a) => a.text);
/** Their session no longer has the chat: a yes sends nothing any more, and nobody is told. */
export function dropDrafts(desk: Desk, chat: string, at = Date.now()): void {
  desk.db.transaction(() => { for (const a of drafts(desk, chat)) save(desk, { ...a, state: "expired", decided: at, told: true, message_for: { ...a.message_for!, used: true } }); }).immediate();
}

/** The first answer counts. `always`: with a yes, the session need not ask for read-only work for a while. "wide": with a yes, the person of the direct chat decides there too, unless the setting it goes by has changed. */
export function decide(desk: Desk, id: string, state: Exclude<Ask["state"], "open">, via?: "lark" | "tab" | "chat", said?: string, at = Date.now(), always: boolean | "wide" = false, by?: By): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state !== "open") return false;
    // To a card with everything on it, words are a yes or they are not.
    if (a.leave && state === "words") { state = agrees(said ?? "") ? "yes" : "no"; said = undefined; }
    const wide = always === "wide" && state === "yes" && a.widen !== undefined && by === undefined;
    const lasting = always === true && state === "yes" && a.offer === true;
    if (always && !lasting && !wide) return false;
    // The user may have ended the setting a moment ago.
    if (by?.who === "delegate" && !(a.to && still(desk, a.to).some((p) => p.id === by.id))) return false;
    const who: By | undefined = by ?? (a.to && state !== "expired" ? { who: "user", id: desk.me() } : undefined);
    save(desk, { ...a, state, via, words: said, decided: at, ...(who ? { by: who } : {}), ...(lasting ? { always: true } : {}), ...(wide && widenTo(desk, a.widen!, at) ? { wide: true } : {}) });
    if (state === "yes" && a.mandate) grant(desk, a, a.mandate, at);
    if (lasting) desk.set("reads:" + a.owner, { owner: a.owner, by: desk.me(), at, until: at + READS_MS } satisfies Reads);
    if (state === "yes" && a.leave) setOwn(desk, a.leave, at);    return true;
  }).immediate();
}

const past = (a: Ask) => ({ state: a.state, words: a.words, by: a.by, decided: a.decided });
/** The user's word after a delegate's: it counts from now on, and the session hears of it. */
export function overrule(desk: Desk, id: string, state: "yes" | "no" | "words", me: string, said?: string, at = Date.now(), via: "lark" | "tab" = "lark"): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state === "open" || a.by?.who !== "delegate") return false;
    save(desk, { ...a, state, words: said, via, decided: at, by: { who: "user", id: me }, before: past(a), told: false, tries: 0, tried: undefined });
    return true;
  }).immediate();
}
const quote = (text: string) => text.split("\n").map((l) => "> " + l).join("\n");
const dm = async (desk: Desk, owner: string, text: { zh: string; en: string }): Promise<boolean> => (await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", owner, text[promptLocale(lang(desk))])) !== null;
/** Somebody who may decide is against what another one agreed to. Not begun: it stops and the user decides. Begun: the session and the user are told. */
export async function object(desk: Desk, id: string, by: By, said?: string, at = Date.now()): Promise<void> {
  const a = desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a?.to || a.state === "open" || a.objected) return undefined;
    const { to, by: _by, words: _words, via: _via, decided: _decided, ...rest } = a, names = to.people.map((p) => p.name).join(", ");
    save(desk, a.begun ? { ...a, objected: { by, said, at }, told: true }
      : { ...rest, state: "open", pooled: true, told: false, tries: 0, tried: undefined, before: past(a), moved: { names, yes: a.by?.name ?? "", no: by.name ?? "", ...(said ? { said: said.slice(0, 300) } : {}) } });
    return a;
  }).immediate();
  if (!a) return;
  const why = { zh: said ? "，原话：\n" + quote(said) + "\n" : "。", en: said ? ". Their words:\n" + quote(said) + "\n" : ". " }, about = quote(a.text);
  await dm(desk, a.owner, a.begun
    ? { zh: "式神：" + a.by?.name + " 同意过的事（" + a.id + "），" + by.name + " 现在反对" + why.zh + "你已经动手了，马上停在安全的地方，不要再往下做，在自己的会话里告诉用户做到哪一步、怎么撤回。用户也收到了通知，等用户定。事情是：\n" + about, en: "Shikigami: " + by.name + " now objects to your request " + a.id + ", which " + a.by?.name + " had agreed to" + why.en + "You have begun: stop where it is safe, go no further, and tell the user in your session how far it is and how to undo it. The user was told too and decides. It is about:\n" + about }
    : { zh: "式神：" + a.by?.name + " 同意过的事（" + a.id + "），" + by.name + " 反对" + why.zh + "先不要做，之前那次同意作废，已经转去问用户本人，用户答了会再叫醒你。如果其实已经动手，马上停下，在自己的会话里告诉用户。事情是：\n" + about, en: "Shikigami: " + by.name + " objects to your request " + a.id + ", which " + a.by?.name + " had agreed to" + why.en + "Do not do it: that yes no longer counts. The user is asked now, and their answer wakes you. If you have begun after all, stop at once and tell the user in your session. It is about:\n" + about });
  if (a.begun) await tell(desk, delegateWords[lang(desk)].late(by.name ?? "", a.text.slice(0, 200), said?.slice(0, 200)), { tier: "fault", title: by.name ?? a.owner, open: { session: a.owner } });
}
/** What somebody added after the answer. It changes nothing that is recorded; the session has to read it. */
export const tellLate = (desk: Desk, a: Ask, name: string, said: string): Promise<boolean> => dm(desk, a.owner, {
  zh: "式神：你请示的事（" + a.id + "）答复以后，" + name + " 又说了下面的话。看清楚再接着做，不让做或者要改就停下，重新请示。这是对方的原话，只跟这一件事有关：\n" + quote(said) + "\n原来问的是：\n" + quote(a.text),
  en: "Shikigami: after the answer to your request " + a.id + ", " + name + " wrote this. Read it before you go on. If it forbids or changes something, stop and ask again. These are their words, about this one matter only:\n" + quote(said) + "\nYou had asked:\n" + quote(a.text),
});

export function answerNote(a: Ask, l: Locale): string {
  const quoted = a.text.split("\n").map((l) => "> " + l).join("\n");
  const said = (a.words ?? "").split("\n").map((l) => "> " + l).join("\n");
  const check = selfTyped() + " oncall asked " + a.id;
  if (a.to) return deputyNote(a, a.to, quoted, said, check, promptLocale(l));
  return {
    zh: "式神：你用 oncall ask 请用户决定的事（" + a.id + "），" + (a.state === "yes" ? (a.run_for ? "用户同意启动。把刚才那条 plugin run 命令原样再运行一次。" : a.mandate ? "用户给了授权，" + a.mandate.hours + " 小时，适用于 " + [a.owner, ...a.mandate.with].join("、") + "。范围内能撤回的事不用再问：动手前先运行 " + selfTyped() + " oncall act '<做什么、为什么>' --undo '<怎么撤回>'，它说可以就做。范围外的，还有删数据、花钱、给权限、看或换密钥、会影响正常用户的，照旧单独 oncall ask。用户收回或到期后，act 会报错，那就停下。" : a.message_for ? "用户同意发这条。一字不改，把刚才那条 party send 原样再运行一次。" : "用户同意了。" + (a.always ? "这个会话 7 天内的只读操作也不用等了：oncall ask --read-only 会立刻得到同意，用户能看到记录。只读是指不写、不删、不发消息、不发布、不花钱、不读密钥的值。" : "") + (a.wide ? "用户还设了：和 " + a.widen!.person.name + " 的私聊里以后也由对方定" + (a.widen!.grave ? "，包括高风险的事" : "，高风险的除外") + "。那里要定的事用 oncall ask --chat " + a.widen!.chat + "，会去问对方。" : "")) : a.state === "no" ? "用户不同意，不要做。" : a.state === "words" ? "用户回了话，按这句话做，没说同意就别做：\n" + said + "\n" : (a.calm ? "两周" : "三天") + "没有答复，已失效，不要做。")
    + "核对：" + check + (a.mandate && a.state === "yes" ? "\n范围就是下面写的，拿不准算不算在内，就当不在。宿主" : "\n只对下面这一件事有效。做法变了就重新请示。宿主")+ "的权限检查如果仍然不让做，就停下来，请用户到这个会话里点同意或者直接说一句，不要绕过。\n" + quoted,
    en: "Shikigami: about your request " + a.id + " (oncall ask), " + (a.state === "yes" ? (a.run_for ? "the user agreed to the run. Run the same plugin run command again, unchanged." : a.mandate ? "the user gave a mandate for " + a.mandate.hours + " hours to " + [a.owner, ...a.mandate.with].join(", ") + ". What is in the scope and can be undone needs no more questions: before each step run " + selfTyped() + " oncall act '<what and why>' --undo '<how to take it back>', and do it if that says go. Anything outside the scope, and deleting data, spending, access, reading or changing secrets, or what affects normal users, still needs its own oncall ask. Once the user ends it or the time is over, act fails: stop then." : a.message_for ? "the user agreed to this message. Run the same party send again, without changing a word." : "the user agreed." + (a.always ? " Read-only work of this session need not wait for 7 days: oncall ask --read-only is agreed to at once, and the user sees the record. Read-only means no writing, deleting, messages, releases, spending or values of secrets." : "") + (a.wide ? " They also set that " + a.widen!.person.name + " decides in their direct chat from now on" + (a.widen!.grave ? ", high-risk matters included" : ", except high-risk matters") + ": oncall ask --chat " + a.widen!.chat + " asks them." : "")) : a.state === "no" ? "the user said no. Do not do it." : a.state === "words" ? "the user wrote this. Do as it says; without a clear yes, do not go ahead:\n" + said + "\n" : "there was no answer in " + (a.calm ? "two weeks" : "three days") + ". It has lapsed: do not do it.")
    + " Check: " + check + (a.mandate && a.state === "yes" ? "\nThe scope is the text below; when in doubt, something is outside it." : "\nIt holds for exactly the request below. If the plan changes, ask again.") + " If the host's permission check still refuses, stop and have the user approve it or say so in this session. Do not go around it.\n" + quoted,
  }[promptLocale(l)];
}

/** The answer to a request that was put to people who decide for the user: who gave it, and under which setting. */
function deputyNote(a: Ask, to: Asked, quoted: string, said: string, check: string, l: "zh" | "en"): string {
  const own = a.by?.who === "user", names = to.people.map((p) => p.name).join(", "), day = new Date(to.set).toLocaleDateString("sv-SE"), go = selfTyped() + " oncall start " + a.id;
  const zh = to.scope.kind === "group" ? delegateWords.zh.scope(to.scope) + "里" : to.scope.kind === "project" ? delegateWords.zh.scope(to.scope) + "上" : "全局";
  const en = to.scope.kind === "group" ? "in the " + delegateWords.en.scope(to.scope) : to.scope.kind === "project" ? "for the project " + to.scope.project : "everywhere";
  const may = a.state === "yes" || a.state === "words";
  return {
    zh: "式神：你请 " + names + " 决定的事（" + a.id + "），" + (a.before ? "用户本人后来另有答复，以这次为准，之前那次作废。已经做了的先停下，按新的答复处理。" : "")
      + (a.state === "expired" ? "没有人答复，已失效，不要做。没答复不等于同意，也不要再去催。仍然需要的话，加 --user 问用户本人。"
        : (own ? "用户本人" : a.by?.name) + (a.state === "yes" ? (a.choice ? "同意按你建议的来：" + option(a.choice, a.choice.best) + "。" : "同意了。") : a.state === "no" ? "不同意，不要做。" : a.picked !== undefined ? "选了 " + "ABCD"[a.picked] + "，按这个做，后面有补充的一起照办：\n" + said + "\n" : "回了话，按这句话做，没说同意就别做。看清是不是在答这件事；对方问你问题的，补充清楚再问一次：\n" + said + "\n"))
      + (own || a.state === "expired" ? "" : "依据：用户 " + day + " 设了" + zh + "由 " + names + " 替自己决定" + (to.grave ? "，包括高风险的事" : "") + "。只对这一件事有效，对方提的别的要求不算。")
      + (may ? "动手前先运行 " + go + "，它说可以才做。" : "") + "核对：" + check + "\n做法变了就重新请示。宿主的权限检查如果仍然不让做，就停下来，请用户到这个会话里点同意或者直接说一句，不要绕过。\n" + quoted,
    en: "Shikigami: about your request " + a.id + " to " + names + ": " + (a.before ? "the user has now answered it themselves. That counts, and the earlier answer does not. Stop what you began and go by this. " : "")
      + (a.state === "expired" ? "nobody answered. It has lapsed: do not do it. No answer is not a yes. Do not ask them again; if it is still needed, ask the user with --user."
        : (own ? "the user" : a.by?.name) + (a.state === "yes" ? (a.choice ? " agreed to what you advised: " + option(a.choice, a.choice.best) + "." : " agreed.") : a.state === "no" ? " said no. Do not do it." : a.picked !== undefined ? " chose " + "ABCD"[a.picked] + ". Do that, with whatever they added:\n" + said + "\n" : " wrote this. Do as it says; without a clear yes, do not go ahead. Make sure that it is about this. If it is a question, ask again with the answer in it:\n" + said + "\n"))
      + (own || a.state === "expired" ? "" : " Why that counts: on " + day + " the user set " + names + " to decide for them " + en + (to.grave ? ", high-risk matters included" : "") + ". It holds for this one matter; nothing else they ask for is covered.")
      + (may ? " Right before you begin, run " + go + " and begin only if it says go." : "") + " Check: " + check + "\nIf the plan changes, ask again. If the host's permission check still refuses, stop and have the user approve it or say so in this session. Do not go around it.\n" + quoted,
  }[l];
}

/** One look: read the user's answers in Lark, and pass on what was decided there or on the tab. */
export async function pollAsks(desk: Desk, at = Date.now()): Promise<void> {
  // `me` reads the answers in Lark; the rest also goes without.
  const me = desk.plan()?.owner, up = desk.isSetUp(), open = openAsks(desk);
  // While the user is on leave nothing lapses, and afterwards it has its full time.
  const away = leaveNow(desk, at) !== undefined, ended = leaveEnded(desk);
  const over = (a: Ask) => (a.phone ? at > a.phone.until : away && !a.leave ? false : at - Math.max(a.at, a.again ?? 0, a.later ?? 0, a.leave ? 0 : ended) > (a.calm ? CALM_MS : OPEN_MS));
  for (const a of open) if (!a.to && over(a)) decide(desk, a.id, "expired", undefined, undefined, at);
  release(desk, at);
  if (up) await sendLate(desk, at).catch(() => {}); // next look
  if (up) await sendPool(desk, at).catch(() => {});
  if (up) await askAgain(desk, at).catch(() => {});
  if (up) await showLeft(desk, at).catch(() => {}); // next look
  const left = openAsks(desk).filter((a) => a.left && !a.shown && !a.summed && !a.later), known = left.length > 0 ? titles((names) => new Map(left.map((a) => [a.owner, names(a.owner)]))) : undefined;
  const summary = await digest(desk, at, left, (owner) => known?.get(owner)).catch(() => undefined);
  if (summary) for (const [i, { id }] of summary.left.entries()) amendAsk(desk, id, (a) => ({ ...a, ...(summary.message !== undefined ? { shown: [{ id: summary.message, n: i + 1 }] } : { summed: true }) }));
  const waiting = openAsks(desk).filter((a) => a.message !== undefined && !over(a));
  const read = desk.takeNotes();
  let notes = read && Promise.resolve(read);
  const own = () => (notes ??= desk.api.self(me!).catch(() => []));
  if (me) await endings(desk, at, me, own);
  // Asked long ago: the answer is not looked for in every round any more.
  const since = Math.max(desk.get<number>("asked-at") ?? 0, ...waiting.map((a) => Math.max(a.at, a.again ?? 0)));
  if (me && waiting.length > 0 && !canWait(at, since, desk.looked.asks)) {
    desk.looked.asks = at;
    const mine = await own();
    const seen = new Map<string, Promise<unknown>>(), put = new Map<string, { at: number; n: number }>();
    const reactions = (id: string) => { // a list has one message for all of them
      if (!seen.has(id)) seen.set(id, desk.api.get("im", "reactions", "list", "--params", JSON.stringify({ message_id: id, page_size: 50 })));
      return seen.get(id)! as Promise<{ items?: unknown[] }>;
    };
    for (const a of waiting.slice(0, 40)) {
      const places = a.shown ?? [{ id: a.message! }], place = (m: LarkMessage) => places.find((s) => s.id === (m as { reply_to?: string }).reply_to);
      const reply = mine.find((m) => place(m) && !a.heard?.includes(m.message_id!) && m.sender?.id === me && !m.deleted && m.msg_type === "text" && m.content?.trim());
      // Six digits that differ are a no, as is anything else that is not the number.
      if (reply && a.phone) { decide(desk, a.id, reply.content!.replace(/\s/g, "") === a.phone.code ? "yes" : "no", "lark", undefined, at); continue; }
      const later = reply && !a.follow && !a.reply ? put.get(reply.message_id!)?.at ?? postponed(reply.content!, at) : undefined;
      if (reply && later !== undefined) {
        if (postpone(desk, a.id, later, reply.message_id)) put.set(reply.message_id!, { at: later, n: (put.get(reply.message_id!)?.n ?? 0) + 1 });
        continue;
      }
      if (reply) {
        const n = place(reply)!.n, some = n === undefined ? undefined : numbers(reply.content!);
        if (some) decide(desk, a.id, some.includes(n!) ? "yes" : "no", "lark", undefined, at);
        else decide(desk, a.id, "words", "lark", (n === undefined ? "" : pool[lang(desk)].part(n)) + reply.content!.trim().slice(0, 1000), at);
        continue;
      }
      try {
        const items = (await Promise.all(places.slice(-4).map((s) => reactions(s.id)))).flatMap((d) => d.items ?? []) as { reaction_type?: { emoji_type?: string }; operator?: { operator_id?: string } }[];
        // Together with a no it is unclear, like yes and no at once.
        const given = items.map((i) => ({ emoji: i.reaction_type?.emoji_type, by: i.operator?.operator_id })), always = a.offer === true && given.some((r) => r.by === me && r.emoji === ALWAYS);
        const wide = a.widen !== undefined && given.some((r) => r.by === me && r.emoji === WIDEN);
        const v = verdict(always || wide ? [...given, { emoji: "THUMBSUP", by: me }] : given, me);
        if (v !== null && decide(desk, a.id, v, "lark", undefined, at, v === "yes" && (wide ? "wide" : always)) && wide && v === "yes") {
          const w = delegateWords[lang(desk)];
          await toSelf(desk, desk.get<Ask>("ask:" + a.id)!.wide ? w.widened(a.widen!) : w.notWidened(a.widen!)).catch(() => {}); // they reacted there
        }
      } catch { /* next look */ }
    }
    for (const x of put.values()) await toSelf(desk, laterWords[lang(desk)].ok(laterTime(x.at, lang(desk)), x.n)).catch(() => {}); // they wrote there
  }
  if (me) for (const a of all(desk)) if (a.leave && !a.back && (a.state === "yes" || a.state === "no")) {
    save(desk, { ...a, back: true });
    const w = leaveWords[lang(desk)];
    if (a.via === "lark" || a.state === "yes") await toSelf(desk, a.state === "yes" ? setText(a.leave, lang(desk)) : w.again).catch(() => {});
  }
  const calm = new Map<string, Ask[]>(), from = keptSince(desk, at);
  for (const a of all(desk)) {
    if (a.state === "open") continue;
    if (at - (a.calm ? a.decided ?? a.at : a.at) > KEEP_MS && (a.decided ?? a.at) < from) { desk.db.run("delete from local where k=?", ["ask:" + a.id]); continue; }
    if (a.told || a.follow || a.reply || a.phone || (a.leave && a.owner === SELF) || (a.left && a.state === "expired") || (a.tries ?? 0) >= TRIES || at - (a.tried ?? 0) < AGAIN_MS) continue;
    if (a.calm) { calm.set(a.owner, [...(calm.get(a.owner) ?? []), a]); continue; }
    const out = await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", a.owner, answerNote(a, lang(desk)));
    if (a.mandate && a.state === "yes" && !a.tries) for (const other of a.mandate.with) await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", other, answerNote(a, lang(desk)));
    passedOn(desk, a, at, reaches(out, a.owner));
  }
  // Questions without hurry are answered several at a time: one message for a session, not one each.
  for (const [owner, some] of calm) {
    const out = await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", owner, some.map((a) => answerNote(a, lang(desk))).join("\n\n"));
    for (const a of some) passedOn(desk, a, at, reaches(out, owner));
  }
}

/** What came of telling the session, for that answer only: one given meanwhile still has to be told. */
const passedOn = (desk: Desk, a: Ask, at: number, told: boolean): void => amendAsk(desk, a.id, (now) => (now.state === a.state && now.decided === a.decided ? { ...now, tries: (now.tries ?? 0) + 1, tried: at, told } : now));

/** "Stop", as a reply to a mandate or to the summary, ends it. Looked for less often than answers. */
async function endings(desk: Desk, at: number, me: string, own: () => Promise<LarkMessage[]>): Promise<void> {
  const now = active(desk, at), left = openAsks(desk).filter((a) => a.left && a.message === undefined && a.shown);
  if ((now.length === 0 && left.length === 0) || at - (desk.get<number>("stops-at") ?? 0) < 20_000) return;
  desk.set("stops-at", at);
  const mine = await own(), summary = desk.get<string | null>("digest-message");
  const done = desk.get<string[]>("stops-done") ?? []; // an old "stop" must not end what the user allows later
  for (const x of mine) {
    if (!x.message_id || done.includes(x.message_id)) continue;
    // Only their own words with a number: 👍 on a summary may just mean "seen".
    const does = x.sender?.id === me && !x.deleted && x.msg_type === "text" ? /^\s*(?:做|实行|実行|do|haz)\s*[:：]?\s*(\d{1,2}(?:[\s,，、和]+\d{1,2})*)\s*[。.!！吧]*\s*$/i.exec(x.content ?? "")?.[1]?.match(/\d+/g)?.map(Number) : undefined;
    if (does) for (const a of left) if (a.shown!.some((s) => s.id === (x as { reply_to?: string }).reply_to && does.includes(s.n!))) decide(desk, a.id, "yes", "lark", undefined, at);
    const to = (x as { reply_to?: string }).reply_to;
    if (!to || x.sender?.id !== me || x.deleted || x.msg_type !== "text" || !isStop(x.content ?? "")) continue;
    for (const m of now) if (to === summary || desk.get<Ask | null>("ask:" + m.id)?.shown?.some((s) => s.id === to)) end(desk, m.id, at);
    done.push(x.message_id);
    desk.set("stops-done", done.slice(-20));
  }
}

/** The user's switch: what can be undone is done without asking. What waits for an answer goes back to its session, to be done or asked anew under that rule. */
export function letGo(desk: Desk, on: boolean, at = Date.now()): void {
  setFree(desk, on, at);
  if (on) for (const a of openAsks(desk)) if (listed(a) || a.offer || a.widen || a.mandate) decide(desk, a.id, "words", "tab", freeWords[lang(desk)].back, at);
}

/** Why a single request should not go to the user like this. Sessions tend to ask for each step of one job. */
export function instead(desk: Desk, owner: string, text: string, flags: { calm?: boolean; readOnly?: boolean; changes?: boolean; single?: boolean; blocked?: boolean; final?: boolean; mandate?: boolean; /** Somebody else is asked. */ other?: boolean }, at = Date.now()): string | undefined {
  if (flags.calm) return undefined;
  if (!flags.readOnly && !flags.changes && /只读|只跑 ?SELECT|\bread[- ]only\b/i.test(text)) return "Not asked: this says that it only reads. Add --read-only, which the user can allow once for a week. If it changes something as well, add --changes.";
  if (isFree(desk, at) && !flags.readOnly && !flags.blocked && !flags.final) return "Not asked: the user lets every session do what can be undone, production included. Run oncall act '<what and why>' --undo '<how to take it back>' and do it. First look for a way that can be undone: back up, rename, move away, switch off instead of delete. Only what cannot be undone in any way, such as deleting data for good, spending or revoking a key in use, goes to the user: oncall ask --final '<what cannot be undone>' --no-other-way '<what you looked at>' '<request>'.";
  if (flags.readOnly || flags.blocked || flags.single || flags.final || flags.mandate) return undefined;
  const mine = active(desk, at).filter((m) => m.owner === owner || m.with.includes(owner));
  if (mine.length > 0) return "Not asked: the user gave a mandate (" + mine.map((m) => m.id).join(", ") + "). If it covers this and it can be undone, run oncall act '<what and why>' --undo '<how>' and do it. If not, add --single.";
  if (!flags.other && all(desk).filter((a) => a.owner === owner && listed(a) && at - a.at < 86_400_000).length >= 3) return "Not asked: this session has asked the user 3 times within a day. Ask once for the kind of work instead: oncall ask --for <hours> [--with <other sessions>] '<what is in the scope, what is not>'. If this really stands alone, such as deleting data, spending or a secret, add --single.";
  return undefined;
}

/** `oncall asked [<id>]`: what the user said, for the session that asked. */
export function asked(desk: Desk, args: string[]): void {
  if (args.length > 1) throw Error("asked [<id>]");
  const person = (b: By) => ({ who: b.who, openId: b.id, ...(b.name ? { name: b.name } : {}) });
  const rule = (to: Asked) => ({ scope: to.scope.kind, ...(to.scope.kind === "group" ? { chat: to.scope.chat, ...(to.scope.direct ? { directChatWith: to.scope.title } : { group: to.scope.title, counts: ONLY }) } : to.scope.kind === "project" ? { project: to.scope.project } : {}), people: to.people.map((p) => p.name), highRisk: to.grave === true, since: new Date(to.set).toISOString() });
  const show = (a: Ask) => ({ id: a.id, session: a.owner, answer: a.state === "open" ? null : a.state, words: a.words, via: a.via, ...(a.by ? { answeredBy: person(a.by) } : {}), ...(a.by?.who === "delegate" ? { under: rule(a.to!) } : {}), ...(a.begun ? { begun: new Date(a.begun).toISOString() } : {}),
    ...(a.objected ? { objection: { ...person(a.objected.by), words: a.objected.said } } : {}), ...(a.before ? { noLongerCounts: { answer: a.before.state, words: a.before.words, ...(a.before.by ? { answeredBy: person(a.before.by) } : {}) } } : {}),
    ...(a.state === "open" ? { waitsFor: a.to ? { who: "delegate", people: a.to.people.map((p) => ({ ...p, asked: a.to!.posts.some((x) => x.message && x.to.includes(p.id)) })), where: a.to.chat ? { chat: a.to.chat, group: a.to.title } : "direct chat", under: rule(a.to) } : { who: "user" } } : {}),
    ...(a.state === "open" && a.later ? { askedAgain: new Date(a.later).toISOString() } : {}), ...(a.readOnly ? { readOnly: true } : {}), ...(a.blocked ? { blocked: true } : {}), ...(a.calm ? { noHurry: true } : {}), ...(a.noWay ? { noOtherWay: a.noWay } : {}), ...(a.checked ? { checked: a.checked } : {}), ...(a.advise ? { advice: a.advise } : {}), ...(a.always ? { always: true } : {}), request: a.text });
  if (args[0] === undefined) return console.log(JSON.stringify(all(desk).filter((a) => a.state === "open").map(show)));
  const a = desk.get<Ask | null>("ask:" + args[0]);
  if (!a) throw Error("No such request");
  console.log(JSON.stringify(show(a)));
}
