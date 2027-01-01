// Shikigami keeps itself current: when it looks, when it waits, who installs, and what a session hears. Nothing here
// touches a real installation: the program, the installer, the release page and every home are made up.
import { afterAll, beforeEach, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { keepCurrent, maybeNotice, newsFor, overdue, readLate, stuck, updateCheck, updateView, working } from "../src/auto-update.ts";
import { LOCALES } from "../src/i18n.ts";
import { news } from "../src/news.ts";
import { cmdAuto, cmdUpgrade, fetchLatest, upgradeHelp } from "../src/upgrade.ts";
import { alone, autoUpdates, chooseAuto, goesFirst, installing, noteFound, readFound, steadyUpdates, type Env } from "../src/update-state.ts";
import { LIST_ENV, published, ripe, type Out } from "../src/published.ts";
import { brings, kept, understood } from "../src/whats-new.ts";
import { newest, versions } from "../site/latest.ts";
import website from "../site/worker.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";

autoCleanupTempDirs();
let tag = "v0.4.0", asked = 0, before: string[] = [];
const server = Bun.serve({ port: 0, fetch: () => { asked++; const tag = before.shift() ?? now(); return tag === "" ? new Response("", { status: 503 }) : Response.json({ tag_name: tag }); } });
afterAll(() => server.stop(true));
const now = () => tag;
const NOW = Date.parse("2026-12-29T10:00:00Z") / 1000;

let home = "", bin = "", env: Env = {};
const installs = () => (existsSync(join(home, "installs")) ? readFileSync(join(home, "installs"), "utf8").trim().split("\n").length : 0);
const program = (v: string) => { writeFileSync(bin, "#!/bin/sh\necho shikigami " + v + "\n"); chmodSync(bin, 0o755); };
const installer = (last: string) => writeFileSync(join(home, "install.sh"), `echo x >> "${home}/installs"
${last}`);
const WORKS = `printf '#!/bin/sh\\necho shikigami %s\\n' "\${SHIKIGAMI_VERSION#v}" > "$SHIKIGAMI_INSTALL_DIR/.new"; chmod 755 "$SHIKIGAMI_INSTALL_DIR/.new"; mv -f "$SHIKIGAMI_INSTALL_DIR/.new" "$SHIKIGAMI_INSTALL_DIR/shikigami"`;
beforeEach(() => {
  tag = "v0.4.0"; asked = 0; before = [];
  home = tempDir("auto-update-"); bin = join(home, "shikigami");
  env = { HOME: home, PATH: process.env.PATH, SHIKIGAMI_UPGRADE_LATEST_URL: server.url.href, SHIKIGAMI_UPGRADE_INSTALLER: join(home, "install.sh") };
  program("0.3.0"); installer(WORKS);
});
const look = (more: object = {}) => updateCheck("0.3.0", { env, execPath: bin, now: () => NOW, working: () => false, place: 0, log: () => {}, err: () => {}, ...more });

test("a new version is installed by itself, and the next look is an hour away", async () => {
  expect(await look()).toBe("done");
  expect(readFileSync(bin, "utf8")).toContain("0.4.0");
  expect(readFound(env)).toMatchObject({ latest: "0.4.0", next_at: NOW + 3600, fails: 0 });
  expect(await updateCheck("0.4.0", { env, execPath: bin, now: () => NOW })).toBe("current");
  expect(installs()).toBe(1);
});

test("not where it is turned off, in CI, from source, or offline", async () => {
  cmdAuto("off", { env, log: () => {} });
  expect(await look()).toBe("off");
  cmdAuto("on", { env, log: () => {} });
  for (const k of ["CI", "SHIKIGAMI_NO_UPDATE_CHECK"]) expect(await look({ env: { ...env, [k]: "1" } })).toBe("off");
  expect(await look({ execPath: "/opt/homebrew/bin/bun" })).toBe("off");
  tag = "";
  expect(await look()).toBe("failed");
  expect(readFound(env)).toMatchObject({ next_at: NOW + 600 });
  expect(readFound(env).fails ?? 0).toBe(0);
  expect(installs()).toBe(0);
});

test("computers take a new version one after the other", async () => {
  const H = 3600, at = (h: number, more: object = {}) => look({ place: 0.5, now: () => NOW + h * H, ...more });
  expect(await at(0)).toBe("later");
  expect(readFound(env)).toMatchObject({ first: "0.4.0", next_at: NOW + H });
  expect(await at(1)).toBe("later");
  expect(readFound(env).next_at).toBe(NOW + 1.5 * H); // when it is its turn, not an hour later
  expect(installs()).toBe(0);
  expect(await at(1.5)).toBe("done");
});

test("with a release every few hours it is never more than half a day behind", async () => {
  const got: string[] = [];
  for (let h = 0; h <= 12; h += 2) { tag = "v0." + (4 + h) + ".0"; got.push(await look({ place: 1, now: () => NOW + h * 3600 })); }
  expect(got).toEqual([...Array(6).fill("later"), "done"]);
});

test("a version that was taken back is not installed, and whoever has it gets the next at once", async () => {
  expect(await look({ place: 1 })).toBe("later");
  tag = "v0.3.0";
  expect(await look({ place: 1, now: () => NOW + 7 * 3600 })).toBe("current");
  tag = "v0.4.0"; // published again: it starts anew
  expect(await look({ place: 1, now: () => NOW + 8 * 3600 })).toBe("later");
  program("0.4.0"); tag = "v0.3.0";
  const has = () => updateCheck("0.4.0", { env, execPath: bin, now: () => NOW, working: () => false, place: 1, log: () => {}, err: () => {} });
  expect(await has()).toBe("current");
  tag = "v0.4.1";
  expect(await has()).toBe("done");
});

test("the computer that goes first does not wait, whatever the app writes about updates", async () => {
  const mine = () => look({ place: undefined });
  expect(cmdAuto("first", { env, log: () => {} })).toBe(0);
  writeFileSync(join(home, ".shikigami", "update.json"), JSON.stringify({ auto: true }));
  expect([goesFirst(env), await mine()]).toEqual([true, "done"]);
  expect(cmdAuto("on", { env, log: () => {} })).toBe(0);
  expect(goesFirst(env)).toBe(false);
  for (const lang of ["en", "zh", "ja", "es"] as const) expect(upgradeHelp(lang)).toContain("--auto first");
});

// ---- when ------------------------------------------------------------------------------------------------------

const H = 3600, out = (version: string, hours: number, urgent = false): Out => ({ version, at: NOW - hours * H, urgent });
/** Has GitHub list these while it runs. */
async function listed<T>(list: () => object[] | null, run: (e: Env) => Promise<T>): Promise<T> {
  const s = Bun.serve({ port: 0, fetch: () => { const all = list(); return all ? Response.json(all) : new Response("", { status: 403 }); } });
  try { return await run({ ...env, [LIST_ENV]: s.url.href }); } finally { s.stop(true); }
}
const release = (x: Out) => ({ tag_name: "v" + x.version, published_at: new Date(x.at * 1000).toISOString(), body: x.urgent ? "Text\n\n<!-- urgent -->\n" : "This is urgent" });

test("whoever waits gets the newest version that has been out for three days, also with a release every day", () => {
  const often = [out("0.10.0", 2), out("0.9.0", 30), out("0.8.0", 71), out("0.7.0", 73), out("0.6.0", 90)];
  expect(ripe(often, "0.5.0", NOW)).toEqual({ to: "0.7.0", next: NOW + H });
  expect(ripe(often, "0.7.0", NOW)).toEqual({ to: null, next: NOW + H });
  expect(ripe(often.filter((x) => x.version !== "0.7.0"), "0.5.0", NOW).to).toBe("0.6.0"); // taken back
  const fixed = [out("0.9.1", 1, true), ...often];
  expect([ripe(fixed, "0.7.0", NOW).to, ripe(fixed, "0.9.1", NOW).to]).toEqual(["0.9.1", null]);
  // Homebrew has the newest only.
  expect(ripe(often, "0.5.0", NOW, NOW - 90 * H)).toEqual({ to: null, next: NOW + 70 * H });
  expect(ripe(often, "0.5.0", NOW, NOW - 7 * 24 * H).to).toBe("0.10.0");
  expect([ripe(fixed, "0.7.0", NOW, NOW).to, ripe([out("0.10.0", 72)], "0.7.0", NOW, NOW).to]).toEqual(["0.10.0", "0.10.0"]);
});

test("the list has the versions of the command, and names what is urgent", async () => {
  const odd = [release(out("0.4.0", 1, true)), { ...release(out("0.3.9", 2)), prerelease: true }, { ...release(out("0.3.8", 2)), tag_name: "app-v0.3.8" }, release(out("0.3.1", 80)), {}];
  expect(await listed(() => odd, (e) => published(e, NOW))).toEqual([out("0.4.0", 1, true), out("0.3.1", 80)]);
  expect(await listed(() => null, (e) => published(e, NOW))).toEqual({ error: "HTTP 403" });
  expect(await published(env, NOW)).toEqual({ error: "no list of releases" });
});

test("steady: that version is installed, not the newest, and until then nothing is wrong", async () => {
  expect(cmdAuto("steady", { env, log: () => {} })).toBe(0);
  expect([autoUpdates(env), steadyUpdates(env), goesFirst(env)]).toEqual([true, true, false]);
  tag = "v0.6.0";
  let all: Out[] | null = [out("0.6.0", 2), out("0.5.0", 70)];
  await listed(() => all && all.map(release), async (e) => {
    expect(await look({ env: e })).toBe("later");
    expect(readFound(env)).toMatchObject({ latest: "0.6.0", next_at: NOW + H });
    all = null; // GitHub does not say
    expect(await look({ env: e })).toBe("failed");
    expect(readFound(env)).toMatchObject({ misses: 1, unsure: "HTTP 403" });
    expect(await look({ env: e })).toBe("failed");
    expect(readFound(env)).toMatchObject({ misses: 2 });
    expect(readFound(env).fails ?? 0).toBe(0);
    all = [out("0.6.0", 2), out("0.5.0", 73), out("0.4.0", 100)];
    expect(await look({ env: e })).toBe("done");
    expect(readFileSync(bin, "utf8")).toContain("0.5.0");
    expect(readFound(env)).toMatchObject({ latest: "0.6.0", misses: 0, unsure: "" });
    expect(await look({ env: e, now: () => NOW })).toBe("done"); // the program on disk has it already
    expect(installs()).toBe(1);
  });
});

test("steady: taken back while it is fetched is no failure", async () => {
  chooseAuto("steady", env);
  installer("exit 22"); tag = "v0.6.0";
  let asks = 0;
  const said: string[] = [];
  expect(await listed(() => (asks++ ? [out("0.6.0", 2)] : [out("0.6.0", 2), out("0.5.0", 73)]).map(release), (e) => look({ env: e, lang: "en", err: (s: string) => said.push(s) }))).toBe("waits");
  expect(said).toEqual(["shikigami: 0.5.0 was taken back; nothing was changed"]);
});

test("what repairs something serious waits for nobody's turn, and the notes are read once", async () => {
  let asks = 0, urgent = false;
  tag = "v0.5.0";
  await listed(() => { asks++; return [out("0.5.0", 0), out("0.4.0", 1, urgent)].map(release); }, async (e) => {
    expect([await look({ env: e, place: 1 }), await look({ env: e, place: 1 }), asks]).toEqual(["later", "later", 1]);
    urgent = true; tag = "v0.5.1";
    expect(await look({ env: e, place: 1 })).toBe("done");
  });
  expect(readFileSync(bin, "utf8")).toContain("0.5.1");
});

test("the choice is kept beside those of the app, and off keeps when", () => {
  const file = join(home, ".shikigami", "update.json"), is = () => JSON.parse(readFileSync(file, "utf8"));
  mkdirSync(join(home, ".shikigami"), { recursive: true });
  writeFileSync(file, JSON.stringify({ auto: true, reopen: false }));
  chooseAuto("steady", env);
  expect(is()).toEqual({ auto: true, reopen: false, steady: true });
  chooseAuto("off", env);
  expect(is()).toEqual({ auto: false, reopen: false, steady: true });
  chooseAuto("on", env);
  expect(is()).toEqual({ auto: true, reopen: false, steady: false });
});

test("the app gets every version after the installed one, the newest first", async () => {
  tag = "v0.7.1";
  await told(page(), async (e) => { await cmdUpgrade("0.5.0", { check: true, json: true }, { env: e, execPath: bin, log: () => {} }); });
  noteFound(env, { latest: "0.7.1" });
  expect((updateView("0.5.0", "en", env, NOW) as { news?: object[] }).news).toEqual([
    { version: "0.7.1", day: "2026-12-15", text: "T0.7.1" }, { version: "0.7.0", day: "2026-12-14", text: "T0.7.0" }, { version: "0.6.0", day: "2026-12-13", text: "T0.6.0" }]);
  expect(updateView("0.7.1", "en", env, NOW)).not.toHaveProperty("news");
});

test("taken back while it is fetched: no failure, and nothing was changed", async () => {
  installer("exit 22");
  before = ["v0.4.0", "v0.4.0"]; tag = "v0.3.0";
  const said: string[] = [];
  expect(await look({ lang: "en", err: (s: string) => said.push(s) })).toBe("waits");
  expect(said).toEqual(["shikigami: 0.4.0 was taken back; nothing was changed"]);
  expect(readFound(env).fails ?? 0).toBe(0);
  expect(readFileSync(bin, "utf8")).toContain("0.3.0");
  expect(await look()).toBe("current");
});

test("whoever turned updates off in the app has them off here, until they choose anew", () => {
  expect(autoUpdates(env, "darwin")).toBe(true);
  const dir = join(home, "Library", "Application Support", "Shikigami");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "updater.json"), JSON.stringify({ lastCheck: "2026-12-29T10:00:00Z" }));
  expect(autoUpdates(env, "darwin")).toBe(false);
  expect(autoUpdates(env, "linux")).toBe(true);
  writeFileSync(join(dir, "updater.json"), JSON.stringify({ automaticDownloads: true }));
  expect(autoUpdates(env, "darwin")).toBe(true);
  writeFileSync(join(dir, "updater.json"), "{}");
  expect(cmdAuto("on", { env, log: () => {} })).toBe(0);
  expect(autoUpdates(env, "darwin")).toBe(true);
  expect(cmdAuto("maybe", { env, err: () => {} })).toBe(1);
});

