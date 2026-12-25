// What the on-call tab shows: the service works through Lark and would otherwise leave an empty terminal.
import { localeOf } from "../../i18n.ts";
import { version } from "../../../package.json";
import type { Desk } from "./oncall.ts";
import type { Trial } from "./oncall-trial.ts";
import { copy, reasons, type Locale } from "./oncall-view.ts";
import { safe } from "./oncall-menu.ts";
import { nameRexTab } from "../../rex.ts";
import { readTabs, tabIcon } from "./tabs.ts";
import { openHandovers, rememberSessions, sessionFor } from "./oncall-session.ts";
import { reopenable } from "./reopen.ts";
import { fresh, LINES, ROWS, pausedChats, perform, shownItems, type Act, type By, type Panel, type Paused } from "./oncall-controls.ts";
import type { Target as Chat } from "./oncall-policy.ts";
import { touchBar } from "./oncall-bar.ts";
import { EVERYBODY } from "./trust.ts";
import { askWords, laterTime, laterWords, marks } from "./oncall-ask.ts";
import { delegateWords } from "./oncall-delegate.ts";
import { freeWords, mandateWords } from "./oncall-mandate.ts";
import { order, type Fact, type Rule } from "./know.ts";
import { clockText, timeText, words as followText, type Followed } from "./followup.ts";
import { AREAS, areaName, clean, key, phrase, projectKey, type Duty, type Part } from "./duty.ts";
import { clicks, exec, hit, jump, type Button, type Outcome, type Target } from "./oncall-jump.ts";

