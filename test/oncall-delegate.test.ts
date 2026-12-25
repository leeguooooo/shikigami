// People who decide for the user: only the user sets them, only their own answers count, the first one stands, the user's comes first.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AppSession, type Deps } from "../src/platforms/lark/oncall-app.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { answerNote, asked, decide, instead, openAsks, pollAsks, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { delegate, delegateWords, isGrave, settingFor, settings, suggest, wishes, type By } from "../src/platforms/lark/oncall-delegate.ts";
import { askThem, begin, goesTo, pollDelegates, textHits } from "../src/platforms/lark/oncall-deputy.ts";
import { oncall } from "../src/platforms/lark/oncall-cli.ts";
import { sameProject } from "../src/platforms/lark/know.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { recordSent } from "../src/platforms/lark/sent-log.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { asking, isAnswer } from "../src/platforms/lark/routing.ts";
import type { Plan, Target } from "../src/platforms/lark/oncall-policy.ts";
import { readState, updateState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", KIT = "ou_kit", UMA = "ou_uma", ANN = "ou_ann", G = "oc_team", S = "claude-aaaa0001", TEXT = "Shall we switch the test page to the new layout? It takes a minute and I can switch it back", HOUR = 3_600_000;
const names: Record<string, string> = { [ME]: "Remo Vale", [KIT]: "Kit", [UMA]: "Uma", [ANN]: "Ann" }, dm = (id: string) => "oc_dm_" + id.slice(3);
type Msg = { message_id: string; chat_id: string; sender: { id: string; sender_type: string }; msg_type: string; content: string; reply_to?: string; create_time: string; deleted?: boolean; thread_id?: string };
const before = process.env.OCS_HOME;
let desk: Desk, chat: Msg[], reactions: { on: string; emoji: string; by: string; at: number }[], woken: { to: string; text: string }[], sends: string[][], inGroup: string[], lark: boolean, told: string[];
const pad = (n: number) => String(n).padStart(2, "0"), clock = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const write = (by: string, content: string, more: Partial<Msg> = {}): string => {
  const id = "om_" + (chat.length + 1);
  chat.push({ message_id: id, chat_id: G, sender: { id: by, sender_type: "user" }, msg_type: "text", content, create_time: clock(), ...more });
  return id;
};
const react = (on: string, emoji: string, by: string) => reactions.push({ on, emoji, by, at: Date.now() });
const later = (ms: number) => setSystemTime(new Date(Date.now() + ms));
const stored = (id: string) => desk.get<Ask>("ask:" + id)!;
const look = async () => { later(61_000); await pollDelegates(desk); await pollAsks(desk); };
const posted = (a: Ask, n = 0) => stored(a.id).to!.posts[n]!.message!;
beforeEach(() => {
  setSystemTime(new Date(2026, 11, 24, 10)); // by day: at night nobody is asked
  process.env.OCS_HOME = tempDir("delegate-ocs-");
  chat = []; reactions = []; woken = []; sends = []; told = []; inGroup = [ME, KIT, UMA, ANN]; lark = true;
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.self = async () => [] as never;
  api.get = async (...args: string[]) => {
    if (!lark) throw Error("offline");
    const flag = (f: string) => args[args.indexOf(f) + 1]!, params = () => JSON.parse(flag("--params"));
    switch (args[1]) {
      case "+search-user": return { users: flag("--user-ids").split(",").filter((x) => names[x]).map((x) => ({ open_id: x, localized_name: names[x], p2p_chat_id: dm(x) })) };
      case "chat.members": return { items: inGroup.map((x) => ({ member_id: x, name: names[x] })), has_more: false };
      case "chats": return { name: "Layout team", chat_mode: "group" };
      case "+messages-mget": return { messages: chat.filter((m) => flag("--message-ids").split(",").includes(m.message_id)) };
      case "+chat-messages-list": return { messages: chat.filter((m) => m.chat_id === flag("--chat-id")).slice().reverse().sort((a, b) => (args.includes("asc") ? a.create_time.localeCompare(b.create_time) || Number(a.message_id.slice(3)) - Number(b.message_id.slice(3)) : 0)), has_more: false };
      case "+threads-messages-list": return { messages: chat.filter((m) => m.thread_id === flag("--thread")) };
      case "reactions":
        if (args[2] === "create") { react(params().message_id, JSON.parse(flag("--data")).reaction_type.emoji_type, ME); return {}; }
        return { items: reactions.filter((r) => r.on === params().message_id).map((r) => ({ reaction_type: { emoji_type: r.emoji }, operator: { operator_id: r.by, operator_type: "user" }, action_time: String(r.at) })) };
    }
    if (args.includes("--user-id") && flag("--user-id") === ME) { told.push(flag("--text")); return { message_id: "om_self" + told.length }; }
    sends.push(args);
    const to = args.includes("--chat-id") ? flag("--chat-id") : chat.find((m) => m.message_id === flag("--message-id"))!.chat_id;
    return { message_id: write(ME, JSON.parse(flag("--content")).text.replace(/<at[^>]*>(.*?)<\/at>/g, "@$1"), { chat_id: to, ...(args.includes("--message-id") ? { reply_to: flag("--message-id") } : {}) }), chat_id: to };
  };
  desk = new Desk(api, join(tempDir("delegate-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "en");
  desk.exec = async (...c) => { if (c[0] === "ocs") { woken.push({ to: c.at(-2)!, text: c.at(-1)! }); return '{"stored":true,"wake":"delivered","exit":0}'; } return ""; };
});
afterEach(() => { setSystemTime(); desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

const view = (panel?: Panel, lang: "zh" | "en" | "ja" | "es" = "en") => screen(desk.status(), lang, { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
const acts = (panel?: Panel) => view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : []));
/** The user's two clicks. */
const press = async (what: Act["do"], pick: (a: any) => boolean = () => true) => {
  const panel = await perform(desk, acts().find((x) => x.do === "ask" && x.then.do === what && pick(x.then))!, undefined);
  await perform(desk, acts(panel).find((x) => x.do === what)!, panel);
  return panel;
};
const set = async (where: Parameters<typeof suggest>[2], ...ids: string[]) => { await suggest(desk, S, where, ids); await press("delegate"); };
const put = async (place: Parameters<typeof askThem>[3] = { chat: G }, about: Parameters<typeof askThem>[4] = {}, text = TEXT) => (await askThem(desk, S, text, place, about)).ask;

test("a session only suggests; the user's confirmed press sets it, and ends it at once", async () => {
  const w = await suggest(desk, S, { chat: G }, [KIT, UMA]);
  expect(w).toMatchObject({ key: "group:" + G, people: [{ id: KIT, name: "Kit" }, { id: UMA, name: "Uma" }] }); // names from Lark
  expect(settings(desk)).toEqual([]);
  expect(goesTo(desk, { chat: G }, TEXT, {})).toEqual({ why: "nobody" });
  await expect(perform(desk, { do: "delegate", key: w.key, at: w.at }, undefined)).rejects.toThrow("Expired");
  const panel = await perform(desk, acts().find((x) => x.do === "ask" && x.then.do === "delegate")!, undefined);
  expect(view(panel).text.replace(/\s+/g, " ")).toContain("What you answer comes first");
  // Another suggestion since then is not what the user saw.
  later(1000);
  await suggest(desk, S, { chat: G }, [ANN]);
  await expect(perform(desk, (panel as Extract<Panel, { kind: "ask" }>).then, panel)).rejects.toThrow("Changed");
  expect(settings(desk)).toEqual([]);
  await press("delegate");
  expect(settings(desk)).toMatchObject([{ people: [{ id: ANN }] }]);
  expect(wishes(desk)).toEqual([]);
  expect(view().text).toContain("group Layout team: Ann");
  await perform(desk, acts().find((x) => x.do === "undelegate")!, undefined);
  expect(settings(desk)).toEqual([]);
  for (const [where, ids] of [[{ chat: G }, [ME]], [{ chat: G }, ["ou_nobody"]], [{ chat: G }, []], [{ chat: G, all: true }, [KIT]], [{}, [KIT]], [{ all: true }, [KIT, KIT]]] as const) await expect(suggest(desk, S, where, [...ids])).rejects.toThrow();
  await expect(delegate(desk, ["set", "--all", KIT], () => S)).rejects.toThrow("suggest");
  // Another Lark login has settings of its own.
  await set({ all: true }, KIT);
  desk.set("plan", { ...desk.plan(), owner: "ou_other" });
  expect(settings(desk)).toEqual([]);
});

test("agreeing to one question sets nothing else, and high-risk matters are a switch of their own that starts off", async () => {
  await set({ chat: G }, KIT);
  const s = settings(desk)[0]!;
  expect(s.grave).toBeUndefined();
  await expect(perform(desk, { do: "grave", key: s.key, at: s.at, on: true }, undefined)).rejects.toThrow("Expired");
  for (const [text, about] of [["Shall I delete the old rows?", {}], ["可以上线吗", {}], ["Shall I buy two more seats?", {}], ["Kann ich den Token erneuern?", {}], [TEXT, { final: "the old page is gone" }]] as const) expect(goesTo(desk, { chat: G }, text, about)).toEqual({ why: "grave" });
  const a = await put({ chat: G }, { final: "the old page is gone" });
  expect(a.to).toBeUndefined();
  await press("grave");
  expect(goesTo(desk, { chat: G }, "Shall I delete the old rows?", {})).toMatchObject({ grave: true });
  expect(goesTo(desk, { chat: G }, TEXT, { blocked: true })).toEqual({ why: "blocked" }); // a host's check is the user's to lift
  await perform(desk, acts().find((x) => x.do === "grave")!, undefined); // off needs no question
  expect(settings(desk)[0]!.grave).toBeFalse();
  // Somebody new does not inherit it.
  await press("grave");
  await set({ chat: G }, UMA);
  expect(settings(desk)[0]).toMatchObject({ people: [{ id: UMA }] });
  expect(settings(desk)[0]!.grave).toBeUndefined();
  expect(isGrave(TEXT)).toBeFalse();
});

test("the closest setting counts: group, project, everywhere; else the user", async () => {
  expect(settingFor(desk, { chat: G, project: "atlas" })).toBeUndefined();
  await set({ all: true }, ANN);
  sameProject(desk, "atlas", "atlas-web", true);
  await set({ project: "atlas" }, UMA);
  await set({ chat: G }, KIT);
  const who = (at: Parameters<typeof settingFor>[1]) => settingFor(desk, at)?.people[0]!.id;
  expect([who({ chat: G, project: "atlas" }), who({ chat: "oc_other", project: "Atlas" }), who({ project: "atlas-web" }), who({ project: "ledger" }), who({})]).toEqual([KIT, UMA, UMA, ANN, ANN]);
  // A name that a session adds later does not widen what the user agreed to.
  sameProject(desk, "atlas", "ledger", true);
  expect(who({ project: "ledger" })).toBe(ANN);
  // The closest one without the switch does not fall through to a wider one that has it.
  await press("grave", (a) => a.key === "all");
  expect(goesTo(desk, { chat: G }, "Shall I delete the old rows?", {})).toEqual({ why: "grave" });
  expect(goesTo(desk, { project: "ledger" }, "Shall I delete the old rows?", {})).toHaveProperty("to");
  for (const l of ["zh", "en", "ja", "es"] as const) expect(delegateWords[l].confirm({ kind: "all" }, [{ id: ANN, name: "Ann" }])).toMatch(/所有群和私聊|all groups and direct chats|すべてのグループと個人チャット|todos los grupos y chats directos/);
});

test("asked in the group in one message; others and bots do not count, the person's reply does, and the session hears under which setting", async () => {
  await set({ chat: G }, KIT, UMA);
  const a = await put();
  expect(sends).toHaveLength(1);
  expect(JSON.parse(sends[0]![sends[0]!.indexOf("--content") + 1]!).text).toBe('<at user_id="ou_kit">Kit</at> <at user_id="ou_uma">Uma</at> ' + TEXT);
  expect(told).toEqual([]); // nothing to the user
  expect((await put()).id).toBe(a.id); // the same open one is not sent twice
  expect(view().text).toContain("Waiting for Kit, Uma in Layout team");
  write(ANN, "yes, do it", { reply_to: posted(a) });
  write(KIT, "yes, do it", { reply_to: posted(a), sender: { id: KIT, sender_type: "app" } } as never);
  write(KIT, "yes to something else");
  react(posted(a), "THUMBSUP", ANN);
  await look();
  expect(stored(a.id).state).toBe("open");
  react(posted(a), "THUMBSUP", UMA);
  await look();
  expect(stored(a.id)).toMatchObject({ state: "yes", by: { who: "delegate", id: UMA, name: "Uma", scope: { kind: "group", chat: G } } });
  expect(woken).toHaveLength(1);
  expect(woken[0]!.to).toBe(S);
  expect(woken[0]!.text).toContain("Uma agreed");
  expect(woken[0]!.text).toContain("the user set Kit, Uma to decide for them in the group Layout team");
  expect(reactions.some((r) => r.on === posted(a) && r.emoji === "Get" && r.by === ME)).toBeTrue(); // seen on the question, no message
  expect(sends).toHaveLength(1);
  const out: string[] = [], log = console.log;
  console.log = (x: string) => out.push(x);
  try { asked(desk, [a.id]); } finally { console.log = log; }
  expect(JSON.parse(out[0]!)).toMatchObject({ answer: "yes", answeredBy: { who: "delegate", openId: UMA, name: "Uma" }, under: { scope: "group", chat: G, people: ["Kit", "Uma"], highRisk: false } });
});

test("a written answer is passed on as words, and the reply stays with this one question", async () => {
  await set({ chat: G }, KIT);
  const a = await put({ chat: G, under: write(ANN, "what about the page?") });
  expect(sends[0]).toContain("+messages-reply");
  react(posted(a), "THUMBSUP", KIT);
  write(KIT, "after lunch please", { reply_to: posted(a) });
  await look();
  expect(stored(a.id)).toMatchObject({ state: "words", words: "after lunch please" });
  expect(answerNote(stored(a.id), "zh")).toContain("没说同意就别做");
  chat.push({ ...chat[0]!, message_id: "om_x", chat_id: "oc_elsewhere" });
  await expect(put({ chat: G, under: "om_x" }, {}, "Shall we also switch the footer?")).rejects.toThrow("--reply-to");
});

test("the user's own answer comes first, also afterwards; what a session sent from their account is not theirs", async () => {
  await set({ chat: G }, KIT);
  const a = await put();
  const bySession = write(ME, "yes, go", { reply_to: posted(a) });
  recordSent(process.env, { ids: [bySession], text: "yes, go" });
  await look();
  expect(stored(a.id).state).toBe("open");
  react(posted(a), "THUMBSUP", KIT);
  react(posted(a), "ThumbsDown", ME);
  await look();
  expect(stored(a.id)).toMatchObject({ state: "no", by: { who: "user", id: ME } });
  const b = await put({ chat: G }, {}, "Shall we also switch the footer?");
  react(posted(b), "THUMBSUP", KIT);
  await look();
  expect(stored(b.id).by?.id).toBe(KIT);
  later(2 * HOUR);
  write(ME, "not this week", { reply_to: posted(b) });
  await look();
  expect(stored(b.id)).toMatchObject({ state: "words", words: "not this week", by: { who: "user" }, before: { state: "yes", by: { id: KIT } } });
  expect(woken.at(-1)!.text).toContain("the earlier answer does not");
  // And from the tab, while somebody else is asked.
  const c = await put({ chat: G }, {}, "Shall we switch the header too?");
  expect(decide(desk, c.id, "yes", "tab")).toBeTrue();
  expect(stored(c.id).by).toEqual({ who: "user", id: ME });
});

test("an objection before the start stops it and goes to the user", async () => {
  await set({ chat: G }, KIT, UMA);
  const a = await put();
  react(posted(a), "THUMBSUP", KIT);
  await look();
  write(UMA, "fine by me +1", { reply_to: posted(a) });
  write(UMA, "ok", { reply_to: posted(a) });
  await look();
  expect(stored(a.id).state).toBe("yes");
  woken = [];
  later(60_000);
  const message = posted(a);
  write(UMA, "please wait, the demo is today", { reply_to: message });
  await expect(begin(desk, a.id)).rejects.toThrow("Do not start"); // looks once more by itself
  expect(stored(a.id)).toMatchObject({ state: "open", moved: { yes: "Kit", no: "Uma", said: "please wait, the demo is today" }, before: { state: "yes" } });
  expect(stored(a.id).to).toBeUndefined();
  expect(woken[0]!.text).toContain("that yes no longer counts");
  await pollAsks(desk);
  expect(told.at(-1)).toContain("Kit agreed, then Uma objected");
  react(message, "THUMBSUP", KIT);
  await look();
  expect(stored(a.id).state).toBe("open"); // now only the user
  decide(desk, a.id, "yes", "tab");
  expect((await begin(desk, a.id)).begun).toBeNumber();
});

test("an objection after the start tells the session and the user, once, and the record stays", async () => {
  await set({ chat: G }, KIT, UMA);
  const a = await put();
  react(posted(a), "THUMBSUP", KIT);
  await look();
  await begin(desk, a.id);
  woken = []; told = [];
  react(posted(a), "ThumbsDown", UMA);
  await look();
  await look();
  expect(stored(a.id)).toMatchObject({ state: "yes", objected: { by: { id: UMA } } });
  expect(woken).toHaveLength(1);
  expect(woken[0]!.text).toContain("You have begun: stop");
  expect(told).toHaveLength(1);
  expect(told[0]).toContain("Uma objects");
});

test("without the group they are asked one by one in direct chats: the first, then the next instead of a reminder", async () => {
  await set({ project: "atlas" }, KIT, UMA);
  inGroup = [ME, ANN];
  const a = await put({ chat: G, project: "atlas" });
  expect(chat.map((m) => m.chat_id)).toEqual([dm(KIT)]);
  expect(chat[0]!.content).toBe(TEXT); // no mention
  await look();
  expect(sends).toHaveLength(1);
  later(4 * HOUR);
  await look();
  expect(chat.map((m) => m.chat_id)).toEqual([dm(KIT), dm(UMA)]);
  later(5 * HOUR);
  await look();
  expect(sends).toHaveLength(2); // nobody is asked twice
  write(KIT, "yes", { chat_id: dm(KIT) }); // people do not quote there
  await look();
  expect(stored(a.id)).toMatchObject({ state: "words", words: "yes", by: { id: KIT, scope: { kind: "project", project: "atlas" } } });
  expect(answerNote(stored(a.id), "en")).toContain("for the project atlas");
});

test("in a direct chat an answer without a quote counts only while it is clear what it is about", async () => {
  await set({ all: true }, KIT);
  const a = await put({}), b = await put({}, {}, "Shall we also switch the footer?");
  write(KIT, "yes", { chat_id: dm(KIT) });
  await look();
  expect(openAsks(desk)).toHaveLength(2);
  write(KIT, "no, later", { chat_id: dm(KIT), reply_to: posted(b) });
  await look();
  expect([stored(a.id).state, stored(b.id).state]).toEqual(["open", "words"]);
  write(ME, "how was the trip?", { chat_id: dm(KIT) });
  await look();
  chat = chat.filter((m) => m.content !== "yes");
  write(KIT, "great", { chat_id: dm(KIT) });
  const c = await put({}, {}, "Shall we switch the header too?");
  decide(desk, a.id, "no", "tab");
  write(ME, "see you there", { chat_id: dm(KIT) });
  write(KIT, "sure", { chat_id: dm(KIT) });
  await look();
  expect(stored(c.id).state).toBe("open"); // that was about the trip
});

test("silence: one reminder by day, then it lapses and is no yes", async () => {
  await set({ chat: G }, KIT);
  const a = await put();
  later(4 * HOUR);
  await look();
  await look();
  expect(sends).toHaveLength(2);
  expect(sends[1]).toContain("+messages-reply");
  write(KIT, "?", { reply_to: "om_nothing" });
  later(18 * HOUR); // the night after
  await look();
  expect(sends).toHaveLength(2);
  later(3 * HOUR);
  await look();
  expect(stored(a.id).state).toBe("expired");
  expect(woken.at(-1)!.text).toContain("No answer is not a yes");
  expect(woken.at(-1)!.text).toContain("--user");
  await expect(begin(desk, a.id)).rejects.toThrow("expired");
});

test("nothing goes out at night, and a reply to the reminder counts", async () => {
  await set({ chat: G }, KIT);
  setSystemTime(new Date(2026, 11, 24, 23, 30));
  const a = await put();
  await look();
  expect(sends).toEqual([]);
  setSystemTime(new Date(2026, 11, 25, 8, 5));
  await look();
  expect(sends).toHaveLength(1);
  later(4 * HOUR);
  await look();
  write(KIT, "go ahead", { reply_to: stored(a.id).to!.posts[0]!.reminder! });
  await look();
  expect(stored(a.id).words).toBe("go ahead");
});

test("ending the setting takes the question back to the user, and a yes of somebody who was taken off does not count", async () => {
  await set({ chat: G }, KIT, UMA);
  const a = await put();
  await perform(desk, acts().find((x) => x.do === "undelegate" && x.id === KIT)!, undefined);
  react(posted(a), "THUMBSUP", KIT);
  await look();
  expect(stored(a.id).state).toBe("open");
  const by: By = { who: "delegate", id: KIT };
  expect(decide(desk, a.id, "yes", "lark", undefined, Date.now(), false, by)).toBeFalse();
  await perform(desk, acts().find((x) => x.do === "undelegate" && !x.id)!, undefined);
  react(posted(a), "THUMBSUP", UMA);
  await look();
  expect(stored(a.id)).toMatchObject({ state: "open", moved: { names: "Kit, Uma" } });
  expect(told.at(-1)).toContain("you changed the setting");
  // Agreed, then ended before the start.
  await set({ chat: G }, KIT);
  const b = await put({ chat: G }, {}, "Shall we also switch the footer?");
  react(posted(b), "THUMBSUP", KIT);
  await look();
  await perform(desk, acts().find((x) => x.do === "undelegate" && !x.id)!, undefined);
  await expect(begin(desk, b.id)).rejects.toThrow("ended the setting");
});

test("what cannot be sent goes to the user after a few tries, with one key for all of them", async () => {
  await set({ chat: G }, KIT);
  const send = desk.api.get, keys: string[] = [];
  desk.api.get = async (...args: string[]) => { if (args[1] === "+messages-send" && args.includes("--chat-id")) { keys.push(args[args.indexOf("--idempotency-key") + 1]!); throw Error("offline"); } return send(...args); };
  const a = await put();
  for (let i = 0; i < 6; i++) await look();
  expect(new Set(keys).size).toBe(1);
  expect(keys).toHaveLength(5);
  expect(stored(a.id).to).toBeUndefined();
  expect(told.at(-1)).toContain(TEXT);
  lark = false;
  expect(await askThem(desk, S, "Shall we also switch the footer?", { chat: G })).toMatchObject({ why: "gone" });
});

test("a paused group, a trial and people the user wants to see first: the user is asked", async () => {
  await set({ chat: G }, KIT);
  desk.set("review", [G]);
  expect(goesTo(desk, { chat: G }, TEXT, {})).toEqual({ why: "shown" });
  desk.set("review", []);
  desk.set("trial", true);
  expect(goesTo(desk, { chat: G }, TEXT, {})).toEqual({ why: "held" });
});

test("the text is checked before it goes out", async () => {
  await set({ chat: G }, KIT);
  const bad = async (text: string, why: string) => { await expect(put({ chat: G }, {}, text)).rejects.toThrow(why); };
  await bad("Can claude-aaaa0001 go on with the layout?", "secret, an ID");
  await bad("Merge 3f9ac1d27b into the test branch?", "secret, an ID");
  await bad("See /Users/x/notes, fine to go on?", "secret, an ID");
  await bad("Shikigami wants to know if the layout is fine", "Write as the user");
  await bad("Remo Vale asks if the layout is fine", "names the user");
  await bad("Is the layout fine? ".repeat(20), "Too long");
  expect(sends).toEqual([]);
  expect(openAsks(desk)).toEqual([]);
  // What was said in a direct chat that this session answers stays there.
  desk.set("direct:" + dm(ANN), true);
  updateState(process.env, (x) => { (x as unknown as { party: object }).party = { members: [{ chat: dm(ANN), owner: S, active: 1, title: "Ann" }] }; });
  write(ANN, "honestly I think the new layout looks rather cheap to our partners", { chat_id: dm(ANN) });
  await bad("The new layout looks rather cheap to our partners. Keep the old one?", "direct chat");
  // Chinese goes through the style check.
  const slop = join(tempDir("slop-"), "slop"), env = { HOME: tempDir("home-"), PATH: "/usr/bin:/bin", OCS_STOP_SLOP: slop };
  writeFileSync(slop, '#!/bin/sh\necho \'{"meta":{"mode":"chat"},"items":[{"id":"IM3","flagged":false}]}\'\n'); chmodSync(slop, 0o755);
  expect(textHits("测试页换成新版行吗？不行我再换回去", [], [], "zh", [], env)).toEqual([]);
  expect(textHits("测试页换成新版行吗？", [], [], "zh", [], { ...env, OCS_STOP_SLOP: "off" }).join()).toContain("没跑成");
  expect(textHits("这条请示你看下", [], [], "zh", [], env).join()).toContain("请示");
  // No more than three wait at once.
  for (const x of ["footer", "header", "sidebar"]) await put({ chat: G }, {}, "Shall we switch the " + x + "?");
  await bad("Shall we switch the menu?", "already wait");
});

test("asking somebody else does not use up the user's three a day", async () => {
  await set({ chat: G }, KIT);
  for (const x of ["footer", "header", "sidebar"]) { const a = await put({ chat: G }, {}, "Shall we switch the " + x + "?"); decide(desk, a.id, "no", "tab"); }
  expect(instead(desk, S, TEXT, {})).toBeUndefined();
});

test("the Mac app shows whom a request waits for, and sets people only with the ID of its question", async () => {
  const deps: Deps = { now: Date.now, mayAct: async () => true, run: async () => "", running: () => true, touched: () => {}, tabs: () => ({}), hasRex: () => true, sessions: () => undefined as never };
  const s = new AppSession(desk, deps), act = (what: string, more: object = {}) => s.handle(JSON.stringify({ id: 1, do: "act", act: { do: what, ...more } })) as Promise<any>;
  desk.set("heartbeat", Date.now()); desk.set("lastPoll", Date.now());
  await suggest(desk, S, { all: true }, [KIT, UMA]);
  expect((s.state() as any).suggested).toMatchObject([{ id: "all", scope: "all", people: [{ id: KIT, name: "Kit" }, { id: UMA }] }]);
  const { ask } = await act("delegate", { id: "all" });
  expect(ask.detail).toContain("affects all groups and direct chats");
  expect(settings(desk)).toEqual([]);
  expect(await s.handle(JSON.stringify({ id: 2, do: "confirm", question: ask.question }))).toEqual({ id: 2, ok: {} });
  expect((s.state() as any).delegates).toMatchObject([{ id: "all", scope: "all", grave: false }]);
  const a = await put({});
  expect((s.state() as any).asks).toMatchObject([{ id: a.id, waitsFor: "Kit" }]);
  expect((s.state() as any).asks[0].canLater).toBeUndefined();
  expect((await act("grave", { id: "all" })).ask.detail).toContain("cannot be undone");
  expect(await act("undelegate", { id: "all", person: KIT })).toEqual({ id: 1, ok: {} });
  expect(settings(desk)[0]!.people).toEqual([{ id: UMA, name: "Uma" }]);
  expect(await act("undelegate", { id: "all", person: "ou_x" })).toMatchObject({ error: "gone" });
  deps.mayAct = async () => false;
  for (const x of ["delegate", "undelegate", "grave", "ungrave", "nodelegate"]) expect(await act(x, { id: "all" })).toMatchObject({ error: "readonly" });
});

test("no command sets, ends or widens it", async () => {
  for (const args of [["delegate", "--all", KIT], ["delegate", "set", KIT], ["delegate", "end", "all"], ["delegate", "grave", "all"]]) await expect(oncall(args, undefined, () => S)).rejects.toThrow();
});

test("their answer is the asking session's: on-call and the group's session leave it alone", async () => {
  const home = tempDir("answer-");
  asking({ OCS_HOME: home }, G, [KIT], "om_q");
  const state = readState({ OCS_HOME: home });
  expect(isAnswer(state, { reply_to: "om_q", sender: { id: KIT } })).toBe(true);
  expect(isAnswer(state, { reply_to: "om_q", sender: { id: UMA } })).toBe(false);
  expect(isAnswer(state, { reply_to: "om_other", sender: { id: KIT } })).toBe(false);
  expect(isAnswer(state, { reply_to: null, sender: { id: KIT } })).toBe(false);

  const t: Target = { chat: G, scope: "group", name: "Team", since: 1 }, api = new OncallApi(ME), d = new Desk(api, tempDir("answer-desk-"));
  const plan: Plan = { owner: ME, epoch: "one", allSince: 0, targets: { [G]: t }, excluded: [] };
  d.set("plan", plan);
  asking(process.env, G, [KIT], "om_q");
  const reply = (id: string, by: string) => ({ chat_id: G, message_id: id, msg_type: "text", content: "Can you use the old one?", reply_to: "om_q", sender: { id: by, sender_type: "user" }, create_time: clock() });
  api.read = async () => ({ messages: [reply("om_r1", KIT)] as never, has_more: false });
  await d.scan(plan, t);
  expect(d.rooms()).toEqual([]);
  // The same words from somebody who was not asked are looked at.
  api.read = async () => ({ messages: [reply("om_r2", UMA), reply("om_r1", KIT)] as never, has_more: false });
  await d.scan(plan, t);
  expect(d.rooms()).toHaveLength(1);
  d.db.close();
});

test("the command line passes the flags of delegate suggest on", async () => {
  const home = tempDir("delegate-cli-"), env = { ...process.env, HOME: home, OCS_HOME: home, SHIKIGAMI_HOME: home, LANG: "en_US.UTF-8" };
  for (const flags of [["--chat", G], ["--project", "Shop"], ["--all"]]) {
    const p = Bun.spawn([process.execPath, join(import.meta.dir, "../src/cli.ts"), "lark", "oncall", "delegate", "suggest", ...flags, KIT], { env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
    const said = await new Response(p.stderr).text() + await new Response(p.stdout).text();
    await p.exited;
    // It gets as far as the command itself, which has nobody to suggest to in an empty home.
    expect(said).not.toMatch(/unknown (?:flag|option)|usage/i);
    expect(said).toMatch(/not set up|Only for a session|session/i);
  }
});
