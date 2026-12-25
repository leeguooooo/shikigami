// Decisions that a session needs from the user: a production release, deleting data and the like. The request goes to
// the user's own Lark chat and onto the on-call tab. Only the user's own answer counts, it goes back to that
// session, and it holds for that one request. The host's permission checks stay as they are.
import { randomUUID } from "node:crypto";
import type { Desk } from "./oncall.ts";
import type { LarkMessage } from "./chat.ts";
import { localeOf, promptLocale, type Locale } from "../../i18n.ts";
import { selfCommand } from "../../idle.ts";
import { canWait, dmWake } from "../../wake.ts";
import { verdict } from "./verdict.ts";
import { textHash } from "./sent-log.ts";
import { postponed } from "./oncall-later.ts";
import { delegateWords, still, type Asked, type By } from "./oncall-delegate.ts";
import { active, digest, end, freeWords, grant, isFree, isStop, mandateWords, setFree } from "./oncall-mandate.ts";

export type Ask = {
  id: string;
  /** The session that waits. */
  owner: string;
  text: string;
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
  message_for?: { chat: string; hash: string; used?: boolean };
  /** About a follow-up ("lark:3"): the service acts on the answer itself, no session is told. */
  follow?: string;
  /** A phone that wants to be paired: the Mac app acts on the answer, no session is told. */
  phone?: { key: string; name: string; code: string; until: number };
  /** What the user wrote instead of a plain yes or no. */
  words?: string;
  /** standing: agreed at once, because the user lets this session look things up without asking. */
  via?: "lark" | "tab" | "standing";
  /** The session says that it only looks. */
  readOnly?: boolean;
  /** What of it cannot be undone, in the session's words. */
  final?: string;
  /** Left undone while the user gives sessions a free hand: no message, it is in the next summary. */
  left?: boolean;
  /** The permission check of the session's own host stopped it. */
  blocked?: boolean;
  /** The user can answer it with "and do not ask again for read-only work". */
  offer?: boolean;
  /** They did. */
  always?: boolean;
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
const OPEN_MS = 3 * 86_400_000, KEEP_MS = 14 * 86_400_000, AGAIN_MS = 60_000, TRIES = 10;
export const MAX_ASK = 1000;
/** The user is at the Mac: how long the notification there has before Lark. */
const MAC_MS = 5 * 60_000, LARK_TRIES = 5;
/** One message for single requests in this time; what comes meanwhile is listed in the next one. Longer while the last one is unanswered. */
const POOL_MS = 30 * 60_000, UNANSWERED_MS = 2 * 3_600_000, LISTED = 12;
const READS_MS = 7 * 86_400_000;
/** The reaction for "yes, and no more questions about read-only work". Not one that counts as a plain yes anywhere. */
const ALWAYS = "Pin";
/** A session that may look things up without asking. By its address: another session does not inherit it. */
type Reads = { owner: string; by: string; at: number; until: number };
const reads = (desk: Desk, owner: string, at: number): Reads | undefined => {
  const r = desk.get<Reads | null>("reads:" + owner);
  return r && r.until > at && r.by === desk.plan()?.owner ? r : undefined;
};
/** What the tab shows of them, with what each did since. */
export function standing(desk: Desk, at = Date.now()): { owner: string; until: number; count: number; last: { at: number; text: string }[] }[] {
  const rows = (desk.db.query("select v from local where k like 'reads:%' and v!='null'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Reads);
  return rows.filter((r) => reads(desk, r.owner, at)).sort((a, b) => a.at - b.at).map((r) => {
    const done = all(desk).filter((a) => a.via === "standing" && a.owner === r.owner && a.at >= r.at);
    return { owner: r.owner, until: r.until, count: done.length, last: done.slice(-3).reverse().map((a) => ({ at: a.at, text: a.text })) };
  });
}
/** The user takes it back. */
export const recall = (desk: Desk, owner: string): void => { desk.db.run("delete from local where k=?", ["reads:" + owner]); };

export const all = (desk: Desk): Ask[] =>
  (desk.db.query("select v from local where k like 'ask:%' and v!='null'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask).sort((a, b) => a.at - b.at);
export const save = (desk: Desk, a: Ask) => desk.set("ask:" + a.id, a);
export const phoneAsks = (desk: Desk) => all(desk).filter((a): a is Ask & { phone: NonNullable<Ask["phone"]> } => a.phone !== undefined);
export const openAsks = (desk: Desk): Ask[] => all(desk).filter((a) => a.state === "open");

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
  zh: { title: "📱 有手机要连接你的 Mac", text: (n, c) => "「" + n + "」要连接你的 Mac，它显示的数字应该是：" + c + "\n连上以后，它可以开关值班、替你同意请示。以后可以在 Mac 上式神的「设置 > 手机」里移除。", how: "数字和手机上一样，👍 同意，或者直接回复这 6 位数字。不一样，或者不是你在连，就 👎。30 分钟内有效。", told: "有手机要连接你的 Mac" },
  en: { title: "📱 A phone wants to connect to your Mac", text: (n, c) => "“" + n + "” wants to connect to your Mac. It should show: " + c + "\nIt can then switch on-call and agree to requests for you. Remove it later in Shikigami on the Mac, under Settings > Phone.", how: "If the phone shows the same number, 👍 or reply with the six digits. If not, or if this is not you, 👎. Valid for 30 minutes.", told: "A phone wants to connect to your Mac" },
  ja: { title: "📱 スマホが Mac への接続を求めています", text: (n, c) => "「" + n + "」が Mac への接続を求めています。スマホに表示される数字: " + c + "\n接続すると、当番の切り替えや依頼への同意ができるようになります。あとから Mac の式神の「設定 > スマホ」で削除できます。", how: "スマホの数字と同じなら 👍、またはこの 6 桁を返信してください。違うとき、心当たりがないときは 👎。30 分間有効です。", told: "スマホが Mac への接続を求めています" },
  es: { title: "📱 Un teléfono quiere conectarse a tu Mac", text: (n, c) => "«" + n + "» quiere conectarse a tu Mac. Debería mostrar: " + c + "\nPodrá controlar la guardia y aceptar solicitudes por ti. Puedes quitarlo después en Shikigami en el Mac, en Ajustes > Teléfono.", how: "Si el teléfono muestra el mismo número, 👍 o responde con los seis dígitos. Si no, o si no eres tú, 👎. Vale 30 minutos.", told: "Un teléfono quiere conectarse a tu Mac" },
};
/** Whose answer is waited for: in a direct round those who were asked so far. */
export const waitsFor = (to: Asked): string => to.people.filter((p) => to.posts.some((x) => x.to.includes(p.id))).map((p) => p.name).join(", ");
/** What the user should know about a request besides its text. */
export const marks = (a: Pick<Ask, "readOnly" | "blocked" | "mandate" | "final" | "left" | "to" | "moved"> & { owner?: string }, l: Locale): string[] => [...(a.to ? [delegateWords[l].waits(waitsFor(a.to), a.to.title)] : []), ...(a.moved ? [a.moved.no ? delegateWords[l].objected(a.moved.yes ?? "", a.moved.no, a.moved.said) : delegateWords[l].moved(a.moved.names)] : []), ...(a.mandate ? [mandateWords[l].terms(a.mandate.hours, [...(a.owner ? [a.owner] : []), ...a.mandate.with])] : []), ...(a.final ? [freeWords[l].final + a.final] : []), ...(a.left ? [freeWords[l].noted] : []), ...(a.readOnly ? [askWords[l].readOnly] : []), ...(a.blocked ? [askWords[l].blocked] : [])];
/** What comes before a message that waits for a yes. */
export const toChat = (title: string, l: Locale): string => words[l].message(title);
const lang = (desk: Desk): Locale => localeOf(desk.get("locale"));

/** `relayed`: another session asks for the owner. Then what the user allowed the owner does not answer it, and it cannot be allowed for good. */
export type About = { readOnly?: boolean; final?: string; blocked?: boolean; relayed?: boolean; follow?: string; phone?: Ask["phone"]; mandate?: Ask["mandate"] };
/** Only reads, and the user agreed to that beforehand. */
export const stands = (desk: Desk, owner: string, about: About, at: number): boolean => about.readOnly === true && !about.blocked && ((!about.relayed && reads(desk, owner, at) !== undefined) || isFree(desk, at));
/** Put a request to the user. The same open request of the same session is not sent twice. */
export async function ask(desk: Desk, owner: string, text: string, at = Date.now(), to?: Ask["message_for"], about: About = {}): Promise<Ask> {
  const p = about.phone && phoneWords[lang(desk)], body = p ? p.text(about.phone!.name, about.phone!.code.slice(0, 3) + " " + about.phone!.code.slice(3)) : text.trim();
  if (body === "" || body.length > (to || about.follow ? 4 * MAX_ASK : MAX_ASK)) throw Error("ask <what you want to do, its effect and how to undo it, at most " + MAX_ASK + " characters> [<session>]");
  if (!desk.plan()) throw Error("On-call is not set up: ask the user in this session");
  const same = openAsks(desk).find((a) => a.owner === owner && a.text === body && a.follow === about.follow);
  if (same) return same;
  const a: Ask = { id: randomUUID().slice(0, 8), owner, text: body, at, state: "open", ...(to ? { message_for: to } : {}), ...(about.follow ? { follow: about.follow } : {}), ...(about.phone ? { phone: about.phone } : {}), ...(about.mandate ? { mandate: about.mandate } : {}), ...(about.final ? { final: about.final } : {}), ...(about.readOnly ? { readOnly: true } : {}), ...(about.blocked ? { blocked: true } : {}) };
  // A yes from here does not lift a check of the host, so what the host stopped always goes to the user.
  const own = about.readOnly === true && !about.blocked && !about.relayed && to === undefined;
  if (to === undefined && stands(desk, owner, about, at)) {
    const done: Ask = { ...a, state: "yes", via: "standing", decided: at, told: true };
    save(desk, done);
    return done;
  }
  if (about.final && !about.blocked && to === undefined && isFree(desk, at)) { save(desk, { ...a, left: true }); return { ...a, left: true }; }
  if (own) a.offer = true;
  const single = !p && !to && !about.follow && !about.mandate && !about.blocked && !own;
  if (single && (!due(desk, at) || asleep(at))) { save(desk, { ...a, pooled: true }); return { ...a, pooled: true }; }
  save(desk, a); // on the tab from here on, also when Lark is out of reach
  if (!p && (await desk.present().catch(() => false))) {
    // Before the notification: whatever happens to this process, the service has it.
    const kept = desk.db.transaction(() => {
      const now = desk.get<Ask>("ask:" + a.id)!;
      if (now.state !== "open") return false;
      save(desk, { ...now, lark: { at: at + MAC_MS, key: randomUUID() } });
      if (single) desk.set("asked-at", at); // what comes next is listed, as after a message
      return true;
    }).immediate();
    if (kept && !(await ring(desk, a))) desk.db.transaction(() => { const now = desk.get<Ask>("ask:" + a.id)!; if (now.lark) save(desk, { ...now, lark: { ...now.lark, at } }); }).immediate();
    return desk.get<Ask>("ask:" + a.id)!;
  }
  try {
    const me = desk.plan().owner;
    if (desk.api.identity() !== me) throw Error("Lark login changed");
    const sent = await desk.api.get("im", "+messages-send", "--user-id", me, "--text", alone(a, lang(desk)), "--idempotency-key", randomUUID());
    if (typeof sent?.message_id === "string") {
      a.message = sent.message_id;
      const now = desk.get<Ask>("ask:" + a.id);
      save(desk, { ...now!, message: a.message, shown: [{ id: sent.message_id }] }); // may have been answered on the tab meanwhile
      if (single) desk.set("asked-at", at);
    }
  } catch { /* the tab shows it */ }
  void ring(desk, a);
  return a;
}
/** Sends to Lark what nobody answered at the Mac. No second notification. */
async function sendLate(desk: Desk, at: number): Promise<void> {
  const me = desk.plan().owner;
  for (const a of openAsks(desk).filter((x) => x.lark !== undefined && x.lark.at <= at)) {
    const { lark } = a;
    // By now it is night: it comes with the list in the morning, like all that can wait.
    if (listed(a) && asleep(at)) { change(desk, a.id, (now) => ({ ...now, lark: undefined, pooled: true })); continue; }
    if (desk.api.identity() !== me) return;
    const tries = (lark!.tries ?? 0) + 1;
    if (!change(desk, a.id, (now) => ({ ...now, lark: { ...lark!, at: at + AGAIN_MS, tries } }))) continue; // answered a moment ago
    // The same key again after a failure or a restart: Lark does not show it twice.
    const sent = await desk.api.get("im", "+messages-send", "--user-id", me, "--text", alone(a, lang(desk)), "--idempotency-key", lark!.key).catch(() => undefined), id = sent?.message_id;
    if (typeof id === "string") {
      const now = desk.get<Ask>("ask:" + a.id)!;
      save(desk, { ...now, lark: undefined, message: id, shown: [{ id }] });
      if (listed(a)) desk.set("asked-at", at);
    } else if (tries >= LARK_TRIES) change(desk, a.id, (now) => ({ ...now, lark: undefined })); // the tab shows it
  }
}
/** Changes a request that is still open. */
const change = (desk: Desk, id: string, to: (now: Ask) => Ask): boolean => desk.db.transaction(() => {
  const now = desk.get<Ask | null>("ask:" + id);
  if (now?.state !== "open" || now.lark === undefined) return false;
  save(desk, to(now));
  return true;
}).immediate();
/** A message to oneself makes no sound. False when the notification could not be shown. */
async function ring(desk: Desk, a: Ask): Promise<boolean> {
  const l = lang(desk);
  return process.platform === "darwin" && null !== await desk.exec("osascript", "-e", "on run a", "-e", "display notification (item 1 of a) with title (item 2 of a)", "-e", "end run", a.text.replace(/\s+/g, " ").slice(0, 180), (a.phone ? phoneWords[l] : a.mandate ? mandateWords[l] : words[l]).told);
}
/** The message for one request. */
function alone(a: Ask, l: Locale): string {
  const w = a.phone ? undefined : a.mandate ? mandateWords[l] : words[l];
  return [w ? w.title(a.owner) : phoneWords[l].title, "", a.text, "", ...marks(a, l), w ? w.how : phoneWords[l].how, ...(a.offer ? [askWords[l].always] : [])].join("\n");
}

/** Requests that are listed together: not those with an answer of their own kind. */
const listed = (a: Ask) => !a.to && !a.phone && !a.message_for && !a.follow && !a.mandate && !a.blocked && !a.offer && !a.left;
/** What can wait does not ring at night. A request for a mandate does: with it the work goes on. */
export const asleep = (at: number): boolean => { const h = new Date(at).getHours(); return h >= 23 || h < 8; };
const due = (desk: Desk, at: number): boolean => at - (desk.get<number>("asked-at") ?? 0) >= (openAsks(desk).some((a) => listed(a) && a.message && !a.later) ? UNANSWERED_MS : POOL_MS);
const pool: Record<Locale, { title: (n: number) => string; how: string; part: (n: number) => string }> = {
  zh: { title: (n) => "🙋 有 " + n + " 件事等你决定", how: "👍 全部同意，👎 全部不同意。只同意几件，就回复编号，比如「1 3」，没写到的算不同意。都不急就回「明早再说」。", part: (n) => "（用户回复的是一条汇总，你的是第 " + n + " 件）" },
  en: { title: (n) => "🙋 " + n + " things wait for you", how: "👍 yes to all, 👎 no to all. To agree to some, reply with their numbers, such as “1 3”; the others count as a no. Not now? Reply “ask me tomorrow”.", part: (n) => "(The user replied to a list; yours is number " + n + ")" },
  ja: { title: (n) => "🙋 判断待ちが " + n + " 件あります", how: "👍 すべて承認、👎 すべて却下。一部だけ承認するときは「1 3」のように番号を返信してください。書かなかったものは却下になります。急がないときは「明日また聞いて」と返信してください。", part: (n) => "（一覧への返信です。あなたの件は " + n + " 番）" },
  es: { title: (n) => "🙋 " + n + " cosas esperan tu decisión", how: "👍 sí a todo, 👎 no a todo. Para aceptar algunas, responde con sus números, como «1 3»; las demás cuentan como un no. ¿Ahora no? Responde «pregúntame mañana».", part: (n) => "(El usuario respondió a una lista; lo tuyo es el número " + n + ")" },
};
/** Lists what waits in one message, with what an earlier one showed and nobody answered. */
async function sendPool(desk: Desk, at: number): Promise<void> {
  const waits = openAsks(desk).filter((a) => listed(a) && !a.later), me = desk.plan().owner;
  if (!waits.some((a) => a.pooled) || !due(desk, at) || asleep(at) || at - (desk.get<number>("pool-tried") ?? 0) < 5 * 60_000 || desk.api.identity() !== me) return;
  desk.set("pool-tried", at); // a send that failed may have arrived
  // Those that nobody has seen come first, should there be too many.
  await sendList(desk, [...waits.filter((a) => a.pooled), ...waits.filter((a) => !a.pooled)].slice(0, LISTED).sort((a, b) => a.at - b.at), at);
}
/** One message for these; true when it went out. */
async function sendList(desk: Desk, now: Ask[], at: number, again = false): Promise<boolean> {
  const l = lang(desk), me = desk.plan().owner, one = now.length === 1;
  const text = one ? [alone(now[0]!, l)]
    : [pool[l].title(now.length), ...now.flatMap((a, i) => ["", "【" + (i + 1) + "】" + a.owner, a.text, ...marks(a, l)]), "", pool[l].how];
  const sent = await desk.api.get("im", "+messages-send", "--user-id", me, "--text", text.join("\n"), "--idempotency-key", randomUUID());
  if (typeof sent?.message_id !== "string") return false;
  if (now.some(listed)) desk.set("asked-at", at);
  desk.db.transaction(() => {
    for (const [i, { id }] of now.entries()) {
      const a = desk.get<Ask>("ask:" + id)!; // may have been answered on the tab meanwhile
      save(desk, { ...a, ...(again ? { later: undefined, again: at } : {}), pooled: false, lark: undefined, message: sent.message_id, shown: [...(a.shown ?? (a.message ? [{ id: a.message }] : [])), { id: sent.message_id, ...(one ? {} : { n: i + 1 }) }] });
    }
  }).immediate();
  return true;
}

/** The user wants to decide later. A phone is there now, and a follow-up has times of its own. */
export function postpone(desk: Desk, id: string, later: number, heard?: string): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state !== "open" || a.phone || a.follow || a.to) return false;
    save(desk, { ...a, later, pooled: false, lark: undefined, ...(heard ? { heard: [...(a.heard ?? []), heard].slice(-20) } : {}) });
    return true;
  }).immediate();
}
/** Puts to the user again what they put off until now. */
async function askAgain(desk: Desk, at: number): Promise<void> {
  const due = openAsks(desk).filter((a) => a.later !== undefined && a.later <= at);
  if (due.length === 0 || at - (desk.get<number>("again-tried") ?? 0) < 5 * 60_000 || desk.api.identity() !== desk.plan().owner) return;
  desk.set("again-tried", at); // a send that failed may have arrived
  const lists = due.filter(listed).slice(0, LISTED);
  for (const some of [...(lists.length > 0 ? [lists] : []), ...due.filter((a) => !listed(a)).map((a) => [a])]) if (await sendList(desk, some, at, true)) void ring(desk, some[0]!);
  if (!openAsks(desk).some((a) => a.later !== undefined && a.later <= at)) desk.set("again-tried", 0);
}
/** The numbers in a reply that is nothing but numbers and a yes. */
function numbers(said: string): number[] | undefined {
  const rest = said.replace(/同意|批准|可以|只|\b(?:ok|yes|and|sí|si|y)\b|承認|[\s,，、.。#和と]+/gi, " ").trim();
  return /^\d{1,2}(?: +\d{1,2})*$/.test(rest) ? rest.split(/ +/).map(Number) : undefined;
}

/** One line for the user, in Lark and as a notification. Nothing to answer. */
export async function tell(desk: Desk, text: string): Promise<void> {
  const me = desk.plan()?.owner;
  if (me && desk.api.identity() === me) await desk.api.get("im", "+messages-send", "--user-id", me, "--text", text, "--idempotency-key", randomUUID()).catch(() => {});
  if (process.platform === "darwin") await desk.exec("osascript", "-e", "on run a", "-e", "display notification (item 1 of a) with title (item 2 of a)", "-e", "end run", text.slice(0, 180), "Shikigami");
}
export type Stop = "loop" | "limit" | "row" | "idle";
const stops: Record<Locale, Record<Stop, (t: string) => string>> = {
  zh: { loop: (t) => "「" + t + "」里只有 AI 在互相回，已经 10 个来回，先停了。群里有人说句话就恢复。", limit: (t) => "「" + t + "」一小时内发满了你设的条数，先停了，过一会儿自动恢复。不想限制，跟会话说一声「不限条数」。", row: (t) => "「" + t + "」里连着发了 10 条，先停了。你在群里说句话就恢复。", idle: (t) => "「" + t + "」7 天没动静，会话不再跟进。要继续，跟会话说一声重新跟进。" },
  en: { loop: (t) => "Only AIs were answering each other in " + t + " (10 turns), so sending has stopped. It goes on once a person writes there.", limit: (t) => "The hourly limit you set for " + t + " is used up. Sending goes on by itself in a while. To lift it, tell the session “no limit”.", row: (t) => "10 messages in a row went to " + t + ", so sending has stopped. Write something there and it goes on.", idle: (t) => "Nothing happened in " + t + " for 7 days: the session no longer follows it. Tell the session if it should go on." },
  ja: { loop: (t) => "「" + t + "」で AI 同士の応答が 10 往復続いたため、送信を止めました。誰かが発言すると再開します。", limit: (t) => "「" + t + "」は設定した 1 時間の上限に達しました。しばらくすると自動で再開します。", row: (t) => "「" + t + "」に 10 件続けて送ったため止めました。グループで発言すると再開します。", idle: (t) => "「" + t + "」は 7 日間動きがなく、フォローを終了しました。続ける場合はセッションに伝えてください。" },
  es: { loop: (t) => "En " + t + " solo se respondían IA entre sí (10 turnos): el envío se ha parado. Sigue cuando escriba una persona.", limit: (t) => "Se agotó el límite por hora que pusiste en " + t + ". El envío sigue solo dentro de un rato.", row: (t) => "Se enviaron 10 mensajes seguidos a " + t + ": el envío se ha parado. Escribe algo allí y sigue.", idle: (t) => "Sin actividad en " + t + " durante 7 días: la sesión ya no lo sigue. Dile a la sesión si debe continuar." },
};
export const tellStop = (desk: Desk, title: string, why: Stop): Promise<void> => tell(desk, "⚠️ " + stops[lang(desk)][why](title));

const HOLD_MS = 86_400_000;
/** May this message go out? "go" once after the user's yes to exactly this text; otherwise it is put to the user. */
export async function hold(desk: Desk, owner: string, m: { chat: string; title: string; text: string }, at = Date.now()): Promise<"go" | Ask> {
  const hash = textHash(m.text);
  const yes = all(desk).find((a) => a.state === "yes" && a.message_for?.chat === m.chat && a.message_for.hash === hash && !a.message_for.used && at - (a.decided ?? 0) < HOLD_MS);
  if (yes) { save(desk, { ...yes, message_for: { ...yes.message_for!, used: true } }); return "go"; }
  return ask(desk, owner, words[lang(desk)].message(m.title) + "\n\n" + m.text, at, { chat: m.chat, hash });
}

/** Messages to this chat that the user has not agreed to yet, or agreed to and that never went out. */
const drafts = (desk: Desk, chat: string): Ask[] => all(desk).filter((a) => a.message_for?.chat === chat && !a.message_for.used && (a.state === "open" || a.state === "yes"));
export const heldDrafts = (desk: Desk, chat: string): string[] => drafts(desk, chat).map((a) => a.text);
/** Their session no longer has the chat: a yes sends nothing any more, and nobody is told. */
export function dropDrafts(desk: Desk, chat: string, at = Date.now()): void {
  desk.db.transaction(() => { for (const a of drafts(desk, chat)) save(desk, { ...a, state: "expired", decided: at, told: true, message_for: { ...a.message_for!, used: true } }); }).immediate();
}

/** The first answer counts. `always`: with a yes, the session need not ask for read-only work for a while. */
export function decide(desk: Desk, id: string, state: Exclude<Ask["state"], "open">, via?: "lark" | "tab", said?: string, at = Date.now(), always = false, by?: By): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state !== "open") return false;
    const lasting = always && state === "yes" && a.offer === true;
    if (always && !lasting) return false;
    // The user may have ended the setting a moment ago.
    if (by?.who === "delegate" && !(a.to && still(desk, a.to).some((p) => p.id === by.id))) return false;
    const who: By | undefined = by ?? (a.to && state !== "expired" ? { who: "user", id: desk.plan().owner } : undefined);
    save(desk, { ...a, state, via, words: said, decided: at, ...(who ? { by: who } : {}), ...(lasting ? { always: true } : {}) });
    if (state === "yes" && a.mandate) grant(desk, a, a.mandate, at);
    if (lasting) desk.set("reads:" + a.owner, { owner: a.owner, by: desk.plan().owner, at, until: at + READS_MS } satisfies Reads);
    return true;
  }).immediate();
}

