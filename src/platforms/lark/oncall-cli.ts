import { copy, language } from "./oncall-view.ts";
import { detectLang, localeOf } from "../../i18n.ts";
import { backgroundName } from "../../background-name.ts";
import { setup } from "./oncall-setup.ts";
import { rexApp } from "./tabs.ts";
import { BY_APP, rexInstead } from "./rex-later.ts";
import { BY, holdApp, noteByApp, startByApp, usableApp, watchApp, watchHeld } from "./by-app.ts";
import { execFileSync, spawnSync } from "node:child_process";
import {
  unlinkSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  readFileSync,
  statSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ownRunner } from "../../own-process.ts";
import { cliRunner } from "../run.ts";
import { selfCommand } from "../../idle.ts";
import { brewed, program } from "../../brew.ts";
import { startable, watchProgram } from "../../brew-watch.ts";
import { cmdSkill } from "../../skill.ts";
import { packUp } from "./pack-up.ts";
import { Desk, home, NO_ROUND, OVERDUE, receiverRunning } from "./oncall.ts";
import { intent } from "./oncall-policy.ts";
import { chatVoice, note, project, say, setProject, trial, trusted } from "./oncall-session.ts";
import { all, ask, asked, drop, finish, MAX_RESULT, instead, MAX_SHORT, titles, waitsFor } from "./oncall-ask.ts";
import { backText, handBack, lacksWork, MOST } from "./ask-less.ts";
import { board } from "./board.ts";
import { delegate } from "./oncall-delegate.ts";
import { askThem, begin, goesTo, speaks } from "./oncall-deputy.ts";
import { askSide, sideGoes } from "../side-deputy.ts";
import { choiceFrom, lacks, whole } from "../../choices.ts";
import { keepPlace } from "../../place.ts";
import { SET_UP_IN, standsIn } from "./service-place.ts";
import { asksFirst, projectOf } from "../../sessions/history.ts";
import { never, proposal, samesFor, underSame } from "./oncall-same.ts";
import { covers, end, FREE, given, HOURS, isFree, note as noteStep, steps } from "./oncall-mandate.ts";
import { phone } from "./oncall-phone.ts";
import { byMessage, followup } from "./followup.ts";
import { away } from "./away.ts";
import { free } from "./free.ts";
import { leave } from "./own-leave-cli.ts";
import { know } from "./know.ts";
import { memory } from "./memory.ts";
import { app } from "./oncall-app.ts";
import { followSessions, showScreen } from "./oncall-screen.ts";
import { bar, linksWork, openLink, removeLinks, serviceLabel, servicePlist, touchBar, watchBar } from "./oncall-bar.ts";
import { endTask, installTask, removeTask, serviceRecord, startTask, taskOn } from "./oncall-task.ts";
import { hasSystemd, installUnit, lingers, removeUnit, startUnit, stopUnit, systemdWords, unitState, unitText } from "./oncall-systemd.ts";
import { roster, type PartyActions } from "./oncall-absent.ts";
import { who } from "../../live.ts";
import { asks, followApps, helping, standings, withApps } from "../oncall-apps.ts";
import { backupPage, followBackup, stoppedThere } from "../oncall-backup.ts";
import { joining } from "../oncall-join.ts";
import { answer, connected, connectHelp, elsewhere, idleText, othersStatus, switchCommand, switchOf } from "../oncall-any.ts";
import { followMoved } from "./moved.ts";
import { ownTerminal } from "./own-terminal.ts";
import { keptFor } from "../../things.ts";
import { readState } from "../../wake.ts";
import { askOcs } from "../../wake-cli.ts";
import { lastWord } from "./unpause.ts";
import { larkCliPath } from "./chat.ts";
import { douyinAccounts, followDouyin } from "../oncall-douyin.ts";
import { followWecom, wecomPage } from "../oncall-wecom.ts";
import { followFront, frontPage } from "../oncall-front.ts";
import { notesPage } from "../oncall-notes.ts";
import { receivePage } from "../oncall-receive.ts";
import { toolsPage } from "../oncall-tools.ts";
import { followMail, mailRound } from "../oncall-mail.ts";
import { followRefused } from "./ai-refused.ts";
import { datesPage, followDates } from "../oncall-dates.ts";
import { followAnswers } from "../answer.ts";
import { followTry } from "../try-one.ts";
import { followAssistant } from "../assistant.ts";
import { followWaiting } from "../waiting.ts";
import { followGivings } from "../give.ts";
import { followSides } from "../sides.ts";
import { moveDeps, moveHost, moveMatter } from "../move.ts";
import { followTodos, todosPage } from "../oncall-todos.ts";
import { dailyPage, followDaily } from "../oncall-daily.ts";
import { memoryPage, recallCommand } from "../oncall-memory.ts";
import { followHandover } from "./handover.ts";
import { asking } from "../../confined.ts";
import { offerCodex } from "../../codex-signin.ts";

