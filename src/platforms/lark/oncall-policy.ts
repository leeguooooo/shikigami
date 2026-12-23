import type { LarkMessage } from "./chat.ts";
import { detectLang, type Locale } from "../../i18n.ts";

export type Scope = "person" | "group" | "all";
export type Intent =
  | { action: "start" | "stop"; scope: Scope; name: string }
  | { action: "status"; page?: number; menu?: boolean }
  | ({ action: "follow" } & Follow)
  | { action: "help" };
/** What the user sends themselves about follow-ups. `rest` starts with the person, `group` was named before the verb. */
export type Follow =
  | { op: "add"; when: string; rest: string; group?: string; wechat?: true }
  | { op: "list" }
  | { op: "cancel"; id: string }
  | { op: "move"; id: string; when: string };

const COVER = /^(?:请|帮我|替我)?(?:接管|盯着|值守|停止|我来|我回来|交还|take over|cover |take back|対応|解除|cubrir|retomar)/i;
const ASK = /问(?:问|(?:一?下|一?声))?(?![题卷号])|催(?:催|一?下)?|跟进(?:一?下)?|\b(?:ask|follow up with|check with)\b/i;
const TIMELY = /[\d零一二两三四五六七八九十半]\s*(?:点|时|分|号|日|月|周|天|个?半?小时|:|am\b|pm\b)|[今明后每]|周|星期|工作日|[早晚]|[上中下]午|\b(?:today|tonight|tomorrow|noon|every|daily|weekdays?|in|at|on|next|mon|tue|wed|thu|fri|sat|sun)|\b(?:hoy|ma(?:ñ|n)ana|cada|todos|los|el|esta|entre|en|dentro|a las?|al mediod[ií]a|hasta)(?!\p{L})/iu;
const ASK_ES = /(?<!\p{L})(?:preg[uú]nt(?:a|e|ar)(?:les?)?|consult(?:a|ar)les?)(?!\p{L})/iu;
/** "終わったか聞いて", "進捗を確認してください": the verb comes last. */
const ASK_JA = /[、,\s]*を?(?:(?:聞|訊|き)い(?:と?いて|て)|(?:確認|質問)し(?:と?いて|て))(?:おいて)?(?:ください|下さい|ほしい|欲しい|ね)?[。.!！\s]*$/u;
/** The time in front: parts that end like a time, each set off by に, の, a comma or a space. */
const TIME_JA = /^((?:[^に、,\s]{0,24}?(?:[時半分後朝晩夜日今昼曜]|正午|夕方|午[前後]|まで|あした|あす|あさって|:\d{2})(?:[に、,\s]|の(?=\S*[時分]))+)+)(.+)$/u;
const useOf: Record<Locale, string> = {
  en: "Use: cover Karl / cover group Team / cover all / take back", zh: "可以这样写：接管 小林 / 接管群 Team / 接管整个 IM / 我回来了",
  ja: "書き方: 対応 田中 / 対応 グループ 開発 / 対応 すべて / 解除", es: "Escribe: cubrir Ana / cubrir grupo Ventas / cubrir todo / retomar",
};
const nameless: Record<Locale, string> = { en: "Name required", zh: "缺少名字", ja: "名前を指定してください", es: "Falta el nombre" };
/** The Japanese form of a follow-up, taken apart into the same pieces. */
function followJa(s: string): Follow | null {
  const verb = ASK_JA.exec(s);
  if (!verb) return null;
  let body = s.slice(0, verb.index), when = "", wechat = false, group: string | undefined;
  body = body.replace(/(?:WeChat|微信)で[、,\s]*/i, () => { wechat = true; return ""; });
  const time = TIME_JA.exec(body);
  if (time) { when = time[1]!.replace(/[に、,\s]+$/u, ""); body = time[2]!; }
  body = body.trim();
  const room = /^(?:グループ\s*)?「([^」]+)」\s*(?:の?グループ)?で[、,\s]*|^グループ\s*(\S+?)で[、,\s]*|^([^\sに、,]+?)(?:の)?グループで[、,\s]*/u.exec(body);
  if (room) { group = (room[1] ?? room[2] ?? room[3])!; body = body.slice(room[0].length); }
  else {
    const who = /^「([^」]+)」(?:さん|さま|様|くん|君|氏)?に(?:は|も)?[、,\s]*|^([^に、,]+?)(?:さん|さま|様|くん|君|氏)?に(?:は|も)?[、,\s]*/u.exec(body);
    // Nobody named: what is left is looked up as it is, and not found.
    if (who) body = "「" + (who[1] ?? who[2])!.trim() + "」" + body.slice(who[0].length);
  }
  return { op: "add", when, rest: body, ...(group !== undefined ? { group } : {}), ...(wechat ? { wechat: true } : {}) };
}
/** "明早九点问下小林好了没", "tomorrow 9am ask Karl if it is done", and the words that change one. Null: about something else. */
export function follow(line: string): Follow | null {
  const s = line.trim().replace(/^(?:式神|shikigami)[，,:： ]*/i, "").trim();
  if (/^(?:跟进|跟进列表|有哪些跟进|查看跟进|follow-?ups?|フォロー(?:アップ)?(?:一覧|の一覧)?|(?:los )?seguimientos)[?？。]?$/i.test(s)) return { op: "list" };
  let m = /^(?:取消跟进|跟进取消|cancel follow-?up)\s*(\S.*?)[。.!！]*$/i.exec(s);
  if (m) return { op: "cancel", id: m[1]! };
  if ((m = /^フォロー\s*(\S+?)\s*(?:を|の)?\s*(?:取り?消(?:し(?:て(?:ください)?)?|す)?|キャンセル(?:して(?:ください)?|する)?|やめて)[。]*$/.exec(s) ?? /^(?:cancela|cancelar|quita|quitar) (?:el )?seguimiento (\S.*?)[.!]*$/i.exec(s))) return { op: "cancel", id: m[1]! };
  if ((m = /^フォロー\s*(\S+?)\s*(?:を|は)\s*(.+?)(?:に|へ)\s*(?:変更|移動|延期)(?:して(?:ください)?|する)?[。]*$/.exec(s) ?? /^(?:cambia|cambiar|mueve|mover|pasa|pasar) (?:el )?seguimiento (\S+) (?:a|para) (.+?)$/i.exec(s))) return { op: "move", id: m[1]!, when: m[2]! };
  if ((m = /^(?:cambia|cambiar|mueve|mover|pasa|pasar) (?:el )?seguimiento (\S+) al (.+?)$/i.exec(s))) return { op: "move", id: m[1]!, when: "el " + m[2]! };
  const ja = COVER.test(s) ? null : followJa(s);
  if (ja) return ja;
  if ((m = /^(?:把)?跟进\s*(\S+?)\s*(?:改到|改成|挪到)\s*(.+?)[。]*$/.exec(s) ?? /^move follow-?up (\S+) to (.+?)$/i.exec(s))) return { op: "move", id: m[1]!, when: m[2]! };
  const at = COVER.test(s) ? null : ASK.exec(s) ?? ASK_ES.exec(s);
  if (!at) return null;
  let head = s.slice(0, at.index), group: string | undefined;
  if (head.trim() !== "" && !TIMELY.test(head)) return null;
  const wechat = /(?:在|用|到)?微信(?:上|里)?|\b(?:on|in|por|en) wechat\b/i.exec(head);
  if (wechat) head = head.replace(wechat[0], " ");
  const room = /(?:在|到|去)\s*(?:群\s*)?[「“"]([^」”"]+)[」”"]\s*群?(?:里面?|内|中)?[\s，,]*$|(?:在|到|去)\s*([^在到去，,]+?群)(?:里面?|内|中)?[\s，,]*$|\bin (?:the )?group "?([^"]+?)"?[\s,]*$/i.exec(head);
  if (room) { head = head.slice(0, room.index); group = room[1] ?? room[2] ?? room[3]; }
  const filler = /^[\s，,]*(?:请|帮我|替我|麻烦你?|记得|please|por favor)[\s，,]*|[\s，,]*(?:请|帮我|替我|麻烦你?|记得|你|去|再|的时候|please|remember to|por favor|y)[\s，,]*$/i;
  for (let before = ""; before !== head;) { before = head; head = head.replace(filler, ""); }
  return { op: "add", when: head.trim(), rest: s.slice(at.index + at[0].length).trim().replace(/^(?:a|al|en el|en)\s+(?=\S)/i, (x) => (ASK_ES.test(at[0]) ? "" : x)), ...(group ? { group } : {}), ...(wechat ? { wechat: true } : {}) };
}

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
  const asked = follow(line);
  if (asked) return { action: "follow", ...asked };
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
    throw Error(useOf[detectLang()]);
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
  if (!name) throw Error(nameless[detectLang()]);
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
