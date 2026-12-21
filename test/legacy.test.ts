// Upgrading must not replay anything. test/fixtures/legacy was written by the code before src/platforms
// existed (commit 113be43): a finished task in state.sqlite and a Lark watch that has already woken its agent.
import { expect, test } from "bun:test";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Service } from "../src/service.ts";
import { User } from "../src/platforms/lark/tasks.ts";
import { snapshot } from "../src/policy.ts";
import { pollOnce, readState } from "../src/wake.ts";
import { tempDir, autoCleanupTempDirs } from "./tmp";

autoCleanupTempDirs();
const FIXTURE = join(import.meta.dir, "fixtures", "legacy");
const cfg = { owner: "owner", rules: [{ match: "repo", project: "/repo" }], lark: "/bin/sh", host: "pi", worker: "/isolated", shadow: false };
const task = { guid: "task", summary: "[式神] repo", description: "data", members: [{ role: "assignee", type: "user", id: "owner" }], status: "todo", creator: { id: "owner" }, updated_at: "1" };

test("the task digest is the one the old code computed", () => {
  expect(snapshot(task)).toBe("fc193619f955ee485796a0d6b1f740f0c5b38647b1a8b9aad40ca9ee27fa8ab6");
});

test("an old state.sqlite opens as Lark and nothing is sent again", () => {
  const dir = tempDir("legacy-");
  cpSync(FIXTURE, dir, { recursive: true });
  class Fixture extends User {
    sent: string[][] = [];
    override call(...a: string[]): any {
      if (a[0] === "api") return { items: [{ id: "comment", creator: { id: "owner", type: "user" }, content: "/启动 " + snapshot(task).slice(0, 16) + " query" }] };
      if (a[2] === "list") return { items: [task] };
      if (a[2] === "get") return { task };
      this.sent.push(a);
      return { ok: true };
    }
  }
  const api = new Fixture(cfg);
  const s = new Service(join(dir, "state.sqlite"), cfg, api);
  s.worker = ((cmd: string) => (cmd === "capabilities" ? { isolated: true, ready: true } : { id: "none" })) as any;
  const before = { outbox: s.all("select * from outbox").length, events: s.all("select * from events").length, runs: s.all("select * from runs").length };
  s.exec("update tasks set poll=0");
  s.tick();
  s.tick();
  expect(s.get("platform")).toBe("lark");
  expect(s.task("task")?.state).toBe("done");
  expect(api.sent).toEqual([]);
  expect({ outbox: s.all("select * from outbox").length, events: s.all("select * from events").length, runs: s.all("select * from runs").length }).toEqual(before);
  expect(() => new Service(join(dir, "state.sqlite"), { ...cfg, platform: "fake" }, api)).toThrow("separate SHIKIGAMI_HOME for each platform");
});

test("an old Lark state.json keeps its watch and does not wake again", async () => {
  const dir = tempDir("legacy-ocs-");
  cpSync(join(FIXTURE, "ocs"), dir, { recursive: true });
  const file = join(dir, "lark", "state.json");
  const raw = JSON.parse(readFileSync(file, "utf8"));
  for (const w of raw.watches) w.expires = Date.now() + 86_400_000; // the fixture's watch would expire as time passes
  writeFileSync(file, JSON.stringify(raw));
  const env = { OCS_HOME: dir };
  expect(readState(env).watches.map((w) => w.id)).toEqual(["om_sent0001"]);
  const reply = { message_id: "om_reply0001", chat_id: "oc_chat0001", content: "answer", message_position: "11", reply_to: "om_sent0001", sender: { id: "ou_other0001" } };
  const ok = (data: unknown) => ({ code: 0, stdout: JSON.stringify({ ok: true, data }), stderr: "" });
  let woken = 0;
  await pollOnce({
    env, now: Date.now, log: () => {}, selfIds: { user: "ou_me" },
    text: { replied: () => "", replyHint: "", quoted: "", onlyLark: "", stop: () => "", ended: "" },
    run: async (args) => (args[1] === "+chat-messages-list" ? ok({ messages: [reply] }) : args[1] === "chats" ? ok({ chat_mode: "group" }) : ok({ messages: [] })),
    deliver: async () => { woken++; return 0; },
  });
  expect(woken).toBe(0);
});
