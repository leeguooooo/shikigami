// WeChat through the chat contract. The rows have the shape wechat-use 1.19 prints for
// `history <chat> --json` ({meta, rows}, newest first), with made-up ids and text.
import { expect, test } from "bun:test";
import { runChatContract } from "./chat-contract";
import { WECHAT_CHAT, WECHAT_SELF, toWechatMessage } from "../../src/platforms/wechat/chat.ts";
import type { CliResult, CliRun } from "../../src/platforms/types.ts";
import { autoCleanupTempDirs } from "../tmp";

autoCleanupTempDirs();
const CHAT = "12345678901@chatroom";
const T0 = 1797829600;
const row = (id: string, t: number, extra: Record<string, unknown> = {}) => ({
  chat_display_name: "team", create_time: t, created_at: "2026-12-21 14:06:40", display_text: "text " + id, message_content: "text " + id,
  is_mentioned: false, local_id: t - T0, local_id_str: String(t - T0), local_type: 1, message_kind: "text", real_sender_id: "109",
  sender_display_name: "Alice", sender_is_self: false, sender_wxid: "wxid_alice0001", server_id: Number(id), server_id_str: id, ...extra,
});
const rows = [
  row("2328172313153960900", T0 + 3, { display_text: "answer", refer: { svr_id: "2328172313153960812", from_user: "wxid_me0001", display_name: "Me", content: "question?" } }),
  row("2328172313153960850", T0 + 2, { display_text: "unrelated" }),
  row("2328172313153960812", T0, { display_text: "question?", sender_is_self: true, sender_wxid: "wxid_me0001", sender_display_name: "Me" }),
];

runChatContract("wechat", () => {
  let out = false;
  const run: CliRun = async (args): Promise<CliResult> => {
    if (out) return { code: 1, stdout: "", stderr: "WeChat is not running; run wechat-use doctor" };
    if (args[0] === "history") return { code: 0, stdout: JSON.stringify({ meta: { order: "desc", status: "ok" }, rows }), stderr: "" };
    throw Error("unexpected " + args.join(" "));
  };
  return { platform: WECHAT_CHAT, run, sent: { id: "2328172313153960812", chat: CHAT, position: T0 * 1000, at: T0 * 1000 },
    reply: "2328172313153960900", self: WECHAT_SELF, logout: () => { out = true; } };
});

test("wechat · 19-digit ids keep every digit, also when the quote id is a JSON number", async () => {
  const raw = '{"meta":{},"rows":[{"server_id":2328172313153960999,"server_id_str":"2328172313153960999","create_time":${T0},"display_text":"re","sender_is_self":false,"sender_wxid":"wxid_alice0001","refer":{"svr_id":2328172313153960812}}]}';
  const run: CliRun = async () => ({ code: 0, stdout: raw.replace("${T0}", String(T0 + 9)), stderr: "" });
  const r = await WECHAT_CHAT.source(run).listChat("user", CHAT, new Date(T0 * 1000).toISOString());
  expect(r.ok && r.value.messages[0]!.reply_to).toBe("2328172313153960812");
  expect(r.ok && r.value.messages[0]!.message_id).toBe("2328172313153960999");
});

test("wechat · a full page walks back with --until and keeps every message once", async () => {
  const calls: string[][] = [];
  const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => row(String(2328172313153900000n + BigInt(from + i)), T0 + from + i)).reverse();
  const run: CliRun = async (args) => {
    calls.push([...args]);
    const until = args.indexOf("--until") >= 0 ? Number(args[args.indexOf("--until") + 1]) : null;
    const rows = until === null ? page(150, 200) : page(0, 160);
    return { code: 0, stdout: JSON.stringify({ meta: {}, rows }), stderr: "" };
  };
  const r = await WECHAT_CHAT.source(run).listChat("user", CHAT, new Date(T0 * 1000).toISOString());
  expect(calls.length).toBe(2);
  expect(calls[1]).toContain("--until");
  expect(r.ok && r.value.hasMore).toBe(false);
  expect(r.ok && r.value.messages.length).toBe(350);
});

test("wechat · own rows are marked, quotes become reply_to, recalls are deleted", () => {
  const mine = toWechatMessage(rows[2]!, CHAT)!;
  expect(mine.sender?.id).toBe(WECHAT_SELF);
  expect(toWechatMessage(rows[0]!, CHAT)!.reply_to).toBe("2328172313153960812");
  expect(toWechatMessage(row("2328172313153960999", T0, { message_kind: "recalled" }), CHAT)!.deleted).toBeTrue();
  expect(WECHAT_CHAT.capabilities.tasks).toBeFalse();
  expect(WECHAT_CHAT.ids.chat.test("wxid_abcd1234")).toBeTrue();
});


test("send: wechat-use 'submitted_unconfirmed' still finds the message in history, and never sends twice", async () => {
  const { send } = await import("../../src/platforms/wechat/cli.ts");
  const now = Math.floor(Date.now() / 1000);
  const calls: string[][] = [];
  const unconfirmed = { ok: false, sent: true, submitted: true, status: "submitted_unconfirmed", diagnostic: { wxid: "filehelper" } };
  const run: CliRun = async (args) => {
    calls.push([...args]);
    if (args[0] === "send") return { code: 3, stdout: JSON.stringify(unconfirmed), stderr: "" };
    if (args[0] === "history") return { code: 0, stdout: JSON.stringify({ meta: {}, rows: [row("2328172313150000001", now, { display_text: "hello", sender_is_self: true })] }), stderr: "" };
    return { code: 1, stdout: "", stderr: "unexpected" };
  };
  const sent = await send(run, "send", ["hello", "filehelper"]);
  expect(sent).toMatchObject({ id: "2328172313150000001", chat: "filehelper" });
  expect(calls.filter((c) => c[0] === "send").length).toBe(1);
  expect(process.exitCode).toBe(0);

  const failed: CliRun = async (args) => {
    calls.push([...args]);
    return { code: 3, stdout: JSON.stringify({ ok: false, sent: false, submitted: false }), stderr: "" };
  };
  calls.length = 0;
  expect(await send(failed, "send", ["hello", "filehelper"])).toBeNull();
  expect(calls.map((c) => c[0])).toEqual(["send"]);
  expect(process.exitCode).toBe(3);
  process.exitCode = 0;
}, 20000);


test("the wake note names send, since WeChat has no reply-to", () => {
  const { wechatWake } = require("../../src/platforms/wechat/cli.ts");
  for (const lang of ["en", "zh"] as const) {
    const line = wechatWake(lang).L.onlyLark as string;
    expect(line).toContain("shikigami wechat send");
    expect(line).not.toContain("wechat reply");
  }
});
