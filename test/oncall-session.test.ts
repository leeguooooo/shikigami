import { expect, test } from "bun:test";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import type { Exec } from "../src/platforms/lark/oncall-jump.ts";
import type { Plan, Target } from "../src/platforms/lark/oncall-policy.ts";
import { openHandovers, project, say, sessionFor, setProject } from "../src/platforms/lark/oncall-session.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const lin: Target = { chat: "oc_lin", scope: "person", peer: "ou_lin", name: "小林", since: 1 };
const plan: Plan = { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] };
function setup() {
  const api = new OncallApi("ou_me");
  api.identity = () => "ou_me";
  const desk = new Desk(api, tempDir("oncall-session-"));
  desk.set("plan", plan); desk.set("locale", "zh");
  const at = { closed: false, runs: [] as string[][], renames: [] as string[] };
  const rex: Exec = async (...c) => {
    if (c[1] === "block") return at.closed ? null : "{}";
    if (c[1] === "window") { at.renames.push(c.at(-1)!); return ""; }
    at.runs.push(c); at.closed = false;
    return JSON.stringify({ window_id: "window:1", block_ids: ["block:" + at.runs.length] });
  };
  return { api, desk, at, rex };
}

test("handing over one chat opens its session once; everything, taking back and a drill open none", async () => {
  const { desk, at, rex } = setup();
  desk.applySelection(desk.plan(), "start", lin);
  await openHandovers(desk, rex);
  await openHandovers(desk, rex);
  expect(at.runs).toHaveLength(1);
  expect(at.runs[0]!.join(" ")).toContain("--focus=false");
  expect(at.runs[0]!.at(-1)).toContain("lark oncall say oc_lin");
  expect(at.renames).toEqual(["小林"]);
  // Still open: a second hand-over goes back to the same session. Closed: a new one.
  desk.applySelection(desk.plan(), "start", lin);
  await openHandovers(desk, rex);
  expect(at.runs).toHaveLength(1);
  at.closed = true;
  expect(await Promise.all([sessionFor(desk, "oc_lin", "小林", rex), sessionFor(desk, "oc_lin", "小林", rex)])).toEqual(["block:2", "block:2"]);
  at.closed = true;
  desk.applySelection(desk.plan(), "start", undefined);
  desk.applySelection(desk.plan(), "start", lin);
  desk.applySelection(desk.plan(), "stop", lin);
  await openHandovers(desk, rex);
  desk.set("drill", { peer: "ou_lin", direct: "oc_lin", group: "oc_g" });
  desk.applySelection(desk.plan(), "start", lin);
  await openHandovers(desk, rex);
  desk.set("drill", null);
  desk.applySelection(desk.plan(), "start", lin);
  await openHandovers(desk, rex, Date.now() + 11 * 60_000);
  expect(at.runs).toHaveLength(2);
  desk.db.close();
});

test("a reply from the session keeps the coverage, one from the owner ends it", async () => {
  const { api, desk, rex } = setup();
  desk.applySelection(desk.plan(), "start", lin);
  await expect(say(desk, "oc_lin", "查到了")).rejects.toThrow("No on-call session");
  await openHandovers(desk, rex);
  const sent: string[][] = [];
  api.get = async (...args) => { sent.push(args); return {}; };
  await say(desk, "oc_lin", "查到了");
  expect(sent[0]!.slice(0, 6)).toEqual(["im", "+messages-send", "--chat-id", "oc_lin", "--text", "查到了"]);
  const mine = (id: string, content: string) => ({ chat_id: "oc_lin", message_id: id, content, msg_type: "text", sender: { id: "ou_me", sender_type: "user" } });
  let messages = [mine("om_1", "查到了")];
  api.read = async () => ({ messages, has_more: false });
  await desk.scan(desk.plan(), lin);
  expect(desk.rooms()[0]).toMatchObject({ status: "skip", cursor: "om_1" });
  messages = [mine("om_2", "我自己来"), ...messages];
  await desk.scan(desk.plan(), lin);
  expect(desk.rooms()[0]?.status).toBe("handoff");
  desk.db.close();
});

test("sessions start in the project the user set", () => {
  const { desk } = setup(), dir = tempDir("oncall-project-");
  expect(project(desk)).toBe(process.cwd());
  expect(setProject(desk, dir)).toBe(dir);
  expect(project(desk)).toBe(dir);
  expect(() => setProject(desk, dir + "/missing")).toThrow("No such directory");
  desk.db.close();
});
