// Who left the company: how it is found out, and what follows. All names are invented.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { partyCommand } from "../src/platforms/lark/party/cli.ts";
import { joinParty } from "../src/platforms/lark/party/party.ts";
import { setTrait, traitsIn } from "../src/platforms/lark/card.ts";
import { unfit } from "../src/platforms/lark/cli.ts";
import { followups, note, type Followup } from "../src/platforms/lark/followup.ts";
import { background, concerned, facts, forget, know, whoLines } from "../src/platforms/lark/know.ts";
import { absent, checkLeft, leftIn, pointsTo, strands } from "../src/platforms/lark/left.ts";
import { OncallApi, Several } from "../src/platforms/lark/oncall-api.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { People, peopleView, type Contact } from "../src/platforms/lark/people-view.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", LIN = "ou_lin", GU = "ou_gu", LU = "ou_lu", HE = "ou_he", LIN2 = "ou_lin2", DAY = 86_400_000, NOW = new Date(2026, 11, 28, 12).getTime(), log = console.log;
const names: Record<string, string> = { [ME]: "我自己", [LIN]: "林知夏", [GU]: "顾言", [LU]: "陆小满", [HE]: "何川", [LIN2]: "林知夏" };
let desk: Desk, home: string, contacts: Contact[], gone: Set<string>, chatted: string[], calls: string[][], fail: boolean, ignores: boolean, told: string[], sent: string[], out: string[];
beforeEach(() => {
  out = []; console.log = (x: string) => { out.push(x); };
  gone = new Set(); chatted = []; calls = []; fail = ignores = false; told = []; sent = [];
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.get = async (...a: string[]) => {
    calls.push(a);
    const flag = (n: string) => a[a.indexOf(n) + 1]!, user = (u: string) => ({ open_id: u, localized_name: names[u], p2p_chat_id: "oc_" + u.slice(3), is_activated: true });
    if (a[1] === "+search-user") {
      if (fail) throw Error("timeout");
      const some = a.includes("--query") ? Object.keys(names).filter((k) => names[k] === flag("--query")) : a.includes("--has-chatted") ? chatted : flag("--user-ids").split(",");
      return { has_more: false, users: some.filter((u) => ignores || !a.includes("--left-organization") || gone.has(u)).map(user) };
    }
    if (a[1] === "reactions") return { items: [] };
    if (a.includes("--user-id")) told.push(flag("--text"));
    return { message_id: "om_self" + told.length };
  };
  api.self = async () => [];
  api.read = async () => ({ messages: [], has_more: false });
  api.send = async (_t, _m, text, _k, guard, mark) => { await guard(); mark(); sent.push(text); return "om_q" + sent.length; };
  home = tempDir("left-");
  desk = new Desk(api, join(home, "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh"); desk.set("self", "oc_self");
  desk.agent = ((op: string, ...rest: string[]) => (op === "spawn" ? { id: rest[rest.indexOf("--run-id") + 1] } : op === "result" ? { id: rest[0], state: "ended", reply: JSON.stringify({ decision: "ask", why: "", text: "Is the login fixed?", beyond: false, over: false }), code: 0, residual: false } : { state: "ended" })) as never;
  contacts = [LIN, GU, LU, HE].map((key) => ({ key, app: "lark" as const, name: names[key]! }));
  for (const c of contacts) setTrait(desk, c.key, c.name, "team", "账务组", NOW);
});
afterEach(() => { console.log = log; desk.db.close(); });
const check = async (at = NOW) => { while (await checkLeft(desk, at)); };
const view = () => peopleView(desk, contacts, NOW, "zh"), who = (key: string) => view().people.find((p) => p.id === key)!;
const boss = (k: string, to: string) => setTrait(desk, k, names[k]!, "boss", names[to]!, NOW, to);
const env = () => ({ SHIKIGAMI_HOME: home }) as NodeJS.ProcessEnv;
const duty = (name: string, ...parts: string[]) => know(desk, ["add", name, ...parts], NOW);

test("found out by the one question that tells, with the day it was found out; asked once a day", async () => {
  gone.add(LIN);
  await check();
  expect([...leftIn(desk.db)]).toEqual([[LIN, { name: "林知夏", at: NOW }]]);
  expect(calls.every((c) => c.includes("--left-organization"))).toBe(true);
  expect(who(LIN)).toMatchObject({ name: "林知夏", left: "2026-12-28" });
  expect(who(GU).left).toBeUndefined();
  const n = calls.length;
  await check(NOW + DAY / 2);
  expect(calls).toHaveLength(n);
  setTrait(desk, LIN2, "林知夏", "team", "星图组", NOW); // somebody new is asked about at once
  await check(NOW + DAY / 2);
  expect(calls).toHaveLength(n + 1);
  await check(NOW + DAY);
  expect(leftIn(desk.db).get(LIN)!.at).toBe(NOW); // still the first day
  forget(desk);
  expect(leftIn(desk.db).size).toBe(0);
});

test("a direct chat with somebody who left is found without anything noted about them", async () => {
  gone.add(LIN2); chatted = [LIN2, GU];
  await check();
  expect([...leftIn(desk.db).keys()]).toEqual([LIN2]);
});

test("back again, or marked by mistake: everything as before", async () => {
  gone.add(LIN);
  await check();
  gone.clear();
  await check(NOW + DAY);
  expect(leftIn(desk.db).size).toBe(0);
  expect(who(LIN).left).toBeUndefined();
  expect(who(LIN).sides[0]!.parts).toMatchObject([{ what: "team", text: "账务组" }]);
});

test("a failed or senseless answer says nothing about anybody, either way", async () => {
  fail = true;
  expect(await check().catch(String)).toContain("timeout");
  expect(leftIn(desk.db).size).toBe(0);
  fail = false; ignores = true; // everybody comes back, the user too: the question was not understood
  expect(await check().catch(String)).toContain("did not go by who left");
  expect(leftIn(desk.db).size).toBe(0);
  ignores = false; gone.add(LIN);
  await check();
  fail = true;
  await check(NOW + DAY).catch(() => {});
  expect([...leftIn(desk.db).keys()]).toEqual([LIN]);
});

test("the boss left: one question for all who reported there, and nobody guesses by them or offers them", async () => {
  boss(GU, LIN); boss(LU, LIN); boss(LIN, HE);
  setTrait(desk, LIN, "林知夏", "title", "后端负责人", NOW);
  gone.add(LIN);
  await check();
  const { org } = view() as { org: { orphans?: { boss: string; keys: string[]; to: string[] }[]; asks: unknown[]; likely: Record<string, { to: string }[]> } };
  expect(org.orphans).toHaveLength(1);
  expect(org.orphans![0]).toMatchObject({ boss: LIN, keys: expect.arrayContaining([GU, LU]) });
  expect(org.orphans![0]!.to[0]).toBe(HE); // the boss of who left
  expect(org.orphans![0]!.to.length).toBeLessThanOrEqual(3);
  expect(JSON.stringify([org.asks, org.likely, org.orphans![0]!.to])).not.toContain('"' + LIN + '"');
  // Their card still says whom they reported to, once.
  expect(who(GU).sides[0]!.parts.filter((p) => p.what === "boss")).toMatchObject([{ to: LIN }]);
  const people = new People(desk, () => contacts, () => NOW), done = people.settle([GU, LU], [], HE);
  expect((view().org as { orphans?: unknown }).orphans).toBeUndefined();
  expect(people.undo(done.undo)).toBe(true);
  expect((view().org as { orphans?: unknown[] }).orphans).toHaveLength(1);
});

test("responsible and gone: not named any more, asked once who has it, and newer knowledge answers that", async () => {
  await duty("林知夏", "--project", "账务", "--module", "对账");
  await duty("林知夏", "--project", "账务", "--module", "发票");
  await duty("顾言", "--project", "账务", "--module", "报表");
  expect(concerned(env(), "账务的对账挂了", "zh", NOW)[0]).toContain("林知夏");
  gone.add(LIN);
  await check();
  expect(concerned(env(), "账务的对账挂了", "zh", NOW).join()).not.toContain("林知夏");
  expect(concerned(env(), "对账挂了，找林知夏吗", "zh", NOW)).toContain("林知夏: 已离职");
  const prompt = background(desk, new Set([GU]), NOW, "对账的事我找林知夏？");
  expect(prompt).toContain('no longer with the company: ["林知夏"]');
  expect(prompt).not.toContain("林知夏: ");
  expect(background(desk, new Set([GU]), NOW, "对账挂了")).not.toContain("林知夏"); // not brought up unasked
  expect(who(LIN).sides[0]!.duties).toHaveLength(2); // the record stays
  expect(who(LIN).loose!.ids).toHaveLength(2);
  expect(who(LIN).loose!.to[0]).toBe(GU); // works on the same project
  await duty("陆小满", "--project", "账务", "--module", "发票");
  expect(who(LIN).loose!.ids).toHaveLength(1);
  const people = new People(desk, () => contacts, () => NOW), done = people.inherit(who(LIN).loose!.ids, GU);
  expect(who(LIN).loose).toBeUndefined();
  expect(concerned(env(), "账务的对账挂了", "zh", NOW)[0]).toContain("顾言");
  people.undo(done.undo);
  people.inherit(who(LIN).loose!.ids, ""); // nobody needs to
  expect(who(LIN).loose).toBeUndefined();
  expect(facts(desk).filter((f) => f.who === LIN)).toHaveLength(2);
});

test("two of one name, one gone: the one still here is meant, and the name alone accuses nobody", async () => {
  setTrait(desk, LIN2, "林知夏", "team", "星图组", NOW);
  const resolve = () => desk.api.resolve("person", "林知夏");
  expect(await resolve().catch((e) => e)).toBeInstanceOf(Several);
  gone.add(LIN);
  expect((await resolve()).peer).toBe(LIN2);
  await check();
  await know(desk, ["set", "林知夏", "--city", "杭州"], NOW);
  expect(traitsIn(desk.db).find((t) => t.what === "city")!.who).toBe(LIN2);
  expect(strands("这个你找林知夏", absent(desk.db))).toEqual([]);
  expect(strands('<at user_id="' + LIN + '">林知夏</at> 看下', absent(desk.db))).toHaveLength(1);
  fail = true; // cannot tell: still several
  calls = [];
  const get = desk.api.get.bind(desk.api);
  desk.api.get = async (...a: string[]) => { if (a.includes("--left-organization")) throw Error("timeout"); fail = false; return get(...a); };
  expect(await resolve().catch((e) => e)).toBeInstanceOf(Several);
});

test("nobody is sent to somebody who left; naming them and writing to them stays possible", async () => {
  setTrait(desk, LIN, "林知夏", "mention", "小林", NOW);
  gone.add(LIN);
  await check();
  const a = absent(desk.db)[0]!;
  for (const x of ["这个你找林知夏", "你问下小林吧", "@林知夏 看一下", "对账是小林负责", "跟小林确认一下", "帮我问下小林", "我让小林跟你对一下", "直接私聊小林就行", "ask 林知夏 about it"]) expect([x, pointsTo(x, a)]).toEqual([x, true]);
  for (const x of ["林知夏已离职，别找小林了", "这段是林知夏写的", "之前是小林负责，现在归顾言", "我去问小林", "不用找小林", "我问过小林了", "小林之前负责对账", "别让小林来了", "别私聊小林了"]) expect([x, pointsTo(x, a)]).toEqual([x, false]);
  const en = { who: LIN, name: "Nora Vale", names: ["Nora Vale", "Nora"] };
  for (const x of ["Please ask Nora", "Nora will look into it", "pregunta a Nora", "Noraさんに確認してください", "这个找Nora吧"]) expect([x, pointsTo(x, en)]).toEqual([x, true]);
  for (const x of ["Nora wrote this", "Nora left the company, do not ask Nora", "Ask Norah"]) expect([x, pointsTo(x, en)]).toEqual([x, false]);
  const run = async () => ({ code: 0, stdout: "{}", stderr: "" });
  const send = (to: string, text: string) => unfit(["--user-id", to, "--text", text], undefined, run as never, env(), "zh").then((x) => x.join("\n") || null);
  expect(await send(GU, "这个你找林知夏")).toContain("已离职");
  expect(await send(GU, "这段是林知夏写的")).toBeNull();
  expect(await send(LIN, "林知夏你好，跟林知夏确认一下交接")).toBeNull(); // to them it may go
  // A session is told once that the writer left.
  const first = whoLines(env(), [LIN], [], "zh", NOW);
  expect(first.lines[0]).toBe("林知夏 · 已离职");
  expect(whoLines(env(), [LIN], first.tells, "zh", NOW).lines).toEqual([]);
});

test("a session's message to a group and a draft of on-call are held back for it", async () => {
  const CHAT = "oc_0123456789abcdef0123456789abcdef", OWNER = "claude-aaaa0001", dir = tempDir("left-cli-"), bin = join(dir, "lark-cli"), said = join(dir, "sent");
  setTrait(desk, LU, "Nora Vale", "city", "Bristol", NOW);
  names[LU] = "Nora Vale"; gone.add(LU);
  await check();
  names[LU] = "陆小满";
  await Bun.write(bin, `#!/bin/sh
case "$*" in
*chat.members*) echo '{"ok":true,"data":{"items":[{"member_id":"${ME}","name":"Me"},{"member_id":"${GU}","name":"Kim"}],"users":[]}}';;
*messages-send*|*messages-reply*) echo sent >> "${said}"; echo '{"ok":true,"data":{"message_id":"om_new1"}}';;
*) echo '{"ok":true,"data":{"messages":[],"items":[]}}';;
esac
`);
  await Bun.$`chmod +x ${bin}`;
  const e = { ...process.env, SHIKIGAMI_HOME: home, OCS_HOME: join(dir, "ocs"), OCS_LARK_CLI: bin, SHIKIGAMI_LARK_CLI: bin }, errors: string[] = [], error = console.error;
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: null, keep: true }, e);
  const send = async (text: string) => {
    errors.length = 0; console.error = (x: string) => { errors.push(x); }; process.exitCode = 0;
    try { await partyCommand(["send", CHAT, text], { positional: [], flags: new Map() }, "en", e, { resolveOwner: () => OWNER, selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null }); } finally { console.error = error; }
    const code = process.exitCode; process.exitCode = 0;
    return code;
  };
  expect(await send("Nora Vale is responsible for the log")).toBe(4);
  expect(errors.join()).toContain("left the company");
  expect(existsSync(said)).toBe(false);
  expect(await send("Nora Vale wrote the log")).toBe(0);
  expect(existsSync(said)).toBe(true);
  const m = { message_id: "om_1", chat_id: "oc_gu", content: "Who has the log?", msg_type: "text", sender: { id: GU, sender_type: "user" } } as LarkMessage;
  const sound = (reply: string) => (desk as unknown as { sound(...a: unknown[]): boolean }).sound(desk.plan(), "oc_gu", reply, [m], [m]);
  expect([sound("Nora Vale handles the log"), sound("Nora Vale wrote the log")]).toEqual([false, true]);
});

