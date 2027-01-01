// What the user set for a chat holds for sessions that write there with `shikigami wechat|dingtalk send`, with Lark never connected.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { decide, openAsks } from "../src/platforms/lark/oncall-ask.ts";
import { setReview } from "../src/platforms/lark/know.ts";
import { setLeave } from "../src/platforms/lark/away.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { DINGTALK_CHAT } from "../src/platforms/dingtalk/chat.ts";
import { gate } from "../src/platforms/oncall-gate.ts";
import { SLACK_CHAT } from "../src/platforms/slack/chat.ts";
import type { CliResult } from "../src/platforms/types.ts";
import { TELEGRAM_CHAT } from "../src/platforms/telegram/chat.ts";
import { setMark } from "../src/mark.ts";
import { ME, WHATSAPP_CHAT } from "../src/platforms/whatsapp/chat.ts";
import { WECHAT_CHAT, WECHAT_SELF } from "../src/platforms/wechat/chat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const NOW = new Date(2026, 11, 30, 12).getTime(), OWNER = "claude-aaaa0001";
const ok = (x: unknown): CliResult => ({ code: 0, stdout: JSON.stringify(x), stderr: "" });
let own: { text: string; at: number }[], sender: string | undefined, known: boolean, calls: string[];
/** Each app with a program that is made up: the same rules, read from its own flags. */
const APPS = [
  { app: "wechat", P: WECHAT_CHAT, chat: "wxid_zhou1", me: WECHAT_SELF, args: (text: string) => ["--text", text, "--recipient", "小周"], run: async (a: readonly string[]) => {
    calls.push(a.join(" "));
    if (a[0] === "send") return a.includes("--dry-run") ? ok(known ? { resolved_wxid: "wxid_zhou1" } : {}) : { code: 1, stdout: "", stderr: "must not send" };
    return ok({ rows: own.map((m, i) => ({ server_id: String(1000 + i), create_time: m.at / 1000, sender_is_self: sender === undefined, sender_wxid: sender, message_content: m.text, message_kind: "text" })) });
  } },
  { app: "dingtalk", P: DINGTALK_CHAT, chat: "cidLin0123456789==", me: "openMe0001", args: (text: string) => ["--open-dingtalk-id", "openLin001", "--text", text], run: async (a: readonly string[]) => {
    calls.push(a.join(" "));
    if (a[1] === "conversation-info") return ok(known ? { result: { conversationInfo: { openConversationId: "cidLin0123456789==" } } } : { result: {} });
    if (a[1] === "+chat-messages") return ok({ messages: own.map((m, i) => ({ messageId: "msg00000" + i, conversationId: "cidLin0123456789==", senderId: sender ?? "openMe0001", text: m.text, messageType: "text", createTime: m.at })) });
    return { code: 1, stdout: "", stderr: "must not send" };
  } },
  { app: "slack", P: SLACK_CHAT, chat: "D0FAKEZHOU", me: "U0FAKEME01", args: (text: string) => ["--user", "U0FAKEZHOU", "--text", text], run: async (a: readonly string[]) => {
    calls.push(a.join(" "));
    if (a[0] === "conversations.open") return a.includes("prevent_creation=true") ? ok(known ? { ok: true, channel: { id: "D0FAKEZHOU" } } : { ok: false, error: "channel_not_found" }) : { code: 1, stdout: "", stderr: "must not open" };
    if (a[0] === "conversations.history") return ok({ ok: true, messages: own.map((m, i) => ({ type: "message", ts: (m.at / 1000).toFixed(3) + "00" + i, user: sender ?? "U0FAKEME01", text: m.text })), has_more: false });
    if (a[0] === "users.info") return ok({ ok: true, user: { id: "U0FAKEME01", name: "me" } });
    return { code: 1, stdout: "", stderr: "must not send" };
  } },
  { app: "whatsapp", P: WHATSAPP_CHAT, chat: "15550100001@s.whatsapp.net", me: ME, args: (text: string) => ["--chat", known ? "15550100001@s.whatsapp.net" : "Zhou", "--text", text], run: async (a: readonly string[]) => {
    calls.push(a.join(" "));
    if (a[0] === "auth") return ok({ success: true, data: { authenticated: true, linked_jid: "15550100009@s.whatsapp.net" }, error: null });
    if (a[0] === "messages") return ok({ success: true, data: { messages: own.map((m, i) => ({ ChatJID: "15550100001@s.whatsapp.net", MsgID: "AAAA" + i, SenderJID: sender ?? "15550100009@s.whatsapp.net", FromMe: sender === undefined, Timestamp: new Date(m.at).toISOString(), Text: m.text })), page: { has_more: false } }, error: null });
    return { code: 1, stdout: "", stderr: "must not send" };
  } },
  { app: "telegram", P: TELEGRAM_CHAT, chat: "700000001", me: "700000009", args: (text: string) => ["--chat", "@zhou_made_up", "--text", text], run: async (a: readonly string[]) => {
    calls.push(a.join(" "));
    if (a[0] === "info") return known ? ok({ chat: a[1], kind: "user", id: "700000001" }) : { code: 1, stdout: JSON.stringify({ error: "USERNAME_NOT_OCCUPIED" }), stderr: "" };
    if (a[0] === "history") return ok({ messages: own.map((m, i) => ({ id: 10 + i, date: m.at / 1000, text: m.text, out: sender === undefined, sender: { id: sender ?? "700000009" }, reply_to: null, service: false })), more: false });
    return { code: 1, stdout: "", stderr: "must not send" };
  } },
] as const;
const kept = { home: process.env.SHIKIGAMI_HOME, ocs: process.env.OCS_HOME };
let main: Desk, side: Desk;
beforeEach(() => {
  setSystemTime(NOW);
  process.env.SHIKIGAMI_HOME = tempDir("gate-home-");
  process.env.OCS_HOME = tempDir("gate-ocs-");
  own = []; sender = undefined; known = true; calls = [];
  main = new Desk();
  main.set("locale", "en");
  main.exec = async () => "";
  main.present = async () => false;
  main.prepare();
});
afterEach(() => {
  setSystemTime();
  main.db.close();
  for (const [k, v] of [["SHIKIGAMI_HOME", kept.home], ["OCS_HOME", kept.ocs]] as const) if (v === undefined) delete process.env[k]; else process.env[k] = v;
});

