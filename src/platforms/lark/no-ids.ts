// Nothing that is written for the user shows the ids that programs use for chats, people, messages and sessions. Every way
// out to them comes by here: their chat with themselves, notifications, and what the app shows. A name where one is known.
import type { Desk } from "./oncall.ts";
import { APPS, localeOf, type ChatApp, type Locale } from "../../i18n.ts";
import { History } from "../../sessions/history.ts";
import { traitsIn } from "./card.ts";
import { MARK, readTabs, UNNAMED } from "./tabs.ts";

const ID = /(?<![\w/=-])(?:(?:oc|ou|om|omt)_[0-9A-Za-z_]{4,}|(?:claude|codex|pi)-[0-9a-f]{8})(?![\w-])/g;
/** A link and a mention need theirs. */
const KEPT = /https?:\/\/[^\s<>"'，。、；：）」』”]+|<at\b[^>]*>/g;
export const hasId = (text: string): boolean => { ID.lastIndex = 0; return ID.test(text.replace(KEPT, " ")); };

const words: Record<Locale, { direct: string; group: string; chat: string; session: string; person: string; message: string }> = {
  zh: { direct: "一个私聊", group: "一个群", chat: "一个聊天", session: "一个会话", person: "某个人", message: "一条消息" },
  en: { direct: "a direct chat", group: "a group", chat: "a chat", session: "a session", person: "somebody", message: "a message" },
  ja: { direct: "ある個人チャット", group: "あるグループ", chat: "あるチャット", session: "あるセッション", person: "ある人", message: "あるメッセージ" },
  es: { direct: "un chat directo", group: "un grupo", chat: "un chat", session: "una sesión", person: "alguien", message: "un mensaje" },
};
const real = (name: unknown): string | undefined => { const s = typeof name === "string" ? name.replace(MARK, "").trim() : ""; return s === "" || hasId(s) || UNNAMED.test(s) ? undefined : s; };

/** Has a session this name, or only what programs call it? */
export const isTitle = (name: string): boolean => real(name) !== undefined;

/** What stands for the name of a chat that has none here. */
export function unnamed(app: ChatApp, group: boolean, l: Locale): string {
  const a = APPS[app][l];
  return { zh: a + (group ? "群" : "私聊"), en: a + (group ? " group" : " chat"), ja: a + (group ? " のグループ" : " の個人チャット"), es: (group ? "Grupo de " : "Chat de ") + a }[l];
}

/** What a chat is, and its name where that is known on this Mac. Asks nobody. */
export function chatOf(desk: Desk, chat: string): { name?: string; direct?: boolean } {
  const p = desk.plan() as ReturnType<Desk["plan"]> | undefined, t = p?.exceptions?.[chat] ?? p?.targets[chat] ?? desk.rooms().find((r) => r.target.chat === chat)?.target;
  const w = desk.wake().watches.find((x) => x.chat === chat), direct = desk.get("direct:" + chat) === true || w?.p2p === true || (t ? t.scope === "person" : undefined);
  const name = [t?.name, desk.get<{ name?: string } | null>("name:" + chat)?.name, desk.party?.members().find((m) => m.chat === chat)?.title, w?.sole?.name].map(real).find((x) => x !== undefined);
  return { ...(name === undefined ? {} : { name }), ...(direct === undefined ? {} : { direct }) };
}
function person(desk: Desk, id: string): string | undefined {
  const p = desk.plan() as ReturnType<Desk["plan"]> | undefined;
  const t = [...Object.values(p?.targets ?? {}), ...desk.rooms().map((r) => r.target)].find((x) => x.scope === "person" && x.peer === id);
  return [t?.name, desk.trusted()[id]?.name, traitsIn(desk.db).find((x) => x.who === id)?.name].map(real).find((x) => x !== undefined);
}
function session(owner: string): string | undefined {
  const tab = real(readTabs(process.env)[owner]?.name);
  if (tab !== undefined) return tab;
  let h: History | undefined;
  try { return real((h = new History()).doing(owner)?.title); } catch { return undefined; } finally { h?.close(); }
}

/** One look: each id is looked up once. */
function namer(desk: Desk, l: Locale, sessionName: (owner: string) => string | undefined = session): (id: string) => string {
  const known = new Map<string, string>(), w = words[l];
  const find = (id: string): string => {
    try {
      if (id.startsWith("oc_")) { const c = chatOf(desk, id); return c.name ?? (c.direct === undefined ? w.chat : c.direct ? w.direct : w.group); }
      if (id.startsWith("ou_")) return person(desk, id) ?? w.person;
      if (/^omt?_/.test(id)) return w.message;
      return real(sessionName(id)) ?? w.session;
    } catch { return id.startsWith("oc_") ? w.chat : id.startsWith("ou_") ? w.person : /^omt?_/.test(id) ? w.message : w.session; }
  };
  return (id) => { const had = known.get(id) ?? find(id); known.set(id, had); return had; };
}
function named(text: string, name: (id: string) => string): string {
  let out = "", from = 0;
  for (const kept of text.matchAll(KEPT)) { out += text.slice(from, kept.index).replace(ID, name) + kept[0]; from = kept.index + kept[0].length; }
  return out + text.slice(from).replace(ID, name);
}
export const withoutIds = (desk: Desk, text: string): string => (hasId(text) ? named(text, namer(desk, localeOf(desk.get("locale")))) : text);

/** What the app puts on the screen as it is. The other fields hold ids that it hands back. */
const SHOWN = new Set(["name", "title", "text", "code", "where", "detail", "question", "body", "doing", "what"]);
/** A copy of what goes to the app. An id among other words is always for reading, one alone only in those fields. */
export function forApp<T>(desk: Desk, message: T, l: Locale, sessionName?: (owner: string) => string | undefined): T {
  let name: ((id: string) => string) | undefined;
  const walk = (v: unknown, key: string): unknown => {
    if (typeof v === "string") return key !== "command" && (SHOWN.has(key) || /[\s\p{Script=Han}]/u.test(v)) && hasId(v) ? named(v, (name ??= namer(desk, l, sessionName))) : v;
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    return v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : v;
  };
  return walk(message, "") as T;
}
