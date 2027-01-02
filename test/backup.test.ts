// The copies on this computer, and going back to one. All names here are made up.
import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { copies, copyOf, dailyCopy, forgetCopies, makeCopy } from "../src/backup.ts";
import { Ledger } from "../src/daily.ts";
import { LOCALES } from "../src/i18n.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { isFree, setFree } from "../src/platforms/lark/oncall-mandate.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { FileTrouble, seal, unseal, type Content } from "../src/backup-file.ts";
import { backupCommand, backupPage, deskAnyway, fileCommand, GOES_BACK, goBack, movedHere, OWN_RULE, pack, stoppedThere, unpack } from "../src/platforms/oncall-backup.ts";
import { TELEGRAM_CHAT } from "../src/platforms/telegram/chat.ts";
import { readState, registerWatch, updateState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const NOW = new Date(2026, 4, 20, 9).getTime(), DAY = 864e5;
let env: NodeJS.ProcessEnv, home: string, main: Desk, side: Desk;
const target = (chat: string, name: string) => ({ chat, name, scope: "person" as const, since: 1, peer: "P_" + name });
const plan = (owner: string, ...names: string[]) => ({ owner, epoch: "e1", allSince: 0, excluded: [], targets: Object.fromEntries(names.map((n) => ["C_" + n, target("C_" + n, n)])) });
const desks = () => {
  main = new Desk(new OncallApi(), join(home, "oncall"));
  side = new Desk(new OncallApi(), join(home, "oncall", "slack"));
  (side as { app: string }).app = "slack";
  main.others.push(side);
};
const follow = (id: string, more: object = {}) => ({ id, account: "U1", chat: "C_Kit", name: "Kit", scope: "person", wish: "ask about the plan", noted: 1, due: NOW, exact: false, state: "set", rev: 0, ...more });
beforeEach(() => {
  const root = tempDir("backup-");
  home = join(root, "shiki");
  env = { HOME: root, SHIKIGAMI_HOME: home, OCS_HOME: join(root, "ocs") };
  for (const d of ["slack"]) mkdirSync(join(home, "oncall", d), { recursive: true });
  mkdirSync(join(root, "ocs", "todos"), { recursive: true });
  desks();
  main.set("plan", plan("U1", "Kit"));
  side.set("plan", plan("S1", "Robin"));
});
afterEach(() => { main.db.close(); side.db.close(); });

test("a copy is whole, for the user only, and made while everything is in use", () => {
  const ledger = new Ledger(join(home, "oncall", "daily.sqlite")); // in WAL mode, and open
  ledger.setMark("a", "1");
  writeFileSync(join(home, "oncall", "ai.json"), '{"id":"claude"}');
  const c = makeCopy("day", env, NOW)!;
  expect(c).toMatchObject({ why: "day", at: NOW, missed: [], files: ["home/oncall/desk.sqlite", "home/oncall/slack/desk.sqlite", "home/oncall/ai.json", "home/oncall/daily.sqlite"] });
  const db = new Database(copyOf(env, c.id, "home/oncall/daily.sqlite"), { readonly: true });
  expect(db.query("select v from marks where k='a'").get()).toEqual({ v: "1" });
  db.close(); ledger.close();
  if (process.platform !== "win32") {
    expect(statSync(join(home, "backups")).mode & 0o777).toBe(0o700);
    for (const f of c.files) expect([f, statSync(copyOf(env, c.id, f)).mode & 0o777]).toEqual([f, 0o600]);
  }
  expect(readdirSync(join(home, "backups"))).toEqual([c.id]);
});

test("what sessions asked somebody stays in the state of the app: in no copy, no file and no log", () => {
  const env2 = { ...process.env, ...env }, asked = "PRIVATEQUESTION?";
  registerWatch({ id: "700000001/7", chat: "700000001", as: "user", owner: "claude-aaaa0001", ttlMs: DAY, chatWide: false, sent: true, said: { text: asked } }, env2, NOW, TELEGRAM_CHAT);
  updateState(env2, TELEGRAM_CHAT, (s) => { s.queue = [{ id: "q", chat: "700000001", owner: "claude-aaaa0001", text: asked, since: NOW, after: "", sub: "send", flags: [], args: ["--text", asked], cwd: "/" }]; });
  const state = join(env.OCS_HOME!, "telegram", "state.json");
  expect(Object.values(readState(env2, TELEGRAM_CHAT).things!)[0]!.asked).toBe(asked);
  if (process.platform !== "win32") expect(statSync(state).mode & 0o777).toBe(0o600);
  const c = makeCopy("day", env, NOW)!;
  const all = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(join(dir, f.name)) : [join(dir, f.name)]));
  expect(c.files.some((f) => f.includes("telegram"))).toBeFalse();
  expect([...all(join(home, "backups")), ...all(env.OCS_HOME!)].filter((f) => readFileSync(f).includes("PRIVATEQUESTION"))).toEqual([state]);
  expect(JSON.stringify(pack(env, NOW))).not.toContain("PRIVATEQUESTION");
});

