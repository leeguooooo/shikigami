// #13: a group goes on in a fresh session. No message is lost, and the old session answers nothing any more.
import { expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fresh, freshMessages, type FreshDeps } from "../src/platforms/lark/fresh.ts";
import { partyCommand, type PartyCore } from "../src/platforms/lark/party/cli.ts";
import { beginSend, joinParty, movedOn, moveGroup, party, pollParty, transferParty, type PartyNoteText, type PartyPollDeps } from "../src/platforms/lark/party/party.ts";
import type { LarkMessage, LarkRun } from "../src/platforms/lark/chat.ts";
import { readState, updateState, type Delivered } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const CHAT = "oc_0123456789abcdef0123456789abcdef", ME = "ou_me000001", KIM = "ou_kim00001", OLD = "claude-aaaa0001", T = freshMessages("en");
const text = { mentioned: () => "M", replied: () => "R", readFirst: "", answer: "", silent: "", only: "", quoted: "Q" } as PartyNoteText;

function setup(over: Partial<FreshDeps> = {}, codes: Delivered[] = []) {
  const env = { ...process.env, OCS_HOME: tempDir("fresh-") }, group: LarkMessage[] = [], woken: { owner: string; text: string }[] = [], said: string[] = [], told: string[] = [], rex: string[][] = [];
  joinParty({ chat: CHAT, owner: OLD, cursor: 0, tenant: null, title: "Shop help", keep: true, mentionOnly: true }, env);
  updateState(env, (s) => { party(s).members[0]!.limit = 7; });
  const ask = (n: number) => group.push({ message_id: "om_ask" + n, chat_id: CHAT, content: "question " + n, message_position: String(n), msg_type: "text", create_time: String(Date.now()), sender: { id: KIM, name: "Kim" }, mentions: [{ id: ME }] } as unknown as LarkMessage);
  const run: LarkRun = async (args) => ({ code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data: args[1] === "+chat-messages-list" ? { messages: group } : { items: [], messages: [] } }) });
  const world = { up: true, during: undefined as undefined | (() => void) }, deliver = async (owner: string, t: string): Promise<Delivered> => { world.during?.(); woken.push({ owner, text: t }); return codes.length > 0 ? codes.shift()! : 0; };
  const poll: PartyPollDeps = { env, run, deliver, now: Date.now, log: () => {}, text, selfUser: ME };
  const started = () => rex.find((c) => c[1] === "run"), address = () => { const c = started()!; return "claude-" + c[c.indexOf("--session-id") + 1]!.slice(0, 8); };
  const deps: FreshDeps = {
    env, lang: "en", me: [OLD, "old-name"], owner: OLD, title: async () => "Shop help", tab: "Shop desk",
    live: async () => new Map([[OLD, 41], ...(started() && world.up ? [[address(), 42] as const] : [])]),
    start: async (pid) => ({ id: "x", pid, cwd: "/desk", args: ["--strict-mcp-config", "--permission-mode", "auto", "--add-dir", "/a", "/b"] }), blockOf: () => "block:1",
    exec: async (...c) => { rex.push(c); return c[1] === "block" ? '{"session_id":"session:1"}' : c[1] === "session" ? '{"sessions":[{"session_id":"session:1"}]}' : c[1] === "run" ? '{"window_id":"window:2","block_ids":["block:2"]}' : ""; },
    move: (a, b) => moveGroup(CHAT, a, b, env), held: { list: () => [], drop: () => {} }, deliver, tell: async (t) => { told.push(t); }, say: (l) => { said.push(l); }, sleep: async () => {}, ...over,
  };
  return { env, ask, woken, said, told, rex, world, poll, deps, address, started, round: () => pollParty(poll), p: () => party(readState(env)) };
}

test("the new session has the same options and gets every later message once; settings, questions and read position stay", async () => {
  const s = setup();
  s.ask(1);
  await s.round();
  updateState(s.env, (st) => { party(st).asks.push({ chat: CHAT, id: "om_plan1", owner: OLD, at: Date.now(), text: "plan" }); });
  s.ask(2); // came while the session was at work, nobody has seen it
  s.woken.length = 0;
  const to = await fresh(CHAT, "Kim waits for the refund log.", s.deps);
  const run = s.started()!;
  expect(run.slice(run.indexOf("--") + 1, -2)).toEqual(["claude", "--strict-mcp-config", "--permission-mode", "auto", "--add-dir", "/a", "/b", "--session-id"]);
  expect(run).toContain("/desk");
  expect(s.rex.at(-1)).toContain("Shop desk");
  expect(s.woken.map((w) => w.owner)).toEqual([to]);
  expect(s.woken[0]!.text).toContain("Kim waits for the refund log.");
  expect(s.woken[0]!.text).toContain("om_ask1"); // woke the old one, no answer on record
  expect(s.p().members).toMatchObject([{ owner: to, keep: true, mentionOnly: true, limit: 7, former: [OLD] }]);
  expect(s.p().asks[0]!.owner).toBe(to);
  expect(s.p().unanswered?.[CHAT]?.owner).toBe(to);
  s.woken.length = 0;
  s.ask(3);
  await s.round();
  await s.round();
  expect(s.woken.map((w) => w.owner)).toEqual([to]);
  for (const id of ["om_ask2", "om_ask3"]) expect(s.p().cursors[CHAT]).toBe(3), expect(readState(s.env).handled).toContain("p:" + id + "@" + CHAT);
  expect(s.told).toEqual([]);
});

