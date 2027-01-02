// What must stay as it is for somebody who already uses on-call with Lark, while other chat apps learn to do without it.
// A change that breaks one of these changes what those people have: do not adjust the expectation to make it pass.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import saved from "./fixtures/oncall-0.79.json";
import { bar } from "../src/platforms/lark/oncall-bar.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { openAsks } from "../src/platforms/lark/oncall-ask.ts";
import { loginItem } from "../src/platforms/lark/oncall-cli.ts";
import { active } from "../src/platforms/lark/oncall-mandate.ts";
import { choice, notices } from "../src/platforms/lark/notify.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { WechatApi, WechatDesk } from "../src/platforms/oncall-wechat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", WX = "wxid_me0001", MIN = 60_000, START = new Date(2026, 11, 24, 12).getTime(), before = process.env.OCS_HOME;
let desk: Desk, wechat: WechatDesk, calls: string[], signedIn: boolean, said: object[], wrote: object[], clock: number;
const pass = (ms: number) => { clock += ms; setSystemTime(clock); };
const two = (n: number) => String(n).padStart(2, "0");
/** As lark-cli prints it: local time, to the minute. */
const minute = (at: number) => { const d = new Date(at); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };
const message = (chat: string, id: string, by: string, content: string) => ({ chat_id: chat, message_id: id, msg_type: "text", content, create_time: minute(clock), sender: { id: by, name: "Other", sender_type: "user" } });
/** Its times and made-up IDs differ from run to run. */
const plain = (args: readonly string[]) => args.join(" ").replace(/\d{4}-\d\d-\d\dT[\d:]+Z/g, "<time>").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "<id>");

const LOOK = [
  "auth status",
  "im +chat-messages-list --user-id ou_me --order desc --page-size 10 --no-reactions --as user --format json",
  'im reactions list --params {"message_id":"om_ask1","page_size":50} --as user --format json',
];
const read = (chat: string) => "im +chat-messages-list --chat-id " + chat + " --start <time> --order desc --page-size 50 --no-reactions --as user --format json";
const ROUNDS = [
  read("oc_lin"), read("oc_launch"), read("oc_lin"),
  read("oc_lin"), read("oc_launch"), read("oc_lin"), "auth status", "im +messages-send --as user --chat-id oc_lin --text It is out --idempotency-key <id> --format json",
  read("oc_lin"), read("oc_launch"),
];

