// No reminder once somebody else has answered or the session has chosen silence (#128); a wake says when a message was sent (#129).
import { expect, test } from "bun:test";
import { partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { joinParty, noteRefused, party, pollParty, type PartyPollDeps } from "../../src/platforms/lark/party/party.ts";
import type { LarkMessage, LarkRun } from "../../src/platforms/lark/chat.ts";
import { readState } from "../../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();

const ME = "ou_leo000001", KARL = "ou_karl00001", CHAT = "oc_group00001", OWNER = "claude-aaaa0001";
const said = (n: number, content: string, over: object = {}) => ({ message_id: "om_msg" + n, chat_id: CHAT, content, message_position: String(n), msg_type: "text",
  sender: { id: KARL, name: "karl", sender_type: "user" }, ...over }) as unknown as LarkMessage;
const toMe = { mentions: [{ id: ME, name: "leo" }] };

function group(over: Partial<PartyPollDeps> = {}, all = true) {
  const env = { OCS_HOME: tempDir("natural-") }, chat: LarkMessage[] = [], woken: string[] = [], reactions: string[] = [], asked: string[] = [];
  let clock = 1_000_000_000_000;
  const run: LarkRun = async (args) => {
    if (args[1] === "reactions") asked.push(JSON.parse(args[args.indexOf("--params") + 1]!).message_id);
    const data = args[1] === "reactions" ? { items: reactions.map((id) => ({ operator: { operator_id: id }, reaction_type: { emoji_type: "OK" } })) } : { messages: chat };
    return { code: 0, stdout: JSON.stringify({ ok: true, data }), stderr: "" };
  };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: null, all }, env, clock);
  const deps: PartyPollDeps = { env, run, now: () => clock, log: () => {}, text: partyNoteText("en"), selfUser: ME, deliver: async (_o, text) => { woken.push(text); return 0; }, ...over };
  return { env, chat, woken, reactions, asked, at: () => clock, round: async (ms = 0) => { clock += ms; return pollParty(deps); } };
}

const open = (g: ReturnType<typeof group>) => party(readState(g.env)).unanswered?.[CHAT];

const ANN = "ou_ann000001", at = (ms: number) => { const d = new Date(ms), two = (n: number) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };

test("the other person it was put to has answered: no reminder", async () => {
  const g = group();
  g.chat.push(said(1, "@ann @leo can you check the login?", { mentions: [{ id: ANN, name: "ann" }, { id: ME, name: "leo" }] }));
  await g.round();
  g.chat.push(said(2, "checked, it works", { sender: { id: ANN, name: "ann", sender_type: "user" }, reply_to: "om_msg1" }));
  await g.round(5000);
  expect(open(g)).toBeUndefined();
  await g.round(61_000);
  expect(g.woken.filter((t) => t.includes("over a minute ago"))).toHaveLength(0);
});

test("the one who asked writes on: that is no answer", async () => {
  const g = group();
  g.chat.push(said(1, "@leo look at the server", toMe));
  await g.round();
  g.chat.push(said(2, "it is the one in Tokyo", { reply_to: "om_msg1" }));
  await g.round(61_000);
  expect(g.woken.some((t) => t.includes("over a minute ago"))).toBe(true);
});

test("an answer to our question that asks nothing brings no reminder, one that asks back does", async () => {
  for (const [words, reminded] of [["the button is too small", false], ["which button do you mean?", true]] as const) {
    const g = group();
    g.chat.push(said(1, "@karl how does it look?", { sender: { id: ME }, mentions: [{ id: KARL, name: "karl" }], create_time: at(g.at()) }));
    await g.round();
    g.chat.push(said(2, words, { reply_to: "om_msg1" }));
    await g.round(5000);
    await g.round(61_000);
    expect(g.woken.some((t) => t.includes("over a minute ago"))).toBe(reminded);
  }
});

