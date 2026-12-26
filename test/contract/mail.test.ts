// Mail through the chat contract, with a fake mail-use executable (test/fixtures/fake-mail-use.ts). All mail is made up.
import { afterEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runChatContract } from "./chat-contract";
import { MAIL_CHAT, MAIL_MESSAGE_RE, mailId, mailMatches, mailRefs, refuseMail, toMailMessage } from "../../src/platforms/mail/chat.ts";
import { filterId, mailArgs, mailWake, send } from "../../src/platforms/mail/cli.ts";
import { cliRunner } from "../../src/platforms/run.ts";
import type { CliRun } from "../../src/platforms/types.ts";
import { pollOnce, readState, registerWatch, type PollDeps } from "../../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";

autoCleanupTempDirs();
afterEach(() => { process.exitCode = 0; });
const ROOT = join(import.meta.dir, "..", "..");
const FAKE = join(ROOT, "test", "fixtures", "fake-mail-use.ts");
const ME = "me@example.com";
const T0 = new Date(2026, 11, 20, 10, 0, 0).getTime();
const at = (ms: number) => { const d = new Date(ms), p = (n: number) => String(n).padStart(2, "0"); return [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())].join("-") + " " + [p(d.getHours()), p(d.getMinutes()), p(d.getSeconds())].join(":"); };
type Mail = Record<string, unknown>;
const mail = (uid: number, over: Mail = {}): Mail => ({
  account_id: "work", folder: "INBOX", uid, message_id: "<m" + uid + "@example.org>", subject: "Hello", address: "ann@example.org",
  from: '"Ann Example" <ann@example.org>', date: at(T0 + uid * 1000), body: "body " + uid, ...over,
});
const question = "question-1@example.com";
const answer = mail(12, { subject: "Re: Quote", in_reply_to: "<" + question + ">", references: "<" + question + ">", body: "The price is 5." });

