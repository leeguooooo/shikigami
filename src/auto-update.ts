// Keeps shikigami current without anybody doing something. About once an hour whatever runs anyway, a service or a command
// in a session, starts one short process in the background. It looks for a new version and installs it with the same
// code as `shikigami upgrade`. Sessions that were open before are told once.
import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { spawnDetached } from "./detach.ts";
import { CHAT_APPS, detectLang, type Locale } from "./i18n.ts";
import { selfCommand } from "./idle.ts";
import { day as built } from "./built.ts" with { type: "macro" };
import { brewed } from "./brew.ts";
import { news, type News } from "./news.ts";
import { published, ripe, urgentAfter } from "./published.ts";
import { keepCounted } from "./stats.ts";
import { autoUpdates, cacheDir, goesFirst, noteFound, readFound, shikigamiHome, steadyUpdates, TELL_AFTER, type Env } from "./update-state.ts";
import { cmdUpgrade, compareVersions, fetchLatest, installedBinary, NAME, OTHER_RUNS, parseVersion, type UpgradeDeps } from "./upgrade.ts";
import { ask, brings, kept } from "./whats-new.ts";

export const UPDATE_CHECK_COMMAND = "_update-check";
const MINUTE = 60, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
/** After so long an update no longer waits for a quiet moment. The services take over unfinished work anyway. */
const PATIENCE = 2 * HOUR;
/** Computers take a new version one after the other over this time, so that a bad one can be taken back
 * (scripts/withdraw.sh) before it is everywhere. */
const SPREAD = 3 * HOUR;
/** Releases that follow each other quickly keep nobody waiting for longer. */
const BEHIND = 12 * HOUR;
/** Where this computer stands in that order, from 0 to 1. Always the same place. */
const place = (env: Env): number => createHash("sha256").update(hostname() + "\n" + (env.HOME || homedir())).digest().readUInt32BE(0) / 2 ** 32;

