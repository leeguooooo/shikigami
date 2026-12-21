#!/usr/bin/env bun
// Run on the original machine only. No service changes or remote writes.
import { homedir } from "node:os";
import { join } from "node:path";
import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { User } from "../src/platforms/lark/tasks.ts";
import { TaskNotFound } from "../src/platforms/types.ts";
import {
  describeTask,
  groupHistory,
  lockCount,
  readState,
  worktrees,
} from "../src/migration.ts";
process.umask(0o077);
const root = join(homedir(), ".aamp"),
  home = process.env.SHIKIGAMI_HOME ?? join(homedir(), ".shikigami");
const config = JSON.parse(readFileSync(join(home, "config.json"), "utf8"));
const api = new User(config);
api.check();
const states = Array.from(
  new Bun.Glob(
    "feishu-task-agent/runtime-v1/bindings/*/feishu-bridge/task-runtime/instances/*/task/state.json",
  ).scanSync({ cwd: root }),
)
  .map((name) => ({ path: join(root, name), ...readState(join(root, name)) }))
  .filter(
    (s) =>
      config.agentId && s.state.agentRegistration?.appId === config.agentId,
  );
if (states.length !== 1)
  throw Error("Need exactly one matching legacy binding");
const source = states[0]!;
const before = lockCount(root);
const groups = groupHistory(source.state);
const messages = readFileSync(join(root, "local-hub", "emails.ndjson"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const rules = JSON.parse(
  readFileSync(join(root, "feishu-task-agent/project-rules.json"), "utf8"),
).rules;
const listed = new Map(
  [...api.list("items", "task", "tasks", "list", "--page-size", "100")].map(
    (t) => [t.guid, t],
  ),
);
const tasks: Array<ReturnType<typeof describeTask> & { lookup?: string }> = [];
const projects = new Map();
for (const [id, history] of groups) {
  let current = listed.get(id);
  let lookup = "listed";
  if (!current) {
    try {
      current = api.task(id);
      lookup = "detail";
    } catch (error) {
      lookup =
        error instanceof TaskNotFound ? "unavailable-1470404" : "unknown";
      current = null;
    }
  }
  const task = describeTask(
    id,
    history,
    current,
    messages,
    rules,
    config.agentId,
  );
  if (task.status !== "closed" && task.project && !projects.has(task.project))
    projects.set(task.project, worktrees(task.project));
  tasks.push({ ...task, lookup });
}
api.check();
const after = lockCount(root);
const changed = source.hash !== readState(source.path).hash;
const summary = {
  at: new Date().toISOString(),
  before,
  after,
  changed,
  executions: Object.keys(source.state.tasks).length,
  unique: tasks.length,
  states: Object.fromEntries(
    ["closed", "reassigned", "pending", "review", "unverified"].map((k) => [
      k,
      tasks.filter((t) => t.status === k).length,
    ]),
  ),
  unavailable: tasks.filter((t) => t.lookup === "unavailable-1470404").length,
  missingResults: tasks.flatMap((t) => t.runs).filter((r) => !r.resultAvailable)
    .length,
  openProjects: projects.size,
  unresolvedTrees: [...projects.values()].filter((v) => !v).length,
};
const dir = join(home, "migration");
mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = join(dir, "inventory-" + Date.now() + ".json");
const temp = join(dir, randomUUID());
writeFileSync(
  temp,
  JSON.stringify({
    summary,
    sourceHash: source.hash,
    trees: Object.fromEntries(projects),
    tasks,
  }),
  { mode: 0o600, flag: "wx" },
);
renameSync(temp, file);
console.log(JSON.stringify({ summary, file }));
if (
  before ||
  after ||
  changed ||
  summary.states.unverified ||
  summary.unresolvedTrees
)
  process.exitCode = 2;
