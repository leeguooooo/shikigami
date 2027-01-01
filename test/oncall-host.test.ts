// #573: on-call has a direct chat in which sessions wait for something of their own. The poller and on-call run together here, in each chat app.
import { afterEach, expect, setSystemTime, test } from "bun:test";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { moveMatter } from "../src/platforms/move.ts";
import { take } from "../src/platforms/take.ts";
import { withoutClosed } from "../src/platforms/side-faults.ts";
import { answering } from "../src/things.ts";
import { talking } from "../src/queue.ts";
import { readState, updateState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
import { add, app, APPS, around, as, CHAT, deliver, HOUR, KIM, live, ME, MIN, NOON, oncall, P, poll, rows, send, SHOP, start, state, TIMES, view, woken } from "./two-sessions.ts";
autoCleanupTempDirs();
around();

let desk: Desk, prompts: string[], sent: string[], answer: object;
function cover(): void {
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.read = async () => ({ messages: [...rows].reverse() as unknown as LarkMessage[], has_more: false });
  api.membership = async () => {};
  api.discover = async () => [];
  api.send = async (_t, _m, body, _id, guard, mark) => { await guard(); mark(); sent.push(body); return add(ME, body) as never; };
  api.get = async () => ({});
  desk = new Desk(api, tempDir("host-desk-"));
  desk.app = app;
  desk.wake = () => withoutClosed(readState(process.env, P));
  if (app !== "lark") (desk as unknown as { wakes: () => typeof P }).wakes = () => P;
  prompts = []; sent = []; answer = { reply: "Yes, from nine", why: "" };
  const runs = new Map<string, object>();
  desk.agent = (...a: string[]) => {
    const id = a[0] === "result" || a[0] === "status" ? a[1]! : a[a.indexOf("--run-id") + 1]!;
    if (a[0] === "spawn" || a[0] === "resume") { prompts.push(a.at(-1)!); runs.set(id, answer); return { id }; }
    return { id, state: "ended", code: 0, residual: false, reply: JSON.stringify(runs.get(id) ?? {}) };
  };
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: { [CHAT]: { chat: CHAT, scope: "person", peer: KIM, name: "Kim", since: NOON - HOUR } }, excluded: [] });
  desk.set("locale", "en");
  oncall.on = true;
}
const rounds = async (k = 4) => { for (let i = 0; i < k; i++) { await desk.tick(); setSystemTime(Date.now() + 1_000); } };
afterEach(() => { live.set(SHOP, SHOP).set(TIMES, TIMES); desk?.db.close(); });