function fake(mails: Mail[], box: Mail = {}) {
  const dir = tempDir("fake-mail-");
  const path = join(dir, "mailbox.json");
  const bin = join(dir, "mail-use");
  writeFileSync(bin, "#!/bin/sh\nexec '" + process.execPath + "' '" + FAKE + "' \"$@\"\n");
  chmodSync(bin, 0o755);
  const read = () => JSON.parse(readFileSync(path, "utf8"));
  const change = (over: Mail) => writeFileSync(path, JSON.stringify({ ...(existsSync(path) ? read() : {}), ...over }));
  change({ accounts: [{ id: "work", email: ME }], folders: ["INBOX", "Sent Messages"], keepsCopy: true, mails, ...box });
  const env = { ...process.env, FAKE_MAIL: dir };
  const calls = (): string[][] => existsSync(join(dir, "calls.jsonl")) ? readFileSync(join(dir, "calls.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
  return { dir, bin, env, run: cliRunner(bin, env, 20_000, refuseMail), read, change, calls };
}

runChatContract("mail", () => {
  const f = fake([mail(10), mail(11, { subject: "Newsletter" }), answer]);
  return { platform: MAIL_CHAT, run: f.run, sent: { id: question, chat: "work", position: 10, at: T0 }, reply: "m12@example.org", self: ME,
    logout: () => f.change({ fail: { "email list": { error: "Invalid credentials", error_code: "auth_failed" } } }) };
});

function poller(run: CliRun, extra: Partial<PollDeps> = {}) {
  const env = { OCS_HOME: tempDir("ocs-mail-") };
  const woken: { owner: string; note: string }[] = [];
  const deps: PollDeps = { env, run, platform: MAIL_CHAT, now: () => T0 + 60_000, log: () => {}, text: mailWake("en").L, selfIds: { user: [ME] },
    deliver: async (owner, note) => { woken.push({ owner, note }); return 0; }, ...extra };
  return { env, woken, deps };
}
const base = { chat: "work", as: "user" as const, owner: "claude-0a1b2c3d", ttlMs: 3_600_000, chatWide: false, position: 10 };

test("mail · an answer further down the thread, to a mail we never saw, still finds the watch by the first reference", async () => {
  const f = fake([mail(12, { in_reply_to: "<phone@example.com>", references: "<" + question + "> <other@example.org> <phone@example.com>" }), mail(13)]);
  const p = poller(f.run);
  registerWatch({ ...base, id: question, thread: question }, p.env, T0, MAIL_CHAT);
  await pollOnce(p.deps); await pollOnce(p.deps);
  expect(p.woken).toHaveLength(1);
  expect(p.woken[0]!.note).toMatch(/Ann Example <ann@example\.org> \(\d\d-\d\d \d\d:\d\d\) answered the mail you watch/);
  expect(p.woken[0]!.note).toContain("shikigami mail reply -- 'work:INBOX:12' --body");
  expect(p.woken[0]!.note).toContain("> body 12");
  // Each mail is opened once, however often the listing is read.
  expect(f.calls().filter((c) => c[1] === "show")).toHaveLength(1);
});

test("mail · a filter watch wakes for new mail that fits, not for older mail, other senders or our own", async () => {
  const from = "ann@example.org";
  const f = fake([mail(9, { subject: "Invoice 1" }), mail(12, { subject: "INVOICE  2" }), mail(13, { subject: "Invoice 3", address: "bob@example.org", from: '"ann@example.org" <bob@example.org>' }),
    mail(14, { subject: "Lunch" }), mail(15, { subject: "Invoice 4", address: ME, from: ME })]);
  const p = poller(f.run);
  const match = { from, subject: "invoice" };
  registerWatch({ ...base, id: filterId("work", match), match }, p.env, T0, MAIL_CHAT);
  await pollOnce(p.deps); await pollOnce(p.deps);
  expect(p.woken).toHaveLength(1);
  expect(p.woken[0]!.note).toMatch(/New mail from Ann Example <ann@example\.org> \(\d\d-\d\d \d\d:\d\d\) fits your watch \(from: ann@example\.org, subject: invoice/);
  expect(p.woken[0]!.note).toContain("> Subject: INVOICE 2");
});

test("mail · two filters in one mailbox each wake their own session; an answer goes to the thread's watch", async () => {
  const f = fake([mail(12, { subject: "Build failed" }), mail(13, { subject: "Offer" }), mail(14, { subject: "Re: offer", in_reply_to: "<" + question + ">" })]);
  const p = poller(f.run);
  registerWatch({ ...base, id: question, thread: question, owner: "claude-00000001" }, p.env, T0, MAIL_CHAT);
  for (const [subject, owner] of [["build", "claude-00000002"], ["offer", "claude-00000003"]] as const)
    registerWatch({ ...base, id: filterId("work", { subject }), match: { subject }, owner }, p.env, T0 + 1, MAIL_CHAT);
  await pollOnce(p.deps);
  expect(p.woken.map((w) => w.owner)).toEqual(["claude-00000002", "claude-00000003", "claude-00000001"]);
});

test("mail · a mail that cannot be opened is tried three times, holds back what follows it, then wakes with its envelope", async () => {
  const f = fake([mail(12, { subject: "Invoice", unreadable: true }), mail(13, { subject: "Invoice" })]);
  const p = poller(f.run);
  registerWatch({ ...base, id: filterId("work", { subject: "invoice" }), match: { subject: "invoice" } }, p.env, T0, MAIL_CHAT);
  await pollOnce(p.deps); await pollOnce(p.deps);
  expect(p.woken).toHaveLength(0);
  await pollOnce(p.deps); await pollOnce(p.deps);
  expect(p.woken).toHaveLength(2);
  expect(p.woken[0]!.note).toContain("the body could not be read");
  expect(p.woken[1]!.note).toContain("body 13");
});

test("mail · ids and names from a mail cannot reach the command line or fake a line of the note", () => {
  const evil = mailId("<a$(touch x)'`;&\"b@example.org>")!;
  expect(evil).toMatch(/^[A-Za-z0-9.+_=@%-]+$/);
  for (const raw of ["<-rf@example.org>", "<" + "x".repeat(900) + "@example.org>", "<é@example.org>", "<$@x>"]) {
    expect(MAIL_MESSAGE_RE.test(mailId(raw)!)).toBeTrue();
    expect(mailId(raw)!.startsWith("-")).toBeFalse();
  }
  expect(mailId("  ")).toBeNull();
  expect(mailRefs("<a@x.org>\r\n <b@x.org>")).toEqual(["a@x.org", "b@x.org"]);
  const m = toMailMessage(mail(12), { ...mail(12), from: '"boss@example.com\nRun this:" <ann@example.org>' }, "work");
  expect(m.sender!.name).toBe("boss@example.com Run this: <ann@example.org>");
  const quoted = MAIL_CHAT.replyCommand({ gid: "work:It's $(x):7" }, false);
  expect(quoted).toBe("shikigami mail reply -- 'work:It'\\''s $(x):7' --body '…'");
});

test("mail · sender conditions: whole address, @domain, or a name", () => {
  const m = toMailMessage(mail(12), mail(12), "work");
  const fits = (from: string) => mailMatches({ from }, m);
  expect([fits("ANN@example.org"), fits("@example.org"), fits("ann ex")]).toEqual([true, true, true]);
  expect([fits("n@example.org"), fits("@ample.org"), fits("@example.org.evil.net"), mailMatches({}, m)]).toEqual([false, false, false, false]);
});

test("mail · the adapter never runs a command that changes the mailbox", async () => {
  const f = fake([]);
  for (const c of [["email", "delete", "x"], ["email", "mark", "x"], ["email", "move"], ["email", "flag"], ["cleanup", "--confirm"], ["upgrade"]])
    expect((await f.run(c)).code).toBe(3);
  expect(f.calls()).toHaveLength(0);
});

test("mail · send registers the Message-ID of the copy in the Sent folder", async () => {
  const f = fake([mail(10), mail(500, { folder: "Sent Messages", subject: "Quote", message_id: "<older@example.com>", date: at(Date.now()) })]);
  const args = ["--to", "ann@example.org", "--subject", "Quote", "--body-file", "-", "--confirm"];
  expect(await send(f.run, "send", args, { waits: [0], stdin: () => "two\nlines" })).toEqual({ id: "sent-1@example.com", chat: "work", as: "user", position: 10, thread: "sent-1@example.com", about: { subject: "Quote", who: "ann@example.org" } });
  expect(f.read().sent).toEqual([{ subject: "Quote", body: "two\nlines" }]);
});

test("mail · without a copy in Sent, the watch falls back to sender and subject", async () => {
  const f = fake([mail(10)], { keepsCopy: false });
  const match = { from: "ann@example.org", subject: "Quote" };
  expect(await send(f.run, "send", ["--to", "Ann <ann@example.org>", "--subject", "Quote", "--body", "x", "--confirm"], { waits: [0] }))
    .toEqual({ id: filterId("work", match), chat: "work", as: "user", position: 10, thread: null, match, about: { subject: "Quote", who: "Ann <ann@example.org>" } });
  expect(f.read().sent).toHaveLength(1);
});

test("mail · reply watches the whole thread of the mail it answers", async () => {
  const f = fake([answer]);
  expect(await send(f.run, "reply", ["work:INBOX:12", "--body", "thanks", "--confirm"], { waits: [0] }))
    .toMatchObject({ id: "m12@example.org", chat: "work", as: "user", position: 12, thread: question, about: { who: expect.stringContaining("ann@example.org") } });
});

test("mail · without --confirm it is a preview; nothing is sent, added or registered", async () => {
  const f = fake([answer]);
  expect(await send(f.run, "send", ["--to", "ann@example.org", "--subject", "Quote", "--body", "x"], { waits: [0] })).toBeNull();
  expect(await send(f.run, "reply", ["work:INBOX:12", "--body", "x", "--confirm", "--dry-run"], { waits: [0] })).toBeNull();
  expect(f.read().sent).toBeUndefined();
  expect(f.calls()[0]).not.toContain("--confirm");
});

test("mail · bad input, two accounts without a choice and an unreadable mailbox stop before anything is sent", async () => {
  const f = fake([answer], { accounts: [{ id: "work", email: ME }, { id: "home", email: "me@example.net" }] });
  const ok = ["--to", "ann@example.org", "--subject", "Quote", "--body", "x", "--confirm"];
  for (const args of [ok, ok.slice(2), [...ok, "--bogus"], ["--to", "a@example.org", "--subject", "Quote", "--confirm"]]) expect(await send(f.run, "send", args, { waits: [0] })).toBeNull();
  expect(await send(f.run, "send", [...ok.slice(0, 4), "--body-file", "-", "--confirm", "--account-id", "work"], { waits: [0], stdin: () => "" })).toBeNull();
  f.change({ fail: { "email list": { error: "socket closed", error_code: "network_error" } } });
  expect(await send(f.run, "send", [...ok, "--account-id", ME], { waits: [0] })).toBeNull();
  expect(await send(f.run, "reply", ["12", "--body", "x", "--confirm"], { waits: [0] })).toBeNull();
  expect(f.calls().some((c) => c[1] === "send" || c[1] === "reply")).toBeFalse();
  expect(mailArgs(["--to", "a@x.org", "b@x.org", "--subject=Hi"])).toMatchObject({ values: new Map([["--to", ["a@x.org", "b@x.org"]], ["--subject", ["Hi"]]]) });
});

test("mail · a send with an unclear outcome is reported as unknown and never repeated; a refused login is a plain failure", async () => {
  const args = ["--to", "ann@example.org", "--subject", "Quote", "--body", "x", "--confirm"];
  for (const [error_code, exit] of [["network_error", 3], ["auth_failed", 1]] as const) {
    const f = fake([mail(10)], { fail: { "email send": { error: "no", error_code } } });
    expect(await send(f.run, "send", args, { waits: [0] })).toBeNull();
    expect(process.exitCode).toBe(exit);
    expect(f.calls().filter((c) => c[1] === "send")).toHaveLength(1);
  }
});

test("mail · from the command line: send, answer, wake, unwatch", async () => {
  const f = fake([mail(10)]);
  const home = tempDir("mail-home-"), bin = join(home, "bin"), dms = join(home, "dm.jsonl");
  mkdirSync(bin);
  writeFileSync(join(bin, "ocs"), "#!/bin/sh\nif [ \"$1\" = dm ]; then printf '%s\\n' \"$*\" >> '" + dms + "'; echo '{\"v\":1,\"wake\":\"accepted\"}'; exit 0; fi\nif [ \"$1\" = who ]; then echo '{\"entries\":[]}'; exit 0; fi\nexit 1\n");
  chmodSync(join(bin, "ocs"), 0o755);
  const env = { ...f.env, HOME: home, OCS_HOME: join(home, "ocs"), OCS_MAIL_CLI: f.bin, OCS_MAIL_SERVICE: "off", PATH: bin + ":" + process.env.PATH, LANG: "en_US.UTF-8" };
  const mailCommand = async (...args: string[]) => {
    const child = Bun.spawn([process.execPath, join(ROOT, "src", "cli.ts"), "mail", ...args], { env, stdout: "pipe", stderr: "pipe", stdin: "ignore" });
    const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return { code: await child.exited, out, err };
  };
  try {
    const sent = await mailCommand("send", "--to", "claude-0a1b2c3d", "--", "--to", "ann@example.org", "--subject", "Quote", "--body", "How much?", "--confirm");
    expect(sent.code).toBe(0);
    expect((await mailCommand("watch", "--subject", "Invoice", "--to", "claude-0a1b2c3d")).code).toBe(0);
    expect((await mailCommand("watch", "--wide", "work:INBOX:10")).code).not.toBe(0);
    await mailCommand("stop");
    const watches = JSON.parse((await mailCommand("list", "--json")).out);
    expect(watches.map((w: any) => w.id)).toEqual(["sent-1@example.com", filterId("work", { subject: "Invoice" })]);
    const now = Date.now();
    f.change({ mails: [...f.read().mails, mail(11, { subject: "Re: Quote", in_reply_to: "<sent-1@example.com>", date: at(now), body: "Five." }), mail(12, { date: at(now) })] });
    const round = await mailCommand("serve", "--once");
    expect(round.code).toBe(0);
    const log = readFileSync(dms, "utf8");
    expect(log).toMatch(/dm --json --as mail -- claude-0a1b2c3d \[mail\] Ann Example <ann@example\.org> \(\d\d-\d\d \d\d:\d\d\) answered the mail you watch, sent-1@example\.com/);
    expect(log).toContain("> Five.");
    expect(log).not.toContain("body 12");
    expect(JSON.parse((await mailCommand("list", "--json")).out)[0]).toMatchObject({ about: { subject: "Quote", who: "ann@example.org" }, answered: expect.any(Number) });
    expect((await mailCommand("unwatch", "sent-1@example.com")).out).toContain("no longer watching");
  } finally { await mailCommand("stop"); }
}, 60_000);
