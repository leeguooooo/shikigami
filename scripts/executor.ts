#!/usr/bin/env bun
// Executed by the controller after consuming a bound approval. No shell evaluation.
import { Database } from "bun:sqlite";
import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, isAbsolute } from "node:path";
import { spawnSync } from "node:child_process";
import { actionValid, hash } from "../src/policy.ts";
import { isChatIdOf, platformId } from "../src/platforms/index.ts";
const raw = readFileSync(0, "utf8"),
  p = JSON.parse(raw);
const a = p.action;
if (typeof a?.action !== "string" || a.action !== process.argv[2])
  throw Error("invalid action");
const path = join(homedir(), ".shikigami-executor.json");
const stat = statSync(path);
if (stat.uid !== process.getuid?.() || stat.mode & 0o077)
  throw Error("private catalog required");
const item = JSON.parse(readFileSync(path, "utf8")).find(
  (i: any) =>
    i.digest === hash(raw) && i.project === p.project && i.action === a.action,
);
if (
  !item ||
  !isAbsolute(item.bin) ||
  !Array.isArray(item.args) ||
  !item.args.every((v: any) => typeof v === "string")
)
  throw Error("not registered");
// A direct call, stale catalog entry or second invocation cannot run the command.
const home = process.env.SHIKIGAMI_HOME ?? join(homedir(), ".shikigami");
const cfg = JSON.parse(readFileSync(join(home, "config.json"), "utf8"));
if (cfg.shadow !== false || !cfg.owner) throw Error("disabled");
if (!actionValid(a, (chat) => isChatIdOf(platformId(cfg), chat)))
  throw Error("invalid action");
const db = new Database(join(home, "state.sqlite"), { readwrite: true });
db.exec(
  "CREATE TABLE IF NOT EXISTS executions(id TEXT PRIMARY KEY,started INTEGER,finished INTEGER,ok INTEGER)",
);
const id = hash(raw).slice(0, 32),
  now = Date.now();
const claim = db
  .query(
    `insert or ignore into executions(id,started)
 select a.id,? from approvals a join tasks t on a.task=t.id and a.digest=t.digest
 where a.id=? and a.body=? and a.actor=? and a.used=1 and a.approved>? and a.approved<=?
 and t.state!='cancelled' and not exists(select 1 from control where k='paused' and v='1')`,
  )
  .run(now, id, raw, cfg.owner, now - 600000, now);
if (!claim.changes) throw Error("missing, stale or spent approval");
const args =
  a.action === "external"
    ? ["send-chat", "--chat", a.chat, "--text", a.text]
    : item.args;
const r = spawnSync(item.bin, args, {
  encoding: "utf8",
  timeout: 30000,
  stdio: ["ignore", "pipe", "pipe"],
});
let ok = false;
try {
  ok = r.status === 0 && JSON.parse(r.stdout).ok === true;
} catch {}
db.query("update executions set finished=?,ok=? where id=?").run(
  Date.now(),
  Number(ok),
  id,
);
console.log(JSON.stringify({ ok }));
