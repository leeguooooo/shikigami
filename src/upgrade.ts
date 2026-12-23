// `shikigami upgrade` and the daily "new version" notice, per the use-family convention
// (leeguooooo/plugins docs/upgrade.md): upgrade / upgrade --check / upgrade --json, exit 2 when the check or
// download fails. The upgrade reruns install.sh pinned to the checked tag, into the directory this binary runs
// from; companions (ocs, lark-cli-ext, …) are upgraded by the use manager, not here.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { skillPlaces } from "./skill.ts";
import { detectLang, type Locale } from "./i18n.ts";

interface Words {
  unchecked(why: string): string; current(v: string): string; source: string; serve: string; failed(exit: string): string; other(bin: string, got: string): string; done(v: string): string;
  available(latest: string, have: string): string;
}
const words: Record<Locale, Words> = {
  en: {
    unchecked: (why) => "could not check the latest release (" + why + ")", current: (v) => v + " is up to date", source: "running from source; update it with git pull",
    serve: "a running shikigami serve switches to the new version once no task is running", failed: (exit) => "upgrade failed (installer exit " + exit + "); the installed binary is unchanged",
    other: (bin, got) => "installer finished but " + bin + " reports " + (got || "nothing"), done: (v) => "upgraded to " + v, available: (latest, have) => latest + " is available (you have " + have + "). Upgrade: shikigami upgrade",
  },
  zh: {
    unchecked: (why) => "查不到最新版本（" + why + "）", current: (v) => v + " 已是最新", source: "现在是从源码运行，用 git pull 更新",
    serve: "正在运行的 shikigami serve 会在没有任务时换到新版本", failed: (exit) => "升级失败（安装脚本退出码 " + exit + "），原来的程序没动",
    other: (bin, got) => "安装脚本跑完了，但 " + bin + " 报的版本是 " + (got || "空的"), done: (v) => "已升级到 " + v, available: (latest, have) => "有新版本 " + latest + "（现在是 " + have + "）。升级：shikigami upgrade",
  },
  ja: {
    unchecked: (why) => "最新リリースを確認できませんでした（" + why + "）", current: (v) => v + " は最新です", source: "ソースから実行中です。git pull で更新してください",
    serve: "動作中の shikigami serve は、実行中のタスクがなくなった時点で新しい版に切り替わります", failed: (exit) => "アップグレードに失敗しました（インストーラーの終了コード " + exit + "）。元のバイナリはそのままです",
    other: (bin, got) => "インストーラーは完了しましたが、" + bin + " のバージョンは " + (got || "不明") + " です", done: (v) => v + " にアップグレードしました", available: (latest, have) => latest + " が公開されています（現在 " + have + "）。更新: shikigami upgrade",
  },
  es: {
    unchecked: (why) => "no se pudo consultar la última versión (" + why + ")", current: (v) => v + " está al día", source: "se ejecuta desde el código fuente; actualízalo con git pull",
    serve: "un shikigami serve en marcha pasa a la versión nueva cuando no haya tareas en curso", failed: (exit) => "falló la actualización (salida del instalador: " + exit + "); el programa instalado no cambió",
    other: (bin, got) => "el instalador terminó, pero " + bin + " indica " + (got || "nada"), done: (v) => "actualizado a " + v, available: (latest, have) => "hay una versión nueva, " + latest + " (tienes " + have + "). Actualiza: shikigami upgrade",
  },
};

export const NAME = "shikigami";
export const REPO = "leeguooooo/shikigami";
export const INSTALL_URL = `https://raw.githubusercontent.com/${REPO}/main/install.sh`;
const LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
/** Anonymous API calls hit rate limits; the public page redirects to /releases/tag/<tag> with no token. */
const LATEST_PAGE_URL = `https://github.com/${REPO}/releases/latest`;
export const LATEST_PAGE_URL_ENV = "SHIKIGAMI_UPGRADE_LATEST_PAGE_URL";
/** Tests: a local release endpoint and a local installer script instead of GitHub. */
export const LATEST_URL_ENV = "SHIKIGAMI_UPGRADE_LATEST_URL";
export const INSTALLER_ENV = "SHIKIGAMI_UPGRADE_INSTALLER";
export const UPDATE_CHECK_COMMAND = "_update-check";
const DAY_MS = 24 * 60 * 60 * 1000;