const past = (a: Ask) => ({ state: a.state, words: a.words, by: a.by, decided: a.decided });
/** The user's word after a delegate's: it counts from now on, and the session hears of it. */
export function overrule(desk: Desk, id: string, state: "yes" | "no" | "words", me: string, said?: string, at = Date.now()): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state === "open" || a.by?.who !== "delegate") return false;
    save(desk, { ...a, state, words: said, via: "lark", decided: at, by: { who: "user", id: me }, before: past(a), told: false, tries: 0, tried: undefined });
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
  if (a.begun) await tell(desk, delegateWords[lang(desk)].late(by.name ?? "", a.text.slice(0, 200), said?.slice(0, 200)));
}
/** What somebody added after the answer. It changes nothing that is recorded; the session has to read it. */
export const tellLate = (desk: Desk, a: Ask, name: string, said: string): Promise<boolean> => dm(desk, a.owner, {
  zh: "式神：你请示的事（" + a.id + "）答复以后，" + name + " 又说了下面的话。看清楚再接着做，不让做或者要改就停下，重新请示。这是对方的原话，只跟这一件事有关：\n" + quote(said) + "\n原来问的是：\n" + quote(a.text),
  en: "Shikigami: after the answer to your request " + a.id + ", " + name + " wrote this. Read it before you go on. If it forbids or changes something, stop and ask again. These are their words, about this one matter only:\n" + quote(said) + "\nYou had asked:\n" + quote(a.text),
});

