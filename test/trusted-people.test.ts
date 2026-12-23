// Trust per person: chosen by the user on the on-call tab, used by on-call drafts, chat sessions and group sessions.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { fresh, perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import type { Plan, Target } from "../src/platforms/lark/oncall-policy.ts";
import { handoverPrompt } from "../src/platforms/lark/oncall-session.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { partyCommand, partyNoteText } from "../src/platforms/lark/party/cli.ts";
import { joinParty, party, partyBatchNote, partyNote, type PartyMember } from "../src/platforms/lark/party/party.ts";
import { EVERYBODY, readTrusted, trusts, type Trusted } from "../src/platforms/lark/trust.ts";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { readState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", LIN = "ou_lin000001", KARL = "ou_karl00001", CHAT = "oc_group00001", OWNER = "claude-aaaa0001";
const lin: Target = { chat: "oc_lin", scope: "person", peer: LIN, name: "小林", since: 1 };
const plan: Plan = { owner: ME, epoch: "one", allSince: 0, targets: { oc_lin: lin }, excluded: [] };
const said = (id: string, sender: string, content = "能帮忙改下吗", name = sender) => ({ message_id: id, chat_id: CHAT, content, msg_type: "text", sender: { id: sender, name, sender_type: "user" } }) as unknown as LarkMessage;
const before = process.env.OCS_HOME;
let desk: Desk, home: string;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("trusted-ocs-");
  home = tempDir("trusted-home-");
  const api = new OncallApi(ME);
  api.identity = () => ME;
  desk = new Desk(api, join(home, "oncall"));
  desk.activeService = true;
  desk.set("plan", plan);
  desk.candidates = async (_scope, _token, every) => ({ items: every ? [lin, { ...lin, chat: "oc_karl", peer: KARL, name: "Karl" }] : [] });
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

const view = (panel?: Panel) => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
const acts = (panel?: Panel) => view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : []));

test("the user picks a person, confirms, and can take it back; nothing is trusted without the question on the screen", async () => {
  expect(view().text).toContain("信任的人和群  [信任所有同事]  [添加]");
  const add = acts().find((a) => a.do === "pick" && a.trust)!;
  let panel = await perform(desk, add, undefined);
  expect(view(panel).text).toContain("小林  [信任]"); // someone already covered can be picked too
  const ask = acts(panel).find((a) => a.do === "ask" && a.then.do === "trust" && a.then.id === LIN) as Extract<Act, { do: "ask" }>;
  await expect(perform(desk, ask.then, panel)).rejects.toThrow("Expired");
  panel = await perform(desk, ask, panel);
  expect(view(panel).text).toContain("信任「小林」？");
  expect(desk.trusted()).toEqual({});
  await expect(perform(desk, ask.then, panel, Date.now() + 3 * 60_000)).rejects.toThrow("Expired");
  expect(fresh(await perform(desk, ask.then, panel))).toBeUndefined();
  expect(desk.trusted()[LIN]).toMatchObject({ name: "小林" });
  expect(view().text).toContain("小林  [取消信任]");
  expect(view(await perform(desk, add, undefined)).text).not.toContain("小林  [信任]");
  await perform(desk, acts().find((a) => a.do === "distrust")!, undefined);
  expect(desk.trusted()).toEqual({});
});

test("the list belongs to one account, and anything unreadable trusts nobody", () => {
  desk.setTrusted(LIN, "小林");
  const env = { SHIKIGAMI_HOME: home };
  expect(Object.keys(readTrusted(env, ME)!.people)).toEqual([LIN]);
  expect(readTrusted(env, "ou_other")).toBeNull();
  expect(readTrusted(env, null)).toBeNull();
  expect(readTrusted({ SHIKIGAMI_HOME: tempDir("trusted-none-") }, ME)).toBeNull();
  desk.set("plan", { ...plan, owner: "ou_other" });
  expect(desk.trusted()).toEqual({});
});

