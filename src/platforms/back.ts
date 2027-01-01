// Signing in again from a registered phone (app/pair/seal.go), where the sign-in of a chat app ran out while nobody is at the
// Mac. Only the account from before: nothing is connected, let go of or changed to another from there.
import type { Locale } from "../i18n.ts";
import type { Step } from "./step.ts";

export type BackField = "begin" | "wait" | "stop";
export interface Back { back(field: BackField, l: Locale): Promise<Step> }
interface Words { lark: string; dingtalk: string; whatsapp: string; opening: string; open: string; other: string; mac: string }
export const backWords: Record<Locale, Words> = {
  zh: { lark: "在飞书的页面上用原来的账号点同意，再回到这里。", dingtalk: "在钉钉的页面上用原来的账号登录，组织也要选原来那个，再回到这里。", whatsapp: "在这台手机上打开 WhatsApp 的「已关联的设备」，点「关联设备」，选用手机号码关联，输入这组码。", opening: "正在准备登录……", open: "打开登录页", other: "登录的不是原来那个账号，所以没有接上。请用原来的账号再试。要换账号，请回到 Mac 上操作。", mac: "这个账号不能在手机上重新登录，请回到 Mac 上登录。" },
  en: { lark: "Agree on Lark's page with the account from before, then come back here.", dingtalk: "Sign in on DingTalk's page with the account from before, choose the same organization, then come back here.", whatsapp: "On this phone, open Linked devices in WhatsApp, tap Link a device, choose to link with your phone number, and enter this code.", opening: "Getting the sign-in ready …", open: "Open the sign-in page", other: "That is not the account from before, so it was not connected. Try again with the one from before. To change accounts, go to the Mac.", mac: "This account cannot be signed in to again from a phone. Sign in on the Mac." },
  ja: { lark: "Lark のページで、これまでと同じアカウントで同意してから、ここに戻ってください。", dingtalk: "DingTalk のページで、これまでと同じアカウントでログインし、同じ組織を選んでから、ここに戻ってください。", whatsapp: "このスマホで WhatsApp の「リンク済みデバイス」を開き、「デバイスをリンク」から電話番号でのリンクを選んで、このコードを入力してください。", opening: "ログインを準備しています…", open: "ログインページを開く", other: "これまでと違うアカウントのため、接続していません。元のアカウントでもう一度試してください。アカウントの変更は Mac で行ってください。", mac: "このアカウントはスマホから再ログインできません。Mac でログインしてください。" },
  es: { lark: "Acepta en la página de Lark con la cuenta de antes y vuelve aquí.", dingtalk: "Entra en la página de DingTalk con la cuenta de antes, elige la misma organización y vuelve aquí.", whatsapp: "En este móvil, abre Dispositivos vinculados en WhatsApp, toca Vincular un dispositivo, elige vincular con el número de teléfono e introduce este código.", opening: "Preparando el inicio de sesión…", open: "Abrir la página", other: "No es la cuenta de antes, así que no se ha conectado. Inténtalo con la de antes. Para cambiar de cuenta, ve al Mac.", mac: "No se puede volver a entrar en esta cuenta desde un móvil. Entra en el Mac." },
};
export const onMac = (l: Locale): Step => ({ done: false, next: "again", text: backWords[l].mac });
