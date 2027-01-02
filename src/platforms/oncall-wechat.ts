// On-call for WeChat: the same receiver as Lark (lark/oncall.ts) with its own coverage and database. "Cover all"
// means direct chats in which the user has written before: not official accounts, not strangers. Groups are chosen one
// by one, because a WeChat account is in many groups that expect nothing from its owner.
import { APPS, detectLang, localeOf, type Locale } from "../i18n.ts";
import { sendMessages } from "../i18n-send.ts";
import { away } from "./lark/away.ts";
import { free, hereNow } from "./lark/free.ts";
import { setup } from "./lark/oncall-setup.ts";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { invoke } from "../invoke.ts";
import { lately } from "../lately.ts";
import { outgoing, unmark, unmarked } from "../mark.ts";
import type { Word } from "../daily.ts";
import { messageTime, readState } from "../wake.ts";
import { ownTerminal } from "./lark/own-terminal.ts";
import type { LarkMessage } from "./lark/chat.ts";
import { NotSent, Several, type DeskApi } from "./lark/oncall-api.ts";
import { intent, type Target } from "./lark/oncall-policy.ts";
import { shutOf } from "./shut.ts";
import { chatVoice, note, say, trial, trusted } from "./lark/oncall-session.ts";
import { followup } from "./lark/followup.ts";
import { DEEP, friends, behindPrivately, privately } from "./lark/friends.ts";
import { memory } from "./lark/memory.ts";
import { circleOf } from "./lark/people.ts";
import { catchUp, sessionsSince } from "./lark/session-lines.ts";
import type { Room } from "./lark/sweep.ts";
import { heardHere } from "./heard.ts";
import { absentBeside, restingBeside } from "./lark/know.ts";
import { pronounPrompt } from "./lark/pronoun.ts";
import { sideStyle, sideStyleCommand } from "./side-style.ts";
import { sideDelegate } from "./side-deputy.ts";
import { study, STUDY_MS } from "./study.ts";
import { tidyTraces } from "./trace.ts";
import type { Comment } from "./moments.ts";
import { heardIn, type Heard } from "./waiting.ts";
import type { StyleSource } from "./lark/style.ts";
import { Desk, home, receiverRunning } from "./lark/oncall.ts";
import type { Hit } from "./lark/oncall-menu.ts";
import { cannotQuote, Moved, needsQuote, NotQuoted, stillThere, withoutMentions } from "./oncall-wechat-quote.ts";
import { cliRunner } from "./run.ts";
import type { OwnChat } from "./own-chat.ts";
import type { CliRun } from "./types.ts";
import { atMac } from "../presence.ts";
import { sayTrouble, stopWaiting, TROUBLE_MS, withoutClosed } from "./side-faults.ts";
import { FIRST, ORIGINAL, accountWords, as, firstOf, joinChat, toName, splitChat, title, told, type Account, unclear, type Told } from "./wechat/accounts.ts";
import { later } from "./later.ts";
import { answered, LOOK_MS, Silent } from "./look.ts";
import { maintenance, STALLED, UNCONFIRMED } from "./wechat/hold.ts";
import { WECHAT_CHAT, WECHAT_CHAT_RE, WECHAT_MESSAGE_RE, WECHAT_SELF, accountsOf, isObject, json, toWechatMessage, wechatCliPath, wechatToMe } from "./wechat/chat.ts";
import { least } from "../tool-needs.ts";

/** Accounts that are not a person. */
const SYSTEM = /^(?:gh_.*|filehelper|weixin|fmessage|medianote|floatbottle|newsapp|notifymessage|qqmail|tmessage)$/;
const OWN = "filehelper";
const PAGE = 50;
/** So many chats are read in one look for those who wait. */
const ASKED = 30;
/** last_msg_type of links and cards: all that an official account sends. */
const LINK = 49;
const TRIES = 3;
/** wechat-use is refreshing its copy of the database; a few seconds later it reads again. */
const BUSY = /receive_unavailable/;
const BUSY_MS = 60_000;
/** The error code wechat-use names, such as receive_unavailable. */
const codeOf = (text: string) => /\bWXS-[A-Z]+(?:-[A-Z]+)*\b/.exec(text)?.[0] ?? /(?:错误码|详情|error)[：:]\s*([a-z]+(?:_[a-z]+)+)/.exec(text)?.[1] ?? /\b(wechat_in_foreground|wechat_ui_timeout|wechat_progress_unconfirmed|receive_unavailable|dispatch_unavailable)\b/.exec(text)?.[1];
/**
 * wechat-use cannot tell whose WeChat this is: it is closed, or open and not signed in. The exit code does not say so,
 * a wrong option ends with 2 as well.
 */
const CLOSED = /\bWXS-TARGET-OFFLINE\b|live account identity unavailable|(?:专用|独立)微信[^，。\n]{0,12}(?:未启动|未运行|没有运行)|\b(?:wechat_not_running|managed_wechat_unavailable)\b/;
/** Why wechat-use gave up, for people: in the language of whoever reads it. */
export class WechatTrouble extends Error {
  constructor(readonly text: (l: Locale) => string, readonly closed = false, readonly named?: Told, /** Says nothing about the chat (wechat/hold.ts). */ readonly later = false) { super(text(detectLang())); }
}
const closed = () => (maintenance() ? held() : new WechatTrouble((l) => setup[l].wechat, true));
const held = () => new WechatTrouble((l) => setup[l].wechatHeld, true, undefined, true);
function signedInTo({ expected_account: me }: Record<string, unknown>): string {
  if (typeof me !== "string" || me === "") throw closed();
  return me;
}
/** After opening WeChat, leave it alone this long: it may be starting, or the user has quit it again. */
const REOPEN_MS = 30 * 60_000;
/** WeChat may sign in by itself after it starts; only then is it worth calling the user. */
const LOGIN_MS = 2 * 60_000;
/** From what a failed call printed: the JSON on stdout, or the lines on stderr. */
export function wechatTrouble(stdout: string, stderr: string): WechatTrouble {
  if (CLOSED.test(stdout + "\n" + stderr)) return closed();
  let said: unknown;
  const named = told({ stdout });
  try { said = named?.message ?? (JSON.parse(stdout) as { error?: unknown }).error; } catch { /* stderr says it */ }
  const line = typeof said === "string" ? said : /详情[^：\n]*：\s*(.+)/.exec(stderr)?.[1] ?? stderr.trim().split("\n")[0]!.replace(/^错误：\s*/, "");
  const code = codeOf(stdout + "\n" + stderr), detail = (code && !line.includes(code) ? code + ", " : "") + (line.trim() || "no output");
  return new WechatTrouble((l) => setup[l].wechatTool(detail.slice(0, 120)), false, named);
}
const reasonOf = (e: unknown, l: Locale): string => (e instanceof WechatTrouble ? e.text(l) : e instanceof Error ? e.message.slice(0, 100) : "check WeChat");
/** code: no activation code yet, renew: it ran out, copy: no second WeChat yet, shut: that is closed, scan: sign-in unconfirmed, finish: signed in
 * and not readable yet. The app is told "held" too, while it is being upgraded. */
export type WechatStep = "code" | "renew" | "copy" | "shut" | "scan" | "finish" | "account" | "repair"
  | "components" | "system_authorization" | "runtime_custody" | "permissions" | "service" | "identity";
const STEP_MS = 3_000;
/** From `wechat-use setup --json`, in the order in which its window goes. */
export function stepOf(v: Record<string, unknown>): WechatStep | undefined {
  const s = isObject(v.service) ? v.service : {};
  if (v.subscription === "missing") return "code";
  if (v.subscription === "needs_renewal") return "renew";
  // setup checks local prerequisites even when the bridge cannot report a service.
  if (v.subscription === "active") {
    switch (v.stage) {
      case "components": case "system_authorization": case "runtime_custody": return v.stage;
    }
  }
  if (v.clone_ready === false) return "copy";
  if (s.wechat_running === false) return "shut";
  if (v.stage === "service" && v.clone_ready === true && v.subscription === "active" && v.service === null) return "service";
  if (s.wechat_running !== true) return undefined;
  // A negative live-account probe isn't proof of logout. With keys already present
  // setup sends the user to service diagnostics instead of another QR scan.
  if (v.stage === "service" && s.logged_in === false && s.keys_present === true) return "identity";
  if (v.stage === "permissions" && s.accessibility_required === true) return "permissions";
  if (s.logged_in === true && s.account_matches === false) return "account";
  if (s.logged_in === true && s.data_ready !== true && (s.initialization_state === "failed" || isObject(s.initialization_failure))) return "repair";
  if (v.stage === "service" && s.logged_in === true) return "service";
  return s.logged_in === false ? "scan" : s.logged_in === true && s.data_ready === false ? "finish" : undefined;
}
type Session = Target & { at: number; type: unknown };

