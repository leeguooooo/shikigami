#!/usr/bin/env bun
// Installed only on the trusted verification host. Paths and check names are operator-owned.
import { readFileSync, statSync } from "node:fs";
import { join, isAbsolute } from "node:path";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
const [kind, project, raw] = process.argv.slice(2);
const cfg = JSON.parse(
  readFileSync(join(homedir(), ".shikigami-evidence.json"), "utf8"),
)[project!];
const e = JSON.parse(raw!);
function inspect(command: string, args: string[]) {
  if (!isAbsolute(command)) throw Error("absolute executable required");
  const r = spawnSync(command, args, {
    cwd: project,
    encoding: "utf8",
    timeout: 15000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (r.status !== 0) throw Error("verification unavailable");
  return r.stdout.trim();
}
function verify() {
  if (!cfg || !e) return false;
  if (kind === "device") {
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|log)$/.test(e.attachment) || !e.device)
      return false;
    const file = join(cfg.artifacts, e.attachment);
    return (
      statSync(file).isFile() &&
      statSync(file).size > 0 &&
      e.device === cfg.device &&
      e.accepted === true
    );
  }
  if (kind === "pr") {
    if (!Number.isSafeInteger(e.pr) || e.pr < 1) return false;
    const pr = JSON.parse(
      inspect(cfg.gh, [
        "pr",
        "view",
        String(e.pr),
        "-R",
        cfg.repo,
        "--json",
        "number,url,headRefOid,state",
      ]),
    );
    return (
      pr.number === e.pr &&
      pr.url === e.url &&
      pr.headRefOid === e.commit &&
      pr.state !== "CLOSED"
    );
  }
  if (!/^[a-f0-9]{40}$/.test(e.commit)) return false;
  if (kind === "deploy-test") {
    if (!Number.isSafeInteger(e.build) || e.build < 1) return false;
    const build = JSON.parse(inspect(cfg.jenkins, [cfg.job, String(e.build)]));
    return (
      build.result === "SUCCESS" &&
      build.environment === "test" &&
      build.revision === e.commit &&
      build.deployed === e.commit &&
      build.verified === true
    );
  }
  if (
    kind !== "code" ||
    !cfg.checks?.length ||
    inspect(cfg.git, ["rev-parse", "--verify", e.commit + "^{commit}"]) !==
      e.commit
  )
    return false;
  const data = JSON.parse(
    inspect(cfg.gh, [
      "api",
      "repos/" + cfg.repo + "/commits/" + e.commit + "/check-runs?per_page=100",
    ]),
  );
  return cfg.checks.every((name: string) =>
    data.check_runs.some(
      (r: any) =>
        r.name === name &&
        r.head_sha === e.commit &&
        r.conclusion === "success",
    ),
  );
}
console.log(JSON.stringify({ verified: verify() }));
