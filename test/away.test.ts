// Colleagues on leave (#207): noted without covering their chat, left alone until they are back, and what waited is brought up then. All names are invented.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { chmodSync, existsSync } from "node:fs";
import { join } from "node:path";
import { away, awayAt, awayLines, dayOf, leaveRound, leaves, leaveSaid, setLeave, spanOf, wroteLately } from "../src/platforms/lark/away.ts";
import { setTrait } from "../src/platforms/lark/card.ts";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { unfit } from "../src/platforms/lark/cli.ts";
import { byMessage, followups, move, note, type Followup } from "../src/platforms/lark/followup.ts";
import { background, concerned, whoLines } from "../src/platforms/lark/know.ts";
import { notices } from "../src/platforms/lark/notify.ts";
import { OncallApi, Several } from "../src/platforms/lark/oncall-api.ts";
import { perform, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { partyCommand } from "../src/platforms/lark/party/cli.ts";
import { joinParty } from "../src/platforms/lark/party/party.ts";
import { People, peopleView } from "../src/platforms/lark/people-view.ts";
import { selfNote } from "../src/platforms/lark/self-note.ts";
import { spokenOf } from "../src/platforms/index.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", LIN = "ou_lin", GU = "ou_gu", DAY = 86_400_000, log = console.log;
const NOW = new Date(2026, 11, 29, 12).getTime(); // a Tuesday
const names: Record<string, string> = { [LIN]: "林知夏", [GU]: "顾言" };
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime(); // 32 is January 1
let desk: Desk, home: string, out: string[], people: People;
beforeEach(() => {
  setSystemTime(NOW);
  out = []; console.log = (x: string) => { out.push(x); };
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.get = async () => ({ items: [] });
  api.self = async () => [];
  api.read = async () => ({ messages: [], has_more: false });
  api.resolve = async (scope, name) => { const k = Object.keys(names).find((x) => names[x] === name); if (scope !== "person" || !k) throw name === "Kim" ? new Several("several") : Error("Need one exact contact or group name"); return { chat: "oc_" + k.slice(3), scope: "person", peer: k, name, since: 0 }; };
  home = tempDir("away-");
  desk = new Desk(api, join(home, "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh"); desk.set("self", "oc_self");
  for (const k of [LIN, GU]) setTrait(desk, k, names[k]!, "team", "账务组", NOW);
  people = new People(desk, () => [], () => NOW);
});
afterEach(() => { console.log = log; setSystemTime(); desk.db.close(); });
const env = () => ({ SHIKIGAMI_HOME: home }) as NodeJS.ProcessEnv;
const rest = (to = "2027-01-05", from = "2026-12-29", who = LIN) => setLeave(desk, who, names[who]!, { from, to }, "", NOW);
const target = (k: string) => ({ chat: "oc_" + k.slice(3), scope: "person" as const, peer: k, name: names[k]!, since: 0 });
const get = (id = "1") => desk.get<Followup>("follow:" + id)!;
const told = () => notices(desk).map((n) => n.text);

test("days and spans are read in four languages, and nothing is guessed", () => {
  const read = (s: string) => { const x = leaveSaid(s, NOW); return typeof x === "object" ? x.from.slice(5) + ">" + x.to.slice(5) : x; };
  for (const [s, is] of [["休假一周", "12-29>01-04"], ["12-29 到 1-5 休假", "12-29>01-05"], ["从明天开始休假到1月5日", "12-30>01-05"], ["请了3天假", "12-29>12-31"], ["下周休年假", "01-04>01-10"], ["12月30号到一月五号请假", "12-30>01-05"],
    ["休假到周五", "12-29>01-01"], ["下周一到周三休假", "01-04>01-06"], [" is on leave from Jan 4 to Friday", "01-04>01-08"], ["明天请假", "12-30>12-30"], ["昨天开始休假，到1月2日", "12-28>01-02"], ["下周不在", "01-04>01-10"], ["休到1月5日", "12-29>01-05"], [" is on leave until Jan 5", "12-29>01-05"], [" is off next week", "01-04>01-10"], [" is on vacation for two weeks", "12-29>01-11"],
    [" is on leave from Dec 30 to Jan 5", "12-30>01-05"], ["さんは12月30日から1月5日まで休暇です", "12-30>01-05"], ["さんは来週休みです", "01-04>01-10"], [" está de vacaciones hasta el 5 de enero", "12-29>01-05"], [" está de vacaciones una semana", "12-29>01-04"],
    ["回来了", "back"], [" is back from leave", "back"], ["さんが戻りました", "back"], ["休假了", "open"], ["从明天开始休假", "open"]] as const) expect([s, read(s)]).toEqual([s, is]);
  for (const s of ["不在", " is off", "没休假", "休假的事定了吗", "可能下周休假", "休假前把登录修好", "3天后休假", "明天上线", " is off by one", "12-20 到 12-22 休假", "1月5日到12月30日休假到1月2日", "让我下周休假"]) expect([s, read(s)]).toEqual([s, undefined]);
  expect([dayOf("1-5", NOW), dayOf("2027-01-05", NOW), dayOf("01/05", NOW), dayOf("周五", NOW), dayOf("明天下午", NOW), dayOf("2-30", NOW)]).toEqual(["2027-01-05", "2027-01-05", undefined, "2027-01-01", undefined, undefined]);
  expect(spanOf("a week", NOW, true)).toEqual({ from: "2026-12-29", to: "2027-01-04" });
});

test("a sentence to oneself notes it, says the days back, and is undone with a word; the chat is not covered", () => {
  const got = selfNote(people, "林知夏休假到1月5日", "zh")!;
  expect(got.say).toBe("已记下：林知夏 · 休假 12月29日 – 1月5日。这段时间会话不去打扰，落在里面的跟进顺延到休假结束。不对就回「撤销」。");
  expect(leaves(desk.db, NOW)).toMatchObject([{ who: LIN, from: "2026-12-29", to: "2027-01-05" }]);
  expect(desk.plan()!.targets).toEqual({});
  expect(peopleView(desk, [], NOW, "zh").people.find((p) => p.id === LIN)!.away).toEqual({ from: "2026-12-29", to: "2027-01-05", now: true });
  selfNote(people, "撤销", "zh", got.undo);
  expect(leaves(desk.db, NOW)).toEqual([]);
  expect(selfNote(people, "林知夏请假了", "zh")!.say).toContain("休假到哪天");
  expect(selfNote(people, "林知夏回来了", "zh")).toBeUndefined(); // no leave was noted: it means something else
  rest();
  expect(selfNote(people, "林知夏回来了", "zh")!.say).toStartWith("已记下：林知夏 · 回来了。");
  expect(leaves(desk.db, NOW)).toEqual([]);
  expect(selfNote(people, "何川休假一周", "zh")).toBeUndefined(); // nobody known by that name
});

test("the command notes, lists, changes and ends it, and refuses what it does not understand", async () => {
  const run = (...a: string[]) => away(desk, a, () => true, () => "claude-aaaa0001", NOW);
  await run("林知夏", "2026-12-29", "1-5", "年假");
  expect(out.at(-1)).toContain("from 2026-12-29 to 2027-01-05, back on 2027-01-06");
  await run("林知夏", "later", "对账接口的字段谁来定");
  await run();
  expect(JSON.parse(out.at(-1)!)).toEqual([{ name: "林知夏", from: "2026-12-29", to: "2027-01-05", back: "2027-01-06", why: "年假", waits: ["对账接口的字段谁来定"] }]);
  await run("林知夏", "a week"); // other days, and what was kept stays
  expect(leaves(desk.db, NOW)).toMatchObject([{ to: "2027-01-04", items: [{ text: "对账接口的字段谁来定", owner: "claude-aaaa0001" }] }]);
  for (const a of [["林知夏", "soon"], ["林知夏", "从明天开始"], ["林知夏", "12-20", "12-22"], ["林知夏", "1-5", "12-30"], ["林知夏"], ["我", "a week"], ["顾言", "off"], ["顾言", "later", "x"]]) await expect(run(...a)).rejects.toThrow();
  await run("林知夏", "off");
  expect(leaves(desk.db, NOW)).toEqual([]);
});

test("it ends by itself; what was kept is brought up on the first working day, once", async () => {
  rest("2027-01-01"); // a Friday
  await away(desk, ["林知夏", "later", "对账接口的字段谁来定"], () => true, undefined, NOW);
  expect(awayAt(desk.db, at(32, 23)).has(LIN)).toBe(true);
  expect(awayAt(desk.db, at(33, 0)).has(LIN)).toBe(false);
  await leaveRound(desk, at(34, 12)); await leaveRound(desk, at(35, 8, 59));
  expect(told()).toEqual([]);
  await leaveRound(desk, at(35, 9)); await leaveRound(desk, at(35, 10));
  expect(told()).toHaveLength(1);
  expect(told()[0]).toContain("林知夏 休假回来了"); expect(told()[0]).toContain("1. 对账接口的字段谁来定");
  expect(desk.get("away:" + LIN) ?? null).toBeNull();
});

test("follow-ups in the leave move to the day they are back and the user is told; the user's own time counts", async () => {
  note(desk, { target: target(LIN), time: "tomorrow 9:30", wish: "登录好了没" }, NOW);
  note(desk, { target: target(LIN), time: "every weekday 10:00 until 2027-01-15", wish: "日报发了没" }, NOW);
  note(desk, { target: { chat: "oc_g", scope: "group", name: "登录群", since: 0 }, time: "tomorrow 9am", wish: "问林知夏登录好了没" }, NOW);
  note(desk, { target: target(GU), time: "tomorrow 9am", wish: "登录好了没" }, NOW);
  rest();
  await followups(desk, desk, NOW); await followups(desk, desk, NOW + 5000);
  expect(["1", "2", "3", "4"].map((id) => new Date(get(id).due).toLocaleString("sv-SE").slice(5, 16))).toEqual(["01-06 09:30", "01-06 10:00", "01-06 09:00", "12-30 09:00"]);
  expect(told()).toHaveLength(3);
  expect(told().join("\n")).toContain("林知夏 休假到 1月5日，对「林知夏」的跟进从");
  // The user wants one of them during the leave.
  move(desk, "1", "2026-12-31 10:00", NOW);
  await followups(desk, desk, NOW + 10_000);
  expect(get("1").due).toBe(at(31, 10));
  // Back early: the others go back to their time.
  desk.db.run("delete from local where k=?", ["away:" + LIN]);
  await followups(desk, desk, NOW + 15_000);
  expect([get("2").due, get("3").due]).toEqual([at(30, 10), at(30, 9)]);
  expect(get("3").before).toBeUndefined();
});

test("a follow-up noted during the leave says so at once", async () => {
  rest();
  const say = await byMessage(desk, { op: "add", when: "明天九点", rest: "林知夏 登录好了没" } as never, "zh", NOW);
  expect(say).toContain("林知夏 休假到 1月5日");
  expect(get().due).toBe(new Date(2027, 0, 6, 9).getTime());
});

test("a direct message is held back until the user wants it, or they write themselves", async () => {
  rest();
  const listed: object[] = [], run = async (args: string[]) => ({ code: 0, stdout: JSON.stringify(args[1] === "+chat-messages-list" ? { ok: true, data: { messages: listed } } : { ok: true, data: { user: { open_id: ME } } }), stderr: "" });
  const send = (to: string[], anyway = false) => unfit([...to, "--text", "登录好了吗"], undefined, run as never, env(), "zh", false, anyway).then((x) => x.join("\n") || null);
  expect(await send(["--user-id", LIN])).toContain("林知夏 (休假到 1月5日)");
  expect(await send(["--user-id", LIN])).toContain("away '林知夏' later");
  expect(await send(["--user-id", GU])).toBeNull();
  expect(await send(["--user-id", LIN], true)).toBeNull();
  listed.push({ message_id: "om_1", create_time: "2026-12-20 10:00", content: "好的", sender: { id: LIN, sender_type: "user" } });
  expect(await send(["--chat-id", "oc_lin"])).toContain("没发出去");
  listed.unshift({ message_id: "om_2", create_time: "2026-12-29 10:00", content: "登录是不是挂了", sender: { id: LIN, sender_type: "user" } });
  expect(await send(["--chat-id", "oc_lin"])).toBeNull();
  const l = leaves(desk.db, NOW)[0]!, m = (time: string) => [{ message_id: "om_3", create_time: time, sender: { id: LIN } }] as LarkMessage[];
  expect([wroteLately(m("2026-12-28 23:00"), l, NOW), wroteLately(m("2026-12-29 00:30"), l, NOW), wroteLately(m("2026-12-29 09:00"), l, NOW + 3 * DAY)]).toEqual([false, true, false]);
});

test("in a group: no @ and no answer to an old message of theirs, the rest goes out", async () => {
  names[LIN] = "Nora Vale";
  try {
    rest();
    const CHAT = "oc_0123456789abcdef0123456789abcdef", OWNER = "claude-aaaa0001", dir = tempDir("away-cli-"), bin = join(dir, "lark-cli"), said = join(dir, "sent");
    await Bun.write(bin, `#!/bin/sh
case "$*" in
*chat.members*) echo '{"ok":true,"data":{"items":[{"member_id":"${ME}","name":"Me"},{"member_id":"${GU}","name":"Kim"},{"member_id":"${LIN}","name":"Nora Vale"}],"users":[]}}';;
*messages-send*|*messages-reply*) echo sent >> "${said}"; echo '{"ok":true,"data":{"message_id":"om_new1"}}';;
*messages-mget*) echo '{"ok":true,"data":{"messages":[{"message_id":"om_old00001","chat_id":"${CHAT}","sender":{"id":"${LIN}"},"create_time":"2026-12-20 10:00"}]}}';;
*) echo '{"ok":true,"data":{"messages":[],"items":[]}}';;
esac
`);
    chmodSync(bin, 0o755);
    const e = { ...process.env, SHIKIGAMI_HOME: home, OCS_HOME: join(dir, "ocs"), OCS_LARK_CLI: bin, SHIKIGAMI_LARK_CLI: bin } as NodeJS.ProcessEnv, errors: string[] = [], error = console.error;
    joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: null, keep: true }, e);
    const send = async (text: string, flags: [string, string | true][] = []) => {
      errors.length = 0; console.error = (x: string) => { errors.push(x); }; process.exitCode = 0;
      try { await partyCommand(["send", CHAT, text], { positional: [], flags: new Map(flags) }, "en", e, { resolveOwner: () => OWNER, selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null }); } finally { console.error = error; }
      const code = process.exitCode; process.exitCode = 0;
      return code;
    };
    expect(await send("@Nora Vale the log is ready")).toBe(4);
    expect(errors.join()).toContain("on leave until Jan 5");
    expect(await send("The log is ready", [["reply-to", "om_old00001"]])).toBe(4);
    expect(existsSync(said)).toBe(false);
    expect(await send("The log is ready")).toBe(0);
    expect(await send("@Nora Vale the log has moved", [["anyway", true]])).toBe(0);
  } finally { names[LIN] = "林知夏"; }
});

