// The mark on what an AI sends for the user: one setting, one decision, and every place that sends goes through it.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deniesAi, isMarked, mark, marksOf, outgoing, outgoingArgs, setMark, tongue, undoMark, unmark, unmarked } from "../src/mark.ts";
import { chatMark, larkOut, recipientOf, setChatMark } from "../src/platforms/lark/mark.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { digest } from "../src/platforms/lark/routing.ts";
import { readSent, recordCall, textHash } from "../src/platforms/lark/sent-log.ts";
import { joinParty, party } from "../src/platforms/lark/party/party.ts";
import { markNote } from "../src/platforms/lark/mark-say.ts";
import { send as slackSend } from "../src/platforms/slack/cli.ts";
import { send as telegramSend } from "../src/platforms/telegram/cli.ts";
import { send as wechatSend } from "../src/platforms/wechat/cli.ts";
import { send as dingtalkSend } from "../src/platforms/dingtalk/cli.ts";
import { send as mailSend } from "../src/platforms/mail/cli.ts";
import { reply as xReply } from "../src/platforms/x/cli.ts";
import { readState, updateState } from "../src/wake.ts";

const GROUP = "oc_group", OTHER = "oc_other", DIRECT = "oc_direct", ANN = "ou_ann", BEN = "ou_ben", ME = "ou_me";
let env: NodeJS.ProcessEnv, home: string, before: string | undefined;
beforeEach(() => { home = mkdtempSync(join(tmpdir(), "mark-")); before = process.env.OCS_HOME; process.env.OCS_HOME = home; env = { ...process.env, OCS_HOME: home }; });
afterEach(() => { if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; process.exitCode = 0; rmSync(home, { recursive: true, force: true }); });

test("off by default: every text goes out as it is", () => {
  for (const text of ["好的，我看下", "On it", "確認します", "Ya está, gracias"]) expect(outgoing(text, { chat: GROUP, person: ANN }, env)).toBe(text);
  expect(marksOf(env)).toEqual({ on: false, people: {}, chats: {} });
});
test("the setting, somebody's own, and a chat's own above both", () => {
  setMark("all", [], true, env);
  expect(outgoing("好的", {}, env)).toBe("[AI 代发] 好的");
  expect(outgoing("好的", { approved: true }, env)).toBe("[AI 代发，本人已确认] 好的");
  setMark("people", [ANN], false, env);
  expect(outgoing("好的", { person: ANN }, env)).toBe("好的");
  expect(outgoing("好的", { person: BEN }, env)).toBe("[AI 代发] 好的");
  setMark("chats", [GROUP], false, env);
  expect(isMarked({ chat: GROUP }, env)).toBeFalse();
  setMark("all", [], false, env);
  setMark("chats", [GROUP], true, env);
  setMark("chats", [DIRECT], true, env);
  expect(isMarked({ chat: GROUP }, env)).toBeTrue();
  expect(isMarked({ chat: DIRECT, person: ANN }, env)).toBeTrue();
  setMark("chats", [GROUP], null, env);
  expect(isMarked({ chat: GROUP }, env)).toBeFalse();
});
test("a change is taken back, unless something else changed it since", () => {
  const a = setMark("all", [], true, env), b = setMark("people", [ANN, "wechat:ann"], false, env);
  expect(undoMark(b, env)).toBeTrue();
  expect(marksOf(env)).toEqual({ on: true, people: {}, chats: {} });
  setMark("all", [], false, env);
  expect(undoMark(a, env)).toBeFalse();
});
test("a setting that cannot be read stops the send instead of dropping the mark", () => {
  writeFileSync(join(home, "ai-mark.json"), "{");
  expect(() => outgoing("好的", {}, env)).toThrow();
});
test("the words follow the message, never twice, and come off again", () => {
  expect(["行", "Fine, will do", "了解しました", "¿Puedes mirarlo?", "Lo miro y te digo por la tarde en la oficina"].map(tongue)).toEqual(["zh", "en", "ja", "es", "es"]);
  for (const text of ["行", "Fine", "了解です", "¿Puedes?", "## Plan\nfirst", "- one\n- two"]) for (const yes of [true, false]) {
    const once = mark(text, yes);
    expect(once).not.toBe(text);
    expect(mark(once, yes)).toBe(once);
    expect(unmark(mark(mark(text, !yes), yes))).toBe(text);
  }
  expect(mark("## Plan")).toBe("[sent by AI]\n\n## Plan");
  expect(unmark("<p>[AI 代发] 好的</p>")).toBe("<p>好的</p>");
  // A model that copies the mark from the chat does not decide.
  expect(outgoing("[AI 代发] 好的", {}, env)).toBe("好的");
});

