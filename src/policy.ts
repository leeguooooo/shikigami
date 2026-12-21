import { marked, unmark } from "./task-commands.ts";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const day = 86400000;
export type Rule = { match: string; project: string; also?: string[] };
export type Config = {
  owner: string;
  agentId?: string;
  browser?: import("./platforms/types.ts").BrowserSettings;
  rules: Rule[];
  grants?: Record<string, Record<string, string[]>>;
  groups?: {
    id: string;
    external: boolean;
    since: string;
    answerProjects?: string[];
  }[];
  limit?: number;
  /** Which platform this home talks to (src/platforms); "lark" when absent. Pinned per SHIKIGAMI_HOME. */
  platform?: string;
  /** Absolute path of lark-cli (platform "lark"). */
  lark: string;
  /** Absolute path of dws, the DingTalk Workspace CLI (platform "dingtalk"). */
  dws?: string;
  worker?: string;
  host?: string;
  executor?: string;
  evidence?: string;
  shadow?: boolean;
  testTasks?: string[];
};
export function route(text: string, rules: Rule[]) {
  const p = rules.find((r) => new RegExp(r.match, "i").test(text))?.project;
  return p?.startsWith("~/") ? join(homedir(), p.slice(2)) : p;
}
export function allowed(c: Config, actor: string, project: string, op: string) {
  return (
    !!actor &&
    !!project &&
    isAbsolute(project) &&
    (actor === c.owner || c.grants?.[actor]?.[project]?.includes(op) === true)
  );
}
export function eligible(t: any, c: Config) {
  const selfTest =
    c.shadow !== false && c.testTasks?.includes(t.guid) && marked(t.summary);
  const byAgent = !!c.agentId && !selfTest;
  return (
    (byAgent || marked(t.summary)) &&
    !!t.guid &&
    !t.parent_task_guid &&
    !t.repeat_rule &&
    !t.reminders?.length &&
    t.status === "todo" &&
    !Number(t.completed_at) &&
    t.members?.some(
      (m: any) =>
        m.role === "assignee" &&
        (byAgent
          ? m.type === "app" && m.id === c.agentId
          : m.type === "user" && m.id === c.owner),
    )
  );
}
export function snapshot(t: any) {
  return hash(
    JSON.stringify([
      t.guid,
      t.summary,
      t.description,
      t.creator?.id,
      t.members?.map((m: any) => [m.id, m.role]).sort(),
      t.attachments,
      t.source,
    ]),
  );
}
/** `isChat` is the platform's chat id check; without it an external send is never valid. */
export function actionValid(a: any, isChat?: (id: string) => boolean) {
  if (!a || typeof a !== "object") return false;
  const safe = (x: any) =>
    typeof x === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(x);
  if (a.action === "external")
    return (
      typeof a.chat === "string" &&
      isChat?.(a.chat) === true &&
      typeof a.text === "string" &&
      a.text.length > 0 &&
      a.text.length < 4000
    );
  return (
    ["deploy", "agent-config", "bingo", "game-center"].includes(a.action) &&
    a.environment === "production" &&
    safe(a.revision) &&
    safe(a.target)
  );
}
export function verdict(
  raw: string,
  verify: (type: string, data: any) => boolean,
  isChat?: (id: string) => boolean,
) {
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    return "blocked";
  }
  const { status, summary, evidence: e, kind } = result ?? {};
  if (
    typeof summary !== "string" ||
    !summary.trim() ||
    /[?？]\s*$/.test(summary)
  )
    return "blocked";
  if (status === "approval" && actionValid(result.request, isChat))
    return "awaiting_approval";
  if (!e || typeof e !== "object") return "blocked";
  if (
    status === "waiting_ci" &&
    /^[a-f0-9]{40}$/.test(e.commit) &&
    typeof result.next_action === "string"
  )
    return "waiting_ci";
  if (status !== "done") return "blocked";
  if (kind === "query")
    return [e.cause, e.conclusion, e.source].every(
      (x) => typeof x === "string" && x.trim(),
    )
      ? "done"
      : "blocked";
  if (!["code", "pr", "deploy-test", "device"].includes(kind)) return "blocked";
  return verify(kind, e) ? "done" : "blocked";
}

// A question can skip task creation only when both sender and audience are allowed.
export function answerScope(
  cfg: Config,
  chat: string,
  actor: string,
  project: string,
) {
  const group = cfg.groups?.find((g) => g.id === chat);
  return (
    !!group &&
    !group.external &&
    group.answerProjects?.includes(project) === true &&
    allowed(cfg, actor, project, "query")
  );
}
export function questionProject(cfg: Config, m: any) {
  if (
    m.sender?.sender_type !== "user" ||
    typeof m.content !== "string" ||
    m.msg_type !== "text"
  )
    return;
  const text = unmark(m.content);
  if (!/^query\s+/i.test(text) && !/[?？]\s*$/.test(text)) return;
  if (
    /(?:部署|修改|发布|修复|提交|deploy|publish|fix|merge|create|delete)/i.test(
      text,
    )
  )
    return;
  const projects = [
    ...new Set(cfg.rules.map((r) => route(text, [r])).filter(Boolean)),
  ];
  const project = projects[0];
  if (
    project &&
    projects.length === 1 &&
    answerScope(cfg, m.chat_id, m.sender.id, project)
  )
    return project;
}
