// Shows in Rex which tabs follow a Lark group (docs/lark.md, "Rex session and tab names"): 🟢 follows it, 🟡 paused,
// 🔴 cut off, ⚪ no longer follows one. Only the poller writes here. Best effort: without Rex nothing happens.
// The same look keeps a group with its session: a new conversation in the tab takes over, a restart of Rex reopens it.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { larkDir } from "./chat.ts";
import { addressOf, reopen, reopenDeps, sessionOf, startOf, transcript, type Place, type Start } from "./reopen.ts";

const EVERY_MS = 60_000;
/** Checks in a row before a tab turns red, so one slow answer does not. */
const MISSES = 3;
export const MARK = /^(?:🟢|🟡|🔴|⚪)\uFE0F?\s*/u;
/** The name Rex gives a tab nobody named. */
export const UNNAMED = /^Window [0-9a-f]{6,12}$/;
export const REX_APP = "/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex";

export type Tab = {
  block?: string; misses: number;
  /** Not running at the last look. */
  gone?: true;
  /** Seen closed while Rex kept running, so by the user or a crash: a restart does not open it again. */
  closed?: true;
  start?: Start;
  /** Since when `start` is the conversation here. */
  since?: number;
  place?: Place; name?: string;
  /** The run of the Rex server that had the tab, and the one that already tried to open it again. */
  server?: string; tried?: string;
};
export type Tabs = Record<string, Tab>;
export interface TabMember { chat: string; owner: string; title?: string; paused?: boolean }
export interface TabDeps {
  /** Runs rex; null when it failed. */
  rex: (...args: string[]) => string | null;
  /** The Rex block a process runs in. */
  blockOf: (pid: number) => string | null;
  /** Live address (lower case) → pid; null when the roster could not be read. */
  roster: () => Promise<Map<string, number> | null>;
  /** A group's name, for a tab nobody named. */
  title: (chat: string) => Promise<string | null>;
  restore?: Restore;
}
/** Keeping groups with their sessions; the marks work without it. */
export interface Restore {
  /** Changes when Rex restarts; null while it is not running. */
  server: () => string | null;
  start: (pid: number, known?: Start) => Promise<Start | null>;
  session: (pid: number) => { id: string; cwd: string } | null;
  running: (pid: number) => boolean;
  place: (block: string) => Place | null;
  /** When a conversation began; null when it has no file yet. */
  began: (id: string) => number | null;
  transfer: (chat: string, owner: string, to: string) => boolean;
  open: (owner: string, tab: Tab, title: string) => Promise<string | null>;
  now: () => number;
}

/** The same three states for other screens; undefined when the tab is not known (yet). */
export const tabIcon = (tab: Tab | undefined): string | undefined => (tab === undefined ? undefined : tab.misses >= MISSES ? "🔴" : "🟢");

const path = (env: NodeJS.ProcessEnv) => join(larkDir(env), "tabs.json");
export function readTabs(env: NodeJS.ProcessEnv): Tabs {
  try { return JSON.parse(readFileSync(path(env), "utf8")) as Tabs; } catch { return {}; }
}

/** Put the mark in front of the tab's name and keep the name. The name, or undefined when the tab is gone. */
async function mark(deps: TabDeps, block: string, icon: string, title: () => Promise<string | null>): Promise<string | undefined> {
  const out = deps.rex("window", "list", "-s", block, "--json");
  if (out === null) return undefined;
  const windows = (JSON.parse(out) as { windows?: { window_id: string; label?: string; layers?: { blocks?: { block_id: string }[] }[] }[] }).windows ?? [];
  const tab = windows.find((w) => w.layers?.some((l) => l.blocks?.some((b) => b.block_id === block)));
  if (tab === undefined) return undefined;
  const label = tab.label ?? "";
  let name = label.replace(MARK, "");
  if (name === "" || UNNAMED.test(name)) name = (await title().catch(() => null)) ?? name;
  const next = icon + " " + [...name.replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim()].slice(0, 58).join("");
  if (next !== label) deps.rex("window", "rename", tab.window_id, "-s", block, "--", next);
  return next.slice(icon.length + 1);
}

/** The new conversation in a closed session's tab, after /clear or a fresh start there. One picked with /resume is older and does not count. */
async function successor(tab: Tab, live: Map<string, number>, deps: TabDeps, r: Restore): Promise<Start | null> {
  const { start, block } = tab;
  if (start === undefined || block === undefined) return null;
  // Still there but missing from the roster: whatever else runs in its tab was started by it.
  const closed = !r.running(start.pid);
  for (const pid of new Set(live.values())) {
    const next = r.session(pid);
    if (next === null || next.id === start.id || (pid !== start.pid && !(closed && next.cwd === start.cwd))) continue;
    const began = r.began(next.id);
    if ((began === null || began >= (tab.since ?? 0)) && deps.blockOf(pid) === block) return r.start(pid);
  }
  return null;
}

