// What somebody is to the user: what is settled without an AI, what an answer has to show, and what the card says of it.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { ASKS_A_DAY, asked, befriend, befriended, friend, friendPrompt, personal } from "../src/platforms/lark/friends.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { apart, link, metBeside, metDirect, setApart } from "../src/platforms/lark/people.ts";
import { People, peopleView } from "../src/platforms/lark/people-view.ts";
import { fetched } from "../src/platforms/lark/card.ts";
import { circleHints, fromRemark, hintsOf, kindOf, KINDS, relationIn } from "../src/platforms/lark/relation.ts";
import { recordCircle, sweep } from "../src/platforms/lark/sweep.ts";
import { CASES, chatOf, tell } from "./relation-set.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const NOW = new Date(2026, 11, 30, 12).getTime(), DAY = 86_400_000, HE = "wechat:wxid_case", OU = "ou_lin";
let desk: Desk, prompts: string[], answer: object[], id = "";
beforeEach(() => {
  desk = new Desk(undefined, tempDir("relation-"));
  desk.set("locale", "zh");
  prompts = []; answer = [];
  desk.agent = (...a: string[]) => {
    if (a[0] === "spawn") { prompts.push(a.at(-1)!); id = a[a.indexOf("--run-id") + 1]!; return { id }; }
    return a[0] === "result" ? { id, state: "ended", code: 0, residual: false, reply: JSON.stringify({ about: answer }) } : {};
  };
});
afterEach(() => desk.db.close());
const part = () => peopleView(desk, [{ key: HE, app: "wechat", name: "林秋" }], NOW, "zh", new Set(["wechat"])).people.flatMap((p) => p.sides).find((s) => s.key === HE)!.parts.find((p) => p.what === "relation");
const says = (kind: string, value: string, proof: number[], signs = ["work"]) => ({ what: "relation", kind, value, signs, proof });

