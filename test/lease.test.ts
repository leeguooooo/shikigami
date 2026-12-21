import { expect, test } from "bun:test";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { Engine } from "../src/engine.ts";
import { beginService, resumeService, serviceStatus } from "../src/lease.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();
const cfg = { owner: "owner", lark: "/bin/sh", rules: [], shadow: true };
test("service budget survives restarts without counting clean once or duplicate starts", () => {
  const home = tempDir("shiki-service-"),
    file = join(home, "state.sqlite");
  for (let i = 0; i < 9; i++) {
    const s = new Engine(file, cfg);
    const lease = beginService(s, home, "once");
    if (lease.kind !== "running") throw Error(lease.kind);
    expect(beginService(s, home, "serve").kind).toBe("busy");
    lease.finish(i < 5 ? "completed" : "failed");
    s.db.close();
  }
  const s = new Engine(file, cfg);
  expect(beginService(s, home, "serve").kind).toBe("fused");
  expect(beginService(s, home, "serve").kind).toBe("fused");
  expect(
    s.one("select count(*) n from audit_logs where action='service-fuse'")!.n,
  ).toBe(1);
  expect(s.get("paused")).toBe("1");
  resumeService(s);
  const next = beginService(s, home, "serve");
  if (next.kind !== "running") throw Error("could not resume");
  next.finish("SIGTERM");
  expect(serviceStatus(s, home).locked).toBeFalse();
  s.db.close();
});
test.skipIf(process.platform === "win32")(
  "SIGKILL releases service lock regardless of PID files and duplicate serve exits cleanly",
  async () => {
    const home = tempDir("shiki-crash-");
    writeFileSync(join(home, "config.json"), JSON.stringify(cfg));
    writeFileSync(join(home, "service.lock"), String(process.pid));
    const env = { ...process.env, SHIKIGAMI_HOME: home },
      cli = [process.execPath, join(import.meta.dir, "../src/cli.ts")];
    const s = new Engine(join(home, "state.sqlite"), cfg);
    const child = Bun.spawn([...cli, "serve"], {
      env,
      stdout: "ignore",
      stderr: "ignore",
    });
    try {
      for (let i = 0; i < 100 && !s.get("lastPoll"); i++) await Bun.sleep(30);
      expect(s.get("lastPoll")).toBeTruthy();
      expect(serviceStatus(s, home).locked).toBeTrue();
      const duplicate = Bun.spawnSync([...cli, "serve"], {
        env,
        timeout: 2500,
      });
      expect(duplicate.exitCode).toBe(0);
      expect(JSON.parse(duplicate.stdout.toString()).service).toBe("busy");
    } finally {
      child.kill("SIGKILL");
      await child.exited;
    }
    expect(serviceStatus(s, home).interrupted).toBeTrue();
    const next = Bun.spawnSync([...cli, "once"], { env, timeout: 2500 });
    expect(next.exitCode).toBe(0);
    expect(
      s
        .all("select reason from service_history order by rowid")
        .map((x) => x.reason),
    ).toEqual(["interrupted", "completed"]);
    s.db.close();
  },
  10000,
);
test("status, pause and stop-all remain usable with missing Lark CLI and rules", () => {
  const home = tempDir("shiki-offline-");
  writeFileSync(
    join(home, "config.json"),
    JSON.stringify({
      owner: cfg.owner,
      shadow: true,
      lark: join(home, "missing"),
      projectRules: join(home, "absent"),
    }),
  );
  const env = { ...process.env, SHIKIGAMI_HOME: home };
  function cli(cmd: string) {
    const r = Bun.spawnSync(
      [process.execPath, join(import.meta.dir, "../src/cli.ts"), cmd],
      { env },
    );
    expect(r.exitCode).toBe(0);
    return r.stdout.toString();
  }
  cli("pause");
  expect(JSON.parse(cli("stop-all"))).toEqual({ unverified: [] });
  expect(JSON.parse(cli("status")).paused).toBeTrue();
});
