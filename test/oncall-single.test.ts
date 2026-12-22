import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { receiverRunning } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

function receiver(dir: string) {
  const script = join(dir, "serve.ts");
  writeFileSync(script, `import { Desk } from ${JSON.stringify(join(import.meta.dir, "../src/platforms/lark/oncall.ts"))};
const desk = new Desk({ identity() { throw Error("offline"); } } as never);
desk.serve().catch(() => process.exit(3));
await Bun.sleep(50);
for (let i = 0; i < 5; i++) { Bun.gc(true); await Bun.sleep(20); }
console.log("up");
`);
  return Bun.spawn([process.execPath, script], { env: { ...process.env, SHIKIGAMI_HOME: dir, OCS_HOME: join(dir, "ocs") }, stdout: "pipe", stderr: "ignore" });
}
const up = async (p: ReturnType<typeof receiver>) => new TextDecoder().decode((await p.stdout.getReader().read()).value).trim();
function home() {
  const dir = tempDir("oncall-single-");
  mkdirSync(join(dir, "oncall"));
  const db = new Database(join(dir, "oncall", "desk.sqlite"));
  db.exec("create table local(k text primary key,v text)");
  db.run("insert into local values('generation','\"one\"')");
  return { dir, db };
}

test("a second receiver cannot start while the first runs, also after garbage collection", async () => {
  const { dir, db } = home();
  expect(receiverRunning(join(dir, "oncall"))).toBe(false);
  const first = receiver(dir);
  expect(await up(first)).toBe("up");
  expect(receiverRunning(join(dir, "oncall"))).toBe(true);
  // Leaves quietly: Rex would keep a window open for a failed one.
  const second = receiver(dir);
  expect(await up(second)).toBe("On-call receiver is already running");
  expect(await second.exited).toBe(0);
  expect(first.exitCode).toBeNull();
  expect(db.query("select v from local where k='pid'").get()).toEqual({ v: String(first.pid) });
  first.kill(); await first.exited; db.close();
  expect(receiverRunning(join(dir, "oncall"))).toBe(false);
}, 20_000);

test("a receiver that is no longer the registered one stops", async () => {
  const { dir, db } = home();
  const first = receiver(dir);
  expect(await up(first)).toBe("up");
  db.run("update local set v='1' where k='pid'");
  expect(await first.exited).toBe(0);
  db.close();
}, 20_000);
