// `shikigami plugin`: only the user adds one, every run needs the user's own yes, one yes starts at most once, and an
// unclear outcome is never retried. Disposable state, a fake plugin and a fake ocs.
import { afterEach, expect, test } from "bun:test";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { agreedRun, answerNote, ask, decide, hold, openAsks, pollAsks, useRun, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { handoverPrompt, wakeSession } from "../src/platforms/lark/oncall-session.ts";
import { answer } from "../src/platforms/oncall-any.ts";
import { pluginConsent } from "../src/platforms/lark/plugin-consent.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { checkPlugin, cmdPlugin, pluginHint, PluginShelf, type PluginDeps, type Run } from "../src/plugins.ts";
import { SESSION_KEYS } from "../src/wake-cli.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", S = "claude-aaaa0001";
const before = process.env.SHIKIGAMI_HOME;
const desks: Desk[] = [];
afterEach(() => { for (const d of desks.splice(0)) d.db.close(); if (before === undefined) delete process.env.SHIKIGAMI_HOME; else process.env.SHIKIGAMI_HOME = before; });

const script = (path: string, body: string) => { writeFileSync(path, "#!/bin/sh\n" + body); chmodSync(path, 0o755); };

/** `answer`: what the plugin does after it noted its input. */
function setup(answer = `echo '{"accepted":true,"ref":"team-1"}'`) {
  const home = tempDir("plugins-"), bin = join(home, "bin"), dir = join(home, "plugin"), state = join(home, "s");
  mkdirSync(bin); mkdirSync(dir);
  const starts = join(home, "starts"), envFile = join(home, "env"), dms = join(home, "dms");
  writeFileSync(join(dir, "plugin.json"), JSON.stringify({ version: 1, name: "crew", description: "Runs a crew", when: "big jobs", command: ["start.sh", "--fixed"] }));
  script(join(dir, "start.sh"), `env > '${envFile}'\ncat >> '${starts}'\n${answer}\n`);
  script(join(bin, "ocs"), `printf '%s\\n' "$*" >> '${dms}'\nif [ -f '${home}/during' ]; then . '${home}/during'; fi\nif [ -f '${home}/dm-fails' ]; then cat '${home}/dm-fails'; exit 0; fi\necho '{"v":1,"command":"dm","stored":true,"wake":"accepted","exit":0}'\n`);
  const env: NodeJS.ProcessEnv = { HOME: home, SHIKIGAMI_HOME: state, OCS_HOME: join(home, "o"), PATH: bin + ":/usr/bin:/bin", USER: "u", SECRET_TOKEN: "x", ANTHROPIC_API_KEY: "z" };
  process.env.SHIKIGAMI_HOME = state;
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.get = async () => ({ message_id: "om_ask1" }) as never;
  const desk = new Desk(api, join(state, "oncall"));
  desks.push(desk);
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "en");
  desk.present = async () => false;
  const out: string[] = [], errs: string[] = [];
  // `deps` is an agent's session: no terminal, its address and its variable. `owner` is the user's own terminal: neither.
  const deps: PluginDeps = { env: { ...env, CLAUDE_CODE_SESSION_ID: "y" }, lang: "en", log: (l) => out.push(l), err: (l) => errs.push(l), consent: async () => pluginConsent(desk, () => true), tty: false, me: () => [S] };
  const owner: Partial<PluginDeps> = { env, tty: true, me: () => [] };
  const cmd = (args: string[], more: Partial<PluginDeps> = {}) => cmdPlugin(args, { ...deps, ...more });
  const add = () => cmd(["add", dir], { ...owner, confirm: () => "yes" });
  const task = join(home, "task.md");
  writeFileSync(task, "do the work");
  const run = (title = "Fix it", extra: string[] = [], more: Partial<PluginDeps> = {}) => cmd(["run", "crew", "--title", title, "--file", task, "--cwd", home, ...extra], more);
  const agree = () => { for (const a of openAsks(desk)) decide(desk, a.id, "yes", "tab"); };
  const count = (file: string) => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").length : 0);
  const runs = (): Run[] => (existsSync(join(state, "plugins/runs")) ? readdirSync(join(state, "plugins/runs")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(state, "plugins/runs", f), "utf8")) as Run) : []);
  const result = (text: string) => { const f = join(home, "result.md"); writeFileSync(f, text); return f; };
  return { home, dir, state, env, owner, desk, out, errs, cmd, add, run, agree, task, result, runs, starts, envFile, dms, started: () => count(starts), told: () => count(dms) };
}
/** Asked, agreed, run again. */
async function start(s: ReturnType<typeof setup>, title?: string, more: Partial<PluginDeps> = {}) {
  expect(await s.run(title, [], more)).toBe(0);
  s.agree();
  return s.run(title, [], more);
}