test("it waits while on-call writes, tries again soon, and does not wait forever", async () => {
  expect(await look({ working: () => true, quiet: 0 })).toBe("waits");
  expect(readFound(env)).toMatchObject({ waits: NOW, next_at: NOW + 300 });
  expect(installs()).toBe(0);
  let left = 2;
  expect(await look({ working: () => left-- > 0, pause: 1 })).toBe("done");
  program("0.3.0");
  noteFound(env, { waits: NOW });
  expect(await look({ working: () => true, quiet: 0, now: () => NOW + 2 * 3600 })).toBe("done");
});

test("what counts as work: a draft or a message on its way, or a running task, while the service is alive", () => {
  const at = Date.now(), state = join(home, "s"), e = { ...env, SHIKIGAMI_HOME: state };
  expect(working(e, at)).toBe(false);
  mkdirSync(join(state, "oncall"), { recursive: true });
  const desk = new Database(join(state, "oncall", "desk.sqlite")), put = (k: string, v: unknown) => desk.run("insert or replace into local values(?,?)", [k, JSON.stringify(v)]);
  desk.exec("create table local(k text primary key,v text)");
  put("heartbeat", at); put("room:a", null); put("room:b", { status: "delivered" });
  expect(working(e, at)).toBe(false);
  put("room:b", { status: "drafting" });
  expect(working(e, at)).toBe(true);
  put("room:b", { status: "drafting", until: at - 2 * 60_000 });
  expect(working(e, at)).toBe(false); // its time is over: the app was signed out while it was written
  put("room:b", { status: "drafting", until: at + 60_000 });
  expect(working(e, at)).toBe(true);
  put("room:b", { status: "sending" });
  expect(working(e, at)).toBe(true);
  expect(working(e, at + 10 * 60_000)).toBe(false); // left behind by a service that is gone
  put("room:b", { status: "idle" });
  const tasks = new Database(join(state, "state.sqlite"));
  tasks.exec("create table control(k text primary key,v text); create table runs(id text,ended integer)");
  tasks.run("insert into control values('heartbeat',?)", [String(at)]);
  expect(working(e, at)).toBe(false);
  tasks.run("insert into runs values('r1',null)");
  expect(working(e, at)).toBe(true);
});

