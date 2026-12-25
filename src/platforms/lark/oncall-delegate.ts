// People who decide instead of the user: in one group, for one project, or everywhere (docs/oncall.md, "People who
// decide for you"). Set, changed and ended by the user alone, on the on-call tab or in the Mac app: perform() asks them
// first. A session can only suggest. Kept for the user's Lark login, like the people they trust.
import type { Desk } from "./oncall.ts";
import type { Locale } from "../../i18n.ts";
import { projectKey } from "./duty.ts";
import { projectOf, projects } from "./know.ts";
import { graveHits } from "./request.ts";

export type Person = { id: string; name: string };
/** `names`: the project's other names when the user agreed. One that a session adds later does not widen the setting. */
export type Scope = { kind: "group"; chat: string; title: string } | { kind: "project"; project: string; names: string[] } | { kind: "all" };
/** The first of the people is asked first where they are asked one by one. `grave`: also what is the user's own to decide otherwise. */
export type Setting = { key: string; scope: Scope; people: Person[]; at: number; grave?: boolean };
/** What a session suggested, with the names as Lark gave them. */
export type Wish = { key: string; scope: Scope; people: Person[]; by: string; at: number };
/** One message that asks: in the group for all of them, or in a direct chat for one. */
export type Post = { to: string[]; chat?: string; /** Lark drops a second send with the same key. */ key: string; message?: string; at: number; tries: number; tried: number; reminded?: number; reminder?: string };
/** Whom a request was put to instead of to the user, and under which setting. */
export type Asked = {
  key: string; scope: Scope; people: Person[]; set: number; grave?: boolean; project?: string;
  /** The group it is asked in. Absent: in direct chats. */
  chat?: string; title?: string;
  /** The message of the group it answers, and whether that is in a topic. */
  under?: string; topic?: boolean;
  posts: Post[];
  /** Answers and reactions that were dealt with. */
  seen?: string[];
  /** Nothing is looked for any more. */
  closed?: boolean;
};
/** Who answered. A delegate under which setting: its scope and since when. */
export type By = { who: "user" | "delegate"; id: string; name?: string; scope?: Scope; set?: number };

const KEY = "delegates", WISH_MS = 3 * 86_400_000;
export const MOST = 5;
type Saved = { owner: string; list: Record<string, Setting> };
const saved = (desk: Desk): Saved => {
  const s = desk.get<Saved | null>(KEY), owner = desk.plan()?.owner ?? "";
  return s && s.owner === owner ? s : { owner, list: {} };
};
const rank = { group: 0, project: 1, all: 2 };
const keyOf = (s: Scope): string => (s.kind === "group" ? "group:" + s.chat : s.kind === "project" ? "project:" + projectKey(s.project) : "all");
export const settings = (desk: Desk): Setting[] => Object.values(saved(desk).list).sort((a, b) => rank[a.scope.kind] - rank[b.scope.kind] || a.at - b.at);
export const settingOf = (desk: Desk, key: string): Setting | undefined => { const { list } = saved(desk); return Object.hasOwn(list, key) ? list[key] : undefined; };
/** The closest one counts: the group's, then the project's, then the one for everything. */
export function settingFor(desk: Desk, at: { chat?: string; project?: string }): Setting | undefined {
  const all = settings(desk), k = projectKey(at.project);
  return all.find((s) => s.scope.kind === "group" && s.scope.chat === at.chat)
    ?? (k === "" ? undefined : all.find((s) => s.scope.kind === "project" && [s.scope.project, ...s.scope.names].some((n) => projectKey(n) === k)))
    ?? all.find((s) => s.scope.kind === "all");
}
/** Those who were asked and may still decide. Empty once the user ended or narrowed the setting. */
export function still(desk: Desk, to: Asked): Person[] {
  const s = settingOf(desk, to.key);
  return s === undefined || (to.grave && !s.grave) ? [] : to.people.filter((p) => s.people.some((x) => x.id === p.id));
}

