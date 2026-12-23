// On-call in a status bar: a small read-only summary, and the links that act on it (docs/oncall.md).
// A link can be opened by any web page, so one that changes something carries a code that is valid only
// for the state it was made in.
import { execFileSync, spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { selfCommand } from "../../idle.ts";
import type { Desk } from "./oncall.ts";
import { perform, type Paused } from "./oncall-controls.ts";
import { exec, jump, type Exec } from "./oncall-jump.ts";

export const serviceLabel = "com.leeguooooo.shikigami.oncall";
export const servicePlist = (home = homedir()) => join(home, "Library", "LaunchAgents", serviceLabel + ".plist");
const barDir = (home: string) => join(home, ".cache", "claude-statusbar");
const linkApp = "Shikigami Links.app";
const appPath = (home: string) => join(home, "Applications", linkApp);
/** Where it was up to 0.31. The Mac app has this name now. */
const oldPath = (home: string) => join(home, "Applications", "Shikigami.app");
const appId = "com.leeguooooo.shikigami.links";

export interface Bar {
  v: 1;
  state: "on" | "idle" | "paused" | "down";
  all: boolean;
  people: number | null;
  groups: number | null;
  open: string | null;
  toggle: string | null;
  /** Replies are written but not sent, in every app that covers something. */
  trial?: true;
}

/** This desk and those of other chat apps that are set up. */
const planned = (desk: Desk): Desk[] => [desk, ...desk.others.filter((d) => d.plan())];

function code(desk: Desk, action: "pause" | "resume"): string {
  let secret = desk.get<string>("link-secret");
  if (!secret) desk.set("link-secret", (secret = randomBytes(32).toString("base64url")));
  return createHmac("sha256", secret).update([action, ...planned(desk).map((d) => d.plan().epoch)].join(" ")).digest("base64url").slice(0, 32);
}

/** No chat names or IDs: this ends up on screen in every session. `links` false: nothing on this Mac opens them. */
export function bar(desk: Desk, links: boolean): Bar | null {
  if (!desk.plan()) return null;
  const s = desk.status(), v = s.coverage;
  const others = planned(desk).slice(1).map((d) => d.status().coverage), elsewhere = others.some((o) => o.people.length + o.groups.length > 0);
  const followed = v.separate.filter((x) => x.party && x.priority !== "manual"), direct = followed.filter((x) => x.scope === "person").length;
  const people = others.reduce((n, o) => n + o.people.length, v.people.length + direct);
  const groups = others.reduce((n, o) => n + o.groups.length, v.groups.length + followed.length - direct);
  const all = v.mode === "all";
  const state = !s.online ? "down" : desk.get<Paused | null>("paused") && !elsewhere ? "paused" : all || people + groups > 0 ? "on" : "idle";
  const busy = planned(desk).filter((d) => { const c = d.status().coverage; return c.mode !== "standby"; });
  const trial = busy.length > 0 && busy.every((d) => d.trial());
  const action = state === "on" ? "pause" : state === "paused" ? "resume" : undefined;
  return {
    v: 1, state, all, people, groups,
    open: links ? "shikigami://oncall/open" : null,
    toggle: links && action !== undefined ? "shikigami://oncall/" + action + "?t=" + code(desk, action) : null,
    ...(trial ? { trial } : {}),
  };
}

/** The service loop asks often, so an app is read again only when it changed. */
const known = new Map<string, { file: string; ours: boolean }>();
/** Whether it is the app that takes the links. The Mac app, or anything else of that name, is left alone. */
function ours(app: string): boolean {
  const plist = join(app, "Contents", "Info.plist"), at = statSync(plist, { throwIfNoEntry: false });
  if (!at) return false;
  const file = at.ino + " " + at.mtimeMs + " " + at.size, seen = known.get(app);
  if (seen?.file === file) return seen.ours;
  const is = spawnSync("/usr/bin/plutil", ["-extract", "CFBundleIdentifier", "raw", "-o", "-", plist], { encoding: "utf8" }).stdout?.trim() === appId;
  known.set(app, { file, ours: is });
  return is;
}
export const linksWork = (home = homedir()): boolean => ours(appPath(home)) || ours(oldPath(home));

/** Tell the status bar to look again. Nothing happens where it is not installed. */
export function touchBar(home = homedir()): void {
  try { if (existsSync(barDir(home))) writeFileSync(join(barDir(home), "shikigami.dirty"), ""); } catch { /* it looks again by itself */ }
}

/** Run a clicked link. False: unknown, or made for a state that is over. */
export async function openLink(desk: Desk, url: string, run: Exec = exec): Promise<boolean> {
  if (url === "shikigami://oncall/open") {
    const block = desk.get<string | null>("block");
    return !!block && (await jump({ kind: "pane", block }, async () => null, run)) === "ok";
  }
  const [, action, given] = /^shikigami:\/\/oncall\/(pause|resume)\?t=([A-Za-z0-9_-]{32})$/.exec(url) ?? [];
  if ((action !== "pause" && action !== "resume") || !desk.plan() || given !== code(desk, action)) return false;
  if ((action === "resume") !== (bar(desk, true)?.state === "paused")) return false;
  // Another app that cannot be reached must not keep the rest running.
  let failed: unknown;
  for (const d of planned(desk)) {
    // Pausing twice would forget what the first pause stopped.
    if ((action === "resume") !== !!d.get<Paused | null>("paused")) continue;
    if (d !== desk && action === "pause" && d.status().coverage.mode === "standby") continue;
    try { await perform(d, { do: action }, undefined); } catch (error) { failed ??= error; }
  }
  if (failed) throw failed;
  return true;
}

/** For the service loop: signal every change, whoever made it, and set the links up once. */
export function watchBar(desk: Desk, home = homedir()): () => void {
  let before = "", tried = false;
  return () => {
    try {
      if (!existsSync(barDir(home))) return;
      if (!tried) { tried = true; installLinks(desk, home); }
      const next = JSON.stringify(bar(desk, linksWork(home)));
      if (next !== before) { before = next; touchBar(home); }
    } catch { /* the service matters, not its status bar */ }
  };
}

const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";

/** What the app runs. macOS starts it without the user's PATH, so the service's own is written in. */
export function linkScript(command: string[], env: NodeJS.ProcessEnv): string {
  const vars = ["PATH", "SHIKIGAMI_HOME", "OCS_HOME"].filter((k) => env[k]).map((k) => k + "=" + quote(env[k]!));
  const line = ["/usr/bin/env", ...vars, ...command.map(quote), "lark", "oncall", "link", ""].join(" ");
  return "on open location u\n\ttry\n\t\tdo shell script " + '"' + line.replaceAll("\\", "\\\\").replaceAll('"', '\\"') + '"' + " & quoted form of u\n\tend try\nend open location\n";
}

type Register = (flag: "-f" | "-u", app: string) => unknown;
const register: Register = (flag, app) => spawnSync("/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister", [flag, app], { stdio: "ignore", timeout: 15_000 });

function remove(app: string, tell: Register): void {
  if (!ours(app)) return;
  tell("-u", app);
  rmSync(app, { recursive: true, force: true });
}

/** macOS opens a custom link only through an app: a small one that passes it to this program. */
export function installLinks(desk: Desk, home = homedir(), env: NodeJS.ProcessEnv = process.env, tell: Register = register): void {
  if (process.platform !== "darwin" || !existsSync(servicePlist(home))) return;
  const app = appPath(home), script = linkScript(selfCommand(), env);
  if (existsSync(app) && !ours(app)) return;
  if (!existsSync(app) || desk.get("link-script") !== script) {
    mkdirSync(join(home, "Applications"), { recursive: true });
    // Built beside its final place, so a failure leaves nothing half-made there.
    const dir = mkdtempSync(join(home, "Applications", ".shikigami-")), made = join(dir, linkApp), plist = join(made, "Contents", "Info.plist");
    try {
      const run = (cmd: string, ...args: string[]) => execFileSync(cmd, args, { stdio: "ignore", timeout: 30_000 });
      writeFileSync(join(dir, "links.applescript"), script);
      run("/usr/bin/osacompile", "-o", made, join(dir, "links.applescript"));
      run("/usr/bin/plutil", "-replace", "CFBundleIdentifier", "-string", appId, plist);
      run("/usr/bin/plutil", "-replace", "LSUIElement", "-bool", "true", plist);
      run("/usr/bin/plutil", "-replace", "CFBundleURLTypes", "-json", '[{"CFBundleURLName":"Shikigami","CFBundleURLSchemes":["shikigami"]}]', plist);
      run("/usr/bin/codesign", "--force", "--deep", "-s", "-", made);
      // Read again: building took a while. A rename does not replace an app that is there.
      if (ours(app)) rmSync(app, { recursive: true, force: true });
      renameSync(made, app);
      tell("-f", app);
      desk.set("link-script", script);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  // Only now, so that links work all the while.
  remove(oldPath(home), tell);
}

export function removeLinks(home = homedir(), tell: Register = register): void {
  if (process.platform !== "darwin") return;
  for (const app of [appPath(home), oldPath(home)]) remove(app, tell);
}