test("one a day; seven of them, three before updates; one with gaps takes the place of no whole one", () => {
  expect(dailyCopy(env, NOW)).toBeDefined();
  expect(dailyCopy(env, NOW + 3_600_000)).toBeUndefined();
  for (let i = 1; i < 9; i++) expect(dailyCopy(env, NOW + i * DAY)).toBeDefined();
  for (let i = 0; i < 5; i++) makeCopy("update", env, NOW + i * 1000);
  const n = (why: string) => copies(env).filter((c) => c.why === why).length;
  expect([n("day"), n("update")]).toEqual([7, 3]);
  writeFileSync(join(home, "oncall", "memory.sqlite"), "no database, and longer than nothing");
  for (let i = 20; i < 23; i++) expect(makeCopy("day", env, NOW + i * DAY)!.missed).toEqual(["home/oncall/memory.sqlite"]);
  expect(copies(env).filter((c) => c.why === "day").map((c) => c.missed.length)).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
  expect(makeCopy("day", { ...env, SHIKIGAMI_HOME: join(home, "none") })).toBeUndefined();
});

test("going back: choices and people are as they were, everything is paused, and it can be undone", () => {
  main.set("trusted", { all: false, chats: ["C_Kit"] }); main.set("fact:1", { id: "1", text: "looks after the app" });
  setFree(main, true, NOW);
  const c = makeCopy("day", env, NOW)!;
  main.set("plan", { ...plan("U1", "Sam"), excluded: ["C_off"] }); main.set("fact:1", null); main.set("fact:2", { id: "2" }); main.set("heartbeat", 77);
  main.set("room:C_Sam", { target: target("C_Sam", "Sam"), status: "drafting", run: "r1", since: 1, at: 1, own: [] });
  const r = goBack(main, c.id, env, NOW + DAY);
  expect(r).toMatchObject({ other: [], mended: [] });
  expect(main.get<any>("fact:1").text).toBe("looks after the app");
  expect(main.get("fact:2")).toBeUndefined();
  expect(main.get<number>("heartbeat")).toBe(77); // what runs here goes on
  expect(main.plan()).toMatchObject({ allSince: 0, targets: {}, excluded: ["C_off"] });
  expect(main.plan().epoch).not.toBe("e1");
  expect(Object.keys(main.get<any>("paused").targets)).toEqual(["C_Kit"]);
  expect(Object.keys(side.get<any>("paused").targets)).toEqual(["C_Robin"]);
  expect([main.rooms().length, main.get<boolean>("cancel:r1"), isFree(main, NOW + DAY)]).toEqual([0, true, false]);
  goBack(main, r.before!, env, NOW + 2 * DAY);
  expect(main.get<any>("fact:2")).toEqual({ id: "2" });
  expect(Object.keys(main.get<any>("paused").targets)).toEqual(["C_Sam"]);
});