interface Words {
  /** Nobody hears more than one of these four. more: how far behind, and what is new. */
  off(latest: string, have: string, more: string): string; failed(latest: string, have: string, why: string, more: string): string; pinned(latest: string, have: string, more: string): string;
  unsure(since: string, why: string, have: string, day: string): string;
  days(n: number): string; brings(what: string): string;
  /** For the user, in the app. */
  behind(days: number): string; unknown: string; unknownText(since: string, have: string, day: string): string; how: string;
  now(v: string, news: string): string;
}
const words: Record<Locale, Words> = {
  en: {
    off: (latest, have, more) => latest + " is available (you have " + have + more + ". The user turned automatic updates off: tell them once what is new, and ask before you run shikigami upgrade",
    failed: (latest, have, why, more) => latest + " is available (you have " + have + "), but it could not be installed automatically" + (why && " (" + why + ")") + more + ". Run: shikigami upgrade",
    pinned: (latest, have, more) => latest + " is available (you have " + have + more + ". Homebrew holds it back because it is pinned: tell the user once what is new. If they want it, run: brew unpin shikigami && shikigami upgrade",
    unsure: (since, why, have, day) => "no newer version could be looked up since " + since + " (" + why + "). This is " + have + " of " + day + " and may be out of date: do not call it the newest. Tell the user once. When GitHub can be reached again, through a proxy perhaps, run: shikigami upgrade",
    days: (n) => ", " + n + (n === 1 ? " day" : " days") + " behind", brings: (what) => ". New: " + what,
    behind: (n) => "Shikigami is " + n + " days behind", unknown: "Shikigami cannot look for updates", unknownText: (since, have, day) => "This is " + have + " of " + day + ". GitHub has not answered since " + since + ". Check the network or the proxy.", how: "To update, tell your AI “update Shikigami”.",
    now: (v, news) => "was updated to " + v + (news && ": " + news) + ".",
  },
  zh: {
    off: (latest, have, more) => "有新版本 " + latest + "（现在是 " + have + more + "。用户关掉了自动更新：把新版多了什么告诉用户一次，先问过再运行 shikigami upgrade",
    failed: (latest, have, why, more) => "有新版本 " + latest + "（现在是 " + have + "），自动更新没成功" + (why && "（" + why + "）") + more + "。请运行：shikigami upgrade",
    pinned: (latest, have, more) => "有新版本 " + latest + "（现在是 " + have + more + "。Homebrew 里固定了版本，所以没更新：把新版多了什么告诉用户一次。用户要更新就运行：brew unpin shikigami && shikigami upgrade",
    unsure: (since, why, have, day) => "从 " + since + " 起一直查不到有没有新版（" + why + "）。现在是 " + day + " 的 " + have + "，可能已经旧了，不要说成最新版。告诉用户一次。能连上 GitHub 以后（可能要开代理）运行：shikigami upgrade",
    days: (n) => "，落后 " + n + " 天", brings: (what) => "。新版多了：" + what,
    behind: (n) => "式神落后 " + n + " 天了", unknown: "式神查不到新版", unknownText: (since, have, day) => "现在是 " + day + " 的 " + have + "。从 " + since + " 起一直连不上 GitHub，请检查网络或代理。", how: "想更新，跟 AI 说「更新式神」就行。",
    now: (v, news) => "已更新到 " + v + (news && "：" + news) + "。",
  },
  ja: {
    off: (latest, have, more) => latest + " が公開されています（現在 " + have + more + "。自動更新はユーザーがオフにしています。新しい点を一度だけ伝え、shikigami upgrade を実行する前に確認してください",
    failed: (latest, have, why, more) => latest + " が公開されています（現在 " + have + "）が、自動更新できませんでした" + (why && "（" + why + "）") + more + "。実行してください: shikigami upgrade",
    pinned: (latest, have, more) => latest + " が公開されています（現在 " + have + more + "。Homebrew で固定されているため更新していません。新しい点を一度だけ伝え、希望されたら実行してください: brew unpin shikigami && shikigami upgrade",
    unsure: (since, why, have, day) => since + " から新しい版を確認できていません（" + why + "）。現在は " + day + " の " + have + " で、古い可能性があります。最新とは言わないでください。ユーザーに一度だけ伝え、GitHub に接続できたら（プロキシが要ることもあります）実行してください: shikigami upgrade",
    days: (n) => "、" + n + " 日遅れ", brings: (what) => "。新しい点：" + what,
    behind: (n) => "式神が " + n + " 日遅れています", unknown: "式神の新しい版を確認できません", unknownText: (since, have, day) => "現在は " + day + " の " + have + " です。" + since + " から GitHub に接続できません。ネットワークかプロキシを確認してください。", how: "更新するには、AI に「式神を更新して」と言ってください。",
    now: (v, news) => v + " に更新されました" + (news && "：" + news) + "。",
  },
  es: {
    off: (latest, have, more) => "hay una versión nueva, " + latest + " (tienes " + have + more + ". El usuario desactivó las actualizaciones automáticas: cuéntale una vez qué hay de nuevo y pregúntale antes de ejecutar shikigami upgrade",
    failed: (latest, have, why, more) => "hay una versión nueva, " + latest + " (tienes " + have + "), pero no se pudo instalar automáticamente" + (why && " (" + why + ")") + more + ". Ejecuta: shikigami upgrade",
    pinned: (latest, have, more) => "hay una versión nueva, " + latest + " (tienes " + have + more + ". Homebrew la retiene porque está fijada: cuéntale una vez al usuario qué hay de nuevo. Si la quiere, ejecuta: brew unpin shikigami && shikigami upgrade",
    unsure: (since, why, have, day) => "no se ha podido buscar una versión nueva desde el " + since + " (" + why + "). Esta es la " + have + " del " + day + " y puede estar anticuada: no digas que es la última. Díselo una vez al usuario. Cuando se llegue a GitHub, quizá con un proxy, ejecuta: shikigami upgrade",
    days: (n) => ", " + n + (n === 1 ? " día" : " días") + " de retraso", brings: (what) => ". Novedades: " + what,
    behind: (n) => "Shikigami lleva " + n + " días de retraso", unknown: "Shikigami no puede buscar versiones nuevas", unknownText: (since, have, day) => "Esta es la " + have + " del " + day + ". GitHub no responde desde el " + since + ". Revisa la red o el proxy.", how: "Para actualizar, dile a tu IA «actualiza Shikigami».",
    now: (v, news) => "se actualizó a " + v + (news && ": " + news) + ".",
  },
};
const older = (a: string, b: string | null): boolean => { const x = parseVersion(a), y = b ? parseVersion(b) : null; return !!x && !!y && compareVersions(x, y) < 0; };