test("an earlier party label is the exception of its group and is not lost", () => {
  joinParty({ chat: GROUP, owner: "claude-aaaa0001", cursor: 0, tenant: null }, env);
  updateState(env, (s) => { party(s).members[0]!.label = true; });
  expect(chatMark(GROUP, env)).toBeTrue();
  expect(larkOut("好的", { chat: GROUP }, env)).toBe("[AI 代发] 好的");
  expect(larkOut("好的", { chat: OTHER }, env)).toBe("好的");
  const c = setChatMark(GROUP, false, env);
  expect(larkOut("好的", { chat: GROUP }, env)).toBe("好的");
  expect(party(readState(env)).members[0]!.label).toBeUndefined();
  expect(undoMark(c, env)).toBeTrue();
  expect(larkOut("好的", { chat: GROUP }, env)).toBe("[AI 代发] 好的");
  setChatMark(GROUP, null, env);
  expect(chatMark(GROUP, env)).toBeNull();
});

/** On-call's Lark, with a made-up chat instead of lark-cli. */
function lark() {
  const api = new OncallApi(ME), sent: string[] = [], rows: LarkMessage[] = [], fail = { next: false };
  api.run = async (args) => {
    const at = (n: string) => args[args.indexOf(n) + 1]!;
    if (args[1] === "+messages-send") {
      if (fail.next) { fail.next = false; return { code: 1, stdout: "", stderr: "timeout" }; }
      sent.push(at("--text"));
      rows.unshift({ message_id: "om_" + sent.length, chat_id: at("--chat-id"), msg_type: "text", content: at("--text"), sender: { id: ME } });
      return { code: 0, stdout: JSON.stringify({ ok: true, data: { message_id: "om_" + sent.length } }), stderr: "" };
    }
    return { code: 0, stdout: JSON.stringify({ ok: true, data: { messages: rows } }), stderr: "" };
  };
  return { api, sent, rows, fail };
}
const go = async () => {}, noted = () => {};
test("on-call and follow-ups: marked where it leaves, read without it, and a retry adds none", async () => {
  setMark("all", [], true, env);
  const { api, sent, fail } = lark(), t = { scope: "person" as const, chat: DIRECT, name: "Ann", peer: ANN, since: 0 };
  fail.next = true;
  await api.send(t, {}, "我看下", "k", go, noted).catch(() => {});
  await api.send(t, {}, "我看下", "k", go, noted);
  await api.send(t, {}, "可以", "k2", go, noted, true);
  await api.say(DIRECT, "晚点说", ANN);
  expect(sent).toEqual(["[AI 代发] 我看下", "[AI 代发，本人已确认] 可以", "[AI 代发] 晚点说"]);
  const { messages } = await api.read(t);
  expect(messages.map((m) => m.content)).toEqual(["晚点说", "可以", "我看下"]);
  expect(messages.every((m) => m.marked === true)).toBeTrue();
  setMark("people", [ANN], false, env);
  await api.say(DIRECT, "好", ANN);
  expect(sent.at(-1)).toBe("好");
});
test("what others write keeps its mark, and one's own marked text counts as an agent's", () => {
  const rows: LarkMessage[] = unmarked<LarkMessage>([{ content: "[AI 代发] 好", sender: { id: ME } }, { content: "[AI 代发] 好", sender: { id: ANN } }, { content: "好", sender: { id: ME } }], ME);
  expect(rows).toEqual([{ content: "好", sender: { id: ME }, marked: true }, { content: "[AI 代发] 好", sender: { id: ANN } }, { content: "好", sender: { id: ME } }]);
});
test("knowing one's own messages does not depend on the mark", () => {
  expect(textHash("[AI 代发] 好的")).toBe(textHash("好的"));
  expect(digest("[sent by AI] ok")).toBe(digest("ok"));
  recordCall(env, ["im", "+messages-send", "--text", "[AI 代发] 发好了"], "{}");
  expect(readSent(env).has("om_x", "发好了", Date.now())).toBeTrue();
});

