// Which AI is used is found on the computer, and each is held to answering. All programs here are made up.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { aiFor, choiceOf, choose, findAis, firstOf, programOf, type Ai, type FoundAi } from "../src/ai.ts";
import { opencodeOwn, OTHERS, plainReply } from "../src/confined-others.ts";
import { asking, checkedAgy, confinedRuns, signInScript, smallOf, whyNot } from "../src/confined.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

let root: string, env: NodeJS.ProcessEnv, n = 0;
const id = () => "run-1000-" + ++n;
const program = (name: string, help: string, out: string) => {
  writeFileSync(join(root, "bin", name), `#!/bin/sh
case "$*" in "conversations clean "*) echo "$*" >>"${root}/clean"; exit;; *--help) cat <<'X'
${help}
X
exit;; --version) echo 1.2.3; exit;; "auth status") cat "${root}/auth-${name}"; exit;; esac
cat >"${root}/${name}.in"; printf '%s\\n' "$@" >"${root}/${name}.args"; env >"${root}/${name}.env"
cat <<'X'
${out}
X
`);
  chmodSync(join(root, "bin", name), 0o755);
};
const saw = (name: string, what: string) => readFileSync(join(root, name + "." + what), "utf8");
const CLAUDE = "  --safe-mode  x\n  --tools <tools...>\n  --strict-mcp-config\n  --disable-slash-commands\n  --no-session-persistence\n  --no-chrome\n  --output-format <f>";
const init = (tools: string[] = [], servers: object[] = []) => JSON.stringify({ type: "system", subtype: "init", tools, mcp_servers: servers });
const result = (text: string, bad = false) => JSON.stringify({ type: "result", subtype: "success", is_error: bad, result: text });
beforeEach(() => {
  root = tempDir("ai-");
  for (const d of ["bin", "home"]) mkdirSync(join(root, d));
  env = { PATH: join(root, "bin") + ":/usr/bin:/bin", HOME: join(root, "home"), SHIKIGAMI_HOME: join(root, "shiki"), CLAUDECODE: "1", CLAUDE_CODE_ENTRYPOINT: "cli", OCS_HOME: "x" };
});
afterEach(() => { env = {}; });
const over = async (run: ReturnType<typeof confinedRuns>, r: string) => { for (let i = 0; i < 200; i++) { const x = run("result", r); if (x.state !== "running") return x; await Bun.sleep(25); } throw Error("still running"); };
const only = (ai: Ai) => confinedRuns(() => env, () => ai);

test("whatever is there and signed in is taken, the user's choice goes first, and the first use settles it", () => {
  const found: FoundAi[] = [{ id: "codex", name: "Codex", ready: false }, { id: "claude", name: "Claude Code", ready: true }, { id: "ollama", name: "Ollama", ready: true, models: ["a", "b"] }];
  expect(firstOf(found)).toEqual({ id: "claude" });
  expect(firstOf(found.slice(2))).toEqual({ id: "ollama", model: "a" });
  expect(firstOf(found.slice(0, 1))).toBeUndefined();
  expect(aiFor(env, () => [])).toBeUndefined();
  expect(choiceOf(env)).toBeUndefined();
  expect(aiFor(env, () => found)).toEqual({ id: "claude" });
  // Signed in to Codex later: nobody's texts go elsewhere because of that.
  expect(aiFor(env, () => [{ ...found[0]!, ready: true }, ...found.slice(1)])).toEqual({ id: "claude", by: "first" } as Ai);
  choose(env, { id: "ollama", model: "b" });
  expect(aiFor(env, () => found)).toEqual({ id: "ollama", model: "b", by: "user" } as Ai);
  writeFileSync(join(root, "shiki", "oncall", "ai.json"), '{"id":"somebody","by":"user"}');
  expect(choiceOf(env)).toBeUndefined();
});

