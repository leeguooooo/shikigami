// The page of tools, with a made-up use. Nothing is installed, removed or fetched.
import { beforeEach, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { choose } from "../src/ai.ts";
import { workCommand } from "../src/platforms/lark/oncall-session.ts";
import { chooseAuto } from "../src/update-state.ts";
import { keepTools, said, toolDeps, Tools, type Asks, type ToolDeps } from "../src/tools.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const four = (t: string) => ({ zh: t + "中", en: t, ja: t + "日", es: t + "es" });
const tool = (name: string, more: object = {}) => ({ name, group: "start", title: four("Do " + name), line: four("line"), icon: "globe", colors: ["#111111", "#222222"], installs: ["command", "skill"], version: "1.2.0", installed: false, supported: true, ...more });
let there: Set<string>, step: string | undefined, codes: number[], ran: string[][], has: boolean, listed: boolean, deps: ToolDeps, t: Tools, now: number, started: string[], clip: string, session: { done: boolean; text: string };
beforeEach(() => {
  there = new Set(["mail-use"]); step = undefined; codes = []; ran = []; has = true; listed = true; now = 1e12; started = []; clip = "https://github.com/leeguooooo/mail-use/releases/download/v1/demo.gif"; session = { done: false, text: "" };
  const answer = (code: number, out: object) => ({ code, stdout: JSON.stringify(out), stderr: "" });
  const all = () => [tool("chrome-use", { sees: [four("pages")] }), tool("mail-use"), tool("wechat-use", { commercial: false, needs: four("a code") }), tool("far-use", { supported: false })].map((x) => ({ ...x, installed: there.has(x.name) }));
  deps = {
    use: () => (!has ? null : async (args) => {
      ran.push([...args]);
      if (args[0] === "catalog" && !listed) return { code: 2, stdout: "", stderr: "invalid choice" };
      if (args[0] === "catalog") return args[1] === "--json" ? answer(0, { groups: [{ id: "start", title: four("Start") }], tools: all() }) : args[1] === "--help" ? answer(0, {}) : answer(0, { tools: [{ ...tool(args[1]!), page: { tries: [{ say: four("Look it up") }], clip: { url: clip } } }] });
      if (args[0] === "doctor") return answer(0, { readiness: args.slice(3).map((name) => ({ name, installed: there.has(name), version: "1.1.0", ready: there.has(name) && !step, ...(step ? { step } : {}) })) });
      if (args.includes("--dry-run")) return answer(0, { items: [{ kind: "command", path: "/x/mail-use" }, { kind: "service", id: "s", path: "/x/s.plist" }], keep: [{ kind: "accounts", path: "/x/mailbox" }], manual: [{ kind: "browser-extension", id: "abc", url: "u" }] });
      const code = codes.shift() ?? 0;
      if (code === 0 && args[0] === "install") there.add(args[1]!);
      if (code === 0 && args[0] === "uninstall") there.delete(args[1]!);
      return answer(code, { ok: code === 0 });
    }),
    bring: async () => { ran.push(["bring"]); has = listed = true; return true; },
    get: async (f, repo) => (f === "use-page.json" ? { tries: [{ say: four("From " + repo) }] } : f === "showcase.json" ? { groups: [], tools: [tool("chrome-use"), tool("--evil"), tool("other-use", { source: "https://example.com/x" })] } : { plugins: [{ name: "chrome-use", version: "3.0.0" }] }),
    film: async (id) => "/films/" + id + ".gif",
    extension: async () => { ran.push(["extension"]); step = undefined; return true; },
    start: async (title, task) => { started.push(title + "|" + task); return "claude-1a2b3c4d"; },
    look: () => session, now: () => now, wait: async () => { now += 5_000; },
  };
  t = new Tools(deps, () => ({ "mail-use": ["mail"] }));
});
const view = () => t.view("en") as any;
const item = (id: string) => view().items.find((x: any) => x.id === id);
const settled = async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); await Bun.sleep(1); };
const act = async (verb: string, id = "", text = "") => { const got = await t.act(verb, id, text, "en"); await settled(); return got; };
const ask = async (verb: string, id: string, text = "") => { const got = await act(verb, id, text); if (typeof got !== "object") throw Error("no question: " + got); return got as Asks; };

test("nothing is asked of use before the page is opened", async () => {
  expect(view()).toMatchObject({ asked: false, items: [] });
  expect(ran).toEqual([]);
});

