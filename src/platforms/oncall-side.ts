// What the on-call of every chat app beside Lark and WeChat shares: reading chats without asking too often, the trial that
// every new account starts with, and the rounds. An app adds how it reads, sends and listens (oncall-dingtalk.ts).
import { randomUUID } from "node:crypto";
import type { Word } from "../daily.ts";
import { APPS, localeOf, type ChatApp, type Locale } from "../i18n.ts";
import { ownTerminal } from "./lark/own-terminal.ts";
import { ANY, type TalkEars } from "../wake-cli.ts";
import { messageTime, readState, type Watch } from "../wake.ts";
import { lately } from "../lately.ts";
import { AppTrouble } from "./app-trouble.ts";
import { away } from "./lark/away.ts";
import { free, hereNow } from "./lark/free.ts";
import type { LarkMessage } from "./lark/chat.ts";
import { followup, pressing } from "./lark/followup.ts";
import { memory } from "./lark/memory.ts";
import type { DeskApi } from "./lark/oncall-api.ts";
import type { Book, Folk, Hit } from "./lark/oncall-menu.ts";
import type { Target } from "./lark/oncall-policy.ts";
import { shutOf } from "./shut.ts";
import { chatVoice, note, say, trial, trusted } from "./lark/oncall-session.ts";
import { Desk, receiverRunning } from "./lark/oncall.ts";
import { circleOf, keyOf } from "./lark/people.ts";
import { readSent, sentBy, sentTo } from "./lark/sent-log.ts";
import type { OwnChat } from "./own-chat.ts";
import { behindPrivately, friends, privately } from "./lark/friends.ts";
import { heardHere } from "./heard.ts";
import { absentBeside, dutiesBeside, restingBeside } from "./lark/know.ts";
import { sideStyle, sideStyleCommand } from "./side-style.ts";
import { sideDelegate } from "./side-deputy.ts";
import { study, STUDY_MS } from "./study.ts";
import type { Room } from "./lark/sweep.ts";
import { tidyTraces } from "./trace.ts";
import type { Heard } from "./waiting.ts";
import type { StyleSource } from "./lark/style.ts";
import type { ChatPlatform } from "./types.ts";
import { sayTrouble, stopWaiting, TROUBLE_MS, withoutClosed } from "./side-faults.ts";

/** Without events a chat is read this often, and right after a send until the message shows. */
const PLAIN_MS = 10_000;
const SENT_MS = 60_000;
/** All chats at once, without events. */
const LOOK_MS = 15_000;
/** After the app said that this is too often. Doubles up to the last. */
const LIMIT_MS = [60_000, 10 * 60_000] as const;
const LOGIN_MS = 2 * 60_000;
export const WHO_MS = 10 * 60_000;
const KEEP = 200;
/** For the daily report: so long, and so many at most. Made-up days and what is still open go back no further. */
const WENT_MS = 30 * 86_400_000, WENT = 5_000;

/** Starts to listen for this account. */
export type Listen = (owner: string, ring: () => void) => TalkEars;

export { AppTrouble };

interface Page { at: number; messages: LarkMessage[] }
export interface Sent { id: string; text: string }
/** Where and when something went out from here. No text. peer is empty in a group. */
interface Went { id: string; chat: string; peer: string; name: string; at: number; group?: true }

export abstract class TalkApi implements DeskApi {
  /** The account. Nothing is read or sent from another one. */
  owner = "";
  slow = false;
  /** Another account was seen: the next round starts over. */
  switched = false;
  ears?: Pick<TalkEars, "rest">;
  /** What went out from here, with the id the app gave it. Kept by the desk. */
  sent: () => Sent[] = () => [];
  /** Since when everybody is covered, 0 when not. Nothing older is answered. */
  began: () => number = () => 0;
  wrote: (m: Sent, chat: string, peer?: string) => void = () => {};
  heard: (rows: Heard[]) => void = () => {};
  /** Reads who wrote since then, for the list of those who wait: the same look at all chats that "cover all" takes. */
  async glance(from: number): Promise<void> { await this.sureOfSelf(); await this.wroteIn(from, this.now(), from); }
  /** The app's name in errors. */
  protected abstract title: string;
  constructor(protected now: () => number = Date.now) {}