test("a program counts once it is signed in", () => {
  const of = (x: string) => findAis(env).find((f) => f.id === x);
  program("codex", "", ""); program("claude", CLAUDE, ""); program("pi", "", ""); program("opencode", "", "");
  writeFileSync(join(root, "auth-claude"), '{"loggedIn":false}');
  // Another one of this Mac may be found in the usual places; those here come first.
  expect(programOf("codex", env)).toBe(join(root, "bin", "codex"));
  for (const x of ["codex", "claude", "pi", "opencode"]) expect(of(x)).toMatchObject({ ready: false });
  writeFileSync(join(root, "auth-claude"), '{"loggedIn":true}');
  for (const [d, f] of [[".codex", "auth.json"], [".pi/agent", "models.json"], [".local/share/opencode", "auth.json"]] as const) { mkdirSync(join(root, "home", d), { recursive: true }); writeFileSync(join(root, "home", d, f), '{"made":"up"}'); }
  for (const x of ["codex", "claude", "pi", "opencode"]) expect(of(x)).toMatchObject({ ready: true });
});

test("Claude Code gets the text by stdin and no tool, and says so itself", async () => {
  program("claude", CLAUDE, init() + "\n" + result('```json\n{"reply":"ok"}\n```'));
  const run = only({ id: "claude" }), r = id();
  run("spawn", "/", "--host", "codex", "--run-id", r, "--schema", '{"type":"object"}', "--", "a text of somebody else");
  expect(await over(run, r)).toMatchObject({ id: r, host: "claude", state: "ended", code: 0, residual: false, reply: '{"reply":"ok"}' });
  const args = saw("claude", "args");
  for (const x of ["--safe-mode", "--strict-mcp-config", "--tools\n\n"]) expect(args).toContain(x);
  expect(args).not.toContain("somebody else");
  expect(args).not.toMatch(/bypass|dangerously|--add-dir|--allowed/);
  expect(saw("claude", "in")).toStartWith("a text of somebody else");
  expect(saw("claude", "in")).toContain('{"type":"object"}');
  expect(saw("claude", "env")).not.toMatch(/^(?:CLAUDECODE|CLAUDE_CODE_ENTRYPOINT|OCS_HOME)=/m);
  expect(existsSync(join(root, "shiki/oncall/runs", r, "prompt"))).toBeFalse();
});

test("with a tool or a server in reach the answer is not used, and one that cannot be confined is not started", async () => {
  const read = OTHERS.claude.read;
  expect(read(init(["Bash"]) + "\n" + result("hi"))).toMatchObject({ acted: true });
  expect(read(init([], [{ name: "x" }]) + "\n" + result("hi"))).toMatchObject({ acted: true });
  expect(read(result("hi"))).toMatchObject({ done: false }); // it did not say what it had
  expect(OTHERS.pi.read('{"type":"tool_execution_start"}')).toMatchObject({ acted: true });
  expect(OTHERS.opencode.read('{"type":"tool_use","part":{"type":"tool"}}')).toMatchObject({ acted: true });
  expect(OTHERS.magpie.read('{"choices":[{"finish_reason":"stop","message":{"content":"x","tool_calls":[{}]}}]}')).toMatchObject({ acted: true });
  program("claude", CLAUDE.replace("--safe-mode", "--old-mode"), "");
  expect(() => only({ id: "claude" })("spawn", "/", "--run-id", id(), "--", "x")).toThrow(expect.objectContaining({ trouble: "old" }));
  expect(existsSync(join(root, "claude.in"))).toBeFalse();
  // Claude Code is here and not signed in: that is said, not that there is nothing.
  expect(() => confinedRuns(() => env, () => undefined)("spawn", "/", "--run-id", id(), "--", "x")).toThrow(expect.objectContaining({ trouble: "signin" }));
});

test("a conversation goes on with the same AI, which is told it again", async () => {
  program("claude", CLAUDE, init() + "\n" + result("first answer"));
  let ai: Ai = { id: "claude" };
  const run = confinedRuns(() => env, () => ai), a = id(), b = id();
  run("spawn", "/", "--run-id", a, "--keep", "--", "one");
  expect(await over(run, a)).toMatchObject({ session: a });
  ai = { id: "codex" };
  run("resume", a, "--run-id", b, "--", "two");
  expect(await over(run, b)).toMatchObject({ host: "claude", state: "ended" });
  expect(saw("claude", "in")).toMatch(/^one[\s\S]*first answer[\s\S]*two$/);
});

