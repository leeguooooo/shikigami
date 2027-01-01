// Which models there are to choose, and what becomes of one that the account may not use. All answers here are made up.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { agyOffers, askModels, claudeOffers, codexOffers, kindOfModel, modelId, opencodeOffers, piOffers } from "../src/ai-models.ts";
import { choiceOf, choose, newlyRefused, permit, refuse, refused, setSorter, sorterOf } from "../src/ai.ts";
import { asking, confinedRuns } from "../src/confined.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const KEPT = ["PATH", "HOME", "SHIKIGAMI_HOME", "CODEX_HOME", "CLAUDE_CONFIG_DIR", "ANTHROPIC_MODEL", "ANTHROPIC_BASE_URL"], before = Object.fromEntries(KEPT.map((k) => [k, process.env[k]]));
let root: string;
beforeEach(() => {
  root = tempDir("ai-models-");
  for (const d of ["bin", "log", "home/.codex", "home/.claude"]) mkdirSync(join(root, d), { recursive: true });
  for (const k of KEPT) delete process.env[k];
  Object.assign(process.env, { PATH: join(root, "bin") + delimiter + "/usr/bin:/bin", HOME: join(root, "home"), SHIKIGAMI_HOME: join(root, "shiki") });
});
afterEach(() => { for (const k of KEPT) if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k]; });

test("each program's own list, without what it hides or calls old", () => {
  const codex = JSON.stringify({ models: [
    { slug: "gpt-6-luna", display_name: "GPT-6-Luna", description: "Fast and affordable model for easier tasks.", visibility: "list", priority: 9 },
    { slug: "gpt-6.3-astra", display_name: "GPT-6.3-Astra", description: "Our most capable model.", visibility: "list", priority: 1 },
    { slug: "gpt-6.1-sol", display_name: "GPT-6.1-Sol", description: "Previous generation model for coding.", visibility: "list", priority: 6 },
    { slug: "review", display_name: "Review", visibility: "hide", priority: 2 }] });
  expect(codexOffers(codex)).toEqual([{ id: "gpt-6.3-astra", name: "GPT-6.3-Astra", kind: "top" }, { id: "gpt-6-luna", name: "GPT-6-Luna", kind: "quick" }]);
  expect(codexOffers("no such command")).toEqual([]);
  const claude = claudeOffers('{"type":"system"}\n' + JSON.stringify({ type: "control_response", response: { response: { models: [{ value: "default", resolvedModel: "claude-opus-5-6", displayName: "Default" }, { value: "opus", resolvedModel: "claude-opus-5-6", displayName: "Opus 5.6" }, { value: "haiku", resolvedModel: "claude-haiku-5-5", displayName: "Haiku 5.5" }, { value: "claude-opus-5", displayName: "Opus 5", overflow: true }] } } }));
  expect(claude.list).toEqual([{ id: "opus", name: "Opus 5.6", kind: "strong" }, { id: "haiku", name: "Haiku 5.5", kind: "quick" }]);
  expect([claude.usual, claude.named("claude-opus-5"), claude.named("mine")]).toEqual(["Opus 5.6", "Opus 5", "mine"]);
  expect(agyOffers("Fetching available models...\n  gemini-helium-low  Gemini Helium (Low)\n* Gemini 3.8 Flash (High)\nclaude-opus-4-6\n").map((x) => [x.id, x.name])).toEqual([["gemini-helium-low", "Gemini Helium (Low)"], ["gemini-3.8-flash-high", "Gemini 3.8 Flash (High)"], ["claude-opus-4-6", "claude-opus-4-6"]]);
  expect(piOffers("provider  model  context  max-out\nhere  claude/claude-haiku-5-5  1M  128K\nhere  text-embedding-3  8K  1K\n")).toEqual([{ id: "here/claude/claude-haiku-5-5", name: "here/claude/claude-haiku-5-5", kind: "quick" }]);
  expect(opencodeOffers("google/gemini-2.5-pro\ngoogle/gemini-tts\nsome words\n").map((x) => x.id)).toEqual(["google/gemini-2.5-pro"]);
});

test("how strong one is goes by the names of its maker, and nothing else gets into the arguments", () => {
  expect(["Fable 5.2", "Opus 5.6", "Sonnet 5.6", "Haiku 5.5", "Gemini 2.5 Flash Lite", "Gemini 2.5 Pro", "GPT-6.2-Sol", "GPT-6.1 Terra", "qwen3"].map(kindOfModel)).toEqual(["top", "strong", "even", "quick", "quick", "strong", "even", "quick", undefined]);
  expect(["opus", "magpie/claude/opus[1m]", "--tools", "a b", "", "x\ny"].map(modelId)).toEqual([true, true, false, false, false, false]);
});

