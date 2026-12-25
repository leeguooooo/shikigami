// #113: a direct chat goes to another session as a whole. At any moment one session has it, and nothing written there is lost.
import { expect, test } from "bun:test";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { findDirect, handoff, handoffMessages, moveChat, refused, release, targetOf, type HandoffDeps } from "../src/platforms/lark/handoff.ts";
import type { LarkMessage, LarkRun } from "../src/platforms/lark/chat.ts";
import { larkWake } from "../src/platforms/lark/cli.ts";
import { larkMessages } from "../src/platforms/lark/i18n.ts";
import { handParty, joinParty, party } from "../src/platforms/lark/party/party.ts";
import { holder, pollOnce, readState, registerWatch, updateState, type Delivered, type PollDeps } from "../src/wake.ts";
import { wakeCommands } from "../src/wake-cli.ts";
import { LARK_CHAT } from "../src/platforms/lark/chat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me000001", KIM = "ou_kim00001", CHAT = "oc_direct001", OLD = "claude-aaaa0001", NEW = "claude-bbbb0002", T = handoffMessages("en"), HOUR = 3_600_000;
const msg = (n: number, over: Partial<LarkMessage> = {}): LarkMessage => ({ message_id: "om_said" + n, chat_id: CHAT, content: "text " + n, message_position: String(n), msg_type: "text", sender: { id: KIM, name: "Kim" }, ...over });

function setup(codes: Delivered[] = []) {
  const env = { ...process.env, OCS_HOME: tempDir("handoff-") }, chat: LarkMessage[] = [msg(1, { sender: { id: ME, name: "Me" } }), msg(2)], thread: LarkMessage[] = [];
  const woken: { owner: string; text: string; later: boolean }[] = [], said: string[] = [], calls: string[][] = [];
  const live = new Map([[OLD, OLD], ["old-name", OLD], [NEW, NEW], ["fresh", NEW]]), world = { mode: "p2p", during: undefined as undefined | (() => void) };
  const run: LarkRun = async (args) => {
    calls.push([...args]);
    const ok = (data: object) => ({ code: 0, stdout: JSON.stringify({ ok: true, data }), stderr: "" });
    if (args[1] === "chats") return ok({ chat_mode: world.mode });
    if (args[1] === "+threads-messages-list") return ok({ messages: thread });
    if (args[1] === "+messages-mget") return ok({ messages: chat.filter((m) => args[args.indexOf("--message-ids") + 1]!.split(",").includes(m.message_id!)) });
    if (args[1] !== "+chat-messages-list") throw Error("unexpected " + args.join(" "));
    const i = args.indexOf("--chat-id"), here = i < 0 || args[i + 1] === CHAT ? chat : [];
    const listed = args.includes("desc") ? [...here].reverse() : [...here];
    world.during?.();
    return ok({ messages: listed });
  };
  const deliver = async (owner: string, text: string, later = false): Promise<Delivered> => { woken.push({ owner, text, later }); return codes.length > 0 ? codes.shift()! : 0; };
  const deps: HandoffDeps = { env, run, self: ME, me: [OLD, "old-name"], live: async () => live, deliver, spawn: async () => ({ error: "no terminal" }), say: (l) => { said.push(l); }, T, handParty, sleep: async () => {} };
  const poll: PollDeps = { env, run, now: Date.now, log: () => {}, text: larkMessages("en"), selfIds: { user: ME }, deliver };
  const watch = (id: string, position: number, over = {}) => registerWatch({ id, chat: CHAT, as: "user", owner: OLD, ttlMs: 24 * HOUR, chatWide: false, position, ...over }, env);
  return { env, chat, thread, woken, said, calls, live, world, deps, poll, watch, round: () => pollOnce(poll) };
}

