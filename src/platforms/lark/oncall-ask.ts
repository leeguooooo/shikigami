// Decisions that a session needs from the user: a production release, deleting data and the like. The request goes to
// the user's own Lark chat and onto the on-call tab. Only the user's own answer counts, it goes back to that
// session, and it holds for that one request. The host's permission checks stay as they are.
import { randomUUID } from "node:crypto";
import type { Desk } from "./oncall.ts";
import type { LarkMessage } from "./chat.ts";
import type { Locale } from "./oncall-view.ts";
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
  /** What the user wrote instead of a plain yes or no. */
  words?: string;
  via?: "lark" | "tab";
  decided?: number;
  told?: boolean;
  tries?: number;
  tried?: number;
};
const OPEN_MS = 3 * 86_400_000, KEEP_MS = 14 * 86_400_000, AGAIN_MS = 60_000, TRIES = 10;
export const MAX_ASK = 1000;

const all = (desk: Desk): Ask[] =>
  (desk.db.query("select v from local where k like 'ask:%' and v!='null'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask).sort((a, b) => a.at - b.at);
const save = (desk: Desk, a: Ask) => desk.set("ask:" + a.id, a);
export const openAsks = (desk: Desk): Ask[] => all(desk).filter((a) => a.state === "open");

const words = {
  zh: { title: (o: string) => "🙋 等你决定（" + o + "）", how: "👍 同意，👎 不同意，也可以直接回复这条消息。只对这一件事有效。", told: "有会话在等你决定", message: (t: string) => "要发到「" + t + "」：" },
  en: { title: (o: string) => "🙋 Waiting for you (" + o + ")", how: "👍 yes, 👎 no, or reply to this message. It holds for this one request.", told: "A session is waiting for your decision", message: (t: string) => "To send in " + t + ":" },
  ja: { title: (o: string) => "🙋 判断待ち（" + o + "）", how: "👍 承認、👎 却下。このメッセージへの返信でも構いません。この件だけに有効です。", told: "セッションが判断を待っています", message: (t: string) => "「" + t + "」に送る内容:" },
  es: { title: (o: string) => "🙋 Esperan tu decisión (" + o + ")", how: "👍 sí, 👎 no, o responde a este mensaje. Vale solo para esta petición.", told: "Una sesión espera tu decisión", message: (t: string) => "Para enviar en " + t + ":" },
} satisfies Record<Locale, unknown>;
const lang = (desk: Desk): Locale => { const l = desk.get<Locale>("locale"); return l && l in words ? l : "en"; };

/** Put a request to the user. The same open request of the same session is not sent twice. */
export async function ask(desk: Desk, owner: string, text: string, at = Date.now(), to?: Ask["message_for"], follow?: string): Promise<Ask> {
  const body = text.trim();
  if (body === "" || body.length > (to || follow ? 4 * MAX_ASK : MAX_ASK)) throw Error("ask <what you want to do, its effect and how to undo it, at most " + MAX_ASK + " characters> [<session>]");
  if (!desk.plan()) throw Error("On-call is not set up: ask the user in this session");
  const same = openAsks(desk).find((a) => a.owner === owner && a.text === body && a.follow === follow);
  if (same) return same;
  const a: Ask = { id: randomUUID().slice(0, 8), owner, text: body, at, state: "open", ...(to ? { message_for: to } : {}), ...(follow ? { follow } : {}) }, w = words[lang(desk)];
  save(desk, a); // on the tab from here on, also when Lark is out of reach
  try {
    const me = desk.plan().owner;
    if (desk.api.identity() !== me) throw Error("Lark login changed");
    const sent = await desk.api.get("im", "+messages-send", "--user-id", me, "--text", [w.title(owner), "", body, "", w.how].join("\n"), "--idempotency-key", randomUUID());
    if (typeof sent?.message_id === "string") {
      a.message = sent.message_id;
      const now = desk.get<Ask>("ask:" + a.id);
      save(desk, { ...now!, message: a.message }); // may have been answered on the tab meanwhile
    }
  } catch { /* the tab shows it */ }
  // A message to oneself makes no sound.
  if (process.platform === "darwin") void desk.exec("osascript", "-e", "on run a", "-e", "display notification (item 1 of a) with title (item 2 of a)", "-e", "end run", body.replace(/\s+/g, " ").slice(0, 180), w.told);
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

/** The first answer counts. */
export function decide(desk: Desk, id: string, state: Exclude<Ask["state"], "open">, via?: Ask["via"], said?: string, at = Date.now()): boolean {
  return desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a || a.state !== "open") return false;
    save(desk, { ...a, state, via, words: said, decided: at });
    return true;
  }).immediate();
}

