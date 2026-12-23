import type { LarkMessage } from "./chat.ts";

export type Scope = "person" | "group" | "all";
export type Intent =
  | { action: "start" | "stop"; scope: Scope; name: string }
  | { action: "status"; page?: number; menu?: boolean }
  | { action: "help" };

export function intent(input: string): Intent {
  const line = input
    .trim()
    .replace(/^(?:式神|shikigami)[，,:： ]*/i, "")
    .replace(/[。！!]+$/, "")
    .trim();
  if (!line && /^(?:式神|shikigami)/i.test(input.trim()))
    return { action: "status", menu: true };
  if (
    /^(?:菜单|怎么用|怎么查|忘了命令|menu|commands|使い方|menú)[?？]?$/i.test(
      line,
    )
  )
    return { action: "status", menu: true };
  if (
    /^(?:(?:你)?(?:现在|目前)?(?:在)?(?:接管|监听|值守|盯着)(?:了)?(?:哪些|哪几个|谁|什么|了谁).*|(?:你)?(?:现在|目前)?(?:在值班吗|是全局吗)|查看(?:接管)?状态|who (?:are you covering|is covered)|what(?:'s| is) covered|list|一覧|lista)[?？]?$/i.test(
      line,
    )
  )
    return { action: "status" };
  // Questions must never expand coverage.
  if (/[?？]$/.test(line) && line.length > 1)
    return { action: "status", menu: true };
  if (/^(?:help|帮助|ヘルプ|ayuda|[?？])$/i.test(line))
    return { action: "help" };
  const page = line.match(
    /^(?:status|状态|值班状态|接管状态|状況|estado)(?:\s+([1-9]\d{0,5}))?$/i,
  );
  if (page)
    return page[1]
      ? { action: "status", page: Number(page[1]) }
      : { action: "status" };
  if (
    /^(?:我回来了|全部接回|交还全部|我来接手|我来接管|全部交还|停止值班|停止接管|take back|解除|retomar|off)$/i.test(
      line,
    )
  )
    return { action: "stop", scope: "all", name: "" };
  const match = line.match(
    /^(?:请|帮我|替我)?(接管|盯着|值守|停止接管|我来接手|交还|take over |cover |take back |対応 |解除 |cubrir |retomar )\s*(.+)$/i,
  );
  if (!match)
    throw Error("Use: 接管 小林 / 接管群 Team / 接管整个 IM / 我回来了");
  const action = /^(?:停止接管|我来接手|交还|take back|解除|retomar)/i.test(
    match[1]!,
  )
    ? "stop"
    : "start";
  const target = match[2]!.trim();
  if (
    /^(?:(?:整个|全部|所有|全|all\s+)?\s*(?:IM|飞书|Lark|消息|会话)|everything|all)$/i.test(
      target,
    ) ||
    (match[1]!.trim().match(/^(cubrir|retomar)$/i) && /^todo$/i.test(target)) ||
    (/^(対応|解除)/.test(match[1]!) && target === "すべて")
  )
    return { action, scope: "all", name: "" };
  const group = /^(?:群聊|群组|群|グループ\s+|grupo\s+|group\s+|oc_)|群$/i.test(
    target,
  );
  const name = target
    .replace(
      /^(?:群聊|群组|群|联系人|私聊|グループ\s+|grupo\s+|group\s+|person\s+|@)\s*/i,
      "",
    )
    .trim();
  if (!name) throw Error("Name required");
  return { action, scope: group ? "group" : "person", name };
}

export type Target = {
  chat: string;
  scope: "person" | "group";
  name: string;
  peer?: string;
  assignment?: import("./routing.ts").Assignment;
  since: number;
};
export type Plan = {
  owner: string;
  epoch: string;
  allSince: number;
  targets: Record<string, Target>;
  excluded: string[];
  exceptions?: Record<string, Target>;
};
export type Drill = { peer: string; direct: string; group: string };
export function permitted(p: Plan, t: Target, d?: Drill) {
  if (
    d &&
    (t.scope === "person"
      ? t.chat !== d.direct || t.peer !== d.peer
      : t.chat !== d.group)
  )
    return false;
  return (
    !p.excluded.includes(t.chat) &&
    (p.allSince > 0 || p.targets[t.chat]?.scope === t.scope)
  );
}
export function transition(
  p: Plan,
  action: "start" | "stop",
  target: Target | undefined,
  now: number,
  epoch: string,
): Plan {
  if (!target)
    return {
      owner: p.owner,
      epoch,
      allSince: action === "start" ? now : 0,
      targets: {},
      excluded: p.excluded,
      exceptions: p.exceptions,
    };
  const targets = { ...p.targets };
  const exceptions = { ...p.exceptions };
  delete exceptions[target.chat];
  const excluded = p.excluded.filter((c) => c !== target.chat);
  if (action === "start") targets[target.chat] = target;
  else {
    delete targets[target.chat];
    excluded.push(target.chat);
    exceptions[target.chat] = target;
  }
  return { ...p, epoch, targets, excluded, exceptions };
}
/** Text the draft can use. lark-cli gives rich text as Markdown; pictures, files and the like only as a name. */
export const readable = (m: LarkMessage) =>
  !m.deleted &&
  (m.msg_type === "text" || m.msg_type === "post") &&
  !!m.content?.trim();
/** `unread`: nothing but pictures, files and the like is waiting. That says nothing about the next message. */
export function classify(
  fresh: LarkMessage[],
  owner: string,
  t: Target,
  ownIds: string[],
) {
  if (
    fresh.some(
      (m) => m.sender?.id === owner && !ownIds.includes(m.message_id || ""),
    )
  )
    return "handoff";
  const m = fresh[0];
  if (
    !m ||
    m.sender?.id === owner ||
    m.deleted ||
    m.msg_type === "system" ||
    m.msg_type === "sticker" ||
    m.sender?.sender_type !== "user" ||
    (m.sender as any)?.is_agent
  )
    return "skip";
  if (
    !m.message_id ||
    !m.sender?.id ||
    (t.peer && m.sender.id !== t.peer)
  )
    return "review";
  if (
    !fresh.some(
      (x) =>
        readable(x) &&
        x.sender?.sender_type === "user" &&
        x.sender.id !== owner,
    )
  )
    return "unread";
  if (
    readable(m) &&
    /^(?:好的?[了的]?|收到|谢谢|不用了|已解决|搞定了|thanks|resolved|fixed)[。！.! ]*$/i.test(
      m.content!.trim(),
    )
  )
    return "skip";
  return "draft";
}

// OCS can finish Codex with exit 0 while a child is still draining. Its state
// stays "unknown" after the process group exits. Never resume such a session
// or repeat the run. Only a completed draft can be read after the group exits.
export function draftState(
  r: any,
  id: string,
): "wait" | "ready" | "drained" | "review" {
  if (r.id !== id || r.cancel) return "review";
  // Newer OCS shows the answer while Codex is still busy exiting.
  if (r.state === "running" && r.reply) return "ready";
  if (r.state === "queued" || r.state === "running") return "wait";
  if (r.code !== 0 || !r.reply) return "review";
  if (r.residual === true) return "wait";
  if (r.residual !== false) return "review";
  if (r.state === "ended") return "ready";
  if (
    r.host === "codex" &&
    r.state === "unknown" &&
    r.reason === "unknown" &&
    r.session &&
    r.cancel === 0
  )
    return "drained";
  return "review";
}

// Reject obvious language switches. The model handles mixed text and languages
// that share a script. Short codes have no reliable language of their own.
export function appropriateLanguage(question: string, reply: string) {
  const prose = (s: string) => s.replace(/`[^`]*`|https?:\/\/\S+|^>.*$/gm, " ");
  const input = prose(question),
    output = prose(reply);
  if (!/\p{Script=Han}/u.test(output) || /\p{Script=Han}/u.test(input))
    return true;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(input)) return true;
  return (input.match(/\p{L}/gu)?.length ?? 0) < 6;
}