test("every watch, the topic, --once, the party binding and later messages go to the new session; the old one is told", async () => {
  const s = setup();
  s.watch("om_said1", 1);
  s.watch("om_asked2", 1, { once: true, owner: "claude-cccc0003" });
  s.watch("om_asked3", 1, { thread: "omt_topic001" });
  registerWatch({ id: "om_else0001", chat: "oc_other0001", as: "user", owner: OLD, ttlMs: HOUR, chatWide: false, position: 1 }, s.env);
  joinParty({ chat: CHAT, owner: OLD, cursor: 2, tenant: null }, s.env);
  await handoff(KIM, "fresh", "The login fix is out. Walk them through it.", s.deps);
  const state = readState(s.env), here = state.watches.filter((w) => w.chat === CHAT);
  expect(here.map((w) => [w.owner, w.once])).toEqual([[NEW, undefined], [NEW, undefined], [NEW, undefined]]);
  expect(state.watches.find((w) => w.chat === "oc_other0001")!.owner).toBe(OLD);
  expect(party(state).members[0]!.owner).toBe(NEW);
  expect(holder(state, CHAT)!.sole!.peer).toBe(KIM);
  expect(here.filter((w) => w.sole !== undefined)).toHaveLength(1);
  // The brief first, then the other session that had a watch. The one that ran the command reads the result.
  expect(s.woken.map((w) => [w.owner, w.later])).toEqual([[NEW, false], ["claude-cccc0003", true]]);
  expect(s.woken[0]!.text).toContain("Walk them through it.");
  expect(s.woken[0]!.text).toContain("ocs dm " + OLD);
  expect(s.woken[1]!.text).toContain("shikigami lark handoff " + CHAT + " --to claude-cccc0003");
  s.woken.length = 0;
  // Message 2 was there before and had woken nobody yet. 3 answers nothing, 4 quotes something else.
  s.chat.push(msg(3), msg(4, { reply_to: "om_unknown01" }), msg(5));
  s.thread.push(msg(90, { thread_id: "omt_topic001", thread_message_position: "1" }));
  await s.round();
  await s.round();
  expect([...new Set(s.woken.map((w) => w.owner))]).toEqual([NEW]);
  for (const id of ["om_said2", "om_said3", "om_said4", "om_said5", "om_said90"]) expect([id, s.woken.filter((w) => w.text.includes("--message-id " + id)).length]).toEqual([id, 1]);
  expect(s.woken[0]!.text).toContain("shikigami lark unwatch " + CHAT);
});

test("a chat nobody waited in: listens from the newest message on", async () => {
  const s = setup();
  await handoff(CHAT, NEW, undefined, s.deps);
  expect(readState(s.env).watches).toMatchObject([{ id: "om_said2", owner: NEW, position: 2, chatWide: true, p2p: true, sole: { peer: KIM } }]);
  s.woken.length = 0;
  s.chat.push(msg(3));
  await s.round();
  expect(s.woken.map((w) => w.owner)).toEqual([NEW]);
});

test("a brief that surely did not arrive changes nothing; one that may have arrived does not undo it", async () => {
  for (const code of [1, null] as const) {
    const s = setup([code]);
    s.watch("om_said1", 1, { once: true });
    joinParty({ chat: CHAT, owner: OLD, cursor: 2, tenant: null }, s.env);
    updateState(s.env, (st) => { party(st).members[0]!.trusted = 5; });
    const before = readState(s.env);
    await expect(handoff(CHAT, NEW, "x", s.deps)).rejects.toThrow("went back");
    const after = readState(s.env);
    expect(after.watches).toEqual(before.watches);
    expect(party(after).members).toEqual(party(before).members);
    expect(s.woken).toHaveLength(1); // nobody else was told anything
  }
  const none = setup([1]);
  await expect(handoff(CHAT, NEW, undefined, none.deps)).rejects.toThrow("went back");
  expect(readState(none.env).watches).toEqual([]);
  for (const code of ["timeout", 2, 3] as const) {
    const s = setup([code]);
    await handoff(CHAT, NEW, undefined, s.deps);
    expect(holder(readState(s.env), CHAT)!.owner).toBe(NEW);
    expect(s.said.join("\n")).toContain("not certain");
  }
});

test("nothing changes for a group, an unknown session, an unread roster or a session that does not come up", async () => {
  const s = setup();
  s.watch("om_said1", 1);
  const before = readState(s.env);
  s.world.mode = "group";
  await expect(handoff(CHAT, NEW, undefined, s.deps)).rejects.toThrow("party join");
  s.world.mode = "p2p";
  await expect(handoff(CHAT, "claude-dddd0004", undefined, s.deps)).rejects.toThrow("not a session running");
  await expect(handoff(CHAT, NEW, undefined, { ...s.deps, live: async () => null })).rejects.toThrow("ocs who");
  await expect(handoff(CHAT, undefined, undefined, s.deps)).rejects.toThrow("no terminal");
  await expect(handoff(ME, NEW, undefined, s.deps)).rejects.toThrow("themselves");
  expect(readState(s.env)).toEqual(before);
  expect(s.woken).toEqual([]);
});