test("a follow-up with somebody who left stops and says so, repeating or not; known before, it goes on", async () => {
  const at = (h: number, d = 29) => new Date(2026, 11, d, h).getTime(), get = (id: string) => desk.get<Followup>("follow:" + id)!;
  const target = (k: string) => ({ chat: "oc_" + k.slice(3), scope: "person" as const, peer: k, name: names[k]!, since: 0 });
  note(desk, { target: target(LIN), time: "every weekday 9am", wish: "问问登录好了没" }, NOW);
  note(desk, { target: { chat: "oc_g", scope: "group", name: "登录群", since: 0 }, time: "tomorrow 9am", wish: "问林知夏登录好了没" }, NOW);
  note(desk, { target: target(GU), time: "tomorrow 9am", wish: "问问登录好了没" }, NOW);
  gone.add(LIN);
  await check();
  await followups(desk, desk, NOW + 1000);
  expect(get("1")).toMatchObject({ state: "done", result: "left" });
  expect(get("2")).toMatchObject({ state: "done", result: "left" });
  expect(get("3").state).toBe("set");
  expect(told).toHaveLength(2);
  expect(told[0]).toContain("已离职");
  for (const s of [0, 5, 10]) await followups(desk, desk, at(9) + s * 1000);
  expect(sent).toHaveLength(1);
  // The user wants it although they left.
  note(desk, { target: target(LIN), time: "tomorrow 9am", wish: "问问钥匙放哪了" }, NOW);
  for (const s of [20, 25, 30]) await followups(desk, desk, at(9) + s * 1000);
  expect(get("4")).toMatchObject({ knew: true });
  expect(get("4").result).toBeUndefined();
  expect(sent).toHaveLength(2);
});
