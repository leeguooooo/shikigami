// On-call for WeChat: the same receiver as Lark (lark/oncall.ts) with its own coverage and database. "Cover all"
// means direct chats in which the user has written before: not official accounts, not strangers. Groups are chosen one
// by one, because a WeChat account is in many groups that expect nothing from its owner.
import { APPS, detectLang, localeOf, type Locale } from "../i18n.ts";
import { sendMessages } from "../i18n-send.ts";
import { setup } from "./lark/oncall-setup.ts";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { invoke } from "../invoke.ts";
import { readState } from "../wake.ts";
import type { LarkMessage } from "./lark/chat.ts";
import { NotSent, Several, type DeskApi } from "./lark/oncall-api.ts";
import { intent, type Target } from "./lark/oncall-policy.ts";
import { note, say, trial, trusted, wakeSession } from "./lark/oncall-session.ts";
import { followup } from "./lark/followup.ts";
import { Desk, home, receiverRunning } from "./lark/oncall.ts";
import { cliRunner } from "./run.ts";
import type { CliRun } from "./types.ts";
import { WECHAT_CHAT, WECHAT_CHAT_RE, WECHAT_SELF, isObject, json, toWechatMessage, wechatCliPath } from "./wechat/chat.ts";

/** Accounts that are not a person. */
const SYSTEM = /^(?:gh_.*|filehelper|weixin|fmessage|medianote|floatbottle|newsapp|notifymessage|qqmail|tmessage)$/;
const PAGE = 50;
/** last_msg_type of links and cards: all that an official account sends. */
const LINK = 49;
const TRIES = 3;
/** wechat-use is refreshing its copy of the database; a few seconds later it reads again. */
const BUSY = /receive_unavailable/;
const BUSY_MS = 60_000;
/** The error code wechat-use names, such as receive_unavailable. */
const codeOf = (text: string) => /(?:错误码|详情|error)[：:]\s*([a-z]+(?:_[a-z]+)+)/.exec(text)?.[1] ?? /\b(wechat_in_foreground|receive_unavailable|dispatch_unavailable)\b/.exec(text)?.[1];
/**
 * wechat-use cannot tell whose WeChat this is: it is closed, or open and not signed in. The exit code does not say so,
 * a wrong option ends with 2 as well.
 */
const CLOSED = /live account identity unavailable|(?:专用|独立)微信[^，。\n]{0,12}(?:未启动|未运行|没有运行)|\b(?:wechat_not_running|managed_wechat_unavailable)\b/;
/** Why wechat-use gave up, for people: in the language of whoever reads it. */
export class WechatTrouble extends Error {
  constructor(readonly text: (l: Locale) => string, readonly closed = false) { super(text(detectLang())); }
}
const closed = () => new WechatTrouble((l) => setup[l].wechat, true);
/** After opening WeChat, leave it alone this long: it may be starting, or the user has quit it again. */
const REOPEN_MS = 30 * 60_000;
/** WeChat may sign in by itself after it starts; only then is it worth calling the user. */
const LOGIN_MS = 2 * 60_000;
/** From what a failed call printed: the JSON on stdout, or the lines on stderr. */
export function wechatTrouble(stdout: string, stderr: string): WechatTrouble {
  if (CLOSED.test(stdout + "\n" + stderr)) return closed();
  let said: unknown;
  try { said = (JSON.parse(stdout) as { error?: unknown }).error; } catch { /* stderr says it */ }
  const line = typeof said === "string" ? said : /详情[^：\n]*：\s*(.+)/.exec(stderr)?.[1] ?? stderr.trim().split("\n")[0]!.replace(/^错误：\s*/, "");
  const code = codeOf(stdout + "\n" + stderr), detail = (code && !line.includes(code) ? code + ", " : "") + (line.trim() || "no output");
  return new WechatTrouble((l) => setup[l].wechatTool(detail.slice(0, 120)));
}
const reasonOf = (e: unknown, l: Locale): string => (e instanceof WechatTrouble ? e.text(l) : e instanceof Error ? e.message.slice(0, 100) : "check WeChat");
type Session = Target & { at: number; type: unknown };

