// `shikigami lark style samples|stats`: what the owner typed themselves, for stop-slop-zh to learn from (docs/lark.md).
//
// Read-only and stateless: only the chats named (or --direct) are read, and nothing is stored. An agent's messages
// carry the owner's name, so learning from them would teach the agent its own voice. Three sources mark them: the
// send log, the wake and party state, and, for messages older than the log, whether the text reads as AI-written.
import { createHash } from "node:crypto";
import { slopHits } from "../../chat-check.ts";
import { redact } from "../../report.ts";
import { messageTime } from "../../wake.ts";
import type { Locale } from "../../i18n.ts";
import { CHAT_ID_RE, larkChatSource, parseLarkJson, type LarkMessage, type LarkRun } from "./chat.ts";
import { readSent } from "./sent-log.ts";

const RUN_GAP_MS = 5 * 60_000;
const FOLLOW_UP_MS = 10 * 60_000;
const CONTEXT_MS = 60 * 60_000;
const CONTEXT_MESSAGES = 3;
const TEXT_MAX = 300;
const DIRECT_CHATS = 30;
const THREADS = 30;

export type Kind = "group" | "direct";
/** agent: known to be sent by one. ai: not recorded, but reads as AI-written. typed: neither. */
export type Author = "agent" | "ai" | "typed";
export interface Sample { thread: string; date: string; scene: Kind; basis: "recorded" | "filtered"; context: string[]; reply: string[] }
export interface Correction { thread: string; date: string; scene: Kind; context: string[]; agent: string[]; typed: string[] }
export interface Week { week: string; scene: Kind; agent: number; corrected: number }

/** Obvious AI shapes, for messages no record covers. Dropping a typed one costs a sample; keeping an agent's teaches the
 * agent its own voice, so a long or carefully punctuated explanation is left out. Short lines are not judged. */
export function readsAsAi(text: string, env: NodeJS.ProcessEnv): boolean {
  if (text.length > 120 || /\*\*[^*]+\*\*|^#{1,4} |——/m.test(text)) return true;
  if ((text.match(/^\s*(?:[-*·•]|\d+[.、)）])\s*\S/gm) ?? []).length >= 2) return true;
  if (text.length >= 40 && (text.match(/[。；]/g) ?? []).length >= 2) return true;
  return text.length >= 40 && (slopHits(text, env)?.length ?? 0) > 0;
}

const isText = (m: LarkMessage) => m.deleted !== true && typeof m.message_id === "string" && typeof m.content === "string" && m.content.trim() !== "" &&
  (m.msg_type === undefined || m.msg_type === "text" || m.msg_type === "post");
