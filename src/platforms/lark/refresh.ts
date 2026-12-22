import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { LARK_DEFAULT_INTERVAL_S, LARK_OLD_INTERVAL_S } from "./chat.ts";
import { Desk, home } from "./oncall.ts";
import { codeStamp, type PollerRecord } from "../../wake-cli.ts";

export function matchesService(
  line: string,
  uid: number,
  bin: string,
  role: "poller" | "desk",
) {
  const match = line.trim().match(/^(\d+)\s+(.+)$/);
  if (!match || Number(match[1]) !== uid) return false;
  const cmd = match[2]!;
  if (role === "desk") return cmd === bin + " lark oncall serve";
  return cmd.replace(/ --interval \d+$/, "") === bin + " lark serve";
}

function owned(pid: number, role: "poller" | "desk") {
  if (!Number.isSafeInteger(pid) || pid <= 0 || !process.getuid) return false;
  const ps = spawnSync(
    "/bin/ps",
    ["-ww", "-p", String(pid), "-o", "uid=", "-o", "command="],
    { encoding: "utf8" },
  );
  return (
    ps.status === 0 &&
    matchesService(ps.stdout, process.getuid(), process.execPath, role)
  );
}

// Called after atomic installation. Do not run 'oncall install' here: it resets the plan.
export async function refresh(
  read: () => PollerRecord | null,
  ensure: (interval: number) => Promise<number | null>,
) {
  const old = read();
  if (
    old &&
    old.code !== codeStamp() &&
    old.code?.startsWith(process.execPath + "@") &&
    owned(old.pid, "poller")
  ) {
    if (
      !Number.isInteger(old.interval) ||
      old.interval < 5 ||
      old.interval > 3600
    )
      throw Error("Check Lark polling interval");
    const interval = old.interval === LARK_OLD_INTERVAL_S ? LARK_DEFAULT_INTERVAL_S : old.interval;
    if (!(await ensure(interval)) || read()?.code !== codeStamp())
      throw Error("Check Lark poller after upgrade");
    console.log("Lark poller updated");
  }
  if (process.platform !== "darwin" || !existsSync(join(home(), "desk.sqlite")))
    return;
  const plist = join(
    homedir(),
    "Library",
    "LaunchAgents",
    "com.leeguooooo.shikigami.oncall.plist",
  );
  if (!existsSync(plist)) return;
  const args = spawnSync(
    "/usr/bin/plutil",
    ["-extract", "ProgramArguments", "json", "-o", "-", plist],
    { encoding: "utf8" },
  );
  if (args.status !== 0) return;
  const [bin, platform, sub, role] = JSON.parse(args.stdout);
  if (
    bin !== process.execPath ||
    platform !== "lark" ||
    sub !== "oncall" ||
    !["supervise", "serve"].includes(role)
  )
    return;
  const desk = new Desk();
  try {
    const pid = desk.get<number>("pid");
    if (!pid || !owned(pid, "desk") || !desk.get("generation")) return;
    // The supervisor restarts the receiver using the new binary.
    // In-flight sends are reconciled from the durable outbox, never replayed.
    desk.set("generation", randomUUID());
    // It still runs the old code itself. The receiver lives in Rex and is not stopped by this.
    if (role === "supervise") {
      const restarted = spawnSync(
        "/bin/launchctl",
        ["kickstart", "-k", "gui/" + process.getuid!() + "/com.leeguooooo.shikigami.oncall"],
        { stdio: "ignore", timeout: 15000 },
      );
      if (restarted.status !== 0) console.error("On-call supervisor keeps the old version until the next login");
    }
    for (let i = 0; i < 80; i++) {
      await Bun.sleep(500);
      const next = desk.get<number>("pid");
      if (next && next !== pid && owned(next, "desk")) {
        console.log("On-call receiver updated with existing coverage");
        return;
      }
    }
    throw Error("Check on-call receiver after upgrade");
  } finally {
    desk.db.close();
  }
}