test("two at once install once", async () => {
  installer("sleep 1\n" + WORKS);
  const by = (wait: number) => cmdUpgrade("0.3.0", { check: false, json: false }, { env, execPath: bin, wait, log: () => {}, err: () => {} });
  // As two processes would: the lock belongs to whoever is first.
  let free = () => {};
  const held = alone(env, 0, () => {}, () => new Promise<void>((r) => { free = r; }));
  await Bun.sleep(20);
  expect(installing(env)).toBe(true); // a poller keeps running the old program for so long
  expect(await by(0)).toBe(75);
  expect(await look()).toBe("waits");
  expect(readFound(env).fails ?? 0).toBe(0);
  const waiting = by(5000);
  await Bun.sleep(50);
  program("0.4.0"); // the first one is done
  free(); await held;
  expect(installing({ HOME: join(home, "nobody") })).toBe(false);
  expect(await waiting).toBe(0);
  expect(installing(env)).toBe(false);
  expect(installs()).toBe(0);
});

// The update restarts the service that started it. launchd then ends what is left in the service's process group.
test.skipIf(process.platform === "win32")("the process in the background is in a group of its own", async () => {
  expect(keepCurrent(env, NOW, ["/bin/sh", "-c", 'echo $$ $(ps -o pgid= -p $$) end'], bin)).toBe(true);
  const log = join(home, ".cache", "shikigami", "update.log");
  for (let i = 0; i < 100 && !readFileSync(log, "utf8").includes("end"); i++) await Bun.sleep(50);
  const [pid, group] = readFileSync(log, "utf8").trim().split(/\s+/);
  expect(Number(pid)).toBeGreaterThan(0);
  expect(group).toBe(pid!);
});

