// Decisions that a session needs from the user: a production release, deleting data and the like. The request goes to
// the user's own Lark chat and onto the on-call tab. Only the user's own answer counts, it goes back to that
// session, and it holds for that one request. The host's permission checks stay as they are.
import { randomUUID } from "node:crypto";
import type { Desk } from "./oncall.ts";
import type { LarkMessage } from "./chat.ts";
import { localeOf, promptLocale, type Locale } from "../../i18n.ts";
import { selfCommand } from "../../idle.ts";
import { dmWake } from "../../wake.ts";
import { verdict } from "./verdict.ts";
import { textHash } from "./sent-log.ts";

export type Ask = {
  id: string;
  /** The session that waits. */
  owner: string;
  text: string;
  at: number;
  /** The message in Lark; absent when it could not be sent and only the tab shows the request. */
  message?: string;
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
  /** The permission check of the session's own host stopped it. */
  blocked?: boolean;
  /** The user can answer it with "and do not ask again for read-only work". */
  offer?: boolean;
  /** They did. */
  always?: boolean;
  decided?: number;
  told?: boolean;
  tries?: number;
  tried?: number;
};
const OPEN_MS = 3 * 86_400_000, KEEP_MS = 14 * 86_400_000, AGAIN_MS = 60_000, TRIES = 10;
export const MAX_ASK = 1000;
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