for (const x of APPS) {
  const go = (text = "Hello", more: { now?: boolean; need?: string; running?: boolean; args?: string[] } = {}) => gate({ P: x.P, lang: "en", run: x.run as any, kind: "send", args: more.args ?? x.args(text), owner: OWNER, me: async () => [x.me], ...(more.now ? { now: true } : {}), ...(more.need ? { need: more.need } : {}) }, process.env, () => { const d = new Desk(); d.exec = main.exec; d.present = main.present; return d; }, () => more.running !== false, NOW);
  const setUp = () => {
    const dir = join(process.env.SHIKIGAMI_HOME!, "oncall", x.app);
    mkdirSync(dir, { recursive: true });
    side = new Desk(undefined, dir);
    side.set("plan", { owner: "me", epoch: "e", allSince: 0, targets: { [x.chat]: { scope: "person", name: "Zhou", chat: x.chat, peer: "p", since: 1 } }, excluded: [] });
  };

  test(x.app + ": whoever never set on-call up sends as before, and nothing is asked", async () => {
    expect(await go()).toBeUndefined();
    expect(calls).toEqual([]);
  });
  test(x.app + ": without the AI mark a text far longer than usual comes back once, also without on-call", async () => {
    const report = "Build 41 is on the test server. ".repeat(8).trim(), day = 86_400_000;
    for (const setup of [() => {}, setUp]) {
      setup();
      sender = "other"; calls = [];
      own = ["ok", "on it", "which one?", "looks good", "thanks"].map((text, i) => ({ text, at: NOW - day + i * 60_000 }));
      setMark("all", [], true);
      expect(await go(report)).toBeUndefined();
      setMark("all", [], false);
      const no = await go(report);
      expect(no).toContain("Not sent: " + report.length + " characters");
      expect(no).not.toContain("--now");
      expect(await go("Build 41 is on the test server")).toBeUndefined();
      expect(await go(report)).toBeUndefined(); // the user agreed to it, or it has to be this long
      expect(await go(report)).toBeUndefined(); // and it stays so while they are asked
      expect(await go(report + " Bye")).toContain("Not sent");
      expect(await go(report + " Hello", { now: true })).toBeUndefined();
      rmSync(join(process.env.OCS_HOME!, x.app, "long.json"));
      own = own.slice(1); // too few to compare with
      expect(await go(report)).toBeUndefined();
    }
    side.db.close();
  });
  test(x.app + ": asking somebody for something needs a reason, also without on-call", async () => {
    const text = "Could you send me the report?";
    for (const setup of [() => {}, setUp]) {
      setup();
      expect(await go(text)).toContain("--need");
      expect(await go(text, { need: "short" })).toContain("--need");
      expect(await go(text, { need: "not in the shared folder; Zhou wrote it" })).toBeUndefined();
      expect(await go(text, { now: true })).toBeUndefined();
      expect(await go("Which of the two fails?")).toBeUndefined();
    }
    side.db.close();
  });
  test(x.app + ": everything that is wrong is said at once", async () => {
    const text = "Could you send me the report? " + "Build 41 is on the test server. ".repeat(8).trim();
    for (const setup of [() => {}, setUp]) {
      setup();
      sender = "other";
      own = ["ok", "on it", "which one?", "looks good", "thanks"].map((t, i) => ({ text: t, at: NOW - 86_400_000 + i * 60_000 }));
      setMark("all", [], false);
      const no = await go(text);
      expect(no).toContain("for 2 reasons");
      expect(no).toContain("--need");
      expect(no).toContain(text.length + " characters");
      rmSync(join(process.env.OCS_HOME!, x.app, "long.json"));
    }
    side.set("paused", { groups: [], targets: {} });
    const no = await go(text);
    expect(no).toContain("for 3 reasons");
    expect(no).toContain("1. The user paused everything");
    side.db.close();
  });
  test(x.app + ": a chat that is seen first goes out once, after the yes to exactly this text", async () => {
    setUp();
    setReview(side, x.chat, true);
    expect(await go("The invoice is ready")).toContain("wants to see messages to this chat first");
    const [a] = openAsks(main);
    expect(a).toMatchObject({ owner: OWNER, message_for: { chat: x.chat, title: "Zhou" } });
    expect(a!.text).toContain("The invoice is ready");
    expect(await go("The invoice is ready")).toContain(a!.id);
    expect(openAsks(main)).toHaveLength(1);
    decide(main, a!.id, "yes", "tab", undefined, NOW);
    expect(await go("Another text")).toContain("Not sent yet");
    expect(await go("The invoice is ready")).toBeUndefined();
    expect(await go("The invoice is ready")).toContain("Not sent yet");
    expect(await go("Late", { running: false })).toContain("on-call is not running");
    setReview(side, x.chat, false);
    expect(await go("Late")).toBeUndefined();
    side.db.close();
  });
  test(x.app + ": pausing everything holds a session back unless the user says now", async () => {
    setUp();
    side.set("paused", { groups: [], targets: {} });
    expect(await go()).toContain("paused everything");
    expect(await go("Hello", { now: true })).toBeUndefined();
    side.set("paused", null);
    expect(await go()).toBeUndefined();
    side.db.close();
  });
  test(x.app + ": a chat that the user switched off takes nothing, with no option and without on-call running", async () => {
    setUp();
    const zhou = side.plan()!.targets[x.chat]!;
    side.shut(zhou);
    side.db.close();
    for (const now of [false, true]) {
      const no = await go("Hello", { now, running: false });
      expect(no).toContain("switched off “Zhou”");
      expect(no).toContain("another tool");
    }
    known = false; // it cannot be told where it goes
    expect(await go("Hello", { now: true })).toContain("not clear which chat");
    known = true;
    const again = new Desk(undefined, join(process.env.SHIKIGAMI_HOME!, "oncall", x.app));
    again.admit(x.chat);
    again.db.close();
    expect(await go()).toBeUndefined();
  });
  test(x.app + ": the user's own words leave the chat to them for five minutes; what an AI wrote does not", async () => {
    setUp();
    expect(await go("From the session")).toBeUndefined();
    own = [{ text: "From the session", at: NOW - 60_000 }, { text: "[AI 代发] 好", at: NOW - 50_000 }];
    expect(await go()).toBeUndefined();
    own.push({ text: "I will do it myself", at: NOW - 60_000 });
    expect(await go()).toContain("until 12:04");
    expect(await go("Hello", { now: true })).toBeUndefined();
    own.at(-1)!.at = NOW - 6 * 60_000;
    expect(await go()).toBeUndefined();
    side.db.close();
  });
  test(x.app + ": when it is not clear which chat it is, what is set is not skipped", async () => {
    setUp();
    known = false;
    expect(await go()).toBeUndefined();
    setReview(side, x.chat, true);
    expect(await go()).toContain("Give the chat by its id");
    expect(await go("x", { args: [...x.args("x"), "--dry-run"] })).toBeUndefined();
    side.db.close();
  });
  test(x.app + ": somebody on leave is left alone, unless they write themselves or the user says now", async () => {
    setUp();
    const id = { wechat: "wxid_zhou1", dingtalk: "openLin001", slack: "U0FAKEZHOU", telegram: "700000001", whatsapp: "15550100001@s.whatsapp.net" }[x.app];
    setLeave(main, x.app + ":" + id, "Zhou", { from: "2026-12-29", to: "2027-01-05" }, "", NOW);
    expect(await go()).toContain("oncall away 'Zhou' later");
    expect(await go("Hello", { now: true })).toBeUndefined();
    sender = id; own = [{ text: "Quick one from the beach", at: NOW - 3_600_000 }];
    expect(await go()).toBeUndefined();
    setSystemTime(new Date(2027, 0, 6, 12)); own = [];
    expect(await go()).toBeUndefined();
    side.db.close();
  });
}