test("passed-on flags: text, Markdown, JSON and rich text; a picture has nothing to mark", async () => {
  const on = { chat: GROUP };
  setMark("chats", [GROUP], true, env);
  expect(outgoingArgs(["--chat-id", GROUP, "--text", "好"], on, env).args.at(-1)).toBe("[AI 代发] 好");
  expect(outgoingArgs(["--text=ok"], on, env).args).toEqual(["--text=[sent by AI] ok"]);
  expect(outgoingArgs(["--markdown", "# A"], on, env).args[1]).toBe("[sent by AI]\n\n# A");
  expect(outgoingArgs(["--markdown", "@note.md"], on, env, undefined, () => "从文件来").args[1]).toBe("[AI 代发] 从文件来");
  expect(JSON.parse(outgoingArgs(["--content", JSON.stringify({ text: "好" })], on, env).args[1]!)).toEqual({ text: "[AI 代发] 好" });
  const post = { zh_cn: { title: "t", content: [[{ tag: "at", user_id: ANN }, { tag: "text", text: "看下" }], [{ tag: "text", text: "第二段" }]] } };
  const out = outgoingArgs(["--msg-type", "post", "--content", JSON.stringify(post)], on, env).args[3]!;
  expect(JSON.parse(out).zh_cn.content[0][0]).toEqual({ tag: "text", text: "[AI 代发] " });
  expect(outgoingArgs(["--msg-type", "post", "--content", out], on, env).args[3]!.split("[AI 代发]")).toHaveLength(2);
  expect(outgoingArgs(["--image", "img_x"], on, env).bare).toBeTrue();
  expect(outgoingArgs(["--image", "img_x"], { chat: OTHER }, env).bare).toBeFalse();
});
test("lark send and reply look up whose chat it is only when an exception needs it", async () => {
  const calls: string[] = [];
  const run = async (args: readonly string[]) => {
    calls.push(args[1]!);
    const data = args[1] === "chats" ? { chat_mode: "p2p" } : { messages: [{ chat_id: DIRECT, sender: { id: ANN } }] };
    return { code: 0, stdout: JSON.stringify({ ok: true, data }), stderr: "" };
  };
  expect(await recipientOf(run, { message: "om_1" }, env)).toEqual({});
  expect(calls).toEqual([]);
  setMark("people", [ANN], true, env);
  expect(await recipientOf(run, { message: "om_1" }, env)).toEqual({ chat: DIRECT, person: ANN });
  expect(await recipientOf(run, { user: ANN }, env)).toEqual({ person: ANN });
});

test("Slack, Telegram, DingTalk, WeChat, X and mail send what the setting says", async () => {
  const outs: string[][] = [], quiet = console.log;
  const run = (answer: unknown) => async (args: readonly string[]) => { if (args[0] !== "accounts") outs.push([...args]); return { code: 1, stdout: JSON.stringify(answer), stderr: "" }; };
  const all = async () => {
    outs.length = 0;
    console.log = () => {};
    try {
      await slackSend(run({ ok: false, error: "x" }), "send", ["--channel", "C12345678", "--text", "行"], "zh");
      await telegramSend(run({ ok: false, error: "x" }), "send", ["--chat", "12345", "--text", "行"], "zh");
      await dingtalkSend(run({}), "send", ["--group", "cid", "--text", "行"], "zh", env);
      await wechatSend(run({}), "send", ["行", "某某"], "zh");
      await mailSend(run({}), "send", ["--to", "ann@example.com", "--subject", "s", "--body", "行"], { lang: "zh" });
      await mailSend(run({}), "send", ["--to", "ann@example.com", "--subject", "s", "--is-html", "--body", "<html><body><p>行</p></body></html>"], { lang: "zh" });
    } finally { console.log = quiet; }
    return outs.map((a) => a.find((x) => x.includes("行")));
  };
  expect(await all()).toEqual(["text=行", "行", "行", "行", "行", "<html><body><p>行</p></body></html>"]);
  setMark("all", [], true, env);
  expect(await all()).toEqual(["text=[AI 代发] 行", "[AI 代发] 行", "[AI 代发] 行", "[AI 代发] 行", "[AI 代发] 行", "<html><body><p>[AI 代发]</p><p>行</p></body></html>"]);
  let preview = "";
  console.log = (x: string) => { preview = x; };
  try { await xReply(run({}), "reply", ["--reply-to", "1234567890123456789", "--text", "行"], env, "zh"); } finally { console.log = quiet; }
  expect(JSON.parse(preview).text).toBe("[AI 代发] 行");
});

