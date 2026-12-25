// Reads and replies on x.com in the user's own Chrome, through chrome-use (https://github.com/leeguooooo/chrome-use).
// There is no API here for a personal account. X throttles and locks accounts that look automated, so this looks seldom, at
// uneven times and not at night, opens one background tab, closes it again, and stops for good when X objects.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { CliResult, CliRun } from "../types.ts";
import { mentionsScript, whoScript } from "./page.ts";
import { changeX, xSettings, type Reason } from "./settings.ts";

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

export function chromeUsePath(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.OCS_X_CLI;
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) ? explicit : null;
  for (const dir of [...(env.PATH ?? "").split(delimiter), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"]) {
    if (dir !== "" && existsSync(join(dir, "chrome-use"))) return join(dir, "chrome-use");
  }
  return null;
}

/** Minutes between two looks: about five, never the same. */
const EVERY_MS = 5 * 60_000;
export const nextLook = (now: number, random: number): number => now + Math.round(EVERY_MS * (0.8 + 0.4 * random));
/** From 23:00 to 8:00 nobody looks. */
export const asleep = (now: number): boolean => { const h = new Date(now).getHours(); return h >= 23 || h < 8; };
const PAGES = 5;
/** The user has to do something about these: no second try. */
const AT_ONCE: ReadonlySet<Reason> = new Set<Reason>(["no_cli", "signed_out", "challenge", "other_account"]);
const MAX_FAILURES = 2;
const REASONS: ReadonlySet<string> = new Set<Reason>(["no_cli", "signed_out", "challenge", "other_account", "limited", "http", "page", "shape", "open"]);

export interface XDeps { now: () => number; random: () => number; wait: (ms: number) => Promise<void> }
const real: XDeps = { now: Date.now, random: Math.random, wait: (ms) => new Promise((r) => setTimeout(r, ms)) };

/** chrome-use may print a note before its JSON. */
function answer(r: CliResult): Json {
  for (const line of r.stdout.split("\n")) if (line.startsWith("{")) try { const v: unknown = JSON.parse(line); if (isObject(v)) return v; } catch { /* not this line */ }
  return {};
}
const inner = (v: unknown, key: string): unknown => (isObject(v) ? v[key] : undefined);

export type Look = { ok: true; account: string; posts: Json[] } | { ok: false; reason: Reason | "closed" };

/** Is the user's Chrome there to be used? Asks chrome-use only, opens nothing. */
async function reach(chrome: CliRun, browser: string): Promise<"open" | "closed" | "no_cli" | "failed"> {
  const r = await chrome(["--browser", browser, "--json", "status"]);
  if (r.code === 127) return "no_cli";
  const up = inner(inner(answer(r).data, "extension"), "relayUp");
  return up === true ? "open" : up === false ? "closed" : "failed";
}

/** Opens `url` in a background tab of our own, works in it and closes it. */
async function inTab<T>(chrome: CliRun, session: string, browser: string, url: string, deps: XDeps, work: (run: CliRun) => Promise<T>): Promise<T | "failed"> {
  const run: CliRun = (args) => chrome(["--session", session, "--json", ...args]);
  try {
    if (answer(await run(["--browser", browser, "open", url])).success !== true) return "failed";
    await deps.wait(3000 + deps.random() * 3000);
    return await work(run);
  } finally { await run(["done"]); }
}
const evaluate = async (run: CliRun, script: string): Promise<Json | null> => {
  const v = inner(answer(await run(["eval", "--background", script])).data, "result");
  return isObject(v) ? v : null;
};

/** One look at the replies and mentions. `account`: who has to be signed in, "" for whoever is. */
export async function look(chrome: CliRun, browser: string, account: string, since: number, session = "shikigami-x", deps: XDeps = real): Promise<Look> {
  const there = await reach(chrome, browser);
  if (there !== "open") return { ok: false, reason: there === "failed" ? "open" : there };
  // A page of the app that shows no posts: opening it counts as reading none.
  const v = await inTab(chrome, session, browser, "https://x.com/settings/about", deps, (run) => evaluate(run, mentionsScript(since, PAGES)));
  if (v === "failed") return { ok: false, reason: "open" };
  if (v === null) return { ok: false, reason: "page" };
  if (typeof v.error === "string") return { ok: false, reason: REASONS.has(v.error) ? v.error as Reason : "page" };
  if (typeof v.account !== "string" || !Array.isArray(v.posts)) return { ok: false, reason: "shape" };
  if (account !== "" && v.account !== account) return { ok: false, reason: "other_account" };
  return { ok: true, account: v.account, posts: v.posts.filter(isObject) };
}

