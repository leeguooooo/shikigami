// Follow-ups with a clock of their own: look first, ask only what is still open, once, by day, and wake the session with the answer.
import { LOCALES } from "../src/i18n.ts";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { answerNote, byMessage, chase, followList, followup, followups, note, words, type Followup } from "../src/platforms/lark/followup.ts";
import { NotSent, OncallApi, Several } from "../src/platforms/lark/oncall-api.ts";
import { decide, openAsks, pollAsks, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { perform, type Act, type Panel, type Paused } from "../src/platforms/lark/oncall-controls.ts";
import { follow, type Target } from "../src/platforms/lark/oncall-policy.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { setReview, setRule, setTag } from "../src/platforms/lark/know.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { textHash } from "../src/platforms/lark/sent-log.ts";
import { control } from "../src/platforms/lark/routing.ts";
import { readState, updateState } from "../src/wake.ts";
import { notices } from "../src/platforms/lark/notify.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", S = "claude-aaaa0001", MIN = 60_000, HOUR = 60 * MIN;
const lin: Target = { chat: "oc_lin", scope: "person", peer: "ou_lin", name: "Lin", since: 0 }, team: Target = { chat: "oc_team", scope: "group", name: "Login QA", since: 0 };
const t = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const NOON = t(23, 12); // a Wednesday
const before = process.env.OCS_HOME;
const mentioned = () => notices(desk).filter((n) => n.tier === "fyi").map((n) => n.text);
let taken: [number, number][];
let desk: Desk, chat: LarkMessage[], sent: { chat: string; text: string; key: string }[], told: string[], woken: { to: string; text: string }[], wake: string | null, prompts: string[], reply: object | string, state: string, mails: number, onSend: () => void;
const write = (id: string, from: string, content: string, at: number, over: object = {}) => chat.unshift({ message_id: id, chat_id: lin.chat, msg_type: "text", content, time: at, sender: { id: from, name: from.slice(3), sender_type: "user" }, ...over } as LarkMessage);
const get = (id = "1") => desk.get<Followup>("follow:" + id)!;
const run = (at: number) => followups(desk, desk, at);
/** The next time comes up, the draft is started and taken in: a few looks, 5 seconds apart as in the service. */
const round = async (at: number) => { for (const s of [0, 5, 10]) await run(at + s * 1000); };
const add = (time = "tomorrow 9am", wish = "is the login fix done", owner: string | undefined = S, target = lin) => note(desk, { target, time, wish, owner }, NOON);
const draft = (text: string, over: object = {}) => { reply = { decision: "ask", why: "", text, beyond: false, over: false, ...over }; };

beforeEach(() => {
  process.env.OCS_HOME = tempDir("follow-ocs-");
  chat = []; sent = []; told = []; woken = []; prompts = []; state = "ended"; mails = 0; onSend = () => {};
  wake = '{"v":1,"wake":"delivered"}';
  draft("Is the login fix done?");
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.self = async () => [];
  api.read = async (x) => ({ messages: chat.filter((m) => m.time! >= x.since), has_more: false });
  api.resolve = async (scope, name) => {
    if (name === "Kim") throw new Several("Need one exact contact or group name");
    const hit = { person: { Lin: lin, "小林": { ...lin, name: "小林" } }, group: { "登录联调": { ...team, name: "登录联调" } } }[scope] as Record<string, Target>;
    if (!Object.hasOwn(hit, name)) throw Error("Need one exact contact or group name");
    return hit[name]!;
  };
  taken = [];
  api.get = async (...args: string[]) => { if (args[1] === "freebusys") return { freebusy_list: taken.map(([x, y]) => ({ start_time: new Date(x).toISOString(), end_time: new Date(y).toISOString() })) }; if (args[1] === "reactions") return { items: [] }; if (args.includes("--user-id")) told.push(args[args.indexOf("--text") + 1]!); return { message_id: "om_self" + ++mails }; };
  api.send = async (x, _m, text, key, guard, mark) => {
    await guard(); mark(); onSend();
    sent.push({ chat: x.chat, text, key });
    return "om_q" + sent.length;
  };
  desk = new Desk(api, join(tempDir("follow-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "en"); desk.set("self", "oc_self");
  desk.exec = async (...c) => { if (c[0] === "ocs") { woken.push({ to: c.at(-2)!, text: c.at(-1)! }); return wake; } return ""; };
  desk.agent = ((op: string, ...rest: string[]) => {
    if (op === "spawn") { prompts.push(rest.at(-1)!); return { id: rest[rest.indexOf("--run-id") + 1] }; }
    if (op === "result") return { id: rest[0], state, reply: typeof reply === "string" ? reply : JSON.stringify(reply), code: 0, residual: false };
    return { state: "ended" };
  }) as never;
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("asks at the time, and the answer wakes the session that noted it, once", async () => {
  write("om_1", "ou_lin", "I will look at the login fix", t(23, 11));
  expect(add().id).toBe("1");
  await run(t(24, 8, 59));
  expect(prompts).toEqual([]);
  await round(t(24, 9));
  expect(prompts[0]).toContain('"is the login fix done"');
  expect(prompts[0]).toContain("I will look at the login fix");
  expect(sent).toMatchObject([{ chat: "oc_lin", text: "Is the login fix done?" }]);
  expect(told).toEqual([]); // the user's yes was the sentence itself
  expect(desk.get<string[]>("said:oc_lin")).toEqual([textHash("Is the login fix done?")]); // on-call does not take it for the user
  write("om_q1", ME, "Is the login fix done?", t(24, 9));
  await run(t(24, 9, 2));
  expect(woken).toEqual([]);
  write("om_2", "ou_lin", "Yes, merged", t(24, 9, 3));
  await run(t(24, 9, 4));
  await run(t(24, 9, 10));
  expect(woken).toHaveLength(1);
  expect(woken[0]).toMatchObject({ to: S });
  expect(woken[0]!.text).toContain("> Yes, merged");
  expect(get()).toMatchObject({ state: "done", result: "answered" });
  expect(told).toEqual([]);
});

test("nothing is asked that is settled already; the user hears why", async () => {
  add();
  reply = { decision: "answered", why: "Lin wrote yesterday that it is merged", text: null, beyond: false, over: true };
  await round(t(24, 9));
  expect(sent).toEqual([]);
  expect(told).toEqual([]); // nothing to do about it: only on the Mac
  expect(mentioned()).toEqual(["Did not ask Lin: they answered already · Lin wrote yesterday that it is merged"]);
  expect(woken[0]!.text).toContain("was not asked");
  expect(get().state).toBe("done");
});

test("somebody writes while the draft is being made: it looks again before it asks", async () => {
  add();
  await run(t(24, 9));
  write("om_9", "ou_lin", "By the way, it is done", t(24, 9));
  await run(t(24, 9, 1));
  expect(sent).toEqual([]);
  expect(get().state).toBe("set");
  reply = { decision: "answered", why: "done", text: null };
  await round(t(24, 9, 1));
  expect(prompts).toHaveLength(2);
  expect(prompts[1]).toContain("By the way, it is done");
  expect(sent).toEqual([]);
});

test("more than the user said, a tag or show me first: the user sees the text, and only a yes to it sends it", async () => {
  add();
  draft("Is the login fix done? And how is the payment page?", { beyond: true });
  await round(t(24, 9));
  expect(sent).toEqual([]);
  expect(told[0]).toContain("And how is the payment page?");
  const [a] = openAsks(desk);
  decide(desk, a!.id, "yes", "lark", undefined, t(24, 10));
  await pollAsks(desk, t(24, 10));
  expect(woken).toEqual([]); // the session is not told to send it
  await run(t(24, 10));
  expect(sent).toHaveLength(1);

  setTag(desk, "ou_lin", "Lin", "Client", true); setRule(desk, "Client", "all");
  draft("Is the login fix done now?");
  add("2026-12-24 11:00");
  await round(t(24, 11));
  expect(sent).toHaveLength(1);
  decide(desk, openAsks(desk)[0]!.id, "no", "tab", undefined, t(24, 11, 5));
  await run(t(24, 11, 6));
  expect(get("2")).toMatchObject({ state: "done", result: "no" });
  setTag(desk, "ou_lin", "Lin", "Client", false);
  setReview(desk, "oc_lin", true);
  add("2026-12-24 12:00");
  await round(t(24, 12));
  expect(get("3").state).toBe("ask");
  expect(sent).toHaveLength(1);
});

test("a yes to a text holds for that text: when the chat went on, another text is shown again", async () => {
  add();
  draft("Is it done, and who tests it?", { beyond: true });
  await round(t(24, 9));
  write("om_5", "ou_lin", "Nearly there", t(24, 9, 30));
  decide(desk, openAsks(desk)[0]!.id, "yes", "lark", undefined, t(24, 10));
  await run(t(24, 10));
  expect(sent).toEqual([]);
  draft("How long will it still take?");
  await round(t(24, 10, 1));
  expect(prompts[1]).toContain("The owner agreed to this text");
  expect(sent).toEqual([]);
  expect(told.at(-1)).toContain("How long will it still take?");
});

test("releases, data, money and access never go through a follow-up", async () => {
  expect(() => add("tomorrow 9am", "to deploy v2 please")).toThrow("oncall ask");
  add();
  draft("Is it done? Then please deploy it.");
  await round(t(24, 9));
  expect(sent).toEqual([]);
  expect(openAsks(desk)).toEqual([]); // not even with a yes
  expect(told[0]).toContain("it touches a release");
  expect(answerNote(get(), "yes, go ahead", "", "en")).toContain("not the user's yes");
});

test("no answer: the user is reminded once, nobody is asked again, and it ends", async () => {
  add();
  await round(t(24, 9));
  write("om_q1", ME, "Is the login fix done?", t(24, 9));
  await run(t(24, 12));
  expect(told).toEqual([]);
  await run(t(24, 13, 10)); await run(t(24, 15)); await run(t(25, 10)); await run(t(26, 10));
  expect(mentioned()).toHaveLength(1);
  expect(mentioned()[0]).toContain("Lin has not answered yet");
  await run(t(27, 10));
  expect(get()).toMatchObject({ state: "done", result: "quiet" });
  expect(sent).toHaveLength(1);
});

test("asked again only when the user wants that, a day apart, with an end", async () => {
  add();
  chase(desk, "1", true);
  for (const day of [24, 25, 26, 27, 28]) {
    draft("Is it done? " + day);
    await round(t(day, 9));
    if (sent.length > day - 24) write("om_q" + sent.length, ME, sent.at(-1)!.text, t(day, 9));
    await run(t(day, 14));
  }
  expect(sent).toHaveLength(4);
  expect(prompts[1]).toContain("owner, sent by this follow-up");
  expect(mentioned()).toHaveLength(1); // after the last one
  expect(note(desk, { target: lin, time: "明早九点", wish: "好了没，没回就再问" }, NOON).chase).toBe(3);
});

test("the user goes on in the chat: it steps back", async () => {
  add();
  await round(t(24, 9));
  write("om_q1", ME, "Is the login fix done?", t(24, 9));
  write("om_7", ME, "never mind, saw it", t(24, 9, 5));
  await run(t(24, 9, 6));
  expect(get()).toMatchObject({ state: "done", result: "you" });
  expect(told.concat(woken.map((w) => w.text))).toEqual([]);
});

test("a sleeping Mac: shortly after it still asks, later it asks the user, and never at night", async () => {
  add(); await round(t(24, 9, 50));
  expect(sent).toHaveLength(1);
  add("2026-12-24 10:00", "is the release note ready");
  await run(t(24, 15));
  expect(prompts).toHaveLength(1);
  expect(told.at(-1)).toContain("Ask now?");
  decide(desk, openAsks(desk)[0]!.id, "yes", "lark", undefined, t(24, 15, 1));
  await round(t(24, 15, 2));
  expect(sent).toHaveLength(2);
  add("2026-12-24 20:50", "is the build green");
  await run(t(24, 21, 40)); // within the hour, but late in the evening
  expect(sent).toHaveLength(2);
  expect(get("3")).toMatchObject({ state: "ask", about: "late" });
  add("2026-12-25 23:00", "is the night build green"); // named by the user
  await round(t(25, 23));
  expect(sent).toHaveLength(3);
  // A yes to a text in the night goes out in the morning.
  add("2026-12-26 20:30", "is the door shut"); draft("Is the door shut? Who has the key?", { beyond: true });
  await round(t(26, 20, 30));
  decide(desk, openAsks(desk).at(-1)!.id, "yes", "lark", undefined, t(26, 23));
  await run(t(26, 23));
  expect(sent).toHaveLength(3);
  await run(t(27, 9));
  expect(sent).toHaveLength(4);
});

test("what the user answers in words counts: another time, or a wish for the text", async () => {
  add();
  await run(t(24, 15));
  decide(desk, openAsks(desk)[0]!.id, "words", "lark", "tomorrow 10am", t(24, 15, 1));
  await run(t(24, 15, 2));
  expect(get()).toMatchObject({ state: "set", due: t(25, 10) });
  draft("Is it done? And tested?", { beyond: true });
  await round(t(25, 10));
  decide(desk, openAsks(desk)[0]!.id, "words", "lark", "leave out the tests", t(25, 10, 5));
  draft("Is it done?");
  await run(t(25, 10, 6)); await round(t(25, 10, 7));
  expect(prompts[1]).toContain("leave out the tests");
  expect(sent).toEqual([]);
  expect(openAsks(desk)[0]!.text).toContain("Is it done?");
});

test("repeating: each of its days until it ends; what is over for good stops it", async () => {
  add("every weekday at 9:30 until 2026-12-28", "is the report out");
  for (const day of [24, 25, 26, 27, 28, 29]) { draft("Is the report out? " + day); await round(t(day, 9, 30)); }
  expect(sent.map((x) => x.text.slice(-2))).toEqual(["24", "25", "28"]);
  add("every day 10am");
  reply = { decision: "settled", why: "merged and closed", text: null, over: false };
  await round(t(24, 10));
  expect(get("2")).toMatchObject({ state: "set", due: t(25, 10) });
  reply = { decision: "settled", why: "merged and closed", text: null, over: true };
  await round(t(25, 10));
  expect(get("2").state).toBe("done");
});

test("pausing everything and a trial stop it; cancelling at the last moment too", async () => {
  add();
  await run(t(24, 9));
  await perform(desk, { do: "pause" }, undefined);
  expect(desk.get<Paused>("paused")).toBeTruthy();
  await run(t(24, 9, 1));
  expect(sent).toEqual([]);
  expect(followList(desk).halted).toBeTrue();
  await perform(desk, { do: "resume" }, undefined);
  desk.set("trial", true);
  await run(t(24, 9, 1));
  expect(sent).toEqual([]);
  desk.set("trial", false);
  const read = desk.api.read;
  desk.api.read = async (...a) => { if (get().state === "ready") await perform(desk, { do: "follow", what: "cancel", id: "1" }, undefined); return read(...a); };
  await run(t(24, 9, 2));
  expect(sent).toEqual([]);
  expect(get()).toMatchObject({ state: "done", result: "cancelled" });
});

test("a cancelled follow-up takes its question to the user with it", async () => {
  add();
  await run(t(24, 15));
  expect(openAsks(desk)).toHaveLength(1);
  await perform(desk, { do: "follow", what: "cancel", id: "1" }, undefined);
  await run(t(24, 15, 1));
  expect(openAsks(desk)).toEqual([]);
});

test("a lost answer to the send: it is looked for in the chat, never sent twice", async () => {
  add();
  onSend = () => { throw Error("Unconfirmed send"); };
  await round(t(24, 9));
  expect(get().state).toBe("sending");
  await run(t(24, 9, 1));
  write("om_q1", ME, "Is the login fix done?", t(24, 9));
  await run(t(24, 9, 2));
  expect(get()).toMatchObject({ state: "waiting", sent: { id: "om_q1" } });
  add("2026-12-24 11:00", "is the page up"); draft("Is the page up?");
  await round(t(24, 11)); await run(t(24, 11, 5));
  expect(prompts).toHaveLength(2);
  expect(told[0]).toContain("not sure that it went out");
});

test("refused for now, as by WeChat in front: the same text goes out later, without another draft", async () => {
  add();
  onSend = () => { throw new NotSent("in front"); };
  await round(t(24, 9));
  expect(get().state).toBe("ready");
  onSend = () => {};
  await run(t(24, 9, 1));
  expect(sent).toHaveLength(1);
  expect(prompts).toHaveLength(1);
});

test("the session is gone: the chat's own session, else the user, with a new session where Rex runs", async () => {
  add();
  await round(t(24, 9));
  write("om_q1", ME, "Is the login fix done?", t(24, 9)); write("om_2", "ou_lin", "Yes", t(24, 9, 3));
  wake = '{"v":1,"wake":"parked"}';
  desk.set("block", "block:1");
  desk.set("session:oc_lin", { block: "b", id: "bbbb0002-0000-4000-8000-000000000000" });
  await run(t(24, 9, 4));
  expect(woken.map((w) => w.to)).toEqual([S, "claude-bbbb0002"]);
  expect(mentioned()[0]).toContain("Lin answered:\nYes");
  expect(desk.get("open:oc_lin")).toMatchObject({ name: "Lin" });
});

test("in a group only an answer to the question or a mention counts, and the group's session does not see the user speaking", async () => {
  updateState(process.env, (s) => { Object.assign(s, { routing: { owner: ME, epoch: "one", until: Date.now() + HOUR, since: 1, excluded: [], held: [], health: {}, jobs: {}, out: {} } }); });
  add("tomorrow 9am", "is the login fix done", S, team);
  await round(t(24, 9));
  expect(control(readState())!.out.oc_team).toBeTruthy();
  write("om_q1", ME, "Is the login fix done?", t(24, 9)); write("om_2", "ou_bo", "Lunch?", t(24, 9, 1));
  await run(t(24, 9, 2));
  expect(woken).toEqual([]);
  write("om_3", "ou_lin", "Yes", t(24, 9, 3), { reply_to: "om_q1" });
  await run(t(24, 9, 4));
  expect(woken).toHaveLength(1);
});

test("a message to oneself: noted when time and person are clear, else asked back", async () => {
  const say = (line: string, l: "zh" | "en" = "zh") => byMessage(desk, follow(line)!, l, NOON);
  expect(await say("式神 明早九点问下小林好了没")).toContain("问「小林」好了没");
  expect(get()).toMatchObject({ due: t(24, 9), chat: "oc_lin", wish: "好了没" });
  expect(get().owner).toBeUndefined();
  expect(await say("Shikigami tomorrow 10am ask Lin if it is done", "en")).toContain("ask Lin: if it is done");
  expect(await say("式神 明天上午十点在登录联调群里问下好了没")).toContain("登录联调");
  const n = () => followList(desk, NOON).list.length;
  expect(n()).toBe(3);
  expect(await say("式神 问下小林好了没")).toContain("几点问？");
  expect(await say("式神 明天三点问下小林好了没")).toContain("上午还是下午");
  expect(await say("式神 明早九点问下老王好了没")).toContain("没找到");
  expect(await say("Shikigami tomorrow 9am ask Kim if it is done", "en")).toContain("Several have that name");
  expect(await say("式神 明早九点问下小林")).toContain("要问什么");
  expect(await say("式神 明早九点问下小林把旧表删了吧")).toContain("不能靠跟进");
  expect(n()).toBe(3);
  expect(await say("式神 跟进")).toContain("好了没");
  expect(await say("式神 跟进 1 改到 明天下午两点")).toContain("14:00");
  expect(get().due).toBe(t(24, 14));
  expect(await say("式神 取消跟进 1")).toContain("已取消");
  expect(await say("式神 取消跟进 9")).toContain("没有这个跟进");
  await round(t(24, 14)); // cancelled
  expect(sent.map((x) => x.chat)).not.toContain("nobody");
});

test("sent to oneself in Lark, the note is confirmed there", async () => {
  desk.set("lastSelf", "om_a");
  const year = new Date().getFullYear() + 1; // the service uses the real clock here
  const near = new Date(Date.now() + 40 * 24 * HOUR), date = near.getFullYear() + "-" + (near.getMonth() + 1) + "-" + near.getDate();
  expect(year).toBeGreaterThan(2000);
  desk.api.self = async () => [{ message_id: "om_b", chat_id: "oc_self", msg_type: "text", content: "式神" + date + " 10:00 问下小林好了没", sender: { id: ME } }, { message_id: "om_a" }] as never;
  await desk.control();
  expect(told[0]).toContain("记下了（1）");
  expect(get().name).toBe("小林");
});

test("the tab lists them, moves and cancels", async () => {
  add(); add("every day 10am", "is the report out", S);
  let panel: Panel | undefined;
  const view = (l: "zh" | "en" | "ja" | "es" = "en") => screen(desk.status(), l, { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
  const acts = (what: string) => view().buttons.flatMap((b) => (b.target.kind === "act" && b.target.act.do === "follow" && b.target.act.what === what ? [b.target.act] : []));
  expect(view().text).toContain("⏰ Follow-ups");
  expect(view().text).toContain("Lin: is the login fix done");
  expect(view().text).toContain("Every day 10:00");
  for (const l of ["zh", "ja", "es"] as const) expect(view(l).text).toContain("is the report out");
  expect(view().buttons.some((b) => b.target.kind === "act" && b.target.act.do === "pause")).toBeTrue(); // also on standby
  panel = await perform(desk, acts("times")[0]!, undefined, NOON);
  expect(view().text).toContain("When should Lin be asked?");
  const choice = acts("move")[0] as Extract<Act, { what: "move" }>;
  panel = await perform(desk, choice, panel, NOON);
  expect(get().due).toBe(new Date(choice.when.replace(" ", "T")).getTime());
  await perform(desk, { do: "follow", what: "move", id: "2", when: "09:30" }, undefined, NOON);
  expect(get("2")).toMatchObject({ due: t(24, 9, 30), repeat: { hour: 9, minute: 30, days: [0, 1, 2, 3, 4, 5, 6] } });
  await expect(perform(desk, { do: "follow", what: "move", id: "1", when: "09:30" }, undefined, NOON)).rejects.toThrow("over"); // no days to go by
  await expect(perform(desk, { do: "follow", what: "move", id: "2", when: "soon" }, undefined, NOON)).rejects.toThrow();
  await perform(desk, acts("cancel")[0]!, undefined, NOON);
  expect(view().text).not.toContain("login fix");
});

test("the command for sessions: clear when on-call is missing, no guessing", async () => {
  const out: string[] = [], log = console.log;
  console.log = (x: string) => { out.push(x); };
  try {
    const cmd = (args: string[], on = true) => followup(desk, args, () => on, (x) => x ?? S, NOON);
    await cmd(["add", "Lin", "tomorrow 9am", "is it done"]);
    expect(out[0]).toContain("Follow-up 1: Lin (oc_lin)");
    expect(get().owner).toBe(S);
    await cmd(["add", "Lin", "tomorrow 9am", "is it done"]);
    expect(followList(desk, NOON).list).toHaveLength(1); // the same once more
    await cmd(["move", "1", "tomorrow 10am"]); await cmd(["chase", "1"]);
    expect(get()).toMatchObject({ due: t(24, 10), chase: 3 });
    await expect(cmd(["add", "Lin", "tomorrow", "is it done"])).rejects.toThrow("ask the user");
    await expect(cmd(["add", "Kim", "tomorrow 9am", "is it done"])).rejects.toThrow("Several");
    await expect(cmd(["add", "Lin", "tomorrow 9am", "is it done"], false)).rejects.toThrow("not running");
    await cmd(["cancel", "1"]);
    desk.set("plan", null);
    await expect(cmd(["add", "Lin", "tomorrow 9am", "is it done"])).rejects.toThrow("oncall install");
  } finally { console.log = log; }
});

test("another account signed in: nothing goes out from it", async () => {
  add();
  desk.set("plan", { ...desk.plan(), owner: "ou_other" });
  await round(t(24, 9));
  expect(sent).toEqual([]);
  expect(get()).toMatchObject({ state: "done", result: "account" });
});

test("a draft that keeps failing is given up, and the wake stays small", async () => {
  add();
  reply = "not json";
  for (let i = 0; i < 4; i++) await round(t(24, 9, i));
  expect(prompts).toHaveLength(3);
  expect(told[0]).toContain("no draft came back");
  const f = { ...get(), wish: "问".repeat(300), sent: { at: 0, text: "问".repeat(300) } } as Followup;
  for (const l of LOCALES) expect(Buffer.byteLength(answerNote(f, "答".repeat(600), "", l))).toBeLessThan(4096);
  for (const w of Object.values(words)) expect(Object.keys(w.result)).toEqual(Object.keys(words.en.result));
});

test("somebody in a meeting is asked when it is over, but not put off for hours", async () => {
  taken = [[t(24, 8, 30), t(24, 10, 30)]];
  add();
  await round(t(24, 9)); await round(t(24, 10, 29));
  expect([prompts.length, sent.length]).toEqual([0, 0]);
  expect(followList(desk, t(24, 9)).list[0]!.due).toBe(t(24, 10, 30));
  await round(t(24, 10, 30));
  expect(sent).toHaveLength(1);
  expect(openAsks(desk)).toEqual([]); // waiting on purpose is not a missed time
  taken = [[t(25, 8), t(25, 16)]];
  add("2026-12-25 9:00", "is the export done");
  await round(t(25, 9));
  expect(sent).toHaveLength(2);
});

test("the note that nobody answered says until when they are busy", async () => {
  add();
  await round(t(24, 9));
  taken = [[t(24, 13), t(24, 14, 30)]];
  await run(t(24, 13, 15));
  expect(mentioned().join()).toContain("Their calendar is taken 13:00–14:30");
});

test("in a chat that the user switched off nothing is asked at the time, and a session cannot note anything new", async () => {
  add(); add("tomorrow 3pm");
  await round(t(24, 9)); // the first one is asked and waits for an answer
  expect(sent).toHaveLength(1);
  desk.shut(lin);
  await round(t(24, 15));
  expect(sent).toHaveLength(1);
  expect([get("1"), get("2")].map((f) => [f.state, f.result])).toEqual([["done", "shut"], ["done", "shut"]]);
  await expect(followup(desk, ["add", "Lin", "tomorrow 9am", "is it done"], () => true, (x) => x ?? S, NOON)).rejects.toThrow("switched off “Lin”");
});

test("a session is in the middle of something with them: on-call asks once that is settled or it was quiet for ten minutes", async () => {
  add();
  const state = (waits: "them" | undefined, at: number) => updateState(process.env, (s) => { s.things = { t1: { id: "t1", chat: lin.chat, owner: S, title: "Timetable", since: at, at, ...(waits ? { waits } : {}) } }; });
  state("them", t(24, 8, 58));
  await round(t(24, 9));
  expect([prompts, sent]).toEqual([[], []]);
  state(undefined, t(24, 9, 2));
  await round(t(24, 9, 3));
  expect(sent).toHaveLength(1);
  add("Friday 9am");
  state("them", t(25, 8, 55));
  await round(t(25, 9));
  expect(sent).toHaveLength(1);
  await round(t(25, 9, 5));
  expect(sent).toHaveLength(2);
});