test("the list is in the user's language, says what works, and that a newer version is there", async () => {
  await act("tl-list");
  expect(view().groups).toEqual([{ id: "start", title: "Start" }]);
  expect(item("mail-use")).toMatchObject({ title: "Do mail-use", state: "ready", version: "1.1.0", latest: "1.2.0", behind: true, uses: ["mail"] });
  expect(item("chrome-use")).toMatchObject({ state: "none", sees: ["pages"], source: "https://github.com/leeguooooo/chrome-use" });
  expect(item("far-use").unsupported).toBe(true);
  expect((t.view("ja") as any).items[0].title).toBe("Do chrome-use日");
  expect(said({ a: [four("x")], b: 1 }, "es")).toEqual({ a: ["xes"], b: 1 });
});

test("installing asks first and says what comes and what it sees; then it is checked", async () => {
  await act("tl-list");
  const q = await ask("tl-install", "wechat-use");
  expect(q.detail).toContain("https://github.com/leeguooooo/wechat-use");
  expect(q.detail).toContain("a program");
  expect(q.detail).toContain("a code");
  expect(q.detail).toContain("personal research only");
  expect(ran.some((r) => r[0] === "install")).toBe(false);
  step = "activate";
  await q.do(); await settled();
  expect(ran).toContainEqual(["install", "wechat-use", "--agents", "--json"]);
  expect(item("wechat-use")).toMatchObject({ state: "step", step: "activate" });
  expect(view().job).toBeUndefined();
  expect(await act("tl-install", "far-use")).toBe("gone"); // not on this computer
  expect(await act("tl-install", "nonsense")).toBe("gone");
});

test("while something else installs it waits; a failure is told and can be put away", async () => {
  await act("tl-list");
  codes = [75, 75, 0];
  await (await ask("tl-install", "chrome-use")).do(); await settled();
  expect(ran.filter((r) => r[0] === "install").length).toBe(3);
  expect(item("chrome-use").state).toBe("ready");
  codes = [2];
  await (await ask("tl-remove", "chrome-use")).do(); await settled();
  expect(view().trouble).toEqual({ what: "remove", id: "chrome-use" });
  expect(item("chrome-use").state).toBe("ready");
  await act("tl-calm");
  expect(view().trouble).toBeUndefined();
});

test("removing shows first what goes, what stays and what of on-call stops", async () => {
  await act("tl-list");
  const q = await ask("tl-remove", "mail-use");
  expect(q.detail).toContain("these stop: mail");
  expect(q.detail).toContain("background service  /x/s.plist");
  expect(q.detail).toContain("accounts  /x/mailbox");
  expect(q.detail).toContain("extensions page");
  expect(there.has("mail-use")).toBe(true);
  await q.do(); await settled();
  expect(ran).toContainEqual(["uninstall", "mail-use", "--yes", "--json"]);
  expect(item("mail-use").state).toBe("none");
});

test("without use the published list shows, and the first install brings use along", async () => {
  has = false;
  await act("tl-list");
  expect(view().items.map((x: any) => [x.id, x.state, x.latest])).toEqual([["chrome-use", "none", "3.0.0"]]); // no other names, no other sources
  const q = await ask("tl-install", "chrome-use");
  expect(q.detail).toContain("use, the program that installs");
  await q.do(); await settled();
  expect(ran.findIndex((r) => r[0] === "bring")).toBeLessThan(ran.findIndex((r) => r[0] === "install"));
  expect(item("chrome-use").state).toBe("ready");
});

test("a use without a list is renewed before it installs", async () => {
  listed = false;
  await act("tl-list");
  await (await ask("tl-install", "chrome-use")).do(); await settled();
  expect(ran).toContainEqual(["bring"]);
});

test("the missing step: the store for Chrome, else a session that helps", async () => {
  there.add("chrome-use"); step = "extension";
  await act("tl-list");
  await act("tl-fix", "chrome-use");
  expect(ran).toContainEqual(["extension"]);
  expect(item("chrome-use").state).toBe("ready");
  step = "account";
  await act("tl-list"); now += 120_000; await act("tl-list");
  await act("tl-fix", "mail-use");
  expect(started[0]).toContain("Do mail-use|");
  expect(started[0]).toContain("never ask me to send you a password");
});

