// `shikigami lark oncall app`: the desktop app's side of on-call (docs/oncall.md, "The Mac app"). The app starts it as
// a child and talks over the pipe, one JSON per line. What a switch does, and what has to be confirmed first, is
// decided by perform(), as on the on-call tab. The app only gets a question and hands its ID back.
import { randomUUID } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { version } from "../../../package.json";
import { running, Sessions, systemDeps, Trouble, typed } from "../../sessions/index.ts";
import { ocsHome } from "../../store.ts";
import { meets, OUR_APP } from "../../signed-parent.ts";
import { selfCommand } from "../../idle.ts";
import { pollerPath, readState, removeWatch } from "../../wake.ts";
import { chatPlatform } from "../index.ts";
import { home, receiverRunning, type Desk } from "./oncall.ts";
import { localeOf } from "../../i18n.ts";
import { marks, toChat, waitsFor, type Ask } from "./oncall-ask.ts";
import { delegateWords, settingOf, settings, wishes, type Scope } from "./oncall-delegate.ts";
import { Phones, sessionAsks } from "./oncall-phone.ts";
import { clockText, words as followWords } from "./followup.ts";
import { who } from "../../live.ts";
import { roster } from "./oncall-absent.ts";
import { serviceLabel, touchBar } from "./oncall-bar.ts";
import { pausedChats, perform, type Act, type Panel, type Paused } from "./oncall-controls.ts";
import { exec, jump, type Exec } from "./oncall-jump.ts";
import type { Target } from "./oncall-policy.ts";
import { copy, type Locale } from "./oncall-view.ts";
import { sessionFor } from "./oncall-session.ts";
import { reopenable, transcript } from "./reopen.ts";
import { binding } from "./routing.ts";
import { readTabs, rexBlockOf, type Tabs } from "./tabs.ts";
import { EVERYBODY } from "./trust.ts";
import { RULES, type Rule } from "./know.ts";

export const PROTOCOL = 1;
const PUSH_MS = 3_000, RUN_MS = 10_000, ROSTER_MS = 30_000, NAMES_MS = 60_000, FOUND_MS = 60_000, LINE_MAX = 64 * 1024;
/** Pages of recent chats looked through for a name. */
const PAGES = 4, SHOWN = 40;
/** As long as perform() gives a question. */
const ASK_MS = 120_000;
/** Rows a page of sessions has at most; a search finds the rest. */
const LISTED = 1_000;

/** Why nothing happened. The app has its own words for each. */
type Code = "expired" | "gone" | "readonly" | "blocked" | "protocol" | "unknown" | "failed" | "moved" | "unsure";
class Refused extends Error { constructor(public code: Code, message: string = code) { super(message); } }

/** Opens something on this Mac and changes nothing about on-call. */
const LOOKING = ["chat", "session", "open", "pin", "unpin"] as const;
const ACTING = ["pause", "resume", "all", "unall", "trial", "live", "cover", "hold", "off", "leave", "review", "direct", "reopen", "agree", "refuse", "later",
  "trust", "distrust", "trustall", "distrustall", "free", "unfree", "delegate", "nodelegate", "undelegate", "grave", "ungrave", "tag", "rule", "right", "wrong", "learn", "stoplearn", "forget", "retry", "close", "unwatch", "mailstart"] as const;
type Verb = (typeof LOOKING)[number] | (typeof ACTING)[number];
/** What the app asks for. It names things by ID only: everything else is looked up here. */
type Wish = { do: Verb; id: string; app: Desk["app"]; tag: string; rule: string; person: string };
type Part = { desk: Desk; act: Act };
/** The one question that is on the screen. */
type Open = { id: string; plans: string; parts: { desk: Desk; act: Act; panel: Panel }[]; work?: { at: number; do: () => Promise<void> } };
type Asked = { question: string; name: string; detail?: string; why?: string };
type Live = { id: string; name: string; busy: boolean; keys: string[]; pid?: number };

export interface Deps {
  now: () => number;
  /** May the program that started this change something? Asked again before every change. */
  mayAct: () => Promise<boolean>;
  run: Exec;
  /** Lets the running service know, and the status bar. */
  running: () => boolean;
  touched: () => void;
  tabs: () => Tabs;
  hasRex: () => boolean;
  /** Every session on this Mac; made when first asked for. */
  sessions: () => Sessions;
}

const text = (x: unknown, max = 200): string => (typeof x === "string" && x.length <= max ? x : "");
const iso = (at: unknown): string | undefined => (typeof at === "number" && at > 0 ? new Date(at).toISOString() : undefined);

export class AppSession {
  private question?: Open;
  /** The app's language. On-call keeps its own for the tab and for Lark. */
  private locale?: Locale;
  private turn: Promise<unknown> = Promise.resolve();
  private live: Live[] = [];
  private names = new Map<string, string>();
  private found = new Map<string, { at: number; items: Target[]; token?: string }>();
  private finding = new Map<string, Promise<void>>();
  private files = new Map<string, string | null>();
  /** Every wish that may have changed something ends here. */
  changed: () => void = () => {};
  /** Set for the app's own window, which can pair phones. */
  phones?: Phones;