export class WechatApi implements DeskApi {
  owner = "";
  constructor(private bin: string, private run: CliRun = cliRunner(bin, process.env, 120_000), 
    /** Where a message would go, without sending one. */
    private rehearse = (chat: string): Record<string, unknown> => invoke(bin, ["send", "--text=x", "--wxid", chat, "--dry-run", "--json"], undefined, ([out, err]) => { throw wechatTrouble(out!, err!); }),
    private pause = 2_000,
    /** Opens an app behind the other windows. */
    private launch: (app: string) => boolean = (app) => Bun.spawnSync(["/usr/bin/open", "-g", app], { stdout: "ignore", stderr: "ignore" }).exitCode === 0) {}

  /** Is the WeChat that wechat-use works with running? Undefined when it does not say. */
  async running(): Promise<boolean | undefined> {
    const r = json(await this.run(["setup", "--json"])), service = r.ok && isObject(r.value) ? r.value.service : undefined;
    return isObject(service) && typeof service.wechat_running === "boolean" ? service.wechat_running : undefined;
  }
  /** Opens that WeChat, never the user's main one. */
  async open(): Promise<boolean> {
    const r = json(await this.run(["clone", "status", "--json"])), managed = r.ok && isObject(r.value) ? r.value.managed : undefined;
    const app = isObject(managed) ? managed.app_path : undefined;
    return typeof app === "string" && /^\/.+\.app\/?$/.test(app) && this.launch(app);
  }