const all = (desk: Desk): Ask[] =>
  (desk.db.query("select v from local where k like 'ask:%' and v!='null'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask).sort((a, b) => a.at - b.at);
const save = (desk: Desk, a: Ask) => desk.set("ask:" + a.id, a);
export const phoneAsks = (desk: Desk) => all(desk).filter((a): a is Ask & { phone: NonNullable<Ask["phone"]> } => a.phone !== undefined);
export const openAsks = (desk: Desk): Ask[] => all(desk).filter((a) => a.state === "open");

const words = {
  zh: { title: (o: string) => "🙋 等你决定（" + o + "）", how: "👍 同意，👎 不同意，也可以直接回复这条消息。只对这一件事有效。", told: "有会话在等你决定", message: (t: string) => "要发到「" + t + "」：" },
  en: { title: (o: string) => "🙋 Waiting for you (" + o + ")", how: "👍 yes, 👎 no, or reply to this message. It holds for this one request.", told: "A session is waiting for your decision", message: (t: string) => "To send in " + t + ":" },
  ja: { title: (o: string) => "🙋 判断待ち（" + o + "）", how: "👍 承認、👎 却下。このメッセージへの返信でも構いません。この件だけに有効です。", told: "セッションが判断を待っています", message: (t: string) => "「" + t + "」に送る内容:" },
  es: { title: (o: string) => "🙋 Esperan tu decisión (" + o + ")", how: "👍 sí, 👎 no, o responde a este mensaje. Vale solo para esta petición.", told: "Una sesión espera tu decisión", message: (t: string) => "Para enviar en " + t + ":" },
} satisfies Record<Locale, unknown>;
export const askWords: Record<Locale, { readOnly: string; blocked: string; always: string; button: string; confirm: string; list: string; until: (t: string, n: number) => string; recall: string }> = {
  zh: { readOnly: "🔍 会话说明这件事只读：不写、不删、不发消息、不发布、不花钱、不读密钥的值。", blocked: "⛔ 那个会话自己的权限检查拦下了这一步，所以来问。你同意后它再试一次，还是不行，就要你到那个会话里点同意或者说一句。", always: "📌 同意，而且这个会话 7 天内的只读操作不用再问。", button: "这个会话的只读操作，以后不用问", confirm: "同意下面这件事，而且这个会话 7 天内的只读操作都不用再问？只读是指不写、不删、不发消息、不发布、不花钱、不读密钥的值。随时可以在这个标签上收回。", list: "只读操作不用问的会话", until: (t, n) => "到 " + t + "，用了 " + n + " 次", recall: "收回" },
  en: { readOnly: "🔍 The session says this only reads: no writing, deleting, messages, releases, spending or values of secrets.", blocked: "⛔ The session's own permission check stopped this, so it asks you. After a yes it tries once more. If that is refused too, approve it or say so in that session.", always: "📌 yes, and no more questions about read-only work of this session for 7 days.", button: "Stop asking for this session's read-only work", confirm: "Agree to this, and to all read-only work of this session for 7 days without asking? Read-only means no writing, deleting, messages, releases, spending or values of secrets. You can take it back on this tab at any time.", list: "Sessions that need not ask for read-only work", until: (t, n) => "until " + t + ", used " + n + (n === 1 ? " time" : " times"), recall: "Take back" },
  ja: { readOnly: "🔍 セッションの説明では読み取りだけです。書き込み、削除、メッセージ送信、リリース、支払い、秘密情報の値の読み取りはしません。", blocked: "⛔ セッション自身の権限チェックで止まったため、確認しています。承認するともう一度試します。それでも止まる場合は、そのセッションで承認するか、ひと言伝えてください。", always: "📌 承認し、このセッションの読み取りは 7 日間確認しない。", button: "このセッションの読み取りは今後確認しない", confirm: "次のことを承認し、このセッションの読み取りは 7 日間確認なしにしますか？読み取りとは、書き込み、削除、メッセージ送信、リリース、支払い、秘密情報の値の読み取りをしないことです。このタブでいつでも取り消せます。", list: "読み取りの確認が不要なセッション", until: (t, n) => t + " まで、" + n + " 回使用", recall: "取り消す" },
  es: { readOnly: "🔍 La sesión dice que solo lee: no escribe, borra, envía mensajes, publica, gasta ni lee valores secretos.", blocked: "⛔ El control de permisos de la propia sesión lo paró, por eso pregunta. Con tu sí lo intenta otra vez. Si se vuelve a parar, apruébalo o dilo en esa sesión.", always: "📌 sí, y no preguntar más por lecturas de esta sesión durante 7 días.", button: "No preguntar más por lecturas de esta sesión", confirm: "¿Aceptar esto y todas las lecturas de esta sesión durante 7 días sin preguntar? Solo leer significa no escribir, borrar, enviar mensajes, publicar, gastar ni leer valores secretos. Puedes retirarlo en esta pestaña cuando quieras.", list: "Sesiones que no preguntan por lecturas", until: (t, n) => "hasta " + t + ", usado " + n + (n === 1 ? " vez" : " veces"), recall: "Retirar" },
};
const phoneWords: Record<Locale, { title: string; text: (name: string, code: string) => string; how: string; told: string }> = {
  zh: { title: "📱 有手机要连接你的 Mac", text: (n, c) => "「" + n + "」要连接你的 Mac，它显示的数字应该是：" + c + "\n连上以后，它可以开关值班、替你同意请示。以后可以在 Mac 上式神的「设置 > 手机」里移除。", how: "数字和手机上一样，👍 同意，或者直接回复这 6 位数字。不一样，或者不是你在连，就 👎。30 分钟内有效。", told: "有手机要连接你的 Mac" },
  en: { title: "📱 A phone wants to connect to your Mac", text: (n, c) => "“" + n + "” wants to connect to your Mac. It should show: " + c + "\nIt can then switch on-call and agree to requests for you. Remove it later in Shikigami on the Mac, under Settings > Phone.", how: "If the phone shows the same number, 👍 or reply with the six digits. If not, or if this is not you, 👎. Valid for 30 minutes.", told: "A phone wants to connect to your Mac" },
  ja: { title: "📱 スマホが Mac への接続を求めています", text: (n, c) => "「" + n + "」が Mac への接続を求めています。スマホに表示される数字: " + c + "\n接続すると、当番の切り替えや依頼への同意ができるようになります。あとから Mac の式神の「設定 > スマホ」で削除できます。", how: "スマホの数字と同じなら 👍、またはこの 6 桁を返信してください。違うとき、心当たりがないときは 👎。30 分間有効です。", told: "スマホが Mac への接続を求めています" },
  es: { title: "📱 Un teléfono quiere conectarse a tu Mac", text: (n, c) => "«" + n + "» quiere conectarse a tu Mac. Debería mostrar: " + c + "\nPodrá controlar la guardia y aceptar solicitudes por ti. Puedes quitarlo después en Shikigami en el Mac, en Ajustes > Teléfono.", how: "Si el teléfono muestra el mismo número, 👍 o responde con los seis dígitos. Si no, o si no eres tú, 👎. Vale 30 minutos.", told: "Un teléfono quiere conectarse a tu Mac" },
};
/** What the user should know about a request besides its text. */
export const marks = (a: Pick<Ask, "readOnly" | "blocked">, l: Locale): string[] => [...(a.readOnly ? [askWords[l].readOnly] : []), ...(a.blocked ? [askWords[l].blocked] : [])];
/** What comes before a message that waits for a yes. */
export const toChat = (title: string, l: Locale): string => words[l].message(title);
const lang = (desk: Desk): Locale => localeOf(desk.get("locale"));

/** `relayed`: another session asks for the owner. Then what the user allowed the owner does not answer it, and it cannot be allowed for good. */
export type About = { readOnly?: boolean; blocked?: boolean; relayed?: boolean; follow?: string; phone?: Ask["phone"] };
/** Put a request to the user. The same open request of the same session is not sent twice. */
export async function ask(desk: Desk, owner: string, text: string, at = Date.now(), to?: Ask["message_for"], about: About = {}): Promise<Ask> {
  const p = about.phone && phoneWords[lang(desk)], body = p ? p.text(about.phone!.name, about.phone!.code.slice(0, 3) + " " + about.phone!.code.slice(3)) : text.trim();
  if (body === "" || body.length > (to || about.follow ? 4 * MAX_ASK : MAX_ASK)) throw Error("ask <what you want to do, its effect and how to undo it, at most " + MAX_ASK + " characters> [<session>]");
  if (!desk.plan()) throw Error("On-call is not set up: ask the user in this session");
  const same = openAsks(desk).find((a) => a.owner === owner && a.text === body && a.follow === about.follow);
  if (same) return same;
  const a: Ask = { id: randomUUID().slice(0, 8), owner, text: body, at, state: "open", ...(to ? { message_for: to } : {}), ...(about.follow ? { follow: about.follow } : {}), ...(about.phone ? { phone: about.phone } : {}), ...(about.readOnly ? { readOnly: true } : {}), ...(about.blocked ? { blocked: true } : {}) }, w = words[lang(desk)];
  // A yes from here does not lift a check of the host, so what the host stopped always goes to the user.
  const own = about.readOnly === true && !about.blocked && !about.relayed && to === undefined;
  if (own && reads(desk, owner, at)) {
    const done: Ask = { ...a, state: "yes", via: "standing", decided: at, told: true };
    save(desk, done);
    return done;
  }
  if (own) a.offer = true;
  const extra = marks(a, lang(desk));
  save(desk, a); // on the tab from here on, also when Lark is out of reach
  try {
    const me = desk.plan().owner;
    if (desk.api.identity() !== me) throw Error("Lark login changed");
    const sent = await desk.api.get("im", "+messages-send", "--user-id", me, "--text", [p ? p.title : w.title(owner), "", body, "", ...extra, p ? p.how : w.how, ...(a.offer ? [askWords[lang(desk)].always] : [])].join("\n"), "--idempotency-key", randomUUID());
    if (typeof sent?.message_id === "string") {
      a.message = sent.message_id;
      const now = desk.get<Ask>("ask:" + a.id);
      save(desk, { ...now!, message: a.message }); // may have been answered on the tab meanwhile
    }
  } catch { /* the tab shows it */ }
  // A message to oneself makes no sound.
  if (process.platform === "darwin") void desk.exec("osascript", "-e", "on run a", "-e", "display notification (item 1 of a) with title (item 2 of a)", "-e", "end run", body.replace(/\s+/g, " ").slice(0, 180), p ? p.told : w.told);
  return a;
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

/** The first answer counts. `always`: with a yes, the session need not ask for read-only work for a while. */
export function decide(desk: Desk, id: string, state: Exclude<Ask["state"], "open">, via?: "lark" | "tab", said?: string, at = Date.now(), always = false): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state !== "open") return false;
    const lasting = always && state === "yes" && a.offer === true;
    if (always && !lasting) return false;
    save(desk, { ...a, state, via, words: said, decided: at, ...(lasting ? { always: true } : {}) });
    if (lasting) desk.set("reads:" + a.owner, { owner: a.owner, by: desk.plan().owner, at, until: at + READS_MS } satisfies Reads);
    return true;
  }).immediate();
}