/** Some of its databases cannot be opened now, so messages may be missing. */
const UNOPENED = /"unavailable_shards"\s*:\s*(?:\[\s*[^\]\s]|[1-9])/;
/** What toWechatMessage and wechatToMe look at. */
const FIELDS = "server_id,server_id_str,create_time,message_kind,display_text,sender_is_self,sender_wxid,sender_display_name,is_mentioned,refer";
/** So many messages at a time, and at least, and how long one piece may take. */
const PIECE = 500, PIECE_LEAST = 20, PIECE_MS = 30_000, DAY_S = 86_400;
/** Marks what is read for learning. It lets on-call go first, but no longer than this. */
const aside = new AsyncLocalStorage<true>();
const YIELD_MS = 60_000;

/** Where a message to this chat would go, without sending one. */
const rehearsal = (chat: string): string[] => ["send", "--text=x", "--wxid", chat, "--dry-run", "--json"];
const validMember = (id: string) => /^wxid_[A-Za-z0-9_-]{4,40}$/.test(id);
/** Refusals of a mention or a quote. The second passes by itself. */
const COMPOSE = ["mention_membership_refused", "compose_lookup_unavailable", "native_compose_unsupported"];
/** The reason, where wechat-use says for certain that this very request was refused and nothing was submitted. */
function refusedFor(code: number | null, out: unknown, id: string): string | undefined {
  return code !== null && code !== 0 && isObject(out) && out.ok !== true && out.status === "send_failed" && out.sent === false && (out.submitted === undefined || out.submitted === false) &&
    (out.request_id === undefined || out.request_id === id) && (out.submission_state === undefined || out.submission_state === "not_submitted") && typeof out.reason === "string" ? out.reason : undefined;
}
export class WechatApi implements DeskApi {
  owner = "";
  private base: CliRun;
  /** For one piece of a long chat. */
  private piece: CliRun;
  /** For a look that must not take long. */
  private quick: CliRun;
  constructor(readonly bin: string, base?: CliRun,
    /** Given by a test. */
    private rehearse?: (chat: string, pin?: string) => Record<string, unknown>,
    private pause = 2_000,
    /** Opens an app, by its path or bundle id: behind the other windows, unless the user asked for it. */
    private launch: (app: string, front: boolean) => boolean = (app, front) => Bun.spawnSync(["/usr/bin/open", ...(front ? [] : ["-g"]), ...(app.startsWith("/") ? [] : ["-b"]), app], { stdout: "ignore", stderr: "ignore" }).exitCode === 0,
    /** Of two accounts the one that is not the first: it stands in front of its chats' ids (wechat/accounts.ts). */
    readonly account = "") {
    this.pin = account;
    this.base = base ?? cliRunner(bin, process.env, 120_000);
    this.piece = base ?? cliRunner(bin, process.env, PIECE_MS);
    this.quick = base ?? cliRunner(bin, process.env, LOOK_MS);
    this.patient = base ?? cliRunner(bin, process.env, 6.5 * 60_000);
  }
  /** For what WeChat takes minutes over. */
  private patient: CliRun;
  /** Which account wechat-use is told to work in. "" while there is only one. */
  pin: string;
  /** The bundle id of its copy of WeChat, unless that is the first copy. */
  copy = "";
  private run: CliRun = async (args) => {
    const first = aside.getStore() !== true;
    if (first) this.using++;
    try {
      const r = await as(this.base, this.pin)(args);
      return r.code !== 0 && this.stay(told(r)) ? await as(this.base, this.pin)(args) : r;
    } finally { if (first) this.using--; }
  };
  /** So many things on-call reads or sends at this moment. */
  private using = 0;
  /** Something that can wait: it starts when on-call has nothing in hand, and on-call never waits for it. */
  async aside<T>(work: () => Promise<T>, writing: () => boolean = () => false): Promise<T> {
    for (const until = Date.now() + YIELD_MS; (this.using > 0 || writing()) && Date.now() < until;) await Bun.sleep(100);
    return aside.run(true, work);
  }
  /** Who this was on call for before it was started. */
  before: () => string = () => "";
  /** A second account was signed in just now: go on in the one that was here, at once. Nothing was sent yet. */
  private stay(t: Told | undefined): boolean {
    const me = this.owner || this.before();
    if (this.pin || !unclear(t) || !t.instances.some((i) => i.account === me && me !== "")) return false;
    this.pin = me;
    return true;
  }
  private ask(chat: string): Record<string, unknown> {
    const look = () => (this.rehearse ? this.rehearse(chat, this.pin) : invoke(this.bin, [...(this.pin ? ["--account", this.pin] : []), ...rehearsal(chat)], undefined, ([out, err]) => { throw wechatTrouble(out!, err!); }));
    try { return look(); }
    catch (e) { if (e instanceof WechatTrouble && this.stay(e.named)) return look(); throw e; }
  }
  private id(raw: string): string { return joinChat(this.account, raw); }
  /** The id as WeChat has it. A chat of the other account is never looked up in this one. */
  private raw(chat: string): string {
    const x = splitChat(chat);
    if (x.account !== this.account) throw Error("This chat belongs to another WeChat account");
    return x.chat;
  }
  /** The accounts on this Mac, none when there is only one, and which of them is the first. */
  accounts(): ReturnType<typeof accountsOf> { return accountsOf(this.quick); }

  /** Is the WeChat that wechat-use works with running? Undefined when it does not say. */
  async running(): Promise<boolean | undefined> {
    if (this.pin) return undefined; // what follows only knows the first copy of WeChat
    const r = json(await this.run(["setup", "--json"])), service = r.ok && isObject(r.value) ? r.value.service : undefined;
    return isObject(service) && typeof service.wechat_running === "boolean" ? service.wechat_running : undefined;
  }
  /** What its setting up, or signing in to it, still waits for. Undefined when wechat-use does not say so soon. */
  async step(): Promise<WechatStep | undefined> {
    if (this.pin) return undefined;
    const r = await Promise.race([this.quick(["setup", "--json"]), Bun.sleep(STEP_MS)]), v = r ? json(r) : undefined;
    return v?.ok && isObject(v.value) ? stepOf(v.value) : undefined;
  }
  /** Opens that WeChat, never the user's main one, and not while wechat-use keeps it closed. */
  async open(front = false): Promise<boolean> {
    // wechat-use tells the path of the first copy only.
    if (this.copy) return !maintenance() && this.launch(this.copy, front);
    if (this.account) return false;
    const r = json(await this.run(["clone", "status", "--json"])), managed = r.ok && isObject(r.value) ? r.value.managed : undefined;
    const app = isObject(managed) ? managed.app_path : undefined;
    return typeof app === "string" && /^\/.+\.app\/?$/.test(app) && !maintenance() && this.launch(app, front);
  }

