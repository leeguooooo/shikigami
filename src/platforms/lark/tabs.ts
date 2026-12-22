// Shows in Rex which tabs follow a Lark group (docs/lark.md, "Rex session and tab names"): 🟢 follows it, 🟡 paused,
// 🔴 cut off, ⚪ no longer follows one. Only the poller writes here. Best effort: without Rex nothing happens.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { larkDir } from "./chat.ts";

const EVERY_MS = 60_000;
/** Checks in a row before a tab turns red, so one slow answer does not. */
const MISSES = 3;
const MARK = /^(?:🟢|🟡|🔴|⚪)\uFE0F?\s*/u;
/** The name Rex gives a tab nobody named. */
const UNNAMED = /^Window [0-9a-f]{6,12}$/;
const REX_APP = "/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex";

type Tab = { block?: string; misses: number };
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
}

/** The same three states for other screens; undefined when the tab is not known (yet). */
export const tabIcon = (tab: Tab | undefined): string | undefined => (tab === undefined ? undefined : tab.misses >= MISSES ? "🔴" : "🟢");

const path = (env: NodeJS.ProcessEnv) => join(larkDir(env), "tabs.json");
export function readTabs(env: NodeJS.ProcessEnv): Tabs {
  try { return JSON.parse(readFileSync(path(env), "utf8")) as Tabs; } catch { return {}; }
}

/** Put the mark in front of the tab's name and keep the name. False when the tab is gone. */
async function mark(deps: TabDeps, block: string, icon: string, title: () => Promise<string | null>): Promise<boolean> {
  const out = deps.rex("window", "list", "-s", block, "--json");
  if (out === null) return false;
  const windows = (JSON.parse(out) as { windows?: { window_id: string; label?: string; layers?: { blocks?: { block_id: string }[] }[] }[] }).windows ?? [];
  const tab = windows.find((w) => w.layers?.some((l) => l.blocks?.some((b) => b.block_id === block)));
  if (tab === undefined) return false;
  const label = tab.label ?? "";
  let name = label.replace(MARK, "");
  if (name === "" || UNNAMED.test(name)) name = (await title().catch(() => null)) ?? name;
  const next = icon + " " + [...name.replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim()].slice(0, 58).join("");
  if (next !== label) deps.rex("window", "rename", tab.window_id, "-s", block, "--", next);
  return true;
}

/** One look at every tab. `unread`: groups Lark would not let us read this round. */
export async function markTabs(old: Tabs, members: readonly TabMember[], unread: readonly string[], deps: TabDeps): Promise<Tabs> {
  if (members.length === 0 && Object.keys(old).length === 0) return old;
  const live = await deps.roster();
  if (live === null) return old;
  const tabs: Tabs = {};
  // Another computer's session, or a receiver without a session of its own, has no tab here.
  const local = members.filter((m) => !m.owner.includes("@") && !["agy", "cursor"].includes(m.owner.toLowerCase()));
  for (const owner of new Set(local.map((m) => m.owner))) {
    const mine = local.filter((m) => m.owner === owner);
    const pid = live.get(owner.toLowerCase());
    const tab: Tab = { block: old[owner]?.block, misses: old[owner]?.misses ?? 0 };
    if (pid !== undefined) tab.block = deps.blockOf(pid) ?? undefined;
    tab.misses = pid === undefined || mine.some((m) => unread.includes(m.chat)) ? tab.misses + 1 : 0;
    tabs[owner] = tab;
    if (tab.block === undefined || (tab.misses > 0 && tab.misses < MISSES)) continue;
    await mark(deps, tab.block, tab.misses > 0 ? "🔴" : mine.every((m) => m.paused) ? "🟡" : "🟢", async () => mine[0]!.title ?? (await deps.title(mine[0]!.chat)));
  }
  // Handed over or left: say so once, then the tab is the user's again.
  const used = new Set(Object.values(tabs).map((t) => t.block));
  for (const [owner, tab] of Object.entries(old))
    if (tabs[owner] === undefined && tab.block !== undefined && !used.has(tab.block)) await mark(deps, tab.block, "⚪", async () => null);
  return tabs;
}

export function rexBlockOf(pid: number): string | null {
  const ps = spawnSync("/bin/ps", ["eww", "-o", "command=", "-p", String(pid)], { encoding: "utf8", timeout: 5_000 });
  return /(?:^|\s)REX_BLOCK=(block:[0-9a-f-]{36})(?:\s|$)/.exec(ps.stdout ?? "")?.[1] ?? null;
}

let last = 0;
/** Called by every poll round; looks at most once a minute. */
export async function refreshTabs(env: NodeJS.ProcessEnv, members: readonly TabMember[], unread: readonly string[], deps: Pick<TabDeps, "roster" | "title">, now = Date.now()): Promise<void> {
  if (now - last < EVERY_MS) return;
  last = now;
  // The login item's PATH does not include Rex.
  const bin = Bun.which("rex", { PATH: env.PATH ?? "" }) ?? (existsSync(REX_APP) ? REX_APP : null);
  if (bin === null) return;
  try {
    const old = readTabs(env);
    const tabs = await markTabs(old, members, unread, { ...deps, blockOf: rexBlockOf, rex: (...args) => {
      const dash = args.indexOf("--"), at = dash < 0 ? args.length : dash;
      const r = spawnSync(bin, [...args.slice(0, at), "--autostart=false", "--timeout", "3s", ...args.slice(at)], { env, encoding: "utf8", timeout: 5_000 });
      return r.status === 0 ? r.stdout : null;
    } });
    if (JSON.stringify(tabs) === JSON.stringify(old)) return;
    writeFileSync(path(env) + ".tmp", JSON.stringify(tabs), { mode: 0o600 });
    renameSync(path(env) + ".tmp", path(env));
  } catch { /* a label is a convenience */ }
}
