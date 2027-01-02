// Where nothing happened for an hour, Lark is read about every 20 seconds: later by that much at most, and nothing is lost or told twice.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { join } from "node:path";
import { larkMessages } from "../src/platforms/lark/i18n.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { pollAsks } from "../src/platforms/lark/oncall-ask.ts";
import { pollMenu } from "../src/platforms/lark/oncall-menu.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { partyNoteText } from "../src/platforms/lark/party/cli.ts";
import { beginSend, endSend, joinParty, pollParty, resumeParty } from "../src/platforms/lark/party/party.ts";
import { publish } from "../src/platforms/lark/routing.ts";
import { pollOnce, readState, registerWatch } from "../src/wake.ts";
import { HOUR, Lark, ME, MIN } from "./lark-calls.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const CHAT = "oc_quiet01", S = "claude-aaaa0001", START = new Date(2026, 11, 24, 12).getTime();
let env: NodeJS.ProcessEnv, lark: Lark, woken: string[], exit: number;
const before = process.env.OCS_HOME;
beforeEach(() => { setSystemTime(START); env = { ...process.env, OCS_HOME: tempDir("quiet-") }; process.env.OCS_HOME = env.OCS_HOME; lark = new Lark(); woken = []; exit = 0; });
afterEach(() => { setSystemTime(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const pass = (ms: number) => { setSystemTime(Date.now() + ms); };
const deps = () => ({ env, run: lark.run, now: Date.now, log: () => {}, deliver: async (_: string, text: string) => { if (exit === 0) woken.push(text); return exit; } });
const party = () => pollParty({ ...deps(), selfUser: ME, text: partyNoteText("en") });
const watches = () => pollOnce({ ...deps(), selfIds: { user: ME }, text: larkMessages("en") });
/** Rounds five seconds apart; how often each one made this kind of call. */
async function rounds(n: number, work: () => Promise<unknown>, why: string): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < n; i++) { pass(5000); const had = lark.calls.length; await work(); out.push(lark.calls.slice(had).filter((c) => c.why === why).length); }
  return out;
}
const groups = (n: number) => rounds(n, party, "new messages in groups");
const say = (id: string, chat = CHAT, more = {}) => lark.said.push({ chat, id, at: Date.now(), ...more });
const join1 = () => joinParty({ chat: CHAT, owner: S, cursor: 0, tenant: null, all: true, keep: true }, env);
const EVERY = [1, 1, 1, 1, 1, 1], FOURTH = [0, 0, 0, 1, 0, 0, 0, 1];
/** An hour without a message, with a last read just now. */
const quiet = async () => { pass(HOUR + MIN); await party(); };

test("a quiet group is read every 20 seconds, its topics as before; a message makes it fast again", async () => {
  join1();
  expect(await groups(6)).toEqual(EVERY);
  await quiet();
  expect(await groups(8)).toEqual(FOURTH);
  expect((await rounds(12, party, "topics")).reduce((a, b) => a + b)).toBe(2);
  pass(1000);
  say("om_hello001");
  const had = Date.now();
  while (woken.length === 0) await groups(1);
  expect(Date.now() - had).toBeLessThanOrEqual(21_000);
  expect(await groups(6)).toEqual(EVERY);
  expect(woken).toHaveLength(1);
});

test("everything written while a group is read slowly wakes once", async () => {
  join1();
  await party();
  const ids: string[] = [];
  for (let burst = 0; burst < 4; burst++) {
    await quiet();
    for (let i = 0; i < 10; i++) { if (i % 3 === burst % 3) { const id = "om_burst" + burst + "x" + i; ids.push(id); say(id); } await groups(1); }
  }
  await groups(6);
  for (const id of ids) expect(woken.filter((t) => t.includes(id))).toHaveLength(1);
});

test("a wake that failed is tried again in the next round", async () => {
  join1();
  await quiet();
  say("om_again001");
  exit = 1;
  await groups(4);
  exit = 0;
  expect(await groups(1)).toEqual([1]);
  expect(woken).toHaveLength(1);
});

test("fast at once: the session sent something, the group was joined again, sending or the pause ended", async () => {
  join1();
  for (const go of [
    () => { beginSend(CHAT, env); endSend(CHAT, { id: "om_ours0001" }, env); },
    () => { join1(); },
    () => { resumeParty(CHAT, env); },
    () => { registerWatch({ id: "om_ask00001", chat: CHAT, as: "user", owner: S, ttlMs: HOUR, chatWide: false, position: 1 }, env); },
  ]) {
    await quiet();
    expect(await groups(2)).toEqual([0, 0]);
    go();
    expect(await groups(6)).toEqual(EVERY);
  }
  const plan = { owner: ME, epoch: "a", allSince: 0, targets: {}, excluded: [CHAT] };
  publish(env, plan);
  for (let i = 0; i < 70; i++) { pass(MIN); await party(); }
  expect(await groups(6)).toEqual([0, 0, 0, 0, 0, 0]); // paused: once a minute
  publish(env, { ...plan, epoch: "b", excluded: [] });
  expect(await groups(6)).toEqual(EVERY);
});

test("an answer waited for: every round at first, every 20 seconds after an hour, and it still wakes once", async () => {
  const ask = () => registerWatch({ id: "om_ask00001", chat: "oc_watch1", as: "user", owner: S, ttlMs: 24 * HOUR, chatWide: false, position: 0 }, env);
  const look = (n: number) => rounds(n, watches, "answers waited for");
  ask();
  expect(await look(6)).toEqual(EVERY);
  pass(HOUR + MIN); await watches();
  expect(await look(8)).toEqual(FOURTH);
  ask(); // asked for again
  expect(await look(6)).toEqual(EVERY);
  pass(HOUR + MIN); await watches();
  await look(1);
  say("om_answer01", "oc_watch1", { reply_to: "om_ask00001" });
  expect(await look(3)).toEqual([0, 0, 1]);
  expect(woken).toHaveLength(1);
  expect(await look(6)).toEqual(EVERY);
  expect(woken).toHaveLength(1);
});

test("a thread under a message from long ago is read as seldom as its chat, and its reply arrives", async () => {
  registerWatch({ id: "om_ask00001", chat: "oc_watch1", as: "user", owner: S, ttlMs: 24 * HOUR, chatWide: false, position: 1, thread: "omt_thread01" }, env);
  const replies: object[] = [], plain = lark.run;
  lark.run = async (args) => { if (args[1] !== "+threads-messages-list") return plain(args); lark.note(args); return { code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data: { messages: replies } }) }; };
  const look = (n: number) => rounds(n, watches, "+threads-messages-list");
  expect(await look(6)).toEqual(EVERY);
  pass(HOUR + MIN); await watches();
  expect(await look(5)).toEqual([0, 0, 0, 1, 0]);
  replies.push({ message_id: "om_inthread1", thread_id: "omt_thread01", thread_message_position: "1", msg_type: "text", content: "done", sender: { id: "ou_other", sender_type: "user" } });
  await look(3);
  expect(woken).toHaveLength(1);
  expect(await look(6)).toEqual(EVERY);
  expect(woken).toHaveLength(1);
  expect(readState(env).threads.omt_thread01).toBe(1);
});

