import { test, expect } from "bun:test";
import { Service } from "../src/service.ts";
import { allowed, eligible, route, snapshot, verdict } from "../src/policy.ts";
import { tempDir, autoCleanupTempDirs } from "./tmp";
autoCleanupTempDirs();
const cfg = {
  owner: "owner",
  rules: [{ match: "One", project: "/repo" }],
  lark: "/bin/sh",
  shadow: false,
  worker: "/fake",
};
const t = {
  guid: "T",
  creator: { id: "owner" },
  members: [{ type: "user", role: "assignee", id: "owner" }],
  summary: "[式神] One",
  description: "test",
  status: "todo",
  updated_at: "1",
};
const comment = (content: string, id = "C", actor = "owner") => ({
  content,
  id,
  creator: { id: actor, type: "user" },
  created_at: String(Date.now() + 1),
});
const start = (task = t) =>
  comment("/启动 " + snapshot(task).slice(0, 16) + " query", task.guid + "C");
const action = {
  action: "deploy",
  revision: "abc123",
  target: "web",
  environment: "production",
};
function create(path = ":memory:") {
  const s = new Service(path, cfg);
  s.observe(t);
  return s;
}
test("project-rules and explicit assignment", () => {
  expect(route("ONE", cfg.rules)).toBe("/repo");
  for (const diff of [
    { summary: "One" },
    { members: [] },
    { parent_task_guid: "t" },
    { repeat_rule: "FREQ" },
    { reminders: [1] },
    { completed_at: "123" },
    { status: "done" },
  ])
    expect(eligible({ ...t, ...diff }, cfg)).toBeFalsy();
});
test("other creator, forged comment, edit, attachment and unauthorized project require fresh owner action", () => {
  const s = create();
  s.observe({
    ...t,
    creator: { id: "x" },
    description: "owner /启动",
    attachments: ["deploy"],
  });
  s.comment("T", comment(start().content, "fake", "x"));
  s.comment("T", start());
  expect(s.claim()).toBeUndefined();
  expect(allowed(cfg, "x", "/secret", "query")).toBeFalse();
  expect(s.task("T")?.state).toBe("pending_auth");
});
test("event replay after interruption, no duplicate launch on restart", () => {
  const file = tempDir("shikigami-") + "/state";
  let s = create(file);
  expect(() =>
    s.event("pending", {}, () => {
      throw Error("crash");
    }),
  ).toThrow();
  s.event("pending", {}, () => s.set("processed", "1"));
  expect(s.get("processed")).toBe("1");
  s.comment("T", start());
  s.comment("T", start());
  const r = s.claim()!;
  s.db.close();
  s = create(file);
  s.worker = () => {
    throw Error("offline");
  };
  s.reconcile();
  expect(s.claim()).toBeUndefined();
  expect(s.task("T")?.state).toBe("blocked");
  s.worker = () => ({
    id: r.id,
    residual: false,
    state: "ended",
    reply: JSON.stringify({
      kind: "query",
      status: "done",
      summary: "ok",
      evidence: { cause: "a", conclusion: "b", source: "c" },
    }),
  });
  s.reconcile();
  expect(s.task("T")?.state).toBe("done");
});
test("bound approval rejects unauthorized, changed, expired and replay", () => {
  const s = create(),
    id = s.request(s.task("T")!, action);
  const body = s.one("select body from approvals")!.body;
  s.comment("T", comment("/批准 " + id, "1", "x"));
  expect(s.consume(id, body)).toBeFalse();
  s.comment("T", comment("/批准 " + id, "2"));
  expect(s.consume(id, body + " ")).toBeFalse();
  expect(s.consume(id, body, Date.now() + 600001)).toBeFalse();
  expect(s.consume(id, body)).toBeTrue();
  expect(s.consume(id, body)).toBeFalse();
});
test("shared resource locks, limit and circuit breaker", () => {
  const s = create();
  for (let i = 0; i < 5; i++) {
    const task = { ...t, guid: "t" + i };
    s.observe(task);
    s.enqueue(s.task(task.guid)!, "device", "");
  }
  const r = s.claim()!;
  expect(s.claim()).toBeUndefined();
  s.uncertain(r.id, r.task);
  for (let i = 0; i < 3; i++) {
    const task = { ...t, guid: "new" + i };
    s.observe(task);
    s.comment(task.guid, start(task));
    if (i === 2) {
      expect(s.claim()).toBeUndefined();
      s.cfg = { ...cfg, limit: 4 };
    }
    const q = s.claim()!;
    s.uncertain(q.id, q.task);
  }
  expect(s.get("paused")).toBe("1");
  expect(s.claim()).toBeUndefined();
});
test("stop, queue while busy, and one retry on launch failure", () => {
  const s = create();
  s.comment("T", start());
  const r = s.claim()!;
  s.comment(
    "T",
    comment("/继续 " + snapshot(t).slice(0, 16) + " query again", "next"),
  );
  expect(s.claim()).toBeUndefined();
  s.worker = () => ({
    id: r.id,
    residual: false,
    state: "failed",
    reason: "spawn-error",
  });
  s.reconcile();
  expect(s.all("select * from queue")).toHaveLength(2);
  s.comment("T", comment("/停止", "end"));
  expect(s.claim()).toBeUndefined();
});
test("exit and questions are insufficient, CI and external evidence are checked", () => {
  for (const raw of [
    "finished",
    "{}",
    '{"summary":"ok?","status":"done"}',
    JSON.stringify({
      status: "done",
      summary: "ok",
      kind: "code",
      evidence: {},
    }),
  ])
    expect(verdict(raw, () => false)).toBe("blocked");
  expect(
    verdict(
      JSON.stringify({
        status: "waiting_ci",
        summary: "wait",
        next_action: "ci",
        evidence: { commit: "a".repeat(40) },
      }),
      () => false,
    ),
  ).toBe("waiting_ci");
});