test("handed over while a round is reading the chat: the new session is woken, not the old one", async () => {
  const s = setup();
  s.watch("om_said1", 1);
  s.world.during = () => { s.world.during = undefined; updateState(s.env, () => {}); void moveChat(s.env, { chat: CHAT, peer: KIM, name: "Kim", latest: { id: "om_said2", position: 2, thread: null } }, NEW, handParty); };
  // The type of the chat is known, so the round goes straight to the listing.
  updateState(s.env, (st) => { st.watches[0]!.p2p = true; });
  await s.round();
  expect(s.woken.map((w) => w.owner)).toEqual([NEW]);
});

test("a message of the old session that was already on its way is answered to the new one", async () => {
  const s = setup();
  await handoff(CHAT, NEW, undefined, s.deps);
  expect(s.watch("om_late0001", 3, { once: true })).toMatchObject({ owner: NEW });
  expect(readState(s.env).watches.find((w) => w.id === "om_late0001")!.once).toBeUndefined();
});

test("only the session that has the chat may write; the refusal says who has it and how to take it back, and that works", async () => {
  const s = setup();
  s.watch("om_said1", 1);
  await handoff(CHAT, NEW, undefined, s.deps);
  const state = readState(s.env), why = refused(state, CHAT, [OLD, "old-name"], T)!;
  expect(why).toContain(NEW);
  expect(why).toContain("shikigami lark handoff " + CHAT + " --to " + OLD);
  expect(refused(state, CHAT, [NEW, "fresh"], T)).toBeUndefined();
  expect(refused(state, "oc_other0001", [OLD], T)).toBeUndefined();
  s.woken.length = 0;
  s.said.length = 0;
  await handoff(CHAT, OLD, undefined, s.deps);
  expect(refused(readState(s.env), CHAT, [OLD], T)).toBeUndefined();
  expect(refused(readState(s.env), CHAT, [NEW], T)).toContain(OLD);
  expect(s.woken.map((w) => w.owner)).toEqual([NEW]);
  expect(s.said.join("\n")).toContain("yours now");
});

test("without a handoff a session may still ask its own question, but not answer the message that woke another one", async () => {
  const s = setup();
  s.watch("om_said1", 1);
  await s.round();
  const state = readState(s.env);
  expect(refused(state, CHAT, [NEW], T)).toBeUndefined();
  expect(refused(state, CHAT, [NEW], T, "om_said2")).toContain(OLD);
  expect(refused(state, CHAT, [OLD], T, "om_said2")).toBeUndefined();
});

test("the chat behind lark-cli's flags; Lark is asked only when a chat belongs to a session and the state cannot tell", async () => {
  const s = setup();
  expect(await targetOf(readState(s.env), ["--message-id", "om_said2", "--text", "x"], s.deps.run)).toEqual({ replyTo: "om_said2", chat: undefined });
  expect(s.calls).toEqual([]);
  await handoff(CHAT, NEW, undefined, s.deps);
  s.calls.length = 0;
  const state = readState(s.env);
  expect((await targetOf(state, ["--chat-id=" + CHAT], s.deps.run)).chat).toBe(CHAT);
  expect((await targetOf(state, ["--user-id", KIM], s.deps.run)).chat).toBe(CHAT);
  expect(await targetOf(state, ["--user-id", "ou_other0001"], s.deps.run)).toEqual({});
  expect(s.calls).toEqual([]);
  expect((await targetOf(state, ["--message-id", "om_said1"], s.deps.run)).chat).toBe(CHAT);
  await expect(targetOf(state, ["--message-id", "om_said1"], async () => ({ code: 1, stdout: "", stderr: "offline" }))).rejects.toThrow("offline");
});

