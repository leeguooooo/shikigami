import { test, expect } from "bun:test";
import { Service } from "../src/service.ts";
import { User } from "../src/platforms/lark/tasks.ts";
import { snapshot } from "../src/policy.ts";
import { sourceText, reference, images } from "../src/platforms/lark/source.ts";
const cfg = {
  owner: "owner",
  rules: [{ match: "repo", project: "/repo" }],
  lark: "/bin/sh",
  host: "pi",
  worker: "/isolated",
  shadow: false,
};
const task = {
  guid: "task",
  summary: "[Shikigami] repo",
  description: "data",
  members: [{ role: "assignee", type: "user", id: "owner" }],
  status: "todo",
  creator: { id: "owner" },
};
class Fixture extends User {
  sent: string[][] = [];
  comments: any[] = [];
  current = { ...task };
  fail = false;
  override call(...a: string[]) {
    if (a[0] === "api") return { items: this.comments };
    if (a[2] === "list") return { items: [this.current] };
    if (a[2] === "get") return { task: this.current };
    if (this.fail) throw Error("offline");
    this.sent.push(a);
    return { ok: true };
  }
}
function harness(reply: unknown = "Set the port to 8080.") {
  const api = new Fixture(cfg),
    s = new Service(":memory:", cfg, api);
  const launches: string[] = [];
  s.worker = (cmd, ...args) => {
    if (cmd === "capabilities") return { isolated: true, ready: true };
    if (cmd === "spawn") {
      launches.push(args[4]!);
      return { id: args[4] };
    }
    return {
      id: args[0],
      state: cmd === "cancel" ? "cancelled" : "ended",
      residual: false,
      reply: JSON.stringify({
        status: "done",
        kind: "query",
        summary: "fixed",
        reply,
        evidence: { cause: "a", conclusion: "b", source: "link" },
      }),
    };
  };
  const start = {
    id: "comment",
    creator: { id: cfg.owner, type: "user" },
    content: "/start " + snapshot(task).slice(0, 16) + " query",
  };
  return { s, api, launches, start };
}
test("user task to proof and report, duplicate controls and own writebacks ignored", () => {
  const { s, api, launches, start } = harness();
  api.comments = [start, start];
  s.tick();
  expect(launches.length).toBe(1);
  s.tick();
  expect(s.task("task")!.state).toBe("done");
  expect(api.sent.filter((a) => a.includes("+complete"))).toHaveLength(1);
  expect(api.sent.some((a) => a.at(-1)?.endsWith("fixed"))).toBeTrue();
  expect(launches.length).toBe(1);
});
test("pause keeps events, offline notifications persist, task edits invalidate queued work", () => {
  const { s, api, launches, start } = harness();
  api.fail = true;
  api.comments = [start];
  s.set("paused", "1");
  s.tick();
  expect(s.all("select * from queue")).toHaveLength(1);
  expect(s.one("select max(retry) n from outbox")!.n).toBe(1);
  api.current.description = "different";
  s.set("paused", "0");
  s.tick();
  expect(launches).toHaveLength(0);
});
test("shadow is pinned, never emits messages, unrelated contacts cannot launch", () => {
  const { s, api, launches, start } = harness();
  s.cfg = { ...cfg, shadow: true, testTasks: [task.guid] };
  api.comments = [{ ...start, creator: { id: "other", type: "user" } }];
  s.tick();
  expect(api.sent).toHaveLength(0);
  expect(launches).toHaveLength(0);
});
test("polling backs off after 3 days and stops after 30 days", () => {
  const { s, api } = harness();
  s.observe(task);
  for (const days of [4, 31]) {
    s.exec("update tasks set updated=?,poll=0", Date.now() - days * 86400000);
    s.poll();
    const poll = s.task(task.guid)!.poll;
    if (days === 4) expect(poll - Date.now()).toBeGreaterThan(800000);
    else expect(poll).toBe(0);
  }
});
test("source text, images and exact same-chat reference", () => {
  expect(
    sourceText({ card: { title: "Header", content: "<b>Title</b>" } }),
  ).toContain("Title");
  expect(images("img_abcdef img_abcdef")).toEqual(["img_abcdef"]);
  const { api } = harness();
  const ref = {
    message_id: "om_test",
    chat_id: "oc_a",
    sender: { id: "ou_a" },
  };
  const raw = api as User;
  raw.call = () => ({ messages: [ref] });
  expect(
    reference(raw, { reply_to: ref.message_id, chat_id: ref.chat_id }),
  ).toEqual(ref);
  expect(
    reference(raw, { reply_to: ref.message_id, chat_id: "oc_b" }),
  ).toBeUndefined();
});