/** One look at every tab. `unread`: groups Lark would not let us read this round. */
export async function markTabs(old: Tabs, members: readonly TabMember[], unread: readonly string[], deps: TabDeps): Promise<Tabs> {
  if (members.length === 0 && Object.keys(old).length === 0) return old;
  const live = await deps.roster();
  if (live === null) return old;
  const tabs: Tabs = {}, r = deps.restore, server = r?.server() ?? undefined;
  // Another computer's session, or a receiver without a session of its own, has no tab here.
  const local = members.filter((m) => !m.owner.includes("@") && !["agy", "cursor"].includes(m.owner.toLowerCase()));
  for (const owner of new Set(local.map((m) => m.owner))) {
    const mine = local.filter((m) => m.owner === owner);
    const pid = live.get(owner.toLowerCase());
    const tab: Tab = { ...old[owner], misses: old[owner]?.misses ?? 0 };
    const title = async () => mine[0]!.title ?? (await deps.title(mine[0]!.chat));
    if (pid !== undefined) {
      const block = deps.blockOf(pid) ?? undefined, start = await r?.start(pid, tab.start);
      if (start) { if (start.id !== tab.start?.id) tab.since = r!.now(); tab.start = start; }
      if (r !== undefined && block !== undefined && (block !== tab.block || server !== tab.server || tab.place === undefined)) tab.place = r.place(block) ?? undefined;
      tab.block = block;
      if (server !== undefined) tab.server = server;
      delete tab.gone; delete tab.closed;
    } else if (r !== undefined) {
      const next = await successor(tab, live, deps, r), to = next && addressOf(next.id);
      if (next && to && mine.filter((m) => r.transfer(m.chat, owner, to)).length > 0) {
        tabs[to] = { ...tab, misses: 0, start: next, since: r.now(), server };
        delete tabs[to].gone; delete tabs[to].closed;
        await mark(deps, tab.block!, mine.every((m) => m.paused) ? "🟡" : "🟢", title);
        continue;
      }
      tab.gone = true;
      if (tab.misses + 1 >= MISSES && server !== undefined && server === tab.server) tab.closed = true;
    }
    tab.misses = pid === undefined || mine.some((m) => unread.includes(m.chat)) ? tab.misses + 1 : 0;
    tabs[owner] = tab;
    // Rex or the Mac restarted and nobody came back by hand. One try per restart; after that the button is there.
    if (r !== undefined && tab.gone && !tab.closed && tab.misses >= MISSES && server !== undefined && tab.server !== undefined && tab.server !== server
      && tab.tried !== server && mine.some((m) => !m.paused)) {
      tab.tried = server;
      const block = await r.open(owner, tab, (await title().catch(() => null)) ?? owner);
      if (block !== null) { tab.block = block; tab.misses = 0; }
    }
    if (tab.block === undefined || (tab.misses > 0 && tab.misses < MISSES)) continue;
    tab.name = (await mark(deps, tab.block, tab.misses > 0 ? "🔴" : mine.every((m) => m.paused) ? "🟡" : "🟢", title)) ?? tab.name;
  }
  // Handed over or left: say so once, then the tab is the user's again.
  const used = new Set(Object.values(tabs).map((t) => t.block));
  for (const [owner, tab] of Object.entries(old))
    if ((tabs[owner] === undefined || ![undefined, tab.block].includes(tabs[owner].block)) && tab.block !== undefined && !used.has(tab.block)) await mark(deps, tab.block, "⚪", async () => null);
  return tabs;
}

export function rexBlockOf(pid: number): string | null {
  const ps = spawnSync("/bin/ps", ["eww", "-o", "command=", "-p", String(pid)], { encoding: "utf8", timeout: 5_000 });
  return /(?:^|\s)REX_BLOCK=(block:[0-9a-f-]{36})(?:\s|$)/.exec(ps.stdout ?? "")?.[1] ?? null;
}

let last = 0;
/** Called by every poll round; looks at most once a minute. */
export async function refreshTabs(env: NodeJS.ProcessEnv, members: readonly TabMember[], unread: readonly string[], deps: Pick<TabDeps, "roster" | "title"> & Pick<Restore, "transfer">, now = Date.now()): Promise<void> {
  if (now - last < EVERY_MS) return;
  last = now;
  // The login item's PATH does not include Rex.
  const bin = Bun.which("rex", { PATH: env.PATH ?? "" }) ?? (existsSync(REX_APP) ? REX_APP : null);
  if (bin === null) return;
  try {
    const old = readTabs(env);
    const rex = (...args: string[]) => {
      const dash = args.indexOf("--"), at = dash < 0 ? args.length : dash;
      const r = spawnSync(bin, [...args.slice(0, at), "--autostart=false", "--timeout", "3s", ...args.slice(at)], { env, encoding: "utf8", timeout: 5_000 });
      return r.status === 0 ? r.stdout : null;
    };
    const read = <T>(pick: (data: any) => T | undefined, ...args: string[]): T | null => { try { return pick(JSON.parse(rex(...args) ?? "null")) ?? null; } catch { return null; } };
    const tabs = await markTabs(old, members, unread, { ...deps, blockOf: rexBlockOf, rex, restore: {
      transfer: deps.transfer, start: startOf, session: sessionOf, now: Date.now,
      server: () => read<string>((s) => s?.instance_id, "server", "status", "--json"),
      running: (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return (error as { code?: string }).code === "EPERM"; } },
      place: (block): Place | null => {
        const session = read<string>((b) => b?.session_id, "block", "inspect", block, "-s", block, "--json");
        return session === null ? null : { session, label: read<string>((l) => l?.sessions?.find((s: { session_id: string }) => s.session_id === session)?.label, "session", "list", "--json") ?? undefined };
      },
      began: (id) => { const file = transcript(id); return file === null ? null : statSync(file).birthtimeMs; },
      open: (owner, tab, title) => reopen(owner, tab, title, env, reopenDeps(env, async (_, ...args) => rex(...args))),
    } });
    if (JSON.stringify(tabs) === JSON.stringify(old)) return;
    writeFileSync(path(env) + ".tmp", JSON.stringify(tabs), { mode: 0o600 });
    renameSync(path(env) + ".tmp", path(env));
  } catch { /* a label is a convenience */ }
}