test("a failure is tried again later and later, and told after the third", async () => {
  installer("exit 1");
  const said: string[] = [], hear = (at = NOW) => maybeNotice("0.3.0", ["status"], { ...env, SHIKIGAMI_LANG: "en" }, at, (s) => said.push(s));
  const next: number[] = [];
  for (let i = 0; i < 4; i++) { expect(await look()).toBe("failed"); next.push((readFound(env).next_at! - NOW) / 3600); hear(); }
  expect(next).toEqual([1, 2, 4, 6]);
  expect(said).toHaveLength(1);
  expect(said[0]).toContain("0.4.0 is available (you have 0.3.0), but it could not be installed automatically (upgrade failed");
  expect(readFileSync(bin, "utf8")).toContain("0.3.0");
  hear(NOW + 86400);
  expect(said).toHaveLength(2);
  installer(WORKS);
  expect(await look()).toBe("done");
  expect(readFound(env).fails).toBe(0);
});

test("with updates off a session hears of a new version once, however many follow; else nothing", () => {
  const said: string[] = [], hear = (at: number, args = ["status"]) => maybeNotice("0.3.0", args, env, at, (s) => said.push(s));
  noteFound(env, { latest: "0.4.0", checked_at: NOW });
  hear(NOW);
  expect(said).toEqual([]);
  cmdAuto("off", { env, log: () => {} });
  hear(NOW, ["lark", "status", "--json"]);
  expect(said).toEqual([]);
  hear(NOW); hear(NOW + 60); hear(NOW + 86400);
  noteFound(env, { latest: "0.5.0" });
  hear(NOW + 30 * 86400);
  expect(said).toHaveLength(1);
  expect(said[0]).toContain("ask before you run");
});