test("how to write goes with the first answer of a session, then one line", async () => {
  registerWatch({ id: "om_ask00001", chat: "oc_watch1", as: "user", owner: S, ttlMs: HOUR, chatWide: false, position: 0 }, env);
  for (const n of [1, 2]) { say("om_answer0" + n, "oc_watch1", { reply_to: "om_ask00001" }); await watches(); }
  const rules = larkMessages("en").replyStyle!;
  const look = () => pollOnce({ ...deps(), selfIds: { user: ME }, text: { ...larkMessages("en"), styleAgain: "As told before." } });
  expect(woken.map((t) => t.includes(rules))).toEqual([true, true]); // no short form given
  say("om_answer03", "oc_watch1", { reply_to: "om_ask00001" }); await look();
  expect(woken[2]).toContain("As told before.");
  expect(woken[2]).not.toContain(rules);
});

function service() {
  const api = new OncallApi(ME), who = { id: ME, asked: 0 };
  api.run = ((args: readonly string[]) => lark.run(args)) as typeof api.run;
  api.identity = () => { who.asked++; return who.id; };
  const dir = join(tempDir("quiet-desk-"), "oncall"), desk = new Desk(api, dir);
  desk.exec = async () => null;
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("self", "oc_self");
  desk.set("lastSelf", "om_note0001");
  say("om_note0001", "oc_self", { by: ME });
  return { desk, dir, who, sent: () => lark.calls.filter((c) => c.args[1] === "+messages-send").length };
}

