// How often is lark-cli started in a minute, and what for? The poller and the on-call service run against an invented
// Lark on a clock of its own: no process, no network, the same numbers every time. An answer takes no time here, so real
// numbers are lower. test/lark-calls.test.ts prints the table. To compare with an older version, copy both files into its tree.
import { setSystemTime } from "bun:test";
import { join } from "node:path";
import { ChatActivity } from "../src/platforms/lark/activity.ts";
import { larkMessages } from "../src/platforms/lark/i18n.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { pollAsks } from "../src/platforms/lark/oncall-ask.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { partyNoteText } from "../src/platforms/lark/party/cli.ts";
import { joinParty, pollParty } from "../src/platforms/lark/party/party.ts";
import { pollOnce, readState, registerWatch } from "../src/wake.ts";
import { pace, pause } from "../src/wake-cli.ts";
import { tempDir } from "./tmp";

export const ME = "ou_me", MIN = 60_000, HOUR = 60 * MIN;
export type Said = { chat: string; id: string; at: number; by?: string; text?: string; reply_to?: string };
export type Call = { at: number; why: string; args: readonly string[] };
const pad = (n: number) => String(n).padStart(2, "0");
/** As lark-cli prints it: local time, to the minute. */
export const minute = (at: number) => { const d = new Date(at); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };

/** What a call is for, from its arguments. */
export function why(args: readonly string[]): string {
  const [area, what] = args, has = (x: string) => args.includes(x);
  if (what === "+chat-list") return "list of chats";
  if (area === "auth") return "who is logged in";
  if (what === "reactions") return "reactions";
  if (what === "+chat-messages-list") return has("--user-id") ? "notes to self" : has("--page-all") ? (args[args.indexOf("--chat-id") + 1]!.startsWith("oc_watch") ? "answers waited for" : "new messages in groups") : "topics";
  return what === "+messages-mget" ? "topics of watched messages" : String(what);
}

export class Lark {
  calls: Call[] = [];
  said: Said[] = [];
  /** Chats of the user that nobody follows. */
  others: string[] = [];
  reactions: { reaction_type: { emoji_type: string }; operator: { operator_id: string; operator_type: string } }[] = [];
  note(args: readonly string[]) { this.calls.push({ at: Date.now(), why: why(args), args }); }
  /** Takes the place of lark-cli. */
  run = async (args: readonly string[]) => {
    this.note(args);
    const value = (name: string) => args[args.indexOf(name) + 1]!, ok = (data: object) => ({ code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data }) });
    if (args[1] === "reactions") return ok({ items: this.reactions, has_more: false });
    if (args[1] === "+messages-mget") return ok({ messages: [] });
    if (args[1] === "chats") return ok({ chat_mode: "group", name: "Group" });
    if (args[1] === "+chat-list") {
      const last = new Map(this.others.map((chat) => [chat, 0]));
      for (const m of this.said) if (m.at <= Date.now()) last.set(m.chat, Math.max(last.get(m.chat) ?? 0, m.at));
      return ok({ chats: [...last].sort((a, b) => b[1] - a[1]).map(([chat_id]) => ({ chat_id })), has_more: false });
    }
    if (args[1] !== "+chat-messages-list") return ok({ message_id: "om_new" + this.calls.length });
    const chat = args.includes("--user-id") ? "oc_self" : value("--chat-id"), from = args.includes("--start") ? Date.parse(value("--start")) : 0;
    const messages = this.said.filter((m) => m.chat === chat).map((m, i) => ({
      message_id: m.id, chat_id: chat, message_position: String(i + 1), msg_type: "text", content: m.text ?? "hello", create_time: minute(m.at), time: m.at, reply_to: m.reply_to,
      sender: { id: m.by ?? "ou_other", name: "Other", sender_type: "user" } })).filter((m) => m.time <= Date.now() && Math.floor(m.time / MIN) * MIN >= from - MIN).map(({ time: _, ...m }) => m);
    return ok({ messages: value("--order") === "desc" ? messages.reverse() : messages, has_more: false });
  };
}