const muted = (env: Env) => !!(env.CI || env.SHIKIGAMI_NO_UPDATE_CHECK || env.USE_NO_UPDATE_CHECK);
/** Commands that say nothing about updates: upgrade itself, version/help, the hidden ones, and the long-running services. */
export function noticeDisabled(env: Env, cmd: string | undefined): boolean {
  return muted(env) || cmd === undefined || cmd.startsWith("_") || ["upgrade", "version", "--version", "help", "--help", "serve", "once"].includes(cmd);
}

// ---- in the background ----------------------------------------------------------------------------------------

/** Starts a look for a new version when one is due, never waited for. Cheap enough for every round of a service. */
export function keepCurrent(env: Env = process.env, now = Date.now() / 1000, self = selfCommand(), execPath = process.execPath): boolean {
  if (muted(env) || !installedBinary(execPath)) return false;
  try {
    const next = readFound(env).next_at ?? 0;
    if (now < next && next < now + 2 * DAY) return false; // a clock that was set back does not end the updates
    noteFound(env, { next_at: Math.floor(now + 15 * MINUTE) }); // claimed first: others that come now start none
    const log = openSync(join(cacheDir(env), "update.log"), "w", 0o600);
    try { spawnDetached(self[0]!, [...self.slice(1), UPDATE_CHECK_COMMAND], { cwd: homedir(), stdio: ["ignore", log, log], env: env as NodeJS.ProcessEnv }).unref(); } finally { closeSync(log); }
    return true;
  } catch { return false; /* the next round */ }
}

/** Is on-call writing or sending, or does a task run? What cannot be read is no reason to wait. */
export function working(env: Env = process.env, now = Date.now()): boolean {
  const home = shikigamiHome(env);
  const ask = (path: string, sql: string): any[] => {
    if (!existsSync(path)) return [];
    try { const db = new Database(path, { readonly: true }); try { return db.query(sql).all(); } finally { db.close(); } } catch { return []; }
  };
  const alive = (path: string, sql: string) => now - Number(ask(path, sql)[0]?.v ?? 0) < 2 * 60_000;
  const lark = join(home, "oncall", "desk.sqlite"), tasks = join(home, "state.sqlite");
  // A draft whose time is over is not being written: its app was signed out or closed meanwhile, and nobody looked again.
  const goesOn = (r: { status?: string; until?: number }) => r.status === "sending" || (r.status === "drafting" && !(r.until && r.until < now - MINUTE * 1000));
  if (alive(lark, "select v from local where k='heartbeat'")) for (const desk of [lark, ...readdirSync(join(home, "oncall")).filter((d) => CHAT_APPS.some((a) => a !== "lark" && d.split("~")[0] === a)).map((d) => join(home, "oncall", d, "desk.sqlite"))])
    for (const { v } of ask(desk, "select v from local where k glob 'room:*' and v!='null' order by rowid")) try { if (goesOn(JSON.parse(v))) return true; } catch { /* not a room */ }
  return alive(tasks, "select v from control where k='heartbeat'") && ask(tasks, "select id from runs where ended is null limit 1").length > 0;
}

