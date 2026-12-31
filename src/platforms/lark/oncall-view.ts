import { troubleText, type RunTrouble } from "../../run-trouble.ts";
import { control, restsUntil } from "./routing.ts";
import type { Plan, Target } from "./oncall-policy.ts";
import { handedTo, type WakeState } from "../../wake.ts";
import type { Locale } from "../../i18n.ts";
import { ONCALL } from "../../things.ts";

type Entry = Pick<Target, "chat" | "name"> & {
  scope: Target["scope"] | "unknown";
};
type Route = {
  chat: string;
  name: string;
  scope: string;
  party: boolean;
  owner?: string;
  priority?: string;
  /** The user wrote there; the session goes on at this time. */
  rest?: number;
  watch: boolean;
  /** The session that wrote there and waits, or that the chat was handed to. */
  by?: string;
};
export function routes(
  wake: WakeState & {
    party?: { members?: { chat: string; title?: string; owner?: string }[] };
  },
  now = Date.now(),
) {
  const byChat = new Map<string, Route>();
  const c = control(wake);
  for (const m of wake.party?.members ?? []) {
    const h = c?.health[m.chat], rest = restsUntil(c, m.chat, now);
    const current =
      c && c.since && c.until > now && (!c.only || c.only === m.chat);
    byChat.set(m.chat, {
      chat: m.chat,
      name: m.title || "",
      scope: "group",
      party: true,
      owner: m.owner,
      priority:
        rest !== undefined || c?.excluded.includes(m.chat)
          ? "manual"
          : current
            ? h?.owner === m.owner && h && now - h.at < 90000
              ? h.state === "offline"
                ? "fallback"
                : h.state
              : "unknown"
            : undefined,
      ...(rest !== undefined && !c?.excluded.includes(m.chat) ? { rest } : {}),
      watch: false,
    });
  }
  for (const w of wake.watches) {
    // Handed to a session that is not running: on-call may answer.
    if (w.expires <= now || w.owner === ONCALL || handedTo(wake, w.chat, now)?.sole?.gone !== undefined) continue;
    const route = byChat.get(w.chat) ?? {
      chat: w.chat,
      name: "",
      scope: w.p2p === undefined ? "unknown" : w.p2p ? "person" : "group",
      party: false,
      watch: false,
    };
    route.watch = true;
    // The one it was handed to, else whoever wrote there last.
    const sole = handedTo(wake, w.chat, now), last = Math.max(...wake.watches.filter((x) => x.chat === w.chat && x.expires > now).map((x) => x.created));
    if (sole ? w.sole !== undefined : route.by === undefined || w.created === last) route.by = sole?.owner ?? w.owner;
    byChat.set(w.chat, route);
  }
  return [...byChat.values()];
}

export function coverage(
  p: Plan | undefined,
  rooms: { target: Target; status: string }[],
  separate: Route[],
) {
  const selected = new Map(
    Object.values(p?.targets ?? {}).map((t) => [t.chat, t]),
  );
  const mode = p?.allSince ? "all" : selected.size ? "selected" : "standby";
  if (p?.allSince)
    for (const { target } of rooms) selected.set(target.chat, target);
  const people: Entry[] = [],
    groups: Entry[] = [],
    manual: Entry[] = [],
    review: Entry[] = [];
  const blocked = new Set(separate.map((x) => x.chat));
  const states = new Map(rooms.map((r) => [r.target.chat, r.status]));
  for (const { name, chat, scope } of selected.values()) {
    if (blocked.has(chat) || p?.excluded.includes(chat)) continue;
    const state = states.get(chat);
    (state === "review"
      ? review
      : state === "handoff"
        ? manual
        : scope === "person"
          ? people
          : groups
    ).push({ name, chat, scope });
  }
  for (const chat of p?.excluded ?? []) {
    const x = p?.exceptions?.[chat];
    if (x) manual.push({ name: x.name, chat, scope: x.scope });
    else manual.push({ name: chat, chat, scope: "unknown" });
  }
  return { mode, people, groups, manual, review, separate };
}