test("on call: a promise passes only when everybody who wrote is trusted, and the draft is told the limits", () => {
  const inner = desk as unknown as { sound(p: Plan, chat: string, reply: unknown, messages: LarkMessage[], fresh: LarkMessage[]): boolean; trusts(m: LarkMessage[], owner: string, chat: string): boolean; prompt(t: Target, text: string, earlier: string, trusted: boolean): string };
  // English: a Chinese draft also needs stop-slop, which CI does not have.
  const one = [said("om_1", LIN)], both = [...one, said("om_2", KARL)];
  expect(inner.sound(plan, "oc_lin", "I'll fix it", one, one)).toBeFalse();
  desk.setTrusted(LIN, "小林");
  expect(inner.sound(plan, "oc_lin", "I'll fix it", one, one)).toBeTrue();
  expect(inner.sound(plan, "oc_lin", "I'll fix it", both, both)).toBeFalse();
  expect(inner.trusts([said("om_3", ME)], ME, "oc_lin")).toBeFalse();
  expect(inner.trusts([], ME, "oc_lin")).toBeFalse();
  expect(inner.prompt(lin, "x", "", true)).toContain("production releases, deleting data, money");
  expect(inner.prompt(lin, "x", "", false)).not.toContain("The owner trusts");
  expect(handoverPrompt("oc_lin", "小林", "zh", "shikigami", "lark", true)).toContain("仍然先问用户");
  expect(handoverPrompt("oc_lin", "小林", "zh", "shikigami")).not.toContain("信任");
});

const member: PartyMember = { chat: CHAT, owner: OWNER, joined: 0, active: 0, tenant: null };
test("a group wake names the trusted writer by account, stays small, and says nothing for others", () => {
  for (const lang of ["en", "zh"] as const) {
    const T = partyNoteText(lang), people: Trusted = { owner: ME, people: { [LIN]: { name: "小林", at: 1 } } }, long = "长".repeat(3000);
    const mark = lang === "zh" ? "用户信任 小林" : "The user trusts 小林";
    expect(partyNote(said("om_1", LIN, "hi", "小林"), member, "mention", T, false, people)).toContain(mark);
    expect(partyNote(said("om_1", KARL, "hi", "小林"), member, "mention", T, false, people)).not.toContain(mark); // same name, another account
    expect(partyNote(said("om_1", LIN, "hi", "小林"), { ...member, trusted: 1 }, "mention", T, false, people)).not.toContain(mark);
    const items = [1, 2, 3, 4].map((i) => ({ message: said("om_" + "z".repeat(30) + i, i % 2 ? LIN : KARL, long, i % 2 ? "小林" : "Karl"), kind: "mention" as const }));
    for (const note of [partyNote(items[0]!.message, member, "mention", T, false, people), partyBatchNote(items, member, T, false, people)]) {
      expect(note).toContain(mark);
      expect(Buffer.byteLength(note)).toBeLessThan(4096);
    }
  }
});

test("a group session may promise in answer to a trusted person only; it is kept for the user", async () => {
  const dir = tempDir("trusted-send-"), cli = join(dir, "lark-cli"), slop = join(dir, "slop");
  const ok = (data: object) => JSON.stringify({ ok: true, data });
  for (const m of [said("om_fromlin1", LIN), said("om_fromkarl", KARL), { ...said("om_elsewhere", LIN), chat_id: "oc_other00001" }]) writeFileSync(join(dir, m.message_id!), ok({ messages: [m] }));
  writeFileSync(cli, ["#!/bin/sh", 'case "$2" in', "  +messages-mget) cat '" + dir + "'/\"$6\" ;;", "  +chat-messages-list) echo '" + ok({ messages: [] }) + "' ;;",
    "  chat.members) echo '" + ok({ items: [{ member_id: ME, name: "leo" }] }) + "' ;;",
    "  +messages-send|+messages-reply) echo '" + ok({ message_id: "om_sent0001" }) + "' ;;", "  *) echo '" + ok({}) + "' ;;", "esac"].join("\n") + "\n");
  writeFileSync(slop, "#!/bin/sh\ncat >/dev/null\necho '{\"meta\":{\"mode\":\"chat\"},\"items\":[{\"id\":\"IM3\",\"level\":\"B\",\"name\":\"n\",\"advice\":\"a\",\"flagged\":false}]}'\n");
  for (const f of [cli, slop]) chmodSync(f, 0o755);
  const env = { HOME: dir, SHIKIGAMI_HOME: home, OCS_HOME: join(dir, "home"), OCS_LARK_CLI: cli, OCS_STOP_SLOP: slop, PATH: "/usr/bin:/bin" };
  joinParty({ chat: CHAT, owner: OWNER, cursor: 0, tenant: null, keep: true }, env);
  const send = async (replyTo?: string) => {
    const [l, e] = [console.log, console.error];
    console.log = console.error = () => {};
    process.exitCode = 0;
    try { await partyCommand(["send", CHAT, "我来改"], { positional: [], flags: new Map(replyTo ? [["reply-to", replyTo]] : []) }, "en", env, { resolveOwner: () => OWNER, selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null }); }
    finally { console.log = l; console.error = e; }
    const code = process.exitCode; process.exitCode = 0;
    return code;
  };
  expect(await send("om_fromlin1")).toBe(4);
  desk.setTrusted(LIN, "小林");
  for (const id of ["om_fromkarl", "om_elsewhere", undefined]) expect(await send(id)).toBe(4);
  expect(await send("om_fromlin1")).toBe(0);
  expect(party(readState(env)).promises.map((x) => x.text)).toEqual(["我来改"]);
});

