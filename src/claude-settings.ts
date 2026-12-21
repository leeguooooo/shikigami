import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

export const CLAUDE_SETTINGS_PATH_ENV = "OCS_CLAUDE_SETTINGS_PATH";
export const CROSS_SESSION_INBOUND_KEY = "crossSessionInbound";

export function claudeSettingsPath(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[CLAUDE_SETTINGS_PATH_ENV];
  if (typeof override === "string" && override !== "" && isAbsolute(override)) return override;
  return join(homedir(), ".claude", "settings.json");
}
