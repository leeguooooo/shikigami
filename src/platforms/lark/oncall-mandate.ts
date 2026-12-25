// One yes for a kind of work: for some hours, the named sessions do what the scope says without asking, as long as it
// can be undone, and note it first. The user gets a summary twice a day and can end it at any time. Nothing here can
// check what a session really does; the scope, the notes and the undo are what the user has.
import { randomUUID } from "node:crypto";
import type { Desk } from "./oncall.ts";
import { localeOf, type Locale } from "../../i18n.ts";

export const HOURS = 72;
/** The user lets every session do what can be undone, until they switch it off. Kept like a mandate for everybody. */
export const FREE = "free";
const FOREVER = Date.UTC(9999, 0);
export type Did = { at: number; by: string; what: string; undo: string; told?: boolean };
export type Mandate = { id: string; owner: string; with: string[]; text: string; /** The user's login that gave it. */ by: string; at: number; until: number; ended?: number; did: Did[] };
const KEEP_MS = 14 * 86_400_000, SLOTS = [9, 21], MOST = 40, LEFT = 20;

const all = (desk: Desk): Mandate[] => (desk.db.query("select v from local where k like 'mandate:%' and v!='null'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Mandate).sort((a, b) => a.at - b.at);
const save = (desk: Desk, m: Mandate) => desk.set("mandate:" + m.id, m);
export const active = (desk: Desk, at = Date.now()): Mandate[] => all(desk).filter((m) => !m.ended && m.until > at && m.by === desk.plan()?.owner);
/** Those that a session works under. */
export const covers = (desk: Desk, session: string, at = Date.now()): Mandate[] => active(desk, at).filter((m) => m.id === FREE || m.owner === session || m.with.includes(session));
export const isFree = (desk: Desk, at = Date.now()): boolean => active(desk, at).some((m) => m.id === FREE);
export function setFree(desk: Desk, on: boolean, at = Date.now()): void {
  if (!on) { end(desk, FREE, at); return; }
  if (isFree(desk, at)) return;
  save(desk, { id: FREE, owner: "*", with: [], text: "", by: desk.plan().owner, at, until: FOREVER, did: desk.get<Mandate | null>("mandate:" + FREE)?.did ?? [] });
}

/** The user said yes. */
export function grant(desk: Desk, a: { id: string; owner: string; text: string }, o: { hours: number; with: string[] }, at: number): void {
  save(desk, { id: a.id, owner: a.owner, with: o.with, text: a.text, by: desk.plan().owner, at, until: at + o.hours * 3_600_000, did: [] });
}
export function end(desk: Desk, id: string, at = Date.now()): boolean {
  return desk.db.transaction(() => {
    const m = desk.get<Mandate | null>("mandate:" + id);
    if (!m || m.ended || m.until <= at) return false;
    save(desk, { ...m, ended: at, until: Math.min(m.until, at) });
    return true;
  }).immediate();
}

/** Notes what a session is about to do. Throws when it has no yes for it. */
export function note(desk: Desk, session: string, what: string, undo: string, id?: string, at = Date.now()): Mandate {
  if (!what.trim() || !undo.trim() || what.length > 500 || undo.length > 500) throw Error("act '<what you do now, and why>' --undo '<how to take it back>' [--under <id>], at most 500 characters each. What cannot be taken back needs its own oncall ask");
  return desk.db.transaction(() => {
    const mine = covers(desk, session, at), m = id ? mine.find((x) => x.id === id) : mine.find((x) => x.id === FREE) ?? mine[0];
    if (!m) throw Error("No mandate of the user covers this session now. Ask once for a scope: oncall ask --for <hours> [--with <sessions>] '<scope>'");
    if (!id && m.id !== FREE && mine.length > 1) throw Error("Several mandates cover this session: add --under " + mine.map((x) => x.id).join(" or "));
    const next = { ...m, did: [...m.did.filter((d) => !d.told || at - d.at < KEEP_MS), { at, by: session, what: what.trim(), undo: undo.trim() }] };
    save(desk, next);
    return next;
  }).immediate();
}

export const mandateWords: Record<Locale, { list: string; until: (t: string, n: number) => string; recall: string; terms: (hours: number, who: string[]) => string; title: (o: string) => string; how: string; told: string; digest: (n: number) => string; undo: string; more: (n: number) => string; foot: string }> = {
  zh: { list: "你给的授权", until: (t, n) => "到 " + t + "，做了 " + n + " 件", recall: "收回", title: (o) => "🗝 请你给一次授权（" + o + "）", told: "有会话请你给一次授权",
    terms: (h, who) => "🗝 从你同意起 " + h + " 小时内，" + who.join("、") + " 在上面的范围里，能撤回的事直接做，不再逐条问。每件先记下做什么、怎么撤回，9 点和 21 点汇总给你。删数据、花钱、给权限、看或换密钥、会影响正常用户的，仍然单独问你。",
    how: "👍 授权，👎 不授权，也可以直接回复怎么改。以后回复这条「收回」，马上停。", digest: (n) => "📋 授权范围里做了 " + n + " 件，不用你答复", undo: "撤回：", more: (n) => "还有 " + n + " 件，在值班标签和 oncall mandate 里", foot: "要停下，回复「收回」。" },
  en: { list: "Mandates you gave", until: (t, n) => "until " + t + ", " + n + " done", recall: "Take back", title: (o) => "🗝 Asks for one yes to a kind of work (" + o + ")", told: "A session asks for a mandate",
    terms: (h, who) => "🗝 For " + h + " hours after your yes, " + who.join(", ") + " may do what is in the scope above without asking each time, if it can be undone. Each step is noted first with how to undo it, and you get a summary at 9:00 and 21:00. Deleting data, spending, access, reading or changing secrets, and anything that affects normal users still come to you one by one.",
    how: "👍 yes, 👎 no, or reply with what to change. Reply “stop” to this message later to end it at once.", digest: (n) => "📋 " + n + " done under your mandates. Nothing to answer", undo: "Undo: ", more: (n) => n + " more: see the on-call tab or oncall mandate", foot: "Reply “stop” to end them." },
  ja: { list: "まとめて許可した作業", until: (t, n) => t + " まで、" + n + " 件実行", recall: "取り消す", title: (o) => "🗝 作業をまとめて許可してください（" + o + "）", told: "セッションがまとめての許可を求めています",
    terms: (h, who) => "🗝 承認から " + h + " 時間、" + who.join("、") + " は上の範囲内で、元に戻せる作業を確認なしで行います。内容と戻し方を先に記録し、9 時と 21 時にまとめて知らせます。データ削除、支払い、権限、秘密情報の閲覧や変更、一般ユーザーに影響することは、これまでどおり個別に確認します。",
    how: "👍 許可、👎 却下。変更点を返信しても構いません。あとでこのメッセージに「取り消す」と返信すると、すぐに止まります。", digest: (n) => "📋 許可の範囲で " + n + " 件実行しました。返答は不要です", undo: "戻し方: ", more: (n) => "ほか " + n + " 件は当番タブか oncall mandate で確認できます", foot: "止めるには「取り消す」と返信してください。" },
  es: { list: "Permisos que diste", until: (t, n) => "hasta " + t + ", " + n + " hechas", recall: "Retirar", title: (o) => "🗝 Pide un solo sí para un tipo de trabajo (" + o + ")", told: "Una sesión pide un permiso",
    terms: (h, who) => "🗝 Durante " + h + " horas desde tu sí, " + who.join(", ") + " puede hacer lo que dice el alcance sin preguntar cada vez, si se puede deshacer. Cada paso se anota antes con cómo deshacerlo, y recibes un resumen a las 9:00 y a las 21:00. Borrar datos, gastar, dar accesos, leer o cambiar secretos y lo que afecte a usuarios normales se te sigue preguntando aparte.",
    how: "👍 sí, 👎 no, o responde qué cambiar. Más tarde, responde «retirar» a este mensaje para pararlo al momento.", digest: (n) => "📋 " + n + " hechas con tus permisos. No hay que responder", undo: "Deshacer: ", more: (n) => n + " más: en la pestaña de guardia o con oncall mandate", foot: "Responde «retirar» para pararlos." },
};
export const freeWords: Record<Locale, { title: string; on: string; off: string; state: (n: number) => string; hint: string; confirm: string; back: string; final: string; left: (n: number) => string; leftHow: string; noted: string }> = {
  zh: { title: "放手做", on: "打开", off: "关掉", state: (n) => "开着，做了 " + n + " 件", hint: "关着。打开后，能撤回的事会话直接做，不再问你",
    confirm: "打开「放手做」？所有会话，能撤回的事都直接做，不再问你，包括发生产、改测试环境、临时放开权限。每件先记下做什么、怎么撤回，9 点和 21 点汇总给你。删数据、花钱、作废正在用的密钥，还有别的撤不回的事，会话不做，也不发消息问你，写进同一份汇总，你说一声才做。能不能撤回由会话自己判断，式神核实不了。现在等你决定的请示会退回给会话，按这个规则重来。",
    back: "用户打开了「放手做」，这条请示退回，没有同意也没有拒绝。能完全撤回的：先运行 shikigami lark oncall act '<做什么、为什么>' --undo '<怎么撤回>'，再做。撤不回的（删数据、花钱、作废正在用的密钥等）：用 shikigami lark oncall ask --final '<哪一点撤不回>' '<请求>' 重新请示。", final: "⚠️ 撤不回的是：", left: (n) => "✋ 有 " + n + " 件撤不回，没做", leftHow: "想做哪件，回复「做」加编号，比如「做 1」。不想做就不用管。", noted: "✋ 没做，写进汇总了" },
  en: { title: "Free hand", on: "Switch on", off: "Switch off", state: (n) => "on, " + n + " done", hint: "Off. When on, sessions do what can be undone without asking you",
    confirm: "Switch on Free hand? Every session then does what can be undone without asking you, including production releases, changes to test systems and access opened for a while. Each step is noted first with how to undo it, and you get a summary at 9:00 and 21:00. Deleting data, spending, revoking a key in use and anything else that cannot be undone is left undone, without a message to you: it is in the same summary, and is done only if you say so. The session itself judges what can be undone; Shikigami cannot check it. Requests that wait for you now go back to their sessions, to follow this rule.",
    back: "The user switched on Free hand. This request goes back, neither agreed to nor refused. If it can be undone completely: run shikigami lark oncall act '<what and why>' --undo '<how to take it back>' first, then do it. If it cannot (deleting data, spending, revoking a key in use and the like): ask again with shikigami lark oncall ask --final '<what cannot be undone>' '<request>'.", final: "⚠️ Cannot be undone: ", left: (n) => "✋ " + n + " not done, because it cannot be undone", leftHow: "To have one done, reply “do” and its number, such as “do 1”. Otherwise there is nothing to do.", noted: "✋ Not done, in your summary" },
  ja: { title: "おまかせ", on: "オンにする", off: "オフにする", state: (n) => "オン、" + n + " 件実行", hint: "オフ。オンにすると、元に戻せる作業は確認なしで進めます",
    confirm: "「おまかせ」をオンにしますか？すべてのセッションが、元に戻せる作業を確認なしで行います。本番リリース、テスト環境の変更、一時的な権限の開放も含みます。内容と戻し方を先に記録し、9 時と 21 時にまとめて知らせます。データ削除、支払い、使用中の鍵の無効化など、元に戻せないことは実行せず、確認のメッセージも送りません。同じまとめに載せ、あなたの返事があったときだけ行います。戻せるかどうかはセッションが判断し、式神では検証できません。いま判断待ちの依頼はセッションに差し戻し、この規則でやり直させます。",
    back: "ユーザーが「おまかせ」をオンにしました。この依頼は承認も却下もせず差し戻します。完全に元に戻せるなら、先に shikigami lark oncall act '<内容と理由>' --undo '<戻し方>' を実行してから行ってください。戻せないなら shikigami lark oncall ask --final '<戻せない点>' '<依頼>' で確認してください。", final: "⚠️ 元に戻せない点: ", left: (n) => "✋ 元に戻せないため実行していないもの " + n + " 件", leftHow: "実行するときは「実行 1」のように番号を返信してください。不要ならそのままで構いません。", noted: "✋ 未実行、まとめに記載" },
  es: { title: "Vía libre", on: "Activar", off: "Desactivar", state: (n) => "activada, " + n + " hechas", hint: "Desactivada. Si la activas, las sesiones hacen sin preguntar lo que se puede deshacer",
    confirm: "¿Activar Vía libre? Todas las sesiones harán sin preguntarte lo que se puede deshacer, incluidas las publicaciones en producción, los cambios en entornos de prueba y los accesos abiertos por un tiempo. Cada paso se anota antes con cómo deshacerlo, y recibes un resumen a las 9:00 y a las 21:00. Borrar datos, gastar, anular una clave en uso y todo lo que no se puede deshacer no se hace, y tampoco se te escribe: sale en el mismo resumen y solo se hace si lo dices. Lo que se puede deshacer lo juzga la propia sesión; Shikigami no puede comprobarlo. Las peticiones que esperan ahora vuelven a sus sesiones para seguir esta regla.",
    back: "El usuario activó Vía libre. Esta petición vuelve sin sí ni no. Si se puede deshacer del todo: ejecuta antes shikigami lark oncall act '<qué y por qué>' --undo '<cómo deshacerlo>' y hazlo. Si no: pregunta con shikigami lark oncall ask --final '<qué no se puede deshacer>' '<petición>'.", final: "⚠️ No se puede deshacer: ", left: (n) => "✋ " + n + " sin hacer, porque no se puede deshacer", leftHow: "Para que se haga, responde «haz» y el número, como «haz 1». Si no, no hay que hacer nada.", noted: "✋ Sin hacer, en tu resumen" },
};
export const isStop = (text: string): boolean => /^\s*(?:收回|停|停止|stop|end|revoke|取り消す|取消|retirar)[\s。.!！]*$/i.test(text);

/** The last 9:00 or 21:00. */
function slot(at: number): number {
  const d = new Date(at), today = SLOTS.map((h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime());
  return today.filter((t) => t <= at).at(-1) ?? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, SLOTS.at(-1)!).getTime();
}
const short = (x: string) => { const line = x.replace(/\s+/g, " "); return line.length > 120 ? line.slice(0, 120) + "…" : line; };
/** What cannot be undone was left undone. */
export type Left = { id: string; owner: string; at: number; text: string; final?: string };
/** Tells the user what was done and what was left, twice a day and only if there is something. The message, if one went out. */
export async function digest(desk: Desk, at = Date.now(), open: Left[] = []): Promise<{ message: string; left: Left[] } | undefined> {
  const from = slot(at), due = all(desk).filter((m) => m.did.some((d) => !d.told && d.at < from)), l = localeOf(desk.get("locale")), w = mandateWords[l], me = desk.plan()?.owner;
  for (const m of all(desk)) if (at - m.until > KEEP_MS) desk.db.run("delete from local where k=?", ["mandate:" + m.id]);
  const left = open.filter((a) => a.at < from).slice(0, LEFT);
  if ((due.length === 0 && left.length === 0) || !me || at - (desk.get<number>("digest-tried") ?? 0) < 10 * 60_000 || desk.api.identity() !== me) return;
  desk.set("digest-tried", at); // a send that failed may have arrived
  const items = due.flatMap((m) => m.did.filter((d) => !d.told && d.at < from)), lines = items.length > 0 ? [w.digest(items.length)] : [];
  for (const by of new Set(items.map((d) => d.by))) {
    lines.push("", by);
    for (const d of items.slice(0, MOST).filter((x) => x.by === by)) lines.push("• " + new Date(d.at).toTimeString().slice(0, 5) + " " + short(d.what), "  " + w.undo + short(d.undo));
  }
  if (items.length > MOST) lines.push("", w.more(items.length - MOST));
  if (left.length > 0) {
    lines.push(...(lines.length > 0 ? [""] : []), freeWords[l].left(left.length));
    for (const [i, a] of left.entries()) lines.push("【" + (i + 1) + "】" + a.owner + "  " + short(a.text), ...(a.final ? ["  " + freeWords[l].final + short(a.final)] : []));
    lines.push(freeWords[l].leftHow);
  }
  if (items.length > 0 && active(desk, at).length > 0) lines.push("", w.foot);
  const sent = await desk.api.get("im", "+messages-send", "--user-id", me, "--text", lines.join("\n"), "--idempotency-key", randomUUID());
  if (typeof sent?.message_id === "string") desk.set("digest-message", sent.message_id);
  desk.db.transaction(() => {
    for (const { id } of due) {
      const m = desk.get<Mandate>("mandate:" + id)!;
      save(desk, { ...m, did: m.did.map((d) => (d.at < from ? { ...d, told: true } : d)) });
    }
  }).immediate();
  return typeof sent?.message_id === "string" ? { message: sent.message_id, left } : undefined;
}

/** What the tab shows. */
export const freeHand = (desk: Desk, at = Date.now()): { count: number; last: { at: number; text: string }[] } | null => {
  const m = active(desk, at).find((x) => x.id === FREE), did = m?.did.filter((d) => d.at >= m.at) ?? [];
  return m ? { count: did.length, last: did.slice(-3).reverse().map((d) => ({ at: d.at, text: d.what })) } : null;
};
export const given = (desk: Desk, at = Date.now()) => active(desk, at).filter((m) => m.id !== FREE).map((m) => ({ id: m.id, who: [m.owner, ...m.with], until: m.until, text: m.text, count: m.did.length, last: m.did.slice(-3).reverse().map((d) => ({ at: d.at, text: d.what })) }));