test("who is logged in is remembered for reading only: with another login nothing is sent or changed", async () => {
  const { desk, who, sent } = service();
  try {
    for (let i = 0; i < 10; i++) { await desk.attend(); await desk.tick(); pass(5000); }
    expect(who.asked).toBe(1);
    who.id = "ou_other";
    say("om_note0002", "oc_self", { by: ME, text: "Shikigami help" });
    await expect(desk.attend()).rejects.toThrow("login changed");
    expect(sent()).toBe(0);
    expect(desk.get<string>("lastSelf")).toBe("om_note0001");
    pass(MIN);
    await expect(desk.tick()).rejects.toThrow("login changed");
    who.id = ME; // signed in again: seen at once, and the command is still there
    await desk.attend();
    expect(sent()).toBe(1);
  } finally { desk.db.close(); }
});

test("notes to self, requests and menus: every round while fresh, every 20 seconds after an hour", async () => {
  const { desk } = service();
  const notes = (n: number) => rounds(n, () => desk.attend(), "notes to self"), reactions = (n: number, work: () => Promise<unknown>) => rounds(n, work, "reactions");
  const steady = async () => { pass(HOUR + MIN); await desk.attend(); };
  try {
    desk.api.owner = ME;
    expect(await notes(6)).toEqual(EVERY);
    expect(await reactions(6, () => desk.attend())).toEqual([0, 0, 0, 0, 0, 0]); // nothing waits for the user
    await steady();
    expect(await notes(8)).toEqual(FOURTH);
    desk.set("ask:a", { id: "a", owner: S, text: "x", at: Date.now(), state: "open", message: "om_ask" });
    expect(await reactions(6, () => pollAsks(desk))).toEqual(EVERY);
    pass(HOUR + MIN); await pollAsks(desk);
    expect(await reactions(8, () => pollAsks(desk))).toEqual(FOURTH);
    lark.reactions = [{ reaction_type: { emoji_type: "THUMBSUP" }, operator: { operator_id: ME, operator_type: "user" } }];
    await reactions(4, () => pollAsks(desk));
    expect(desk.get<{ state: string }>("ask:a")!.state).toBe("yes");
    lark.reactions = [{ reaction_type: { emoji_type: "Pin" }, operator: { operator_id: ME, operator_type: "user" } }];
    desk.set("menu", { id: "om_menu", owner: ME, epoch: "one", lang: "en", at: Date.now(), options: [["Pin", "Menu", { kind: "home" }]] });
    expect(await reactions(6, () => pollMenu(desk))).toEqual(EVERY);
    pass(HOUR + MIN); await pollMenu(desk);
    expect(await reactions(8, () => pollMenu(desk))).toEqual(FOURTH);
  } finally { desk.db.close(); }
});

const covered = Array.from({ length: 6 }, (_, i) => "oc_cover0" + i);
function cover(n = covered.length, since = START - 2 * HOUR) {
  const { desk, dir, sent } = service(), chats = covered.slice(0, n), drafts: string[] = [];
  lark.others = ["oc_a", "oc_b", "oc_c", "oc_d", "oc_e", ...chats];
  desk.set("plan", { ...desk.plan(), targets: Object.fromEntries(chats.map((chat) =>
    [chat, { chat, scope: "person", name: chat, peer: "ou_other", since }])) });
  desk.agent = (...args: string[]) => {
    if (args[0] === "spawn") { drafts.push(args.at(-1)!); return { id: args[args.indexOf("--run-id") + 1] }; }
    return { state: "running", id: args[1] };
  };
  const tick = async (ms = 5000) => {
    pass(ms);
    const start = lark.calls.length;
    await desk.tick();
    return lark.calls.slice(start).filter((c) => c.args[1] === "+chat-messages-list").map((c) => c.args[c.args.indexOf("--chat-id") + 1]!);
  };
  return { desk, dir, chats, drafts, sent, tick };
}