  constructor(private desk: Desk, private deps: Deps) {}

  /** The desks of chat apps that are set up. */
  private get desks(): Desk[] { return [this.desk, ...this.desk.others].filter((d) => d.plan()); }
  private plans(): string { return this.desks.map((d) => d.app + " " + d.plan().epoch).join("\n"); }
  private on(app: Desk["app"]): Desk {
    const d = this.desks.find((x) => x.app === app);
    if (!d) throw new Refused("gone", app + " is not set up");
    return d;
  }

  /** Answers one line. Never throws. */
  async handle(line: string): Promise<object> {
    let id: unknown = null;
    try {
      if (line.length > LINE_MAX) throw new Refused("unknown", "Too long");
      const m = JSON.parse(line) as Record<string, unknown>;
      if (typeof m !== "object" || m === null) throw new Refused("unknown");
      id = typeof m.id === "number" || typeof m.id === "string" ? m.id : null;
      switch (m.do) {
        case "hello": return { id, ok: await this.hello(m.protocol, m.locale) };
        case "find": return { id, ok: { items: await this.find(m.app === "wechat" ? "wechat" : "lark", m.scope === "group" ? "group" : "person", text(m.query)) } };
        case "act": {
          const got = await this.act(m.act);
          return got === undefined ? { id, ok: {} } : "question" in got ? { id, ask: got } : { id, ok: got };
        }
        case "sessions": return { id, ok: await this.past(text(m.query), m.all === true) };
        case "phones":
          if (!this.phones) throw new Refused("unknown");
          await this.allowed();
          await this.phones.told(m.now);
          return { id, ok: {} };
        case "confirm": await this.confirm(m.question); return { id, ok: {} };
        default: throw new Refused("unknown");
      }
    } catch (error) {
      const known = error instanceof Refused ? error.code : error instanceof Trouble ? (error.code === "args" ? "failed" : error.code) : error instanceof SyntaxError ? "unknown" : "failed";
      return { id, error: known, message: error instanceof Error ? error.message.slice(0, 200) : "" };
    }
  }

  /** Said again when the app changes its language. */
  async hello(protocol: unknown, locale?: unknown) {
    if (protocol !== PROTOCOL) throw new Refused("protocol", "This is protocol " + PROTOCOL);
    if (typeof locale === "string" && Object.hasOwn(copy, locale)) this.locale = locale as Locale;
    const may = await this.deps.mayAct();
    return { protocol: PROTOCOL, version, can: [...LOOKING, ...(may ? ACTING : [])] };
  }

