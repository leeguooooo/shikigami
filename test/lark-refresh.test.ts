import { expect, test } from "bun:test";
import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { User } from "../src/platforms/lark/tasks.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";

autoCleanupTempDirs();
function fixture(initial: string, after: string, status = "ready") {
  const dir = tempDir("shiki-refresh-"),
    bin = join(dir, "lark-cli");
  writeFileSync(
    bin,
    `#!/bin/sh
cd "$(dirname "$0")"
echo "$*" >> calls
case "$1 $2" in
 'auth status')
 if [ -f refreshed ]; then
   echo '{"identities":{"user":{"openId":"${after}","status":"${status}"}}}'
 else
   echo '{"identities":{"user":{"openId":"${initial}","status":"needs_refresh"}}}'
 fi;;
 'task tasks') touch refreshed; echo '{"ok":true,"identity":"user","data":{"items":[]}}';;
 'task +comment') echo '{"ok":true,"identity":"user","data":{"id":"sent"}}';;
 *) exit 1;;
esac
`,
    { mode: 0o700 },
  );
  return {
    api: new User({ owner: "owner", lark: bin, rules: [] }),
    calls: () => readFileSync(join(dir, "calls"), "utf8").trim().split("\n"),
  };
}
test("renew a matching user with one read, verify again, then write once", () => {
  const f = fixture("owner", "owner");
  expect(f.api.comment("T", "ok").id).toBe("sent");
  expect(f.calls()).toEqual([
    "auth status --json",
    "task tasks list --page-size 1 --as user",
    "auth status --json",
    "task +comment --task-id T --content ok --as user",
  ]);
});
test("no probing for a different owner, no writes after switching users or a failed refresh", () => {
  const wrong = fixture("other", "owner");
  expect(() => wrong.api.comment("T", "ok")).toThrow();
  expect(wrong.calls()).toEqual(["auth status --json"]);
  for (const f of [
    fixture("owner", "other"),
    fixture("owner", "owner", "needs_refresh"),
  ]) {
    expect(() => f.api.comment("T", "ok")).toThrow();
    expect(f.calls().filter((c) => c.includes("tasks list"))).toHaveLength(1);
    expect(f.calls().some((c) => c.includes("+comment"))).toBeFalse();
  }
});

import { matchesService, refresh, type Waiting } from "../src/platforms/lark/refresh.ts";
import { codeStamp, type PollerRecord } from "../src/wake-cli.ts";
test("only refresh matching service processes from the same user and binary",()=>{
  const bin="/tmp/with spaces/shikigami";
  const check=(line:string)=>matchesService(line,501,bin,"poller");
  expect(check("  501 "+bin+" lark serve")).toBeTrue();
  expect(check("501 "+bin+" lark serve --interval 30")).toBeTrue();
  expect(check("502 "+bin+" lark serve")).toBeFalse();
  expect(check("501 /other/shikigami lark serve")).toBeFalse();
  expect(check("501 "+bin+" lark serve --once")).toBeFalse();
  expect(matchesService("501 "+bin+" lark oncall serve",501,bin,"desk")).toBeTrue();
  expect(matchesService("501 "+bin+" lark oncall supervise",501,bin,"desk")).toBeFalse();
});

test("after an upgrade a slow start is waited for, and one service that fails does not stop the other", async () => {
  const old: PollerRecord = { pid: 11, interval: 30, started: 1, code: process.execPath + "@old" }, now: PollerRecord = { ...old, pid: 12, code: codeStamp() };
  const said: string[] = [], log = console.log;
  console.log = (x: string) => { said.push(x); };
  const go = async (o: { after?: number; starts?: boolean; ensure?: () => Promise<number | null>; receiver?: () => Promise<void>; from?: PollerRecord }) => {
    said.length = 0;
    let record: PollerRecord | null = o.from ?? old, received = 0;
    const w: Waiting = { owned: () => true, starting: () => o.starts === true, patience: 300, pause: 5, notice: 40 };
    // Like the real one on a busy Mac: it gives up before the new poller has written its record.
    const ensure = o.ensure ?? (async () => { record = null; if (o.after !== undefined) setTimeout(() => { record = now; }, o.after); return null; });
    const error = await refresh(() => record, ensure, async () => { received++; await o.receiver?.(); }, w).then(() => "", (e: Error) => e.message);
    return { error, received, said: [...said] };
  };
  try {
    expect(await go({ after: 10 })).toEqual({ error: "", received: 1, said: ["Lark poller updated"] });
    expect(await go({ after: 120 })).toEqual({ error: "", received: 1, said: ["Services are still starting, please wait…", "Lark poller updated"] });
    const slow = await go({ starts: true });
    expect([slow.error, slow.received, slow.said.at(-1)]).toEqual(["", 1, "The new Lark poller is still starting. Check later with shikigami lark status"]);
    const gone = await go({});
    expect([gone.error, gone.received]).toEqual(["The Lark poller did not start after the upgrade. Check shikigami lark status", 1]);
    expect(await go({ ensure: async () => { throw Error("lock"); }, receiver: async () => { throw Error("receiver"); } })).toEqual({ error: "lock\nreceiver", received: 1, said: [] });
    expect(await go({ from: { ...old, interval: 1 } })).toMatchObject({ error: "Check Lark polling interval", received: 1 });
    expect(await go({ from: now })).toEqual({ error: "", received: 1, said: [] });
  } finally { console.log = log; }
});
