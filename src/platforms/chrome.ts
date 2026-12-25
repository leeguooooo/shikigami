// The user's own Chrome through chrome-use (https://github.com/leeguooooo/chrome-use), for sites without an interface for
// personal accounts: one background tab of our own, a script that reads in it, and the tab is closed again.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { cliRunner } from "./run.ts";
import type { CliResult, CliRun } from "./types.ts";

/** How long to wait between steps; tests do not. */
export interface Pace { random: () => number; wait: (ms: number) => Promise<void> }

export type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

export function chromeUsePath(env: NodeJS.ProcessEnv, key: string): string | null {
  const explicit = env[key];
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) ? explicit : null;
  for (const dir of [...(env.PATH ?? "").split(delimiter), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"]) {
    if (dir !== "" && existsSync(join(dir, "chrome-use"))) return join(dir, "chrome-use");
  }
  return null;
}

/** Without this a closed Chrome would get a window from chrome-use, over whatever the user is doing. */
export const chromeRunner = (bin: string, env: NodeJS.ProcessEnv): CliRun => cliRunner(bin, { ...env, AGENT_BROWSER_NO_AUTO_RECONNECT: "1" }, 150_000);

/** chrome-use may print a note before its JSON. */
export function answer(r: CliResult): Json {
  for (const line of r.stdout.split("\n")) if (line.startsWith("{")) try { const v: unknown = JSON.parse(line); if (isObject(v)) return v; } catch { /* not this line */ }
  return {};
}
export const inner = (v: unknown, key: string): unknown => (isObject(v) ? v[key] : undefined);

/** Is the user's Chrome there to be used? Asks chrome-use only, opens nothing. */
export async function reach(chrome: CliRun, browser: string): Promise<"open" | "closed" | "no_cli" | "failed"> {
  const r = await chrome(["--browser", browser, "--json", "status"]);
  if (r.code === 127) return "no_cli";
  const up = inner(inner(answer(r).data, "extension"), "relayUp");
  return up === true ? "open" : up === false ? "closed" : "failed";
}

/** Opens `url` in a background tab of our own, works in it and closes it. */
export async function inTab<T>(chrome: CliRun, session: string, browser: string, url: string, deps: Pace, work: (run: CliRun) => Promise<T>): Promise<T | "failed"> {
  const run: CliRun = (args) => chrome(["--session", session, "--json", ...args]);
  try {
    if (answer(await run(["--browser", browser, "open", url])).success !== true) return "failed";
    await deps.wait(3000 + deps.random() * 3000);
    return await work(run);
  } finally { await run(["done"]); }
}
export const evaluate = async (run: CliRun, script: string): Promise<Json | null> => {
  const v = inner(answer(await run(["eval", "--background", script])).data, "result");
  return isObject(v) ? v : null;
};