  /** One at a time: two clicks must not both act on the plan as it was before. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work, work);
    this.turn = next.catch(() => {});
    return next;
  }

  private act(raw: unknown): Promise<Asked | { app: string; tty: string } | undefined> {
    const a = (raw ?? {}) as Record<string, unknown>;
    const verb = [...LOOKING, ...ACTING].find((v) => v === a.do);
    if (verb === undefined) return Promise.reject(new Refused("unknown"));
    const wish: Wish = { do: verb, id: text(a.id), app: a.app === "wechat" ? "wechat" : "lark", tag: text(a.tag, 16).trim(), rule: text(a.rule), person: text(a.person) };
    // Opening something takes long and does not wait for the switches.
    if (verb === "chat" || verb === "session") return this.open(wish);
    if (verb === "open") return this.resume(wish.id);
    if (verb === "pin" || verb === "unpin") { this.deps.sessions().history.pin(this.deps.sessions().one(wish.id).id, verb === "pin"); return Promise.resolve(undefined); }
    return this.inTurn(async () => {
      await this.allowed();
      if (verb === "reopen") return this.open(wish);
      if (verb === "retry") return this.retry();
      if (verb === "close") return this.close(wish.id);
      if (verb === "unwatch") return this.unwatch(wish.id);
      if (verb === "mailstart") {
        if ((await this.deps.run(...(selfCommand() as [string, ...string[]]), "mail", "start")) === null) throw new Refused("failed");
        this.changed();
        return undefined;
      }
      const { parts, name, detail } = this.parts(wish);
      return this.carryOut(parts, name, detail);
    });
  }
  private async allowed(): Promise<void> { if (!(await this.deps.mayAct())) throw new Refused("readonly"); }

  /** Acts, unless perform() wants the user's yes first: then nothing has changed and the question comes back. */
  private async carryOut(parts: Part[], name = "", detail?: string): Promise<Asked | undefined> {
    this.desk.activeService = this.deps.running(); // it routes group messages by what is published
    let failed: unknown;
    try {
      for (const [i, { desk, act }] of parts.entries()) {
        try { await perform(desk, act, undefined, this.deps.now()); }
        catch (error) {
          if ((error as Error).message !== "Expired") { failed ??= error; continue; } // the other chat app still gets it
          if (i > 0) throw error;
          return { question: await this.ask(parts, name), name, ...(detail === undefined ? {} : { detail }) };
        }
      }
    } finally { this.done(); }
    if (failed) throw failed;
    return undefined;
  }
  private async ask(parts: Part[], name: string): Promise<string> {
    const open: Open = { id: randomUUID(), plans: this.plans(), parts: [] };
    for (const { desk, act } of parts) open.parts.push({ desk, act, panel: (await perform(desk, { do: "ask", name, then: act }, undefined, this.deps.now()))! });
    this.question = open; // the one before it is off the screen
    return open.id;
  }
  /** Takes nothing but the ID, so the yes to one thing is never the yes to another. An ID is used up by trying. */
  private confirm(id: unknown): Promise<void> {
    const q = this.question;
    if (q === undefined || typeof id !== "string" || q.id !== id) return Promise.reject(new Refused("expired"));
    this.question = undefined;
    if (q.work) return this.deps.now() - q.work.at > ASK_MS ? Promise.reject(new Refused("expired")) : q.work.do();
    return this.inTurn(async () => {
      await this.allowed();
      if (this.plans() !== q.plans) throw new Refused("expired", "Something else changed");
      this.desk.activeService = this.deps.running();
      let failed: unknown;
      try {
        for (const { desk, act, panel } of q.parts) try { await perform(desk, act, panel, this.deps.now()); } catch (error) { failed ??= error; }
      } finally { this.done(); }
      if (failed) throw (failed as Error).message === "Expired" ? new Refused("expired") : failed;
    });
  }
  /** A question about a session: nothing of on-call changes with it. */
  private wonder(name: string, why: string, work: () => Promise<void>, detail?: string): Asked {
    this.question = { id: randomUUID(), plans: "", parts: [], work: { at: this.deps.now(), do: work } };
    return { question: this.question.id, name, why, ...(detail ? { detail } : {}) };
  }
  private async resume(id: string): Promise<Asked | { app: string; tty: string } | undefined> {
    const s = this.deps.sessions();
    try {
      const got = await s.open(id);
      return got.how === "elsewhere" ? { app: got.app, tty: got.tty } : undefined;
    } catch (error) {
      if (!(error instanceof Trouble) || error.code !== "args") throw error;
      return this.wonder(s.one(id).title, "args", async () => { await s.open(id, true); });
    }
  }
  /** Ends a session. One that works, or that a chat depends on, only after a yes. */
  private async close(id: string): Promise<Asked | undefined> {
    const s = this.deps.sessions(), { name, why, chat } = s.closing(id);
    const work = async () => { await this.allowed(); await s.close(id); this.changed(); };
    if (why === undefined) { await work(); return undefined; }
    return this.wonder(name, why, work, chat && this.chatName(chat));
  }
  /** Mails that sessions wait for. The mails themselves are never read here. */
  private mail() {
    const now = this.deps.now(), watches = readState(process.env, chatPlatform("mail")).watches.filter((w) => w.expires > now), tabs = this.deps.tabs();
    let poller: { pid?: unknown; lastError?: unknown } | null = null;
    try { poller = JSON.parse(readFileSync(pollerPath(process.env, "mail"), "utf8")); process.kill(Number(poller!.pid), 0); } catch { poller = null; }
    return {
      trouble: watches.length === 0 ? "" : poller === null ? "stopped" : poller.lastError ? "unread" : "",
      items: watches.sort((a, b) => (b.answered ?? b.created) - (a.answered ?? a.created)).map((w) => ({
        id: w.id, new: w.match !== undefined, subject: w.match ? w.match.subject ?? "" : w.about?.subject ?? "", who: w.match ? w.match.from ?? "" : w.about?.who ?? "",
        owner: w.owner, from: this.sessionName(w.owner), canOpen: this.deps.hasRex() && (tabs[w.owner]?.block !== undefined || this.live.some((l) => l.keys.includes(w.owner.toLowerCase()))),
        until: iso(w.expires), last: iso(w.answered), answers: w.replies.length, once: w.once === true,
      })),
    };
  }
  /** The session is not told: it only is not woken any more. */
  private unwatch(id: string): Asked {
    const mail = chatPlatform("mail"), w = readState(process.env, mail).watches.find((x) => x.id === id);
    if (!w) throw new Refused("gone");
    return this.wonder(this.sessionName(w.owner), "", async () => {
      await this.allowed();
      if (!removeWatch(id, process.env, mail)) throw new Refused("gone");
      this.changed();
    }, w.about?.subject || [w.match?.from, w.match?.subject].filter(Boolean).join(", "));
  }
  /** A request with what else the user should know before they agree, such as that the session's own check stopped it. */
  private request(a: Ask, text: string): string { const l = this.locale ?? localeOf(this.desk.get("locale")); return [this.follow(a, text, l), ...marks(a, l)].join("\n\n"); }
  /** On-call wrote what is around a follow-up's text in its own language. The text itself is shown as it goes out. */
  private follow(a: Ask, text: string, l: Locale): string {
    if (!a.follow) return text;
    const f = this.desks.flatMap((d) => d.status().followups.list.filter((x) => d.app + ":" + x.id === a.follow))[0], w = followWords[l];
    if (!f) return text;
    for (const [was, o] of Object.entries(followWords) as [Locale, typeof w][]) {
      if (text === o.late(f.name, clockText(f.due, was), f.wish)) return w.late(f.name, clockText(f.due, l), f.wish);
      const top = o.show(f.name) + "\n\n", why = "\n\n" + o.because;
      if (!text.startsWith(top)) continue;
      const body = text.slice(top.length), at = body.lastIndexOf(why);
      return w.show(f.name) + "\n\n" + (at < 0 ? body : body.slice(0, at) + "\n\n" + w.because + body.slice(at + why.length));
    }
    return text;
  }
  /** A message that waits for a yes, without the line before it. */
  private message(a: Ask): string { return a.text.replace(/^[^\n]*\n\n/, ""); }
  private chatName(chat: string): string { const d = this.desks.find((x) => this.member(x, chat) || this.target(x, chat)); return this.names.get(chat) || (d ? this.nameOf(d, chat) : chat); }
  /** The sessions there are, for the app's page of them. */
  private async past(query: string, all: boolean) {
    const s = this.deps.sessions();
    s.refresh();
    const { items, hidden, reading } = await s.list(query, all);
    return { hidden, reading, more: Math.max(0, items.length - LISTED), items: items.slice(0, LISTED).map((p) => ({ id: p.id, name: p.title, agent: p.agent, dir: p.dir, project: p.project, state: p.state, app: p.app, chat: p.chat && this.chatName(p.chat), last: iso(p.last),
      pinned: p.pinned, missing: p.missing, command: typed(p) })) };
  }