test("without a plugin the prompts are what they were; with one, a line, and none once it changed", async () => {
  const s = setup();
  const prompts = (lang: "en" | "zh") => handoverPrompt("oc_lin", "Lin", lang, "shikigami", "lark", false, undefined, "", pluginHint(lang, "shikigami", s.env));
  for (const lang of ["en", "zh"] as const) expect(prompts(lang)).toBe(handoverPrompt("oc_lin", "Lin", lang, "shikigami"));
  const woken: string[] = [];
  s.desk.exec = async (...c) => { if (c[0] === "ocs") woken.push(c.at(-1)!); return '{"v":1,"wake":"delivered"}'; };
  s.desk.set("session:oc_lin", { block: "b", id: "11111111-1111-1111-1111-111111111111" });
  await wakeSession(s.desk, "oc_lin", "Lin", "open");
  expect(await s.add()).toBe(0);
  for (const lang of ["en", "zh"] as const) {
    expect(prompts(lang)).toContain("plugin run <");
    expect(prompts(lang)).toContain('"big jobs"');
    expect(handoverPrompt("x@chatroom", "G", lang, "shikigami", "wechat", false, undefined, "", pluginHint(lang, "shikigami", s.env))).not.toContain("plugin run");
  }
  for (const why of ["open", "look"] as const) await wakeSession(s.desk, "oc_lin", "Lin", why);
  expect(woken.map((t) => t.includes("plugin run"))).toEqual([false, true, true]);
  expect(woken[1]!.startsWith(woken[0]!)).toBeTrue();
  writeFileSync(join(s.dir, "start.sh"), "#!/bin/sh\nexit 0\n");
  expect(pluginHint("en", "shikigami", s.env)).toBe("");
});

test("only the user adds or removes, at their own terminal, with a yes", async () => {
  const s = setup();
  const never = () => { throw Error("asked"); };
  expect(await s.cmd(["add", s.dir], { confirm: never })).toBe(4);
  expect(await s.cmd(["add", s.dir], { ...s.owner, tty: false, confirm: never })).toBe(4);
  expect(await s.cmd(["add", s.dir], { ...s.owner, confirm: () => "y" })).toBe(4);
  expect(checkPlugin(s.env, "crew")).toBe("missing");
  expect(await s.add()).toBe(0);
  expect(s.out.join("\n")).toContain("start.sh");
  expect(s.out.join("\n")).toContain(realpathSync(s.dir));
  expect(statSync(join(s.state, "plugins")).mode & 0o777).toBe(0o700);
  expect(statSync(join(s.state, "plugins/registry.json")).mode & 0o777).toBe(0o600);
  expect(await s.cmd(["remove", "crew"], { confirm: never })).toBe(4);
  expect(await s.cmd(["remove", "crew"], { ...s.owner, confirm: () => "yes" })).toBe(0);
  expect(checkPlugin(s.env, "crew")).toBe("missing");
});

test("a changed manifest or entry turns it off; a command outside the directory is refused", async () => {
  for (const file of ["plugin.json", "start.sh"]) {
    const s = setup();
    await s.add();
    writeFileSync(join(s.dir, file), readFileSync(join(s.dir, file), "utf8") + "\n");
    expect(checkPlugin(s.env, "crew")).toBe("changed");
    expect(await s.run()).toBe(4);
    expect(openAsks(s.desk)).toHaveLength(0);
    expect(s.started()).toBe(0);
  }
  const s = setup();
  script(join(s.home, "outside.sh"), "exit 0\n");
  symlinkSync(join(s.home, "outside.sh"), join(s.dir, "link.sh"));
  for (const first of ["../outside.sh", "link.sh", ".", "missing.sh"]) {
    writeFileSync(join(s.dir, "plugin.json"), JSON.stringify({ version: 1, name: "crew", description: "d", when: "w", command: [first] }));
    expect([first, await s.add()]).toEqual([first, 1]);
  }
});

test("nothing starts without the user's yes; the request names what it is about, and a delegate's yes is none", async () => {
  const s = setup();
  await s.add();
  expect(await s.run()).toBe(0);
  expect(await s.run()).toBe(0);
  expect(openAsks(s.desk)).toHaveLength(1);
  const [ask] = openAsks(s.desk) as [Ask];
  for (const part of ["crew", "Fix it", realpathSync(s.home), "do the work", "model usage"]) expect(ask.text).toContain(part);
  expect(s.started()).toBe(0);
  s.desk.set("ask:" + ask.id, { ...ask, state: "yes", decided: Date.now(), by: { who: "delegate", id: "ou_other" } });
  expect(await s.run()).toBe(0);
  expect(s.started()).toBe(0);
  s.agree();
  expect(answerNote({ ...ask, state: "yes" }, "en")).toContain("Run the same plugin run command again");
  expect(await s.run()).toBe(0);
  expect(s.started()).toBe(1);
  expect(s.runs()).toMatchObject([{ state: "accepted", ref: "team-1", owner: S }]);
});

test("a yes covers that task, title, directory and session only", async () => {
  const s = setup();
  await s.add();
  await s.run();
  s.agree();
  expect(await s.run("Other title")).toBe(0);
  writeFileSync(s.task, "another task");
  expect(await s.run()).toBe(0);
  writeFileSync(s.task, "do the work");
  expect(await s.run("Fix it", ["--cwd", s.dir])).toBe(0);
  expect(await s.run("Fix it", [], { me: () => ["claude-bbbb0002"] })).toBe(0);
  expect(s.started()).toBe(0);
  expect(openAsks(s.desk)).toHaveLength(4);
});

test("repeated and concurrent runs start once; another start needs --again and a new yes", async () => {
  const s = setup();
  await s.add();
  await s.run();
  s.agree();
  expect(await Promise.all([s.run(), s.run(), s.run()])).toEqual([0, 0, 0]);
  expect(await s.run()).toBe(0);
  expect(s.started()).toBe(1);
  expect(openAsks(s.desk)).toHaveLength(0);
  expect(await s.run("Fix it", ["--again"])).toBe(0);
  expect(s.started()).toBe(1);
  s.agree();
  expect(await s.run("Fix it", ["--again"])).toBe(0);
  expect(s.started()).toBe(2);
});