  /** The account messages would go out from. `accounts` cannot tell: it also lists those signed in here before. */
  identity(): string { return signedInTo(this.ask(OWN)); }
  /** The same, while everything else goes on. */
  async signedInAs(): Promise<string> {
    if (this.rehearse) return this.identity();
    const look = async () => {
      const r = answered(await as(this.quick, this.pin)(rehearsal(OWN)), "wechat-use", "wechat");
      if (r.code !== 0) throw wechatTrouble(r.stdout, r.stderr);
      return JSON.parse(r.stdout) as Record<string, unknown>;
    };
    try { return signedInTo(await look()); }
    catch (e) { if (e instanceof WechatTrouble && this.stay(e.named)) return signedInTo(await look()); throw e; }
  }
  private rows(...args: string[]): Promise<Record<string, unknown>[]> { return this.asked_(this.run, args); }
  private async asked_(run: CliRun, args: readonly string[]): Promise<Record<string, unknown>[]> {
    let raw = await run([...args, "--json", "--no-images"]), r = json(raw);
    for (let i = 1; !r.ok && BUSY.test(r.error.message) && i < TRIES; i++) {
      await Bun.sleep(this.pause);
      r = json(raw = await run([...args, "--json", "--no-images"]));
    }
    if (!r.ok && CLOSED.test(r.error.message)) throw closed();
    if (!r.ok && maintenance()) throw held();
    if (!r.ok) throw Object.assign(Error("WeChat " + args[0] + " failed (" + (codeOf(r.error.message) ?? (r.error.type === "timeout" ? "timeout" : "exit " + r.error.exit)) + ")"), { later: STALLED.test(r.error.message), slow: r.error.type === "timeout" });
    const rows = Array.isArray(r.value) ? r.value : isObject(r.value) ? r.value.rows : undefined;
    if (!Array.isArray(rows)) throw Error("Invalid WeChat response");
    // Hundreds of chats that are read for learning would push out what is remembered below, and past() asked whose they are.
    if (aside.getStore() && args[0] === "history") return Object.assign(rows.filter(isObject), UNOPENED.test(raw.stderr) || UNOPENED.test(raw.stdout.slice(-4_000)) ? { partial: true } : {});
    // Another account shows other chats. So the first thing in a round that differs from the last time is only used
    // once it is certain whose it is.
    const key = args.join(" "), is = String(Bun.hash(JSON.stringify(rows)));
    if (!this.sure && this.last.get(key) !== is) { await this.membership(); this.sure = true; }
    this.last.delete(key);
    this.last.set(key, is);
    if (this.last.size > 200) this.last.delete(this.last.keys().next().value!);
    return rows.filter(isObject);
  }
  /** Was the account checked in this round? */
  sure = true;
  /** Another account was seen: the next round starts over. */
  switched = false;
  private last = new Map<string, string>();
  /** Recent chats with a person or a group, newest first. */
  private async sessions(scope: Target["scope"], ask?: (s: Session) => boolean): Promise<Session[]> {
    const rows = await this.rows("sessions", "-n", "100", "--filter", scope === "group" ? "group" : "private");
    const all = rows.flatMap((x) => this.target(scope, x.username, x.display_name).map((t) => ({ ...t, at: Number(x.last_timestamp) || 0, type: x.last_msg_type, unread: Number(x.unread_count) || 0, text: typeof x.summary === "string" ? x.summary : "" })));
    // This list does not say who wrote last. What is unread is from the other one. Links are all that an official account sends.
    if (scope === "person") this.heard(all.filter((s) => s.at > 0 && (s.type !== LINK || this.known.get(s.chat) === true) && !(s.unread === 0 && ask?.(s))).map((s): Heard => ({ chat: s.chat, scope, name: s.name, mine: false, who: "", text: s.text, type: "text", at: s.at * (s.at < 1e11 ? 1000 : 1), ...(s.unread > 0 ? {} : { unsure: true }) })));
    return all.map(({ unread: _u, text: _t, ...s }) => s);
  }
  heard: (rows: Heard[]) => void = () => {};
  /** Chats that were read for the list below, as of their last message. */
  private asked = new Map<string, number>();
  /** Reads who wrote, for the list of those who wait. The list of chats is enough for what is unread. Where the user has read
   * the last message, only the chat itself says whose it is: it is read once for each new last message. */
  async glance(from: number): Promise<void> {
    const due: Session[] = [];
    await this.sessions("person", (s) => {
      const is = s.at * (s.at < 1e11 ? 1000 : 1) >= from && s.type !== LINK && this.asked.get(s.chat) !== s.at && due.length < ASKED;
      if (is) due.push(s);
      return is;
    });
    for (const s of due) {
      const { messages } = await this.read({ ...s, since: 0 });
      this.heard(heardIn(s, messages, this.owner).map((x) => (x.mine ? x : { ...x, seen: true })));
      this.asked.set(s.chat, s.at);
    }
  }
  /** Comments of others below the user's own posts in Moments. What friends say to each other there is not for the user. */
  async comments(from: number, known: ReadonlySet<string>): Promise<Comment[] | undefined> {
    const rows = await this.rows("sns-notifications", "-n", "200");
    if (rows.some((x) => !("comment_id" in x))) return undefined; // wechat-use is older than "wechat-comments" in tool-needs.ts
    const word = (v: unknown): string => (typeof v === "string" ? v.trim() : ""), ID = /^[\w-]{1,64}$/;
    const out = rows.flatMap((x): Comment[] => {
      const post = word(x.post_id), comment = word(x.comment_id), by = word(x.from_wxid), to = word(x.reply_to_wxid), text = word(x.content), at = (Number(x.create_time) || 0) * 1000;
      if (x.action_type !== "comment" || !ID.test(post) || !ID.test(comment) || text === "" || at < from || x.post_author_wxid !== this.owner || by === this.owner || !WECHAT_CHAT_RE.test(by) || (to !== "" ? to !== this.owner : x.reply_to_comment_id != null)) return [];
      return [{ id: this.id("sns:" + post + ":" + comment), post, comment, who: this.id(by), name: word(x.from_nickname) || by, text: text.slice(0, 300), at, said: "", ...(to !== "" ? { mine: true as const } : {}) }];
    }).filter((c) => !known.has(c.id));
    if (out.length === 0) return out;
    const said = await this.rows("sns-feed", "-n", "200").then((all) => new Map(all.filter((x) => x.wxid === this.owner).map((x) => [word(x.id), word(x.content_text) || word(x.title)])), () => new Map<string, string>());
    const names = await this.remarks([...new Set(out.map((c) => c.who))]).catch(() => new Map<string, string>());
    return out.map((c) => ({ ...c, name: names.get(c.who) ?? c.name, said: (said.get(c.post) ?? "").slice(0, 300) }));
  }
  async answersComments(): Promise<boolean> { return this.atLeast(least("wechat-comment-answer")); }
  /** Below the user's own post, to somebody else's comment. wechat-use keeps the request by its id, and one that went out or may
   *  have is never sent again. */
  async answerComment(c: Comment, text: string, key: string): Promise<"sent" | "failed" | "gone" | "unsupported" | "unsure"> {
    let said: string;
    try { this.check(c.who); if (!(await this.answersComments())) return "unsupported"; said = outgoing(text, { chat: c.who, person: "wechat:" + c.who, approved: false }); } catch { return "failed"; }
    // Other words after a refusal are another request.
    const h = createHash("sha256").update(key + "\n" + said).digest("hex"), id = [h.slice(0, 8), h.slice(8, 12), "4" + h.slice(13, 16), "8" + h.slice(17, 20), h.slice(20, 32)].join("-");
    const go = async () => answerOf(await as(this.patient, this.pin)(["sns-comment", c.post, "--reply-to=" + c.comment, "--text=" + said, "--request-id", id, "--json"]), id);
    const first = await go();
    if (first !== "unknown") return first;
    // It has the request, so this only looks whether the comment is there by now.
    await Bun.sleep(this.pause * 10);
    return (await go().catch(() => "unsure" as const)) === "sent" ? "sent" : "unsure";
  }
  /** How many are in a group. */
  /** The supported contact snapshot reports common groups even when the
   * direct members command is unavailable. Discard nicknames and other details. */
  async commonGroups(chats: readonly string[]): Promise<Map<string,{chat:string; name:string}[]>> {
    const allowed = new Set(chats.filter(c => WECHAT_CHAT_RE.test(c) && !c.endsWith("@chatroom") && splitChat(c).account === this.account).map(c => this.raw(c)));
    const result = new Map<string,{chat:string; name:string}[]>();
    if (!allowed.size || !await this.atLeast(least("wechat-common-groups"))) return result;
    const data = await this.rows("contacts","--wxid",[...allowed].join(","),"--details");
    for (const row of data) {
      if (typeof row.username !== "string" || !allowed.has(row.username) || !Array.isArray(row.common_groups)) continue;
      const groups = row.common_groups.flatMap(g => isObject(g) && typeof g.chat === "string" && /^\d{1,20}@chatroom$/.test(g.chat) && typeof g.name === "string"
        ? [{ chat:this.id(g.chat), name:g.name }] : []);
      if (groups.length === row.common_groups.length) result.set(this.id(row.username),groups);
    }
    return result;
  }
  async size(chat: string): Promise<number> { return (await this.rows("members", this.raw(chat))).length; }
  /** All chats with a person and all groups, as far back as WeChat lists them. */
  async rooms(): Promise<Room[]> {
    const out: Room[] = [];
    for (const scope of ["person", "group"] as const) for (const x of await this.rows("sessions", "-n", "2000", "--filter", scope === "group" ? "group" : "private"))
      for (const t of this.target(scope, x.username, x.display_name)) { const at = Number(x.last_timestamp) || 0; out.push({ chat: t.chat, name: t.name, group: scope === "group", at: at * (at < 1e11 ? 1000 : 1) }); }
    return out;
  }
  /** When the direct chats were last used. */
  async times(): Promise<{ chat: string; at: number }[]> { return (await this.sessions("person")).map((s) => ({ chat: s.chat, at: s.at * (s.at < 1e11 ? 1000 : 1) })); }
  /** The chats and groups that were used since then. */
  async lately(since: number): Promise<Set<string>> {
    const all = [...(await this.sessions("person")), ...(await this.sessions("group"))];
    return new Set(all.filter((s) => s.at === 0 || s.at * (s.at < 1e11 ? 1000 : 1) >= since).map((s) => s.chat));
  }
  /** Those to choose from. Older official accounts have ids like people; they send links and never get an answer. */
  async recent(scope: Target["scope"]): Promise<Target[]> {
    const all = await this.sessions(scope), out: (Target | null)[] = all.map(({ at: _at, type: _type, ...t }) => t);
    const check = all.flatMap((s, i) => (scope === "person" && s.type === LINK ? [i] : []));
    const work = async () => { for (let i = check.shift(); i !== undefined; i = check.shift()) if (!(await this.talked(all[i]!).catch(() => false))) out[i] = null; };
    await Promise.all([work(), work(), work(), work()]);
    return out.filter((t) => t !== null);
  }
  private looking = new Map<string, Promise<Record<string, unknown>[]>>();
  /** By name in the whole address book: display name, remark, nickname or ID. */
  async search(scope: Target["scope"], query: string): Promise<Hit[]> {
    // So that a query is never read as an option.
    // People and groups come in one answer, so a search for both asks once.
    const asked = this.looking.get(query) ?? this.rows("contacts", "--query=" + query, "-n", "50").finally(() => this.looking.delete(query));
    this.looking.set(query, asked);
    const rows = await asked, q = query.trim().toLowerCase();
    return rows.flatMap((x) => this.target(scope, x.username, x.display_name).map((t) => {
      const by = [x.remark, x.nick_name, x.alias].find((n): n is string => typeof n === "string" && n.toLowerCase().includes(q));
      return { ...t, ...(t.name.toLowerCase().includes(q) || by === undefined ? {} : { match: by.slice(0, 40) }) };
    }));
  }
  /** Chats in which the user wrote, and those they did not as of the last message there. */
  private known = new Map<string, true | number>();
  private failed = new Map<string, number>();
  /** Did the user write in this chat, going by its last page? */
  private async talked(s: Session): Promise<boolean> {
    const seen = this.known.get(s.chat);
    if (seen === true || (seen !== undefined && seen === s.at)) return seen === true;
    const rows = await this.rows("history", this.raw(s.chat), "--order", "desc", "-n", String(PAGE), "--no-transcribe");
    const own = rows.some((row) => toWechatMessage(row, s.chat)?.sender?.id === WECHAT_SELF);
    this.known.set(s.chat, own || s.at);
    return own;
  }
  /** Where the pictures of these contacts and groups are. Undefined: this wechat-use does not say. Of the others nothing is kept. */
  async pictures(ids: ReadonlySet<string>): Promise<Map<string, string> | undefined> {
    const all = [...ids].filter((i) => splitChat(i).account === this.account).map((i) => this.raw(i)), mine = new Set(all), rows: Record<string, unknown>[] = [];
    for (let i = 0; i < all.length; i += 2000) {
      try { rows.push(...(await this.rows("contacts", "--wxid", all.slice(i, i + 2000).join(",")))); }
      catch (e) { if (e instanceof Error && e.message.endsWith("(exit 2)")) return undefined; throw e; } // it does not know --wxid yet
    }
    return new Map(rows.flatMap((x) => (typeof x.username === "string" && mine.has(x.username) && typeof x.avatar === "string" && x.avatar !== "" ? [[this.id(x.username), x.avatar] as const] : [])));
  }
  /** The names the user gave these people. None from a wechat-use that cannot be asked for them. */
  async remarks(chats: readonly string[]): Promise<Map<string, string>> {
    const all = chats.filter((c) => splitChat(c).account === this.account).map((c) => this.raw(c)), out = new Map<string, string>();
    for (let i = 0; i < all.length; i += 2000)
      for (const x of await this.rows("contacts", "--wxid", all.slice(i, i + 2000).join(","))) if (typeof x.username === "string" && typeof x.remark === "string" && x.remark.trim() !== "") out.set(this.id(x.username), x.remark.trim());
    return out;
  }
  private target(scope: Target["scope"], chat: unknown, name: unknown): Target[] {
    if (typeof chat !== "string" || typeof name !== "string" || name === "" || !WECHAT_CHAT_RE.test(chat) || SYSTEM.test(chat) || chat === this.owner) return [];
    if (chat.endsWith("@chatroom") !== (scope === "group")) return [];
    return [{ scope, chat: this.id(chat), name, peer: scope === "person" ? this.id(chat) : undefined, since: 0 }];
  }
  async resolve(scope: Target["scope"], name: string): Promise<Target> {
    const rows = await this.rows("contacts", "--query", name, "-n", "200");
    const known = rows.filter((x) => [x.remark, x.nick_name, x.display_name].includes(name)).flatMap((x) => this.target(scope, x.username, name));
    const named = (await this.sessions(scope)).filter((t) => t.name === name).map(({ at: _at, type: _type, ...t }) => t);
    const hits = new Map([...known, ...named].map((t) => [t.chat, t]));
    if (hits.size !== 1 || rows.length >= 200) throw new (hits.size > 0 ? Several : Error)(setup[detectLang()].exact);
    return { ...[...hits.values()][0]!, since: Date.now() };
  }
  /** wechat-use copies the database before it reads, which takes 1 to 20 seconds. */
  slow = true;
  /** The last page of each chat, so that a draft gets the earlier messages without reading again. */
  private pages = new Map<string, Record<string, unknown>[]>();
  async read(t: Target, seen = false): Promise<{ messages: LarkMessage[]; has_more: boolean }> {
    const page = (seen && this.pages.get(t.chat)) || await this.rows("history", this.raw(t.chat), "--order", "desc", "-n", String(PAGE), "--no-transcribe");
    this.pages.delete(t.chat);
    this.pages.set(t.chat, page);
    if (this.pages.size > 20) this.pages.delete(this.pages.keys().next().value!);
    const from = Math.ceil(t.since / 1000), rows = page.filter((row) => !(Number(row.create_time) < from));
    return { messages: this.turned(rows, t.chat), has_more: rows.length >= PAGE };
  }
  /** For learning, not for an answer: the pages kept for drafts stay as they are. */
  async past(chat: string, n: number): Promise<LarkMessage[]> {
    // Hundreds of them are read in a row: the whole service must not stand still each time.
    const me = await this.signedInAs().catch((e) => { throw e instanceof Silent ? Object.assign(e, { later: true }) : e; });
    if (me !== this.owner) { this.switched = true; throw Error("WeChat account changed"); }
    // Without what is not looked at: thousands of messages of a group take many megabytes.
    const rows = n > PIECE ? await this.pieces(chat, n) : await this.rows("history", this.raw(chat), "--order", "desc", "-n", String(n), "--no-transcribe");
    return Object.assign(this.turned(rows, chat), (rows as { partial?: true }).partial ? { partial: true } : {});
  }
  /** Much of a chat, a piece at a time, from the newest back. What takes too long is asked for in smaller pieces and shorter times: that is a slow WeChat, and no fault of the chat. */
  private async pieces(chat: string, most: number): Promise<Record<string, unknown>[]> {
    const out = new Map<string, Record<string, unknown>>(), run: CliRun = (args) => as(this.piece, this.pin)(args), end = Math.floor(Date.now() / 1000);
    let until: number | undefined, size = PIECE, span: number | undefined, empty = 0, partial = false;
    while (out.size < most) {
      const since: number | undefined = span && (until ?? end) - span;
      let rows: Record<string, unknown>[];
      try { rows = await this.asked_(run, ["history", this.raw(chat), "--order", "desc", "-n", String(size), "--no-transcribe", "--strip-xml", "--fields", FIELDS, ...(since === undefined ? [] : ["--since", String(since)]), ...(until === undefined ? [] : ["--until", String(until)])]); }
      catch (e) {
        if ((e as { slow?: boolean }).slow !== true) throw e;
        if (size <= PIECE_LEAST) throw Object.assign(e as Error, { later: true });
        size = Math.max(PIECE_LEAST, Math.floor(size / 3)); span = Math.max(DAY_S, Math.floor((span ?? 270 * DAY_S) / 3));
        continue;
      }
      partial ||= (rows as { partial?: true }).partial === true;
      for (const r of rows) out.set(String(r.server_id_str ?? r.server_id) + " " + String(r.create_time), r);
      const oldest = Math.min(...rows.map((r) => Number(r.create_time)).filter(Number.isFinite));
      if (rows.length >= size && Number.isFinite(oldest)) {
        // The end is not included. Where one second fills a piece, it is left behind.
        until = oldest + 1 === until ? oldest : oldest + 1; empty = 0;
      } else if (since === undefined) break; // that was all
      else {
        // Nothing for a year: that was all, too.
        empty = rows.length > 0 ? 0 : empty + span!;
        if (empty >= 365 * DAY_S) break;
        until = since; if (rows.length === 0) span = span! * 2;
      }
    }
    return Object.assign([...out.values()].slice(0, most), partial ? { partial: true } : {});
  }
  async older(chat: string, before: number): Promise<boolean> {
    if ((await this.signedInAs()) !== this.owner) throw Error("WeChat account changed");
    return (await this.rows("history", this.raw(chat), "--until", String(Math.floor(before / 1000)), "--order", "desc", "-n", "1", "--no-transcribe")).length > 0;
  }
  /** What was said in the voice messages of that time. wechat-use writes it down on this computer, once for each; without its model it says nothing, and loads none. */
  async spoken(chat: string, from: number, to: number): Promise<Map<string, string>> {
    if ((await this.signedInAs()) !== this.owner) throw Error("WeChat account changed");
    const rows = await this.rows("history", this.raw(chat), "--since", String(Math.floor(from / 1000)), "--until", String(Math.floor(to / 1000) + 1), "--order", "desc", "-n", "500");
    return new Map(rows.flatMap((row) => { const m = toWechatMessage(row, chat), t = isObject(row.media) ? row.media.transcript : undefined; return m?.message_id && row.message_kind === "audio" && typeof t === "string" && t.trim() !== "" ? [[m.message_id, t.trim()] as const] : []; }));
  }
  private turned(rows: Record<string, unknown>[], chat: string): LarkMessage[] {
    return rows.flatMap((row) => {
      const m = toWechatMessage(row, chat);
      if (m === null) return [];
      const own = m.sender?.id === WECHAT_SELF;
      // A quoted reply is text too; stickers need no answer.
      const to = wechatToMe(row, this.owner);
      const type = m.msg_type === "emoticon" ? "sticker" : isObject(row.refer) ? "text" : m.msg_type;
      return unmarked([{ ...m, msg_type: type, content: own ? this.plain(String(m.content).trim()) : String(m.content).trim(), sender: { ...m.sender, id: own ? this.owner : m.sender?.id && this.id(m.sender.id), sender_type: "user" }, ...(to && !own ? { to_me: true } : {}) } as LarkMessage], this.owner);
    });
  }
  async send(t: Target, m: LarkMessage, body: string, id: string, guard: () => Promise<void>, mark: () => void, approved = false): Promise<null> {
    await guard();
    this.check(t.chat);
    const seen = await this.apart(t.chat, m?.message_id);
    mark();
    try { await this.deliver(t.chat, body, id, approved, undefined, seen && m.message_id); }
    catch (e) {
      if (!(e instanceof NotQuoted)) throw e;
      try { await guard(); } catch { throw new NotSent("Not sent. The chat changed"); }
      await this.unquoted(t.chat, m.message_id!, seen!, body, approved);
    }
    // No message id comes back: the receiver finds the reply in the chat before it counts as delivered.
    return null;
  }
  /** The messages of a group, when an answer to this one has to quote it. Undefined: it stands right below, or this wechat-use cannot quote. */
  private async apart(chat: string, id: string | undefined): Promise<LarkMessage[] | undefined> {
    if (!chat.endsWith("@chatroom") || id === undefined || !WECHAT_MESSAGE_RE.test(id) || BigInt(id) >= 2n ** 63n) return undefined;
    const { messages } = await this.read({ chat, scope: "group", name: "", since: 0 }, true);
    return needsQuote(messages, id) && (await this.atLeast(least("wechat-quote"))) ? messages : undefined;
  }
  /** WeChat refused the quote and sent nothing. The group is read again: where it is still at that, the answer goes out without
   * a quote, with a real mention if there can be one. Otherwise it is not sent. */
  private async unquoted(chat: string, id: string, seen: LarkMessage[], text: string, approved: boolean, wxid?: string): Promise<void> {
    let messages: LarkMessage[];
    try { ({ messages } = await this.read({ chat, scope: "group", name: "", since: 0 })); this.check(chat); }
    catch (e) { throw new NotSent("Not sent. " + (e instanceof Error ? e.message : "The chat could not be read again")); }
    if (!stillThere(seen, messages, id)) throw new Moved("Not sent. WeChat could not quote that message, and the group has gone on to other things");
    const from = messages.find((m) => m.message_id === id)?.sender?.id, who = wxid ?? (from && from !== this.owner ? this.memberId(from) : undefined);
    if (who !== undefined && validMember(who) && (await this.atLeast(least("wechat-mention")))) {
      // Only a clear refusal leads on to the text alone.
      try { return await this.deliver(chat, text, randomUUID(), approved, who); } catch (e) { if (!(e instanceof NotSent)) throw e; }
    }
    await this.deliver(chat, text, randomUUID(), approved);
  }
  async answer(chat: string, text: string, to: string, wxid?: string): Promise<void> {
    let seen: LarkMessage[] | undefined;
    try { this.check(chat); seen = await this.apart(chat, to); } catch (e) { throw new NotSent("Not sent. " + (e instanceof Error ? e.message : "WeChat preflight failed")); }
    if (seen === undefined) return wxid === undefined ? this.say(chat, text) : this.mention(chat, text, wxid);
    if (wxid !== undefined && !validMember(wxid)) throw new NotSent("Not sent. That is no member's WeChat id");
    try { await this.deliver(chat, text, randomUUID(), false, wxid, to); }
    catch (e) { if (!(e instanceof NotQuoted)) throw e; await this.unquoted(chat, to, seen, text, false, wxid); }
  }
  /** Is wechat-use a released build of at least this version? Older or private builds may do something else with an option, or not know it. */
  private async atLeast(version: string): Promise<boolean> {
    const info = await this.base(["--build-info"]);
    let build: unknown;
    try { build = JSON.parse(info.stdout); } catch { /* not one that can tell */ }
    return info.code === 0 && isObject(build) && build.publicRelease === true && build.sourceDirty === false && build.schema === "wechat-use/build-info/v1" &&
      typeof build.version === "string" && /^\d+\.\d+\.\d+$/.test(build.version) && Bun.semver.order(build.version, version) >= 0;
  }
  memberId(id: string) { return splitChat(id).chat; }
  async mention(chat: string, text: string, wxid: string): Promise<void> {
    if (!chat.endsWith("@chatroom") || !validMember(wxid)) throw new NotSent("Expected a WeChat group and member wxid");
    try { this.check(chat); } catch (e) { throw new NotSent(e instanceof Error ? e.message : "WeChat preflight failed"); }
    // Older or private builds may replace a mention with a visual prefix.
    if (!(await this.atLeast(least("wechat-mention"))))
      throw new NotSent("Not sent. WeChat mentions require a public wechat-use build (" + least("wechat-mention") + " or newer)");
    await this.deliver(chat, text, randomUUID(), false, wxid);
  }
  async say(chat: string, text: string): Promise<void> {
    // Rehearsal cannot submit a message. Keep dispatch outside this catch.
    try { this.check(chat); } catch (e) { throw new NotSent(e instanceof Error ? e.message : "WeChat preflight failed"); }
    await this.deliver(chat, text, randomUUID());
  }
  /** The File Transfer chat. Only to write there: WeChat does not tell what a session wrote with wechat-use from what the user
   * wrote, and nothing on this computer does either, so no words there may count as theirs. */
  async ownChat(): Promise<OwnChat | null> {
    if (!this.owner) return null;
    return { send: async (text, id) => {
      const own = this.id(OWN);
      try { this.check(own); } catch (e) { throw new NotSent(e instanceof Error ? e.message : "WeChat is closed"); }
      await this.deliver(own, text, id, true);
    } };
  }
  private check(chat: string): void {
    const raw = this.raw(chat), to = this.ask(raw);
    if (!WECHAT_CHAT_RE.test(chat) || !this.owner || to.expected_account !== this.owner || to.resolved_wxid !== raw) { this.switched = true; throw Error("WeChat account or recipient changed"); }
  }
  /** Told of every text before it goes out, so that it is not taken for the user's own words later. */
  wrote: (text: string) => void = () => {};
  /** Did this text go out from here? */
  ours: (text: string) => boolean = () => false;
  /** One of our own with a real mention reads as it was sent. What the user typed stays as it is. */
  private plain(text: string): string { const rest = withoutMentions(text).trim(); return rest !== text && this.ours(unmark(rest)) ? rest : text; }
  /** The window was in the way. What waits is tried again soon. */
  stepBack: () => Promise<unknown> = async () => {};
  private async deliver(chat: string, text: string, id: string, approved = false, mention?: string, quote?: string): Promise<void> {
    this.wrote(unmark(text));
    const result = await this.run(["send", "--text=" + outgoing(text, { chat, person: chat.endsWith("@chatroom") ? undefined : "wechat:" + chat, approved }), "--wxid", this.raw(chat), ...(mention ? ["--mention", mention] : []), ...(quote ? ["--quote", quote] : []), "--request-id", id, "--json"]);
    let out: unknown;
    try { out = JSON.parse(result.stdout); } catch { /* judged by the exit code */ }
    const sure = refusedFor(result.code, out, id);
    const front = async () => { await this.stepBack().catch(() => {}); return new NotSent("Not sent: the WeChat window is in front. Switch to another window and send again (wechat_in_foreground)"); };
    if (sure === "wechat_in_foreground") throw await front();
    if (sure !== undefined && quote && cannotQuote(sure)) throw new NotQuoted("Not sent. WeChat cannot quote that message (" + sure + ")");
    if (sure !== undefined && (mention || quote) && COMPOSE.includes(sure)) throw new NotSent("Not sent. WeChat refused it before submission (" + sure + "). Request " + id);
    if (mention) {
      const status = isObject(out) && isObject(out.diagnostic) ? out.diagnostic.mention_status : undefined;
      if (isObject(out) && (out.sent === true || out.submitted === true)) {
        if (status === "supported") return;
        throw new Error("WeChat mention unconfirmed after submission. Do not resend. Request " + id);
      }
      if (result.code !== null && result.code !== 0 && isObject(out) && out.submitted === false && out.sent !== true &&
          out.status !== "status_unknown" && (out.request_id === undefined || out.request_id === id) &&
          (out.submission_state === undefined || out.submission_state === "not_submitted") &&
          (isObject(out.error) ? out.error.code : out.reason) === "native_mentions_unsupported")
        throw new NotSent("Not sent. native_mentions_unsupported. This WeChat runtime cannot mention a member");
      throw Error("WeChat mention unconfirmed. Do not resend or substitute plain text. Request " + id);
    }
    // "submitted_unconfirmed" exits non-zero although the message usually went out.
    if (result.code === 0 || (isObject(out) && (out.submitted === true || out.sent === true))) return;
    const code = codeOf(result.stdout + "\n" + result.stderr);
    // A timeout or signal may leave partial output. Never use arbitrary
    // stderr or echoed message text as proof that the sender refused.
    if (result.code !== null && isObject(out) && out.ok !== true && out.status !== "status_unknown"
        && (out.request_id === undefined || out.request_id === id)) {
      const reason = isObject(out.error) ? out.error.code : out.reason;
      const state = out.submission_state;
      if (state === undefined || state === "not_submitted") {
        if (reason === "wechat_in_foreground") throw await front();
        const rejected = out.status === "send_failed" && out.sent === false && out.submitted === undefined
          && typeof reason === "string" && ["invalid_send_request", "invalid_expected_account", "send_account_mismatch",
            "send_resource_budget_refused", "native_mentions_unsupported", "mention_membership_refused"].includes(reason);
        if (rejected || reason === "invalid_arguments" || reason === "invalid_args" || (state === "not_submitted" && out.submitted === false))
          throw new NotSent("Not sent. WeChat refused the request before submission. Request " + id);
      }
    }
    throw Error("Unconfirmed send" + (code ? " (" + code + ")" : "") + ". It may have gone out: read the chat before sending again. Request " + id);
  }
  /** Under "cover all": direct chats with something new, where the user has written before. */
  async discover(since: number): Promise<Target[]> {
    const found: Target[] = [];
    for (const s of await this.sessions("person")) {
      if (s.at * 1000 < since) continue;
      try {
        if (!(await this.talked(s))) continue;
        this.failed.delete(s.chat);
      } catch (error) {
        if (later(error)) throw error; // it is not this chat: none of them may be passed over
        // Try again next round, so that no message is lost; one chat that never opens must not stop the others.
        const n = (this.failed.get(s.chat) ?? 0) + 1;
        this.failed.set(s.chat, n);
        if (n < TRIES) throw error;
        continue;
      }
      found.push({ scope: s.scope, chat: s.chat, name: s.name, peer: s.peer, since });
    }
    return found;
  }
  /** Before a draft is written and before it is sent: still the same account? */
  async membership(): Promise<void> {
    if (this.identity() !== this.owner) { this.switched = true; throw Error("WeChat account changed"); }
  }
  async get(): Promise<never> { throw Error("Not available in WeChat"); }
  async self(): Promise<never> { throw Error("Not available in WeChat"); }
}

