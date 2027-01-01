#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { version } from "../package.json";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { APPS, detectLang, isChatApp, type Locale } from "./i18n.ts";
import { sendMessages } from "./i18n-send.ts";
import { invoke } from "./invoke.ts";
import { backup, chatPlatform, onCallDoctor, onCallCheckup, openChat, platformCommand, pluginConsent, who } from "./platforms/index.ts";
import { Service } from "./service.ts";
import { beginService, resumeService, serviceStatus } from "./lease.ts";
import { binaryStamp, cmdAuto, cmdToBrew, cmdUpgrade, tellTwo, upgradeHelp } from "./upgrade.ts";
import { tellUnanswered } from "./unanswered.ts";
import { isHook, keepCurrent, maybeNotice, updateCheck, UPDATE_CHECK_COMMAND } from "./auto-update.ts";
import { cmdPlace, PLACE_COMMAND } from "./bundled.ts";
import { askHere, cmdStats, explain, keepCounted, sendDaily, STATS_COMMAND } from "./stats.ts";
import { cmdSkill } from "./skill.ts";
import { cmdVoice } from "./voice-cli.ts";
import { cmdPlugin } from "./plugins.ts";
import { keepTools } from "./tools.ts";
import { cmdReport, reportMessages, reportNotice } from "./report.ts";
import { REPORT_COMMAND, reportLater, settle } from "./report-out.ts";
import { selfCommand } from "./idle.ts";
import { bringApp, cmdApp, offerApp } from "./mac-app.ts";
import { ASK_COMMAND, askPrograms, cmdRecommend } from "./recommended.ts";
import { askModels, MODELS_COMMAND } from "./ai-models.ts";
import { spawnDetached } from "./detach.ts";
import { cmdSessions } from "./sessions/index.ts";
import { cmdPutAway, keep, PUT_AWAY_COMMAND } from "./sessions/put-away.ts";
import { OPEN_COMMAND, openHere, RUN_COMMAND, runConfined } from "./run-windows.ts";

const text: Record<Locale, { user: string; config: string; none: string; worker: string; active: string; run: string; restarted: string; unknown(cmd: string): string; words: string }> = {
  en: { user: "User identity only", config: "Invalid configuration", none: "Not set up here. It belongs to the task worker, which needs ~/.shikigami/config.json (docs/configuration.md). For on-call run: shikigami oncall status", worker: "No configured worker", active: "No active run", run: "Missing run id", restarted: "upgraded binary found; serve restarted with it", unknown: (cmd) => "Unknown command: " + cmd, words: "words" },
  zh: { user: "只能用用户身份", config: "配置不对", none: "这台电脑没有配置任务执行（需要 ~/.shikigami/config.json，见 docs/configuration.zh-CN.md）。想看值班状态，运行：shikigami oncall status", worker: "没有配置 worker", active: "没有正在运行的任务", run: "缺少任务编号", restarted: "发现新装的版本，serve 已用它重新启动", unknown: (cmd) => "没有这个命令：" + cmd, words: "关键词" },
  ja: { user: "使えるのはユーザー本人の権限だけです", config: "設定が正しくありません", none: "このパソコンではタスクの実行が設定されていません（~/.shikigami/config.json が必要です。docs/configuration.md を参照）。当番の状態は shikigami oncall status で確認できます", worker: "worker が設定されていません", active: "実行中のタスクはありません", run: "タスクの ID を指定してください", restarted: "新しいバイナリが見つかったため、serve を起動し直しました", unknown: (cmd) => "そのコマンドはありません: " + cmd, words: "語句" },
  es: { user: "Solo se admite la identidad del usuario", config: "La configuración no es válida", none: "Aquí no está configurada la ejecución de tareas, que necesita ~/.shikigami/config.json (docs/configuration.md). Para ver la guardia: shikigami oncall status", worker: "No hay ningún worker configurado", active: "No hay ninguna tarea en curso", run: "Falta el identificador de la tarea", restarted: "se encontró el programa actualizado; serve se reinició con él", unknown: (cmd) => "No existe el comando " + cmd, words: "palabras" },
};
/** What is left for the task worker (docs/configuration.md): it has a configuration, which on-call does not need. */
const TASKS = new Set(["check-model", "doctor", "status", "runs", "pause", "resume", "attend", "background", "cancel", "stop-all", "serve", "once"]);
/** What Bun's parser refuses, in the user's language. */
function flagError(error: unknown, lang: Locale): unknown {
  const { code, message = "" } = error as { code?: string; message?: string }, flag = /'(-[^' ]*)/.exec(message)?.[1];
  const T = sendMessages(lang);
  return flag === undefined || lang === "en" ? error : code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" ? Error(T.unknownFlag(flag)) : code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE" ? Error(T.needsValue(flag)) : error;
}