test("OpenCode gets the model of the user's settings and none of the rest", () => {
  const own = opencodeOwn(['{"model":"a/b", /* mine */ "mcp":{"x":{}},"plugin":["y"],"permission":{"*":"allow"},"agent":{"build":{}},"instructions":["z"]}', '{"provider":{"a":{"options":{"baseURL":"http://x"}}}}', "broken"]);
  expect(own).toEqual({ model: "a/b", provider: { a: { options: { baseURL: "http://x" } } }, permission: { "*": "deny" }, share: "disabled", autoupdate: false });
  program("opencode", "--standalone --format --archived", "");
  const got = OTHERS.opencode.ready(join(root, "bin", "opencode"), { ...env, OPENCODE_CONFIG_CONTENT: "{}" }, { id: "opencode" })!;
  expect(got.args).not.toContain("--auto");
  expect(got.env).not.toHaveProperty("OPENCODE_CONFIG_CONTENT");
  expect(readdirSync(join(got.env.XDG_CONFIG_HOME!, "opencode"))).toEqual(["opencode.json"]);
  program("opencode", "--format", "");
  expect(OTHERS.opencode.ready(join(root, "bin", "opencode"), env, { id: "opencode" })).toBeNull();
});

test("a server on this Mac is asked without tools", async () => {
  const got: any[] = [];
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (r) => { got.push(await r.json()); return Response.json({ message: { role: "assistant", content: "<think>hm</think>\n{\"reply\":\"ok\"}" }, done: true }); } });
  try {
    const o = OTHERS.ollama, ready = o.ready("curl", env, { id: "ollama", model: "m" })!;
    const p = Bun.spawn(["curl", ...ready.args.slice(0, -1), "http://127.0.0.1:" + s.port + "/api/chat"], { stdin: new Blob([o.body!("text", { id: "ollama", model: "m" })]), stdout: "pipe" });
    expect(o.read(await new Response(p.stdout).text())).toEqual({ reply: '{"reply":"ok"}', done: true, acted: false, errors: "" });
    expect(got).toEqual([{ model: "m", stream: false, messages: [{ role: "user", content: "text" }], options: { num_ctx: 32_768 } }]);
  } finally { s.stop(true); }
});

test("why there is no answer, for the others too", () => {
  const why = (o: keyof typeof OTHERS, out: string, err = "") => whyNot(OTHERS[o].read(out), err);
  expect(why("claude", init() + "\n" + result("You've hit your session limit · resets 3pm", true))).toBe("quota");
  expect(why("claude", init() + "\n" + result("Not logged in · Please run /login", true))).toBe("signin");
  expect(why("claude", init() + "\n" + result("There's an issue with the selected model (x). It may not exist or you may not have access to it.", true))).toBe("model");
  expect(why("opencode", '{"type":"error","error":{"type":"provider.auth","message":"Request failed: 401"}}')).toBe("signin");
  expect(why("opencode", '{"type":"error","error":{"type":"provider.free-limit","message":"Free usage limit reached","status":429}}')).toBe("quota");
  expect(why("ollama", '{"error":"model \'x\' not found"}')).toBe("model");
  expect(plainReply("a ```json\n{}\n``` b")).toBe("a ```json\n{}\n``` b");
});

