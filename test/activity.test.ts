// Quiet groups are left out while Lark's list of chats shows nothing new there. Nothing is lost or told twice, whatever that list does.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { ChatActivity, SURE_MS } from "../src/platforms/lark/activity.ts";
import { larkMessages } from "../src/platforms/lark/i18n.ts";
import { partyNoteText } from "../src/platforms/lark/party/cli.ts";
import { joinParty, pollParty } from "../src/platforms/lark/party/party.ts";
import { pollOnce, registerWatch } from "../src/wake.ts";
import { HOUR, Lark, ME, MIN } from "./lark-calls.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const START = new Date(2026, 11, 24, 12).getTime(), S = "claude-aaaa0001", CHATS = ["oc_quiet01", "oc_quiet02", "oc_quiet03", "oc_quiet04"], ROUND = 10_000;
const OTHERS = Array.from({ length: 8 }, (_, i) => "oc_other" + i);
let env: NodeJS.ProcessEnv, lark: Lark, woken: string[], seen: ChatActivity, order: string[] | null;
const before = process.env.OCS_HOME;
beforeEach(async () => {
  setSystemTime(START - 2 * HOUR);
  env = { ...process.env, OCS_HOME: tempDir("activity-") }; process.env.OCS_HOME = env.OCS_HOME;
  lark = new Lark(); woken = []; seen = new ChatActivity(); order = [...OTHERS, ...CHATS];
  // The test says what the list shows.
  const plain = lark.run;
  lark.run = async (args) => { if (args[1] !== "+chat-list") return plain(args); lark.note(args); return order === null ? { code: 1, stderr: "", stdout: '{"ok":false,"error":{"type":"api_error","message":"down"}}' } : { code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data: { chats: order.map((chat_id) => ({ chat_id })) } }) }; };
  for (const chat of CHATS) joinParty({ chat, owner: S, cursor: 0, tenant: null, all: true, keep: true }, env);
  await party();
  setSystemTime(START);
  await rounds(3);
});
afterEach(() => { setSystemTime(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const deps = () => ({ env, run: lark.run, now: Date.now, log: () => {}, activity: seen, deliver: async (_: string, text: string) => { woken.push(text); return 0; } });
const party = () => pollParty({ ...deps(), selfUser: ME, text: partyNoteText("en") });
async function rounds(n: number): Promise<string[]> {
  const had = lark.calls.length;
  for (let i = 0; i < n; i++) { setSystemTime(Date.now() + ROUND); await party(); }
  return lark.calls.slice(had).filter((c) => c.why === "new messages in groups").map((c) => c.args[c.args.indexOf("--chat-id") + 1]!);
}
const say = (chat: string, id: string, at = Date.now()) => lark.said.push({ chat, id, at });
const front = (...chats: string[]) => { order = [...chats, ...order!.filter((c) => !chats.includes(c))]; };
const times = (id: string) => woken.filter((t) => t.includes(id)).length;

test("nothing new: one list every 20 seconds and no group read, until five minutes are over", async () => {
  const had = lark.calls.length;
  expect(await rounds(12)).toEqual([]);
  expect(lark.calls.slice(had).filter((c) => c.why === "list of chats")).toHaveLength(6);
  const later = await rounds(SURE_MS / ROUND);
  expect(new Set(later)).toEqual(new Set(CHATS));
  expect(later).toHaveLength(4);
});

test("a message is found as soon as before, and only its group is read", async () => {
  say(CHATS[2]!, "om_hello001"); front(CHATS[2]!);
  expect(new Set(await rounds(2))).toEqual(new Set([CHATS[2]!]));
  expect(times("om_hello001")).toBe(1);
  await rounds(40);
  expect(times("om_hello001")).toBe(1);
});

test("several messages at the same second, listed in the wrong order", async () => {
  CHATS.forEach((chat, i) => say(chat, "om_same000" + i));
  order = [CHATS[1]!, OTHERS[3]!, CHATS[0]!, CHATS[3]!, OTHERS[0]!, CHATS[2]!, ...OTHERS.filter((_, i) => i !== 0 && i !== 3)];
  await rounds(2);
  expect(CHATS.map((_, i) => times("om_same000" + i))).toEqual([1, 1, 1, 1]);
  // Neighbours that change places without a message cost a read and wake nobody.
  order = [...order.slice(0, 4), order[5]!, order[4]!, ...order.slice(6)];
  await rounds(6);
  expect(woken).toHaveLength(4);
});

test("a group among the first is always read: another message there changes nothing in the list", async () => {
  order = [CHATS[0]!, CHATS[1]!, ...OTHERS, CHATS[2]!, CHATS[3]!];
  await rounds(4);
  say(CHATS[0]!, "om_first001"); say(CHATS[1]!, "om_first002");
  await rounds(2);
  expect([times("om_first001"), times("om_first002")]).toEqual([1, 1]);
});

test("a group the list does not have is read as before", async () => {
  order = order!.filter((c) => c !== CHATS[1]);
  expect(await rounds(6)).toEqual([CHATS[1]!, CHATS[1]!, CHATS[1]!]);
  say(CHATS[1]!, "om_absent01");
  await rounds(2);
  expect(times("om_absent01")).toBe(1);
});

test("a message the list never showed is found within five minutes, once", async () => {
  say(CHATS[3]!, "om_missed01");
  await rounds(6);
  expect(times("om_missed01")).toBe(0);
  await rounds(SURE_MS / ROUND);
  expect(times("om_missed01")).toBe(1);
  front(CHATS[3]!); // it shows up late
  await rounds(40);
  expect(times("om_missed01")).toBe(1);
});

test("the list fails, the poller starts again or the Mac slept: every group is read as before", async () => {
  const all = (list: string[]) => new Set(list).size === CHATS.length;
  order = null;
  expect(await rounds(2)).toHaveLength(4);
  say(CHATS[2]!, "om_down0001");
  await rounds(2);
  expect(times("om_down0001")).toBe(1);
  order = [...OTHERS, ...CHATS];
  await rounds(12);
  seen = new ChatActivity();
  expect(all(await rounds(2))).toBe(true);
  await rounds(4);
  setSystemTime(Date.now() + 3 * MIN);
  say(CHATS[1]!, "om_slept001", Date.now() - MIN);
  await rounds(2);
  expect(times("om_slept001")).toBe(1);
});

test("answers waited for: left out the same way, but a chat with a thread is read as before", async () => {
  for (const [i, chat] of ["oc_watch1", "oc_watch2"].entries()) registerWatch({ id: "om_ask0000" + i, chat, as: "user", owner: S, ttlMs: 24 * HOUR, chatWide: false, position: 0, ...(i === 1 ? { thread: "omt_thread01" } : {}) }, env);
  order = [...OTHERS, "oc_watch1", "oc_watch2"];
  const look = () => pollOnce({ ...deps(), selfIds: { user: ME }, text: larkMessages("en") });
  const count = async (n: number) => { const had = lark.calls.length; for (let i = 0; i < n; i++) { setSystemTime(Date.now() + ROUND); await party(); await look(); } const calls = lark.calls.slice(had); return [...["oc_watch1", "oc_watch2"].map((c) => calls.filter((x) => x.args.includes(c)).length), calls.filter((x) => x.args.includes("omt_thread01")).length]; };
  await look();
  setSystemTime(Date.now() + HOUR + MIN);
  await count(4);
  expect(await count(6)).toEqual([0, 3, 3]);
  lark.said.push({ chat: "oc_watch1", id: "om_answer01", at: Date.now(), reply_to: "om_ask00000" }); front("oc_watch1");
  await count(2);
  expect(times("om_answer01")).toBe(1);
});