test("the old session may not write any more, until the group is given back to it", async () => {
  const s = setup();
  const to = await fresh(CHAT, undefined, s.deps), state = () => readState(s.env);
  expect(movedOn(state(), CHAT, [OLD, "old-name"])).toBe(to);
  expect(movedOn(state(), CHAT, [to])).toBeUndefined();
  expect(movedOn(state(), CHAT, ["claude-cccc0003"])).toBeUndefined(); // never had it: as before
  expect(transferParty(CHAT, to, OLD, s.env)).toBe(true);
  expect(movedOn(state(), CHAT, [OLD])).toBeUndefined();
  expect(movedOn(state(), CHAT, [to])).toBe(OLD);
});

test("an answered message is not named as open, and drafts that wait for a yes go along as void", async () => {
  let dropped = 0;
  const s = setup({ held: { list: () => ["To Kim:\n\nOld draft"], drop: () => { dropped++; } } });
  s.ask(1); s.ask(2);
  await s.round();
  updateState(s.env, (st) => { st.handled.push("answered:om_ask1"); });
  s.woken.length = 0;
  await fresh(CHAT, undefined, s.deps);
  expect(s.woken[0]!.text).not.toContain("om_ask1");
  expect(s.woken[0]!.text).toContain("om_ask2");
  expect(s.woken[0]!.text).toContain("> Old draft");
  expect(s.woken[0]!.text).toContain(T.held);
  expect(dropped).toBe(1);
});

test("trust does not go along, and the user is told once", async () => {
  const s = setup();
  updateState(s.env, (st) => { party(st).members[0]!.trusted = 5; });
  await fresh(CHAT, undefined, s.deps);
  expect(s.p().members[0]!.trusted).toBeUndefined();
  expect(s.told).toHaveLength(1);
});

test("nothing changes when the new session does not come up, its options are unknown, or a message is on its way", async () => {
  const cases: [string, Partial<FreshDeps>, ((s: ReturnType<typeof setup>) => void)?][] = [
    ["not running", { live: async () => new Map() }], ["ocs who", { live: async () => null }],
    ["how this session was started", { start: async (pid) => ({ id: "x", pid, cwd: "/desk" }) }], ["Rex", { blockOf: () => null }],
    ["belongs to", { me: ["claude-cccc0003"] }],
  ];
  for (const [why, over] of cases) {
    const s = setup(over), before = s.p();
    await expect(fresh(CHAT, undefined, s.deps)).rejects.toThrow(why);
    expect(s.p()).toEqual(before);
    expect(s.started()).toBeUndefined();
    expect(readdirSync(join(s.env.OCS_HOME!, "lark")).filter((f) => f.startsWith("fresh-"))).toEqual([]);
  }
  const s = setup();
  updateState(s.env, (st) => { st.inflight.push("p:om_ask1@" + CHAT); });
  expect(moveGroup(CHAT, OLD, "claude-bbbb0002", s.env)).toBe("busy");
  updateState(s.env, (st) => { st.inflight = []; });
  beginSend(CHAT, s.env);
  expect(moveGroup(CHAT, OLD, "claude-bbbb0002", s.env)).toBe("busy");
  expect(s.p().members[0]!.owner).toBe(OLD);
  expect(moveGroup(CHAT, "claude-cccc0003", "claude-bbbb0002", s.env)).toBeUndefined();
});

test("a brief that surely did not arrive gives the group back with its trust", async () => {
  for (const code of [1, null] as const) {
    const s = setup({}, [code]);
    updateState(s.env, (st) => { party(st).members[0]!.trusted = 5; });
    const before = s.p();
    await expect(fresh(CHAT, undefined, s.deps)).rejects.toThrow("went back");
    expect(s.p().members).toEqual(before.members);
    expect(s.told).toEqual([]);
  }
});

test("a draft of the old session that passed every check before the group moved is still stopped", async () => {
  const dir = tempDir("fresh-cli-"), log = join(dir, "sent"), bin = join(dir, "lark-cli");
  await Bun.write(bin, `#!/bin/sh
case "$*" in
*chat.members*) echo '{"ok":true,"data":{"items":[{"member_id":"ou_me000001","name":"Me"},{"member_id":"ou_kim00001","name":"Kim"}],"users":[]}}';;
*messages-send*|*messages-reply*) echo sent >> "${log}"; echo '{"ok":true,"data":{"message_id":"om_new1"}}';;
*) echo '{"ok":true,"data":{"messages":[],"items":[]}}';;
esac
`);
  await Bun.$`chmod +x ${bin}`;
  const s = setup(), env = { ...s.env, OCS_LARK_CLI: bin, SHIKIGAMI_LARK_CLI: bin, PATH: dir + ":" + process.env.PATH };
  const core = { resolveOwner: () => OLD, selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null } as PartyCore;
  const send = (moved?: PartyCore["moved"]) => partyCommand(["send", CHAT, "The log is there"], { positional: [], flags: new Map() }, "en", env, { ...core, ...(moved ? { moved } : {}) });
  await expect(send(() => "claude-bbbb0002")).rejects.toThrow("claude-bbbb0002");
  expect(existsSync(log)).toBe(false);
  expect(s.p().pending[CHAT]).toBeUndefined();
  await send(() => undefined);
  expect(existsSync(log)).toBe(true);
});
