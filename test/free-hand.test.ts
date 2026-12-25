// The switch "Free hand": sessions do what can be undone without asking; the rest is left for the summary.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { ask, decide, instead, openAsks, pollAsks, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { end, FREE, freeHand, given, isFree, note } from "../src/platforms/lark/oncall-mandate.ts";
import { perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", S = "claude-aaaa0001", B = "claude-bbbb0002", HOUR = 3_600_000;
const before = process.env.OCS_HOME;
let desk: Desk, reactions: { reaction_type: { emoji_type: string }; operator: { operator_id: string } }[], mine: object[], sent: string[], woken: string[][], wake: string | null, lark: boolean;
const stored = (id: string) => desk.get<Ask>("ask:" + id)!;
beforeEach(() => {
  setSystemTime(new Date(2026, 11, 24, 12)); // by day: at night what can wait is held back
  process.env.OCS_HOME = tempDir("ask-ocs-");
  reactions = []; mine = []; sent = []; woken = []; lark = true; wake = '{"stored":true,"wake":"delivered","exit":0}';
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.self = async () => mine as never;
  api.get = async (...args: string[]) => {
    if (!lark) throw Error("offline");
    if (args[1] === "reactions") return { items: reactions };
    sent.push(args[args.indexOf("--text") + 1]!);
    return { message_id: "om_ask" + sent.length };
  };
  desk = new Desk(api, join(tempDir("ask-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  desk.exec = async (...c) => { if (c[0] === "ocs") { woken.push(c); return wake; } return ""; };
});
afterEach(() => { setSystemTime(); desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

const view = (panel?: Panel) => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
const acts = (panel?: Panel) => view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : []));
const on = async () => { const panel = await perform(desk, acts().find((x) => x.do === "ask" && x.then.do === "free")!, undefined); await perform(desk, acts(panel).find((x) => x.do === "free")!, panel); };

test("only the user's confirmed press switches it on; off needs no question", async () => {
  await expect(perform(desk, { do: "free", on: true }, undefined)).rejects.toThrow("Expired");
  expect(isFree(desk)).toBe(false);
  const panel = await perform(desk, acts().find((x) => x.do === "ask" && x.then.do === "free")!, undefined);
  expect(view(panel).text).toContain("包括发生产");
  await on();
  expect(isFree(desk)).toBe(true);
  await perform(desk, acts().find((x) => x.do === "free")!, undefined);
  expect(isFree(desk)).toBe(false);
  expect(view().text).toContain("关着");
});

test("any session notes and does what can be undone; the user gets the summary and can stop it", async () => {
  const t = Date.now();
  expect(() => note(desk, S, "切流量", "切回来", undefined, t)).toThrow("No mandate");
  await on();
  note(desk, S, "切流量", "切回来", undefined, t + 1);
  note(desk, B, "加拦截", "删掉这条", undefined, t + 2);
  expect(() => note(desk, B, "加拦截", " ", undefined, t + 3)).toThrow("--undo");
  expect(freeHand(desk, t + 3)).toMatchObject({ count: 2 });
  expect(given(desk, t + 3)).toEqual([]);
  expect(view().text).toContain("开着，做了 2 件");
  await pollAsks(desk, t + 9 * HOUR + 60_000);
  expect(sent.at(-1)).toContain("做了 2 件，不用你答复");
  mine = [{ message_id: "om_r", reply_to: "om_ask" + sent.length, msg_type: "text", content: "收回", sender: { id: ME } }];
  await pollAsks(desk, t + 10 * HOUR);
  expect(isFree(desk, t + 10 * HOUR)).toBe(false);
  expect(() => note(desk, S, "再切", "切回来", undefined, t + 10 * HOUR)).toThrow("No mandate");
});

test("it runs beside a mandate, survives months, and ends with another login", async () => {
  const t = Date.now(), a = await ask(desk, S, "事故处理", t, undefined, { mandate: { hours: 5, with: [] } });
  decide(desk, a.id, "yes", "tab", undefined, t);
  await on();
  expect(note(desk, S, "切流量", "切回来", undefined, t + 1).id).toBe(FREE);
  expect(note(desk, S, "切流量", "切回来", a.id, t + 1).id).toBe(a.id);
  expect(isFree(desk, t + 200 * 24 * HOUR)).toBe(true);
  desk.set("plan", { ...desk.plan(), owner: "ou_new" });
  expect(isFree(desk)).toBe(false);
  desk.set("plan", { ...desk.plan(), owner: ME });
  expect(end(desk, FREE)).toBe(true);
});

test("what cannot be undone is left without a message, what the host stopped still reaches the user; reading is agreed to at once", async () => {
  await on();
  for (const flags of [{}, { single: true }, { changes: true }, { mandate: true }]) expect(instead(desk, S, "切流量", flags)).toContain("oncall act");
  for (const flags of [{ final: true }, { blocked: true }, { readOnly: true }]) expect(instead(desk, S, "删旧表", flags)).toBeUndefined();
  expect(await ask(desk, S, "看日志", undefined, undefined, { readOnly: true })).toMatchObject({ state: "yes", via: "standing" });
  expect(sent).toEqual([]);
  await ask(desk, S, "删旧表", undefined, undefined, { final: "删掉的数据回不来" });
  expect(sent).toEqual([]);
  expect(view().text).toContain("撤不回的是：删掉的数据回不来");
  expect(view().text).toContain("没做，写进汇总了");
  await ask(desk, S, "被宿主拦下", undefined, undefined, { blocked: true });
  expect(sent).toHaveLength(1);
});

test("the summary lists what was left; only the user's words with its number have it done", async () => {
  const t = Date.now();
  await on();
  const a = await ask(desk, S, "删旧表", t, undefined, { final: "数据回不来" }), b = await ask(desk, B, "买域名", t + 1, undefined, { final: "钱退不了" });
  await pollAsks(desk, t + HOUR);
  expect(sent).toEqual([]);
  await pollAsks(desk, t + 9 * HOUR + 60_000);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("有 2 件撤不回，没做");
  expect(sent[0]).toContain("【2】" + B);
  reactions = [{ reaction_type: { emoji_type: "THUMBSUP" }, operator: { operator_id: ME } }]; // "seen" is not a yes
  mine = [{ message_id: "om_r1", reply_to: "om_ask1", msg_type: "text", content: "好", sender: { id: ME } }];
  await pollAsks(desk, t + 10 * HOUR);
  expect([stored(a.id).state, stored(b.id).state]).toEqual(["open", "open"]);
  mine = [{ message_id: "om_r2", reply_to: "om_ask1", msg_type: "text", content: "做 2", sender: { id: ME } }];
  await pollAsks(desk, t + 11 * HOUR);
  expect([stored(a.id).state, stored(b.id).state]).toEqual(["open", "yes"]);
  expect(woken.map((w) => w.at(-2))).toEqual([B]);
  await pollAsks(desk, t + 34 * HOUR); // listed once
  expect(sent).toHaveLength(1);
  await pollAsks(desk, t + 80 * HOUR); // over, and nobody is woken for that
  expect(stored(a.id).state).toBe("expired");
  expect(woken).toHaveLength(1);
});

test("what waited goes back to its session without a yes; a message to a chat and what the host stopped stay", async () => {
  const a = await ask(desk, S, "切流量"), m = await ask(desk, S, "事故处理", undefined, undefined, { mandate: { hours: 5, with: [] } });
  const b = await ask(desk, B, "被宿主拦下", undefined, undefined, { blocked: true }), c = await ask(desk, B, "发给同事", undefined, { chat: "oc_k", hash: "x" });
  await on();
  expect(openAsks(desk).map((x) => x.id).sort()).toEqual([b.id, c.id].sort());
  expect(desk.get<Ask>("ask:" + a.id)!.state).toBe("words");
  expect(desk.get<Ask>("ask:" + m.id)!.state).toBe("words");
  await pollAsks(desk);
  expect(woken.map((w) => w.at(-2))).toEqual([S, S]);
  expect(woken[0]!.at(-1)).toContain("没有同意也没有拒绝");
});
