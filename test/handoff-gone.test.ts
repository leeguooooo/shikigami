// #113: the session that a direct chat was handed to is closed. The chat must not stay silent, and a restart must not lose it.
import { afterEach, expect, setSystemTime, test } from "bun:test";
import { join } from "node:path";
import { handed, lookAtHolders, moveHolder, passOn } from "../src/platforms/lark/absent-holder.ts";
import type { LarkMessage, LarkRun } from "../src/platforms/lark/chat.ts";
import { larkWake } from "../src/platforms/lark/cli.ts";
import { handoffMessages, moveChat, refused } from "../src/platforms/lark/handoff.ts";
import { larkMessages } from "../src/platforms/lark/i18n.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { routes } from "../src/platforms/lark/oncall-view.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { handParty } from "../src/platforms/lark/party/party.ts";
import { publish } from "../src/platforms/lark/routing.ts";
import { holder, pollOnce, readState, registerWatch, type Delivered, type PollDeps } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();
const home = process.env.OCS_HOME;
afterEach(() => { setSystemTime(); if (home === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = home; });

const ME = "ou_me000001", KIM = "ou_kim00001", CHAT = "oc_direct001", GIVER = "claude-aaaa0001", TAKER = "claude-bbbb0002", T = handoffMessages("en"), S = 1000;
const local = (t: number) => { const d = new Date(t), two = (n: number) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };

function setup() {
  let clock = new Date(2026, 11, 25, 12).getTime(), n = 1;
  setSystemTime(clock);
  const env = { ...process.env, OCS_HOME: tempDir("gone-") }, chat: LarkMessage[] = [], woken: { owner: string; text: string }[] = [], codes: Delivered[] = [];
  process.env.OCS_HOME = env.OCS_HOME;
  const say = (content: string, by = KIM) => { const id = "om_said" + ++n; chat.push({ message_id: id, chat_id: CHAT, content, message_position: String(n), msg_type: "text", create_time: local(clock), sender: { id: by, name: by === KIM ? "Kim" : "Me", sender_type: "user" } } as LarkMessage); return id; };
  say("hello");
  const run: LarkRun = async (args) => ({ code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data: args[1] === "chats" ? { chat_mode: "p2p" } : args[1] === "+chat-messages-list" ? { messages: args.includes("desc") ? [...chat].reverse() : chat, has_more: false } : { messages: [] } }) });
  const deliver = async (owner: string, text: string): Promise<Delivered> => { woken.push({ owner, text }); return codes.shift() ?? 0; };
  const poll: PollDeps = { env, run, now: Date.now, log: () => {}, text: larkMessages("en"), selfIds: { user: ME }, deliver };
  const roster = (...ids: string[]) => new Map(ids.map((x) => [x, x]));
  /** One round of the poller, 20 seconds later: the chat, then the sessions. */
  const round = async (live: Map<string, string> | null, ms = 20 * S) => {
    clock += ms; setSystemTime(clock);
    await pollOnce(poll);
    lookAtHolders(env, live, clock, () => {});
    await passOn(env, ME, live, clock, deliver, T, () => {});
  };
  moveChat(env, { chat: CHAT, peer: KIM, name: "Kim", latest: { id: "om_said2", position: 2, thread: null } }, TAKER, handParty, GIVER);
  return { env, chat, woken, codes, say, round, roster, run, sole: () => handed(readState(env))[0]!.sole, owners: () => woken.map((w) => w.owner) };
}

test("closed, no on-call: two looks, then the one that handed it over is told once what nobody answered; others may write", async () => {
  const s = setup(), both = s.roster(GIVER, TAKER), left = s.roster(GIVER);
  await s.round(both);
  const last = s.say("are you there?");
  await s.round(both); // woken, and closed before it could answer
  expect(s.owners()).toEqual([TAKER]);
  await s.round(left);
  const held = s.say("one more thing");
  expect(holder(readState(s.env), CHAT)!.owner).toBe(TAKER); // one miss is not enough
  await s.round(left);
  expect(holder(readState(s.env), CHAT)).toBeUndefined();
  await s.round(left);
  expect(s.owners()).toEqual([TAKER, GIVER, GIVER]);
  const told = s.woken.slice(1).map((w) => w.text).join("\n");
  for (const id of [last, held]) expect(told.split(id)).toHaveLength(2); // each of them once
  expect(told).toContain("shikigami lark handoff " + CHAT + " --to " + GIVER);
  await s.round(left);
  expect(s.woken).toHaveLength(3);
  expect(refused(readState(s.env), CHAT, [GIVER], T, last)).toBeUndefined();
  // It answers: the chat is its, also what the other one waited for.
  registerWatch({ id: "om_answer01", chat: CHAT, as: "user", owner: GIVER, ttlMs: 3_600_000, chatWide: false, position: 9 }, s.env, Date.now());
  expect(handed(readState(s.env))).toEqual([]);
  expect(new Set(readState(s.env).watches.map((w) => w.owner))).toEqual(new Set([GIVER]));
});

