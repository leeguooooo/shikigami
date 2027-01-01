// All of WeChat at once: who is counted, whom the AI reads about, and what sessions wrote is not taken for the user's.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { ASKS_A_DAY, askMore, befriend, befriended, friend, friends } from "../src/platforms/lark/friends.ts";
import { noteAllowance } from "../src/ai-use.ts";
import { choose, setSorter } from "../src/ai.ts";
import type { GroupReader } from "../src/platforms/lark/groups.ts";
import { forget } from "../src/platforms/lark/know.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { impressions } from "../src/platforms/lark/impression.ts";
import { apart, metDirect, metIn, setApart, unmeet } from "../src/platforms/lark/people.ts";
import { People, peopleView } from "../src/platforms/lark/people-view.ts";
import { catchUp, sessionsSince } from "../src/platforms/lark/session-lines.ts";
import { goOn, hurry, MOST, progress, recount, resting, sweep, sweepStep, unsweep, type Room } from "../src/platforms/lark/sweep.ts";
import { study } from "../src/platforms/study.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const DAY = 86_400_000, NOW = new Date(2026, 11, 30, 12).getTime(), LIN = "wechat:wx_lin", MUM = "wechat:wx_mum";
let main: Desk, chats: Record<string, LarkMessage[]>, rooms: Room[], prompts: string[], answer: (prompt: string) => object[], id: string, cuts: Record<string, number>, n = 0;
const said = (who: string, at: number, content: string, name = who) => ({ message_id: "m" + ++n, time: at, msg_type: "text", content, sender: { id: who, name } }) as unknown as LarkMessage;
/** So many days of talk, two lines from each side a day. */
const talk = (who: string, days: number) => Array.from({ length: days }, (_, d) => [said("wx_me", NOW - d * DAY - 1, "明天去吗 " + d), said(who, NOW - d * DAY - 2, "去 " + d), said("wx_me", NOW - d * DAY - 3, "几点 " + d), said(who, NOW - d * DAY - 4, "九点 " + d)]).flat();
const person = (who: string, days: number) => { chats[who] = talk(who, days); rooms.push({ chat: who, name: "名字" + who, group: false, at: NOW - 1 }); };
const reader: GroupReader = { owner: "wx_me", ours: () => false, past: async (c, k) => { if (!chats[c]) throw Error("closed"); return chats[c]!.slice(0, k); }, group: async (c) => chats[c]!, size: async () => undefined, title: async () => "", cut: (c) => cuts[c] };
/** As the program does it, every 20 seconds. */
const run = async (steps = 300, from = NOW) => { for (let i = 0; i < steps; i++) { const at = from + i * 20_000; await sweepStep(main, reader, async () => rooms, at, () => false); await befriended(main, reader, at); } };
beforeEach(() => {
  chats = {}; rooms = []; prompts = []; cuts = {}; answer = () => [];
  main = new Desk(undefined, tempDir("sweep-"));
  main.set("locale", "zh");
  main.agent = (...a: string[]) => {
    if (a[0] === "spawn") { prompts.push(a.at(-1)!); id = a[a.indexOf("--run-id") + 1]!; return { id }; }
    return a[0] === "result" ? { id, state: "ended", code: 0, residual: false, reply: JSON.stringify(((all: { what?: string; value?: string; proof?: number[] }[]) => ({ about: all.filter((x) => x.what !== "about"), moments: all.filter((x) => x.what === "about").map((x) => ({ text: x.value, proof: x.proof })) }))(answer(prompts.at(-1)!) as never)) } : {};
  };
});
afterEach(() => main.db.close());

