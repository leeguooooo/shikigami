// Running a platform CLI asynchronously (dws, wechat-use). Shared by platforms; Lark keeps its own runner.
import { spawn } from "node:child_process";
import type { CliRun } from "./types.ts";

/** Runs `bin`; refuse(args) returning a reason stops the call before it starts. code null = timed out. */
export function cliRunner(bin: string, env: NodeJS.ProcessEnv, timeoutMs = 60_000, refuse?: (args: readonly string[]) => string | null): CliRun {
  return (args) => new Promise((resolve) => {
    const reason = refuse?.(args) ?? null;
    if (reason !== null) { resolve({ code: 3, stdout: "", stderr: reason }); return; }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const child = spawn(bin, [...args], { env, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => { child.kill("SIGTERM"); finish(null); }, timeoutMs);
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    };
    child.stdout.on("data", (chunk: Buffer) => { if (stdout.length < 8_000_000) stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk: Buffer) => { if (stderr.length < 1_000_000) stderr += chunk.toString("utf8"); });
    child.on("error", (error) => { stderr += String(error); finish(127); });
    child.on("close", (code) => finish(code));
  });
}