export interface Around extends UpgradeDeps { now?: () => number; working?: () => boolean; /** How long to wait for a quiet moment before trying again later. */ quiet?: number; pause?: number; /** Instead of this computer's place in the order. */ place?: number }
/** The process in the background: looks, waits for a quiet moment, installs. */
export async function updateCheck(current: string, around: Around = {}): Promise<"current" | "off" | "later" | "waits" | "done" | "failed"> {
  const env = around.env ?? process.env, now = around.now ?? (() => Date.now() / 1000), later = (s: number) => ({ next_at: Math.floor(now() + s) });
  forget(env);
  const no = (why: string) => { // offline, mostly: no failure of the update
    const had = readFound(env);
    noteFound(env, { unsure_at: had.unsure_at || Math.floor(now()), misses: (had.misses ?? 0) + 1, unsure: why.slice(0, 200), ...later(10 * MINUTE) });
    console.error(why);
    return "failed" as const;
  };
  const latest = await fetchLatest(env);
  if ("error" in latest) return no(latest.error);
  const v = latest.tag.replace(/^v/, "");
  const asked = { unsure_at: 0, misses: 0, unsure: "" }, waits = autoUpdates(env) && steadyUpdates(env);
  noteFound(env, { checked_at: Math.floor(now()), latest: v, ...(waits && older(current, v) ? {} : asked), ...later(HOUR) });
  if (!older(current, v)) { noteFound(env, { fails: 0, error: "", waits: 0, first: "", behind_at: 0, pinned: "", ...(older(v, current) ? { withdrawn: current } : {}) }); return "current"; }
  const had = readFound(env), at = now(), past = (t: number | undefined) => (t && t <= at ? t : at);
  // Whoever stays behind is told what they miss.
  const learn = async () => { if (!kept(env).versions[v]) await ask(env); };
  if (muted(env) || !autoUpdates(env) || !installedBinary(around.execPath)) { noteFound(env, { behind_at: Math.floor(past(had.behind_at)) }); await learn(); return "off"; }
  const first = had.first === v ? past(had.first_at) : at, behind = past(had.behind_at);
  noteFound(env, { first: v, first_at: Math.floor(first), behind_at: Math.floor(behind) });
  // Whoever has a version that was taken back gets the next one at once.
  const taken = had.withdrawn === current;
  if (taken) noteFound(env, asked);
  let to: string | undefined;
  if (waits && !taken) {
    const list = await published(env, at);
    if ("error" in list) return no(list.error);
    noteFound(env, asked);
    const x = ripe(list, current, at, brewed(around.execPath) ? behind : undefined);
    if (!x.to) { noteFound(env, { next_at: Math.ceil(Math.min(x.next, at + HOUR)) }); await learn(); return "later"; }
    if (x.to !== v) to = x.to;
  } else if (!taken) {
    const due = Math.min(first + (around.place ?? (goesFirst(env) ? 0 : place(env))) * SPREAD, behind + BEHIND);
    if (at < due) {
      // What repairs something serious waits for no turn. The notes of a version are read once.
      const list = had.read === v ? [] : await published(env, at);
      if (Array.isArray(list)) noteFound(env, { read: v });
      if (!Array.isArray(list) || !urgentAfter(list, current)) { noteFound(env, { next_at: Math.ceil(Math.min(due, at + HOUR)) }); await learn(); return "later"; }
    }
  }
  const busy = around.working ?? (() => working(env)), since = readFound(env).waits || now(), until = Date.now() + (around.quiet ?? 5 * 60_000);
  while (busy() && now() - since < PATIENCE) {
    if (Date.now() >= until) { noteFound(env, { waits: Math.floor(since), ...later(5 * MINUTE) }); return "waits"; }
    await Bun.sleep(around.pause ?? 2000);
  }
  if (!autoUpdates(env)) return "off"; // turned off in the meantime
  if (steadyUpdates(env) !== waits) { noteFound(env, later(MINUTE)); return "later"; }
  let why = "";
  const code = await cmdUpgrade(current, { check: false, json: false }, { wait: 0, ...around, env, ...(to ? { to } : {}), err: (s) => { why = s.replace(NAME + ": ", ""); (around.err ?? console.error)(s); } });
  if (code === 0) { noteFound(env, later(HOUR)); if (readFound(env).pinned) await learn(); return "done"; }
  if (code === OTHER_RUNS) { noteFound(env, later(10 * MINUTE)); return "waits"; }
  const fails = (readFound(env).fails ?? 0) + 1;
  noteFound(env, { fails, error: why.slice(0, 200), waits: 0, ...later(Math.min(2 ** (fails - 1), 6) * HOUR) });
  if (fails >= TELL_AFTER) await learn();
  return "failed";
}

// ---- what does not end by itself -------------------------------------------------------------------------------