test("trying one out opens a session after a yes, and shows how it ended", async () => {
  await act("tl-list");
  expect(await act("tl-try", "mail-use", "0")).toBe("gone"); // its page was not read yet
  await act("tl-look", "mail-use");
  const q = await ask("tl-try", "mail-use", "0");
  expect([q.name, started.length]).toEqual(["Look it up", 0]);
  await q.do(); await settled();
  expect(view().tried).toMatchObject({ id: "mail-use", say: "Look it up", state: "works", session: "claude-1a2b3c4d" });
  session = { done: true, text: "Two mails" };
  expect(view().tried).toMatchObject({ state: "done", text: "Two mails" });
  await act("tl-end");
  expect(view().tried).toBeUndefined();
});

test("a clip comes only from the tool's own repository, once its page is opened", async () => {
  await act("tl-list"); await act("tl-look", "mail-use");
  expect(item("mail-use").page.film).toBe("/films/mail-use.gif");
  clip = "https://example.com/demo.gif";
  await act("tl-look", "wechat-use");
  expect(item("wechat-use").page.film).toBeUndefined();
});

test("without use, or with an old one, the page comes from the tool's own repository", async () => {
  for (const gone of [() => { has = false; }, () => { has = true; listed = false; }]) {
    gone();
    t = new Tools(deps, () => ({}));
    await act("tl-list"); await act("tl-look", "chrome-use");
    expect(item("chrome-use").page.tries[0].say).toBe("From chrome-use");
  }
});

const kept = (over: object, env: Record<string, string>) => {
  const calls: string[][] = [], state = { config: { enabled: false }, members: true, ...over };
  const run = async (args: readonly string[]) => {
    calls.push([...args]);
    if (args.includes("--members")) state.members = args[1] === "enable";
    return { code: 0, stderr: "", stdout: JSON.stringify(args[0] === "auto" ? state : { clis: [{ name: "mail-use" }, { name: "shikigami" }, { name: "lark-use" }, { name: "lark-cli-ext" }] }) };
  };
  return { calls, state, go: (at = 1e12) => keepTools(env, { use: () => run, now: () => at }) };
};
const place = () => { const HOME = tempDir("tools-home-"); mkdirSync(HOME, { recursive: true }); return { HOME, SHIKIGAMI_HOME: HOME + "/.shikigami", XDG_CACHE_HOME: HOME + "/.cache" }; };

test("the tools are upgraded once a day with Shikigami, which is not asked to upgrade itself", async () => {
  const env = place(), k = kept({}, env);
  chooseAuto(true, env);
  expect(await k.go()).toBe("done");
  expect(k.calls).toContainEqual(["upgrade", "mail-use", "--json"]);
  expect(await k.go(1e12 + 3_600_000)).toBe("rests");
  expect(await k.go(1e12 + 25 * 3_600_000)).toBe("done");
});
test("off holds for the tools too, and is only taken back when it was set here", async () => {
  const env = place(), k = kept({}, env);
  chooseAuto(false, env);
  expect(await k.go()).toBe("off");
  expect(k.state.members).toBe(false);
  chooseAuto(true, env);
  expect(await k.go()).toBe("done");
  expect(k.state.members).toBe(true);
  const own = place(), theirs = kept({ members: false }, own);
  chooseAuto(true, own);
  expect(await theirs.go()).toBe("off"); // turned off by hand
  expect(theirs.calls.length).toBe(1);
});
test("the user's own schedule is left alone", async () => {
  const env = place(), k = kept({ config: { enabled: true } }, env);
  chooseAuto(false, env);
  expect(await k.go()).toBe("theirs");
  expect(k.calls).toEqual([["auto", "status", "--json"]]);
  expect(await keepTools({ ...env, CI: "1" }, { use: () => null, now: () => 0 })).toBe("none");
});

// ---- the first look at the page ----

const first = { groups: [{ id: "start", title: four("Start") }], tools: [{ ...tool("chrome-use"), installed: undefined }, { ...tool("mail-use"), installed: undefined }] };
/** A use that does not answer before it is let go. */
const slow = () => { let go = () => {}; const gate = new Promise<void>((r) => { go = r; }), use = deps.use; deps.use = (ms) => { const run = use(ms); return run && (async (args) => { await gate; return run(args); }); }; return () => { go(); }; };

