// Reading goes straight to lark-cli's own program; a plain send keeps the shim that can resend to external groups.
import { expect, test } from "bun:test";
import { chmodSync, mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { larkCliDirect, type LarkMessage } from "../src/platforms/lark/chat.ts";
import { partyNoteText } from "../src/platforms/lark/party/cli.ts";
import { joinParty, pollParty } from "../src/platforms/lark/party/party.ts";
import { publish } from "../src/platforms/lark/routing.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const script = (path: string, text: string) => { writeFileSync(path, text); chmodSync(path, 0o755); };
const READ = ["im", "+chat-messages-list", "--chat-id", "oc_a"], SEND = ["im", "+messages-send", "--chat-id", "oc_a"];

test("past the shim and npm's script for everything but a send", () => {
  const dir = realpathSync(tempDir("direct-")), ext = join(dir, "ext"), npm = join(dir, "npm"), pkg = join(dir, "lib", "@larksuite", "cli");
  for (const d of [ext, npm, join(pkg, "scripts"), join(pkg, "bin")]) mkdirSync(d, { recursive: true });
  const shim = join(ext, "lark-cli"), linked = join(npm, "lark-cli"), native = join(pkg, "bin", "lark-cli"), env = { PATH: ext + ":" + npm };
  script(shim, "#!/bin/sh\n# lark-cli-ext shim\nexec lark-cli-ext __shim \"$@\"\n");
  script(join(pkg, "scripts", "run.js"), "#!/usr/bin/env node\n");
  symlinkSync(join(pkg, "scripts", "run.js"), linked);
  expect(larkCliDirect(shim, READ, env)).toBe(linked); // its program is not there yet: the script gets it
  script(native, "native");
  expect(larkCliDirect(shim, READ, env)).toBe(native);
  expect(larkCliDirect(linked, READ, env)).toBe(native);
  expect(larkCliDirect(shim, SEND, env)).toBe(shim);
  expect(larkCliDirect(native, READ, env)).toBe(native);
  expect(larkCliDirect(join(dir, "missing"), READ, env)).toBe(join(dir, "missing"));
});

test("a group that the user paused is read once a minute, and at once when it goes on", async () => {
  const env = { ...process.env, OCS_HOME: tempDir("direct-ocs-") }, chat = "oc_paused01", plan = { owner: "ou_me", epoch: "a", allSince: 0, targets: {}, excluded: [chat] };
  joinParty({ chat, owner: "claude-aaaa0001", cursor: 0, tenant: null, all: true }, env);
  publish(env, plan);
  let clock = Date.now(), reads = 0, others = 0;
  const messages: LarkMessage[] = [], woken: string[] = [];
  const poll = () => pollParty({ env, now: () => clock, log: () => {}, selfUser: "ou_me", text: partyNoteText("en"), deliver: async (_o, t) => { woken.push(t); return 0; },
    run: async (args) => { if (args.includes("--start")) reads++; else others++; return { code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data: { messages } }) }; } });
  await poll();
  expect(reads).toBe(1);
  const before = others;
  clock += 5000; await poll(); clock += 5000; await poll();
  expect([reads, others]).toEqual([1, before]);
  clock += 60_000; await poll();
  expect(reads).toBe(2);
  publish(env, { ...plan, epoch: "b", excluded: [] });
  messages.push({ message_id: "om_new00001", chat_id: chat, content: "hello", message_position: "1", sender: { id: "ou_other", sender_type: "user" } } as LarkMessage);
  clock += 5000; await poll();
  expect(reads).toBe(3);
  expect(woken).toHaveLength(1);
});