const en = {
  all: "All Lark chats · names below show chats seen since activation",
  selected: "Selected chats",
  standby: "Standby · automatic coverage off",
  person: "Direct",
  group: "Groups",
  manual: "Back with you",
  review: "Needs review",
  separate: "Separate listeners",
  watch: "Reply watch",
  none: "None",
  test: "Test chats only",
  error: "Check service",
  alert: "Automatic replies have stopped here, please look at the last message",
    cutOff: "On-call cannot reach Lark",
    cutOffHow: "Nothing is read or answered now. The Lark sign-in may have expired: open Shikigami to sign in again.",
  invalid: "No change. Check the exact name or send Shikigami help.",
  page: "Shikigami status",
  help: "Send yourself one command per message:\nShikigami cover Alex\nShikigami cover group Login QA\nShikigami cover all\nShikigami status\nShikigami tomorrow 9am ask Alex if it is done\nShikigami follow-ups\nShikigami take back group Login QA\nShikigami take back",
  recent: "Recent activity",
  delivered: "Replied",
  sending: "Verify delivery",
  drafting: "Not sent",
  silent: "No reply needed",
  pending: "Check conversation",
};
export const copy: Record<Locale, typeof en> = {
  en,
  zh: {
    all: "全局接管 · 以下列出开启后发现的会话",
    selected: "指定会话",
    standby: "待命 · 未开启自动代答",
    person: "私聊",
    group: "群聊",
    manual: "你已接手",
    review: "待确认",
    separate: "独立监听",
    watch: "回复监听",
    none: "无",
    test: "仅限测试会话",
    error: "服务异常",
    alert: "自动回复先停了，请看一下最后一条消息",
    cutOff: "值班连不上飞书了",
    cutOffHow: "现在收不到消息，也不会回。可能是飞书登录过期了，打开式神重新登录。",
    invalid: "没有改动。请检查全名，或发「式神 帮助」。",
    page: "式神 状态",
    help: "发给自己，每次一条\n式神 接管小林\n式神 接管群 登录联调\n式神 接管整个 IM\n式神 状态\n式神 明天上午九点问下小林好了没\n式神 跟进\n式神 我来接手群 登录联调\n式神 我回来了",
    recent: "最近进展",
    delivered: "已回复",
    sending: "请核对送达",
    drafting: "未发送",
    silent: "无需回复",
    pending: "待查看",
  },
  ja: {
    all: "全チャット対応中 · 開始後に検出した会話",
    selected: "指定した会話",
    standby: "待機中 · 自動返信オフ",
    person: "個人",
    group: "グループ",
    manual: "本人が対応",
    review: "要確認",
    separate: "別の通知設定",
    watch: "返信通知",
    none: "なし",
    test: "テストのみ",
    error: "サービスを確認",
    alert: "自動返信を止めました。最後のメッセージを確認してください",
    cutOff: "当番が Lark に接続できません",
    cutOffHow: "今はメッセージの受信も返信もできません。Lark のログインが切れた可能性があります。式神を開いてログインし直してください。",
    invalid: "変更なし。名前を確認するか Shikigami ヘルプ を送ってください。",
    page: "Shikigami 状況",
    help: "自分宛に一つずつ送信\nShikigami 対応 田中\nShikigami 対応 グループ 開発\nShikigami 対応 すべて\nShikigami 状況\nShikigami 明日9時に「田中」に終わったか聞いて\nShikigami フォロー\nShikigami 解除 グループ 開発\nShikigami 解除",
    recent: "最近の履歴",
    delivered: "返信済み",
    sending: "送信を確認",
    drafting: "未送信",
    silent: "返信不要",
    pending: "要確認",
  },
  es: {
    all: "Todos los chats · conversaciones detectadas desde el inicio",
    selected: "Chats seleccionados",
    standby: "En espera · respuestas automáticas desactivadas",
    person: "Directos",
    group: "Grupos",
    manual: "A tu cargo",
    review: "Por revisar",
    separate: "Seguimiento independiente",
    watch: "Aviso de respuesta",
    none: "Ninguno",
    test: "Solo pruebas",
    error: "Revisa el servicio",
    alert: "Las respuestas automáticas se han parado aquí; mira el último mensaje",
    cutOff: "La guardia no llega a Lark",
    cutOffHow: "Ahora no se lee ni se responde nada. Puede que haya caducado la sesión de Lark: abre Shikigami y vuelve a iniciarla.",
    invalid: "Sin cambios. Comprueba el nombre o envía Shikigami ayuda.",
    page: "Shikigami estado",
    help: "Envíate un comando por mensaje\nShikigami cubrir Ana\nShikigami cubrir grupo Ventas\nShikigami cubrir todo\nShikigami estado\nShikigami mañana a las 9 pregunta a Ana si ya está\nShikigami seguimientos\nShikigami retomar grupo Ventas\nShikigami retomar",
    recent: "Actividad reciente",
    delivered: "Respondido",
    sending: "Verifica el envío",
    drafting: "Sin enviar",
    silent: "No requiere respuesta",
    pending: "Revisar",
  },
};
export type { Locale };
/** Why a chat waits for the user. */
export type Reason = "unread" | "sent" | "gap" | "run" | "sender" | "limit" | "long" | "draft" | "front" | "open" | "look" | "request" | "tag" | "notes" | "pace" | "shown" | Exclude<RunTrouble, "failed">;
/** Stopped until the AI allowance is back, until another message may go out this hour, or until the user sends the draft or somebody writes again. Nobody has to press Resume. */
export const goesOn = (r: { status: string; why?: Reason }): boolean => r.status === "review" && (r.why === "quota" || r.why === "limit" || r.why === "shown");
export const reasons: Record<Locale, Record<Reason, string>> = {
  en: {
    ...troubleText.en,
    unread: "Picture or file, look yourself",
    sent: "Not sure the reply arrived",
    gap: "Too many messages at once to read them all",
    run: "No draft came back",
    sender: "Not sure who wrote it",
    limit: "Hourly limit reached, goes on by itself",
    long: "Messages too long",
    draft: "The draft failed the checks, not sent",
    notes: "Held back: the draft had something from your notes that you have not released for this chat",
    pace: "Not sent: more messages now could get the account restricted. The reply is kept here, send it yourself if you like",
    front: "WeChat refused the reply while its window was in front, and then it was too late",
    open: "On-call did not answer, but they may be waiting for you",
    look: "On-call said you are on it. It cannot do that itself: please take a look",
    request: "They may be asking you to decide something. Nothing was answered, please answer yourself",
    tag: "Held back because of the tag on this person: answer yourself",
    shown: "A reply is written. It goes out once you press Send, in the app under Chats",
  },
  zh: {
    ...troubleText.zh,
    unread: "图片或文件，等你看",
    sent: "不确定回复有没有发出去",
    gap: "新消息太多，没读全",
    run: "草稿没写出来",
    sender: "不确定是谁发的",
    limit: "到了每小时条数上限，之后自动接着回",
    long: "消息太长",
    draft: "草稿没通过检查，没有发",
    notes: "草稿里有你笔记里的内容，还没允许对这个聊天讲，没有发",
    pace: "没有发：再多发，账号可能被限制。回复留在这里，要发就由你自己发",
    front: "微信窗口在最前面时发不出去，等久了没再发",
    open: "值班没有回，对方可能还在等你",
    look: "已经替你应了一声，值班自己处理不了，要你去看",
    request: "对方可能在请你拿主意，没有替你答，请你自己回",
    tag: "这个人的标签要你先看，没有自动发，请你来回",
    shown: "回复写好了，在 App 的「对话」里点发送才会发",
  },
  ja: {
    ...troubleText.ja,
    unread: "画像かファイルです。ご確認ください",
    request: "判断を求められている可能性があります。返信していないので、ご自身でお答えください",
    tag: "相手のタグにより自動送信しませんでした。ご自身で返信してください",
    shown: "返信の下書きができました。アプリの「チャット」で送信を押すと送られます",
    sent: "返信が届いたか不明",
    gap: "新着が多く、すべて読めていません",
    run: "下書きを作成できませんでした",
    sender: "送信者を確認できません",
    limit: "1時間の上限に達しました。後で自動で再開します",
    long: "メッセージが長すぎます",
    draft: "下書きが確認を通らず、未送信",
    notes: "このチャットに話してよいと承認されていないメモの内容が下書きにあり、未送信",
    pace: "未送信: これ以上送るとアカウントが制限されるおそれがあります。返信はここに残したので、必要ならご自身で送ってください",
    front: "WeChatが前面にあり送信できず、時間切れになりました",
    open: "自動返信はしていませんが、相手が返事を待っているかもしれません",
    look: "「確認します」と返しました。自動では対応できないので、ご確認ください",
  },
  es: {
    ...troubleText.es,
    unread: "Imagen o archivo, míralo tú",
    sent: "No es seguro que la respuesta llegara",
    gap: "Demasiados mensajes para leerlos todos",
    run: "No se generó el borrador",
    sender: "Remitente sin confirmar",
    limit: "Límite por hora alcanzado; sigue solo después",
    long: "Mensajes demasiado largos",
    draft: "El borrador no pasó la revisión, no se envió",
    notes: "No se envió: el borrador tenía algo de tus notas que no has permitido contar en este chat",
    pace: "No se envió: más mensajes ahora podrían restringir la cuenta. La respuesta queda aquí; envíala tú si quieres",
    front: "WeChat estaba en primer plano y rechazó el envío; ya era tarde para reintentar",
    open: "No se respondió, pero quizá esperan tu respuesta",
    look: "Se contestó que lo estás mirando. No puede hacerlo por sí solo: échale un vistazo",
    request: "Quizá te piden que decidas algo. No se respondió: contesta tú",
    tag: "No se envió por la etiqueta de esta persona: contesta tú",
    shown: "Hay una respuesta escrita. Sale cuando pulses Enviar, en Chats de la app",
  },
};
export const clockAt = (at: number) => new Date(at + 59_999).toTimeString().slice(0, 5);
/** The same as `limit`, with how many and until when. */
export const limitedUntil: Record<Locale, (limit: number, at: string) => string> = {
  en: (n, at) => n + " messages went out within an hour. Goes on by itself from " + at,
  zh: (n, at) => "一小时已发 " + n + " 条，" + at + " 起自动接着回",
  ja: (n, at) => "1時間に" + n + "件送信しました。" + at + " から自動で再開します",
  es: (n, at) => n + " mensajes enviados en una hora. Sigue solo a partir de las " + at,
};
export function language(line: string): Locale {
  const body = line.replace(/^(式神|shikigami)[ ,，:：]*/i, "");
  if (/^(一覧|使い方|状況|対応|解除|ヘルプ)/.test(body)) return "ja";
  if (/^(estado|cubrir|retomar|ayuda|lista|menú)(?:\s|$)/i.test(body))
    return "es";
  if (/^フォロー|(?:[聞訊き]いて|[聞訊き]いといて|(?:確認|質問)して)[^、。]{0,8}[。.!！\s]*$/u.test(body)) return "ja";
  if (/^(?:los )?seguimientos?\b|\bseguimiento\b|(?<!\p{L})preg[uú]nt|(?<!\p{L})consult(?:a|ar)les?/iu.test(body)) return "es";
  if (/^(cover|take |help|status|off)\b/i.test(body)) return "en";
  return /^式神/.test(line) || /^[\p{Script=Han}]/u.test(body) ? "zh" : "en";
}
const clean = (s: string) =>
  s
    .replace(/[\x00-\x1f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, " ")
    .slice(0, 120);
export function render(
  s: {
    coverage: ReturnType<typeof coverage>;
    drill: boolean;
    trial?: unknown;
    error: unknown;
    online: boolean;
  },
  lang: Locale,
  page = 1,
) {
  const c = copy[lang],
    v = s.coverage;
  const head = [
    v.mode === "all" ? c.all : v.mode === "selected" ? c.selected : c.standby,
  ];
  if (s.drill) head.push(c.test);
  if (s.trial) head.push({ zh: "试写中，不会发出去", en: "Trial, nothing is sent", ja: "試し書き中、送信しません", es: "Prueba, no se envía nada" }[lang]);
  if (!s.online || s.error) head.push(c.error);
  const sections: [
    string,
    {
      name: string;
      chat: string;
      scope: string;
      watch?: boolean;
      party?: boolean;
      owner?: string;
      priority?: string;
    }[],
  ][] = [
    [c.person, v.people],
    [c.group, v.groups],
    [c.manual, v.manual],
    [c.review, v.review],
    [c.separate, v.separate],
  ];
  const size = 25,
    count = sections.reduce((n, [, a]) => n + a.length, 0);
  const pages = Math.max(1, Math.ceil(count / size));
  const current = Math.max(1, Math.min(page, pages));
  let start = (current - 1) * size;
  for (const [label, entries] of sections) {
    if (!entries.length && label !== c.person && label !== c.group) continue;
    const rows = entries.slice(Math.max(0, start), Math.max(0, start + size));
    start -= entries.length;
    if (entries.length && !rows.length) continue;
    const names = rows.map((x) => {
      const type =
        x.scope === "group" ? c.group : x.scope === "person" ? c.person : "";
      const tags = [
        type !== label ? type : "",
        x.party ? "Party" : "",
        x.owner ? clean(x.owner) : "",
        x.priority === "manual"
          ? c.manual
          : x.priority === "fallback"
            ? {
                zh: "全局兜底",
                en: "Global fallback",
                ja: "全体で代行",
                es: "Respaldo global",
              }[lang]
            : x.priority === "online"
              ? {
                  zh: "专项在线",
                  en: "Primary online",
                  ja: "担当オンライン",
                  es: "Agente en línea",
                }[lang]
              : x.priority
                ? c.pending
                : "",
        x.watch ? c.watch : "",
      ].filter(Boolean);
      return (
        clean(x.name || x.chat) +
        (tags.length ? " (" + tags.join(" · ") + ")" : "")
      );
    });
    head.push(
      label + " (" + entries.length + ")  " + (names.join(" / ") || c.none),
    );
  }
  if (pages > 1)
    head.push(
      current + "/" + pages + " · " + c.page + " " + ((current % pages) + 1),
    );
  return head.join("\n");
}