  private done(): void { this.deps.touched(); this.changed(); }

  /** A chat by its ID: covered, paused, turned off, seen lately, or shown by find(). */
  private target(d: Desk, chat: string): Target | undefined {
    const p = d.plan();
    return p.exceptions?.[chat] ?? p.targets[chat] ?? d.rooms().find((r) => r.target.chat === chat)?.target
      ?? d.get<Paused | null>("paused")?.targets[chat] ?? [...this.found].flatMap(([k, f]) => (k.startsWith(d.app + " ") ? f.items : [])).find((t) => t.chat === chat);
  }
  private member(d: Desk, chat: string) { return d.status().coverage.separate.find((x) => x.party && x.chat === chat); }
  private nameOf(d: Desk, chat: string): string { return this.target(d, chat)?.name || this.member(d, chat)?.name || this.names.get(chat) || chat; }

  /** What a wish means for the desks. */
  private parts(w: Wish): { parts: Part[]; name?: string; detail?: string } {
    const all = this.desks;
    if (all.length === 0) throw new Refused("gone", "On-call is not set up");
    const lark = this.desk;
    const each = (act: Act, which: (d: Desk) => boolean) => ({ parts: all.filter(which).map((desk) => ({ desk, act: { ...act } as Act })) });
    const paused = (d: Desk) => !!d.get<Paused | null>("paused");
    switch (w.do) {
      // Pausing twice would forget what the first pause stopped.
      case "pause": return each({ do: "pause" }, (d) => !paused(d) && (d === lark || d.status().coverage.mode !== "standby"));
      case "resume": return each({ do: "resume" }, paused);
      case "trial": return each({ do: "trial" }, (d) => !d.trial());
      case "live": return each({ do: "live" }, (d) => d.trial());
      case "all": case "unall": return { parts: [{ desk: this.on(w.app), act: { do: w.do } }] };
      case "trustall": return { parts: [{ desk: lark, act: { do: "trust", id: EVERYBODY, name: "" } }] };
      case "distrustall": return { parts: [{ desk: lark, act: { do: "distrust", id: EVERYBODY, name: "" } }] };
      case "free": case "unfree": return { parts: [{ desk: lark, act: { do: "free", on: w.do === "free" } }] };
      case "delegate": case "nodelegate": {
        const x = wishes(lark, this.deps.now()).find((x) => x.key === w.id), l = this.locale ?? localeOf(lark.get("locale"));
        if (!x) throw new Refused("gone");
        return w.do === "nodelegate" ? { parts: [{ desk: lark, act: { do: "nodelegate", key: x.key } }] }
          : { parts: [{ desk: lark, act: { do: "delegate", key: x.key, at: x.at } }], name: x.people.map((p) => p.name).join(", "), detail: delegateWords[l].confirm(x.scope, x.people) };
      }
      case "undelegate": case "grave": case "ungrave": {
        const x = settingOf(lark, w.id), l = this.locale ?? localeOf(lark.get("locale")), who = x?.people.find((p) => p.id === w.person);
        if (!x || (w.person !== "" && !who)) throw new Refused("gone");
        const name = who?.name ?? x.people.map((p) => p.name).join(", ");
        if (w.do === "undelegate") return { parts: [{ desk: lark, act: { do: "undelegate", key: x.key, ...(who ? { id: who.id } : {}) } }], name };
        return { parts: [{ desk: lark, act: { do: "grave", key: x.key, at: x.at, on: w.do === "grave" } }], name, ...(w.do === "grave" ? { detail: delegateWords[l].confirmGrave(x.scope, x.people) } : {}) };
      }
      case "learn": case "stoplearn": case "forget":
        return { parts: [{ desk: lark, act: { do: "know", what: w.do === "learn" ? "start" : w.do === "forget" ? "forget" : "stop" } }] };
      case "agree": case "refuse": {
        const a = sessionAsks(lark).find((x) => x.id === w.id);
        if (!a) throw new Refused("gone", "Already answered");
        return { parts: [{ desk: lark, act: { do: "answer", id: a.id, yes: w.do === "agree" } }], name: this.sessionName(a.owner), detail: this.request(a, a.message_for ? toChat(this.nameOf(lark, a.message_for.chat), this.locale ?? localeOf(lark.get("locale"))) + "\n\n" + this.message(a) : a.text) };
      }
      case "later": {
        if (!sessionAsks(lark).some((x) => x.id === w.id)) throw new Refused("gone", "Already answered");
        return { parts: [{ desk: lark, act: { do: "later", id: w.id, to: "morning" } }] };
      }
      case "right": case "wrong": return { parts: [{ desk: lark, act: { do: "fact", id: w.id, ok: w.do === "right" } }] };
      case "rule":
        if (w.tag === "" || !["off", "asks", "all"].includes(w.rule)) throw new Refused("unknown");
        return { parts: [{ desk: lark, act: { do: "rule", tag: w.tag, rule: w.rule as Rule } }] };
      case "tag": {
        const who = this.contacts().find((c) => c.app === "lark" && c.id === w.id);
        if (!who || w.tag === "") throw new Refused("gone");
        return { parts: [{ desk: lark, act: { do: "tag", who: who.id, name: who.name, tag: w.tag } }] };
      }
    }
    const desk = this.on(w.app), chat = w.id, target = this.target(desk, chat), member = this.member(desk, chat);
    if (w.do === "trust" || w.do === "distrust") {
      const known = target || member, person = known ? undefined : this.contacts().find((c) => c.app === w.app && c.id === w.id);
      if (!known && !person) throw new Refused("gone");
      const name = person?.name ?? this.nameOf(desk, chat), id = person?.id ?? desk.trustOf(chat).id, act: Act = { do: w.do, id, name };
      // Trusted both as a chat and as the person in it: taking it back takes both.
      const also = w.do === "distrust" && id !== chat && Object.hasOwn(desk.trusted(), chat) ? [{ desk, act: { ...act, id: chat } }] : [];
      return { parts: [{ desk, act }, ...also], name };
    }
    if (!target && !member) throw new Refused("gone");
    const name = this.nameOf(desk, chat);
    const one = (act: Act) => ({ parts: [{ desk, act }], name });
    if (member) {
      switch (w.do) {
        case "cover": return one({ do: "unmute", chat, name });
        case "hold": return one({ do: "mute", chat, name });
        case "leave": return one({ do: "leave", chat, name, owner: member.owner ?? "", direct: member.scope === "person" });
        case "review": case "direct": return one({ do: "review", chat, on: w.do === "review" });
      }
    } else if (target) {
      switch (w.do) {
        case "cover": return one({ do: "start", target });
        case "hold": case "off": return one({ do: w.do, target });
      }
    }
    throw new Refused("gone");
  }