const change = (desk: Desk, key: string, event: string, to: (s: Setting | undefined) => Setting | undefined): void => {
  desk.db.transaction(() => {
    const s = saved(desk), { [key]: was, ...rest } = s.list, next = to(was);
    desk.set(KEY, { ...s, list: next ? { ...rest, [key]: next } : rest } satisfies Saved);
    desk.event("", event);
  }).immediate();
};
/** Only perform() calls these, after the user's press. `wished` is the suggestion they were shown: another one since then is not agreed to. High-risk matters start switched off. */
export function setDelegates(desk: Desk, key: string, wished: number, at = Date.now()): void {
  const w = wishes(desk, at).find((x) => x.key === key);
  if (!w || w.at !== wished) throw Error("Changed");
  change(desk, key, "delegate", () => ({ key, scope: w.scope, people: w.people, at }));
  dropWish(desk, key);
}
/** `id`: only this person. */
export function endDelegates(desk: Desk, key: string, id?: string): void {
  change(desk, key, "undelegate", (s) => {
    if (!s) throw Error("Changed");
    const people = id === undefined ? [] : s.people.filter((p) => p.id !== id);
    return people.length > 0 ? { ...s, people } : undefined;
  });
}
export function setGrave(desk: Desk, key: string, set: number, on: boolean): void {
  change(desk, key, on ? "grave" : "ungrave", (s) => { if (!s || s.at !== set) throw Error("Changed"); return { ...s, grave: on }; });
}

export const wishes = (desk: Desk, at = Date.now()): Wish[] =>
  (desk.db.query("select v from local where k like 'delegate-wish:%' and v!='null'").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Wish)
    .filter((w) => at - w.at < WISH_MS).sort((a, b) => a.at - b.at);
export const dropWish = (desk: Desk, key: string): void => { desk.db.run("delete from local where k=?", ["delegate-wish:" + key]); };

/** The people of a group. Bots are not among them. */
export async function members(desk: Desk, chat: string): Promise<Person[]> {
  const out: Person[] = [];
  let token = "";
  for (let page = 0; page < 10; page++) {
    const r = await desk.api.get("im", "chat.members", "get", "--params", JSON.stringify({ chat_id: chat, member_id_type: "open_id", page_size: 100, ...(token ? { page_token: token } : {}) }));
    for (const m of (r.items ?? []) as { member_id?: string; name?: string }[]) if (typeof m.member_id === "string" && typeof m.name === "string") out.push({ id: m.member_id, name: m.name });
    token = typeof r.page_token === "string" ? r.page_token : "";
    if (r.has_more !== true || token === "") break;
  }
  return out;
}
/** People by their open_id, with the direct chat there is with each. */
export async function lookUp(desk: Desk, ids: string[]): Promise<(Person & { chat?: string })[]> {
  const r = await desk.api.get("contact", "+search-user", "--user-ids", ids.join(","));
  return ((r.users ?? []) as { open_id?: string; localized_name?: string; p2p_chat_id?: string }[]).flatMap((u) => (u.open_id && u.localized_name ? [{ id: u.open_id, name: u.localized_name, ...(/^oc_\w+$/.test(u.p2p_chat_id ?? "") ? { chat: u.p2p_chat_id } : {}) }] : []));
}

