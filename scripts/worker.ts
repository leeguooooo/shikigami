#!/usr/bin/env bun
import { fingerprint, modelCheck } from "./readiness.ts";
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
const separator = args.indexOf("--");
const readOnly = separator > 0 && args[separator - 1] === "--read-only";
if (readOnly) args.splice(separator - 1, 1);
const root = join(base, ".shikigami", "sandbox");
const runner = join(import.meta.dir, "isolated.ts");
const env = {
  HOME: base,
  PATH: cfg.path,
  OCS_HOME: join(base, ".shikigami", "ocs"),
  OCS_MANAGED_RUNNER: runner,
  OCS_MANAGED_READ_ONLY: readOnly || cmd === "check-model" ? "1" : "0",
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
function proof(host: string) {
  if (
    !["codex", "claude", "pi"].includes(host) ||
    !Object.hasOwn(cfg.hosts, host)
  )
    throw Error("Unconfigured host");
  return modelCheck(
    join(base, ".shikigami"),
    fingerprint(settings, host, [
      cfg.ocs,
      cfg.hosts[host],
      runner,
      import.meta.filename,
    ]),
  );
}
if (cmd === "check-model") {
  const host = args[0] ?? "codex";
  const status = proof(host);
  const old = status.read();
  if (old?.state === "pending") {
    const result = JSON.parse(run(cfg.ocs, ["result", old.id]));
    console.log(
      JSON.stringify({ id: old.id, host, state: status.observe(result) }),
    );
  } else if (status.verified())
    console.log(
      JSON.stringify({ host, state: "verified", at: status.verified() }),
    );
  else {
    const isolation = JSON.parse(run(runner, ["probe"], probe));
    if (isolation.isolated !== true) throw Error("Isolation failed");
    const { id, challenge } = status.start();
    const dir = join(root, id);
    mkdirSync(dir, { mode: 0o700 });
    run(cfg.git, ["init", "--quiet"], dir);
    const prompt =
      "Connectivity check only. Do not call any tools, access files, or delegate. Reply with exactly this value and nothing else: " +
      challenge;
    const result = JSON.parse(
      run(cfg.ocs, [
        "spawn",
        dir,
        "--host",
        host,
        "--via",
        "headless",
        "--run-id",
        id,
        "--",
        prompt,
      ]),
    );
    console.log(JSON.stringify({ id, host, state: status.observe(result) }));
  }
} else if (cmd === "capabilities") {
  const check = JSON.parse(run(runner, ["probe"], probe));
  const cap = JSON.parse(run(cfg.ocs, ["capabilities"]));
  const verifiedAt = Object.fromEntries(
    Object.keys(cfg.hosts).map((h) => [h, proof(h).verified()]),
  );
  console.log(
    JSON.stringify({
      ...cap,
      ...check,
      hosts: Object.keys(cfg.hosts),
      verifiedAt,
      ready: cfg.projects.length > 0 && !!verifiedAt[args[0] ?? "codex"],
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
    !proof(parent.host).verified() ||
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
      base,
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
    !proof(host).verified() ||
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
      base,
    ),
  );
} else if (
  ["cancel", "result", "status", "attend", "background"].includes(cmd!) &&
  args.length === 1 &&
  /^[a-f0-9-]{36}$/.test(args[0]!)
) {
  console.log(run(cfg.ocs, [cmd!, args[0]!]));
} else throw Error("invalid operation");
