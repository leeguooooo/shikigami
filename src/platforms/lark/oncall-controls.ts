// What the switches on the on-call tab do. Anything that starts automatic replies in a new place asks first.
import type { Desk } from "./oncall.ts";
import type { Plan, Target } from "./oncall-policy.ts";
import { binding } from "./routing.ts";
import { decide, letGo, postpone, recall } from "./oncall-ask.ts";
import { morning, soon } from "./oncall-later.ts";
import { dropWish, endDelegates, setDelegates, setGrave } from "./oncall-delegate.ts";
import { end } from "./oncall-mandate.ts";
import { EVERYBODY } from "./trust.ts";
import { cancel, followList, move, otherTimes } from "./followup.ts";
import { amend, facts, forget, judge, noted, projectNames, projects, sameProject, setReview, setRule, setTag, start, stop, type Fact, type Rule } from "./know.ts";
import { areaName, key, projectKey, type Part } from "./duty.ts";

const PANEL_MS = 2 * 60_000;
export const ROWS = 8;
/** Lines of the list of who does what. */
export const LINES = 14;

export type Act =
  | { do: "all" | "unall" | "pause" | "resume" | "close" | "more" | "trial" | "live" }
  /** A pause is remembered and offered for resuming; off means not covered any more, also under "all". */
  | { do: "start" | "hold" | "off"; target: Target }
  /** A group that a session follows. */
  | { do: "mute" | "unmute"; chat: string; name: string }
  /** Stop following it for good. The user stays in the group and the session stays open. */
  | { do: "leave"; chat: string; name: string; owner: string; direct?: boolean }
  /** The user's answer to a session's request. */
  | { do: "answer"; id: string; yes: boolean; always?: boolean }
  /** Ask the user again in an hour, or in the morning. */
  | { do: "later"; id: string; to: "hour" | "morning" }
  /** Read-only work of this session is asked about again. */
  | { do: "recall"; owner: string }
  /** A mandate for a kind of work ends. */
  | { do: "end"; id: string }
  /** Every session does what can be undone without asking, or no longer. */
  | { do: "free"; on: boolean }
  /** People who decide for the user: agree to a suggestion (`at`: when it was made), or not; end a setting or take one person off it; high-risk matters too (`at`: when it was set). */
  | { do: "delegate"; key: string; at: number }
  | { do: "nodelegate"; key: string }
  | { do: "undelegate"; key: string; id?: string }
  | { do: "grave"; key: string; at: number; on: boolean }
  /** A follow-up: drop it, choose another time, or move it. `when` is read like the user's own words, such as "2026-12-24 09:00". */
  | { do: "follow"; what: "cancel" | "times"; id: string }
  | { do: "follow"; what: "move"; id: string; when: string }
  /** Learning who does what from the chats, and the user's word on what was learned. */
  | { do: "know"; what: "start" | "stop" | "forget" }
  | { do: "know"; what: "list"; by?: By }
  /** One duty, with what each part can be changed to. */
  | { do: "edit"; id: string }
  | { do: "part"; id: string; part: Part | "text"; value: string }
  /** Two names for one project: choose the other one, and the user's word on it. */
  | { do: "merge"; project: string }
  | { do: "same"; keep: string; drop: string; yes: boolean }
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
/** Who does what, listed by person or by project. */
export type By = "person" | "project";
type Place = { by: By; from: number };
export type Panel =
  | { kind: "ask"; name: string; then: Act; epoch: string; at: number }
  | ({ kind: "know"; items: Fact[]; at: number } & Place)
  | ({ kind: "duty"; fact: Fact; projects: string[]; areas: string[]; modules: string[]; at: number } & Place)
  | ({ kind: "merge"; project: string; others: string[]; at: number } & Place)
  | { kind: "times"; id: string; name: string; options: string[]; at: number }
  | { kind: "tags"; from: number; at: number }
  | { kind: "person"; who: string; name: string; at: number }
  | { kind: "pick"; scope: "person" | "group"; trust?: boolean; tag?: boolean; items: Target[]; token?: string; at: number };
