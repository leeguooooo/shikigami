// What an open session has to know after an update, one short line a version. Only what changes for an agent: the rest is
// in docs/releases. A version without a line says nothing here. "next" is a line whose version is not known yet: it gets
// its number at the release, and is told to nobody before.
import type { Locale } from "./i18n.ts";

export const news: Record<string, Record<Locale, string>> = {
  "0.85.2": {
    en: "WeChat groups: shikigami wechat oncall limit <group> shows how many messages may go out an hour. Only the user can change it, in their own terminal",
    zh: "微信群每小时能发几条，用 shikigami wechat oncall limit <群> 看。只有用户能改，要在自己的终端里",
    ja: "WeChat グループで 1 時間に送れる件数は shikigami wechat oncall limit <グループ> で確認。変更できるのはユーザーだけで、自分のターミナルで行います",
    es: "Grupos de WeChat: shikigami wechat oncall limit <grupo> dice cuántos mensajes pueden salir por hora. Solo el usuario lo cambia, en su propia terminal",
  },
  "0.85.1": {
    en: "Problems with shikigami, also those you got round: shikigami report '…'. oncall ask needs --checked and --advise; decide yourself what can be taken back",
    zh: "式神出错、要绕路，都用 shikigami report '…' 记一下。oncall ask 要写 --checked（查过哪里）和 --advise（建议）；能撤回的自己定，做完告诉用户",
    ja: "式神の不具合や回り道は shikigami report '…' で記録。oncall ask には --checked（調べた場所）と --advise（提案）が必要。取り消せることは自分で決めて後で伝えます",
    es: "¿Falla shikigami o te obliga a un rodeo? shikigami report '…'. oncall ask exige --checked y --advise; decide tú lo que se puede deshacer",
  },
  "0.85.0": {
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