type Env = Record<string, string | undefined>;
export type Version = [number, number, number];

export function parseVersion(raw: string): Version | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(raw.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
}

/** Newest non-prerelease tag; never throws. */
export async function fetchLatest(env: Env = process.env, timeoutMs = 3000): Promise<{ tag: string } | { error: string }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const token = env.GITHUB_TOKEN || env.GH_TOKEN;
    const res = await fetch(env[LATEST_URL_ENV] || LATEST_URL, {
      signal: ctl.signal,
      headers: { "user-agent": NAME + "-upgrade", accept: "application/vnd.github+json", ...(token ? { authorization: "Bearer " + token } : {}) },
    });
    if (res.status === 403 || res.status === 429) {
      await res.body?.cancel();
      const page = await fetch(env[LATEST_PAGE_URL_ENV] || (env[LATEST_URL_ENV] ? "" : LATEST_PAGE_URL) || "about:blank", { signal: ctl.signal, redirect: "manual" }).catch(() => null);
      const loc = page?.headers.get("location") ?? "";
      const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/tag\/([^/?#]+)$/.exec(loc);
      if (m && m[1] === REPO && parseVersion(m[2])) return { tag: m[2] };
      return { error: "HTTP " + res.status + " (public release page gave no tag)" };
    }
    if (!res.ok) return { error: "HTTP " + res.status };
    const tag = ((await res.json()) as { tag_name?: unknown })?.tag_name;
    if (typeof tag !== "string" || !parseVersion(tag)) return { error: "unexpected release payload" };
    return { tag };
  } catch (e) {
    return { error: (e as Error).name === "AbortError" ? "timed out after " + timeoutMs + "ms" : String((e as Error).message ?? e) };
  } finally { clearTimeout(timer); }
}

/** The installed binary to replace; null when running from source under bun (upgrade with git pull). */
export function installedBinary(execPath = process.execPath): string | null {
  let p = execPath;
  try { p = realpathSync(execPath); } catch {}
  return /^bun(\.exe)?$/i.test(basename(p)) ? null : p;
}

export interface UpgradeDeps { env?: Env; execPath?: string; log?: (s: string) => void; err?: (s: string) => void; lang?: Locale }

/** Returns the exit code. */
export async function cmdUpgrade(current: string, flags: { check: boolean; json: boolean }, deps: UpgradeDeps = {}): Promise<number> {
  const env = deps.env ?? process.env, w = words[deps.lang ?? detectLang()];
  const log = deps.log ?? ((s) => process.stdout.write(s + "\n"));
  const err = deps.err ?? ((s) => process.stderr.write(s + "\n"));
  const latest = await fetchLatest(env);
  const latestV = "tag" in latest ? latest.tag.replace(/^v/, "") : null;
  const cur = parseVersion(current), lat = latestV ? parseVersion(latestV) : null;
  const behind = !!(cur && lat && compareVersions(cur, lat) < 0);
  if (flags.json) {
    log(JSON.stringify({ name: NAME, current, latest: latestV, update_available: behind, skills: skillPlaces(env).filter((p) => p.state !== "missing").map((p) => ({ channel: p.state === "yours" ? "own" : "installer", path: p.path, update: p.state === "yours" ? "" : "shikigami skill install" })), ...("error" in latest ? { error: latest.error } : {}) }, null, 2));
    return "error" in latest ? 2 : 0;
  }
  if ("error" in latest) { err(NAME + ": " + w.unchecked(latest.error)); return 2; }
  if (flags.check) { log(behind ? `${NAME} ${current} -> ${latestV}` : NAME + " " + w.current(current)); return 0; }
  if (!behind) { log(NAME + " " + w.current(current)); return 0; }
  const bin = installedBinary(deps.execPath);
  if (!bin) { err(NAME + ": " + w.source); return 2; }
  log(NAME + ": " + w.serve);
  log(`${NAME} ${current} -> ${latestV}`);
  const local = env[INSTALLER_ENV];
  const windows = process.platform === "win32" && !local;
  const run = spawnSync(windows?"powershell.exe":"sh", windows ?
    ["-NoProfile","-NonInteractive","-Command",`irm https://raw.githubusercontent.com/${REPO}/main/install.ps1 | iex`] : local ? [local] : ["-c", 'curl -fsSL "$1" | sh', "sh", INSTALL_URL], {
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...env, SHIKIGAMI_VERSION: latest.tag, SHIKIGAMI_INSTALL_DIR: dirname(bin) },
  });
  if (run.status !== 0) { err(NAME + ": " + w.failed(String(run.status ?? "spawn-failed"))); return 2; }
  // Read the version back from what was installed: a zero exit that left the old binary is a failure.
  const after = spawnSync(bin, ["--version"], { encoding: "utf8", env: { ...env, SHIKIGAMI_NO_UPDATE_CHECK: "1" } });
  const got = /^shikigami (\S+)/.exec(String(after.stdout ?? "").trim())?.[1] ?? "";
  if (got !== latestV) { err(NAME + ": " + w.other(bin, got)); return 2; }
  log(NAME + " " + w.done(latestV!));
  return 0;
}