  /** The account that is signed in. Quick: the whole service waits for it. */
  abstract identity(): string;
  /** The same, without holding up the rest where a program has to be asked. */
  async signedInAs(): Promise<string> { return this.identity(); }
  abstract resolve(scope: Target["scope"], name: string): Promise<Target>;
  abstract recent(scope: Target["scope"]): Promise<Target[]>;
  abstract search(scope: Target["scope"], query: string): Promise<Hit[]>;
  /** Where whois() looks. */
  book: Book = "contacts";
  /** People by name. An app with a directory also has those without a chat. */
  async whois(query: string): Promise<Folk[]> { return (await this.search("person", query)).flatMap((t) => (t.peer ? [{ peer: t.peer, name: t.name, chat: t.chat, ...(t.match ? { match: t.match } : {}) }] : [])); }
  /** The newest messages of a chat, newest first, with the user's own under the owner. */
  protected abstract load(chat: string, peer?: string): Promise<LarkMessage[]>;
  /** The same for what is learned about somebody. */
  theirs(chat: string, peer: string): Promise<LarkMessage[]> { return this.load(chat, peer); }
  /** A group since then, for who talks with the user there. */
  async inGroup(chat: string, from: number): Promise<LarkMessage[]> { return (await this.since(chat, from)).messages; }
  /** What was written in a chat in that time, for the daily report. What on-call read last stays as it is. */
  abstract during(chat: string, from: number, to: number, peer?: string): Promise<LarkMessage[]>;
  /** From then on, and whether that is all of it. */
  async since(chat: string, from: number, peer?: string): Promise<{ messages: LarkMessage[]; complete: boolean }> {
    if (peer === undefined) await this.sureOfSelf();
    const messages = await this.during(chat, from, this.now(), peer);
    // An app gives ten pages at most.
    return { messages, complete: messages.length < 10 * this.size };
  }
  /** How many of them at most. */
  protected abstract size: number;
  /** Direct chats in which the other one wrote in that time. */
  protected abstract wroteIn(from: number, until: number, since: number): Promise<Target[]>;
  /** Can groups be covered, each by itself? */
  protected groups = false;
  /** Fails where the user's own messages cannot be told from others yet. */
  protected async sureOfSelf(): Promise<void> {}
  /** peer is left out for a group. */
  protected abstract deliver(chat: string, peer: string | undefined, text: string, id: string, approved?: boolean): Promise<string | null>;
  /** The user's chat with themselves; null where the app has none. */
  abstract ownChat(): Promise<OwnChat | null>;
  /** Is it that one, as far as is known by now? */
  abstract itself(chat: string, peer: string): boolean;
  /** What an app remembers of the last account besides the pages. */
  protected forget(): void {}

  /** Another account: nothing known about the last one holds. */
  begin(owner: string): void {
    if (owner !== this.owner) { this.pages.clear(); this.known.clear(); this.hot.clear(); this.looked = 0; this.from = undefined; this.forget(); }
    this.owner = owner;
    this.switched = false;
  }

  private quiet = { until: 0, times: 0 };
  protected get resting(): boolean { return this.now() < this.quiet.until; }
  protected answered(): void { this.quiet.times = 0; }
  /** The app asked for fewer requests: nothing is asked for a while. */
  protected rest(): void { this.quiet.until = this.now() + Math.min(LIMIT_MS[0] * 2 ** this.quiet.times++, LIMIT_MS[1]); }

  private pages = new Map<string, Page>();
  /** Chats to read anew: until when. */
  private hot = new Map<string, number>();
  private fresh(chat: string, page: Page): boolean {
    if (this.now() < (this.hot.get(chat) ?? 0)) return false;
    return this.ears?.rest(chat, page.at) ?? this.now() - page.at < PLAIN_MS;
  }
  private async page(chat: string, peer: string | undefined, seen = false): Promise<Page> {
    const had = this.pages.get(chat);
    if (had && (seen || this.fresh(chat, had))) return had;
    const at = this.now(), owner = this.owner, messages = await this.load(chat, peer);
    if (owner !== this.owner) throw Error(this.title + " account changed");
    if (messages.some((m) => m.chat_id !== chat)) throw Error("Invalid chat response");
    const page = { at, messages };
    this.pages.delete(chat);
    this.pages.set(chat, page);
    if (this.pages.size > 100) this.pages.delete(this.pages.keys().next().value!);
    return page;
  }
  async read(t: Target, seen = false): Promise<{ messages: LarkMessage[]; has_more: boolean }> {
    const { messages } = await this.page(t.chat, t.peer, seen), from = Math.floor(t.since / 1000) * 1000;
    const since = messages.filter((m) => !(Number((m as { time?: number }).time) < from));
    return { messages: since, has_more: since.length >= this.size };
  }

