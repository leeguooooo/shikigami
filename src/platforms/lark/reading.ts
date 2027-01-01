// How far the reading of the chats is in each app, in the same four words for all of them, and the few guesses worth a question.
import type { ChatApp } from "../../i18n.ts";
import type { RunTrouble } from "../../run-trouble.ts";
import { ME, traitsIn, type Trait } from "./card.ts";
import { allowed, ASKS_A_DAY, friends, friendTrouble } from "./friends.ts";
import { facts, knowStatus, learning, minutes, paused } from "./know.ts";
import { leftIn } from "./left.ts";
import type { Desk } from "./oncall.ts";
import { appOf, hiddenApps } from "./people.ts";
import { progress, type SideApp } from "./sweep.ts";

export interface Row {
  app: ChatApp;
  /** The switch. */
  on: boolean;
  /** So many people the user named one by one are read, also while it is off. */ named?: number;
  state: "read" | "wait" | "done" | "off";
  /** What it waits for, or why it stands still. never: it was not switched on yet. hidden: the user does not want to see the people of that app. */
  why?: "hidden" | "never" | "closed" | "paused" | "busy" | "records" | "unread" | "account" | "today" | "spare" | "used" | RunTrouble;
  /** When it goes on. */ next?: number;
  /** How far it is, in chats or in people. */ done?: number; total?: number; of?: "chats" | "people";
  /** About how many people something is known, and when that was last looked at. */ known?: number; last?: number;
  minutes?: number;
  /** While the chats are counted: so many people are on the page already. */ shown?: number;
  /** Whose chat the AI reads now, or which group. */ now?: string;
  /** The day of the oldest message this computer has. */ since?: string;
  /** So many more people could be read about, once the user agrees to it. */ more?: number;
  /** So many questions can be added today: those of a day are used up, or the first pass would be over at once. */ asks?: number; /** So many could not be read, though tried again and again. */ lost?: number;
  /** So many questions the first pass takes, if the user wants all of it at once. spare: so many percent of the AI allowance are left, and until when that counts, where the AI says so. */ first?: number; spare?: number; until?: number;
  /** It stands still for want of the AI, with so many questions to go: another AI or model can go on. goes: the one there is can as well, with what is left of its allowance. */ left?: number; goes?: true;
}

/** People of that app about whom something was read or said. */
function known(main: Desk, app: string): number {
  const gone = leftIn(main.db), who = new Set<string>();
  for (const t of traitsIn(main.db)) if (t.state === "on") who.add(t.who);
  for (const f of facts(main)) if (f.state === "yes" || f.state === "guess") who.add(f.who);
  return [...who].filter((k) => k !== ME && appOf(k) === app && !gone.has(k)).length;
}

function lark(main: Desk, now: number): Row {
  const l = learning(main), k = knowStatus(main), base = { app: "lark" as const, on: l.on }, done = l.total - k.left, far = l.total > 0 && k.left > 0 ? { done, total: l.total, of: "chats" as const } : {};
  if (!l.on) return { ...base, state: "off", why: l.at === 0 && l.queue.length === 0 ? "never" : "closed", ...far };
  if (paused(main)) return { ...base, state: "off", why: "paused", ...far };
  if (l.trouble) return { ...base, state: "off", why: l.trouble.why, ...far };
  if (k.why === "busy") return { ...base, state: "wait", why: "busy", next: l.wait, ...far };
  if (l.at === 0) return { ...base, state: "read" };
  if (k.left > 0) { const m = minutes(l.ticks, k.left); return { ...base, state: "read", ...far, ...(m ? { minutes: m } : {}) }; }
  return { ...base, state: "done", known: known(main, "lark"), last: l.at };
}

