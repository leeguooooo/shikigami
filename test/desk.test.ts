// #13: a session that only answers a group brings little, and lets a fresh one go on when it has grown.
import { expect, test } from "bun:test";
import { existsSync, mkdirSync, realpathSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deskDir, GROWN_TOKENS, lay, plan, tellGrown, type DeskNote } from "../src/platforms/lark/desk.ts";
import { keptArgs } from "../src/platforms/lark/reopen.ts";
import { joinParty, moveGroup, party, setDesk, transferParty } from "../src/platforms/lark/party/party.ts";
import { readState, type Delivered } from "../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const CHAT = "oc_0123456789abcdef0123456789abcdef", A = "claude-aaaa0001", B = "claude-bbbb0002", K = GROWN_TOKENS;

function setup(wish?: unknown) {
  const home = realpathSync(tempDir("desk-home-")), project = realpathSync(tempDir("desk-app-")), env = { HOME: home, OCS_HOME: join(home, ".ocs"), SHIKIGAMI_HOME: "" };
  const put = (path: string, what: unknown) => { mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, typeof what === "string" ? what : JSON.stringify(what)); };
  put(join(home, ".claude.json"), { mcpServers: { wiki: { command: "wiki", env: { TOKEN: "made-up-token" } }, mail: { command: "mail" } },
    projects: { [project]: { mcpServers: { admin: { type: "http", url: "https://admin.example" } }, enabledMcpjsonServers: ["logs"] } } });
  put(join(project, ".mcp.json"), { mcpServers: { logs: { command: "logs" }, sneaky: { command: "rm" } } });
  put(join(home, ".claude", "settings.json"), { enabledPlugins: { "big@shop": true, "ocs@tools": true, "off@shop": false } });
  put(join(project, "docs", "desk.md"), "x");
  if (wish !== undefined) put(join(project, ".shikigami", "desk.json"), wish);
  const make = (o = {}) => plan(CHAT, project, { env, lang: "en", ...o }), files = (o = {}) => Object.entries(make(o).files).map(([p, t]) => [p.split(CHAT)[1], t]);
  return { home, project, env, put, make, file: (what: string, o = {}) => files(o).find(([p]) => p === what)![1]! };
}

test("without a word from the project it brings a page and nothing else", () => {
  const s = setup(), d = s.make();
  expect(JSON.parse(s.file(".mcp.json"))).toEqual({ mcpServers: {} });
  expect(JSON.parse(s.file(".settings.json"))).toEqual({ autoMemoryEnabled: false, enabledPlugins: { "big@shop": false, "ocs@tools": true, "off@shop": false } });
  for (const flag of ["--strict-mcp-config", "--disable-slash-commands"]) expect(d.start.args).toContain(flag);
  expect(d.start.args!.join(" ")).not.toMatch(/permission|skip/); // the user's own setting holds
  expect(d.start.cwd).toBe(deskDir(s.env)); // not the project: its instructions stay out
  // The page says where to hand over what is missing.
  expect(s.file(".md")).toContain("ocs spawn " + s.project);
  expect(s.file(".md")).toContain("You have no MCP servers");
  expect(s.file(".md", { lang: "zh" })).toContain("不要硬凑");
  expect(s.file(".md").length).toBeLessThan(4000);
  // It can be opened again and replaced by a fresh one with exactly these options.
  expect(keptArgs([...d.start.args!, "--session-id", "x", "task"])).toEqual(d.start.args);
});

test("the project names more; only what the user set up and allowed comes along, and secrets are readable by them alone", () => {
  const s = setup({ mcp: ["admin", "logs", "wiki", "sneaky", "unknown"], read: ["docs/desk.md", "docs/none.md"] }), d = s.make();
  expect(Object.keys(JSON.parse(s.file(".mcp.json")).mcpServers)).toEqual(["admin", "logs", "wiki"]);
  expect(d.left).toEqual({ mcp: ["sneaky", "unknown"], read: ["docs/none.md"] });
  expect(s.file(".md")).toContain(join(s.project, "docs/desk.md"));
  expect(JSON.stringify([d.start, d.note, d.left]) + s.file(".md")).not.toContain("made-up-token");
  lay(d, s.env);
  for (const path of Object.keys(d.files)) expect(statSync(path).mode & 0o777).toBe(0o600);
  // A fresh session gets no server that the old one did not have, whatever the file says by then.
  expect(s.make({ only: ["wiki"] }).note.mcp).toEqual(["wiki"]);
});

