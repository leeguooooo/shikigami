// Whether what is sent for the user says that an AI sent it, and the words for it. One decision for every app.
//
// The mark is put on where a text leaves (outgoing) and taken off where the user's own messages are read (unmark), so
// nothing in between knows it: not the drafts, the checks, the retries or what is learned. test/mark.test.ts holds
// every place that sends to this.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isChinese } from "./chinese.ts";
import type { Locale } from "./i18n.ts";
import { ocsHome } from "./store.ts";

/** Sent by the AI on its own, and after the user's yes to it. */
export const MARKS: Record<Locale, readonly [string, string]> = {
  zh: ["[AI 代发] ", "[AI 代发，本人已确认] "],
  en: ["[sent by AI] ", "[sent by AI, approved by me] "],
  ja: ["[AI 代理送信] ", "[AI 代理送信・本人確認済み] "],
  es: ["[enviado por IA] ", "[enviado por IA, aprobado por mí] "],
};
const MONTHS = { en: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), es: "ene feb mar abr may jun jul ago sep oct nov dic".split(" ") };
/** While the user is on leave: that they are, and that an AI answers. Until when is said only inside the company. */
function leaveText(l: Locale, to?: string): string {
  const [, m = 0, d = 0] = (to ?? "").split("-").map(Number);
  return { zh: "[休假" + (to ? "到 " + m + "/" + d : "中") + " · AI 代答] ", en: "[on leave" + (to ? " until " + MONTHS.en[m - 1] + " " + d : "") + " · AI reply] ", ja: "[" + (to ? m + "/" + d + " まで休暇" : "休暇中") + "・AI 代理返信] ", es: "[ausente" + (to ? " hasta el " + d + " " + MONTHS.es[m - 1] : "") + " · responde la IA] " }[l];
}
/** As shown to the user before they agree. */
export const sample = (l: Locale): string => leaveText(l).trim();
const ON_LEAVE = String.raw`\[休假(?:中|到 \d{1,2}\/\d{1,2}) · AI 代答\]|\[on leave(?: until [A-Z][a-z]{2} \d{1,2})? · AI reply\]|\[(?:休暇中|\d{1,2}\/\d{1,2} まで休暇)・AI 代理返信\]|\[ausente(?: hasta el \d{1,2} [a-z]{3})? · responde la IA\]`;
const SPANISH = /[¿¡]|(?<!\p{L})(?:hola|gracias|está|están|qué|también|mañana|reunión)(?!\p{L})/iu;
const COMMON = /\b(?:el|la|los|las|que|de|del|para|por|con|una|pero|ya|lo|te|se|en|es)\b/gi;
/** The language of a message, as far as the mark needs it. */
export function tongue(text: string): Locale {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return isChinese(text) ? "zh" : "ja";
  return SPANISH.test(text) || new Set((text.match(COMMON) ?? []).map((w) => w.toLowerCase())).size >= 3 ? "es" : "en";
}