test("--spawn: the session comes up first, and only then the chat is its", async () => {
  const s = setup(), opened: string[] = [];
  s.watch("om_said1", 1);
  let looks = 0;
  const live = async () => { expect(holder(readState(s.env), CHAT)).toBeUndefined(); return new Map(++looks < 3 ? [[OLD, OLD]] : [[OLD, OLD], [NEW, NEW]]); };
  await handoff(CHAT, undefined, "b", { ...s.deps, live, spawn: async (title, task) => { opened.push(title, task); return { address: NEW }; } });
  expect(opened[0]).toBe("Chat with Kim");
  expect(opened[1]).toContain("Write nothing in Lark yet");
  expect(looks).toBe(3);
  expect(holder(readState(s.env), CHAT)!.owner).toBe(NEW);
});

test("the message to the new session is never cut: a long brief goes into a private file", async () => {
  for (const lang of ["en", "zh"] as const) {
    const s = setup(), long = "background ".repeat(1000);
    await handoff(CHAT, NEW, "字".repeat(600), { ...s.deps, T: handoffMessages(lang) });
    await handoff(CHAT, NEW, long, { ...s.deps, T: handoffMessages(lang) });
    for (const w of s.woken) expect(Buffer.byteLength(w.text)).toBeLessThan(4096);
    const path = join(s.env.OCS_HOME, "lark", "handoff", CHAT + ".md");
    expect(s.woken[1]!.text).toContain(path);
    expect(readFileSync(path, "utf8")).toBe(long);
  }
});

test("the chat stays with its session while people write; release ends all of it", async () => {
  const s = setup();
  await handoff(CHAT, NEW, undefined, s.deps);
  updateState(s.env, (st) => { st.watches[0]!.expires = Date.now() + 60_000; });
  s.chat.push(msg(3));
  await s.round();
  expect(readState(s.env).watches[0]!.expires).toBeGreaterThan(Date.now() + 6 * 24 * HOUR);
  expect(release(s.env, CHAT)).toBe(1);
  expect(readState(s.env).watches).toEqual([]);
});

test("a long talk beside other chats: the handoff is suggested once, with a command", async () => {
  const s = setup();
  s.watch("om_said1", 1);
  s.poll.aside = larkWake("en").aside;
  for (let i = 2; i < 9; i++) { if (i > 2) s.chat.push(msg(i)); await s.round(); }
  expect(s.woken.filter((w) => w.text.includes("--spawn"))).toHaveLength(0); // it follows nothing else
  for (const chat of ["oc_other0001", "oc_other0002"]) registerWatch({ id: "om_x" + chat.slice(3), chat, as: "user", owner: OLD, ttlMs: HOUR, chatWide: false, position: 99 }, s.env);
  for (let i = 9; i < 14; i++) { s.chat.push(msg(i)); await s.round(); }
  const hints = s.woken.filter((w) => w.text.includes("--spawn"));
  expect(hints).toHaveLength(1);
  expect(hints[0]!.text).toContain("shikigami lark handoff " + CHAT + " --spawn --brief");
});

test("only a question or trouble interrupts a session at work; rules in a wake that waits are not taken as told", async () => {
  const s = setup(["deferred", 0, 0]);
  s.chat.length = 0;
  s.watch("om_asked1", 1);
  s.poll.patient = larkWake("en").patient;
  s.poll.text = { ...larkMessages("en"), styleAgain: "As told before." };
  expect(s.poll.patient!(msg(2, { content: "I sent it" }), readState(s.env).watches[0]!)).toBe(false); // the first answer is what it waits for
  updateState(s.env, (st) => { st.watches[0]!.answered = 1; });
  s.chat.push(msg(2, { content: "I sent it" }), msg(3, { content: "why does it say 500?" }), msg(4, { content: "thanks" }));
  await s.round();
  expect(s.woken.map((w) => w.later)).toEqual([true, false, true]);
  expect(s.woken.map((w) => w.text.includes("As told before."))).toEqual([false, false, true]);
});