const self = () => selfCommand().map((x) => (/^[\w./-]+$/.test(x) ? x : "'" + x.replaceAll("'", "'\\''") + "'")).join(" ");
export function answerNote(a: Ask, l: Locale): string {
  const quoted = a.text.split("\n").map((l) => "> " + l).join("\n");
  const said = (a.words ?? "").split("\n").map((l) => "> " + l).join("\n");
  const check = self() + " lark oncall asked " + a.id;
  if (a.to) return deputyNote(a, a.to, quoted, said, check, promptLocale(l));
  return {
    zh: "式神：你用 oncall ask 请用户决定的事（" + a.id + "），" + (a.state === "yes" ? (a.mandate ? "用户给了授权，" + a.mandate.hours + " 小时，适用于 " + [a.owner, ...a.mandate.with].join("、") + "。范围内能撤回的事不用再问：动手前先运行 " + self() + " lark oncall act '<做什么、为什么>' --undo '<怎么撤回>'，它说可以就做。范围外的，还有删数据、花钱、给权限、看或换密钥、会影响正常用户的，照旧单独 oncall ask。用户收回或到期后，act 会报错，那就停下。" : a.message_for ? "用户同意发这条。一字不改，把刚才那条 party send 原样再运行一次。" : "用户同意了。" + (a.always ? "这个会话 7 天内的只读操作也不用等了：oncall ask --read-only 会立刻得到同意，用户能看到记录。只读是指不写、不删、不发消息、不发布、不花钱、不读密钥的值。" : "")) : a.state === "no" ? "用户不同意，不要做。" : a.state === "words" ? "用户回了话，按这句话做，没说同意就别做：\n" + said + "\n" : "三天没有答复，已失效，不要做。")
    + "核对：" + check + (a.mandate && a.state === "yes" ? "\n范围就是下面写的，拿不准算不算在内，就当不在。宿主" : "\n只对下面这一件事有效。做法变了就重新请示。宿主")+ "的权限检查如果仍然不让做，就停下来，请用户到这个会话里点同意或者直接说一句，不要绕过。\n" + quoted,
    en: "Shikigami: about your request " + a.id + " (oncall ask), " + (a.state === "yes" ? (a.mandate ? "the user gave a mandate for " + a.mandate.hours + " hours to " + [a.owner, ...a.mandate.with].join(", ") + ". What is in the scope and can be undone needs no more questions: before each step run " + self() + " lark oncall act '<what and why>' --undo '<how to take it back>', and do it if that says go. Anything outside the scope, and deleting data, spending, access, reading or changing secrets, or what affects normal users, still needs its own oncall ask. Once the user ends it or the time is over, act fails: stop then." : a.message_for ? "the user agreed to this message. Run the same party send again, without changing a word." : "the user agreed." + (a.always ? " Read-only work of this session need not wait for 7 days: oncall ask --read-only is agreed to at once, and the user sees the record. Read-only means no writing, deleting, messages, releases, spending or values of secrets." : "")) : a.state === "no" ? "the user said no. Do not do it." : a.state === "words" ? "the user wrote this. Do as it says; without a clear yes, do not go ahead:\n" + said + "\n" : "there was no answer in three days. It has lapsed: do not do it.")
    + " Check: " + check + (a.mandate && a.state === "yes" ? "\nThe scope is the text below; when in doubt, something is outside it." : "\nIt holds for exactly the request below. If the plan changes, ask again.") + " If the host's permission check still refuses, stop and have the user approve it or say so in this session. Do not go around it.\n" + quoted,
  }[promptLocale(l)];
}

