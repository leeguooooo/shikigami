// What an open session has to know after an update, one short line a version. Only what changes for an agent: the rest is
// in docs/releases. A version without a line says nothing here. "next" is a line whose version is not known yet: it gets
// its number at the release, and is told to nobody before.
import type { Locale } from "./i18n.ts";

/** about: the commands it concerns, as "who", "wechat send" or "lark oncall ask". A session hears of it when it uses one of them
 * or did before. Without it every session hears of it, so leave it out only for what concerns them all. */
export type News = Record<Locale, string> & { about?: RegExp };
export const news: Record<string, News> = {
  "0.95.0": {
    about: /^who\b|\bfollowup\b/,
    en: "`shikigami who <name>` now also says how somebody wants to be reached, such as no voice messages: go by it. A follow-up says when it is night for them",
    zh: "`shikigami who <名字>` 现在还会写对方希望怎么联系，比如别发语音，照着做。记跟进时，如果对方那边是夜里会写出来，把它告诉用户",
    ja: "`shikigami who <名前>` に連絡のしかたの希望（音声は避ける等）も出ます。それに従ってください。フォローアップが相手の夜に当たるとその旨が出ます",
    es: "`shikigami who <nombre>` dice también cómo quiere que le escriban, por ejemplo sin audios: síguelo. Un seguimiento avisa si allí es de noche",
  },
  "0.94.0": {
    about: /^who\b|\b(?:party|wish|rules|limit)\b/,
    en: "The user typed a wish for somebody's number or mail: `shikigami who <name> --contact`. Limits you set now carry your name, and the user can undo them",
    zh: "用户亲手打字问某人的电话或邮箱，用 `shikigami who <名字> --contact`。你给聊天定的要求和限制，会写明是你定的，用户能撤掉，撤掉的不要再设回去",
    ja: "本人が打って連絡先を尋ねたら `shikigami who <名前> --contact`。あなたが決めた要望や制限はその旨が表示され、ユーザーが取り消せます。再設定しないこと",
    es: "Si el usuario escribe que quiere un teléfono o correo: `shikigami who <nombre> --contact`. Lo que fijes en un chat lleva tu nombre y él puede deshacerlo",
  },
  "0.93.0": {
    about: /^who\b|\b(?:send|reply|watch|take|handoff)\b/,
    en: "Before you write to somebody for the user, run `shikigami who <name>`: who it is and how they talk. In a direct chat every message now wakes you at once",
    zh: "用户让你给某个人发消息时，先运行 `shikigami who <名字>`，看对方是谁、用户平时怎么跟对方说话。你接管的私聊，对方每发一条都会马上叫醒你",
    ja: "だれかに書くよう頼まれたら、先に `shikigami who <名前>` で相手とふだんの口調を確認してください。個人チャットは 1 件ごとにすぐ起こされます",
    es: "Si el usuario te pide escribir a alguien, ejecuta antes `shikigami who <nombre>`: quién es y cómo le habla. En un chat directo, cada mensaje te despierta ya",
  },
  "0.92.0": {
    about: /^upgrade\b|^lark (?:party|topic|open)\b/,
    en: "Something works badly or is missing: run `shikigami upgrade --check`, it lists what is new. In a Lark group, `topic open` gives one topic to one session",
    zh: "用户说哪里不好用、缺什么，先运行 `shikigami upgrade --check` 看新版多了什么。飞书群里几件事同时推进，用 `shikigami lark topic open` 把一个话题交给一个会话",
    ja: "不具合や足りない機能の話が出たら `shikigami upgrade --check` で新しい内容を確認。Lark グループでは `topic open` で 1 トピックを 1 セッションに任せられます",
    es: "Si algo va mal o falta, ejecuta `shikigami upgrade --check`: dice qué hay de nuevo. En un grupo de Lark, `topic open` da un tema a una sesión",
  },
  "0.91.0": {
    en: "End a turn that needs the user with [ocs-status: needs-user] and what you need: the app lists it. Its assistant now answers how to use Shikigami",
    zh: "要等用户的那一轮，用 [ocs-status: needs-user] 结尾并写明等什么，App 会替你列给用户看。用户问式神怎么用，可以请用户问 App 里的助手",
    ja: "ユーザー待ちで終えるときは [ocs-status: needs-user] と必要な内容を書いてください。アプリに表示されます。使い方はアプリのアシスタントにも聞けます",
    es: "Si un turno espera al usuario, ciérralo con [ocs-status: needs-user] y lo que necesitas: la app lo muestra. Su asistente explica cómo se usa",
  },
  "0.90.0": {
    about: /\bfollowup\b/,
    en: "The app's Dates page is a calendar by week or day, with what was set with `followup`. Tell the user once if they ask when something will be asked",
    zh: "App 的「日程」能按周、按天看，用 `followup` 定的事也在里面。用户问定了什么时候问谁，可以让他打开看",
    ja: "アプリの「日程」が週・日のカレンダーになり、`followup` で決めたことも出ます。いつ誰に聞くか尋ねられたら案内してください",
    es: "Fechas, en la app, es un calendario por semana o día con lo fijado con `followup`. Indícalo si el usuario pregunta cuándo se preguntará algo",
  },
  "0.89.2": {
    about: /^upgrade\b/,
    en: "Updates through Homebrew no longer stand still from now on. If the user's own `brew upgrade` does: Ctrl-C, then `shikigami upgrade`",
    zh: "以后通过 Homebrew 更新不再卡住。用户自己跑 `brew upgrade` 卡住时：Ctrl-C，再运行 `shikigami upgrade`",
    ja: "Homebrew 経由の更新は今後止まりません。ユーザーの `brew upgrade` が止まったら Ctrl-C のあと `shikigami upgrade`",
    es: "Las actualizaciones por Homebrew ya no se paran. Si se para un `brew upgrade` del usuario: Ctrl-C y luego `shikigami upgrade`",
  },
  "0.89.1": {
    about: /^doctor\b|\boncall\b/,
    en: "While everything is paused, learning stops in Lark too, as in the other apps. `shikigami doctor` says so; resuming is for the user",
    zh: "全部暂停时，飞书的学习也会停，和别的软件一样。`shikigami doctor` 会写明，恢复由用户本人来做",
    ja: "すべて一時停止の間は、Lark の学習もほかのアプリと同じく止まります。`shikigami doctor` に表示され、再開はユーザー本人が行います",
    es: "Con todo en pausa, el aprendizaje para también en Lark, como en las demás apps. `shikigami doctor` lo dice; reanudar le toca al usuario",
  },
  "0.89.0": {
    about: /^recall\b/,
    en: "`shikigami recall` joins a matter that was called something else on another day, and marks what is quiet. Quiet is not done",
    zh: "`shikigami recall` 会把换了说法的同一件事接成一件，并标出有一阵没动静的。没动静不等于办完",
    ja: "`shikigami recall` は呼び方が変わった同じ件をまとめ、しばらく動きのない件に印を付けます。動きがなくても完了ではありません",
    es: "`shikigami recall` une un asunto que otro día se llamó de otra forma y marca lo que está quieto. Quieto no es terminado",
  },
  "0.88.0": {
    about: /^backup\b|^wechat\b/,
    en: "`shikigami backup` lists copies of on-call's data. Only the user goes back to one. wechat_progress_unconfirmed is no outage: read again later",
    zh: "`shikigami backup` 列出值班数据的备份，恢复只能由用户本人来做。wechat_progress_unconfirmed 不是故障，也不代表没有新消息，稍后再读",
    ja: "`shikigami backup` で当番のデータのバックアップを一覧できます。復元はユーザー本人だけができます。wechat_progress_unconfirmed は障害ではなく、後で読み直すこと",
    es: "`shikigami backup` lista las copias de la guardia; solo el usuario restaura. wechat_progress_unconfirmed no es una avería: vuelve a leer más tarde",
  },
  "0.87.1": {
    about: /^doctor\b|\b(?:send|reply)\b/,
    en: "Without the AI mark, a text far longer than usual comes back once: write it shorter. `shikigami doctor` says why on-call is silent. Replies wake you on Windows",
    zh: "不带 AI 标记时，比平时长很多的消息会退回一次：写短再发。`shikigami doctor` 能查出值班为什么不回。Windows 上有人回复也会叫醒你",
    ja: "AI の印がないチャットでは、普段よりずっと長い文は一度戻ります。短く書き直すこと。`shikigami doctor` は当番が返信しない理由を示します。Windows でも返信で起きます",
    es: "Sin la marca de IA, un texto mucho más largo de lo usual vuelve una vez: acórtalo. `shikigami doctor` dice por qué calla la guardia. En Windows te despiertan",
  },
  "0.87.0": {
    about: /^(?:wechat|dingtalk|slack|telegram|whatsapp)\b/,
    en: "`shikigami wechat status` and the like say which session has which chat. A typed @name in a group is stopped before sending: leave it out or mention for real",
    zh: "`shikigami wechat status` 等命令会列出哪个会话在盯哪个群。群消息里手打的「@名字」发出前会被拦下：去掉它，或者真的 @ 到人",
    ja: "`shikigami wechat status` などで、どのセッションがどのチャットを担当か分かります。グループで手入力した「@名前」は送信前に止まります。外すか、本当にメンションすること",
    es: "`shikigami wechat status` y similares dicen qué sesión lleva cada chat. Un @nombre escrito a mano en un grupo se detiene: quítalo o menciona de verdad",
  },
  "0.86.1": {
    about: /\bknow\b/,
    en: "`shikigami lark oncall know` now has duties from WeChat, DingTalk, Slack, Telegram and WhatsApp too; app says where somebody is",
    zh: "`shikigami lark oncall know` 现在也有从微信、钉钉、Slack、Telegram、WhatsApp 整理出的分工，app 写着这个人在哪个软件",
    ja: "`shikigami lark oncall know` に、WeChat、DingTalk、Slack、Telegram、WhatsApp から分かった担当も出ます。app がその人のアプリです",
    es: "`shikigami lark oncall know` incluye ya tareas de WeChat, DingTalk, Slack, Telegram y WhatsApp; app dice dónde está esa persona",
  },
  "0.86.0": {
    about: /\b(?:send|reply)\b/,
    en: "The AI mark decides how you write: marked, others can tell you from the user; unmarked, write as the user. Claim nothing you do not know to be true",
    zh: "AI 标记决定话怎么说：带标记，要让对方分得清你和用户；不带标记，就用用户本人的口气。不确定做过、看过、答应过的事，别说有",
    ja: "AI の印で書き方が決まります。印ありは、あなたとユーザーを区別できるように。印なしは、ユーザー本人として書きます。確かでないことを、したと書かないこと",
    es: "La marca de IA decide cómo escribes: con marca, que te distingan del usuario; sin ella, escribe como el usuario. No afirmes nada que no sepas cierto",
  },
  "0.85.2": {
    about: /^wechat\b|\b(?:send|reply)\b/,
    en: "A chat the user switched off is shut to every AI: tell them, do not go around it. In a WeChat group answer one person about one thing at a time",
    zh: "用户关掉的聊天，AI 都不能进：命令这样提示时告诉用户，别换办法绕过去。微信群里一条只回一个人的一件事",
    ja: "ユーザーがオフにしたチャットには、どの AI も入れません。そう表示されたらユーザーに伝え、回避しないこと。WeChat グループでは 1 通で 1 人の 1 件に答えます",
    es: "Un chat que el usuario apagó está cerrado para toda IA: avísale, no lo rodees. En un grupo de WeChat, responde a una persona sobre un asunto cada vez",
  },
  "0.85.1": {
    about: /^report\b|\boncall\b/,
    en: "Problems with shikigami, also those you got round: shikigami report '…'. oncall ask needs --checked and --advise; decide yourself what can be taken back",
    zh: "式神出错、要绕路，都用 shikigami report '…' 记一下。oncall ask 要写 --checked（查过哪里）和 --advise（建议）；能撤回的自己定，做完告诉用户",
    ja: "式神の不具合や回り道は shikigami report '…' で記録。oncall ask には --checked（調べた場所）と --advise（提案）が必要。取り消せることは自分で決めて後で伝えます",
    es: "¿Falla shikigami o te obliga a un rodeo? shikigami report '…'. oncall ask exige --checked y --advise; decide tú lo que se puede deshacer",
  },
  "0.85.0": {
    about: /^stats\b/,
    en: "An anonymous count, once a day, starts after the user saw what it says: shikigami stats show, stats off. Never agree for them",
    zh: "每天报一次匿名统计，用户看过说明才开始。看内容 shikigami stats show，关掉 stats off。不要替用户同意",
    ja: "匿名の集計を 1 日 1 回送ります。ユーザーが説明を見てから始まります。確認は shikigami stats show、停止は stats off。代わりに同意しないこと",
    es: "Un recuento anónimo diario empieza cuando el usuario ha visto qué dice: shikigami stats show, stats off. No aceptes en su nombre",
  },
  "0.84.1": {
    en: "On Windows, shikigami open now continues a closed conversation in Windows Terminal",
    zh: "Windows 上也可以用 shikigami open，在 Windows 终端里接着关掉的对话",
    ja: "Windows でも shikigami open で、閉じた会話を Windows ターミナルで続けられます",
    es: "En Windows, shikigami open ya continúa una conversación cerrada en Windows Terminal",
  },
  "0.84.0": {
    en: "On-call is now shikigami oncall; the old form still works. When it cannot answer, the chat hears nothing until the user decides",
    zh: "值班的命令改成 shikigami oncall，旧写法照样能用。值班答不了时不再先应一声，用户决定之前对方收不到消息",
    ja: "当番のコマンドは shikigami oncall に。以前の書き方も使えます。答えられないときは、ユーザーが決めるまで相手に何も送りません",
    es: "La guardia es ahora shikigami oncall; el comando anterior sigue valiendo. Si no sabe responder, el chat no recibe nada hasta que el usuario decida",
  },
  "0.83.0": {
    en: "If the user wants Homebrew to keep Shikigami up to date, run shikigami upgrade --brew; settings and covered chats stay",
    zh: "用户想让 Homebrew 来更新式神时，运行 shikigami upgrade --brew，设置和接管范围不变",
    ja: "Homebrew で式神を更新したいと言われたら shikigami upgrade --brew。設定と対応範囲はそのままです",
    es: "Si el usuario quiere que Homebrew actualice Shikigami, shikigami upgrade --brew; los ajustes y los chats cubiertos no cambian",
  },
  "0.82.0": {
    en: "If the user finds idle sessions heavy, shikigami put-away on closes those that only wait for a message; a message opens them again",
    zh: "用户嫌空闲会话占内存时，可以用 shikigami put-away on 收起只在等消息的会话，来消息会自动打开",
    ja: "待機中のセッションが重いと言われたら shikigami put-away on。メッセージ待ちのものを閉じ、届くと開き直します",
    es: "Si las sesiones inactivas pesan, shikigami put-away on cierra las que solo esperan un mensaje; un mensaje las reabre",
  },
  "0.81.0": {
    en: "To ask a colleague for the user, oncall ask now needs --background, two to four --option, --recommend and --otherwise; without them it is refused",
    zh: "替用户问同事时，oncall ask 现在要写全 --background、2 到 4 个 --option、--recommend 和 --otherwise，缺一样会被挡下",
    ja: "ユーザーの代わりに同僚へ尋ねるとき、oncall ask には --background、2〜4 個の --option、--recommend、--otherwise がすべて必要になりました。欠けると拒否されます",
    es: "Para preguntar a un compañero, oncall ask ahora exige --background, de dos a cuatro --option, --recommend y --otherwise; si falta algo, se rechaza",
  },
  "0.80.0": {
    en: "Somebody's emoji on a Lark message you watch now wakes you too; it may mean done or only seen, so check the chat first",
    zh: "别人在你监听的飞书消息上点表情，现在也会叫醒你；可能是做完了，也可能只是看到了，先看聊天再判断",
    ja: "監視中の Lark メッセージに誰かがリアクションしたときも起こされるようになりました。完了とは限らないので、先にチャットを確認してください",
    es: "Ahora también te despierta una reacción en un mensaje de Lark que vigilas; puede ser que esté hecho o solo visto, así que mira antes el chat",
  },
  "0.79.0": {
    en: "Shikigami now updates itself, so you no longer ask the user whether to upgrade",
    zh: "式神以后会自己更新，不用再问用户要不要升级",
    ja: "式神は自動で更新されるようになりました。更新するかどうかをユーザーに尋ねる必要はありません",
    es: "Shikigami ahora se actualiza solo; ya no hace falta preguntar al usuario si quiere actualizar",
  },
};
