// The flags of the on-call commands get through the real command line; a command without flags still refuses them.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const cli = async (home: string, ...args: string[]) => {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "..", "src", "cli.ts"), "lark", "oncall", ...args], { env: { ...process.env, HOME: home, SHIKIGAMI_HOME: home, OCS_HOME: join(home, "ocs"), SHIKIGAMI_NO_UPDATE_CHECK: "1" }, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, out, err };
};
test("know and ask take their flags on the command line", async () => {
  const home = tempDir("flags-"), before = process.env.OCS_HOME;
  process.env.OCS_HOME = join(home, "ocs");
  const desk = new Desk(new OncallApi("ou_me"), join(home, "oncall"));
  desk.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.db.close();
  if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before;
  expect((await cli(home, "know", "add", "me", "--project", "Shop", "--area=backend")).out).toContain("Shop · Backend");
  expect(JSON.parse((await cli(home, "know", "Shop", "backend")).out).confirmed).toMatchObject([{ who: "me", project: "Shop" }]);
  // Past the parser: it stops only because nothing runs here.
  expect((await cli(home, "ask", "--read-only", "--blocked", "look at a table")).err).toContain("On-call is not running");
  expect((await cli(home, "ask", "--readonly", "look at a table")).err).toContain("--read-only");
  expect((await cli(home, "status", "--project", "x")).code).not.toBe(0);
}, 30_000);