const usage = "delegate [suggest (--chat <oc_…> | --project <name> | --all) <ou_person> [<ou_person> …]], at most " + MOST + " people, the one to ask first in front";
/** A session suggests somebody. The names the user will read come from Lark, not from the session. */
export async function suggest(desk: Desk, by: string, where: { chat?: string; project?: string; all?: boolean }, ids: string[], at = Date.now()): Promise<Wish> {
  const owner = desk.plan()?.owner;
  if (!owner) throw Error("On-call is not set up");
  if ([where.chat, where.project, where.all].filter(Boolean).length !== 1 || ids.length === 0 || ids.length > MOST || new Set(ids).size !== ids.length || ids.some((x) => !/^ou_\w+$/.test(x)) || (where.chat && !/^oc_\w+$/.test(where.chat))) throw Error(usage);
  if (desk.api.identity() !== owner) throw Error("Lark login changed");
  if (ids.includes(owner)) throw Error("That is the user");
  let scope: Scope = { kind: "all" };
  if (where.chat) {
    const info = await desk.api.get("im", "chats", "get", "--params", JSON.stringify({ chat_id: where.chat }));
    if (info.chat_mode === "p2p") throw Error("Not a group");
    scope = { kind: "group", chat: where.chat, title: (typeof info.name === "string" && info.name.trim()) || where.chat };
  } else if (where.project) {
    if (projectKey(where.project) === "" || where.project.length > 60) throw Error(usage);
    const project = projectOf(desk, where.project);
    scope = { kind: "project", project, names: projects(desk).also[project] ?? [] };
  }
  const found = where.chat ? await members(desk, where.chat) : await lookUp(desk, ids);
  const people = ids.map((id) => { const p = found.find((x) => x.id === id); if (!p) throw Error(where.chat ? "Not a person in this group: " + id : "No such person in Lark: " + id); return { id, name: p.name }; });
  const old = settingOf(desk, keyOf(scope));
  if (old && old.people.map((p) => p.id).join() === ids.join()) throw Error("The user has set this already");
  const w: Wish = { key: keyOf(scope), scope, people, by, at };
  desk.set("delegate-wish:" + w.key, w);
  return w;
}
/** `oncall delegate`: what is set, for sessions. There is no command that sets it. */
export async function delegate(desk: Desk, args: string[], session: () => string): Promise<void> {
  const show = (s: Setting | Wish) => ({ scope: s.scope.kind, ...(s.scope.kind === "group" ? { chat: s.scope.chat, group: s.scope.title } : s.scope.kind === "project" ? { project: s.scope.project, ...(s.scope.names.length > 0 ? { alsoCalled: s.scope.names } : {}) } : {}), people: s.people });
  if (args.length === 0) return console.log(JSON.stringify({ set: settings(desk).map((s) => ({ ...show(s), highRisk: s.grave === true, since: new Date(s.at).toISOString() })), suggested: wishes(desk).map((w) => ({ ...show(w), by: w.by })) }));
  if (args[0] !== "suggest") throw Error(usage);
  const left = args.slice(1), value = (flag: string) => { const i = left.indexOf(flag); return i < 0 ? undefined : (left.splice(i, 2)[1] ?? ""); };
  const chat = value("--chat"), project = value("--project"), all = left.includes("--all");
  const w = await suggest(desk, session(), { chat, project, all }, left.filter((x) => x !== "--all"));
  console.log("Suggested: " + w.people.map((p) => p.name).join(", ") + ". Nothing is set yet. Only the user can do that: in the Mac app under Settings > Trust, or on the on-call tab. Tell them it is there.");
}

/** More than graveHits(): here a question is a request to do it, so any such word sends it to the user. */
const MORE = /生产|正式(?:环境|服|库|站)|线上|上线|发版|部署|回滚|花钱|花费|费用|买|采购|续费|订阅|付费|扣费|充值|开通|授权|放开|权限|密钥|秘钥|密码|令牌|删|清空|作废|吊销|本番|支払|購入|課金|権限|削除|\b(?:prod|production|live|buy|purchase|subscri\w+|spend\w*|pay\w*|cost\w*|delet\w+|remov\w+|drop|deploy\w*|releas\w+|revok\w+|grant\w*|access|permissions?|passwords?|secrets?|tokens?|keys?)\b|(?<!\p{L})(?:producci[oó]n|compr\p{L}+|gast\p{L}+|pag(?:ar|o|amos)|borr\p{L}+|elimin\p{L}+|acceso|permiso|clave)(?!\p{L})/iu;
export const isGrave = (text: string): boolean => MORE.test(text.normalize("NFC")) || graveHits(text).length > 0;