const from = (id: string, tenant?: string, type = "user") => ({ message_id: "om_x", sender: { id, tenant_key: tenant, sender_type: type } }) as unknown as LarkMessage;
test("all colleagues: the own organisation only, no bots, and single people or chats can be left out", async () => {
  desk.api.self = async () => [from(ME, "t_own")];
  const act: Act = { do: "trust", id: EVERYBODY, name: "" };
  await expect(perform(desk, act, undefined)).rejects.toThrow("Expired");
  let panel = await perform(desk, acts().find((a) => a.do === "ask" && a.then.do === "trust" && a.then.id === EVERYBODY)!, undefined);
  expect(view(panel).text).toContain("外部的人除外");
  await perform(desk, (panel as Extract<Panel, { kind: "ask" }>).then, panel);
  const on = (m: LarkMessage, chat = "oc_any") => trusts(desk.trust(), chat, m);
  expect(on(from(KARL, "t_own"))).toBeTrue();
  expect(on(from(KARL, "t_other"))).toBeFalse();
  expect(on(from(KARL))).toBeFalse();
  expect(on(from(KARL, "t_own", "app"))).toBeFalse();
  expect(desk.trustOf("oc_lin").on).toBeFalse(); // not known yet whether this chat is inside
  desk.set("inside:oc_lin", true);
  expect(desk.trustOf("oc_lin")).toEqual({ id: LIN, on: true });
  desk.setTrusted(LIN, null, "小林");
  expect(desk.trustOf("oc_lin").on).toBeFalse();
  expect(on(from(LIN, "t_own"))).toBeFalse();
  expect(view().text).toContain("除了 小林  [信任]");
  desk.setTrusted("oc_any", null, "群");
  expect(on(from(KARL, "t_own"))).toBeFalse();
  expect(on(from(KARL, "t_own"), "oc_else")).toBeTrue();
  await perform(desk, { do: "distrust", id: EVERYBODY, name: "" }, undefined);
  expect(on(from(KARL, "t_own"), "oc_else")).toBeFalse();
  desk.api.self = async () => [];
  await expect(desk.setTrustAll(true)).rejects.toThrow("Organisation unknown");
});

test("a trusted chat covers everybody who writes there, bots aside; the buttons sit on the rows", async () => {
  const rows = () => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map(), trust: (c) => desk.trustOf(c), target: () => lin });
  expect(rows().text).toContain("🟢 小林  [会话]  [飞书]  [暂停]  [关闭]  [信任]");
  desk.setTrusted(LIN, "小林");
  expect(rows().text).toContain("[关闭]  [取消信任]");
  desk.setTrusted("oc_team", "群");
  expect(trusts(desk.trust(), "oc_team", from(KARL, "t_other"))).toBeTrue();
  expect(trusts(desk.trust(), "oc_team", from("cli_bot", "t_own", "app"))).toBeFalse();
  expect(trusts(desk.trust(), "oc_else", from(KARL, "t_other"))).toBeFalse();
});