test("nothing is asked twice: a follow-up that is still known stays as it is, one that comes back is shown first", () => {
  for (const id of ["asked", "lost", "writing"]) main.set("follow:" + id, follow(id, id === "writing" ? { state: "ready", text: "Is it done?", approved: "Is it done?", run: "r2" } : {}));
  const c = makeCopy("day", env, NOW)!;
  main.set("follow:asked", follow("asked", { state: "done", ended: NOW }));
  main.db.run("delete from local where k in ('follow:lost','follow:writing')");
  goBack(main, c.id, env, NOW);
  expect(main.get<any>("follow:asked").state).toBe("done");
  expect(main.get<any>("follow:lost")).toMatchObject({ state: "set", show: true });
  expect(main.get<any>("follow:writing")).toMatchObject({ state: "set", show: true });
  for (const k of ["text", "approved", "run"]) expect(main.get<any>("follow:writing")).not.toHaveProperty(k);
});

test("a chat that was switched off since stays off, and another account keeps what is its own", () => {
  const c = makeCopy("day", env, NOW)!;
  main.set("shut:C_Kit", { at: 5, there: [], rooms: [] });
  side.set("plan", plan("S2", "Noa")); side.set("fact:9", { id: "9" });
  const r = goBack(main, c.id, env, NOW);
  expect(main.get<any>("shut:C_Kit").at).toBe(5);
  expect(r.other).toEqual([side]);
  expect(side.plan().owner).toBe("S2");
  expect(side.get<any>("fact:9")).toEqual({ id: "9" });
  expect(Object.keys(side.get<any>("paused").targets)).toEqual(["C_Noa"]); // but it is paused as well
});

test("a group whose answers are shown first stays so, whether that was said then or since", () => {
  main.set("review", ["C_then"]);
  const c = makeCopy("day", env, NOW)!;
  main.set("review", ["C_since"]);
  goBack(main, c.id, env, NOW);
  expect(main.get<string[]>("review")!.sort()).toEqual(["C_since", "C_then"]);
});

test("the user's own leave: what was said last counts", () => {
  const leave = (to: string) => ({ from: "2026-05-18", to, by: "U1", at: 1, rules: [] }), id = () => makeCopy("day", env, NOW)!.id;
  main.set("leave:me", leave("2026-05-29"));
  const on = id();
  main.set("leave:me", leave("2026-06-05"));
  goBack(main, on, env, NOW + 1);
  expect(main.get<any>("leave:me").to).toBe("2026-06-05");
  main.set("leave:me", null);
  goBack(main, on, env, NOW + 20 * DAY); // over by then
  expect(main.get("leave:me")).toBeNull();
  goBack(main, on, env, NOW + 2);
  expect(main.get<any>("leave:me").to).toBe("2026-05-29");
  main.set("leave:me", null); main.set("leave-back", { from: "2026-05-18", to: "2026-05-29", since: 1, ended: NOW + 3, by: "U1" });
  goBack(main, on, env, NOW + 4); // ended early since
  expect(main.get("leave:me")).toBeNull();
});

test("records that can be read stay; one that is gone or broken comes from the copy", () => {
  const todos = join(env.OCS_HOME!, "todos", "todos.json"), daily = join(home, "oncall", "daily.sqlite");
  writeFileSync(todos, '{"todos":["old"]}');
  const l = new Ledger(daily); l.setMark("a", "old"); l.close();
  const c = makeCopy("day", env, NOW)!;
  writeFileSync(todos, '{"todos":["old","new"]}');
  writeFileSync(daily, "broken, and it is no database at all"); main.set("generation", "g1");
  expect(goBack(main, c.id, env, NOW).mended).toEqual(["home/oncall/daily.sqlite"]);
  expect(readFileSync(todos, "utf8")).toContain("new");
  const again = new Ledger(daily); expect(again.mark("a")).toBe("old"); again.close();
  expect(main.get<string>("generation")).not.toBe("g1"); // the service opens it anew
  if (process.platform !== "win32") expect(statSync(daily).mode & 0o777).toBe(0o600);
  writeFileSync(todos, "{");
  expect(goBack(main, c.id, env, NOW + 1).mended).toEqual(["ocs/todos/todos.json"]);
});

