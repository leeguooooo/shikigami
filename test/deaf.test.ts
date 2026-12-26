// Groups that sessions follow are read by the poller. When it reads nothing for minutes, on call says so.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { bar } from "../src/platforms/lark/oncall-bar.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { deaf, pollerPath, updateState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const before = process.env.OCS_HOME;
let desk: Desk;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("deaf-ocs-");
  desk = new Desk(new OncallApi("ou_me"), tempDir("deaf-"));
  desk.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("heartbeat", Date.now()); desk.set("lastPoll", Date.now());
  updateState(process.env, (s) => { (s as unknown as { party: object }).party = { members: [{ chat: "oc_g", owner: "claude-a", title: "g" }] }; });
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });
const poller = (record: object) => { mkdirSync(dirname(pollerPath(process.env)), { recursive: true }); writeFileSync(pollerPath(process.env), JSON.stringify(record)); };

test("a poller is deaf when it crashed, hangs or gets nothing through, and not when it stopped by itself", () => {
  const now = Date.now(), well = { pid: process.pid, started: now - 3_600_000, lastPoll: now - 20_000 };
  expect(deaf()).toBeFalse();
  poller(well); expect(deaf()).toBeFalse();
  poller({ ...well, lastPoll: now - 600_000 }); expect(deaf()).toBeTrue();
  poller({ ...well, started: now, lastPoll: undefined }); expect(deaf()).toBeFalse();
  poller({ ...well, failing: now - 1000 }); expect(deaf()).toBeTrue();
  poller({ ...well, pid: 2 ** 30 }); expect(deaf()).toBeTrue();
});

test("on call says it after three minutes, and stops saying it once messages come through", () => {
  const well = { pid: process.pid, started: Date.now(), lastPoll: Date.now() };
  poller({ ...well, failing: Date.now() });
  desk.listenToPoller();
  expect([desk.status().online, bar(desk, true)!.state]).toEqual([true, "on"]);
  desk.set("deaf", Date.now() - 200_000);
  desk.listenToPoller();
  expect([desk.status().online, desk.status().deaf, bar(desk, true)!.state]).toEqual([false, true, "down"]);
  poller(well);
  desk.listenToPoller();
  expect([desk.status().online, bar(desk, true)!.state]).toEqual([true, "on"]);
});

test("nobody follows a group: the poller is not needed", () => {
  updateState(process.env, (s) => { (s as unknown as { party: object }).party = { members: [] }; });
  poller({ pid: process.pid, started: Date.now(), failing: Date.now() });
  desk.listenToPoller();
  expect(desk.get("deaf")).toBeFalsy();
});

test.skipIf(process.platform === "win32")("a running poller notes that its calls fail", async () => {
  const cli = join(tempDir("deaf-cli-"), "lark-cli");
  writeFileSync(cli, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "..", "src", "cli.ts"), "lark", "serve", "--interval", "5"], { env: { ...process.env, OCS_LARK_CLI: cli }, stdout: "ignore", stderr: "ignore" });
  try {
    let failing: unknown;
    for (let i = 0; i < 80 && failing === undefined; i++) { await Bun.sleep(100); if (existsSync(pollerPath(process.env))) failing = JSON.parse(readFileSync(pollerPath(process.env), "utf8")).failing; }
    expect(failing).toBeNumber();
  } finally { child.kill(); await child.exited; }
});
