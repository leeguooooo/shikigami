// Who somebody is and where they work: read out of chats, corrected by the user, and used before a message goes out. All invented.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { cardLine, cardOf, fetched, orgText, ownCity, partsIn, setTrait, traitsIn } from "../src/platforms/lark/card.ts";
import { unfit } from "../src/platforms/lark/cli.ts";
import { apply, applyTidy, background, concerned, facts, forget, know, learn, likely, nearOf, start, upkeep, whoLines, type Fact, type Learning, type Reader } from "../src/platforms/lark/know.ts";
import { meetHits, misfits } from "../src/platforms/lark/meet.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { careOf } from "../src/platforms/lark/know.ts";
import { readTrusted } from "../src/platforms/lark/trust.ts";
import { noteTold, remembered } from "../src/told.ts";
import { emptyState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", QING = "ou_qing", WANG = "ou_wang", MO = "ou_mo", DAY = 86_400_000, NOW = Date.parse("2026-12-20T10:00:00Z");
const before = process.env.OCS_HOME, log = console.log;
let desk: Desk, home: string, out: string[], asked: string[][], prompts: string[], reply: object;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("card-ocs-");
  home = tempDir("card-"); out = []; asked = []; prompts = []; reply = {};
  console.log = (x: string) => { out.push(x); };
  const api = new OncallApi(ME), ids: Record<string, string> = { 阿青: QING, 小王: WANG, 老莫: MO };
  api.identity = () => ME;
  api.resolve = async (_s, name) => { if (!ids[name]) throw Error("Nobody"); return { scope: "person", name, chat: "oc_k", peer: ids[name], since: 0 }; };
  api.get = async (...a) => { asked.push(a); return { users: a[a.indexOf("--user-ids") + 1]!.split(",").map((open_id) => ({ open_id, localized_name: open_id === ME ? "me" : "阿青", department: "云雀组", is_cross_tenant: open_id === MO })) }; };
  desk = new Desk(api, join(home, "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  desk.agent = (...a) => { if (a[0] === "spawn") { prompts.push(a.at(-1)!); return { id: a[a.indexOf("--run-id") + 1] }; } return { id: a[1], state: "ended", code: 0, residual: false, reply: JSON.stringify(reply) }; };
});
afterEach(() => { console.log = log; desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const env = () => ({ SHIKIGAMI_HOME: home });
const card = (who: string, now = NOW) => cardOf(traitsIn(desk.db), who, now);
/** One reading in which these lines were said, a day after the one before. */
let day = 0;
const read = (about: object[], ...text: string[]) => {
  const at = NOW - 30 * DAY + ++day * DAY;
  apply(desk, { id: "r", until: 0, job: { chat: "oc_" + day, name: "群", since: 0 }, upTo: 9, people: { me: { who: "me", name: "me" }, p2: { who: QING, name: "阿青" }, p3: { who: WANG, name: "小王" }, p4: { who: MO, name: "老莫" } },
    lines: text.map((t) => ({ at, mine: false, typed: false, text: t })) } satisfies NonNullable<Learning["run"]>, { about: about.map((x) => ({ proof: [1], ...x })) });
};
const duty = (id: string, over: Partial<Fact>): void => desk.set("fact:" + id, { id, who: QING, name: "阿青", kind: "role", text: "", state: "guess", first: NOW - 9 * DAY, last: NOW - DAY, seen: 2, days: ["2026-12-10", "2026-12-18"], ...over } satisfies Fact);

test("a value counts after two readings, a newer one replaces it, one contrary reading makes it unknown", () => {
  read([{ who: "p2", what: "city", value: "杭州" }], "我在杭州，下周过去");
  expect(card(QING).city).toBeUndefined();
  read([{ who: "p2", what: "city", value: "杭州" }], "杭州这边网断了");
  expect(card(QING).city).toMatchObject({ text: "杭州", sure: false, firm: false });
  read([{ who: "p2", what: "city", value: "大阪" }], "我现在在大阪上班了");
  expect(card(QING).city).toBeUndefined();
  read([{ who: "p2", what: "city", value: "大阪" }], "大阪办公室有人么");
  expect(card(QING).city).toMatchObject({ text: "大阪" });
  expect(traitsIn(desk.db).map((t) => [t.text, t.state]).sort()).toEqual([["大阪", "on"], ["杭州", "old"]].sort());
});

test("trips, home offices, addresses, made-up proof and strangers are not taken in", () => {
  for (let i = 0; i < 2; i++) {
    read([{ who: "p2", what: "city", value: "上海" }], "这周在上海出差");
    read([{ who: "p2", what: "near", value: "other" }], "我今天居家");
    read([{ who: "p2", what: "city", value: "成都" }], "我到了"); // the lines do not say it
    read([{ who: "p2", what: "office", value: "云栖路 12 号" }], "寄到云栖路 12 号");
    read([{ who: "p9", what: "title", value: "CEO" }, { who: "p2", what: "title", value: "CEO", proof: [7] }, { who: "me", what: "near", value: "same" }, { who: "p2", what: "salary", value: "1" }], "x");
  }
  expect(traitsIn(desk.db)).toEqual([]);
});

test("what the user says beats every reading, and what they took away does not come back", async () => {
  for (let i = 0; i < 3; i++) read([{ who: "p2", what: "near", value: "other" }], "你们办公室在哪");
  expect(card(QING).near).toMatchObject({ text: "no", firm: true });
  await know(desk, ["set", "阿青", "--same-office", "yes", "--title", "前端 leader"], NOW);
  expect(out.at(-1)).toContain("阿青：前端 leader，和用户同一间办公室");
  for (let i = 0; i < 3; i++) read([{ who: "p2", what: "near", value: "other" }], "我不在你们那");
  expect(card(QING).near).toMatchObject({ text: "yes", sure: true });
  for (let i = 0; i < 2; i++) read([{ who: "p3", what: "title", value: "测试" }], "我测完了");
  expect(card(WANG).title?.text).toBe("测试");
  await know(desk, ["set", "小王", "--title", ""], NOW);
  for (let i = 0; i < 3; i++) read([{ who: "p3", what: "title", value: "测试" }], "我测完了");
  expect(card(WANG).title).toBeUndefined();
  await expect(know(desk, ["set", "阿青", "--city", "大阪", "--office", "云栖路 12 号"], NOW)).rejects.toThrow("No addresses");
  expect(card(QING).city).toBeUndefined(); // all of it or nothing
});

test("nobody reports to themselves, also not in a circle", async () => {
  await know(desk, ["set", "小王", "--reports-to", "阿青"], NOW);
  await know(desk, ["set", "阿青", "--reports-to", "老莫"], NOW);
  await expect(know(desk, ["set", "老莫", "--reports-to", "小王"], NOW)).rejects.toThrow("other way round");
  await expect(know(desk, ["set", "老莫", "--reports-to", "老莫"], NOW)).rejects.toThrow("themselves");
  for (let i = 0; i < 3; i++) read([{ who: "p4", what: "boss", value: "p3" }], "我让老莫排期");
  expect(card(MO).boss).toBeUndefined();
});

test("two cities are two places; one city alone is not one office", async () => {
  await know(desk, ["set", "me", "--city", "东京"], NOW);
  await know(desk, ["set", "阿青", "--city", "Tokyo"], NOW);
  expect(card(QING).near).toBeUndefined();
  await know(desk, ["set", "小王", "--city", "杭州"], NOW);
  expect(card(WANG).near).toMatchObject({ text: "no", sure: true });
  await know(desk, ["set", "me", "--office", "3 楼"], NOW);
  await know(desk, ["set", "阿青", "--office", "3楼"], NOW);
  expect(card(QING).near?.text).toBe("yes");
});

test("the time zone gives the user's city only where it can, and a trip does not change it", () => {
  ownCity(desk, "zh", NOW, "Asia/Shanghai"); // all of China
  expect(card("me").city).toBeUndefined();
  ownCity(desk, "zh", NOW, "Asia/Tokyo");
  expect(card("me").city).toMatchObject({ text: "东京", sure: false });
  ownCity(desk, "zh", NOW + DAY, "Asia/Singapore");
  expect(card("me", NOW + DAY).city?.text).toBe("东京");
  ownCity(desk, "zh", NOW + 16 * DAY, "Asia/Singapore");
  expect(card("me", NOW + 16 * DAY).city?.text).toBe("新加坡");
});

test("departments come from Lark once a week in few requests; other companies are left out", async () => {
  duty("a", {}); duty("b", { who: MO, name: "老莫" });
  await upkeep(desk, NOW);
  expect(asked).toEqual([]); // nothing before the user starts the learning
  start(desk);
  await upkeep(desk, NOW + DAY);
  await upkeep(desk, NOW + DAY + 11 * 60_000);
  await upkeep(desk, NOW + 3 * DAY);
  expect(asked).toHaveLength(1); // the two people and the user
  expect(card(QING).team).toMatchObject({ text: "云雀组", sure: true });
  expect(card(MO).team).toBeUndefined();
  await upkeep(desk, NOW + 9 * DAY);
  expect(asked).toHaveLength(2);
});

test("a sentence the user noted before goes onto the card and stays", async () => {
  duty("s", { area: "frontend", text: "前端 leader，人在杭州，和我不在一个办公室", state: "yes", said: true });
  await know(desk, ["card", "阿青"], NOW);
  expect(JSON.parse(out.at(-1)!)).toMatchObject({ title: { value: "前端 leader", from: "the user" }, city: { value: "杭州" }, "same-office": { value: "no" } });
  expect(facts(desk)[0]).toMatchObject({ state: "yes" });
  expect(partsIn("负责后端登录")).toEqual([]);
  expect(partsIn("这两天在上海出差")).toEqual([]);
  expect(partsIn("和小王不在同一个办公室")).toEqual([]);
  expect(partsIn("他就坐我对面")).toEqual([{ what: "near", text: "yes" }]);
});

test("a likely duty is used and marked; done once, or against what the user said they are, it is not", async () => {
  duty("one", { project: "Heron", area: "frontend", module: "首页", seen: 1, days: ["2026-12-18"] });
  duty("day", { project: "Heron", area: "frontend", module: "搜索", days: ["2026-12-18"] });
  duty("ok", { project: "Heron", area: "frontend", module: "登录" });
  duty("no", { project: "Heron", area: "backend", module: "支付" });
  expect(facts(desk).filter((f) => likely(f, NOW)).map((f) => f.id).sort()).toEqual(["no", "ok"]);
  const text = "Heron 的支付和登录都报错";
  expect(concerned(env(), text, "zh", NOW)).toEqual(["阿青: Heron · 前端 · 登录?", "阿青: Heron · 后端 · 支付?"]);
  await know(desk, ["set", "阿青", "--title", "前端 leader"], NOW);
  expect(concerned(env(), text, "zh", NOW)).toEqual(["阿青: Heron · 前端 · 登录?"]);
  const draft = background(desk, new Set([QING]), NOW, text);
  expect(draft).toContain("only probable: [\"阿青: Heron · Frontend · 登录\"]");
  expect(draft).not.toContain("支付");
  expect(draft).not.toContain("Confirmed by the owner");
  for (let i = 0; i < 9; i++) duty("m" + i, { project: "P" + i, area: "frontend", seen: 3 });
  expect(background(desk, new Set([QING]), NOW).match(/阿青: P\d/g)).toHaveLength(5);
});

test("one person's fragments are put together once, what is left out stays as spare and can be learned again", async () => {
  for (let i = 0; i < 8; i++) duty("f" + i, { project: i < 5 ? "Heron" : "Swift", area: i < 5 ? "frontend" : "ops", text: "修了问题 " + i, seen: 1, days: undefined });
  duty("said", { text: "前端 leader，周会主持", state: "yes", said: true });
  start(desk);
  reply = { duties: [{ project: "Heron", area: "frontend", module: null, text: "整体前端", from: ["f0", "f1", "f2", "f3", "f4"] }, { project: "Made up", area: null, module: null, text: "", from: ["f5"] }, { project: "Swift", text: "x", from: ["nope"] }], said: [{ id: "said", what: "city", value: "杭州" }] };
  const reader: Reader = { chats: async () => [], read: async () => [], agent: () => false };
  await learn(desk, reader, NOW);
  await learn(desk, reader, NOW);
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).toContain("修了问题 7");
  const list = facts(desk);
  expect(list.filter((f) => f.state === "guess")).toMatchObject([{ project: "Heron", area: "frontend", text: "整体前端", seen: 5 }]);
  expect(list.filter((f) => f.state === "spare")).toHaveLength(8);
  expect(list.find((f) => f.id === "said")!.state).toBe("yes");
  expect(card(QING).city).toBeUndefined(); // the sentence does not say it
  for (let i = 0; i < 4; i++) await learn(desk, reader, NOW + DAY);
  expect(prompts).toHaveLength(1);
  expect(applyTidy(desk, QING, [], "nonsense")).toBeFalse();
  apply(desk, { id: "r", until: 0, job: { chat: "oc_z", name: "群", since: 0 }, upTo: 9, people: { p2: { who: QING, name: "阿青" } }, lines: [{ at: NOW, mine: false, typed: false }] }, { facts: [{ who: "p2", kind: "role", project: "Swift", area: "ops", text: "", proof: [1] }] });
  expect(facts(desk).filter((f) => f.state === "guess")).toHaveLength(2);
});

test("ways to meet: proposals are found, what happened and other uses of the words are not", () => {
  for (const s of ["打个电话说吧", "要不语音聊一下", "开个线上会议对一下", "拉个飞书会议", "can we hop on a quick call?", "電話して"]) expect([s, meetHits(s).map((x) => x.way)[0]]).toEqual([s, "call"]);
  for (const s of ["你过来一下", "我去你工位看看", "当面说吧", "下楼聊", "swing by my desk"]) expect([s, meetHits(s).map((x) => x.way)[0]]).toEqual([s, "visit"]);
  for (const s of ["日志发过来看看", "这个迁移过来吧", "昨天打过电话了", "不用过来", "电话号码那个字段是空的", "刚才当面说过", "视频上传失败", "call the API twice", "先别打电话"]) expect([s, meetHits(s)]).toEqual([s, []]);
  expect(misfits("打个电话说吧", true)).toEqual(["打个电话"]);
  expect(misfits("打个电话说吧", false)).toEqual([]);
  expect(misfits("你过来一下", false)).toHaveLength(1);
  expect(misfits("你过来一下", undefined)).toEqual([]);
  expect(misfits("行，打个电话", true, ["方便打个电话么"])).toEqual([]);
});

test("a direct message that does not fit is stopped, and only looked up when it proposes to meet", async () => {
  await know(desk, ["set", "阿青", "--same-office", "yes"], NOW);
  await know(desk, ["set", "小王", "--city", "杭州", "--same-office", "no"], NOW);
  expect(nearOf(env(), NOW)).toEqual(new Map([[QING, true], [WANG, false]]));
  const calls: string[] = [], run = async (args: readonly string[]) => { calls.push(args[1]!); const who = args.includes("oc_w") ? WANG : QING;
    return { code: 0, stderr: "", stdout: JSON.stringify(args[0] === "auth" ? { identities: { user: { openId: ME, status: "ready" } } } : { ok: true, data: { messages: [{ message_id: "om_1", chat_id: "oc_q", content: "在么", sender: { id: who, name: who === WANG ? "小王" : "阿青", sender_type: "user" } }] } }) }; };
  const check = (text: string, chat = "oc_q") => unfit(["--as", "user", "--chat-id", chat, "--text", text], chat, run, env() as never, "zh").then((x) => x.join("\n") || null);
  expect(await check("登录修好了")).toBeNull();
  expect(calls).toEqual([]);
  expect(await check("打个电话说吧")).toContain("阿青和用户在同一间办公室");
  expect(await check("你过来看下")).toBeNull();
  expect(await check("你过来看下", "oc_w")).toContain("小王和用户不在一处");
  expect(await unfit(["--message-id", "om_1", "--text=打个电话说吧"], undefined, run, env() as never, "zh")).toEqual([expect.stringContaining("打个电话")]);
});

test("a wake says who wrote once per context, and not to propose a meeting where the place is unknown", async () => {
  expect(whoLines(env(), [QING], [], "zh", NOW)).toEqual({ lines: [], tells: [] });
  await know(desk, ["set", "阿青", "--title", "前端 leader", "--reports-to", "老莫"], NOW);
  await know(desk, ["tag", "阿青", "同事"], NOW);
  const first = whoLines(env(), [QING], [], "zh", NOW);
  expect(first.lines).toEqual(["阿青：同事，前端 leader，汇报给老莫", expect.stringContaining("别提打电话")]);
  expect(whoLines(env(), [QING], first.tells, "zh", NOW).lines).toEqual([]);
  await know(desk, ["set", "阿青", "--same-office", "yes"], NOW);
  const second = whoLines(env(), [QING], first.tells, "zh", NOW);
  expect(second.lines).toEqual(["资料变了，以这条为准：阿青：同事，前端 leader，和用户同一间办公室，汇报给老莫"]);
  // Back to what it was: the session believes the newer one, so it is told again.
  const state = emptyState();
  noteTold(state, "claude-a", first.tells, null, NOW);
  noteTold(state, "claude-a", second.tells, null, NOW);
  await know(desk, ["set", "阿青", "--same-office", ""], NOW);
  const third = whoLines(env(), [QING], remembered(state.told!["claude-a"], null, NOW), "zh", NOW);
  expect(third.lines).toEqual(["资料变了，以这条为准：阿青：同事，前端 leader，汇报给老莫"]);
  expect(whoLines(env(), [QING], third.tells.concat("place"), "zh", NOW).lines).toEqual([]);
});

test("a guess that became certain is not told again, and what was taken away is", () => {
  for (let i = 0; i < 2; i++) read([{ who: "p3", what: "city", value: "杭州" }], "我在杭州这边");
  const first = whoLines(env(), [WANG], [], "zh", NOW);
  expect(first.lines[0]).toContain("多半在杭州");
  setTrait(desk, WANG, "小王", "city", "杭州", NOW);
  expect(whoLines(env(), [WANG], first.tells, "zh", NOW).lines).toEqual([]);
  setTrait(desk, WANG, "小王", "city", "", NOW);
  setTrait(desk, QING, "阿青", "title", "设计师", NOW);
  expect(whoLines(env(), [WANG], first.tells, "zh", NOW).lines).toEqual([expect.stringContaining("已经去掉")]);
});

test("the organisation: by team, who leads first, guesses marked, the rest listed apart", () => {
  setTrait(desk, MO, "老莫", "title", "技术总监", NOW);
  fetched(desk, QING, "阿青", "team", "云雀组", "book", NOW);
  setTrait(desk, QING, "阿青", "boss", "老莫", NOW, MO);
  fetched(desk, WANG, "小王", "team", "云雀组", "book", NOW);
  for (let i = 0; i < 2; i++) read([{ who: "p3", what: "boss", value: "p2" }, { who: "p3", what: "city", value: "杭州" }], "杭州这边，青姐排的期");
  setTrait(desk, "ou_solo", "小白", "city", "成都", NOW);
  const all = traitsIn(desk.db), text = orgText([MO, QING, WANG, "ou_solo"].map((w) => cardOf(all, w, NOW)), "zh");
  expect(text.split("\n")).toEqual(["没有团队", "  老莫 · 技术总监", "    阿青 · 云雀组", "      小王? · 杭州?", "放不进去的: 小白 · 成都"]);
  expect(cardLine(cardOf(all, WANG, NOW), [], "zh")).toBe("小王：团队：云雀组，多半在杭州，多半汇报给阿青");
});

test("a card gives nobody trust, and forgetting everything forgets it", async () => {
  await know(desk, ["set", "老莫", "--title", "老板", "--same-office", "yes"], NOW);
  expect(readTrusted(env() as never, ME)?.people ?? {}).toEqual({});
  expect(careOf(desk)).toEqual({ superiors: new Set(), first: new Set() });
  forget(desk);
  expect(traitsIn(desk.db)).toEqual([]);
});

test("lines of two days in one reading are enough to show it as a guess, and a trip among them takes nothing away", () => {
  const D = 86_400_000, lines = [{ at: NOW - 3 * D, text: "我这两天在上海出差" }, { at: NOW - 2 * D, text: "我在成都了" }, { at: NOW - D, text: "成都这边网断了" }].map((l) => ({ ...l, mine: false, typed: false }));
  const once = (value: string, proof: number[]) => apply(desk, { id: "r", until: 0, job: { chat: "oc_x", name: "群", since: 0 }, upTo: 9, people: { p2: { who: QING, name: "阿青" } }, lines }, { about: [{ who: "p2", what: "city", value, proof }] });
  once("上海", [1]);
  expect(traitsIn(desk.db)).toEqual([]);
  once("成都", [1, 2]);
  expect(card(QING).city).toBeUndefined(); // one day, without the trip
  desk.db.run("delete from local where k like 'trait:%'");
  once("成都", [1, 2, 3]);
  expect(card(QING).city).toMatchObject({ text: "成都", sure: false, firm: false });
  once("成都", [1, 2, 3]); // the same messages again
  expect(card(QING).city).toMatchObject({ firm: false });
});