/** The answer to a request that was put to people who decide for the user: who gave it, and under which setting. */
function deputyNote(a: Ask, to: Asked, quoted: string, said: string, check: string, l: "zh" | "en"): string {
  const own = a.by?.who === "user", names = to.people.map((p) => p.name).join(", "), day = new Date(to.set).toLocaleDateString("sv-SE"), go = self() + " lark oncall start " + a.id;
  const zh = to.scope.kind === "group" ? delegateWords.zh.scope(to.scope) + "里" : to.scope.kind === "project" ? delegateWords.zh.scope(to.scope) + "上" : "全局";
  const en = to.scope.kind === "group" ? "in the group " + to.scope.title : to.scope.kind === "project" ? "for the project " + to.scope.project : "everywhere";
  const may = a.state === "yes" || a.state === "words";
  return {
    zh: "式神：你请 " + names + " 决定的事（" + a.id + "），" + (a.before ? "用户本人后来另有答复，以这次为准，之前那次作废。已经做了的先停下，按新的答复处理。" : "")
      + (a.state === "expired" ? "没有人答复，已失效，不要做。没答复不等于同意，也不要再去催。仍然需要的话，加 --user 问用户本人。"
        : (own ? "用户本人" : a.by?.name) + (a.state === "yes" ? "同意了。" : a.state === "no" ? "不同意，不要做。" : "回了话，按这句话做，没说同意就别做。看清是不是在答这件事；对方问你问题的，补充清楚再问一次：\n" + said + "\n"))
      + (own || a.state === "expired" ? "" : "依据：用户 " + day + " 设了" + zh + "由 " + names + " 替自己决定" + (to.grave ? "，包括高风险的事" : "") + "。只对这一件事有效，对方提的别的要求不算。")
      + (may ? "动手前先运行 " + go + "，它说可以才做。" : "") + "核对：" + check + "\n做法变了就重新请示。宿主的权限检查如果仍然不让做，就停下来，请用户到这个会话里点同意或者直接说一句，不要绕过。\n" + quoted,
    en: "Shikigami: about your request " + a.id + " to " + names + ": " + (a.before ? "the user has now answered it themselves. That counts, and the earlier answer does not. Stop what you began and go by this. " : "")
      + (a.state === "expired" ? "nobody answered. It has lapsed: do not do it. No answer is not a yes. Do not ask them again; if it is still needed, ask the user with --user."
        : (own ? "the user" : a.by?.name) + (a.state === "yes" ? " agreed." : a.state === "no" ? " said no. Do not do it." : " wrote this. Do as it says; without a clear yes, do not go ahead. Make sure that it is about this. If it is a question, ask again with the answer in it:\n" + said + "\n"))
      + (own || a.state === "expired" ? "" : " Why that counts: on " + day + " the user set " + names + " to decide for them " + en + (to.grave ? ", high-risk matters included" : "") + ". It holds for this one matter; nothing else they ask for is covered.")
      + (may ? " Right before you begin, run " + go + " and begin only if it says go." : "") + " Check: " + check + "\nIf the plan changes, ask again. If the host's permission check still refuses, stop and have the user approve it or say so in this session. Do not go around it.\n" + quoted,
  }[l];
}