const four = (s: string) => ({ en: s, zh: s, ja: s, es: s }), DAY = 86400;
/** The website's page: each version came out a day after the one before, and 0.4.0 on December 10. */
const page = (latest?: string) => ({ ...(latest ? { latest } : {}), versions: Object.fromEntries(["0.3.0", "0.4.0", "0.4.1", "0.5.0", "0.6.0", "0.7.0", "0.7.1"].map((v, i) => [v, { day: "2026-12-" + String(9 + i).padStart(2, "0"), title: four("T" + v), news: four("N" + v) }])) });
/** Runs with a website that says this. */
async function told<T>(what: unknown, run: (e: Env) => Promise<T>): Promise<T> {
  const s = Bun.serve({ port: 0, fetch: () => (what === null ? new Response("", { status: 503 }) : Response.json(what)) });
  try { return await run({ ...env, SHIKIGAMI_UPGRADE_SITE_URL: s.url.href }); } finally { s.stop(true); }
}

test("where GitHub does not answer, the website names the newest version", async () => {
  tag = "";
  expect(await told(page("0.7.1"), (e) => fetchLatest(e))).toEqual({ tag: "v0.7.1" });
  // It does not know either, or says nonsense: an error, never "up to date".
  for (const x of [page(), { latest: "latest" }, null]) expect(await told(x, (e) => fetchLatest(e))).toEqual({ error: "HTTP 503" });
});

