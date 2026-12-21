// Slack through the chat contract. The fake answers like the Slack Web API (conversations.history newest first,
// conversations.replies root first), with made-up ids and text.
import { expect, test } from "bun:test";
import { runChatContract } from "./chat-contract";
import { SLACK_CHAT, slackRunner, toSlackMessage, tsPosition } from "../../src/platforms/slack/chat.ts";
import { send, sendFlags } from "../../src/platforms/slack/cli.ts";
import type { CliResult, CliRun } from "../../src/platforms/types.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

autoCleanupTempDirs();
const CHAT = "C0FAKE0001";
const ME = "U0FAKEME01";
const T0 = 1797829600;
const ts = (s: number, micro = 0) => String(s) + "." + String(micro).padStart(6, "0");
const ROOT = ts(T0, 100);
type Raw = { type: string; user: string; text: string; ts: string; thread_ts?: string; subtype?: string; reply_count?: number; parent_user_id?: string };
const history: Raw[] = [
  { type: "message", user: "U0FAKEANN1", text: "unrelated", ts: ts(T0 + 5) },
  { type: "message", user: ME, text: "question?", ts: ROOT, thread_ts: ROOT, reply_count: 1 },
  { type: "message", subtype: "channel_join", user: "U0FAKEBOB1", text: "<@U0FAKEBOB1> has joined", ts: ts(T0 - 5) },
].sort((a, b) => Number(b.ts) - Number(a.ts));
const replies: Raw[] = [
  { type: "message", user: ME, text: "question?", ts: ROOT, thread_ts: ROOT },
  { type: "message", user: "U0FAKEANN1", text: "answer", ts: ts(T0 + 9), thread_ts: ROOT, parent_user_id: ME },
];
const param = (args: readonly string[], key: string) => args.find((a) => a.startsWith(key + "="))?.slice(key.length + 1);
const ok = (value: Record<string, unknown>): CliResult => ({ code: 0, stdout: JSON.stringify({ ok: true, ...value }), stderr: "" });

function fakeSlack(): { run: CliRun; calls: string[][]; logout(): void } {
  let out = false;
  const calls: string[][] = [];
  const run: CliRun = async (args) => {
    calls.push([...args]);
    if (out) return { code: 1, stdout: JSON.stringify({ ok: false, error: "token_revoked" }), stderr: "" };
    const window = (list: Raw[]) => list.filter((m) => {
      const oldest = param(args, "oldest"), latest = param(args, "latest");
      return (oldest === undefined || Number(m.ts) >= Number(oldest)) && (latest === undefined || Number(m.ts) <= Number(latest));
    });
    switch (args[0]) {
      case "auth.test": return ok({ user_id: ME });
      case "conversations.info": return ok({ channel: { id: CHAT, is_im: false } });
      case "conversations.history": return ok({ messages: window(history), has_more: false, response_metadata: { next_cursor: "" } });
      // Like Slack: the ts of the root or of any reply in it gives the whole thread.
      case "conversations.replies": return replies.some((m) => m.ts === param(args, "ts")) ? ok({ messages: window(replies), has_more: false }) : { code: 1, stdout: JSON.stringify({ ok: false, error: "thread_not_found" }), stderr: "" };
      case "chat.postMessage": return ok({ channel: param(args, "channel"), ts: ts(T0 + 20, 7) });
      case "conversations.open": return ok({ channel: { id: "D0FAKEDM01" } });
    }
    throw Error("unexpected " + args.join(" "));
  };
  return { run, calls, logout: () => { out = true; } };
}

runChatContract("slack", () => {
  const f = fakeSlack();
  return { platform: SLACK_CHAT, run: f.run, sent: { id: CHAT + "/" + ROOT, chat: CHAT, position: tsPosition(ROOT), at: T0 * 1000 },
    reply: CHAT + "/" + ts(T0 + 9), self: ME, logout: f.logout };
});

