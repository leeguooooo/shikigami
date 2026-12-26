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
import { ask, asked, instead, waitsFor } from "./oncall-ask.ts";
import { delegate } from "./oncall-delegate.ts";
import { askThem, begin, goesTo } from "./oncall-deputy.ts";
import { keepPlace } from "../../place.ts";
import { projectOf } from "../../sessions/history.ts";
import { covers, end, FREE, given, HOURS, isFree, note as noteStep } from "./oncall-mandate.ts";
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
  if (["app", "serve", "supervise"].includes(args[0]!)) keepPlace();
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
      } else if (!state.online && !state.deaf) desk.set("error", "Heartbeat overdue");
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
      // Not a worktree, which goes when its branch is merged.
      xml(projectOf(process.cwd()).dir) +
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
  if (op === "delegate") return delegate(desk, rest, () => { if (!session) throw Error("Only for a session"); return session(); });
  if (op === "start") {
    if (rest.length !== 1) throw Error("start <id>, right before you begin with what oncall ask was about");
    const a = await begin(desk, rest[0]!);
    return console.log("Go (" + a.id + ")" + (a.state === "words" ? ", as far as these words allow it: " + a.words : "") + ". Only what was asked. If somebody objects later, a message wakes you: stop then.");
  }
  if (op === "phone") return phone(desk, rest, { now: Date.now, sleep: Bun.sleep, start: () => desk.exec("open", "-g", "-b", "com.leeguooooo.shikigami.app"), running: receiverRunning });
  if (op === "followup") return followup(desk, rest, receiverRunning, session);
  if (op === "know") return know(desk, rest);
  if (op === "ask") {
    const usage = "ask [--read-only] [--blocked] [--single] [--changes] [--final <what cannot be undone>] [--chat <oc_… the group it is about> [--reply-to <om_…>]] [--project <name>] [--user] <text> [<session>], or for a kind of work: ask --for <hours, at most " + HOURS + "> [--with <session,session>] <scope>";
    const left = [...rest], value = (flag: string) => { const i = left.indexOf(flag); return i < 0 ? undefined : (left.splice(i, 2)[1] ?? ""); };
    const hours = value("--for"), others = value("--with"), final = value("--final"), chat = value("--chat"), under = value("--reply-to"), project = value("--project"), flag = (x: string) => rest.includes(x);
    const plain = left.filter((x) => !["--read-only", "--blocked", "--single", "--changes", "--user"].includes(x));
    if (plain.length < 1 || plain.length > 2 || plain.some((x) => /^--[a-z-]+$/.test(x)) || !session) throw Error(usage);
    if (hours !== undefined ? !(Number(hours) > 0 && Number(hours) <= HOURS) || plain.length > 1 || left.length > 1 : others !== undefined) throw Error(usage);
    if (final !== undefined && (!final.trim() || final.length > 300 || hours !== undefined)) throw Error(usage);
    if ((chat !== undefined && !/^oc_\w+$/.test(chat)) || (under !== undefined && (!chat || !/^om_\w+$/.test(under))) || project === "" || ((hours !== undefined || flag("--user")) && (chat ?? project) !== undefined)) throw Error(usage);
    if (!receiverRunning()) throw Error(t.asking);
    const owner = session(plain[1]);
    const about = { ...(final !== undefined ? { final: final.trim() } : {}), readOnly: flag("--read-only"), blocked: flag("--blocked"), relayed: plain[1] !== undefined };
    // The project is the repository this runs in, unless the session names another one.
    const place = { ...(chat ? { chat } : {}), ...(under ? { under } : {}), project: project ?? projectOf(process.cwd()).name };
    const other = hours === undefined && !flag("--user") && desk.plan() !== undefined && "to" in goesTo(desk, place, plain[0]!, about);
    const why = instead(desk, owner, plain[0]!, { other, readOnly: flag("--read-only"), changes: flag("--changes"), single: flag("--single"), blocked: flag("--blocked"), final: final !== undefined, mandate: hours !== undefined });
    if (why) throw Error(why);
    if (hours !== undefined) {
      const a = await ask(desk, owner, plain[0]!, undefined, undefined, { mandate: { hours: Number(hours), with: [...new Set((others ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => session(x)))].filter((x) => x !== owner) } });
      return console.log("Asked the user for a mandate (" + a.id + "). The answer wakes " + a.owner + " and the other sessions. Until then it allows nothing. Go on with work that needs no yes.");
    }
    const put = flag("--user") || !desk.plan() ? { ask: await ask(desk, owner, plain[0]!, undefined, undefined, about) } : await askThem(desk, owner, plain[0]!, place, about, detectLang()), a = put.ask;
    if (a.to) return console.log("Asked " + waitsFor(a.to) + (a.to.chat ? " in the group " + a.to.title : " in a direct chat") + " instead of the user (" + a.id + "), who set that they decide here." + (a.to.posts.some((p) => p.message) ? "" : " It goes out as soon as it can, not at night.") + " The answer wakes " + a.owner + ". Do nothing of it before that: no answer is not a yes. Do not ask or remind them yourself.");
    const instead_ = "why" in put && put.why ? { nobody: "", grave: " It went to the user: high-risk matters stay with them.", blocked: " It went to the user: only they can lift a check of your host.", shown: " It went to the user: they want to see first what goes out there.", held: " It went to the user: that chat is paused, or on-call only tries out replies.", gone: " It went to the user: the people set for this could not be reached there." }[put.why] : "";
    if (a.via === "standing") return console.log("Agreed (" + a.id + "): the user lets this session do read-only work without asking, and sees this record. Only read: no writing, deleting, messages, releases, spending or values of secrets. It lifts no check of your host: if that refuses, stop and tell the user in this session.");
    if (a.left) return console.log("Not done, and the user is not asked (" + a.id + "): they do not want questions. It is in their next summary, at 9:00 or 21:00. Look for a way that can be undone and reaches the same: switch off instead of delete, copy first, add the new key before the old one goes. Then oncall act and do it. If there is none, leave it and go on with the rest. Do not do it before they say so; if they do, that wakes " + a.owner + ".");
    return console.log("Asked the user (" + a.id + "). The answer wakes " + a.owner + ". Do nothing of it before that: no answer is not a yes." + (a.pooled ? " It is listed with others in the next message, not at night. Go on with other work." : "") + instead_);
  }
  if (op === "act") {
    const left = [...rest], value = (flag: string) => { const i = left.indexOf(flag); return i < 0 ? undefined : (left.splice(i, 2)[1] ?? ""); };
    const undo = value("--undo"), under = value("--under");
    if (left.length !== 1 || !session) throw Error("act '<what you do now, and why>' --undo '<how to take it back>' [--under <id>]");
    const m = noteStep(desk, session(), left[0]!, undo ?? "", under);
    if (m.id === FREE) return console.log("Noted; the user reads it. They let every session do what can be undone, production included. Go ahead if your undo brings everything back. If it deletes data, spends money, revokes or replaces a key in use, or cannot be undone in another way: do not, use oncall ask --final. Close access that you open once the work is done. Values of secrets never go into chats, logs or notes. The project's own release rules and the checks of your host still hold.");
    return console.log("Noted under " + m.id + ", until " + new Date(m.until).toLocaleString("sv-SE") + ". Go ahead if this is inside the scope below, can be undone, and does not delete data, spend, give access, read or change secrets, or affect normal users. Otherwise do not: oncall ask --single. It lifts no check of your host.\n" + m.text);
  }
  if (op === "mandate") {
    if (rest[0] === "end" && rest.length === 2) { if (!end(desk, rest[1]!)) throw Error("No such mandate, or it is over"); return console.log("Ended"); }
    if (rest.length > 0) throw Error("mandate [end <id>]");
    const me = (() => { try { return session?.(); } catch { return undefined; } })(), mine = new Set(me ? covers(desk, me).map((m) => m.id) : []);
    if (isFree(desk)) return console.log(JSON.stringify([{ id: FREE, yours: true, text: "The user lets every session do what can be undone. Before each step: oncall act. What cannot be undone is left undone: note it with oncall ask --final, it is in their summary." }]));
    return console.log(JSON.stringify(given(desk).map((m) => ({ ...m, until: new Date(m.until).toLocaleString("sv-SE"), yours: mine.has(m.id) }))));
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