test("when nothing can be looked up for two days it is said once, and never as up to date", async () => {
  tag = "";
  const said: string[] = [], late = (at: number, born = "2026-12-20") => overdue("0.3.0", "en", { env, now: at, execPath: bin, born });
  for (let i = 0; i < 6; i++) expect(await look({ now: () => NOW + i * 600 })).toBe("failed");
  expect([late(NOW + 1.9 * DAY), stuck("0.3.0", env, NOW + 1.9 * DAY, "en", "2026-12-20")]).toEqual([null, null]);
  expect(late(NOW + 2 * DAY, "2026-12-29")).toBeNull(); // too young to be old
  const x = stuck("0.3.0", env, NOW + 2 * DAY, "en", "2026-12-20")!;
  expect(x.line).toBe("no newer version could be looked up since 2026-12-29 (HTTP 503). This is 0.3.0 of 2026-12-20 and may be out of date: do not call it the newest. Tell the user once. When GitHub can be reached again, through a proxy perhaps, run: shikigami upgrade");
  expect(late(NOW + 2 * DAY)).toMatchObject({ title: "Shikigami cannot look for updates" });
  expect(late(NOW + 5 * DAY)).toBeNull();
  maybeNotice("0.3.0", ["status"], env, NOW + 2 * DAY, (s) => said.push(s)); // this one was built today
  expect(said).toEqual([]);
  tag = "v0.3.0";
  expect(await look({ now: () => NOW + 6 * DAY })).toBe("current");
  expect(stuck("0.3.0", env, NOW + 9 * DAY, "en", "2026-12-20")).toBeNull();
});

test("a computer that was switched off did not fail to look", async () => {
  tag = "";
  await look(); await look({ now: () => NOW + 4 * DAY });
  expect(stuck("0.3.0", env, NOW + 4 * DAY, "en", "2026-12-20")).toBeNull();
});

test("many versions behind: how long, and only the three most important", async () => {
  const x = brings(understood(page()), "0.3.0", "0.7.1", NOW);
  expect([x.days, x.titles.map((t) => t.en), x.news.map((n) => n.version)]).toEqual([19, ["T0.7.0", "T0.6.0", "T0.5.0"], ["0.7.1", "0.7.0", "0.6.0", "0.5.0", "0.4.1", "0.4.0"]]);
  expect(brings(understood(page()), "0.7.0", "0.7.1", NOW).titles.map((t) => t.en)).toEqual(["T0.7.1"]);
  expect(brings({ versions: {} }, "0.3.0", "0.7.1", NOW)).toEqual({ days: 0, titles: [], all: [], news: [] });
  tag = "v0.7.1"; installer("exit 1");
  await told(page(), async (e) => { for (let i = 0; i < 3; i++) expect(await look({ env: e })).toBe("failed"); });
  const line = stuck("0.3.0", env, NOW, "zh")!.line;
  expect(line).toStartWith("有新版本 0.7.1（现在是 0.3.0，落后 19 天），自动更新没成功");
  expect(line).toContain("。新版多了：T0.7.0；T0.6.0；T0.5.0。请运行：shikigami upgrade");
});

test("more than a week behind, the user hears of it once, and can close it", async () => {
  tag = "v0.7.1"; cmdAuto("off", { env, log: () => {} });
  await told(page(), async (e) => { expect(await look({ env: e })).toBe("off"); });
  const late = (at = NOW) => overdue("0.3.0", "en", { env, now: at, execPath: bin }), view = () => updateView("0.3.0", "en", env, NOW).late;
  expect([late(Date.parse("2026-12-17T12:00:00Z") / 1000), view()]).toEqual([null, undefined]);
  const text = "New: T0.7.0; T0.6.0; T0.5.0. To update, tell your AI “update Shikigami”.";
  expect(late()).toEqual({ title: "Shikigami is 19 days behind", text });
  expect([late(), late(NOW + 9 * DAY)]).toEqual([null, null]);
  const said: string[] = [];
  maybeNotice("0.3.0", ["status"], env, NOW, (s) => said.push(s)); // no second time in a session
  expect(said).toEqual([]);
  expect(view()).toEqual({ title: "Shikigami is 19 days behind", text, can: true });
  readLate("0.3.0", env);
  expect(view()).toBeUndefined();
});

test("whoever turned updates off and heard of it in a session gets no notification on top", async () => {
  tag = "v0.7.1"; cmdAuto("off", { env, log: () => {} });
  await told(page(), (e) => look({ env: e }));
  maybeNotice("0.3.0", ["status"], env, NOW, () => {});
  expect(overdue("0.3.0", "en", { env, now: NOW, execPath: bin })).toBeNull();
});