test("a word belongs to one kind, also those that the app offers", () => {
  const offers = [["家人", "朋友", "同学", "同事", "前同事", "客户", "邻居", "网友"], ["Family", "Friend", "Schoolmate", "Colleague", "Former colleague", "Client", "Neighbour", "Online friend"], ["家族", "友人", "同級生", "同僚", "元同僚", "取引先", "近所の人", "ネットの知り合い"], ["Familia", "Amigo", "Compañero de clase", "Compañero de trabajo", "Excompañero de trabajo", "Cliente", "Vecino", "Conocido de internet"]];
  const kinds = ["family", "friend", "classmate", "colleague", "former", "client", "service", "online"];
  for (const l of offers) {
    expect(l.map(kindOf)).toEqual(kinds as never);
    for (const w of l) setApart(desk, HE, "林秋", "relation", w, NOW); // none is too long
  }
  expect([...KINDS] as string[]).toEqual(kinds);
  expect(["表哥", "师兄", "女儿的老师", "发小", "老板", "某人"].map(kindOf)).toEqual(["family", "classmate", "service", "friend", undefined, undefined]);
});
test("a remark settles it only where it is nothing but the word", () => {
  expect(["妈", "老婆", "二舅", "房东", "前同事"].map((r) => fromRemark(r)?.kind)).toEqual(["family", "family", "family", "service", "former"]);
  expect(["李哥", "王总", "孙老师", "陈姐", "房东小王推荐的", "妈妈群群主", ""].map(fromRemark)).toEqual(Array(7).fill(undefined));
});
test("names are only hinted at, and never go to the AI", async () => {
  expect(hintsOf("孙老师", ["三年级2班家长群", "绿洲家装", "高三2班"])).toEqual(["the owner's name for them has: teacher, often a courtesy", "both are in a group like: parents of pupils", "both are in a group like: home building or shopping", "both are in a group like: school"]);
  await tell({ remark: "孙老师", groups: ["海棠一家人"], is: null, lines: ["<在吗", ">在", "<好"] }, desk, async () => {});
  expect(prompts[0]).toContain('Hints: ["the owner');
  expect(prompts[0]).not.toMatch(/孙老师|海棠|both are in a group/);
  expect(friendPrompt("zh", [])).not.toContain("Hints: ");
});
test("an answer needs its lines, days and sort of talk; a former colleague needs a line that says so", () => {
  const days = ["2026-12-09", "2026-12-03", "2026-12-09"];
  expect(relationIn(says("colleague", "同事", []), days, false)).toEqual({ kind: "colleague", text: "同事", why: { days: ["2026-12-03", "2026-12-09"], signs: ["work"] } });
  expect(relationIn(says("former", "前同事", []), days, true)?.kind).toBe("former");
  for (const [x, d, gone] of [[says("former", "前同事", []), days, false], [says("former", "同事", []), days, true], [says("colleague", "前同事", []), days, false], [says("friend", "朋友", [], ["remark", "x"]), days, false], [says("friend", "朋友", []), [], false], [says("boss", "某人", []), days, false]] as const)
    expect(relationIn(x, d, gone)).toBeUndefined();
});
test("in the made-up chats every former colleague has such a line, and an answer that ignores it is dropped", async () => {
  for (const c of CASES.filter((c) => !c.remark || !fromRemark(c.remark))) {
    const d = new Desk(undefined, tempDir("relation-case-"));
    d.agent = desk.agent;
    answer = [says("former", "前同事", chatOf(c).map((_, i) => i + 1))];
    const got = await tell(c, d, async () => {});
    if (c.is === "former") expect(got).toBe("former");
    else if (!/离职|辞职/.test(c.lines.join())) expect(got).toBeNull();
    d.db.close();
  }
});
test("the card says what it is by, that nothing was found, and the user's word stays", async () => {
  const c = CASES.find((x) => x.is === "colleague")!, people = new People(desk, () => [{ key: HE, app: "wechat", name: "林秋" }], () => NOW);
  expect(part()).toBeUndefined();
  answer = [];
  await tell(c, desk, async () => {});
  expect(part()).toEqual({ what: "relation", text: "", sure: false, by: "unclear" });
  answer = [says("client", "老板", [1, 5])];
  desk.set("friends", { list: [{ ...friend(desk, HE)!, at: undefined, wait: undefined, read: undefined }] });
  await tell(c, desk, async () => {});
  expect(part()).toMatchObject({ text: "老板", sure: false, by: "read", kind: "client", why: { signs: ["work"] } });
  expect(part()!.why!.days).toHaveLength(2);
  people.set([HE], "relation", "老板");
  expect(part()).toEqual({ what: "relation", text: "老板", sure: true, by: "said", kind: "client" }); // confirmed
  setApart(desk, HE, "林秋", "relation", "同学", NOW, "read", { kind: "classmate", why: { days: [], signs: ["school"] } });
  expect(part()!.text).toBe("老板");
  people.set([HE], "relation", "");
  expect(part()).toBeUndefined(); // cleared, and not asked for again
});
test("the same person in the company is a colleague, and a former one once they left", () => {
  setApart(desk, HE, "林秋", "relation", "朋友", NOW, "read");
  link(desk, { app: "lark", key: OU, name: "林秋" }, { app: "wechat", key: HE, name: "林秋" }, "said", NOW);
  expect(part()!.text).toBe("朋友"); // somebody of another company, for all that is known
  fetched(desk, OU, "林秋", "team", "海棠组", "book", NOW);
  expect(part()).toEqual({ what: "relation", text: "同事", sure: false, by: "company", kind: "colleague" });
  desk.set("left", { owner: "ou_me", asked: {}, chatted: 0, people: { [OU]: { name: "林秋", at: NOW } } });
  expect(part()).toMatchObject({ text: "前同事", kind: "former" });
  setApart(desk, HE, "林秋", "relation", "表妹", NOW);
  expect(part()).toMatchObject({ text: "表妹", sure: true, kind: "family" });
});
test("family by the remark: nothing is read, and nobody is asked", async () => {
  let read = 0;
  sweep(desk, true, NOW);
  befriend(desk, { key: HE, chat: "wxid_case", name: "林秋", auto: true, days: [] }, true, NOW);
  await befriended(desk, { owner: "wxid_me", ours: () => false, past: async () => { read++; return []; }, remarks: async () => new Map([["wxid_case", "妈妈"]]) }, NOW);
  expect([read, prompts.length, friend(desk, HE)!.kin, part()]).toMatchObject([0, 0, true, { text: "妈妈", kind: "family", why: { signs: ["remark"] } }]);
  expect(personal(desk, HE)).toBe(true);
});
test("only a friend by a later reading does not replace what says more", async () => {
  setApart(desk, HE, "林秋", "relation", "同学", NOW, "read");
  answer = [says("friend", "朋友", [1], ["daily"])];
  await tell(CASES[0]!, desk, async () => {});
  expect(apart(desk.db).find((n) => n.what === "relation")!.text).toBe("同学");
});
test("those the user named count among the questions of a day, and wait when they are used up", async () => {
  for (let i = 0; i < ASKS_A_DAY; i++) asked(desk, NOW);
  befriend(desk, { key: HE, chat: "wxid_case", name: "林秋" }, true, NOW);
  const reader = { owner: "wxid_me", ours: () => false, past: async () => chatOf(CASES[0]!) };
  await befriended(desk, reader, NOW);
  expect(prompts).toHaveLength(0);
  await befriended(desk, reader, NOW + DAY);
  expect(prompts).toHaveLength(1);
});

