#!/usr/bin/env bun
import { homedir } from "node:os";
import {
  readFileSync,
  statSync,
  realpathSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { join, isAbsolute } from "node:path";
import { spawnSync } from "node:child_process";
const base = homedir(),
  settings = join(base, ".shikigami-worker.json");
if (statSync(settings).mode & 0o077)
  throw Error("worker settings must be private");
const cfg = JSON.parse(readFileSync(settings, "utf8"));
const [cmd, ...args] = process.argv.slice(2);
const root = join(base, ".shikigami", "sandbox");
const runner = join(import.meta.dir, "isolated.ts");
const env = {
  HOME: base,
  PATH: cfg.path,
  OCS_HOME: join(base, ".shikigami", "ocs"),
  OCS_MANAGED_RUNNER: runner,
  OCS_NO_UPDATE_CHECK: "1",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
};
function run(bin: string, args: string[], cwd = base) {
  const r = spawnSync(bin, args, {
    cwd,
    env,
    encoding: "utf8",
    timeout: 30000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (r.status !== 0) throw Error("worker command failed: " + bin);
  return r.stdout.trim();
}
if (!isAbsolute(cfg.ocs) || !isAbsolute(cfg.git) || process.getuid?.() === 0)
  throw Error("invalid worker configuration");
const probe = join(root, "probe");
mkdirSync(probe, { recursive: true, mode: 0o700 });
if (realpathSync(probe) !== probe) throw Error("untrusted worktree");
if (cmd === "capabilities") {
  const check = JSON.parse(run(runner, ["probe"], probe));
  const cap = JSON.parse(run(cfg.ocs, ["capabilities"]));
  console.log(
    JSON.stringify({
      ...cap,
      ...check,
      hosts: Object.keys(cfg.hosts),
      ready:
        !!cfg.proxyPort && cfg.projects.length > 0 && cfg.modelReady === true,
      isolated: cap.managed === true && check.isolated === true,
    }),
  );
} else if (cmd === "resume") {
  const [prior, project, flag, id, sep, prompt] = args;
  if (
    !prior ||
    !project ||
    !cfg.projects.includes(realpathSync(project)) ||
    !id ||
    ![prior, id].every((v) => /^[a-f0-9-]{36}$/.test(v)) ||
    flag !== "--run-id" ||
    sep !== "--" ||
    !prompt
  )
    throw Error("invalid continuation");
  const parent = JSON.parse(run(cfg.ocs, ["result", prior]));
  if (
    parent.id !== prior ||
    !parent.session ||
    parent.state !== "ended" ||
    !Object.hasOwn(cfg.hosts, parent.host) ||
    !realpathSync(parent.cwd).startsWith(root + "/")
  )
    throw Error("unverified session");
  console.log(
    run(
      cfg.ocs,
      [
        "resume",
        prior,
        "--via",
        cfg.via ?? "auto",
        "--run-id",
        id,
        "--",
        prompt,
      ],
      parent.cwd,
    ),
  );
} else if (cmd === "spawn") {
  const [project, h, host, flag, id, sep, prompt] = args;
  if (
    !project ||
    !cfg.projects.includes(realpathSync(project)) ||
    h !== "--host" ||
    !host ||
    !Object.hasOwn(cfg.hosts, host) ||
    flag !== "--run-id" ||
    !id ||
    !/^[a-f0-9-]{36}$/.test(id) ||
    sep !== "--" ||
    !prompt
  )
    throw Error("invalid run");
  const dir = join(root, id);
  if (!existsSync(dir)) {
    // A private local clone keeps Git metadata and worktree permissions within this task.
    run(
      cfg.git,
      [
        "clone",
        "--no-local",
        "--no-hardlinks",
        "--",
        realpathSync(project),
        dir,
      ],
      root,
    );
    run(cfg.git, ["remote", "remove", "origin"], dir);
    run(cfg.git, ["checkout", "--detach", "HEAD"], dir);
  }
  if (realpathSync(dir) !== dir) throw Error("untrusted worktree");
  console.log(
    run(
      cfg.ocs,
      ["spawn", dir, "--via", cfg.via ?? "auto", ...args.slice(1)],
      dir,
    ),
  );
} else if (
  ["cancel", "result", "status", "attend", "background"].includes(cmd!) &&
  args.length === 1 &&
  /^[a-f0-9-]{36}$/.test(args[0]!)
) {
  console.log(run(cfg.ocs, [cmd!, args[0]!]));
} else throw Error("invalid operation");
