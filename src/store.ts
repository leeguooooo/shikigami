import {openSync, closeSync, writeFileSync, unlinkSync, statSync, readFileSync, renameSync, linkSync} from "node:fs"; import {randomUUID} from "node:crypto";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

export const OCS_HOME_ENV = "OCS_HOME";
export const LOCK_TIMEOUT_ENV = "OCS_LOCK_TIMEOUT_MS";
const LOCK_RETRY_MS = 25;
const LOCK_TIMEOUT_MS = 5_000;
/** 陈锁抢占门槛：pid 死还不够，锁还得老过这个时长——防「刚被抢占又被新持有者建好」的
 * 读-判-抢窗口里误伤活锁（新锁 mtime 恒新鲜，够不着门槛）。 */
const LOCK_STALE_MIN_MS = 1_000;
export function ocsHome(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[OCS_HOME_ENV];
  if (typeof override === "string" && override !== "" && isAbsolute(override)) return override;
  return join(homedir(), ".ocs");
}
function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function lockTimeoutMs(env: NodeJS.ProcessEnv): number {
  const raw = env[LOCK_TIMEOUT_ENV];
  const parsed = raw === undefined ? NaN : Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : LOCK_TIMEOUT_MS;
}

/**
 * O_EXCL 锁 + 安全 stale-break。返回 unlock 函数。
 * 抢占条件（review #7/#8 修订）：锁 mtime 老于 LOCK_STALE_MIN_MS，且
 *   - 持有者 pid 确认死亡（ESRCH），或
 *   - 锁内容为空/非法（持有者在 openSync 与写 pid 之间崩了——不许它变成永久死锁）。
 * 抢占动作：原子 rename 到唯一认领名，rename 后**验证 inode** 与检查时一致——
 * 不一致说明搬走的是别人在窗口期里刚建的新锁（#8 竞态），立即用 linkSync
 * （EEXIST 时不覆盖）原样归还。多个等待者只有一个 rename 成功，输家 ENOENT 重试。
 */
export function acquireLock(lockPath: string, env: NodeJS.ProcessEnv): () => void {
  const deadline = Date.now() + lockTimeoutMs(env);
  for (;;) {
    try {
      const fd = openSync(lockPath, "wx", 0o600);
      try {
        writeFileSync(fd, String(process.pid));
      } finally {
        closeSync(fd); // 写失败也不许漏 fd（review #7）
      }
      return () => {
        try {
          unlinkSync(lockPath);
        } catch {
          // 已被 stale-break 抢掉也无妨
        }
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      try {
        const observed = statSync(lockPath);
        const rawHolder = readFileSync(lockPath, "utf8");
        const holder = Number(rawHolder);
        const oldEnough = Date.now() - observed.mtimeMs > LOCK_STALE_MIN_MS;
        let breakable = false;
        if (rawHolder.trim() === "" || !Number.isInteger(holder) || holder <= 0) {
          breakable = true; // 空/非法内容：持有者写 pid 前就崩了（review #7）
        } else {
          try {
            process.kill(holder, 0);
          } catch (killError) {
            breakable = (killError as NodeJS.ErrnoException).code === "ESRCH";
          }
        }
        if (breakable && oldEnough) {
          const claim = `${lockPath}.break.${process.pid}.${randomUUID()}`;
          try {
            renameSync(lockPath, claim);
            // inode 校验（review #8）：搬走的必须正是刚才检查过的那个文件。
            if (statSync(claim).ino === observed.ino) {
              unlinkSync(claim);
            } else {
              // 搬走了窗口期里新建的活锁——原样归还（linkSync 遇 EEXIST 不覆盖）。
              try {
                linkSync(claim, lockPath);
              } catch {
                // 已有更新的锁占位；被搬走的持有者由 append 后的自校验兜底
              }
              unlinkSync(claim);
            }
          } catch {
            // 别的等待者先认领了；正常重试
          }
          continue;
        }
      } catch {
        // 锁文件在读的瞬间被释放了；正常重试
      }
      if (Date.now() > deadline) {
        throw new Error(`channel lock timeout: ${lockPath}`);
      }
      sleepSync(LOCK_RETRY_MS);
    }
  }
}