const self = () => selfCommand().map((x) => (/^[\w./-]+$/.test(x) ? x : "'" + x.replaceAll("'", "'\\''") + "'")).join(" ");
export function answerNote(a: Ask, zh: boolean): string {
  const quoted = a.text.split("\n").map((l) => "> " + l).join("\n");
  const said = (a.words ?? "").split("\n").map((l) => "> " + l).join("\n");
  const check = self() + " lark oncall asked " + a.id;
  if (zh) return "式神：你用 oncall ask 请用户决定的事（" + a.id + "），" + (a.state === "yes" ? (a.message_for ? "用户同意发这条。一字不改，把刚才那条 party send 原样再运行一次。" : "用户同意了。") : a.state === "no" ? "用户不同意，不要做。" : a.state === "words" ? "用户回了话，按这句话做，没说同意就别做：\n" + said + "\n" : "三天没有答复，已失效，不要做。")
    + "核对：" + check + "\n只对下面这一件事有效。做法变了就重新请示。宿主的权限检查如果仍然不让做，就停下来，请用户到这个会话里处理，不要绕过。\n" + quoted;
  return "Shikigami: about your request " + a.id + " (oncall ask), " + (a.state === "yes" ? (a.message_for ? "the user agreed to this message. Run the same party send again, without changing a word." : "the user agreed.") : a.state === "no" ? "the user said no. Do not do it." : a.state === "words" ? "the user wrote this. Do as it says; without a clear yes, do not go ahead:\n" + said + "\n" : "there was no answer in three days. It has lapsed: do not do it.")
    + " Check: " + check + "\nIt holds for exactly the request below. If the plan changes, ask again. If the host's permission check still refuses, stop and have the user deal with it in this session. Do not go around it.\n" + quoted;
}

/** One look: read the user's answers in Lark, and pass on what was decided there or on the tab. */
export async function pollAsks(desk: Desk, at = Date.now()): Promise<void> {
  const me = desk.plan()?.owner, open = openAsks(desk);
  for (const a of open) if (at - a.at > OPEN_MS) decide(desk, a.id, "expired", undefined, undefined, at);
  const waiting = open.filter((a) => a.message !== undefined && at - a.at <= OPEN_MS);
  if (me && waiting.length > 0) {
    const mine: LarkMessage[] = await desk.api.self(me).catch(() => []);
    for (const a of waiting.slice(0, 10)) {
      const reply = mine.find((m) => (m as { reply_to?: string }).reply_to === a.message && m.sender?.id === me && !m.deleted && m.msg_type === "text" && m.content?.trim());
      if (reply) { decide(desk, a.id, "words", "lark", reply.content!.trim().slice(0, 1000), at); continue; }
      try {
        const data = await desk.api.get("im", "reactions", "list", "--params", JSON.stringify({ message_id: a.message, page_size: 50 }));
        const items = (data.items ?? []) as { reaction_type?: { emoji_type?: string }; operator?: { operator_id?: string } }[];
        const v = verdict(items.map((i) => ({ emoji: i.reaction_type?.emoji_type, by: i.operator?.operator_id })), me);
        if (v !== null) decide(desk, a.id, v, "lark", undefined, at);
      } catch { /* next look */ }
    }
  }
  for (const a of all(desk)) {
    if (a.state === "open") continue;
    if (at - a.at > KEEP_MS) { desk.db.run("delete from local where k=?", ["ask:" + a.id]); continue; }
    if (a.told || a.follow || (a.tries ?? 0) >= TRIES || at - (a.tried ?? 0) < AGAIN_MS) continue;
    const out = await desk.exec("ocs", "dm", "--json", "--as", "shikigami", "--", a.owner, answerNote(a, lang(desk) === "zh"));
    save(desk, { ...a, tries: (a.tries ?? 0) + 1, tried: at, told: out !== null && dmWake(out) !== "parked" });
  }
}

/** `oncall asked [<id>]`: what the user said, for the session that asked. */
export function asked(desk: Desk, args: string[]): void {
  if (args.length > 1) throw Error("asked [<id>]");
  const show = (a: Ask) => ({ id: a.id, session: a.owner, answer: a.state === "open" ? null : a.state, words: a.words, via: a.via, request: a.text });
  if (args[0] === undefined) return console.log(JSON.stringify(openAsks(desk).map(show)));
  const a = desk.get<Ask | null>("ask:" + args[0]);
  if (!a) throw Error("No such request");
  console.log(JSON.stringify(show(a)));
}
