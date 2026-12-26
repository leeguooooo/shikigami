// What our last messages all did is told with the wake, so that the first draft passes the check.
import { expect, test } from "bun:test";
import { partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { joinParty, pollParty, type PartyPollDeps } from "../../src/platforms/lark/party/party.ts";
import type { LarkMessage, LarkRun } from "../../src/platforms/lark/chat.ts";
import { shapeOf, withShape, worn, type Shape } from "../../src/platforms/lark/party/shape.ts";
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

const mine = { sender: { id: ME, name: "leo", sender_type: "user" } };
const long = (start: string, end: string) => start + "这个接口已经改好了可以直接拿去用试试看" + end;

test("two messages of three paragraphs: the next wake says so, a wake before that does not", async () => {
  const g = group({ text: partyNoteText("zh") });
  g.chat.push(said(1, "第一段说的是接口已经改好了\n第二段说的是文档在哪里看\n第三段", mine), said(2, "@leo 好的", toMe));
  await g.round();
  expect(g.woken[0]).not.toContain("三段以上");
  g.chat.push(said(3, "这次说的是另外一件事情\n\n还是分成了好几段来写的\n最后一段", mine), said(4, "@leo 再看下", toMe));
  await g.round(5000);
  expect(g.woken[1]).toContain("都分成三段以上");
  expect(g.woken[1]).toContain("写成一两段");
});

test("openings and endings that came twice; short and English messages do not count", () => {
  const of = (...texts: string[]) => texts.map((t, i) => shapeOf(said(i, t))).filter((x): x is Shape => x !== null).reduce<Shape[]>(withShape, []);
  expect(worn(of(long("刚查过了", "没问题的"), long("@karl 刚查过了", "就这样吧")))).toEqual({ many: false, open: ["刚查过了"], close: [] });
  expect(worn(of(long("一开始说", "没问题的"), long("另外一个", "没问题的")))?.close).toEqual(["没问题的"]);
  expect(worn(of("好的", "好的", "It is done now, please look at the page again", "It is done now, please look at the page again"))).toBeNull();
  expect(worn(undefined)).toBeNull();
});

test("a message read twice counts once, and ten are kept", () => {
  const s = shapeOf(said(1, long("刚查过了", "没问题的")))!;
  expect(worn(withShape(withShape([], s), s))).toBeNull();
  let kept: Shape[] = [];
  for (let i = 0; i < 15; i++) kept = withShape(kept, { ...s, id: "om_" + i });
  expect(kept).toHaveLength(10);
});