const self = () => selfCommand().map((x) => (/^[\w./-]+$/.test(x) ? x : "'" + x.replaceAll("'", "'\\''") + "'")).join(" ");
export function answerNote(a: Ask, l: Locale): string {
  const quoted = a.text.split("\n").map((l) => "> " + l).join("\n");
  const said = (a.words ?? "").split("\n").map((l) => "> " + l).join("\n");
  const check = self() + " lark oncall asked " + a.id;
  return {
    zh: "式神：你用 oncall ask 请用户决定的事（" + a.id + "），" + (a.state === "yes" ? (a.message_for ? "用户同意发这条。一字不改，把刚才那条 party send 原样再运行一次。" : "用户同意了。" + (a.always ? "这个会话 7 天内的只读操作也不用等了：oncall ask --read-only 会立刻得到同意，用户能看到记录。只读是指不写、不删、不发消息、不发布、不花钱、不读密钥的值。" : "")) : a.state === "no" ? "用户不同意，不要做。" : a.state === "words" ? "用户回了话，按这句话做，没说同意就别做：\n" + said + "\n" : "三天没有答复，已失效，不要做。")
    + "核对：" + check + "\n只对下面这一件事有效。做法变了就重新请示。宿主的权限检查如果仍然不让做，就停下来，请用户到这个会话里点同意或者直接说一句，不要绕过。\n" + quoted,
    en: "Shikigami: about your request " + a.id + " (oncall ask), " + (a.state === "yes" ? (a.message_for ? "the user agreed to this message. Run the same party send again, without changing a word." : "the user agreed." + (a.always ? " Read-only work of this session need not wait for 7 days: oncall ask --read-only is agreed to at once, and the user sees the record. Read-only means no writing, deleting, messages, releases, spending or values of secrets." : "")) : a.state === "no" ? "the user said no. Do not do it." : a.state === "words" ? "the user wrote this. Do as it says; without a clear yes, do not go ahead:\n" + said + "\n" : "there was no answer in three days. It has lapsed: do not do it.")
    + " Check: " + check + "\nIt holds for exactly the request below. If the plan changes, ask again. If the host's permission check still refuses, stop and have the user approve it or say so in this session. Do not go around it.\n" + quoted,
  }[promptLocale(l)];
}

