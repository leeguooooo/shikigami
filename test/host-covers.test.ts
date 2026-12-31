// Whether on-call has a direct chat where sessions wait (platforms/host.ts), by what the desks say.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { hostIn, oncallAnswers } from "../src/platforms/host.ts";
import { publish } from "../src/platforms/lark/routing.ts";
import { Desk, home, receiverRunning } from "../src/platforms/lark/oncall.ts";
import { CHATS, sideDir } from "../src/platforms/side-faults.ts";
import type { Message } from "../src/platforms/types.ts";
import { readState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
import { Database } from "bun:sqlite";
import { join } from "node:path";
autoCleanupTempDirs();

const before = { OCS_HOME: process.env.OCS_HOME, SHIKIGAMI_HOME: process.env.SHIKIGAMI_HOME };
let lock: Database;
beforeAll(() => { process.env.OCS_HOME = tempDir("covers-ocs-"); process.env.SHIKIGAMI_HOME = tempDir("covers-home-"); });
afterAll(() => { lock?.close(); for (const [k, v] of Object.entries(before)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
const now = Date.now(), says = (msg_type: string, time = now): Message => ({ message_id: "m1", msg_type, content: "hi", time, message_position: 1 }) as unknown as Message;
const plan = (chat: string) => ({ owner: "me", epoch: "one", allSince: 0, targets: { [chat]: { chat, scope: "person" as const, name: "Kim", since: now - 1000 } }, excluded: [] });

test("on-call has a chat it covers while it runs: not paused, not on trial, not a picture, not from before", () => {
  const main = new Desk(), chat = "700000001", side = new Desk(undefined, sideDir("telegram", chat)), state = () => readState(process.env, CHATS.telegram), has = (m?: Message) => oncallAnswers("telegram", state(), chat, m);
  side.set("plan", plan(chat));
  expect([receiverRunning(), has()]).toEqual([false, false]);
  lock = new Database(join(home(), "service.sqlite")); lock.exec("begin exclusive");
  expect([has(), has(says("text")), has(says("image")), has(says("text", now - 5000)), oncallAnswers("telegram", state(), "700000002")]).toEqual([true, true, false, false, false]);
  expect(hostIn("telegram", state(), chat)).toEqual({ oncall: true });
  for (const [desk, key] of [[side, "trial"], [side, "paused"], [main, "paused"]] as const) {
    desk.set(key, true);
    expect([key, has()]).toEqual([key, false]);
    desk.set(key, null);
  }
  publish(process.env, plan("oc_kim001"));
  expect([oncallAnswers("lark", readState(), "oc_kim001"), oncallAnswers("lark", readState(), "oc_lin001")]).toEqual([true, false]);
  expect(hostIn("lark", readState(), "oc_lin001")).toBeNull();
  main.db.close(); side.db.close();
});
