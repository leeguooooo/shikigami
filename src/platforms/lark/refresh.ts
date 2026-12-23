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

type Words = { interval: string; poller: string; polling: string; supervisor: string; receiver: string; desk: string; waiting: string; slowPoller: string; slowDesk: string };
const words: Record<Locale, Words> = {
  en: { interval: "Check Lark polling interval", poller: "The Lark poller did not start after the upgrade. Check shikigami lark status", polling: "Lark poller updated", supervisor: "On-call supervisor keeps the old version until the next login", receiver: "On-call receiver updated with existing coverage", desk: "The on-call receiver did not start after the upgrade. Check shikigami lark oncall status",
    waiting: "Services are still starting, please wait…", slowPoller: "The new Lark poller is still starting. Check later with shikigami lark status", slowDesk: "The new on-call receiver is still starting. Check later with shikigami lark oncall status" },
  zh: { interval: "飞书轮询间隔不对，请检查", poller: "升级后飞书轮询进程没起来，请用 shikigami lark status 检查", polling: "飞书轮询进程已换到新版本", supervisor: "值班的看护进程要到下次登录才换新版本", receiver: "值班已换到新版本，接管范围没变", desk: "升级后值班没起来，请用 shikigami lark oncall status 检查",
    waiting: "服务还在启动，请稍等…", slowPoller: "新的飞书轮询进程还在启动，过一会儿用 shikigami lark status 看看", slowDesk: "新的值班还在启动，过一会儿用 shikigami lark oncall status 看看" },
  ja: { interval: "Lark の確認間隔が正しくありません。ご確認ください", poller: "更新後に Lark の確認プロセスが起動していません。shikigami lark status でご確認ください", polling: "Lark の確認プロセスを更新しました", supervisor: "当番の監視プロセスは次回ログインまで古い版のままです", receiver: "当番を更新しました。対応範囲はそのままです", desk: "更新後に当番が起動していません。shikigami lark oncall status でご確認ください",
    waiting: "サービスを起動しています。しばらくお待ちください…", slowPoller: "新しい Lark の確認プロセスはまだ起動中です。後で shikigami lark status をご確認ください", slowDesk: "新しい当番はまだ起動中です。後で shikigami lark oncall status をご確認ください" },
  es: { interval: "Revisa el intervalo de consulta de Lark", poller: "El proceso de consulta de Lark no arrancó tras la actualización. Revisa shikigami lark status", polling: "Proceso de consulta de Lark actualizado", supervisor: "El supervisor de la guardia sigue con la versión anterior hasta el próximo inicio de sesión", receiver: "Guardia actualizada; la cobertura no cambia", desk: "La guardia no arrancó tras la actualización. Revisa shikigami lark oncall status",
    waiting: "Los servicios aún están arrancando, espera un momento…", slowPoller: "El nuevo proceso de consulta de Lark aún está arrancando. Compruébalo luego con shikigami lark status", slowDesk: "La nueva guardia aún está arrancando. Compruébalo luego con shikigami lark oncall status" },
};

/** Is a service of this program running that is not the old one? On a busy Mac it can take a minute until it says so itself. */
function starting(role: "poller" | "desk", old: number): boolean {
  if (!process.getuid) return false;
  const uid = process.getuid();
  const ps = spawnSync("/bin/ps", ["-axww", "-o", "pid=", "-o", "uid=", "-o", "command="], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  return (ps.stdout ?? "").split("\n").some((line) => {
    const m = /^\s*(\d+)\s+(.+)$/.exec(line);
    return m !== null && Number(m[1]) !== old && matchesService(m[2]!, uid, process.execPath, role);
  });
}

export type Waiting = { owned: typeof owned; starting: typeof starting; patience: number; pause: number; notice: number };
const patient: Waiting = { owned, starting, patience: 120_000, pause: 500, notice: 10_000 };
/** Waits until the new service is there. "slow": it runs but is not ready yet, which is no failure. */
export async function arrival(ready: () => boolean, role: "poller" | "desk", old: number, t: Words, w: Waiting): Promise<"ready" | "slow" | "gone"> {
  const began = Date.now();
  for (let told = false; ; await Bun.sleep(w.pause)) {
    if (ready()) return "ready";
    const waited = Date.now() - began;
    if (waited >= w.patience) return w.starting(role, old) ? "slow" : "gone";
    if (!told && waited >= w.notice) { told = true; console.log(t.waiting); }
  }
}

type Read = () => PollerRecord | null;
type Ensure = (interval: number) => Promise<number | null>;
async function refreshPoller(read: Read, ensure: Ensure, t: Words, w: Waiting): Promise<void> {
  const old = read();
  if (!old || old.code === codeStamp() || !old.code?.startsWith(process.execPath + "@") || !w.owned(old.pid, "poller")) return;
  if (!Number.isInteger(old.interval) || old.interval < 5 || old.interval > 3600) throw Error(t.interval);
  await ensure(old.interval === LARK_OLD_INTERVAL_S ? LARK_DEFAULT_INTERVAL_S : old.interval);
  const end = await arrival(() => read()?.code === codeStamp(), "poller", old.pid, t, w);
  if (end === "gone") throw Error(t.poller);
  console.log(end === "ready" ? t.polling : t.slowPoller);
}

/**
 * Called after atomic installation. Do not run 'oncall install' here: it resets the plan.
 * The poller and the receiver do not depend on each other: one that fails must not leave the other on the old version.
 */
export async function refresh(read: Read, ensure: Ensure, receiver: typeof refreshReceiver = refreshReceiver, w: Waiting = patient): Promise<void> {
  const t = words[detectLang()], failed: string[] = [];
  for (const step of [() => refreshPoller(read, ensure, t, w), () => receiver(t, w)])
    try { await step(); } catch (e) { failed.push(e instanceof Error ? e.message : String(e)); }
  if (failed.length > 0) throw Error(failed.join("\n"));
}

async function refreshReceiver(t: Words, w: Waiting): Promise<void> {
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
    if (!pid || !w.owned(pid, "desk") || !desk.get("generation")) return;
    // The supervisor restarts the receiver using the new binary.
    // In-flight sends are reconciled from the durable outbox, never replayed.
    desk.set("generation", randomUUID());
    // It still runs the old code itself. The receiver lives in Rex and is not stopped by this.
    if (role === "supervise") {
      const restarted = spawnSync(
        "/bin/launchctl",
        ["kickstart", "-k", "gui/" + process.getuid!() + "/com.leeguooooo.shikigami.oncall"],
        { stdio: "ignore", timeout: 60_000 },
      );
      if (restarted.status !== 0) console.error(t.supervisor);
    }
    const next = () => { const now = desk.get<number>("pid"); return !!now && now !== pid && w.owned(now, "desk"); };
    const end = await arrival(next, "desk", pid, t, w);
    if (end === "gone") throw Error(t.desk);
    console.log(end === "ready" ? t.receiver : t.slowDesk);
  } finally {
    desk.db.close();
  }
}
