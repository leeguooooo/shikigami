// Which feature needs which tool, and from which version of it on: the one place for that (#824). Everything else asks here;
// test/tool-needs.test.ts fails where a version is written down anywhere else.
import type { Locale } from "./i18n.ts";
import { compareVersions, parseVersion } from "./upgrade.ts";

type Text = Record<Locale, string>;
/** What Shikigami brings up to date by itself. Codex and lark-use are the user's own, and only said to be too old. */
export const RAISED = ["ocs", "memory-use", "mail-use", "chrome-use", "bitwarden-use", "wechat-use", "stop-slop"] as const;
export type Raised = (typeof RAISED)[number];
export type Tool = Raised | "codex" | "lark-use";
interface Need { tool: Tool; /** The first release that can do it. One that is not out yet is told from what is published. */ from: string; what: Text }

export const NEEDS = {
  "session-inbox": { tool: "ocs", from: "0.9.61", what: { zh: "让会话直接收到式神的消息", en: "letting sessions take messages from Shikigami", ja: "セッションが式神のメッセージを受け取ること", es: "que las sesiones reciban mensajes de Shikigami" } },
  "idle-after-result": { tool: "ocs", from: "0.9.64", what: { zh: "会话刚汇报过结果时省去空闲通知", en: "skipping an idle notice after a session reports its result", ja: "結果報告直後の待機通知の省略", es: "evitar el aviso de inactividad tras comunicar un resultado" } },
  "calm-wakes": { tool: "ocs", from: "0.9.53", what: { zh: "等会话忙完再送不急的消息", en: "holding back what is not urgent until a session is free", ja: "急がないメッセージをセッションの手が空くまで待たせること", es: "retener lo no urgente hasta que una sesión quede libre" } },
  "ghostty": { tool: "ocs", from: "0.9.63", what: { zh: "在 Ghostty 里开 Codex 会话", en: "opening Codex sessions in Ghostty", ja: "Ghostty で Codex のセッションを開くこと", es: "abrir sesiones de Codex en Ghostty" } },
  "notes": { tool: "memory-use", from: "0.14.0", what: { zh: "在这台电脑上记笔记", en: "notes on this computer", ja: "このパソコンでのメモ", es: "las notas en este equipo" } },
  "notes-import": { tool: "memory-use", from: "0.15.0", what: { zh: "导入别处的笔记", en: "importing notes from elsewhere", ja: "ほかのメモの取り込み", es: "importar notas de otros sitios" } },
  "recordings": { tool: "memory-use", from: "0.16.0", what: { zh: "读录音的总结", en: "reading summaries of recordings", ja: "録音の要約を読むこと", es: "leer los resúmenes de grabaciones" } },
  "mail-microsoft": { tool: "mail-use", from: "4.4.0", what: { zh: "在浏览器里连接微软邮箱", en: "connecting Microsoft mail in a browser", ja: "ブラウザでの Microsoft メール接続", es: "conectar el correo de Microsoft desde el navegador" } },
  "mailbox": { tool: "mail-use", from: "4.2.0", what: { zh: "在式神里添加邮箱", en: "adding a mailbox in Shikigami", ja: "式神でのメールアドレスの追加", es: "añadir un correo en Shikigami" } },
  "site-vault": { tool: "bitwarden-use", from: "0.13.0", what: { zh: "用 Bitwarden 登录网站", en: "signing in with Bitwarden", ja: "Bitwarden でのログイン", es: "iniciar sesión con Bitwarden" } },
  "site-signin": { tool: "chrome-use", from: "1.7.13", what: { zh: "替会话登录网站", en: "signing in to websites for a session", ja: "セッションのためのサイトへのログイン", es: "entrar en sitios web para una sesión" } },
  "wechat-signin": { tool: "wechat-use", from: "1.19.52", what: { zh: "登录专用微信时不被「版本过低」挡住", en: "signing in to the second WeChat without “version too low”", ja: "専用の WeChat へ「バージョンが低すぎる」と出ずにログインすること", es: "entrar en el otro WeChat sin «versión demasiado antigua»" } },
  "wechat-mention": { tool: "wechat-use", from: "1.19.49", what: { zh: "在微信群里 @ 人", en: "mentioning people in WeChat groups", ja: "WeChat グループでのメンション", es: "mencionar a alguien en grupos de WeChat" } },
  "wechat-quote": { tool: "wechat-use", from: "1.19.53", what: { zh: "在微信群里引用原消息回复", en: "quoting a message in WeChat groups", ja: "WeChat グループでの引用返信", es: "citar un mensaje en grupos de WeChat" } },
  "wechat-comments": { tool: "wechat-use", from: "1.19.56", what: { zh: "看朋友圈的评论", en: "seeing comments in Moments", ja: "モーメンツのコメントを見ること", es: "ver comentarios en Momentos" } },
  "wecom": { tool: "wechat-use", from: "1.19.56", what: { zh: "读企业微信的消息", en: "reading messages from WeCom", ja: "WeCom のメッセージを読むこと", es: "leer mensajes de WeCom" } },
  "wechat-common-groups": { tool: "wechat-use", from: "1.19.58", what: { zh: "在人脉中查看微信共同群聊", en: "showing shared WeChat groups in People", ja: "人脈に WeChat の共通グループを表示", es: "ver grupos de WeChat en común en Contactos" } },
  "wechat-comment-answer": { tool: "wechat-use", from: "1.19.57", what: { zh: "回朋友圈的评论", en: "answering comments in Moments", ja: "モーメンツのコメントへの返信", es: "responder comentarios en Momentos" } },
  "chinese-check": { tool: "stop-slop", from: "1.12.0", what: { zh: "自动发中文回复", en: "sending replies in Chinese by itself", ja: "中国語の返信の自動送信", es: "enviar respuestas en chino por sí solo" } },
  "chinese-brief": { tool: "stop-slop", from: "1.28.0", what: { zh: "写中文前先看要不要回", en: "the check whether a Chinese message needs an answer", ja: "中国語の返信が必要かの確認", es: "comprobar si un mensaje en chino pide respuesta" } },
  "lark-mentions": { tool: "lark-use", from: "0.2.0", what: { zh: "在飞书外部群里 @ 人", en: "mentioning people in external Lark groups", ja: "Lark の社外グループでのメンション", es: "mencionar a alguien en grupos externos de Lark" } },
  "codex-confined": { tool: "codex", from: "0.179.0", what: { zh: "让 Codex 在受限的环境里写回复", en: "having Codex write replies in a confined place", ja: "制限された環境での Codex による返信の作成", es: "que Codex redacte respuestas en un entorno limitado" } },
} satisfies Record<string, Need>;
export type Feature = keyof typeof NEEDS;
const all = Object.entries(NEEDS) as [Feature, Need][];