/** A store in the form 0.79 writes, with made-up content, opened by the code of today. */
function open(what: typeof saved): void {
  const dir = join(tempDir("existing-"), "oncall"), fill = (d: Desk, rows: object) => { for (const [k, v] of Object.entries(rows)) d.set(k, v); };
  mkdirSync(dir, { recursive: true });
  const api = new OncallApi();
  api.identity = () => { calls.push("auth status"); if (!signedIn) throw Error("Sign in to Lark"); return ME; };
  api.run = (async (args: readonly string[]) => {
    calls.push(plain(args));
    const ok = (data: object) => ({ code: 0, stderr: "", stdout: JSON.stringify({ ok: true, data }) });
    if (!signedIn) return { code: 1, stderr: "", stdout: JSON.stringify({ ok: false, error: { type: "auth", message: "expired" } }) };
    if (args[1] === "reactions") return ok({ items: [], has_more: false });
    if (args[1] !== "+chat-messages-list") return ok({ message_id: "om_sent" });
    const chat = args.includes("--user-id") ? "oc_self" : args[args.indexOf("--chat-id") + 1];
    return ok({ messages: chat === "oc_self" ? [{ ...message("oc_self", "om_note", ME, "hello"), create_time: "2026-12-23 09:00" }] : said.filter((m) => (m as { chat_id: string }).chat_id === chat), has_more: false });
  }) as typeof api.run;
  desk = new Desk(api, dir);
  fill(desk, what.oncall);
  desk.exec = async () => null;
  desk.present = async () => false;
  const runs = new Set<string>();
  desk.agent = (...a: string[]) => {
    if (a[0] === "cancel") return {};
    const id = a[0] === "result" || a[0] === "status" ? a[1]! : a[a.indexOf("--run-id") + 1]!;
    if (a[0] === "spawn" || a[0] === "resume") { runs.add(id); return { id }; }
    return { id, host: "codex", session: "s", state: "ended", code: 0, residual: false, cancel: 0, reply: JSON.stringify({ reply: "It is out" }) };
  };
  wechat = new WechatDesk(new WechatApi("wechat-use", async (args) => ({ code: 0, stderr: "", stdout: JSON.stringify({ meta: {}, rows: args[0] === "history" ? wrote : [] }) }), (chat) => ({ expected_account: WX, resolved_wxid: chat }), 1), join(dir, "wechat"));
  fill(wechat, what.wechat);
  wechat.main = desk;
  wechat.exec = desk.exec;
  desk.others.push(wechat);
}
beforeEach(() => {
  process.env.OCS_HOME = tempDir("existing-ocs-");
  calls = []; said = []; wrote = []; signedIn = true;
  clock = START; setSystemTime(clock);
  open(saved);
});
afterEach(() => { desk.db.close(); wechat.db.close(); setSystemTime(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("the login item is the same, byte for byte", () => {
  const at = { cwd: "/Users/me/work", path: "/usr/bin:/bin", dir: "/Users/me/.shikigami/oncall" }, run = "/Users/me/.local/bin/shikigami";
  const item = (argv: string) => '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><!-- Shikigami oncall --><key>Label</key><string>com.leeguooooo.shikigami.oncall</string><key>ProgramArguments</key><array>' + argv +
    "</array><key>WorkingDirectory</key><string>/Users/me/work</string><key>EnvironmentVariables</key><dict><key>PATH</key><string>/usr/bin:/bin</string><key>SHIKIGAMI_HOME</key><string>/Users/me/.shikigami</string></dict><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer><key>StandardErrorPath</key><string>/Users/me/.shikigami/oncall/error.log</string></dict></plist>";
  expect(loginItem([run, "lark", "oncall", "serve"], at)).toBe(item("<string>" + run + "</string><string>lark</string><string>oncall</string><string>serve</string>"));
  expect(loginItem([run, "lark", "oncall", "supervise", "/opt/a&b/rex"], at)).toBe(item("<string>" + run + "</string><string>lark</string><string>oncall</string><string>supervise</string><string>/opt/a&amp;b/rex</string>"));
});

test("what was covered, paused, tried out, asked, trusted and allowed is still there", () => {
  const s = desk.status(), names = (x: { name?: string }[]) => x.map((t) => t.name);
  expect([names(s.coverage.people), names(s.coverage.groups), s.excluded]).toEqual([["小林"], ["上线群"], ["oc_gu"]]);
  expect(s).toMatchObject({ trial: null, trusted: [{ id: "ou_lin", name: "小林" }] });
  expect(openAsks(desk).map((a) => a.id)).toEqual(["a1"]);
  expect(active(desk, clock).map((m) => m.id)).toEqual(["m1"]);
  expect(choice(desk)).toMatchObject({ fault: "list", lark: true, from: 22, to: 8 });
  expect(names(wechat.status().coverage.people)).toEqual(["小周"]);
  expect(wechat.trial()).toBeTrue();
  expect(bar(desk, false)).toMatchObject({ people: 2, groups: 1 });
});

async function threeRounds() {
  said = [message("oc_lin", "om_q", "ou_lin", "Is the build out?")];
  await desk.attend();
  const looked = calls.splice(0);
  for (let i = 0; i < 3; i++) { await desk.tick(); pass(2_000); }
  expect(looked).toEqual(LOOK);
}

test("with a recently covered group the calls stay in order and a reply goes out once", async () => {
  const plan = desk.plan();
  plan.targets.oc_launch!.since = clock - MIN;
  desk.set("plan", plan);
  await threeRounds();
  expect(calls).toEqual(ROUNDS);
}, 30_000);

test("the quiet group from 0.79 waits between reads while the direct chat gets one reply", async () => {
  await threeRounds();
  expect(calls).toEqual([
    read("oc_lin"), read("oc_launch"), read("oc_lin"),
    read("oc_lin"), read("oc_lin"), "auth status", "im +messages-send --as user --chat-id oc_lin --text It is out --idempotency-key <id> --format json",
    read("oc_lin"),
  ]);
  calls = [];
  pass(START + 20_000 - clock);
  await desk.tick();
  expect(calls).toEqual([read("oc_lin"), read("oc_launch")]);
}, 30_000);

test("a Lark sign-in that ran out is a fault, not somebody who does without Lark", async () => {
  signedIn = false;
  pass(2 * MIN);
  await expect(desk.attend()).rejects.toThrow();
  await expect(desk.tick()).rejects.toThrow();
  expect(desk.plan().owner).toBe(ME);
  expect(Object.keys(desk.plan().targets)).toEqual(["oc_lin", "oc_launch"]);
});

test("somebody with both apps is told about WeChat through Lark while away", async () => {
  wechat.set("trial", null);
  wrote = [{ server_id: 31, server_id_str: "31", create_time: Math.ceil(clock / 1000), display_text: "[图片]", message_kind: "image", sender_wxid: "wxid_zhou1", sender_is_self: false }];
  await wechat.round(desk);
  calls = [];
  desk.set("notify", null);
  await desk.alerts();
  expect(notices(desk)).toMatchObject([{ id: "chat:wechat:wxid_zhou1", tier: "fault", to: "lark", title: "微信 小周" }]);
  expect(calls.filter((c) => c.includes("+messages-send"))).toHaveLength(1);
  expect(calls.find((c) => c.includes("+messages-send"))).toContain("--user-id " + ME);
});