test("closed while neither session runs: `lark status` says so, and whoever comes back first is told", async () => {
  const s = setup(), nobody = s.roster("claude-cccc0003");
  await s.round(nobody); await s.round(nobody);
  const id = s.say("anybody?");
  await s.round(nobody);
  expect(s.woken).toEqual([]);
  for (const lang of ["en", "zh"] as const) {
    const lines = larkWake(lang).status!(s.env).lines.join("\n");
    for (const part of [TAKER, "Kim", lang === "en" ? "NOBODY HAS SEEN 1" : "有 1 条消息没人看到"]) expect(lines).toContain(part);
  }
  s.codes.push(1); // the notice did not get through: again next time
  await s.round(s.roster(GIVER)); await s.round(s.roster(GIVER));
  expect(s.owners()).toEqual([GIVER, GIVER]);
  expect(s.woken[1]!.text).toContain(id);
});

test("a roster that cannot be read says nothing", async () => {
  const s = setup(), both = s.roster(GIVER, TAKER), left = s.roster(GIVER);
  await s.round(both);
  for (let i = 0; i < 5; i++) await s.round(null);
  await s.round(left); await s.round(null); await s.round(left);
  expect(holder(readState(s.env), CHAT)!.owner).toBe(TAKER);
  s.say("still there?");
  await s.round(null); // held back after a miss, and not lost
  await s.round(both);
  expect(s.owners()).toEqual([TAKER]);
  // Nor does it bring anybody back.
  await s.round(left); await s.round(left); await s.round(null);
  expect(holder(readState(s.env), CHAT)).toBeUndefined();
});

test("restarted: a short absence changes nothing, after a longer one the chat is its again and it hears what came", async () => {
  const s = setup(), both = s.roster(GIVER, TAKER), left = s.roster(GIVER);
  await s.round(both);
  await s.round(left);
  const during = s.say("quick question?");
  await s.round(both); // the look before it missed: held back for one round
  await s.round(both);
  expect(s.owners()).toEqual([TAKER]);
  expect(s.woken[0]!.text).toContain(during);
  await s.round(both, 200 * S);
  await s.round(left); await s.round(left);
  const missed = s.say("and now?");
  await s.round(left);
  expect(s.owners()).toEqual([TAKER, GIVER]);
  await s.round(both);
  expect(holder(readState(s.env), CHAT)!.owner).toBe(TAKER);
  expect(refused(readState(s.env), CHAT, [GIVER], T)).toContain(TAKER);
  expect(s.owners()).toEqual([TAKER, GIVER, TAKER]);
  expect(s.woken[2]!.text).toContain(missed);
  await s.round(both);
  s.say("thanks");
  await s.round(both);
  expect(s.owners()).toEqual([TAKER, GIVER, TAKER, TAKER]);
});

test("/clear in the same tab: the new conversation has the chat and what came meanwhile", async () => {
  const s = setup(), next = "claude-dddd0004", live = s.roster(GIVER, next);
  s.codes.push(0);
  await s.round(s.roster("claude-cccc0003")); await s.round(s.roster("claude-cccc0003"));
  const id = s.say("hm?");
  await s.round(s.roster("claude-cccc0003"));
  expect(moveHolder(s.env, CHAT, TAKER, next)).toBe(true);
  await s.round(live);
  expect(holder(readState(s.env), CHAT)!.owner).toBe(next);
  expect(s.owners()).toEqual([next]);
  expect(s.woken[0]!.text).toContain(id);
});

test("closed with on-call on: on-call goes on after the session's last message, sees what came, and nobody else is told", async () => {
  const s = setup(), both = s.roster(GIVER, TAKER), left = s.roster(GIVER), start = Date.now();
  const plan = { owner: ME, epoch: "one", allSince: start - 60 * S, targets: {}, excluded: [] as string[] };
  const api = new OncallApi(ME);
  api.run = s.run as typeof api.run;
  api.identity = () => ME;
  api.discover = async () => []; // its search is past these messages already
  const desk = new Desk(api, join(s.env.OCS_HOME, "oncall")), asked: string[] = [];
  desk.exec = async () => null;
  desk.set("plan", plan);
  desk.api.membership = async () => {};
  desk.agent = ((...args: string[]) => { asked.push(args.join(" ")); return args[0] === "spawn" ? { id: args[args.indexOf("--run-id") + 1] } : { state: "running" }; }) as unknown as typeof desk.agent;
  const target = { chat: CHAT, scope: "person" as const, name: "Kim", peer: KIM, since: start };
  await s.round(both);
  s.say("does it work?");
  await s.round(both);
  s.say("yes, since noon", ME); // the session's own answer
  await s.round(both, 200 * S);
  expect(desk.available(plan, target)).toBe(false);
  const lost = s.say("and on the phone?");
  await s.round(both);
  publish(s.env, plan);
  await s.round(left); await s.round(left);
  expect(routes(readState(s.env))).toEqual([]);
  expect(desk.available(plan, target)).toBe(true);
  await desk.tick();
  const room = desk.get<{ cursor?: string; status: string; pending?: string }>("room:" + CHAT)!;
  expect(room.cursor).toBe(s.chat.at(-2)!.message_id); // not "handoff": the answer was not the user's
  expect(room).toMatchObject({ status: "drafting", pending: lost });
  expect(asked[0]).toContain("and on the phone?");
  expect(s.sole().taken).toBeDefined();
  expect(s.chat.at(-1)!.message_id).toBe(lost);
  await s.round(left, 60 * S);
  publish(s.env, plan);
  await s.round(left, 80 * S);
  expect(s.owners()).toEqual([TAKER, TAKER]); // the giver heard nothing
  expect(larkWake("en").status!(s.env).lines.join("\n")).toContain("on-call answers there");
  // Back again: on-call steps aside.
  await s.round(both);
  expect(desk.available(plan, target)).toBe(false);
});