const known = Object.values(MARKS).flat().map((m) => m.trim().replace(/[[\]\\^$.*+?(){}|]/g, "\\$&")).join("|") + "|" + ON_LEAVE;
// Rich text reads back as light HTML.
const FRONT = new RegExp("^(\\s*(?:<p>)?)\\s*(?:" + known + ")\\s*");
export function unmark(body: string): string {
  let out = body;
  while (FRONT.test(out)) out = out.replace(FRONT, "$1");
  return out;
}
/** Does the mark in front say that the person themselves agreed to the message? */
export const isApproved = (body: string): boolean => FRONT.test(body) && Object.values(MARKS).some(([, yes]) => body.replace(/^\s*(?:<p>)?\s*/, "").startsWith(yes.trim()));
/** `approved`: the user agreed to this message. Marking twice changes nothing. */
export function mark(body: string, approved = false, leave?: { to?: string }): string {
  const text = unmark(body);
  return before(markFor(text, approved, leave), text);
}
const markFor = (text: string, approved = false, leave?: { to?: string }): string => (leave && !approved ? leaveText(tongue(text), leave.to) : MARKS[tongue(text)][approved ? 1 : 0]);
/** In front of a heading or a list the mark would break it. */
const before = (m: string, text: string): string => (/^(?:#{1,6} |[-*+>] |\d+[.)] |```|\|)/.test(text) ? m.trim() + "\n\n" + text : m + text);

const DENIALS = [
  /(?:我|这边|这里|本人|对面|回你的)[^，。！？,.!?\n]{0,4}(?:不是|并非|哪是|怎么(?:会|可能)是)\s*(?:什么|一个|个)?\s*(?:AI|人工智能|机器人|自动回复|程序)(?![\p{L}\d])|^(?:不是|并非)\s*(?:AI|人工智能|机器人|自动回复)(?:[，。！!,.\s]|$)|(?:我|这边|这里)[^，。！？,.!?\n]{0,3}是(?:真人|活人|本人在)/iu,
  /\b(?:I['’]?m|I am|this is|it['’]?s)\s+(?:definitely\s+|really\s+)?not?\s+(?:an?\s+)?(?:AI|bot|chatbot|robot|machine)\b|\b(?:I['’]?m|I am)\s+(?:a\s+)?(?:real\s+)?(?:human|(?:real|actual)\s+person)\b|\b(?:I['’]?m|I am)\s+(?:very\s+|totally\s+|definitely\s+)?real\s*(?:$|[^\s\w'’-])|\b(?:real|actual)\s+(?:person|human)\s+here\b(?!\s*\?)/iu,
  /(?:AI|ボット|ロボット|機械)(?:じゃ|では)(?:ない|ありません)|(?:私|僕|俺)は人間/u,
  /\bno soy (?:una? )?(?:IA|bot|robot|máquina)(?!\p{L})|\bsoy (?:una persona real|humano|humana)(?!\p{L})/iu,
];
/** Does it say that no AI is writing? No text that an AI wrote may. */
export const deniesAi = (text: string): boolean => DENIALS.some((r) => r.test(unmark(text).trim()));

export const noMark: Record<Locale, string> = {
  en: "the user wants AI messages marked, and there is no text in this one to put the mark in",
  zh: "用户要求 AI 发的消息带标记，这条里没有文字可以加标记",
  ja: "ユーザーは AI の送信に印を付ける設定にしていますが、このメッセージには印を入れる文字がありません",
  es: "el usuario quiere marcar los mensajes de la IA, y este no tiene texto donde poner la marca",
};

/** The user's setting. People are named by their key on the People page, chats by their id; both only where they differ. */
export interface Marks { on: boolean; people: Record<string, boolean>; chats: Record<string, boolean>; /** The user's leave, by days of this Mac: on top of the rest, which stays as it is. */ leave?: { from: string; to: string } }
const path = (env: NodeJS.ProcessEnv) => join(ocsHome(env), "ai-mark.json");
/** bun test never touches the real home. */
const apart = (env: NodeJS.ProcessEnv) => process.env.NODE_ENV === "test" && !env.OCS_HOME;
const flags = (x: unknown): Record<string, boolean> => Object.fromEntries(Object.entries(typeof x === "object" && x !== null ? x : {}).filter((e): e is [string, boolean] => typeof e[1] === "boolean"));
export function marksOf(env: NodeJS.ProcessEnv = process.env): Marks {
  let raw = "";
  if (!apart(env)) try { raw = readFileSync(path(env), "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
  // A file that cannot be read stops the send: the user may have asked for the mark.
  const x = raw === "" ? {} : JSON.parse(raw) as Partial<Marks>;
  const day = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d);
  return { on: x.on === true, people: flags(x.people), chats: flags(x.chats), ...(day(x.leave?.from) && day(x.leave?.to) ? { leave: { from: x.leave.from, to: x.leave.to } } : {}) };
}
/** It ends by the date, also when nothing runs that could end it. */
function onLeave(m: Marks): { from: string; to: string } | undefined {
  const d = new Date(), today = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return m.leave && m.leave.from <= today && today <= m.leave.to ? m.leave : undefined;
}
export const markedLeave = (env: NodeJS.ProcessEnv = process.env): boolean => onLeave(marksOf(env)) !== undefined;

/** One change, with what it takes to take it back. `ids` empty: the setting for everybody. */
export interface MarkChange { kind: "all" | "people" | "chats"; ids: string[]; before: (boolean | null)[]; after: boolean | null }
const now = (m: Marks, c: Pick<MarkChange, "kind" | "ids">) => (c.kind === "all" ? [m.on] : c.ids.map((id) => m[c.kind as "people" | "chats"][id] ?? null));
function put(env: NodeJS.ProcessEnv, m: Marks, c: Pick<MarkChange, "kind" | "ids">, to: (boolean | null)[]): void {
  if (c.kind === "all") m.on = to[0] === true;
  else for (const [i, id] of c.ids.entries()) { const v = to[i] ?? null; if (v === null) delete m[c.kind][id]; else m[c.kind][id] = v; }
  store(env, m);
}
export function setLeaveMark(leave: Marks["leave"], env: NodeJS.ProcessEnv = process.env): void {
  const { leave: was, ...m } = marksOf(env);
  if (was || leave) store(env, { ...m, ...(leave ? { leave } : {}) });
}
function store(env: NodeJS.ProcessEnv, m: Marks): void {
  if (apart(env)) return;
  mkdirSync(ocsHome(env), { recursive: true, mode: 0o700 });
  const next = path(env) + "." + process.pid;
  writeFileSync(next, JSON.stringify(m), { mode: 0o600 });
  renameSync(next, path(env));
}
/** `to` null: as for everybody. */
export function setMark(kind: MarkChange["kind"], ids: string[], to: boolean | null, env: NodeJS.ProcessEnv = process.env): MarkChange {
  const m = marksOf(env), c: MarkChange = { kind, ids, before: now(m, { kind, ids }), after: to };
  put(env, m, c, kind === "all" ? [to === true] : ids.map(() => to));
  return c;
}
/** Only where nothing else has changed it since. */
export function undoMark(c: MarkChange, env: NodeJS.ProcessEnv = process.env): boolean {
  const m = marksOf(env);
  if (now(m, c).some((v) => v !== c.after)) return false;
  put(env, m, c, c.before);
  return true;
}

/** The user's own messages as they were before the mark. What had one was written by an AI, whatever else is known. */
export function unmarked<T extends { content?: string; sender?: { id?: string } | null; marked?: true }>(rows: readonly T[], self: string | undefined): T[] {
  return rows.map((m) => {
    if (self === undefined || self === "" || m.sender?.id !== self || typeof m.content !== "string") return m;
    const content = unmark(m.content);
    return content === m.content ? m : { ...m, content, marked: true as const };
  });
}

export interface Recipient { chat?: string; /** What the chat had been given elsewhere, before this file knew it. */ label?: boolean; /** Only in a direct chat. */ person?: string; approved?: boolean; /** Lark says that nobody from outside is there. */ inside?: boolean }
/** Does what goes there carry the mark? The chat counts before the person, and both before the setting. */
export function isMarked(to: Recipient, env: NodeJS.ProcessEnv = process.env): boolean {
  const m = marksOf(env);
  return (to.chat === undefined ? undefined : m.chats[to.chat]) ?? to.label ?? (to.person === undefined ? undefined : m.people[to.person]) ?? (onLeave(m) !== undefined || m.on);
}
/** Does somebody, or a chat, of this app have a setting that differs from the general one? Then whom a message goes to has to be known. */
export function apartIn(app: string, ours: (chat: string) => boolean, env: NodeJS.ProcessEnv = process.env): { people: string[]; any: boolean } {
  const m = marksOf(env), all = isMarked({}, env), people = Object.entries(m.people).filter(([k, on]) => k.startsWith(app + ":") && on !== all).map(([k]) => k.slice(app.length + 1));
  return { people, any: people.length > 0 || Object.entries(m.chats).some(([k, on]) => ours(k) && on !== all) };
}
/** Said instead of sending when it is not known. */
export const unsureWho: Record<Locale, (how: string) => string> = {
  en: (how) => "not sent: some people or chats have their own setting for the AI mark, and it is not clear whom this goes to. Name the chat or the person by id: " + how,
  zh: (how) => "没有发送：有的人或群单独设了 AI 标记，这次没认出是发给谁。请改用 id：" + how,
  ja: (how) => "送信していません。AI の印を個別に設定した相手やグループがあり、宛先を確認できませんでした。ID で指定してください: " + how,
  es: (how) => "no enviado: algunas personas o chats tienen su propio ajuste de la marca de IA y no se sabe a quién va este. Indica el chat o la persona por su id: " + how,
};
/** The text as it goes out. A mark that the model wrote itself never does. */
export const outgoing = (text: string, to: Recipient, env: NodeJS.ProcessEnv = process.env): string => (isMarked(to, env) ? mark(text, to.approved, leaveFor(to, env)) : unmark(text));
/** How a message that goes out now begins, where nothing else is set for the chat or the person: "" without a mark. */
export function opening(l: Locale, env: NodeJS.ProcessEnv = process.env): string {
  return isMarked({}, env) ? (markedLeave(env) ? leaveText(l) : MARKS[l][0]).trim() : "";
}
/** How many people and chats are set to have no mark, whatever holds for the others. */
export const without = (env: NodeJS.ProcessEnv = process.env): number => { const m = marksOf(env); return [...Object.values(m.people), ...Object.values(m.chats)].filter((x) => !x).length; };
const leaveFor = (to: Recipient, env: NodeJS.ProcessEnv): { to?: string } | undefined => { const l = onLeave(marksOf(env)); return l && (to.inside === true ? { to: l.to } : {}); };

type Json = Record<string, unknown>;
const object = (x: unknown): x is Json => typeof x === "object" && x !== null && !Array.isArray(x);
/** Message content as JSON, a plain or a rich text. Undefined: there is no text in it that could carry a mark. */
function contentOut(raw: string, to: Recipient, env: NodeJS.ProcessEnv): string | undefined {
  let x: unknown;
  try { x = JSON.parse(raw); } catch { return undefined; }
  if (!object(x)) return undefined;
  if (typeof x.text === "string") return JSON.stringify({ ...x, text: outgoing(x.text, to, env) });
  const post = Array.isArray(x.content) ? x : Object.values(x).find((v): v is Json => object(v) && Array.isArray(v.content));
  if (post === undefined) return undefined;
  const rows = post.content as unknown[], first = Array.isArray(rows[0]) ? rows[0] as Json[] : [];
  const all = rows.flat().flatMap((e) => (object(e) && typeof e.text === "string" ? [e.text] : []));
  if (all.length === 0) return undefined;
  const head = first[0], own = object(head) && typeof head.text === "string" && (head.tag === "text" || head.tag === "md"), text = own ? unmark(head.text as string) : "";
  // The language is that of the whole text.
  const m = isMarked(to, env) ? markFor(unmark(all.join("\n")), to.approved, leaveFor(to, env)) : "";
  if (own) head.text = m === "" ? text : before(m, text);
  else if (m !== "") rows[0] = [{ tag: "text", text: m }, ...first];
  return JSON.stringify(x);
}
/** The flags of another program's send command, for the commands that pass them on. `bare`: the user wants a mark, and
 * there is no text to put it in, such as with a picture or a card. */
export function outgoingArgs(args: readonly string[], to: Recipient, env: NodeJS.ProcessEnv = process.env, names: readonly string[] = ["--text", "--markdown", "--content"], open: (path: string) => string = (p) => readFileSync(p, "utf8")): { args: string[]; bare: boolean } {
  const out = [...args];
  let done = false;
  for (let i = 0; i < out.length; i++) {
    const a = out[i]!, name = names.find((n) => a === n || a.startsWith(n + "="));
    if (name === undefined || (a === name && out[i + 1] === undefined)) continue;
    const joined = a !== name;
    let value = joined ? a.slice(name.length + 1) : out[i + 1]!;
    if (value.startsWith("@") && !/\s/.test(value)) try { value = open(value.slice(1)); } catch { /* the program itself says so */ }
    const text = name === "--content" && /^\s*\{/.test(value) ? contentOut(value, to, env) : outgoing(value, to, env);
    if (text !== undefined) { done = true; if (joined) out[i] = name + "=" + text; else out[i + 1] = text; }
    if (!joined) i++;
  }
  return { args: out, bare: !done && isMarked(to, env) };
}