test("a WeChat that cannot say whether it is up to date costs no chat its tries", async () => {
  person("wx_lin", 5); sweep(main, true, NOW);
  const read = reader.past; let asked = 0;
  reader.past = async () => { asked++; throw Object.assign(Error("x"), { later: true }); };
  try { await run(30); } finally { reader.past = read; }
  expect(asked).toBeGreaterThan(3);
  expect(main.get("sweep")).toMatchObject({ left: [{ chat: "wx_lin" }], missed: 0 });
});
test("nothing is read before the user says yes", async () => {
  person("wx_lin", 5);
  await run(5);
  expect([progress(main), prompts, metIn(main.db)]).toEqual([undefined, [], []]);
});
test("reads about those talked with on most days, and tells who had nothing to note", async () => {
  person("wx_lin", 9); person("wx_he", 5);
  chats.wx_shop = [said("wx_shop", NOW - 1, "大促"), said("wx_shop", NOW - 2, "大促"), said("wx_shop", NOW - 3, "大促"), said("wx_shop", NOW - 4, "大促")]; rooms.push({ chat: "wx_shop", name: "店", group: false, at: NOW });
  answer = (p) => (p.includes("明天去吗 8") ? [{ what: "about", value: "一起爬山", proof: [1, 2] }] : []);
  sweep(main, true, NOW);
  await run(2);
  expect(progress(main)).toMatchObject({ on: true, counted: [1, 3] });
  await run(20, NOW + 60_000);
  expect(friends(main).map((f) => [f.key, f.auto])).toEqual([[LIN, true], ["wechat:wx_he", true]]);
  expect(impressions(main.db).map((x) => [x.key, x.text, x.by])).toEqual([[LIN, "一起爬山", "read"]]);
  expect(progress(main)).toMatchObject({ people: 2, learned: 1, none: 1, since: "2026-12-22" });
  const lin = peopleView(main, [], NOW, "zh", new Set(["wechat"])).people.find((p) => p.id === LIN)!;
  expect(lin.sides[0]!.parts.find((p) => p.what === "met")).toMatchObject({ text: "私聊", by: "group" });
});
test("so many people, and so many questions a day", async () => {
  for (let i = 0; i < MOST + 3; i++) person("wx_p" + i, 4);
  sweep(main, true, NOW);
  // Agreed to before the first pass had its own questions.
  main.set("sweep", { ...main.get<object>("sweep")!, fast: undefined });
  await run(300);
  expect([friends(main).length, prompts.length, metIn(main.db).length]).toEqual([MOST + 3, ASKS_A_DAY, MOST + 3]);
  expect(progress(main, NOW + 300 * 20_000)).toMatchObject({ first: MOST + 3 - ASKS_A_DAY });
  expect(progress(main, NOW + 300 * 20_000)).toMatchObject({ people: MOST + 3, none: ASKS_A_DAY });
  // As many again, by the user's word, and only once they are used up.
  expect([askMore(main, NOW + 6_000_000), askMore(main, NOW + 6_000_000)]).toEqual([true, false]);
  await run(100, NOW + 6_000_000);
  expect(prompts.length).toBe(2 * ASKS_A_DAY);
  // Done at once, by the user's word.
  expect([hurry(main, "wechat"), hurry(main, "wechat")]).toEqual([true, false]);
  await run(20, NOW + 6_000_000 + 100 * 20_000);
  expect(progress(main)).toMatchObject({ people: MOST + 3, none: MOST + 3 });
  expect(main.get<{ n: number }>("asks")!.n).toBe(2 * ASKS_A_DAY);
});
test("the first pass is over within a day, and leaves the questions of the day alone", async () => {
  for (let i = 0; i < MOST + 20; i++) person("wx_p" + i, 4);
  sweep(main, true, NOW);
  await run(400);
  expect(progress(main)).toMatchObject({ people: MOST + 20, none: MOST + 20 });
  expect(main.get("asks")).toMatchObject({ n: 0, first: MOST + 20 });
});
test("direct chats and groups have one order, by the days of talk", async () => {
  person("wx_two", 2); person("wx_nine", 9);
  chats["1@chatroom"] = Array.from({ length: 4 }, (_, d) => [0, 1].flatMap((i) => [said("wx_me", NOW - d * DAY - i * 7_200_000 - 9, "周末去吗 " + d), said("wx_lin", NOW - d * DAY - i * 7_200_000 - 5, "去 " + d, "林秋"), said("wx_me", NOW - d * DAY - i * 7_200_000 - 1, "好 " + d)])).flat();
  chats["1@chatroom"]!.sort((a, b) => Number((b as { time?: number }).time) - Number((a as { time?: number }).time));
  rooms.push({ chat: "1@chatroom", name: "周末徒步", group: true, at: NOW });
  sweep(main, true, NOW);
  await run(40);
  const kinds = prompts.map((p) => (p.includes("group chat") ? "group" : p.includes("明天去吗 8") || p.includes("明天去吗 3") ? "nine" : "two"));
  expect([...new Set(kinds)]).toEqual(["nine", "group", "two"]);
});
test("of a long chat the early days, the middle and the last are read, one question each", async () => {
  chats.wx_lin = Array.from({ length: 60 }, (_, d) => Array.from({ length: 50 }, (_, i) => said(i % 2 ? "wx_me" : "wx_lin", NOW - d * DAY - i * 1000 - 1, "第" + d + "天，去" + i + "号摊位看看有没有好吃的"))).flat();
  rooms.push({ chat: "wx_lin", name: "林秋", group: false, at: NOW });
  sweep(main, true, NOW);
  await run(9);
  expect([progress(main)!.none, friend(main, LIN)!.part?.[1]]).toEqual([0, 5]);
  await run(40, NOW + 9 * 20_000);
  expect(prompts).toHaveLength(5);
  expect([prompts[0]!.includes("第59天"), prompts[0]!.includes("part 1 of 5"), prompts[4]!.includes("第0天"), prompts[2]!.includes("第59天") || prompts[2]!.includes("第0天")]).toEqual([true, true, true, false]);
  expect(friend(main, LIN)).toMatchObject({ pass: expect.any(Number), at: expect.any(Number) });
  expect(progress(main)).toMatchObject({ none: 1 });
});
test("an app that cannot be read stops all of it, and nobody loses the place", async () => {
  for (const [who, days] of [["wx_a", 9], ["wx_b", 8], ["wx_c", 3]] as const) person(who, days);
  sweep(main, true, NOW);
  for (let i = 0; i < 4; i++) await sweepStep(main, reader, async () => rooms, NOW, () => false);
  const read = reader.past, tried: string[] = [];
  // It does not say that it is closed: that two chats fail one after the other tells it.
  reader.past = async (c) => { tried.push(c); throw Error("exit 1"); };
  try { await run(10, NOW); } finally { reader.past = read; }
  expect([tried, friend(main, "wechat:wx_c")!.fail, progress(main, NOW + 60_000)!.why]).toEqual([["wx_a", "wx_b"], undefined, "unread"]);
  await run(60, NOW + 10 * 60_000);
  expect(prompts[0]).toContain("明天去吗 8");
  expect(progress(main)).toMatchObject({ people: 3, none: 3 });
});
test("older messages that came from the phone are counted by themselves, and only they are read", async () => {
  person("wx_lin", 9);
  sweep(main, true, NOW);
  await run(20);
  expect(prompts).toHaveLength(1);
  const asked: string[] = [], with_ = { ...reader, older: async (c: string, before: number) => { asked.push(c); return chats[c]!.some((m) => Number((m as { time?: number }).time) < before); } };
  const go = async (steps: number, from: number) => { for (let i = 0; i < steps; i++) { await sweepStep(main, with_, async () => rooms, from + i * 20_000, () => false); await befriended(main, with_, from + i * 20_000); } };
  await go(60, NOW + 3_600_000);
  expect([prompts.length, asked.length > 0, asked.length < 5]).toEqual([1, true, true]);
  chats.wx_lin!.push(...Array.from({ length: 6 }, (_, d) => [said("wx_me", NOW - (100 + d) * DAY - 1, "搬家那天 " + d), said("wx_lin", NOW - (100 + d) * DAY - 2, "我来帮忙 " + d)]).flat());
  await go(120, NOW + 3 * 3_600_000);
  expect(prompts).toHaveLength(2);
  expect([prompts[1]!.includes("搬家那天 5"), prompts[1]!.includes("明天去吗")]).toEqual([true, false]);
  await go(120, NOW + 5 * 3_600_000);
  expect(prompts).toHaveLength(2);
});
test("the button takes those left out too, and says so only once", async () => {
  for (let i = 0; i < MOST + 5; i++) person("wx_p" + i, 4);
  sweep(main, true, NOW);
  main.set("sweep", { ...main.get<object>("sweep")!, wide: undefined, fast: undefined });
  await run(60);
  expect(progress(main, NOW)).toMatchObject({ more: 5, first: expect.any(Number) });
  expect(hurry(main, "wechat")).toBe(true);
  await run(100, NOW + 60 * 20_000);
  expect([friends(main).length, progress(main)!.more, progress(main)!.none]).toEqual([MOST + 5, undefined, MOST + 5]);
  expect(hurry(main, "wechat")).toBe(false);
});
test("one chat that fails again and again comes after all others, and its card says why", async () => {
  person("wx_a", 9); person("wx_b", 3);
  sweep(main, true, NOW);
  for (let i = 0; i < 4; i++) await sweepStep(main, reader, async () => rooms, NOW, () => false);
  const read = reader.past;
  reader.past = async (c, k) => { if (c === "wx_a") throw Error("exit 1"); return read(c, k); };
  try { await run(100, NOW); } finally { reader.past = read; }
  const by = (who: string) => peopleView(main, [], NOW, "zh", new Set(["wechat"])).people.find((p) => p.id === who)!.sides[0]!.parts.find((p) => p.what === "relation")?.by;
  expect([by("wechat:wx_a"), by("wechat:wx_b")]).toEqual(["unread", "unclear"]);
  expect(progress(main, NOW + 100 * 20_000)).toMatchObject({ people: 2, lost: 1 });
});
test("who was read before anything was kept to remember them by is read once more, and only then", async () => {
  person("wx_a", 3); person("wx_b", 3);
  sweep(main, true, NOW);
  await run(20);
  expect(prompts).toHaveLength(2);
  main.set("friends", { list: friends(main).map((f) => (f.chat === "wx_a" ? { ...f, pass: undefined, back: undefined } : { ...f, pass: undefined })) });
  await run(20, NOW + 20 * 20_000);
  expect(prompts).toHaveLength(3);
});
test("voice messages are read as what a program heard, and prove nothing of how the user writes", async () => {
  person("wx_lin", 4);
  const voice = { message_id: "v1", time: NOW - DAY - 2, msg_type: "audio", content: "[语音]", sender: { id: "wx_lin", name: "林秋" } } as unknown as LarkMessage;
  chats.wx_lin!.splice(5, 0, voice);
  const spoken = async () => new Map([["v1", "周日一起去看展"]]);
  sweep(main, true, NOW);
  for (let i = 0; i < 20; i++) { const at = NOW + i * 20_000; await sweepStep(main, reader, async () => rooms, at, () => false); await befriended(main, { ...reader, spoken }, at); }
  expect(prompts[0]).toContain('"voice":true,"text":"周日一起去看展"');
  expect(prompts[0]).toContain("Never copy or quote from them");
});
test("of family only what they are is noted, and they are not read again", async () => {
  person("wx_mum", 9);
  answer = () => [{ what: "about", value: "聊做饭", proof: [1] }, { what: "relation", value: "妈妈", kind: "family", signs: ["address"], proof: [1] }];
  sweep(main, true, NOW);
  await run(10);
  chats.wx_mum = [...talk("wx_mum", 9).map((m) => ({ ...m, time: Number((m as { time?: number }).time) + 5 * DAY }) as unknown as LarkMessage), ...chats.wx_mum!];
  await run(10, NOW + 6 * DAY);
  expect([apart(main.db).map((x) => x.what), prompts.length, friend(main, MUM)!.kin]).toEqual([["relation"], 1, true]);
});
test("in groups it goes by who talks with the user, and a group is asked about once", async () => {
  const at = NOW - DAY;
  chats["1@chatroom"] = [...[0, 1].flatMap((d) => [0, 1, 2].flatMap((i) => [said("wx_me", at - d * DAY - i * 7_200_000, "周末去吗 " + i), said("wx_lin", at - d * DAY - i * 7_200_000 + 60_000, "去 " + i, "林秋"), said("wx_me", at - d * DAY - i * 7_200_000 + 120_000, "好 " + i)])),
    ...Array.from({ length: 30 }, (_, i) => said("wx_loud", at - 12 * 3_600_000 - i * 1000, "刷屏 " + i, "话多"))];
  rooms.push({ chat: "1@chatroom", name: "周末徒步", group: true, at });
  sweep(main, true, NOW);
  await run(10);
  expect(metIn(main.db).map((m) => [m.name, m.groups])).toEqual([["林秋", { "wechat:1@chatroom": "周末徒步" }]]);
  expect([prompts.length, progress(main)]).toMatchObject([1, { people: 1, none: 1 }]);
});
test("what sessions wrote is not the user's talk, and what came before it is", async () => {
  person("wx_lin", 9); person("wx_he", 9);
  cuts = { wx_lin: 0, wx_he: NOW - 3 * DAY };
  sweep(main, true, NOW);
  await run(10);
  expect(friends(main).map((f) => f.key)).toEqual(["wechat:wx_he"]);
  expect(prompts[0]).not.toContain("明天去吗 2");
  expect(prompts[0]).toContain("明天去吗 3");
});
test("stops, goes on, and is forgotten without the user's own words", async () => {
  person("wx_lin", 9);
  answer = () => [{ what: "about", value: "一起爬山", proof: [1] }];
  setApart(main, "wechat:wx_he", "何田", "relation", "朋友", NOW);
  sweep(main, true, NOW);
  await run(2);
  sweep(main, false);
  await run(10);
  expect(prompts).toEqual([]);
  sweep(main, true, NOW);
  await run(10);
  expect(prompts).toHaveLength(1);
  unsweep(main);
  expect([apart(main.db).map((x) => x.text), friends(main), metIn(main.db), progress(main)]).toEqual([["朋友"], [], [], undefined]);
  sweep(main, true, NOW); forget(main);
  expect(progress(main)).toBeUndefined();
});
test("whom the user left out or switched off does not come back", async () => {
  person("wx_lin", 9); person("wx_he", 9);
  unmeet(main, LIN);
  sweep(main, true, NOW);
  await run(10);
  expect(friends(main).map((f) => f.key)).toEqual(["wechat:wx_he"]);
  befriend(main, friend(main, "wechat:wx_he")!, false);
  for (const c in chats) chats[c] = chats[c]!.map((m) => ({ ...m, time: Number((m as { time?: number }).time) + 31 * DAY }) as unknown as LarkMessage);
  rooms = rooms.map((r) => ({ ...r, at: r.at + 31 * DAY }));
  await run(10, NOW + 31 * DAY);
  expect([friends(main), progress(main)!.people]).toEqual([[], 0]);
});
test("somebody found by it can be left out on their card", async () => {
  person("wx_lin", 9);
  sweep(main, true, NOW);
  await run(10);
  expect(peopleView(main, [], NOW, "zh").people[0]!.drop).toBe(true);
  new People(main, () => []).drop(LIN);
  expect([friends(main), peopleView(main, [], NOW, "zh").people]).toEqual([[], []]);
});
test("reads the transcripts once, then only what was added, and forgets them", async () => {
  const dir = tempDir("lines-"), line = (at: number, cmd: string, name = "Bash") => JSON.stringify({ timestamp: new Date(at).toISOString(), message: { content: [{ type: "tool_use", name, input: { command: cmd } }] } }) + "\n";
  const at = { claude: dir, codex: join(dir, "none") } as Parameters<typeof catchUp>[2], db = main.db, x = join(dir, "projects/a/b/x.jsonl"), old = join(dir, "projects/a/old.jsonl"), now = Date.now(), pace = { ms: 60_000, busy: () => false, rest: async () => {} };
  const lines = () => (db.query("select count(*) n from sent_lines").get() as { n: number }).n;
  mkdirSync(join(dir, "projects/a/b"), { recursive: true });
  writeFileSync(old, "{}\n"); utimesSync(old, new Date(now - 30 * DAY), new Date(now - 30 * DAY));
  writeFileSync(x, line(now - 2 * DAY, "./send.sh '到了吗\n\"我\"在门口'") + line(now - DAY, "wechat-use send --text='好' --wxid wx_he") + line(now - DAY, "wechat-use history wx_ma") + line(now - DAY, "wechat-use send wx_ma", "Write"));
  expect(await catchUp(db, now - 100 * DAY, at, pace)).toBe(true);
  const own = [{ at: now - 3 * DAY, text: "我自己打的" }, { at: now - 2 * DAY + 60_000, text: "到了吗 \"我\"在门口" }];
  expect([sessionsSince(db, "wx_lin", own), sessionsSince(db, "wx_he", []), sessionsSince(db, "wx_ma", own.slice(0, 1)), sessionsSince(db, "wx_ma", [], now - 5)]).toEqual([now - 2 * DAY + 60_000, now - DAY, undefined, now - 5]);
  // Only what was added: the part before it is not looked at again, so nothing is there twice.
  const size = statSync(x).size;
  writeFileSync(x, " ".repeat(size - 1) + "\n");
  appendFileSync(x, line(now - DAY / 2, "wechat-use send --wxid wx_ma") + line(now, "wechat-use send --wxid wx_half").slice(0, 40));
  expect([await catchUp(db, now - 100 * DAY, at, pace), lines(), sessionsSince(db, "wx_ma", [])]).toEqual([true, 3, now - DAY / 2]);
  appendFileSync(x, line(now, "wechat-use send --wxid wx_half").slice(40));
  expect([await catchUp(db, now - 100 * DAY, at, pace), lines()]).toEqual([true, 4]);
  // Shorter than before: that one is read anew. Gone: what it said still holds.
  writeFileSync(x, line(now - DAY, "wechat-use send --wxid wx_he"));
  expect([await catchUp(db, now - 100 * DAY, at, pace), lines()]).toEqual([true, 1]);
  rmSync(x);
  expect([await catchUp(db, now - 100 * DAY, at, pace), lines()]).toEqual([true, 1]);
  // As old as the oldest transcript: who knows what was before it.
  db.run("update sent_files set done=? where path=''", [now - 3 * DAY]);
  expect(sessionsSince(db, "wx_he", [])).toBe(0);
  forget(main);
  expect(lines()).toBe(0);
});
test("stops in between and goes on there, also while the computer is busy", async () => {
  const dir = tempDir("lines-"), at = { claude: dir, codex: join(dir, "none") } as Parameters<typeof catchUp>[2], now = Date.now(), rests: number[] = [], pace = { ms: -1, busy: () => true, rest: async (ms: number) => { rests.push(ms); } };
  mkdirSync(join(dir, "projects/a"), { recursive: true });
  const row = JSON.stringify({ timestamp: new Date(now).toISOString(), type: "tool_use", command: "wechat-use send --wxid wx_he" }) + "\n", fill = "x".repeat(1_000_000) + "\n";
  writeFileSync(join(dir, "projects/a/x.jsonl"), (row + fill.repeat(9)).repeat(2));
  let calls = 1;
  while (!(await catchUp(main.db, 0, at, pace))) calls++;
  expect([calls > 1, rests.length, (main.db.query("select count(*) n from sent_lines").get() as { n: number }).n]).toEqual([true, 3, 2]);
  expect(rests.every((ms) => ms > 0)).toBe(true);
});
test("on a busy computer all are counted at once, and the AI starts every five minutes", async () => {
  person("wx_lin", 5);
  sweep(main, true, NOW);
  for (let i = 0; i < 60; i++) await sweepStep(main, reader, async () => rooms, NOW + i * 20_000, () => true); // twenty minutes
  expect(friends(main)).toHaveLength(1);
});
test("a chat in which sessions wrote is not looked up again", async () => {
  person("wx_lin", 9);
  cuts = { wx_lin: NOW - DAY };
  let asked = 0;
  const from = { ...reader, cut: (c: string) => { asked++; return cuts[c]; } };
  for (let i = 0; i < 10; i++) { if (i === 0) sweep(main, true, NOW); await sweepStep(main, from, async () => rooms, NOW + i * 20_000, () => false); await befriended(main, from, NOW + i * 20_000); }
  await befriended(main, from, NOW + 2 * DAY);
  expect([asked, prompts.length]).toEqual([1, 1]);
});
test("says why it stands still, also before the first chat was counted", async () => {
  const wechat = new Desk(undefined, tempDir("sweep-wechat-")), why = (now = NOW) => { const p = progress(main, now)!; return [p.counted, p.why]; };
  Object.assign(wechat, { app: "wechat" }); main.others.push(wechat);
  wechat.set("plan", { owner: "wx_me", epoch: "e", allSince: 0, targets: {}, excluded: [] });
  try {
    person("wx_lin", 5); person("wx_he", 5);
    sweep(main, true, NOW);
    expect(why()).toEqual([[0, 0], undefined]);
    await sweepStep(main, reader, async () => { throw Error("closed"); }, NOW, () => false);
    expect(why()).toEqual([[0, 0], "unread"]);
    sweep(main, true, NOW);
    await sweepStep(main, reader, async () => rooms, NOW, () => false);
    expect(why()).toEqual([[0, 2], undefined]);
    await sweepStep(main, { ...reader, ready: async () => false }, async () => rooms, NOW, () => false);
    expect(why()).toEqual([[1, 2], undefined]);
    main.set("paused", { groups: [] });
    expect(why()).toEqual([[1, 2], "paused"]);
    main.set("paused", null); wechat.set("error", "closed");
    expect(why()).toEqual([[1, 2], "unread"]);
    wechat.set("error", null); wechat.set("plan", { ...wechat.plan()!, owner: "wx_other" });
    expect(why()).toEqual([[1, 2], "account"]);
    wechat.set("plan", { ...wechat.plan()!, owner: "wx_me" });
    // A busy computer holds up the AI only.
    for (let i = 0; i < 3; i++) await sweepStep(main, reader, async () => rooms, NOW, () => true);
    expect(why()).toEqual([undefined, undefined]);
    await befriended(main, reader, NOW, "wechat", () => resting(main, "wechat", NOW, () => true));
    expect([why(), progress(main, NOW)!.next, prompts]).toEqual([[undefined, "busy"], NOW + 5 * 60_000, []]);
    await befriended(main, reader, NOW + 6 * 60_000, "wechat", () => resting(main, "wechat", NOW + 6 * 60_000, () => true));
    expect([why(NOW + 6 * 60_000), progress(main, NOW + 6 * 60_000)!.now]).toEqual([[undefined, undefined], expect.stringContaining("名字wx_")]);
  } finally { wechat.db.close(); }
});

