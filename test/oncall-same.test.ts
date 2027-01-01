import { afterEach, beforeEach, expect, test } from "bun:test";
import { AppSession, PROTOCOL, type Deps } from "../src/platforms/lark/oncall-app.ts";
import { answerNote, asked, decide, openAsks, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { lostPhone } from "../src/platforms/lark/oncall-phone.ts";
import { didSame, never, proposal, sames, Shares, underSame, uses, type Same } from "../src/platforms/lark/oncall-same.ts";
import { endPermit, permits } from "../src/platforms/lark/permits.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const HOUR = 3_600_000, DAY = 24 * HOUR;
const plan = { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] };
let desk: Desk, now: number, may: boolean, said: any[], app: Shares, kept: Same[];
beforeEach(() => {
  desk = new Desk(undefined, tempDir("same-"));
  desk.set("plan", plan);
  now = 1_798_800_000_000; may = true; said = []; kept = [];
  app = new Shares(desk, { now: () => now, mayAct: async () => may, say: (m) => said.push(m) });
});
afterEach(() => desk.db.close());

const put = (id: string, more: Partial<Ask> = {}) => desk.set("ask:" + id, { id, owner: "claude-a", text: "把分支合进 test 并部署测试环境", at: now, state: "open", same: proposal("星图", "合并到 test、部署测试环境"), ...more });
/** What the app does after the click: it keeps the yes, and says what it has. */
const click = (id: string, text = "合并到 test、部署测试环境", until = now + 10 * HOUR) => { const a = desk.get<Ask>("ask:" + id)!, s = app.give(id, { project: a.same!.project, request: a.text }, (x) => x.text, text, until); if (typeof s !== "string") { kept.push(s); app.told(kept); } return s; };
/** Another session goes by it, while the app looks every now and then. */
const go = (id: string, text = "部署测试环境 1.4", o: { undo?: string; project?: string; from?: string; answers?: boolean } = {}) =>
  underSame(desk, o.from ?? "claude-b", o.project ?? "星图", id, text, o.undo ?? "切回 1.3", async () => { now += 200; if (o.answers !== false) await app.look(); }, () => now);

test("a yes given in the window holds for another session of the project, and each use is noted with the yes it went by", async () => {
  put("a1");
  const s = click("a1") as Same;
  expect(desk.get<Ask>("ask:a1")).toMatchObject({ state: "yes", via: "tab", gave: { id: s.id } });
  expect(answerNote(desk.get<Ask>("ask:a1")!, "zh")).toContain("oncall ask --under " + s.id);
  const got = await go(s.id);
  expect(got).toMatchObject({ text: "合并到 test、部署测试环境", until: s.until });
  expect(desk.get<Ask>("ask:" + got.id)).toMatchObject({ owner: "claude-b", state: "yes", via: "same", told: true, under: { id: s.id, text: s.text, undo: "切回 1.3" } });
  expect(permits(desk, now, () => false)).toMatchObject([{ kind: "same", id: s.id, to: "星图", text: s.text, count: 1 }]);
  expect(didSame(desk, now - HOUR, now)).toMatchObject([{ by: "claude-b", what: "部署测试环境 1.4", undo: "切回 1.3", under: s.text }]);
  // It is not the user's own answer to that session, and says so.
  const lines: string[] = [], log = console.log;
  console.log = (x: string) => { lines.push(x); };
  try { asked(desk, ["--others"]); asked(desk, [got.id]); } finally { console.log = log; }
  expect(JSON.parse(lines[0]!).agreed.map((x: { id: string }) => x.id)).toEqual(["a1"]);
  expect(JSON.parse(lines[1]!)).toMatchObject({ via: "same", under: { id: s.id } });
  expect(desk.db.query("select 1 from local where k glob 'same-try:*'").all()).toEqual([]);
});

test("the user can make it narrower, and the text they saw is what holds", async () => {
  put("a1");
  const s = click("a1", "只部署测试环境") as Same;
  expect(s.text).toBe("只部署测试环境");
  expect((await go(s.id)).text).toBe("只部署测试环境");
});

