// What the user calls people: to them, and when speaking of them to others. All names are invented.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { cardOf, denyNick, nickAsks, setTrait, traitsIn } from "../src/platforms/lark/card.ts";
import { unfit } from "../src/platforms/lark/cli.ts";
import { apply, background, behindOf, facts, know, setTag, whoLines, type Learning } from "../src/platforms/lark/know.ts";
import { corrected, fits, namings, nickname, slips } from "../src/platforms/lark/names.ts";
import { behindPrivately } from "../src/platforms/lark/friends.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { setApart } from "../src/platforms/lark/people.ts";
import { People, peopleView, type Contact } from "../src/platforms/lark/people-view.ts";
import { selfNote } from "../src/platforms/lark/self-note.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const GU = "ou_gu", GU2 = "ou_gu2", LU = "ou_lu", DAY = 86_400_000, NOW = Date.parse("2026-12-28T04:00:00Z"), log = console.log;
let desk: Desk, home: string, contacts: Contact[], people: People, day: number;
beforeEach(() => {
  console.log = () => {};
  const api = new OncallApi("ou_me");
  api.identity = () => "ou_me";
  api.resolve = async (_s, name) => { if (name !== "顾言") throw Error("Nobody"); return { scope: "person", name, chat: "oc_gu", peer: GU, since: 0 }; };
  home = tempDir("names-"); day = 0;
  desk = new Desk(api, join(home, "oncall"));
  desk.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] });
  contacts = [{ key: GU, app: "lark", name: "顾言" }, { key: LU, app: "lark", name: "陆小满" }, { key: "wechat:wx_gu", app: "wechat", name: "顾言" }];
  people = new People(desk, () => contacts, () => NOW);
});
afterEach(() => { console.log = log; desk.db.close(); });
type Line = { text: string; mine?: boolean; typed?: boolean };
/** One reading, a day after the one before. p2 is in the chat, c1 and c2 are not. */
const read = (about: object[], lines: Line[], here: Record<string, { who: string; name: string }> = { p2: { who: GU, name: "顾言" } }, others: Record<string, { who: string; name: string }> = {}) => {
  const at = NOW - 30 * DAY + ++day * DAY;
  apply(desk, { id: "r", until: 0, job: { chat: "oc_" + day, name: "群", since: 0 }, upTo: 9, people: { me: { who: "me", name: "me" }, ...here }, others, lines: lines.map((l) => ({ at, mine: true, typed: true, ...l })) } satisfies NonNullable<Learning["run"]>, { about: about.map((x) => ({ proof: [1], ...x })) });
};
const card = (who = GU) => cardOf(traitsIn(desk.db), who, NOW);
const say = (who: string, what: "call" | "mention", text: string, name = who === LU ? "陆小满" : "顾言") => setTrait(desk, who, name, what, text, NOW);

test("learned from what the user typed on two days, the latest wins", () => {
  const call = (text: string, value: string, over = {}) => read([{ who: "p2", what: "call", value }], [{ text, ...over }]);
  call("顾老师，早", "顾老师");
  expect(card().call).toBeUndefined(); // once is not enough
  expect(peopleView(desk, contacts, NOW, "zh").people.find((p) => p.name === "顾言")!.sides[0]!.parts).toMatchObject([{ what: "call", text: "顾老师", sure: false, by: "once" }]);
  call("好的顾老师", "顾老师");
  expect(card().call).toMatchObject({ text: "顾老师", sure: false });
  for (const over of [{ typed: false }, { mine: false }]) for (let i = 0; i < 2; i++) call("言哥在吗", "言哥", over); // an agent, somebody else
  expect(card().call).toMatchObject({ text: "顾老师" });
  for (let i = 0; i < 2; i++) call("阿言，看下", "阿言");
  expect(card().call).toMatchObject({ text: "阿言" });
  for (let i = 0; i < 2; i++) call("顾笨蛋你又忘了", "顾笨蛋");
  for (let i = 0; i < 2; i++) call("在吗", "小言"); // not in the line
  expect(card().call).toMatchObject({ text: "阿言" });
});

test("what others call them is no habit of the user, but it tells who is meant", () => {
  for (let i = 0; i < 2; i++) read([{ who: "p2", what: "aka", value: "言哥" }], [{ text: "言哥来了", mine: false }]);
  expect(card().call).toBeUndefined();
  expect(card().mention).toBeUndefined();
  expect(background(desk, new Set([LU]), NOW, "言哥说可以")).toContain('Whom nicknames in these messages mean: {"言哥":"顾言"}');
});

test("two of one surname: the user is asked, nothing is noted", () => {
  const others = { c1: { who: GU, name: "顾言" }, c2: { who: GU2, name: "顾明远" } };
  for (let i = 0; i < 2; i++) read([{ who: "c1", what: "mention", value: "小顾" }], [{ text: "小顾说明天给" }], {}, others);
  expect(card(GU).mention).toBeUndefined();
  expect(nickAsks(desk)).toMatchObject([{ text: "小顾", who: [GU, GU2] }]);
  people.nick(GU, "小顾");
  expect(card(GU).mention).toMatchObject({ text: "小顾", sure: true });
  expect(card(GU2).mention).toBeUndefined();
  expect(nickAsks(desk)).toEqual([]);
});