  /** The account messages would go out from. `accounts` cannot tell: it also lists those signed in here before. */
  identity(): string {
    const { expected_account: me } = this.rehearse("filehelper");
    if (typeof me !== "string" || me === "") throw closed();
    return me;
  }
  private async rows(...args: string[]): Promise<Record<string, unknown>[]> {
    let r = json(await this.run([...args, "--json", "--no-images"]));
    for (let i = 1; !r.ok && BUSY.test(r.error.message) && i < TRIES; i++) {
      await Bun.sleep(this.pause);
      r = json(await this.run([...args, "--json", "--no-images"]));
    }
    if (!r.ok && CLOSED.test(r.error.message)) throw closed();
    if (!r.ok) throw Error("WeChat " + args[0] + " failed (" + (codeOf(r.error.message) ?? (r.error.type === "timeout" ? "timeout" : "exit " + r.error.exit)) + ")");
    const rows = Array.isArray(r.value) ? r.value : isObject(r.value) ? r.value.rows : undefined;
    if (!Array.isArray(rows)) throw Error("Invalid WeChat response");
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
  private async sessions(scope: Target["scope"]): Promise<Session[]> {
    const rows = await this.rows("sessions", "-n", "100", "--filter", scope === "group" ? "group" : "private");
    return rows.flatMap((x) => this.target(scope, x.username, x.display_name).map((t) => ({ ...t, at: Number(x.last_timestamp) || 0, type: x.last_msg_type })));
  }
  /** Those to choose from. Older official accounts have ids like people; they send links and never get an answer. */
  async recent(scope: Target["scope"]): Promise<Target[]> {
    const all = await this.sessions(scope), out: (Target | null)[] = all.map(({ at: _at, type: _type, ...t }) => t);
    const check = all.flatMap((s, i) => (scope === "person" && s.type === LINK ? [i] : []));
    const work = async () => { for (let i = check.shift(); i !== undefined; i = check.shift()) if (!(await this.talked(all[i]!).catch(() => false))) out[i] = null; };
    await Promise.all([work(), work(), work(), work()]);
    return out.filter((t) => t !== null);
  }
  /** Chats in which the user wrote, and those they did not as of the last message there. */
  private known = new Map<string, true | number>();
  private failed = new Map<string, number>();
  /** Did the user write in this chat, going by its last page? */
  private async talked(s: Session): Promise<boolean> {
    const seen = this.known.get(s.chat);
    if (seen === true || (seen !== undefined && seen === s.at)) return seen === true;
    const rows = await this.rows("history", s.chat, "--order", "desc", "-n", String(PAGE), "--no-transcribe");
    const own = rows.some((row) => toWechatMessage(row, s.chat)?.sender?.id === WECHAT_SELF);
    this.known.set(s.chat, own || s.at);
    return own;
  }
  private target(scope: Target["scope"], chat: unknown, name: unknown): Target[] {
    if (typeof chat !== "string" || typeof name !== "string" || name === "" || !WECHAT_CHAT_RE.test(chat) || SYSTEM.test(chat) || chat === this.owner) return [];
    if (chat.endsWith("@chatroom") !== (scope === "group")) return [];
    return [{ scope, chat, name, peer: scope === "person" ? chat : undefined, since: 0 }];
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
    const page = (seen && this.pages.get(t.chat)) || await this.rows("history", t.chat, "--order", "desc", "-n", String(PAGE), "--no-transcribe");
    this.pages.delete(t.chat);
    this.pages.set(t.chat, page);
    if (this.pages.size > 20) this.pages.delete(this.pages.keys().next().value!);
    const from = Math.ceil(t.since / 1000), rows = page.filter((row) => !(Number(row.create_time) < from));
    const messages = rows.flatMap((row) => {
      const m = toWechatMessage(row, t.chat);
      if (m === null) return [];
      const own = m.sender?.id === WECHAT_SELF;
      // A quoted reply is text too; stickers need no answer.
      const type = m.msg_type === "emoticon" ? "sticker" : isObject(row.refer) ? "text" : m.msg_type;
      return [{ ...m, msg_type: type, content: String(m.content).trim(), sender: { ...m.sender, id: own ? this.owner : m.sender?.id, sender_type: "user" } } as LarkMessage];
    });
    return { messages, has_more: rows.length >= PAGE };
  }
  async send(t: Target, _m: LarkMessage, body: string, id: string, guard: () => Promise<void>, mark: () => void): Promise<null> {
    await guard();
    this.check(t.chat);
    mark();
    await this.deliver(t.chat, body, id);
    // No message id comes back: the receiver finds the reply in the chat before it counts as delivered.
    return null;
  }
  async say(chat: string, text: string): Promise<void> {
    this.check(chat);
    await this.deliver(chat, text, randomUUID());
  }
  private check(chat: string): void {
    const to = this.rehearse(chat);
    if (!WECHAT_CHAT_RE.test(chat) || !this.owner || to.expected_account !== this.owner || to.resolved_wxid !== chat) { this.switched = true; throw Error("WeChat account or recipient changed"); }
  }
  private async deliver(chat: string, text: string, id: string): Promise<void> {
    const result = await this.run(["send", "--text=" + text, "--wxid", chat, "--request-id", id, "--json"]);
    let out: unknown;
    try { out = JSON.parse(result.stdout); } catch { /* judged by the exit code */ }
    // "submitted_unconfirmed" exits non-zero although the message usually went out.
    if (result.code === 0 || (isObject(out) && (out.submitted === true || out.sent === true))) return;
    const code = codeOf(result.stdout + "\n" + result.stderr);
    if (code === "wechat_in_foreground") throw new NotSent("Not sent: the WeChat window is in front. Switch to another window and send again (" + code + ")");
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

export class WechatDesk extends Desk {
  override app = "wechat" as const;
  constructor(public override api: WechatApi, dir = join(home(), "wechat")) { super(api, dir); }
  override wake() { return readState(process.env, WECHAT_CHAT); }
  override async candidates(scope: Target["scope"], _token?: string, every = false) {
    const skip = new Set(every ? [] : this.status().coverage.separate.map((x) => x.chat));
    return { items: (await this.api.recent(scope)).filter((t) => !skip.has(t.chat)) };
  }
  /** Start on standby; another account signed in starts over, so nobody is answered from the wrong one. */
  ready(): void {
    const owner = this.api.identity(), p = this.plan();
    this.api.owner = owner;
    this.api.switched = false;
    if (p?.owner === owner) return;
    for (const r of this.rooms()) if (r.run) this.set("cancel:" + r.run, true);
    this.db.exec("delete from local where k like 'room:%' or k like 'alert:%' or k like 'open:%' or k in ('paused','held-chats','selected')");
    this.set("plan", { owner, epoch: randomUUID(), allSince: 0, targets: {}, excluded: [] });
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
      if (Date.now() - (this.get<number>("opened") ?? 0) < REOPEN_MS) return undefined;
      this.set("opened", Date.now());
      return (await this.api.open()) ? setup[lang].wechatOpening : undefined;
    }
    if (!running) return undefined;
    const owner = main.plan()?.owner;
    if (owner && !this.get("asked-login") && Date.now() - Math.max(since, this.get<number>("opened") ?? 0) > LOGIN_MS) {
      this.set("asked-login", true);
      main.set("alert:wechat:login", { text: setup[lang].wechatLogin, name: APPS.wechat[lang], id: randomUUID(), owner });
    }
    return setup[lang].wechatLogin;
  }
  /** Groups chosen before stay covered. */
  override coverAll(at = Date.now()): void {
    const before = this.plan();
    this.replan((p) => ({ allSince: at, targets: Object.fromEntries(Object.entries(p.targets).filter(([, t]) => t.scope === "group").map(([k, t]) => [k, { ...t, since: at }])) }), "start",
      () => { if (!before.allSince) this.set("selected", before.targets); this.set("paused", null); });
  }
  override async command(line: string) {
    this.ready();
    const text = line.replace(/(整个|全部|所有|全|all\s+)?\s*(?:微信|wechat)$/i, "$1IM");
    const request = intent(text);
    if (request.action === "start" && request.scope === "all") { this.coverAll(); return this.status(); }
    return super.command(text);
  }
  /** One round. Alerts go to the user through Lark, like those of the Lark receiver. */
  async round(main: Desk): Promise<void> {
    this.set("heartbeat", Date.now());
    try {
      // Who is signed in is remembered for a minute, while nothing new is read. A draft and everything that sends ask WeChat again.
      if (this.api.switched) this.account = undefined;
      const known = this.account;
      if (this.signedIn()) this.api.owner = this.plan().owner;
      else this.ready();
      this.api.sure = known === undefined || this.account !== known;
      this.set("locale", localeOf(main.get("locale")));
      const p = this.plan();
      const busy = this.db.query("select 1 from local where k like 'cancel:%' limit 1").get();
      if (busy || p.allSince > 0 || Object.keys(p.targets).length > 0 || this.rooms().some((r) => r.run)) await this.tick();
      this.set("lastPoll", Date.now());
      this.set("error", null);
      this.set("failing", null);
      this.set("asked-login", null);
    } catch (e) {
      this.account = undefined;
      let text = reasonOf(e, localeOf(main.get("locale")));
      // A short gap in reading is not an outage: only say so when it lasts. Counted from the first failed round, as
      // lastPoll also moves on when only some chats could be read.
      const since = this.get<number>("failing") ?? Date.now();
      this.set("failing", since);
      if (e instanceof WechatTrouble && e.closed) text = (await this.revive(main, since).catch(() => undefined)) ?? text;
      if (!BUSY.test(text) || Date.now() - since > BUSY_MS) this.set("error", text);
    }
    this.observe(!this.get("error"));
    for (const { k, v } of this.db.query("select k,v from local where k like 'alert:%' and v!='null'").all() as { k: string; v: string }[]) {
      const a = JSON.parse(v) as { name: string; why?: string }, owner = main.plan()?.owner;
      const woken = (a.why === "open" || a.why === "look") && (await wakeSession(this, k.slice(6), a.name, a.why));
      if (owner && !woken) main.set("alert:wechat:" + k.slice(6), { ...a, name: APPS.wechat[localeOf(main.get("locale"))] + " " + a.name, owner });
      this.db.run("delete from local where k=? and v=?", [k, v]);
    }
    this.db.run("delete from events where at<?", [Date.now() - 7 * 86400000]);
  }
  /** Runs beside the Lark receiver, which holds the service lock. */
  async follow(main: Desk): Promise<void> {
    while (!main.stopping) {
      await this.round(main);
      await Bun.sleep(this.get("error") ? 15_000 : this.rooms().some((r) => r.run) ? 1_800 : 4_500);
    }
  }
}

/** Null where wechat-use is not installed. */
export function wechatDesk(env: NodeJS.ProcessEnv = process.env): WechatDesk | null {
  const bin = process.platform === "darwin" ? wechatCliPath(env) : null;
  return bin === null ? null : new WechatDesk(new WechatApi(bin));
}

/** `shikigami wechat oncall …` */
export async function wechatOncall(args: string[], session?: (explicit?: string) => string): Promise<void> {
  process.umask(0o077);
  const desk = wechatDesk();
  if (desk === null) throw Error(sendMessages(detectLang()).wechatOncall);
  const [op, ...rest] = args;
  if (op === "note") return note(desk, rest);
  if (op === "followup") { if (receiverRunning()) desk.ready(); return followup(desk, rest, receiverRunning, session); }
  if (op === "trusted") return trusted(desk, rest);
  if (op === "trial") { desk.ready(); return trial(desk, rest); }
  if (op === "say") {
    if (rest.length !== 2) throw Error("say <chat> <text>");
    return say(desk, rest[0]!, rest[1]!);
  }
  if (!op || op === "status") return console.log(JSON.stringify(desk.checked()));
  console.log(JSON.stringify(await desk.command(args.join(" "))));
}