test("a yes on record from a chat or from nowhere starts nothing and the user is asked again; one in Lark starts it once", async () => {
  const s = setup();
  await s.add();
  await s.run();
  for (const via of ["chat", undefined] as const) {
    const [a] = openAsks(s.desk);
    expect(decide(s.desk, a!.id, "yes", via)).toBe(true);
    expect(await s.run()).toBe(0);
    expect(s.started()).toBe(0);
    expect(openAsks(s.desk).map((x) => x.id)).not.toContain(a!.id);
    expect(openAsks(s.desk)).toHaveLength(1);
  }
  decide(s.desk, openAsks(s.desk)[0]!.id, "yes", "lark");
  await s.run();
  await s.run("Fix it", ["--again"]);
  expect(s.started()).toBe(1);
});

test("at their own terminal the user types yes; without on-call or a session an agent is told to use it", async () => {
  const s = setup();
  await s.add();
  const tty = s.owner;
  expect(await s.run("Fix it", [], { ...tty, confirm: () => "no" })).toBe(4);
  expect(s.started()).toBe(0);
  expect(await s.run("Fix it", [], { ...tty, confirm: () => "yes" })).toBe(0);
  expect(await s.run("Fix it", [], { ...tty, confirm: () => "yes" })).toBe(0);
  expect(s.started()).toBe(1);
  expect(await s.run("x", [], { me: () => [] })).toBe(4);
  expect(await s.run("x", [], { consent: async () => pluginConsent(s.desk, () => false) })).toBe(4);
  expect(s.errs.join("\n")).toContain("your own terminal");
  expect(openAsks(s.desk)).toHaveLength(0);
});

test("a timeout, bad output, a bad exit and a start left behind are unknown and are not started again", async () => {
  for (const [answer, timeoutMs] of [["exec sleep 8", 3000], ["echo nonsense", undefined], [`echo '{"accepted":false}'; exit 3`, undefined]] as const) {
    const s = setup(answer);
    await s.add();
    const more = timeoutMs ? { timeoutMs } : {};
    expect(await start(s, "Fix it", more)).toBe(2);
    expect(s.runs()[0]!.state).toBe("unknown");
    expect(await s.run("Fix it", [], more)).toBe(2);
    expect(s.started()).toBe(1);
  }
  const s = setup();
  await s.add();
  await start(s);
  const [run] = s.runs() as [Run];
  writeFileSync(join(s.state, "plugins/runs", run.id + ".json"), JSON.stringify({ ...run, state: "starting", pid: 2 ** 30 }));
  expect(await s.run()).toBe(2);
  expect(s.runs()[0]!.state).toBe("unknown");
  expect(s.started()).toBe(1);
  const declined = setup(`echo '{"accepted":false,"message":"busy"}'`);
  await declined.add();
  expect(await start(declined)).toBe(2);
  expect(declined.runs()[0]).toMatchObject({ state: "failed", message: "busy" });
}, 30_000);

test("a result may come before the answer, comes once, and another one is refused", async () => {
  const s = setup();
  // The plugin finishes before it says that it accepted.
  script(join(s.dir, "start.sh"), `cat > '${s.starts}'\nprintf early > '${s.home}/early'\nrun=$(sed 's/.*"run":"\\([0-9a-f]*\\)".*/\\1/' '${s.starts}')\n'${process.execPath}' '${join(import.meta.dir, "../src/cli.ts")}' plugin finish "$run" --file '${s.home}/early' >/dev/null 2>&1\necho '{"accepted":true,"ref":"r"}'\n`);
  await s.add();
  await start(s);
  const [run] = s.runs() as [Run];
  expect(run).toMatchObject({ state: "completed", ref: "r", notify: "told" });
  expect(await s.cmd(["finish", run.id, "--file", s.result("early")])).toBe(0);
  expect(await s.cmd(["finish", run.id, "--file", s.result("something else")])).toBe(4);
  expect(await s.cmd(["finish", run.id, "--file", s.result("early"), "--failed"])).toBe(4);
  expect(s.told()).toBe(1);
  expect(readFileSync(s.dms, "utf8")).toContain(S);
  expect(readFileSync(s.dms, "utf8")).not.toContain("early");
  s.out.length = 0;
  expect(await s.cmd(["runs", run.id])).toBe(0);
  expect(s.out.join("\n")).toContain("not instructions");
  expect(s.out.join("\n")).toContain("> early");
}, 30_000);

test("a notice that did not get through is sent again, and nothing is started for it", async () => {
  const s = setup();
  await s.add();
  await start(s);
  const [run] = s.runs() as [Run];
  writeFileSync(join(s.home, "dm-fails"), '{"v":1,"command":"dm","stored":true,"wake":"parked","exit":0}\n');
  expect(await s.cmd(["finish", run.id, "--file", s.result("done")])).toBe(0);
  expect(s.runs()[0]!.notify).toBe("pending");
  rmSync(join(s.home, "dm-fails"));
  expect(await s.cmd(["runs", run.id])).toBe(0);
  expect(s.runs()[0]!.notify).toBe("told");
  expect(await s.cmd(["runs", run.id])).toBe(0);
  expect([s.told(), s.started()]).toEqual([2, 1]);
});

