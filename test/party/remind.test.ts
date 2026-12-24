// Answer first, then work: a session that said nothing a minute after the wake is reminded once.
import { expect, test } from "bun:test";
import { partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { joinParty, noteReaction, party, pollParty, type PartyPollDeps } from "../../src/platforms/lark/party/party.ts";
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

test("no answer a minute after the wake: one reminder, never a second", async () => {
  const g = group();
  g.chat.push(said(1, "@leo look at the server", toMe));
  await g.round();
  await g.round(30_000);
  expect(g.woken).toHaveLength(1);
  await g.round(31_000);
  expect(g.woken).toHaveLength(2);
  expect(g.woken[1]).toContain("party send " + CHAT + " --reply-to om_msg1");
  await g.round(90_000);
  expect(g.woken).toHaveLength(2);
});

test("a word, a reaction or the user typing it themselves is an answer", async () => {
  const g = group();
  g.chat.push(said(1, "@leo look", toMe));
  await g.round();
  g.chat.push(said(2, "on it", { sender: { id: ME } })); // without quoting it
  await g.round(61_000);
  expect(open(g)).toBeUndefined();
  g.chat.push(said(3, "@leo and this", toMe));
  await g.round();
  noteReaction(CHAT, "om_msg3", "OK", g.env, g.at());
  await g.round(61_000);
  g.chat.push(said(4, "@leo last one", toMe));
  await g.round();
  g.reactions.push(ME); // by hand in Lark
  await g.round(61_000);
  expect(open(g)).toBeUndefined();
  expect(g.woken).toHaveLength(3);
});

test("talk nobody addressed to the user brings no reminder", async () => {
  const g = group();
  g.chat.push(said(1, "lunch?"));
  await g.round();
  await g.round(61_000);
  expect(g.woken).toHaveLength(1);
});

test("the newest message counts, the clock runs from it, and an old one is let go", async () => {
  const g = group();
  g.chat.push(said(1, "@leo a", toMe));
  await g.round();
  g.chat.push(said(2, "@leo b", toMe));
  await g.round(40_000);
  await g.round(40_000);
  expect(g.woken).toHaveLength(2);
  await g.round(11 * 60_000); // the Mac slept
  expect(g.woken).toHaveLength(2);
  expect(open(g)).toBeUndefined();
});
