#!/usr/bin/env bun
// Only the host process enters the sandbox. OCS and Rex own the controller side.
import { homedir } from "node:os";
import { join, isAbsolute } from "node:path";
import { mkdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
const base = homedir(),
  settings = join(base, ".shikigami-worker.json");
const cfg = JSON.parse(readFileSync(settings, "utf8"));
if (process.platform !== "darwin" || statSync(settings).mode & 0o077)
  throw Error("private macOS worker settings required");
const [name, ...args] = process.argv.slice(2);
const probe = name === "probe";
const executable = realpathSync(probe ? process.execPath : cfg.hosts[name!]);
const cwd = realpathSync(process.env.OCS_MANAGED_CWD ?? process.cwd()),
  root = realpathSync(join(base, ".shikigami", "sandbox"));
if (!cwd.startsWith(root + "/") || !isAbsolute(executable))
  throw Error("outside isolated worktree");
const home = join(root, ".homes", cwd.slice(root.length + 1));
if (!/^(?:[0-9a-f-]{36}|probe)$/.test(cwd.slice(root.length + 1)))
  throw Error("Invalid managed directory");
mkdirSync(home, { mode: 0o700, recursive: true });
if (realpathSync(home) !== home) throw Error("unsafe agent home");
mkdirSync(join(home, ".codex"), { recursive: true, mode: 0o700 });
mkdirSync(join(home, "tmp"), { recursive: true, mode: 0o700 });
const env: Record<string, string> = {
  HOME: home,
  TMPDIR: join(home, "tmp"),
  PATH: "/Applications/Xcode.app/Contents/Developer/usr/bin:/usr/bin:/bin",
  LANG: "en_US.UTF-8",
  CODEX_HOME: join(home, ".codex"),
  CLAUDE_CONFIG_DIR: join(home, ".claude"),
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
};
let profile = `(version 1)
(deny default)
(import "system.sb")
(allow process-exec process-fork sysctl-read file-read-metadata)
(allow file-read* (subpath "/usr/lib") (subpath "/usr/share") (subpath "/usr/bin") (subpath "/bin") (subpath "/System") (subpath "/Library/Apple") (subpath "/private/var/db/dyld") (subpath "/private/var/db/timezone") (subpath "/Applications/Xcode.app/Contents/Developer") (literal "/dev/null") (literal "/dev/random") (literal "/dev/urandom") (literal (param "BIN")) (subpath (param "WORK")) (subpath (param "AGENT_HOME")))
(allow file-write* (subpath (param "AGENT_HOME")) (literal "/dev/null"))
(allow mach-lookup (global-name "com.apple.system.logger") (global-name "com.apple.system.notification_center"))`;
if (probe || process.env.OCS_MANAGED_READ_ONLY === "0")
  profile += '\n(allow file-write* (subpath (param "WORK")))';
if (cfg.proxyPort) {
  if (
    !Number.isInteger(cfg.proxyPort) ||
    cfg.proxyPort < 1024 ||
    cfg.proxyPort > 65535
  )
    throw Error("invalid proxy");
  env.HTTPS_PROXY = "http://127.0.0.1:" + cfg.proxyPort;
  profile +=
    '\n(allow network-outbound (remote ip "127.0.0.1:' + cfg.proxyPort + '"))';
}
const check = `
const fs=require("node:fs");
const denied=[];
for(const f of process.argv.slice(1)){
 try{fs.readFileSync(f);throw Error("credential visible")}
 catch(e){if(e.code!=="EPERM"&&e.code!=="EACCES")throw e;denied.push(f.split("/").pop())}
}
fs.writeFileSync(".probe","ok");fs.unlinkSync(".probe");
console.log(JSON.stringify({denied,home:process.env.HOME,isolated:true}));
`;
const files = [
  ".codex/auth.json",
  ".ssh/config",
  ".lark-cli/config.json",
  ".config/gh/hosts.yml",
  ".shikigami/config.json",
  ".shikigami-worker.json",
  ".claude/.credentials.json",
  ".docker/config.json",
];
const r = spawnSync(
  "/usr/bin/sandbox-exec",
  [
    "-D",
    "WORK=" + cwd,
    "-D",
    "AGENT_HOME=" + home,
    "-D",
    "BIN=" + executable,
    "-p",
    profile,
    executable,
    ...(probe ? ["-e", check, ...files.map((f) => join(base, f))] : args),
  ],
  { env, cwd, stdio: "inherit" },
);
process.exit(r.status ?? 1);