// ---- daily notice ---------------------------------------------------------------------------------------------

function cachePath(env: Env): string {
  return join(env.XDG_CACHE_HOME || join(homedir(), ".cache"), NAME, "update-check.json");
}
function readCache(env: Env): { checked_at: number; latest: string | null } | null {
  try {
    const raw = JSON.parse(readFileSync(cachePath(env), "utf8"));
    return typeof raw.checked_at === "number" ? { checked_at: raw.checked_at, latest: typeof raw.latest === "string" ? raw.latest : null } : null;
  } catch { return null; }
}
function writeCache(env: Env, now: number, latest: string | null) {
  const p = cachePath(env);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify({ checked_at: Math.floor(now / 1000), latest }) + "\n");
}

/** Commands that never check: upgrade itself, version/help, the hidden ones, and the long-running services. */
export function noticeDisabled(env: Env, cmd: string | undefined): boolean {
  if (env.CI || env.SHIKIGAMI_NO_UPDATE_CHECK || env.USE_NO_UPDATE_CHECK) return true;
  return cmd === undefined || cmd.startsWith("_") || ["upgrade", "version", "--version", "help", "--help", "serve", "once"].includes(cmd);
}

/** One stderr line when the cached latest is newer; a stale cache sends a detached `_update-check`, never waited for. */
export function maybeNotice(current: string, cmd: string | undefined, selfCommand: string[], env: Env = process.env, now = Date.now()) {
  if (noticeDisabled(env, cmd)) return;
  const cache = readCache(env);
  const cur = parseVersion(current), lat = cache?.latest ? parseVersion(cache.latest) : null;
  if (cur && lat && compareVersions(cur, lat) < 0)
    process.stderr.write(NAME + " " + words[detectLang()].available(cache!.latest!, current) + "\n");
  if (cache && now - cache.checked_at * 1000 < DAY_MS) return;
  try {
    writeCache(env, now, cache?.latest ?? null); // claim the slot first: concurrent calls start one check
    const [c, ...a] = selfCommand;
    spawn(c, [...a, UPDATE_CHECK_COMMAND], { stdio: "ignore", detached: true, env: env as NodeJS.ProcessEnv }).unref();
  } catch { /* silent by convention */ }
}

export async function runUpdateCheck(env: Env = process.env) {
  const latest = await fetchLatest(env, 2000);
  writeCache(env, Date.now(), "tag" in latest ? latest.tag.replace(/^v/, "") : readCache(env)?.latest ?? null);
}

// ---- serve picks up an upgraded binary ------------------------------------------------------------------------

/** Identity of the installed binary on disk (install.sh replaces it with a new file); null when running from source. */
export function binaryStamp(execPath = process.execPath): string | null {
  const bin = installedBinary(execPath);
  if (!bin) return null;
  try { const st = statSync(bin); return [bin, st.ino, st.size, st.mtimeMs].join(":"); } catch { return null; }
}
