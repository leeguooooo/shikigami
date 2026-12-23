// What the switches on the on-call tab do. Anything that starts automatic replies in a new place asks first.
import type { Desk } from "./oncall.ts";
import type { Plan, Target } from "./oncall-policy.ts";
import { binding } from "./routing.ts";
import { decide } from "./oncall-ask.ts";
import { EVERYBODY } from "./trust.ts";
import { forget, judge, setReview, setRule, setTag, start, stop, sure, type Fact, type Rule } from "./know.ts";

const PANEL_MS = 2 * 60_000;
export const ROWS = 8;

export type Act =
  | { do: "all" | "unall" | "pause" | "resume" | "close" | "more" | "trial" | "live" }
  /** A pause is remembered and offered for resuming; off means not covered any more, also under "all". */
  | { do: "start" | "hold" | "off"; target: Target }
  /** A group that a session follows. */
  | { do: "mute" | "unmute"; chat: string; name: string }
  /** Stop following it for good. The user stays in the group and the session stays open. */
  | { do: "leave"; chat: string; name: string; owner: string; direct?: boolean }
  /** The user's answer to a session's request. */
  | { do: "answer"; id: string; yes: boolean }
  /** Learning who does what from the chats, and the user's word on what was learned. */
  | { do: "know"; what: "start" | "stop" | "list" | "forget" }
  | { do: "fact"; id: string; ok: boolean }
  /** Messages of the chat's session wait for the user's yes. */
  | { do: "review"; chat: string; on: boolean }
  /** Tags: who has which, one person's, put one on, and what a tag does. */
  | { do: "tags" }
  | { do: "person"; who: string; name: string }
  | { do: "tag"; who: string; name: string; tag: string }
  | { do: "rule"; tag: string; rule: Rule }
  /** Whether what a person asks for may be done without asking the user first. */
  | { do: "trust" | "distrust"; id: string; name: string }
  | { do: "pick"; scope: "person" | "group"; trust?: boolean; tag?: boolean }
  /** `name` empty: everything. */
  | { do: "ask"; name: string; then: Act };
export type Panel =
  | { kind: "ask"; name: string; then: Act; epoch: string; at: number }
  | { kind: "know"; items: Fact[]; at: number }
  | { kind: "tags"; from: number; at: number }
  | { kind: "person"; who: string; name: string; at: number }
  | { kind: "pick"; scope: "person" | "group"; trust?: boolean; tag?: boolean; items: Target[]; token?: string; at: number };
/** What "pause everything" stopped. */
export type Paused = { all: boolean; targets: Record<string, Target>; groups: { chat: string; name: string }[] };

export const shownFacts = (p: Extract<Panel, { kind: "know" }>): Fact[] => p.items.slice(0, ROWS);
export const shownItems = (p: Extract<Panel, { kind: "pick" }>): Target[] => p.items.slice(0, ROWS);
export const fresh = (p: Panel | undefined, now = Date.now()): Panel | undefined => (p !== undefined && now - p.at < PANEL_MS ? p : undefined);

const since = (targets: Record<string, Target>, at: number) => Object.fromEntries(Object.entries(targets).map(([k, t]) => [k, { ...t, since: at }]));