test("sorting and finding goes to the small model, unless the user wants their own or has another service", async () => {
  program("claude", CLAUDE, init() + "\n" + result('{"ok":1}'));
  choose(env, { id: "claude" });
  const ask = (light = true) => asking(confinedRuns(() => env), 5_000, light)("x", {}, new AbortController().signal), args = () => saw("claude", "args").split("\n");
  expect(await ask()).toEqual({ ok: true, text: '{"ok":1}', light: true });
  expect(args().slice(0, 3)).toEqual(["-p", "--model", "haiku"]);
  expect(await ask(false)).toEqual({ ok: true, text: '{"ok":1}' });
  expect(args()).not.toContain("--model");
  choose(env, { id: "claude" }, "user", true);
  expect(await ask()).toEqual({ ok: true, text: '{"ok":1}' });
  // Choosing another AI does not take that back.
  choose(env, { id: "codex" });
  expect(choiceOf(env)).toEqual({ id: "codex", by: "user", full: true });
  const claude = join(root, "home", ".claude"), codex = join(root, "home", ".codex");
  for (const d of [claude, codex]) mkdirSync(d, { recursive: true });
  expect([smallOf("claude", env)?.name, smallOf("codex", env)?.name, smallOf("pi", env)]).toEqual(["Haiku", "GPT-6.1 Terra", undefined]);
  for (const x of ['{"model":"haiku"}', '{"env":{"ANTHROPIC_BASE_URL":"http://x"}}', "broken"]) { writeFileSync(join(claude, "settings.json"), x); expect([x, smallOf("claude", env)]).toEqual([x, undefined]); }
  for (const x of ['model = "gpt-6-luna"', 'model_provider = "mine"\n[model_providers.mine]\nbase_url = "http://x"', "= broken"]) { writeFileSync(join(codex, "config.toml"), x); expect([x, smallOf("codex", env)]).toEqual([x, undefined]); }
  writeFileSync(join(codex, "config.toml"), 'model = "gpt-6.3-astra"');
  expect(smallOf("codex", env)?.model).toBe("gpt-6.1-terra");
});

test("an account that may not use the small model gets its own, and is not refused every time", async () => {
  const asked: string[][] = [];
  const run = (...a: string[]) => { if (a[0] === "spawn") asked.push(a); return a[0] !== "result" ? {} : asked.at(-1)!.includes("--light") ? { state: "failed", trouble: "model", light: true } : { state: "ended", reply: "ok" }; };
  const ask = asking(run, 5_000, true), none = new AbortController().signal;
  expect(await ask("x", {}, none)).toEqual({ ok: true, text: "ok" });
  expect(await ask("y", {}, none)).toEqual({ ok: true, text: "ok" });
  expect(asked.map((a) => a.includes("--light"))).toEqual([true, false, false]);
  // Used up is used up for both.
  expect(await asking((...a: string[]) => (a[0] === "result" ? { state: "failed", trouble: "quota", light: true } : {}), 5_000, true)("x", {}, none)).toEqual({ ok: false, why: "quota" });
});

const agyHelp = "--agent --settings --no-server --disable-slash-commands --input-format --output-format --sandbox --conversation --model";
const agyInit = '{"event":"init","conversation_id":"11111111-aaaa-4444-8888-222222222222","init":{"agent":"shikigami-reply","permission_mode":"strict","tools":["read_file"]}}';
const agyStep = '{"event":"step_update","step_update":{"step_type":"agent_response","state":"DONE"}}';
const agyResult = '{"event":"result","result":{"conversation_id":"11111111-aaaa-4444-8888-222222222222","status":"SUCCESS","response":"ok","usage":{"input_tokens":12,"cache_read_tokens":2,"output_tokens":3}}}';

