// A request put to the people who decide for the user (oncall-delegate.ts), as a message in the user's name: in the
// group it is about, or in a direct chat. Only their own answers to that message count, and the user's, which come first.
import { randomUUID } from "node:crypto";
import type { Desk } from "./oncall.ts";
import type { LarkMessage } from "./chat.ts";
import { checkProfile, slopHits } from "../../chat-check.ts";
import { localeOf, type Locale } from "../../i18n.ts";
import { redact } from "../../report.ts";
import { canWait, messageTime, readState } from "../../wake.ts";
import { all, ask, asleep, decide, MAX_ASK, object, overrule, save, stands, tellLate, type About, type Ask } from "./oncall-ask.ts";
import { delegateWords, isGrave, lookUp, members, settingFor, still, type Asked, type By, type Person, type Post, type Setting } from "./oncall-delegate.ts";
import { careOf, reviewed } from "./know.ts";
import { mark } from "./mark.ts";
import { selfNameHits } from "./self-name.ts";
import { routes } from "./oncall-view.ts";
import { agentSent, asking, binding, held, ownNames } from "./routing.ts";
import { readSent, textHash } from "./sent-log.ts";
import { verdict } from "./verdict.ts";

const HOUR = 3_600_000, DAY = 24 * HOUR, AGAIN_MS = 60_000, TRIES = 5;
/** After this, by day, one reminder, or in direct chats the next person. A day after the last of these messages the request lapses. */
export const REMIND_MS = 4 * HOUR, LAPSE_MS = DAY;
/** A question in a chat, not a report. And no more than this many at once for the same people. */
export const MAX_TEXT = 300, AT_ONCE = 3;
/** Put on the question once somebody answered, where several were asked. Not one that counts as a yes or a no. */
const SETTLED = "Get";

/** Why a request goes to the user although somebody could be asked. */
export type Why = "nobody" | "grave" | "blocked" | "shown" | "held" | "gone";
export type Place = { chat?: string; under?: string; project?: string };
/** Who is asked about this, or why it is the user. */
export function goesTo(desk: Desk, place: Place, text: string, about: About): { to: Setting; grave: boolean } | { why: Why } {
  const s = settingFor(desk, place), grave = about.final !== undefined || isGrave(text);
  if (!s) return { why: "nobody" };
  // An answer from a chat does not lift a check of the host.
  if (about.blocked) return { why: "blocked" };
  if (grave && !s.grave) return { why: "grave" };
  // The user looks first at what goes out there, or nothing goes out now.
  const { first } = careOf(desk);
  if ((place.chat && reviewed(desk).includes(place.chat)) || s.people.some((p) => first.has(p.id))) return { why: "shown" };
  if (desk.trial() || (place.chat && held(desk.wake(), place.chat, desk.plan().owner))) return { why: "held" };
  return { to: s, grave };
}