/** The service runs. What to do next, where no chat app is connected yet. */
const prepared = (desk: Desk): string => setup[detectLang()].prepared + (desk.plan() || connected(desk).length > 0 ? "" : "\n" + connectHelp(detectLang()));
/** Ends the receiver and waits until it is gone. What would start it again was ended before. */
async function ended(desk: Desk): Promise<boolean> {
  desk.set("generation", Date.now());
  for (let i = 0; i < 100 && receiverRunning(); i++) await Bun.sleep(100);
  return !receiverRunning();
}
/** `install`, `prepare` and `uninstall` on Windows. */
async function onWindows(desk: Desk, op: string, drill: Parameters<Desk["configure"]>[0], t: (typeof setup)[keyof typeof setup], person: boolean): Promise<void> {
  const end = async () => { endTask(); if (!(await ended(desk))) { taskOn(true); throw Error(t.stuck); } };
  if (op === "uninstall") {
    if (!serviceRecord(home())) return;
    await desk.standDown();
    await end();
    if (!removeTask(home())) throw Error(t.stuck);
    return;
  }
  if (op === "prepare") {
    desk.prepare();
    // One that is installed keeps its folder and its PATH.
    if (serviceRecord(home())) { if (!receiverRunning()) startTask(); console.log(prepared(desk)); return offerCodex(detectLang(), person); }
  }
  // Not everybody has Git there. Without a project it stands in the user's folder.
  const git = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { encoding: "utf8", windowsHide: true });
  const dir = git.status === 0 && git.stdout.trim() === "true" ? projectOf(process.cwd()).dir : homedir();
  if (serviceRecord(home())) await end();
  try {
    if (op !== "prepare") await desk.configure(drill);
    installTask(home(), dir);
  } catch (e) { taskOn(true); throw e; } // the one that was there goes on
  console.log(op === "prepare" ? prepared(desk) : t.installed);
  offerCodex(detectLang(), person);
}
/** The same on Linux. */
async function onLinux(desk: Desk, op: string, drill: Parameters<Desk["configure"]>[0], t: (typeof setup)[keyof typeof setup]): Promise<void> {
  const w = systemdWords[detectLang()], had = unitState();
  if (had === "foreign") throw Error(t.foreign);
  const end = async () => { stopUnit(); if (!(await ended(desk))) throw Error(t.stuck); };
  if (op === "uninstall") {
    if (had === "none") return;
    await desk.standDown();
    await end();
    return removeUnit();
  }
  if (!hasSystemd()) throw Error(w.none);
  if (op === "prepare") desk.prepare();
  // One that is installed keeps its folder and its PATH.
  if (op === "prepare" && had === "ours") { if (!receiverRunning()) startUnit(); }
  else {
    if (had === "ours") await end();
    if (op !== "prepare") await desk.configure(drill);
    if (brewed() && process.env.SHIKIGAMI_INSTALL_SKILL !== "0") cmdSkill(["install"], detectLang()); // install.sh does it elsewhere
    installUnit(unitText([...selfCommand(), "lark", "oncall", "serve"], { cwd: preparedIn(process.cwd()), path: process.env.PATH || "/usr/bin:/bin", dir: home() }));
  }
  console.log((op === "prepare" ? prepared(desk) : t.installed) + (lingers() === false ? "\n" + w.linger : ""));
}
/** Tells one version of this program from the next. */
const stampOf = (): string => { const s = statSync(program(), { throwIfNoEntry: false }); return s ? s.ino + " " + s.mtimeMs : ""; };
const label = serviceLabel;
const xml = (x: string) =>
  "<string>" +
  x.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") +
  "</string>";
/** The file that starts on-call at login. Those installed long ago are compared with it, so it only changes on purpose (test/existing-users.test.ts). */
export const loginItem = (argv: readonly string[], at: { cwd: string; path: string; /** Where on-call keeps its data. */ dir: string }): string =>
  '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><!-- Shikigami oncall -->' +
  "<key>Label</key>" + xml(label) +
  "<key>ProgramArguments</key><array>" + argv.map(xml).join("") + "</array>" +
  "<key>WorkingDirectory</key>" + xml(at.cwd) +
  "<key>EnvironmentVariables</key><dict><key>PATH</key>" + xml(at.path) + "<key>SHIKIGAMI_HOME</key>" + xml(join(at.dir, "..")) +
  "</dict><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer>" +
  "<key>StandardErrorPath</key>" + xml(join(at.dir, "error.log")) + "</dict></plist>";