test("on-call: a new chat with no room stays fast for an hour, then waits without listing fewer than four", async () => {
  const { desk, tick, chats } = cover(1, START);
  try {
    expect(await tick()).toEqual(chats);
    expect(await tick()).toEqual(chats);
    expect(desk.rooms()).toHaveLength(0);
    expect(await tick(HOUR)).toEqual(chats);
    expect(await tick()).toEqual([]);
    expect(await tick(15_000)).toEqual(chats);
    expect(lark.calls.some((c) => c.why === "list of chats")).toBeFalse();
  } finally { desk.db.close(); }
});

test("on-call: one shared list finds simultaneous messages once, drafts stay fast and the rest stay quiet", async () => {
  const { desk, tick, chats, drafts, sent } = cover();
  try {
    expect(await tick()).toEqual(chats);
    await tick(20_000);
    expect(await tick(20_000)).toEqual([]);
    for (const chat of chats.slice(0, 2)) say("om_new_" + chat, chat);
    expect(new Set(await tick(20_000))).toEqual(new Set(chats.slice(0, 2)));
    expect(await tick()).toEqual(chats.slice(0, 2));
    expect(drafts).toHaveLength(2);
    const runs = desk.rooms().map((r) => r.run);
    say("om_addition", chats[0], { text: "One more thing" });
    say("om_mine", chats[1], { by: ME });
    await tick();
    expect(desk.rooms().some((r) => r.run && runs.includes(r.run))).toBeFalse();
    expect(desk.rooms().find((r) => r.target.chat === chats[1])?.status).toBe("handoff");
    expect(drafts).toHaveLength(3);
    expect(sent()).toBe(0);
  } finally { desk.db.close(); }
});

test("on-call: a quiet chat missed by the list is read again after five minutes", async () => {
  const { desk, tick, chats, drafts } = cover();
  try {
    await tick(); await tick(20_000);
    const run = lark.run, stale = await run(["im", "+chat-list"]);
    lark.run = async (args) => args[1] === "+chat-list" ? stale : run(args);
    say("om_hidden", chats[0]);
    for (let i = 1; i < 14; i++) expect(await tick(20_000)).toEqual([]);
    expect(await tick(30_000)).toEqual([]);
    expect(new Set(await tick(10_000))).toEqual(new Set(chats));
    expect(drafts).toHaveLength(1);
  } finally { desk.db.close(); }
});

test("on-call: a new epoch, sleep, clock rollback and a restart all read directly", async () => {
  const { desk, dir, tick, chats } = cover();
  try {
    await tick(); await tick(20_000);
    expect(await tick(20_000)).toEqual([]);
    desk.set("plan", { ...desk.plan(), epoch: "two" });
    expect(await tick()).toEqual(chats);
    expect(await tick()).toEqual([]);
    expect(await tick(2 * MIN)).toEqual(chats);
    expect(await tick(-MIN)).toEqual(chats);
    const next = new Desk(desk.api, dir);
    try { lark.calls = []; await next.tick(); expect(lark.calls.filter((c) => c.args[1] === "+chat-messages-list")).toHaveLength(chats.length); }
    finally { next.db.close(); }
  } finally { desk.db.close(); }
});

test("on-call: keep reading the first chat and missing chats, with at most three calls at once", async () => {
  const { desk, chats, tick, drafts } = cover();
  let busy = 0, peak = 0;
  const run = lark.run;
  lark.run = async (args) => {
    peak = Math.max(peak, ++busy);
    try { return await run(args); } finally { busy--; }
  };
  try {
    lark.others = [chats[0]!, ...lark.others.filter((c) => !chats.includes(c)), ...chats.slice(1, -1)];
    // The note to self would otherwise come first.
    lark.said = [];
    await tick(); await tick(20_000);
    expect(await tick(20_000)).toEqual([chats[0]!, chats.at(-1)!]);
    expect(peak).toBe(3);
    say("om_first", chats[0]);
    await tick(20_000);
    say("om_again", chats[0], { text: "Please check again" });
    await tick();
    expect(drafts).toHaveLength(2);
    expect(drafts[1]).toContain("Please check again");
  } finally { desk.db.close(); }
});

