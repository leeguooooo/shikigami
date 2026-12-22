import { expect, test } from "bun:test";
import { each } from "../src/wake.ts";
import { inOrder, pause } from "../src/wake-cli.ts";
import { pollParty } from "../src/platforms/lark/party/party.ts";
import { joinParty } from "../src/platforms/lark/party/party.ts";
import { partyNoteText } from "../src/platforms/lark/party/cli.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

test("work runs a few at a time and every item once", async () => {
  let now = 0, most = 0;
  const seen: number[] = [];
  await each([1, 2, 3, 4, 5], async (n) => { most = Math.max(most, ++now); await Bun.sleep(5); seen.push(n); now--; }, 2);
  expect(most).toBe(2);
  expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
});

test("the interval counts from the start of a round; a platform that is asked too often gets a minute", () => {
  expect(pause(5, 1000, [])).toBe(4000);
  expect(pause(5, 9000, [])).toBe(2500);
  expect(pause(5, 1000, ["api: request trigger frequency limit"])).toBe(60_000);
  expect(pause(5, 1000, ["network: API call failed"])).toBe(4000);
});

test("one receiver gets its messages in order, also after a failure; others do not wait", async () => {
  const log: string[] = [];
  const send = inOrder(async (owner: string, text: string) => {
    if (text === "slow") await Bun.sleep(30);
    if (text === "bad") throw Error("bad");
    log.push(owner + text);
  });
  await Promise.all([send("a", "slow"), send("a", "bad").catch(() => {}), send("a", "2"), send("b", "1")]);
  expect(log).toEqual(["b1", "aslow", "a2"]);
});

test("a group that answers slowly does not hold up the others", async () => {
  const env = { ...process.env, OCS_HOME: tempDir("poll-speed-") };
  for (const chat of ["oc_slow", "oc_quick"]) joinParty({ chat, owner: "claude-" + chat, cursor: 0, tenant: null }, env);
  const woken: string[] = [];
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  const round = pollParty({
    env, now: Date.now, log: () => {}, selfUser: "ou_me", text: partyNoteText("en"),
    run: async (args) => {
      const chat = args[args.indexOf("--chat-id") + 1]!;
      if (chat === "oc_slow") await held;
      return { code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data: { has_more: false, messages: [{
        message_id: "om_" + chat.slice(3), chat_id: chat, message_position: "1", msg_type: "text", content: "hi", create_time: "2026-12-22 10:00",
        sender: { id: "ou_other", sender_type: "user" }, mentions: [{ id: "ou_me", key: "@_user_1", name: "Me" }] }] } }) };
    },
    deliver: async (owner) => { woken.push(owner); release(); return 0; },
  });
  await round;
  expect(woken).toEqual(["claude-oc_quick", "claude-oc_slow"]);
}, 3000);
