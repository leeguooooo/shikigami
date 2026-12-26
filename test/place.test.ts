// A long-running process outlives the directory it was started in.
import { expect, test } from "bun:test";
import { mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const place = join(import.meta.dir, "..", "src", "place.ts");
/** Runs `body` in a process of its own, standing in `cwd`; echo() says whether it can still start a program. */
const run = (cwd: string, home: string, body: string) => {
  const script = join(home, "t.ts");
  writeFileSync(script, `import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { goHome, keepPlace } from ${JSON.stringify(place)};
const echo = () => new Promise((r) => { const c = spawn("/bin/echo", ["hi"]); c.on("error", () => r("cannot")); c.on("close", () => r("ok")); });
${body}`);
  const r = Bun.spawnSync([process.execPath, script], { cwd, env: { ...process.env, HOME: home }, stdout: "pipe", stderr: "pipe" });
  return r.stdout.toString().trim().split("\n");
};

test.skipIf(process.platform === "win32")("a deleted directory stops every program on a Mac; going home at the start prevents it", () => {
  const home = realpathSync(tempDir("home-")), gone = join(home, "gone");
  mkdirSync(gone);
  expect(run(gone, home, 'rmSync("../gone", { recursive: true }); console.log(await echo());')).toEqual([process.platform === "darwin" ? "cannot" : "ok"]);
  mkdirSync(gone);
  expect(run(gone, home, 'goHome(); rmSync("gone", { recursive: true }); console.log(await echo(), process.cwd());')).toEqual(["ok " + home]);
});

test.skipIf(process.platform === "win32")("on call moves to the repository when its worktree is gone, and into a directory made again", () => {
  const home = realpathSync(tempDir("home-")), repo = join(home, "repo"), tree = join(home, "tree");
  mkdirSync(join(repo, ".git", "worktrees", "tree"), { recursive: true });
  mkdirSync(tree);
  writeFileSync(join(tree, ".git"), "gitdir: " + repo + "/.git/worktrees/tree\n");
  const remove = 'const look = keepPlace(); console.log(process.cwd()); rmSync(' + JSON.stringify(tree) + ', { recursive: true });';
  expect(run(tree, home, remove + "look(); console.log(await echo(), process.cwd());")).toEqual([tree, "ok " + repo]);
  mkdirSync(tree);
  expect(run(tree, home, remove + "mkdirSync(" + JSON.stringify(tree) + "); look(); console.log(await echo(), process.cwd());")).toEqual([tree, "ok " + tree]);
  rmSync(tree, { recursive: true });
});