const program = (name: string, script: string) => { writeFileSync(join(root, "bin", name), "#!/bin/sh\n" + script); chmodSync(join(root, "bin", name), 0o755); };
/** Every start of Claude, by its arguments. */
const started = () => readdirSync(join(root, "log")).sort().map((f) => readFileSync(join(root, "log", f), "utf8").trimEnd().split("\n"));
/** A Claude that may not use Fable. */
const claude = () => program("claude", `case "$*" in --help) echo "--safe-mode --strict-mcp-config --disable-slash-commands --no-session-persistence --no-chrome --tools --output-format --input-format --model"; exit;; esac
cat >/dev/null; printf '%s\\n' "$@" >"${root}/log/$(date +%s)-$$"
echo '{"type":"system","subtype":"init","tools":[],"mcp_servers":[]}'
case "$*" in *"--model fable"*) echo '{"type":"result","subtype":"success","is_error":true,"result":"There is an issue with the selected model (fable). It may not exist or you may not have access to it."}'; exit 1;; esac
echo '{"type":"result","subtype":"success","is_error":false,"result":"{}","usage":{"input_tokens":1,"output_tokens":1}}'
`);
const model = (args: string[]) => (args.includes("--model") ? args[args.indexOf("--model") + 1] : undefined);

test("the list is asked for once, and again when the settings change", async () => {
  program("codex", `echo x >>"${root}/asked"; echo '{"models":[{"slug":"gpt-a","display_name":"GPT A","visibility":"list"}]}'`);
  const asked = () => readFileSync(join(root, "asked"), "utf8").length / 2;
  expect((await askModels(process.env, Date.now(), ["codex"])).codex).toEqual({ list: [{ id: "gpt-a", name: "GPT A" }], own: "GPT A" });
  await askModels(process.env, Date.now(), ["codex"]);
  expect(asked()).toBe(1);
  writeFileSync(join(root, "home/.codex/config.toml"), 'model = "gpt-b"\n');
  expect((await askModels(process.env, Date.now(), ["codex"])).codex?.own).toBe("gpt-b");
  expect(asked()).toBe(2);
  // With a provider of their own the list would be that of somebody else.
  writeFileSync(join(root, "home/.codex/config.toml"), 'model = "gpt-b"\nmodel_provider = "mine"\n');
  expect((await askModels(process.env, Date.now(), ["codex"])).codex?.list.map((x) => x.id)).toEqual(["gpt-6.1-terra"]);
});

test("one that says nothing still has the names it always knows", async () => {
  program("claude", "exit 1");
  expect((await askModels(process.env, Date.now(), ["claude"])).claude?.list.map((x) => x.id)).toEqual(["fable", "opus", "sonnet", "haiku"]);
});

test("replies with the picked model, sorting with its own, and both without tools", async () => {
  claude();
  choose(process.env, { id: "claude", model: "opus" });
  const none = new AbortController().signal, reply = asking(confinedRuns(), 10_000), sorts = asking(confinedRuns(), 10_000, true);
  for (const ask of [reply, sorts]) expect(await ask("x", {}, none)).toMatchObject({ ok: true });
  setSorter(process.env, { id: "claude", model: "sonnet" }, false);
  expect(await sorts("x", {}, none)).toMatchObject({ ok: true });
  setSorter(process.env, undefined, true);
  expect(await sorts("x", {}, none)).toMatchObject({ ok: true });
  expect(started().map(model).sort()).toEqual(["haiku", "opus", "opus", "sonnet"]);
  for (const a of started()) { expect(a).toContain("--safe-mode"); expect(a[a.indexOf("--tools") + 1]).toBe(""); }
});

test("a model that the account may not use: the usual one answers, and the user hears of it once", async () => {
  claude();
  choose(process.env, { id: "claude", model: "fable" });
  const none = new AbortController().signal, ask = asking(confinedRuns(), 10_000);
  expect(await ask("x", {}, none)).toMatchObject({ ok: true });
  expect(started().map(model).sort()).toEqual(["fable", undefined] as any);
  expect(await ask("x", {}, none)).toMatchObject({ ok: true });
  expect(started().filter((a) => model(a) === "fable").length).toBe(1);
  expect(choiceOf(process.env)?.model).toBe("fable"); // still what they want
  expect(newlyRefused(process.env)).toEqual([{ id: "claude", model: "fable" }]);
  expect(newlyRefused(process.env)).toEqual([]);
  const x = { id: "claude" as const, model: "fable" };
  expect([refused(process.env, x), refused(process.env, x, Date.now() + 90_000_000)]).toEqual([true, false]);
  permit(process.env, x);
  expect(refused(process.env, x)).toBe(false);
});

test("who sorts: another AI stays when the first changes, a model of the one that is left does not", () => {
  choose(process.env, { id: "claude" });
  setSorter(process.env, { id: "claude", model: "sonnet" }, false);
  choose(process.env, { id: "claude", model: "opus" });
  expect(sorterOf(process.env)).toEqual({ id: "claude", model: "sonnet" });
  choose(process.env, { id: "codex" });
  expect(sorterOf(process.env)).toBeUndefined();
  setSorter(process.env, { id: "ollama", model: "a" }, false);
  choose(process.env, { id: "claude" });
  expect(sorterOf(process.env)).toEqual({ id: "ollama", model: "a" });
  refuse(process.env, { id: "ollama", model: "a" }); // it is gone there: the small one of the first does it
  expect(sorterOf(process.env)).toBeUndefined();
});