test("where it cannot be done nothing is changed", () => {
  const c = makeCopy("day", env, NOW)!, at = join(home, "backups", c.id, "copy.json"), kept = readFileSync(at, "utf8"), before = main.plan();
  const why = () => { try { goBack(main, c.id, env, NOW); return ""; } catch (e) { return (e as Error).message; } };
  writeFileSync(at, JSON.stringify({ ...c, version: "99.0.0" }));
  expect(why()).toBe("backup: newer");
  expect((backupPage(() => main, env).view("en") as any).list).toMatchObject([{ id: c.id, newer: true }]);
  writeFileSync(at, kept);
  writeFileSync(copyOf(env, c.id, "home/oncall/slack/desk.sqlite"), "broken");
  expect(why()).toBe("backup: gone");
  expect(main.plan()).toEqual(before);
});

test("an app whose own database is broken comes back paused, and the broken one is kept beside", () => {
  const c = makeCopy("day", env, NOW)!, dir = join(home, "oncall", "slack");
  side.db.close(); main.others.length = 0; // it could not be opened
  writeFileSync(join(dir, "desk.sqlite"), "broken, and it is no database at all");
  expect(goBack(main, c.id, env, NOW).mended).toEqual(["home/oncall/slack/desk.sqlite"]);
  side = new Desk(new OncallApi(), dir);
  expect([side.plan().targets, Object.keys(side.get<any>("paused").targets)]).toEqual([{}, ["C_Robin"]]);
  expect(readdirSync(dir).some((f) => f.startsWith("desk.broken-"))).toBeTrue();
});

test("what was forgotten is in no copy any more", () => {
  main.set("fact:1", { id: "1", text: "SOMETHINGPRIVATE" });
  const had = [makeCopy("day", env, NOW)!, makeCopy("update", env, NOW)!];
  main.db.run("delete from local where k='fact:1'");
  forgetCopies(env, NOW + 1);
  expect(copies(env)).toHaveLength(1);
  for (const c of had) expect(existsSync(join(home, "backups", c.id))).toBeFalse();
  expect(readFileSync(copyOf(env, copies(env)[0]!.id, "home/oncall/desk.sqlite")).includes("SOMETHINGPRIVATE")).toBeFalse();
});

test("on the command line: the list, only for the user, and with a desk that is broken", () => {
  const c = makeCopy("day", env, NOW)!, said: string[] = [], io = (person: boolean, a = "y") => ({ person, ask: () => a, say: (s: string) => { said.push(s); } });
  const run = (args: string[], person = true, a?: string) => { said.length = 0; return backupCommand(() => { desks(); return deskAnyway(() => main, env); }, args, "en", io(person, a), env); };
  expect([run([]), said.join()]).toEqual([0, expect.stringContaining(c.id)]);
  expect([run(["back", c.id], false), run(["back", c.id], true, "n"), run(["back", "x"]), run(["bak"])]).toEqual([1, 1, 1, 1]);
  main.db.close(); side.db.close();
  for (const x of ["-wal", "-shm"]) expect(existsSync(join(home, "oncall", "desk.sqlite" + x))).toBeFalse();
  writeFileSync(join(home, "oncall", "desk.sqlite"), "broken, and it is no database at all");
  const open = () => deskAnyway(() => { desks(); return main; }, env);
  said.length = 0;
  expect(backupCommand(open, ["back", c.id], "en", io(true), env)).toBe(0);
  expect(Object.keys(main.get<any>("paused").targets)).toEqual(["C_Kit"]);
  expect(readdirSync(join(home, "oncall")).some((f) => f.startsWith("desk.broken-"))).toBeTrue();
  for (const l of LOCALES) { backupCommand(open, [], l, io(true), env); }
});