interface Stuck { why: "off" | "failed" | "pinned" | "unsure"; days: number; /** Once for the installed version, however many come out. */ key: string; line: string; title: string; text: string }
const UNSURE = 2 * DAY, YOUNG = 3 * DAY, LATE_DAYS = 7;
/** Why this version stays, though it may be old; null when it is the newest, or the next look will see to it. */
export function stuck(current: string, env: Env, now: number, lang: Locale = detectLang(), born: string = built()): Stuck | null {
  const f = readFound(env), auto = autoUpdates(env), w = words[lang], cjk = lang === "zh" || lang === "ja";
  if (older(current, f.latest)) {
    const why = !auto ? "off" : f.pinned ? "pinned" : (f.fails ?? 0) >= TELL_AFTER ? "failed" : null;
    if (why) {
      const x = brings(kept(env), current, f.latest!, now), days = Math.max(x.days, f.behind_at ? Math.floor((now - f.behind_at) / DAY) : 0);
      const what = x.titles.map((t) => t[lang]).join(cjk ? "；" : "; "), late = days > 0 ? w.days(days) : "", end = cjk ? "）" : ")", more = what && w.brings(what);
      const line = why === "failed" ? w.failed(f.latest!, current + late, f.error ?? "", more) : w[why](f.latest!, current, late + end + more);
      return { why, days, key: why + ":" + current, line, title: w.behind(days), text: [what && w.brings(what).replace(/^[.。] ?/, "") + (cjk ? "。" : "."), w.how].filter(Boolean).join(cjk ? "" : " ") };
    }
  }
  if (!f.unsure_at || now - f.unsure_at < UNSURE || (f.misses ?? 0) < 6 || now - Date.parse(born + "T00:00:00Z") / 1000 <= YOUNG) return null;
  const since = new Date(f.unsure_at * 1000).toISOString().slice(0, 10);
  return { why: "unsure", days: 0, key: (auto ? "unsure:" : "off:") + current, line: w.unsure(since, f.unsure ?? "", current, born), title: w.unknown, text: w.unknownText(since, current, born) + (cjk ? "" : " ") + w.how };
}
/** For the service: what the user has to hear now, once for the installed version. Whoever turned updates off and heard of it in a session does not hear it again. */
export function overdue(current: string, lang?: Locale, { env = process.env as Env, now = Date.now() / 1000, execPath = process.execPath, born = undefined as string | undefined } = {}): { title: string; text: string } | null {
  if (muted(env) || !installedBinary(execPath)) return null;
  const x = stuck(current, env, now, lang, born), f = readFound(env);
  if (!x || (x.why !== "unsure" && x.days <= LATE_DAYS) || f.rang === x.key || (x.key.startsWith("off:") && f.said === x.key)) return null;
  noteFound(env, { rang: x.key, ...(x.key.startsWith("off:") ? { said: x.key } : {}) });
  return { title: x.title, text: x.text };
}
/** The user has read it on the overview. */
export function readLate(current: string, env: Env = process.env): void { const f = readFound(env); if (f.rang?.endsWith(":" + current)) noteFound(env, { closed: f.rang }); }

/** What the app shows about it. */
export function updateView(current: string, lang?: Locale, env: Env = process.env, now = Date.now() / 1000) {
  const f = readFound(env), x = f.rang && f.rang !== f.closed ? stuck(current, env, now, lang) : null;
  return { ...(x && x.key === f.rang ? { late: { title: x.title, text: x.text, ...(x.why === "off" || x.why === "failed" ? { can: true } : {}) } } : {}), latest: f.latest ?? "", ...(older(current, f.latest) ? { news: brings(kept(env), current, f.latest!, now).all.slice(0, 100).map((n) => ({ version: n.version, day: n.day, text: n.title[lang ?? detectLang()] })) } : {}), ...(f.checked_at > 0 ? { checked: new Date(f.checked_at * 1000).toISOString() } : {}), ...((f.fails ?? 0) >= TELL_AFTER ? { failed: true } : {}) };
}

// ---- what a session is told -----------------------------------------------------------------------------------

const SESSIONS = ["CODEX_THREAD_ID", "CLAUDE_CODE_SESSION_ID", "OCS_PI_SESSION_ID", "PI_SESSION_ID", "OPENCODE_SESSION_ID", "GROK_SESSION_ID", "HERMES_SESSION_ID"];
const seenDir = (env: Env) => join(cacheDir(env), "sessions");

