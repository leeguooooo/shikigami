// The first use of WeChat says what it waits for, and an upgrade says that it is one (#802). All invented.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOCALES } from "../src/i18n.ts";
import { asks } from "../src/platforms/oncall-apps.ts";
import { stepOf, WechatApi, WechatDesk, wechatTrouble } from "../src/platforms/oncall-wechat.ts";
import { maintenance } from "../src/platforms/wechat/hold.ts";
import { wechatSetup } from "../src/platforms/wechat/wechat-setup.ts";
import { holdPath, whileUpgrading } from "../src/tool-hold.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const own = { home: process.env.HOME, shikigami: process.env.SHIKIGAMI_HOME };
beforeEach(() => { process.env.HOME = tempDir("wx-first-home-"); process.env.SHIKIGAMI_HOME = tempDir("wx-first-"); });
afterEach(() => { for (const [k, v] of [["HOME", own.home], ["SHIKIGAMI_HOME", own.shikigami]] as const) if (v === undefined) delete process.env[k]; else process.env[k] = v; });

const ACTIVE = { subscription: "active", clone_ready: true }, OPEN = { wechat_running: true };
test("each step of the set-up has its name, in the order of its window", () => {
  for (const [v, step] of [
    [{ subscription: "missing", clone_ready: false }, "code"], [{ subscription: "needs_renewal", clone_ready: true }, "renew"],
    [{ subscription: "active", clone_ready: false }, "copy"], [{ ...ACTIVE, service: { wechat_running: false } }, "shut"],
    [{ ...ACTIVE, service: { ...OPEN, logged_in: true, account_matches: false, data_ready: false } }, "account"],
    [{ ...ACTIVE, service: { ...OPEN, logged_in: true, initialization_state: "failed", data_ready: false } }, "repair"],
    [{ ...ACTIVE, service: { ...OPEN, logged_in: true, initialization_failure: { message: "private" } } }, "repair"],
    // A setup failure does not establish why sign-in has not completed.
    [{ ...ACTIVE, service: { ...OPEN, logged_in: false, initialization_state: "failed" } }, "scan"],
    [{ ...ACTIVE, service: { ...OPEN, initialization_state: "failed" } }, undefined],
    [{ ...ACTIVE, service: { ...OPEN, logged_in: false, account_matches: false } }, "scan"],
    [{ ...ACTIVE, service: { ...OPEN, logged_in: false } }, "scan"], [{ ...ACTIVE, service: { ...OPEN, logged_in: true, data_ready: false } }, "finish"],
    [{ ...ACTIVE, service: { ...OPEN, logged_in: true, data_ready: true } }, undefined], [{ ...ACTIVE, service: null }, undefined],
    [{ subscription: "unavailable", clone_ready: true }, undefined], [{}, undefined],
  ] as const) expect([v, stepOf(v)]).toEqual([v, step]);
});
test("setup diagnostics follow reported stages without inferring why WeChat rejected a login", () => {
  const pending = { ...OPEN, logged_in: false, keys_present: true };
  for (const stage of ["components", "system_authorization", "runtime_custody"] as const) {
    expect(stepOf({ ...ACTIVE, stage, service: null })).toBe(stage);
    expect(stepOf({ ...ACTIVE, stage, service: pending })).toBe(stage);
    expect(stepOf({ ...ACTIVE, stage, subscription: "missing" })).toBe("code");
  }
  expect(stepOf({ ...ACTIVE, stage: "service", service: null })).toBe("service");
  expect(stepOf({ ...ACTIVE, stage: "service", clone_ready: false, service: null })).toBe("copy");
  expect(stepOf({ ...ACTIVE, stage: "service", service: pending })).toBe("identity");
  expect(stepOf({ ...ACTIVE, stage: "service", service: { ...OPEN, logged_in: true, data_ready: false } })).toBe("service");
  expect(stepOf({ ...ACTIVE, stage: "login", service: { ...OPEN, logged_in: false, keys_present: false,
    initialization_failure: { code: "unknown", message: "version too low" } } })).toBe("scan");
  for (const required of [true, false]) {
    expect(stepOf({ ...ACTIVE, stage: "permissions", service: { ...OPEN, logged_in: true,
      accessibility_required: required, bridge_trusted: false } })).toBe(required ? "permissions" : undefined);
  }
  expect(stepOf({ ...ACTIVE, stage: "unknown", service: null })).toBeUndefined();
});
test("where it stands comes with the step; what is not known stays unclear, and nothing is asked while it works", async () => {
  let says: object = { subscription: "missing", clone_ready: false }, works = false, looked = 0;
  const api = new WechatApi("wechat-use", async () => { looked++; return { code: 0, stderr: "", stdout: JSON.stringify(says) }; },
    () => { if (works) return { expected_account: "wxid_me" }; throw wechatTrouble("", "错误：请先激活"); });
  const d = new WechatDesk(api, tempDir("wx-first-desk-")), look = () => asks().wechat!(d);
  try {
    expect(await look()).toEqual({ state: "signin", step: "code" });
    says = { ...ACTIVE, service: { ...OPEN, logged_in: false } };
    expect(await look()).toMatchObject({ state: "signin", step: "scan" });
    says = { ...ACTIVE, stage: "service", service: { ...OPEN, logged_in: false, keys_present: true, debugger_reason: "private" } };
    expect(await look()).toEqual({ state: "signin", step: "identity" });
    says = {};
    await expect(look()).rejects.toThrow();
    // During an upgrade it is not asked, so that what was known before holds.
    says = { subscription: "missing" };
    await whileUpgrading(["wechat-use"], 60_000, async () => { await expect(look()).rejects.toThrow(); });
    looked = 0; works = true;
    expect([await look(), looked]).toEqual([{ state: "ready" }, 0]);
  } finally { d.db.close(); }
});
test("an upgrade by Shikigami holds WeChat for as long as it takes, also when it fails, and only that of wechat-use", async () => {
  await whileUpgrading(["mail-use"], 60_000, async () => expect(maintenance()).toBeFalse());
  await expect(whileUpgrading(["mail-use", "wechat-use"], 60_000, async () => { expect(maintenance()).toBeTrue(); throw Error("no network"); })).rejects.toThrow("no network");
  expect([maintenance(), existsSync(holdPath())]).toEqual([false, false]);
  writeFileSync(holdPath(), JSON.stringify({ schema: "wechat-use/maintenance/v1", until_unix_ms: Date.now() - 1 })); // whoever wrote it is gone
  expect(maintenance()).toBeFalse();
});
test("an old wechat-use is upgraded before the window opens, a new one is left alone", () => {
  for (const l of LOCALES) for (const [version, upgrades] of [["1.19.51", true], ["1.9.9", true], ["1.19.52", false], ["1.20.0", false]] as const) {
    const bin = tempDir("wx-first-bin-"), log = join(bin, "log");
    writeFileSync(join(bin, "wechat-use"), "#!/bin/sh\n[ \"$1\" = --version ] && echo \"wechat " + version + "\" && exit 0\necho $1 >> '" + log + "'\n[ $1 != upgrade ]\n", { mode: 0o755 });
    const r = spawnSync("sh", [], { input: wechatSetup(l, bin + ":/usr/bin:/bin"), env: { HOME: bin }, encoding: "utf8" });
    expect([version, r.stderr, readFileSync(log, "utf8")]).toEqual([version, "", upgrades ? "upgrade\nsetup\n" : "setup\n"]); // it goes on when that failed
  }
});