/** The first version of its tool that can do this. */
export const least = (f: Feature): string => NEEDS[f].from;
export const toolFor = (f: Feature): Tool => NEEDS[f].tool;
/** A version that cannot be read is not judged. */
export const below = (have: string, from: string): boolean => { const a = parseVersion(have), b = parseVersion(from); return a !== null && b !== null && compareVersions(a, b) < 0; };
/** What of Shikigami this version of a tool cannot do, and the version that can do all of it. Undefined: nothing is missing. */
export function lacks(tool: Tool, have: string): { least: string; stops: Feature[] } | undefined {
  const gone = all.filter(([, n]) => n.tool === tool && below(have, n.from));
  return gone.length === 0 ? undefined : { least: gone.map(([, n]) => n.from).reduce((a, b) => (below(a, b) ? b : a)), stops: gone.map(([f]) => f) };
}

/** Why a tool is still too old. soon: it is next in line. off: the user updates it. */
export type Why = "soon" | "off" | "unreleased" | "failed" | "busy";
export interface Short { tool: Tool; have: string; least: string; stops: Feature[]; why: Why; /** What went wrong, as the tool said it. */ said?: string }

const words: Record<Locale, { old: (tool: string, have: string, what: string, least: string) => string; and: string; off: string; why: Record<Why, string>; because: (s: string) => string }> = {
  zh: { old: (t, h, w, l) => t + " " + h + " 太旧，" + w + "要 " + l, and: "、", off: "。自动更新关着", because: (s) => "（" + s + "）",
    why: { soon: "。马上会自动更新", off: "。自动更新关着，要你在「工具」页点「现在更新」", unreleased: "。这一版还没发布，发布后会自动装上", failed: "。自动更新没成功，过一阵再试", busy: "。正在收发消息，空下来就更新" } },
  en: { old: (t, h, w, l) => t + " " + h + " is too old: " + w + " needs " + l, and: ", ", off: ". Automatic updates are off", because: (s) => " (" + s + ")",
    why: { soon: ". It is about to be updated", off: ". Automatic updates are off: press Update now on the Tools page", unreleased: ". That version is not out yet. It is installed once it is", failed: ". The update did not work and is tried again later", busy: ". Messages are being read or sent: it is updated right after" } },
  ja: { old: (t, h, w, l) => t + " " + h + " は古く、" + w + "には " + l + " が必要です", and: "、", off: "。自動更新はオフです", because: (s) => "（" + s + "）",
    why: { soon: "。まもなく自動で更新します", off: "。自動更新がオフです。「ツール」のページで「今すぐ更新」を押してください", unreleased: "。この版はまだ公開されていません。公開されたら入れます", failed: "。更新できませんでした。後でもう一度試します", busy: "。メッセージの送受信中です。終わりしだい更新します" } },
  es: { old: (t, h, w, l) => t + " " + h + " es demasiado antiguo: " + w + " requiere " + l, and: ", ", off: ". Las actualizaciones automáticas están desactivadas", because: (s) => " (" + s + ")",
    why: { soon: ". Se actualizará enseguida", off: ". Las actualizaciones automáticas están desactivadas: pulsa «Actualizar ahora» en Herramientas", unreleased: ". Esa versión aún no ha salido. Se instalará cuando salga", failed: ". No se pudo actualizar; se intentará más tarde", busy: ". Se están leyendo o enviando mensajes: se actualizará después" } },
};
export const whatOf = (f: Feature, l: Locale): string => NEEDS[f].what[l];
const copyWords: Record<Locale, (tool: string) => string> = {
  zh: (t) => t + " 给 AI 看的使用说明还是旧的：你这份和官方发布的不一样，可能有人改过，所以更新时没动它。换成新的会把旧的留一份备份。",
  en: (t) => "What your AI reads about " + t + " is still the old text: yours differs from the published one, maybe because somebody changed it, so the update left it alone. Replacing it keeps a backup of the old one.",
  ja: (t) => t + " の AI 向け説明は古いままです。公開されたものと内容が違い、誰かが変更した可能性があるため、更新時にそのまま残しました。新しいものに替えると、古いものは控えとして残ります。",
  es: (t) => "Lo que tu IA lee sobre " + t + " sigue siendo el texto antiguo: el tuyo es distinto del publicado, quizá porque alguien lo cambió, y la actualización no lo tocó. Al sustituirlo se guarda una copia del antiguo.",
};
/** The tool is new, what the AI reads about it is not. */
export const copySaid = (tool: string, l: Locale): string => copyWords[l](tool);

/** One line for the user, or for the session that wanted it. `here`: the button is right beside it. */
export function shortSaid(x: Short, l: Locale, only?: Feature, here = false): string {
  const w = words[l];
  return w.old(x.tool, x.have, (only ? [only] : x.stops).map((f) => whatOf(f, l)).join(w.and), only ? least(only) : x.least) + (here && x.why === "off" ? w.off : w.why[x.why]) + (x.said ? w.because(x.said) : "");
}
