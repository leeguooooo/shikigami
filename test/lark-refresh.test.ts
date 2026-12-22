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

import { matchesService } from "../src/platforms/lark/refresh.ts";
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