  /** Shows a chat or a session. A new or closed session is only opened for a program that may act. */
  private async open(w: Wish): Promise<undefined> {
    const owner = (o: string) => this.live.find((s) => s.keys.includes(o.toLowerCase()) || s.id === o);
    const tabs = this.deps.tabs(), again = (o: string, n: string) => this.desk.reopen.open(o, n);
    const show = async (to: Parameters<typeof jump>[0], make: Parameters<typeof jump>[1] = async () => null) => {
      const got = await jump(to, make, this.deps.run, again);
      if (got !== "ok") throw new Refused(got === "blocked" ? "blocked" : "gone");
      return undefined;
    };
    if (w.do === "chat") {
      if (w.app === "wechat") { if ((await this.deps.run("open", "-a", "WeChat")) === null) throw new Refused("gone"); return undefined; }
      return show({ kind: "chat", chat: w.id });
    }
    if (!this.deps.hasRex()) throw new Refused("gone", "Rex is not installed");
    const d = this.desks.find((x) => x.app === w.app), member = d && this.member(d, w.id), ask = sessionAsks(this.desk).find((a) => a.id === w.id);
    const address = member?.owner ?? ask?.owner ?? w.id, tab = tabs[address];
    if (d && !member && this.target(d, w.id)) {
      await this.allowed();
      return show({ kind: "session", chat: w.id, name: this.nameOf(d, w.id) }, (chat, name) => sessionFor(d, chat, name, this.deps.run));
    }
    if (tab?.gone && reopenable(tab)) {
      await this.allowed();
      return show({ kind: "reopen", owner: address, name: tab.name ?? address });
    }
    const pid = owner(address)?.pid, block = (pid === undefined ? null : rexBlockOf(pid)) ?? tab?.block;
    if (!block) throw new Refused("gone");
    return show({ kind: "pane", block });
  }

