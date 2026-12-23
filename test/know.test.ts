// Who does what: read out of the user's chats as guesses, confirmed by the user, kept up with new messages.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { background, facts, forget, judge, know, knows, learn, learning, start, stop, type Fact, type Reader } from "../src/platforms/lark/know.ts";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", KARL = "ou_karl", LIN = "ou_lin", HOUR = 3_600_000, T0 = Date.parse("2026-12-20T10:00:00Z");
const before = process.env.OCS_HOME;
let desk: Desk, home: string, chat: LarkMessage[], prompts: string[], reply: object | string, state: string, agents: Set<string>, reads: number[];
const say = (n: number, from: string, content: string, over = {}) => chat.unshift({ message_id: "om_" + n, chat_id: "oc_a", msg_type: "text", content, time: T0 + n * 60_000, create_time: String(T0 + n * 60_000), sender: { id: from, name: from.slice(3), sender_type: "user" }, ...over } as unknown as LarkMessage);
const reader: Reader = {
  chats: async () => [{ chat: "oc_a", name: "登录联调" }],
  read: async (_c, since) => { reads.push(since); return chat.filter((m) => Number((m as { time?: number }).time) >= since); },
  agent: (m) => agents.has(String(m.message_id)),
};
beforeEach(() => {
  process.env.OCS_HOME = tempDir("know-ocs-");
  home = tempDir("know-");
  chat = []; prompts = []; state = "ended"; agents = new Set(); reads = [];
  reply = { facts: [{ who: "p2", kind: "role", text: "负责登录服务", proof: [1, 2] }] };
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.resolve = async (_s, name) => ({ scope: "person", name, chat: "oc_k", peer: KARL, since: 0 });
  desk = new Desk(api, join(home, "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  desk.agent = (...a) => {
    if (a[0] === "spawn") { prompts.push(a.at(-1)!); return { id: a[a.indexOf("--run-id") + 1] }; }
    return { id: a[1], state, code: 0, residual: false, reply: typeof reply === "string" ? reply : JSON.stringify(reply) };
  };
  for (const [n, who, text] of [[1, ME, "登录 500 谁看下"], [2, KARL, "我看 登录服务一直是我在维护"], [3, ME, "行"], [4, KARL, "修好了"], [5, ME, "发吧"], [6, KARL, "发了"]] as const) say(n, who, text);
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
/** One round: list the chats, read one, take in the answer. */
const round = async (now: number) => { for (let i = 0; i < 3; i++) await learn(desk, reader, now); };
const only = () => facts(desk)[0]!;
const view = (panel?: Panel) => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
const acts = (panel?: Panel) => view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : []));

test("nothing is read before the user starts it on the tab", async () => {
  await round(T0 + HOUR);
  expect(reads).toEqual([]);
  expect(view().text).toContain("谁负责什么  [熟悉一下]");
  const ask = acts().find((a) => a.do === "ask" && a.then.do === "know") as Extract<Act, { do: "ask" }>;
  await expect(perform(desk, ask.then, undefined)).rejects.toThrow("Expired");
  const panel = await perform(desk, ask, undefined);
  expect(view(panel).text).toContain("最近 30 天");
  await perform(desk, ask.then, panel);
  await round(T0 + HOUR);
  expect(reads).toHaveLength(1);
  expect(only()).toMatchObject({ who: KARL, text: "负责登录服务", state: "guess", chat: "登录联调" });
  expect(view().text).toContain("karl: 负责登录服务 · 登录联调");
});

test("a guess is used only once the user has confirmed it; a wrong one is not learned again", async () => {
  start(desk);
  await round(T0 + HOUR);
  expect(background(desk, new Set([KARL]), T0 + HOUR)).toBe("");
  expect(knows({ SHIKIGAMI_HOME: home })).toBeFalse();
  await perform(desk, { do: "fact", id: only().id, ok: true }, undefined);
  expect(background(desk, new Set([KARL]), T0 + HOUR)).toContain("karl: 负责登录服务");
  expect(background(desk, new Set([KARL]), T0 + 90 * 24 * HOUR)).toBe(""); // too long without support
  expect(knows({ SHIKIGAMI_HOME: home })).toBeTrue();
  expect(view(await perform(desk, { do: "know", what: "list" }, undefined)).text).toContain("负责登录服务  [删掉]");
  desk.set("fact:x", { ...only(), id: "x", text: "负责支付", state: "guess" } satisfies Fact);
  judge(desk, "x", false);
  for (let n = 10; n < 17; n++) say(n, KARL, "支付 " + n);
  reply = { facts: [{ who: "p1", kind: "role", text: "负责支付。", proof: [1] }] };
  await round(T0 + 6 * HOUR);
  expect(prompts.at(-1)).toMatch(/do not repeat: .*负责支付/);
  expect(desk.get<Fact>("fact:x")!.state).toBe("no");
  expect(facts(desk)).toHaveLength(2);
});

test("it goes on from where it stopped, waits for enough new lines, and asks when something confirmed seems over", async () => {
  start(desk);
  await round(T0 + HOUR);
  judge(desk, only().id, true);
  await learn(desk, reader, T0 + 2 * HOUR);
  expect(reads).toHaveLength(1); // not before the next round
  say(100, ME, "登录现在 lin 负责");
  await round(T0 + 6 * HOUR);
  expect(reads[1]).toBe(T0 + 6 * 60_000);
  expect(prompts).toHaveLength(1); // one new line is not worth a reading
  for (let n = 101; n < 107; n++) say(n, LIN, "登录我来 " + n);
  // p1 is me here: the first line is mine.
  reply = { facts: [{ who: "p2", kind: "role", text: "负责登录服务", proof: [2] }], over: [{ id: only().id, proof: [1] }], again: [] };
  await round(T0 + 11 * HOUR);
  expect(prompts).toHaveLength(2);
  expect(facts(desk).find((f) => f.who === LIN)).toMatchObject({ state: "guess" });
  // karl did not write in these lines, so nothing is said about karl.
  expect(facts(desk).find((f) => f.who === KARL)!.doubt).toBeUndefined();
  for (let n = 200; n < 206; n++) say(n, n % 2 ? KARL : ME, "登录找 lin " + n);
  reply = { over: [{ id: facts(desk).find((f) => f.who === KARL)!.id, proof: [2] }] };
  await round(T0 + 16 * HOUR);
  const karl = facts(desk).find((f) => f.who === KARL)!;
  expect(karl).toMatchObject({ state: "yes", doubt: true }); // only the user takes it back
  expect(background(desk, new Set([KARL]), T0 + 16 * HOUR)).toBe("");
  expect(view().text).toContain("可能变了：karl: 负责登录服务");
  judge(desk, karl.id, false);
  expect(facts(desk).find((f) => f.who === KARL)!.state).toBe("old");
});

test("made-up proof, strangers, secrets and a style learned from an agent's lines are dropped", async () => {
  start(desk);
  agents = new Set(["om_1", "om_3"]);
  reply = { facts: [{ who: "p2", kind: "role", text: "没有依据", proof: [99] }, { who: "p9", kind: "role", text: "不认识", proof: [1] }, { who: "me", kind: "style", text: "说话短", proof: [1, 3, 5] },
    { who: "p2", kind: "style", text: "别人的风格", proof: [2, 4, 6] }, { who: "p2", kind: "role", text: "长".repeat(200), proof: [1] }] };
  await round(T0 + HOUR);
  expect(prompts[0]).toContain('"agent":true');
  expect(facts(desk)).toEqual([]);
  expect(learning(desk).run).toBeUndefined();
});

test("an unusable answer or a run that never ends does not stop the learning", async () => {
  start(desk);
  reply = "sorry";
  await round(T0 + HOUR);
  expect(learning(desk)).toMatchObject({ on: true, queue: [] });
  for (let n = 10; n < 17; n++) say(n, KARL, "登录 " + n);
  state = "running"; reply = "";
  await round(T0 + 6 * HOUR);
  expect(learning(desk).run).toBeDefined();
  await learn(desk, reader, T0 + 6 * HOUR + 6 * 60_000);
  expect(learning(desk).run).toBeUndefined();
  stop(desk);
  await round(T0 + 20 * HOUR);
  expect(learning(desk).on).toBeFalse();
});

test("what the user says in a session is noted as confirmed and replaces the old entry", async () => {
  start(desk);
  await round(T0 + HOUR);
  const log = console.log, out: string[] = [];
  console.log = (x: string) => { out.push(x); };
  try {
    await know(desk, ["add", "karl", "负责小程序后台", only().id]);
    await know(desk, ["add", "me", "定发版时间"]);
    await know(desk, ["小程序"]);
  } finally { console.log = log; }
  expect(JSON.parse(out.at(-1)!)).toMatchObject({ confirmed: [{ who: "karl", text: "负责小程序后台" }], guesses: [] });
  expect(facts(desk).map((f) => [f.who, f.state]).sort()).toEqual([["me", "yes"], [KARL, "old"], [KARL, "yes"]].sort());
  await expect(know(desk, ["add", "karl"])).rejects.toThrow("know add");
  forget(desk);
  expect(facts(desk)).toEqual([]);
  expect(learning(desk).on).toBeFalse();
});
