import { detectLang, type Locale } from "../../i18n.ts";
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

const words: Record<Locale, { interval: string; poller: string; polling: string; supervisor: string; receiver: string; desk: string }> = {
  en: { interval: "Check Lark polling interval", poller: "Check Lark poller after upgrade", polling: "Lark poller updated", supervisor: "On-call supervisor keeps the old version until the next login", receiver: "On-call receiver updated with existing coverage", desk: "Check on-call receiver after upgrade" },
  zh: { interval: "飞书轮询间隔不对，请检查", poller: "升级后飞书轮询进程没起来，请检查", polling: "飞书轮询进程已换到新版本", supervisor: "值班的看护进程要到下次登录才换新版本", receiver: "值班已换到新版本，接管范围没变", desk: "升级后值班没起来，请检查" },
  ja: { interval: "Lark の確認間隔が正しくありません。ご確認ください", poller: "更新後に Lark の確認プロセスが起動していません。ご確認ください", polling: "Lark の確認プロセスを更新しました", supervisor: "当番の監視プロセスは次回ログインまで古い版のままです", receiver: "当番を更新しました。対応範囲はそのままです", desk: "更新後に当番が起動していません。ご確認ください" },
  es: { interval: "Revisa el intervalo de consulta de Lark", poller: "Revisa el proceso de consulta de Lark tras la actualización", polling: "Proceso de consulta de Lark actualizado", supervisor: "El supervisor de la guardia sigue con la versión anterior hasta el próximo inicio de sesión", receiver: "Guardia actualizada; la cobertura no cambia", desk: "Revisa la guardia tras la actualización" },
};
// Called after atomic installation. Do not run 'oncall install' here: it resets the plan.
export async function refresh(
  read: () => PollerRecord | null,
  ensure: (interval: number) => Promise<number | null>,
) {
  const t = words[detectLang()], old = read();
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
      throw Error(t.interval);
    const interval = old.interval === LARK_OLD_INTERVAL_S ? LARK_DEFAULT_INTERVAL_S : old.interval;
    if (!(await ensure(interval)) || read()?.code !== codeStamp())
      throw Error(t.poller);
    console.log(t.polling);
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
      if (restarted.status !== 0) console.error(t.supervisor);
    }
    for (let i = 0; i < 80; i++) {
      await Bun.sleep(500);
      const next = desk.get<number>("pid");
      if (next && next !== pid && owned(next, "desk")) {
        console.log(t.receiver);
        return;
      }
    }
    throw Error(t.desk);
  } finally {
    desk.db.close();
  }
}
