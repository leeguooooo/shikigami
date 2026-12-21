import { createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { acquireLock } from "../src/store.ts";
import { realpathSync } from "node:fs";
export function fingerprint(settings: string, host: string, paths: string[]) {
  const hash = createHash("sha256").update(readFileSync(settings)).update(host);
  for (const p of paths) {
    const path = realpathSync(p),
      s = statSync(path);
    hash.update(JSON.stringify([path, s.ino, s.size, s.mtimeMs]));
  }
  return hash.digest("hex");
}
export function modelCheck(home: string, key: string) {
  const file = join(home, "model-" + key + ".json");
  function read(): any {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch (e: any) {
      if (e.code !== "ENOENT") throw e;
      return null;
    }
  }
  function save(value: unknown) {
    const tmp = file + "." + randomUUID();
    writeFileSync(tmp, JSON.stringify(value), { mode: 0o600, flag: "wx" });
    renameSync(tmp, file);
  }
  function verified() {
    const row = read();
    return row?.state === "verified" &&
      row.at <= Date.now() &&
      row.at > Date.now() - 86400000
      ? row.at
      : null;
  }
  // Persist the challenge before dispatch. A transport timeout never grants permission to retry.
  function start() {
    const prior = read();
    if (prior?.state === "pending")
      throw Error("Unresolved model check. Reconcile " + prior.id + " first.");
    const row = {
      id: randomUUID(),
      challenge: randomUUID(),
      state: "pending",
      at: Date.now(),
    };
    save(row);
    return row;
  }
  function observe(result: any) {
    const row = read();
    if (!row || row.state !== "pending" || result?.id !== row.id)
      throw Error("Wrong model check");
    if (
      result.residual !== false ||
      !["ended", "failed", "cancelled"].includes(result.state)
    )
      return "pending";
    const passed =
      result.state === "ended" &&
      result.code === 0 &&
      typeof result.reply === "string" &&
      result.reply.trim() === row.challenge;
    save({ id: row.id, state: passed ? "verified" : "failed", at: Date.now() });
    return passed ? "verified" : "failed";
  }
  function lock<T>(fn: () => T) {
    const release = acquireLock(file + ".lock", {});
    try {
      return fn();
    } finally {
      release();
    }
  }
  return {
    start: () => lock(start),
    verified,
    observe: (result: any) => lock(() => observe(result)),
    read,
  };
}
