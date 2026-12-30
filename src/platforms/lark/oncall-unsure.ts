// What on-call could not answer itself. The other side has had a short line that the user is on it; the user gets what
// they want and why, answers that message in a sentence, and on-call writes the reply from it (docs/oncall.md).
import type { Desk } from "./oncall.ts";
import { localeOf, type Locale } from "../../i18n.ts";
import { all, ask, openAsks, save } from "./oncall-ask.ts";
import { tell, toSelf } from "./notify.ts";
import { learnt, taughtFor, taughtLine, type Lesson } from "./taught.ts";

/** What the other side wrote, and why the draft left it to the user. */
export type Wants = { asked: string; why?: string };
/** The user's word on it. `text`: the reply written from it. */
export type Told = { words: string | null; at: number; tries?: number; text?: string; end?: "sent" | "nothing" | "failed" | "spoke"; /** What it answers, to be kept once it is out. */ lesson?: Lesson };

const AGAIN_MS = 30 * 60_000, GIVE_UP_MS = 30 * 60_000;
const words: Record<Locale, { title: (n: string) => string; told: string; left: string; why: string; short: (n: string) => string; sent: (n: string, t: string) => string; failed: (n: string) => string; spoke: (n: string) => string }> = {
  zh: { title: (n) => "「" + n + "」在等你一句话：", told: "值班先应了一声，没有替你答。", left: "值班没有回。", why: "原因：", short: (n) => n + " 在等你一句话",
    sent: (n, t) => "已经回了「" + n + "」：" + t, failed: (n) => "给「" + n + "」的回复没发出去，请你自己回一下。", spoke: (n) => "你刚在和「" + n + "」的聊天里说过话，这句没有再替你发。" },
  en: { title: (n) => n + " is waiting for a word from you:", told: "On-call said that you will get back to them and left the answer to you.", left: "On-call did not answer.", why: "Why: ", short: (n) => n + " is waiting for a word from you",
    sent: (n, t) => "Answered " + n + ": " + t, failed: (n) => "The reply to " + n + " did not go out. Please answer yourself.", spoke: (n) => "You have just written to " + n + " yourself, so this was not sent." },
  ja: { title: (n) => "「" + n + "」があなたの返事を待っています:", told: "当番はひとまず返事をし、答えはあなたに任せました。", left: "当番は返信していません。", why: "理由: ", short: (n) => n + " があなたの返事を待っています",
    sent: (n, t) => "「" + n + "」に返信しました: " + t, failed: (n) => "「" + n + "」への返信を送れませんでした。ご自身で返信してください。", spoke: (n) => "「" + n + "」にはご自身で発言されたばかりなので、送信しませんでした。" },
  es: { title: (n) => n + " espera una palabra tuya:", told: "La guardia dijo que le responderás y te dejó la respuesta.", left: "La guardia no respondió.", why: "Motivo: ", short: (n) => n + " espera una palabra tuya",
    sent: (n, t) => "Respondido a " + n + ": " + t, failed: (n) => "La respuesta a " + n + " no salió. Respóndele tú, por favor.", spoke: (n) => "Acabas de escribir a " + n + ", así que no se envió." },
};
const lang = (desk: Desk): Locale => localeOf(desk.get("locale"));

/** Puts it to the user, unless they were asked about this chat a moment ago. */
export async function wonder(main: Desk, desk: Desk, chat: string, a: { name: string; why?: string; wants: Wants }, at = Date.now()): Promise<void> {
  if (openAsks(main).some((x) => x.reply?.chat === chat && x.reply.app === desk.app && at - x.at < AGAIN_MS)) return;
  const w = words[lang(main)], quote = a.wants.asked.split("\n").map((l) => "> " + l).join("\n");
  const old = taughtFor(main, desk, chat, a.wants.asked, at), lesson: Lesson = { asked: a.wants.asked, ...(old ? { old: { id: old.id, words: old.words } } : {}) };
  await ask(main, "shikigami", [w.title(a.name), quote, "", a.why === "look" ? w.told : w.left, ...(a.wants.why ? [w.why + a.wants.why] : []), ...(old ? ["", taughtLine(old, lang(main))] : [])].join("\n"), at, undefined,
    { reply: { app: desk.app, chat, name: a.name, lesson }, short: w.short(a.name) });
}

/** One look: hands the user's answers to the desk of the chat, and tells them what became of those. */
export async function answers(main: Desk, at = Date.now()): Promise<void> {
  const desks = [main, ...main.others], state = (desk: Desk, chat: string) => desk.get<{ status: string } | null>("room:" + chat)?.status;
  for (const a of all(main)) {
    const desk = a.reply && desks.find((d) => d.app === a.reply!.app && d.holds(a.reply!.chat)), chat = a.reply?.chat;
    if (!desk || !chat || a.told) continue;
    // They went there themselves.
    if (a.state === "open") { if (state(desk, chat) === "handoff") save(main, { ...a, state: "expired", decided: at, told: true }); continue; }
    main.db.transaction(() => {
      save(main, { ...a, told: true });
      if (a.state !== "yes" && a.state !== "words") return;
      for (const x of openAsks(main)) if (x.reply?.chat === chat && x.reply.app === a.reply!.app) save(main, { ...x, state: "expired", decided: at, told: true });
    }).immediate();
    if (a.state === "yes" || a.state === "words") desk.set("told:" + chat, { words: (a.state === "words" ? a.words : a.reply?.lesson?.old?.words) ?? null, at, ...(a.reply?.lesson ? { lesson: a.reply.lesson } : {}) } satisfies Told);
  }
  for (const desk of desks) for (const { k, v } of desk.db.query("select k,v from local where k glob 'told:*' and v!='null' order by rowid").all() as { k: string; v: string }[]) {
    const told = JSON.parse(v) as Told, chat = k.slice(5);
    const end = told.end ?? (state(desk, chat) === "handoff" ? "spoke" : at - told.at > GIVE_UP_MS ? "failed" : undefined);
    if (end === undefined) continue;
    if (desk.db.run("delete from local where k=? and v=?", [k, v]).changes === 0 || end === "nothing") continue;
    const w = words[lang(main)], name = desk.get<{ target: { name: string } } | null>("room:" + chat)?.target.name ?? chat;
    if (end === "sent" && told.lesson) learnt(main, desk, chat, name, told.words, told.lesson, at);
    if (!main.plan()) { // they answered on the Mac, where the chat shows it
      if (end === "failed") await tell(main, w.failed(name), { tier: "fault", title: name, open: { chat, app: desk.app } });
      continue;
    }
    await toSelf(main, end === "sent" ? w.sent(name, told.text ?? "") : w[end](name)).catch(() => {}); // the chat shows it
  }
}