test("WeChat: what is set for one group or person holds for the first message too, and an unknown chat gets none", async () => {
  const LAB = "12345678@chatroom", LIN = "wxid_lin0001", quiet = [console.error, process.stdout.write] as const;
  let known: string | undefined = LAB, calls: string[][] = [];
  // Nothing was sent there lately: `sent` is empty.
  const run = async (args: readonly string[]) => { calls.push([...args]); return args.includes("--dry-run") ? { code: 0, stdout: JSON.stringify(known ? { resolved_wxid: known } : {}), stderr: "" } : { code: 1, stdout: args[0] === "sent" ? "[]" : "{}", stderr: "" }; };
  const go = async (...args: string[]) => {
    calls = []; process.exitCode = 0; console.error = () => {}; process.stdout.write = () => true;
    try { await wechatSend(run, "send", ["--text", "行", ...args], "zh"); } finally { [console.error, process.stdout.write] = quiet; }
    return calls.find((c) => c[0] === "send" && !c.includes("--dry-run"))?.find((x) => x.includes("行"));
  };
  setMark("chats", [LAB], true, env);
  expect(await go("--recipient", LAB)).toBe("[AI 代发] 行");
  expect(calls.some((c) => c.includes("--dry-run"))).toBeFalse();
  expect(await go("--recipient=" + LAB)).toBe("[AI 代发] 行");
  expect(await go("--recipient", "联调群")).toBe("[AI 代发] 行");
  known = undefined;
  expect(await go("--recipient", "联调群")).toBeUndefined();
  expect(process.exitCode).toBe(4);
  setMark("chats", [LAB], null, env);
  setMark("people", ["wechat:" + LIN], true, env);
  expect(await go("--recipient", LIN)).toBe("[AI 代发] 行");
  known = LIN;
  expect(await go("--recipient", "小林")).toBe("[AI 代发] 行");
  // Another app's exception, or one that says the same as the setting, asks nothing.
  known = undefined;
  setMark("people", ["wechat:" + LIN], null, env);
  setMark("chats", [GROUP], true, env);
  expect(await go("--recipient", "小林")).toBe("行");
  setMark("all", [], true, env);
  setMark("people", ["wechat:" + LIN], true, env);
  expect(await go("--recipient", "小林")).toBe("[AI 代发] 行");
});

