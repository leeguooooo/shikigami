import { expect, test } from "bun:test";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { partyCommand, partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { joinParty, partyBatchNote, partyNote, reactAs, type PartyMember } from "../../src/platforms/lark/party/party.ts";
import type { LarkMessage, LarkRun } from "../../src/platforms/lark/chat.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();

const ME = "ou_leo000001", KARL = "ou_karl00001", CHAT = "oc_group00001", ID = "om_notice0001";
const core = { resolveOwner: () => "claude-aaaa0001", selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null };

function setup(message: object, joined = true) {
  const dir = tempDir("party-react-"), log = join(dir, "calls"), cli = join(dir, "lark-cli");
  writeFileSync(join(dir, "message"), JSON.stringify({ ok: true, data: { messages: [message] } }));
  writeFileSync(join(dir, "mine"), JSON.stringify({ ok: true, data: { items: [
    { reaction_id: "r-mine", operator: { operator_id: ME }, reaction_type: { emoji_type: "Get" } },
    { reaction_id: "r-karl", operator: { operator_id: KARL }, reaction_type: { emoji_type: "Get" } }] } }));
  writeFileSync(cli, ["#!/bin/sh", "echo \"$*\" >> '" + log + "'", 'case "$2 $3" in',
    "  +messages-mget*) cat '" + dir + "/message' ;;", "  'reactions list') cat '" + dir + "/mine' ;;", "  *) echo '{\"ok\":true,\"data\":{}}' ;;", "esac"].join("\n") + "\n");
  chmodSync(cli, 0o755);
  const env = { HOME: dir, OCS_HOME: join(dir, "home"), OCS_LARK_CLI: cli, PATH: "/usr/bin:/bin" };
  if (joined) joinParty({ chat: CHAT, owner: "claude-aaaa0001", cursor: 0, tenant: null, reaction: "Get" }, env);
  return { react: (...more: string[]) => partyCommand(["react", CHAT, ID, ...more], { positional: [], flags: new Map() }, "en", env, core),
    calls: () => { try { return readFileSync(log, "utf8").trim().split("\n").filter((l) => l.includes("reactions")); } catch { return []; } } };
}
const from = (id: string, chat = CHAT) => ({ message_id: ID, chat_id: chat, sender: { id } });

test("party react puts OK on a notice and takes only our own hand-off reaction off", async () => {
  const s = setup(from(KARL));
  await s.react();
  const calls = s.calls();
  expect(calls[0]).toContain('"emoji_type":"OK"');
  expect(calls.filter((c) => c.includes("reactions delete"))).toHaveLength(1);
  expect(calls.at(-1)).toContain("r-mine");
});

test("choosing the hand-off emoji itself keeps it", async () => {
  const s = setup(from(KARL));
  await s.react("Get");
  expect(s.calls()).toHaveLength(1);
});

test("never on the user's own message: OK there would approve an --ask", async () => {
  const s = setup(from(ME)), error = console.error;
  console.error = () => {};
  try { await s.react(); expect(process.exitCode).toBe(4); } finally { console.error = error; process.exitCode = 0; }
  expect(s.calls()).toEqual([]);
});

test("another group's message, an unknown emoji or a group not joined: nothing is changed", async () => {
  const other = setup(from(KARL, "oc_other00001"));
  await expect(other.react()).rejects.toThrow("not in");
  const typo = setup(from(KARL));
  await expect(typo.react("ok")).rejects.toThrow("OK");
  const out = setup(from(KARL), false);
  await expect(out.react()).rejects.toThrow("not joined");
  expect([...other.calls(), ...typo.calls(), ...out.calls()]).toEqual([]);
});

test("a failed reaction leaves the hand-off one in place", async () => {
  const seen: string[] = [];
  const run: LarkRun = async (args) => { seen.push(args[2]!); return { code: 1, stdout: '{"ok":false,"error":{"type":"api","message":"no"}}', stderr: "" }; };
  expect((await reactAs(run, ME, ID, "OK", "Get"))?.message).toBe("no");
  expect(seen).toEqual(["create"]);
});

test("the wake offers the reaction for notices and stays inline-sized with long messages", () => {
  const member = { chat: "oc_" + "a".repeat(32), owner: "claude-aaaa0001", joined: 0, active: 0, tenant: null, title: "登录接口联调群" } as PartyMember;
  const long = (i: number) => ({ message_id: "om_" + String(i).padStart(32, "x"), content: "周三后端也要发生产，注意下。".repeat(400), sender: { id: KARL, name: "karl" } }) as unknown as LarkMessage;
  for (const lang of ["zh", "en"] as const) for (const trusted of [undefined, 1]) {
    const T = partyNoteText(lang), m = { ...member, ...(trusted ? { trusted } : {}) };
    const one = partyNote(long(1), m, "mention", T);
    const many = partyBatchNote([1, 2, 3, 4].map((i) => ({ message: long(i), kind: "mention" as const })), m, T);
    expect(one).toContain("party react " + member.chat + " " + long(1).message_id);
    expect(many).toContain("party react " + member.chat + " <om_id>");
    for (const n of [one, many]) expect(Buffer.byteLength(n)).toBeLessThan(4000);
  }
});