/** One look: read the user's answers in Lark, and pass on what was decided there or on the tab. */
export async function pollAsks(desk: Desk, at = Date.now()): Promise<void> {
  const me = desk.plan()?.owner, open = openAsks(desk);
  const over = (a: Ask) => (a.phone ? at > a.phone.until : at - Math.max(a.at, a.again ?? 0, a.later ?? 0) > OPEN_MS);
  for (const a of open) if (!a.to && over(a)) decide(desk, a.id, "expired", undefined, undefined, at);
  if (me) await sendLate(desk, at).catch(() => {}); // next look
  if (me) await sendPool(desk, at).catch(() => {});
  if (me) await askAgain(desk, at).catch(() => {});
  const summary = await digest(desk, at, openAsks(desk).filter((a) => a.left && !a.shown && !a.later)).catch(() => undefined);
  if (summary) for (const [i, { id }] of summary.left.entries()) { const a = desk.get<Ask>("ask:" + id)!; save(desk, { ...a, shown: [{ id: summary.message, n: i + 1 }] }); }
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
      const later = reply && !a.follow ? put.get(reply.message_id!)?.at ?? postponed(reply.content!, at) : undefined;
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
        const v = verdict(always ? [...given, { emoji: "THUMBSUP", by: me }] : given, me);
        if (v !== null) decide(desk, a.id, v, "lark", undefined, at, always && v === "yes");
      } catch { /* next look */ }
    }
    for (const x of put.values()) await tell(desk, laterWords[lang(desk)].ok(laterTime(x.at, lang(desk)), x.n));
  }
  for (const a of all(desk)) {
    if (a.state === "open") continue;
    if (at - a.at > KEEP_MS) { desk.db.run("delete from local where k=?", ["ask:" + a.id]); continue; }
    if (a.told || a.follow || a.phone || (a.left && a.state === "expired") || (a.tries ?? 0) >= TRIES || at - (a.tried ?? 0) < AGAIN_MS) continue;
    const out = await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", a.owner, answerNote(a, lang(desk)));
    if (a.mandate && a.state === "yes" && !a.tries) for (const other of a.mandate.with) await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", other, answerNote(a, lang(desk)));
    save(desk, { ...a, tries: (a.tries ?? 0) + 1, tried: at, told: out !== null && dmWake(out) !== "parked" });
  }
}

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
  if (on) for (const a of openAsks(desk)) if (listed(a) || a.offer || a.mandate) decide(desk, a.id, "words", "tab", freeWords[lang(desk)].back, at);
}