test("slack · a ts becomes an exact integer position, and join notices are system messages", () => {
  expect(tsPosition("1797829600.000100")).toBe(1797829600000100);
  expect(tsPosition("1797829600.000101") - tsPosition("1797829600.000100")).toBe(1);
  const m = toSlackMessage({ subtype: "channel_join", user: "U0FAKEBOB1", ts: ts(T0) }, CHAT);
  expect(m?.msg_type).toBe("system");
  expect(toSlackMessage({ user: "U0FAKEBOB1", ts: "not-a-ts" }, CHAT)).toBeNull();
});

test("slack · send posts once as the user and watches its own thread; reply answers in the root's thread", async () => {
  const f = fakeSlack();
  const sent = await send(f.run, "send", ["--channel", CHAT, "--text", "deploy done?"]);
  expect(sent).toEqual({ id: CHAT + "/" + ts(T0 + 20, 7), chat: CHAT, as: "user", position: tsPosition(ts(T0 + 20, 7)), thread: CHAT + "/" + ts(T0 + 20, 7) });
  expect(f.calls.filter((c) => c[0] === "chat.postMessage")).toEqual([["chat.postMessage", "channel=" + CHAT, "text=deploy done?"]]);
  // Replying to a reply goes to the same thread root.
  f.calls.length = 0;
  const r = await send(f.run, "reply", ["--to", CHAT + "/" + ts(T0 + 9), "--text", "thanks"]);
  expect(f.calls.find((c) => c[0] === "chat.postMessage")).toContain("thread_ts=" + ROOT);
  expect(r?.thread).toBe(CHAT + "/" + ROOT);
  // A direct message opens the DM channel first.
  f.calls.length = 0;
  const dm = await send(f.run, "send", ["--user", "U0FAKEANN1", "--text", "hi"]);
  expect(dm?.chat).toBe("D0FAKEDM01");
  expect(f.calls.map((c) => c[0])).toEqual(["conversations.open", "chat.postMessage"]);
});

test("slack · bad flags and a timed-out post: nothing registered, never posted twice", async () => {
  expect(sendFlags(["--text", "x", "--as", "bot"]).ok).toBeFalse();
  const calls: string[][] = [];
  const slow: CliRun = async (args) => { calls.push([...args]); return { code: null, stdout: "", stderr: "timeout" }; };
  expect(await send(slow, "send", ["--channel", CHAT, "--text", "hi"])).toBeNull();
  expect(process.exitCode).toBe(3);
  expect(calls).toHaveLength(1);
  process.exitCode = 0;
  expect(await send(slow, "send", ["--channel", CHAT, "--text", "hi", "--dry-run"])).toBeNull();
  expect(calls).toHaveLength(1);
  process.exitCode = 0;
});

test("slack · the runner reads the token from its file, sends it only as a header, and maps 429", async () => {
  const dir = tempDir("slack-token-");
  const file = join(dir, "slack-token");
  writeFileSync(file, "xoxp-fake-token\n", { mode: 0o600 });
  const seen: { url: string; auth: string | null; body: string }[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({ url: String(url), auth: new Headers(init?.headers).get("authorization"), body: String(init?.body) });
    if (seen.length === 2) return new Response("", { status: 429, headers: { "retry-after": "7" } });
    return new Response(JSON.stringify({ ok: true, user_id: ME }), { status: 200 });
  }) as typeof fetch;
  const run = slackRunner(file, fake);
  expect((await run(["auth.test"])).code).toBe(0);
  expect(seen[0]).toEqual({ url: "https://slack.com/api/auth.test", auth: "Bearer xoxp-fake-token", body: "" });
  const limited = await run(["conversations.history", "channel=" + CHAT]);
  expect(limited.code).toBe(1);
  expect(JSON.parse(limited.stdout)).toEqual({ ok: false, error: "ratelimited", retry_after: 7 });
  expect(seen[1]!.body).toBe("channel=" + CHAT);
  expect((await run(["../../etc/passwd"])).code).toBe(2);
});
