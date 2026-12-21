// What every chat platform must do for message wake (src/platforms/types.ts ChatPlatform, src/wake.ts).
import { expect, test } from "bun:test";
import { isAuthError, pollOnce, readState, registerWatch, type PollDeps } from "../../src/wake.ts";
import type { ChatPlatform, CliRun } from "../../src/platforms/types.ts";
import { tempDir } from "../tmp";

export interface ChatFixture {
  platform: ChatPlatform;
  run: CliRun;
  /** A message we sent, its chat, and its position in the chat (when the platform has no lookup, as the CLI layer would record it). */
  sent: { id: string; chat: string; position: number; at: number };
  /** Id of a later message that quotes `sent`. */
  reply: string;
  /** Our own sender id. */
  self: string;
  /** Make the fake CLI answer as if the login expired. */
  logout(): void;
}

const text = { replied: (n: string, o: string) => n + " -> " + o, replyHint: "Reply:", quoted: "Quoted:", onlyLark: "Only.", stop: (o: string) => "Stop " + o, ended: "Ended." };

export function runChatContract(name: string, setup: () => ChatFixture) {
  test(name + " · id formats", () => {
    const { platform, sent, reply } = setup();
    expect(platform.ids.message.test(sent.id)).toBeTrue();
    expect(platform.ids.message.test(reply)).toBeTrue();
    expect(platform.ids.chat.test(sent.chat)).toBeTrue();
    for (const bad of ["", "../x", "a b", sent.id + "\n"]) {
      expect(platform.ids.message.test(bad)).toBeFalse();
      expect(platform.ids.chat.test(bad)).toBeFalse();
    }
    expect(platform.capabilities.wake).toBeTrue();
  });

  test(name + " · listing is ordered, in the chat, with growing positions", async () => {
    const { platform, run, sent } = setup();
    const r = await platform.source(run).listChat("user", sent.chat, new Date(sent.at - 60_000).toISOString());
    expect(r.ok).toBeTrue();
    if (!r.ok) return;
    const positions = r.value.messages.map((m) => Number(m.message_position));
    expect(positions.every(Number.isFinite)).toBeTrue();
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    for (const m of r.value.messages) {
      expect(platform.ids.message.test(String(m.message_id))).toBeTrue();
      expect(m.chat_id).toBe(sent.chat);
    }
    const mode = await platform.source(run).chatMode("user", sent.chat);
    expect(mode.ok && ["p2p", "group"].includes(mode.value)).toBeTrue();
  });

  test(name + " · an expired login is an auth error", async () => {
    const f = setup();
    f.logout();
    const r = await f.platform.source(f.run).listChat("user", f.sent.chat, new Date(f.sent.at).toISOString());
    expect(r.ok).toBeFalse();
    if (!r.ok) expect(isAuthError(r.error)).toBeTrue();
  });

  test(name + " · a reply wakes the agent once, and never for our own message", async () => {
    const f = setup();
    const env = { OCS_HOME: tempDir("ocs-contract-") };
    registerWatch({ id: f.sent.id, chat: f.sent.chat, as: "user", owner: "claude-0a1b2c3d", ttlMs: 3_600_000, chatWide: false, position: f.sent.position },
      env, f.sent.at, f.platform);
    const woken: string[] = [];
    const deps: PollDeps = {
      env, run: f.run, platform: f.platform, now: () => f.sent.at + 60_000, log: () => {}, text, selfIds: { user: f.self },
      deliver: async (_owner, note) => { woken.push(note); return 0; },
    };
    for (let i = 0; i < 3; i++) await pollOnce(deps);
    expect(woken).toHaveLength(1);
    expect(woken[0]).toContain(f.reply);
    expect(readState(env, f.platform).handled).toContain(f.reply);
  });
}
