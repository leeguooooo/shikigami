import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { fresh, pausedChats, perform, type Act, type Panel, type Paused } from "../src/platforms/lark/oncall-controls.ts";
import type { Plan, Target } from "../src/platforms/lark/oncall-policy.ts";
import { bar } from "../src/platforms/lark/oncall-bar.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { control, held } from "../src/platforms/lark/routing.ts";
import { readState, updateState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const lin: Target = { chat: "oc_lin", scope: "person", peer: "ou_lin", name: "小林", since: 1 };
const plan: Plan = { owner: "ou_me", epoch: "one", allSince: 0, targets: { oc_lin: lin }, excluded: [] };
const before = process.env.OCS_HOME;
let desk: Desk;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("oncall-controls-ocs-");
  const api = new OncallApi("ou_me");
  api.identity = () => "ou_me";
  desk = new Desk(api, tempDir("oncall-controls-"));
  desk.activeService = true;
  desk.set("plan", plan);
  updateState(process.env, (s) => { (s as unknown as { party: object }).party = { members: [{ chat: "oc_g", owner: "claude-a", title: "联调群" }] }; });
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

let panel: Panel | undefined;
/** Press the button with this label, the n-th from the top. */
async function press(label: string, n = 0) {
  const view = show();
  const lines = view.text.split("\n");
  const found = view.buttons.filter((b) => {
    let width = 0, out = "";
    for (const ch of lines[b.line]!) { width += Bun.stringWidth(ch); if (width >= b.from && width <= b.to) out += ch; }
    return out === "[" + label + "]";
  })[n];
  if (found?.target.kind !== "act") throw Error("no button " + label + "\n" + view.text);
  panel = await perform(desk, found.target.act, panel);
}
const show = () => screen(desk.status(), "zh", {
  icon: () => "🟢", pane: () => undefined, names: new Map(), panel, paused: desk.get<Paused | null>("paused"), held: pausedChats(desk),
  target: (chat) => desk.plan().exceptions?.[chat] ?? desk.plan().targets[chat],
});

test("covering everything asks first; turning it off goes back to the chats chosen before", async () => {
  panel = undefined;
  await press("开全局接管");
  expect(desk.plan().allSince).toBe(0);
  expect(show().text).toContain("接管「整个飞书」？");
  await press("取消");
  expect(panel).toBeUndefined();
  await press("开全局接管");
  await press("确认");
  expect(desk.plan().allSince).toBeGreaterThan(0);
  await press("关全局接管");
  expect(desk.plan().allSince).toBe(0);
  expect(Object.keys(desk.plan().targets)).toEqual(["oc_lin"]);
  expect(desk.plan().targets.oc_lin!.since).toBeGreaterThan(1); // nothing from before is answered
});

test("a stale or foreign confirmation changes nothing", async () => {
  const all: Act = { do: "all" };
  await expect(perform(desk, all, undefined)).rejects.toThrow("Expired");
  const ask = (await perform(desk, { do: "ask", name: "", then: all }, undefined, 1_000))!;
  expect(fresh(ask, 1_000 + 121_000)).toBeUndefined();
  await expect(perform(desk, all, ask, 1_000 + 121_000)).rejects.toThrow("Expired");
  await expect(perform(desk, { do: "start", target: { ...lin, chat: "oc_new" } }, ask, 1_000)).rejects.toThrow("Expired");
  desk.applySelection(desk.plan(), "stop", lin);
  await expect(perform(desk, all, ask, 1_000)).rejects.toThrow("Expired");
  expect(desk.plan().allSince).toBe(0);
});

test("pausing everything stops chats and followed groups, resuming brings the same ones back", async () => {
  panel = undefined;
  await press("全部暂停");
  expect(desk.plan()).toMatchObject({ allSince: 0, targets: {}, excluded: ["oc_g"] });
  expect(held(readState(), "oc_g", "ou_me")).toBeTrue();
  const text = show().text;
  expect(text).toContain("已全部暂停");
  expect(text).toContain("小林");
  expect(text).toContain("🟡 联调群");
  expect(text).not.toContain("[全部暂停]");
  await press("恢复接管");
  expect(Object.keys(desk.plan().targets)).toEqual(["oc_lin"]);
  expect(desk.plan().excluded).toEqual([]);
  expect(held(readState(), "oc_g", "ou_me")).toBeFalse();
  expect(show().text).not.toContain("已全部暂停");
});

test("one chat or one group can be paused and resumed", async () => {
  panel = undefined;
  await press("暂停", 0);
  expect(desk.plan().targets).toEqual({});
  await press("恢复", 0);
  expect(desk.plan().targets.oc_lin).toMatchObject({ peer: "ou_lin", scope: "person" });
  await press("暂停", 1);
  expect(held(readState(), "oc_g", "ou_me")).toBeTrue();
  expect(show().text.match(/联调群/g)).toHaveLength(1); // not listed a second time as handed back
  updateState(process.env, (s) => { control(s)!.held.push("oc_g"); });
  await press("恢复", 0);
  expect(held(readState(), "oc_g", "ou_me")).toBeFalse();
  expect(desk.plan().targets.oc_g).toBeUndefined();
});

test("paused and turned off look different, and only a pause offers to resume", async () => {
  panel = undefined;
  await press("暂停", 0);
  expect(show().text).toMatch(/🟡 已暂停\n  小林 .*\[恢复\]  \[关闭\]/);
  expect(show().text).not.toContain("⚪ 已关闭");
  await press("关闭", 1);
  expect(show().text).toMatch(/⚪ 已关闭\n  小林 .*\[接管\]/);
  expect(show().text).not.toContain("🟡 已暂停\n");
  await press("接管");
  expect(desk.plan().targets.oc_lin).toBeDefined();
  expect(show().text).not.toContain("已关闭");
  // The user spoke there: neither.
  desk.set("room:oc_lin", { target: lin, since: 1, own: [], turns: 0, status: "handoff", at: 1 });
  expect(show().text).toMatch(/你已接手\n  小林/);
});

test("turning a followed group off asks, then stops following it", async () => {
  panel = undefined;
  const left: string[] = [];
  desk.party = { members: () => [], transfer: () => false, leave: (chat, owner) => { left.push(chat + " " + owner); return true; } };
  await press("关闭", 1);
  expect(left).toEqual([]);
  expect(show().text).toContain("不再跟进「联调群」？");
  await press("确认");
  expect(left).toEqual(["oc_g claude-a"]);
});

test("the name of a followed chat is looked up once in six hours, soon again when there was none, and at once for a new session", async () => {
  const start = Date.now(), follow = (owner?: string) => updateState(process.env, (s) => { (s as unknown as { party: { members: object[] } }).party.members = owner ? [{ chat: "oc_x", owner }] : [{ chat: "oc_g", owner: "claude-a", title: "联调群" }]; });
  let asked = 0, name = "", broken = true;
  desk.api.get = async () => { asked++; if (broken) throw Error("down"); return { chat_mode: "group", name }; };
  const look = async (minutes: number) => { setSystemTime(start + minutes * 60_000); return (await desk.details()).coverage.separate.find((x) => x.chat === "oc_x")?.name; };
  try {
    follow("claude-a");
    expect([await look(0), await look(1), asked]).toEqual(["", "", 1]);
    broken = false; // still no name
    expect([await look(6), await look(7), asked]).toEqual(["", "", 2]);
    name = "Login QA";
    expect([await look(12), await look(13), await look(360), asked]).toEqual(["Login QA", "Login QA", "Login QA", 3]);
    name = "Login";
    expect([await look(373), asked]).toEqual(["Login", 4]);
    follow("claude-b");
    expect([await look(374), asked]).toEqual(["Login", 5]);
    follow(); await look(375);
    follow("claude-b"); // left and followed again
    expect([await look(376), asked]).toEqual(["Login", 6]);
    const watch = (owner: string) => updateState(process.env, (s) => { (s as unknown as { party: { members: object[] } }).party.members = []; s.watches = [{ id: "om_asked", chat: "oc_x", as: "user", owner, created: Date.now(), expires: Date.now() + 86_400_000, position: 1, thread: null, chatWide: false, p2p: false, replies: [] }]; });
    const again = (joined: number) => updateState(process.env, (s) => { (s as unknown as { party: { members: object[] } }).party.members = [{ chat: "oc_x", owner: "claude-b", joined }]; });
    again(1); await look(377); again(2); // left and followed again between two looks
    expect([await look(378), asked]).toEqual(["Login", 8]);
    watch("claude-b"); await look(379); await look(380);
    expect(asked).toBe(9);
    watch("claude-c"); // an answer waited for, handed to another session
    expect([await look(381), asked]).toEqual(["Login", 10]);
  } finally { setSystemTime(); }
});

test("choosing a person pages through recent chats, asks, then covers only that one", async () => {
  panel = undefined;
  desk.api.get = async () => ({ has_more: false, chats: [
    { chat_id: "oc_lin", name: "小林", chat_status: "normal", chat_mode: "p2p", p2p_target_type: "user", p2p_target_id: "ou_lin" },
    ...Array.from({ length: 10 }, (_, i) => ({ chat_id: "oc_" + i, name: "同事" + i, chat_status: "normal", chat_mode: "p2p", p2p_target_type: "user", p2p_target_id: "ou_" + i })),
  ] });
  await press("接管私聊");
  expect(show().text).toContain("同事7");
  expect(show().text).not.toContain("同事8");
  await press("下一页");
  await press("接管", 1);
  expect(desk.plan().targets.oc_9).toBeUndefined();
  expect(show().text).toContain("接管「同事9」？");
  await press("确认");
  expect(desk.plan().targets.oc_9).toMatchObject({ peer: "ou_9", scope: "person" });
  expect(panel).toBeUndefined();
});

test("a direct chat that a session follows is listed and counted with the direct chats", async () => {
  panel = undefined;
  updateState(process.env, (s) => { (s as unknown as { party: { members: object[] } }).party.members.push({ chat: "oc_d", owner: "claude-d" }); });
  desk.api.get = async () => ({ chat_mode: "p2p", name: "" });
  desk.api.read = async () => ({ has_more: false, messages: [{ message_id: "om_1", chat_id: "oc_d", sender: { id: "ou_kim", name: "Kim" } }] });
  expect((await desk.details()).coverage.separate.find((x) => x.chat === "oc_d")).toMatchObject({ name: "Kim", scope: "person" });
  const lines = show().text.split("\n"), at = (part: string) => lines.findIndex((l) => l.includes(part));
  expect(at("oc_d")).toBeGreaterThan(at("私聊"));
  expect(at("oc_d")).toBeLessThan(at("已有会话接管的群"));
  expect(at("联调群")).toBeGreaterThan(at("已有会话接管的群"));
  expect(bar(desk, false)).toMatchObject({ people: 2, groups: 1 });
  await press("关闭", 1);
  expect(show().text).toContain("的私聊？会话不会关");
});