/** A post comes back as light HTML and Markdown images. */
const plain = (text: string) => text.replace(/!\[[^\]]*\]\([^)]*\)/g, "[image]").replace(/<\/?(?:p|u|b|i|br)\s*\/?>/g, "").trim();
const day = (ms: number) => { const d = new Date(ms); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
const monday = (ms: number) => { const d = new Date(ms); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return day(d.getTime()); };

/** One conversation (a chat's main stream, or one thread), oldest first. */
export function readConversation(messages: readonly LarkMessage[], o: {
  self: string; scene: Kind; author: (m: LarkMessage) => Author; since: number | null; clean: (text: string) => string;
}) {
  const samples: Sample[] = [], corrections: Correction[] = [], weeks: Week[] = [];
  const skipped = { agent: 0, ai: 0, opened: 0 };
  const rows = messages.filter(isText).map((m) => ({ m, at: messageTime(m) ?? 0, own: m.sender?.id === o.self, bot: m.sender?.sender_type === "app" }));
  const authors = rows.map((r) => (r.own ? o.author(r.m) : null));
  const text = (r: (typeof rows)[number]) => o.clean(plain(r.m.content!));
  const contextOf = (i: number): string[] => {
    const out: string[] = [];
    const quoted = rows.find((r) => r.m.message_id === rows[i]!.m.reply_to);
    for (let k = i - 1; k >= 0 && out.length < CONTEXT_MESSAGES && rows[i]!.at - rows[k]!.at < CONTEXT_MS; k--) {
      if (rows[k]!.own) { if (out.length > 0) break; continue; }
      if (!rows[k]!.bot && rows[k] !== quoted) out.unshift(text(rows[k]!));
    }
    if (quoted !== undefined && !quoted.own && !quoted.bot) out.push(text(quoted));
    return out;
  };
  for (let i = 0; i < rows.length;) {
    const author = authors[i];
    if (author === null) { i++; continue; }
    // Lines in a row by the same author are one turn.
    let end = i + 1;
    while (end < rows.length && authors[end] === author && rows[end]!.at - rows[end - 1]!.at < RUN_GAP_MS) end++;
    const turn = rows.slice(i, end);
    const thread = createHash("sha256").update(String(rows[i]!.m.message_id)).digest("hex").slice(0, 12);
    if (author !== "typed") {
      skipped[author!] += turn.length;
      if (author === "agent") {
        const corrected = authors[end] === "typed" && rows[end]!.at - rows[end - 1]!.at < FOLLOW_UP_MS;
        weeks.push({ week: monday(rows[i]!.at), scene: o.scene, agent: 1, corrected: corrected ? 1 : 0 });
        if (corrected) {
          let stop = end + 1;
          while (stop < rows.length && authors[stop] === "typed" && rows[stop]!.at - rows[stop - 1]!.at < RUN_GAP_MS) stop++;
          corrections.push({ thread, date: day(rows[i]!.at), scene: o.scene, context: contextOf(i), agent: turn.map(text), typed: rows.slice(end, stop).map(text) });
          end = stop;
        }
      }
    } else {
      const context = contextOf(i);
      if (context.length === 0) skipped.opened += 1;
      else samples.push({ thread, date: day(rows[i]!.at), scene: o.scene, basis: o.since !== null && rows[i]!.at >= o.since ? "recorded" : "filtered", context, reply: turn.map(text) });
    }
    i = end;
  }
  return { samples, corrections, weeks, skipped };
}

const usage: Record<Locale, string> = {
  en: "usage: shikigami lark style samples|stats [<oc_chat> …] [--direct] [--days <1-90>] [--limit <n>]",
  zh: "用法: shikigami lark style samples|stats [<oc_chat> …] [--direct] [--days <1-90>] [--limit <条数>]",
  ja: "使い方: shikigami lark style samples|stats [<oc_chat> …] [--direct] [--days <1-90>] [--limit <件数>]",
  es: "uso: shikigami lark style samples|stats [<oc_chat> …] [--direct] [--days <1-90>] [--limit <n>]",
};
const signedOut: Record<Locale, string> = {
  en: "lark-cli auth status has no user open_id; log in with lark-cli auth login", zh: "lark-cli 没有个人身份的登录，先运行 lark-cli auth login",
  ja: "lark-cli にユーザー本人のログイン情報がありません。lark-cli auth login でログインしてください", es: "lark-cli no tiene la sesión del usuario; iníciala con lark-cli auth login",
};

/** Everything since a time: the shared source reads five pages, so continue from the newest message read. */
async function listAll(run: LarkRun, chat: string, since: number): Promise<{ messages: LarkMessage[]; complete: boolean }> {
  const source = larkChatSource(run);
  const seen = new Map<string, LarkMessage>();
  let from = since;
  for (let round = 0; round < 40; round++) {
    const page = await source.listChat("user", chat, new Date(from).toISOString().slice(0, 19) + "Z");
    if (!page.ok) throw new Error(page.error.message || page.error.type);
    for (const m of page.value.messages) if (typeof m.message_id === "string") seen.set(m.message_id, m);
    const last = Math.max(0, ...page.value.messages.map((m) => messageTime(m) ?? 0));
    if (!page.value.hasMore) return { messages: [...seen.values()], complete: true };
    if (last <= from) break; // no progress
    from = last;
  }
  return { messages: [...seen.values()], complete: false };
}

/** known: own message ids the wake and party state recorded as sent by an agent, before there was a send log. */
export async function styleCommand(rest: string[], flags: ReadonlyMap<string, string | true>, lang: Locale, env: NodeJS.ProcessEnv, run: LarkRun, self: string | undefined, known: ReadonlySet<string>, now = Date.now()): Promise<Record<string, unknown>> {
  const [action, ...named] = rest;
  const number = (name: string, fallback: number, max: number) => {
    const n = Number(flags.get(name) ?? fallback);
    if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(usage[lang]);
    return n;
  };
  const days = number("days", 14, 90), limit = number("limit", 60, 500);
  if ((action !== "samples" && action !== "stats") || !named.every((c) => CHAT_ID_RE.test(c)) || (named.length === 0 && !flags.has("direct"))) throw new Error(usage[lang]);
  if (self === undefined) throw new Error(signedOut[lang]);
  const since = now - days * 86_400_000;
  const incomplete: string[] = [];
  const chats = new Map<string, Kind>(named.map((c) => [c, "group"]));
  for (const c of named) {
    const mode = await larkChatSource(run).chatMode("user", c);
    if (mode.ok && mode.value === "p2p") chats.set(c, "direct");
  }
  if (flags.has("direct")) {
    // One page per call: forty pages in one call outlast the runner's timeout.
    const direct = new Set<string>();
    let token = "", more = true;
    for (let page = 0; more && page < 40 && direct.size <= DIRECT_CHATS; page++) {
      const found = parseLarkJson(await run(["im", "+messages-search", "--as", "user", "--sender", self, "--chat-type", "p2p", "--start", new Date(since).toISOString().slice(0, 19) + "Z",
        "--page-size", "50", ...(token ? ["--page-token", token] : []), "--no-reactions", "--format", "json"]));
      if (!found.ok) throw new Error("direct chat search: " + (found.error.message || found.error.type));
      for (const m of (found.data.messages as LarkMessage[] | undefined) ?? []) if (typeof m.chat_id === "string" && CHAT_ID_RE.test(m.chat_id)) direct.add(m.chat_id);
      token = typeof found.data.page_token === "string" ? found.data.page_token : "";
      more = found.data.has_more === true && token !== "";
    }
    if (more || direct.size > DIRECT_CHATS) incomplete.push("direct chats");
    for (const c of [...direct].slice(0, DIRECT_CHATS)) chats.set(c, "direct");
  }

  const log = readSent(env);
  const totals = { samples: [] as Sample[], corrections: [] as Correction[], weeks: [] as Week[], skipped: { agent: 0, ai: 0, opened: 0, template: 0 } };
  for (const [chat, scene] of chats) {
    const main = await listAll(run, chat, since).catch((error: unknown) => {
      if (named.includes(chat)) throw error;
      return null; // one direct chat of many
    });
    if (main === null) { incomplete.push("a direct chat could not be read"); continue; }
    if (!main.complete) incomplete.push("a chat was too long to read whole");
    const threads = [...new Set(main.messages.map((m) => m.thread_id).filter((t): t is string => typeof t === "string" && t !== ""))];
    if (threads.length > THREADS) incomplete.push("threads");
    const conversations = [main.messages];
    for (const t of threads.slice(-THREADS)) {
      const listed = await larkChatSource(run).listThread("user", t, chat);
      if (listed.ok) conversations.push(listed.value); else incomplete.push("a thread could not be read");
    }
    const all = conversations.flat();
    const names = [...new Set(all.map((m) => m.sender?.name ?? "").filter((n) => n.length >= 2))].sort((a, b) => b.length - a.length);
    const clean = (text: string) => {
      let t = text.replace(/\s+$/g, "");
      for (const n of names) t = t.replaceAll(n, "[name]");
      t = redact(t.replace(/@[\p{L}\p{N}_.-]+/gu, "@[name]")).text;
      return t.length > TEXT_MAX ? t.slice(0, TEXT_MAX) + " …" : t;
    };
    // The same longer text typed again and again is a template, not a way of speaking.
    const repeats = new Map<string, number>();
    for (const m of new Map(all.map((m) => [m.message_id, m])).values()) if (m.sender?.id === self && (m.content ?? "").trim().length >= 8) repeats.set(m.content!.trim(), (repeats.get(m.content!.trim()) ?? 0) + 1);
    const author = (m: LarkMessage): Author => {
      const id = String(m.message_id);
      if (known.has(id) || log.has(id, m.content ?? "", messageTime(m))) return "agent";
      return readsAsAi(plain(m.content ?? ""), env) ? "ai" : "typed";
    };
    const used = new Set<string>();
    for (const c of conversations) {
      // A thread's root is in the main stream too: count it once.
      const own = c.filter((m) => m.sender?.id !== self || !used.has(String(m.message_id)));
      for (const m of c) used.add(String(m.message_id));
      const templated = own.filter((m) => m.sender?.id === self && (repeats.get((m.content ?? "").trim()) ?? 0) >= 3);
      totals.skipped.template += templated.length;
      const r = readConversation(own.filter((m) => !templated.includes(m)).sort((a, b) => (messageTime(a) ?? 0) - (messageTime(b) ?? 0)), { self, scene, author, since: log.since, clean });
      totals.samples.push(...r.samples); totals.corrections.push(...r.corrections); totals.weeks.push(...r.weeks);
      for (const k of ["agent", "ai", "opened"] as const) totals.skipped[k] += r.skipped[k];
    }
  }
  const weeks = new Map<string, Week>();
  for (const w of totals.weeks) {
    const key = w.week + w.scene, sum = weeks.get(key) ?? { ...w, agent: 0, corrected: 0 };
    weeks.set(key, { ...sum, agent: sum.agent + w.agent, corrected: sum.corrected + w.corrected });
  }
  const base = { v: 1, days, chats: { group: [...chats.values()].filter((k) => k === "group").length, direct: [...chats.values()].filter((k) => k === "direct").length },
    recordedSince: log.since === null ? null : day(log.since), skipped: totals.skipped, incomplete: [...new Set(incomplete)] };
  if (action === "stats") return { ...base, typed: totals.samples.length, weeks: [...weeks.values()].sort((a, b) => (a.week + a.scene < b.week + b.scene ? -1 : 1)) };
  const latest = <T extends { date: string }>(list: T[]) => list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, limit);
  return { ...base, found: totals.samples.length, samples: latest(totals.samples), corrections: latest(totals.corrections) };
}