// The file to take along.
const PASS = "seven green otters";
const elsewhere = () => { const root = tempDir("backup-new-"); mkdirSync(join(root, "shiki", "oncall"), { recursive: true }); return { HOME: root, SHIKIGAMI_HOME: join(root, "shiki"), OCS_HOME: join(root, "ocs") } as NodeJS.ProcessEnv; };
const fill = () => {
  main.set("fact:1", { id: "1", text: "looks after the app" }); main.set("review", ["C_group"]); main.set("trusted", { all: false, chats: ["C_Kit"] });
  main.set("decision-draft:one", { ask: "DRAFTGRANT" });
  main.set("signin-running:one", { token: "BROWSERLOCK" });
  main.set("session:C_Kit", { id: "SESSIONID" }); main.set("ask:1", { text: "ASKTEXT" }); main.set("link-secret", "LINKSECRET"); setFree(main, true, NOW);
  main.set("follow:f", follow("f", { state: "ready", text: "DRAFTTEXT", run: "r9" }));
  const l = new Ledger(join(home, "oncall", "daily.sqlite")); l.setMark("a", "old computer"); l.close();
  writeFileSync(join(env.OCS_HOME!, "todos", "todos.json"), '{"todos":["from the old one"]}');
};

test("the file: nothing without the password, and what is wrong with it is said", () => {
  const c: Content = { at: NOW, version: "0.1.0", from: "x", desks: [], files: [{ file: "home/oncall/ai.json", data: "QUJD" }], missed: [] }, b = seal(c, PASS);
  expect(unseal(b, PASS)).toEqual(c);
  expect(b.includes("ai.json")).toBeFalse();
  expect(seal(c, PASS).equals(b)).toBeFalse(); // salt and nonce are new every time
  const why = (x: Buffer, p = PASS) => { try { unseal(x, p); return ""; } catch (e) { return (e as FileTrouble).why; } };
  expect(why(b, "seven green otter")).toBe("password");
  for (const at of [20, 40, 60, b.length - 1]) { const x = Buffer.from(b); x[at]! ^= 1; expect([at, why(x)]).toEqual([at, "password"]); }
  const next = Buffer.from(b); next[16] = 2;
  expect([why(next), why(Buffer.from("a picture")), why(b.subarray(0, 30)), why(b.subarray(0, b.length - 5))]).toEqual(["newer", "format", "format", "password"]);
});

test("in the file is what goes back: no session, no question, no draft, no secret, no free hand", () => {
  fill();
  const c = pack(env, NOW), keys = c.desks.flatMap((d) => d.rows.map((r) => r[0])), all = JSON.stringify(c);
  expect(keys).toEqual(expect.arrayContaining(["plan", "fact:1", "review", "trusted", "follow:f"]));
  for (const x of ["SESSIONID", "ASKTEXT", "LINKSECRET", "DRAFTTEXT", "mandate:", "DRAFTGRANT", "BROWSERLOCK"]) expect([x, all.includes(x)]).toEqual([x, false]);
  expect(c.files.map((f) => f.file)).toEqual(["home/oncall/daily.sqlite", "ocs/todos/todos.json"]);
  expect(c.missed).toEqual([]);
});

