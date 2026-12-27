#!/usr/bin/env bun
import { version } from "../package.json";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { detectLang, type Locale } from "./i18n.ts";
import { sendMessages } from "./i18n-send.ts";
import { invoke } from "./invoke.ts";
import { platformCommand } from "./platforms/index.ts";
import { Service } from "./service.ts";
import { beginService, resumeService, serviceStatus } from "./lease.ts";
import { binaryStamp, cmdUpgrade, maybeNotice, runUpdateCheck, UPDATE_CHECK_COMMAND } from "./upgrade.ts";
import { cmdSkill } from "./skill.ts";
import { cmdReport, reportMessages, reportNotice } from "./report.ts";
import { selfCommand } from "./idle.ts";
import { spawnDetached } from "./detach.ts";
import { cmdSessions } from "./sessions/index.ts";

const text: Record<Locale, { user: string; config: string; worker: string; active: string; run: string; restarted: string; unknown(cmd: string): string; words: string }> = {
  en: { user: "User identity only", config: "Invalid configuration", worker: "No configured worker", active: "No active run", run: "Missing run id", restarted: "upgraded binary found; serve restarted with it", unknown: (cmd) => "Unknown command: " + cmd, words: "words" },
  zh: { user: "只能用用户身份", config: "配置不对", worker: "没有配置 worker", active: "没有正在运行的任务", run: "缺少任务编号", restarted: "发现新装的版本，serve 已用它重新启动", unknown: (cmd) => "没有这个命令：" + cmd, words: "关键词" },
  ja: { user: "使えるのはユーザー本人の権限だけです", config: "設定が正しくありません", worker: "worker が設定されていません", active: "実行中のタスクはありません", run: "タスクの ID を指定してください", restarted: "新しいバイナリが見つかったため、serve を起動し直しました", unknown: (cmd) => "そのコマンドはありません: " + cmd, words: "語句" },
  es: { user: "Solo se admite la identidad del usuario", config: "La configuración no es válida", worker: "No hay ningún worker configurado", active: "No hay ninguna tarea en curso", run: "Falta el identificador de la tarea", restarted: "se encontró el programa actualizado; serve se reinició con él", unknown: (cmd) => "No existe el comando " + cmd, words: "palabras" },
};
/** What Bun's parser refuses, in the user's language. */
function flagError(error: unknown, lang: Locale): unknown {
  const { code, message = "" } = error as { code?: string; message?: string }, flag = /'(-[^' ]*)/.exec(message)?.[1];
  const T = sendMessages(lang);
  return flag === undefined || lang === "en" ? error : code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" ? Error(T.unknownFlag(flag)) : code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE" ? Error(T.needsValue(flag)) : error;
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "--version" || cmd === "version") {
    console.log("shikigami " + version);
    return;
  }
  if (cmd === UPDATE_CHECK_COMMAND) return runUpdateCheck();
  if (cmd === "upgrade") {
    process.exitCode = await cmdUpgrade(version, { check: args.includes("--check"), json: args.includes("--json") });
    return;
  }
  if (cmd === "skill") {
    process.exitCode = cmdSkill(args, detectLang());
    return;
  }
  if (!(cmd === "lark" && args[0] === "investigation")) maybeNotice(version, cmd, selfCommand());
  if (cmd === "report") {
    process.exitCode = cmdReport(args, { version, lang: detectLang() });
    return;
  }
  if (!cmd || ["help", "--help"].includes(cmd)) {
    console.log(
      "shikigami doctor | check-model | status | serve | once | upgrade [--check|--json] | sessions [" + text[detectLang()].words + "] | open <id> | report … | skill install|status|uninstall | pause | resume | stop-all | runs | attend <id> | background <id> | cancel <id> | lark … | dingtalk … | wechat … | slack … | telegram … | mail … | x … | xdm … | xiaohongshu check | douyin check\n\n" +
        reportMessages(detectLang()).hint,
    );
    return;
  }
  if (cmd === "sessions" || cmd === "open") {
    process.exitCode = await cmdSessions(cmd, args, detectLang());
    return;
  }
  const command = platformCommand(cmd);
  if (command) {
    const { spec, run, help } = await command();
    // Only before `--`: what follows is message text or another CLI's flags.
    const own = args.includes("--") ? args.slice(0, args.indexOf("--")) : args;
    if (own.includes("--help") || own.includes("-h")) {
      console.log(help(own.filter((a) => !a.startsWith("-")), detectLang()));
      return;
    }
    const options: Record<string, { type: "boolean" | "string" }> = {};
    for (const k of spec.value) options[k] = { type: "string" };
    for (const k of spec.bool) options[k] = { type: "boolean" };
    // These read their own flags. The other on-call commands go on refusing any they do not know.
    const free = cmd === "lark" && args[0] === "oncall" && ["ask", "act", "know", "delegate"].includes(args[1] ?? "");
    const parse = () => { try { return parseArgs({ args, options, allowPositionals: true }); } catch (error) { throw flagError(error, detectLang()); } };
    const { positionals, values } = free ? { positionals: args.filter((a, i) => i !== args.indexOf("--")), values: {} } : parse();
    if (
      args.some(
        (x, i) => x === "--as=bot" || (x === "--as" && args[i + 1] === "bot"),
      )
    )
      throw Error(text[detectLang()].user);
    await run(
      {
        positional: positionals,
        flags: new Map(Object.entries(values)) as Map<string, string | true>,
      },
      detectLang(),
    );
    return;
  }
  process.umask(0o077);
  const home = process.env.SHIKIGAMI_HOME ?? join(homedir(), ".shikigami");
  mkdirSync(home, { recursive: true, mode: 0o700 });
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
          if (stamp && binaryStamp() !== stamp && !s.one("select id from runs where ended is null")) {
            handoff = true;
            break;
          }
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