const words = {
  zh: { tags: "标签", tagTitle: "标签（带「?」的是 AI 猜的，点名字改）", tagSomeone: "给人打标签", tagNone: "还没有。点「给人打标签」，或者跟任何一个会话说「某某是老板」", tagHint: "想用别的词，跟任何一个会话说一声，比如「给某某打上供应商标签」", takeOff: "去掉", review: "先给我看", direct: "直接发", know: "谁负责什么", learn: "熟悉一下", askLearn: "读你最近 30 天说过话的飞书聊天（最多 40 个），整理你和同事各自负责什么？内容会交给现在写草稿的模型处理，结果只存在这台 Mac。之后有新消息会接着学。", learnHint: "还没开始。点「熟悉一下」，从飞书聊天里整理你和同事各自负责什么", reading: (n: string) => "正在读聊天 " + n, learned: (n: string) => "上次学习 " + n + "，有新消息会接着学", stopped: "已停止学习，记住的还在", knowList: (n: string) => "看记住的 " + n + " 条", stopLearn: "停止学习", learnAgain: "接着学", forget: "全部忘掉", askForget: "忘掉所有记住的分工，并停止学习？", right: "对", wrong: "不对", still: "还对", over: "不对了", meName: "你", confirm: (n: string) => "等你确认 " + n + " 条", doubt: "可能变了：", remove: "删掉", trusted: "信任的人和群", trustAll: "信任所有同事", distrustAll: "不再信任所有同事", everybody: "飞书里本公司的同事都信任，外部的人除外", except: "除了", askTrustAll: "信任飞书里本公司的所有同事？谁托的事，AI 都可以直接替你答应、直接做，不先问你。外部的人除外。发生产、删数据、花钱、给权限或密钥还是先问你。", asks: "🙋 等你决定", yesDo: "同意", noDo: "不同意", askYes: "同意让它做下面这件事？只对这一次有效。", addTrust: "添加", distrust: "取消信任", trust: "信任", nobody: "还没有。没加进来的人要你答应什么，都会先问你", askTrust: (n: string) => "信任「" + n + "」？对方托的事，AI 可以直接替你答应、直接做，不先问你。发生产、删数据、花钱、给权限或密钥还是先问你。", trial: "试写", live: "正式代答", trying: "✍️ 试写中：只写草稿，不会发出去", askLive: "从现在起真的回复？新消息会用你的账号自动回复。", compare: "试写对比", they: "对方", we: "式神", you: "你", nothing: "不用回", open: "还没回", refused: "没通过检查", tally: (n: { drafts: number; both: number; mine: number; theirs: number }) => "7 天内 " + n.drafts + " 次：都回了 " + n.both + "，只有你回了 " + n.mine + "，只有式神想回 " + n.theirs, askTrial: (n: string) => "对「" + n + "」试写？只写草稿，不会发出去。", waiting: "微信在最前面，切走后就发", askWechat: "开始自动回复微信私聊？只回你说过话的人，公众号和陌生人不回，群要单独接管。", dropDirect: (n: string) => "不再跟进和「" + n + "」的私聊？会话不会关。", wechat: "微信", again: "重开", writing: "正在写回复", off: "关闭", held: "🟡 已暂停", closed: "⚪ 已关闭", drop: (n: string) => "不再跟进「" + n + "」？你仍在群里，会话也不会关。", all: "开全局接管", unall: "关全局接管", pause: "全部暂停", resume: "恢复接管", stop: "暂停", start: "恢复", cover: "接管", person: "接管私聊", group: "接管群", yes: "确认", no: "取消", more: "下一页", close: "收起", paused: "🟡 已全部暂停，恢复后会接着管", everything: "整个飞书", ask: (n: string) => "接管「" + n + "」？确认后，新消息会用你的账号自动回复。", none: "没有可选的聊天", failed: "没有改动，请再点一次。", working: "处理中…", title: "式神值班", ok: "运行正常", since: "启动于", followed: "已有会话接管的群", hint: "点「会话」看 AI 的会话，点「飞书」打开聊天，你在聊天里一开口就由你接手。\n暂停期间的消息不补回。不在电脑前时，在飞书里给自己发「式神」也能操作。标签被关掉会自动重开。", session: "会话", lark: "飞书", gone: "打不开，会话可能已经关了。", blocked: "Rex 不让切换。请在 Rex 设置 > General > Client Info 打开 Remote Control。", legend: "🟢 接管中  🟡 已暂停  🔴 已断开" },
  en: { tags: "Tags", tagTitle: "Tags (those with ? are guesses of the AI; pick a name to change them)", tagSomeone: "Tag somebody", tagNone: "None yet. Press Tag somebody, or tell any session “Karl is my boss”", tagHint: "For another word, tell any session, such as “tag Karl as supplier”", takeOff: "Take off", review: "Show me first", direct: "Send directly", know: "Who does what", learn: "Get to know", askLearn: "Read the Lark chats you wrote in during the last 30 days (at most 40) and work out what you and your colleagues are responsible for? The text goes to the model that writes the drafts. The result stays on this Mac. New messages are learned from later on.", learnHint: "Not started. Get to know works out from your Lark chats what you and your colleagues are responsible for", reading: (n: string) => "Reading chats " + n, learned: (n: string) => "Last look " + n + ". Goes on with new messages", stopped: "Not learning any more. What was noted is kept", knowList: (n: string) => "Show the " + n + " noted", stopLearn: "Stop learning", learnAgain: "Go on learning", forget: "Forget everything", askForget: "Forget everything noted about who does what, and stop learning?", right: "Right", wrong: "Wrong", still: "Still true", over: "Not any more", meName: "You", confirm: (n: string) => n + " to confirm", doubt: "May have changed: ", remove: "Remove", trusted: "People and groups you trust", trustAll: "Trust all colleagues", distrustAll: "Stop trusting all colleagues", everybody: "Everybody of your organisation in Lark, nobody from outside", except: "Except", askTrustAll: "Trust everybody of your organisation in Lark? The AI may agree to what they ask and do it without asking you. People from outside are not included. Production releases, deleting data, money, and access or secrets still need you.", asks: "🙋 Waiting for you", yesDo: "Agree", noDo: "Refuse", askYes: "Let it do this? It holds for this one time.", addTrust: "Add", distrust: "Stop trusting", trust: "Trust", nobody: "Nobody yet. What others want you to agree to is asked first", askTrust: (n: string) => "Trust " + n + "? The AI may agree to what they ask and do it without asking you. Production releases, deleting data, money, and access or secrets still need you.", trial: "Trial", live: "Answer for real", trying: "✍️ Trial: replies are written but not sent", askLive: "Answer for real from now on? New messages will be answered automatically from your account.", compare: "Trial, side by side", they: "They", we: "Shikigami", you: "You", nothing: "no reply needed", open: "not answered yet", refused: "failed the checks", tally: (n: { drafts: number; both: number; mine: number; theirs: number }) => n.drafts + " in 7 days: both answered " + n.both + ", only you " + n.mine + ", only Shikigami " + n.theirs, askTrial: (n: string) => "Try " + n + "? Replies are written but not sent.", waiting: "WeChat is in front; sends once you switch away", askWechat: "Start answering your WeChat direct chats? Only people you have written to. No official accounts or strangers; groups are chosen one by one.", dropDirect: (n: string) => "Stop following your chat with " + n + "? The session stays open.", wechat: "WeChat", again: "Reopen", writing: "Writing a reply", off: "Turn off", held: "🟡 Paused", closed: "⚪ Turned off", drop: (n: string) => "Stop following " + n + "? You stay in the group and the session stays open.", all: "Cover all", unall: "Stop covering all", pause: "Pause everything", resume: "Resume", stop: "Pause", start: "Resume", cover: "Cover", person: "Cover a person", group: "Cover a group", yes: "Confirm", no: "Cancel", more: "Next", close: "Close", paused: "🟡 Everything is paused. Resume continues with", everything: "all of Lark", ask: (n: string) => "Cover " + n + "? New messages will be answered automatically from your account.", none: "No chats to choose from", failed: "Nothing changed. Try again.", working: "Working…", title: "Shikigami on call", ok: "Running", since: "since", followed: "Groups followed by a session", session: "Session", lark: "Lark", gone: "Could not open it. The session may be closed.", blocked: "Rex refused to switch. Turn on Remote Control in Rex Settings > General > Client Info.", hint: "Click Session to see the agent, or Lark to open the chat. Once you write there, the chat is yours.\nMessages that arrive during a pause are not answered later. Away from the Mac, send yourself “Shikigami” in Lark. A closed tab opens again by itself.", legend: "🟢 following  🟡 paused  🔴 cut off" },
  ja: { tags: "タグ", tagTitle: "タグ（? は AI の推測。名前を押すと直せます）", tagSomeone: "タグを付ける", tagNone: "まだありません。「タグを付ける」を押すか、セッションに「○○さんは上司」と伝えてください", tagHint: "ほかの言葉を使うときは、セッションに伝えてください", takeOff: "外す", review: "先に見せて", direct: "直接送信", know: "誰が何を担当", learn: "把握を始める", askLearn: "直近30日に発言した Lark チャット（最大40件）を読み、自分と同僚の担当をまとめますか？内容は下書きを書くモデルに渡されます。結果はこの Mac だけに保存し、以後は新着メッセージから学び続けます。", learnHint: "未開始。「把握を始める」で、Lark のチャットから自分と同僚の担当をまとめます", reading: (n: string) => "チャットを読んでいます " + n, learned: (n: string) => "前回 " + n + "。新着があれば続けて学びます", stopped: "学習は停止中。記録は残っています", knowList: (n: string) => "記録 " + n + " 件を見る", stopLearn: "学習を停止", learnAgain: "学習を再開", forget: "すべて忘れる", askForget: "担当の記録をすべて消し、学習を停止しますか？", right: "正しい", wrong: "違う", still: "今も正しい", over: "もう違う", meName: "自分", confirm: (n: string) => "確認待ち " + n + " 件", doubt: "変わった可能性: ", remove: "削除", trusted: "信頼する人とグループ", trustAll: "同僚全員を信頼", distrustAll: "全員の信頼を解除", everybody: "Lark の自社の同僚全員。社外の人は含みません", except: "除外", askTrustAll: "Lark の自社の同僚全員を信頼しますか？頼まれたことを、AI が確認なしで引き受けて実行できます。社外の人は含みません。本番リリース、データ削除、お金、権限や秘密情報は引き続き確認します。", asks: "🙋 判断待ち", yesDo: "承認", noDo: "却下", askYes: "次のことを実行させますか？今回だけ有効です。", addTrust: "追加", distrust: "信頼を解除", trust: "信頼する", nobody: "まだいません。ほかの人への約束は先に確認します", askTrust: (n: string) => "「" + n + "」を信頼しますか？頼まれたことを、AI が確認なしで引き受けて実行できます。本番リリース、データ削除、お金、権限や秘密情報は引き続き確認します。", trial: "試し書き", live: "本番で返信", trying: "✍️ 試し書き中：下書きだけで送信しません", askLive: "これから実際に返信しますか？新着メッセージに本人のアカウントで自動返信します。", compare: "試し書きの比較", they: "相手", we: "式神", you: "自分", nothing: "返信不要", open: "まだ返信なし", refused: "確認を通らず", tally: (n: { drafts: number; both: number; mine: number; theirs: number }) => "7日間で " + n.drafts + " 件：両方 " + n.both + "、自分だけ " + n.mine + "、式神だけ " + n.theirs, askTrial: (n: string) => "「" + n + "」で試し書きしますか？下書きだけで送信しません。", waiting: "WeChatが前面にあります。切り替えると送信します", askWechat: "WeChatの個人チャットに自動で返信しますか？自分が発言したことのある相手だけです。公式アカウントと知らない人には返信せず、グループは個別に選びます。", dropDirect: (n: string) => "「" + n + "」との個人チャットの担当を終了しますか？セッションは閉じません。", wechat: "WeChat", again: "開き直す", writing: "返信を作成中", off: "終了", held: "🟡 一時停止中", closed: "⚪ 終了済み", drop: (n: string) => "「" + n + "」の担当を終了しますか？グループには残り、セッションも閉じません。", all: "すべて対応", unall: "全体対応を解除", pause: "すべて一時停止", resume: "再開", stop: "一時停止", start: "再開", cover: "対応", person: "個人を追加", group: "グループを追加", yes: "確認", no: "キャンセル", more: "次へ", close: "閉じる", paused: "🟡 すべて一時停止中。再開後に続ける対象", everything: "Lark 全体", ask: (n: string) => "「" + n + "」に対応しますか？新着メッセージに本人のアカウントで自動返信します。", none: "選べるチャットがありません", failed: "変更されていません。もう一度お試しください。", working: "処理中…", title: "式神 当番", ok: "正常に動作中", since: "開始", followed: "セッションが担当するグループ", session: "セッション", lark: "Lark", gone: "開けません。セッションが終了した可能性があります。", blocked: "Rex が切り替えを拒否しました。Rex の設定 > General > Client Info で Remote Control をオンにしてください。", hint: "「セッション」で AI の画面、「Lark」でチャットを開きます。チャットに書き込むと本人の対応に戻ります。\n一時停止中のメッセージには後から返信しません。外出先では Lark で自分宛に「Shikigami」と送ってください。タブを閉じても自動で開き直します。", legend: "🟢 担当中  🟡 一時停止  🔴 切断" },
  es: { tags: "Etiquetas", tagTitle: "Etiquetas (las que llevan ? las supone la IA; pulsa un nombre para cambiarlas)", tagSomeone: "Etiquetar a alguien", tagNone: "Ninguna aún. Pulsa Etiquetar a alguien o dile a una sesión «Karl es mi jefe»", tagHint: "Para otra palabra, díselo a cualquier sesión", takeOff: "Quitar", review: "Enséñamelo antes", direct: "Enviar directo", know: "Quién hace qué", learn: "Conocer", askLearn: "¿Leer los chats de Lark en los que escribiste en los últimos 30 días (40 como máximo) y averiguar de qué se encargan tú y tus colegas? El texto va al modelo que escribe los borradores. El resultado se queda en este Mac. Después sigue aprendiendo de los mensajes nuevos.", learnHint: "Sin empezar. Conocer averigua en tus chats de Lark de qué se encargan tú y tus colegas", reading: (n: string) => "Leyendo chats " + n, learned: (n: string) => "Última lectura " + n + ". Sigue con los mensajes nuevos", stopped: "Ya no aprende. Lo anotado se conserva", knowList: (n: string) => "Ver lo anotado (" + n + ")", stopLearn: "Dejar de aprender", learnAgain: "Seguir aprendiendo", forget: "Olvidar todo", askForget: "¿Olvidar todo lo anotado sobre quién hace qué y dejar de aprender?", right: "Correcto", wrong: "Incorrecto", still: "Sigue igual", over: "Ya no", meName: "Tú", confirm: (n: string) => n + " por confirmar", doubt: "Puede haber cambiado: ", remove: "Quitar", trusted: "Personas y grupos de confianza", trustAll: "Confiar en todos los colegas", distrustAll: "Dejar de confiar en todos", everybody: "Todos los de tu organización en Lark, nadie de fuera", except: "Excepto", askTrustAll: "¿Confiar en todos los de tu organización en Lark? La IA podrá aceptar lo que pidan y hacerlo sin preguntarte. Los de fuera no cuentan. Producción, borrar datos, dinero y accesos o secretos siguen dependiendo de ti.", asks: "🙋 Esperan tu decisión", yesDo: "Aceptar", noDo: "Rechazar", askYes: "¿Dejar que haga esto? Vale solo esta vez.", addTrust: "Añadir", distrust: "Quitar confianza", trust: "Confiar", nobody: "Nadie todavía. Lo que pidan los demás se te consulta antes", askTrust: (n: string) => "¿Confiar en " + n + "? La IA podrá aceptar lo que pida y hacerlo sin preguntarte. Producción, borrar datos, dinero y accesos o secretos siguen dependiendo de ti.", trial: "Prueba", live: "Responder de verdad", trying: "✍️ Prueba: se escriben respuestas, no se envían", askLive: "¿Responder de verdad desde ahora? Los mensajes nuevos se responderán desde tu cuenta.", compare: "Prueba, comparación", they: "Ellos", we: "Shikigami", you: "Tú", nothing: "sin respuesta", open: "aún sin responder", refused: "no pasó la revisión", tally: (n: { drafts: number; both: number; mine: number; theirs: number }) => n.drafts + " en 7 días: ambos " + n.both + ", solo tú " + n.mine + ", solo Shikigami " + n.theirs, askTrial: (n: string) => "¿Probar con " + n + "? Se escriben respuestas, no se envían.", waiting: "WeChat está en primer plano; se enviará cuando cambies de ventana", askWechat: "¿Responder tus chats directos de WeChat? Solo a personas a las que ya escribiste. Ni cuentas oficiales ni desconocidos; los grupos se eligen uno a uno.", dropDirect: (n: string) => "¿Dejar de seguir tu chat con " + n + "? La sesión no se cierra.", wechat: "WeChat", again: "Reabrir", writing: "Escribiendo una respuesta", off: "Desactivar", held: "🟡 En pausa", closed: "⚪ Desactivados", drop: (n: string) => "¿Dejar de seguir " + n + "? Sigues en el grupo y la sesión no se cierra.", all: "Cubrir todo", unall: "Dejar de cubrir todo", pause: "Pausar todo", resume: "Reanudar", stop: "Pausar", start: "Reanudar", cover: "Cubrir", person: "Cubrir a una persona", group: "Cubrir un grupo", yes: "Confirmar", no: "Cancelar", more: "Siguiente", close: "Cerrar", paused: "🟡 Todo en pausa. Al reanudar sigue con", everything: "todo Lark", ask: (n: string) => "¿Cubrir " + n + "? Los mensajes nuevos se responderán desde tu cuenta.", none: "No hay chats para elegir", failed: "Sin cambios. Inténtalo de nuevo.", working: "Un momento…", title: "Shikigami de guardia", ok: "En marcha", since: "desde", followed: "Grupos que sigue una sesión", session: "Sesión", lark: "Lark", gone: "No se pudo abrir. Puede que la sesión esté cerrada.", blocked: "Rex no permitió cambiar. Activa Remote Control en Rex, Settings > General > Client Info.", hint: "Pulsa Sesión para ver el agente o Lark para abrir el chat. Si escribes allí, el chat vuelve a ti.\nLos mensajes recibidos durante una pausa no se responden después. Fuera del Mac, envíate «Shikigami» en Lark. Si se cierra la pestaña, se vuelve a abrir sola.", legend: "🟢 siguiendo  🟡 en pausa  🔴 desconectada" },
} satisfies Record<Locale, Record<string, string | ((n: string) => string) | ((n: NonNullable<Status["trial"]>) => string)>>;