test("sessions and drafts know of it, and are told once", () => {
  rest();
  const first = whoLines(env(), [LIN], [], "zh", NOW);
  expect(first.lines[0]).toBe("林知夏 · 休假到 1月5日");
  expect(whoLines(env(), [LIN], first.tells, "zh", NOW).lines).toEqual([]);
  expect(concerned(env(), "这个林知夏清楚", "zh", NOW)).toEqual(["林知夏: 休假到 1月5日"]);
  expect(background(desk, new Set([GU]), NOW, "林知夏在吗")).toContain("on leave");
  expect(background(desk, new Set([GU]), NOW + 30 * DAY, "林知夏在吗")).not.toContain("on leave");
});

test("a woken session hears of those the message names in any app, once, and nothing while everybody is there", async () => {
  const say = (app: "lark" | "slack", text: string, told: string[] = [], writers: string[] = []) => awayLines(env(), app, text, writers, told, "zh", NOW);
  expect(say("lark", "这个问下林知夏？")).toEqual({ lines: [], tells: [] });
  rest();
  const first = say("lark", "这个问下林知夏？");
  expect(first.lines).toEqual(["林知夏 · 休假到 1月5日"]);
  expect([say("lark", "这个问下林知夏？", first.tells).lines, say("lark", "接口好了吗").lines, say("lark", "我是林知夏", [], [LIN]).lines]).toEqual([[], [], []]);
  setLeave(desk, "slack:U0ZHOU0001", "周岚", { from: "2026-12-28", to: "2027-01-05" }, "看病", NOW);
  const slack = (await spokenOf("slack", env()))!("周岚在吗", [], "zh", "");
  expect(slack.lines).toEqual(["周岚 · 休假到 1月5日"]); // never the reason
});

test("the tab shows it, changes its last day and ends it", async () => {
  rest();
  const show = (panel?: Panel) => screen(desk.status(), "zh", { icon: () => "🟢", pane: () => undefined, names: new Map(), panel, paused: null, target: () => undefined }).text;
  expect(show()).toContain("林知夏  12月29日 – 1月5日");
  let panel = await perform(desk, { do: "away", what: "days", who: LIN, name: "林知夏" }, undefined, NOW);
  expect(panel).toMatchObject({ kind: "away", options: ["2027-01-03", "2027-01-04", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-12"] });
  expect(show(panel)).toContain("「林知夏」休假到哪天");
  panel = await perform(desk, { do: "away", what: "until", who: LIN, name: "林知夏", to: "2027-01-12" }, panel, NOW);
  expect(leaves(desk.db, NOW)).toMatchObject([{ from: "2026-12-29", to: "2027-01-12" }]);
  await perform(desk, { do: "away", what: "off", who: LIN, name: "林知夏" }, panel, NOW);
  expect(desk.status().away).toEqual([]);
  expect(show()).toContain("跟会话说「某某休假到 1 月 5 日」");
});