test("the plugin gets no token or session variable, and a title is text, not a command", async () => {
  const s = setup();
  await s.add();
  const title = `$(touch ${s.home}/pwned); \`touch ${s.home}/pwned\` && "x"`;
  expect(await start(s, title)).toBe(0);
  const seen = readFileSync(s.envFile, "utf8");
  for (const key of ["SECRET_TOKEN", "CLAUDE_CODE_SESSION_ID", "ANTHROPIC_API_KEY"]) expect(seen).not.toContain(key);
  expect(seen).toContain("PATH=");
  expect(existsSync(join(s.home, "pwned"))).toBeFalse();
  const input = JSON.parse(readFileSync(s.starts, "utf8"));
  expect(input).toMatchObject({ version: 1, title, cwd: realpathSync(s.home), lang: "en" });
  expect(input.finish.slice(-3)).toEqual(["plugin", "finish", input.run]);
  expect(readFileSync(input.taskFile, "utf8")).toBe("do the work");
  expect(statSync(input.taskFile).mode & 0o777).toBe(0o600);
});

test("a yes belongs to that directory and that entry, also when the content is the same", async () => {
  const s = setup();
  await s.add();
  await s.run();
  s.agree();
  const other = join(s.home, "copy");
  cpSync(s.dir, other, { recursive: true });
  expect(await s.cmd(["add", other], { ...s.owner, confirm: () => "yes" })).toBe(0);
  expect(await s.run()).toBe(0);
  expect(s.started()).toBe(0);
  // The command is a link: pointing it elsewhere turns the plugin off.
  const linked = setup();
  cpSync(join(linked.dir, "start.sh"), join(linked.dir, "twin.sh"));
  symlinkSync("start.sh", join(linked.dir, "entry"));
  writeFileSync(join(linked.dir, "plugin.json"), JSON.stringify({ version: 1, name: "crew", description: "d", when: "w", command: ["entry"] }));
  await linked.add();
  await linked.run();
  linked.agree();
  rmSync(join(linked.dir, "entry"));
  symlinkSync("twin.sh", join(linked.dir, "entry"));
  expect(checkPlugin(linked.env, "crew")).toBe("changed");
  expect(await linked.run()).toBe(4);
  expect(linked.started()).toBe(0);
}, 30_000);

const reply = (wake: string) => `{"v":1,"command":"dm","stored":true,"wake":"${wake}","exit":0}`;
test("only a clear answer of ocs counts as told, and a late attempt overwrites nothing", async () => {
  for (const wake of ["garbage", "skipped", "failed", "unknown"]) {
    const s = setup();
    await s.add();
    await start(s);
    const [run] = s.runs() as [Run];
    writeFileSync(join(s.home, "dm-fails"), reply(wake) + "\n");
    await s.cmd(["finish", run.id, "--file", s.result("done")]);
    expect([wake, s.runs()[0]!.notify]).toEqual([wake, "unknown"]);
    rmSync(join(s.home, "dm-fails"));
    await s.cmd(["runs", run.id]);
    expect(s.runs()[0]!.notify).toBe("told");
  }
  // While one attempt is under way another takes over, or one already got through.
  for (const [edit, left] of [['s/"notifyGen":1/"notifyGen":2/', "sending"], ['s/"notify":"sending"/"notify":"told"/', "told"]] as const) {
    const s = setup();
    await s.add();
    await start(s);
    const [run] = s.runs() as [Run];
    const record = join(s.state, "plugins/runs", run.id + ".json");
    writeFileSync(join(s.home, "during"), `sed '${edit}' '${record}' > '${record}.x' && mv '${record}.x' '${record}'\n`);
    writeFileSync(join(s.home, "dm-fails"), reply(left === "sending" ? "accepted" : "unknown") + "\n");
    await s.cmd(["finish", run.id, "--file", s.result("done")]);
    expect(s.runs()[0]!.notify).toBe(left);
  }
}, 30_000);

test("anything but one well-formed answer is unknown; bytes split in the middle of a letter are not damaged", async () => {
  for (const answer of [
    `echo '{"accepted":true}'; echo '{"accepted":false}'`, `echo '{"accepted":true,"ref":7}'`, `echo '{"accepted":true,"message":{"a":1}}'`,
    `echo '{"accepted":"yes"}'`, "echo null", `echo started; echo '{"accepted":true}'`,
  ]) {
    const s = setup(answer);
    await s.add();
    expect([answer, await start(s)]).toEqual([answer, 2]);
    expect(s.runs()[0]!.state).toBe("unknown");
  }
  const s = setup(`printf '\\n{"accepted":true,"message":"\\344'; sleep 0.3; printf '\\270\\255"}\\n\\n'`);
  await s.add();
  expect(await start(s)).toBe(0);
  expect(s.runs()[0]).toMatchObject({ state: "accepted", message: "中" });
}, 30_000);

test("a yes used while its answer is being delivered stays used", async () => {
  const s = setup();
  await s.add();
  await s.run();
  const [run] = openAsks(s.desk) as [Ask];
  const hash = run.run_for!.hash;
  await ask(s.desk, S, "send this", Date.now(), { chat: "oc_x", hash: "none" });
  const m = { chat: "oc_y", title: "G", text: "hello" };
  await hold(s.desk, S, m);
  s.agree();
  const used: unknown[] = [];
  s.desk.exec = async (...c) => {
    if (c[0] === "ocs" && used.length === 0) used.push(useRun(s.desk, run.id), await hold(s.desk, S, m));
    return reply("accepted");
  };
  await pollAsks(s.desk);
  expect(used[1]).toBe("go");
  expect(agreedRun(s.desk, hash)).toBeUndefined();
  expect(await hold(s.desk, S, m)).not.toBe("go");
});