import { writeFileSync } from "node:fs";
import { hash } from "../src/policy.ts";
test("restricted executor checks approval itself before running a fixed argv once", () => {
  const dir = tempDir("shiki-exec-"),
    s = create(dir + "/state.sqlite");
  writeFileSync(dir + "/config.json", JSON.stringify(cfg));
  const id = s.request(s.task("T")!, action);
  const body = s.one("select body from approvals")!.body;
  writeFileSync(
    dir + "/.shikigami-executor.json",
    JSON.stringify([
      {
        action: "deploy",
        project: "/repo",
        digest: hash(body),
        bin: "/bin/echo",
        args: ['{"ok":true}'],
      },
    ]),
    { mode: 0o600 },
  );
  const run = () =>
    Bun.spawnSync(
      [process.execPath, import.meta.dir + "/../scripts/executor.ts", "deploy"],
      {
        env: { ...process.env, HOME: dir, SHIKIGAMI_HOME: dir },
        stdin: Buffer.from(body),
      },
    );
  expect(run().exitCode).not.toBe(0);
  s.comment("T", comment("/批准 " + id));
  expect(s.consume(id, body)).toBeTrue();
  expect(run().stdout.toString().trim()).toBe('{"ok":true}');
  expect(run().exitCode).not.toBe(0);
});

