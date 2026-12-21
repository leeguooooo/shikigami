#!/usr/bin/env bun
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { detectLang } from "./i18n.ts";
import { invoke } from "./lark-user.ts";
import { Service } from "./service.ts";
import { acquireLock } from "./store.ts";

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (!cmd || ["help", "--help"].includes(cmd)) {
    console.log(
      "shikigami doctor | check-model | status | serve | once | pause | resume | stop-all | runs | attend <id> | background <id> | cancel <id> | lark …",
    );
    return;
  }
  if (cmd === "lark") {
    const { cmdLark, LARK_SPEC } = await import("./lark-cli.ts");
    const options: Record<string, { type: "boolean" | "string" }> = {};
    for (const k of LARK_SPEC.value) options[k] = { type: "string" };
    for (const k of LARK_SPEC.bool) options[k] = { type: "boolean" };
    const { positionals, values } = parseArgs({
      args,
      options,
      allowPositionals: true,
    });
    if (
      args.some(
        (x, i) => x === "--as=bot" || (x === "--as" && args[i + 1] === "bot"),
      )
    )
      throw Error("User identity only");
    await cmdLark(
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
  if (cfg.projectRules)
    cfg.rules = JSON.parse(readFileSync(cfg.projectRules, "utf8")).rules;
  if (
    !cfg.owner ||
    !Array.isArray(cfg.rules) ||
    !Number.isInteger(cfg.limit ?? 3) ||
    (cfg.limit ?? 3) < 1
  )
    throw Error("Invalid configuration");
  const s = new Service(join(home, "state.sqlite"), cfg);
  const out = (v: any) => console.log(JSON.stringify(v));
  switch (cmd) {
    case "check-model": {
      const worker = cfg.worker ?? cfg.probeWorker;
      if (!worker) throw Error("No configured worker");
      out(invoke(worker, ["check-model", cfg.host ?? "codex"]));
      break;
    }
    case "doctor": {
      const user = s.api.check();
      const listed = s.api.call("task", "tasks", "list", "--page-size", "100");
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
        assignment: cfg.agentId ?? "marked task",
        polling: s.get("lastPoll") ?? null,
        executionEnabled:
          !!cfg.worker && worker?.isolated === true && worker?.ready === true,
        taskRead: Array.isArray(listed.items),
        assignedInSample: cfg.agentId
          ? listed.items?.filter((t: any) =>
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
      s.set("paused", "0");
      s.set("fuse", "0");
      break;
    case "attend":
    case "background":
      if (
        !args[0] ||
        !s.one("select id from runs where id=? and ended is null", args[0])
      )
        throw Error("No active run");
      out(s.worker(cmd, args[0]));
      break;
    case "cancel":
    case "stop-all": {
      if (cmd === "stop-all") s.set("paused", "1");
      const runs = s
        .all("select * from runs where ended is null")
        .filter((r) => cmd === "stop-all" || r.id === args[0]);
      if (cmd === "cancel" && !runs.length) throw Error("No active run");
      for (const r of runs) s.atomic(() => s.stop(r.task));
      s.reconcile();
      const pending = runs
        .filter((r) =>
          s.one("select 1 from runs where ended is null and id=?", r.id),
        )
        .map((r) => r.id);
      out({ unverified: pending });
      if (pending.length) process.exitCode = 2;
      break;
    }
    case "serve":
    case "once": {
      const release = acquireLock(join(home, "service.lock"), {
        OCS_LOCK_TIMEOUT_MS: "200",
      });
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
          await Bun.sleep(20000);
        } while (true);
      } finally {
        release();
      }
      break;
    }
    default:
      throw Error("Unknown command");
  }
}
main().catch((e) => {
  console.error(String(e));
  process.exitCode = 1;
});