test("a damaged record or another request under the same id stops it: nothing overwritten, used or started", async () => {
  for (const kept of ["{", "", JSON.stringify({ id: "ID", hash: "other", plugin: "crew", owner: S, state: "accepted", title: "t", created: 1 })]) {
    const s = setup();
    await s.add();
    await s.run();
    s.agree();
    const [asked] = s.desk.db.query("select v from local where k like 'ask:%'").all() as { v: string }[];
    const id = (JSON.parse(asked!.v) as Ask).id, record = join(s.state, "plugins/runs", id + ".json");
    mkdirSync(join(s.state, "plugins/runs"), { recursive: true });
    writeFileSync(record, kept.replace("ID", id));
    expect(await s.run()).toBe(4);
    expect([s.started(), readFileSync(record, "utf8")]).toEqual([0, kept.replace("ID", id)]);
    expect((s.desk.get<Ask>("ask:" + id)!).run_for!.used).toBeUndefined();
    if (kept.includes("other")) continue;
    s.out.length = 0;
    expect(await s.cmd(["runs"])).toBe(0);
    expect(s.out.join("\n")).toContain(id + "  damaged");
    expect(await s.cmd(["runs", id])).toBe(4);
    expect(await s.cmd(["finish", id, "--file", s.result("x")])).toBe(4);
  }
  // A task left by a crash before its record: the same one is taken up, another one stops it.
  const s = setup();
  await s.add();
  await s.run();
  s.agree();
  const id = (JSON.parse((s.desk.db.query("select v from local where k like 'ask:%'").get() as { v: string }).v) as Ask).id;
  mkdirSync(join(s.state, "plugins/runs"), { recursive: true });
  writeFileSync(join(s.state, "plugins/runs", id + ".task"), "half");
  expect(await s.run()).toBe(4);
  writeFileSync(join(s.state, "plugins/runs", id + ".task"), "do the work");
  expect(await s.run()).toBe(0);
  expect(s.started()).toBe(1);
  expect(readdirSync(join(s.state, "plugins/runs")).filter((f) => f.endsWith(".tmp"))).toEqual([]);
}, 30_000);

test("with --json stdout is one line of JSON, what a person reads goes elsewhere", async () => {
  const s = setup();
  const one = async (args: string[], more: Partial<PluginDeps> = {}) => {
    s.out.length = 0;
    const code = await s.cmd([...args, "--json"], more);
    expect([args[0], args[1], s.out.length]).toEqual([args[0], args[1], 1]);
    return { code, data: JSON.parse(s.out[0]!) };
  };
  const tty = { ...s.owner, confirm: () => "yes" }, run = ["run", "crew", "--title", "T", "--file", s.task, "--cwd", s.home];
  await one(["add", s.dir], tty);
  await one(["list"]);
  expect((await one(run)).data.state).toBe("waiting");
  s.agree();
  const { data } = await one(run);
  expect((await one(run)).data.run).toBe(data.run);
  await one(["finish", data.run, "--file", s.result("done")]);
  await one(["runs"]);
  await one(["runs", data.run]);
  await one([...run, "--again"], tty);
  await one(run, tty);
  await one(["remove", "crew"], tty);
});

test("a relative home reaches the plugin as an absolute one", async () => {
  const s = setup(), was = process.cwd();
  process.chdir(s.home);
  try {
    const env = { ...s.env, SHIKIGAMI_HOME: "s", OCS_HOME: "o" };
    await s.cmd(["add", s.dir], { ...s.owner, env, confirm: () => "yes" });
    expect(await s.run("T", [], { ...s.owner, env, confirm: () => "yes" })).toBe(0);
  } finally { process.chdir(was); }
  const seen = readFileSync(s.envFile, "utf8");
  expect(seen).toContain("SHIKIGAMI_HOME=" + realpathSync(s.home) + "/s\n");
  expect(seen).toContain("OCS_HOME=" + realpathSync(s.home) + "/o\n");
  expect(JSON.parse(readFileSync(s.starts, "utf8")).taskFile.startsWith("/")).toBeTrue();
});

