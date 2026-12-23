// Who does what, in parts: project, area, module and details, guessed by the AI and corrected by the user.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import type { Locale } from "../src/platforms/lark/oncall-view.ts";
import { areaOf, mentions, phrase } from "../src/platforms/lark/duty.ts";
import { amend, apply, background, concerned, facts, forget, judge, know, learnPrompt, projectNames, projects, sameProject, type Fact, type Learning } from "../src/platforms/lark/know.ts";
import { partyNoteText } from "../src/platforms/lark/party/cli.ts";
import { joinParty, partyBatchNote, pollParty, type PartyMember } from "../src/platforms/lark/party/party.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", KARL = "ou_karl", LIN = "ou_lin", before = process.env.OCS_HOME, log = console.log;
let desk: Desk, home: string, out: string[];
beforeEach(() => {
  process.env.OCS_HOME = tempDir("duty-ocs-");
  home = tempDir("duty-");
  out = [];
  console.log = (x: string) => { out.push(x); };
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.resolve = async (_s, name) => ({ scope: "person", name, chat: "oc_k", peer: name === "lin" ? LIN : KARL, since: 0 });
  desk = new Desk(api, join(home, "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
});
afterEach(() => { console.log = log; desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const run = { id: "r", until: 0, job: { chat: "oc_a", name: "group", since: 0 }, upTo: 9, people: { me: { who: "me", name: "me" }, p2: { who: KARL, name: "karl" }, p3: { who: LIN, name: "lin" } }, lines: [{ at: Date.now(), mine: false, typed: false }] } satisfies NonNullable<Learning["run"]>;
const guess = (who: string, project: string | null, area: string | null = null, module: string | null = null, text = "") => apply(desk, run, { facts: [{ who, kind: "role", project, area, module, text, proof: [1] }] });
const says = (state: Fact["state"] = "guess") => facts(desk).filter((f) => f.state === state).map((f) => f.name + ": " + phrase(f, "zh")).sort();
const last = () => facts(desk).at(-1)!;
const find = (text: string) => facts(desk).find((f) => phrase(f, "zh") === text)!;
const asked = async (...args: string[]) => { await know(desk, args); return JSON.parse(out.at(-1)!) as { confirmed: Record<string, string>[]; guesses: Record<string, string>[]; projects?: string[] }; };
const view = (panel?: Panel, lang: Locale = "zh") => screen(desk.status(), lang, { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
const press = async (panel: Panel | undefined, match: (a: Act) => boolean) => perform(desk, view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : [])).find(match)!, panel);

test("a reading gives the parts; areas and projects under other names stay one", () => {
  guess("p2", "Shop", "后端开发", "login", "接口设计");
  guess("p2", "shop 项目", "Backend", "Login", "写接口"); // the same place in other words
  guess("p2", "Blog", "frontend");
  guess("p3", "Shop", "null", "unknown");
  expect(says()).toEqual(["karl: Blog · 前端", "karl: Shop · 后端 · login (接口设计)", "lin: Shop"]);
  expect(find("Shop · 后端 · login (接口设计)").seen).toBe(2);
  expect(projectNames(desk)).toEqual(["Shop", "Blog"]);
  guess("p2", "Shop", "backend"); // says less than what is known
  guess("p2", null);
  expect(says()).toHaveLength(3);
  expect(background(desk, new Set())).toBe("");
});

test("an older entry of one sentence stays, can be found and gets its parts once the user agrees", async () => {
  desk.set("fact:old", { id: "old", who: KARL, name: "karl", kind: "role", text: "负责后端登录", state: "yes", first: 1, last: Date.now(), seen: 3 } satisfies Fact);
  expect((await asked("karl", "backend")).confirmed).toMatchObject([{ id: "old", text: "负责后端登录" }]);
  expect(view(await perform(desk, { do: "know", what: "list" }, undefined)).text).toContain("负责后端登录  [删掉]  [改]");
  guess("p2", null, null, null, "负责后端登录。");
  expect(facts(desk)).toHaveLength(1);
  guess("p2", "Shop", "backend", "login", "负责后端登录");
  expect(says("yes")).toEqual(["karl: 负责后端登录"]);
  judge(desk, last().id === "old" ? facts(desk)[0]!.id : last().id, true);
  expect(says("yes")).toEqual(["karl: Shop · 后端 · login (负责后端登录)"]);
  expect(facts(desk)).toHaveLength(1);
});

test("what the user corrected or refused does not come back in other words", () => {
  guess("p2", "Shop", "backend", "login");
  amend(desk, last().id, { area: "前端" });
  expect(says("yes")).toEqual(["karl: Shop · 前端 · login"]);
  guess("p2", "Shop", "backend", "login", "写接口");
  guess("p2", "Shop", "backend");
  guess("p2", "shop", null, "Login");
  expect(facts(desk)).toHaveLength(1);
  guess("p2", "Shop", "backend", "payments"); // something else
  expect(says()).toEqual(["karl: Shop · 后端 · payments"]);
  guess("p3", "Shop", "测试");
  judge(desk, facts(desk).find((f) => f.who === LIN)!.id, false);
  guess("p3", "Shop", "qa", "login"); // no testing in Shop at all
  expect(says()).toEqual(["karl: Shop · 后端 · payments"]);
  const prompt = learnPrompt("en", "g", run.people, [], facts(desk), (who) => Object.entries(run.people).find(([, p]) => p.who === who)?.[0], [["Shop", "store"]]);
  expect(prompt).toContain('Projects, each with its other names: [["Shop","store"]]');
  expect(prompt).toMatch(/do not repeat: .*"who":"p3","project":"Shop","area":"test".*"who":"p2","project":"Shop","area":"backend","module":"login"/);
});

test("two names of one project are asked about, joined, renamed and taken apart again", () => {
  guess("p2", "Shop", "backend");
  guess("p2", "商城", "backend");
  guess("p3", "商城", "frontend");
  const same = (project: string, name: string) => apply(desk, run, { same: [{ project, name, proof: [1] }] });
  same("Shop", "商城"); same("商城", "Shop"); same("Unknown", "Shop"); same("Shop", "shop project");
  expect(projects(desk).asks).toMatchObject([{ keep: "Shop", drop: "商城" }]);
  expect(says()).toHaveLength(3); // nothing is joined before the user agrees
  expect(view().text).toContain("「商城」就是项目「Shop」？");
  judge(desk, facts(desk).find((f) => f.project === "商城" && f.who === KARL)!.id, true);
  sameProject(desk, "Shop", "商城", true);
  expect(says("yes")).toEqual(["karl: Shop · 后端"]);
  expect(says()).toEqual(["lin: Shop · 前端"]);
  expect(projects(desk).asks).toEqual([]);
  guess("p3", "商城", "design");
  expect(says()).toContain("lin: Shop · 设计");
  sameProject(desk, "商城", "Shop", true); // the other name is the better one
  expect(projectNames(desk)).toEqual(["商城"]);
  sameProject(desk, "商城", "Shop", false);
  same("商城", "Shop");
  expect(projects(desk).asks).toEqual([]);
  guess("p3", "Shop", "ops");
  expect(says()).toContain("lin: Shop · 运维");
  forget(desk);
  expect(projectNames(desk)).toEqual([]);
});

test("a session notes, finds, changes: one command answers who has the backend of a project", async () => {
  await know(desk, ["add", "karl", "--project", "Shop", "--area", "后端", "--module=login"]);
  await know(desk, ["add", "karl", "写接口", "--project", "shop", "--area", "backend", "--module", "payments"]);
  await know(desk, ["add", "lin", "--project", "Shop", "--area", "前端"]);
  await know(desk, ["add", "me", "定发版时间"]);
  expect((await asked("shop", "backend")).confirmed).toMatchObject([{ who: "karl", project: "Shop", area: "后端", module: "login" }, { who: "karl", module: "payments", text: "写接口" }]);
  expect((await asked("Shop 后端 payments")).confirmed).toHaveLength(1);
  expect((await asked("karl")).confirmed.map((x) => x.module)).toEqual(["login", "payments"]);
  expect((await asked("me")).confirmed).toMatchObject([{ who: "me", text: "定发版时间" }]);
  expect(await asked("Bakery")).toMatchObject({ confirmed: [], guesses: [], projects: ["Shop"] });
  const id = facts(desk).find((f) => f.who === LIN)!.id;
  await know(desk, ["edit", id, "--area", "设计", "--module", "home"]);
  expect(find("Shop · 设计 · home")).toMatchObject({ id, state: "yes" });
  await know(desk, ["add", "karl", "--project", "Shop", "--area", "ops", id]);
  expect(desk.get<Fact>("fact:" + id)!.state).toBe("old");
  // Said again with less, the details stay.
  await know(desk, ["add", "karl", "--project", "Shop", "--area", "backend", "--module", "payments"]);
  expect(says("yes")).toContain("karl: Shop · 后端 · payments (写接口)");
  await know(desk, ["same", "Shop", "商城"]);
  expect((await asked("商城", "运维")).confirmed).toMatchObject([{ who: "karl", project: "Shop" }]);
  for (const bad of [["add", "karl"], ["add", "karl", "--project"], ["add", "karl", "x", "--team", "y"], ["edit", id], ["same", "Shop"], ["--project", "Shop"]]) await expect(know(desk, bad)).rejects.toThrow("know add");
  await expect(know(desk, ["add", "karl", "--project", "x".repeat(40)])).rejects.toThrow("At most 30");
});

test("the tab lists by person and by project, and each part can be changed", async () => {
  guess("p2", "Shop", "backend", "login");
  guess("p3", "Shop", "frontend", null, "页面和样式");
  guess("p3", "Blog", "数据");
  guess("me", "Shop", "backend", "payments");
  judge(desk, facts(desk).find((f) => f.who === "me")!.id, true);
  expect(view().text).toContain("karl: Shop · 后端 · login · group");
  let panel = await press(undefined, (a) => a.do === "know" && a.what === "list");
  expect(view(panel).text).toContain("  你\n    Shop · 后端 · payments  [删掉]  [改]\n  karl\n    Shop · 后端 · login ?  [对]  [不对]  [改]");
  panel = await press(panel, (a) => a.do === "know" && a.what === "list" && a.by === "project");
  expect(view(panel).text).toContain("  Shop  [和别的是同一个]\n    前端:  [lin · 页面和样式?]\n    后端:  [你 · payments]  [karl · login?]");
  panel = await press(panel, (a) => a.do === "edit" && a.id === find("Shop · 后端 · login").id);
  expect(view(panel).text).toContain("  方向: 后端   [清空]  [+ 前端]");
  expect(view(panel).text).toContain("  模块: login   [清空]  [+ payments]");
  panel = await press(panel, (a) => a.do === "part" && a.part === "module" && a.value === "payments");
  panel = await press(panel, (a) => a.do === "part" && a.part === "project" && a.value === "Blog");
  expect(says("yes")).toContain("karl: Blog · 后端 · payments");
  panel = await press(panel, (a) => a.do === "know"); // back, still by project
  panel = await press(panel, (a) => a.do === "merge" && a.project === "Shop");
  panel = await press(panel, (a) => a.do === "ask" && a.then.do === "same");
  expect(view(panel).text).toContain("「Shop」就是「Blog」？");
  panel = await press(panel, (a) => a.do === "same" && a.yes);
  expect(projectNames(desk)).toEqual(["Blog"]);
  await expect(perform(desk, { do: "same", keep: "A", drop: "B", yes: true }, undefined)).rejects.toThrow("Expired");
  for (const lang of ["zh", "en", "ja", "es"] as const) for (const b of view(panel, lang).buttons) expect(b.to).toBeGreaterThan(b.from);
});

test("a duty of one part has no button that would empty it; long lists have pages", async () => {
  guess("p2", "Shop");
  const panel = await perform(desk, { do: "edit", id: last().id }, undefined);
  expect(view(panel).text).not.toContain("[清空]");
  for (let i = 0; i < 20; i++) guess("p3", "Shop", "backend", "part " + i);
  let list = await perform(desk, { do: "know", what: "list" }, undefined);
  expect(view(list).text).not.toContain("part 9 ");
  list = await press(list, (a) => a.do === "more");
  expect(view(list).text).toContain("part 9 ");
  expect(view(list).buttons.some((b) => b.target.kind === "act" && b.target.act.do === "more")).toBeFalse();
});

test("drafts and wakes get the confirmed duties that fit the message", () => {
  for (let i = 0; i < 30; i++) desk.set("fact:x" + i, { id: "x" + i, who: "ou_" + i, name: "person" + i, kind: "role", text: "looks after something quite different, number " + i, state: "yes", first: 1, last: Date.now(), seen: 1 } satisfies Fact);
  guess("p2", "Shop", "backend", "login");
  const text = "The login of Shop answers 500 again, server side";
  expect(concerned({ SHIKIGAMI_HOME: home }, text, "en")).toEqual([]);
  judge(desk, facts(desk).find((f) => f.who === KARL)!.id, true);
  expect(background(desk, new Set(), Date.now(), text)).toMatch(/\["karl: Shop · Backend · login"/);
  expect(concerned({ SHIKIGAMI_HOME: home }, text, "en")).toEqual(["karl: Shop · Backend · login"]);
  expect(concerned({ SHIKIGAMI_HOME: home }, "Lunch at the workshop?", "en")).toEqual([]);
  sameProject(desk, "Shop", "商城", true);
  expect(concerned({ SHIKIGAMI_HOME: home }, "商城又打不开了", "zh")).toEqual(["karl: Shop · 后端 · login"]);
  desk.set("fact:" + find("Shop · 后端 · login").id, { ...find("Shop · 后端 · login"), doubt: true });
  expect(concerned({ SHIKIGAMI_HOME: home }, text, "en")).toEqual([]);
  expect(concerned({ SHIKIGAMI_HOME: tempDir("duty-none-") }, text, "en")).toEqual([]);
});

test("a group message about a project wakes the session with who has it", async () => {
  await know(desk, ["add", "karl", "--project", "Shop", "--area", "backend"]);
  const chat = "oc_0123456789abcdef0123456789abcdef", env = { OCS_HOME: tempDir("duty-wake-"), SHIKIGAMI_HOME: home }, woken: string[] = [];
  joinParty({ chat, owner: "claude-aaaa0001", cursor: 0, tenant: null }, env);
  const messages = [{ message_id: "om_ask00001", chat_id: chat, content: "@me the Shop is down", message_position: "1", sender: { id: LIN, name: "lin", sender_type: "user" }, mentions: [{ id: ME, key: "@_user_1", name: "me" }] }];
  await pollParty({ env, now: () => Date.now(), log: () => {}, text: partyNoteText("en"), selfUser: ME, run: async () => ({ code: 0, stdout: JSON.stringify({ ok: true, data: { messages } }), stderr: "" }), deliver: async (_o, note) => { woken.push(note); return 0; } });
  expect(woken).toHaveLength(1);
  expect(woken[0]).toContain("duties the user confirmed: karl: Shop · Backend.");
});

test("the line about whose it is fits into the longest wake", () => {
  const member: PartyMember = { chat: "oc_0123456789abcdef0123456789abcdef", owner: "claude-aaaa0001", title: "产品和服务端联调群", joined: 0, active: 0, tenant: null };
  for (const lang of ["en", "zh"] as const) for (const n of [1, 4]) for (const brief of [false, true]) {
    const base = partyNoteText(lang), T = { ...base, silent: base.silent + "\n" + base.know, duties: base.whose!("长".repeat(133)) };
    const items = Array.from({ length: n }, (_, i) => ({ message: { message_id: "om_" + "z".repeat(32) + i, content: "长".repeat(2000), sender: { id: "ou_a", name: "小林" } } as never, kind: "mention" as const }));
    const note = partyBatchNote(items, member, T, brief, { owner: "ou_me", people: { ou_a: { name: "小林", at: 1 } } });
    expect(note).toContain(T.duties);
    expect(Buffer.byteLength(note)).toBeLessThan(4096);
  }
});

test("names are compared by what they mean", () => {
  expect(["后端", "Backend developer", "服务端", "バックエンド", "Front-End", "iOS"].map(areaOf)).toEqual(["backend", "backend", "backend", "backend", "frontend", "iOS"]);
  expect(mentions("so happy", "app")).toBeFalse();
  expect(mentions("the C++ part", "C++")).toBeTrue();
  expect(mentions("看下Shop后端", "shop")).toBeTrue();
});
