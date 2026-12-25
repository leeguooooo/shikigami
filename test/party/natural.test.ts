// #41-#44, #46, #47: fewer and shorter wakes, checks without sending, marked messages, messages of a usual length.
import { expect, test } from "bun:test";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { partyCommand, partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { outOfScale, sameWords } from "../../src/platforms/lark/party/check.ts";
import { joinParty, leaveParty, party, pollParty, transferParty, type PartyMember, type PartyPollDeps } from "../../src/platforms/lark/party/party.ts";
import { mark, unmark } from "../../src/platforms/lark/mark.ts";
import type { LarkMessage, LarkRun } from "../../src/platforms/lark/chat.ts";
import { readState } from "../../src/wake.ts";
import { remembered, type Context } from "../../src/told.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();

const ME = "ou_leo000001", KARL = "ou_karl00001", CHAT = "oc_group00001", OWNER = "claude-aaaa0001";
const said = (n: number, content: string, over: object = {}) => ({ message_id: "om_msg" + n, chat_id: CHAT, content, message_position: String(n), msg_type: "text",
  sender: { id: KARL, name: "karl", sender_type: "user" }, ...over }) as unknown as LarkMessage;
const local = (t: number) => { const d = new Date(t), two = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };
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

test("#41: a thought sent in pieces is one wake; a mention goes out at once; nobody waits for ever", async () => {
  const g = group({ settleMs: 8_000 });
  g.chat.push(said(1, "go find B"));
  expect((await g.round()).settling).toBe(1);
  g.chat.push(said(2, "ask them to contact the vendor"));
  await g.round(5_000);
  await g.round(5_000);
  expect(g.woken).toEqual([]);
  await g.round(4_000);
  expect(g.woken).toHaveLength(1);
  expect(g.woken[0]).toContain("om_msg1");
  expect(g.woken[0]).toContain("om_msg2");
  await g.round(20_000);
  expect(g.woken).toHaveLength(1);
  g.chat.push(said(3, "by the way"));
  await g.round();
  g.chat.push(said(4, "@leo now?", toMe));
  await g.round(1_000);
  expect(g.woken).toHaveLength(2);
  expect(g.woken[1]).toContain("om_msg3");
  for (let i = 5; i < 12; i++) { g.chat.push(said(i, "talk " + i)); await g.round(4_000); }
  expect(g.woken.length).toBeGreaterThan(2);
});

test("#42: no wake for what was already answered or reacted to; the lookup only happens for a late wake", async () => {
  const g = group();
  g.chat.push(said(1, "@leo ready?", toMe), said(2, "yes", { sender: { id: ME }, reply_to: "om_msg1" }));
  await g.round();
  expect(g.woken).toEqual([]);
  g.chat.push(said(3, "@leo fresh", toMe));
  await g.round();
  expect(g.woken).toHaveLength(1);
  expect(g.asked).toEqual([]);
  g.reactions.push(KARL);
  const old = { ...toMe, create_time: local(g.at() - 10 * 60_000) };
  g.chat.push(said(4, "@leo old", old));
  await g.round();
  expect(g.asked).toEqual(["om_msg4"]);
  expect(g.woken).toHaveLength(2); // only karl reacted
  g.reactions.push(ME);
  g.chat.push(said(5, "@leo old too", old), said(6, "@leo and this", toMe));
  await g.round();
  expect(g.woken).toHaveLength(3);
  expect(g.woken[2]).toContain("om_msg6");
  expect(g.woken[2]).not.toContain("om_msg5");
});

test("#43: the full rules once, then short wakes; again after a compaction or for a new owner; without a transcript after a while", async () => {
  let context: Context | null = { size: 100_000, compacted: 0, from: 1 };
  const g = group({ context: () => context });
  const wake = async (n: number) => { g.chat.push(said(n, "@leo q" + n, toMe)); await g.round(); return g.woken.at(-1)!; };
  const full = await wake(1);
  expect(full).toContain("stop-slop-zh");
  context = { size: 120_000, compacted: 0, from: 1 };
  const short = await wake(2);
  expect(short).not.toContain("stop-slop-zh");
  expect(short).toContain("party rules " + CHAT);
  expect(short).toContain("--reply-to om_msg2");
  expect(short).toContain("> @leo q2");
  expect(short.length).toBeLessThan(full.length / 2);
  expect(short.split("\n").filter((x) => x !== "" && !x.startsWith("> "))).toHaveLength(3); // who and where, how to answer, whose words follow
  context = { size: 120_000, compacted: g.at(), from: 1 }; // compacted, and no model call since: the size is still the old one
  expect(await wake(3)).toContain("stop-slop-zh");
  context = { size: 40_000, compacted: g.at() - 1, from: 1 };
  expect(await wake(4)).not.toContain("stop-slop-zh");
  const t = readState(g.env).told![OWNER]!, DAY = 86_400_000;
  expect(remembered({ ...t, wakes: 500 }, context, g.at() + DAY)).toEqual(t.said); // known to be there still
  expect(remembered({ ...t, size: 100_000 }, { ...context, compacted: 0, from: g.at() + 1 }, g.at())).toEqual([]); // much smaller than it was
  for (const c of [null, { ...context, compacted: 0, from: g.at() + 1 }]) { // cannot be told
    expect(remembered({ ...t, size: null }, c, g.at())).toEqual(t.said);
    expect(remembered(t, c, g.at() + DAY)).toEqual([]);
    expect(remembered({ ...t, wakes: 30 }, c, g.at())).toEqual([]);
  }
  transferParty(CHAT, OWNER, "claude-bbbb0002", g.env);
  expect(await wake(5)).toContain("stop-slop-zh");
});

test("#47: in an --all group a message for nobody in particular asks for no reaction", async () => {
  const g = group();
  g.chat.push(said(1, "release at three"));
  await g.round();
  expect(g.woken[0]).toContain("no reaction either");
  expect(g.woken[0]).not.toContain("party react");
});

test("#47: length is judged by what the others write, links aside", () => {
  const others = ["好的", "在看了", "这个我来跟", "线上还有吗", "test 环境可以了"];
  expect(outOfScale("字".repeat(61), others)).toEqual({ chars: 61, usual: 5 });
  expect(outOfScale("字".repeat(60), others)).toBeNull();
  expect(outOfScale("看这个 https://example.com/" + "a".repeat(200), others)).toBeNull();
  expect(outOfScale("字".repeat(300), others.slice(1))).toBeNull(); // too few to compare
  expect(outOfScale("字".repeat(300), others.map(() => "字".repeat(90)))).toBeNull();
});

test("#46: the mark follows the language and comes off for comparisons", () => {
  expect(mark("上线了")).toBe("[AI 代发] 上线了");
  expect(mark("done", true)).toBe("[sent by AI, approved by me] done");
  for (const text of ["上线了", "done"]) for (const ok of [true, false]) expect(unmark(mark(text, ok))).toBe(text);
});

function sender(over: Partial<PartyMember> = {}) {
  const dir = tempDir("natural-send-"), log = join(dir, "calls"), cli = join(dir, "lark-cli"), slop = join(dir, "slop");
  const messages = Array.from({ length: 12 }, (_, i) => said(20 - i, "short " + i, i < 4 ? { sender: { id: ME } } : {}));
  writeFileSync(join(dir, "list"), JSON.stringify({ ok: true, data: { messages } }));
  writeFileSync(cli, ["#!/bin/sh", "echo \"$*\" >> '" + log + "'", 'case "$2" in', "  +chat-messages-list) cat '" + dir + "/list' ;;",
    "  chat.members) echo '" + JSON.stringify({ ok: true, data: { items: [{ member_id: ME, name: "leo" }] } }) + "' ;;",
    "  +messages-send|+messages-reply) echo '{\"ok\":true,\"data\":{\"message_id\":\"om_sent0001\"}}' ;;", "  *) echo '{\"ok\":true,\"data\":{}}' ;;", "esac"].join("\n") + "\n");
  writeFileSync(slop, "#!/bin/sh\ncat >/dev/null\ngrep -q 坏 \"$2\" && F=true || F=false\necho '{\"meta\":{\"mode\":\"chat\"},\"items\":[{\"id\":\"IM3\",\"level\":\"B\",\"name\":\"n\",\"advice\":\"a\",\"flagged\":'$F'}]}'\n");
  for (const f of [cli, slop]) chmodSync(f, 0o755);
  const env = { HOME: dir, OCS_HOME: join(dir, "home"), OCS_LARK_CLI: cli, OCS_STOP_SLOP: slop, PATH: "/usr/bin:/bin" };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: null, keep: true, ...over }, env);
  const core = { resolveOwner: () => OWNER, selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null };
  const cmd = async (words: string[], ...flags: string[]) => {
    const out: string[] = [], [l, e] = [console.log, console.error];
    console.log = console.error = (...a: unknown[]) => { out.push(a.join(" ")); };
    process.exitCode = 0;
    try { await partyCommand(words, { positional: [], flags: new Map(flags.map((f) => [f, true])) }, "en", env, core); } finally { console.log = l; console.error = e; }
    const code = process.exitCode; process.exitCode = 0;
    return { out: out.join("\n"), code };
  };
  const sent = () => { try { return readFileSync(log, "utf8").split("\n").filter((x) => x.includes("+messages-")); } catch { return []; } };
  return { env, cmd, sent, count: () => (party(readState(env)).times[CHAT] ?? []).length };
}