test("a session whose turn has ended since chose silence; one at work, or whose words were refused, is reminded", async () => {
  for (const [rests, refused, reminded] of [[true, false, false], [false, false, true], [true, true, true]] as const) {
    let ended: number | null = null;
    const g = group({ rested: () => ended });
    g.chat.push(said(1, "@leo look at the server", toMe));
    await g.round();
    if (rests) ended = g.at() + 20_000;
    if (refused) noteRefused(CHAT, g.env);
    await g.round(61_000);
    expect(g.woken.some((t) => t.includes("over a minute ago"))).toBe(reminded);
  }
});

test("rest that began before the wake says nothing about it", async () => {
  const g = group({ rested: () => 1_000 });
  g.chat.push(said(1, "@leo look at the server", toMe));
  await g.round();
  await g.round(61_000);
  expect(g.woken).toHaveLength(2);
});

test("a wake says when each message was sent, and that an old one may be done", async () => {
  const g = group();
  g.chat.push(said(1, "@leo restart it", { ...toMe, create_time: at(g.at() - 3 * 3_600_000) }), said(2, "@leo and look", { ...toMe, create_time: at(g.at()) }));
  await g.round();
  expect(g.woken[0]).toContain("karl (" + at(g.at() - 3 * 3_600_000).slice(5) + ") @-mentioned you (om_msg1)");
  expect(g.woken[0]).toContain("Sent 3 h ago.");
  const fresh = group();
  fresh.chat.push(said(1, "@leo restart it", { ...toMe, create_time: at(fresh.at()) }));
  await fresh.round();
  expect(fresh.woken[0]).not.toContain("dealt with already");
});

test("joined without a place to start from: what was said before does not wake", async () => {
  const env = { OCS_HOME: tempDir("natural-") }, woken: string[] = [], now = 1_000_000_000_000;
  joinParty({ chat: CHAT, owner: OWNER, cursor: -1, tenant: null }, env, now);
  const messages = [said(1, "@leo earlier-one", { ...toMe, create_time: at(now - 5 * 60_000) }), said(2, "@leo new", { ...toMe, create_time: at(now + 60_000) })];
  await pollParty({ env, run: async () => ({ code: 0, stdout: JSON.stringify({ ok: true, data: { messages } }), stderr: "" }), now: () => now + 90_000, log: () => {}, text: partyNoteText("en"), selfUser: ME, deliver: async (_o, t) => { woken.push(t); return 0; } });
  expect(woken).toHaveLength(1);
  expect(woken[0]).toContain("new");
  expect(woken[0]).not.toContain("earlier-one");
});

test("#129: unknown position skips the previous minute and earlier seconds but keeps ambiguous join timestamps", async () => {
  const env = { OCS_HOME: tempDir("join-boundary-") }, woken: string[] = [];
  const now = new Date(2026, 6, 3, 10, 30, 20, 500).getTime();
  joinParty({ chat: CHAT, owner: OWNER, cursor: -1, tenant: null }, env, now);
  const messages = [at(now - 60_000), at(now) + ":19", at(now), at(now) + ":20", at(now) + ":21"]
    .map((create_time, i) => said(i + 1, "@leo task-" + i, { ...toMe, create_time }));
  const deps: PartyPollDeps = { env, run: async () => ({ code: 0, stdout: JSON.stringify({ ok: true, data: { messages } }), stderr: "" }),
    now: () => now + 90_000, log: () => {}, text: partyNoteText("en"), selfUser: ME, deliver: async (_o, t) => { woken.push(t); return 0; } };
  await pollParty(deps);
  joinParty({ chat: CHAT, owner: OWNER, cursor: -1, tenant: null }, env, now + 95_000);
  await pollParty(deps);
  expect(woken).toHaveLength(1);
  for (const i of [0, 1]) expect(woken[0]).not.toContain("task-" + i);
  for (const i of [2, 3, 4]) expect(woken[0]).toContain("task-" + i);
});