  /** The button beside a fault: start the service again, or sign in to Lark in a new tab. */
  private async retry(): Promise<undefined> {
    const fault = this.fault();
    const got = fault === "stopped" ? await this.deps.run("/bin/launchctl", "kickstart", "gui/" + process.getuid!() + "/" + serviceLabel)
      : fault === "lark" && this.deps.hasRex() ? await this.deps.run("rex", "run", "--focus=true", "--interactive", "--", "lark-cli", "auth", "login", "--recommend", "--scope", "im:message.send_as_user") : null;
    if (got === null && fault !== "") throw new Refused("failed");
    return undefined;
  }

  /** Recent chats by name, for covering one. */
  async find(app: Desk["app"], scope: Target["scope"], query: string) {
    const d = this.desks.find((x) => x.app === app);
    if (!d) return [];
    const key = app + " " + scope, now = this.deps.now(), wanted = query.trim().toLowerCase(), old = this.found.get(key);
    if (old === undefined || now - old.at > FOUND_MS) {
      // WeChat takes seconds, and the next letter is typed before that.
      const work = this.finding.get(key) ?? d.candidates(scope).then((got) => { this.found.set(key, { at: now, ...got }); }).finally(() => this.finding.delete(key));
      this.finding.set(key, work);
      await work;
    }
    let f = this.found.get(key);
    const p = d.plan(), wake = d.wake(), all = p.allSince > 0 && (app === "lark" || scope === "person");
    const hits = () => (f?.items ?? []).filter((t) => t.name.toLowerCase().includes(wanted) && binding(wake, t.chat) === undefined && p.targets[t.chat] === undefined && !p.excluded.includes(t.chat));
    for (let i = 1; i < PAGES && wanted !== "" && hits().length === 0 && f?.token !== undefined; i++) {
      const more = await d.candidates(scope, f.token);
      f = { at: f.at, items: [...f.items, ...more.items], token: more.token };
      this.found.set(key, f);
    }
    return hits().slice(0, SHOWN).map((t) => ({ id: t.chat, name: t.name, app, scope, state: all ? "covered" : "off", trusted: d.trustOf(t.chat).on }));
  }

  // ---- what the app shows ----

  private sessionName(owner: string): string {
    return this.live.find((s) => s.keys.includes(owner.toLowerCase()))?.name ?? this.deps.tabs()[owner]?.name ?? owner;
  }
  private fault(): string {
    const p = this.desk.plan();
    if (!p) return "setup";
    const beat = this.desk.get<number>("heartbeat") ?? 0;
    return this.deps.now() - beat > 60_000 ? "stopped" : this.desk.status().online ? "" : "lark";
  }

  private chats(d: Desk, tabs: Tabs) {
    const s = d.status(), v = s.coverage, p = d.plan(), rooms = new Map(d.rooms().map((r) => [r.target.chat, r])), held = new Set(pausedChats(d));
    const paused = d.get<Paused | null>("paused"), stopped = new Set(paused?.groups.map((g) => g.chat));
    const out = new Map<string, object>();
    const put = (chat: string, name: string, scope: string, state: string, more: object = {}) => {
      if (out.has(chat)) return;
      const r = rooms.get(chat), why = state === "stuck" ? { reason: r?.why ?? (r?.status === "unread" ? "unread" : "run") } : {};
      out.set(chat, { id: chat, name: this.names.get(chat) || name || chat, app: d.app, scope: scope === "person" ? "person" : "group", state, ...why, trusted: d.trustOf(chat).on, last: iso(r?.at), session: this.chatSession(d, chat), ...more });
    };
    for (const x of v.separate) {
      if (!x.party) continue;
      const owner = x.owner ?? "", tab = tabs[owner], live = this.live.find((l) => l.keys.includes(owner.toLowerCase()));
      const closed = tab?.gone === true && live === undefined;
      const state = x.priority === "manual" && !stopped.has(x.chat) ? (p.excluded.includes(x.chat) ? "held" : "yours") : closed ? "stuck" : "covered";
      put(x.chat, x.name, x.scope, state, { followed: true, review: s.review.includes(x.chat), session: live ? (live.busy ? "working" : "idle") : reopenable(tab) ? "closed" : "", ...(state === "stuck" ? { reason: "offline" } : {}) });
    }
    for (const x of [...v.people, ...v.groups]) put(x.chat, x.name, x.scope, rooms.get(x.chat)?.status === "unread" ? "stuck" : "covered");
    for (const x of v.review) put(x.chat, x.name, x.scope, "stuck");
    // "Pause everything" remembers them; they go on together.
    for (const t of Object.values(paused?.targets ?? {})) if (!p.excluded.includes(t.chat)) put(t.chat, t.name, t.scope, "covered");
    for (const x of v.manual) put(x.chat, x.name, x.scope, rooms.get(x.chat)?.status === "handoff" ? "yours" : held.has(x.chat) ? "held" : "off");
    return [...out.values()];
  }
  /** The session the service opened for a covered chat. */
  private chatSession(d: Desk, chat: string): string {
    const s = d.get<{ id?: string } | null>("session:" + chat);
    if (!s?.id) return "";
    const live = this.live.find((l) => l.id === "claude-" + s.id!.slice(0, 8));
    return live ? (live.busy ? "working" : "idle") : this.file(s.id) ? "closed" : "";
  }
  private file(id: string): string | null {
    if (!this.files.has(id)) this.files.set(id, transcript(id));
    return this.files.get(id)!;
  }