test("the setup window marks its own upgrade and clears it before setup, even on failure", async () => {
  const bin = tempDir("wx-upgrade-"), seen = join(bin, "seen");
  writeFileSync(join(bin, "wechat-use"), `#!/bin/sh
case "$1" in
  --version) echo 'wechat 1.19.51' ;;
  upgrade) cp "$MARK"/hold.* "$SEEN"; exit 1 ;;
  setup) set -- "$MARK"/hold.*; [ ! -f "$1" ] && echo resumed ;;
esac
`, { mode: 0o755 });
  const mark = holdPath() + ".setup";
  const run = () => spawnSync("sh", [], { input: wechatSetup("zh", bin + ":/usr/bin:/bin"),
    env: { HOME: bin, MARK: mark, SEEN: seen }, encoding: "utf8" });
  await whileUpgrading(["wechat-use"], 60_000, async () => {
    const r = run();
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain("resumed");
    expect(existsSync(seen)).toBeTrue();
    expect(maintenance()).toBeTrue();
  });
  expect(maintenance()).toBeFalse();
  writeFileSync(join(mark, "hold.00000001"), readFileSync(seen));
  writeFileSync(join(mark, "hold.00000002"), readFileSync(seen));
  writeFileSync(join(mark, "hold.00000001"), "");

  expect(maintenance()).toBeTrue();
  expect(maintenance(Date.now() + 31 * 60_000)).toBeFalse();
});