test("no session can make such a yes: not in the database, not with an answer in Lark or on the tab, not through another program", async () => {
  const forged: Same = { id: "f0", project: "星图", text: "什么都行", at: now, until: now + DAY };
  app.told([]);
  desk.set("same-shown", [forged]);
  await expect(go("f0")).rejects.toThrow("Not agreed");
  expect(sames(desk, now)).toEqual([]); // and the app's own word stands there again
  // Nobody has said yet what the app has.
  app = new Shares(desk, { now: () => now, mayAct: async () => may, say: (m) => said.push(m) });
  desk.set("same-shown", [forged]);
  await expect(go("f0")).rejects.toThrow("did not confirm");
  // Every other way to say yes holds for the one request.
  app.told([]);
  for (const via of ["lark", "tab", "chat"] as const) for (const always of [false, true, "wide"] as const) {
    put("a1");
    decide(desk, "a1", "yes", via, undefined, now, always);
    expect(desk.get<Ask>("ask:a1")!.gave).toBeUndefined();
    await app.look();
    expect(sames(desk, now)).toEqual([]);
  }
  // A yes that the user did give cannot be stretched there, nor brought back after its end.
  put("a2");
  const s = click("a2") as Same;
  desk.set("same-shown", [{ ...s, text: "发生产也行", until: now + 6 * DAY }]);
  await expect(go(s.id, "发布生产 1.4")).rejects.toThrow("Not agreed");
  expect(sames(desk, now)).toEqual([s]);
  endPermit(desk, "same", s.id, now, () => false);
  await app.look();
  desk.set("same-ended", null);
  desk.set("same-shown", [s]);
  await expect(go(s.id)).rejects.toThrow("Not agreed");
});

test("what was changed while the user read it is not agreed to", async () => {
  put("a1");
  const seen = { project: "星图", request: desk.get<Ask>("ask:a1")!.text }, give = () => app.give("a1", seen, (x) => x.text, "部署测试环境", now + HOUR);
  put("a1", { same: proposal("别的项目", "部署测试环境") });
  expect(give()).toBe("gone");
  put("a1", { text: "把 1.4 发布到生产" });
  expect(give()).toBe("gone");
  for (const wrong of [{ ...seen, project: "" }, { ...seen, request: "" }]) { put("a1"); expect(app.give("a1", wrong, (x) => x.text, "部署测试环境", now + HOUR)).toBe("gone"); }
  expect(desk.get<Ask>("ask:a1")!.state).toBe("open");
  expect(give()).toMatchObject({ project: "星图", text: "部署测试环境" });
});

test("the app's line takes it from its own window alone", async () => {
  const deps = { now: () => now, mayAct: async () => may, run: async () => null, running: () => true, touched: () => {}, tabs: () => ({}), hasRex: () => false, sessions: () => { throw Error("no"); }, doing: () => undefined, names: async () => ({}), blocked: () => [], awaits: () => [], ask: async () => { throw Error("no"); } } as unknown as Deps;
  const s = new AppSession(desk, deps), send = (m: object) => s.handle(JSON.stringify(m)) as Promise<any>;
  const shown = () => (s.state() as any).asks[0] ?? { same: {}, text: "" };
  const give = (id: string, text = "部署测试环境", a = shown()) => send({ id: 1, do: "act", act: { do: "sm-give", id, project: a.same?.project, request: a.text, text, until: new Date(now + HOUR).toISOString() } });
  put("a1", { text: "把分支合进 test 并部署测试环境。\n  撤回：切回 1.3，约 1 分钟 <ok> & \"完\"", checked: "看过部署记录", advise: "照常部署" });
  // The process of a phone never gets the window's part.
  await send({ id: 1, do: "hello", protocol: PROTOCOL });
  expect(await give("a1")).toMatchObject({ error: "readonly" });
  expect(await send({ id: 1, do: "same", list: [{ id: "f", project: "星图", text: "x", at: now, until: now + HOUR }] })).toMatchObject({ error: "unknown" });
  expect((s.state() as any).asks[0].same).toBeUndefined();
  s.shares = new Shares(desk, { now: () => now, mayAct: async () => may, say: () => {} });
  await send({ id: 1, do: "hello", protocol: PROTOCOL, people: true });
  expect((s.state() as any).asks[0].same).toEqual({ project: "星图", text: "合并到 test、部署测试环境" });
  // A program that is not our signed app.
  may = false;
  expect(await give("a1")).toMatchObject({ error: "readonly" });
  expect(await send({ id: 1, do: "same", list: [] })).toMatchObject({ error: "readonly" });
  expect(openAsks(desk)).toHaveLength(1);
  may = true;
  expect(await give("a1", "删掉旧数据")).toMatchObject({ error: "never" });
  expect(openAsks(desk)).toHaveLength(1);
  const got = await give("a1");
  expect(got.ok).toMatchObject({ project: "星图", text: "部署测试环境", until: new Date(now + HOUR).toISOString() });
  expect(await give("a1")).toMatchObject({ error: "gone" });
});

