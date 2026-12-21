import { expect, test } from "bun:test";
import { describeTask, groupHistory } from "../src/migration.ts";
test("legacy inventory groups runs, honors live completion and never guesses inaccessible state", () => {
  const task = {
    taskGuid: "t",
    aampTaskId: "r",
    updatedAt: "2026-01-02",
    status: "help_needed",
    streamStepTexts: ["worktree at /tmp/a on abc1234"],
  };
  const groups = groupHistory({
    tasks: {
      new: task,
      old: {
        ...task,
        aampTaskId: "old",
        updatedAt: "2026-01-01",
        status: "dispatching",
      },
    },
  });
  const rows = groups.get("t")!;
  expect(rows.map((r) => r.aampTaskId)).toEqual(["old", "r"]);
  const check = (current: any) =>
    describeTask(
      "t",
      rows,
      current,
      [{ taskId: "r", intent: "task.result", text: "waiting" }],
      [{ match: "One", project: "/repo" }],
      "app",
    );
  expect(check(null).status).toBe("unverified");
  expect(check({ guid: "t", status: "done" }).status).toBe("closed");
  expect(check({ guid: "t", status: "todo", members: [] }).status).toBe(
    "reassigned",
  );
  const pending = check({
    guid: "t",
    summary: "One",
    status: "todo",
    members: [{ type: "app", role: "assignee", id: "app" }],
  });
  expect(pending.status).toBe("pending");
  expect(pending.runs[1]?.revisionMentions).toEqual(["abc1234"]);
  expect(pending.runs[1]?.worktreeMentions).toHaveLength(1);
  expect(pending.runs[0]?.resultAvailable).toBe(false);
});
