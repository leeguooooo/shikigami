// Telegram through the chat contract. The fake prints the rows gramjs.ts prints (TelegramRow); ids and text are made up.
import { expect, test } from "bun:test";
import { runChatContract } from "./chat-contract";
import { TELEGRAM_CHAT, telegramJson, type TelegramRow } from "../../src/platforms/telegram/chat.ts";
import { send, sendFlags } from "../../src/platforms/telegram/cli.ts";
import { rowFromGram, telegramRunner } from "../../src/platforms/telegram/gramjs.ts";
import type { CliResult, CliRun } from "../../src/platforms/types.ts";
import { pollOnce, registerWatch, type PollDeps } from "../../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
import { join } from "node:path";
import { writeFileSync } from "node:fs";

autoCleanupTempDirs();
const GROUP = "-1001234567890";
const DM = "777000111";
const ME = "555000111";
const T0 = 1797829600;
const row = (id: number, date: number, text: string, over: Partial<TelegramRow> = {}): TelegramRow =>
  ({ id, date, text, out: false, sender: { id: "222000333", name: "Ann" }, reply_to: null, service: false, ...over });
const group = [
  row(40, T0 - 30, "joined", { service: true }),
  row(41, T0, "question?", { out: true, sender: { id: ME, name: "Me" } }),
  row(42, T0 + 5, "unrelated"),
  row(43, T0 + 9, "answer", { reply_to: 41 }),
];
const direct = [
  row(10, T0, "ping?", { out: true, sender: { id: ME, name: "Me" } }),
  row(11, T0 + 3, "pong"),
];
const ok = (value: unknown): CliResult => ({ code: 0, stdout: JSON.stringify(value), stderr: "" });

function fakeTelegram() {
  let out = false;
  const calls: string[][] = [];
  const run: CliRun = async (args) => {
    calls.push([...args]);
    if (out) return { code: 1, stdout: JSON.stringify({ error: "AUTH_KEY_UNREGISTERED", message: "signed out" }), stderr: "" };
    const [op, chat, ...rest] = args;
    const list = chat === DM ? direct : group;
    switch (op) {
      case "me": return ok({ id: ME });
      case "info": return ok({ chat, kind: chat === DM ? "user" : "channel" });
      case "history": return ok({ messages: list.filter((m) => m.date > Number(rest[0])), more: false });
      case "get": return ok({ messages: list.filter((m) => rest.includes(String(m.id))) });
      case "send": return ok({ chat, message: row(chat === DM ? 12 : 44, T0 + 20, rest[0]!, { out: true, sender: { id: ME } }) });
    }
    throw Error("unexpected " + args.join(" "));
  };
  return { run, calls, logout: () => { out = true; } };
}

runChatContract("telegram", () => {
  const f = fakeTelegram();
  return { platform: TELEGRAM_CHAT, run: f.run, sent: { id: GROUP + "/41", chat: GROUP, position: 41, at: T0 * 1000 },
    reply: GROUP + "/43", self: ME, logout: f.logout };
});

const noteText = { replied: (n: string, o: string) => n + " -> " + o, replyHint: "Reply:", quoted: "Quoted:", onlyLark: "Only.", stop: (o: string) => "Stop " + o, ended: "Ended." };

test("telegram · in a direct message the other side's next message wakes once", async () => {
  const env = { OCS_HOME: tempDir("ocs-tg-") };
  registerWatch({ id: DM + "/10", chat: DM, as: "user", owner: "claude-0a1b2c3d", ttlMs: 3_600_000, chatWide: false, position: 10 }, env, T0 * 1000, TELEGRAM_CHAT);
  const woken: string[] = [];
  const deps: PollDeps = { env, run: fakeTelegram().run, platform: TELEGRAM_CHAT, now: () => T0 * 1000 + 60_000, log: () => {}, text: noteText,
    selfIds: { user: ME }, deliver: async (_o, note) => { woken.push(note); return 0; } };
  for (let i = 0; i < 3; i++) await pollOnce(deps);
  expect(woken).toHaveLength(1);
  expect(woken[0]).toMatch(/^Ann \(\d\d-\d\d \d\d:\d\d\) -> /);
  expect(woken[0]).toContain("pong");
});

