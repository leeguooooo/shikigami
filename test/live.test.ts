// `ocs who` is asked when something may have changed, not in every round of every program.
import { beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { who, WHO_MS } from "../src/live.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const T = new Date(2026, 11, 24, 12).getTime();
let env: NodeJS.ProcessEnv, asked: number, answer: string | null, now: number;
const session = (pid: number, id: string, more = {}) => writeFileSync(join(env.CLAUDE_CONFIG_DIR!, "sessions", pid + ".json"), JSON.stringify({ pid, sessionId: id, name: "s", status: "idle", ...more }));
const entry = (id: string, more = {}) => ({ kind: "claude", id, name: "s", pid: process.pid, status: "idle", ...more });
const says = (...entries: object[]) => { answer = JSON.stringify({ entries }); };
const look = (need: string[] = [], after = 5000) => { now += after; return who(env, async () => { asked++; return answer; }, { need }, now); };
beforeEach(() => {
  const dir = tempDir("live-");
  env = { OCS_HOME: join(dir, "ocs"), CLAUDE_CONFIG_DIR: join(dir, "claude"), CODEX_HOME: join(dir, "codex") };
  mkdirSync(join(dir, "claude", "sessions"), { recursive: true });
  asked = 0; now = T;
  session(process.pid, "aaaa0001-x");
  says(entry("claude-aaaa0001"));
});

test("one answer does for everybody while nothing changes, for two minutes at most", async () => {
  for (let i = 0; i < 20; i++) expect((await look(["claude-aaaa0001", "claude-dead0001"]))!.entries).toHaveLength(1);
  expect(asked).toBe(1);
  await look([], WHO_MS);
  expect(asked).toBe(2);
});

test("whoever is about to act asks ocs, and the others get that answer", async () => {
  await look();
  says(entry("claude-aaaa0001"), entry("claude-bbbb0002"));
  expect((await who(env, async () => { asked++; return answer; }, undefined, now))!.entries).toHaveLength(2);
  expect((await look())!.entries).toHaveLength(2);
  expect(asked).toBe(2);
});

test("a new, cleared, renamed or closed session is seen at once; busy or idle needs no question", async () => {
  await look();
  session(process.ppid, "bbbb0002-x"); await look(); expect(asked).toBe(2);
  session(process.pid, "cccc0003-x"); await look(); expect(asked).toBe(3);
  session(process.pid, "cccc0003-x", { name: "other" }); await look(); expect(asked).toBe(4);
  mkdirSync(join(env.OCS_HOME!, "names")); writeFileSync(join(env.OCS_HOME!, "names", "qa.json"), "{}"); await look(); expect(asked).toBe(5);
  rmSync(join(env.CLAUDE_CONFIG_DIR!, "sessions", process.ppid + ".json")); await look(); expect(asked).toBe(6);
  session(process.pid, "cccc0003-x", { name: "other", status: "busy" });
  expect((await look())!.entries[0]).toMatchObject({ status: "busy" });
  expect(asked).toBe(6);
  mkdirSync(join(env.CODEX_HOME!, "sessions", "2026", "12", "24"), { recursive: true });
  writeFileSync(join(env.CODEX_HOME!, "sessions", "2026", "12", "24", "rollout-x.jsonl"), ""); await look(); expect(asked).toBe(7);
});

test("a session that crashed is not taken for a live one", async () => {
  const child = Bun.spawn(["sleep", "60"]);
  says({ kind: "codex-task", target: "codex-aaaa0001", livePid: child.pid });
  await look(); await look();
  expect(asked).toBe(1);
  child.kill(); await child.exited;
  await look();
  expect(asked).toBe(2);
});

test("an address that leaves no sign here is asked for every 20 seconds while it is missing", async () => {
  await look(["pi-aaaa0001"]);
  await look(["pi-aaaa0001"]); expect(asked).toBe(1);
  await look(["pi-aaaa0001"], 20_000); expect(asked).toBe(2);
  // Its chats are about to go to somebody else: asked now.
  const sure = (id: string) => who(env, async () => { asked++; return answer; }, { need: [id], sure: true }, ++now);
  await sure("pi-aaaa0001"); expect(asked).toBe(3);
  await sure("claude-dead0001"); expect(asked).toBe(3);
  asked = 2;
  says({ kind: "pi", target: "pi-aaaa0001" });
  await look(["PI-aaaa0001"], 20_000); await look(["PI-aaaa0001"], 20_000); expect(asked).toBe(3);
});

test("a shared answer that cannot be read is asked for again, and a failed question leaves the last one alone", async () => {
  await look();
  const file = join(env.OCS_HOME!, "lark", "who.json");
  for (const bad of ["", "{", "[]", '{"at":1}']) { writeFileSync(file, bad); expect((await look())!.entries).toHaveLength(1); }
  expect(asked).toBe(5);
  answer = null;
  expect(await look([], WHO_MS)).toBeNull();
  expect(existsSync(file)).toBe(true);
  answer = "nonsense";
  expect(await look()).toBeNull();
  expect(readdirSync(join(env.OCS_HOME!, "lark"))).toEqual(["who.json"]);
  // Nowhere to write: everybody asks for themselves.
  says(entry("claude-aaaa0001"));
  writeFileSync(join(env.OCS_HOME!, "flat"), "");
  env = { ...env, OCS_HOME: join(env.OCS_HOME!, "flat") };
  expect((await look())!.entries).toHaveLength(1);
});