for (const which of APPS) {
  test(which + ": on-call answers what is new, and leaves a session its answer", async () => {
    start(which); cover();
    send(TIMES, "Which week does the timetable start?", "Timetable");
    add(KIM, "week 3");
    expect(await poll()).toEqual([TIMES]);
    await rounds();
    expect([prompts, sent]).toEqual([[], []]);
    setSystemTime(Date.now() + MIN);
    send(TIMES, "Thanks, week 3 it is.");
    const asked = add(KIM, "Is the office open tomorrow?");
    expect(await poll()).toEqual([]);
    expect(view().things.map((t) => [t.title, t.session, t.waits])).toEqual([["Timetable", TIMES, null], ["Is the office open tomorrow?", "oncall", "us"]]);
    expect(answering(state(), asked)).toBe("oncall");
    // While it is on-call's turn, others wait with something new.
    expect([talking(state(), CHAT, TIMES, Date.now()), talking(state(), CHAT, "oncall", Date.now())]).toEqual([true, false]);
    await rounds();
    expect(sent).toEqual(["Yes, from nine"]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('"about":"Timetable"');
    expect(prompts[0]).not.toContain('["week 3');
    expect(view().things.map((t) => [t.session, t.waits])).toEqual([[TIMES, null], ["oncall", null]]);
    // Its own message is nobody else's, and not the user speaking.
    expect(await poll()).toEqual([]);
    await rounds();
    expect(desk.rooms()[0]!.status).toBe("delivered");
    if (which !== "wechat") {
      add(KIM, "Which entrance?", rows.at(-1)!.message_id);
      answer = { reply: "The one at the front", why: "" };
      expect(await poll()).toEqual([]);
      await rounds();
      expect(sent).toEqual(["Yes, from nine", "The one at the front"]);
    }
  });

  test(which + ": what is about a session's matter on-call passes on, and answers nothing", async () => {
    start(which); cover();
    send(TIMES, "The timetable is out.", "Timetable");
    add(KIM, "Why does the timetable begin on a Tuesday?");
    answer = { reply: null, why: "", waiting: false, matter: 1 };
    expect(await poll()).toEqual([]);
    await rounds();
    expect(await poll()).toEqual([TIMES]);
    expect(woken[0]!.text).toContain("Why does the timetable begin on a Tuesday?");
    expect(view().things.map((t) => [t.session, t.waits])).toEqual([[TIMES, "us"]]);
    await rounds();
    expect([sent, await poll()]).toEqual([[], []]);
    expect(desk.get("alert:" + CHAT) ?? null).toBeNull();
  });

  test(which + ": on-call does not come round to it, or is switched off: the session that wrote last gets it", async () => {
    start(which); cover();
    send(TIMES, "The timetable is out.", "Timetable");
    add(KIM, "Is the office open tomorrow?");
    expect([await poll(), await poll()]).toEqual([[], []]);
    expect([await poll(), await poll()].flat()).toEqual([TIMES]);
    await rounds();
    expect(sent).toEqual([]);
    // Begun, and then switched off.
    setSystemTime(Date.now() + MIN);
    send(TIMES, "Yes, it is.");
    add(KIM, "And the day after?");
    expect(await poll()).toEqual([]);
    await rounds(1);
    oncall.on = false;
    expect(await poll()).toEqual([TIMES]);
    await rounds();
    expect(sent).toEqual([]);
  });

  test(which + ": a session is closed: on-call has what it had open, and answers what it was asked", async () => {
    start(which); cover();
    send(TIMES, "Which week does the timetable start?", "Timetable");
    add(KIM, "week 3. And who tells the teachers?");
    expect(await poll()).toEqual([TIMES]);
    live.delete(TIMES);
    for (let i = 0; i < 20 && view().things[0]!.session !== "oncall"; i++) await poll(5_000);
    expect(view().things.map((t) => [t.title, t.session, t.waits, t.moved?.from])).toEqual([["Timetable", "oncall", "us", TIMES]]);
    answer = { reply: "The office tells them", why: "" };
    await rounds();
    expect(sent).toEqual(["The office tells them"]);
    // What comes now is on-call's, with nobody left to wake.
    setSystemTime(Date.now() + MIN);
    add(KIM, "Good. Is there a room yet?");
    answer = { reply: "Room 5", why: "" };
    expect(await poll()).toEqual([]);
    await rounds();
    expect(sent).toEqual(["The office tells them", "Room 5"]);
    // Nobody is on call either: the user hears of it.
    oncall.on = false;
    setSystemTime(Date.now() + MIN);
    add(KIM, "And a projector?");
    expect(await poll()).toEqual([]);
    expect(state().orphans?.[CHAT]?.items).toHaveLength(1);
  });

  test(which + ": a session is closed: the session that has the chat is told what was open", async () => {
    start(which); oncall.on = false;
    add(KIM, "hello");
    if (which === "lark") updateState(process.env, P, (s) => { s.watches.push({ id: rows[0]!.message_id!, chat: CHAT, as: "user", owner: SHOP, created: NOON, expires: NOON + 100 * HOUR, position: 1, thread: null, chatWide: true, p2p: true, replies: [], sole: { at: NOON, seen: NOON, name: "Kim" } } as never); });
    else await take(as(SHOP), CHAT).then(() => { woken.length = 0; });
    setSystemTime(NOON + MIN);
    send(TIMES, "Which week does the timetable start?", "Timetable");
    live.delete(TIMES);
    for (let i = 0; i < 4; i++) await poll();
    expect(woken.map((w) => w.owner)).toEqual([SHOP]);
    expect(woken[0]!.text).toContain('"Timetable", they were asked: Which week does the timetable start?');
    expect(view()).toMatchObject({ host: { session: SHOP }, things: [{ title: "Timetable", session: SHOP, waits: "them", moved: { from: TIMES } }] });
    add(KIM, "week 3");
    expect(await poll()).toEqual([SHOP]);
  });

  test(which + ": the user gives on-call's matter to a session, and takes that back", async () => {
    start(which); cover();
    send(TIMES, "The timetable is out.", "Timetable");
    add(KIM, "Is the office open tomorrow?");
    await poll();
    const id = view().things.find((t) => t.session === "oncall")!.id;
    const d = { env: process.env, lang: "en" as const, live: async () => live, deliver: async (o: string, t: string) => deliver(o, t), self: async () => true as const, oncall: () => oncall.on };
    expect(await moveMatter(app, id, SHOP, d)).toEqual({ from: "oncall" });
    expect(woken.map((w) => w.owner)).toEqual([SHOP]);
    await rounds();
    expect(sent).toEqual([]);
    expect(await moveMatter(app, id, "oncall", d)).toEqual({ from: SHOP });
    await rounds();
    expect(sent).toEqual(["Yes, from nine"]);
  });
}

test("once the user writes there, on-call leaves what came before to them", async () => {
  start("telegram"); cover();
  send(TIMES, "The timetable is out.", "Timetable");
  add(KIM, "Is the office open tomorrow?");
  await poll();
  await desk.tick();
  add(ME, "I will look");
  await poll(1_000);
  await rounds();
  expect([sent, desk.rooms()[0]!.status]).toEqual([[], "handoff"]);
  setSystemTime(Date.now() + 10 * MIN);
  await poll();
  add(KIM, "And on Sunday?");
  expect(await poll()).toEqual([]);
  await rounds();
  expect(sent).toEqual(["Yes, from nine"]);
  expect(prompts.at(-1)).not.toContain('["Is the office open tomorrow?"');
});

test("something new comes while on-call writes: it writes anew, and what is a session's holds nothing up", async () => {
  start("telegram"); cover();
  const first = send(TIMES, "The timetable is out.", "Timetable");
  add(KIM, "Is the office open tomorrow?");
  await poll();
  await desk.tick();
  add(KIM, "nice timetable, is it final?", first);
  expect(await poll(1_000)).toEqual([TIMES]);
  await rounds();
  expect([sent, prompts.length]).toEqual([["Yes, from nine"], 1]);
});