test("explicit remarks and shared topics have separate evidence", () => {
  for (const text of ["大姨", "姨夫", "二姨夫", "小姨丈", "姑夫"]) expect(fromRemark(text)).toEqual({ kind: "family", text, why: { days: [], signs: ["remark"] } });
  for (const name of ["王姨", "大姨的邻居", "姨夫群", "游戏群群主", "小学同学群"]) expect(fromRemark(name)).toBeUndefined();
  expect(fromRemark("小学同学")?.kind).toBe("classmate");
  const titles = ["小学二班家长群", "小学同学群", "高中同学群", "大学校友", "游戏群", "业主一家人", "公司大家庭", "亲戚群", "亲友团购", "未知"];
  expect(titles.map((name): string | undefined => circleHints([{ name, chat: "x" }])[0]?.kind)).toEqual(["parents", "primaryClass", "classmate", "school", "gaming", "neighbor", "work", "family", undefined, undefined]);
  expect(circleHints(["a", "b", "b"].map((chat) => ({ chat, name: "游戏群" })))).toEqual([{ kind: "gaming", count: 2 }]);
  for (const [i, name] of ["秘密亲戚群", "秘密游戏群", "秘密游戏群"].entries()) metBeside(desk, "wechat:g" + i, name, [{ who: HE, name: "大姨", last: NOW }]);
  const view = () => peopleView(desk, [], NOW).people.find((p) => p.id === HE)!;
  expect(view().circleHints).toEqual([{ kind: "gaming", count: 2 }, { kind: "family", count: 1 }]);
  expect(view().sides[0]?.unsorted).toBe(true);
  expect(personal(desk, HE)).toBe(false);
  expect(part()).toBeUndefined();
  expect(JSON.stringify(hintsOf("秘密备注", titles.map((n) => "秘密" + n)))).not.toContain("秘密");
  setApart(desk, HE, "林秋", "relation", "客户", NOW);
  expect(part()).toMatchObject({ text: "客户", sure: true });
  expect(view().circleHints).toHaveLength(2);
});

test("old direct contacts get a remark pass without history, including those outside the reading queue", async () => {
  sweep(desk, true, NOW);
  desk.set("friends", { list: [{ key: HE, chat: "wxid_case", name: "林秋", since: NOW, at: NOW, wait: NOW + DAY, auto: true }] });
  for (const chat of ["short", "corrected", "cleared"]) metDirect(desk, { who: "wechat:" + chat, name: "林", last: NOW }, "wechat:" + chat);
  for (const chat of ["corrected", "cleared"]) setApart(desk, "wechat:" + chat, "林", "relation", "客户", NOW);
  setApart(desk, "wechat:cleared", "林", "relation", "", NOW);
  let reads = 0, calls = 0;
  const reader = { owner: "wxid_me", ours: () => false, past: async () => { reads++; return []; }, remarks: async (ids: readonly string[]) => {
    calls++;
    return new Map(ids.map((id) => [id, id === "short" ? "大姨" : "姨夫"]));
  } };
  await befriended(desk, reader, NOW);
  await befriended(desk, reader, NOW + 1);
  expect([calls, reads, prompts.length]).toEqual([1, 0, 0]);
  expect(part()).toMatchObject({ text: "姨夫", kind: "family", why: { signs: ["remark"] } });
  expect(Object.fromEntries(apart(desk.db).map((n) => [n.key, n.text]))).toEqual({ [HE]: "姨夫", "wechat:short": "大姨", "wechat:corrected": "客户" });
});

test("a quiet member of a primary school group gains context, not a new identity or a fake conversation", () => {
  metDirect(desk,{who:HE,name:"Lin",last:NOW-7*DAY},HE);
  const view=()=>peopleView(desk,[],NOW,"zh",new Set(["wechat"])).people;
  const group={chat:"s1@chatroom",name:"金桥小学同学群"};
  recordCircle(desk,group,["wxid_case","wxid_stranger"],new Set());
  expect(view().find(p=>p.id===HE)?.circleHints).toEqual([{kind:"primaryClass",count:1}]);
  expect(desk.get("met:"+HE)).toMatchObject({last:NOW-7*DAY,chats:[HE]});
  expect(desk.get("met:wechat:wxid_stranger")).toBeUndefined();
  expect(part()?.kind).not.toBe("classmate");
  recordCircle(desk,group,["wxid_other"],new Set());
  expect(view().find(p=>p.id===HE)?.circleHints).toBeUndefined();
});

test("confirmed titles are proposed as a pair and clearing one removes the suggestion", () => {
  const other = "wechat:wxid_aunt";
  const contacts = [{key:HE,app:"wechat" as const,name:"老周"},{key:other,app:"wechat" as const,name:"小林"}];
  const list=()=>peopleView(desk,contacts,NOW,"zh",new Set(["wechat"])).people;
  setApart(desk,HE,"老周","relation","姨夫",NOW);
  setApart(desk,other,"小林","relation","大姨",NOW);
  expect(list().find(p=>p.id===HE)?.kinPair).toMatchObject({state:"ask",other:"大姨",id:other});
  setApart(desk,other,"小林","relation","",NOW);
  expect(list().find(p=>p.id===HE)?.kinPair).toBeUndefined();
});
