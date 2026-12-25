// Whether X is watched at all, in which Chrome user, and how the last looks went. Off until the user turns it on.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { acquireLock } from "../../store.ts";
import { platformDir } from "../../wake.ts";

/** Why nothing is read any more, or why a look failed. */
export type Reason = "no_cli" | "signed_out" | "challenge" | "other_account" | "limited" | "http" | "page" | "shape" | "open";
export interface XSettings {
  on: boolean;
  /** When it was turned on: a look that began before that has no say any more. */
  turned: number;
  /** The Chrome user, as chrome-use --browser takes it. */
  browser: string;
  /** Id of the X account that was signed in when it was turned on. */
  account: string;
  /** What is not newer than this is history and wakes nobody. */
  since: number;
  /** No look before this time. */
  next: number;
  /** Failed looks in a row. */
  failures: number;
  /** Public replies may be sent (with --confirm). */
  comments: boolean;
  stopped?: { at: number; reason: Reason };
  /** Last look that worked. */
  read?: number;
  /** Chrome was closed at the last look. */
  closed?: boolean;
}
const EMPTY: XSettings = { on: false, turned: 0, browser: "", account: "", since: 0, next: 0, failures: 0, comments: false };

const path = (env: NodeJS.ProcessEnv) => join(platformDir(env, "x"), "settings.json");

export function xSettings(env: NodeJS.ProcessEnv): XSettings {
  try { return { ...EMPTY, ...JSON.parse(readFileSync(path(env), "utf8")) as Partial<XSettings> }; } catch { return { ...EMPTY }; }
}

/** Read, change and write under a lock. */
export function changeX<T>(env: NodeJS.ProcessEnv, change: (s: XSettings) => T): T {
  mkdirSync(platformDir(env, "x"), { recursive: true, mode: 0o700 });
  const unlock = acquireLock(path(env) + ".lock", env);
  try {
    const s = xSettings(env), result = change(s), tmp = path(env) + "." + process.pid + ".tmp";
    writeFileSync(tmp, JSON.stringify(s), { mode: 0o600 });
    renameSync(tmp, path(env));
    return result;
  } finally { unlock(); }
}