test("on-call: a failed list falls back to direct reads, and an outage still fails the round", async () => {
  const { desk, chats, tick } = cover();
  try {
    await tick(); await tick(20_000);
    expect(await tick(20_000)).toEqual([]);
    const run = lark.run;
    const down = { code: 1, stderr: "", stdout: '{"ok":false,"error":{"type":"network","message":"down"}}' };
    lark.run = async (args) => args[1] === "+chat-list" ? down : run(args);
    expect(await tick(20_000)).toEqual(chats);
    lark.run = async () => down;
    await expect(tick(20_000)).rejects.toThrow("network");
    lark.run = run;
    expect(await tick()).toEqual(chats);
  } finally { desk.db.close(); }
});

test("on-call: a burst beyond one page still goes to review", async () => {
  const { desk, chats, tick, drafts } = cover(1);
  try {
    await tick();
    const read = desk.api.read.bind(desk.api);
    desk.api.read = async (t) => {
      const { messages } = await read(t);
      return { messages: messages.slice(0, 50), has_more: messages.length > 50 };
    };
    for (let i = 0; i < 51; i++) say("om_burst" + i, chats[0]);
    expect(await tick()).toEqual([]);
    await tick(15_000);
    expect(desk.rooms()[0]).toMatchObject({ status: "review", why: "gap" });
    expect(drafts).toHaveLength(0);
  } finally { desk.db.close(); }
});

test("on-call: search hits bypass the wait, and other platforms keep reading every round", async () => {
  const { desk, chats, tick } = cover();
  try {
    await tick();
    desk.set("plan", { ...desk.plan(), allSince: START - MIN });
    let searches = 0;
    desk.api.discover = async () => { searches++; return [desk.plan().targets[chats[0]!]!]; };
    expect(await tick()).toEqual([chats[0]!]);
    expect(searches).toBe(1);
    desk.app = "dingtalk";
    expect(await tick()).toEqual(chats);
    expect(await tick()).toEqual(chats);
    expect(lark.calls.some((c) => c.why === "list of chats")).toBeFalse();
  } finally { desk.db.close(); }
});

test("on-call: only quiet chats count towards the list, and pending work always reaches scan", async () => {
  const { desk, chats, tick } = cover(4);
  try {
    const plan = desk.plan();
    plan.targets[chats[0]!]!.since = START;
    desk.set("plan", plan);
    await tick();
    expect(await tick()).toEqual(chats.slice(0, 1));
    expect(await tick(20_000)).toEqual(chats);
    expect(lark.calls.some((c) => c.why === "list of chats")).toBeFalse();
    for (const [i, status] of ["drafting", "sending", "waiting"].entries()) {
      const chat = chats[i + 1]!, target = plan.targets[chat]!;
      desk.set("room:" + chat, { target, status, at: target.since, own: [], turns: 0, run: i === 0 ? "draft" : undefined });
    }
    const scanned: string[] = [];
    desk.scan = async (_, t) => { scanned.push(t.chat); };
    await tick();
    expect(scanned).toEqual(chats);
  } finally { desk.db.close(); }
});

test("on-call: a chat left in review cannot make the other four check the list every round", async () => {
  const { desk, chats, tick } = cover(5);
  try {
    await tick();
    const chat = chats[0]!, target = desk.plan().targets[chat]!;
    desk.set("room:" + chat, { target, status: "review", why: "gap", since: target.since, at: target.since, own: [], turns: 0 });
    expect(await tick(5 * MIN)).toEqual(chats.slice(1));
    expect(await rounds(12, () => desk.tick(), "list of chats")).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
  } finally { desk.db.close(); }
});

test("on-call: a recent room change keeps an old chat fast without a new message", async () => {
  const { desk, chats, tick } = cover(1);
  try {
    const chat = chats[0]!, target = desk.plan().targets[chat]!;
    desk.set("room:" + chat, { target, status: "idle", since: target.since, at: START, own: [], turns: 0 });
    expect(await tick()).toEqual(chats);
    expect(await tick()).toEqual(chats);
    expect(await tick(HOUR)).toEqual(chats);
    expect(await tick()).toEqual([]);
  } finally { desk.db.close(); }
});