test("Antigravity follows the usual selection order and requires a strict text turn", () => {
  const found = { id: "agy", name: "Antigravity CLI", ready: true } as const;
  expect(firstOf([found])).toEqual({ id: "agy" });
  expect(firstOf([{ id: "codex", name: "Codex", ready: true }, found])).toEqual({ id: "codex" });
  choose(env, { id: "agy" });
  expect(aiFor(env)).toMatchObject({ id: "agy", by: "user" });
  const read = (...events: string[]) => OTHERS.agy.read(events.join("\n"));
  expect(read(agyInit, agyStep, agyResult.replace('"status"', '"structured_output":null,"status"')).reply).toBe("ok");
  expect(read(agyInit, agyStep, agyResult)).toMatchObject({ done: true, acted: false, reply: "ok", used: { in: 10, read: 2, out: 3 } });
  for (const bad of [agyInit.replace("strict", "auto"), agyInit, agyStep.replace("agent_response", "run_command"), '{"event":"permission_request"}', "broken"]) {
    expect(read(agyInit, bad, agyStep, agyResult)).toMatchObject({ acted: true, done: false, reply: "" });
  }
  expect(read(agyStep, agyResult).done).toBeFalse();
  expect(read(agyInit, agyStep, agyResult.replace("SUCCESS", "ERROR")).done).toBeFalse();
  expect(read(agyInit, agyStep, agyResult, agyResult)).toMatchObject({ acted: true, done: false, reply: "" });
  expect(read(agyInit, agyStep, agyResult.replace('"ok"', '"   "')).done).toBeFalse();
});

test.skipIf(process.platform !== "darwin")("agy uses a separate home and a single JSON input even for multi-line messages", async () => {
  const help = agyHelp;
  program("agy", help, [agyInit, agyStep, agyResult].join("\n"));
  const run = only({ id: "agy" }), r = id(), prompt = 'hi\n{"event":"user"}';
  run("spawn", "/", "--run-id", r, "--", prompt);
  expect(await over(run, r)).toMatchObject({ state: "ended", reply: "ok" });
  expect(JSON.parse(saw("agy", "in"))).toEqual({ event: "user", message: { content: prompt } });
  expect(saw("agy", "args")).toContain("--agent\nshikigami-reply\n");
  expect(saw("agy", "args")).toContain('"toolPermission":"strict"');
  expect(saw("agy", "args")).not.toContain("hi\n{");
  const home = join(root, "shiki/oncall/agy");
  expect(saw("agy", "env")).toContain("HOME=" + home);
  expect(readFileSync(join(home, ".gemini/config/agents/shikigami-reply.md"), "utf8")).toContain("excludeDefaultComponents: true\ntools: []");
  program("agy", "--agent", "");
  expect(OTHERS.agy.ready(join(root, "bin/agy"), env, { id: "agy" })).toBeNull();
});

test.skipIf(process.platform !== "darwin")("agy signs in and checks status in the same dedicated home", () => {
  const bin = join(root, "bin/agy");
  writeFileSync(bin, `#!/bin/sh
[ "$HOME" = "${root}/shiki/oncall/agy" ] && [ "$PWD" -ef "$HOME" ] || exit 1
case "$*" in
  login) touch signed-in ;;
  "login --status") test -f signed-in ;;
  *) exit 1 ;;
esac
`, { mode: 0o700 });
  const found = () => findAis(env).find((x) => x.id === "agy");
  expect(found()).toMatchObject({ ready: false, why: "signin" });
  const script = signInScript("agy", false, env)!;
  expect(Bun.spawnSync(["/bin/sh", "-c", script], { env }).exitCode).toBe(0);
  expect(found()).toMatchObject({ ready: true });
});

test.skipIf(process.platform !== "darwin")("agy waits for the final process status even after a complete-looking result", async () => {
  program("agy", agyHelp, [agyInit, agyStep, agyResult].join("\n"));
  const file = join(root, "bin/agy");
  const release = join(root, "finish");
  writeFileSync(file, readFileSync(file, "utf8") + `until test -f "${release}"; do sleep 0.05; done\nexit 1\n`);
  const run = only({ id: "agy" }), r = id();
  run("spawn", "/", "--run-id", r, "--", "test");
  const out = join(root, "shiki/oncall/runs", r, "out");
  for (let i = 0; i < 100 && !readFileSync(out, "utf8").includes(agyResult); i++) await Bun.sleep(10);
  const early = run("result", r);
  writeFileSync(release, "");
  expect(readFileSync(out, "utf8")).toContain(agyResult);
  expect(await over(run, r)).toMatchObject({ state: "failed", reply: "" });
  expect(early.state).toBe("running");
  expect(early.reply).toBeUndefined();
});

