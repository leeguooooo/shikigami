// #63 and #69: a standing group has no limit of its own, only agents answering each other stop, and the user hears of it; a quote of the user's message wakes.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { tellStop } from "../../src/platforms/lark/oncall-ask.ts";
import { OncallApi } from "../../src/platforms/lark/oncall-api.ts";
import { Desk } from "../../src/platforms/lark/oncall.ts";
import type { LarkMessage, LarkRun } from "../../src/platforms/lark/chat.ts";
import { mark } from "../../src/platforms/lark/mark.ts";
import { partyCommand, partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { LOOP_LIMIT, PARTY_IDLE_MS, beginSend, endSend, firstStop, joinParty, looping, party, pollParty, resumeParty, type JoinInput } from "../../src/platforms/lark/party/party.ts";
import { readState } from "../../src/wake.ts";
import { join } from "node:path";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();
const slop = process.env.OCS_STOP_SLOP;
beforeAll(() => { process.env.OCS_STOP_SLOP = "/nonexistent"; });
afterAll(() => { if (slop === undefined) delete process.env.OCS_STOP_SLOP; else process.env.OCS_STOP_SLOP = slop; });

const ME = "ou_me", KARL = "ou_karl", CHAT = "oc_0123456789abcdef0123456789abcdef", T0 = 1_800_000_000_000;
const local = (t: number) => { const d = new Date(t), two = (n: number) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };
function group(over: Partial<JoinInput> = {}) {
  const env = { OCS_HOME: tempDir("loop-") }, chat: LarkMessage[] = [], old = new Map<string, LarkMessage>(), woken: string[] = [], ended: string[] = [];
  let clock = T0, broken = false, lookups = 0;
  const run: LarkRun = async (args) => {
    const ok = (messages: LarkMessage[]) => ({ code: 0, stdout: JSON.stringify({ ok: true, data: { messages } }), stderr: "" });
    if (args[1] === "+chat-messages-list") return ok(chat);
    lookups++;
    return broken ? { code: 1, stdout: JSON.stringify({ ok: false, error: { type: "network", message: "down" } }), stderr: "" } : ok(args[5]!.split(",").flatMap((id): LarkMessage[] => { const m = old.get(id); return m ? [m] : []; }));
  };
  joinParty({ chat: CHAT, owner: "claude-aaaa0001", cursor: 0, tenant: null, keep: true, title: "联调群", ...over }, env, T0);
  const say = (from: string, content: string, more: object = {}) => {
    const n = chat.length + 1, id = "om_n" + String(n).padStart(6, "0");
    chat.push({ message_id: id, chat_id: CHAT, msg_type: "text", content, message_position: String(n), create_time: local(clock), sender: { id: from, name: from.slice(3), sender_type: "user" }, ...more } as unknown as LarkMessage);
    return id;
  };
  const deps = { env, run, now: () => clock, log: () => {}, text: partyNoteText("en"), selfUser: ME, deliver: async (_o: string, note: string) => { woken.push(note); return 0; }, ended: async (_c: string, title: string) => { ended.push(title); } };
  /** Our agent sends; it shows up in the group. */
  const send = () => { const b = beginSend(CHAT, env, clock); if (b.ok) endSend(CHAT, { id: say(ME, "ok") }, env, clock); return b; };
  return { env, chat, old, woken, ended, say, send, deps, poll: () => pollParty(deps), tick: (ms: number) => { clock += ms; }, down: (on: boolean) => { broken = on; }, lookups: () => lookups };
}

test("#69: with --mention-only a quote of the user's message wakes, also one from before joining; a quote of somebody else's does not", async () => {
  const g = group({ mentionOnly: true });
  g.old.set("om_before01", { message_id: "om_before01", chat_id: CHAT, sender: { id: ME, sender_type: "user" } } as unknown as LarkMessage);
  g.old.set("om_theirs01", { message_id: "om_theirs01", chat_id: CHAT, sender: { id: "ou_lin", sender_type: "user" } } as unknown as LarkMessage);
  g.say(KARL, "这个能改吗", { reply_to: "om_theirs01" });
  g.say(KARL, "随便聊聊");
  await g.poll();
  expect(g.woken).toHaveLength(0);
  g.say(KARL, "这个能改吗", { reply_to: "om_before01" });
  await g.poll();
  expect(g.woken).toHaveLength(1);
  const n = g.lookups();
  await g.poll();
  expect(g.lookups()).toBe(n);
});

test("#69: a quote that cannot be looked up is tried again, and does not hold up the group for good", async () => {
  const g = group({ mentionOnly: true });
  g.old.set("om_before01", { message_id: "om_before01", chat_id: CHAT, sender: { id: ME, sender_type: "user" } } as unknown as LarkMessage);
  g.down(true);
  g.say(KARL, "这个能改吗", { reply_to: "om_before01" });
  await g.poll();
  expect(g.woken).toHaveLength(0);
  g.down(false);
  await g.poll();
  expect(g.woken).toHaveLength(1);
  g.down(true);
  g.say(KARL, "第二个", { reply_to: "om_unknown1" });
  g.say(KARL, "@me 在吗", { mentions: [{ id: ME, name: "me" }] });
  await g.poll();
  expect(g.woken).toHaveLength(1);
  g.tick(5 * 60_000);
  await g.poll();
  expect(g.woken).toHaveLength(2);
});

test("#63: no limit while people talk; agents answering each other stop after LOOP_LIMIT turns and go on once a person writes", async () => {
  const g = group({ all: true, bots: "all" });
  for (let i = 0; i < 30; i++) { g.say(KARL, "还有个问题"); await g.poll(); expect(g.send().ok).toBeTrue(); await g.poll(); }
  for (let i = 0; i < 30; i++) expect(g.send().ok).toBeTrue(); // reports nobody answers are no loop either
  for (let i = 0; i < LOOP_LIMIT; i++) { expect(g.send().ok).toBeTrue(); g.say(KARL, mark("收到")); await g.poll(); }
  expect(g.send()).toEqual({ ok: false, count: LOOP_LIMIT, hourly: true, resumes: null, loop: true });
  expect(looping(party(readState(g.env)), CHAT)).toBeTrue();
  expect([firstStop(CHAT, g.env), firstStop(CHAT, g.env)]).toEqual([true, false]); // told once
  g.say(KARL, "我来说一句");
  await g.poll();
  expect(g.send().ok).toBeTrue();
  expect(firstStop(CHAT, g.env)).toBeTrue();
  // The user's own word and resume clear it as well.
  for (let i = 0; i < LOOP_LIMIT; i++) { g.send(); g.say("cli_bot", "again", { sender: { id: "cli_bot", sender_type: "app" }, mentions: [{ id: ME }] }); await g.poll(); }
  expect(g.send().ok).toBeFalse();
  g.say(ME, "停一下");
  g.tick(10 * 60_000);
  await g.poll();
  expect(g.send().ok).toBeTrue();
});

test("#63: alerts from a bot are news, not a conversation", async () => {
  const g = group({ all: true, bots: "all" });
  for (let i = 0; i < 3 * LOOP_LIMIT; i++) { g.say("cli_alert", "disk 9" + (i % 10) + "%", { sender: { id: "cli_alert", sender_type: "app" } }); await g.poll(); expect(g.send().ok).toBeTrue(); }
  resumeParty(CHAT, g.env);
  expect(party(readState(g.env)).turns?.[CHAT]).toBeUndefined();
});

test("#63: the user is told in Lark when it stops, also when a membership ran out", async () => {
  const g = group({ keep: false });
  g.tick(PARTY_IDLE_MS + 1);
  await g.poll();
  expect(g.ended).toEqual(["联调群"]);
  const api = new OncallApi(ME), out: string[][] = [];
  api.identity = () => ME;
  api.get = async (...a) => { out.push(a); return { message_id: "om_told1" } as never; };
  const desk = new Desk(api, join(tempDir("loop-desk-"), "oncall"));
  desk.exec = async () => "";
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  for (const why of ["loop", "limit", "row", "idle"] as const) await tellStop(desk, "联调群", why);
  expect(out).toHaveLength(4);
  expect(out.every((a) => a[a.indexOf("--user-id") + 1] === ME && a[a.indexOf("--text") + 1]!.includes("「联调群」"))).toBeTrue();
  desk.db.close();
});

test("party limit off lifts a limit", async () => {
  const g = group(), core = { resolveOwner: () => "claude-aaaa0001", selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null };
  const limit = (n: string) => partyCommand(["limit", CHAT, n], { positional: [], flags: new Map() }, "en", g.env, core);
  await limit("2");
  expect([g.send().ok, g.send().ok, g.send().ok]).toEqual([true, true, false]);
  await limit("off");
  expect(g.send().ok).toBeTrue();
});