/** What became of an answer to a comment. unknown: wechat-use took the request and cannot say. Whatever is not clear is unsure. */
function answerOf(r: { code: number | null; stdout: string }, id: string): "sent" | "failed" | "gone" | "unsupported" | "unknown" | "unsure" {
  let out: unknown;
  try { out = JSON.parse(r.stdout); } catch { return r.code === 2 && r.stdout.trim() === "" ? "failed" : "unsure"; } // 2 without a word: it did not take the options
  if (!isObject(out) || (out.request_id !== undefined && out.request_id !== id)) return "unsure";
  // Only a receipt for this request proves delivery or permits a status lookup.
  if (out.state !== undefined && out.request_id !== id) return "unsure";
  if (out.state === "sent" && r.code === 0) return "sent";
  if (out.state === "unknown" && r.code === 3) return "unknown";
  if (out.state === undefined && out.ok === false && r.code !== null && out.exit_code === r.code) return "failed"; // no longer allowed to run
  if (out.state !== "not_sent" || r.code !== 2) return "unsure";
  const why = String(out.reason);
  return why === "sns_action_unsupported" ? "unsupported" : ["sns_post_not_found", "sns_post_not_yours", "sns_comment_not_found", "sns_comment_is_yours"].includes(why) ? "gone" : "failed";
}
/** A text without what WeChat may change about it. */
const print = (text: string): string => String(Bun.hash(text.replace(/\s+/g, "")));

