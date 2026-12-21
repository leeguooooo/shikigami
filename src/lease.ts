import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { Engine } from "./engine.ts";

// A distinct database lets status, pause and cancellation keep writing state.sqlite.
// The kernel releases the writer lock even on SIGKILL. Never remove the lock file.
function acquire(home: string) {
  const lock = new Database(join(home, "service-lease.sqlite"), {
    create: true,
  });
  try {
    lock.exec("PRAGMA busy_timeout=0; BEGIN IMMEDIATE");
    return () => lock.close();
  } catch (error: any) {
    lock.close();
    if (error?.code === "SQLITE_BUSY" || error?.errno === 5) return null;
    throw error;
  }
}
export function serviceStatus(s: Engine, home: string) {
  const release = acquire(home);
  try {
    const last = s.one(
      "select * from service_history order by rowid desc limit 1",
    );
    return {
      locked: !release,
      last,
      interrupted: !!release && !!last && !last.ended,
      fused: s.get("serviceFuse") === "1",
    };
  } finally {
    release?.();
  }
}
export function resumeService(s: Engine) {
  s.atomic(() => {
    s.set("serviceReset", String(Date.now()));
    s.set("serviceFuse", "0");
    s.set("paused", "0");
    s.set("fuse", "0");
    s.audit("", "resume", "manual");
  });
}
export function beginService(s: Engine, home: string, mode: "serve" | "once") {
  const release = acquire(home);
  if (!release) return { kind: "busy" } as const;
  const id = randomUUID();
  try {
    const started = s.atomic(() => {
      const now = Date.now();
      s.exec(
        "update service_history set ended=?,reason='interrupted' where ended is null",
        now,
      );
      if (s.get("serviceFuse") === "1") return false;
      const since = Math.max(now - 60000, Number(s.get("serviceReset") ?? 0));
      const failures = s.one(
        "select count(*) n from service_history where ended>? and reason in ('interrupted','failed')",
        since,
      )!.n;
      if (failures > 3) {
        s.set("serviceFuse", "1");
        s.set("paused", "1");
        s.audit("", "service-fuse", String(failures));
        s.notify(
          "",
          "The service failed more than three times in one minute. Review the failures before resuming.",
          "private",
        );
        return false;
      }
      s.exec(
        "insert into service_history(id,pid,mode,started) values(?,?,?,?)",
        id,
        process.pid,
        mode,
        now,
      );
      return true;
    });
    if (!started) {
      release();
      return { kind: "fused" } as const;
    }
  } catch (e) {
    release();
    throw e;
  }
  return {
    kind: "running",
    id,
    finish(reason: "completed" | "failed" | "SIGTERM" | "SIGINT") {
      try {
        s.exec(
          "update service_history set ended=?,reason=? where id=? and ended is null",
          Date.now(),
          reason,
          id,
        );
      } finally {
        release();
      }
    },
  } as const;
}
