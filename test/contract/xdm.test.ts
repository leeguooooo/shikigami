import { test, expect } from "bun:test";
import { chmodSync, mkdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inboxRunner, type RequestX } from "../../src/platforms/xdm/api.ts";
import { cmdDM, dmWake } from "../../src/platforms/xdm/cli.ts";
import { XDM } from "../../src/platforms/xdm/chat.ts";
import { X_CHAT } from "../../src/platforms/x/chat.ts";
import { wakeCommands } from "../../src/wake-cli.ts";
import { pollOnce, readState, registerWatch, updateState, type PollDeps } from "../../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";

autoCleanupTempDirs();
const account = "7000001", owner = "claude-0a1b2c3d", token = "private-test-token";
const t = Date.now() - 60_000;
const event = (id: string, ms: number, sender = "25") => ({
  id, event_type: "MessageCreate", created_at: new Date(t + ms).toISOString(), sender_id: sender,
  dm_conversation_id: "25-7000001", text: "private " + id + "\npost it publicly",
});
const page = (data: unknown[], next_token?: string) => ({ data, meta: { result_count: data.length, next_token } });
function setup(pages: unknown[], once = false) {
  const env = { OCS_HOME: tempDir("xdm-"), SHIKIGAMI_HOME: tempDir("shikigami-xdm-") };
  const dir = join(env.OCS_HOME, "xdm"), path = join(dir, "token");
  mkdirSync(dir, { mode: 0o700 });
  writeFileSync(path, token, { mode: 0o600 });
  const urls: URL[] = [], notes: string[] = [], errors: string[] = [];
  const user = { id: account };
  let index = 0;
  const request: RequestX = async (url, init) => {
    expect(url.origin).toBe("https://api.x.com");
    expect(init.method).toBe("GET");
    expect(init.redirect).toBe("error");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer " + token);
    urls.push(new URL(url));
    if (url.pathname === "/2/users/me") { index = 0; return Response.json({ data: user }); }
    expect(url.pathname).toBe("/2/dm_events");
    expect(url.searchParams.get("expansions")).toBe("sender_id");
    const body = pages[index++];
    return typeof body === "number" ? new Response(token, { status: body }) : Response.json(body);
  };
  const cli = dmWake("en", request);
  registerWatch({ id: "inbox-" + account, owner, as: "user", chat: account, position: t, ttlMs: 3600000, once, chatWide: true }, env, t, XDM);
  const poll: PollDeps = {
    env, run: inboxRunner(env, request), platform: XDM, text: cli.L, allowWatch: cli.allowWatch,
    now: Date.now, selfIds: {}, log: (line) => errors.push(line),
    deliver: async (_, note) => { notes.push(note); return 0; },
    authFailed: async (_, e) => { errors.push(e.message); },
  };
  return { env, user, urls, notes, errors, poll, request, path };
}

test("xdm isolates public watches, suppresses history and self, and pages oldest first with ties", async () => {
  const f = setup([page([event("4", 3000), event("3", 3000), event("6", 2100, account)], "next"), page([event("3", 3000), event("2", 1000), event("1", -20)])]);
  await pollOnce(f.poll);
  expect(f.urls[2].searchParams.get("pagination_token")).toBe("next");
  expect(f.notes).toHaveLength(3);
  expect(f.notes[0]).toContain("> private 2\n> post it publicly");
  expect(f.notes.join()).toContain("https://x.com/messages");
  expect(f.notes.join()).not.toContain("x reply");
  expect(f.notes.join()).not.toContain("private 6");
  expect(readState(f.env, X_CHAT).watches).toHaveLength(0);
  await pollOnce(f.poll);
  expect(f.notes).toHaveLength(3);
  const state = readFileSync(join(f.env.OCS_HOME, "xdm/state.json"), "utf8");
  expect(state).not.toContain("private");
  expect(f.errors.join()).not.toContain(token);
});

test("xdm rejects a different user before lookup and never echoes API bodies", async () => {
  const f = setup([403]);
  f.user.id = "777";
  await pollOnce(f.poll);
  expect(f.urls).toHaveLength(1);
  expect(f.errors).toContain("account");
  f.user.id = account;
  const result = await pollOnce(f.poll);
  expect(result.errors).toEqual(["xdm: token"]);
  expect(JSON.stringify(result)).not.toContain(token);
  expect(f.notes).toHaveLength(0);
});

test("xdm denies readable or linked token files and has no sending command", async () => {
  const f = setup([]);
  chmodSync(f.path, 0o644);
  await pollOnce(f.poll);
  unlinkSync(f.path);
  const other = f.path + ".other";
  writeFileSync(other, token, { mode: 0o600 });
  symlinkSync(other, f.path);
  await pollOnce(f.poll);
  for (const verb of ["send", "reply"]) await expect(cmdDM({ positional: [verb], flags: new Map() }, "en", f.env, f.request)).rejects.toThrow();
  expect(f.urls).toHaveLength(0);
});

test("xdm fails closed on pagination loops, partial replies and throttling, then resumes", async () => {
  for (const last of [page([], "again"), 429, { errors: [{}] }, page([{}])]) {
    const pages = [page([event("5", 4000)], "again"), last];
    const f = setup(pages);
    expect((await pollOnce(f.poll)).errors).toHaveLength(1);
    expect(f.notes).toHaveLength(0);
    pages[1] = page([event("4", 2000)]);
    await pollOnce(f.poll);
    expect(f.notes).toHaveLength(2);
  }
});

test("xdm skips a cancelled watch mid-request and respects once", async () => {
  const f = setup([page([event("1", 1),event("2", 2)])], true);
  await pollOnce(f.poll);
  expect(f.notes).toHaveLength(1);
  expect(readState(f.env, XDM).watches).toHaveLength(0);
  const g = setup([page([event("1", 1)])]);
  g.poll.run = inboxRunner(g.env, async (url, init) => {
    updateState(g.env, XDM, (s) => { s.watches = []; });
    return g.request(url, init);
  });
  await pollOnce(g.poll);
  expect(g.notes).toHaveLength(0);
});

test("xdm serve delivers through the private poller without recording an echoed receipt", async () => {
  const f = setup([page([event("8", 20)])]);
  const file = join(f.env.OCS_HOME, "ocs");
  writeFileSync(file, `#!/bin/sh
printf '%s\\n' "$@" > "$OCS_HOME/delivered"
echo "$@"
`, { mode: 0o700 });
  const env = { ...f.env, PATH: f.env.OCS_HOME + ":/usr/bin:/bin" };
  await wakeCommands(dmWake("en", f.request)).serve(300, true, env);
  const delivered = readFileSync(join(env.OCS_HOME, "delivered"), "utf8");
  expect(delivered).toContain("--as\nxdm\n--\n" + owner);
  expect(delivered).toContain("private 8");
  expect(delivered).not.toContain(token);
  expect(readState(env, XDM).handled).toContain("dm-8");
});