const tagWords: Record<Locale, { tagRule: Record<Rule, string>; presets: string[] }> = {
  zh: { tagRule: { off: "正常发", asks: "向对方要东西，先给我看", all: "每条都先给我看" }, presets: ["老板", "同事", "下属", "客户", "供应商", "朋友"] },
  en: { tagRule: { off: "Send as usual", asks: "Show me requests to them first", all: "Show me everything first" }, presets: ["Boss", "Colleague", "Report", "Client", "Supplier", "Friend"] },
  ja: { tagRule: { off: "通常どおり送る", asks: "依頼は先に見せて", all: "全部先に見せて" }, presets: ["上司", "同僚", "部下", "顧客", "取引先", "友人"] },
  es: { tagRule: { off: "Enviar normal", asks: "Enséñame antes lo que se les pide", all: "Enséñame todo antes" }, presets: ["Jefe", "Colega", "Subordinado", "Cliente", "Proveedor", "Amigo"] },
};

const dutyWords: Record<Locale, { by: Record<By, string>; part: Record<Part | "text", string>; edit: string; empty: string; blank: string; other: string; none: string; alone: string; back: string; hint: string; join: string; joinTitle: (p: string) => string; askJoin: (keep: string, drop: string) => string; maybeSame: (keep: string, drop: string) => string }> = {
  zh: { by: { person: "按人看", project: "按项目看" }, part: { project: "项目", area: "方向", module: "模块", text: "具体" }, edit: "改", empty: "清空", blank: "没写", other: "其他", none: "还没有", alone: "没写项目", back: "返回", hint: "带「?」的是 AI 猜的，改过就算你确认。要用别的词，跟任何一个会话说一声", join: "和别的是同一个", joinTitle: (p) => "「" + p + "」和哪个是同一个项目？以选中的名字为准", askJoin: (a, b) => "「" + b + "」就是「" + a + "」？分工会合到「" + a + "」下面。", maybeSame: (a, b) => "「" + b + "」就是项目「" + a + "」？" },
  en: { by: { person: "By person", project: "By project" }, part: { project: "Project", area: "Area", module: "Module", text: "Details" }, edit: "Change", empty: "Clear", blank: "not set", other: "Other", none: "None yet", alone: "No project", back: "Back", hint: "Those with ? are guesses of the AI. A change counts as your yes. For another word, tell any session", join: "Same as another", joinTitle: (p) => "Which one is the same project as " + p + "? The name you pick stays", askJoin: (a, b) => "Is " + b + " the same project as " + a + "? Its entries move to " + a + ".", maybeSame: (a, b) => "Is " + b + " the project " + a + "?" },
  ja: { by: { person: "人ごと", project: "プロジェクトごと" }, part: { project: "プロジェクト", area: "分野", module: "モジュール", text: "詳細" }, edit: "直す", empty: "消す", blank: "未設定", other: "その他", none: "まだありません", alone: "プロジェクト未設定", back: "戻る", hint: "? は AI の推測です。直すと確認済みになります。ほかの言葉はセッションに伝えてください", join: "ほかと同じ", joinTitle: (p) => "「" + p + "」と同じプロジェクトは？選んだ名前が残ります", askJoin: (a, b) => "「" + b + "」は「" + a + "」と同じですか？担当は「" + a + "」にまとめます。", maybeSame: (a, b) => "「" + b + "」はプロジェクト「" + a + "」のことですか？" },
  es: { by: { person: "Por persona", project: "Por proyecto" }, part: { project: "Proyecto", area: "Área", module: "Módulo", text: "Detalles" }, edit: "Cambiar", empty: "Vaciar", blank: "sin indicar", other: "Otros", none: "Nada todavía", alone: "Sin proyecto", back: "Volver", hint: "Los que llevan ? los supone la IA. Un cambio cuenta como tu sí. Para otra palabra, díselo a cualquier sesión", join: "Es el mismo que otro", joinTitle: (p) => "¿Cuál es el mismo proyecto que " + p + "? Se queda el nombre que elijas", askJoin: (a, b) => "¿Es " + b + " el mismo proyecto que " + a + "? Sus entradas pasan a " + a + ".", maybeSame: (a, b) => "¿Es " + b + " el proyecto " + a + "?" },
};

