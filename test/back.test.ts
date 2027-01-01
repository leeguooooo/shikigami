// Signing in to a chat app again from a phone: only the account from before, with programs that are made up.
import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { AppTrouble } from "../src/platforms/app-trouble.ts";
import { backWords } from "../src/platforms/back.ts";
import { DingtalkSignIn, pageOf } from "../src/platforms/dingtalk/signin.ts";
import { AppSession, PROTOCOL } from "../src/platforms/lark/oncall-app.ts";
import { LarkSignIn } from "../src/platforms/lark/lark-signin.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { DingtalkApi, DingtalkDesk } from "../src/platforms/oncall-dingtalk.ts";
import { Pairing } from "../src/platforms/oncall-whatsapp-pair.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const w = backWords.en, tick = () => Bun.sleep(5);
type Run = { args: string[]; killed: boolean; says(t: string): void; ends(code: number): void };
let runs: Run[], left: number;
const start = (args: string[]): ChildProcess => {
  const child = Object.assign(new EventEmitter(), { stderr: new PassThrough(), kill: () => { run.killed = true; return true; } }) as unknown as ChildProcess;
  const run: Run = { args, killed: false, says: (t) => { (child.stderr as PassThrough).write(t); }, ends: (code) => { child.emit("close", code); } };
  runs.push(run);
  return child;
};
beforeEach(() => { runs = []; left = 0; });

test("Lark: a link for the phone; another account is signed out again and refused; without an app from before nothing is begun", async () => {
  let plan = true, app = true, other = true;
  const s = new LarkSignIn({ had: () => plan, ready: () => false, take: async () => (other ? "other" : undefined), granted: () => {} }, { here: () => true, install: async () => undefined, hasApp: () => app, start, leave: () => { left++; } });
  for (const [p, a] of [[false, true], [true, false]] as const) { plan = p; app = a; expect(await s.back("begin", "en")).toEqual({ done: false, next: "again", text: w.mac }); }
  expect(runs).toHaveLength(0);
  plan = app = true;
  expect(await s.back("begin", "en")).toEqual({ done: false, next: "wait", text: w.opening });
  await tick();
  runs[0]!.says("https://accounts.larksuite.com/oauth/v1/device/verify?user_code=CCCC\n"); await tick();
  expect(await s.back("wait", "en")).toEqual({ done: false, next: "wait", text: w.lark, link: { url: "https://accounts.larksuite.com/oauth/v1/device/verify?user_code=CCCC", label: w.open } });
  runs[0]!.ends(0); await tick();
  expect(await s.back("wait", "en")).toMatchObject({ done: false, next: "again", text: w.other });
  expect(left).toBe(1);
  other = false;
  await s.back("begin", "en"); await tick(); runs[1]!.ends(0); await tick();
  expect(await s.back("wait", "en")).toMatchObject({ done: true });
  expect(left).toBe(1);
  await s.back("begin", "en"); await tick(); await s.back("stop", "en");
  expect(runs[2]!.killed).toBeTrue();
});

test("DingTalk: signs in to the organization from before on a page of DingTalk's; another one or another user is refused", async () => {
  let who: string | undefined, ready = 0, owner: string | undefined = "ding1:u1";
  const s = new DingtalkSignIn(() => { ready++; }, { here: () => true, program: async () => ({ bin: "/made-up/dws" }), start: (_, args) => start(args) });
  const from = { owner: () => owner, same: () => { if (who === undefined) throw Error("nobody"); return who === owner; }, leave: async () => { left++; } };
  const go = async () => { await s.back("begin", "en", from); await tick(); return runs.at(-1)!; }, now = () => s.back("wait", "en", from);
  let r = await go();
  expect(r.args).toEqual(["auth", "login", "--device", "--no-browser", "--profile", "ding1:u1", "--format", "json"]);
  r.says("  https://login.dingtalk.com/device?user_code=AB-1&x=2\n"); await tick();
  expect(await now()).toEqual({ done: false, next: "wait", text: w.dingtalk, code: "AB-1", link: { url: "https://login.dingtalk.com/device?user_code=AB-1&x=2", label: w.open } });
  who = "ding1:u1"; r.ends(0);
  expect(await now()).toMatchObject({ done: true });
  expect(ready).toBe(1);
  r = await go(); who = "ding1:u2"; r.ends(0); await tick();
  expect(await now()).toEqual({ done: false, next: "again", text: w.other });
  expect([ready, left]).toEqual([1, 1]);
  r = await go(); r.says("The authorized organization ding2 does not match the target organization ding1."); await tick(); r.ends(1);
  expect((await now()).text).toBe(w.other);
  // dws forgot the user, and is asked for the organization alone.
  r = await go(); r.says('profile "ding1:u1" not found'); await tick(); r.ends(1); await tick();
  expect(runs.at(-1)!.args).toContain("ding1");
  owner = undefined;
  const had = runs.length;
  expect((await s.back("begin", "en", from)).text).toBe(w.mac);
  expect(runs).toHaveLength(had);
  expect(pageOf("https://evil.example/?user_code=AB-1 \nhttps://dingtalk.com.evil.example/?user_code=AB-1 \n")).toBeUndefined();
});