const step = (at = NOW, r: GroupReader = reader) => sweepStep(main, r, async () => rooms, at, () => true);
/** One line from each side, so many days ago. */
const once = (who: string, ago: number, mine = "在吗", theirs = "在") => { chats[who] = [said(who, NOW - ago * DAY, theirs), said("wx_me", NOW - ago * DAY - 60_000, mine)]; rooms.push({ chat: who, name: "名字" + who, group: false, at: NOW - ago * DAY }); };
const page = () => peopleView(main, [], NOW, "zh").people.map((p) => [p.id.slice(7), p.talk?.ring]);
const old = (c: object) => { main.set("sweep", { ...main.get<object>("sweep")!, rule: undefined, wide: undefined, ...c }); };

test("whoever is counted is on the page at once, however few lines there are and however long ago it was", async () => {
  person("wx_lin", 9); once("wx_he", 400);
  sweep(main, true, NOW);
  await step(); await step();
  expect(page()).toEqual([["wx_lin", 1]]);
  expect(progress(main, NOW)).toMatchObject({ counted: [1, 2], shown: 1 });
  await run(20);
  expect(page()).toEqual([["wx_lin", 1], ["wx_he", 2]]);
  expect(peopleView(main, [], NOW, "zh").people[1]!.talk).toMatchObject({ days: 0, last: "2025-11-25" });
  // Two lines give the AI nothing to read.
  expect([friends(main).map((f) => f.key), prompts.length]).toEqual([[LIN], 1]);
});
test("adding each other, writing without an answer and official accounts are no talk", async () => {
  const t = NOW - DAY, room = (chat: string) => rooms.push({ chat, name: chat, group: false, at: t }), hello = (who: string, asker: string, other: string) => [said(other, t, "我通过了你的朋友验证请求，现在我们可以开始聊天了"), said(asker, t - 1000, "我是" + who)];
  chats.wx_a = hello("甲", "wx_a", "wx_me"); chats.wx_b = hello("乙", "wx_me", "wx_b"); chats.wx_c = [said("wx_me", t, "你好")]; chats.wx_d = [said("wx_d", t, "您的订单已发货")];
  chats.wx_e = [said("wx_me", t + 5000, "哪位"), said("wx_e", t + 9000, "隔壁的"), ...hello("戊", "wx_e", "wx_me")]; chats.wx_f = [{ ...said("wx_f", t, "以上是打招呼的内容"), msg_type: "system" } as LarkMessage, said("wx_me", t, "嗨")];
  for (const c of Object.keys(chats)) room(c);
  sweep(main, true, NOW);
  await run(20);
  expect(page().map(([k]) => k)).toEqual(["wx_e"]);
});
test("those talked with most are read about first, then the others, and those once a week", async () => {
  for (let i = 0; i < MOST + 2; i++) person("wx_p" + i, i < 2 ? 3 : 5);
  sweep(main, true, NOW);
  await run(65, NOW);
  expect(friends(main).filter((f) => f.far).map((f) => f.chat).sort()).toEqual(["wx_p0", "wx_p1"]);
  const far = () => friends(main).filter((f) => f.far), read = (l: { at?: number }[]) => l.filter((f) => f.at !== undefined).length;
  const some = read(friends(main));
  expect([some > 0, some < MOST, read(far())]).toEqual([true, true, 0]);
  await run(150, NOW + 1.1 * DAY);
  await run(150, NOW + 2.2 * DAY);
  expect(read(far())).toBe(2);
  expect(far().every((f) => f.wait! - f.at! === 7 * DAY)).toBe(true);
});
test("who agreed to forty people is asked again before the AI reads about more", async () => {
  for (let i = 0; i < MOST + 5; i++) person("wx_p" + i, 4);
  sweep(main, true, NOW);
  main.set("sweep", { ...main.get<object>("sweep")!, wide: undefined });
  await run(60);
  expect([friends(main).length, metIn(main.db).length, progress(main, NOW)!.more]).toEqual([MOST, MOST + 5, 5]);
  const at = friends(main).filter((f) => f.at !== undefined).length;
  sweep(main, true, NOW + 60 * 20_000);
  await run(60, NOW + 60 * 20_000);
  expect([friends(main).length, progress(main)!.more, friends(main).filter((f) => f.at !== undefined).length >= at]).toEqual([MOST + 5, undefined, true]);
});
test("a count begun before goes on where it was, with whom it had passed over", async () => {
  person("wx_lin", 9); person("wx_he", 9); once("wx_few", 3); once("wx_old", 300);
  const seen = { name: "名字wx_lin", days: ["2026-12-30"], n: 9, last: NOW, chat: "wx_lin", rooms: {} };
  sweep(main, true, NOW);
  old({ owner: "wx_me", total: 3, left: [rooms[1]], people: { [LIN]: seen }, rested: true });
  await step();
  expect(progress(main, NOW)).toMatchObject({ counted: [2, 5], shown: 1 });
  let read = 0;
  await run(20, NOW); read = prompts.length;
  expect(page().map(([k]) => k).sort()).toEqual(["wx_few", "wx_he", "wx_lin", "wx_old"]);
  expect([read, friends(main).length]).toEqual([2, 2]);
});
test("a count that was over is done again without asking the AI anew, and whom the user switched off stays off for good", async () => {
  person("wx_lin", 9); person("wx_he", 9); once("wx_few", 3);
  sweep(main, true, NOW);
  await run(20);
  const asked = prompts.length;
  befriend(main, friend(main, "wechat:wx_he")!, false);
  main.db.run("delete from local where k='met:wechat:wx_few'");
  old({});
  await run(20, NOW + 60 * 20_000);
  expect([prompts.length, page().length, friends(main).map((f) => f.key)]).toEqual([asked, 3, [LIN]]);
  for (let i = 0; i < 2; i++) { expect(recount(main, NOW + 2 * 3_600_000)).toBe(true); await run(20, NOW + 2 * 3_600_000); }
  expect([prompts.length, friends(main).map((f) => f.key), progress(main)!.counted]).toEqual([asked, [LIN], undefined]);
  sweep(main, false);
  expect(recount(main)).toBe(false);
});
test("the chats are counted before the transcripts are read, the AI waits for them, and whom only sessions wrote to goes again", async () => {
  person("wx_lin", 9); person("wx_he", 9);
  let ready = false;
  const from: GroupReader = { ...reader, ready: async () => ready, cut: (c) => (ready && c === "wx_he" ? 0 : undefined) };
  sweep(main, true, NOW);
  for (let i = 0; i < 5; i++) { await step(NOW + i, from); await befriended(main, from, NOW + i); }
  expect([page().length, prompts, progress(main, NOW)!.counted]).toEqual([2, [], [2, 2]]);
  expect(main.get("sweep")).toMatchObject({ prep: true });
  ready = true;
  for (let i = 0; i < 9; i++) { await step(NOW + 60_000 + i, from); await befriended(main, from, NOW + 60_000 + i); }
  expect([page().map(([k]) => k), friends(main).map((f) => f.key), prompts.length]).toEqual([["wx_lin"], [LIN], 1]);
});
test("one round counts as many chats as it can", async () => {
  for (let i = 0; i < 30; i++) person("wx_p" + i, 2);
  const wechat = Object.assign(new Desk(undefined, tempDir("sweep-round-")), { app: "wechat" as const });
  wechat.set("plan", { owner: "wx_me", epoch: "e", allSince: 0, targets: {}, excluded: [] }); main.others.push(wechat);
  try {
    sweep(main, true);
    const next = await study(wechat, main, () => reader, async () => [], async () => rooms);
    expect([metIn(main.db).length, progress(main)!.counted, next]).toEqual([30, undefined, 20_000]);
  } finally { wechat.db.close(); }
});
test("the page is quick with a thousand people", () => {
  main.db.transaction(() => { for (let i = 0; i < 1000; i++) metDirect(main, { who: "wechat:wx_" + i, name: "某人" + i, last: NOW - i * DAY, days: ["2026-12-01"] }, "wechat:wx_" + i); })();
  main.set("friends", { list: Array.from({ length: 200 }, (_, i) => ({ key: "wechat:wx_" + i, chat: "wx_" + i, name: "某人" + i, since: 1, auto: true, days: Array(90).fill("2026-12-01") })) });
  peopleView(main, [], NOW, "zh");
  const at = performance.now(), n = peopleView(main, [], NOW, "zh").people.length;
  console.log("a thousand people: " + Math.round(performance.now() - at) + " ms");
  expect(n).toBe(1000);
});