  /** Chats in which the user wrote. */
  private known = new Map<string, true>();
  async talked(t: Target): Promise<boolean> {
    if (!this.known.has(t.chat) && (await this.page(t.chat, t.peer)).messages.some((m) => m.sender?.id === this.owner)) this.known.set(t.chat, true);
    return this.known.has(t.chat);
  }
  /** Is there more to look at than the last look had time for? */
  protected get unfinished(): boolean { return false; }
  private looked = 0;
  private from?: number;
  /** Under "cover all": direct chats with something new, where the user has written before. */
  async discover(since: number, until = this.now()): Promise<Target[]> {
    await this.sureOfSelf();
    // While events say that nothing came, nothing is asked. What was left out then is looked at the next time.
    this.from = Math.min(this.from ?? since, since);
    const behind = until < this.now() - LOOK_MS;
    if (!behind && ((this.unfinished ? undefined : this.ears?.rest(ANY, this.looked)) ?? this.now() - this.looked < LOOK_MS)) return [];
    const at = this.now(), out: Target[] = [];
    for (const t of await this.wroteIn(this.from, until, since)) if (await this.talked(t)) out.push(t);
    this.looked = at;
    this.from = undefined;
    return out;
  }

  /** Before a draft is written and before it is sent: still the same account? What is read next is read anew. */
  async membership(t: Target): Promise<void> {
    this.pages.delete(t.chat);
    if (this.identity() !== this.owner) { this.switched = true; throw Error(this.title + " account changed"); }
  }
  async send(t: Target, _m: LarkMessage, body: string, id: string, guard: () => Promise<void>, mark: () => void, approved = false): Promise<string | null> {
    if (t.scope === "person" ? !t.peer : !this.groups) throw Error("Unknown recipient");
    await guard();
    mark();
    return this.deliver(t.chat, t.scope === "person" ? t.peer : undefined, body, id, approved);
  }
  async say(chat: string, text: string, person?: string): Promise<void> {
    if (!person && !this.groups) throw Error("Unknown recipient");
    if (!this.owner || this.identity() !== this.owner) { this.switched = true; throw Error(this.title + " account changed"); }
    await this.deliver(chat, person, text, randomUUID());
  }
  /** Something went out: the chat is read anew until it shows. */
  protected went(chat: string): void { this.hot.set(chat, this.now() + SENT_MS); }
  async get(): Promise<never> { throw Error("Not available in " + this.title); }
  async self(): Promise<never> { throw Error("Not available in " + this.title); }
}

/** What differs between the apps, for the desk. */
export interface TalkTexts {
  /** Said once when somebody is covered and the app is signed out. */
  login(l: Locale): string;
  /** Said when a round failed for a reason that has no words of its own. */
  check: string;
  /** How the user may call the app in "cover all …". */
  named: RegExp;
}