// Read only the foreground bundle. setup --json cannot select a second account.
function frontBundle(): string | undefined {
  if (process.platform !== "darwin") return;
  const read = (...args: string[]) => Bun.spawnSync(["/usr/bin/lsappinfo", ...args], { timeout: 1000, stderr: "ignore" }).stdout.toString();
  try {
    const front = read("front").trim();
    if (!front.startsWith("ASN:")) return;
    return /bundleID="([^"]+)"/i.exec(read("info", "-only", "bundleID", front))?.[1];
  } catch { return; } // wechat-use retains its own foreground guard
}

export class WechatDesk extends Desk {
  override app = "wechat" as const;
  constructor(public override api: WechatApi, dir = join(home(), api.account ? "wechat~" + api.account : "wechat")) {
    super(api, dir);
    this.acct = api.account;
    api.before = () => this.plan()?.owner ?? "";
    api.ours = (text) => this.ours().includes(print(text));
    api.stepBack = () => this.stepBack();
    api.wrote = (text) => { this.set("ours", [...this.ours().filter((x) => x !== print(text)), print(text)].slice(-1000)); };
  }
  override holds(chat: string): boolean { return splitChat(chat).account === this.acct; }
  override get readsAs(): string { return this.api.pin; }
  /** There are two accounts, or one again: which this one is, and what the user calls it. */
  named(list: readonly Account[], first?: Account): void {
    const me = this.acct ? list.find((a) => a.id === this.acct) ?? { id: this.acct, alias: "" } : first;
    if (!this.acct) {
      this.api.pin = first?.id ?? "";
      if ((this.get<string | null>(FIRST) ?? "") !== this.api.pin) this.set(FIRST, this.api.pin || null);
    }
    this.label = me && (this.acct || list.length > 1) ? title(me) : "";
    this.bundle = list.find(a => a.id === me?.id)?.bundle ?? (this.acct ? undefined : ORIGINAL);
    this.api.copy = this.bundle === undefined || this.bundle === ORIGINAL ? "" : this.bundle;
  }
  bundle: string | undefined = ORIGINAL;
  front = frontBundle;
  waitForWindow = () => Bun.sleep(2000);
  /** Somebody is at this Mac. */
  here = () => atMac(this.exec);
  /** Its window stayed in front when the user left: the Finder comes before it. While they are there the window is theirs. */
  async stepBack(): Promise<void> {
    if (this.bundle !== undefined && this.front() === this.bundle && !(await this.here())) await this.exec("/usr/bin/open", "-b", "com.apple.finder");
  }