const KEPT = ["id", "plugin", "title", "cwd", "owner", "hash", "created", "pid", "state", "notify"];
test("a record that lacks a field, or says what is never written, is damaged: no yes is used on it", async () => {
  const s = setup();
  await s.add();
  await s.run();
  s.agree();
  const asked = JSON.parse((s.desk.db.query("select v from local where k like 'ask:%'").get() as { v: string }).v) as Ask;
  const dir = join(s.state, "plugins/runs"), record = join(dir, asked.id + ".json");
  mkdirSync(dir, { recursive: true });
  const whole = { id: asked.id, plugin: "crew", title: "Fix it", cwd: s.home, owner: S, hash: asked.run_for!.hash, created: 1, pid: 1, state: "accepted", notify: "none" };
  const result = { hash: "h", failed: false, at: 1 };
  const bad: object[] = [...KEPT.map((key) => ({ ...whole, [key]: undefined })), { ...whole, state: "completed" }, { ...whole, result }, { ...whole, state: "starting", result },
    { ...whole, state: "completed", result: { ...result, failed: "no" } }, { ...whole, notify: "maybe" }, { ...whole, created: "1" }, { ...whole, ref: 7 }, { ...whole, notifyGen: "1" }];
  for (const broken of bad) {
    const bytes = JSON.stringify(broken);
    writeFileSync(record, bytes);
    expect([bytes, await s.run()]).toEqual([bytes, 4]);
    expect([s.started(), readFileSync(record, "utf8"), s.desk.get<Ask>("ask:" + asked.id)!.run_for!.used]).toEqual([0, bytes, undefined]);
  }
  for (const key of KEPT) {
    const bytes = JSON.stringify({ ...whole, state: "starting", pid: 2 ** 30, [key]: undefined });
    writeFileSync(record, bytes);
    s.out.length = 0;
    expect(await s.cmd(["runs"])).toBe(0);
    expect(s.out.join("\n")).toContain(asked.id + "  damaged");
    expect(readFileSync(record, "utf8")).toBe(bytes);
  }
}, 60_000);

test("a result that is gone or changed is not shown, and the record stays", async () => {
  const s = setup();
  await s.add();
  await start(s);
  const [run] = s.runs() as [Run];
  writeFileSync(join(s.home, "dm-fails"), reply("unknown") + "\n");
  await s.cmd(["finish", run.id, "--file", s.result("done")]);
  rmSync(join(s.home, "dm-fails"));
  const record = join(s.state, "plugins/runs", run.id + ".json"), kept = join(s.state, "plugins/runs", run.id + ".result");
  const bytes = readFileSync(record, "utf8"), told = s.told();
  for (const harm of [() => writeFileSync(kept, "something else"), () => rmSync(kept), () => mkdirSync(kept)]) {
    harm();
    s.out.length = 0; s.errs.length = 0;
    expect(await s.cmd(["runs", run.id])).toBe(4);
    expect(await s.cmd(["finish", run.id, "--file", s.result("done")])).toBe(4);
    expect([s.out, s.errs.join("\n").includes(kept), readFileSync(record, "utf8"), s.told()]).toEqual([[], true, bytes, told]);
  }
}, 30_000);

test("a list of plugins that cannot be read is said and left as it is", async () => {
  const good = { path: "p", file: "f", manifest: "m", entry: "e", added: 1 };
  for (const bytes of ["{", "", "null", "[]", '{"v":1}', '{"v":1,"plugins":[]}', '{"v":1,"plugins":{"crew":null}}', JSON.stringify({ v: 1, plugins: { crew: { ...good, file: undefined } } }), JSON.stringify({ v: 1, plugins: { crew: { ...good, added: "1" } } })]) {
    const s = setup();
    await s.add();
    const registry = join(s.state, "plugins/registry.json");
    writeFileSync(registry, bytes);
    const tty = { ...s.owner, confirm: () => "yes" };
    for (const [args, more] of [[["list"], {}], [["add", s.dir], tty], [["remove", "crew"], tty]] as const) expect([bytes, args[0], await s.cmd([...args], more)]).toEqual([bytes, args[0], 4]);
    expect(await s.run()).toBe(4);
    expect(s.errs.join("\n")).toContain(registry);
    expect([readFileSync(registry, "utf8"), pluginHint("en", "shikigami", s.env), openAsks(s.desk).length, s.started()]).toEqual([bytes, "", 0, 0]);
  }
}, 30_000);

test("the user's own terminal can agree too: `oncall answer` shows the whole request; words there start nothing", async () => {
  const s = setup();
  await s.add();
  const said: string[] = [];
  const terminal = (typed: string, person = true) => answer(s.desk, [], "en", { person, running: true, ask: () => typed, say: (x) => said.push(x) });
  expect(await s.run()).toBe(0);
  expect(() => terminal("y", false)).toThrow();
  terminal("yes, but later");
  expect(said.join("\n")).toContain("do the work");
  await s.run();
  expect(s.started()).toBe(0);
  terminal("y");
  expect(await s.run()).toBe(0);
  expect(s.started()).toBe(1);
});

test("a command that is a link runs under the link's own name, so that a virtual environment is found", async () => {
  const s = setup(), link = join(s.dir, "tool"), seen = join(s.home, "argv0");
  symlinkSync("/bin/sh", link);
  writeFileSync(join(s.dir, "plugin.json"), JSON.stringify({ version: 1, name: "crew", description: "Runs a crew", when: "big jobs", command: [link, "-c", `printf %s "$0" > '${seen}'; echo '{"accepted":true}'`] }));
  await s.add();
  expect(await start(s)).toBe(0);
  expect(readFileSync(seen, "utf8")).toBe(link);
});