/** Stands in for ocs and lark-cli, and notes how it was called. */
function programs(id: string) {
  const dir = tempDir("handoff-bin-"), log = join(dir, "calls");
  const put = (name: string, body: string) => { writeFileSync(join(dir, name), "#!/bin/sh\nprintf '%s\\n' \"" + name + " $*\" >> '" + log + "'\n" + body); chmodSync(join(dir, name), 0o755); };
  put("ocs", `case "$1 $2" in
"whoami --json") echo '{"id":"${id}","name":null,"addresses":["${id}"]}';;
"dm --help") echo '[--as-decision | --as-result | --as-fyi]';;
"dm --json") echo '{"v":1,"wake":"deferred","exit":0}';;
esac\n`);
  put("lark-cli", "echo '{\"ok\":false,\"error\":{\"type\":\"x\",\"message\":\"refused by the test\"}}'\nexit 1\n");
  return { dir, calls: () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []) };
}

test("ocs holds a wake back that is not urgent, and only that", async () => {
  const bin = programs(OLD), env = { ...process.env, OCS_HOME: tempDir("handoff-"), PATH: bin.dir + ":/usr/bin:/bin" };
  const W = wakeCommands({ platform: LARK_CHAT, L: larkMessages("en"), binary: () => null, runner: () => { throw Error("not used"); }, selfIds: async () => ({}) });
  expect(await W.runDm(NEW, "a", env, true)).toBe("deferred");
  await W.runDm(NEW, "b", env);
  expect(bin.calls().filter((c) => c.startsWith("ocs dm --json"))).toEqual(["ocs dm --json --as lark --as-result -- " + NEW + " a", "ocs dm --json --as lark -- " + NEW + " b"]);
});

test("the commands of a session that gave the chat away send nothing and change nothing", async () => {
  const bin = programs(OLD), env = { ...process.env, OCS_HOME: tempDir("handoff-"), PATH: bin.dir + ":/usr/bin:/bin", OCS_LARK_CLI: join(bin.dir, "lark-cli"), SHIKIGAMI_NO_UPDATE_CHECK: "1" };
  const s = setup();
  await handoff(CHAT, NEW, undefined, { ...s.deps, env });
  const before = readState(env);
  const cli = async (...args: string[]) => { const p = Bun.spawn([process.execPath, join(import.meta.dir, "../src/cli.ts"), "lark", ...args], { env, stdin: "ignore", stdout: "pipe", stderr: "pipe" }); const err = await new Response(p.stderr).text(); return { err, out: await new Response(p.stdout).text(), code: await p.exited }; };
  for (const args of [["send", "--", "--chat-id", CHAT, "--text", "x"], ["send", "--", "--user-id", KIM, "--text", "x"], ["send", "--to", NEW, "--", "--chat-id", CHAT, "--text", "x"], ["reply", "--", "--message-id", "om_said2", "--text", "x"],
    ["party", "send", CHAT, "--", "x"], ["party", "join", CHAT, "--takeover"], ["unwatch", "om_said2"], ["unwatch", CHAT]]) {
    const r = await cli(...args);
    expect([args.join(" "), r.code, r.err.includes("handed to " + NEW)]).toEqual([args.join(" "), 4, true]);
  }
  expect(readState(env)).toEqual(before);
  expect(bin.calls().filter((c) => c.startsWith("lark-cli"))).toEqual([]);
  // The one that has it gets as far as lark-cli, keeps the chat when it ends one watch, and can end all of it.
  const mine = programs(NEW);
  Object.assign(env, { PATH: mine.dir + ":/usr/bin:/bin", OCS_LARK_CLI: join(mine.dir, "lark-cli") });
  expect((await cli("send", "--", "--chat-id", CHAT, "--text", "x")).err).not.toContain("handed to");
  expect(mine.calls().some((c) => c.startsWith("lark-cli im +messages-send"))).toBe(true);
  expect((await cli("unwatch", "om_said2")).out).toContain("nothing was changed");
  expect(readState(env).watches).toHaveLength(1);
  expect((await cli("unwatch", CHAT)).out).toContain("no longer following");
  expect(readState(env).watches).toEqual([]);
}, 60_000);

test("the other person is found from either id", async () => {
  const s = setup();
  expect(await findDirect(KIM, ME, s.deps.run, T)).toEqual(await findDirect(CHAT, ME, s.deps.run, T));
  s.chat.length = 0;
  await expect(findDirect(KIM, ME, s.deps.run, T)).rejects.toThrow("no message");
});