function side(main: Desk, app: SideApp, now: number): Row {
  const p = progress(main, now, app), named = friends(main).filter((f) => !f.auto && appOf(f.key) === app).length, base = { app, on: p?.on === true, ...(named > 0 ? { named } : {}), ...(p?.since ? { since: p.since } : {}), ...(p?.on && p.more ? { more: p.more } : {}), ...(p?.lost ? { lost: p.lost } : {}), ...(p?.first ? { first: p.first, ...(p.more ? {} : { asks: p.first }) } : {}), ...(p?.first || p?.left ? ((a) => (a ? { spare: Math.max(0, Math.round((1 - a.used) * 100)), until: a.until } : {}))(allowed(now)) : {}) };
  if (!p) return { ...base, state: "off", why: "never" };
  const read = p.learned + p.none, far = p.counted ? (p.counted[1] > 0 ? { done: p.counted[0], total: p.counted[1], of: "chats" as const, shown: p.shown } : {}) : read < p.people ? { done: read, total: p.people, of: "people" as const } : {};
  if (!p.on) return { ...base, state: "off", why: "closed", ...far };
  if (p.why === "paused" || p.why === "account") return { ...base, state: "off", why: p.why, ...far };
  const trouble = friendTrouble(main), still = (goes: boolean) => (p.left ? { left: p.left, ...(goes ? { goes: true as const } : {}) } : {});
  // Counting takes no AI.
  if (trouble && (!p.counted || p.why === "records")) return { ...base, state: "off", why: trouble, ...(trouble === "quota" || trouble === "model" ? still(false) : {}), ...far };
  if (p.why) return { ...base, state: "wait", why: p.why, ...(p.next ? { next: p.next } : {}), ...(p.why === "today" && !p.first && !p.cap ? { asks: ASKS_A_DAY } : {}), ...(p.why === "spare" || p.why === "used" || p.cap ? still(p.why !== "used") : {}), ...far };
  if (p.counted || read < p.people) return { ...base, state: "read", ...far, ...(p.minutes ? { minutes: p.minutes } : {}), ...(p.now ? { now: p.now } : {}) };
  return { ...base, state: "done", known: p.learned, ...(p.last ? { last: p.last } : {}) };
}

/** One row for each app that is connected. */
export function readings(main: Desk, now = Date.now()): Row[] {
  const seen = new Set<string>(), rows: Row[] = main.plan() ? [lark(main, now)] : [];
  for (const d of main.others) {
    if (seen.has(d.app) || d.app === "lark" || !d.plan()) continue;
    seen.add(d.app);
    rows.push(side(main, d.app, now));
  }
  // An app that is not connected any more can be shown again too.
  const hidden = hiddenApps(main).map((a): Row => ({ app: a as ChatApp, on: false, state: "off", why: "hidden" }));
  return [...rows.map((r) => hidden.find((h) => h.app === r.app) ?? r), ...hidden.filter((h) => !rows.some((r) => r.app === h.app))];
}

/** At most so many questions at a time. */
const QUESTIONS = 3;
export interface Doubt { key: string; name: string; boss: string; bossName: string; /** Two readings disagree. */ split?: true }
const slot = "doubts-no";
/** Whom somebody reports to decides who is asked for a yes, so a weak reading of it is worth a question. Everything else that was
 * read is used, marked as a guess, and can be changed on the card. */
export function doubts(main: Desk, now = Date.now()): Doubt[] {
  if (hiddenApps(main).includes("lark")) return [];
  const traits = traitsIn(main.db), gone = leftIn(main.db), no = main.get<Record<string, string> | null>(slot) ?? {}, by = new Map<string, Trait[]>();
  for (const t of traits) if (t.what === "boss" && t.state === "on" && t.to && t.who !== ME && !gone.has(t.who) && !gone.has(t.to)) by.set(t.who, [...(by.get(t.who) ?? []), t]);
  return [...by].flatMap(([key, all]): Doubt[] => {
    if (all.some((t) => t.by !== "read")) return [];
    const good = all.filter((t) => t.seen >= 2 && now - t.last < 180 * 86_400_000).sort((a, b) => b.last - a.last), t = good[0], split = new Set(good.map((x) => x.to)).size > 1;
    return t && (split || t.seen === 2) && no[key] !== t.to ? [{ key, name: t.name, boss: t.to!, bossName: t.text, ...(split ? { split: true as const } : {}) }] : [];
  }).slice(0, QUESTIONS);
}
/** The user does not know either: not asked again about these two. */
export function skipDoubt(main: Desk, key: string, boss: string): void { main.set(slot, { ...(main.get<Record<string, string> | null>(slot) ?? {}), [key]: boss }); }