/** What a session has used, as "who" or "lark oncall ask": the command alone, never a name or an id. */
function used(args: readonly string[]): string {
  const [app = "", sub, op] = args, word = (s?: string) => s !== undefined && /^[a-z][a-z-]*$/.test(s);
  if (!word(app)) return "";
  if (!(app === "oncall" || app === "mail" || app === "x" || (CHAT_APPS as readonly string[]).includes(app)) || !word(sub)) return app;
  return [app, sub, ...((sub === "oncall" || sub === "party") && word(op) ? [op] : [])].join(" ");
}
/** since: the version it began with. used: its commands. told: the versions it heard of. */
interface Seen { since: string; used: string[]; told: string[] }
function seen(text: string): Seen {
  try { const x = JSON.parse(text) as Seen; if (typeof x?.since === "string" && Array.isArray(x.used) && Array.isArray(x.told)) return x; } catch { /* written before 0.96: the version alone */ }
  return { since: text, used: [], told: [] };
}

/** The line for a session that is older than a change in something it uses; "" for one that is new, was told, uses nothing of
 * it, or is none. What it does not use yet it hears when it first does. It does not read the whole skill again for that (#800).
 * heard: the session sees what is said now. Else only a new one is noted, and the line stays for later. */
export function newsFor(current: string, env: Env, lang: Locale = detectLang(), table: Record<string, News> = news, heard = true, args: readonly string[] = []): string {
  const key = SESSIONS.find((k) => env[k]);
  if (!key) return "";
  const dir = seenDir(env), at = join(dir, createHash("sha256").update(env[key]!).digest("hex").slice(0, 24));
  let had = "";
  try { had = readFileSync(at, "utf8").trim(); } catch { /* its first command */ }
  if (had && !heard) return "";
  const s = had ? seen(had) : { since: current, used: [], told: [] }, cmd = heard ? used(args) : "";
  if (cmd && !s.used.includes(cmd)) s.used.push(cmd);
  const fresh = !heard ? [] : Object.keys(table).filter((v) => older(s.since, v) && !older(current, v) && !s.told.includes(v) && (table[v]!.about === undefined || s.used.some((u) => table[v]!.about!.test(u))))
    .sort((a, b) => compareVersions(parseVersion(b)!, parseVersion(a)!));
  s.told.push(...fresh);
  const text = JSON.stringify(s);
  if (text !== had) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(at, text + "\n");
  }
  if (fresh.length === 0) return "";
  return NAME + " " + words[lang].now(current, fresh.slice(0, 3).map((v) => table[v]![lang]).join(lang === "zh" || lang === "ja" ? "；" : "; "));
}
/** Sessions of long ago. */
function forget(env: Env) {
  try { for (const f of readdirSync(seenDir(env))) { const at = join(seenDir(env), f); if (Date.now() - statSync(at).mtimeMs > 60 * DAY * 1000) unlinkSync(at); } } catch { /* none yet */ }
}

/** The hook of Claude Code and Codex, which runs after each of their commands. No session sees what it says on stderr. */
export const isHook = (args: readonly string[]): boolean => args.length === 2 && args[0] === "lark" && args[1] === "hook";

/** For every command: what a session has to know, on stderr, and a look for a new version when one is due. */
export function maybeNotice(current: string, args: readonly string[], env: Env = process.env, now = Date.now() / 1000, say = (s: string) => { process.stderr.write(s + "\n"); }) {
  const [cmd, sub] = args;
  if (noticeDisabled(env, cmd) || sub?.startsWith("_")) return;
  try {
    // Some read both streams as one.
    if (isHook(args)) newsFor(current, env, undefined, undefined, false);
    else if (!args.some((a) => a === "--json" || a.startsWith("--format") || a === "--jq")) {
      const line = newsFor(current, env, undefined, undefined, true, args);
      if (line) say(line);
      const found = readFound(env), x = stuck(current, env, now);
      // What failed is for the session to put right, so it hears of it every day. The rest is the user's choice.
      if (x && (x.why === "failed" ? found.told !== found.latest || now - (found.told_at ?? 0) >= DAY : found.said !== x.key)) {
        say(NAME + " " + x.line);
        noteFound(env, x.why === "failed" ? { told: found.latest!, told_at: Math.floor(now) } : { said: x.key });
      }
    }
  } catch { /* no reason to fail a command */ }
  keepCurrent(env, now);
  keepCounted(env);
}
