// A phone is paired from away: the link comes from a session, the yes from the user's own Lark, and only the signed app acts on it.
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { join } from "node:path";
import { AppSession, PROTOCOL, type Deps } from "../src/platforms/lark/oncall-app.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { decide, openAsks, phoneAsks, pollAsks, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { PAIR_PAGE, phone, Phones } from "../src/platforms/lark/oncall-phone.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", LINK = "shikigami-pair:tcABC_-1", Q = { key: "nodekey:aa", name: "iPhone", code: "012345" };
const before = process.env.OCS_HOME;
let desk: Desk, sent: string[], mine: object[], reactions: object[], ran: string[][], said: any[], may: boolean, now: number, app: Phones;
const react = (emoji: string, by = ME) => reactions.push({ reaction_type: { emoji_type: emoji }, operator: { operator_id: by } });
const until = () => new Date(now + 1_800_000).toISOString();
const answers = () => said.filter((m) => m.answer).map((m) => m.answer);
beforeEach(() => {
  process.env.OCS_HOME = tempDir("phone-ocs-");
  sent = []; mine = []; reactions = []; ran = []; said = []; may = true; now = Date.now();
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.self = async () => mine as never;
  api.get = async (...args: string[]) => {
    if (args[1] === "reactions") return { items: reactions };
    sent.push(args[args.indexOf("--text") + 1]!);
    return { message_id: "om_" + sent.length };
  };
  desk = new Desk(api, join(tempDir("phone-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  desk.exec = async (...c) => { ran.push(c); return ""; };
  app = new Phones(desk, { now: () => now, mayAct: async () => may, say: (m) => said.push(m) });
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

/** Runs the command; `step` is what happens at every look of it. */
async function get(step: () => Promise<unknown>, starts: string[] = []) {
  const out = spyOn(console, "log").mockImplementation(() => {});
  try {
    await phone(desk, [], { now: () => now, sleep: async (ms) => { now += ms; await step(); }, start: async () => starts.push("app"), running: () => true });
    return JSON.parse(out.mock.calls[0]![0] as string);
  } finally { out.mockRestore(); }
}

test("a session gets the link from the app, for the web page that opens the phone's app", async () => {
  const got = await get(async () => { await app.look(); if (said.some((m) => m.want)) await app.told({ link: LINK, until: until(), asking: null }); });
  expect(got).toMatchObject({ link: PAIR_PAGE + "#tcABC_-1", agree: ["lark", "mac"] });
  expect(said).toEqual([{ event: "phone", want: true }]);
  expect(desk.get("phone:want") ?? null).toBeNull(); // the secret does not stay
});

test("an app that does not run is started once; one that is not ours gives nothing", async () => {
  const starts: string[] = [];
  may = false;
  await expect(get(() => app.look(), starts)).rejects.toThrow("did not answer");
  expect(starts).toEqual(["app"]);
  expect(said).toEqual([]);
  may = true;
  await expect(get(async () => { await app.look(); await app.told({ link: "", error: "no relay answers" }); })).rejects.toThrow("no relay answers");
});

test("the user agrees in Lark, and the app hears it once", async () => {
  await app.told({ link: LINK, until: until(), asking: Q });
  await app.told({ link: LINK, until: until(), asking: Q });
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("012 345");
  expect(sent[0]).toContain("iPhone");
  react("THUMBSUP", "ou_other");
  await pollAsks(desk, now); await app.look();
  expect(answers()).toEqual([]);
  react("THUMBSUP");
  await pollAsks(desk, now); await app.look(); await app.look();
  expect(answers()).toEqual([{ key: Q.key, yes: true }]);
  expect(ran.filter((c) => c[0] === "ocs")).toEqual([]); // no session is told
  await app.told({ link: LINK, until: until(), asking: Q }); // the app has not acted yet
  expect(sent).toHaveLength(1);
});

test("the six digits as a reply are a yes, anything else is a no", async () => {
  for (const [said_, yes] of [["012 345", true], ["012346", false], ["是我", false]] as const) {
    const key = "nodekey:" + said_;
    await app.told({ link: LINK, until: until(), asking: { ...Q, key } });
    mine = [{ message_id: "om_r", reply_to: "om_" + sent.length, msg_type: "text", content: said_, sender: { id: ME } }];
    await pollAsks(desk, now); await app.look();
    expect(answers().at(-1)).toEqual({ key, yes });
  }
});

test("a request ends with its phone, its time, and another phone", async () => {
  await app.told({ link: LINK, until: until(), asking: Q });
  await app.told({ link: LINK, until: until(), asking: { ...Q, key: "nodekey:bb", code: "999999" } });
  expect(openAsks(desk).map((a) => a.phone?.key)).toEqual(["nodekey:bb"]);
  await app.told({ link: "", until: "0001-01-01T00:00:00Z", asking: null });
  expect(openAsks(desk)).toEqual([]);
  await app.told({ link: LINK, until: until(), asking: { ...Q, key: "nodekey:cc" } });
  react("THUMBSUP");
  now += 1_801_000;
  await pollAsks(desk, now); await app.look();
  expect(phoneAsks(desk).at(-1)!.state).toBe("expired");
  expect(answers()).toEqual([]);
});

test("a paired phone neither sees the request nor answers it, and cannot speak for the app", async () => {
  const deps = { now: () => now, mayAct: async () => true, run: async () => "", running: () => true, touched: () => {}, tabs: () => ({}), hasRex: () => false } as unknown as Deps;
  const s = new AppSession(desk, deps), send = (m: object) => s.handle(JSON.stringify(m)) as Promise<any>;
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  await app.told({ link: LINK, until: until(), asking: Q });
  const a = openAsks(desk)[0] as Ask;
  expect((s.state() as any).asks).toEqual([]);
  for (const verb of ["agree", "refuse"]) expect(await send({ id: 2, do: "act", act: { do: verb, id: a.id } })).toMatchObject({ error: "gone" });
  expect(await send({ id: 3, do: "phones", now: { asking: null } })).toMatchObject({ error: "unknown" });
  s.phones = app; may = true;
  expect(await send({ id: 4, do: "phones", now: { link: LINK, until: until(), asking: Q } })).toEqual({ id: 4, ok: {} });
  expect(openAsks(desk)).toHaveLength(1);
  decide(desk, a.id, "yes", "tab");
  may = false; // another program took the app's place
  await app.look();
  expect(answers()).toEqual([]);
});
