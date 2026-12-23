// Times as the user says them: a clear one is taken as said, an unclear one is never guessed.
import { expect, test } from "bun:test";
import { nextTime, Unclear, when, type Doubt } from "../src/platforms/lark/followup-time.ts";
import { follow, intent } from "../src/platforms/lark/oncall-policy.ts";
import { graveHits } from "../src/platforms/lark/request.ts";

const NOW = new Date(2026, 11, 23, 14, 0).getTime(); // a Wednesday
const at = (month: number, day: number, h: number, m = 0, year = 2026) => new Date(year, month - 1, day, h, m).getTime();
const doubt = (text: string): Doubt | undefined => { try { when(text, NOW); return undefined; } catch (e) { return (e as Unclear).why; } };

test("one time, in Chinese and English", () => {
  const times: [string, number][] = [
    ["明早九点", at(12, 24, 9)], ["下午三点半", at(12, 23, 15, 30)], ["明晚八点", at(12, 24, 20)], ["周五上午10点", at(12, 25, 10)], ["下周一 9:30", at(12, 28, 9, 30)],
    ["1月5日上午十点", at(1, 5, 10, 0, 2027)], ["25号九点一刻", at(12, 25, 9, 15)], ["2026-12-24 03:30", at(12, 24, 3, 30)], ["三天后上午十点", at(12, 26, 10)],
    ["tomorrow 9am", at(12, 24, 9)], ["on Friday at 14:00", at(12, 25, 14)], ["Dec 25 at noon", at(12, 25, 12)], ["２小时后", at(12, 23, 16)], ["in half an hour", at(12, 23, 14, 30)],
  ];
  for (const [text, time] of times) expect([text, when(text, NOW).at]).toEqual([text, time]);
  expect(when("两小时后", NOW).exact).toBeFalse();
});

test("what could mean two things, is over or is not understood is refused", () => {
  const cases: [string, Doubt][] = [["明早", "none"], ["", "none"], ["明天三点", "half"], ["tomorrow at 3", "half"], ["今晚十二点", "half"], ["今天九点", "past"], ["这周一九点", "past"], ["2月30日九点", "words"],
    ["有空的时候", "words"], ["明天上午九点到十点", "words"], ["next Monday 9am", "day"], ["2028-01-01 09:00", "far"], ["10小时后", "night"], ["每天", "none"], ["每周九点", "words"]];
  for (const [text, why] of cases) expect([text, doubt(text)]).toEqual([text, why]);
});

test("repeating: its days, and an end in any case", () => {
  expect(when("每个工作日 9:30 到 12月31日", NOW)).toMatchObject({ at: at(12, 24, 9, 30), repeat: { days: [1, 2, 3, 4, 5], hour: 9, minute: 30, until: new Date(2026, 11, 31, 23, 59, 59).getTime() } });
  expect(when("every Monday and Thursday 10am", NOW).repeat!.days).toEqual([1, 4]);
  const daily = when("每天九点", NOW).repeat!;
  expect(new Date(daily.until).toDateString()).toBe(new Date(2027, 0, 22).toDateString()); // 30 days when nothing is said
  expect(nextTime(daily, at(1, 22, 8, 0, 2027))).toBe(at(1, 22, 9, 0, 2027));
  expect(nextTime(daily, at(1, 22, 10, 0, 2027))).toBeNull();
  expect(doubt("每天九点 到 2028-01-01")).toBe("far");
});

test("a message to oneself is taken apart; other commands stay what they were", () => {
  expect(intent("式神 明早九点问下小林好了没？")).toEqual({ action: "follow", op: "add", when: "明早九点", rest: "小林好了没？" });
  expect(follow("Shikigami tomorrow 9am ask Karl if it is done")).toEqual({ op: "add", when: "tomorrow 9am", rest: "Karl if it is done" });
  expect(follow("式神 明天上午十点在登录联调群里问下好了没")).toEqual({ op: "add", when: "明天上午十点", rest: "好了没", group: "登录联调群" });
  expect(follow("式神 明早九点微信上问下小林好了没")).toMatchObject({ when: "明早九点", wechat: true });
  expect(follow("式神 问下小林好了没")).toMatchObject({ op: "add", when: "" });
  expect(follow("式神 跟进")).toEqual({ op: "list" });
  expect(follow("式神 取消跟进 3")).toEqual({ op: "cancel", id: "3" });
  expect(follow("式神 跟进 3 改到 明天上午十点")).toEqual({ op: "move", id: "3", when: "明天上午十点" });
  expect(follow("Shikigami move follow-up 3 to tomorrow 10am")).toEqual({ op: "move", id: "3", when: "tomorrow 10am" });
  for (const line of ["式神 接管群 每日问答", "式神 我来接手群 跟进组", "式神 有什么问题", "式神 状态", "你现在接管了谁？"]) expect([line, follow(line)]).toEqual([line, null]);
  expect(intent("式神 接管群 每日问答")).toMatchObject({ action: "start", scope: "group" });
});

test("asking how a release stands is fine, having one done is not", () => {
  for (const x of ["上线了没", "v1.2 发生产了吗", "发版进度怎么样", "好了没", "if the release is out", "Is the deploy done?", "any news on the release"]) expect([x, graveHits(x)]).toEqual([x, []]);
  for (const x of ["把旧表删了吧", "帮忙上线一下", "能不能开一下权限", "你把密码发我", "to deploy it", "please get it deployed", "give me access", "Could you delete the table?", "Is it done? Then please deploy."]) expect([x, graveHits(x).length]).toEqual([x, 1]);
});
