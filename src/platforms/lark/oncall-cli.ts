import { copy, language } from "./oncall-view.ts";
import { execFileSync, spawnSync } from "node:child_process";
import {
  unlinkSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  readFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { selfCommand } from "../../idle.ts";
import { Desk, home } from "./oncall.ts";
import { intent } from "./oncall-policy.ts";
import type { PartyActions } from "./oncall-absent.ts";

const label = "com.leeguooooo.shikigami.oncall";
const xml = (x: string) =>
  "<string>" +
  x.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") +
  "</string>";
export async function oncall(args: string[], party?: PartyActions) {
  process.umask(0o077);
  const desk = new Desk(undefined, undefined, party);
  const [op, ...rest] = args;
  if (op === "serve") return desk.serve();
  if (op === "supervise") {
    const rex = rest[0];
    if (!rex || !existsSync(rex)) throw Error("Rex unavailable");
    const session = "shikigami-oncall";
    const argv = [
      "--cwd",
      process.cwd(),
      "--shell",
      "none",
      "--env",
      "PATH",
      "--env",
      "SHIKIGAMI_HOME",
      "--",
      ...selfCommand(),
      "lark",
      "oncall",
      "serve",
    ];
    while (true) {
      const state = desk.status();
      const pid = desk.get<number>("pid");
      let alive = false;
      if (pid)
        try {
          process.kill(pid, 0);
          const args = execFileSync(
            "/bin/ps",
            ["-p", String(pid), "-o", "args="],
            { encoding: "utf8" },
          );
          alive = args.includes("lark oncall serve");
        } catch {}
      if (!alive) {
        const sessions = JSON.parse(
          execFileSync(rex, ["session", "ls", "--json"], {
            encoding: "utf8",
            timeout: 15000,
          }),
        ).sessions;
        const cmd = sessions.some((s: any) => s.label === session)
          ? ["run", "-s", session, "--focus=false"]
          : ["session", "new", session];
        const result = spawnSync(rex, [...cmd, ...argv], {
          timeout: 20000,
          stdio: "ignore",
        });
        if (result.status !== 0) throw Error("Could not open Rex session");
        await Bun.sleep(12000);
      } else if (!state.online) desk.set("error", "Heartbeat overdue");
      await Bun.sleep(5000);
    }
  }
  if (!op || op === "status")
    return console.log(JSON.stringify(await desk.details()));
  if (op === "install" || op === "uninstall") {
    if (process.platform !== "darwin") throw Error("Use a macOS user session");
    if (rest.length !== 0 && (rest[0] !== "drill" || rest.length !== 4))
      throw Error("install [drill ou_peer oc_direct oc_group]");
    if (
      op === "install" &&
      execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
        encoding: "utf8",
      }).trim() !== "true"
    )
      throw Error("Start in a trusted project");
    const dir = join(homedir(), "Library", "LaunchAgents"),
      plist = join(dir, label + ".plist");
    if (
      existsSync(plist) &&
      !readFileSync(plist, "utf8").includes("Shikigami oncall")
    )
      throw Error("Unmanaged login item");
    const domain = "gui/" + process.getuid!();
    const launch = (...a: string[]) =>
      execFileSync("/bin/launchctl", a, { stdio: "pipe" });
    if (op === "uninstall") {
      if (!existsSync(plist)) return;
      await desk.command("off");
      desk.set("generation", Date.now());
      try {
        launch("bootout", domain + "/" + label);
      } catch {
        const state = spawnSync(
          "/bin/launchctl",
          ["print", domain + "/" + label],
          { stdio: "ignore" },
        );
        if (state.status === 0) throw Error("Could not stop service");
      }
      unlinkSync(plist);
      return;
    }
    const drill = rest.length
      ? { peer: rest[1]!, direct: rest[2]!, group: rest[3]! }
      : undefined;
    await desk.configure(drill);
    const rex = [
      Bun.which("rex"),
      "/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex",
    ].find((f) => f && existsSync(f));
    const argv = [
      ...selfCommand(),
      "lark",
      "oncall",
      ...(rex ? ["supervise", rex] : ["serve"]),
    ];
    const content =
      '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><!-- Shikigami oncall -->' +
      "<key>Label</key>" +
      xml(label) +
      "<key>ProgramArguments</key><array>" +
      argv.map(xml).join("") +
      "</array>" +
      "<key>WorkingDirectory</key>" +
      xml(process.cwd()) +
      "<key>EnvironmentVariables</key><dict><key>PATH</key>" +
      xml(process.env.PATH || "/usr/bin:/bin") +
      "<key>SHIKIGAMI_HOME</key>" +
      xml(join(home(), "..")) +
      "</dict><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer>" +
      "<key>StandardErrorPath</key>" +
      xml(join(home(), "error.log")) +
      "</dict></plist>";
    mkdirSync(dir, { recursive: true });
    writeFileSync(plist, content, { mode: 0o600 });
    try {
      launch("bootout", domain + "/" + label);
    } catch {}
    launch("bootstrap", domain, plist);
    return console.log(
      "Installed on standby. Send yourself “Shikigami status”.",
    );
  }
  const line = args.join(" ");
  if (intent(line).action === "help")
    return console.log(copy[language(line)].help);
  console.log(JSON.stringify(await desk.command(line)));
}