test("on another computer: all of it is there, paused, and the user is asked about the old one; it can be undone", () => {
  fill();
  const c = pack(env, NOW), there = elsewhere(), at = (f: string) => join(there.SHIKIGAMI_HOME!, "oncall", f), fresh = new Desk(new OncallApi(), at(""));
  const l = new Ledger(at("daily.sqlite")); l.setMark("a", "new computer"); l.close();
  const r = unpack(fresh, c, there, NOW + DAY, "app");
  expect(r).toMatchObject({ other: [], failed: [] });
  expect(r.mended.sort()).toEqual(["home/oncall/daily.sqlite", "home/oncall/slack/desk.sqlite", "ocs/todos/todos.json"]);
  expect([fresh.isSetUp(), fresh.plan().targets, Object.keys(fresh.get<any>("paused").targets), isFree(fresh, NOW + DAY)]).toEqual([true, {}, ["C_Kit"], false]);
  expect(fresh.get<string[]>("review")).toEqual(["C_group"]);
  expect(fresh.get<any>("follow:f")).toMatchObject({ state: "set", show: true });
  const mark = () => { const x = new Ledger(at("daily.sqlite")); try { return x.mark("a"); } finally { x.close(); } };
  expect(mark()).toBe("old computer");
  expect(readFileSync(join(there.OCS_HOME!, "todos", "todos.json"), "utf8")).toContain("from the old one");
  const slack = new Desk(new OncallApi(), at("slack"));
  expect([slack.plan().targets, Object.keys(slack.get<any>("paused").targets)]).toEqual([{}, ["C_Robin"]]);
  slack.db.close();
  // Nobody goes on by accident while the old one may still answer.
  expect(movedHere(fresh)).toMatchObject({ by: "app" });
  expect([stoppedThere(fresh, "en", () => "n"), stoppedThere(fresh, "en", () => "y")]).toEqual([false, true]);
  goBack(fresh, r.before!, there, NOW + 2 * DAY);
  expect([mark(), movedHere(fresh)]).toEqual(["new computer", undefined]);
  fresh.db.close();
});

test("on the same computer the records stay, as with a copy", () => {
  fill();
  const c = pack(env, NOW), todos = join(env.OCS_HOME!, "todos", "todos.json");
  writeFileSync(todos, '{"todos":["newer"]}');
  expect(unpack(main, c, env, NOW).mended).toEqual([]);
  expect(readFileSync(todos, "utf8")).toContain("newer");
  expect(movedHere(main)).toBeUndefined();
});

test("a file says anything, and only what is known is taken from it", () => {
  const c = pack(env, NOW), there = elsewhere(), fresh = new Desk(new OncallApi(), join(there.SHIKIGAMI_HOME!, "oncall"));
  c.desks.push({ file: "home/oncall/../../out/desk.sqlite", rows: [] }); c.files.push({ file: "home/../evil.json", data: btoa("{}") }, { file: "home/config.json", data: btoa("{}") });
  c.desks[0]!.rows.push(["mandate:free", '{"id":"free"}'], ["generation", '"x"']);
  unpack(fresh, c, there, NOW);
  expect([existsSync(join(there.HOME!, "out")), existsSync(join(there.HOME!, "evil.json")), existsSync(join(there.SHIKIGAMI_HOME!, "config.json"))]).toEqual([false, false, false]);
  expect([isFree(fresh, NOW), fresh.get<string>("generation") === "x"]).toEqual([false, false]);
  expect(() => unpack(fresh, { ...c, version: "99.0.0" }, there, NOW)).toThrow("newer");
  expect(() => unpack(fresh, { ...c, desks: [{ file: "home/oncall/desk.sqlite", rows: [["fact:1", "{"]] }] }, there, NOW)).toThrow("gone");
  fresh.db.close();
});

