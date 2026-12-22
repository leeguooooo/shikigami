import { expect, test } from "bun:test";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { pollMenu } from "../src/platforms/lark/oncall-menu.ts";
import { remind, roster } from "../src/platforms/lark/oncall-absent.ts";
import { joinParty, leaveParty, party, transferParty } from "../src/platforms/lark/party/party.ts";
import { readState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", GROUP = "oc_group", MIN = 60_000;
const entry = (id: string, more = {}) => ({ kind: "claude", id, name: "s-" + id, project: "app", cwd: "/app", status: "idle", capabilities: { wake: "available" }, ...more });

function setup() {
  const env = { OCS_HOME: tempDir("absent-ocs-") };
  joinParty({ chat: GROUP, owner: "claude-old", cursor: 7, tenant: "t", title: "Login QA", keep: true, all: true, bots: ["cli_abcdef"] }, env);
  const api = new OncallApi(ME);
  api.identity = () => ME;
  let buttons: string[] = [], id = 0;
  const sent: string[] = [];
  api.get = async (...args: string[]) => {
    if (args[1] === "+messages-send") { buttons = []; sent.push(args[args.indexOf("--text") + 1]!); return { message_id: "om_" + ++id }; }
    if (args[2] === "create") { const rt = JSON.parse(args.at(-1)!).reaction_type; buttons.push(rt.emoji_type); return { operator: { operator_id: ME }, reaction_type: rt }; }
    if (args[2] === "list") return { has_more: false, items: buttons.map((emoji_type) => ({ operator: { operator_id: ME, operator_type: "user" }, reaction_type: { emoji_type } })) };
    return {};
  };
  const desk = new Desk(api, tempDir("absent-desk-"), {
    members: () => party(readState(env)).members,
    leave: (chat) => leaveParty(chat, env) !== null,
    transfer: (chat, owner, to) => transferParty(chat, owner, to, env),
  });
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  let entries: object[] | null = [entry("claude-new"), entry("claude-busy", { status: "busy" })], clock = Date.now();
  desk.sessions = async () => (entries ? roster({ entries }) : null);
  return {
    env, desk, sent,
    buttons: () => buttons,
    roster: (e: object[] | null) => { entries = e; },
    minutes: async (n: number, step = 1) => { for (let i = 0; i < n; i += step) await remind(desk, (clock += step * MIN)); },
    tap: async (icon: string) => { expect(buttons).toContain(icon); buttons = buttons.filter((x) => x !== icon); await pollMenu(desk); },
    members: () => party(readState(env)).members,
  };
}

test("half an hour of confirmed absence asks once; leaving takes one tap", async () => {
  const s = setup();
  await s.minutes(29);
  s.roster(null);
  await s.minutes(20); // an unreadable roster is not an absence
  expect(s.sent).toEqual([]);
  s.roster([entry("claude-new")]);
  await s.minutes(1);
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0]).toContain("「Login QA」绑定的会话已经关闭");
  await s.minutes(60);
  expect(s.sent).toHaveLength(1);
  await s.tap("WAVE");
  expect(s.members()).toEqual([]);
  expect(s.sent.at(-1)).toContain("已停止跟进「Login QA」");
  s.desk.db.close();
});

test("a session that comes back starts the count again", async () => {
  const s = setup();
  await s.minutes(29);
  s.roster([entry("claude-old")]);
  await s.minutes(1);
  s.roster([]);
  await s.minutes(29);
  expect(s.sent).toEqual([]);
  s.desk.db.close();
});

test("handing over keeps the settings and puts free sessions of the same project first", async () => {
  const s = setup();
  s.roster([entry("claude-old", { cwd: "/qa" })]);
  await s.minutes(1);
  const others = [entry("claude-busy", { status: "busy" }), entry("claude-free"), entry("claude-qa", { cwd: "/qa" }), entry("claude-nowake", { capabilities: {} })];
  s.roster(others);
  await s.minutes(30);
  await s.tap("PARTY");
  const list = s.sent.at(-1)!;
  expect(list.indexOf("s-claude-qa")).toBeLessThan(list.indexOf("s-claude-free"));
  expect(list.indexOf("s-claude-free")).toBeLessThan(list.indexOf("s-claude-busy"));
  expect(list).not.toContain("nowake");
  expect(s.members()[0]!.owner).toBe("claude-old");
  await s.tap("ROSE");
  expect(s.members()).toMatchObject([{ owner: "claude-qa", title: "Login QA", keep: true, all: true, bots: ["cli_abcdef"], tenant: "t" }]);
  expect(party(readState(s.env)).cursors[GROUP]).toBe(7);
  s.desk.db.close();
});

test("a session that closed meanwhile, or a group already reassigned, changes nothing", async () => {
  const s = setup();
  await s.minutes(30);
  await s.tap("PARTY");
  s.roster([]);
  await s.tap("ROSE");
  expect(s.members()[0]!.owner).toBe("claude-old");
  expect(s.sent.at(-1)).toContain("没有改动");

  const other = setup();
  await other.minutes(30);
  transferParty(GROUP, "claude-old", "claude-new", other.env);
  await other.tap("WAVE");
  expect(other.members()[0]!.owner).toBe("claude-new");
  s.desk.db.close(); other.desk.db.close();
});

test("“leave it” silences this owner; no online session offers another look", async () => {
  const s = setup();
  s.roster([]);
  await s.minutes(30);
  await s.tap("PARTY");
  expect(s.sent.at(-1)).toContain("现在没有在线的会话");
  expect(s.buttons()).toEqual(["Fire", "WAVE", "Coffee"]);
  await s.tap("Coffee");
  const count = s.sent.length;
  await s.minutes(26 * 60, 60);
  expect(s.sent).toHaveLength(count);
  expect(s.members()).toHaveLength(1);
  s.desk.db.close();
});

test("a menu in use is not replaced, and sessions on other computers are not judged", async () => {
  const s = setup();
  s.desk.set("menu", { at: Date.now() + 28 * MIN });
  await s.minutes(35);
  expect(s.sent).toEqual([]);
  await s.minutes(5);
  expect(s.sent).toHaveLength(1);

  const remote = setup();
  joinParty({ chat: GROUP, owner: "claude-old@studio", cursor: 1, tenant: null, takeover: true }, remote.env);
  await remote.minutes(40);
  expect(remote.sent).toEqual([]);
  s.desk.db.close(); remote.desk.db.close();
});

test("a session that can be reopened is offered first; a failure says that nothing changed", async () => {
  const s = setup(), opened: string[] = [];
  let works = false;
  s.desk.reopen = { can: (owner) => owner === "claude-old", open: async (owner, title) => { opened.push(owner + " " + title); return works ? "block:1" : null; } };
  await s.minutes(30);
  expect(s.buttons()).toEqual(["Fire", "WAVE", "PARTY", "Coffee"]);
  expect(s.sent.at(-1)).toContain("🔥  重新打开原来的会话");
  await s.tap("Fire");
  expect(s.sent.at(-1)).toContain("没有改动");
  works = true;
  await s.minutes(26 * 60, 60);
  await s.tap("Fire");
  expect(opened).toEqual(["claude-old Login QA", "claude-old Login QA"]);
  expect(s.sent.at(-1)).toContain("原来的会话已重新打开");
  expect(s.members()[0]!.owner).toBe("claude-old");
  s.desk.db.close();
});
