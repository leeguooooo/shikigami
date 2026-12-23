import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync, chmodSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { binaryStamp, cmdUpgrade, compareVersions, noticeDisabled, parseVersion } from "../src/upgrade.ts";

let tag = "v0.4.0";
const server = Bun.serve({ port: 0, fetch: () => Response.json({ tag_name: tag }) });
afterAll(() => server.stop(true));
const dir = realpathSync(mkdtempSync(join(tmpdir(), "shikigami-upgrade-")));
const bin = join(dir, "shikigami");
const fake = (v: string) => { writeFileSync(bin, "#!/bin/sh\necho shikigami " + v + "\n"); chmodSync(bin, 0o755); };
// Installer stand-in: records the env it got and installs a binary reporting the pinned version.
const installer = join(dir, "install.sh");
writeFileSync(installer, [
  "env | grep '^SHIKIGAMI_' | sort > \"" + dir + "/installer-env\"",
  "v=\"${SHIKIGAMI_VERSION#v}\"",
  "printf '#!/bin/sh\\necho shikigami %s\\n' \"$v\" > \"$SHIKIGAMI_INSTALL_DIR/.new\"",
  "chmod 755 \"$SHIKIGAMI_INSTALL_DIR/.new\"",
  "mv -f \"$SHIKIGAMI_INSTALL_DIR/.new\" \"$SHIKIGAMI_INSTALL_DIR/shikigami\"",
].join("\n") + "\n");
const env = () => ({ SHIKIGAMI_UPGRADE_LATEST_URL: server.url.href, SHIKIGAMI_UPGRADE_INSTALLER: installer, HOME: dir, PATH: process.env.PATH });
const run = async (current: string, flags = { check: false, json: false }, execPath = bin) => {
  const out: string[] = [], err: string[] = [];
  const code = await cmdUpgrade(current, flags, { env: env(), execPath, log: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, out: out.join("\n"), err: err.join("\n") };
};

test("versions", () => {
  expect(compareVersions(parseVersion("v0.3.0")!, parseVersion("0.10.0")!)).toBe(-1);
  expect(parseVersion("0.3")).toBeNull();
});

test("--json and --check change nothing", async () => {
  fake("0.3.0");
  const j = await run("0.3.0", { check: false, json: true });
  expect(j.code).toBe(0);
  expect(JSON.parse(j.out)).toEqual({ name: "shikigami", current: "0.3.0", latest: "0.4.0", update_available: true, skills: [] });
  expect((await run("0.3.0", { check: true, json: false })).out).toBe("shikigami 0.3.0 -> 0.4.0");
  expect((await run("0.4.0", { check: true, json: false })).out).toBe("shikigami 0.4.0 is up to date");
  expect(readFileSync(bin, "utf8")).toContain("0.3.0");
});

test("upgrade pins the tag, installs in place, reads the version back, and the binary stamp changes", async () => {
  fake("0.3.0");
  const before = binaryStamp(bin);
  const r = await run("0.3.0");
  expect(r.err).toBe("");
  expect(r.code).toBe(0);
  expect(r.out).toContain("upgraded to 0.4.0");
  const seen = readFileSync(join(dir, "installer-env"), "utf8");
  expect(seen).toContain("SHIKIGAMI_VERSION=v0.4.0");
  expect(seen).toContain("SHIKIGAMI_INSTALL_DIR=" + dir);
  expect(before).not.toBeNull();
  expect(binaryStamp(bin)).not.toBe(before); // a running serve sees this and hands over
});

test("a source checkout is not replaced, and a failed check exits 2", async () => {
  expect((await run("0.3.0", { check: false, json: false }, "/opt/homebrew/bin/bun")).code).toBe(2);
  tag = "garbage";
  expect((await run("0.3.0", { check: true, json: false })).code).toBe(2);
  tag = "v0.4.0";
});

test("notice skips CI, opt-outs, upgrade and hidden commands", () => {
  expect(noticeDisabled({}, "status")).toBe(false);
  expect(noticeDisabled({ USE_NO_UPDATE_CHECK: "1" }, "status")).toBe(true);
  expect(noticeDisabled({ SHIKIGAMI_NO_UPDATE_CHECK: "1" }, "status")).toBe(true);
  expect(noticeDisabled({ CI: "1" }, "status")).toBe(true);
  for (const c of ["upgrade", "--version", "serve", "once", "_update-check", undefined]) expect(noticeDisabled({}, c)).toBe(true);
});

test("a source checkout has no binary stamp, so serve never hands over", () => {
  expect(binaryStamp("/opt/homebrew/bin/bun")).toBeNull();
});
