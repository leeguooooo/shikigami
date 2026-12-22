// Move ownership, not data. The OCS log and cursors always stay at their original path.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { autostartPlan, type AutostartPlan } from "../../lan-autostart.ts";
import { pollerPath, pollerLogPath, readState } from "../../wake.ts";
import { larkDir, larkCliPath, LARK_DEFAULT_INTERVAL_S, LARK_OLD_INTERVAL_S } from "./chat.ts";
import { acquireLock } from "../../store.ts";
import { selfCommand } from "../../idle.ts";
import { spawnDetached } from "../../detach.ts";

type Plan = Extract<AutostartPlan, { kind: "file" }>;
type RecordInfo = {
  pid: number;
  interval: number;
  code?: string;
  started: number;
};
type Hooks = {
  read: () => RecordInfo | null;
  current: () => string;
  start: (seconds: number) => Promise<number | null>;
  legacyContent: (content: string) => string;
  login: () => Plan;
  env: NodeJS.ProcessEnv;
  home?: string;
  control?: typeof serviceControl;
};
const oldLabel = "com.leeguooooo.ocs.lark";
export function oldPlan(
  bin: string,
  env: NodeJS.ProcessEnv,
  platform = process.platform,
  home = homedir(),
) {
  const p = autostartPlan(platform, [bin], env, home, {
    label: oldLabel,
    args: ["lark", "serve"],
    unit: "ocs-lark.service",
    description: "ocs lark poller (open-cross-session)",
    windows: null,
    log: pollerLogPath(env),
    restartOnFailure: true,
  });
  if (!p || p.kind !== "file") throw Error("Unsupported platform");
  return p;
}
function file(path: string) {
  if (!existsSync(path)) return null;
  const st = lstatSync(path);
  if (!st.isFile() || st.uid !== process.getuid?.() || st.mode & 0o022)
    throw Error("Refusing unsafe migration input: " + path);
  return readFileSync(path, "utf8");
}
function atomicFile(path: string, content: string) {
  const tmp = path + "." + process.pid + ".tmp";
  writeFileSync(tmp, content, { mode: 0o600, flag: "wx" });
  renameSync(tmp, path);
}
function manager(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 20000 });
  if (r.error || r.status === null) throw Error("Cannot reach " + cmd);
  return r.status === 0;
}
export function serviceControl(
  plan: Plan,
  label: string,
  action: "disable" | "enable" | "start",
  run = manager,
) {
  if (plan.unit) {
    const ctl = (...a: string[]) => run("systemctl", ["--user", ...a]);
    if (action === "disable") {
      if (!ctl("disable", "--now", plan.unit))
        throw Error("Could not disable " + plan.unit);
    } else if (!ctl("daemon-reload") || !ctl(action, plan.unit))
      throw Error("Could not " + action + " " + plan.unit);
  } else {
    const domain = "gui/" + process.getuid!(),
      target = domain + "/" + label;
    if (
      action === "disable" &&
      run("launchctl", ["print", target]) &&
      !run("launchctl", ["bootout", target])
    )
      throw Error("Could not unload " + label);
    if (
      action === "start" &&
      !run("launchctl", ["bootstrap", domain, plan.path])
    )
      throw Error("Could not restore " + label);
  }
}
function validatedProcess(record: RecordInfo, exe: string) {
  if (
    !Number.isSafeInteger(record.pid) ||
    record.pid <= 1 ||
    !record.code?.startsWith(exe + "@") ||
    !Number.isSafeInteger(record.interval) ||
    record.interval < 5 ||
    record.interval > 3600
  )
    return false;
  const ps = spawnSync(
    "/bin/ps",
    ["-ww", "-p", String(record.pid), "-o", "uid=", "-o", "command="],
    { encoding: "utf8", timeout: 3000 },
  );
  const prefix = String(process.getuid!()) + " " + exe + " lark serve";
  const line = ps.stdout?.trim().replace(/^(\d+)\s+/, "$1 ");
  return (
    ps.status === 0 &&
    (line === prefix || line === prefix + " --interval " + record.interval)
  );
}
async function waitGone(pid: number, env: NodeJS.ProcessEnv) {
  // Old OCS leaves the interval timer alive after it unlinks its record and releases
  // the lifetime lock. Those two files, together, tell us it has left the poll loop.
  for (let i = 0; i < 600; i++) {
    if (!existsSync(pollerPath(env)) && !existsSync(pollerPath(env) + ".lock"))
      return;
    try {
      process.kill(pid, 0);
    } catch (e: any) {
      if (e.code === "ESRCH") return;
      throw e;
    }
    await Bun.sleep(100);
  }
  throw Error("Old poller still running. No second poller was started.");
}
type Journal = {
  bin: string;
  login: string | null;
  prior: string | null;
  seconds: number | null;
  backup: string;
};
export async function migrate(h: Hooks, dry = false) {
  const env = h.env,
    dir = larkDir(env);
  const bin =
    env.SHIKIGAMI_LEGACY_OCS ||
    Bun.which("ocs", { PATH: env.PATH }) ||
    join(homedir(), ".local", "bin", "ocs");
  if (!isAbsolute(bin)) throw Error("Expected an absolute OCS path");
  const control = h.control ?? serviceControl;
  const old = oldPlan(bin, env, process.platform, h.home),
    next = h.login();
  const pending = join(dir, "migration.pending.json");
  const state = join(dir, "state.json");
  if (!existsSync(dir) && !existsSync(old.path)) return { status: "unused" };
  if (!dry) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const unlock = dry
    ? () => {}
    : acquireLock(pollerPath(env) + ".ensure", {
        ...env,
        OCS_LOCK_TIMEOUT_MS: "30000",
      });
  try {
    const raw = file(state);
    if (raw) {
      const data = JSON.parse(raw);
      if (
        readState(env).watches.some(
          (w) => w.as === "bot" && w.expires > Date.now(),
        )
      )
        throw Error(
          "Active bot watches cannot change identity. Wait for expiration or unwatch them first.",
        );
      if (
        data.v !== 1 ||
        !Array.isArray(data.watches) ||
        data.watches.length !== readState(env).watches.length
      )
        throw Error("Unsupported Lark state. Nothing changed.");
    } else if (raw === "") throw Error("Empty Lark state. Nothing changed.");
    const previous = file(old.path),
      dest = file(next.path),
      active = h.read();
    const saved = file(pending),
      journal: Journal | null = saved ? JSON.parse(saved) : null;
    if (journal && journal.bin !== bin)
      throw Error("Another installation has an unfinished migration");
    if (
      journal &&
      (!journal.backup.startsWith(join(dir, "before-shikigami-")) ||
        !/^before-shikigami-[a-z0-9]+$/i.test(
          journal.backup.slice(dir.length + 1),
        ) ||
        !lstatSync(journal.backup).isDirectory() ||
        (journal.seconds !== null &&
          (!Number.isInteger(journal.seconds) ||
            journal.seconds < 5 ||
            journal.seconds > 3600)))
    )
      throw Error("Invalid migration record");
    const legacy = journal ? journal.login : previous;
    if (previous !== null && previous !== legacy)
      throw Error("The old login item changed during migration");
    if (
      legacy !== null &&
      legacy !== old.content &&
      legacy !== h.legacyContent(old.content)
    )
      throw Error(
        "Custom OCS login item or different OCS_HOME. Refusing to replace it.",
      );
    if (dest !== null && dest !== next.content)
      throw Error(
        "Existing Shikigami login item has a different configuration",
      );
    const ours = active?.code === h.current();
    if (
      ours &&
      active &&
      selfCommand().length === 1 &&
      !validatedProcess(active, selfCommand()[0]!)
    )
      throw Error("Cannot prove current poller identity");
    if (
      active &&
      !ours &&
      !validatedProcess(active, bin) &&
      !validatedProcess(active, selfCommand()[0]!)
    )
      throw Error("Cannot prove poller identity. Nothing stopped.");
    if (!journal && legacy === null && (!active || ours))
      return { status: ours ? "already-running" : "idle", pid: active?.pid, autostart: dest !== null };
    if (!existsSync(bin))
      throw Error("The OCS installation could not be verified");
    const seconds = journal ? journal.seconds : (active?.interval ?? null);
    if (seconds !== null && !larkCliPath(env))
      throw Error("lark-cli unavailable. No changes made.");
    if (dry)
      return {
        status: "planned",
        autostart: legacy !== null || dest !== null,
        interval: seconds,
      };
    const tx: Journal = journal ?? {
      bin,
      login: legacy,
      prior: dest,
      seconds,
      backup: mkdtempSync(join(dir, "before-shikigami-")),
    };
    if (!journal) {
      if (raw !== null) atomicFile(join(tx.backup, "state.json"), raw);
      if (legacy !== null) atomicFile(join(tx.backup, "legacy-login"), legacy);
      atomicFile(pending, JSON.stringify(tx));
    }
    try {
      if (previous !== null) {
        control(old, oldLabel, "disable");
        if (file(old.path) !== previous) throw Error("Login item changed");
        unlinkSync(old.path);
      }
      if (active && !ours) {
        if (previous !== null) await Bun.sleep(150);
        const live = h.read();
        if (live && live.pid !== active.pid)
          throw Error("Poller changed while migrating");
        if (live) {
          if (
            !validatedProcess(live, bin) &&
            !validatedProcess(live, selfCommand()[0]!)
          )
            throw Error("Poller identity changed");
          if (file(pollerPath(env) + ".lock")?.trim() !== String(live.pid))
            throw Error("Poller does not own the lifetime lock");
          process.kill(live.pid, "SIGTERM");
        }
        await waitGone(active.pid, env);
      }
      if (legacy !== null && dest === null) {
        atomicFile(next.path, next.content);
        control(next, "com.leeguooooo.shikigami.lark", "enable");
      }
      if (legacy !== null && dest !== null && journal)
        control(next, "com.leeguooooo.shikigami.lark", "enable");
      const current = h.read();
      if (current && current.code !== h.current())
        throw Error("Unverified replacement poller");
      if (seconds !== null && !current) {
        const own = seconds === LARK_OLD_INTERVAL_S ? LARK_DEFAULT_INTERVAL_S : seconds;
        const pid = await h.start(own),
          check = h.read();
        if (
          !pid ||
          check?.pid !== pid ||
          check.code !== h.current() ||
          check.interval !== own
        )
          throw Error("Shikigami poller did not take ownership");
      }
      renameSync(pending, join(tx.backup, "migration.json"));
      return {
        status: "migrated",
        pid: h.read()?.pid,
        autostart: existsSync(next.path),
        backup: tx.backup,
      };
    } catch (error) {
      // Never revive the old consumer when the replacement might already be serving.
      if (h.read()?.code === h.current()) throw error;
      if (tx.prior === null && file(next.path) === next.content) {
        control(next, "com.leeguooooo.shikigami.lark", "disable");
        unlinkSync(next.path);
      }
      if (legacy !== null) {
        if (!existsSync(old.path)) atomicFile(old.path, legacy);
        if (file(old.path) !== legacy)
          throw Error("Cannot safely restore modified login item");
        control(old, oldLabel, "enable");
      }
      if (seconds !== null && !h.read()) {
        if (legacy !== null && seconds === LARK_OLD_INTERVAL_S)
          control(old, oldLabel, "start");
        else
          spawnDetached(bin, ["lark", "serve", "--interval", String(seconds)], {
            env,
            stdio: "ignore",
          }).unref();
      }
      throw error;
    }
  } finally {
    unlock();
  }
}
