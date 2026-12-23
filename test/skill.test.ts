import { expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cmdSkill, skillPlaces } from "../src/skill.ts";
import { partyMessages } from "../src/platforms/lark/party/i18n.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";

autoCleanupTempDirs();
const source = readFileSync(join(import.meta.dir, "../skills/shikigami/SKILL.md"), "utf8");
function setup() {
  const home = tempDir("skill-"), env = { HOME: home };
  const at = (agent: string) => join(home, agent, "skills/shikigami/SKILL.md");
  const run = (op: string) => { const out: string[] = []; expect(cmdSkill([op], "en", env, (s) => out.push(s))).toBe(0); return out.join("\n"); };
  return { home, env, at, run, states: () => skillPlaces(env).map((p) => p.state) };
}

test("installed only for agents that are here, refreshed when old, removed again", () => {
  const { home, at, run, states } = setup();
  expect(run("install")).toContain("found no Claude Code");
  mkdirSync(join(home, ".claude")); mkdirSync(join(home, ".codex"));
  expect(run("install")).toContain("Open a new session");
  expect(readFileSync(at(".claude"), "utf8")).toBe(source);
  expect(readFileSync(at(".codex"), "utf8")).toBe(source);
  expect(existsSync(join(home, ".pi"))).toBe(false);
  writeFileSync(at(".claude"), source.replace("## First look", "## Older"));
  expect(states()).toEqual(["outdated", "current"]);
  run("install");
  expect(states()).toEqual(["current", "current"]);
  run("uninstall");
  expect(states()).toEqual(["missing", "missing"]);
});

test("the user's own version and a linked checkout are left alone; the shared folder of npx skills is refreshed", () => {
  const { home, at, run } = setup();
  mkdirSync(join(home, ".claude/skills/shikigami"), { recursive: true });
  writeFileSync(at(".claude"), "mine");
  const checkout = join(home, "code/shikigami"), shared = join(home, ".agents/skills/shikigami");
  for (const dir of [checkout, shared, join(home, ".codex/skills"), join(home, ".pi/agent/skills")]) mkdirSync(dir, { recursive: true });
  const old = source + "old\n";
  writeFileSync(join(checkout, "SKILL.md"), old); writeFileSync(join(shared, "SKILL.md"), old);
  symlinkSync(checkout, join(home, ".codex/skills/shikigami")); symlinkSync(shared, join(home, ".pi/agent/skills/shikigami"));
  run("install"); 
  expect(readFileSync(at(".claude"), "utf8")).toBe("mine");
  expect(readFileSync(join(checkout, "SKILL.md"), "utf8")).toBe(old);
  expect(readFileSync(join(shared, "SKILL.md"), "utf8")).toBe(source);
  run("uninstall");
  expect(readFileSync(at(".claude"), "utf8")).toBe("mine");
  expect(existsSync(join(checkout, "SKILL.md"))).toBe(true);
});

test("the skill names only party commands that exist, and its header stays within the limit", () => {
  const help = partyMessages("en").partyHelp;
  for (const [, command] of source.matchAll(/shikigami lark party (\w+)/g)) expect(help).toContain("\n  " + command + " ");
  expect(/^description: (.*)$/m.exec(source)![1]!.length).toBeLessThan(1024);
});