/** The next panel; undefined closes it. Throws when nothing was changed. */
export async function perform(desk: Desk, act: Act, panel: Panel | undefined, now = Date.now()): Promise<Panel | undefined> {
  const p = desk.plan();
  const held = (chat: string, on: boolean) => {
    const others = pausedChats(desk).filter((c) => c !== chat);
    desk.set("held-chats", on ? [...others, chat] : others);
  };
  switch (act.do) {
    case "ask": return { kind: "ask", name: act.name, then: act.then, epoch: p.epoch, at: now };
    case "close": return undefined;
    case "pick": return { kind: "pick", scope: act.scope, ...(act.trust ? { trust: true } : {}), ...(act.tag ? { tag: true } : {}), ...(await page(desk, act.scope, undefined, act.trust, act.tag)), at: now };
    case "more": {
      if (panel?.kind === "know") return { ...panel, items: panel.items.slice(ROWS), at: now };
      if (panel?.kind === "tags") return { ...panel, from: panel.from + ROWS, at: now };
      if (panel?.kind !== "pick") return undefined;
      const rest = panel.items.slice(ROWS);
      return { ...panel, ...(rest.length > 0 || panel.token === undefined ? { items: rest } : await page(desk, panel.scope, panel.token, panel.trust, panel.tag)), at: now };
    }
    case "trial": desk.setTrial(true); return undefined;
    case "trust":
      if (panel?.kind !== "ask" || panel.then !== act || panel.epoch !== p.epoch || fresh(panel, now) === undefined) throw Error("Expired");
      if (act.id === EVERYBODY) await desk.setTrustAll(true);
      else desk.setTrusted(act.id, act.name);
      return undefined;
    case "distrust":
      if (act.id === EVERYBODY) await desk.setTrustAll(false);
      else desk.setTrusted(act.id, null, act.name);
      return undefined;
    case "know":
      if (act.what === "list") return { kind: "know", items: sure(desk), at: now };
      if (act.what === "stop") { stop(desk); return undefined; }
      if (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined) throw Error("Expired");
      if (act.what === "start") start(desk); else forget(desk);
      return undefined;
    case "tags": return { kind: "tags", from: 0, at: now };
    case "person": return { kind: "person", who: act.who, name: act.name, at: now };
    case "tag": setTag(desk, act.who, act.name, act.tag, true, now); return { kind: "person", who: act.who, name: act.name, at: now };
    case "rule": setRule(desk, act.tag, act.rule); return { kind: "tags", from: panel?.kind === "tags" ? panel.from : 0, at: now };
    case "review": setReview(desk, act.chat, act.on); return undefined;
    case "fact":
      if (!judge(desk, act.id, act.ok, now)) throw Error("Changed");
      return panel?.kind === "know" ? { ...panel, items: panel.items.filter((f) => f.id !== act.id), at: now } : panel;
    case "answer":
      // A yes needs the whole request on the screen first.
      if (act.yes && (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined)) throw Error("Expired");
      if (!decide(desk, act.id, act.yes ? "yes" : "no", "tab", undefined, now)) throw Error("Already answered");
      return undefined;
    case "all":
    case "live":
    case "start":
      // Only the question that is on the screen may start replies, and only while nothing else changed.
      if (act.do !== "start" || !known(p, act.target)) {
        if (panel?.kind !== "ask" || panel.then !== act || panel.epoch !== p.epoch || fresh(panel, now) === undefined) throw Error("Expired");
      }
      if (act.do === "start") { desk.applySelection(p, "start", { ...act.target, since: now }); held(act.target.chat, false); return undefined; }
      if (act.do === "live") { desk.setTrial(false); return undefined; }
      desk.coverAll(now);
      return undefined;
    case "unall": {
      const before = desk.get<Record<string, Target> | null>("selected") ?? {};
      desk.replan((q) => ({ allSince: 0, targets: since(Object.fromEntries(Object.entries(before).filter(([c]) => !q.excluded.includes(c))), now) }), "stop", () => desk.set("selected", null));
      return undefined;
    }
    case "hold":
    case "off": {
      const wish = desk.get<string>("note:" + act.target.chat);
      desk.applySelection(p, "stop", act.target);
      if (wish && act.do === "hold") desk.set("note:" + act.target.chat, wish); // a pause ends; handing back does not
      held(act.target.chat, act.do === "hold");
      return undefined;
    }
    case "leave":
      if (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined || !desk.party?.leave(act.chat, act.owner)) throw Error("Expired");
      if (p.excluded.includes(act.chat)) desk.mute(act.chat, act.name, false);
      return undefined;
    case "mute": desk.mute(act.chat, act.name, true); return undefined;
    case "unmute": desk.mute(act.chat, act.name, false); return undefined;
    case "pause": {
      const groups = desk.status().coverage.separate.filter((x) => x.party && x.priority !== "manual").map((x) => ({ chat: x.chat, name: x.name || x.chat }));
      desk.replan((q) => ({
        allSince: 0, targets: {}, excluded: [...new Set([...q.excluded, ...groups.map((g) => g.chat)])],
        exceptions: { ...q.exceptions, ...Object.fromEntries(groups.map((g) => [g.chat, { ...g, scope: "group" as const, since: now }])) },
      }), "stop", () => desk.set("paused", { all: p.allSince > 0, targets: p.targets, groups } satisfies Paused));
      return undefined;
    }
    case "resume": {
      const old = desk.get<Paused | null>("paused");
      if (!old) return undefined;
      const back = new Set(old.groups.map((g) => g.chat));
      desk.replan((q) => {
        const exceptions = { ...q.exceptions };
        for (const chat of back) delete exceptions[chat];
        const all = old.all || q.allSince > 0;
        return { allSince: all ? now : 0, targets: since({ ...old.targets, ...q.targets }, now), excluded: q.excluded.filter((c) => !back.has(c)), exceptions };
      }, "start", () => desk.set("paused", null));
      return undefined;
    }
  }
}

/** Chats paused one by one; the other excluded ones are off. */
export const pausedChats = (desk: Desk): string[] => desk.get<string[]>("held-chats") ?? [];

/** Covered before, by the user's own choice: going on needs no question. */
const known = (p: Plan, t: Target): boolean => p.exceptions?.[t.chat] !== undefined || p.targets[t.chat] !== undefined;

async function page(desk: Desk, scope: "person" | "group", token?: string, trust = false, tag = false): Promise<{ items: Target[]; token?: string }> {
  const p = desk.plan(), found = await desk.candidates(scope, token, trust || tag), wake = desk.wake();
  if (tag) return { token: found.token, items: found.items.filter((t) => t.peer !== undefined) };
  if (trust) { const people = desk.trusted(); return { token: found.token, items: found.items.filter((t) => t.peer !== undefined && !Object.hasOwn(people, t.peer)) }; }
  return { token: found.token, items: found.items.filter((t) => p.targets[t.chat] === undefined && binding(wake, t.chat) === undefined) };
}