test("#44: --check runs the checks, sends nothing and costs nothing", async () => {
  const s = sender();
  const good = await s.cmd(["send", CHAT, "可以了"], "check");
  expect(good).toMatchObject({ code: 0 });
  expect(good.out).toContain("It passes");
  expect(good.out).not.toContain(" of "); // no limit in a standing group
  const bad = await s.cmd(["send", CHAT, "坏".repeat(80)], "check");
  expect(bad.code).toBe(4);
  expect(bad.out).toContain("IM3");
  expect(bad.out).toContain("80 characters where people here usually write about 7");
  expect(s.sent()).toEqual([]);
  expect(s.count()).toBe(0);
});

test("#46, #47: a long message needs --long, a marked group marks it, and the share is reported", async () => {
  const s = sender();
  expect((await s.cmd(["send", CHAT, "好".repeat(80)])).code).toBe(4);
  expect(s.sent()).toEqual([]);
  await s.cmd(["label", CHAT, "on"]);
  const r = await s.cmd(["send", CHAT, "好".repeat(80)], "long");
  expect(r.code).toBe(0);
  expect(s.sent()[0]).toContain("[AI 代发] 好好");
  expect(r.out).toContain("5 of the last 13 messages");
  const rules = (await s.cmd(["rules", CHAT])).out;
  expect(rules).toContain("[sent by AI]");
  expect(rules).not.toContain("no AI marker");
  joinParty({ chat: CHAT, owner: "claude-bbbb0002", cursor: 0, tenant: null, takeover: true }, s.env);
  expect(party(readState(s.env)).members[0]!.label).toBeTrue();
  await s.cmd(["label", CHAT, "off"]);
  expect((await s.cmd(["rules", CHAT])).out).toContain("no AI marker");
});