const robot = /式神|shikigami|\bon-?call\b|\bocs\b|请示|代表人|(?:本|这个|当前)会话|作为\s*AI|\bas an AI\b|\bthis session\b|セッション|(?<!\p{L})esta sesi[oó]n(?!\p{L})/iu;
const internal = /\b(?:claude|codex|pi|hermes)-[0-9a-f]{6,}\b|\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{8,}\b|\b(?:ou|oc|om)_\w+|\/(?:Users|home)\/|~\//i;
const refusals = {
  zh: { head: "没有发出去。这句话会用用户的账号发给别人，改好再问一次；只能问用户本人的，加 --user。", long: "太长，最多 " + MAX_TEXT + " 个字。像在飞书里问同事那样，说清要做什么、有什么影响就行", secret: "带了密钥、编号、地址或者带参数的链接，去掉", robot: "提到了会话、请示这类只有你和用户才懂的话。用用户本人的口气说", name: "提到了用户自己的名字，要用「我」", direct: "用了私聊里的原话，不能带进群里", slop: "文风检查没过：\n", noSlop: "文风检查没跑成，中文消息需要 stop-slop 1.12 或更新的版本", many: (n: string) => "没有发出去：已经有 " + AT_ONCE + " 条在等 " + n + " 答。等答复，或者下次合成一条问。" },
  en: { head: "Not sent. This goes to somebody else from the user's account: change it and ask again. If only the user can answer it, add --user.", long: "Too long, at most " + MAX_TEXT + " characters. Say what would be done and its effect, the way one asks a colleague in a chat", secret: "It has a secret, an ID, an address or a link with parameters. Leave that out", robot: "It speaks of sessions, requests or tools that only you and the user know. Write as the user would", name: "It names the user. Write “I”", direct: "It repeats what was said in a direct chat, which must not go into a group", slop: "The style check failed:\n", noSlop: "The style check did not run. Chinese messages need stop-slop 1.12 or later", many: (n: string) => "Not sent: " + AT_ONCE + " questions already wait for " + n + ". Wait for the answers, or put the next ones together." },
};
const cli = (l: Locale) => (l === "zh" ? refusals.zh : refusals.en);
/** Everything that keeps a text from going out, at once. `direct`: what was said in direct chats, when it goes into a group. */
export function textHits(text: string, names: string[], own: string[], l: Locale, direct: string[] = [], env = process.env): string[] {
  const w = cli(l), hits: string[] = [], bare = text.replace(/https?:\/\/[^\s?#@]+(?=\s|$|[，。）)])/g, "");
  if ([...text].length > MAX_TEXT) hits.push(w.long);
  if (redact(bare).count > 0 || internal.test(bare)) hits.push(w.secret);
  if (robot.test(bare)) hits.push(w.robot);
  if (selfNameHits(text, names).length > 0) hits.push(w.name);
  if (direct.some((d) => repeats(text, d))) hits.push(w.direct);
  if (/\p{Script=Han}/u.test(text)) {
    let slop: string[] | null = null;
    try { checkProfile(env); slop = slopHits(text, env, own); } catch { /* said below */ }
    if (slop === null) hits.push(w.noSlop); else if (slop.length > 0) hits.push(w.slop + slop.join("\n"));
  }
  return hits;
}
/** A run of the same words, long enough not to be chance. */
function repeats(text: string, said: string): boolean {
  const flat = (x: string) => [...x.toLowerCase().replace(/[\s\p{P}]+/gu, "")], a = flat(text), b = flat(said).join("");
  for (let i = 0; i < a.length; i++) for (const n of [10, 24]) {
    const run = a.slice(i, i + n).join("");
    if (i + n <= a.length && (n === 24 || /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{6}/u.test(run)) && b.includes(run)) return true;
  }
  return false;
}
/** The direct chats that this session answers: its own hand-overs and those it follows. */
function directChats(desk: Desk, owner: string): string[] {
  const own = (desk.db.query("select k,v from local where k like 'session:%' and v!='null'").all() as { k: string; v: string }[]).filter((r) => "claude-" + String((JSON.parse(r.v) as { id?: string }).id).slice(0, 8) === owner).map((r) => r.k.slice(8));
  const person = (chat: string) => desk.get("direct:" + chat) === true || desk.plan().targets[chat]?.scope === "person" || desk.rooms().some((r) => r.target.chat === chat && r.target.scope === "person");
  return [...new Set([...own, ...routes(desk.wake()).filter((r) => (r as { owner?: string }).owner === owner).map((r) => r.chat)])].filter(person).slice(0, 5);
}

/** Puts a request to whoever decides here. `why`: it went to the user instead. Throws when the text is not fit to go out. */
export async function askThem(desk: Desk, owner: string, text: string, place: Place, about: About = {}, l: Locale = "en", at = Date.now()): Promise<{ ask: Ask; why?: Why }> {
  const body = text.trim(), user = async (why?: Why) => ({ ask: await ask(desk, owner, body, at, undefined, about), ...(why ? { why } : {}) });
  if (stands(desk, owner, about, at)) return user();
  const go = goesTo(desk, place, body, about), w = cli(l);
  if ("why" in go) return user(go.why);
  if (body === "" || body.length > MAX_ASK) throw Error(w.head + "\n· " + w.long);
  const { to: set, grave } = go, me = desk.plan().owner;
  const open = all(desk).filter((a) => a.state === "open" && a.to?.key === set.key), same = open.find((a) => a.owner === owner && a.text === body);
  if (same) return { ask: same };
  if (open.length >= AT_ONCE) throw Error(w.many(set.people.map((p) => p.name).join(", ")));
  let topic = false, inGroup: Person[] = [], names: string[], own: string[] = [], direct: string[] = [], chats: (Person & { chat?: string })[] = [];
  try {
    if (desk.api.identity() !== me) throw Error("Lark login changed");
    const [info, all] = await Promise.all([lookUp(desk, [me]), place.chat ? members(desk, place.chat) : []]);
    names = [...info.map((p) => p.name), ...all.filter((p) => p.id === me).map((p) => p.name), ...ownNames(readState(process.env))];
    inGroup = set.people.filter((p) => all.some((x) => x.id === p.id));
    const since = at - 7 * DAY, typed = (m: LarkMessage) => !m.deleted && m.msg_type === "text" && !!m.content?.trim();
    if (inGroup.length > 0) {
      own = (await desk.api.read({ chat: place.chat!, name: "", scope: "group", since }, true)).messages.filter((m) => m.sender?.id === me && typed(m)).slice(0, 10).reverse().map((m) => m.content!);
      for (const chat of directChats(desk, owner)) direct.push(...(await desk.api.read({ chat, name: "", scope: "person", since }, true)).messages.filter(typed).map((m) => m.content!));
    } else {
      const found = await lookUp(desk, set.people.map((p) => p.id));
      chats = set.people.flatMap((p) => found.filter((x) => x.id === p.id).map((x) => ({ ...p, ...(x.chat ? { chat: x.chat } : {}) })));
      if (chats.length === 0) return user("gone");
    }
  } catch { return user("gone"); }
  const chat = inGroup.length > 0 ? place.chat : undefined, people = chat ? inGroup : chats.map(({ id, name }) => ({ id, name }));
  if (chat && place.under !== undefined) {
    const m = ((await desk.api.get("im", "+messages-mget", "--message-ids", place.under)).messages as LarkMessage[] | undefined)?.find((x) => x.message_id === place.under);
    if (m?.chat_id !== chat) throw Error("--reply-to: not a message of this group");
    topic = typeof m.thread_id === "string" && m.thread_id !== "";
  }
  const hits = textHits(body, names, own, l, direct);
  if (hits.length > 0) throw Error([w.head, ...hits.map((h) => "· " + h)].join("\n"));
  const wait = asleep(at), scope = set.scope;
  const first: Post = { to: chat ? people.map((p) => p.id) : [people[0]!.id], ...(chat ?? chats[0]?.chat ? { chat: chat ?? chats[0]!.chat } : {}), key: randomUUID(), at, tries: 0, tried: 0 };
  const a: Ask = { id: randomUUID().slice(0, 8), owner, text: body, at, state: "open", ...(about.final ? { final: about.final } : {}), ...(about.readOnly ? { readOnly: true } : {}),
    to: { key: set.key, scope, people, set: set.at, ...(grave ? { grave: true } : {}), ...(place.project ? { project: place.project } : {}), ...(chat ? { chat, title: scope.kind === "group" ? scope.title : await title(desk, chat) } : {}), ...(chat && place.under ? { under: place.under, ...(topic ? { topic } : {}) } : {}), posts: [first] } };
  save(desk, a); // on the tab from here on
  if (!wait) await post(desk, a.id, at).catch(() => {}); // the service tries again
  return { ask: desk.get<Ask>("ask:" + a.id)! };
}
const title = async (desk: Desk, chat: string): Promise<string> => { try { const x = await desk.api.get("im", "chats", "get", "--params", JSON.stringify({ chat_id: chat })); return String(x.name || chat); } catch { return chat; } };

const edit = (desk: Desk, id: string, more: (to: Asked) => Partial<Asked>): void => {
  desk.db.transaction(() => { const a = desk.get<Ask | null>("ask:" + id); if (a?.to) save(desk, { ...a, to: { ...a.to, ...more(a.to) } }); }).immediate();
};
/** Changes the last of its messages. */
const last = (desk: Desk, id: string, more: Partial<Post>): void => edit(desk, id, (to) => ({ posts: [...to.posts.slice(0, -1), { ...to.posts.at(-1)!, ...more }] }));

/** Sends as the user, noted first so that neither on-call nor the group's session takes it for the user speaking. */
async function say(desk: Desk, to: Asked, p: Post, words: string, key: string, under?: string): Promise<{ id: string; chat?: string }> {
  if (desk.api.identity() !== desk.plan().owner) throw Error("Lark login changed");
  const at = to.chat ? to.people.filter((x) => p.to.includes(x.id)).map((x) => '<at user_id="' + x.id + '">' + x.name.replace(/[<>&]/g, "") + "</at> ").join("") : "";
  const body = at + words.replace(/<\/?at\b[^>]*>/gi, ""), text = to.chat && (binding(desk.wake(), to.chat) as { label?: boolean } | undefined)?.label === true ? mark(body) : body;
  const note = (chat: string) => desk.set("said:" + chat, [textHash(text), ...(desk.get<string[]>("said:" + chat) ?? [])].slice(0, 20));
  if (p.chat) note(p.chat);
  asking(process.env, to.chat, p.to);
  const sent = await desk.api.get("im", ...(under ? ["+messages-reply", "--message-id", under, ...(to.topic ? ["--reply-in-thread"] : [])] : ["+messages-send", ...(p.chat ? ["--chat-id", p.chat] : ["--user-id", p.to[0]!])]),
    "--msg-type", "text", "--content", JSON.stringify({ text }), "--idempotency-key", key);
  if (typeof sent?.message_id !== "string") throw Error("Unconfirmed send");
  const chat = p.chat ?? (typeof sent.chat_id === "string" ? sent.chat_id : undefined);
  if (!p.chat && chat) note(chat);
  asking(process.env, to.chat, p.to, sent.message_id);
  return { id: sent.message_id, chat };
}
async function post(desk: Desk, id: string, at: number): Promise<void> {
  const p = desk.get<Ask>("ask:" + id)?.to?.posts.at(-1);
  if (!p) return;
  last(desk, id, { tries: p.tries + 1, tried: at });
  const a = desk.get<Ask>("ask:" + id)!, { id: message, chat } = await say(desk, a.to!, p, a.text, p.key, a.to!.under);
  last(desk, id, { message, at, ...(chat ? { chat } : {}) });
}
/** Those of a direct round that were not asked yet and may still decide. */
const next = (desk: Desk, to: Asked): Person | undefined => (to.chat ? undefined : still(desk, to).find((p) => !to.posts.some((x) => x.to.includes(p.id))));
async function askNext(desk: Desk, id: string, p: Person, at: number): Promise<void> {
  const chat = (await lookUp(desk, [p.id]).catch(() => []))[0]?.chat;
  edit(desk, id, (to) => ({ posts: [...to.posts, { to: [p.id], ...(chat ? { chat } : {}), key: randomUUID(), at, tries: 0, tried: 0 }] }));
}
/** The user decides after all: it comes in their next list. */
function toUser(desk: Desk, id: string): void {
  desk.db.transaction(() => {
    const a = desk.get<Ask | null>("ask:" + id);
    if (!a?.to || a.state !== "open") return;
    const { to, ...rest } = a;
    save(desk, { ...rest, pooled: true, moved: { names: to.people.map((p) => p.name).join(", ") } });
  }).immediate();
}
const speaks = (text: string, l: Locale): Locale => (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? "ja" : /\p{Script=Han}/u.test(text) ? "zh" : l === "es" ? "es" : "en");

/** One look: send what waited for the morning, remind or ask the next one, let lapse, and read the answers. */
export async function pollDelegates(desk: Desk, at = Date.now()): Promise<void> {
  const me = desk.plan()?.owner;
  if (!me) return;
  type Out = Ask & { to: Asked };
  const open = () => all(desk).filter((a): a is Out => a.state === "open" && a.to !== undefined);
  for (const a of open()) if (still(desk, a.to).length === 0) toUser(desk, a.id);
  const quiet = (chat?: string) => asleep(at) || desk.trial() || (chat !== undefined && held(desk.wake(), chat, me));
  for (const { id, to } of open()) {
    const p = to.posts.at(-1)!;
    if (quiet(to.chat ?? p.chat)) continue;
    if (!p.message) {
      if (at - p.tried < AGAIN_MS) continue;
      if (p.tries < TRIES) { await post(desk, id, at).catch(() => {}); continue; }
      const other = next(desk, to);
      if (other) await askNext(desk, id, other, at); // the next look sends it
      else if (!to.posts.some((x) => x.message)) toUser(desk, id);
      continue;
    }
    if (at - p.at < REMIND_MS || at - p.at >= LAPSE_MS || p.reminded) continue;
    await look(desk, [desk.get<Out>("ask:" + id)!], me, at, true).catch(() => {}); // they may have answered a moment ago
    const now = desk.get<Out>("ask:" + id)!;
    if (now.state !== "open" || !now.to) continue;
    const other = next(desk, now.to);
    if (other) { last(desk, id, { reminded: at }); await askNext(desk, id, other, at); await post(desk, id, at).catch(() => {}); continue; }
    // Everybody in a direct round got a message of their own; only somebody asked alone is reminded.
    if (!to.chat && to.posts.length > 1) continue;
    last(desk, id, { reminded: at }); // once, also when the answer to the send is lost
    await say(desk, now.to, p, delegateWords[speaks(now.text, localeOf(desk.get("locale")))].nudge, p.key.slice(0, 40) + "-again", p.message).then((x) => last(desk, id, { reminder: x.id }), () => {});
  }
  const watched = all(desk).filter((a): a is Out => watching(a, at));
  if (watched.length > 0) await look(desk, watched, me, at).catch(() => {}); // next look
  for (const a of open()) {
    const p = a.to.posts.at(-1)!;
    // Not while it waits for the morning, or for a chat that is paused, unless that takes days.
    if (p.message ? at - p.at > LAPSE_MS : at - a.at > 3 * DAY) decide(desk, a.id, "expired", undefined, undefined, at);
  }
  for (const a of all(desk)) if (a.to && !a.to.closed && a.state !== "open" && !watching(a, at)) edit(desk, a.id, () => ({ closed: true }));
}
/** Still open, or answered by a delegate within a day: the user may say something else, and somebody may object. */
const watching = (a: Ask, at: number): boolean => a.to !== undefined && !a.to.closed && a.to.posts.some((p) => p.message) && (a.state === "open" || (a.by?.who === "delegate" && at - (a.decided ?? 0) < DAY));

type Said = { by: string; at: number; kind: "yes" | "no" | "words"; text?: string; ref: string };
/** "Not a problem" is no objection. */
const NO_TROUBLE = /没(?:什么)?问题|不要紧|没关系|不反对|\bno (?:problem|objections?|worries)\b|問題(?:ない|ありません)|sin problema|no hay problema/giu;
const OBJECTS = /不行|不可以|不能|不同意|反对|不要|不用|别(?![的人处])|先不|等等|等一?下|等我|停|撤回|有问题|\b(?:no|nope|don'?t|do not|stop|wait|hold)\b|だめ|ダメ|駄目|待って|やめ|止め|反対|(?<!\p{L})(?:espera|para|no)(?!\p{L})/iu;
const objects = (text: string): boolean => OBJECTS.test(text.replace(NO_TROUBLE, ""));
const AGREES = /^(?:好的?|可以的?|行|同意|没问题|嗯+|ok(?:ay)?|yes|sure|fine|\+1|了解|いいです|大丈夫です|vale|sí|si|de acuerdo|👍)[\s。.!！~～了啊吧哦]*$/iu;

/** Looks for answers to these requests. `now`: also when that chat was read a moment ago. */
export async function look(desk: Desk, asks: (Ask & { to: Asked })[], me: string, at: number, now = false): Promise<void> {
  const chats = new Map<string, { from: number; heard: number }>();
  for (const a of asks) for (const p of a.to.posts) if (p.message && p.chat) {
    const c = chats.get(p.chat);
    chats.set(p.chat, { from: Math.min(c?.from ?? Infinity, p.at), heard: Math.max(c?.heard ?? 0, p.at, p.reminded ?? 0, a.decided ?? 0) });
  }
  const list = ["--order", "asc", "--page-all", "--page-limit", "5", "--no-reactions"];
  const log = readSent(process.env), sent = new Set(agentSent(readState(process.env)));
  for (const [chat, { from, heard }] of chats) {
    if (!now && canWait(at, heard, desk.looked.chats[chat] ?? 0)) continue;
    desk.looked.chats[chat] = at;
    const here = asks.filter((a) => a.to.posts.some((p) => p.message && p.chat === chat)), group = here.some((a) => a.to.chat === chat);
    // Lark gives times to the minute. In a direct chat all since the question is needed to see what an answer is about.
    const cursor = "answers-read:" + chat, start = (group ? Math.max(desk.get<number>(cursor) ?? 0, from) : from) - 2 * 60_000;
    const messages = (await desk.api.get("im", "+chat-messages-list", "--chat-id", chat, "--start", new Date(start).toISOString().slice(0, 19) + "Z", ...list)).messages as LarkMessage[];
    if (!Array.isArray(messages) || messages.some((m) => m.chat_id !== undefined && m.chat_id !== chat)) throw Error("Invalid chat response");
    const posts = here.flatMap((a) => a.to.posts.filter((p) => p.message && p.chat === chat));
    const asked = ((await desk.api.get("im", "+messages-mget", "--message-ids", posts.map((p) => p.message).join(","))).messages ?? []) as LarkMessage[];
    // Sessions write from the user's account as well. That is not the user answering.
    const typed = (m: LarkMessage) => !sent.has(m.message_id!) && !log.has(m.message_id!, m.content ?? "", messageTime(m));
    for (const a of here) {
      const found: Said[] = [];
      let back = false;
      for (const p of a.to.posts.filter((x) => x.message && x.chat === chat)) {
        const it = asked.find((m) => m.message_id === p.message), ours = [p.message!, ...(p.reminder ? [p.reminder] : [])];
        if (it?.deleted === true) { back = true; continue; }
        // A topic that hangs under the question is about the question. One it was asked in is not.
        const thread = !a.to.under && typeof it?.thread_id === "string" && it.thread_id ? ((await desk.api.get("im", "+threads-messages-list", "--thread", it.thread_id, ...list)).messages ?? []) as LarkMessage[] : [];
        const real = (m: LarkMessage) => !!m.message_id && !ours.includes(m.message_id) && !m.deleted && m.sender?.sender_type !== "app" && (m.msg_type === "text" || m.msg_type === "post") && !!m.content?.trim();
        const replies = [...messages.filter((m) => ours.includes(String(m.reply_to))), ...thread];
        if (!a.to.chat) {
          // In a direct chat people answer without quoting. That is clear only while nothing else is asked there and the user wrote nothing since.
          const at0 = messages.findIndex((m) => m.message_id === p.message), after = at0 < 0 ? [] : messages.slice(at0 + 1).filter((m) => real(m) && !m.reply_to);
          const stop = after.findIndex((m) => m.sender?.id === me);
          if (all(desk).filter((x) => x.state === "open" && x.to?.posts.some((q) => q.message && q.chat === chat)).length <= 1) replies.push(...(stop < 0 ? after : after.slice(0, stop)));
        }
        for (const m of new Map(replies.filter(real).map((m) => [m.message_id, m])).values()) if (m.sender?.id !== me || typed(m)) found.push({ by: m.sender?.id ?? "", at: messageTime(m) ?? at, kind: "words", text: m.content!.trim(), ref: m.message_id! });
        for (const id of ours) {
          const items = ((await desk.api.get("im", "reactions", "list", "--params", JSON.stringify({ message_id: id, page_size: 50 }))).items ?? []) as { reaction_type?: { emoji_type?: string }; operator?: { operator_id?: string; operator_type?: string }; action_time?: string }[];
          const given = items.filter((i) => i.operator?.operator_type !== "app").map((i) => ({ emoji: i.reaction_type?.emoji_type, by: i.operator?.operator_id, at: Number(i.action_time) || at }));
          for (const by of new Set(given.map((g) => g.by ?? ""))) { const v = verdict(given, by); if (by && v) found.push({ by, at: Math.max(...given.filter((g) => g.by === by).map((g) => g.at)), kind: v, ref: id + ":" + by + ":" + v }); }
        }
      }
      if (back && a.state === "open" && !a.to.posts.some((p) => p.message && p.chat !== chat)) { toUser(desk, a.id); continue; } // the user took the question back
      const seen = new Set(a.to.seen ?? []), fresh = found.filter((x) => !seen.has(x.ref)), may = still(desk, a.to);
      // At the same moment a no goes before a yes.
      const theirs = fresh.filter((x) => may.some((p) => p.id === x.by)).sort((x, y) => x.at - y.at || Number(x.kind !== "no") - Number(y.kind !== "no"));
      if (await settle(desk, a, me, fresh.filter((x) => x.by === me), theirs, at)) edit(desk, a.id, (to) => ({ seen: [...(to.seen ?? []), ...fresh.filter((x) => x.by === me || theirs.includes(x)).map((x) => x.ref)].slice(-80) }));
    }
    const newest = Math.max(0, ...messages.map((m) => messageTime(m) ?? 0));
    if (group && newest > 0) desk.set(cursor, newest);
  }
}
const joined = (x: Said[]) => x.flatMap((s) => (s.text ? [s.text] : [])).join("\n").slice(0, 1000);
/** What the new answers mean. False: look at them again next time. */
async function settle(desk: Desk, a: Ask & { to: Asked }, me: string, mine: Said[], theirs: Said[], at: number): Promise<boolean> {
  const by = (id: string): By => ({ who: "delegate", id, name: a.to.people.find((p) => p.id === id)?.name, scope: a.to.scope, set: a.to.set });
  const sum = (x: Said[]): { state: "yes" | "no" | "words"; said?: string } => (joined(x) ? { state: "words", said: joined(x) } : { state: x.at(-1)!.kind });
  if (mine.length > 0) {
    const { state, said } = sum(mine);
    if (a.state === "open") decide(desk, a.id, state, "lark", said, at, false, { who: "user", id: me });
    else if (state === "words" || state !== a.state) overrule(desk, a.id, state, me, said, at);
    return true;
  }
  if (theirs.length === 0) return true;
  let rest = theirs;
  if (a.state === "open") {
    // The first answer counts, with all that this person wrote.
    const who = theirs[0]!.by, { state, said } = sum(theirs.filter((x) => x.by === who));
    if (!decide(desk, a.id, state, "lark", said, at, false, by(who))) return false;
    void settled(desk, a.to);
    rest = theirs.filter((x) => x.by !== who);
  }
  const now = desk.get<Ask & { to: Asked }>("ask:" + a.id)!;
  if (now.state === "no" || now.state === "expired" || now.objected) return true;
  for (const x of rest) {
    if (x.kind === "no" || (x.text && objects(x.text))) { await object(desk, a.id, by(x.by), x.text, at); return true; }
  }
  // A plain "fine by me" after a yes tells nobody anything.
  const more = rest.filter((x) => now.state === "words" || (x.text && !AGREES.test(x.text)));
  for (const who of new Set(more.map((x) => x.by))) if (!(await tellLate(desk, now, by(who).name ?? "", more.filter((x) => x.by === who).map((x) => x.text ?? "👍").join("\n").slice(0, 1000)))) return false;
  return true;
}
/** Where several were asked, the question itself shows that it is settled. Nobody is notified. */
async function settled(desk: Desk, to: Asked): Promise<void> {
  if (to.people.length < 2) return;
  for (const p of to.posts) if (p.message) await desk.api.get("im", "reactions", "create", "--params", JSON.stringify({ message_id: p.message }), "--data", JSON.stringify({ reaction_type: { emoji_type: SETTLED } })).catch(() => {});
}

/** `oncall start <id>`: right before the first step. From here on an objection cannot simply stop it. */
export async function begin(desk: Desk, id: string, at = Date.now()): Promise<Ask> {
  const get = () => desk.get<Ask | null>("ask:" + id);
  let a = get();
  if (!a) throw Error("No such request");
  if (a.to && !a.to.closed && a.by?.who === "delegate") {
    if (still(desk, a.to).every((p) => p.id !== a!.by!.id)) throw Error("Do not start: the user ended the setting that this answer rests on. Ask again.");
    await look(desk, [a as Ask & { to: Asked }], desk.plan().owner, at, true); // an objection of the last minute
    a = get()!;
  }
  if (a.state === "open") throw Error("Do not start: this waits for an answer" + (a.moved ? ". Somebody objected or could not be asked, and the user decides now" : ""));
  if (a.state === "no" || a.state === "expired") throw Error("Do not start: the answer is " + a.state);
  desk.db.transaction(() => save(desk, { ...get()!, begun: get()!.begun ?? at })).immediate();
  return get()!;
}
