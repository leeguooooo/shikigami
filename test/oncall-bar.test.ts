import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { bar, linkScript, openLink, touchBar, watchBar } from "../src/platforms/lark/oncall-bar.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { updateState } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const before = process.env.OCS_HOME;
let desk: Desk;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("bar-ocs-");
  const api = new OncallApi("ou_me");
  api.identity = () => "ou_me";
  desk = new Desk(api, tempDir("bar-"));
  desk.activeService = true;
  desk.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: { oc_lin: { chat: "oc_lin", scope: "person", peer: "ou_lin", name: "小林", since: 1 } }, excluded: [] });
  desk.set("heartbeat", Date.now()); desk.set("lastPoll", Date.now());
  updateState(process.env, (s) => { (s as unknown as { party: object }).party = { members: [{ chat: "oc_g", owner: "claude-a", title: "联调群" }] }; });
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("the summary counts chats without naming them", () => {
  const b = bar(desk, true)!;
  expect(b).toMatchObject({ v: 1, state: "on", all: false, people: 1, groups: 1, open: "shikigami://oncall/open" });
  expect(b.toggle).toMatch(/^shikigami:\/\/oncall\/pause\?t=[A-Za-z0-9_-]{32}$/);
  expect(JSON.stringify(b)).not.toMatch(/小林|联调|oc_/);
  expect(bar(desk, false)).toMatchObject({ open: null, toggle: null });
  desk.set("heartbeat", 1);
  expect(bar(desk, true)).toMatchObject({ state: "down", toggle: null });
});

test("a link pauses once, its successor resumes, and an old or made-up one does nothing", async () => {
  const pause = bar(desk, true)!.toggle!;
  expect(await openLink(desk, pause.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).toBeFalse();
  expect(await openLink(desk, "shikigami://oncall/pause")).toBeFalse();
  expect(await openLink(desk, "shikigami://oncall/all?t=" + "a".repeat(32))).toBeFalse();
  expect(bar(desk, true)!.state).toBe("on");
  expect(await openLink(desk, pause)).toBeTrue();
  const paused = bar(desk, true)!;
  expect(paused).toMatchObject({ state: "paused", people: 0, groups: 0 });
  expect(paused.toggle).toContain("/resume?t=");
  expect(await openLink(desk, pause)).toBeFalse();
  expect(await openLink(desk, paused.toggle!)).toBeTrue();
  expect(bar(desk, true)).toMatchObject({ state: "on", people: 1, groups: 1 });
  expect(await openLink(desk, paused.toggle!)).toBeFalse();
  expect(await openLink(desk, pause)).toBeFalse();
});

test("a pause that fails leaves everything as it was", async () => {
  const pause = bar(desk, true)!.toggle!;
  desk.api.identity = () => "ou_other";
  await expect(openLink(desk, pause)).rejects.toThrow("Lark account changed");
  expect(bar(desk, true)).toMatchObject({ state: "on", people: 1 });
});

test("nothing covered and nothing paused is idle", () => {
  desk.applySelection(desk.plan(), "stop");
  updateState(process.env, (s) => { (s as unknown as { party: object }).party = { members: [] }; });
  expect(bar(desk, true)).toMatchObject({ state: "idle", toggle: null });
});

test("every change is signalled once, and only where the status bar exists", () => {
  const home = tempDir("bar-home-"), dirty = join(home, ".cache", "claude-statusbar", "shikigami.dirty");
  touchBar(home);
  expect(existsSync(dirty)).toBeFalse();
  mkdirSync(join(home, ".cache", "claude-statusbar"), { recursive: true });
  const look = watchBar(desk, home);
  look();
  expect(existsSync(dirty)).toBeTrue();
  rmSync(dirty); look();
  expect(existsSync(dirty)).toBeFalse();
  desk.applySelection(desk.plan(), "stop"); look();
  expect(existsSync(dirty)).toBeTrue();
});

test("the open link shows the on-call tab", async () => {
  const ran: string[] = [];
  desk.set("block", "block:1");
  expect(await openLink(desk, "shikigami://oncall/open", async (...c) => { ran.push(c.join(" ")); return JSON.stringify({ session_id: "s", block: { window_id: "w" } }); })).toBeTrue();
  expect(ran[1]).toBe("rex window focus w -s s");
});

test("the link app passes paths with spaces and quotes unchanged", () => {
  const s = linkScript(["/a b/it's"], { PATH: "/x y:/bin" });
  expect(s).toContain("PATH='/x y:/bin' '/a b/it'\\\\''s' lark oncall link \" & quoted form of u");
});
