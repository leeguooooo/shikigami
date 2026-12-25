// A session asks the user to decide: only the user's own answer counts, for that one request, and it goes back to that session.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { answerNote, ask, askWords, decide, dropDrafts, heldDrafts, hold, instead, openAsks, pollAsks, recall, standing, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { active, covers, note } from "../src/platforms/lark/oncall-mandate.ts";
import { perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", S = "claude-aaaa0001", TEXT = "发布 v1.2 到生产。\n影响：重启约 10 秒。\n撤回：切回 v1.1。";
const before = process.env.OCS_HOME;
let desk: Desk, reactions: { reaction_type: { emoji_type: string }; operator: { operator_id: string } }[], mine: object[], sent: string[], woken: string[][], wake: string | null, lark: boolean;
const react = (emoji: string, by: string) => reactions.push({ reaction_type: { emoji_type: emoji }, operator: { operator_id: by } });
const stored = (id: string) => desk.get<Ask>("ask:" + id)!;
beforeEach(() => {
  setSystemTime(new Date(2026, 11, 24, 12)); // by day: at night what can wait is held back
  process.env.OCS_HOME = tempDir("ask-ocs-");
  reactions = []; mine = []; sent = []; woken = []; lark = true; wake = '{"stored":true,"wake":"delivered","exit":0}';
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.self = async () => mine as never;
  api.get = async (...args: string[]) => {
    if (!lark) throw Error("offline");
    if (args[1] === "reactions") return { items: reactions };
    sent.push(args[args.indexOf("--text") + 1]!);
    return { message_id: "om_ask" + sent.length };
  };
  desk = new Desk(api, join(tempDir("ask-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  desk.exec = async (...c) => { if (c[0] === "ocs") { woken.push(c); return wake; } return ""; };
});
afterEach(() => { setSystemTime(); desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("the user's thumb goes back to the session that asked, once; other people's do not count", async () => {
  const a = await ask(desk, S, TEXT);
  expect(sent[0]).toContain(TEXT);
  expect((await ask(desk, S, TEXT)).id).toBe(a.id); // still open: not sent again
  expect(sent).toHaveLength(1);
  react("THUMBSUP", "ou_other");
  await pollAsks(desk);
  expect(openAsks(desk)).toHaveLength(1);
  react("THUMBSUP", ME);
  await pollAsks(desk);
  await pollAsks(desk);
  expect(stored(a.id)).toMatchObject({ state: "yes", via: "lark", told: true });
  expect(woken).toHaveLength(1);
  expect(woken[0]).toContain(S);
  expect(woken[0]!.at(-1)).toContain("用户同意了");
  expect(woken[0]!.at(-1)).toContain("> 发布 v1.2 到生产。");
  expect((await ask(desk, S, TEXT)).id).not.toBe(a.id); // the old yes is used up
});

test("a written answer is passed on as words, not as a yes; no answer lapses", async () => {
  const a = await ask(desk, S, TEXT);
  mine = [{ message_id: "om_r", reply_to: "om_ask1", msg_type: "text", content: "等周五再发", sender: { id: ME } }];
  await pollAsks(desk);
  expect(stored(a.id)).toMatchObject({ state: "words", words: "等周五再发" });
  expect(woken[0]!.at(-1)).toContain("没说同意就别做");
  mine = [];
  const b = await ask(desk, S, "删掉测试表");
  await pollAsks(desk, Date.now() + 4 * 86_400_000);
  expect(stored(b.id).state).toBe("expired");
  expect(answerNote(stored(b.id), "en")).toContain("do not do it");
});

test("the tab shows the whole request; a yes needs a second click, and the first answer stands", async () => {
  lark = false; // Lark out of reach: the tab still has it
  const long = TEXT + "\n" + "很长".repeat(200) + "结尾";
  const a = await ask(desk, S, long);
  expect(stored(a.id).message).toBeUndefined();
  const view = (panel?: Panel) => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
  const acts = (panel?: Panel) => view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : []));
  expect(view().text).toContain("🙋 等你决定");
  expect(view().text).toContain("结尾");
  const yes = acts().find((x) => x.do === "ask" && x.then.do === "answer") as Extract<Act, { do: "ask" }>;
  await expect(perform(desk, yes.then, undefined)).rejects.toThrow("Expired");
  const panel = await perform(desk, yes, undefined);
  expect(view(panel).text.split("结尾").length).toBe(3);
  await perform(desk, yes.then, panel);
  expect(stored(a.id)).toMatchObject({ state: "yes", via: "tab" });
  expect(decide(desk, a.id, "no", "lark")).toBeFalse();
  expect(view().text).not.toContain("等你决定");
});

test("a session that could not be woken is told again later", async () => {
  const a = await ask(desk, S, TEXT), t = Date.now();
  decide(desk, a.id, "no", "tab");
  wake = null;
  await pollAsks(desk, t);
  await pollAsks(desk, t + 5_000);
  expect(woken).toHaveLength(1);
  wake = '{"stored":true,"wake":"delivered","exit":0}';
  await pollAsks(desk, t + 61_000);
  expect(woken).toHaveLength(2);
  expect(stored(a.id).told).toBeTrue();
});

const DAY = 86_400_000, READ = "看一下测试库里的表结构", only = { readOnly: true };
const view = (panel?: Panel, lang: "zh" | "en" | "ja" | "es" = "zh") => screen(desk.status(), lang, { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
const acts = (panel?: Panel) => view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : []));

test("the user can let a session look things up for a week; it is recorded, and only that session has it", async () => {
  const t = Date.now(), a = await ask(desk, S, READ, t, undefined, only);
  expect(sent[0]).toContain("会话说明这件事只读");
  expect(sent[0]).toContain("📌");
  react("Pin", "ou_other");
  await pollAsks(desk, t);
  expect(openAsks(desk)).toHaveLength(1);
  react("Pin", ME);
  await pollAsks(desk, t);
  expect(stored(a.id)).toMatchObject({ state: "yes", via: "lark", always: true });
  expect(woken[0]!.at(-1)).toContain("7 天内的只读操作也不用等");
  const b = await ask(desk, S, "再看一下日志", t + DAY, undefined, only);
  expect(b).toMatchObject({ state: "yes", via: "standing" });
  expect(sent).toHaveLength(1);
  expect(standing(desk, t + DAY)).toMatchObject([{ owner: S, count: 1, last: [{ text: "再看一下日志" }] }]);
  await pollAsks(desk, t + DAY);
  expect(woken).toHaveLength(1); // it has its answer already
  // Not for what is not marked, what the host stopped, a request by somebody else, another session, or a message to send.
  for (const [owner, to, about] of [[S, undefined, {}], [S, undefined, { ...only, blocked: true }], [S, undefined, { ...only, relayed: true }], ["claude-bbbb0002", undefined, only], [S, { chat: "oc_a", hash: "h" }, only]] as const)
    expect((await ask(desk, owner, "别的 " + JSON.stringify([owner, to, about]), t + DAY, to, about)).state).toBe("open");
  expect(sent).toHaveLength(6 - 1); // the relayed one waits for the next list
  expect((await ask(desk, S, "一周以后", t + 7 * DAY + 1, undefined, only)).state).toBe("open");
});

test("the pin means nothing on other requests, and is unclear together with a no", async () => {
  const a = await ask(desk, S, TEXT), b = await ask(desk, S, READ, Date.now(), undefined, { ...only, blocked: true }), c = await ask(desk, S, READ + " 2", Date.now(), undefined, { ...only, relayed: true });
  for (const text of sent) expect(text).not.toContain("📌");
  expect(sent[1]).toContain("权限检查拦下");
  react("Pin", ME);
  await pollAsks(desk);
  for (const x of [a, b, c]) { expect(stored(x.id).state).toBe("open"); expect(decide(desk, x.id, "yes", "tab", undefined, Date.now(), true)).toBeFalse(); }
  const d = await ask(desk, S, READ + " 3", Date.now(), undefined, only);
  react("ThumbsDown", ME);
  await pollAsks(desk);
  expect(stored(a.id).state).toBe("no");
  expect(stored(d.id).state).toBe("open");
  expect(standing(desk)).toEqual([]);
});

test("on the tab: allow it after the question, see what was done, take it back", async () => {
  await ask(desk, S, READ, Date.now(), undefined, only);
  for (const lang of ["zh", "en", "ja", "es"] as const) { expect(view(undefined, lang).text).toContain(askWords[lang].readOnly); expect(view(undefined, lang).text).toContain("[" + askWords[lang].button + "]"); }
  const press = acts().find((x) => x.do === "ask" && x.then.do === "answer" && x.then.always) as Extract<Act, { do: "ask" }>;
  await expect(perform(desk, press.then, undefined)).rejects.toThrow("Expired");
  const panel = await perform(desk, press, undefined);
  expect(view(panel).text).toContain("7 天内的只读操作都不用再问？");
  await perform(desk, press.then, panel);
  await ask(desk, S, "查一下版本号", Date.now(), undefined, only);
  expect(view().text).toContain("用了 1 次  [收回]");
  expect(view().text).toContain("查一下版本号");
  await perform(desk, acts().find((x) => x.do === "recall")!, undefined);
  expect(view().text).not.toContain("[收回]");
  expect((await ask(desk, S, "再查一下", Date.now(), undefined, only)).state).toBe("open");
});

test("another Lark login does not inherit it", async () => {
  const a = await ask(desk, S, READ, Date.now(), undefined, only);
  decide(desk, a.id, "yes", "lark", undefined, Date.now(), true);
  desk.set("plan", { ...desk.plan(), owner: "ou_new" });
  expect((await ask(desk, S, "再看", Date.now(), undefined, only)).state).toBe("open");
  recall(desk, S);
});

const reply = (to: string, content: string) => ({ message_id: "om_r" + Math.random(), reply_to: to, msg_type: "text", content, sender: { id: ME } });
const MIN = 60_000, HOUR = 60 * MIN;

test("single requests come as one list: numbers agree to some, a thumb to all", async () => {
  const t = Date.now(), first = await ask(desk, S, "第一件", t);
  expect(sent).toHaveLength(1);
  const b = await ask(desk, S, "第二件", t + MIN), c = await ask(desk, "claude-bbbb0002", "第三件", t + 2 * MIN);
  await pollAsks(desk, t + 31 * MIN);
  expect(sent).toHaveLength(1); // the first one is still unanswered: not every half hour
  await pollAsks(desk, t + 2 * HOUR);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toContain("有 3 件事等你决定");
  expect(sent[1]).toContain("【3】claude-bbbb0002\n第三件");
  await pollAsks(desk, t + 5 * HOUR);
  expect(sent).toHaveLength(2); // nothing new: not repeated
  mine = [reply("om_ask2", "同意 1、3")];
  await pollAsks(desk, t + 5 * HOUR + MIN / 2); // an old request is looked at every 20 seconds
  expect([first, b, c].map((a) => stored(a.id).state)).toEqual(["yes", "no", "yes"]);
  mine = [];
  const d = await ask(desk, S, "第四件", t + 6 * HOUR), e = await ask(desk, S, "第五件", t + 6 * HOUR + 1), f = await ask(desk, S, "第六件", t + 6 * HOUR + 2);
  await pollAsks(desk, t + 8 * HOUR);
  expect(sent.at(-1)).toContain("有 3 件事");
  mine = [reply("om_ask" + sent.length, "第 1 件先等等")]; // words, no numbers alone
  await pollAsks(desk, t + 8 * HOUR);
  for (const x of [d, e, f]) expect(stored(x.id)).toMatchObject({ state: "words" });
  expect(stored(e.id).words).toContain("你的是第 2 件");
});

test("what can wait does not ring at night; a mandate does", async () => {
  const night = new Date(2026, 11, 25, 2).getTime(), a = await ask(desk, S, TEXT, night);
  await pollAsks(desk, night + 5 * HOUR);
  expect(sent).toHaveLength(0);
  await ask(desk, S, "关掉旧入口，可以撤回", night, undefined, { mandate: { hours: 10, with: [] } });
  expect(sent).toHaveLength(1);
  await pollAsks(desk, night + 6 * HOUR + MIN);
  expect(sent[1]).toContain(TEXT);
  react("THUMBSUP", ME);
  await pollAsks(desk, night + 6 * HOUR + 2 * MIN);
  expect(stored(a.id).state).toBe("yes");
});

const SCOPE = "这次事故里关入口、加拦截。不碰玩家数据。", B = "claude-bbbb0002";
test("one yes covers a kind of work for its sessions and hours; each step is noted, then summed up", async () => {
  const t = Date.now(), a = await ask(desk, S, SCOPE, t, undefined, { mandate: { hours: 24, with: [B] } });
  expect(sent[0]).toContain("24 小时内，" + S + "、" + B);
  expect(() => note(desk, S, "关入口", "打开", undefined, t)).toThrow("No mandate"); // asked is not agreed
  react("THUMBSUP", ME);
  await pollAsks(desk, t);
  reactions = [];
  expect(woken.map((w) => w.at(-2))).toEqual([S, B]);
  expect(woken[1]!.at(-1)).toContain("oncall act");
  note(desk, S, "关掉旧入口", "重新打开开关", undefined, t + 1);
  note(desk, B, "加一条拦截", "删掉这条规则", undefined, t + 2);
  expect(() => note(desk, "claude-cccc0003", "关入口", "打开", undefined, t + 3)).toThrow("No mandate");
  expect(() => note(desk, S, "关入口", " ", undefined, t + 3)).toThrow("--undo");
  expect(instead(desk, S, "再关一个", {}, t)).toContain(a.id);
  expect(instead(desk, S, "删数据", { single: true }, t)).toBeUndefined();
  expect(view().text).toContain("做了 2 件");
  await pollAsks(desk, t + HOUR);
  expect(sent).toHaveLength(1);
  await pollAsks(desk, t + 9 * HOUR + MIN); // after 21:00
  expect(sent[1]).toContain("做了 2 件，不用你答复");
  expect(sent[1]).toContain("撤回：删掉这条规则");
  await pollAsks(desk, t + 10 * HOUR);
  expect(sent).toHaveLength(2);
  expect(covers(desk, S, t + 24 * HOUR + 1)).toEqual([]);
});

test("the user ends a mandate with a reply, on the tab, or by changing the login; a no gives none", async () => {
  const t = Date.now(), give = async (text: string, at: number) => { const a = await ask(desk, S, text, at, undefined, { mandate: { hours: 5, with: [] } }); decide(desk, a.id, "yes", "tab", undefined, at); return a; };
  const a = await give(SCOPE, t);
  mine = [{ ...reply(stored(a.id).message!, "收回"), sender: { id: "ou_other" } }];
  await pollAsks(desk, t + MIN);
  expect(active(desk, t + MIN)).toHaveLength(1);
  mine = [reply(stored(a.id).message!, "收回")];
  await pollAsks(desk, t + 2 * MIN);
  expect(active(desk, t + 2 * MIN)).toEqual([]);
  mine = [];
  desk.set("digest-message", "om_sum");
  await give(SCOPE + "0", t + 2 * MIN);
  const old = reply("om_sum", "停");
  mine = [old];
  await pollAsks(desk, t + 3 * MIN);
  expect(active(desk, t + 3 * MIN)).toEqual([]);
  const later = await give(SCOPE + "1", t + 4 * MIN); // the old reply is still among the latest messages
  await pollAsks(desk, t + 5 * MIN);
  expect(active(desk, t + 5 * MIN).map((m) => m.id)).toEqual([later.id]);
  mine = [];
  await perform(desk, acts().find((x) => x.do === "end" && x.id === later.id)!, undefined);
  const b = await give(SCOPE + "2", t + 3 * MIN);
  await perform(desk, acts().find((x) => x.do === "end" && x.id === b.id)!, undefined);
  expect(active(desk, t + 3 * MIN)).toEqual([]);
  await give(SCOPE + "3", t + 4 * MIN);
  desk.set("plan", { ...desk.plan(), owner: "ou_new" });
  expect(active(desk, t + 4 * MIN)).toEqual([]);
  desk.set("plan", { ...desk.plan(), owner: ME });
  const c = await ask(desk, B, SCOPE, t, undefined, { mandate: { hours: 5, with: [] } });
  decide(desk, c.id, "no", "tab");
  expect(covers(desk, B, t)).toEqual([]);
});

test("a session that asks for step after step is pointed to one mandate, and read-only work to its flag", async () => {
  const t = Date.now();
  for (const x of ["一", "二", "三"]) { expect(instead(desk, S, x, {}, t)).toBeUndefined(); await ask(desk, S, x, t); }
  expect(instead(desk, S, "四", {}, t)).toContain("--for <hours>");
  expect(instead(desk, B, "四", {}, t)).toBeUndefined();
  expect(instead(desk, B, "【只读】看表", {}, t)).toContain("--read-only");
  expect(instead(desk, B, "【只读】看表", { readOnly: true }, t)).toBeUndefined();
});

test("a group moved to another session: drafts of the old one go out neither with an earlier yes nor with a later one", async () => {
  const chat = (text: string, id = "oc_shop") => ({ chat: id, title: "Shop", text });
  const open = await hold(desk, S, chat("Draft one")) as Ask, agreed = await hold(desk, S, chat("Draft two")) as Ask, other = await hold(desk, S, chat("Elsewhere", "oc_else")) as Ask;
  decide(desk, agreed.id, "yes", "tab");
  expect(heldDrafts(desk, "oc_shop")).toHaveLength(2);
  dropDrafts(desk, "oc_shop");
  expect(heldDrafts(desk, "oc_shop")).toEqual([]);
  expect(decide(desk, open.id, "yes", "tab")).toBe(false);
  expect(openAsks(desk).map((a) => a.id)).toEqual([other.id]);
  expect(await hold(desk, S, chat("Draft two"))).not.toBe("go");
  woken.length = 0;
  await pollAsks(desk);
  expect(woken).toEqual([]); // the old session is not told to send
});

test("at the Mac a request comes there first, and to Lark only when it is not answered for five minutes, also after a restart", async () => {
  const rang: string[] = [], t = Date.now();
  const at = (d: Desk) => { const run = d.exec; d.present = async () => true; d.exec = async (...c) => { if (c[0] === "osascript") rang.push(c.at(-2)!); return run(...c); }; };
  at(desk);
  const single = await ask(desk, S, TEXT, t), blocked = await ask(desk, S, "The host stopped this", t, undefined, { blocked: true });
  if (process.platform !== "darwin") { expect(sent).toHaveLength(0); await pollAsks(desk, t); expect(sent).toHaveLength(2); return; } // no notification there: at once
  expect((await ask(desk, S, "Another one", t + MIN)).pooled).toBe(true); // rings no more often than before
  expect([rang.length, sent.length]).toEqual([2, 0]);
  expect(openAsks(desk)).toHaveLength(3); // on the tab all the while
  decide(desk, blocked.id, "yes", "tab", undefined, t + 2 * MIN);
  await pollAsks(desk, t + 4 * MIN);
  expect(sent).toHaveLength(0);
  const again = new Desk(desk.api, desk.db.filename.replace(/\/desk\.sqlite$/, ""));
  desk.db.close();
  desk = again;
  desk.exec = async (...c) => { if (c[0] === "osascript") rang.push("again"); return wake; };
  await pollAsks(desk, t + 5 * MIN);
  await pollAsks(desk, t + 6 * MIN);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain(TEXT);
  expect(rang).toHaveLength(2);
  react("THUMBSUP", ME);
  await pollAsks(desk, t + 7 * MIN);
  expect(stored(single.id)).toMatchObject({ state: "yes", via: "lark" });
});

test("away from the Mac it goes to Lark at once; so does a phone that wants to connect", async () => {
  desk.present = async () => false;
  await ask(desk, S, TEXT);
  expect(sent).toHaveLength(1);
  desk.present = async () => { throw Error("not known"); };
  await ask(desk, S, "Blocked", undefined, undefined, { blocked: true });
  expect(sent).toHaveLength(2);
  desk.present = async () => true;
  await ask(desk, "Phone", "", undefined, undefined, { phone: { key: "k", name: "Phone", code: "123456", until: Date.now() + HOUR } });
  expect(sent).toHaveLength(3);
});

test("what was asked at the Mac just before night waits for the morning, and a failed send is repeated with the same key", async () => {
  if (process.platform !== "darwin") return;
  desk.present = async () => true;
  const late = new Date(2026, 11, 24, 22, 58).getTime(), keys: string[] = [], get = desk.api.get;
  desk.api.get = async (...args: string[]) => { const i = args.indexOf("--idempotency-key"); if (i > 0) keys.push(args[i + 1]!); return get(...args); };
  const a = await ask(desk, S, TEXT, late);
  await pollAsks(desk, late + 6 * MIN);
  await pollAsks(desk, late + 3 * HOUR);
  expect(sent).toHaveLength(0);
  await pollAsks(desk, late + 9 * HOUR + 5 * MIN);
  expect(sent).toHaveLength(1);
  expect(stored(a.id).message).toBeDefined();
  keys.length = 0;
  const noon = new Date(2026, 11, 26, 12).getTime(), b = await ask(desk, S, "Stopped", noon, undefined, { blocked: true });
  lark = false;
  await pollAsks(desk, noon + 5 * MIN);
  lark = true;
  await pollAsks(desk, noon + 6 * MIN + 1);
  expect(keys).toHaveLength(2);
  expect(new Set(keys).size).toBe(1);
  expect(stored(b.id).message).toBeDefined();
});