test("a direct chat and a group get different names, each the right one", () => {
  say(GU, "call", "顾老师"); say(GU, "mention", "小顾");
  const direct = background(desk, new Set([GU]), NOW, "接口好了吗"), group = background(desk, new Set([LU]), NOW, "顾言那边接口好了吗");
  expect(direct).toContain("顾老师");
  expect(direct).not.toContain("小顾");
  expect(group).toContain('never write it to them: {"顾言":"小顾"}');
  expect(group).not.toContain("顾老师");
  setTrait(desk, GU, "顾言", "call", "言哥", NOW + 1); // from the next message on
  expect(background(desk, new Set([GU]), NOW + 2, "接口好了吗")).toContain("言哥");
});

test("the name for others never reaches the person", async () => {
  say(GU, "call", "顾老师"); say(GU, "mention", "小顾");
  expect(desk.proper({ chat: "oc_g", peer: GU }, "小顾，接口好了", [])).toBe("顾老师，接口好了");
  expect(desk.proper({ chat: "oc_l", peer: LU }, "小顾说接口好了", [])).toBe("小顾说接口好了");
  const run = async () => ({ code: 0, stdout: "{}", stderr: "" }), env = { SHIKIGAMI_HOME: home };
  expect(await unfit(["--user-id", GU, "--text", "小顾，接口好了"], undefined, run as never, env, "zh").catch(String)).toEqual([expect.stringContaining("顾老师")]);
  expect(await unfit(["--user-id", LU, "--text", "小顾说接口好了"], undefined, run as never, env, "zh")).toEqual([]);
});

test("a name that is part of what they are called is no slip", () => {
  const b = { formal: "Katrin Vale", call: "Kat", names: ["KV"] };
  expect(slips("the kva is fine", b)).toEqual([]);
  expect(corrected("KV, done", b)).toBe("Kat, done");
  say(GU, "mention", "顾言");
  expect(behindOf(facts(desk), traitsIn(desk.db), GU, NOW)?.names ?? []).toEqual([]);
});

test("somebody the user answers to, or from outside, gets no guessed name", () => {
  for (let i = 0; i < 2; i++) read([{ who: "p2", what: "call", value: "老顾" }], [{ text: "老顾，在吗" }]);
  expect(background(desk, new Set([GU]), NOW, "")).toContain("老顾");
  setTag(desk, GU, "顾言", "客户", true, NOW);
  expect(background(desk, new Set([GU]), NOW, "")).not.toContain("老顾");
  say(GU, "call", "老顾");
  expect(background(desk, new Set([GU]), NOW, "")).toContain("老顾");
});

test("one sentence sets both, takes one away, or is asked about", () => {
  expect(people.hear("顾言我叫他小顾，私聊叫顾老师").noted).toEqual([{ name: "顾言", what: "mention", text: "小顾" }, { name: "顾言", what: "call", text: "顾老师" }]);
  const got = people.hear("别叫他小顾", false, GU);
  expect(got.noted).toEqual([{ name: "顾言", what: "not", text: "小顾" }]);
  expect(card().mention).toBeUndefined();
  for (let i = 0; i < 3; i++) read([{ who: "c1", what: "mention", value: "小顾" }], [{ text: "小顾说好" }], {}, { c1: { who: GU, name: "顾言" } });
  expect(card().mention).toBeUndefined(); // it does not come back by itself
  people.undo(got.undo!);
  expect(card().mention).toMatchObject({ text: "小顾" });
  expect(people.hear("以后当面叫他言哥", false, GU).noted).toEqual([{ name: "顾言", what: "call", text: "言哥" }]);
  expect(people.hear("我叫陆小满满姐")).toMatchObject({ noted: [], which: { key: LU, name: "陆小满", text: "满姐" } });
  expect(people.hear("To others I call 顾言 Gu").noted).toMatchObject([{ what: "mention", text: "Gu" }]);
  for (const s of ["顾言叫我明天过去", "我叫陆小满来开会", "顾言叫车了", "以后叫他早点来"]) expect(people.hear(s, true, "").noted).toEqual([]);
});