  private contacts() {
    type Contact = { id: string; name: string; app: Desk["app"]; tags: { id: string; text: string; sure: boolean }[]; trusted: boolean };
    const out = new Map<string, Contact>();
    for (const d of this.desks) {
      const t = d.trust();
      const put = (id: string, name: string, more: Partial<Contact> = {}) => {
        const old = out.get(id) ?? { id, name, app: d.app, tags: [], trusted: Object.hasOwn(t.people, id) || (t.all !== undefined && !Object.hasOwn(t.except ?? {}, id)) };
        out.set(id, { ...old, ...more });
      };
      const p = d.plan();
      for (const x of [...Object.values(p.targets), ...Object.values(p.exceptions ?? {}), ...Object.values(d.get<Paused | null>("paused")?.targets ?? {}), ...d.rooms().map((r) => r.target)])
        if (x.scope === "person" && x.peer) put(x.peer, x.name, { trusted: d.trustOf(x.chat).on });
      if (d === this.desk) for (const x of d.status().know?.tags.people ?? []) put(x.who, x.name, { tags: x.tags });
      for (const [id, x] of [...Object.entries(t.people), ...Object.entries(t.except ?? {})]) if (!this.target(d, id) && !this.member(d, id) && !out.has(id)) put(id, x.name);
    }
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  private scope(s: Scope) { return { scope: s.kind, name: s.kind === "group" ? s.title : s.kind === "project" ? [s.project, ...s.names].join(" / ") : "" }; }
  state() {
    const lark = this.desk, fault = this.fault();
    if (fault === "setup") return { version, fault };
    const s = lark.status(), tabs = this.deps.tabs(), wechat = this.desks.find((d) => d.app === "wechat"), h = s.health as { observedMinutes: number; healthyMinutes: number };
    const busy = this.desks.filter((d) => d.status().coverage.mode !== "standby"), k = s.know;
    const rules = k?.tags.rules.map((r) => ({ tag: r.tag, people: r.n, rule: r.rule })) ?? [], listed = new Set(rules.map((r) => r.tag.toLowerCase()));
    for (const [tag, rule] of Object.entries(lark.get<Record<string, Rule> | null>(RULES) ?? {})) if (!listed.has(tag)) rules.push({ tag, people: 0, rule });
    const checked = lark.get<number>("lastPoll") ?? 0;
    return {
      version, fault, started: iso(s.started), checked: iso(checked - (checked % 15_000)), // every poll would redraw the window
      healthy: h.observedMinutes > 0 ? Math.round((1000 * h.healthyMinutes) / h.observedMinutes) / 1000 : -1,
      // Another app that still answers is not a pause of everything.
      paused: !!lark.get<Paused | null>("paused") && !busy.some((d) => d !== lark),
      all: s.coverage.mode === "all" || lark.get<Paused | null>("paused")?.all === true,
      weChatReady: wechat !== undefined, weChatAll: wechat !== undefined && (wechat.plan().allSince > 0 || wechat.get<Paused | null>("paused")?.all === true),
      // While one app sends for real, this must not claim that nothing goes out.
      trial: busy.length > 0 ? busy.every((d) => d.trial()) : lark.trial(),
      asks: sessionAsks(lark).sort((a, b) => (a.later ?? 0) - (b.later ?? 0)).map((a) => ({ id: a.id, ...(a.left ? { left: true } : {}), ...(a.later ? { later: iso(a.later) } : a.follow || a.left || a.to ? {} : { canLater: true }), ...(a.to ? { waitsFor: waitsFor(a.to) } : {}), from: this.sessionName(a.owner), at: iso(a.at), canOpen: this.deps.hasRex() && (tabs[a.owner]?.block !== undefined || this.live.some((l) => l.keys.includes(a.owner.toLowerCase()))),
        ...(a.message_for ? { to: this.nameOf(lark, a.message_for.chat), text: this.request(a, this.message(a)) } : { text: this.request(a, a.text) }) })),
      chats: this.desks.flatMap((d) => this.chats(d, tabs)), contacts: this.contacts(), rules, rex: this.deps.hasRex(), mail: this.mail(),
      delegates: settings(lark).map((x) => ({ id: x.key, ...this.scope(x.scope), people: x.people, grave: x.grave === true })),
      suggested: wishes(lark, this.deps.now()).map((x) => ({ id: x.key, ...this.scope(x.scope), people: x.people, from: this.sessionName(x.by) })),
      free: { on: s.free !== null, done: s.free?.count ?? 0 }, trustAll: s.trustAll, trusts: this.desks.flatMap((d) => Object.entries(d.trusted()).map(([id, x]) => ({ id, name: x.name, app: d.app, group: this.member(d, id) !== undefined || this.target(d, id)?.scope === "group" }))),
      learning: { known: k?.noted ?? 0, on: k?.on ?? false, last: iso(k?.at), ...(k?.on && k.left > 0 ? { done: k.total - k.left + 1, total: k.total } : {}) },
    };
  }

  /** Looks at the sessions on this Mac. */
  async lookAtSessions(): Promise<void> {
    const data = await who(process.env, () => this.deps.run("ocs", "who", "--json"), { need: [] });
    if (data === null) return;
    try {
      const pids = new Map((data.entries as { id?: string; pid?: number }[]).map((e) => [e.id, e.pid]));
      this.live = roster(data)?.sessions.map((s) => ({ id: s.id, name: s.name, busy: s.busy, keys: s.keys, pid: pids.get(s.id) })) ?? this.live;
      this.files.clear();
    } catch { /* next look */ }
  }
  /** Names cost a request to Lark each. */
  async lookAtNames(): Promise<void> {
    if (!this.desk.plan()) return;
    for (const x of (await this.desk.details(this.desk.status())).coverage.separate) if (x.name) this.names.set(x.chat, x.name);
  }
}

/** Follows links, also where the end of the path does not exist yet. */
function real(path: string): string {
  const at = resolve(path);
  try { return realpathSync(at); } catch { return dirname(at) === at ? at : join(real(dirname(at)), basename(at)); }
}
/** A home made for trying things out: on-call's and the sessions' state are both somewhere else than the user's own.
 * The user's home comes from the system, as HOME can be set to anything. */
export function testHome(env: NodeJS.ProcessEnv = process.env, mine = userInfo().homedir): boolean {
  if (!env.SHIKIGAMI_HOME || !env.OCS_HOME) return false;
  const own = [mine, homedir()].flatMap((h) => [join(h, ".shikigami"), join(h, ".ocs")]).map(real);
  const used = [home(), join(home(), "desk.sqlite"), join(home(), "wechat", "desk.sqlite"), ocsHome(env), join(ocsHome(env), "lark", "state.json"), join(ocsHome(env), "wechat", "state.json")].map(real);
  return used.every((u) => own.every((o) => u !== o && !u.startsWith(o + "/")));
}

/** `shikigami lark oncall app` */
export async function app(make: () => Desk): Promise<void> {
  const parent = process.ppid, trying = testHome();
  // Started by our signed app, or working on a home made for tests. Anything else, also a build of the app signed
  // for this Mac only, may look and not touch.
  const mayAct = async () => trying || (process.ppid === parent && (await meets(parent, OUR_APP)));
  const say = (m: object) => process.stdout.write(JSON.stringify(m) + "\n");
  console.log = console.error; // only messages belong on the pipe
  const sys = systemDeps();
  let past: Sessions | undefined;
  const desk = make(), s = new AppSession(desk, {
    now: Date.now, mayAct, run: sys.run, running: () => receiverRunning(), touched: () => { if (!trying) touchBar(); }, tabs: () => readTabs(process.env),
    hasRex: () => sys.has("rex"), sessions: () => (past ??= new Sessions(sys)),
  });
  let before = "", greeted = false;
  const push = () => {
    if (!greeted) return;
    let state: object;
    try { state = s.state(); } catch (error) { console.error(error instanceof Error ? error.message : error); return; }
    const next = JSON.stringify(state);
    if (next === before) return;
    before = next;
    say({ event: "state", state });
  };
  s.changed = push;
  const lines = createInterface({ input: process.stdin });
  lines.on("line", (line) => {
    if (line.trim() === "") return;
    // A paired phone's own process never hears this: the app writes its greeting anew.
    if (!s.phones && line.includes('"phones":true')) s.phones = new Phones(desk, { now: Date.now, mayAct, say });
    void s.handle(line).then(async (answer) => {
      say(answer);
      if (!("ok" in answer) || !line.includes('"hello"')) return;
      if (greeted) return push();
      greeted = true;
      await Promise.race([Promise.all([s.lookAtSessions(), s.lookAtNames().catch(() => {})]), Bun.sleep(5_000)]);
      push();
    });
  });
  // The app is gone, or this program was replaced by an upgrade: the app starts the new one. Open questions end here.
  const self = () => { try { const f = statSync(process.execPath); return f.ino + " " + f.mtimeMs; } catch { return ""; } }, began = self();
  lines.on("close", () => process.exit(0));
  const every = (ms: number, work: () => unknown) => { void (async () => { while (true) { await Bun.sleep(ms); try { await work(); } catch { /* next time */ } } })(); };
  every(PUSH_MS, () => { if (process.ppid !== parent || self() !== began) process.exit(0); push(); });
  every(1_000, () => (greeted ? s.phones?.look() : undefined));
  every(ROSTER_MS, () => greeted && s.lookAtSessions());
  // Which sessions run changes by itself; only looked at once the app has shown them.
  let ran = "";
  every(RUN_MS, () => {
    if (past === undefined) return;
    const next = running(sys).map((r) => r.id + r.busy + r.waits + r.background).sort().join() + past.reading();
    if (next !== ran) { ran = next; say({ event: "sessions" }); }
  });
  every(NAMES_MS, () => greeted && s.lookAtNames());
  await new Promise(() => {});
}