const restWords: Record<Locale, (t: string) => string> = { zh: (t) => "你刚说过话，" + t + " 自动继续", en: (t) => "you wrote there, goes on at " + t, ja: (t) => "あなたが発言したため " + t + " に再開", es: (t) => "escribiste allí, sigue a las " + t };
const followWords: Record<Locale, { title: string; hint: string; move: string; cancel: string; pick: (n: string) => string; other: string; state: Record<Exclude<Followed["state"], "done">, string>; again: string }> = {
  zh: { title: "⏰ 跟进", hint: "跟会话说「明早九点问下某某好了没」就会记下", move: "改时间", cancel: "取消", pick: (n) => "「" + n + "」改到什么时候？", other: "要别的时间，跟任何一个会话说一声", state: { set: "", drafting: "正在看聊天", ask: "等你决定", ready: "准备发", sending: "正在发", waiting: "已问，等回复" }, again: "下次" },
  en: { title: "⏰ Follow-ups", hint: "Tell a session “ask Karl tomorrow at nine if it is done”", move: "Change time", cancel: "Cancel", pick: (n) => "When should " + n + " be asked?", other: "For another time, tell any session", state: { set: "", drafting: "reading the chat", ask: "waiting for you", ready: "about to go out", sending: "sending", waiting: "asked, no answer yet" }, again: "next" },
  ja: { title: "⏰ フォロー", hint: "セッションに「明日9時に○○さんへ確認して」と伝えると登録", move: "時刻を変更", cancel: "取消", pick: (n) => "「" + n + "」にいつ聞きますか？", other: "ほかの時刻はセッションに伝えてください", state: { set: "", drafting: "チャットを確認中", ask: "判断待ち", ready: "送信準備中", sending: "送信中", waiting: "送信済み、返事待ち" }, again: "次回" },
  es: { title: "⏰ Seguimientos", hint: "Dile a una sesión «mañana a las 9 pregunta a Karl si está listo»", move: "Cambiar hora", cancel: "Cancelar", pick: (n) => "¿Cuándo preguntar a " + n + "?", other: "Para otra hora, díselo a cualquier sesión", state: { set: "", drafting: "leyendo el chat", ask: "te espera", ready: "a punto de salir", sending: "enviando", waiting: "preguntado, sin respuesta aún" }, again: "próxima" },
};

type Status = ReturnType<Desk["status"]>;
const shown = ["delivered", "sending", "waiting", "drafting", "silent", "unread", "review", "handoff"] as const;

export interface Links {
  /** The state mark and Rex pane of the session that follows a group. */
  icon: (owner: string) => string | undefined;
  pane: (owner: string) => string | undefined;
  /** Closed, and can be opened again as it was. */
  again?: (owner: string) => boolean;
  names: Map<string, string>;
  /** Who a chat is with, needed to cover it again. */
  target?: (chat: string) => Chat | undefined;
  paused?: Paused | null;
  /** Whether a chat, or the person it is with, is trusted. */
  trust?: (chat: string) => { id: string; on: boolean };
  /** Chats paused one by one. */
  held?: string[];
  panel?: Panel;
  /** The latest drafts of a trial. */
  trials?: Trial[];
}

/** `more`: the other chat apps, each with its own coverage below that of Lark. */
export function screen(s: Status, lang: Locale, links: Links, more: { s: Status; links: Links }[] = []): { text: string; buttons: Button[] } {
  const w = words[lang], c = copy[lang];
  const lines = [
    w.title + "  v" + version, // the running one, which an upgrade may not have replaced yet
    (s.error ? "🔴 " + c.error + ": " + safe(String(s.error)) : "🟢 " + w.ok) + (typeof s.started === "number" ? " · " + w.since + " " + time(s.started, lang) : ""),
  ];
  const buttons: Button[] = [];
  for (const [i, part] of [{ s, links }, ...more].entries()) {
    const app = i === 0 ? undefined : "wechat";
    if (more.length > 0) lines.push("", "━━ " + (app ? w.wechat : w.lark) + " ━━");
    if (app && part.s.error) lines.push("🔴 " + c.error + ": " + safe(String(part.s.error)));
    const at = lines.length, made = section(part.s, lang, part.links, app);
    lines.push(...made.lines);
    buttons.push(...made.buttons.map((b) => ({ ...b, line: b.line + at })));
  }
  lines.push("", ...w.hint.split("\n"));
  return { text: lines.join("\n"), buttons };
}