const HAN = "ou_han", both = [{ name: "owen", what: "mention", text: "小韩" }, { name: "owen", what: "call", text: "韩桑" }];
const withOwen = () => contacts.push({ key: HAN, app: "lark", name: "owen" }, { key: "ou_mu", app: "lark", name: "韩木" });
test("the scene may stand on its own after the name, with 但是 and spaces", () => {
  withOwen();
  expect(people.hear("owen 我会叫他小韩，和同事之间，但是私聊他 我会叫 韩桑")).toMatchObject({ noted: both, unclear: [] });
  expect(people.hear("owen，私聊，我叫他韩桑，和同事之间，我叫他小韩").noted).toEqual([both[1]!, both[0]!]);
  expect(people.hear("owen 我叫他小韩，私聊，我叫他韩桑").noted).toEqual(both);
});
test("speaking of somebody: 和同事说 … 时", () => {
  withOwen();
  expect(people.hear("和同事说 owen 时我叫他小韩，但私聊他叫韩桑")).toMatchObject({ noted: both, unclear: [] });
});
test("without 我 the App asks for the scene, a note to oneself is left alone", () => {
  withOwen();
  expect(people.hear("owen 叫他小韩")).toMatchObject({ noted: [], unclear: [], which: { key: HAN, name: "owen", text: "小韩" } });
  expect(selfNote(people, "owen 叫他小韩", "zh")).toBeUndefined();
});
test("sending for somebody is no name", () => {
  withOwen();
  for (const s of ["帮我叫韩木过来", "韩木叫我明天去开会", "我叫了韩木一起吃饭", "我叫了韩木吃饭", "韩木叫他过来", "我叫韩木买咖啡"]) for (const chosen of ["", HAN]) for (const own of [true, false]) {
    const got = people.hear(s, own, chosen);
    expect([s, got.noted, got.which]).toEqual([s, [], undefined]);
  }
});
test("the question can be answered in its own language", () => {
  withOwen();
  for (const lang of ["zh", "en", "ja", "es"] as const) {
    const say = selfNote(people, { zh: "我叫owen小韩", en: "I call owen Kalle", ja: "owenをカルさんと呼ぶ", es: "Llamo a owen Kalle" }[lang], lang)!.say;
    const answers = [...say.matchAll(/[「“«]([^」”»]*owen[^」”»]*)[」”»]/g)].map((m) => m[1]!);
    expect(answers).toHaveLength(2);
    expect(answers.map((a) => people.hear(a, true).noted[0]?.what)).toEqual(["call", "mention"]);
  }
  expect(people.hear("owenをカルさんと呼ばないで").noted).toMatchObject([{ what: "not" }]);
  expect(people.hear("No llames a owen Kalle").noted).toMatchObject([{ what: "not" }]);
});

test("a note to oneself: noted, or asked back once", () => {
  const got = selfNote(people, "跟别人提起顾言我叫小顾", "zh");
  expect(got?.say).toContain("顾言 · 跟别人提起叫 小顾");
  const ask = selfNote(people, "我叫陆小满满姐", "zh")!;
  expect(ask.say).toContain("当面叫，还是跟别人提起");
  expect(selfNote(people, ask.say, "zh")).toBeUndefined();
  expect(selfNote(people, "私聊叫陆小满满姐", "zh")?.say).toContain("当面叫 满姐");
  expect(card(LU).call).toMatchObject({ text: "满姐" });
});

test("in WeChat a private name for others is stopped too", () => {
  setApart(desk, "wechat:wx_gu", "顾言", "call", "阿言", NOW);
  setApart(desk, "wechat:wx_gu", "顾言", "mention", "顾大厨", NOW);
  expect(behindPrivately(desk, "wx_gu")).toMatchObject({ call: "阿言", names: ["顾大厨"] });
});

test("work and private names stay apart", () => {
  setApart(desk, "wechat:wx_gu", "顾言", "call", "阿言", NOW);
  say(GU, "call", "顾老师");
  expect(background(desk, new Set([GU]), NOW, "")).not.toContain("阿言");
  expect(people.hear("微信的顾言，我私聊叫他言言").noted).toMatchObject([{ what: "call", text: "言言" }]);
  expect(card().call).toMatchObject({ text: "顾老师" });
});

test("a nickname finds the person, no nickname means the plain name", async () => {
  await know(desk, ["set", "顾言", "--mention", "小顾"], NOW);
  expect(card().mention).toMatchObject({ text: "小顾", sure: true });
  expect(people.hear("小顾调到成都了").noted).toMatchObject([{ name: "顾言", what: "city" }]);
  say(GU, "call", "-");
  expect(background(desk, new Set([GU]), NOW, "")).toContain("no nickname");
  denyNick(desk, GU, "顾言", "小顾", NOW);
  expect(people.hear("小顾调到杭州了").noted).toEqual([]);
});

test("what counts as a nickname", () => {
  expect(["小顾", "@Kat", "「老顾」", "你", "老板", "13800001111", "顾笨蛋"].map(nickname)).toEqual(["小顾", "Kat", "老顾", undefined, undefined, undefined, undefined]);
  expect([fits("小顾", "顾言"), fits("顾工", "顾言"), fits("阿言", "顾言"), fits("小陆", "顾言"), fits("Kat", "Katrin Vale")]).toEqual([true, true, true, false, true]);
  expect(namings("今天天气不错", () => undefined)).toBeUndefined();
});
