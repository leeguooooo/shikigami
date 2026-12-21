import { test, expect } from "bun:test";
import { dirname, join } from "node:path";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { tempDir, autoCleanupTempDirs } from "./tmp";
import { emptyState } from "../src/wake.ts";
import { larkDir } from "../src/platforms/lark/chat.ts";
import { oldPlan, migrate, serviceControl } from "../src/platforms/lark/migrate.ts";
import { larkAutostartPlan, legacyContent } from "../src/platforms/lark/cli.ts";
autoCleanupTempDirs();
function setup() {
  const home = tempDir("lark migration "),
    bin = join(home, "ocs");
  const env = {
    OCS_HOME: join(home, "data dir"),
    SHIKIGAMI_LEGACY_OCS: bin,
    OCS_LARK_CLI: bin,
  };
  const old = oldPlan(bin, env, process.platform, home);
  const next = larkAutostartPlan(env, process.platform, home);
  if (!next || next.kind !== "file") throw Error("unsupported platform");
  const state = join(larkDir(env), "state.json");
  const content = JSON.stringify({
    ...emptyState(),
    handled: ["om_1234567890"],
    party: { members: [{ chat: "oc_test" }], cursors: { oc_test: 912 } },
  });
  const actions: string[] = [];
  const hooks: Parameters<typeof migrate>[0] = {
    home,
    env,
    read: () => null,
    current: () => "current",
    login: () => next,
    legacyContent,
    start: async () => {
      throw Error("unexpected start");
    },
    control: (_p, label, action) => {
      actions.push(action + ":" + label);
    },
  };
  writeFileSync(bin, "", { mode: 0o700 });
  mkdirSync(dirname(old.path), { recursive: true });
  function create() {
    mkdirSync(dirname(state), { recursive: true });
    writeFileSync(state, content, { mode: 0o600 });
  }
  return { home, old, next, state, actions, hooks, content, create };
}
test("unused installation has no migration side effects", async () => {
  const f = setup();
  expect((await migrate(f.hooks)).status).toBe("unused");
  expect(existsSync(dirname(f.state))).toBeFalse();
});
test("login settings move once, preserving a stopped poller and the original state bytes", async () => {
  for (const legacy of [true, false]) {
    const f = setup();
    f.create();
    writeFileSync(
      f.old.path,
      legacy ? legacyContent(f.old.content) : f.old.content,
      { mode: 0o600 },
    );
    expect((await migrate(f.hooks, true)).status).toBe("planned");
    expect(f.actions).toEqual([]);
    const r = await migrate(f.hooks);
    expect(r.status).toBe("migrated");
    expect(f.actions).toEqual([
      "disable:com.leeguooooo.ocs.lark",
      "enable:com.leeguooooo.shikigami.lark",
    ]);
    expect(readFileSync(f.next.path, "utf8")).toBe(f.next.content);
    expect(existsSync(f.old.path)).toBeFalse();
    expect(readFileSync(f.state, "utf8")).toBe(f.content);
    expect(readFileSync(join(r.backup!, "state.json"), "utf8")).toBe(f.content);
    expect((await migrate(f.hooks)).status).toBe("idle");
    expect(f.actions.length).toBe(2);
  }
});
test("tampered service, mismatched home and unrelated PID stop migration before writes", async () => {
  const f = setup();
  f.create();
  writeFileSync(f.old.path, "custom", { mode: 0o600 });
  await expect(migrate(f.hooks)).rejects.toThrow("Custom OCS");
  unlinkSync(f.old.path);
  f.hooks.read = () => ({
    pid: process.pid,
    interval: 20,
    code: f.hooks.env.SHIKIGAMI_LEGACY_OCS + "@1",
    started: Date.now(),
  });
  await expect(migrate(f.hooks)).rejects.toThrow("identity");
  expect(f.actions).toEqual([]);
});
test("failed service activation restores the old file, then retries the recorded transaction", async () => {
  const f = setup();
  f.create();
  writeFileSync(f.old.path, f.old.content, { mode: 0o600 });
  const control = f.hooks.control;
  f.hooks.control = (_plan, label, action) => {
    if (label.includes("shikigami") && action === "enable")
      throw Error("failed");
  };
  await expect(migrate(f.hooks)).rejects.toThrow("failed");
  expect(readFileSync(f.old.path, "utf8")).toBe(f.old.content);
  expect(existsSync(f.next.path)).toBeFalse();
  f.hooks.control = control;
  expect((await migrate(f.hooks)).status).toBe("migrated");
  expect(readFileSync(f.state, "utf8")).toBe(f.content);
});
test("manager commands target only the old label or unit", () => {
  const calls: string[][] = [];
  for (const os of ["darwin", "linux"] as const) {
    serviceControl(
      oldPlan("/bin/ocs", {}, os, "/home/dev"),
      "com.leeguooooo.ocs.lark",
      "disable",
      (cmd, args) => {
        calls.push([cmd, ...args]);
        return true;
      },
    );
  }
  expect(calls[1]).toEqual([
    "launchctl",
    "bootout",
    "gui/" + process.getuid!() + "/com.leeguooooo.ocs.lark",
  ]);
  expect(calls[2]).toEqual([
    "systemctl",
    "--user",
    "disable",
    "--now",
    "ocs-lark.service",
  ]);
});

test("preview reports an already installed Shikigami login item, even without a legacy plist", async () => {
  const f = setup();
  f.create();
  writeFileSync(f.next.path, f.next.content, {mode:0o600});
  expect(await migrate(f.hooks,true)).toMatchObject({status:"idle",autostart:true});
  const backup = join(dirname(f.state), "before-shikigami-test");
  mkdirSync(backup);
  const journal = { bin:f.hooks.env.SHIKIGAMI_LEGACY_OCS,login:null,prior:f.next.content,seconds:20,backup };
  writeFileSync(join(dirname(f.state),"migration.pending.json"),JSON.stringify(journal),{mode:0o600});
  expect(await migrate(f.hooks,true)).toMatchObject({status:"planned",interval:20,autostart:true});
  expect(f.actions).toEqual([]);
});