test("follow-up after completion reuses the verified session and worktree", () => {
  const { s, api, start } = harness();
  api.comments = [start];
  let first = "",
    parent = "";
  s.worker = (cmd, ...args) => {
    if (cmd === "capabilities") return { isolated: true, ready: true };
    if (cmd === "spawn") {
      first = args[4]!;
      return { id: first };
    }
    if (cmd === "resume") {
      parent = args[0]!;
      return { id: args[3] };
    }
    return {
      id: first,
      host: "pi",
      state: "ended",
      session: "owned",
      cwd: "/work",
      residual: false,
      reply: JSON.stringify({
        status: "done",
        kind: "query",
        summary: "ok",
        evidence: { source: "log", cause: "c", conclusion: "b" },
      }),
    };
  };
  s.tick();
  s.tick();
  s.comment(task.guid, {
    ...start,
    id: "next",
    content: start.content.replace("/start", "/continue"),
  });
  s.dispatch();
  expect(parent).toBe(first);
  expect(first).not.toBe("");
});

test("worker unavailable leaves authorized request queued and accepts stop", () => {
  const { s, api, start, launches } = harness();
  api.comments = [start];
  s.worker = () => {
    throw Error("offline");
  };
  s.tick();
  expect(s.get("dispatch")).toBe("waiting_worker");
  expect(s.one("select count(*) n from queue")?.n).toBe(1);
  expect(s.one("select count(*) n from runs")?.n).toBe(0);
  s.exec("update tasks set poll=0");
  api.comments.push({ ...start, id: "stop", content: "/stop" });
  s.tick();
  expect(s.task(task.guid)?.state).toBe("cancelled");
  expect(launches).toHaveLength(0);
});

import { questionProject } from "../src/policy.ts";
test("group answers require project permission for the speaker and the group and run read-only", () => {
  const { s, api } = harness();
  const m = {
    message_id: "om_1234",
    chat_id: "oc_team",
    msg_type: "text",
    content: "[Shikigami] repo 怎样配置？",
    sender: { id: "member", sender_type: "user" },
  };
  const g = {
    id: m.chat_id,
    since: new Date().toISOString(),
    external: false,
    answerProjects: ["/repo"],
  };
  s.cfg = { ...cfg, groups: [g], grants: { member: { "/repo": ["query"] } } };
  expect(questionProject(s.cfg, m)).toBe("/repo");
  expect(questionProject({ ...s.cfg, grants: {} }, m)).toBeUndefined();
  expect(
    questionProject({ ...s.cfg, groups: [{ ...g, external: true }] }, m),
  ).toBeUndefined();
  expect(
    questionProject({ ...s.cfg, groups: [{ ...g, answerProjects: [] }] }, m),
  ).toBeUndefined();
  expect(
    questionProject(s.cfg, { ...m, content: "[Shikigami] repo 请帮忙发布？" }),
  ).toBeUndefined();
  const call = api.call.bind(api);
  api.call = (...args: string[]) =>
    args[1] === "+chat-messages-list"
      ? ({ messages: [m] } as any)
      : args[2] === "list"
        ? ({ items: [] } as any)
        : call(...args);
  const worker = s.worker;
  const received: string[][] = [];
  s.worker = (...args) => {
    received.push(args);
    return worker(...args);
  };
  s.tick();
  s.tick();
  const prompt = received.find(a => a[0] === "spawn")!.at(-1)!;
  expect(prompt).toContain("stop-slop-zh");
  expect(prompt).toContain("chat-style.md");
  expect(api.sent.flat().join(" ")).toContain("Set the port to 8080.");
  expect(api.sent.flat().join(" ")).not.toContain("fixed");
  expect(received.find((a) => a[0] === "spawn")).toContain("--read-only");
  expect(
    api.sent.filter(
      (a) => a.includes("+messages-send") && a.includes(m.chat_id),
    ),
  ).toHaveLength(1);
  expect(
    api.sent.some((a) => a.includes("+create") || a.includes("+comment")),
  ).toBeFalse();
});