test("agy accepts one JSON value and rejects ambiguous retries", () => {
  const good = '{"ok":true}';
  for (const value of [good, "false", "null", "[]", '{"extra":1}']) expect(checkedAgy(value)).toBe(value);
  expect(checkedAgy(good + "\n\n" + good)).toBe(good);
  for (const bad of ["", "broken", "broken\nbroken", good + '\n{"ok":false}', good + " extra"]) expect(checkedAgy(bad)).toBe("");
  for (const init of [agyInit.replace("shikigami-reply","somebody"), agyInit.replace("11111111","00000000")]) {
    expect(OTHERS.agy.read([init,agyStep,agyResult].join("\n")).done).toBeFalse();
  }
});

async function cleanLog(expected: string) {
  const file = join(root, "clean");
  for (let i = 0; i < 200; i++) {
    if (existsSync(file) && readFileSync(file, "utf8").includes(expected)) return readFileSync(file, "utf8");
    await Bun.sleep(10);
  }
  throw Error("missing cleanup: " + expected);
}

test.skipIf(process.platform !== "darwin")("agy resumes by ID without replay, with the model that the user picked, and cleans only its own profile", async () => {
  const model = "gemini-4-neon-medium", session = JSON.parse(agyInit).conversation_id;
  choose(env, { id: "agy", model });
  expect(choiceOf(env)?.model).toBe(model);
  program("agy", agyHelp, [agyInit, agyStep, agyResult].join("\n"));
  const run = confinedRuns(() => env), a = id(), b = id();
  run("spawn", "/", "--keep", "--run-id", a, "--", "first prompt");
  expect(await over(run, a)).toMatchObject({ state: "ended", session });
  expect(saw("agy","args")).toContain("--sandbox");
  expect(saw("agy","args")).toContain("--model\n" + model);
  choose(env, { id: "codex" });
  run("resume", a, "--run-id", b, "--", "second prompt");
  expect(await over(run, b)).toMatchObject({ state: "ended", session });
  expect(saw("agy","args")).toContain("--conversation\n" + session);
  expect(saw("agy","in")).not.toContain("first prompt");
  expect(saw("agy","args")).toContain("--model\n" + model);
  expect(await cleanLog("--older-than 2d")).not.toContain(session);
  run("drop", a);
  expect(await cleanLog("--older-than 2d")).not.toContain(session);
  run("drop", b);
  expect(await cleanLog(session)).toContain("--yes " + session);
});

test.skipIf(process.platform !== "darwin")("agy uses the shared schema prompt and reports the light model", async () => {
  program("agy", agyHelp, [agyInit, agyStep, agyResult.replace('"response":"ok"', '"response":"false"')].join("\n"));
  choose(env, { id: "agy" });
  const run = confinedRuns(() => env), a = id();
  run("spawn", "/", "--light", "--schema", '{"type":"boolean"}', "--run-id", a, "--", "ask");
  expect(await over(run,a)).toMatchObject({ state:"ended", reply:"false", light:true });
  expect(saw("agy","args")).not.toContain("--json-schema");
  expect(JSON.parse(saw("agy", "in")).message.content.split('{"type":"boolean"}')).toHaveLength(2);
  expect(saw("agy","args")).toContain("--model\ngemini-helium-low");
  expect(await cleanLog(JSON.parse(agyInit).conversation_id)).toContain("--yes " + JSON.parse(agyInit).conversation_id);
});

test.skipIf(process.platform !== "darwin")("agy retries an invalid model selection with the default model", async () => {
  program("agy", agyHelp, [agyInit, agyStep, agyResult.replace('"response":"ok"', '"response":"true"')].join("\n"));
  const bin = join(root, "bin", "agy");
  writeFileSync(bin, readFileSync(bin, "utf8").replace("cat >", `case "$*" in *"--model gemini-helium-low"*)
  echo '{"event":"result","result":{"status":"ERROR","error":"invalid model selection (--model gemini-helium-low): model gemini-helium-low is not recognized as a known model"}}'
  echo light >>"${root}/tries"; exit 1;; esac
echo default >>"${root}/tries"
cat >`));
  const ask = asking(only({ id: "agy" }), 5000, true);
  expect(await ask("test", { type: "boolean" }, new AbortController().signal)).toEqual({ ok: true, text: "true" });
  expect(readFileSync(join(root, "tries"), "utf8")).toBe("light\ndefault\n");
});

