// What is learned from a group that was handed over, and what is not.
import { afterEach, beforeEach, expect, test } from "bun:test";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { groupStudied, studyGroup, studying } from "../src/platforms/lark/group-study.ts";
import { forget } from "../src/platforms/lark/know.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { impressions, setImpression } from "../src/platforms/lark/impression.ts";
import { apart, metBeside, setApart, unmeet } from "../src/platforms/lark/people.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const DAY = 86_400_000, NOW = new Date(2026, 11, 30, 12).getTime(), CHAT = "wechat:1@chatroom", LIN = { who: "wechat:wx_lin", name: "林秋" }, HE = { who: "wechat:wx_he", name: "何田" };
let main: Desk, prompts: string[], reply: object[], id: string, over: string[], n = 0;
const said = (who: string, ago: number, content: string, more: object = {}) => ({ message_id: "m" + ++n, time: NOW - ago, msg_type: "text", content, sender: { id: who }, ...more }) as unknown as LarkMessage;
// Oldest first, as the lines are numbered: 1-4 two days ago, 5-9 today.
const talk = () => [said("wx_me", 2 * DAY, "秋秋 周末去吗"), said("wx_lin", 2 * DAY - 1, "去"), said("wx_he", 2 * DAY - 2, "老规矩 我接你"), said("wx_me", 2 * DAY - 3, "秋秋 带水"), said("wx_me", 9, "秋秋 到了吗"), said("wx_lin", 8, "到了"), said("wx_he", 7, "我在老地方"), said("wx_me", 6, "已为您整理好行程", { marked: true }), said("wx_x", 5, "他住院了")];
const reader = { owner: "wx_me", ours: () => false };
const ask = (rows = talk(), cut?: number) => studyGroup(main, reader, CHAT, rows, [LIN, HE], cut, NOW);
const learn = (about: object[], now = NOW) => { reply = about; ask(); groupStudied(main, now); return apart(main.db).map((x) => [x.name, x.what, x.text, x.by]); };
beforeEach(() => {
  prompts = []; over = []; reply = [];
  main = new Desk(undefined, tempDir("group-study-"));
  main.set("locale", "zh");
  metBeside(main, CHAT, "周末徒步", [{ ...LIN, last: NOW }, { ...HE, last: NOW }]);
  main.agent = (...a: string[]) => {
    if (a[0] === "spawn") { prompts.push(a.at(-1)!); id = a[a.indexOf("--run-id") + 1]!; return { id }; }
    if (a[0] === "cancel") over.push(a[1]!);
    return a[0] === "result" ? { id, state: "ended", code: 0, residual: false, reply: JSON.stringify({ about: reply }) } : {};
  };
});
afterEach(() => main.db.close());

const recalled = () => impressions(main.db).map((i) => i.name + ": " + i.text).sort();
test("what the user calls somebody, how they write to them, and who is close to whom", () => {
  expect(learn([{ who: "p1", what: "call", value: "秋秋", proof: [1, 5] }, { who: "p1", what: "tone", value: "casual", proof: [1, 4, 5] }, { who: "p1", what: "close", value: "p2", proof: [2, 3, 6, 7] }])).toEqual([
    ["林秋", "call", "秋秋", "read"], ["林秋", "tone", "casual", "read"], ]);
  expect(recalled()).toEqual(["何田: 和林秋很熟", "林秋: 和何田很熟"]);
  // Found again, it is still one. Taken away, it stays away.
  learn([{ who: "p1", what: "close", value: "p2", proof: [2, 3, 6, 7] }]);
  expect(recalled()).toHaveLength(2);
  setImpression(main, impressions(main.db).find((i) => i.name === "何田")!.id, "");
  learn([{ who: "p1", what: "close", value: "p2", proof: [2, 3, 6, 7] }]);
  expect(recalled()).toEqual(["林秋: 和何田很熟"]);
  expect(prompts[0]).toContain('"agent":true');
  expect(prompts[0]).toContain('"who":"other"');
});
test("too little proof, an AI's lines and anything else are left out", () => {
  expect(learn([
    { who: "p1", what: "call", value: "秋秋", proof: [1, 4] }, // one day
    { who: "p1", what: "tone", value: "polite", proof: [1, 5, 8] }, // 8 is an AI's
    { who: "p1", what: "close", value: "p2", proof: [2, 6, 7] }, // one side on one day only
    { who: "p2", what: "about", value: "住院了", proof: [3, 7] }, { who: "p9", what: "call", value: "小九", proof: [1, 5] }, { who: "constructor", what: "call", value: "小九", proof: [1, 5] },
  ])).toEqual([]);
});
test("what somebody of a group is, from both sides' lines of two days, and not where a direct chat is read", () => {
  const is = { who: "p1", what: "relation", kind: "friend", value: "朋友", signs: ["hobby"] };
  expect(learn([{ ...is, proof: [1, 4] }])).toEqual([]); // one day
  expect(learn([{ ...is, proof: [1, 5] }])).toEqual([]); // the user's alone
  expect(learn([{ ...is, proof: [1, 2, 6] }])).toEqual([["林秋", "relation", "朋友", "read"]]);
  main.set("friends", { list: [{ key: HE.who, chat: "wx_he", name: HE.name, since: NOW }] });
  expect(learn([{ ...is, who: "p2", proof: [1, 3, 7] }])).toHaveLength(1);
});
test("from when on sessions wrote there, no line counts as the user's own", () => {
  ask(talk(), NOW - DAY);
  reply = [{ who: "p1", what: "call", value: "秋秋", proof: [1, 5] }, { who: "p1", what: "tone", value: "casual", proof: [1, 4, 5] }, { who: "p1", what: "close", value: "p2", proof: [2, 3, 6, 7] }];
  groupStudied(main, NOW);
  expect(apart(main.db)).toEqual([]);
  expect(recalled()).toHaveLength(2);
});
test("the user's word and what a direct chat taught stay, and nobody comes back who was left out", () => {
  setApart(main, LIN.who, LIN.name, "call", "阿秋", NOW);
  setApart(main, LIN.who, LIN.name, "about", "一起钓鱼", NOW, "read");
  unmeet(main, HE.who);
  expect(learn([{ who: "p1", what: "call", value: "秋秋", proof: [1, 5] }, { who: "p1", what: "close", value: "p2", proof: [2, 3, 6, 7] }]).map((x) => x[2])).toEqual(["阿秋"]);
  expect(recalled()).toEqual(["林秋: 一起钓鱼"]);
});
test("says whether there was enough to ask about, and what became of it", () => {
  expect([ask(talk().slice(0, 5)), studying(main)]).toEqual([false, false]);
  expect([ask(), studying(main)]).toEqual([true, true]);
  expect([groupStudied(main, NOW), studying(main)]).toEqual([{ chat: CHAT, ok: true }, false]);
});
test("forgetting everything ends a question that is under way", () => {
  ask();
  expect(studying(main)).toBe(true);
  forget(main);
  expect(over).toEqual([id]);
  groupStudied(main, NOW);
  expect(apart(main.db)).toEqual([]);
});

test("one speaker across days cannot establish a relation, nor can group evidence replace an existing one", () => {
  const guess = { who: "p1", what: "relation", kind: "family", value: "大姨", signs: ["address"] };
  expect(learn([{ ...guess, proof: [2, 6] }])).toEqual([]);
  setApart(main, LIN.who, LIN.name, "relation", "同学", NOW, "read");
  expect(learn([{ ...guess, proof: [1, 2, 6] }])).toEqual([["林秋", "relation", "同学", "read"]]);
});