test("the same “on it” twice in a short time is refused; another wording, facts and older ones pass", () => {
  const own = ["我看下", "修好了", "好"];
  for (const same of ["我看下", "我看下。", "@小林 我看下"]) expect(sameWords(same, own)).toBeTrue();
  for (const fine of ["行 我看下", "好", "修好了", "我看下日志，是 token 过期"]) expect(sameWords(fine, own)).toBeFalse();
  expect(sameWords("我看下", ["我看下", "a", "b", "c", "d", "e"])).toBeFalse();
  expect(sameWords("On it!", ["on it"])).toBeTrue();
});

const OTHER = "ou_other00001", toOther = { mentions: [{ id: OTHER, name: "mia" }] }, MINUTE = 60_000;
test("#109: what people say to each other is collected and comes as one wake", async () => {
  const g = group({ settleMs: 8_000, digestMs: 3 * MINUTE });
  g.chat.push(said(1, "@mia got it, I will do the next part", toOther));
  await g.round();
  g.chat.push(said(2, "thanks"), said(3, "@mia is it done?", toOther));
  await g.round(MINUTE);
  g.chat.push(said(4, "never mind", { deleted: false }));
  await g.round(MINUTE);
  expect(g.woken).toEqual([]);
  expect(party(readState(g.env)).cursors[CHAT]).toBe(4); // kept in the state, not read again and again
  g.chat[3] = said(4, "never mind", { deleted: true });
  await g.round(MINUTE);
  expect(g.woken).toHaveLength(1);
  expect(g.woken[0]).toContain("none of them put to you");
  for (const id of ["om_msg1", "om_msg2", "om_msg3"]) expect(g.woken[0]).toContain(id);
  expect(g.woken[0]).not.toContain("om_msg4");
  await g.round(10 * MINUTE);
  expect(g.woken).toHaveLength(1);
});