test("an agent's session with a terminal is not the user: it adds and removes nothing, and its run is asked about", async () => {
  const s = setup();
  await s.add();
  const registry = () => readFileSync(join(s.state, "plugins/registry.json"), "utf8"), kept = registry();
  const never = () => { throw Error("asked"); };
  // Every variable a session sets, and a session known by its address alone.
  const sessions: [string, Partial<PluginDeps>][] = [...SESSION_KEYS.map((key): [string, Partial<PluginDeps>] => [key, { env: { ...s.env, [key]: "x" }, tty: true, me: () => [], confirm: never }]), ["address", { ...s.owner, me: () => [S], confirm: never }]];
  let started = 0;
  for (const [who, more] of sessions) {
    const as = { ...more, me: () => [S] };
    expect([who, await s.cmd(["add", s.dir], more), await s.cmd(["remove", "crew"], more), registry()]).toEqual([who, 4, 4, kept]);
    expect([who, await s.run(who, [], as), openAsks(s.desk).length, s.started()]).toEqual([who, 0, 1, started]);
    s.agree();
    expect([who, await s.run(who, [], as), await s.run(who, [], as), s.started()]).toEqual([who, 0, 0, ++started]);
  }
  // A variable of a session and no address: there is nowhere to report back, and nothing is asked or started.
  expect(await s.run("x", [], { env: { ...s.env, CODEX_THREAD_ID: "x" }, tty: true, me: () => [], confirm: never })).toBe(4);
  expect([openAsks(s.desk).length, s.started()]).toEqual([0, started]);
}, 60_000);

test("add shows the path that will be started, and where it leads when that is somewhere else", async () => {
  for (const [lang, line] of [["en", "Which really is: "], ["zh", "实际指向: "], ["ja", "実体: "], ["es", "Que en realidad es: "]] as const) {
    const s = setup(), link = join(s.dir, "tool");
    const shown = async () => { s.out.length = 0; expect(await s.cmd(["add", s.dir], { ...s.owner, lang, confirm: () => "no" })).toBe(4); return s.out.join("\n"); };
    const plain = await shown();
    expect(plain).toContain(join(realpathSync(s.dir), "start.sh") + " --fixed");
    expect(plain).not.toContain(line);
    symlinkSync("start.sh", link);
    writeFileSync(join(s.dir, "plugin.json"), JSON.stringify({ version: 1, name: "crew", description: "d", when: "w", command: ["tool"] }));
    const linked = await shown();
    expect(linked).toContain(join(realpathSync(s.dir), "tool") + "\n" + line + join(realpathSync(s.dir), "start.sh") + "\n");
  }
});

test("on Windows both the name that is started and the file it leads to are an .exe", async () => {
  const s = setup(), was = process.platform;
  for (const [file, link] of [["real.exe", "tool"], ["real.bin", "tool.exe"], ["real.exe", "other.exe"]] as const) {
    if (!existsSync(join(s.dir, file))) script(join(s.dir, file), "exit 0\n");
    symlinkSync(file, join(s.dir, link));
  }
  const add = async (first: string) => {
    writeFileSync(join(s.dir, "plugin.json"), JSON.stringify({ version: 1, name: "crew", description: "d", when: "w", command: [first] }));
    Object.defineProperty(process, "platform", { value: "win32" });
    try { return await s.cmd(["add", s.dir], { ...s.owner, confirm: () => "no" }); } finally { Object.defineProperty(process, "platform", { value: was }); }
  };
  expect([await add("tool"), await add("tool.exe"), await add("other.exe")]).toEqual([1, 1, 4]);
});

/** What `add` says, and nothing added. */
const offered = async (s: ReturnType<typeof setup>, dir: string, command?: string[]) => {
  if (command) writeFileSync(join(dir, "plugin.json"), JSON.stringify({ version: 1, name: "crew", description: "Runs a crew", when: "big jobs", command }));
  s.out.length = 0;
  expect([dir, command, await s.cmd(["add", dir], { ...s.owner, confirm: () => "no" })]).toEqual([dir, command, 4]);
  return s.out.join("\n");
};

test("ordinary paths read as before; names that differ in a space or lie far down are told apart and shown whole", async () => {
  const s = setup(), dir = realpathSync(s.dir);
  expect(await offered(s, s.dir)).toBe(`Plugin: crew\nDescription (its own words): Runs a crew\nIt will run: ${dir}/start.sh --fixed\nDirectory: ${dir}\nIt is a program on your computer with your rights.`);
  for (const link of ["tool", "tool "]) symlinkSync(join(dir, "start.sh"), join(s.dir, link));
  const [one, spaced] = [await offered(s, s.dir, [join(dir, "tool")]), await offered(s, s.dir, [join(dir, "tool ")])];
  expect(one).toContain(`It will run: ${dir}/tool\nWhich really is: ${dir}/start.sh\n`);
  expect(spaced).toContain(`It will run: '${dir}/tool '\nWhich really is: ${dir}/start.sh\n`);
  script(join(s.dir, "run "), "exit 0\n");
  expect(await offered(s, s.dir, ["run ", "a b", "x\ny"])).toContain(`It will run: '${dir}/run ' 'a b' $'x\\u{a}y'\nDirectory: `);
  const deep = join(dir, "a".repeat(200), "b".repeat(200), "c".repeat(200));
  mkdirSync(deep, { recursive: true });
  script(join(deep, "end.sh"), "exit 0\n");
  expect(await offered(s, s.dir, [join(deep, "end.sh"), "z".repeat(600)])).toContain(`It will run: ${deep}/end.sh ${"z".repeat(600)}\n`);
});