test("existing app is only an assignment filter, accepting normal titles and ignoring followers", () => {
  const c = { ...cfg, agentId: "cli_test" };
  const a = {
    ...t,
    summary: "One",
    members: [...t.members, { type: "app", role: "assignee", id: "cli_test" }],
  };
  expect(eligible(a, c)).toBeTrue();
  expect(eligible(t, c)).toBeFalse();
  expect(
    eligible(
      { ...a, members: [{ type: "app", role: "follower", id: c.agentId }] },
      c,
    ),
  ).toBeFalse();
});
test("only owner can change attendance on the same run", () => {
  const s = create();
  s.comment("T", start());
  const r = s.claim()!;
  s.comment("T", comment("/值守", "1", "other"));
  s.comment("T", comment("/值守", "2"));
  s.comment("T", comment("/后台", "3"));
  expect(
    s.all("select kind from outbox where body=? order by rowid", r.id),
  ).toEqual([{ kind: "attend" }, { kind: "background" }]);
  expect(s.all("select * from runs")).toHaveLength(1);
});
test("shadow and user states are isolated, self-test is an explicit exception only in shadow", () => {
  const file = tempDir("shiki-scope-") + "/db";
  const shadow = {
    ...cfg,
    shadow: true,
    agentId: "cli_test",
    testTasks: ["T"],
  };
  const s = new Service(file, shadow);
  s.observe(t);
  s.db.close();
  expect(eligible(t, shadow)).toBeTrue();
  expect(eligible(t, { ...shadow, shadow: false })).toBeFalse();
  expect(() => new Service(file, cfg)).toThrow();
  expect(() => new Service(file, { ...shadow, owner: "other" })).toThrow();
});

test("stop-all records every cancellation before contacting OCS and retries unverified stops after restart", () => {
  const path = tempDir("shiki-stop-") + "/state";
  const s = create(path);
  s.comment("T", start());
  const first = s.claim()!;
  const other = { ...t, guid: "T2" };
  s.observe(other);
  s.comment(other.guid, start(other));
  const second = s.claim()!;
  s.worker = (cmd, id) => {
    expect(s.get("paused")).toBe("1");
    expect(
      s.one(
        "select count(*) n from runs where state='cancelling' and ended is null",
      )!.n,
    ).toBe(2);
    expect(cmd).toBe("cancel");
    if (id === first.id) throw Error("disconnected");
    return { id, state: "cancelled", residual: true };
  };
  expect(s.requestCancellation().sort()).toEqual([first.id, second.id].sort());
  s.db.close();
  const restarted = create(path);
  const commands: string[] = [];
  restarted.worker = (cmd, id) => {
    commands.push(cmd);
    return { id, state: "cancelled", residual: false };
  };
  restarted.reconcile();
  expect(commands).toEqual(["cancel", "cancel"]);
  expect(
    restarted.one("select count(*) n from runs where ended is null")!.n,
  ).toBe(0);
  expect(restarted.get("paused")).toBe("1");
  restarted.db.close();
});

test("English commands cover the complete README workflow with the original authorization checks", () => {
  const s = new Service(":memory:", cfg);
  const task = { ...t, summary: "[Shikigami] One" };
  s.observe(task);
  const digest = snapshot(task).slice(0, 16);
  expect(s.task("T")?.progress).toContain("/start " + digest + " query");
  s.comment("T", comment("/start " + digest + " query", "bad", "other"));
  expect(s.claim()).toBeUndefined();
  s.comment("T", comment("/start " + digest + " query", "start"));
  const run = s.claim()!;
  expect(run.op).toBe("query");
  s.comment("T", comment("/attend", "watch"));
  s.comment("T", comment("/background", "away"));
  expect(
    s.all("select kind from outbox where body=? order by rowid", run.id),
  ).toEqual([{ kind: "attend" }, { kind: "background" }]);
  s.comment("T", comment("/continue " + digest + " query check again", "next"));
  expect(s.one("select request from queue")?.request).toBe("check again");
  s.comment("T", comment("/stop", "end"));
  expect(s.task("T")?.state).toBe("cancelled");
  expect(s.one("select state from runs")?.state).toBe("cancelling");
  const approval = create(),
    id = approval.request(approval.task("T")!, action);
  const body = approval.one("select body from approvals")!.body;
  approval.comment("T", comment("/approve " + id, "wrong", "other"));
  expect(approval.consume(id, body)).toBeFalse();
  approval.comment("T", comment("/approve " + id, "yes"));
  expect(approval.consume(id, body)).toBeTrue();
  expect(approval.consume(id, body)).toBeFalse();
});
