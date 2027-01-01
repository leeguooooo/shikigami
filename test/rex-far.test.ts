import { expect, test } from "bun:test";
import { readTab, showTab, tabOf, type FarDeps, type FarTab } from "../src/platforms/lark/rex-far.ts";

const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const tab: FarTab = { server: id(1), session: "session:" + id(2), window: "window:" + id(3) };
const AT = "https://studio.example.ts.net";
const app = (client_id: string, label: string, pid = 7, version = "1.0.2") => ({ client_id, info: { kind: "app", platform: "macos", label, version }, principal: { transport: "unix", pid }, connection_state: "connected" });

/** The Rex of this Mac, and the hosts it knows with the run of the server that each leads to. */
function world(o: { hosts?: Record<string, string>; there?: object[][]; select?: string; connect?: string; reach?: boolean; here?: object[][] } = {}) {
  const calls: string[] = [], opened: string[] = [], hosts = { ...(o.hosts ?? { elsewhere: id(9), desk: id(1) }) };
  const there = o.there ?? [[app("client:far", "Laptop")]], here = o.here ?? [[app("client:here", "Laptop"), app("client:ssh", "Other", 8)]];
  const next = (l: object[][]) => (l.length > 1 ? l.shift()! : l[0]!);
  const ok = (x: unknown) => ({ code: 0, stdout: typeof x === "string" ? x : JSON.stringify(x), stderr: "" }), no = (stderr: string) => ({ code: 1, stdout: "", stderr });
  const deps: FarDeps = {
    sleep: async () => {},
    run: async (...c) => { if (c[0] === "ps") return "  7 /Applications/Rex.app/Contents/MacOS/Rex\n  8 sshd-session: me\n"; opened.push(c.join(" ")); return ""; },
    rex: async (args) => {
      const line = args.join(" "), host = args[0] === "-S" ? args[1]! : undefined;
      calls.push(line);
      if (line === "hosts --json") return ok({ hosts: Object.keys(hosts).map((label) => ({ host: { label } })) });
      if (args[0] === "hosts") { hosts[args[3]!] = id(1); return ok(""); }
      if (line.includes("whoami")) return host === AT ? (o.reach ? ok({ instance_id: id(1) }) : no("no route")) : hosts[host!] ? ok({ instance_id: hosts[host!] }) : no("");
      if (line.includes("client ls")) return ok({ clients: next(host === undefined ? here : there) });
      if (line.includes("client.host.connect")) return o.connect ? no(o.connect) : ok("");
      return o.select ? no(o.select) : ok("");
    },
  };
  return { deps, calls, opened };
}

test("the Mac is found by the run of its Rex server, whatever it is called here, and only the app of this Mac switches", async () => {
  const w = world({ there: [[app("client:other", "Desk"), app("client:far", "Laptop", 99)]] });
  expect(await showTab(tab, undefined, w.deps)).toEqual({ is: "ok" });
  expect(w.calls.at(-1)).toBe(`-S desk -C client:far do session.select session_id=${tab.session} window_id=${tab.window}`);
  expect(w.opened).toEqual(["open -a Rex"]);
  // One of the same name that leads to another server is not it.
  expect(await showTab(tab, undefined, world({ hosts: { desk: id(8) } }).deps)).toEqual({ is: "apart" });
});

test("a host that never answers does not hold up the one that does", async () => {
  const w = world({ hosts: { slow: id(9), desk: id(1) } }), rex = w.deps.rex;
  w.deps.rex = (args) => (args[1] === "slow" ? new Promise(() => {}) : rex(args));
  expect(await showTab(tab, undefined, w.deps)).toEqual({ is: "ok" });
});