/** A request in full: nobody should agree to a sentence that was cut off. */
const whole = (text: string) => text.split("\n").flatMap((l) => l.match(/.{1,100}/gu) ?? [""]).map((l) => "    " + safe(l));
const time = (at: number, lang: Locale) => new Date(at).toLocaleString(lang, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

/** What one chat app covers. WeChat has no "cover all" and no link that opens a chat. */
function section(s: Status, lang: Locale, links: Links, app?: "wechat"): { lines: string[]; buttons: Button[] } {
  const w = words[lang], c = copy[lang], { names } = links;
  const lines: string[] = [], buttons: Button[] = [];
  type To = [string, Target | undefined][];
  const put = (start: string, to: To = []) => {
    let text = start;
    for (const [label, target] of to) {
      if (target === undefined) continue;
      const gap = text === "" ? "" : "  ";
      const from = Bun.stringWidth(text + gap) + 1;
      text += gap + "[" + label + "]";
      buttons.push({ line: lines.length, from, to: Bun.stringWidth(text), target: app ? { ...target, app } : target });
    }
    lines.push(text);
  };
  const list = (title: string, rows: { text: string; to?: To }[]) => {
    if (rows.length === 0) return;
    lines.push("", title);
    for (const row of rows) put("  " + row.text, row.to);
  };
  const act = (a: Act): Target => ({ kind: "act", act: a });
  // A label ends at its bracket. The parts are short, but a sentence is shown whole: the user is asked about all of it.
  const d = dutyWords[lang], label = (x: string) => safe(x).replace(/\[/g, "(").replace(/\]/g, ")"), duty = (f: Duty) => clean(phrase(f, lang));
  const word = (f: Fact): To => (f.state === "guess" ? [[w.right, act({ do: "fact", id: f.id, ok: true })], [w.wrong, act({ do: "fact", id: f.id, ok: false })]]
    : f.doubt ? [[w.still, act({ do: "fact", id: f.id, ok: true })], [w.over, act({ do: "fact", id: f.id, ok: false })]] : [[w.remove, act({ do: "fact", id: f.id, ok: false })]]);
  /** Buttons over as many lines as they need. */
  const wrap = (start: string, to: To) => { for (let i = 0; i < Math.max(1, to.length); i += 5) put(i === 0 ? start : "    ", to.slice(i, i + 5)); };
  type Row = { group: string; title: string; join?: To; text: string; to: To };
  const person = (f: Fact) => safe(f.who === "me" ? w.meName : f.name);
  /** What each person does, with their tags beside the name. */
  const byPerson = (items: Fact[]): Row[] => items.filter((f) => f.kind !== "tag").map((f) => ({
    group: f.who, title: [person(f), ...items.filter((x) => x.kind === "tag" && x.who === f.who).map((x) => "🏷 " + safe(x.text) + (x.state === "yes" ? "" : "?"))].join("  "),
    text: (f.doubt ? w.doubt : "") + duty(f) + (f.state === "guess" ? " ?" : ""), to: [...word(f), [d.edit, f.kind === "role" ? act({ do: "edit", id: f.id }) : undefined]],
  }));
  /** One line per area of a project. Each person in it is a button that opens the entry. */
  const byProject = (items: Fact[]): Row[] => {
    const roles = items.filter((f) => f.kind === "role"), all = [...new Map(roles.map((f) => [projectKey(f.project), f.project])).entries()].sort((a, b) => Number(!a[0]) - Number(!b[0]) || (a[1] ?? "").localeCompare(b[1] ?? ""));
    return all.flatMap(([k, name]) => {
      const here = roles.filter((f) => projectKey(f.project) === k).sort((a, b) => order(a) - order(b) || (a.area ?? "").localeCompare(b.area ?? ""));
      const areas = [...new Set(here.map((f) => key(f.area)))];
      const join: To = [[d.join, name && all.filter((x) => x[0]).length > 1 ? act({ do: "merge", project: name }) : undefined]];
      return areas.map((a) => {
        const of = here.filter((f) => key(f.area) === a);
        return { group: "p:" + k, title: name ? safe(name) : d.alone, join, text: (of[0]!.area ? safe(areaName(of[0]!.area, lang)) : d.other) + ":",
          to: of.map((f): To[number] => [label(person(f) + (f.module ? " · " + f.module : f.text ? " · " + (f.text.length > 16 ? f.text.slice(0, 16) + "…" : f.text) : "")) + (f.state === "guess" || f.doubt ? "?" : ""), act({ do: "edit", id: f.id })]) };
      });
    });
  };
  const covered = (on: boolean, off = true) => (x: { chat: string; name: string }) => {
    const name = safe(names.get(x.chat) ?? x.name), target = links.target?.(x.chat);
    const toggle = target === undefined ? undefined : act({ do: on ? "hold" : "start", target });
    const close = target === undefined || !off ? undefined : act({ do: "off", target });
    const wish = s.notes[x.chat];
    return { text: (on ? "🟢 " : "") + name + (wish ? " · 📝 " + safe(wish).slice(0, 24) : ""), to: [[w.session, { kind: "session", chat: x.chat, name }], [w.lark, app ? undefined : { kind: "chat", chat: x.chat }], [on ? w.stop : off ? w.start : w.cover, toggle], [w.off, close], trust(x.chat, name)] as To };
  };
  const trust = (chat: string, name: string): To[number] => {
    const t = links.trust?.(chat);
    return t === undefined ? ["", undefined] : t.on ? [w.distrust, act({ do: "distrust", id: t.id, name })] : [w.trust, act({ do: "ask", name, then: { do: "trust", id: t.id, name } })];
  };
  if (s.asks.length > 0) lines.push("", w.asks);
  for (const a of s.asks) {
    const block = links.pane(a.owner);
    lines.push("  " + time(a.at, lang) + "  " + safe(a.owner), ...whole(a.text), ...marks(a, lang).map((x) => "    " + x), ...(a.later ? ["    " + laterWords[lang].at(laterTime(a.later, lang))] : []));
    put("  ", [[w.yesDo, act({ do: "ask", name: a.text, then: { do: "answer", id: a.id, yes: true } })], [askWords[lang].button, a.offer ? act({ do: "ask", name: a.text, then: { do: "answer", id: a.id, yes: true, always: true } }) : undefined], [w.noDo, act({ do: "answer", id: a.id, yes: false })], ...(a.later || a.follow || a.left || a.to ? [] : (["hour", "morning"] as const).map((to): To[number] => [laterWords[lang][to], act({ do: "later", id: a.id, to })])), [w.session, block === undefined ? undefined : { kind: "pane", block }]]);
  }
  if (s.reads.length > 0) lines.push("", askWords[lang].list);
  for (const r of s.reads) {
    put("  " + safe(r.owner) + "  " + askWords[lang].until(time(r.until, lang), r.count), [[askWords[lang].recall, act({ do: "recall", owner: r.owner })]]);
    for (const x of r.last) lines.push("    " + time(x.at, lang) + "  " + safe(x.text).slice(0, 60) + (x.text.length > 60 ? "…" : ""));
  }
  if (s.mandates.length > 0) lines.push("", mandateWords[lang].list);
  for (const m of s.mandates) {
    put("  " + m.who.map(safe).join(", ") + "  " + mandateWords[lang].until(time(m.until, lang), m.count), [[mandateWords[lang].recall, act({ do: "end", id: m.id })]]);
    lines.push("    " + safe(m.text).replace(/\s+/g, " ").slice(0, 80));
    for (const x of m.last) lines.push("    " + time(x.at, lang) + "  " + safe(x.text).slice(0, 60) + (x.text.length > 60 ? "…" : ""));
  }
  if (s.asks.length > 0 || s.reads.length > 0 || s.mandates.length > 0) lines.push("");
  const v = s.coverage;
  // One line per reply: only the last thing that happened to it.
  const runs = new Set<string>();
  const events = (s.events as { at: number; chat: string; state: string; run: string }[]).filter((e) => {
    if (!(shown as readonly string[]).includes(e.state) || (e.run !== "" && runs.has(e.run))) return false;
    runs.add(e.run);
    return true;
  });
  lines.push(
    (v.mode === "standby" ? (links.paused ? "🟡 " : "⚪ ") : "🟢 ") + c[v.mode as "all" | "selected" | "standby"],
  );
  if (s.trial) lines.push(w.trying);
  const all: Act = { do: "all" }, live: Act = { do: "live" }, party = v.separate.filter((x) => x.party), { paused, panel } = links;
  put("", [
    [w.resume, paused ? act({ do: "resume" }) : undefined],
    v.mode === "all" ? [w.unall, act({ do: "unall" })] : [w.all, act({ do: "ask", name: "", then: all })],
    [w.pause, !paused && (v.mode !== "standby" || s.followups.list.some((x) => x.state !== "done") || party.some((x) => x.priority !== "manual")) ? act({ do: "pause" }) : undefined],
    s.trial ? [w.live, act({ do: "ask", name: "", then: live })] : [w.trial, act({ do: "trial" })],
    [w.person, act({ do: "pick", scope: "person" })],
    [w.group, act({ do: "pick", scope: "group" })],
  ]);
  if (panel?.kind === "ask") {
    const name = panel.name === "" ? w.everything : safe(panel.name);
    lines.push("", ...(panel.then.do === "delegate" || panel.then.do === "grave" ? whole(panel.name) : [panel.then.do === "live" ? w.askLive : panel.then.do === "free" ? freeWords[lang].confirm : panel.then.do === "know" ? (panel.then.what === "forget" ? w.askForget : w.askLearn) : panel.then.do === "same" ? d.askJoin(safe(panel.then.keep), safe(panel.then.drop)) : panel.then.do === "answer" ? (panel.then.always ? askWords[lang].confirm : w.askYes) : panel.then.do === "trust" ? (panel.then.id === EVERYBODY ? w.askTrustAll : w.askTrust(name)) : s.trial && panel.then.do !== "leave" ? w.askTrial(app && panel.name === "" ? w.wechat : name) : app && panel.then.do === "all" ? w.askWechat : (panel.then.do !== "leave" ? w.ask : panel.then.direct ? w.dropDirect : w.drop)(name)]));
    if (panel.then.do === "answer") lines.push(...whole(panel.name));
    put("  ", [[w.yes, act(panel.then)], [w.no, act({ do: "close" })]]);
  } else if (panel?.kind === "times") {
    lines.push("", followWords[lang].pick(safe(panel.name)));
    put("  ", panel.options.map((o) => [/^\d{4}-/.test(o) ? clockText(new Date(o.replace(" ", "T")).getTime(), lang) : o, act({ do: "follow", what: "move", id: panel.id, when: o })]));
    lines.push("  " + followWords[lang].other);
    put("  ", [[w.close, act({ do: "close" })]]);
  } else if (panel?.kind === "know") {
    const by: By = panel.by === "person" ? "project" : "person", rows = panel.by === "person" ? byPerson(panel.items) : byProject(panel.items);
    const from = panel.from < rows.length ? panel.from : 0;
    lines.push("");
    put(w.know + " · " + d.by[panel.by], [[d.by[by], act({ do: "know", what: "list", by })]]);
    if (rows.length === 0) lines.push("  " + d.none);
    let group = "";
    for (const row of rows.slice(from, from + LINES)) {
      if (row.group !== group) put("  " + row.title, row.join);
      group = row.group;
      wrap("    " + row.text, row.to);
    }
    if (rows.length > 0) lines.push("  " + d.hint);
    put("  ", [[w.more, rows.length > from + LINES ? act({ do: "more" }) : undefined], [w.forget, act({ do: "ask", name: "", then: { do: "know", what: "forget" } })], [w.close, act({ do: "close" })]]);
  } else if (panel?.kind === "duty") {
    const f = panel.fact, set = (part: Part | "text", value: string) => act({ do: "part", id: f.id, part, value });
    // Without the last thing it says, it would be empty: remove it instead.
    const only = [f.project, f.area, f.module, f.text].filter(Boolean).length === 1;
    const field = (part: Part | "text", options: string[]) => {
      const now = part === "area" && f.area ? areaName(f.area, lang) : f[part], same = part === "project" ? projectKey : key;
      wrap("  " + d.part[part] + ": " + (now ? clean(now) : d.blank) + " ", [...(now && !only ? [[d.empty, set(part, "")] as To[number]] : []),
        ...options.filter((o) => same(o) !== same(f[part])).map((o): To[number] => ["+ " + label(part === "area" ? areaName(o, lang) : o), set(part, o)])]);
    };
    lines.push("", w.know + ": " + safe(f.who === "me" ? w.meName : f.name) + (f.state === "guess" ? " ?" : ""));
    field("project", panel.projects);
    field("area", [...AREAS, ...panel.areas]);
    field("module", panel.modules);
    if (f.text) field("text", []);
    lines.push("  " + d.hint);
    put("  ", [...word(f), [d.back, act({ do: "know", what: "list" })], [w.close, act({ do: "close" })]]);
  } else if (panel?.kind === "merge") {
    lines.push("", d.joinTitle(safe(panel.project)));
    wrap("  ", panel.others.map((p) => { const then: Act = { do: "same", keep: p, drop: panel.project, yes: true }; return [label(p), act({ do: "ask", name: p, then })]; }));
    put("  ", [[d.back, act({ do: "know", what: "list" })], [w.close, act({ do: "close" })]]);
  } else if (panel?.kind === "tags" && s.know) {
    const { people, rules } = s.know.tags, shownPeople = people.slice(panel.from, panel.from + ROWS);
    lines.push("", w.tagTitle);
    if (people.length === 0) lines.push("  " + w.tagNone);
    for (const p of shownPeople) put("  " + p.tags.map((t) => "🏷 " + safe(t.text) + (t.sure ? "" : "?")).join(" "), [[safe(p.name), act({ do: "person", who: p.who, name: p.name })]]);
    if (rules.length > 0) lines.push("");
    for (const r of rules.slice(0, 12)) put("  🏷 " + safe(r.tag) + " (" + r.n + "): " + tagWords[lang].tagRule[r.rule], (["off", "asks", "all"] as const).filter((x) => x !== r.rule).map((x) => [tagWords[lang].tagRule[x], act({ do: "rule", tag: r.tag, rule: x })]));
    put("  ", [[w.tagSomeone, act({ do: "pick", scope: "person", tag: true })], [w.more, people.length > panel.from + ROWS ? act({ do: "more" }) : undefined], [w.close, act({ do: "close" })]]);
  } else if (panel?.kind === "person" && s.know) {
    const { people, rules } = s.know.tags, has = people.find((p) => p.who === panel.who)?.tags ?? [];
    lines.push("", w.tags + ": " + safe(panel.name));
    for (const t of has) put("  🏷 " + safe(t.text) + (t.sure ? "" : "?"), [[w.right, t.sure ? undefined : act({ do: "fact", id: t.id, ok: true })], [t.sure ? w.takeOff : w.wrong, act({ do: "fact", id: t.id, ok: false })]]);
    const taken = new Set(has.map((t) => t.text.toLowerCase())), offer = new Map([...rules.map((r) => r.tag), ...tagWords[lang].presets].map((t) => [t.toLowerCase(), t]));
    const free = [...offer].filter(([k]) => !taken.has(k)).map(([, t]) => t).slice(0, 12);
    for (let i = 0; i < free.length; i += 6) put("  ", free.slice(i, i + 6).map((t) => ["+ " + safe(t), act({ do: "tag", who: panel.who, name: panel.name, tag: t })]));
    lines.push("  " + w.tagHint);
    put("  ", [[w.tags, act({ do: "tags" })], [w.close, act({ do: "close" })]]);
  } else if (panel?.kind === "pick") {
    lines.push("", panel.trust ? w.trusted : panel.tag ? w.tagSomeone : panel.scope === "person" ? c.person : c.group);
    if (panel.items.length === 0) lines.push("  " + w.none);
    for (const t of shownItems(panel)) put("  " + safe(t.name), [panel.trust
      ? [w.trust, act({ do: "ask", name: t.name, then: { do: "trust", id: t.peer!, name: t.name } })]
      : panel.tag ? [w.tags, act({ do: "person", who: t.peer!, name: t.name })]
      : [w.cover, act({ do: "ask", name: t.name, then: { do: "start", target: t } })]]);
    put("  ", [[w.more, panel.items.length > shownItems(panel).length || panel.token !== undefined ? act({ do: "more" }) : undefined], [w.close, act({ do: "close" })]]);
  }
  if (s.trial && s.trial.drafts > 0) {
    const cut = (x: string) => { const t = safe(x.replace(/\s+/g, " ")); return t.length > 60 ? t.slice(0, 60) + "…" : t; };
    lines.push("", w.compare + "   " + w.tally(s.trial));
    for (const t of (links.trials ?? []).slice(0, 5)) {
      lines.push("  " + time(t.at, lang) + "  " + safe(t.name));
      lines.push("    " + w.they + ": " + cut(t.asked));
      lines.push("    " + w.we + ": " + (t.draft === null ? "(" + w.nothing + (t.why ? ": " + safe(t.why) : "") + ")" : cut(t.draft) + (t.refused ? " (" + w.refused + ")" : "")));
      lines.push("    " + w.you + ": " + (t.own === null ? "(" + w.open + ")" : cut(t.own)));
    }
  }
  if (paused) list(w.paused, [...(paused.all ? [w.everything] : []), ...Object.values(paused.targets).map((t) => t.name), ...paused.groups.map((g) => names.get(g.chat) ?? g.name)].map((n) => ({ text: safe(n) })));
  const f = followWords[lang], follow = s.followups;
  list(f.title + (follow.halted && follow.list.length > 0 ? "   🟡 " + followText[lang].halted : ""), follow.list.map((x) => {
    const over = x.state === "done", block = links.pane(x.owner ?? ""), note = over ? followText[lang].result[x.result ?? "settled"] : x.state === "waiting" && x.then !== null ? f.state.waiting + " · " + f.again + " " + clockText(x.then, lang) : f.state[x.state as Exclude<Followed["state"], "done">];
    return { text: (over ? "✓ " : "") + timeText(x, lang) + "  " + safe(x.name) + ": " + safe(x.wish).slice(0, 40) + (note ? " · " + note : "") + (over && x.why ? " · " + safe(x.why) : ""),
      to: over ? [] : [[f.move, act({ do: "follow", what: "times", id: x.id })], [f.cancel, act({ do: "follow", what: "cancel", id: x.id })], [w.session, block === undefined ? undefined : { kind: "pane", block }], [w.lark, app ? undefined : { kind: "chat", chat: x.chat }]] as To };
  }));
  if (!app && follow.list.length === 0) lines.push(f.title + "  " + f.hint);
  const followed = (x: (typeof party)[number]) => {
    const block = links.pane(x.owner ?? ""), off = x.priority === "manual", name = safe(x.name || x.chat);
    return { text: (off ? "🟡" : links.icon(x.owner ?? "") ?? "·") + " " + name + (x.rest ? " · " + restWords[lang](new Date(x.rest + 59_999).toTimeString().slice(0, 5)) : ""), to: [links.again?.(x.owner ?? "") ? [w.again, { kind: "reopen", owner: x.owner!, name }] : [w.session, block === undefined ? undefined : { kind: "pane", block }], [w.lark, { kind: "chat", chat: x.chat }], [off ? w.start : w.stop, act({ do: off ? "unmute" : "mute", chat: x.chat, name })], [w.off, act({ do: "ask", name, then: { do: "leave", chat: x.chat, name, owner: x.owner ?? "", direct: x.scope === "person" } })], trust(x.chat, name), s.review.includes(x.chat) ? [w.direct, act({ do: "review", chat: x.chat, on: false })] : [w.review, act({ do: "review", chat: x.chat, on: true })]] as To };
  };
  list(c.person, [...v.people.map(covered(true)), ...party.filter((x) => x.scope === "person").map(followed)]);
  list(c.group, v.groups.map(covered(true)));
  list(w.followed + "   " + w.legend, party.filter((x) => x.scope !== "person").map(followed));
  lines.push("");
  if (!app) {
    const h = freeWords[lang];
    put(h.title, [s.free ? [h.off, act({ do: "free", on: false })] : [h.on, act({ do: "ask", name: "", then: { do: "free", on: true } })]]);
    lines.push("  " + (s.free ? h.state(s.free.count) : h.hint));
    for (const x of s.free?.last ?? []) lines.push("    " + time(x.at, lang) + "  " + safe(x.text).slice(0, 60) + (x.text.length > 60 ? "…" : ""));
    lines.push("");
  }
  if (!app) {
    const g = delegateWords[lang];
    lines.push(g.title);
    if (s.delegates.length === 0 && s.wishes.length === 0) lines.push("  " + g.none);
    for (const x of s.delegates) wrap("  " + safe(g.set(x.scope, x.people)) + (x.grave ? " · " + g.graveOn : ""), [
      x.grave ? [g.plain, act({ do: "grave", key: x.key, at: x.at, on: false })] : [g.grave, act({ do: "ask", name: g.confirmGrave(x.scope, x.people), then: { do: "grave", key: x.key, at: x.at, on: true } })],
      ...(x.people.length > 1 ? x.people.map((p): To[number] => [label(g.drop(p.name)), act({ do: "undelegate", key: x.key, id: p.id })]) : []), [g.end, act({ do: "undelegate", key: x.key })]]);
    for (const x of s.wishes) put("  🙋 " + safe(g.wish(x.scope, x.people, x.by)), [[g.agree, act({ do: "ask", name: g.confirm(x.scope, x.people), then: { do: "delegate", key: x.key, at: x.at } })], [g.dismiss, act({ do: "nodelegate", key: x.key })]]);
    lines.push("");
  }
  put(w.trusted, [app ? ["", undefined] : s.trustAll ? [w.distrustAll, act({ do: "distrust", id: EVERYBODY, name: "" })] : [w.trustAll, act({ do: "ask", name: "", then: { do: "trust", id: EVERYBODY, name: "" } })], [w.addTrust, act({ do: "pick", scope: "person", trust: true })]]);
  if (s.trustAll) lines.push("  " + w.everybody);
  else if (s.trusted.length === 0) lines.push("  " + w.nobody);
  if (s.trustAll) for (const x of s.except) put("  " + w.except + " " + safe(x.name), [[w.trust, act({ do: "ask", name: x.name, then: { do: "trust", id: x.id, name: x.name } })]]);
  for (const x of s.trusted) put("  " + safe(x.name), [[w.distrust, act({ do: "distrust", id: x.id, name: x.name })]]);
  if (s.know) {
    const k = s.know, begin = act({ do: "ask", name: "", then: { do: "know", what: "start" } });
    lines.push("");
    put(w.know, [k.on ? ["", undefined] : [k.at || k.sure ? w.learnAgain : w.learn, begin], [w.knowList(String(k.noted)), k.noted ? act({ do: "know", what: "list" }) : undefined], [w.stopLearn, k.on ? act({ do: "know", what: "stop" }) : undefined], [w.tags, act({ do: "tags" })]]);
    lines.push("  " + (k.on ? (k.left > 0 || k.at === 0 ? w.reading(k.total ? k.total - k.left + 1 + "/" + k.total : "") : w.learned(time(k.at, lang))) : k.at || k.sure ? w.stopped : w.learnHint));
    if (k.open > 0) lines.push("  " + w.confirm(String(k.open)));
    for (const f of k.ask) put("    " + (f.doubt ? w.doubt : "") + safe(f.me ? w.meName : f.name) + ": " + duty(f) + (f.chat ? " · " + safe(f.chat).slice(0, 20) : "") + " " + time(f.last, lang).slice(0, 5),
      [[f.doubt ? w.still : w.right, act({ do: "fact", id: f.id, ok: true })], [f.doubt ? w.over : w.wrong, act({ do: "fact", id: f.id, ok: false })], [d.edit, f.role ? act({ do: "edit", id: f.id }) : undefined]]);
    for (const m of k.merge) put("    " + d.maybeSame(safe(m.keep), safe(m.drop)) + (m.chat ? " · " + safe(m.chat).slice(0, 20) : ""), [[w.right, act({ do: "same", keep: m.keep, drop: m.drop, yes: true })], [w.wrong, act({ do: "same", keep: m.keep, drop: m.drop, yes: false })]]);
  }
  // Three different reasons for "not covered now": paused, turned off, or the user spoke there.
  const spoke = new Set(s.held.filter((h) => h.state === "handoff").map((h) => h.chat));
  const rest = v.manual.filter((x) => !party.some((y) => y.chat === x.chat));
  const pausedNow = rest.filter((x) => links.held?.includes(x.chat));
  list(w.held, pausedNow.map(covered(false)));
  list(c.manual, rest.filter((x) => spoke.has(x.chat) && !pausedNow.includes(x)).map(covered(false)));
  list(w.closed, rest.filter((x) => !spoke.has(x.chat) && !pausedNow.includes(x)).map(covered(false, false)));
  list(c.review, s.held.filter((h) => h.state === "review").map((h) => {
    const row = covered(false)(h);
    return h.why ? { ...row, text: row.text + " · " + reasons[lang][h.why] } : row;
  }));
  const last = new Map<string, string>(); // the newest event of each chat: the reason belongs to that one
  for (const e of events) if (!last.has(e.chat)) last.set(e.chat, e.run);
  const quiet = (e: (typeof events)[number]) => (e.state === "silent" && last.get(e.chat) === e.run && s.quiet[e.chat] ? " · " + safe(s.quiet[e.chat]!) : "");
  list(c.recent, events.slice(0, 8).map((e) => ({ text: time(e.at, lang) + "  " + (e.state === "handoff" ? c.manual : e.state === "drafting" && s.writing.includes(e.run) ? w.writing : e.state === "waiting" ? w.waiting : e.state === "unread" ? reasons[lang].unread : c[e.state as "delivered"]) + "  " + safe(names.get(e.chat) ?? "") + quiet(e) })));
  return { lines, buttons };
}

/** Redraw when something changed; only in a terminal, so a log file stays quiet. */
export function showScreen(desk: Desk, env: NodeJS.ProcessEnv = process.env): void {
  desk.set("block", env.REX_BLOCK || null); // where a status bar link leads
  if (!process.stdout.isTTY) return;
  let before = "", looked = 0, notice = "", lang: Locale = "en";
  const panels = new Map<Desk, Panel | undefined>();
  const deskOf = (target: Target) => desk.others.find((d) => d.app === target.app) ?? desk;
  let now: ReturnType<typeof screen> = { text: "", buttons: [] };
  const names = new Map<string, string>();
  const paint = () => {
    const next = now.text + (notice === "" ? "" : "\n\n" + notice);
    if (next === before) return;
    before = next;
    const lines = next.split("\n");
    // Underline the buttons, from the last one back so the earlier positions stay right.
    for (const b of [...now.buttons].reverse()) {
      const line = lines[b.line]!;
      let at = 0, width = 0;
      for (const ch of line) { if (width >= b.from - 1) break; width += Bun.stringWidth(ch); at += ch.length; }
      const end = line.indexOf("]", at) + 1;
      lines[b.line] = line.slice(0, at) + "\x1b[4;36m" + line.slice(at, end) + "\x1b[0m" + line.slice(end);
    }
    process.stdout.write("\x1b[2J\x1b[H\x1b[?25l" + lines.join("\r\n") + "\r\n");
  };
  const draw = async () => {
    try {
      lang = localeOf(desk.get("locale"));
      if (before === "") nameRexTab(words[lang].title, env);
      const s = desk.status();
      // Names cost a request to Lark: look once a minute.
      if (Date.now() - looked > 60_000) {
        looked = Date.now();
        const seen = (await desk.details(desk.status())).coverage.separate;
        for (const x of seen) if (x.name) names.set(x.chat, x.name);
        for (const chat of [...seen.map((x) => x.chat), ...Object.keys(desk.plan().targets)]) await desk.place(chat);
      }
      for (const d of [desk, ...desk.others]) for (const r of d.rooms()) names.set(r.target.chat, r.target.name);
      for (const x of s.coverage.separate) x.name ||= names.get(x.chat) ?? "";
      const tabs = readTabs(env);
      const linksOf = (d: Desk): Links => { panels.set(d, fresh(panels.get(d))); return { icon: (owner) => tabIcon(tabs[owner]), pane: (owner) => tabs[owner]?.block, again: (owner) => reopenable(tabs[owner]), names,
        target: (chat) => { const p = d.plan(); return p.exceptions?.[chat] ?? p.targets[chat] ?? d.rooms().find((r) => r.target.chat === chat)?.target; },
        trust: (chat) => d.trustOf(chat), paused: d.get<Paused | null>("paused"), held: pausedChats(d), panel: panels.get(d), trials: d.trial() ? d.trials.list(5) : undefined }; };
      // One without a plan has not reached its app yet.
      now = screen(s, lang, linksOf(desk), desk.others.filter((d) => d.plan()).map((d) => ({ s: d.status(), links: linksOf(d) })));
      paint();
    } catch { /* the service matters, not its screen */ }
  };
  const say = (text: string) => { notice = text; paint(); };
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdout.write("\x1b[?1000h\x1b[?1006h");
    process.on("exit", () => process.stdout.write("\x1b[?1000l\x1b[?1006l\x1b[?25h"));
    let busy = false, done = 0;
    process.stdin.on("data", (chunk: Buffer) => {
      const input = chunk.toString("utf8");
      if (input.includes("\x03")) process.kill(process.pid, "SIGINT"); // raw mode swallows Ctrl-C
      const at = clicks(input).at(-1);
      const target = at && hit(before, now.buttons, at, process.stdout.columns || 80, process.stdout.rows || 24);
      // The screen has just moved: the second half of a double click must not hit another button.
      if (target === undefined || busy || Date.now() - done < 500) return;
      busy = true;
      if (target.kind === "act") {
        say(words[lang].working);
        const on = deskOf(target);
        void perform(on, target.act, panels.get(on)).then((next) => { panels.set(on, next); notice = ""; }, () => { panels.delete(on); notice = words[lang].failed; })
          .then(() => { touchBar(); return draw(); }).finally(() => { busy = false; done = Date.now(); });
        return;
      }
      if (target.kind === "reopen") say(words[lang].working);
      void jump(target, (chat, name) => sessionFor(deskOf(target), chat, name, exec), exec, (owner, name) => desk.reopen.open(owner, name)).catch((): Outcome => "gone").then((r) => { busy = false; say(r === "ok" ? "" : words[lang][r]); });
    });
  }
  process.stdout.on("resize", () => { before = " "; paint(); });
  rememberSessions(desk);
  void (async () => { while (!desk.stopping) { await draw(); for (const d of [desk, ...desk.others]) await openHandovers(d, exec).catch(() => {}); await Bun.sleep(5_000); } })();
}