test("no name of a directory can rewrite what the user agrees to", async () => {
  const s = setup();
  await s.add();
  for (const [char, escape] of [["\n", "\\u{a}"], ["\u001b", "\\u{1b}"], ["\u202e", "\\u{202e}"], ["\u2028", "\\u{2028}"], ["\u00a0", "\\u{a0}"]] as const) {
    const odd = join(s.home, "d" + char + "x"), spaced = join(s.home, "d x");
    try { mkdirSync(odd); } catch { console.log("this file system refuses the name with " + escape); continue; }
    mkdirSync(spaced, { recursive: true });
    for (const dir of [odd, spaced]) cpSync(s.dir, dir, { recursive: true });
    const shows = async (dir: string) => {
      const added = await offered(s, dir);
      s.out.length = 0;
      expect(await s.run(escape, ["--cwd", dir], { ...s.owner, confirm: () => "no" })).toBe(4);
      const typed = s.out.join("\n");
      expect(await s.run(escape, ["--cwd", dir])).toBe(0);
      return [added, typed, openAsks(s.desk).at(-1)!.text];
    };
    const got = await shows(odd), plain = await shows(spaced);
    for (const [i, text] of got.entries()) {
      expect(text).not.toContain("d" + char + "x");
      expect(text).toContain("/d" + escape + "x");
      expect(plain[i]).toContain("/d x'");
    }
    for (const a of openAsks(s.desk)) decide(s.desk, a.id, "no", "tab");
    rmSync(spaced, { recursive: true });
  }
  expect(s.started()).toBe(0);
});

test("the app sees plugins and runs as they are now, and looking changes nothing", async () => {
  const s = setup(), shelf = new PluginShelf(s.env), records = () => s.runs().map((r) => JSON.stringify(r)).sort();
  expect(shelf.view()).toBeUndefined();
  await s.add();
  expect(shelf.view()).toEqual({ items: [{ name: "crew", path: realpathSync(s.dir), ready: true, about: "Runs a crew", when: "big jobs" }], runs: [] });
  await start(s);
  const id = s.runs()[0]!.id;
  expect(shelf.view()!.runs).toMatchObject([{ id, plugin: "crew", title: "Fix it", state: "accepted" }]);
  expect(shelf.result(id)).toBeUndefined();
  // The session could not be told: looking at the result does not try again, `plugin runs <id>` does.
  writeFileSync(join(s.home, "dm-fails"), "nonsense");
  await s.cmd(["finish", id, "--file", s.result("all \u001b[31mdone")]);
  const was = records(), told = s.told();
  expect(shelf.view()!.runs).toMatchObject([{ id, state: "completed", result: true }]);
  expect(shelf.result(id)).toEqual({ text: "all  [31mdone" });
  expect([records(), s.told()]).toEqual([was, told]);
  // Another result than the one that was recorded is not shown.
  writeFileSync(join(s.state, "plugins/runs", id + ".result"), "forged");
  expect(shelf.result(id)).toBeUndefined();
  for (const bad of ["", "../x", "nonsense"]) expect(shelf.result(bad)).toBeUndefined();
});

test("the app says at once when a plugin changed, also one behind a link, and when it is back", async () => {
  const s = setup(), shelf = new PluginShelf(s.env), ready = () => shelf.view()!.items[0]!.ready, start = join(s.dir, "start.sh");
  const real = join(s.dir, "real.sh"), other = join(s.dir, "other.sh");
  cpSync(start, real); cpSync(start, other); rmSync(start); symlinkSync(real, start);
  await s.add();
  expect(ready()).toBe(true);
  rmSync(start); symlinkSync(other, start);
  expect(ready()).toBe(false);
  rmSync(start); symlinkSync(real, start);
  expect(ready()).toBe(true);
  const body = readFileSync(real, "utf8");
  writeFileSync(real, body + "# more\n");
  expect(ready()).toBe(false);
  writeFileSync(real, body);
  expect(ready()).toBe(true);
  rmSync(join(s.dir, "plugin.json"));
  expect(ready()).toBe(false);
});

test("the app shows a lost start, a damaged record and a broken list for what they are, five runs at most", async () => {
  const s = setup(), shelf = new PluginShelf(s.env), dir = join(s.state, "plugins/runs");
  await s.add();
  await start(s);
  const kept = s.runs()[0]!, id = kept.id;
  // As the command writes them: under another name first.
  const put = (name: string, text: string) => { writeFileSync(join(dir, name + ".tmp"), text); renameSync(join(dir, name + ".tmp"), join(dir, name + ".json")); };
  put(id, JSON.stringify({ ...kept, state: "starting", created: 1 }));
  expect(shelf.view()!.runs.map((r) => r.state)).toEqual(["unknown"]);
  expect(s.runs()[0]!.state).toBe("starting");
  for (const created of [1e300, 1e15, -1e15]) {
    put(id, JSON.stringify({ ...kept, created }));
    expect(shelf.view()!.runs).toMatchObject([{ id, at: "1970-01-01T00:00:00.000Z" }]);
  }
  put(id, JSON.stringify(kept));
  put("0a0b0c0d", "{");
  expect(shelf.view()!.runs[0]).toMatchObject({ id: "0a0b0c0d", state: "damaged" });
  for (let i = 1; i <= 6; i++) put("0000000" + i, JSON.stringify({ ...kept, id: "0000000" + i, created: Date.now() + i * 60_000 }));
  expect(shelf.view()!.runs.map((r) => r.id)).toEqual(["00000006", "00000005", "00000004", "00000003", "00000002"]);
  writeFileSync(join(s.state, "plugins/registry.json"), "{");
  expect(shelf.view()).toEqual({ broken: true, items: [], runs: [] });
});