test("save and open on the command line", async () => {
  fill();
  const path = join(env.HOME!, "take.backup"), said: string[] = [], typed: string[] = [];
  const io = (person = true, a = "y") => ({ person, ask: () => a, hidden: async () => typed.shift() ?? "", say: (s: string) => { said.push(s); } });
  const run = (args: string[], keys: string[], person?: boolean, a?: string) => { typed.splice(0, 9, ...keys); return fileCommand(() => main, args, "en", io(person, a), env); };
  expect([await run(["save", path], [PASS, PASS], false), await run(["save", path], ["short", "short"]), await run(["save", path], [PASS, "other one"]), await run(["save"], [])]).toEqual([1, 1, 1, 1]);
  expect(existsSync(path)).toBeFalse();
  expect(await run(["save", path], [PASS, PASS])).toBe(0);
  if (process.platform !== "win32") expect(statSync(path).mode & 0o777).toBe(0o600);
  expect(await run(["save", path], [PASS, PASS])).toBe(1); // never over another file
  main.set("fact:1", null);
  expect([await run(["open", path], ["wrong one"]), await run(["open", path], [PASS], true, "n")]).toEqual([1, 1]);
  expect(main.get("fact:1")).toBeNull();
  expect(await run(["open", path], [PASS])).toBe(0);
  expect(main.get<any>("fact:1").text).toBe("looks after the app");
  expect(said.join()).not.toContain(PASS);
  expect(readdirSync(env.HOME!).filter((f) => f.includes(".part"))).toEqual([]);
});

/** What stays as it is: what this computer is doing, looked up again when needed, or waits for an answer now. */
const STAYS = new Set(`decision-draft: signin-running: tab-answers wait-days-v1 waits-told waits-skipped wait-wake-counts same-only
  gap gap-seen
  lately-seen phone:lost site-shown site-ended site-try: site-held: site-log share: same-shown same-ended same-try: account-first awaits-seen set-up-in absent: absentAt again-tried alert: answer-count answer: greet-line greet-sent answers-read: hung inbound-asked ask: asked-back: asks-me: at-door: board-over: board-used board: handover notice: moment: moments-tried moments-send moments-auto moments-manual-owner notify-asks phone:want sending-group: sends: standing: talk: waits-looked waits-tried waits-wanted waits: wechat-news notes-alone ask: asked-at asked-login asks backup-failed backup-last begun begun-trial block cancel: commandError deaf delegate-wish: digest-message digest-own digest-tried direct: dispatch drill error
  faces failing first-use flying: followHalt followSeq free: freeWith fuse generation handed heartbeat held inside: job: lastPoll lastSelf learning leave-back link-script link-secret looked mac menu mine: moved moved-lark moved-people name: notify-allowed notify-app notify-start open: opened ours
  appFailed appStamp appStuck appWorks by opens program round own-at own-fails own-heard own-n own-notes: own-read own-tried pid poller-kick pool-tried prepared reads: rexFailed room: said: search seen: self sent session: shift- shut-known sides: sides-listed started stops-at stops-done stuck supervisor told: try-one untried voice: went within: unreadable`.split(/\s+/));
test("every name is known either to go back or to stay", () => {
  const src = join(import.meta.dir, "..", "src", "platforms"), found = new Set<string>();
  for (const f of readdirSync(src, { recursive: true }) as string[]) if (f.endsWith(".ts")) {
    const text = readFileSync(join(src, f), "utf8"), named = (n: string) => new RegExp("\\b" + n + "\\s*=\\s*(?:\\([^)]*\\)[^=;\\n]*=>\\s*)?\"([A-Za-z-]+:?[a-z]*)\"").exec(text)?.[1];
    for (const m of text.matchAll(/\b(?:desk|main|this|d|side|lark)\.set\((?:"([A-Za-z-]+:?)"|([A-Za-z_]+)\b)/g)) { const k = m[1] ?? named(m[2]!); if (k) found.add(k); }
  }
  const known = new Set<string>([...GOES_BACK, ...OWN_RULE, ...STAYS]);
  expect(found.size).toBeGreaterThan(80);
  expect([...found].filter((k) => !known.has(k) && !GOES_BACK.some((g) => /[:-]$/.test(g) && k.startsWith(g))).sort()).toEqual([]);
  for (const k of [...GOES_BACK, ...OWN_RULE]) expect([k, STAYS.has(k)]).toEqual([k, false]);
});