test("telegram · send and reply: one call each, reply quotes the message in its own chat", async () => {
  const f = fakeTelegram();
  expect(await send(f.run, "send", ["--chat", GROUP, "--text", "deploy done?"])).toEqual({ id: GROUP + "/44", chat: GROUP, as: "user", position: 44, thread: null });
  expect(await send(f.run, "reply", ["--reply-to", GROUP + "/43", "--text", "thanks"])).toMatchObject({ id: GROUP + "/44" });
  expect(f.calls.filter((c) => c[0] === "send")).toEqual([["send", GROUP, "deploy done?"], ["send", GROUP, "thanks", "43"]]);
  expect(sendFlags(["--chat", GROUP, "--as", "bot"]).ok).toBeFalse();
  expect(await send(f.run, "send", ["--chat", "not a chat", "--text", "x"])).toBeNull();
  expect(process.exitCode).toBe(2);
  process.exitCode = 0;
});

test("telegram · a send without an answer from Telegram is unknown and never repeated", async () => {
  for (const result of [{ code: null, stdout: "", stderr: "timeout" }, { code: 1, stdout: JSON.stringify({ error: "", message: "socket closed" }), stderr: "" }]) {
    const calls: string[][] = [];
    const broken: CliRun = async (args) => { calls.push([...args]); return result; };
    expect(await send(broken, "send", ["--chat", GROUP, "--text", "hi"])).toBeNull();
    expect(process.exitCode).toBe(3);
    expect(calls).toHaveLength(1);
    process.exitCode = 0;
  }
  const refused: CliRun = async () => ({ code: 1, stdout: JSON.stringify({ error: "CHAT_WRITE_FORBIDDEN", message: "no" }), stderr: "" });
  expect(await send(refused, "send", ["--chat", GROUP, "--text", "hi"])).toBeNull();
  expect(process.exitCode).toBe(1);
  process.exitCode = 0;
});

test("telegram · GramJS messages become rows; a forum topic's root is not a quote", () => {
  const big = { toString: () => "222000333" };
  expect(rowFromGram({ id: 43, date: T0, message: "answer", senderId: big, sender: { firstName: "Ann", lastName: "Lee" }, replyTo: { replyToMsgId: 41 } }))
    .toEqual({ id: 43, date: T0, text: "answer", out: false, sender: { id: "222000333", name: "Ann Lee", bot: false }, reply_to: 41, service: false });
  expect(rowFromGram({ id: 50, replyTo: { replyToMsgId: 7, forumTopic: true } }).reply_to).toBeNull();
  expect(rowFromGram({ id: 51, replyTo: { replyToMsgId: 41, forumTopic: true, replyToTopId: 7 } }).reply_to).toBe(41);
  expect(rowFromGram({ id: 52, className: "MessageService" }).service).toBeTrue();
});

test("telegram · no session file or an unreadable one is an auth error, and a send through it is a plain failure", async () => {
  const r = telegramJson(await telegramRunner(join(tempDir("tg-none-"), "telegram.json"))(["me"]));
  expect(r.ok).toBeFalse();
  if (!r.ok) expect(r.error.auth).toBeTrue();
  const bad = join(tempDir("tg-bad-"), "telegram.json");
  writeFileSync(bad, JSON.stringify({ apiId: 1, apiHash: "0".repeat(32), session: "not-a-session" }));
  const b = telegramJson(await telegramRunner(bad)(["me"]));
  expect(!b.ok && b.error.auth && b.error.subtype).toBe("session_invalid");
  expect(await send(telegramRunner(bad), "send", ["--chat", GROUP, "--text", "hi"])).toBeNull();
  expect(process.exitCode).toBe(1);
  process.exitCode = 0;
  const f = fakeTelegram();
  f.logout();
  const listed = await TELEGRAM_CHAT.source(f.run).listChat("user", GROUP, new Date(T0 * 1000).toISOString());
  expect(listed.ok || listed.error.auth).toBeTrue();
});