test("--check says what is new, for the user and with --json for an agent too", async () => {
  tag = "v0.7.1";
  const out: string[] = [], check = (json: boolean) => told(page(), (e) => cmdUpgrade("0.6.0", { check: true, json }, { env: e, execPath: bin, lang: "en", log: (s) => out.push(s), err: () => {} }));
  expect([await check(false), await check(true)]).toEqual([0, 0]);
  expect(out[0]).toMatch(/^shikigami 0\.6\.0 -> 0\.7\.1 \(\d+ days behind\)$/);
  expect(out.slice(1, 4)).toEqual(["- 0.7.1  T0.7.1", "- 0.7.0  T0.7.0", "all changes: https://shikigami.leeguoo.com/changelog/"]);
  expect(JSON.parse(out[4]!)).toMatchObject({ latest: "0.7.1", update_available: true, brings: ["T0.7.0", "T0.7.1"], news: [{ version: "0.7.1", text: "N0.7.1" }, { version: "0.7.0", text: "N0.7.0" }] });
  expect(kept(env).versions["0.7.0"]?.day).toBe("2026-12-14");
});

test("the website's page: a title and a line for each version, and the newest only as GitHub says it", async () => {
  const all = versions([{ version: "0.91.0", date: "2026-12-31", text: "## Unheard of\n\n## The daily report can be read from start to finish" }, { version: "0.1.0", date: "2026-10-01", text: "" }]);
  expect(all["0.91.0"]!.news).toEqual(news["0.91.0"]!);
  expect(all["0.1.0"]).toEqual({ day: "2026-10-01" });
  const at = (location: string | null) => newest((async () => new Response(null, { status: 302, headers: location ? { location } : {} })) as unknown as typeof fetch);
  expect(await at("https://github.com/leeguooooo/shikigami/releases/tag/v0.91.0")).toBe("0.91.0");
  for (const x of [null, "https://github.com/leeguooooo/shikigami/releases", "https://elsewhere.test/leeguooooo/shikigami/releases/tag/v9.9.9"]) expect(await at(x)).toBeUndefined();
  const was = globalThis.fetch;
  globalThis.fetch = (async () => { throw Error("offline"); }) as unknown as typeof fetch;
  try {
    const only = async (q: Request) => (q.method === "GET" ? Response.json(all) : new Response(null));
    expect((await website.fetch(new Request("https://site.test/latest.json", { method: "HEAD" }), { ASSETS: { fetch: only } })).status).toBe(200);
    const r = await website.fetch(new Request("https://site.test/latest.json"), { ASSETS: { fetch: async () => Response.json(all) } });
    expect(await r.json()).toEqual({ versions: all });
  } finally { globalThis.fetch = was; }
});

test("an open session hears of an update once, with what changes for it", () => {
  const a = { ...env, CLAUDE_CODE_SESSION_ID: "a" }, b = { ...env, CLAUDE_CODE_SESSION_ID: "b" };
  const table = Object.fromEntries(["0.3.0", "0.4.0", "0.5.0"].map((v) => [v, { en: "new in " + v, zh: "", ja: "", es: "" }]));
  expect(newsFor("0.3.0", env, "en", table)).toBe("");
  expect(newsFor("0.3.0", a, "en", table)).toBe("");
  expect(newsFor("0.5.0", a, "en", table)).toBe("shikigami was updated to 0.5.0: new in 0.5.0; new in 0.4.0.");
  expect(newsFor("0.5.0", a, "en", table)).toBe("");
  expect(newsFor("0.5.0", b, "en", table)).toBe(""); // began with it
  expect(newsFor("0.5.1", b, "en", table)).toBe(""); // nothing in it changes for a session
});

test("a session hears of a change when it uses what changed, not before, and never again", () => {
  const e = { ...env, CLAUDE_CODE_SESSION_ID: "u" }, line = (v: string) => ({ en: "new in " + v, zh: "", ja: "", es: "" });
  const table = { "0.4.0": { ...line("0.4.0"), about: /^who\b/ }, "0.5.0": { ...line("0.5.0"), about: /\boncall ask\b/ }, "0.6.0": line("0.6.0") };
  const run = (v: string, ...args: string[]) => newsFor(v, e, "en", table, true, args);
  expect(run("0.3.0", "who", "Nora Vale")).toBe("");
  expect(run("0.3.0", "recall", "leak")).toBe("");
  expect(run("0.5.0", "lark", "status")).toBe("shikigami was updated to 0.5.0: new in 0.4.0.");
  expect(run("0.5.0", "lark", "status")).toBe("");
  expect(run("0.6.0", "lark", "status")).toBe("shikigami was updated to 0.6.0: new in 0.6.0.");
  expect(run("0.6.0", "lark", "oncall", "ask", "May I?")).toBe("shikigami was updated to 0.6.0: new in 0.5.0.");
  expect(run("0.6.0", "lark", "oncall", "ask", "May I?")).toBe("");
  // Only the commands are kept, no names and no words.
  const dir = join(home, ".cache", "shikigami", "sessions"), kept = existsSync(dir) ? readdirSync(dir).map((f) => readFileSync(join(dir, f), "utf8")).join() : "";
  expect(kept).toContain("lark oncall ask");
  expect(kept).not.toMatch(/Nora|leak|May I/);
});

