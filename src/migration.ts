import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { route, type Rule } from "./policy.ts";

type RecordData = Record<string, any>;
export function groupHistory(state: RecordData) {
  const groups = new Map<string, RecordData[]>();
  for (const row of Object.values(state.tasks) as RecordData[]) {
    if (!/^[a-zA-Z0-9_-]+$/.test(row.taskGuid) || !row.aampTaskId)
      throw Error("Malformed legacy task");
    const group = groups.get(row.taskGuid) ?? [];
    group.push(row);
    groups.set(row.taskGuid, group);
  }
  for (const group of groups.values())
    group.sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));
  return groups;
}

export function worktrees(project: string) {
  if (!existsSync(project)) return null;
  // Only read operator-configured repositories. Never run git against a path from task text.
  const result = spawnSync(
    "/usr/bin/git",
    ["-C", project, "worktree", "list", "--porcelain", "-z"],
    {
      env: {
        PATH: "/usr/bin:/bin",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_OPTIONAL_LOCKS: "0",
      },
      encoding: "utf8",
      timeout: 5000,
    },
  );
  if (result.status !== 0) return null;
  return result.stdout
    .split("\0\0")
    .filter(Boolean)
    .map((record) => {
      const fields = record
        .split("\0")
        .map((line) => [
          line.split(" ")[0]!,
          line.slice(line.indexOf(" ") + 1),
        ]);
      const { worktree, HEAD, branch } = Object.fromEntries(fields);
      return { worktree, HEAD, branch };
    });
}

export function describeTask(
  id: string,
  rows: RecordData[],
  current: RecordData | null,
  messages: RecordData[],
  rules: Rule[],
  agent: string,
) {
  const latest = rows.at(-1)!;
  const project = current
    ? route(current.summary + "\n" + (current.description ?? ""), rules)
    : null;
  const status =
    !current || current.guid !== id
      ? "unverified"
      : current.status === "done" || Number(current.completed_at) > 0
        ? "closed"
        : !current.members?.some(
              (m: any) =>
                m.type === "app" && m.role === "assignee" && m.id === agent,
            )
          ? "reassigned"
          : latest.status === "help_needed" ||
              latest.reportedExecutionState === "BLOCKED"
            ? "pending"
            : "review";
  const runs = rows.map((row) => {
    const records = messages
      .filter(
        (m) =>
          m.taskId === row.aampTaskId &&
          ["task.dispatch", "task.result", "task.cancel"].includes(m.intent),
      )
      .map(({ intent, text, receivedAt, messageId }) => ({
        intent,
        text,
        receivedAt,
        messageId,
      }));
    const history = [
      ...(row.streamStepTexts ?? []),
      ...records.map((r) => r.text),
    ].join("\n");
    return {
      id: row.aampTaskId,
      execution: row.executionId,
      state: row.status,
      reported: row.reportedExecutionState,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      steps: row.streamStepTexts ?? [],
      error: row.lastError,
      records,
      revisionMentions: [
        ...new Set(history.match(/\b[0-9a-f]{7,40}\b/g) ?? []),
      ],
      worktreeMentions: history
        .split("\n")
        .filter((l) => /worktree|工作树/i.test(l)),
      resultAvailable: records.some((r) => r.intent === "task.result"),
    };
  });
  return { id, status, project, current, runs };
}

export function lockCount(root: string) {
  const dir = join(root, "acp-bridge", "task-locks");
  if (!statSync(dir).isDirectory()) throw Error("No legacy lock directory");
  return readdirSync(dir).length;
}
export function readState(path: string) {
  const raw = readFileSync(path);
  return {
    hash: createHash("sha256").update(raw).digest("hex"),
    state: JSON.parse(raw.toString()),
  };
}