/** Where the service works when nobody chose a project: the App starts this in no folder of the user's. */
export function preparedIn(cwd: string, home = homedir()): string {
  const { dir } = projectOf(cwd);
  return existsSync(join(dir, ".git")) ? dir : home;
}
/** What acts in one chat app. Without Lark it goes to the app that is connected. */
const IN_AN_APP = new Set(["note", "voice", "say", "trusted", "trial", "followup", "away", "free", "memory", "delegate"]);
/** `session`: the address of the session that runs the command. */
export async function oncall(args: string[], party?: PartyActions, session?: (explicit?: string) => string) {
  process.umask(0o077);
  const t = setup[detectLang()];
  let from = "";
  if (["app", "serve", "supervise"].includes(args[0]!)) { try { from = process.cwd(); } catch { /* it is gone */ } keepPlace(); }
  if (args[0] === "bar") {
    // Exit 1 hides it: on-call is not set up here.
    const shown = existsSync(servicePlist()) ? bar(withApps(new Desk(undefined, undefined, party)), linksWork(), args[1] === "chats") : null;
    if (shown === null) process.exitCode = 1;
    else console.log(JSON.stringify(shown));
    return;
  }
  const skip = args[0] === "app" && args[1] === "skip" /* a word: an older one ends at a flag that it does not know */ ? (args[2] ?? "").split(",") : [];
  if (args[0] === "app") return app((at) => withApps(new Desk(undefined, undefined, party), undefined, true, at, skip), douyinAccounts(), mailRound(() => receiverRunning()), datesPage(), (desk) => dailyPage(() => desk), (desk, told) => standings(desk, asks(skip), told), (desk) => toolsPage(desk, douyinAccounts(), wecomPage()), joining, wecomPage(), helping, frontPage(), todosPage(), (desk) => memoryPage(() => desk), (desk) => backupPage(() => desk), skip, (desk) => notesPage(desk), receivePage());
  if (args[0] === "recall") { process.exitCode = recallCommand(args.slice(1), detectLang(), () => withApps(new Desk(undefined, undefined, party))); return; }
  const desk = withApps(new Desk(undefined, undefined, party));
  if (from !== "" && asksFirst(from)) desk.set(SET_UP_IN, from);
  const moved = args[0] === "serve" ? await rexInstead(desk) : null;
  const [said, ...rest] = moved === null ? args : ["supervise", moved];
  // Somebody who has no Lark at all means the service. One whose sign-in to Lark ran out has a plan and hears of it.
  const op = said === "install" && rest.length === 0 && !desk.plan() && larkCliPath() === null ? "prepare" : said;
  if (op === "serve") {
    const serving = desk.serve();
    desk.set("by", process.env[BY] ?? null);
    desk.set("program", stampOf());
    followApps(desk);
    void followDouyin(desk);
    void followWecom(desk);
    followFront(desk);
    void followMail(desk);
    void followRefused(desk);
    void followDates(desk);
    void followWaiting(desk);
    const crew = async () => { const data = await who(process.env, () => askOcs(process.env), { need: [] }); return data && roster(data)?.sessions; };
    void followGivings(desk, async () => { const all = await crew(); return all ? (owner) => all.find((s) => s.keys.includes(owner.toLowerCase()))?.busy === true : undefined; },
      (g) => { const d = moveDeps(g.app, localeOf(desk.get("locale"))); return g.kind === "thing" ? moveMatter(g.app, g.id, g.to, d) : moveHost(g.app, g.chat, g.to, d, g.group); });
    void followSides(desk, async () => { const all = await crew(); return all ? (owner) => all.some((s) => s.keys.includes(owner.toLowerCase())) : undefined; });
    void followAnswers(desk);
    void followTry(desk);
    void followAssistant(desk);
    void followTodos(desk);
    void followDaily(desk);
    void followHandover(desk, asking());
    void followBackup(desk);
    void followMoved(desk);
    followSessions(desk);
    showScreen(desk);
    return serving;
  }
  if (op === "supervise") {
    const rex = rest[0] === BY_APP ? undefined : rest[0];
    const hasRex = rex !== undefined && existsSync(rex);
    if (!hasRex && usableApp(desk) === null) throw Error(t.rex);
    // Even "session ls" can start the Rex server. Otherwise macOS can attribute
    // access by every restored terminal to the on-call login item.
    const runRex = (ms: number) => ownRunner(rex!, process.env, ms, cliRunner(rex!, process.env, ms));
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
    const changed = watchBar(desk), is = watchProgram();
    const byApp = watchApp(desk), held = watchHeld(desk);
    let tabs = 0, tries = 0, started: Awaited<ReturnType<typeof startByApp>> = null;
    while (true) {
      changed();
      if (is() === "gone" && !receiverRunning()) await packUp(desk); // a receiver that runs does it
      if (!startable()) { await Bun.sleep(5000); continue; }
      const state = desk.status();
      const running = receiverRunning();
      /** Started by the app, and not there yet. */
      const coming: boolean = !running && started !== null && started.ended() === undefined;
      const app: string | null = running || coming ? null : usableApp(desk);
      if (held(running || coming)) {
        const pid = desk.get<number>("pid") ?? 0;
        started?.stop();
        // It waits inside macOS and hears nothing.
        if (receiverRunning() && pid > 1) try { process.kill(pid, "SIGKILL"); } catch { /* it ended */ }
        started = null;
        holdApp(desk);
        await Bun.sleep(1000);
        continue; // the tab, or without either
      }
      if (running && desk.get("by") === "app") { tries = 0; noteByApp(desk); }
      // Its launcher ended without it: macOS no longer knows for whom it reads.
      const alone = started !== null && started.ended() !== undefined;
      if (alone) started = null;
      if (running && ((alone && desk.get("by") === "app") || byApp())) desk.restartReceiver();
      else if (app !== null) {
        started = ++tries > 3 ? null : await startByApp(desk, app, join(home(), "error.log"));
        if (started === null) { tries = 0; desk.set("appFailed", Date.now()); continue; } // the tab, or without either
        await Bun.sleep(12_000);
      } else if (!running && !coming) {
        if (!hasRex) throw Error(t.rex);
        // It worked without Rex before, and does so again after the next start.
        if (moved !== null && ++tabs > 3) throw Error(t.rexTab);
        const listed = await runRex(15_000)(["session", "ls", "--json"]);
        if (listed.code !== 0) throw Error(t.rex);
        const sessions = JSON.parse(listed.stdout).sessions;
        const cmd = sessions.some((s: any) => s.label === session)
          ? ["run", "-s", session, "--focus=false"]
          : ["session", "new", session];
        const result = await runRex(20_000)([...cmd, ...argv]);
        if (result.code !== 0) throw Error(t.rexTab);
        await Bun.sleep(12000);
      } else if (moved !== null && desk.get("rexFailed")) { tabs = 0; desk.set("rexFailed", null); }
      else if (running && !state.online && !state.deaf && !state.error) desk.set("error", desk.standsStill() ? NO_ROUND : OVERDUE);
      await Bun.sleep(5000);
    }
  }
  if (op === "watch") {
    if (!process.stdout.isTTY || !process.stdin.isTTY) throw Error(t.watch);
    showScreen(desk);
    const now = desk.get("program");
    process.on("exit", () => { if (process.env.REX_BLOCK && desk.get("block") === process.env.REX_BLOCK) desk.set("block", null); });
    // What it draws and what its buttons do belong to one version.
    while (desk.get("program") === now) await Bun.sleep(5000);
    console.log(t.renewed);
    process.exit(0);
  }
  if (!op || op === "status")
    return console.log(JSON.stringify({ ...(await desk.details()), others: othersStatus(desk) }));
  if (op === "install" || op === "uninstall" || op === "prepare") {
    if (!["darwin", "win32", "linux"].includes(process.platform)) throw Error(t.mac);
    if (op === "prepare" && rest.length > 0) throw Error("prepare");
    if (rest.length !== 0 && (rest[0] !== "drill" || rest.length !== 4))
      throw Error("install [drill ou_peer oc_direct oc_group]");
    const drill = rest.length
      ? { peer: rest[1]!, direct: rest[2]!, group: rest[3]! }
      : undefined;
    if (process.platform === "win32") return onWindows(desk, op, drill, t, ownTerminal(session));
    if (process.platform === "linux") return onLinux(desk, op, drill, t);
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
      await desk.standDown();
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
    if (op === "prepare") {
      // One that is installed keeps its file, with the folder and the PATH it was set up with.
      desk.prepare();
      if (brewed() && process.env.SHIKIGAMI_INSTALL_SKILL !== "0") cmdSkill(["install"], detectLang()); // install.sh does it elsewhere
      if (existsSync(plist)) {
        if (!receiverRunning()) try { launch("bootstrap", domain, plist); } catch { launch("kickstart", domain + "/" + label); }
        return console.log(prepared(desk));
      }
    } else await desk.configure(drill);
    const rex = [
      Bun.which("rex"),
      rexApp(),
    ].find((f) => f && existsSync(f));
    const argv = [
      ...selfCommand(),
      "lark",
      "oncall",
      ...(rex ? ["supervise", rex] : ["serve"]),
    ];
    // Not a worktree, which goes when its branch is merged.
    const content = loginItem(argv, { cwd: standsIn(desk, op === "prepare" ? preparedIn(process.cwd()) : projectOf(process.cwd()).dir), path: process.env.PATH || "/usr/bin:/bin", dir: home() });
    mkdirSync(dir, { recursive: true });
    writeFileSync(plist, content, { mode: 0o600 });
    try {
      launch("bootout", domain + "/" + label);
    } catch {}
    launch("bootstrap", domain, plist);
    return console.log((op === "prepare" ? prepared(desk) : t.installed) + backgroundName(detectLang()));
  }
  const turn = switchOf(args.join(" "));
  if (turn) {
    desk.activeService = receiverRunning(); // it routes group messages by what is published
    let who: { session?: string; typed?: number } = {};
    if (turn === "resume" && !ownTerminal(session)) {
      let id = "unknown";
      try { id = session?.() ?? id; } catch { /* no session that can be named */ }
      who = { session: id, typed: lastWord(await askOcs(process.env, ["peek", id, "--last-human", "--json"])) };
    }
    if (turn === "resume" && ownTerminal(session) && !stoppedThere(desk, detectLang(), (q) => prompt(q))) return;
    const { text, ok } = await switchCommand(desk, turn, detectLang(), who);
    if (turn === "resume" && ok) desk.set("moved", null);
    touchBar();
    console.log(text);
    if (!ok) process.exitCode = 1;
    return;
  }
  if (op === "answer") return answer(desk, rest, detectLang(), { person: ownTerminal(session), running: receiverRunning(), ask: (q) => prompt(q), say: (x) => console.log(x) });
  if (!desk.plan() && IN_AN_APP.has(op)) return elsewhere(desk, args, detectLang(), session);
  if (op === "apps") return console.log(JSON.stringify(await standings(desk)));
  if (op === "note") return note(desk, rest, session);
  if (op === "voice") return chatVoice(desk, rest, session);
  if (op === "trusted") return trusted(desk, rest);
  if (op === "asked") return asked(desk, rest);
  if (op === "job") return (await import("../job.ts")).jobCommand(desk, rest);
  if (op === "board") return board(desk, rest, session);
  if (op === "wait") { if (!session) throw Error("Only for a session"); return (await import("./wait.ts")).wait(desk, rest, session); }
  if (op === "delegate") return delegate(desk, rest, () => { if (!session) throw Error("Only for a session"); return session(); });
  if (op === "signin") return (await import("./signin.ts")).signin(desk, rest, () => { if (!session) throw Error("Only for a session"); return session(); });
  if (op === "start") {
    if (rest.length !== 1) throw Error("start <id>, right before you begin with what oncall ask was about");
    const a = await begin(desk, rest[0]!);
    return console.log("Go (" + a.id + ")" + (a.state === "words" ? ", as far as these words allow it: " + a.words : "") + ". Only what was asked. If somebody objects later, a message wakes you: stop then.");
  }
  if (op === "done") {
    const [id, text, more] = rest, a = id === undefined ? undefined : all(desk).find((x) => x.id === id), out = text?.trim() ?? "";
    if (!session || more !== undefined || out === "" || [...out].length > MAX_RESULT) throw Error("done <id> '<what came of it, at most " + MAX_RESULT + " characters>', once it is done and you have checked it");
    if (!a || a.owner !== session()) throw Error("No such request of this session");
    if (!a.begun || (a.state !== "yes" && a.state !== "words")) throw Error("Not begun, or the answer is no longer a yes. oncall asked " + a.id + " says how it stands");
    finish(desk, a.id, out);
    return console.log("Noted. The user sees it with who agreed, when, and how to undo it.");
  }
  if (op === "phone") return phone(desk, rest, { now: Date.now, sleep: Bun.sleep, start: () => desk.exec("open", "-g", "-b", "com.leeguooooo.shikigami.app"), running: receiverRunning });
  if (op === "followup") return followup(desk, rest, receiverRunning, session);
  if (op === "away") return away(desk, rest, receiverRunning, session);
  if (op === "free") return free(desk, rest);
  if (op === "leave") return leave(desk, rest, receiverRunning, () => { if (!session) throw Error("Only for a session"); return session(); });
  if (op === "know") return know(desk, rest);
  if (op === "memory") return memory(desk, rest, desk, session);
  if (op === "ask") {
    const usage = "ask --checked <where you looked, what you found> --advise <what you would do> [--short <the same in one sentence, at most " + MAX_SHORT + " characters>] [--read-only] [--blocked] [--single] [--changes] [--final <what cannot be undone> --no-other-way <what you looked at instead, and why it does not do>] [--chat <id of the group it is about> [--reply-to <om_…>]] [--project <name>] [--user] [--background <why it comes up> --option <…> --option <…> --recommend <A-D> --otherwise <what happens without an answer>] <text> [<session>], or without hurry: ask --no-hurry --checked <…> --advise <…> <question> [<session>], taken back with ask --drop <id>, or for a kind of work: ask --for <hours, at most " + HOURS + "> [--with <session,session>] <scope>, or by a yes that somebody who decides gave unasked: ask --said <id of their message> --undo <how to take it back> [--met <their condition, and how you checked it>] --back <what to ask them if it does not count> [--project <name>] <what you do now>, or by a yes that the user gave for the same work: ask --under <id> --undo <how to take it back> [--project <name>] <what you do now>. With --same <the kind of work> the user can say yes to that for the day as well";
    if (rest[0] === "--drop") {
      if (rest.length !== 2 || !session) throw Error(usage);
      if (!drop(desk, rest[1]!, session())) throw Error("No open question of this session without hurry has that id. See oncall asked");
      return console.log("Taken back (" + rest[1] + "): the user no longer sees it.");
    }
    const left = [...rest], value = (flag: string) => { const i = left.indexOf(flag); return i < 0 ? undefined : (left.splice(i, 2)[1] ?? ""); };
    const said = value("--said"), met = value("--met"), back = value("--back")?.trim(), same = value("--same"), by = value("--under"), undo = value("--undo"), outside = left.includes("--outside");
    if (outside) left.splice(left.indexOf("--outside"), 1);
    const hours = value("--for"), others = value("--with"), final = value("--final"), noWay = value("--no-other-way"), chat = value("--chat"), under = value("--reply-to"), project = value("--project"), background = value("--background"), recommend = value("--recommend"), otherwise = value("--otherwise"), checked = value("--checked")?.trim(), advise = value("--advise")?.trim(), options: string[] = [], short = value("--short")?.replace(/\s+/g, " ").trim(), flag = (x: string) => rest.includes(x);
    for (let o = value("--option"); o !== undefined; o = value("--option")) options.push(o);
    const parts = { background, options, recommend, otherwise }, some = (background ?? recommend ?? otherwise) !== undefined || options.length > 0, missing = lacks(parts);
    const plain = left.filter((x) => !["--read-only", "--blocked", "--single", "--changes", "--user", "--no-hurry"].includes(x));
    if (plain.length < 1 || plain.length > 2 || plain.some((x) => /^--[a-z-]+$/.test(x)) || !session) throw Error(usage);
    if (said === undefined && (met ?? back) !== undefined) throw Error(usage);
    if (said !== undefined) {
      if (plain.length !== 1 || left.length !== 1 || outside || undo === undefined || !back || [by, same, hours, others, final, noWay, chat, under, background, recommend, otherwise, checked, advise, short].some((x) => x !== undefined)) throw Error(usage);
      if (!receiverRunning()) throw Error(t.asking);
      const name = project ?? projectOf(process.cwd()).name, me = session();
      const { heard, reasons } = await import("./go-ahead.ts"), h = await heard(desk, me, { message: said, what: plain[0]!, undo, ...(met !== undefined ? { met } : {}), ...(name ? { project: name } : {}) });
      if ("ask" in h) return console.log("Agreed by " + h.ask.by!.name + " (" + h.ask.id + "). It covers this one thing, once. Right before you begin, run oncall start " + h.ask.id + " and begin only if it says go. Reply to their message in a few plain words that you begin" + (met !== undefined ? ", with what you checked" : "") + ", and again when it is done; then run oncall done " + h.ask.id + " '<what came of it>'. The user sees who agreed, their words and your undo, and can still say no. It lifts no check of your host: if that refuses, stop and tell the user in this session.");
      if ("user" in h) throw Error("Not agreed: " + { nobody: "nobody is set to decide this", grave: "they do not decide high-risk matters there", blocked: "only the user can lift a check of your host", shown: "the user wants to see first what goes out there", held: "that chat is paused, or on-call only tries out replies", gone: "they could not be reached", "not them": "whoever wrote it does not decide this, or the user was asked about it already" }[h.user] + ". Ask the user as usual, with oncall ask");
      const { word, unclear } = h, about = { what: plain[0]!.trim() }, where = word.side ? { project: name } : { chat: word.chat, project: name, ...(word.group ? { under: said } : {}) };
      const put = word.side ? await askSide(desk, me, back, where, about, detectLang()) : await askThem(desk, me, back, where, about, detectLang());
      if (!put) throw Error("Not agreed:\n" + reasons(unclear) + "\nAsk the user as usual, with oncall ask");
      return console.log("Not agreed yet:\n" + reasons(unclear) + "\n" + (put.ask.to ? "Your question goes to " + waitsFor(put.ask.to) + " (" + put.ask.id + ")." : "The user was asked instead (" + put.ask.id + ").") + " The answer wakes " + me + ". Do nothing of it before that, and do not ask in the chat yourself.");
    }
    if (by !== undefined) {
      if (same !== undefined || outside || plain.length !== 1 || left.length !== 1 || [hours, others, final, noWay, chat, under, background, recommend, otherwise, checked, advise, short].some((x) => x !== undefined)) throw Error(usage);
      const done = await underSame(desk, session(), project ?? projectOf(process.cwd()).name, by, plain[0]!, undo ?? "");
      return console.log("Agreed (" + done.id + "): on " + new Date(done.agreed).toLocaleString("sv-SE").slice(0, 16) + " the user agreed to this kind of work in this project, until " + new Date(done.until).toLocaleString("sv-SE").slice(0, 16) + ". It is noted for them, with your undo. Do this one thing now, and only if it is clearly inside the scope below; in doubt do not, and ask with --outside. It lifts no check of your host.\n" + done.text);
    }
    if (undo !== undefined || (same !== undefined && ((hours ?? final ?? chat) !== undefined || flag("--no-hurry") || flag("--blocked") || flag("--read-only") || plain.length > 1))) throw Error(usage);
    if (hours !== undefined ? !(Number(hours) > 0 && Number(hours) <= HOURS) || plain.length > 1 || left.length > 1 : others !== undefined) throw Error(usage);
    if (short !== undefined && (short === "" || short.length > MAX_SHORT || hours !== undefined)) throw Error(usage);
    if (final !== undefined && (!final.trim() || final.length > 300 || hours !== undefined)) throw Error(usage);
    if ((chat !== undefined && (!/^[^\s-]\S{0,199}$/.test(chat) || (under !== undefined && !/^oc_\w+$/.test(chat)))) || (under !== undefined && (!chat || !/^om_\w+$/.test(under))) || project === "" || ((hours !== undefined || flag("--user")) && (chat ?? project) !== undefined)) throw Error(usage);
    if (flag("--no-hurry") && (left.length > plain.length + 1 || (hours ?? final ?? noWay ?? chat ?? project ?? short) !== undefined)) throw Error(usage);
    if (noWay !== undefined && (final === undefined || noWay.length > 300)) throw Error(usage);
    if (final !== undefined && !noWay?.trim()) throw Error("Not asked yet. The user gets few questions, so first look for a way that can be undone and reaches the same: back up or copy first, rename, move away, switch off instead of delete, add the new key before the old one goes. If there is one, take it: oncall act '<what and why>' --undo '<how>' where the user allows that, else ask without --final and say how it is undone. What this session itself made in this job and nobody else uses, such as scratch files or its own test data, needs no question. If there is no such way, send the same again with --no-other-way '<what you looked at, and why it does not do>'. Spending, giving access, and revoking or replacing a key in use always go to the user. In doubt it cannot be undone.");
    if ((checked?.length ?? 0) > MOST || (advise?.length ?? 0) > MOST) throw Error(usage);
    if (some && (hours !== undefined || flag("--no-hurry"))) throw Error(usage);
    if (some && missing.length > 0) throw Error("Not sent. Missing or not usable: " + missing.join(", ") + ". Give all four: --background, 2 to 4 times --option, --recommend with the letter of one of them, --otherwise");
    if (!receiverRunning()) throw Error(t.asking);
    const owner = session(plain[1]);
    const work = { ...(checked ? { checked } : {}), ...(advise ? { advise } : {}) };
    /** Not before the session has looked itself. The options for a colleague say what it advises. */
    const first = async () => {
      const know = () => desk.knowers(plain[0]!, [owner.replace(/^[a-z]+-/, "")]).catch(() => []), mine = advise ?? (some ? recommend + ": " + options["ABCD".indexOf(recommend!)] : undefined);
      if (lacksWork(checked, mine)) throw Error(lacksWork(checked, mine, await know()));
      const back = handBack(desk, owner, plain[0]!);
      if (back) throw Error(backText(back, back === "fact" ? await know() : []));
    };
    if (flag("--no-hurry")) {
      await first();
      const a = await ask(desk, owner, plain[0]!, undefined, undefined, { calm: true, ...work });
      return console.log("Noted (" + a.id + "). It is on the user's list after what is urgent, and nothing rings. The answer wakes " + a.owner + "; until then do nothing that depends on it, and do not ask again. If it is settled another way: oncall ask --drop " + a.id + ".");
    }
    const about = { ...work, ...(short !== undefined ? { short } : {}), ...(final !== undefined ? { final: final.trim(), noWay: noWay!.trim() } : {}), readOnly: flag("--read-only"), blocked: flag("--blocked"), relayed: plain[1] !== undefined, ...(some ? { choice: choiceFrom(parts) } : {}), ...(same !== undefined ? { same: proposal(project ?? projectOf(process.cwd()).name, same) } : {}) };
    // The project is the repository this runs in, unless the session names another one.
    const place = { ...(chat ? { chat } : {}), ...(under ? { under } : {}), project: project ?? projectOf(process.cwd()).name };
    const side = hours === undefined && !flag("--user") ? sideGoes(desk, place, plain[0]!, about) : undefined;
    const other = hours === undefined && !flag("--user") && (side ? "to" in side : !!desk.plan() && "to" in goesTo(desk, place, plain[0]!, about));
    const why = instead(desk, owner, plain[0]!, { other, readOnly: flag("--read-only"), changes: flag("--changes"), single: flag("--single"), blocked: flag("--blocked"), final: final !== undefined, mandate: hours !== undefined });
    if (why) throw Error(why);
    // What the user agreed to for this kind of work already is not asked again.
    const had = other || outside || hours !== undefined || final !== undefined || flag("--blocked") || flag("--read-only") || never(plain[0] ?? "") ? [] : samesFor(desk, place.project);
    if (had.length > 0) throw Error("Not asked yet. For this project the user agreed to:\n" + had.map((s) => "- " + s.id + ", until " + new Date(s.until).toLocaleString("sv-SE").slice(0, 16) + ": " + s.text).join("\n") + "\nIf this is clearly inside one of them and can be undone: oncall ask --under <id> --undo '<how to take it back>' '<what you do now, and why>'. If not, or in doubt, send the same again with --outside.");
    // What the host stopped, what cannot be undone, what only reads and a mandate have rules of their own.
    if (!other && hours === undefined && final === undefined && !flag("--blocked") && !flag("--read-only")) await first();
    if (other && !some) throw Error("Not sent. A colleague decides this, and they do not know what you know. Ask again with --background '<why it comes up now>' --option '<…>' --option '<…>' (2 to 4) --recommend <A-D> --otherwise '<what happens without an answer>'. The text itself is the question, in one sentence.");
    if (hours !== undefined) {
      const a = await ask(desk, owner, plain[0]!, undefined, undefined, { mandate: { hours: Number(hours), with: [...new Set((others ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => session(x)))].filter((x) => x !== owner) } });
      return console.log("Asked the user for a mandate (" + a.id + "). The answer wakes " + a.owner + " and the other sessions. Until then it allows nothing. Go on with work that needs no yes.");
    }
    const beside = side && (await askSide(desk, owner, plain[0]!, place, about, detectLang()));
    const put = beside ? beside : flag("--user") || !desk.plan() ? { ask: await ask(desk, owner, some ? whole(plain[0]!, about.choice!, speaks(plain[0]!, localeOf(desk.get("locale")))) : plain[0]!, undefined, undefined, about) } : await askThem(desk, owner, plain[0]!, place, about, detectLang()), a = put.ask;
    if (a.to) return console.log("Asked " + waitsFor(a.to) + (a.to.chat ? " in the group " + a.to.title : " in a direct chat") + " instead of the user (" + a.id + "), who set that they decide here." + (a.to.posts.some((p) => p.message) ? "" : (a.to.posts.at(-1)!.hold ? " It goes out within half an hour, together with others for them." : " It goes out as soon as it can, not at night.")) + " The answer wakes " + a.owner + ". Do nothing of it before that: no answer is not a yes. Do not ask or remind them yourself.");
    const instead_ = "why" in put && put.why ? { nobody: "", grave: " It went to the user: high-risk matters stay with them.", blocked: " It went to the user: only they can lift a check of your host.", shown: " It went to the user: they want to see first what goes out there.", held: " It went to the user: that chat is paused, or on-call only tries out replies.", gone: " It went to the user: the people set for this could not be reached there." }[put.why] : "";
    if (a.via === "standing") return console.log("Agreed (" + a.id + "): the user lets this session do read-only work without asking, and sees this record. Only read: no writing, deleting, messages, releases, spending or values of secrets. It lifts no check of your host: if that refuses, stop and tell the user in this session.");
    const joined = a.parts ? " It is one question together with what this session asked just before (" + a.parts.length + " things): one answer holds for all of them." : a.gather !== undefined ? " Anything else like this within 3 minutes goes into the same question." : "";
    if (a.left) return console.log("Not done, and the user is not asked (" + a.id + "): they do not want questions. " + (desk.plan() ? "It is in their next summary, at 9:00 or 21:00." : "It is listed for them in the Shikigami app and by shikigami oncall answer.") + " Look for a way that can be undone and reaches the same: switch off instead of delete, copy first, add the new key before the old one goes. Then oncall act and do it. If there is none, leave it and go on with the rest. Do not do it before they say so; if they do, that wakes " + a.owner + ".");
    return console.log("Asked the user (" + a.id + "). The answer wakes " + a.owner + ". Do nothing of it before that: no answer is not a yes." + (a.pooled ? " It is listed with others in the next message, not at night. Go on with other work." : "") + joined + instead_);
  }
  if (op === "act") {
    const left = [...rest], value = (flag: string) => { const i = left.indexOf(flag); return i < 0 ? undefined : (left.splice(i, 2)[1] ?? ""); };
    const undo = value("--undo"), under = value("--under");
    if (left.length !== 1 || !session) throw Error("act '<what you do now, and why>' --undo '<how to take it back>' [--under <id>]");
    const m = noteStep(desk, session(), left[0]!, undo ?? "", under), kept = keptFor(readState(process.env), session());
    if (kept.length > 0) console.log("In the groups where you have a topic, these must not be stopped, changed or deleted. If this touches one, do not do it and ask there first (shikigami lark topic list):\n" + kept.map((k) => "- " + k.text + " (topic \"" + k.title + "\")").join("\n"));
    if (m.id === FREE) return console.log("Noted; the user reads it. They let every session do what can be undone, production included. Go ahead if your undo brings everything back. If it deletes data, spends money, revokes or replaces a key in use, or cannot be undone in another way: do not, use oncall ask --final. Close access that you open once the work is done. Values of secrets never go into chats, logs or notes. The project's own release rules and the checks of your host still hold.");
    return console.log("Noted under " + m.id + ", until " + new Date(m.until).toLocaleString("sv-SE") + ". Go ahead if this is inside the scope below, can be undone, and does not delete data, spend, give access, read or change secrets, or affect normal users. Otherwise do not: oncall ask --single. It lifts no check of your host.\n" + m.text);
  }
  if (op === "mandate") {
    if (rest[0] === "end" && rest.length === 2) { if (!end(desk, rest[1]!)) throw Error("No such mandate, or it is over"); return console.log("Ended"); }
    if (rest[0] === "done" && rest.length === 1) return console.log(titles((names) => steps(desk, names)));
    if (rest.length > 0) throw Error("mandate [done | end <id>]");
    const me = (() => { try { return session?.(); } catch { return undefined; } })(), mine = new Set(me ? covers(desk, me).map((m) => m.id) : []);
    if (isFree(desk)) return console.log(JSON.stringify([{ id: FREE, yours: true, text: "The user lets every session do what can be undone. Before each step: oncall act. What cannot be undone is left undone: note it with oncall ask --final, " + (desk.plan() ? "it is in their summary" : "it is listed for them in the Shikigami app and by shikigami oncall answer") + "." }]));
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
    const done = await openLink(desk, rest[0] ?? "", undefined, (chat) => helping(desk).show("wechat", chat));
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
    if (!desk.plan() && connected(desk).length === 0) throw Error(connectHelp(detectLang()));
    if (!receiverRunning()) throw Error(t.off);
    let owner: string | undefined;
    try { owner = session?.(); } catch { /* the user's own terminal: they hear the answer in Lark */ }
    return console.log(await byMessage(desk, request, language(line), Date.now(), owner));
  }
  if (!desk.plan() && request.action === "status") return console.log(JSON.stringify({ ...(await desk.details()), others: othersStatus(desk) }));
  if (!desk.plan() && !(request.action === "stop" && request.scope === "all")) {
    await elsewhere(desk, args, detectLang(), session, request);
    if (request.action === "start" && !receiverRunning()) console.error(idleText(detectLang()));
    return;
  }
  const after = await desk.command(line, ownTerminal(session) ? "user" : "session");
  console.log(JSON.stringify(after));
  if ("stillAnswering" in after) process.exitCode = 1;
}