export type Posted = { ok: true; id: string } | { ok: false; sent: "no" | "unknown"; detail: string };

/** One public reply. Never a second try: what has no clear outcome may be public already. */
async function post(chrome: CliRun, env: NodeJS.ProcessEnv, to: string, text: string, deps: XDeps): Promise<Posted> {
  const s = xSettings(env), no = (detail: string): Posted => ({ ok: false, sent: "no", detail });
  const there = await reach(chrome, s.browser);
  if (there !== "open") return no(there === "closed" ? "Chrome is closed" : "chrome-use does not answer");
  const dir = mkdtempSync(join(tmpdir(), "shikigami-x-"));
  try {
    const done = await inTab<Posted>(chrome, "shikigami-x-reply", s.browser, "https://x.com/i/status/" + to, deps, async (run) => {
      const me = await evaluate(run, whoScript());
      if (me?.account !== s.account) return no(typeof me?.error === "string" ? me.error : me === null ? "the page did not answer" : "another X account is signed in");
      // From a file: chrome-use reads a value that begins with @ as the name of one, and replies begin with @ often.
      const path = join(dir, "text.txt");
      writeFileSync(path, text, { mode: 0o600 });
      const r = inner(answer(await run(["site", "twitter/post", "--text", "@" + path, "--reply_to", to])).data, "result");
      if (!isObject(r)) return { ok: false, sent: "unknown", detail: "no answer" };
      if (r.ok === true && typeof r.id === "string" && /^\d{1,20}$/.test(r.id)) return { ok: true, id: r.id };
      const detail = typeof r.error === "string" ? r.error.slice(0, 200) : "no post id";
      // Refused before or by X. A server error may follow a post that went out.
      const refused = r.outcome === undefined && typeof r.error === "string" && !(typeof r.status === "number" && r.status >= 500)
        && (r.status !== undefined || r.weighted_length !== undefined || /^(?:Not signed in|Cannot find|Missing argument)/.test(r.error));
      return { ok: false, sent: refused ? "no" : "unknown", detail };
    });
    return done === "failed" ? no("x.com did not open") : done;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const print = (value: unknown, code = 0): CliResult => ({ code, stdout: JSON.stringify(value), stderr: "" });

/** `mentions <account>` looks when it is time to, `reply <post> <text>` answers. Everything about how often is decided here, so no
 * --interval and no second process can make it look more. */
export function xRunner(chrome: CliRun, env: NodeJS.ProcessEnv, deps: XDeps = real): CliRun {
  return async (args) => {
    if (args[0] === "reply") return print(await post(chrome, env, args[1]!, args[2]!, deps));
    const now = deps.now();
    const s = changeX(env, (x) => {
      if (!x.on || x.stopped !== undefined || x.account !== args[1] || now < x.next || asleep(now)) return null;
      x.next = nextLook(now, deps.random());
      return { ...x };
    });
    if (s === null) return print({ skipped: true });
    const seen = await look(chrome, s.browser, s.account, Math.max(s.since, s.read ?? 0), undefined, deps);
    return changeX(env, (x) => {
      // Turned off, or off and on again, in the meantime.
      if (!x.on || x.turned !== s.turned) return print({ skipped: true });
      x.closed = !seen.ok && seen.reason === "closed";
      if (seen.ok) {
        x.failures = 0;
        x.read = now;
        return print({ account: seen.account, posts: seen.posts.filter((p) => Number(p.at) > x.since) });
      }
      if (seen.reason === "closed") return print({ skipped: true });
      x.failures++;
      if (AT_ONCE.has(seen.reason) || x.failures >= MAX_FAILURES) x.stopped = { at: now, reason: seen.reason };
      return print({ error: seen.reason, stopped: x.stopped !== undefined }, 1);
    });
  };
}
