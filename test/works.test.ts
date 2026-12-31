// The list of programs that Shikigami works with: app/credits/works.json.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AI_NAME, AIS } from "../src/ai.ts";
import { versionIn, WORKS, Works } from "../src/platforms/oncall-works.ts";
import TOOLS from "../src/tools-list.json";
import CREDITS from "../app/credits/packages.json";
import own from "../package.json";
const read = (f: string) => readFileSync(join(import.meta.dir, "..", f), "utf8");

test("the README names the same programs, with the same links", () => {
  const list = (ours: boolean, comma: string) => WORKS.filter((w) => w.ours === ours).map((w) => "[" + w.name + "](" + w.url + ")").join(comma);
  expect(read("README.md")).toContain("What it works with, ours: " + list(true, ", ") + ". By others: " + list(false, ", ") + ".");
  expect(read("README.zh-CN.md")).toContain("它和这些工具一起干活。我们做的：" + list(true, "、") + "。别人做的：" + list(false, "、") + "。");
});
test("every AI there is to choose is in it, and the links are those of the page of tools", () => {
  expect(WORKS.filter((w) => "ai" in w).map((w) => [w.id, w.name])).toEqual(AIS.map((a) => [a, AI_NAME[a]]));
  for (const t of TOOLS.tools) { const w = WORKS.find((x) => x.id === t.name); if (w && t.name !== "ocs") expect(w.url).toBe("https://github.com/leeguooooo/" + t.name); }
  for (const w of WORKS) { expect(new Set(Object.keys(w.line))).toEqual(new Set(["zh", "en", "ja", "es"])); expect(w.url).toMatch(/^https:\/\//); expect(w.line.zh).not.toContain("TA"); }
});
test("versions, as the programs say them", () => {
  expect(["ocs 0.9.59", "4.1.2\n", "chrome-use 1.7.12\nreport bugs", "dws version v1.0.74 (c1fff15, 2026-12-23T11:02:11Z)", "2.1.358 (Claude Code)", "codex-cli 0.180.0", "opencode v2.5.1", "no idea", ""].map(versionIn))
    .toEqual(["0.9.59", "4.1.2", "1.7.12", "1.0.74", "2.1.358", "0.180.0", "2.5.1", "", ""]);
});
test("each is asked once in ten minutes, and one that fails is there without a version", async () => {
  const asked: string[] = []; let now = 1;
  const w = new Works({ env: {}, now: () => now, find: (id) => (["ocs", "dws", "rex"].includes(id) ? "/x/" + id : null), ask: async (id) => { asked.push(id); if (id === "dws") throw Error("no"); return id + " 1.2.3"; } });
  const ai = { on: "ollama", served: true };
  expect(w.view({ on: "", served: false })).toEqual({ looked: false, here: {}, ai: "" });
  await Promise.all([w.look(), w.look()]);
  expect(w.view(ai)).toEqual({ looked: true, here: { ocs: "1.2.3", dws: "", rex: "1.2.3", ollama: "" }, ai: "ollama" });
  await w.look();
  expect(asked.length).toBe(3);
  now += 11 * 60_000;
  await w.look();
  expect(asked.length).toBe(6);
});
test("the licences are those of what is built now", () => {
  const at = (name: string) => CREDITS.packages.filter((p) => p.name === name).map((p) => p.version);
  const mod = read("app/go.mod"), direct = [...mod.matchAll(/^\t(\S+) (v\S+)$/gm)];
  expect(direct.length).toBeGreaterThan(3);
  for (const [, name, version] of direct) if (at(name!).length > 0) expect([name, at(name!)]).toEqual([name, [version]]);
  for (const name of ["github.com/egoist/mygo", "tailscale.com"]) expect(at(name).length).toBe(1);
  expect(at("telegram")).toEqual([own.dependencies.telegram]);
  expect(CREDITS.packages.filter((p) => p.licence === "" || p.texts.length === 0 || p.texts.some((i) => !CREDITS.texts[i]))).toEqual([]);
  expect(CREDITS.packages.filter((p) => /GPL/.test(p.licence)).map((p) => [p.name, p.licence])).toEqual([["JavaScriptCore (WebKit)", "LGPL-2.0-or-later"]]);
});