test("what an older version noted for a session still holds", () => {
  const e = { ...env, CLAUDE_CODE_SESSION_ID: "old" }, table = { "0.4.0": { en: "four", zh: "", ja: "", es: "" }, "0.5.0": { en: "five", zh: "", ja: "", es: "" } };
  newsFor("0.4.0", e, "en", table);
  const dir = join(home, ".cache", "shikigami", "sessions"), at = join(dir, readdirSync(dir)[0]!);
  writeFileSync(at, "0.4.0\n");
  expect(newsFor("0.5.0", e, "en", table)).toBe("shikigami was updated to 0.5.0: five.");
});

test("every line from now on says what it concerns, or is meant for all", () => {
  const all = ["0.91.0"]; // how a turn ends
  for (const [v, one] of Object.entries(news)) if (Number(v.split(".")[1]) >= 85 && !all.includes(v)) expect([v, one.about instanceof RegExp]).toEqual([v, true]);
});

test("--json keeps both streams clean, and the line comes with the next command", () => {
  const e = { ...env, CODEX_THREAD_ID: "t" }, said: string[] = [], run = (v: string, ...args: string[]) => maybeNotice(v, args, e, NOW, (s) => said.push(s));
  run("0.90.0", "lark", "status");
  run("0.91.0", "lark", "status", "--json");
  expect(said).toEqual([]);
  run("0.91.0", "lark", "status");
  run("0.91.0", "lark", "status");
  expect(said).toHaveLength(1);
});

test("the hook, which no session hears, leaves the news for the session's next command", () => {
  const e = { ...env, CLAUDE_CODE_SESSION_ID: "h" }, said: string[] = [], run = (v: string, ...args: string[]) => maybeNotice(v, args, e, NOW, (s) => said.push(s));
  run("0.90.0", "lark", "hook"); // it was open before the update, though it had not used shikigami yet
  run("0.91.0", "lark", "hook");
  expect(said).toEqual([]);
  run("0.91.0", "lark", "status");
  run("0.91.0", "lark", "hook");
  run("0.91.0", "lark", "status");
  expect(said).toHaveLength(1);
});

test("the look runs in the background, once for everybody who comes in that hour", async () => {
  const mark = join(home, "started"), self = ["/bin/sh", "-c", 'echo "$0" >> "' + mark + '"'];
  expect(keepCurrent(env, NOW, self, process.execPath)).toBe(false); // from source
  expect(keepCurrent({ ...env, CI: "1" }, NOW, self, bin)).toBe(false);
  expect(keepCurrent(env, NOW, self, bin)).toBe(true);
  expect(keepCurrent(env, NOW + 1, self, bin)).toBe(false);
  for (let i = 0; i < 100 && !existsSync(mark); i++) await Bun.sleep(20);
  expect(readFileSync(mark, "utf8")).toBe("_update-check\n");
  noteFound(env, { next_at: NOW + 3600 });
  expect(keepCurrent(env, NOW + 3601, self, bin)).toBe(true);
});

test("the public page is asked first, and the API only when that fails", async () => {
  const page = Bun.serve({ port: 0, fetch: () => new Response(null, { status: 302, headers: { location: "https://github.com/leeguooooo/shikigami/releases/tag/v0.9.0" } }) });
  try {
    expect(await fetchLatest({ ...env, SHIKIGAMI_UPGRADE_LATEST_PAGE_URL: page.url.href })).toEqual({ tag: "v0.9.0" });
    expect(asked).toBe(0);
    expect(await fetchLatest({ ...env, SHIKIGAMI_UPGRADE_LATEST_PAGE_URL: server.url.href })).toEqual({ tag: "v0.4.0" });
  } finally { page.stop(true); }
});

test("news is short and in every language", () => {
  for (const [v, lines] of Object.entries(news)) for (const lang of LOCALES) expect([v, lang, lines[lang].length > 0 && lines[lang].length <= 160]).toEqual([v, lang, true]);
});