test("however slow the look is, a page that was never read shows the list that came along at once", async () => {
  const go = slow();
  t = new Tools({ ...deps, shipped: () => first });
  await act("tl-list");
  expect(view().items.map((x: any) => [x.id, x.title, x.state])).toEqual([["chrome-use", "Do chrome-use", "looking"], ["mail-use", "Do mail-use", "looking"]]);
  expect(view().trouble).toBeUndefined();
  go(); await settled();
  expect([item("chrome-use").state, item("mail-use").state, view().items.length]).toEqual(["none", "ready", 4]);
});

test("the last look is kept, shows at once the next time, and is replaced by the new one", async () => {
  let saved: any = null;
  const kept = { ...deps, shipped: () => first, kept: () => saved, keep: (v: any) => { saved = JSON.parse(JSON.stringify(v)); } };
  t = new Tools(kept);
  await t.warm(); await settled();
  expect(saved.tools).toHaveLength(4);
  there.delete("mail-use"); there.add("chrome-use"); // done elsewhere meanwhile
  const go = slow();
  t = new Tools({ ...kept, use: deps.use });
  expect([item("chrome-use").state, item("mail-use").state]).toEqual(["none", "ready"]);
  await act("tl-list");
  expect(item("mail-use").state).toBe("ready");
  go(); await settled();
  expect([item("chrome-use").state, item("mail-use").state]).toEqual(["ready", "none"]);
});

test("what was kept is not believed when something is installed or removed", async () => {
  const saved = { groups: first.groups, tools: [tool("chrome-use"), tool("mail-use", { installed: true })], ready: [{ name: "mail-use", installed: true, ready: true }] };
  there = new Set(["chrome-use"]);
  t = new Tools({ ...deps, kept: () => saved });
  expect([await act("tl-install", "chrome-use"), await act("tl-remove", "mail-use")]).toEqual(["gone", "gone"]);
  expect([item("chrome-use").state, item("mail-use").state]).toEqual(["ready", "none"]);
  expect(ran.some((r) => r[0] === "install" || r[0] === "uninstall")).toBe(false);
});

test("without a new list, what is installed is still told", async () => {
  listed = false; deps.get = async () => null;
  t = new Tools({ ...deps, shipped: () => first });
  await act("tl-list");
  expect([item("chrome-use").state, item("mail-use").state, view().trouble]).toEqual(["none", "ready", undefined]);
});

test("the list that comes along is whole: four languages, and only names and sources of the family", () => {
  const env = { HOME: tempDir("tools-list-"), PATH: "/nowhere" }, real = toolDeps(env), v = new Tools({ ...real, use: () => null }).view("es") as any;
  expect(v.items.length).toBe((real.shipped!().tools as unknown[]).length);
  for (const x of v.items) expect([x.id, typeof x.title, typeof x.line, x.state]).toEqual([x.id, "string", "string", "looking"]);
  for (const x of real.shipped!().tools as any[]) for (const text of [x.title, x.line]) expect(Object.keys(text).sort()).toEqual(["en", "es", "ja", "zh"]);
  real.keep!({ groups: [], tools: [tool("mail-use")], ready: [] });
  expect((real.kept!() as any).tools[0].name).toBe("mail-use");
});

test.skipIf(process.platform === "win32")("a new session is opened with the AI that the user picked, else as before", async () => {
  const home = tempDir("tools-ai-"), env = { HOME: home, SHIKIGAMI_HOME: home, PATH: home + ":/usr/bin:/bin" }, was = process.env.SHIKIGAMI_HOME;
  writeFileSync(join(home, "ocs"), '#!/bin/sh\necho "$@" > "' + home + '/said"\necho \'{"address":"x-1"}\'\n', { mode: 0o755 });
  const host = async () => { expect(await toolDeps(env, () => home).start("T", "task")).toBe("x-1"); return /--host (\w+)/.exec(readFileSync(join(home, "said"), "utf8"))?.[1]; };
  process.env.SHIKIGAMI_HOME = home;
  try {
    const before = workCommand("p");
    for (const [id, by] of [["codex", "first"], ["ollama", "user"]] as const) {
      choose(env, { id }, by);
      expect([id, await host(), workCommand("p")]).toEqual([id, undefined, before]);
    }
    for (const id of ["codex", "claude"] as const) {
      choose(env, { id });
      expect([await host(), workCommand("p")]).toEqual([id, [id, "p"]]);
    }
  } finally { if (was === undefined) delete process.env.SHIKIGAMI_HOME; else process.env.SHIKIGAMI_HOME = was; }
});