test("Slack, Telegram and DingTalk: what is set for one person or group holds for send and reply", async () => {
  const quiet = [console.error, console.log, process.stdout.write] as const;
  let calls: string[][] = [], known = true;
  const run = async (args: readonly string[]) => {
    calls.push([...args]);
    const is = (x: string) => args.some((a) => a === x), ok = (v: unknown) => ({ code: 0, stdout: JSON.stringify(v), stderr: "" });
    if (is("conversations.open")) return ok({ ok: true, channel: { id: "D0FAKELIN" } });
    if (is("conversations.info")) return ok({ ok: true, channel: { id: "D0FAKELIN", is_im: true, ...(known ? { user: "U0FAKELIN" } : {}) } });
    if (is("info")) return ok({ ok: true, chat: "@lin_test", kind: "user", ...(known ? { id: "12345" } : {}) });
    if (is("+messages-mget")) return ok({ messages: known ? [{ messageId: "msg0000001", conversationId: "cidLab0123456789==", text: "x" }] : [] });
    if (is("conversation-info")) return ok({ result: is("cidLab0123456789==") ? { conversationType: "group" } : { conversationType: "single", ...(known ? { openConversationId: "cidLin0123456789==" } : {}) } });
    return { code: 1, stdout: "{}", stderr: "" };
  };
  const go = async (send: (run: never, kind: "send" | "reply", args: string[], lang: "zh", env: NodeJS.ProcessEnv) => Promise<unknown>, kind: "send" | "reply", ...args: string[]) => {
    calls = []; process.exitCode = 0; console.error = console.log = () => {}; process.stdout.write = () => true;
    try { await send(run as never, kind, [...args, "--text", "行"], "zh", env); } finally { [console.error, console.log, process.stdout.write] = quiet; }
    return calls.flat().find((x) => x.includes("行"))?.replace(/^text=/, "");
  };
  const MARKED = "[AI 代发] 行", OPEN = ["--open-dingtalk-id", "openLin001"];
  setMark("chats", ["cidLab0123456789=="], true, env);
  expect(await go(dingtalkSend, "reply", "--message-id", "msg0000001")).toBe(MARKED);
  setMark("people", ["slack:U0FAKELIN", "telegram:12345", "dingtalk:openLin001"], true, env);
  expect(await go(slackSend, "send", "--user", "U0FAKELIN")).toBe(MARKED);
  expect(await go(slackSend, "send", "--channel", "D0FAKELIN")).toBe(MARKED);
  expect(await go(slackSend, "send", "--channel", "C0FAKELAB")).toBe("行");
  expect(await go(telegramSend, "send", "--chat", "12345")).toBe(MARKED);
  expect(await go(telegramSend, "reply", "--reply-to", "12345/7")).toBe(MARKED);
  expect(await go(telegramSend, "send", "--chat", "@lin_test")).toBe(MARKED);
  expect(await go(telegramSend, "send", "--chat", "-10012345")).toBe("行");
  expect(await go(dingtalkSend, "send", ...OPEN)).toBe(MARKED);
  expect(calls.flat()).toContain("--ai-tag=true");
  expect(await go(dingtalkSend, "send", "--group", "cidLin0123456789==")).toBe(MARKED);
  expect(await go(dingtalkSend, "send", "--group", "cidBen0123456789==")).toBe("行");
  known = false;
  for (const [send, kind, ...args] of [[slackSend, "send", "--channel", "D0FAKELIN"], [telegramSend, "send", "--chat", "@lin_test"], [dingtalkSend, "reply", "--message-id", "msg0000001"], [dingtalkSend, "send", "--group", "cidLin0123456789=="]] as const) {
    expect([args, await go(send as never, kind, ...args), process.exitCode]).toEqual([args, undefined, 4]);
  }
  setMark("people", ["slack:U0FAKELIN", "telegram:12345", "dingtalk:openLin001"], null, env);
  setMark("chats", ["cidLab0123456789=="], null, env);
  for (const [send, ...args] of [[slackSend, "--channel", "D0FAKELIN"], [telegramSend, "--chat", "@lin_test"], [dingtalkSend, "--group", "cidLin0123456789=="]] as const) {
    expect([args, await go(send as never, "send", ...args), calls.length]).toEqual([args, "行", 1]); // nothing is asked for nothing
  }
});

test("a note to oneself changes it, and says what", () => {
  const did: unknown[][] = [];
  const people = { mark: (...a: unknown[]) => { did.push(a); return { undo: "u" }; }, called: () => ["顾言", "Owen", "双胞"], known: (n: string) => (n === "双胞" ? "several" as const : ["顾言", "Owen"].includes(n) ? { key: n === "Owen" ? BEN : ANN, name: n } : undefined) };
  const say = (s: string, lang: "zh" | "en" | "ja" | "es" = "zh"): readonly [unknown[] | undefined, string | undefined] => { did.length = 0; const got = markNote(people, [{ chat: GROUP, name: "联调群" }], s, lang, () => false); return [did[0], got?.say] as const; };
  for (const [s, want] of [
    ["以后发消息带上 AI 标记", ["all", "", true]], ["以后替我发的消息都不用带AI标记", ["all", "", false]], ["把 AI 标记去掉", ["all", "", false]],
    ["跟顾言不用带", ["people", ANN, false]], ["跟顾言不用带 AI 标记", ["people", ANN, false]], ["给顾言发消息要带上AI标记。", ["people", ANN, true]], ["顾言的 AI 标记跟随总设置", ["people", ANN, null]],
    ["在联调群里带上 AI 标记", ["chats", GROUP, true]], ["Don't add AI marks", ["all", "", false]], ["No AI mark for Owen", ["people", BEN, false]], ["Use the AI mark for Owen", ["people", BEN, true]],
    ["今後のメッセージにAIの印を付けて", ["all", "", true]], ["OwenさんにはAIの印を付けないで", ["people", BEN, false]], ["Pon la marca de IA en los mensajes", ["all", "", true]], ["Sin marca de IA para Owen", ["people", BEN, false]],
  ] as const) { const [act, said] = say(s); expect([s, act]).toEqual([s, [...want]]); expect(said).toContain("撤销"); }
  expect(say("跟王某某不用带 AI 标记")).toEqual([undefined, "没认出是哪个人或群，没改。名字要写全。"]);
  expect(say("跟双胞不用带 AI 标记")[0]).toBeUndefined();
  for (const s of ["AI 标记的需求明天评审", "跟顾言说一声明天带电脑", "顾言不用带电脑", "跟顾言带上", "记得带伞"]) expect([s, ...say(s)] as unknown[]).toEqual([s, undefined, undefined]);
});