import { exportComment } from "../src/platforms/lark/comment-images.ts";
test("user-side comment image upload is scoped to a matching task, cleans up and never guesses between comments", () => {
  const { api } = harness();
  api.comments = [
    { id: "a", content: "[图片]", creator: { type: "user", id: "owner" } },
    { id: "b", content: "[Image]" },
  ];
  const browser = {
    bin: "/bin/chrome-use",
    profile: "test",
    origin: "https://www.larksuite.com",
  };
  const calls: string[] = [];
  const capture = (comment: string) => (args: string[]) => {
    calls.push(args[0]!);
    if (args[0] !== "eval") return "";
    expect(args[1]).toContain("box.dataset.commentId!==target.comment");
    return (
      "SHIKIGAMI_IMAGES=" +
      JSON.stringify({
        task: "task",
        comment,
        pictures: [
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
        ],
      })
    );
  };
  expect(() =>
    exportComment(api, "task", "a", browser, capture("b")),
  ).toThrow();
  expect(calls.at(-1)).toBe("done");
  expect(api.sent).toHaveLength(0);
  expect(exportComment(api, "task", "a", browser, capture("a"))).toBe(1);
  expect(api.sent[0]).toEqual([
    "task",
    "+upload-attachment",
    "--resource-id",
    "task",
    "--file",
    "comment-a-1.png",
  ]);
  expect(calls.at(-1)).toBe("done");
});
import { TaskNotFound } from "../src/platforms/types.ts";
test("unavailable tasks do not block other work or trigger replays, connection loss is not deletion", () => {
  const { s, api, start } = harness();
  const old = { ...task, guid: "missing" };
  s.observe(old);
  s.comment(old.guid, {
    ...start,
    id: "old-start",
    content: "/start " + snapshot(old).slice(0, 16) + " query",
  });
  const get = api.task.bind(api);
  api.task = (id: string) => {
    if (id === old.guid) throw Error("offline");
    return get(id);
  };
  expect(() => s.poll()).toThrow("offline");
  expect(s.task(old.guid)?.state).toBe("queued");
  api.task = (id: string) => {
    if (id === old.guid) throw new TaskNotFound();
    return get(id);
  };
  api.comments = [start];
  s.exec("update tasks set poll=0");
  s.tick();
  expect(s.task(old.guid)?.state).toBe("cancelled");
  expect(s.task(task.guid)?.state).toBe("running");
  expect(s.all("select * from queue where task=?", old.guid)).toHaveLength(0);
});

for (const [description, reply, state] of [
  ["explicit silence", null, "done"],
  ["invalid draft", {}, "blocked"],
  ["owner stepped in", "Try 8080", "blocked"],
  ["question edited", "Try 8080", "blocked"],
  ["checker unavailable", "改成 8080", "blocked"],
] as const) {
  test("group reply withheld: " + description, () => {
    const { s, api } = harness(reply);
    const m = { message_id: "om_q", chat_id: "oc_team", msg_type: "text",
      content: "[Shikigami] repo how?", sender: { id: "member", sender_type: "user" } };
    s.cfg = { ...cfg, groups: [{ id: m.chat_id, since: new Date().toISOString(),
      external: false, answerProjects: ["/repo"] }], grants: { member: { "/repo": ["query"] } } };
    const messages = [m];
    api.listChat = () => messages;
    const old = process.env.OCS_STOP_SLOP;
    try {
      if (description === "checker unavailable") process.env.OCS_STOP_SLOP = "off";
      s.tick();
      if (description === "owner stepped in")
        messages.push({ ...m, message_id: "om_new", sender: { ...m.sender, id: cfg.owner } });
      if (description === "question edited") m.content += " updated";
      s.tick();
      expect(s.task("question:om_q")?.state).toBe(state);
      expect(api.sent.some(a => a.includes("+messages-send") && a.includes(m.chat_id))).toBeFalse();
    } finally {
      if (old === undefined) delete process.env.OCS_STOP_SLOP;
      else process.env.OCS_STOP_SLOP = old;
    }
  });
}