test.skipIf(process.platform !== "darwin")("agy cleans a dead one-off run without an exit code exactly once", async () => {
  program("agy", agyHelp, "");
  const run = only({ id: "agy" }), a = id(), dir = join(root, "shiki/oncall/runs", a);
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(root, "shiki/oncall/agy"));
  writeFileSync(join(dir, "ai"), '{"id":"agy"}');
  writeFileSync(join(dir, "out"), agyInit);
  writeFileSync(join(dir, "pid"), String(process.pid));
  expect(run("status", a).state).toBe("running");
  expect(existsSync(join(root, "clean"))).toBeFalse();
  writeFileSync(join(dir, "pid"), "99999999");
  expect(run("result", a).state).toBe("failed");
  run("drop", a);
  expect(existsSync(dir)).toBeFalse();
  expect(await cleanLog("--yes")).toBe("conversations clean --yes " + JSON.parse(agyInit).conversation_id + "\n");
});

test.skipIf(process.platform !== "darwin")("agy cleanup cannot block or repeat on status, result and drop", async () => {
  const run = only({ id: "agy" }), a = id(), dir = join(root, "shiki/oncall/runs", a);
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(root, "shiki/oncall/agy"));
  writeFileSync(join(dir, "ai"), '{"id":"agy"}');
  writeFileSync(join(dir, "pid"), "99999999");
  writeFileSync(join(dir, "code"), "0");
  writeFileSync(join(dir, "out"), [agyInit, agyStep, agyResult].join("\n"));
  writeFileSync(join(root, "bin/agy"), `#!/bin/sh
trap '' TERM
sleep 15 &
echo "$!" >>"${root}/clean"
wait
`, { mode: 0o700 });
  const at = Date.now();
  expect(run("status", a).state).toBe("ended");
  const pid = Number(await cleanLog("\n"));
  expect(run("result", a).reply).toBe("ok");
  run("drop", a);
  expect(Date.now() - at).toBeLessThan(3000);
  for (let i = 0; i < 140; i++) {
    try { process.kill(pid, 0); } catch { break; }
    await Bun.sleep(50);
  }
  expect(() => process.kill(pid, 0)).toThrow();
  expect(readFileSync(join(root, "clean"), "utf8").trim()).toBe(String(pid));
}, 12000);

test.skipIf(process.platform !== "darwin")("dropping a cancelled agy run or a resume that failed before init cleans its last reference", async () => {
  program("agy", agyHelp, "");
  const run = only({ id: "agy" }), session = JSON.parse(agyInit).conversation_id;
  mkdirSync(join(root, "shiki/oncall/agy"), { recursive: true });
  const kept = (files: Record<string, string>) => {
    const a = id(), dir = join(root, "shiki/oncall/runs", a);
    mkdirSync(dir, { recursive: true });
    for (const [key, value] of Object.entries({ pid: "99999999", ai: '{"id":"agy"}', keep: "", ...files })) writeFileSync(join(dir, key), value);
    return a;
  };
  const first = kept({ out: agyInit, cancelled: "" });
  expect(run("status", first).state).toBe("cancelled");
  run("drop", first);
  expect(await cleanLog(session)).toContain("--yes " + session);

  const other = session.replace("11111111", "22222222");
  const parent = kept({ out: [agyInit, agyStep, agyResult].join("\n").replaceAll(session, other), code: "0" });
  const child = kept({ resume: other, code: "1", out: "" });
  run("drop", parent);
  expect(run("result", child).state).toBe("failed");
  run("drop", child);
  expect((await cleanLog(other)).split(other)).toHaveLength(2);
});
