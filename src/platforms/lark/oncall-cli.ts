import { copy, language } from "./oncall-view.ts";
import { detectLang } from "../../i18n.ts";
import { setup } from "./oncall-setup.ts";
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
import { Desk, home, receiverRunning } from "./oncall.ts";
import { intent } from "./oncall-policy.ts";
import { note, project, say, setProject, trial, trusted } from "./oncall-session.ts";
import { ask, asked } from "./oncall-ask.ts";
import { phone } from "./oncall-phone.ts";
import { byMessage, followup } from "./followup.ts";
import { know } from "./know.ts";
import { app } from "./oncall-app.ts";
import { showScreen } from "./oncall-screen.ts";
import { bar, linksWork, openLink, removeLinks, serviceLabel, servicePlist, touchBar, watchBar } from "./oncall-bar.ts";
import type { PartyActions } from "./oncall-absent.ts";
import { WechatDesk, wechatDesk } from "../oncall-wechat.ts";

const withWechat = (desk: Desk) => {
  const wechat = wechatDesk();
  if (wechat) desk.others.push(wechat);
  return desk;
};
const label = serviceLabel;
const xml = (x: string) =>
  "<string>" +
  x.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") +
  "</string>";
/** `session`: the address of the session that runs the command. */
export async function oncall(args: string[], party?: PartyActions, session?: (explicit?: string) => string) {
  process.umask(0o077);
  const t = setup[detectLang()];
  if (args[0] === "bar") {
    // Exit 1 hides it: on-call is not set up here.
    const shown = existsSync(servicePlist()) ? bar(withWechat(new Desk(undefined, undefined, party)), linksWork()) : null;
    if (shown === null) process.exitCode = 1;
    else console.log(JSON.stringify(shown));
    return;
  }
  if (args[0] === "app") return app(() => withWechat(new Desk(undefined, undefined, party)));
  const desk = withWechat(new Desk(undefined, undefined, party));
  const [op, ...rest] = args;
  if (op === "serve") {
    const serving = desk.serve();
    for (const other of desk.others) if (other instanceof WechatDesk) void other.follow(desk);
    showScreen(desk);
    return serving;
  }
  if (op === "supervise") {
    const rex = rest[0];
    if (!rex || !existsSync(rex)) throw Error(t.rex);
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
    const changed = watchBar(desk);
    while (true) {
      changed();
      const state = desk.status();
      if (!receiverRunning()) {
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
        if (result.status !== 0) throw Error(t.rexTab);
        await Bun.sleep(12000);
      } else if (!state.online) desk.set("error", "Heartbeat overdue");
      await Bun.sleep(5000);
    }
  }
  if (!op || op === "status")
    return console.log(JSON.stringify(await desk.details()));
  if (op === "install" || op === "uninstall") {
    if (process.platform !== "darwin") throw Error(t.mac);
    if (rest.length !== 0 && (rest[0] !== "drill" || rest.length !== 4))
      throw Error("install [drill ou_peer oc_direct oc_group]");
    if (
      op === "install" &&
      execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
        encoding: "utf8",
      }).trim() !== "true"
    )
      throw Error(t.project);
    const dir = join(homedir(), "Library", "LaunchAgents"),
      plist = join(dir, label + ".plist");
    if (
      existsSync(plist) &&
      !readFileSync(plist, "utf8").includes("Shikigami oncall")
    )
      throw Error(t.foreign);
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
        if (state.status === 0) throw Error(t.stuck);
      }
      unlinkSync(plist);
      removeLinks();
      touchBar();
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
    return console.log(t.installed);
  }
  if (op === "note") return note(desk, rest);
  if (op === "trusted") return trusted(desk, rest);
  if (op === "asked") return asked(desk, rest);
  if (op === "phone") return phone(desk, rest, { now: Date.now, sleep: Bun.sleep, start: () => desk.exec("open", "-g", "-b", "com.leeguooooo.shikigami.app"), running: receiverRunning });
  if (op === "followup") return followup(desk, rest, receiverRunning, session);
  if (op === "know") return know(desk, rest);
  if (op === "ask") {
    const plain = rest.filter((x) => x !== "--read-only" && x !== "--blocked");
    if (plain.length < 1 || plain.length > 2 || plain.some((x) => /^--[a-z-]+$/.test(x)) || !session) throw Error("ask [--read-only] [--blocked] <text> [<session>]");
    if (!receiverRunning()) throw Error(t.asking);
    const a = await ask(desk, session(plain[1]), plain[0]!, undefined, undefined, { readOnly: rest.includes("--read-only"), blocked: rest.includes("--blocked"), relayed: plain[1] !== undefined });
    if (a.via === "standing") return console.log("Agreed (" + a.id + "): the user lets this session do read-only work without asking, and sees this record. Only read: no writing, deleting, messages, releases, spending or values of secrets. It lifts no check of your host: if that refuses, stop and tell the user in this session.");
    return console.log("Asked the user (" + a.id + "). The answer wakes " + a.owner + ". Do nothing of it before that: no answer is not a yes.");
  }
  if (op === "trial") {
    desk.activeService = receiverRunning(); // it routes group messages by what is published
    return trial(desk, rest);
  }
  if (op === "say") {
    if (rest.length !== 2) throw Error("say <oc_chat> <text>");
    return say(desk, rest[0]!, rest[1]!);
  }
  if (op === "link") {
    desk.activeService = receiverRunning(); // it routes group messages by what is published
    const done = await openLink(desk, rest[0] ?? "");
    touchBar();
    if (!done) process.exitCode = 1;
    return;
  }
  if (op === "project") {
    if (rest.length > 1) throw Error("project [directory]");
    return console.log(rest[0] ? setProject(desk, rest[0]) : project(desk));
  }
  const line = args.join(" ");
  const request = intent(line);
  if (request.action === "help")
    return console.log(copy[language(line)].help);
  if (request.action === "follow") {
    if (!desk.plan()) return followup(desk, [], receiverRunning); // says that on-call is not set up
    if (!receiverRunning()) throw Error(t.off);
    let owner: string | undefined;
    try { owner = session?.(); } catch { /* the user's own terminal: they hear the answer in Lark */ }
    return console.log(await byMessage(desk, request, language(line), Date.now(), owner));
  }
  console.log(JSON.stringify(await desk.command(line)));
}