test("#109: a mention, a reply, our name, trouble, an open question or an awaited answer does not wait, and takes the rest along", async () => {
  const cases: [string, object][] = [["@leo look", toMe], ["yes", { reply_to: "om_mine" }], ["leo knows that", {}], ["线上又报错了", {}], ["登录不了", {}], ["这个谁在管", {}], ["anyone here?", {}]];
  for (const [text, over] of cases) {
    const g = group({ settleMs: 8_000, digestMs: 3 * MINUTE });
    g.chat.push(said(1, "morning", { message_id: "om_mine", sender: { id: ME, name: "leo" } }), said(2, "@mia see you there", toOther));
    await g.round();
    g.chat.push(said(3, text, over));
    await g.round(5_000);
    await g.round(9_000);
    expect(g.woken).toHaveLength(1);
    expect(g.woken[0]).toContain("om_msg2");
    expect(g.woken[0]).toContain("om_msg3");
    await g.round(10 * MINUTE);
    expect(g.woken).toHaveLength(1);
  }
});

test("#109: we asked something: the answer of the one we asked goes out at once, other talk still waits", async () => {
  const g = group({ settleMs: 8_000, digestMs: 3 * MINUTE });
  g.chat.push(said(1, "@mia which build is it?", { ...toOther, sender: { id: ME, name: "leo" } }));
  await g.round();
  g.chat.push(said(2, "lunch"));
  await g.round();
  await g.round(20_000);
  expect(g.woken).toEqual([]);
  g.chat.push(said(3, "the one from noon", { sender: { id: OTHER, name: "mia", sender_type: "user" } }));
  await g.round();
  await g.round(9_000);
  expect(g.woken).toHaveLength(1);
});

test("#109: what was collected survives a failed wake and goes to the session that follows the group then", async () => {
  let code = 1;
  const to: string[] = [], g = group({ digestMs: 3 * MINUTE, deliver: async (owner) => { if (code === 0) to.push(owner); return code; } });
  g.chat.push(said(1, "lunch"));
  await g.round();
  await g.round(3 * MINUTE);
  expect(party(readState(g.env)).later![CHAT]!.items).toHaveLength(1);
  transferParty(CHAT, OWNER, "claude-bbbb0002", g.env);
  code = 0;
  await g.round(5_000);
  await g.round(5_000);
  expect(to).toEqual(["claude-bbbb0002"]);
  g.chat.push(said(2, "later"));
  await g.round();
  leaveParty(CHAT, g.env);
  expect(party(readState(g.env)).later?.[CHAT]).toBeUndefined();
});