/** One look: read the user's answers in Lark, and pass on what was decided there or on the tab. */
export async function pollAsks(desk: Desk, at = Date.now()): Promise<void> {
  const me = desk.plan()?.owner, open = openAsks(desk);
  const over = (a: Ask) => (a.phone ? at > a.phone.until : at - a.at > OPEN_MS);
  for (const a of open) if (over(a)) decide(desk, a.id, "expired", undefined, undefined, at);
  const waiting = open.filter((a) => a.message !== undefined && !over(a));
  if (me && waiting.length > 0) {
    const mine: LarkMessage[] = await desk.api.self(me).catch(() => []);
    for (const a of waiting.slice(0, 10)) {
      const reply = mine.find((m) => (m as { reply_to?: string }).reply_to === a.message && m.sender?.id === me && !m.deleted && m.msg_type === "text" && m.content?.trim());
      // Six digits that differ are a no, as is anything else that is not the number.
      if (reply && a.phone) { decide(desk, a.id, reply.content!.replace(/\s/g, "") === a.phone.code ? "yes" : "no", "lark", undefined, at); continue; }
      if (reply) { decide(desk, a.id, "words", "lark", reply.content!.trim().slice(0, 1000), at); continue; }
      try {
        const data = await desk.api.get("im", "reactions", "list", "--params", JSON.stringify({ message_id: a.message, page_size: 50 }));
        const items = (data.items ?? []) as { reaction_type?: { emoji_type?: string }; operator?: { operator_id?: string } }[];
        // Together with a no it is unclear, like yes and no at once.
        const given = items.map((i) => ({ emoji: i.reaction_type?.emoji_type, by: i.operator?.operator_id })), always = a.offer === true && given.some((r) => r.by === me && r.emoji === ALWAYS);
        const v = verdict(always ? [...given, { emoji: "THUMBSUP", by: me }] : given, me);
        if (v !== null) decide(desk, a.id, v, "lark", undefined, at, always && v === "yes");
      } catch { /* next look */ }
    }
  }
  for (const a of all(desk)) {
    if (a.state === "open") continue;
    if (at - a.at > KEEP_MS) { desk.db.run("delete from local where k=?", ["ask:" + a.id]); continue; }
    if (a.told || a.follow || a.phone || (a.tries ?? 0) >= TRIES || at - (a.tried ?? 0) < AGAIN_MS) continue;
    const out = await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", a.owner, answerNote(a, lang(desk)));
    save(desk, { ...a, tries: (a.tries ?? 0) + 1, tried: at, told: out !== null && dmWake(out) !== "parked" });
  }
}

/** `oncall asked [<id>]`: what the user said, for the session that asked. */
export function asked(desk: Desk, args: string[]): void {
  if (args.length > 1) throw Error("asked [<id>]");
  const show = (a: Ask) => ({ id: a.id, session: a.owner, answer: a.state === "open" ? null : a.state, words: a.words, via: a.via, ...(a.readOnly ? { readOnly: true } : {}), ...(a.blocked ? { blocked: true } : {}), ...(a.always ? { always: true } : {}), request: a.text });
  if (args[0] === undefined) return console.log(JSON.stringify(openAsks(desk).map(show)));
  const a = desk.get<Ask | null>("ask:" + args[0]);
  if (!a) throw Error("No such request");
  console.log(JSON.stringify(show(a)));
}
