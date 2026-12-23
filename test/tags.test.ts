// Tags on people: the user's or a guess of the AI, and what a tag does to messages for them.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { apply, background, careOf, caution, facts, judge, know, setRule, setTag, tagList, type Learning } from "../src/platforms/lark/know.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", KARL = "ou_karl", LIN = "ou_lin", before = process.env.OCS_HOME;
let desk: Desk, home: string;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("tags-ocs-");
  home = tempDir("tags-");
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.resolve = async (_s, name) => ({ scope: "person", name, chat: "oc_k", peer: KARL, since: 0 });
  desk = new Desk(api, join(home, "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const run = { id: "r", until: 0, job: { chat: "oc_a", name: "登录群", since: 0 }, upTo: 9, people: { me: { who: "me", name: "me" }, p2: { who: KARL, name: "karl" }, p3: { who: LIN, name: "lin" } }, lines: [{ at: 1, mine: false, typed: false }] } satisfies NonNullable<Learning["run"]>;
const guess = (who: string, text: string) => apply(desk, run, { facts: [{ who, kind: "tag", text, proof: [1] }] });
const view = (panel?: Panel) => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
const press = async (panel: Panel | undefined, match: (a: Act) => boolean) => perform(desk, view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : [])).find(match)!, panel);
const env = () => ({ SHIKIGAMI_HOME: home });

test("the AI tags people as a guess, once per person, never the user; what the user corrected stays corrected", () => {
  guess("me", "老板");
  guess("p2", "同事");
  guess("p2", "客户"); // already has a guess
  guess("p3", "一个特别特别特别特别特别长的标签不是标签");
  expect(tagList(desk).people).toMatchObject([{ who: KARL, tags: [{ text: "同事", sure: false }] }]);
  expect(background(desk, new Set([KARL]))).toBe(""); // drafts use only what is confirmed
  judge(desk, facts(desk)[0]!.id, false);
  guess("p2", "同事");
  guess("p2", "朋友");
  expect(tagList(desk).people).toEqual([]);
  setTag(desk, KARL, "karl", "老板", true);
  guess("p2", "客户");
  expect(tagList(desk).people[0]!.tags).toMatchObject([{ text: "老板", sure: true }]);
  expect(background(desk, new Set([KARL]))).toContain("老板");
});

test("a tag has a rule: a boss is asked nothing unseen, also when only guessed; any tag can get any rule", () => {
  guess("p2", "老板");
  expect(caution(env(), "oc_x").superiors.has(KARL)).toBeTrue();
  expect(caution(env(), "oc_x").first.has(KARL)).toBeFalse();
  setRule(desk, "老板", "off");
  expect(careOf(desk).superiors.has(KARL)).toBeFalse();
  setTag(desk, LIN, "lin", "大客户", true);
  expect(careOf(desk).first.size).toBe(0);
  setRule(desk, "大客户", "all");
  expect(caution(env(), "oc_x").first).toEqual(new Set([LIN]));
  setTag(desk, LIN, "lin", "大客户", false);
  expect(caution(env(), "oc_x").first.size).toBe(0);
});

test("on the tab: open the tags, correct a guess, add one, change what it does", async () => {
  guess("p2", "同事");
  let panel = await press(undefined, (a) => a.do === "tags");
  expect(view(panel).text).toContain("🏷 同事?  [karl]");
  panel = await press(panel, (a) => a.do === "person");
  expect(view(panel).text).toContain("🏷 同事?  [对]  [不对]");
  panel = await press(panel, (a) => a.do === "fact" && !a.ok);
  expect(view(panel).text).not.toContain("🏷 同事?");
  panel = await press(panel, (a) => a.do === "tag" && a.tag === "老板");
  expect(view(panel).text).toContain("🏷 老板  [去掉]");
  panel = await press(panel, (a) => a.do === "tags");
  expect(view(panel).text).toContain("老板 (1): 向对方要东西，先给我看  [正常发]  [每条都先给我看]");
  panel = await press(panel, (a) => a.do === "rule" && a.rule === "all");
  expect(careOf(desk).first.has(KARL)).toBeTrue();
  desk.candidates = async () => ({ items: [{ scope: "person", chat: "oc_l", name: "lin", peer: LIN, since: 0 }] }) as never;
  panel = await press(panel, (a) => a.do === "pick" && a.tag === true);
  panel = await press(panel, (a) => a.do === "person" && a.who === LIN);
  expect(view(panel).text).toContain("[+ 老板]");
});

test("several people of one name: the one in the user's groups is meant, and nobody when that is not clear", async () => {
  desk.api.resolve = async () => { throw Error("Need one exact contact or group name"); };
  desk.wake = () => ({ watches: [], party: { members: [{ chat: "oc_group00001", owner: "claude-aaaa0001", active: 1 }] } }) as never;
  let members = [{ member_id: KARL, name: "Karl" }, { member_id: LIN, name: "lin" }];
  desk.api.get = async () => ({ items: members }) as never;
  await know(desk, ["tag", "karl", "同事"]);
  expect(tagList(desk).people).toMatchObject([{ who: KARL }]);
  setTag(desk, KARL, "Karl", "同事", false);
  desk.db.run("delete from local where k like 'fact:%'");
  members = [...members, { member_id: "ou_other", name: "Karl" }];
  await expect(know(desk, ["tag", "karl", "同事"])).rejects.toThrow("one exact");
});

test("a session passes on what the user said, with any word", async () => {
  await know(desk, ["tag", "karl", "供应商"]);
  expect(tagList(desk).people).toMatchObject([{ who: KARL, tags: [{ text: "供应商", sure: true }] }]);
  await know(desk, ["add", "karl", "供应商"]); // a duty in the same words is something else
  expect(facts(desk)).toHaveLength(2);
  await know(desk, ["tag", "karl", "供应商", "off"]);
  expect(tagList(desk).people).toEqual([]);
  await expect(know(desk, ["tag", "karl"])).rejects.toThrow("know tag");
});
