// #35-#38: refusals name the sentence, a session may add to its own reply, per-group hourly limit, --help.
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "bun:test";
import { slopHits } from "../../src/chat-check.ts";
import { pace } from "../../src/wake-cli.ts";
import { readState } from "../../src/wake.ts";
import { reserveReply, settleReply } from "../../src/platforms/lark/routing.ts";
import { LOOP_LIMIT, beginSend, joinParty, party, sendLimit } from "../../src/platforms/lark/party/party.ts";
import { memberLine, partyCommand, type PartyCore } from "../../src/platforms/lark/party/cli.ts";
import { partyMessages } from "../../src/platforms/lark/party/i18n.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";

autoCleanupTempDirs();
const CHAT = "oc_0123456789abcdef0123456789abcdef";
const ME = "claude-aaaa0001";
const member = (env: NodeJS.ProcessEnv) => party(readState(env)).members[0]!;

test("#35: a refusal shows the line and the sentence", () => {
  const dir = tempDir("slop-"), bin = join(dir, "stop-slop");
  const item = (id: string, flagged: boolean, hits: unknown[]) => ({ id, level: "B", name: "name", advice: "advice", flagged, hits });
  const report = { meta: { mode: "chat" }, items: [item("IM3", false, []),
    item("R13b", true, [1, 2, 3, 4].map((line) => ({ line, excerpt: "sentence " + line })))] };
  writeFileSync(bin, "#!/bin/sh\ncat >/dev/null\ncat <<'E'\n" + JSON.stringify(report) + "\nE\n");
  chmodSync(bin, 0o755);
  expect(slopHits("你好", { ...process.env, OCS_STOP_SLOP: bin })).toEqual([
    "· R13b name：advice\n  第 1 行：sentence 1\n  第 2 行：sentence 2\n  第 3 行：sentence 3"]);
});

test("#36: the session that answered may add to it; another session may not, and an unconfirmed send still blocks", () => {
  const env = { OCS_HOME: tempDir("limit-") };
  const take = (by?: string) => reserveReply(env, CHAT, "ou_me", "om_parent", by);
  expect(take(ME)).toBe(true);
  expect(take(ME)).toBe(false);
  settleReply(env, "om_parent", false, ME);
  expect(take("claude-bbbb0002")).toBe(false);
  expect(take()).toBe(false);
  expect(take(ME)).toBe(true);
  settleReply(env, "om_parent", true, ME);
  expect(take(ME)).toBe(true);
});

test("#37: a group's own hourly limit survives a rejoin and a takeover, and only counts by the hour", async () => {
  const env = { OCS_HOME: tempDir("limit-") };
  const core: PartyCore = { resolveOwner: () => ME, selfUser: async () => "ou_me", reportPoller: async () => {}, autostartPlan: () => null };
  const run = (n: string) => partyCommand(["limit", CHAT, n], { positional: [], flags: new Map() }, "en", env, core);
  joinParty({ chat: CHAT, owner: ME, cursor: 0, tenant: null, keep: true }, env);
  await run("12");
  for (const bad of ["0", "61", "1.5", "many"]) await expect(run(bad)).rejects.toThrow("party limit");
  joinParty({ chat: CHAT, owner: ME, cursor: 0, tenant: null, keep: true, all: true }, env);
  joinParty({ chat: CHAT, owner: "claude-bbbb0002", takeover: true, cursor: 0, tenant: null, all: true }, env);
  expect(member(env).limit).toBe(12);
  for (let i = 0; i < 12; i++) expect(beginSend(CHAT, env, 1000 + i).ok).toBe(true);
  expect(beginSend(CHAT, env, 2000)).toMatchObject({ ok: false, count: 12, hourly: true });
  expect(memberLine(member(env), 11, partyMessages("en"))).toContain("sent 11/12");
  expect(memberLine(member(env), 12, partyMessages("en"))).toContain("PAUSED");
  joinParty({ chat: CHAT, owner: "claude-bbbb0002", cursor: 0, tenant: null }, env);
  expect(sendLimit(member(env))).toBe(LOOP_LIMIT);
  joinParty({ chat: CHAT, owner: "claude-bbbb0002", cursor: 0, tenant: null, keep: true }, env);
  await run("off");
  expect(sendLimit(member(env))).toBe(Infinity);
  expect(memberLine(member(env), 500, partyMessages("en"))).not.toMatch(/sent|PAUSED/);
  expect(member(env).limit).toBeUndefined();
});

test("#38: --help works at each level and leaves message text alone", () => {
  const cli = (...args: string[]) => Bun.spawnSync([process.execPath, join(import.meta.dir, "../../src/cli.ts"), ...args],
    { env: { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", OCS_LANG: "en", OCS_HOME: tempDir("help-"), SHIKIGAMI_HOME: tempDir("help-") } });
  for (const args of [["lark", "--help"], ["lark", "-h"], ["dingtalk", "--help"], ["lark", "party", "--help"], ["lark", "party", "send", "--help"]]) {
    const r = cli(...args);
    expect(r.exitCode).toBe(0);
    expect(r.stdout.toString()).toContain("shikigami " + args[0]);
  }
  const help = cli("lark", "party", "--help").stdout.toString();
  expect(help).toContain("limit <oc_chat>");
  expect(help).not.toContain("oncall");
  expect(cli("lark", "party", "send", CHAT, "--", "--help").exitCode).not.toBe(0);
});

test("rounds come faster while people talk and slower once it is quiet", () => {
  expect(pace(5, 10_000)).toBe(2);
  expect(pace(5, 5 * 60_000)).toBe(5);
  expect(pace(5, 11 * 60_000)).toBe(10);
});