  // Wait before the first send, outside the quota transaction. No replay of a request.
  async waitBeforeSay(chat: string) {
    const bundle = this.bundle;
    if (!bundle || this.front() !== bundle) return;
    const session = this.get("session:" + chat), plan = this.plan();
    const target = plan?.targets[chat] ?? this.rooms().find(r => r.target.chat === chat)?.target;
    if (!session || !target || !plan || !this.available(plan, target) || this.trial())
      throw new NotSent("Not sent. Check that this WeChat session still covers the chat");
    this.api.owner = plan.owner;
    const snapshot = async () => {
      const messages = await this.api.past(chat, 5);
      if (!messages[0]?.message_id) throw new NotSent("Not sent. Could not verify the latest WeChat message");
      return JSON.stringify(messages.map(m => [m.message_id, m.sender?.id, m.content, m.deleted]));
    };
    const before = await snapshot();
    await this.stepBack().catch(() => {});
    for (let i = 0; i < 15; i++) {
      await this.waitForWindow();
      const front = this.front();
      if (!front || front === bundle) continue;
      if (before !== await snapshot()) throw new NotSent("Not sent. WeChat conversation changed while waiting. Read it again");
      if (this.plan()?.owner !== plan.owner || !this.available(plan, target) || this.trial() ||
          JSON.stringify(session) !== JSON.stringify(this.get("session:" + chat)))
        throw new NotSent("Not sent. WeChat coverage or session changed while waiting");
      return;
    }
    throw new NotSent("Not sent. Switch away from the dedicated WeChat window and check the chat before sending (wechat_in_foreground)");
  }
  readonly hears = false;
  own(): Promise<OwnChat | null> { return this.api.ownChat(); }
  override fromHere(chat: string, m: LarkMessage): boolean { return super.fromHere(chat, m) || this.ours().includes(print(m.content ?? "")); }
  private ours(): string[] { return this.get<string[] | null>("ours") ?? []; }
  /** Where people are noted; without it a draft knows nothing about them. */
  main?: Desk;
  /** The private side, in direct chats only: in a group it is nobody's business. */
  override behind(t: Pick<Target, "chat">, _who: string) { return this.main && !t.chat.endsWith("@chatroom") ? behindPrivately(this.main, t.chat) : undefined; }
  override knows(t: Target, writers: ReadonlySet<string> = new Set(), about = "", at = Date.now()): string { return this.main ? (t.scope === "person" ? privately(this.main, t.peer ?? t.chat) : "") + restingBeside(this.main, "wechat", t, writers, about, at) + pronounPrompt(this.main.db, "wechat", about) + hereNow(this, t, about, writers, at) + heardHere(this.main, "wechat", { chat: t.chat, ...(t.scope === "person" ? { peer: t.peer ?? t.chat } : {}) }, about, at) : ""; }
  override left(t: Pick<Target, "chat" | "peer">) { return this.main ? absentBeside(this.main, "wechat", t) : []; }
  /** Reads the chats of those the user named for it, beside the answers. */
  study(main: Desk): Promise<number> {
    return study(this, main, () => {
      if (!this.api.owner) this.ready();
      const api = this.api, behind = <T>(work: () => Promise<T>) => api.aside(work, () => this.rooms().some((r) => r.run));
      return { past: (c, n) => behind(() => api.past(c, n)), get owner() { return api.owner; }, ours: (text) => this.ours().includes(print(text)),
        remarks: (c) => behind(() => api.remarks(c)), older: (c, at) => behind(() => api.older(c, at)), spoken: (c, from, to) => behind(() => api.spoken(c, from, to)), group: (c) => behind(() => api.past(c, DEEP)), size: (c) => behind(() => api.size(c)), commonGroups: (c) => behind(() => api.commonGroups(c)), title: async (c) => (await behind(() => api.recent("group"))).find((t) => t.chat === c)?.name ?? "",
        ready: (since, ms) => catchUp(main.db, since, undefined, ms), cut: (c, rows) => sessionsSince(main.db, splitChat(c).chat, rows.flatMap((m) => { const at = messageTime(m); return m.sender?.id === api.owner && at !== null ? [{ at, text: m.content ?? "" }] : []; }), this.wake().watches.filter((w) => w.chat === c).reduce<number | undefined>((a, w) => Math.min(a ?? w.created, w.created), undefined)) };
    }, () => this.api.aside(() => this.api.times()), () => this.api.aside(() => this.api.rooms()));
  }
  /** For the daily report: the chats that the user named or handed over, whole, where on-call answered in that time. */
  async said(main: Desk, from: number, to: number): Promise<Word[]> {
    if ((this.get("paused") ?? null) !== null) return [];
    if (!this.api.owner) this.ready();
    const chats = new Map<string, string>(friends(main).filter((f) => !f.auto && this.holds(f.chat)).map((f) => [f.chat, f.name])), ours = new Set(this.ours()), out: Word[] = [];
    for (const t of Object.values((this.plan()?.targets ?? {}) as Record<string, Target>)) chats.set(t.chat, t.name);
    for (const [chat, name] of chats) {
      const direct = !chat.endsWith("@chatroom"), rows = await this.api.past(chat, 300);
      const words = rows.flatMap((m): Word[] => {
        const at = messageTime(m), mine = m.sender?.id === this.api.owner, text = m.content ?? "";
        if (at === null || at < from || at >= to || m.msg_type !== "text" || text === "") return [];
        const who = direct ? "wechat:" + chat : mine ? "" : "wechat:" + (m.sender?.id ?? "");
        return [{ app: "wechat", chat, where: name, direct, id: String(m.message_id), at, who, name: direct ? name : mine ? "" : m.sender?.name ?? "", text, mine, agent: mine && (m.marked === true || ours.has(print(text))), ...(circleOf(main, "wechat:" + chat) === "life" ? { life: true } : {}) }];
      });
      if (words.some((w) => w.agent)) out.push(...words);
    }
    return out;
  }
  /** What the user typed themselves in the chats they named, for `style`. */
  override style(main: Desk): StyleSource {
    const ours = new Set(this.ours());
    return sideStyle(this, main, { isChat: (id) => WECHAT_CHAT_RE.test(id) && this.holds(id), ours: (m) => ours.has(print(m.content ?? "")), past: async (chat, since) => { const messages = await this.api.past(chat, 500); return { messages, complete: messages.length < 500 || messages.some((m) => (messageTime(m) ?? since) < since) }; } });
  }
  override wake() { const s = withoutClosed(readState(process.env, WECHAT_CHAT)); return s.watches.every((w) => this.holds(w.chat)) ? s : { ...s, watches: s.watches.filter((w) => this.holds(w.chat)) }; }
  protected override wakes() { return WECHAT_CHAT; }
  override leaveChat(chat: string): boolean { return stopWaiting(this.app, chat); }
  protected override endWatches(chat: string): void { this.leaveChat(chat); }
  override async candidates(scope: Target["scope"], _token?: string, every = false) {
    const skip = new Set(every ? [] : this.status().coverage.separate.map((x) => x.chat));
    return { items: (await this.api.recent(scope)).filter((t) => !skip.has(t.chat)) };
  }
  override search(scope: Target["scope"], query: string) { return this.api.search(scope, query); }
  /** Start on standby; another account signed in starts over, so nobody is answered from the wrong one. */
  override ready(owner = this.api.identity()): void {
    const p = this.plan();
    if (this.acct && owner !== this.acct) throw closed(); // never the plan of one for the other
    this.api.owner = owner;
    this.api.switched = false;
    if (p?.owner === owner) return;
    // What the user switched off stays off, also when they sign in to this account again.
    const shut = shutOf(p);
    for (const r of this.rooms()) if (r.run) this.set("cancel:" + r.run, true);
    this.db.exec("delete from local where k glob 'room:*' or k glob 'alert:*' or k glob 'open:*' or k in ('paused','selected')");
    this.set("plan", { owner, epoch: randomUUID(), allSince: 0, targets: {}, excluded: shut.map((t) => t.chat), exceptions: Object.fromEntries(shut.map((t) => [t.chat, t])) });
  }
  /** The status, which is worth showing without WeChat too: `error` then says why. */
  checked() {
    try { this.ready(); } catch (e) {
      // The receiver knows more: whether WeChat is being opened or waits for a sign-in.
      const known = e instanceof WechatTrouble && e.closed && Date.now() - (this.get<number>("heartbeat") ?? 0) < 60_000 ? this.get<string>("error") : null;
      return { ...this.status(), error: known || reasonOf(e, localeOf(this.get("locale"))) };
    }
    return this.status();
  }
  /** WeChat is closed or not signed in while somebody is covered: open it, or ask the user once to sign in. */
  private async revive(main: Desk, since: number): Promise<string | undefined> {
    const p = this.plan() as ReturnType<Desk["plan"]> | undefined, lang = localeOf(main.get("locale"));
    if (!p || (!p.allSince && Object.keys(p.targets).length === 0)) return undefined;
    const running = await this.api.running();
    if (running === false) {
      if (!this.get("held") && Date.now() - (this.get<number>("opened") ?? 0) < REOPEN_MS) return undefined;
      this.set("held", null);
      this.set("opened", Date.now());
      return (await this.api.open()) ? setup[lang].wechatOpening : undefined;
    }
    if (!running) return undefined;
    const owner = main.me();
    if (!this.get("asked-login") && Date.now() - Math.max(since, this.get<number>("opened") ?? 0) > LOGIN_MS) {
      this.set("asked-login", true);
      main.set("alert:wechat:" + joinChat(this.acct, "login"), { text: setup[lang].wechatLogin, name: this.called(lang), id: randomUUID(), owner });
    }
    return setup[lang].wechatLogin;
  }
  /** Groups chosen before stay covered. */
  override coverAll(at = Date.now()): void {
    const before = this.plan();
    this.replan((p) => ({ allSince: at, targets: Object.fromEntries(Object.entries(p.targets).filter(([, t]) => t.scope === "group").map(([k, t]) => [k, { ...t, since: at }])) }), "start",
      () => { if (!before.allSince) this.set("selected", before.targets); this.set("paused", null); });
  }
  override async command(line: string, by: "user" | "session" = "user") {
    this.ready();
    const text = line.replace(/(整个|全部|所有|全|all\s+)?\s*(?:微信|wechat)$/i, "$1IM");
    const request = intent(text);
    if (request.action === "start" && request.scope === "all") { this.coverAll(); return this.status(); }
    return super.command(text, by);
  }
  /** One round. Alerts go to the user like those of Lark: through the main desk. */
  async round(main: Desk): Promise<void> {
    this.set("heartbeat", Date.now());
    try {
      // Who is signed in is remembered for a minute, while nothing new is read. A draft and everything that sends ask WeChat again.
      if (this.api.switched) this.account = undefined;
      const known = this.account;
      // The whole service waits for whatever is asked directly, and wechat-use can hang.
      const me = this.lately() ? undefined : await this.api.signedInAs();
      if (me === undefined || this.signedIn(() => me)) this.api.owner = this.plan().owner;
      else this.ready(me);
      this.api.sure = known === undefined || this.account !== known;
      this.set("locale", localeOf(main.get("locale")));
      const p = this.plan();
      const busy = this.db.query("select 1 from local where k glob 'cancel:*' limit 1").get();
      if (busy || p.allSince > 0 || Object.keys(p.targets).length > 0 || this.rooms().some((r) => r.run)) await this.tick();
      this.set("lastPoll", Date.now());
      this.set("error", null);
      this.set("failing", null);
      this.set("asked-login", null);
      this.set("held", null);
    } catch (e) {
      this.account = undefined;
      let text = reasonOf(e, localeOf(main.get("locale")));
      if (maintenance()) {
        // It is opened as soon as that is over, and the time until then is nobody's fault.
        this.set("held", true);
        this.set("failing", null);
        this.set("error", setup[localeOf(main.get("locale"))].wechatHeld);
      } else if (UNCONFIRMED.test(text)) this.set("lastPoll", Date.now()); // quiet, as far as anybody can tell: read again next round
      else {
        // A short gap in reading is not an outage: only say so when it lasts. Counted from the first failed round, as
        // lastPoll also moves on when only some chats could be read.
        const since = this.get<number>("failing") ?? Date.now();
        this.set("failing", since);
        if (e instanceof WechatTrouble && e.closed) text = (await this.revive(main, since).catch(() => undefined)) ?? text;
        if (!BUSY.test(text) || Date.now() - since > BUSY_MS) this.set("error", text);
        const p = this.plan() as ReturnType<Desk["plan"]> | undefined;
        if (p && (p.allSince > 0 || Object.keys(p.targets).length > 0)) {
          if (Date.now() - since >= TROUBLE_MS) lately(text === setup[localeOf(main.get("locale"))].wechatLogin ? "login" : "read");
          sayTrouble(this, main, since, localeOf(main.get("locale")));
        }
      }
    }
    this.observe(!this.get("error"));
    for (const { k, v } of this.db.query("select k,v from local where k glob 'alert:*' and v!='null' order by rowid").all() as { k: string; v: string }[]) {
      const a = JSON.parse(v) as { name: string; why?: string; wants?: { asked: string } }, owner = main.me();
      const settled = await this.settled(k.slice(6), a);
      if (!settled) main.set("alert:wechat:" + k.slice(6), { ...a, name: this.called(localeOf(main.get("locale"))) + " " + a.name, owner });
      this.db.run("delete from local where k=? and v=?", [k, v]);
    }
    this.db.run("delete from events where at<?", [Date.now() - 7 * 86400000]);
    tidyTraces(this, Date.now());
  }
  /** The desk of another account, beside this one. */
  sibling(bin: string, account: string): WechatDesk { return new WechatDesk(new WechatApi(bin, undefined, undefined, undefined, undefined, account)); }
  /** Runs beside the Lark receiver, which holds the service lock. */
  async follow(main: Desk): Promise<void> {
    void (async () => { while (!main.stopping) { let next = STUDY_MS; try { if (!this.api.owner) this.ready(await this.api.signedInAs()); next = await this.study(main); } catch { /* next time */ } await Bun.sleep(next); } })();
    while (!main.stopping) {
      await this.round(main);
      await Bun.sleep(this.get("error") ? 15_000 : this.rooms().some((r) => r.run) ? 1_800 : 4_500);
    }
  }
}

