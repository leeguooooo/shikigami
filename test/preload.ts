// The tests expect English unless they ask for another language, whatever this computer runs in.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
delete process.env.OCS_LANG;
process.env.SHIKIGAMI_LANG = "en";
// A test that forgets to name a directory must not end up in the databases of the person running it.
const home = mkdtempSync(join(tmpdir(), "shikigami-test-home-"));
process.env.SHIKIGAMI_HOME = home;
process.on("exit", () => rmSync(home, { recursive: true, force: true }));