/** Why a single request should not go to the user like this. Sessions tend to ask for each step of one job. */
export function instead(desk: Desk, owner: string, text: string, flags: { readOnly?: boolean; changes?: boolean; single?: boolean; blocked?: boolean; final?: boolean; mandate?: boolean; /** Somebody else is asked. */ other?: boolean }, at = Date.now()): string | undefined {
  if (!flags.readOnly && !flags.changes && /只读|只跑 ?SELECT|\bread[- ]only\b/i.test(text)) return "Not asked: this says that it only reads. Add --read-only, which the user can allow once for a week. If it changes something as well, add --changes.";
  if (isFree(desk, at) && !flags.readOnly && !flags.blocked && !flags.final) return "Not asked: the user lets every session do what can be undone, production included. Run oncall act '<what and why>' --undo '<how to take it back>' and do it. Only what cannot be undone, such as deleting data, spending or revoking a key in use, goes to the user: oncall ask --final '<what cannot be undone>' '<request>'.";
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
  const rule = (to: Asked) => ({ scope: to.scope.kind, ...(to.scope.kind === "group" ? { chat: to.scope.chat, group: to.scope.title } : to.scope.kind === "project" ? { project: to.scope.project } : {}), people: to.people.map((p) => p.name), highRisk: to.grave === true, since: new Date(to.set).toISOString() });
  const show = (a: Ask) => ({ id: a.id, session: a.owner, answer: a.state === "open" ? null : a.state, words: a.words, via: a.via, ...(a.by ? { answeredBy: person(a.by) } : {}), ...(a.by?.who === "delegate" ? { under: rule(a.to!) } : {}), ...(a.begun ? { begun: new Date(a.begun).toISOString() } : {}),
    ...(a.objected ? { objection: { ...person(a.objected.by), words: a.objected.said } } : {}), ...(a.before ? { noLongerCounts: { answer: a.before.state, words: a.before.words, ...(a.before.by ? { answeredBy: person(a.before.by) } : {}) } } : {}),
    ...(a.state === "open" ? { waitsFor: a.to ? { who: "delegate", people: a.to.people.map((p) => ({ ...p, asked: a.to!.posts.some((x) => x.message && x.to.includes(p.id)) })), where: a.to.chat ? { chat: a.to.chat, group: a.to.title } : "direct chat", under: rule(a.to) } : { who: "user" } } : {}),
    ...(a.state === "open" && a.later ? { askedAgain: new Date(a.later).toISOString() } : {}), ...(a.readOnly ? { readOnly: true } : {}), ...(a.blocked ? { blocked: true } : {}), ...(a.always ? { always: true } : {}), request: a.text });
  if (args[0] === undefined) return console.log(JSON.stringify(openAsks(desk).map(show)));
  const a = desk.get<Ask | null>("ask:" + args[0]);
  if (!a) throw Error("No such request");
  console.log(JSON.stringify(show(a)));
}