/** One for each account, the first one first. None where wechat-use is not installed. later: without asking wechat-use for the
 * accounts, which can hang; a second one is found by moreWechats(). */
export function wechatDesks(later = false, env: NodeJS.ProcessEnv = process.env): WechatDesk[] {
  const bin = process.platform === "darwin" ? wechatCliPath(env) : null;
  if (bin === null) return [];
  const one = new WechatDesk(new WechatApi(bin));
  if (later) return [one];
  let list: Account[];
  try { list = toName(invoke(bin, ["accounts", "--json"], undefined, undefined, undefined, LOOK_MS)); } catch { return [one]; } // looked at again while it runs
  const first = firstOf(list, one.plan()?.owner);
  one.named(list, first);
  return [one, ...beside(one, list, first, bin)];
}
const beside = (one: WechatDesk, list: readonly Account[], first: Account | undefined, bin: string): WechatDesk[] => list.filter((a) => a.id !== first?.id).map((a) => {
  const d = one.sibling(bin, a.id);
  d.named(list, first);
  return d;
});
/** Accounts that were added while this runs. Looks at most twice a minute. */
export async function moreWechats(main: Desk): Promise<WechatDesk[]> {
  const desks = main.others.filter((d): d is WechatDesk => d instanceof WechatDesk), one = desks.find((d) => d.acct === "");
  if (!one) return [];
  const { list } = await one.api.accounts(), first = list.length > 0 ? firstOf(list, one.plan()?.owner) : undefined;
  for (const d of desks) if (list.length > 0 || d === one) d.named(list, first);
  return beside(one, list.filter((a) => !desks.some((d) => d.acct === a.id)), first, one.api.bin);
}