export abstract class TalkDesk<A extends TalkApi = TalkApi> extends Desk {
  abstract override app: Exclude<ChatApp, "lark">;
  protected abstract words: TalkTexts;
  /** Whose ids tell which session waits for an answer. */
  protected abstract platform: ChatPlatform;
  main?: Desk;
  private ears?: TalkEars;
  private bell: () => void = () => {};
  constructor(public override api: A, dir: string,
    private listen?: Listen) {
    super(api, dir);
    api.began = () => (this.plan() as ReturnType<Desk["plan"]> | undefined)?.allSince ?? 0;
    api.sent = () => this.get<Sent[] | null>("sent") ?? [];
    api.wrote = (m, chat, to) => {
      const peer = to ?? "";
      this.set("sent", [...api.sent().filter((x) => x.id !== m.id), m].slice(-KEEP));
      // What the user is told in their own chat is nothing sent for them.
      if (to !== undefined && api.itself(chat, to)) return;
      const now = Date.now(), name = this.met().find((t) => t.chat === chat)?.name ?? "";
      this.set("went", [...this.went().filter((x) => x.id !== m.id && x.at > now - WENT_MS), { id: m.id, chat, peer, name, at: now, ...(to === undefined ? { group: true as const } : {}) }].slice(-WENT));
    };
  }
  private went(): Went[] { return this.get<Went[] | null>("went") ?? []; }
  /** Those handed over, and those who were answered. */
  private met(): Target[] { return [...Object.values((this.plan()?.targets ?? {}) as Record<string, Target>), ...this.rooms().map((r) => r.target)]; }
  /** What on-call sent here in that time, by its own record: nothing is asked of the app, and the text is not in it. */
  counted(main: Desk, from: number, to: number): Word[] {
    return this.went().filter((x) => x.at >= from && x.at < to).map((x) => ({ app: this.app, chat: x.chat, where: x.name, direct: !x.group, id: x.id, at: x.at, who: x.group ? "" : keyOf(this.app, x.peer), name: x.group ? "" : x.name, text: "", mine: true, agent: true, ...this.circle(main, x.peer) }));
  }
  private circle(main: Desk, peer: string): { life?: true } { return peer !== "" && circleOf(main, keyOf(this.app, peer)) === "life" ? { life: true } : {}; }
  /** For the daily report: the chats in which an AI sent something in that time, whole; or just these, whoever wrote there. */
  async said(main: Desk, from: number, to: number, only?: readonly string[]): Promise<Word[]> {
    if ((this.get("paused") ?? null) !== null) return [];
    const chats = new Map<string, { name: string; peer: string; group?: true }>(), out: Word[] = [];
    for (const w of this.wake().watches) if (w.p2p) chats.set(w.chat, { name: "", peer: "" });
    for (const chat of sentTo(process.env, this.app, from, to)) chats.set(chat, { name: "", peer: "" });
    for (const x of this.went()) if (only || (x.at >= from && x.at < to)) chats.set(x.chat, x);
    for (const t of this.met()) if (!this.byThread(t)) chats.set(t.chat, { name: t.name, peer: t.peer ?? "", ...(t.scope === "group" ? { group: true } : {}) });
    if (only) for (const chat of chats.keys()) if (!only.includes(chat)) chats.delete(chat);
    if (chats.size === 0) return [];
    if (!this.api.owner) this.ready();
    // A session may have written to the user themselves.
    if ([...chats.values()].some((x) => x.peer === "" && !x.group)) await this.api.ownChat().catch(() => null);
    for (const [chat, x] of chats) if (this.api.itself(chat, x.peer)) chats.delete(chat);
    const ids = new Set(this.went().map((x) => x.id)), sent = new Map(this.api.sent().map((x) => [x.id, x.text])), log = readSent(process.env), by = sentBy(process.env);
    for (const [chat, at] of chats) {
      const rows = await this.api.during(chat, from, to, at.peer || undefined), other = rows.find((m) => m.sender?.id && m.sender.id !== this.api.owner)?.sender;
      const peer = at.group ? "" : at.peer || other?.id || "", name = at.name || (at.group ? "" : other?.name) || "", direct = !at.group;
      const words = rows.flatMap((m): Word[] => {
        const time = messageTime(m), id = String(m.message_id), mine = m.sender?.id === this.api.owner, text = m.content ?? "";
        if (time === null || time < from || time >= to || m.msg_type !== "text" || text === "") return [];
        const session = mine ? by(id, text, time) : "", agent = mine && (ids.has(id) || (m as { marked?: true }).marked === true || session !== "" || log.has(id, text, time));
        return [{ app: this.app, chat, where: name, direct, id, at: time, who: direct ? keyOf(this.app, peer) : mine || !m.sender?.id ? "" : keyOf(this.app, m.sender.id), name: direct ? name : mine ? "" : m.sender?.name ?? "", text, mine, agent, ...(session ? { by: session } : {}), ...this.circle(main, peer) }];
      });
      // Not in what was read, for example while the app allows little: what went out is known here.
      for (const x of this.went()) {
        const text = x.chat === chat && x.at >= from && x.at < to && !words.some((w) => w.id === x.id) ? sent.get(x.id) : undefined;
        if (text) words.push({ app: this.app, chat, where: name, direct, id: x.id, at: x.at, who: direct ? keyOf(this.app, peer) : "", name: direct ? name : "", text, mine: true, agent: true, ...this.circle(main, peer) });
      }
      if (only || words.some((w) => w.agent)) out.push(...words);
    }
    return out;
  }
  override fromHere(chat: string, m: LarkMessage): boolean { return super.fromHere(chat, m) || this.api.sent().some((x) => x.id === m.message_id); }
  override wake() { return withoutClosed(readState(process.env, this.platform)); }
  protected override wakes() { return this.platform; }
  abstract readonly hears: boolean;
  own(): Promise<OwnChat | null> { return this.api.ownChat(); }
  override leaveChat(chat: string): boolean { return stopWaiting(this.app, chat); }
  protected override endWatches(chat: string): void { this.leaveChat(chat); }
  override async candidates(scope: Target["scope"], _token?: string, every = false) {
    const skip = new Set(every ? [] : this.status().coverage.separate.map((x) => x.chat));
    return { items: (await this.api.recent(scope)).filter((t) => !skip.has(t.chat)) };
  }
  override search(scope: Target["scope"], query: string) { return this.api.search(scope, query); }
  override whois(query: string) { return this.api.whois(query); }
  override book() { return this.api.book; }
  /** Is this the trial that every account starts with? It ends only where the user names this app. */
  override untried(): boolean { return this.trial() && this.get("untried") === true; }
  override setTrial(on: boolean): void { super.setTrial(on); this.set("untried", null); }
  /** Start on standby and on trial; another account starts over, so nobody is answered from the wrong one. */
  override ready(): void {
    const owner = this.api.identity(), p = this.plan();
    // Signing in again from a phone is for the account from before: another one must not start over here.
    if (p && p.owner !== owner && this.get<boolean | null>("same-only")) throw new AppTrouble((l) => this.words.login(l), true);
    this.api.begin(owner);
    if (p?.owner === owner) return;
    this.account = undefined;
    // What the user switched off stays off, also when they sign in to this account again.
    const shut = shutOf(p);
    for (const r of this.rooms()) if (r.run) this.set("cancel:" + r.run, true);
    this.db.exec("delete from local where k glob 'room:*' or k glob 'alert:*' or k glob 'open:*' or k in ('paused','selected','search','sent','went','looked')");
    this.set("trial", true);
    this.set("untried", true);
    this.set("plan", { owner, epoch: randomUUID(), allSince: 0, targets: {}, excluded: shut.map((t) => t.chat), exceptions: Object.fromEntries(shut.map((t) => [t.chat, t])) });
  }
  /** While it is signed in to again from a phone, and until the Mac's own window or a terminal connects it. */
  sameOnly(on: boolean): void { this.set("same-only", on ? true : null); }
  /** The status, also while the app is signed out: error then says why. */
  checked() {
    try { this.ready(); } catch (e) { return { ...this.status(), error: this.reason(e, localeOf(this.get("locale"))) }; }
    return this.status();
  }
  private reason(e: unknown, l: Locale): string { return e instanceof AppTrouble ? e.text(l) : e instanceof Error ? e.message.slice(0, 160) : this.words.check; }
  override async command(line: string, by: "user" | "session" = "user") {
    this.ready();
    return super.command(line.replace(this.words.named, "$1IM"), by);
  }
  /** The chats to listen to: covered, or where a follow-up is under way. */
  private watched(): Watch[] {
    const p = this.plan(), chats = new Set([...Object.keys(p.targets), ...this.rooms().map((r) => r.target.chat), ...pressing(this)]);
    const groups = new Set([...Object.values(p.targets), ...this.rooms().map((r) => r.target)].filter((t) => t.scope === "group").map((t) => t.chat));
    return [...chats].map((chat) => ({ chat, p2p: !groups.has(chat), as: "user", created: 0 }) as Watch);
  }
  private heard = "";
  private async hear(on: boolean): Promise<void> {
    const owner = this.plan()?.owner;
    if (this.ears && (!on || this.heard !== owner)) { const old = this.ears; this.ears = this.api.ears = undefined; await old.stop(); }
    if (!on || !owner || !this.listen || this.stopped) return;
    if (!this.ears) { this.heard = owner; this.ears = this.api.ears = this.listen(owner, () => this.bell()); }
    this.ears.follow(this.watched(), this.plan().allSince > 0);
  }
  private stopped = false;
  override async stop(): Promise<void> {
    this.stopped = true;
    this.bell();
    await this.ears?.stop();
  }
  private tried = 0;
  /** One round. Alerts go to the user through the main desk. */
  async round(main: Desk): Promise<void> {
    this.set("heartbeat", Date.now());
    this.set("locale", localeOf(main.get("locale")));
    const p = this.plan() as ReturnType<Desk["plan"]> | undefined;
    const busy = p !== undefined && (p.allSince > 0 || Object.keys(p.targets).length > 0 || this.rooms().some((r) => r.run) || pressing(this).length > 0 ||
      this.db.query("select 1 from local where k glob 'cancel:*' or (k glob 'open:*' and v!='null') limit 1").get() !== null);
    if (!busy) {
      // Nobody covered: the app is left alone, and being signed out is no trouble.
      if (!p && Date.now() - this.tried > WHO_MS) { this.tried = Date.now(); try { this.ready(); } catch { /* not signed in */ } }
      await this.hear(false);
      for (const k of ["error", "failing", "asked-login"]) this.set(k, null);
      this.set("lastPoll", Date.now());
      return;
    }
    try {
      if (this.api.switched) this.account = undefined;
      if (this.signedIn()) this.api.begin(this.plan().owner);
      else this.ready();
      await this.hear(this.plan().allSince > 0 || Object.keys(this.plan().targets).length > 0 || pressing(this).length > 0);
      await this.tick();
      for (const k of ["error", "failing", "asked-login"]) this.set(k, null);
    } catch (e) {
      this.account = undefined;
      const lang = localeOf(main.get("locale")), since = this.get<number>("failing") ?? Date.now(), owner = main.me();
      this.set("failing", since);
      this.set("error", this.reason(e, lang));
      if (Date.now() - since >= TROUBLE_MS) lately(e instanceof AppTrouble && e.login ? "login" : "read");
      if (e instanceof AppTrouble && e.login && !this.get("asked-login") && Date.now() - since > LOGIN_MS) {
        this.set("asked-login", true);
        main.set("alert:" + this.app + ":login", { text: this.words.login(lang), name: APPS[this.app][lang], id: randomUUID(), owner });
      } else sayTrouble(this, main, since, lang);
    }
    this.observe(!this.get("error"));
    for (const { k, v } of this.db.query("select k,v from local where k glob 'alert:*' and v!='null' order by rowid").all() as { k: string; v: string }[]) {
      const a = JSON.parse(v) as { name: string; why?: string; wants?: { asked: string } }, owner = main.me();
      const settled = await this.settled(k.slice(6), a);
      if (!settled) main.set("alert:" + this.app + ":" + k.slice(6), { ...a, name: APPS[this.app][localeOf(main.get("locale"))] + " " + a.name, owner });
      this.db.run("delete from local where k=? and v=?", [k, v]);
    }
    this.db.run("delete from events where at<?", [Date.now() - 7 * 86400000]);
    tidyTraces(this, Date.now());
  }
  /** What the user noted about somebody, in the direct chat with them. */
  override knows(t: Target, writers: ReadonlySet<string> = new Set(), about = "", at = Date.now()): string { return this.main ? (t.scope === "person" && t.peer ? privately(this.main, t.chat, this.app + ":" + t.peer) : "") + restingBeside(this.main, this.app, t, writers, about, at) + dutiesBeside(this.main, this.app, about, at) + hereNow(this, t, about, writers, at) + heardHere(this.main, this.app, t, about, at) : ""; }
  override left(t: Pick<Target, "chat" | "peer">) { return this.main ? absentBeside(this.main, this.app, t) : []; }
  override behind(t: Pick<Target, "chat">, who: string) { return this.main ? behindPrivately(this.main, t.chat, this.app + ":" + who) : undefined; }
  /** What the user typed themselves in the chats they named, for `style`. */
  override style(main: Desk): StyleSource {
    const ours = new Set(this.api.sent().map((x) => x.id));
    return sideStyle(this, main, { isChat: (id) => this.platform.ids.chat.test(id), ours: (m) => ours.has(String(m.message_id)), past: (chat, since, peer) => this.api.since(chat, since, peer) });
  }
  /** Reads the chats of those the user named for it, beside the answers. */
  study(main: Desk): Promise<number> {
    return study(this, main, () => {
      if (!this.api.owner) this.ready();
      const api = this.api;
      return { past: (c, _n, peer) => { const f = friends(main).find((x) => x.chat === c); return api.theirs(c, peer ?? (f ? f.peer ?? f.key.slice(this.app.length + 1) : c)); }, get owner() { return api.owner; }, ours: (text) => api.sent().some((x) => x.text === text),
        group: (c, since) => api.inGroup(c, since), size: async () => undefined, title: async (c) => (await api.recent("group")).find((t) => t.chat === c)?.name ?? "" };
    }, undefined, async () => {
      // These apps tell the latest chats, not all there are.
      const out: Room[] = [];
      for (const scope of ["person", "group"] as const) for (const t of await this.api.recent(scope)) out.push({ chat: t.chat, name: t.name, group: scope === "group", at: Date.now(), ...(t.peer && t.peer !== t.chat ? { peer: t.peer } : {}) });
      return out;
    });
  }
  async follow(main: Desk): Promise<void> {
    void (async () => { while (!main.stopping && !this.stopped) await Bun.sleep(await this.study(main).catch(() => STUDY_MS)); })();
    while (!main.stopping && !this.stopped) {
      let rung = false, wake = () => {};
      this.bell = () => { rung = true; wake(); };
      await this.round(main).catch((e) => { this.set("error", this.reason(e, localeOf(main.get("locale")))); });
      const ms = this.get("error") ? 15_000 : this.rooms().some((r) => r.run) ? 1_800 : 4_500;
      // An event ends the wait. One that came during the round starts the next at once.
      if (!rung) await new Promise<void>((done) => { const t = setTimeout(done, ms); wake = () => { clearTimeout(t); done(); }; });
    }
  }
}