test("not connected: nothing is added without a yes, and only at an address where that server answers", async () => {
  const to = { ...tab, at: AT }, w = world({ hosts: {}, reach: true });
  expect(await showTab(to, undefined, w.deps)).toEqual({ is: "apart", can: true });
  expect(w.calls.some((c) => c.startsWith("hosts add"))).toBeFalse();
  expect(await showTab(to, "Studio", world({ hosts: {} }).deps)).toEqual({ is: "apart" });
  expect(await showTab(tab, "Studio", w.deps)).toEqual({ is: "apart" });
  expect(await showTab(to, "Studio", w.deps)).toEqual({ is: "ok" });
  expect(w.calls).toContain("hosts add -- Studio " + AT);
  // Another host has that name already.
  const two = world({ hosts: { studio: id(5) }, reach: true });
  expect(await showTab(to, "Studio", two.deps)).toEqual({ is: "ok" });
  expect(two.calls).toContain("hosts add -- Studio 2 " + AT);
});

test("Rex that does not let itself be controlled is told apart from a tab that is gone, and its settings stay as they are", async () => {
  const w = world({ select: "Rex.app is not accepting actions. Turn on Remote Control in its Settings under General." });
  expect(await showTab(tab, undefined, w.deps)).toEqual({ is: "blocked" });
  expect(w.calls.some((c) => c.includes("client.setting"))).toBeFalse();
  expect(w.opened).toEqual([]);
  expect(await showTab(tab, undefined, world({ select: "SessionNotFoundOnServerError" }).deps)).toEqual({ is: "gone" });
});

test("a host that is disconnected is connected again; Rex that is closed is opened", async () => {
  const w = world({ there: [[], [], [], [app("client:far", "Laptop")]] });
  expect(await showTab(tab, undefined, w.deps)).toEqual({ is: "ok" });
  expect(w.calls).toContain("-C client:here do client.host.connect host=desk");
  expect(await showTab(tab, undefined, world({ there: [[]], connect: "Turn on Remote Control" }).deps)).toEqual({ is: "blocked" });
  expect(await showTab(tab, undefined, world({ there: [[]] }).deps)).toEqual({ is: "apart" });
  const shut = world({ here: [[], [app("client:here", "Laptop")]] });
  expect(await showTab(tab, undefined, shut.deps)).toEqual({ is: "ok" });
  expect(shut.opened).toEqual(["open -a Rex", "open -a Rex"]);
});

test("two Macs of one name: none is switched by guess", async () => {
  const w = world({ there: [[app("client:a", "Laptop"), app("client:b", "Laptop")]] });
  expect(await showTab(tab, undefined, w.deps)).toEqual({ is: "unsure" });
  expect(w.calls.some((c) => c.includes("session.select"))).toBeFalse();
  // Different versions tell them apart.
  expect(await showTab(tab, undefined, world({ there: [[app("client:a", "Laptop"), app("client:b", "Laptop", 7, "0.9.0")]] }).deps)).toEqual({ is: "ok" });
});

test("without Rex there is nothing to show it in", async () => {
  expect(await showTab(tab, undefined, { ...world().deps, rex: async () => null })).toEqual({ is: "norex" });
});

test("what the other Mac tells: the tab, and an address only while Rex serves one; the tab there is not touched", async () => {
  const calls: string[] = [], block = "block:" + id(4);
  const run = (tailscale?: object) => async (...c: string[]) => { calls.push(c.join(" ")); return JSON.stringify(c[1] === "whoami" ? { instance_id: id(1), tailscale } : { session_id: tab.session, block: { window_id: tab.window } }); };
  expect(await tabOf(block, run())).toEqual(tab);
  expect(await tabOf(block, run({ state: "running", https: { state: "available", url: AT } }))).toEqual({ ...tab, at: AT });
  expect(await tabOf(block, run({ state: "running", https: { state: "pending", url: AT } }))).toEqual(tab);
  expect(new Set(calls)).toEqual(new Set([`rex block inspect ${block} -s ${block} --json`, "rex whoami --json"]));
  expect(await tabOf(block, async () => null)).toBeUndefined();
});

test("what does not look like a tab or an address goes into no command", () => {
  for (const x of [null, {}, { ...tab, session: "--help" }, { ...tab, server: "x" }, { ...tab, window: tab.session }]) expect(readTab(x)).toBeUndefined();
  for (const at of ["ssh://me@host", "unix:///tmp/x", "https://a b", "-S", "https://user@host.example"]) expect(readTab({ ...tab, at })).toEqual(tab);
});