/** With two accounts: the one that --account names or the chat belongs to. Only looking works without either. */
export function chosen(desks: readonly WechatDesk[], given: readonly string[]): { desk: WechatDesk; args: string[] } {
  const at = given.indexOf("--account"), name = at < 0 ? "" : given[at + 1] ?? "", args = at < 0 ? [...given] : given.filter((_, i) => i !== at && i !== at + 1);
  const w = accountWords[detectLang()], all = desks.map((d) => ({ id: d.api.pin || d.acct, alias: d.label }));
  if (at >= 0) {
    const hits = desks.filter((d, i) => all[i]!.id === name || d.label === name);
    if (hits.length !== 1) throw Error(name === "" || hits.length > 1 ? w.which(all) : w.unknown(name));
    return { desk: hits[0]!, args };
  }
  // The place of the chat in the commands that take one. A text may look like anything.
  const chat = ["say", "note", "voice", "limit"].includes(args[0] ?? "") ? args[1] : args[0] === "followup" && args[1] === "add" ? args[2] : undefined, plain = chat !== undefined && WECHAT_CHAT_RE.test(chat);
  if (plain) {
    const desk = desks.find((d) => d.holds(chat));
    if (!desk) throw Error(w.unknown(splitChat(chat).account));
    return { desk, args };
  }
  if (desks.length > 1 && !["", "status", "trusted"].includes(args[0] ?? "")) throw Error(w.which(all));
  return { desk: desks[0]!, args };
}

/** `shikigami wechat oncall …` */
export async function wechatOncall(given: string[], session?: (explicit?: string) => string, desks = wechatDesks()): Promise<void> {
  process.umask(0o077);
  if (desks.length === 0) throw Error(sendMessages(detectLang()).wechatOncall);
  const { desk, args } = chosen(desks, given), [op, ...rest] = args;
  if (op === "note") return note(desk, rest, session);
  if (op === "voice") return chatVoice(desk, rest, session);
  if (op === "away") { desk.ready(); return away(new Desk(), rest, receiverRunning, session, Date.now(), desk); }
  if (op === "free") { desk.ready(); return free(new Desk(), rest, Date.now(), desk); }
  if (op === "followup") { desk.main ??= new Desk(); if (receiverRunning()) desk.ready(); return followup(desk, rest, receiverRunning, session); }
  if (op === "limit") {
    const [chat, value] = rest;
    if (!chat || rest.length > 2 || !WECHAT_CHAT_RE.test(chat) || !chat.endsWith("@chatroom") || !desk.holds(chat))
      throw Error("limit <group@chatroom> [1-60|default]");
    const { groupLimit, changeLimit, limitRisk } = await import("./lark/wechat-limit.ts");
    if (value !== undefined) changeLimit(desk, chat, value, session);
    if (value !== undefined && groupLimit(desk, chat) > 10) console.error(limitRisk[detectLang()]);
    return console.log(JSON.stringify({ chat, perHour: groupLimit(desk, chat) }));
  }
  if (op === "trusted") return trusted(desk, rest);
  if (op === "delegate") { desk.main ??= new Desk(); desk.ready(); return sideDelegate(desk, desk.main, rest, () => { if (!session) throw Error("Only for a session"); return session(); }); }
  if (op === "memory") { desk.ready(); return memory(desk, rest, new Desk(), session); }
  if (op === "trial") { desk.ready(); return trial(desk, rest); }
  if (op === "style") { desk.ready(); return sideStyleCommand(desk.style(desk.main ?? new Desk()), rest); }
  if (op === "say") {
    const agreed = rest.length > 2 && rest.at(-1) === "--agreed";
    if (agreed) rest.pop();
    const given = new Map<string, string>();
    for (let i = 2; i < rest.length; i += 2) if (["--mention", "--to"].includes(rest[i]!) && !given.has(rest[i]!)) given.set(rest[i]!, rest[i + 1] ?? ""); else given.set("", "");
    const mention = given.get("--mention"), to = given.get("--to");
    if (rest.length < 2 || given.has("") || (mention !== undefined && !validMember(mention)) || (to !== undefined && !WECHAT_MESSAGE_RE.test(to)) || (given.size > 0 && !rest[0]!.endsWith("@chatroom")))
      throw Error("say <chat> <text> [--to <id of the message it answers>] [--mention <wxid>] [--agreed]");
    await desk.waitBeforeSay(rest[0]!);
    return say(desk, rest[0]!, rest[1]!, agreed, mention, to);
  }
  if ((!op || op === "status") && desks.length > 1 && given.length === args.length) return console.log(JSON.stringify({ ...desk.checked(), account: desk.api.pin, alias: desk.label, others: desks.filter((d) => d !== desk).map((d) => ({ account: d.acct, alias: d.label, ...d.checked() })) }));
  if (!op || op === "status") return console.log(JSON.stringify(desk.checked()));
  console.log(JSON.stringify(await desk.command(args.join(" "), ownTerminal(session) ? "user" : "session")));
}