test("stopped to leave the rest of the allowance to the user: it goes on when they say so, until nothing is left, or with another AI", async () => {
  const had = process.env.SHIKIGAMI_HOME;
  process.env.SHIKIGAMI_HOME = tempDir("sweep-ai-");
  const beside = new Desk(undefined, tempDir("sweep-wechat-"));
  Object.assign(beside, { app: "wechat" }); beside.set("plan", { owner: "wx_me", epoch: "e", allSince: 0, targets: {}, excluded: [] }); main.others.push(beside);
  try {
    for (let i = 0; i < 12; i++) person("wx_p" + i, 4);
    choose(process.env, { id: "claude" });
    const until = NOW + 2 * DAY, at = NOW + 100 * 20_000, used = (x: number) => noteAllowance(process.env, "claude", { used: x, until });
    sweep(main, true, NOW);
    used(0.98);
    await run(60);
    expect(prompts).toEqual([]);
    expect(progress(main, at)).toMatchObject({ why: "spare", left: 12, next: until });
    // Also after the button that goes on to the last few percent.
    main.set("sweep", { ...main.get<object>("sweep")!, full: true });
    expect(progress(main, at)).toMatchObject({ why: "spare", left: 12 });
    expect(goOn(main, "wechat", at)).toBe(true);
    await run(7, at);
    expect(prompts.length).toBeGreaterThan(1);
    used(1);
    const n = prompts.length;
    await run(20, at + 20 * 20_000);
    expect(prompts.length).toBeLessThanOrEqual(n + 1);
    expect(progress(main, at + 40 * 20_000)).toMatchObject({ why: "used", next: until });
    // Another AI has an allowance of its own.
    setSorter(process.env, { id: "codex" }, false);
    expect(goOn(main, "wechat", at + 50 * 20_000)).toBe(true);
    await run(60, at + 50 * 20_000);
    expect(progress(main, at + 110 * 20_000)).toMatchObject({ people: 12, none: 12 });
    expect(goOn(main, "wechat", at)).toBe(false);
  } finally { beside.db.close(); if (had === undefined) delete process.env.SHIKIGAMI_HOME; else process.env.SHIKIGAMI_HOME = had; }
});
