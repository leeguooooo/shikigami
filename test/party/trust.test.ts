// #5: a standing group counts sends per hour. #6: a trusted group has no loop guard and no commitment check,
// and only the user at their own terminal can trust one.
import { expect, test } from "bun:test";
import { readState } from "../../src/wake.ts";
import { ALL_WINDOW_MS, LOOP_LIMIT, beginSend, endSend, joinParty, party, partyNote, recordPromise, setLimit, setTrusted, type PartyMember } from "../../src/platforms/lark/party/party.ts";
import { memberLine, partyCommand, partyNoteText, sendRefusals, type PartyCore } from "../../src/platforms/lark/party/cli.ts";
import { partyMessages } from "../../src/platforms/lark/party/i18n.ts";
import { tempDir, autoCleanupTempDirs } from "../tmp";

autoCleanupTempDirs();
const CHAT = "oc_0123456789abcdef0123456789abcdef";
const T1 = "tenant1";
const OWNER = "claude-aaaa0001";

function core(answer: string | null): PartyCore & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    resolveOwner: () => OWNER, selfUser: async () => "ou_me", reportPoller: async () => {}, autostartPlan: () => null,
    confirm: (q) => { asked.push(q); return answer; },
  };
}

async function run(args: string[], c: PartyCore, env: NodeJS.ProcessEnv): Promise<{ out: string; err: string; code: number }> {
  const out: string[] = [], err: string[] = [];
  const log = console.log, error = console.error;
  console.log = (...a: unknown[]) => { out.push(a.join(" ")); };
  console.error = (...a: unknown[]) => { err.push(a.join(" ")); };
  process.exitCode = 0;
  try { await partyCommand(args, { positional: [], flags: new Map() }, "en", env, c); }
  finally { console.log = log; console.error = error; }
  const code = Number(process.exitCode ?? 0);
  process.exitCode = 0;
  return { out: out.join("\n"), err: err.join("\n"), code };
}

test("#5: a --keep group in mention mode counts per rolling hour, and the refusal says when it opens again", () => {
  const env = { OCS_HOME: tempDir("ocs-trust-") };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: T1, keep: true, mentionOnly: true }, env);
  setLimit(CHAT, LOOP_LIMIT, env);
  const t0 = 9_000_000;
  // Answers every 10 minutes all day while the user never speaks: never paused.
  for (let i = 0; i < 4 * LOOP_LIMIT; i++) { expect(beginSend(CHAT, env, t0 + i * 600_000).ok).toBe(true); endSend(CHAT, { id: "om_k" + String(i).padStart(6, "0") }, env, t0 + i * 600_000); }
  const t1 = t0 + 100 * ALL_WINDOW_MS;
  for (let i = 0; i < LOOP_LIMIT; i++) expect(beginSend(CHAT, env, t1 + i).ok).toBe(true);
  expect(beginSend(CHAT, env, t1 + LOOP_LIMIT)).toEqual({ ok: false, count: LOOP_LIMIT, hourly: true, resumes: t1 + ALL_WINDOW_MS });
  const L = partyMessages("en");
  expect(L.partyPaused(LOOP_LIMIT, LOOP_LIMIT, CHAT, true, t1 + ALL_WINDOW_MS)).toContain("in the last hour (limit 10 an hour; the next one can go at ");
  expect(L.partyPaused(LOOP_LIMIT, LOOP_LIMIT, CHAT)).toContain("in a row (limit 10)");
});

test("#6: a trusted group has no loop guard and skips the commitment check; stop-slop and own-name checks stay", () => {
  const env = { OCS_HOME: tempDir("ocs-trust-") };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: T1 }, env);
  setTrusted(CHAT, true, env, 1000);
  for (let i = 0; i < 5 * LOOP_LIMIT; i++) { expect(beginSend(CHAT, env).ok).toBe(true); endSend(CHAT, { id: "om_t" + String(i).padStart(6, "0") }, env); }
  const L = partyMessages("en");
  // cli passes approved=true for a trusted group: the commitment check is off, the others are not.
  expect(sendRefusals("我来改，今晚给你", { ask: false, approved: true, slop: null, names: [] }, L)).toEqual([]);
  expect(sendRefusals("Leo 来改", { ask: false, approved: true, slop: ["hit"], names: ["Leo"] }, L).length).toBe(2);
  // Off: the guard is back (the sends in a row so far count).
  setTrusted(CHAT, false, env);
  expect(beginSend(CHAT, env).ok).toBe(false);
});

test("#6: trust survives a rejoin by the same session and is dropped when another session takes the group over", () => {
  const env = { OCS_HOME: tempDir("ocs-trust-") };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: T1, keep: true }, env);
  setTrusted(CHAT, true, env, 1234);
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: T1, keep: true, mentionOnly: true }, env);
  expect(party(readState(env)).members[0]!.trusted).toBe(1234);
  joinParty({ chat: CHAT, owner: "claude-bbbb0002", takeover:true, cursor: 0, tenant: T1 }, env);
  expect(party(readState(env)).members[0]!.trusted).toBeUndefined();
});

test("#6: the wake of a trusted group drops --ask; others keep it", () => {
  const T = partyNoteText("en");
  const base: PartyMember = { chat: CHAT, owner: OWNER, joined: 0, active: 0, tenant: T1 };
  const msg = { message_id: "om_q00001", content: "can you fix it?", sender: { id: "ou_x", name: "Ann" } } as never;
  expect(partyNote(msg, base, "mention", T)).toContain("send it with --ask");
  const trusted = partyNote(msg, { ...base, trusted: 1 }, "mention", T);
  expect(trusted).not.toContain("--ask and wait");
  expect(trusted).toContain("no --ask needed");
});

test("#6: party trust on needs the user's own terminal and the group name; off and log need neither", async () => {
  const env = { OCS_HOME: tempDir("ocs-trust-") };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: T1, keep: true }, env);
  // An agent's shell: no terminal, nothing changes.
  let r = await run(["trust", CHAT, "on"], core(null), env);
  expect(r.code).toBe(4);
  expect(r.err).toContain("run this in your own terminal");
  expect(party(readState(env)).members[0]!.trusted).toBeUndefined();
  // Wrong name.
  r = await run(["trust", CHAT, "on"], core("something else"), env);
  expect(r.code).toBe(4);
  expect(party(readState(env)).members[0]!.trusted).toBeUndefined();
  // The user types the group (no title: its chat id).
  const c = core(CHAT);
  r = await run(["trust", CHAT, "on"], c, env);
  expect(r.code).toBe(0);
  expect(c.asked[0]).toContain("Type the group name to confirm");
  expect(party(readState(env)).members[0]!.trusted).toBeNumber();
  recordPromise({ chat: CHAT, id: "om_p00001", at: 1, text: "我来改" }, env);
  r = await run(["trust", CHAT, "log"], core(null), env);
  expect(r.out).toContain("om_p00001  我来改");
  const p = party(readState(env));
  expect(memberLine(p.members[0]!, 0, partyMessages("en"), 1)).toContain("trusted  1 commitment(s) sent");
  r = await run(["trust", CHAT, "off"], core(null), env);
  expect(r.code).toBe(0);
  expect(party(readState(env)).members[0]!.trusted).toBeUndefined();
  r = await run(["trust", "oc_ffffffffffffffffffffffffffffffff", "on"], core(CHAT), env);
  expect(r.code).toBe(1);
});