export type Setup = {
  groups: number;
  /** So many of them get a message every minute that wakes a session. */
  busy?: number;
  /** Messages whose answers are waited for, asked yesterday. */
  watched?: number;
  /** Chats nobody follows, with a message in one of them every ten seconds. */
  others?: number;
  /** A request to the user from yesterday, and an old menu. */
  asked?: boolean;
};
/** One minute, after ten minutes to settle down: calls by what they are for. */
export async function callsInAMinute(setup: Setup): Promise<Record<string, number>> {
  const start = new Date(2026, 11, 24, 12).getTime(), old = start - 24 * HOUR, env = { ...process.env, OCS_HOME: tempDir("calls-") }, lark = new Lark(), before = process.env.OCS_HOME;
  process.env.OCS_HOME = env.OCS_HOME;
  setSystemTime(old);
  const chats = Array.from({ length: setup.groups }, (_, i) => "oc_group" + pad(i));
  for (const chat of chats) { lark.said.push({ chat, id: "om_old_" + chat.slice(3), at: old - HOUR }); joinParty({ chat, owner: "claude-aaaa0001", cursor: 1, tenant: null, all: true, keep: true }, env, old); }
  for (let i = 0; i < (setup.watched ?? 0); i++) registerWatch({ id: "om_asked" + i, chat: "oc_watch" + i, as: "user", owner: "claude-aaaa0001", ttlMs: 7 * 24 * HOUR, chatWide: false, position: 1 }, env, old);
  for (const chat of chats.slice(0, setup.busy ?? 0)) for (let m = -15; m < 12; m++) lark.said.push({ chat, id: "om_" + chat.slice(3) + "_" + (m + 15), at: start + m * MIN });
  for (let i = 0; i < (setup.others ? 80 : 0); i++) lark.said.push({ chat: "oc_other" + (i * 7 % setup.others!), id: "om_other" + i, at: start - 2 * MIN + i * 10_000 });
  lark.said.push({ chat: "oc_self", id: "om_note", at: old - HOUR, by: ME });
  const api = new OncallApi(ME);
  api.run = lark.run as typeof api.run;
  api.identity = () => { lark.note(["auth", "status"]); return ME; };
  const desk = new Desk(api, join(env.OCS_HOME, "oncall"));
  desk.exec = async () => null;
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("self", "oc_self");
  desk.set("lastSelf", "om_note");
  if (setup.asked) {
    desk.set("ask:a", { id: "a", owner: "claude-aaaa0001", text: "x", at: old, state: "open", message: "om_ask" });
    desk.set("menu", { id: "om_menu", owner: ME, epoch: "one", lang: "en", at: old, options: [["Pin", "Menu", { kind: "home" }]] });
    lark.reactions = [{ reaction_type: { emoji_type: "Pin" }, operator: { operator_id: ME, operator_type: "user" } }];
  }
  let heard = old, full = 0;
  const activity = new ChatActivity();
  const L = larkMessages("en"), deliver = async () => 0, log = () => {};
  const poller = async () => {
    const at = Date.now(), due = at - full >= 20_000;
    if (due) full = at;
    const one = await pollOnce({ env, run: lark.run, full: due, activity, now: Date.now, log, selfIds: { user: ME }, deliver, text: L });
    const two = await pollParty({ env, run: lark.run, full: due, activity, now: Date.now, log, selfUser: ME, deliver, text: partyNoteText("en") });
    if (one.delivered + two.delivered > 0) heard = at;
    return pause(pace(5, at - heard), 0, []);
  };
  const round = async () => {
    // Before v0.42.0 these steps stood in the service's loop.
    if (desk.attend) await desk.attend();
    else { api.identity(); await desk.control(); await desk.alerts(); await pollAsks(desk); }
    return 4500;
  };
  const jobs = [poller, round, async () => { await desk.tick(); return 4500; }].map((work) => ({ work, at: start }));
  try {
    for (;;) {
      const next = jobs.reduce((a, b) => (b.at < a.at ? b : a));
      if (next.at >= start + 11 * MIN) break;
      setSystemTime(next.at);
      next.at += await next.work();
    }
    if (setup.groups > 0 && readState(env).watches.length !== (setup.watched ?? 0)) throw Error("A watch was lost");
  } finally {
    setSystemTime();
    desk.db.close();
    if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before;
  }
  const count: Record<string, number> = {};
  for (const c of lark.calls) if (c.at >= start + 10 * MIN) count[c.why] = (count[c.why] ?? 0) + 1;
  return count;
}
export const total = (count: Record<string, number>): number => Object.values(count).reduce((a, b) => a + b, 0);
