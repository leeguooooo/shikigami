import { afterEach, beforeEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { bar, installLinks, linkScript, linksWork, openLink, removeLinks, servicePlist, touchBar, watchBar } from "../src/platforms/lark/oncall-bar.ts";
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

// The real tools of macOS in a home of its own. Nothing is told to Launch Services, which is the user's.
const mac = process.platform === "darwin" ? test : test.skip, LINKS = "com.leeguooooo.shikigami.links", APP = "com.leeguooooo.shikigami.app";
function place() {
  const home = tempDir("bar-links-"), apps = join(home, "Applications"), told: string[] = [];
  mkdirSync(join(servicePlist(home), ".."), { recursive: true });
  writeFileSync(servicePlist(home), "");
  const put = (id: string, name = "Shikigami.app") => {
    mkdirSync(join(apps, name, "Contents"), { recursive: true });
    writeFileSync(join(apps, name, "Contents", "Info.plist"), '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>' + id + "</string></dict></plist>");
  };
  const tell = (flag: string, app: string) => { told.push(flag + " " + app.slice(apps.length + 1)); };
  const id = (name: string) => execFileSync("/usr/bin/plutil", ["-extract", "CFBundleIdentifier", "raw", "-o", "-", join(apps, name, "Contents", "Info.plist")], { encoding: "utf8" }).trim();
  return { home, apps, told, put, id, install: (env: NodeJS.ProcessEnv = {}) => installLinks(desk, home, env, tell), remove: () => removeLinks(home, tell), there: () => readdirSync(apps).sort() };
}

mac("the link app moves out of the Mac app's place, and links work all the while", () => {
  const p = place();
  p.put(LINKS);
  desk.set("link-script", linkScript([], {}));
  expect(linksWork(p.home)).toBeTrue();
  p.install();
  expect(p.there()).toEqual(["Shikigami Links.app"]);
  expect(p.id("Shikigami Links.app")).toBe(LINKS);
  expect(p.told).toEqual(["-f Shikigami Links.app", "-u Shikigami.app"]);
  expect(linksWork(p.home)).toBeTrue();
  p.install(); // nothing left to do
  expect(p.told).toHaveLength(2);
  p.install({ PATH: "/other" }); // another command: made anew in place
  expect(p.told.slice(2)).toEqual(["-f Shikigami Links.app"]);
  p.remove();
  expect(p.there()).toEqual([]);
  expect(linksWork(p.home)).toBeFalse();
}, 60_000);

mac("the Mac app stays, whether it took the link app's place or came later", () => {
  const p = place();
  p.put(LINKS);
  expect(linksWork(p.home)).toBeTrue();
  p.put(APP); // copied over it
  expect(linksWork(p.home)).toBeFalse();
  p.install();
  expect(p.there()).toEqual(["Shikigami Links.app", "Shikigami.app"]);
  expect(linksWork(p.home)).toBeTrue();
  p.remove();
  expect(p.there()).toEqual(["Shikigami.app"]);
  expect(p.id("Shikigami.app")).toBe(APP);
}, 60_000);

mac("something else of the link app's new name is left alone, and the old link app goes on", () => {
  const p = place();
  p.put(LINKS);
  p.put("com.example.other", "Shikigami Links.app");
  p.install();
  expect(p.told).toEqual([]);
  expect(p.id("Shikigami.app")).toBe(LINKS);
  expect(linksWork(p.home)).toBeTrue();
  p.remove();
  expect(p.there()).toEqual(["Shikigami Links.app"]);
}, 60_000);

mac("the moved app passes a clicked link on", () => {
  const p = place(), said = join(p.home, "said"), command = join(p.home, "it's a command");
  writeFileSync(command, "#!/bin/sh\nprintf '%s|' \"$@\" > '" + said + "'\n");
  chmodSync(command, 0o755);
  const scpt = join(p.home, "links.scpt"), source = join(p.home, "links.applescript");
  p.put(LINKS);
  p.install();
  // What was built holds the script for this program. The same script, for a command that only notes what it is given:
  const built = execFileSync("/usr/bin/osadecompile", [join(p.apps, "Shikigami Links.app", "Contents", "Resources", "Scripts", "main.scpt")], { encoding: "utf8" });
  expect(built).toContain("lark oncall link");
  writeFileSync(source, linkScript([command], { PATH: "/usr/bin:/bin" }));
  execFileSync("/usr/bin/osacompile", ["-o", scpt, source]);
  execFileSync("/usr/bin/osascript", ["-e", "on run a", "-e", "tell (load script POSIX file (item 1 of a)) to open location (item 2 of a)", "-e", "end run", scpt, "shikigami://oncall/open"]);
  expect(readFileSync(said, "utf8")).toBe("lark|oncall|link|shikigami://oncall/open|");
}, 60_000);