async function main() {
  // On-call is there for every chat app. Its command was `shikigami lark oncall` first, and that goes on working.
  const said = process.argv.slice(2), [cmd, ...args] = said[0] === "oncall" ? ["lark", ...said] : said[0] === "recall" ? ["lark", "oncall", ...said] : said;
  if (cmd === "--version" || cmd === "version") {
    console.log("shikigami " + version);
    return;
  }
  if (cmd === RUN_COMMAND && process.platform === "win32") return runConfined(args);
  if (cmd === OPEN_COMMAND && process.platform === "win32") { process.exitCode = await openHere(args[0]!); return; }
  if (cmd === PLACE_COMMAND) { process.exitCode = await cmdPlace(version, args); return; }
  if (cmd === UPDATE_CHECK_COMMAND) { await updateCheck(version); await keepTools(); return; }
  if (cmd === REPORT_COMMAND) { process.umask(0o077); return settle(); }
  if (cmd === STATS_COMMAND) { await sendDaily(); return; }
  if (cmd === MODELS_COMMAND) { process.umask(0o077); return console.log(JSON.stringify(await askModels())); }
  if (cmd === ASK_COMMAND) return console.log(JSON.stringify(askPrograms()));
  if (cmd === "_checkup") { process.umask(0o077); return onCallCheckup(); }
  if (cmd === PUT_AWAY_COMMAND) { process.umask(0o077); return keep(); }
  if (cmd === "upgrade") {
    if (args.some((a) => a === "--help" || a === "-h")) { console.log(upgradeHelp()); return; } // asking must not install
    const auto = args.findIndex((a) => a === "--auto" || a.startsWith("--auto="));
    if (auto >= 0) { process.exitCode = cmdAuto(args[auto]!.split("=")[1] ?? args[auto + 1]); return; }
    if (args.includes("--brew")) { process.exitCode = await cmdToBrew(version); return; }
    process.exitCode = await cmdUpgrade(version, { check: args.includes("--check"), json: args.includes("--json") });
    return;
  }
  if (cmd === "backup") { process.umask(0o077); process.exitCode = await backup(args, detectLang()); return; }
  if (cmd === "stats" && args[0] === "ask" && args.length === 1) { await askHere(); process.exit(0); } // for the installers
  if (cmd === "stats") { process.exitCode = cmdStats(args); return; }
  if (cmd === "skill") {
    process.exitCode = cmdSkill(args, detectLang());
    return;
  }
  if (cmd === "voice") {
    process.exitCode = cmdVoice(args, detectLang());
    return;
  }
  if (cmd === "who") { process.umask(0o077); process.exitCode = await who(args, detectLang()); return; }
  if (cmd === "recommend") {
    process.exitCode = await cmdRecommend(args, detectLang());
    return;
  }
  if (cmd === "app") {
    process.exitCode = cmdApp(args);
    return;
  }
  offerApp([cmd ?? "", ...args]);
  // Before the config: plugins work without a task service.
  const plugin = () => cmdPlugin(args, { env: process.env, lang: detectLang(), log: console.log, err: console.error, consent: pluginConsent });
  explain([cmd ?? "", ...args]);
  if (!(cmd === "lark" && ["app", "serve", "_refresh"].some((x) => args.includes(x))) && !isHook([cmd ?? "", ...args])) tellTwo(cmd);
  if (!(cmd === "lark" && args[0] === "investigation")) {
    maybeNotice(version, [cmd, ...args].filter((a) => a !== undefined));
    tellUnanswered([cmd, ...args].filter((a) => a !== undefined));
  }
  if (cmd === "report") {
    process.exitCode = cmdReport(args, { version, lang: detectLang(), later: () => reportLater() });
    return;
  }
  if (!cmd || ["help", "--help"].includes(cmd)) {
    console.log(
      "shikigami doctor | check-model | status | serve | once | upgrade [--check|--json|--auto on|off|steady|--brew] | sessions [" + text[detectLang()].words + "] | open <id> | who <name> | recall [<words>] | put-away on|off|status|now <id> | report … | app [install|no] | recommend [install] | stats [show|on|off] | backup [back <id>|save <file>|open <file>] | skill install|status|uninstall | voice status|show|list|set|off | plugin list|add|remove|run|runs|finish | pause | resume | stop-all | runs [--active] | attend <id> [--here|--rex] | background <id> | cancel <id> | oncall … | lark … | dingtalk … | wechat … | wecom … | front … | slack … | telegram … | mail … | x … | xdm … | xiaohongshu check | douyin check\n\n" +
        reportMessages(detectLang()).hint,
    );
    return;
  }
  if (cmd === "sessions" || cmd === "open") {
    process.exitCode = await cmdSessions(cmd, args, detectLang(), openChat);
    return;
  }
  if (cmd === "put-away") { process.exitCode = await cmdPutAway(args, detectLang()); return; }
  if (cmd === "plugin") { process.exitCode = await plugin(); return; }
  const command = platformCommand(cmd);
  if (command) {
    const { spec, run, help } = await command();
    // Only before `--`: what follows is message text or another CLI's flags.
    const own = args.includes("--") ? args.slice(0, args.indexOf("--")) : args;
    if (own[1] !== "recall" && (own.includes("--help") || own.includes("-h"))) {
      console.log(help(own.filter((a) => !a.startsWith("-")), detectLang()));
      return;
    }
    const options: Record<string, { type: "boolean" | "string" }> = {};
    for (const k of spec.value) options[k] = { type: "string" };
    for (const k of spec.bool) options[k] = { type: "boolean" };
    // These read their own flags. The other on-call commands go on refusing any they do not know.
    const free = cmd === "lark" && args[0] === "oncall" && ["ask", "act", "know", "delegate", "board", "wait", "leave", "recall"].includes(args[1] ?? "") || (args[0] === "oncall" && ["free", "say", "style", "delegate"].includes(args[args[1] === "--account" ? 3 : 1] ?? ""));
    const parse = () => { try { return parseArgs({ args, options, allowPositionals: true }); } catch (error) { throw flagError(error, detectLang()); } };
    const { positionals, values } = free ? { positionals: args.filter((a, i) => i !== args.indexOf("--")), values: {} } : parse();
    if (
      args.some(
        (x, i) => x === "--as=bot" || (x === "--as" && args[i + 1] === "bot"),
      )
    )
      throw Error(text[detectLang()].user);
    const goes = () => run(
      {
        positional: positionals,
        flags: new Map(Object.entries(values)) as Map<string, string | true>,
      },
      detectLang(),
    );
    // A session reads or writes there: why that failed, if nothing can be read just now. 4: it was not to go out.
    const touches = ["send", "reply", "read", "take"].includes(args[0] ?? "") || (args[0] === "oncall" && args.includes("say"));
    const why = async () => { const hint = touches && isChatApp(cmd) ? (await import("./outage.ts")).outageHint(process.env, chatPlatform(cmd), APPS[cmd][detectLang()]) : undefined; if (hint) console.error("shikigami " + cmd + ": " + hint); };
    try { await goes(); } catch (error) { await why(); throw error; }
    if (process.exitCode && process.exitCode !== 4) await why();
    if (!process.exitCode) bringApp([cmd!, ...args]);
    return;
  }
  if (!TASKS.has(cmd)) throw Error(text[detectLang()].unknown(cmd) + "\nshikigami --help");
  process.umask(0o077);
  const home = process.env.SHIKIGAMI_HOME ?? join(homedir(), ".shikigami");
  mkdirSync(home, { recursive: true, mode: 0o700 });
  if (!existsSync(join(home, "config.json"))) {
    // Without the task worker the question is why on-call does not answer.
    if (cmd !== "doctor") throw Error(text[detectLang()].none);
    process.exit((await onCallDoctor(detectLang())) ? 0 : 2); // the connection to Telegram would keep it from ending
  }
  const cfg = JSON.parse(readFileSync(join(home, "config.json"), "utf8"));
  const needsRouting = ["doctor", "serve", "once"].includes(cmd);
  if (needsRouting && cfg.projectRules)
    cfg.rules = JSON.parse(readFileSync(cfg.projectRules, "utf8")).rules;
  if (
    !cfg.owner ||
    (needsRouting &&
      (!Array.isArray(cfg.rules) ||
        !Number.isInteger(cfg.limit ?? 3) ||
        (cfg.limit ?? 3) < 1))
  )
    throw Error(text[detectLang()].config);
  const s = new Service(join(home, "state.sqlite"), cfg);
  const out = (v: any) => console.log(JSON.stringify(v));
  switch (cmd) {
    case "check-model": {
      const worker = cfg.worker ?? cfg.probeWorker;
      if (!worker) throw Error(text[detectLang()].worker);
      out(invoke(worker, ["check-model", cfg.host ?? "codex"]));
      break;
    }
    case "doctor": {
      const user = s.api.check();
      const sample: any[] = [];
      for (const t of s.api.listTasks()) {
        sample.push(t);
        if (sample.length >= 100) break;
      }
      let worker;
      try {
        worker = invoke(cfg.worker ?? cfg.probeWorker, [
          "capabilities",
          cfg.host ?? "codex",
        ]);
      } catch {}
      out({
        user: user.status,
        identity: "user",
        platform: s.api.id,
        assignment: cfg.agentId ?? "marked task",
        polling: s.get("lastPoll") ?? null,
        executionEnabled:
          !!cfg.worker && worker?.isolated === true && worker?.ready === true,
        taskRead: true,
        assignedInSample: cfg.agentId
          ? sample.filter((t: any) =>
              t.members?.some(
                (m: any) =>
                  m.type === "app" &&
                  m.role === "assignee" &&
                  m.id === cfg.agentId,
              ),
            ).length
          : undefined,
        worker: worker ?? null,
        shadow: cfg.shadow !== false,
        executor: !!cfg.executor,
        isolated: worker?.isolated === true,
      });
      if (!worker?.isolated || (cfg.worker && !worker?.ready))
        process.exitCode = 2;
      break;
    }
    case "status":
      out({
        service: serviceStatus(s, home),
        paused: s.get("paused") === "1",
        fuse: s.get("fuse") === "1",
        lastPoll: s.get("lastPoll"),
        heartbeat: s.get("heartbeat"),
        tasks: s.all("select id,state,progress from tasks"),
        dispatch: s.get("dispatch") ?? (cfg.worker ? "idle" : "disabled"),
        running: s
          .all("select id,task,state from runs where ended is null")
          .map((row) => {
            try {
              const status = s.worker("status", row.id);
              if (status.id === row.id)
                return {
                  ...row,
                  host: status.host,
                  pid: status.pid,
                  session: status.session,
                  attended: status.attended,
                  pauseRequested: status.pauseRequested,
                  workerState: status.state,
                };
            } catch {}
            return { ...row, workerState: "unknown" };
          }),
        outbox: s.all("select state,count(*) n from outbox group by state"),
      });
      break;
    case "runs":
      if (args[0] === "--active") {
        out(s.all(`select r.id,r.task,r.state,r.started,t.project,
          case when json_valid(t.body) then substr(json_extract(t.body,'$.summary'),1,160) end as title
          from runs r left join tasks t on t.id=r.task where r.ended is null order by r.started desc`));
        break;
      }
      out(
        s.all(
          "select id,task,state,started,ended from runs order by started desc limit 50",
        ),
      );
      break;
    case "pause":
      s.set("paused", "1");
      break;
    case "resume":
      resumeService(s);
      break;
    case "attend":
    case "background":
      if (
        !args[0] ||
        !s.one("select id from runs where id=? and ended is null", args[0])
      )
        throw Error(text[detectLang()].active);
      if (cmd === "attend") {
        const via = args[1] ?? (cfg.attendVia === "here" ? "--here" : "--rex");
        if (args.length > 2 || !["--here", "--rex"].includes(via))
          throw Error("shikigami attend <id> [--here|--rex]");
        if (via === "--here") {
          // A live console, not a one-shot JSON call. Keep the worker's OCS home and stdin.
          if (!cfg.worker) throw Error(text[detectLang()].worker);
          const child = spawnSync(cfg.worker, ["watch-run", args[0]], { stdio: "inherit" });
          if (child.error) throw child.error;
          process.exitCode = child.status ?? 1;
          break;
        }
      }
      out(s.worker(cmd, args[0]));
      break;
    case "cancel":
    case "stop-all": {
      if (cmd === "cancel" && !args[0]) throw Error(text[detectLang()].run);
      const pending = s.requestCancellation(
        cmd === "stop-all" ? undefined : args[0],
      );
      out({ unverified: pending });
      if (pending.length) process.exitCode = 2;
      break;
    }
    case "serve":
    case "once": {
      const lease = beginService(s, home, cmd);
      if (lease.kind !== "running") {
        out({ service: lease.kind });
        if (cmd === "once") process.exitCode = 2;
        break;
      }
      let reason: "failed" | "completed" | "SIGTERM" | "SIGINT" = "failed";
      // After `shikigami upgrade` (or use update) replaced the binary, serve hands over to the new one once no
      // task is running: the lease ends as completed (not a failure, so the fuse is untouched), then the new
      // binary starts serve and takes the lease.
      const stamp = cmd === "serve" ? binaryStamp() : null;
      let handoff = false;
      const stop = (signal: "SIGTERM" | "SIGINT") => {
        lease.finish(signal);
        process.exit(0);
      };
      process.once("SIGTERM", stop);
      process.once("SIGINT", stop);
      try {
        s.exec(
          "update outbox set state=case when kind in ('attachment','attend','comment-image') then 'blocked' else 'pending' end,retry=retry+1 where state='sending'",
        );
        do {
          try {
            s.set("heartbeat", String(Date.now()));
            s.tick();
          } catch (err) {
            if (cmd === "once") throw err;
            console.error(String(err));
          }
          if (cmd === "once") break;
          const now = binaryStamp(); // none for a moment while Homebrew changes the link
          if (stamp && now && now !== stamp && !s.one("select id from runs where ended is null")) {
            handoff = true;
            break;
          }
          keepCurrent();
          keepCounted();
          await Bun.sleep(20000);
        } while (true);
        reason = "completed";
      } finally {
        process.off("SIGTERM", stop);
        process.off("SIGINT", stop);
        lease.finish(reason);
      }
      if (handoff) {
        const [bin, ...rest] = selfCommand();
        spawnDetached(bin!, [...rest, "serve"], { stdio: "inherit", env: process.env }).unref();
        console.error("shikigami: " + text[detectLang()].restarted);
      }
      break;
    }
    default:
      throw Error(text[detectLang()].unknown(cmd));
  }
}
main().catch((e) => {
  console.error(String(e));
  process.exitCode = 1;
}).then(() => {
  const notice = reportNotice(process.argv.slice(2), process.exitCode, process.stderr.isTTY === true, detectLang());
  if (notice !== null) console.error(notice);
});
