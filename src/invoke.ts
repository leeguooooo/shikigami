import { spawnSync } from "node:child_process";

/**
 * Runs a helper that prints JSON (lark-cli, dws, the worker, the evidence checker) and parses its stdout.
 * A non-zero exit throws; `onFailure` sees stdout and stderr first, so a caller can turn a known
 * failure payload into its own error (a platform's "task not found", say).
 */
export function invoke(bin: string, args: string[], input?: string, onFailure?: (outputs: string[]) => void) {
  const r = spawnSync(bin, args, {
    input,
    encoding: "utf8",
    timeout: 45000,
    maxBuffer: 8 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
  if (r.status !== 0) {
    onFailure?.([r.stdout ?? "", r.stderr ?? ""]);
    throw Error("Command failed: " + bin + " " + args[0] + " (" + (r.status ?? "unknown") + ")");
  }
  return JSON.parse(r.stdout);
}