test("WhatsApp: a code for the number from before, and the messages stay when it does not work out", async () => {
  let linked: boolean | undefined = false, cleared = 0, owner = "15550001111@s.whatsapp.net", same = true;
  const numbers: (string | undefined)[] = [];
  const p = new Pairing({ lacks: () => undefined, program: async () => ({ bin: "wacli" }), linked: async () => linked, clear: () => { cleared++; }, leave: async () => { left++; }, start: (_, phone) => { numbers.push(phone); return start([]); } });
  const from = { owner: () => owner, same: () => same }, now = () => p.back("wait", "en", from);
  await p.back("begin", "en", from); await tick();
  expect([numbers, left]).toEqual([["15550001111"], 1]); // what WhatsApp ended is let go of first
  runs[0]!.says(JSON.stringify({ event: "pair_code", data: { phone: "15550001111", code: "ABCD-1234" } }) + "\n"); await tick();
  expect(await now()).toEqual({ done: false, next: "wait", text: w.whatsapp, code: "ABCD-1234" });
  runs[0]!.ends(1); await tick();
  expect(await now()).toMatchObject({ done: false, next: "again" });
  expect(cleared).toBe(0);
  await p.back("begin", "en", from); await tick();
  linked = true;
  runs[1]!.says(JSON.stringify({ event: "connected" }) + "\n"); await tick();
  expect(await now()).toMatchObject({ done: true });
  runs[1]!.ends(0); await tick();
  same = false; linked = false;
  await p.back("begin", "en", from); await tick();
  linked = true;
  runs[2]!.says(JSON.stringify({ event: "connected" }) + "\n"); await tick();
  expect((await now()).text).toBe(w.other);
  expect(runs[2]!.killed).toBeTrue();
  owner = "123456@lid"; // no number is known
  expect((await p.back("begin", "en", from)).text).toBe(w.mac);
  expect(numbers).toHaveLength(3);
});

let main: Desk | undefined, side: DingtalkDesk | undefined;
afterEach(() => { main?.db.close(); side?.db.close(); main = side = undefined; });

test("while a phone signs in, another account neither starts over nor loses what is set up", () => {
  let who = "ding1:u1";
  const api = new DingtalkApi(async () => ({ code: 0, stdout: "{}", stderr: "" }), () => ({ code: 0, stdout: JSON.stringify({ profiles: [{ corpId: who.split(":")[0], userId: who.split(":")[1], isCurrent: true }] }), stderr: "" }));
  side = new DingtalkDesk(api, tempDir("back-ding-"));
  side.ready();
  const epoch = side.plan().epoch;
  side.sameOnly(true);
  who = "ding1:u2";
  expect(() => side!.ready()).toThrow(AppTrouble);
  expect(side.plan()).toMatchObject({ owner: "ding1:u1", epoch });
  who = "ding1:u1";
  side.ready();
  expect(side.plan().epoch).toBe(epoch);
  side.sameOnly(false);
  who = "ding1:u2";
  side.ready();
  expect(side.plan().owner).toBe("ding1:u2");
});

test("only the app on this Mac asks for it, and only for an app that was connected and is signed out", async () => {
  main = new Desk(new OncallApi(), tempDir("back-"));
  const got: string[] = [];
  let state: "signin" | "ready" = "ready";
  const join = { where: () => ({ live: true, about: "" }), connect: async () => ({ done: false, text: "" }), disconnect: async () => ({ done: false, text: "" }) };
  side = new DingtalkDesk(new DingtalkApi(async () => ({ code: 0, stdout: "{}", stderr: "" }), () => ({ code: 0, stdout: JSON.stringify({ profiles: [{ corpId: "ding1", userId: "u1", isCurrent: true }] }), stderr: "" })), tempDir("back-ding-"));
  side.ready();
  main.others.push(side);
  const s = new AppSession(main, { now: Date.now, mayAct: async () => true, run: async () => "", running: () => true, touched: () => {}, tabs: () => ({}), hasRex: () => false, sessions: () => { throw Error("none"); },
    apps: async () => [{ app: "dingtalk", state }],
    join: { dingtalk: { ...join, back: async (f) => { got.push(f); return { done: false, text: "x", next: "wait" }; } }, slack: join } });
  const hello = (m: object) => s.handle(JSON.stringify({ id: 1, do: "hello", protocol: PROTOCOL, locale: "en", ...m }));
  const send = (m: object) => s.handle(JSON.stringify({ id: 1, do: "join", step: "back", app: "dingtalk", field: "begin", ...m }));
  for (const m of [{}, { people: true, far: true }]) { await hello(m); expect(await send({})).toMatchObject({ error: "unknown" }); }
  await hello({ people: true });
  await s.lookAtApps();
  expect(await send({})).toMatchObject({ error: "gone" });
  state = "signin";
  await s.lookAtApps();
  expect(await send({ app: "slack" })).toMatchObject({ error: "unknown" });
  expect(await send({ field: "agree" })).toMatchObject({ error: "unknown" });
  expect(await send({})).toMatchObject({ ok: { next: "wait" } });
  expect(await send({ field: "wait" })).toMatchObject({ ok: { next: "wait" } });
  expect(got).toEqual(["begin", "wait"]);
});
