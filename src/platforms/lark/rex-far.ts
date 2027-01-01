// A tab of Rex on another Mac of the user, shown in the Rex of this one (docs/oncall.md). That Mac says which tab it is and
// which server has it; this one looks for that server among the hosts its Rex knows, and has its own app switch there.
// Names decide nothing about the server: it is known by the ID of its run. No address goes into a log or an error.
import type { CliResult } from "../types.ts";
import { appsHere, appsOf, exec, rexSays, type Exec, type RexClient } from "./oncall-jump.ts";

/** What the Mac with the tab tells. */
export interface FarTab { /** The run of its Rex server. */ server: string; session: string; window: string; /** Where Rex itself serves it to the user's other devices, if they switched that on. */ at?: string }
/** `apart`: the Rex here is not connected to that Mac; with `can` it can be, at the address that came along.
 * `blocked`: Rex does not let itself be controlled. `unsure`: several Macs go by the name of this one there. */
export type Shown = { is: "ok" | "norex" | "blocked" | "gone" | "unsure" } | { is: "apart"; can?: true };

const ID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const SERVER = new RegExp("^" + ID + "$"), SESSION = new RegExp("^session:" + ID + "$"), WINDOW = new RegExp("^window:" + ID + "$");
const ADDRESS = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?$/i;

/** On the Mac that has it: which tab a pane is in. Nothing on its screen changes. */
export async function tabOf(block: string, run: Exec): Promise<FarTab | undefined> {
  const [found, who] = await Promise.all([run("rex", "block", "inspect", block, "-s", block, "--json"), run("rex", "whoami", "--json")]);
  try {
    const { session_id: session, block: { window_id: window } } = JSON.parse(found ?? "") as { session_id: string; block: { window_id: string } };
    const { instance_id: server, tailscale } = JSON.parse(who ?? "") as { instance_id: string; tailscale?: { https?: { state?: string; url?: string } } };
    const at = tailscale?.https?.state === "available" ? tailscale.https.url : undefined;
    return readTab({ server, session, window, at });
  } catch { return undefined; }
}
/** Only what looks like it: it comes from another Mac and goes into a command. */
export function readTab(x: unknown): FarTab | undefined {
  const { server, session, window, at } = (x ?? {}) as Record<string, unknown>;
  if (typeof server !== "string" || typeof session !== "string" || typeof window !== "string" || !SERVER.test(server) || !SESSION.test(session) || !WINDOW.test(window)) return undefined;
  return { server, session, window, ...(typeof at === "string" && ADDRESS.test(at) ? { at } : {}) };
}

export interface FarDeps { /** Null without Rex. */ rex: (args: readonly string[]) => Promise<CliResult | null>; run: Exec; sleep: (ms: number) => Promise<unknown> }
const usual: FarDeps = { rex: rexSays, run: exec, sleep: Bun.sleep };
const TRIES = 10;

/** On the Mac in front of the user. `join`: they said yes to that Mac becoming a host of their Rex, under this name. */
export async function showTab(tab: FarTab, join?: string, deps = usual): Promise<Shown> {
  const { rex, run, sleep } = deps;
  const says = async (...args: string[]) => { const r = await rex(args); return r?.code === 0 ? r.stdout : null; };
  const has = async (host: string) => { try { return JSON.parse(await says("-S", host, "--timeout", "6s", "whoami", "--json") ?? "").instance_id === tab.server; } catch { return false; } };
  const apps = async (...at: string[]): Promise<RexClient[]> => { try { return appsOf(await says(...at, "client", "ls", "--json") ?? ""); } catch { return []; } };

  const first = await rex(["hosts", "--json"]);
  if (first === null) return { is: "norex" };
  const mine = async () => (await appsHere(await apps(), run))[0];
  let me = await mine();
  if (!me) { // it is closed
    if ((await run("open", "-a", "Rex")) === null) return { is: "norex" };
    for (let i = 0; i < TRIES && !me; i++) { await sleep(1000); me = await mine(); }
    if (!me) return { is: "gone" };
  }
  let hosts: string[] = [];
  try { hosts = (JSON.parse(first.stdout) as { hosts: { host: { label: string } }[] }).hosts.map((h) => h.host.label); } catch { /* none */ }
  let host = await firstOf(hosts, has);
  if (host === undefined) {
    if (!tab.at || !(await has(tab.at))) return { is: "apart" };
    if (join === undefined) return { is: "apart", can: true };
    host = await add(join, tab.at, hosts, says);
    if (host === undefined) return { is: "apart" };
  }
  const refused = (r: CliResult | null) => /remote control/i.test((r?.stderr ?? "") + (r?.stdout ?? ""));
  // Rex connects to a new host by itself, and to one that the user disconnected only when told to.
  for (let i = 0; i < TRIES; i++) {
    const there = (await apps("-S", host)).filter((c) => c.info?.label === me!.info?.label && c.info?.platform === me!.info?.platform);
    const same = there.length > 1 ? there.filter((c) => c.info?.version === me!.info?.version) : there;
    if (there.length > 0 && same.length !== 1) return { is: "unsure" };
    if (same[0]?.client_id) {
      const r = await rex(["-S", host, "-C", same[0].client_id, "do", "session.select", "session_id=" + tab.session, "window_id=" + tab.window]);
      if (r?.code === 0) { await run("open", "-a", "Rex"); return { is: "ok" }; }
      if (refused(r)) return { is: "blocked" };
      if (i >= 3) return { is: "gone" }; // just connected, it may not know the sessions yet
    } else if (i === 2 && refused(await rex(["-C", me.client_id ?? "", "do", "client.host.connect", "host=" + host]))) return { is: "blocked" };
    await sleep(1000);
  }
  return { is: "apart" };
}

/** The first that fits, without waiting for those that do not answer. */
function firstOf(list: string[], fits: (x: string) => Promise<boolean>): Promise<string | undefined> {
  return new Promise((done) => {
    let left = list.length;
    if (left === 0) done(undefined);
    for (const x of list) void fits(x).then((yes) => { if (yes) done(x); else if (--left === 0) done(undefined); });
  });
}

/** Under the name the user gave that Mac, or with a number after it when Rex has another host of that name. */
async function add(name: string, at: string, had: string[], says: (...args: string[]) => Promise<string | null>): Promise<string | undefined> {
  const plain = [...name.replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim()].slice(0, 58).join("").trim() || "Mac";
  const taken = new Set(had.map((x) => x.toLowerCase()));
  let label = plain;
  for (let n = 2; taken.has(label.toLowerCase()); n++) label = plain + " " + n;
  return (await says("hosts", "add", "--", label, at)) === null ? undefined : label;
}