test("nothing that an AI wrote may deny it", () => {
  for (const s of ["我不是 AI", "哈哈我不是机器人", "我是真人", "这边不是自动回复", "I'm not a bot", "This is not an AI", "I am a real person", "Haha, I’m real 😂 Should I wait longer?", "nope, real person here", "I'm real.", "AIではありません", "No soy un bot"]) expect([s, deniesAi(s)]).toEqual([s, true]);
  for (const s of ["这个功能不是 AI 做的", "我不是很懂 AI", "我不是程序员", "机器人那个需求我看下", "It is not a robot arm issue, it is the belt", "I'm not sure the bot is up", "I'm real busy today", "I'm really sorry", "is a real person here?", "AIの件、確認します"]) expect([s, deniesAi(s)]).toEqual([s, false]);
});

// Every place that hands a message to an app. A new one fails here until it goes through src/mark.ts, or is listed as
// one that only writes to the user. A session that calls lark-cli by itself is beyond this.
const SENDS = /"\+messages-(?:send|reply)"|"send-(?:chat|person)"|"chat\.postMessage|"message", "send"|run\(\["(?:send|reply)"|\["email", kind|\.sendText\(|="send"\]/;
const MARKED: Record<string, number> = {
  "platforms/dingtalk/cli.ts": 1, "platforms/dingtalk/tasks.ts": 1, "platforms/douyin/desk.ts": 1, "platforms/lark/cli.ts": 1, "platforms/lark/cover.ts": 2, "platforms/lark/handover.ts": 1, "platforms/lark/asked-of-me.ts": 1, "platforms/lark/oncall-api.ts": 4,
  "platforms/oncall-telegram.ts": 1, "platforms/lark/oncall-deputy.ts": 1, "platforms/lark/party/cli.ts": 6, "platforms/lark/tasks.ts": 1, "platforms/mail/cli.ts": 1, "platforms/oncall-dingtalk.ts": 1, "platforms/oncall-slack.ts": 1, "platforms/oncall-wechat.ts": 1, "platforms/slack/cli.ts": 3,
  "platforms/telegram/cli.ts": 1, "platforms/wechat/cli.ts": 1, "platforms/whatsapp/send.ts": 1, "platforms/x/cli.ts": 1,
};
/** To the user themselves, in their own chat; or no sending at all. service.ts hands over to the tasks.ts of each app. */
const OWN: Record<string, number> = { "platforms/lark/notify.ts": 1, "platforms/lark/chat.ts": 1, "platforms/lark/sent-log.ts": 2, "service.ts": 2 };
test("every place that sends goes through the one decision", () => {
  const src = join(import.meta.dir, "../src"), found: Record<string, number> = {};
  for (const f of readdirSync(src, { recursive: true, encoding: "utf8" })) {
    if (!f.endsWith(".ts") || f.includes("/fake/")) continue;
    const lines = readFileSync(join(src, f), "utf8").split("\n").filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l) && SENDS.test(l)).length;
    if (lines > 0) found[f.replaceAll("\\", "/")] = lines;
  }
  expect(found).toEqual({ ...MARKED, ...OWN });
  for (const f of Object.keys(MARKED)) expect([f, /\b(?:outgoing|outgoingArgs|larkOut|larkArgs|marked)\(/.test(readFileSync(join(src, f), "utf8"))]).toEqual([f, true]);
});
