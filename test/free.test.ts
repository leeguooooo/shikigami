// Is somebody there, until when, and what may be said to whom. All names, ids and calendars are invented.
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { join } from "node:path";
import { LOCALES } from "../src/i18n.ts";
import { SlackApi } from "../src/platforms/oncall-slack.ts";
import { DingtalkApi } from "../src/platforms/oncall-dingtalk.ts";
import { setLeave } from "../src/platforms/lark/away.ts";
import { forget, free, hereNow, lookUp, onShelf, saysLeave, shelve, wanted, sayState, stateOf, today, Unseen, type State } from "../src/platforms/lark/free.ts";
import { setTrait } from "../src/platforms/lark/card.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { link } from "../src/platforms/lark/people.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", LIN = "ou_lin", KARL = "ou_karl", HOUR = 3_600_000;
/** 2026-12-30 is a Wednesday. */
const t = (day: number, h = 0, m = 0) => new Date(2026, 11, day, h, m).getTime();
const NOON = t(30, 12);
type Range = [from: number, to: number, status?: string];
let desk: Desk, busy: Record<string, Range[]>, days: { summary: string; from: string; to: string }[], role: string, calls: string[][], fail: string | undefined, me: string, external: boolean;
beforeEach(() => {
  external = false;
  busy = {}; days = []; role = "free_busy_reader"; calls = []; fail = undefined; me = ME;
  const api = new OncallApi(), folk: Record<string, string> = { Lin: LIN, Karl: KARL };
  api.identity = () => me;
  api.resolve = async (scope, name) => { if (!folk[name]) throw Error("Need one exact contact"); return { scope, name, chat: "oc_" + name, peer: folk[name]!, since: 0 }; };
  api.get = async (...a: string[]) => {
    calls.push(a);
    if (fail) throw Error(a[1] + " failed " + fail);
    const data = a.includes("--data") ? JSON.parse(a[a.indexOf("--data") + 1]!) : {};
    if (a[2] === "get" && a[1] === "chats") return { external };
    if (a[1] === "freebusys") return { freebusy_list: (busy[data.user_id] ?? []).map(([x, y, s]) => ({ start_time: new Date(x).toISOString(), end_time: new Date(y).toISOString(), rsvp_status: s ?? "accept" })) };
    if (a[0] === "api") return { calendars: [{ calendar: { calendar_id: "cal", role }, user_id: LIN }] };
    if (a[2] === "instance_view") return { items: days.map((d) => ({ summary: d.summary, status: "confirmed", start_time: { date: d.from }, end_time: { date: d.to } })) };
    throw Error("unexpected " + a.join(" "));
  };
  desk = new Desk(api, join(tempDir("free-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "en");
});
afterEach(() => desk.db.close());
const at = (when: number, who = LIN) => stateOf(desk, who, "Lin", when);

test("meetings right after each other are one stretch, and what they declined does not count", async () => {
  busy[LIN] = [[t(30, 14), t(30, 15)], [t(30, 15), t(30, 15, 30)], [t(30, 16), t(30, 17)], [t(30, 11), t(30, 13), "decline"]];
  expect(await at(NOON)).toEqual({ is: "clear", next: t(30, 14) });
  expect(await at(t(30, 14, 10))).toEqual({ is: "busy", from: t(30, 14), until: t(30, 15, 30) });
  expect(await at(t(30, 15, 40))).toEqual({ is: "clear", next: t(30, 16) });
  expect(await at(t(31, 10))).toEqual({ is: "clear" });
});

test("an empty calendar is not said to mean time, and what cannot be seen says why", async () => {
  const s = await at(NOON);
  expect(s).toEqual({ is: "blank" });
  for (const l of LOCALES) { expect(sayState(s, "user", l)).not.toBe(""); expect([sayState(s, "colleague", l), sayState(s, "outside", l)]).toEqual(["", ""]); }
  for (const [code, why] of [["195100", "left"], ["191002", "hidden"], ["missing_scope", "scope"], ["99", "failed"]] as const) {
    desk.db.run("delete from local where k glob 'free:*'");
    fail = code;
    expect(await at(NOON)).toEqual({ is: "unseen", why });
  }
  desk.db.run("delete from local where k glob 'free:*'");
  me = "ou_other"; calls = [];
  expect(await at(NOON)).toEqual({ is: "unseen", why: "signin" });
  expect(calls).toEqual([]);
});

test("read once in ten minutes, kept without titles, and gone after that", async () => {
  busy[LIN] = [[t(30, 0), t(31, 0)]]; days = [{ summary: "Merger talks", from: "2026-12-30", to: "2026-12-31" }]; role = "reader";
  expect(await at(NOON)).toMatchObject({ is: "busy", whole: true });
  const n = calls.length;
  await at(NOON + 9 * 60_000);
  expect(calls).toHaveLength(n);
  expect(JSON.stringify(desk.get("free:" + LIN))).not.toContain("Merger");
  await at(NOON + 11 * 60_000);
  expect(calls.length).toBeGreaterThan(n);
  forget(desk, NOON + 30 * 60_000);
  expect(desk.get("free:" + LIN) ?? null).toBeNull();
});

test("a whole day is leave only when they show a title that says so; the times alone tell nothing", async () => {
  busy[LIN] = [[t(30), t(32)]]; days = [{ summary: "OOO", from: "2026-12-30", to: "2027-01-01" }];
  expect(await at(NOON)).toMatchObject({ is: "busy", whole: true });
  desk.db.run("delete from local where k glob 'free:*'");
  role = "reader";
  expect(await at(NOON)).toEqual({ is: "leave", from: "2026-12-30", to: "2026-12-31", by: "calendar" });
  for (const x of ["请假", "年假（全天）", "Lin OOO", "Annual leave", "On vacation", "有休", "Vacaciones"]) expect([x, saysLeave(x, "Lin")]).toEqual([x, true]);
  for (const x of ["Karl on leave", "讨论年假方案", "Plan vacation rota", "小周请假", "Offsite", ""]) expect([x, saysLeave(x, "Lin")]).toEqual([x, false]);
});

test("a noted leave and the calendar make one: theirs counts where they differ, and it says where it is from", async () => {
  setLeave(desk, LIN, "Lin", { from: "2026-12-30", to: "2027-01-05" }, "", NOON);
  expect(await at(NOON)).toEqual({ is: "leave", from: "2026-12-30", to: "2027-01-05", by: "noted" });
  desk.db.run("delete from local where k glob 'free:*'");
  busy[LIN] = [[t(30), t(32)]]; role = "reader"; days = [{ summary: "Leave", from: "2026-12-30", to: "2027-01-01" }];
  const s = await at(NOON);
  expect(s).toEqual({ is: "leave", from: "2026-12-30", to: "2026-12-31", by: "calendar", was: { from: "2026-12-30", to: "2027-01-05" } });
  expect(sayState(s, "user", "en")).toContain("their calendar counts");
  expect(await at(t(33, 12))).toEqual({ is: "clear" }); // back earlier than noted
});

test("colleagues hear whether and until when, others only that they are not here", () => {
  const s: State = { is: "busy", from: t(30, 14), until: t(30, 15, 30) }, off: State = { is: "leave", from: "2026-12-30", to: "2027-01-05", by: "calendar" };
  expect(sayState(s, "user", "zh")).toBe("日历上 14:00–15:30 在忙");
  expect(sayState(s, "colleague", "zh")).toBe("现在在忙，15:30 之后再找");
  for (const l of LOCALES) {
    expect(sayState(s, "outside", l)).not.toMatch(/\d/);
    expect(sayState(off, "outside", l)).toBe(sayState(s, "outside", l)); // not that it is leave
    expect(sayState(off, "colleague", l)).toMatch(/5/);
  }
});

test("the command: several people, when they have time together, and who could not be counted", async () => {
  busy[LIN] = [[t(30, 14), t(30, 15)], [t(30, 17), t(30, 18)]];
  const out: string[] = [], log = spyOn(console, "log").mockImplementation((x: string) => { out.push(x); });
  try {
    await free(desk, ["Lin", "Karl", "--at", "14:30"], NOON);
    const got = JSON.parse(out[0]!);
    expect(got.people).toMatchObject([{ name: "Lin", state: "busy", until: "2026-12-30 15:00" }, { name: "Karl", state: "blank", forColleagues: "" }]);
    expect(got.notCounted).toEqual(["Karl"]);
    expect(got.together.slice(0, 2)).toEqual([{ from: "2026-12-30 15:00", to: "2026-12-30 17:00" }, { from: "2026-12-31 09:00", to: "2026-12-31 18:00" }]);
    expect(out.join()).not.toContain("ou_");
    out.length = 0;
    await free(desk, ["Karl", "me"], NOON);
    expect(JSON.parse(out[0]!).together).toEqual([]); // nothing is known: nothing is offered
  } finally { log.mockRestore(); }
  await expect(free(desk, [], NOON)).rejects.toThrow("free");
  await expect(free(desk, ["Lin", "--at", "sometime"], NOON)).rejects.toThrow();
});

test("DingTalk asks by staff id, and an answer of unknown form is no empty calendar", async () => {
  const seen: string[][] = [];
  let answer: unknown = [{ userId: "s1", scheduleItems: [{ start: { dateTime: "2026-12-30T06:00:00Z" }, end: { dateTime: "2026-12-30T07:00:00Z" }, status: "BUSY" }] }];
  const api = new DingtalkApi(async (a) => { seen.push([...a]); return { code: 0, stderr: "", stdout: JSON.stringify(a[0] === "contact" ? { result: [{ openDingTalkId: "$:x", userId: "s1", name: "Lin" }, { openDingTalkId: "$:y", userId: "s2", name: "Lin" }] } : { success: true, result: answer }) }; }, (() => { throw Error("no"); }) as never);
  api.begin("corp:1");
  const day = Date.UTC(2026, 11, 30), ask = () => api.taken("$:x", "Lin", day, day + 24 * HOUR);
  expect(await ask()).toEqual([{ at: day + 6 * HOUR, end: day + 7 * HOUR }]);
  expect(seen[1]!.slice(0, 5)).toEqual(["calendar", "busy", "search", "--users", "s1"]);
  answer = [];
  expect(await ask()).toEqual([]);
  answer = [{ when: "2026-12-30T06:00:00Z" }];
  await expect(ask()).rejects.toMatchObject({ why: "failed" });
  await expect(api.taken("$:z", "Lin", day, day + HOUR)).rejects.toMatchObject({ why: "hidden" });
});

test("an app without a calendar says so, unless the same person is known in Lark", async () => {
  expect(await at(NOON, "wechat:wx1")).toEqual({ is: "unseen", why: "none" });
  link(desk, { app: "lark", key: LIN, name: "Lin" }, { app: "wechat", key: "wechat:wx1", name: "Lin" }, "said");
  busy[LIN] = [[t(30, 11), t(30, 13)]];
  expect(await at(NOON, "wechat:wx1")).toEqual({ is: "busy", from: t(30, 11), until: t(30, 13) });
});

test("the page of the app has the day in pieces, with titles only where they show them, and never on disk", async () => {
  busy[LIN] = [[t(30, 14), t(30, 15)], [t(31, 9), t(31, 10)]];
  expect(await today(desk, LIN, "Lin", "en", NOON)).toEqual({ state: "clear", line: expect.any(String), slots: [{ from: new Date(t(30, 14)).toISOString(), to: new Date(t(30, 15)).toISOString() }] });
  busy[KARL] = [[t(30, 0), t(31, 0)]]; days = [{ summary: "Merger talks", from: "2026-12-30", to: "2026-12-31" }]; role = "reader";
  expect((await today(desk, KARL, "Karl", "en", NOON)).slots).toMatchObject([{ whole: true, title: "Merger talks" }]);
  expect(JSON.stringify(desk.db.query("select * from local").all())).not.toContain("Merger");
});

test("a draft hears of who is asked about: colleagues until when, outsiders only that they are not here", async () => {
  const chat = { chat: "oc_g" }, asks = "Is Lin Example around?", none = new Set<string>();
  setTrait(desk, LIN, "Lin Example", "title", "Tester");
  busy[LIN] = [[t(30, 11), t(30, 13)]];
  expect(hereNow(desk, chat, asks, none, NOON)).toBe(""); // nobody looked yet
  await lookUp(desk, chat, "Lin Example wrote the report", none, NOON);
  expect(calls).toEqual([]); // not asked
  await lookUp(desk, chat, asks, none, NOON);
  expect(hereNow(desk, chat, asks, none, NOON)).toContain("13:00");
  expect(hereNow(desk, chat, asks, new Set([LIN]), NOON)).toBe("");
  external = true;
  await lookUp(desk, { chat: "oc_out" }, asks, none, NOON);
  const out = hereNow(desk, { chat: "oc_out" }, asks, none, NOON);
  expect(out).toContain("Lin Example");
  expect(out).not.toMatch(/13:00|busy|meeting/i);
  // Not known to be inside: as with outsiders.
  expect(hereNow(desk, { chat: "oc_new" }, asks, none, NOON)).toBe(out);
});

test("a status in Slack counts while it lasts; without one nothing is known", async () => {
  const api = new SlackApi(async () => { throw Error("offline"); }, () => null), now = Date.now();
  let profile: object = {};
  (api as unknown as { call: unknown }).call = async () => ({ user: { profile } });
  const read = () => api.taken("U0LIN0001", "Lin", now, now + 24 * HOUR);
  await expect(read()).rejects.toBeInstanceOf(Unseen);
  profile = { status_text: "In a meeting", status_expiration: Math.floor((now + HOUR) / 1000) };
  expect(await read()).toMatchObject([{ status: true }]);
  profile = { status_text: "In a meeting", status_expiration: 0 }; // forgotten since who knows when
  await expect(read()).rejects.toBeInstanceOf(Unseen);
  profile = { status_text: "Lunch is great", status_expiration: Math.floor((now + HOUR) / 1000) };
  await expect(read()).rejects.toBeInstanceOf(Unseen);
  profile = { status_text: "On vacation", status_expiration: 0 };
  expect(await read()).toMatchObject([{ leave: true, whole: true }]);
});

test("a calendar shared on this Mac is somebody's by their mail address or by the user's word, and only those are read", async () => {
  const iso = (n: number) => new Date(n).toISOString(), list = [{ id: "A", title: "Nora@example.com", from: "Google" }, { id: "B", title: "Home", from: "iCloud" }, { id: "C", title: "Holidays", from: "Google" }];
  const nora = { name: "Nora", keys: ["wechat:nora", "mail:nora@example.com"] }, lin = { name: "Lin", keys: [LIN] }, all = [lin, nora];
  link(desk, { app: "wechat", key: nora.keys[0]!, name: "Nora" }, { app: "mail", key: nora.keys[1]!, name: "Nora" }, "said");
  expect(wanted(desk, list, all, NOON)).toEqual({ ask: ["A"], from: iso(t(30)), to: iso(t(61)) });
  const state = (when = NOON, who = nora.keys[0]!) => stateOf(desk, who, "Nora", when, NOON);
  expect(await state()).toEqual({ is: "unseen", why: "mac" }); // the app has not said yet
  onShelf(desk, "A", [{ from: iso(t(30, 11)), to: iso(t(30, 13)), title: "Dentist" }, { from: iso(t(30, 13)), to: iso(t(30, 18)), title: "Maybe", free: true }, { from: iso(t(31)), to: iso(t(32)), whole: true, free: true, title: "Vacation" }, { from: "x", to: "y" }], all, NOON);
  expect(await state()).toEqual({ is: "busy", from: t(30, 11), until: t(30, 13) });
  expect(await state(t(31, 10))).toMatchObject({ is: "leave", by: "calendar", from: "2026-12-31" });
  expect(await state(t(70))).toEqual({ is: "unseen", why: "mac" }); // further than it reads
  expect((await today(desk, nora.keys[0]!, "Nora", "en", NOON)).slots).toEqual([{ from: iso(t(30, 11)), to: iso(t(30, 13)), title: "Dentist" }]);
  expect(JSON.stringify(desk.db.query("select v from local").all())).not.toContain("Dentist");
  // Nobody's is not kept, even when it is sent.
  onShelf(desk, "B", [{ from: iso(NOON), to: iso(t(30, 13)) }], all, NOON);
  expect(desk.get("free:mac:B")).toBeUndefined();
  // The user's word comes first, also when it is that none is theirs.
  expect(shelve(desk, nora.keys, "nowhere")).toBe(false);
  expect([shelve(desk, nora.keys, ""), shelve(desk, lin.keys, "B")]).toEqual([true, true]);
  expect(wanted(desk, list, all, NOON).ask).toEqual(["B"]);
  expect(await state()).toEqual({ is: "unseen", why: "none" });
  // Lark says nothing of Lin, the calendar on this Mac does.
  onShelf(desk, "B", [{ from: iso(t(30, 11)), to: iso(t(30, 14)) }], all, NOON);
  expect(await stateOf(desk, LIN, "Lin", NOON)).toEqual({ is: "busy", from: t(30, 11), until: t(30, 14) });
  // It goes with the ten minutes, and with the calendar.
  expect(await stateOf(desk, LIN, "Lin", NOON + 11 * 60_000)).toEqual({ is: "blank" });
  wanted(desk, [], all, NOON);
  expect(wanted(desk, [], all, NOON).ask).toEqual([]);
  // The user's own never is somebody's.
  expect(wanted(desk, list, [{ name: "Me", keys: [ME, "mail:nora@example.com"] }], NOON).ask).toEqual([]);
});