/** What "pause everything" stopped. */
export type Paused = { all: boolean; targets: Record<string, Target>; groups: { chat: string; name: string }[] };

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
  const place: Place = panel?.kind === "know" || panel?.kind === "duty" || panel?.kind === "merge" ? { by: panel.by, from: panel.from } : { by: "person", from: 0 };
  const list = (at: Place = place): Panel => ({ kind: "know", ...at, items: noted(desk), at: now });
  const edit = (id: string): Panel => {
    const fact = desk.get<Fact | null>("fact:" + id), all = facts(desk).filter((f) => f.kind === "role" && (f.state === "yes" || f.state === "guess"));
    if (!fact || fact.kind !== "role" || (fact.state !== "yes" && fact.state !== "guess")) throw Error("Changed");
    const words = (part: "area" | "module", of: Fact[]) => [...new Map(of.flatMap((f) => (f[part] ? [[key(f[part]), f[part]!] as const] : []))).values()];
    return { kind: "duty", ...place, fact, projects: projectNames(desk).slice(0, 9), areas: words("area", all).filter((a) => areaName(a, "en") === a).slice(0, 4),
      modules: fact.project ? words("module", all.filter((f) => projectKey(f.project) === projectKey(fact.project))).slice(0, 9) : [], at: now };
  };
  switch (act.do) {
    case "ask": return { kind: "ask", name: act.name, then: act.then, epoch: p.epoch, at: now };
    case "close": return undefined;
    case "follow": {
      if (act.what === "cancel") { cancel(desk, act.id, now); return undefined; }
      if (act.what === "move") { move(desk, act.id, act.when, now); return undefined; }
      const f = followList(desk, now).list.find((x) => x.id === act.id && x.state !== "done");
      if (!f) throw Error("Changed");
      return { kind: "times", id: f.id, name: f.name, options: otherTimes(f, now), at: now };
    }
    case "pick": return { kind: "pick", scope: act.scope, ...(act.trust ? { trust: true } : {}), ...(act.tag ? { tag: true } : {}), ...(await page(desk, act.scope, undefined, act.trust, act.tag)), at: now };
    case "more": {
      if (panel?.kind === "know") return list({ by: panel.by, from: panel.from + LINES });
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
      if (act.what === "list") return list(act.by === undefined || act.by === place.by ? place : { by: act.by, from: 0 });
      if (act.what === "stop") { stop(desk); return undefined; }
      if (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined) throw Error("Expired");
      if (act.what === "start") start(desk); else forget(desk);
      return undefined;
    case "edit": return edit(act.id);
    case "part": return edit(amend(desk, act.id, { [act.part]: act.value }, now).id);
    case "merge": return { kind: "merge", ...place, project: act.project, others: projectNames(desk).filter((p) => p !== act.project).slice(0, 12), at: now };
    case "same": {
      // A question of the AI is on the screen already; what the user picks from the list is asked once more.
      if (act.yes && !projects(desk).asks.some((x) => x.keep === act.keep && x.drop === act.drop) && (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined)) throw Error("Expired");
      sameProject(desk, act.keep, act.drop, act.yes);
      return panel === undefined ? undefined : list({ by: "project", from: 0 });
    }
    case "tags": return { kind: "tags", from: 0, at: now };
    case "person": return { kind: "person", who: act.who, name: act.name, at: now };
    case "tag": setTag(desk, act.who, act.name, act.tag, true, now); return { kind: "person", who: act.who, name: act.name, at: now };
    case "rule": setRule(desk, act.tag, act.rule); return { kind: "tags", from: panel?.kind === "tags" ? panel.from : 0, at: now };
    case "review": setReview(desk, act.chat, act.on); return undefined;
    case "fact":
      if (!judge(desk, act.id, act.ok, now)) throw Error("Changed");
      return panel?.kind === "duty" && act.ok ? edit(act.id) : panel?.kind === "know" || panel?.kind === "duty" ? list() : panel;
    case "later": if (!postpone(desk, act.id, act.to === "hour" ? soon(now) : morning(now))) throw Error("Already answered"); return undefined;
    case "recall": recall(desk, act.owner); return undefined;
    case "end": end(desk, act.id, now); return undefined;
    case "free":
      if (act.on && (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined)) throw Error("Expired");
      letGo(desk, act.on, now);
      return undefined;
    case "delegate":
      if (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined) throw Error("Expired");
      setDelegates(desk, act.key, act.at, now);
      return undefined;
    case "nodelegate": dropWish(desk, act.key); return undefined;
    case "undelegate": endDelegates(desk, act.key, act.id); return undefined;
    case "grave":
      if (act.on && (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined)) throw Error("Expired");
      setGrave(desk, act.key, act.at, act.on);
      return undefined;
    case "answer":
      // A yes needs the whole request on the screen first.
      if (act.yes && (panel?.kind !== "ask" || panel.then !== act || fresh(panel, now) === undefined)) throw Error("Expired");
      if (!decide(desk, act.id, act.yes ? "yes" : "no", "tab", undefined, now, act.always)) throw Error("Already answered");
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