test("what cannot be undone is asked about each time", async () => {
  for (const x of ["删掉旧分支", "清空测试库", "续费服务器", "给小林加权限", "换掉密钥", "强推 main", "delete the old rows", "drop table x", "pay the invoice", "grant access", "rotate the API key", "git push --force", "rm -rf build", "データを削除", "支払いをする", "borrar los datos", "eliminar la rama", "comprar un dominio", "d" + String.fromCodePoint(0x200b) + "elete it", "ｄｅｌｅｔｅ it"]) expect([x, never(x)]).toEqual([x, true]);
  for (const x of ["合并到 test、部署测试环境", "重启测试服务", "merge into test and deploy to staging", "テスト環境にデプロイ", "desplegar en pruebas", "guardar un borrador", "switch the drill on"]) expect([x, never(x)]).toEqual([x, false]);
  expect(() => proposal("星图", "部署测试环境，删旧数据")).toThrow("never covers");
  expect(() => proposal("", "部署测试环境")).toThrow("needs a project");
  // Not offered at all for such a request.
  for (const more of [{ final: "数据没了" }, { blocked: true }, { text: "删掉旧库" }, { mandate: { hours: 2, with: [] } }, { calm: true }] as Partial<Ask>[]) { put("a1", more); expect(click("a1")).toBe("gone"); }
  put("a1");
  expect(click("a1", "部署测试环境，也可以删数据")).toBe("never");
  const s = click("a1") as Same;
  await expect(go(s.id, "删掉测试库再部署")).rejects.toThrow("asked about each time");
  await expect(go(s.id, "把 1.4 发布到生产")).rejects.toThrow("about production");
  for (const undo of ["", " ", "无法撤回", "不能", "none", "cannot be undone"]) await expect(go(s.id, "部署测试环境", { undo })).rejects.toThrow("cannot be undone");
  // The app checks again, for one that did not go through the command.
  desk.set("same-try:x", { owner: "claude-b", same: s.id, project: "星图", text: "删掉测试库", undo: "从备份恢复", at: now });
  await app.look();
  expect(desk.get<{ answer: string }>("same-try:x")!.answer).toBe("no");
  expect(uses(desk)).toEqual([]);
});

test("another project, the end of its time, a wrong id and an app that does not run: the user is asked", async () => {
  put("a1");
  const s = click("a1") as Same;
  await expect(go(s.id, undefined, { project: "别的项目" })).rejects.toThrow("in this project now");
  await expect(go("nope")).rejects.toThrow("Not agreed");
  await expect(go(s.id, undefined, { answers: false })).rejects.toThrow("did not confirm");
  now = s.until;
  await expect(go(s.id)).rejects.toThrow("Not agreed");
  expect(permits(desk, now, () => false)).toEqual([]);
  put("a2");
  expect(click("a2", "x", now + 7 * DAY + 1)).toBe("gone");
  expect(click("a2", "x", now)).toBe("gone");
  expect(click("a2", "x", NaN)).toBe("gone");
  expect(click("a2", "x", now + 7 * DAY)).toMatchObject({ project: "星图" });
});

test("taken back, it ends at once, before the app has heard of it", async () => {
  put("a1");
  const s = click("a1") as Same;
  await go(s.id);
  expect(endPermit(desk, "same", s.id, now, () => false)).toBeTrue();
  expect(endPermit(desk, "same", s.id, now, () => false)).toBeFalse();
  expect(permits(desk, now, () => false)).toEqual([]);
  await expect(go(s.id)).rejects.toThrow("Not agreed");
  // Also for one that was waiting already.
  desk.set("same-try:x", { owner: "claude-b", same: s.id, project: "星图", text: "部署测试环境", undo: "切回", at: now });
  await app.look();
  expect(desk.get<{ answer: string }>("same-try:x")!.answer).toBe("no");
  expect(said).toEqual([{ event: "same", drop: [s.id] }]);
  await app.look();
  expect(said).toHaveLength(1);
});

test("one from a phone says so, and ends with the phone", async () => {
  put("a1"); put("a2");
  const mac = click("a1") as Same, s = { ...(click("a2") as Same), phone: "iPhone" };
  kept = [mac, s];
  app.told(kept);
  expect((await go(s.id)).until).toBe(s.until);
  expect(permits(desk, now, () => false).map((p) => [p.id, p.phone])).toEqual([[mac.id, undefined], [s.id, "iPhone"]]);
  lostPhone(desk, now);
  expect(sames(desk, now).map((x) => x.id)).toEqual([mac.id]);
  await expect(go(s.id)).rejects.toThrow("Not agreed");
  await app.look();
  expect(said).toContainEqual({ event: "same", drop: [s.id] });
});

test("a phone hears of the kind of work where the Mac takes what it signs, and still cannot give it by itself", async () => {
  const deps = { now: () => now, mayAct: async () => true, run: async () => null, running: () => true, touched: () => {}, tabs: () => ({}), hasRex: () => false } as unknown as Deps;
  const s = new AppSession(desk, deps), send = (m: object) => s.handle(JSON.stringify(m)) as Promise<any>;
  put("a1");
  await send({ id: 1, do: "hello", protocol: PROTOCOL, seal: true });
  const a = (s.state() as any).asks[0];
  expect(a.same).toEqual({ project: "星图", text: "合并到 test、部署测试环境" });
  expect(await send({ id: 1, do: "act", act: { do: "sm-give", id: "a1", project: "星图", request: a.text, text: "部署测试环境", until: new Date(now + HOUR).toISOString() } })).toMatchObject({ error: "readonly" });
  expect(openAsks(desk)).toHaveLength(1);
});