type Words = {
  title: string; none: string; scope: (s: Scope) => string; set: (s: Scope, people: Person[]) => string; graveOn: string; grave: string; plain: string; end: string; drop: (name: string) => string;
  wish: (s: Scope, people: Person[], by: string) => string; agree: string; dismiss: string;
  confirm: (s: Scope, people: Person[]) => string; confirmGrave: (s: Scope, people: Person[]) => string;
  waits: (names: string, group?: string) => string; moved: (names: string) => string; objected: (yes: string, no: string, said?: string) => string; late: (no: string, text: string, said?: string) => string; nudge: string;
};
const names = (people: Person[], sep: string) => people.map((p) => p.name).join(sep);
const zhScope = (s: Scope) => (s.kind === "group" ? "群「" + s.title + "」" : s.kind === "project" ? "项目「" + [s.project, ...s.names].join(" / ") + "」" : "全局");
const enScope = (s: Scope) => (s.kind === "group" ? "group " + s.title : s.kind === "project" ? "project " + [s.project, ...s.names].join(" / ") : "everywhere");
const jaScope = (s: Scope) => (s.kind === "group" ? "グループ「" + s.title + "」" : s.kind === "project" ? "プロジェクト「" + [s.project, ...s.names].join(" / ") + "」" : "すべて");
const esScope = (s: Scope) => (s.kind === "group" ? "grupo " + s.title : s.kind === "project" ? "proyecto " + [s.project, ...s.names].join(" / ") : "en todas partes");
export const delegateWords: Record<Locale, Words> = {
  zh: {
    title: "替你决定的人", none: "还没有。跟会话说「这个群的事问某某」「某项目的事问某某」，它提出来，你在这里确认",
    scope: zhScope, set: (s, p) => zhScope(s) + "：" + names(p, "、"), graveOn: "高风险的也由 TA 定", grave: "高风险的也交给 TA", plain: "高风险的改回问我", end: "撤掉", drop: (n) => "去掉 " + n,
    wish: (s, p, by) => "建议：" + zhScope(s) + "的事由 " + names(p, "、") + " 决定（" + by + " 提的）", agree: "同意", dismiss: "不用",
    confirm: (s, p) => (s.kind === "all" ? "以后所有会话的请示都先问 " + names(p, "、") + "，不再问你？这会影响所有群和私聊，只有单独设了人的群和项目除外。" : "以后" + zhScope(s) + "的请示都问 " + names(p, "、") + "，不再问你？")
      + "会用你的账号去问：TA 在那个群里就在群里 @ TA，群里的人都看得到；不在群里就私聊。" + (p.length > 1 ? "任何一个人答了就算，先答的为准；有人反对就先停，转来问你。私聊时从第一个人问起。" : "") + "TA 的回复或表情就算答复，TA 不能转给别人。你自己答的优先。撤不回的事、发生产、删数据、花钱、给权限或密钥，仍然问你。随时可以撤掉。",
    confirmGrave: (s, p) => (s.kind === "all" ? "所有群和私聊里，" : zhScope(s) + "的") + "撤不回的事、发生产、删数据、花钱、给权限或密钥，也由 " + names(p, "、") + " 决定，不再问你？随时可以改回来。",
    waits: (n, g) => "⏳ 在等 " + n + " 答复（" + (g ? "群「" + g + "」" : "私聊") + "）。你也可以直接定，以你的为准。", moved: (n) => "↪️ 本来要问 " + n + "，没有问成，或者你改了设置，所以来问你。",
    objected: (yes, no, said) => "↪️ " + yes + " 同意过，后来 " + no + " 反对" + (said ? "：「" + said + "」" : "") + "。会话还没动手，已经停下，等你定。", late: (no, text, said) => "⚠️ " + no + " 反对一件已经动手的事" + (said ? "：「" + said + "」" : "") + "。会话已经收到，会先停下。事情是：" + text, nudge: "这个你看行吗？回这条就行",
  },
  en: {
    title: "People who decide for you", none: "Nobody yet. Tell a session “ask Karl about things in this group” or “about this project”: it suggests that, and you confirm it here",
    scope: enScope, set: (s, p) => enScope(s) + ": " + names(p, ", "), graveOn: "also what is high-risk", grave: "Also what is high-risk", plain: "Ask me what is high-risk", end: "End", drop: (n) => "Remove " + n,
    wish: (s, p, by) => "Suggested, " + enScope(s) + ": " + names(p, ", ") + " (by " + by + ")", agree: "Agree", dismiss: "No",
    confirm: (s, p) => (s.kind === "all" ? "Ask " + names(p, ", ") + " instead of you about the requests of every session? This affects all groups and direct chats, except groups and projects with people of their own. " : "Ask " + names(p, ", ") + " instead of you about requests for the " + enScope(s) + "? ")
      + "They are asked from your account: mentioned in the group if they are in it, where everybody can read it, else in a direct chat. " + (p.length > 1 ? "One answer is enough and the first counts. If another objects, it stops and comes to you. In direct chats the first person is asked first. " : "") + "Their reply or reaction is the answer, and they cannot pass it on. What you answer comes first. What cannot be undone, production releases, deleting data, spending, and access or secrets still come to you. You can end it at any time.",
    confirmGrave: (s, p) => "Let " + names(p, ", ") + " also decide what cannot be undone, production releases, deleting data, spending, and access or secrets, " + (s.kind === "all" ? "in all groups and direct chats" : "for the " + enScope(s)) + ", without asking you? You can change it back at any time.",
    waits: (n, g) => "⏳ Waiting for " + n + (g ? " in " + g : " in a direct chat") + ". You can decide as well, and your answer counts.", moved: (n) => "↪️ This was for " + n + ". They could not be asked, or you changed the setting.",
    objected: (yes, no, said) => "↪️ " + yes + " agreed, then " + no + " objected" + (said ? ": “" + said + "”" : "") + ". The session had not begun and has stopped. It is yours to decide.", late: (no, text, said) => "⚠️ " + no + " objects to something that has begun" + (said ? ": “" + said + "”" : "") + ". The session knows and will stop. It is about: " + text, nudge: "Is this OK with you? Just reply to this message",
  },
  ja: {
    title: "代わりに決める人", none: "まだいません。セッションに「このグループのことは○○さんに聞いて」「このプロジェクトは○○さんに」と伝えると提案が出るので、ここで確認してください",
    scope: jaScope, set: (s, p) => jaScope(s) + "：" + names(p, "、"), graveOn: "高リスクのことも含む", grave: "高リスクのことも任せる", plain: "高リスクのことは自分に聞く", end: "解除", drop: (n) => n + " を外す",
    wish: (s, p, by) => "提案: " + jaScope(s) + "のことは " + names(p, "、") + " が決める（" + by + "）", agree: "同意", dismiss: "不要",
    confirm: (s, p) => (s.kind === "all" ? "今後、すべてのセッションの確認を、あなたではなく " + names(p, "、") + " に聞きますか？すべてのグループと個人チャットに影響します。個別に設定したグループとプロジェクトは除きます。" : "今後、" + jaScope(s) + "の確認は、あなたではなく " + names(p, "、") + " に聞きますか？")
      + "あなたのアカウントから聞きます。そのグループにいればグループでメンションし、メンバー全員に見えます。いなければ個人チャットで聞きます。" + (p.length > 1 ? "誰か 1 人が答えれば有効で、最初の答えを採ります。ほかの人が反対したら止めて、あなたに確認します。個人チャットでは先頭の人から聞きます。" : "") + "返信かリアクションが答えになり、ほかの人に譲ることはできません。あなたの返事が優先されます。元に戻せないこと、本番リリース、データ削除、支払い、権限や秘密情報は引き続きあなたに確認します。いつでも解除できます。",
    confirmGrave: (s, p) => (s.kind === "all" ? "すべてのグループと個人チャットで" : jaScope(s) + "について") + "、元に戻せないこと、本番リリース、データ削除、支払い、権限や秘密情報も " + names(p, "、") + " が決め、あなたには確認しないようにしますか？いつでも戻せます。",
    waits: (n, g) => "⏳ " + n + " の返事待ちです（" + (g ? "グループ「" + g + "」" : "個人チャット") + "）。あなたが決めることもでき、その答えが優先されます。", moved: (n) => "↪️ " + n + " に聞く予定でしたが、聞けなかったか、設定が変わったため、あなたに確認しています。",
    objected: (yes, no, said) => "↪️ " + yes + " が承認したあと、" + no + " が反対しました" + (said ? "：「" + said + "」" : "") + "。セッションは着手前に止めました。あなたが決めてください。", late: (no, text, said) => "⚠️ 着手済みのことに " + no + " が反対しています" + (said ? "：「" + said + "」" : "") + "。セッションには伝え、止めるようにしました。内容: " + text, nudge: "こちら、いかがでしょうか？このメッセージに返信ください",
  },
  es: {
    title: "Quién decide por ti", none: "Nadie todavía. Dile a una sesión «en este grupo pregunta a Karl» o «para este proyecto»: lo propone y tú lo confirmas aquí",
    scope: esScope, set: (s, p) => esScope(s) + ": " + names(p, ", "), graveOn: "también lo de alto riesgo", grave: "También lo de alto riesgo", plain: "Lo de alto riesgo, a mí", end: "Quitar", drop: (n) => "Quitar a " + n,
    wish: (s, p, by) => "Propuesta, " + esScope(s) + ": " + names(p, ", ") + " (de " + by + ")", agree: "De acuerdo", dismiss: "No",
    confirm: (s, p) => (s.kind === "all" ? "¿Preguntar a " + names(p, ", ") + " en vez de a ti lo que pida cualquier sesión? Afecta a todos los grupos y chats directos, salvo los grupos y proyectos con personas propias. " : "¿Preguntar a " + names(p, ", ") + " en vez de a ti lo que surja en el " + esScope(s) + "? ")
      + "Se pregunta desde tu cuenta: con una mención en el grupo si está en él, donde todos pueden leerlo, o si no en un chat directo. " + (p.length > 1 ? "Basta una respuesta y vale la primera. Si otra persona se opone, se para y te llega a ti. En chats directos se empieza por la primera persona. " : "") + "Su respuesta o reacción es la decisión, y no puede pasarla a otra persona. Lo que tú respondas va primero. Lo que no se puede deshacer, producción, borrar datos, gastos y accesos o secretos se te sigue preguntando a ti. Puedes quitarlo cuando quieras.",
    confirmGrave: (s, p) => "¿Que " + names(p, ", ") + " decidan también lo que no se puede deshacer, producción, borrar datos, gastos y accesos o secretos " + (s.kind === "all" ? "en todos los grupos y chats directos" : "en el " + esScope(s)) + ", sin preguntarte? Puedes cambiarlo cuando quieras.",
    waits: (n, g) => "⏳ Espera a " + n + (g ? " en " + g : " en un chat directo") + ". También puedes decidir tú, y vale lo tuyo.", moved: (n) => "↪️ Era para " + n + ". No se pudo preguntar o cambiaste el ajuste.",
    objected: (yes, no, said) => "↪️ " + yes + " aceptó y luego " + no + " se opuso" + (said ? ": «" + said + "»" : "") + ". La sesión no había empezado y se ha parado. Decides tú.", late: (no, text, said) => "⚠️ " + no + " se opone a algo ya empezado" + (said ? ": «" + said + "»" : "") + ". La sesión lo sabe y va a parar. Se trata de: " + text, nudge: "¿Te parece bien? Basta con responder a este mensaje",
  },
};