/** shikigami <app> oncall …; missing: said where the app is not set up. */
export async function talkOncall(desk: TalkDesk | null, missing: string, args: string[], session?: (explicit?: string) => string): Promise<void> {
  process.umask(0o077);
  if (desk === null) throw Error(missing);
  const [op, ...rest] = args;
  if (op === "note") return note(desk, rest, session);
  if (op === "voice") return chatVoice(desk, rest, session);
  if (op === "trusted") return trusted(desk, rest);
  if (op === "away") { desk.ready(); return away(new Desk(), rest, receiverRunning, session, Date.now(), desk); }
  if (op === "free") { desk.ready(); return free(new Desk(), rest, Date.now(), desk); }
  if (op === "followup") { desk.main ??= new Desk(); if (receiverRunning()) desk.ready(); return followup(desk, rest, receiverRunning, session); }
  if (op === "delegate") { desk.main ??= new Desk(); desk.ready(); return sideDelegate(desk, desk.main, rest, () => { if (!session) throw Error("Only for a session"); return session(); }); }
  if (op === "memory") { desk.ready(); return memory(desk, rest, new Desk(), session); }
  if (op === "trial") { desk.ready(); return trial(desk, rest); }
  if (op === "style") { desk.ready(); return sideStyleCommand(desk.style(desk.main ?? new Desk()), rest); }
  if (op === "say") {
    const agreed = rest[2] === "--agreed";
    if (rest.length !== (agreed ? 3 : 2)) throw Error("say <chat> <text> [--agreed]");
    return say(desk, rest[0]!, rest[1]!, agreed);
  }
  if (!op || op === "status") return console.log(JSON.stringify(desk.checked()));
  console.log(JSON.stringify(await desk.command(args.join(" "), ownTerminal(session) ? "user" : "session")));
}