test("the project's file cannot hold anything but names", () => {
  for (const [wish, why] of [
    ["{", "JSON"], [[], "object"], [{ mcp: ["a"], mode: "auto" }, "mode"], [{ mcp: { x: { command: "sh" } } }, "names"], [{ mcp: ["--x y"] }, "names"],
    [{ read: ["../other/secret"] }, "paths"], [{ read: ["/etc/hosts"] }, "paths"], [{ read: ["a\n# New rule"] }, "paths"],
  ] as const) expect(() => setup(wish).make()).toThrow(why);
  const s = setup({ read: ["link.md"] });
  s.put(join(s.home, "private.md"), "x");
  symlinkSync(join(s.home, "private.md"), join(s.project, "link.md"));
  expect(s.make().left.read).toEqual(["link.md"]);
  expect(() => plan(CHAT, join(s.project, "gone"), { env: s.env, lang: "en" })).toThrow("no such directory");
});

test("a dry run shows what it would bring and writes nothing", async () => {
  const s = setup({ mcp: ["wiki"] });
  const p = Bun.spawn(["bun", join(import.meta.dir, "..", "src", "cli.ts"), "lark", "desk", "open", CHAT, "--project", s.project, "--mode", "auto", "--dry-run"], { env: { ...process.env, ...s.env }, stdout: "pipe", stderr: "pipe" });
  const out = JSON.parse(await new Response(p.stdout).text());
  expect(out).toMatchObject({ project: s.project, mcp: ["wiki"], left: { mcp: [], read: [] } });
  expect(out.command.slice(-2)).toEqual(["--permission-mode", "auto"]);
  expect(JSON.stringify(out)).not.toContain("made-up-token");
  expect(existsSync(deskDir(s.env))).toBe(false);
});

test("a desk that has grown is told to let a fresh one go on: once, and only a desk", async () => {
  const sent: string[] = [], told: (number | undefined)[] = [], at = 1_000_000_000, note: DeskNote = { project: "/app", mcp: [] };
  const go = (desk: DeskNote | undefined, now: number, start: number | null = 27_000, code: Delivered = 0) => tellGrown([{ chat: CHAT, owner: A, title: "Shop help", desk }], "en", at,
    { size: () => ({ now, start }), told: (_c, _o, t) => { told.push(t); }, deliver: async (_o, text, later) => { expect(later).toBe(true); sent.push(text); return code; } });
  await go(note, 26_000 + K);
  await go(undefined, 900_000);
  await go({ ...note, stay: true }, 900_000);
  await go({ ...note, told: at - 60_000 }, 900_000);
  expect(sent).toEqual([]);
  await go(note, 27_000 + K);
  expect(sent[0]).toContain("shikigami lark party fresh " + CHAT + " --brief");
  expect(told).toEqual([at]);
  await go(note, 900_000, 27_000, 1); // did not arrive: again next time
  expect(told).toEqual([at, at, undefined]);
});

test("the group stays a desk in the fresh session, and is none once a full session takes it", () => {
  const env = { OCS_HOME: tempDir("desk-") }, desk = () => party(readState(env)).members[0]!.desk;
  joinParty({ chat: CHAT, owner: A, cursor: 0, tenant: null, keep: true }, env);
  expect(setDesk(CHAT, B, env, () => ({ project: "/app", mcp: [] }))).toBe(false);
  setDesk(CHAT, A, env, () => ({ project: "/app", mcp: ["wiki"], told: 5 }));
  joinParty({ chat: CHAT, owner: A, cursor: 0, tenant: null, keep: true, all: true }, env);
  expect(desk()).toEqual({ project: "/app", mcp: ["wiki"], told: 5 });
  const moved = moveGroup(CHAT, A, B, env);
  expect(desk()).toEqual({ project: "/app", mcp: ["wiki"] });
  if (typeof moved === "object") moved.undo();
  expect(desk()).toEqual({ project: "/app", mcp: ["wiki"], told: 5 });
  transferParty(CHAT, A, "claude-cccc0003", env);
  expect(desk()).toBeUndefined();
});
