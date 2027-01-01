// Connecting Lark step by step, from the window of the app. lark-cli does it: for each step it prints one link of Lark's own and
// waits until the user agreed there. Only that link is taken from what it prints.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import type { Locale } from "../../i18n.ts";
import { saidBy } from "../../said.ts";
import type { Step } from "../step.ts";
import { backWords, onMac, type BackField } from "../back.ts";
import { larkCliDirect, larkCliPath } from "./chat.ts";
import { larkLogin } from "./scopes.ts";

type Why = "time" | "denied" | "offline" | "failed" | "notes" | "other";
type Lacks = "download" | "check" | "failed";
/** What the user's calendar is asked for. */
type Calendar = "read" | "write";
interface Words { calendar: Record<Calendar, string>; calendarPage: string; granted: string; twice: string; once: string; again: string; tool: string; intl: string; fetching: string; opening: string; app: string; allow: string; page: string; open: string; finishing: string; done: string; back: string; why: Record<Why, string>; lacks: Record<Lacks, string> }
export const larkWords: Record<Locale, Words> = {
  en: {
    calendar: { read: "You agree once on Lark's own page: Shikigami can then read your calendar, and when colleagues are busy as far as they show it. It cannot change anything there.", write: "You agree once on Lark's own page: Shikigami can then keep a calendar of its own in your Lark, and puts what it finds there from now on. Only you can see it." },
    calendarPage: "Let it use your calendar. Open the page in your browser, or scan the code with Lark on your phone. This window goes on by itself.", granted: "Shikigami may use your Lark calendar now",
    twice: "You agree twice on Lark's own pages: first you create a Lark app that only you use, then you let it read and send messages as you. In some companies an admin has to approve a new app.\n\nNobody gets a reply before you choose chats.",
    once: "You agree once on Lark's own page: Shikigami can then read your chats and write in your name.\n\nNobody gets a reply before you choose chats.",
    again: "You agree once on Lark's own page. The chats that are covered and your settings stay as they are.",
    tool: "Lark's official program lark-cli is installed along with it (about 16 MB).", intl: "I use Feishu (China)", fetching: "Installing Lark's program. This takes a minute …", opening: "Asking Lark for the page …",
    app: "1 of 2: create the app. Open the page in your browser, or scan the code with Lark on your phone. This window goes on by itself.", allow: "2 of 2: let it read and send messages as you. Open the page in your browser, or scan the code with Lark on your phone.",
    page: "Let it read and send messages as you. Open the page in your browser, or scan the code with Lark on your phone. This window goes on by itself.", open: "Open in browser", finishing: "Agreed. Connecting …", done: "Lark is connected. Choose whom to cover under Chats", back: "Signed in to Lark again",
    why: { time: "Nobody agreed for a while, so it was stopped.", denied: "It was refused on Lark's page. If that was your company, ask its Lark admin to allow the app, then try again.", offline: "Lark cannot be reached. Check the network and try again.", failed: "It did not go through. Try again.",
      notes: "You are signed in. One thing is missing: send yourself a message in Lark, then try again.", other: "That is another Lark account than the one Shikigami works for. Sign in with the one from before." },
    lacks: { download: "Lark's program could not be downloaded. Check the network and try again.", check: "The downloaded file is not the one Lark published, so it was not installed.", failed: "Lark's program could not be installed. Install it from github.com/larksuite/cli and try again." },
  },
  zh: {
    calendar: { read: "要在飞书官方的页面上点一次同意，之后式神能读你的日历，也能看同事公开的忙闲，不能改任何日程。", write: "要在飞书官方的页面上点一次同意，之后式神在你的飞书里建一个单独的「式神」日历，认出的日程都写进去，只有你看得到。" },
    calendarPage: "允许它用你的日历。在浏览器里打开页面，或者用手机飞书扫码。做完这里会自动继续。", granted: "飞书的日历权限有了",
    twice: "要在飞书官方的页面上点两次同意：先创建一个只归你用的飞书应用，再允许它用你的账号收发消息。有的公司要管理员批准新应用。\n\n选好对话之前，谁都不回。",
    once: "要在飞书官方的页面上点一次同意，之后式神能读你的聊天，能以你的名义发消息。\n\n选好对话之前，谁都不回。",
    again: "要在飞书官方的页面上点一次同意。接管的对话和设置都不变。",
    tool: "会一并装上飞书官方的程序 lark-cli，约 16 MB。", intl: "我用的是 Lark 国际版", fetching: "正在安装飞书的程序，要一分钟左右……", opening: "正在向飞书要登录页……",
    app: "第 1 步，共 2 步：创建应用。在浏览器里打开页面，或者用手机飞书扫码。做完这里会自动继续。", allow: "第 2 步，共 2 步：允许它用你的账号收发消息。在浏览器里打开页面，或者用手机飞书扫码。",
    page: "允许它用你的账号收发消息。在浏览器里打开页面，或者用手机飞书扫码。做完这里会自动继续。", open: "在浏览器里打开", finishing: "已同意，正在连接……", done: "已连接飞书。去「对话」里选要接管的人", back: "飞书重新登录好了",
    why: { time: "等了一会儿没有人同意，已经停下。", denied: "在飞书的页面上被拒绝了。如果是公司不允许，请飞书管理员批准这个应用后再试。", offline: "连不上飞书，检查网络后再试。", failed: "没有成功，请再试一次。",
      notes: "已经登录，还差一步：在飞书里给自己发一条消息，再点一次。", other: "这不是式神原来用的那个飞书账号，请用原来的账号登录。" },
    lacks: { download: "飞书的程序没有下载成功，检查网络后再试。", check: "下载到的文件和飞书发布的不一致，没有安装。", failed: "飞书的程序没有装上。请从 github.com/larksuite/cli 装好后再试。" },
  },
  ja: {
    calendar: { read: "Lark 公式のページで 1 回同意すると、式神はあなたのカレンダーと、同僚が公開している空き状況を読めます。予定の変更はできません。", write: "Lark 公式のページで 1 回同意すると、式神は Lark に専用のカレンダーを作り、見つけた予定をそこに書きます。見られるのは自分だけです。" },
    calendarPage: "カレンダーの利用を許可します。ブラウザーでページを開くか、スマートフォンの Lark でコードを読み取ってください。終わるとここは自動で進みます。", granted: "Lark のカレンダーを使えるようになりました",
    twice: "Lark 公式のページで 2 回同意します。まず自分専用の Lark アプリを作り、次に自分のアカウントでの送受信を許可します。会社によっては、新しいアプリに管理者の承認が必要です。\n\nチャットを選ぶまで、だれにも返信しません。",
    once: "Lark 公式のページで 1 回同意すると、Shikigami はあなたのチャットを読み、あなたの名前で送信できます。\n\nチャットを選ぶまで、だれにも返信しません。",
    again: "Lark 公式のページで 1 回同意します。任せているチャットと設定はそのままです。",
    tool: "Lark 公式のプログラム lark-cli（約 16 MB）も一緒に入ります。", intl: "Feishu（中国版）を使っています", fetching: "Lark のプログラムを入れています。1 分ほどかかります…", opening: "Lark のページを用意しています…",
    app: "1/2: アプリを作ります。ブラウザーでページを開くか、スマートフォンの Lark でコードを読み取ってください。終わるとここは自動で進みます。", allow: "2/2: 自分のアカウントでの送受信を許可します。ブラウザーでページを開くか、スマートフォンの Lark でコードを読み取ってください。",
    page: "自分のアカウントでの送受信を許可します。ブラウザーでページを開くか、スマートフォンの Lark でコードを読み取ってください。終わるとここは自動で進みます。", open: "ブラウザーで開く", finishing: "同意を確認しました。接続しています…", done: "Lark を接続しました。「チャット」で任せる相手を選んでください", back: "Lark にログインし直しました",
    why: { time: "しばらく同意がなかったため、停止しました。", denied: "Lark のページで拒否されました。会社が許可していない場合は、Lark の管理者にアプリの承認を依頼してから、もう一度試してください。", offline: "Lark に接続できません。ネットワークを確認してもう一度試してください。", failed: "うまくいきませんでした。もう一度試してください。",
      notes: "ログインは済みました。あと 1 つ、Lark で自分宛てにメッセージを 1 件送ってから、もう一度試してください。", other: "Shikigami がこれまで使っていた Lark アカウントとは別のものです。元のアカウントでログインしてください。" },
    lacks: { download: "Lark のプログラムをダウンロードできませんでした。ネットワークを確認してください。", check: "ダウンロードしたファイルが Lark の公開したものと異なるため、入れていません。", failed: "Lark のプログラムを入れられませんでした。github.com/larksuite/cli から入れて、もう一度試してください。" },
  },
  es: {
    calendar: { read: "Aceptas una vez en la página oficial de Lark: después Shikigami puede leer tu calendario y cuándo están ocupados tus compañeros, si lo muestran. No puede cambiar nada.", write: "Aceptas una vez en la página oficial de Lark: después Shikigami crea su propio calendario en tu Lark y escribe allí lo que encuentra. Solo lo ves tú." },
    calendarPage: "Permite que use tu calendario. Abre la página en el navegador o escanea el código con Lark en el móvil. Esta ventana sigue sola.", granted: "Shikigami ya puede usar tu calendario de Lark",
    twice: "Aceptas dos veces en las páginas oficiales de Lark: primero creas una app de Lark solo para ti y luego le permites leer y enviar mensajes en tu nombre. En algunas empresas un administrador debe aprobar la app nueva.\n\nNadie recibe respuesta hasta que elijas los chats.",
    once: "Aceptas una vez en la página oficial de Lark: después Shikigami puede leer tus chats y escribir en tu nombre.\n\nNadie recibe respuesta hasta que elijas los chats.",
    again: "Aceptas una vez en la página oficial de Lark. Los chats cubiertos y tus ajustes no cambian.",
    tool: "También se instala lark-cli, el programa oficial de Lark (unos 16 MB).", intl: "Uso Feishu (China)", fetching: "Instalando el programa de Lark. Tarda un minuto…", opening: "Pidiendo la página a Lark…",
    app: "1 de 2: crea la app. Abre la página en el navegador o escanea el código con Lark en el móvil. Esta ventana sigue sola.", allow: "2 de 2: permite leer y enviar mensajes en tu nombre. Abre la página en el navegador o escanea el código con Lark en el móvil.",
    page: "Permite leer y enviar mensajes en tu nombre. Abre la página en el navegador o escanea el código con Lark en el móvil. Esta ventana sigue sola.", open: "Abrir en el navegador", finishing: "Aceptado. Conectando…", done: "Lark está conectado. Elige a quién cubrir en Chats", back: "Has vuelto a entrar en Lark",
    why: { time: "Nadie aceptó en un rato, así que se detuvo.", denied: "Se rechazó en la página de Lark. Si fue tu empresa, pide al administrador de Lark que apruebe la app e inténtalo de nuevo.", offline: "No se puede conectar con Lark. Revisa la red e inténtalo de nuevo.", failed: "No se pudo completar. Inténtalo de nuevo.",
      notes: "Ya has entrado. Falta una cosa: envíate un mensaje a ti mismo en Lark y vuelve a intentarlo.", other: "Esa no es la cuenta de Lark con la que trabaja Shikigami. Entra con la de antes." },
    lacks: { download: "No se pudo descargar el programa de Lark. Revisa la red e inténtalo de nuevo.", check: "El archivo descargado no es el que publicó Lark, así que no se instaló.", failed: "No se pudo instalar el programa de Lark. Instálalo desde github.com/larksuite/cli e inténtalo de nuevo." },
  },
};

/** The page to agree on. Nothing but a page of Lark's own is opened or shown as a code. */
export const pageIn = (text: string): string | undefined => /https:\/\/(?:[\w-]+\.)+(?:feishu\.cn|larksuite\.com)\/[^\s"'<>]+(?=\s)/.exec(text)?.[0];
const whyOf = (said: string): Why => (/no such host|dial tcp|unreachable|connection (?:refused|reset)|i\/o timeout|"network"/i.test(said) ? "offline" : /denied|拒绝/i.test(said) ? "denied" : /expired|timed out|过期|超时/i.test(said) ? "time" : "failed");

export interface LarkSignInDeps {
  /** lark-cli is here already. */
  here(): boolean;
  install(): Promise<Lacks | undefined>;
  /** An app was created for it before. */
  hasApp(): boolean;
  start(args: string[]): ChildProcess;
  /** Ends the sign-in that lark-cli has now. */
  leave?(): void;
}
export const larkSignInDeps = (env: NodeJS.ProcessEnv = process.env): LarkSignInDeps => ({
  here: () => larkCliPath(env) !== null,
  install: async () => (await import("../../recommended.ts")).extraDeps(env).install["lark-cli"](() => {}),
  hasApp: () => { const bin = larkCliPath(env), args = ["config", "show"]; if (bin === null) return false; return spawnSync(larkCliDirect(bin, args, env), args, { env, stdio: "ignore", timeout: 20_000 }).status === 0; },
  // The program itself, not the script around it: ending the script would leave the program waiting.
  start: (args) => spawn(larkCliDirect(larkCliPath(env)!, args, env), args, { env, stdio: ["ignore", "ignore", "pipe"] }),
  leave: () => { const args = ["auth", "logout"]; spawnSync(larkCliDirect(larkCliPath(env)!, args, env), args, { env, stdio: "ignore", timeout: 20_000 }); },
});

export interface Account {
  /** Set up before: this is only a new sign-in. */
  had(): boolean;
  /** Signed in already, and only the rest is missing. */
  ready(): boolean;
  /** Takes the account that is signed in now. Says what is in the way, if something is. */
  take(): Promise<"notes" | "other" | undefined>;
  /** The calendar may be read now: what was noted of it before does not count. */
  granted(): void;
}
type Now = { at: "fetching" | "opening" | "finishing" } | { at: "app" | "allow" | "page"; url: string } | { at: "done"; again: boolean } | { at: "over"; why: Why; said?: string } | { at: "lacks"; lacks: Lacks };
export class LarkSignIn {
  private now?: Now;
  private child?: ChildProcess;
  private round = 0;
  private other = false;
  /** Set where the user is signed in and only the calendar is asked for. */
  private calendar?: Calendar;
  constructor(private account: Account, private deps: LarkSignInDeps = larkSignInDeps()) {}

  async step(field: string | undefined, l: Locale): Promise<Step> {
    const w = larkWords[l];
    switch (field) {
      case "start": {
        this.stop();
        this.calendar = undefined;
        const app = this.deps.hasApp();
        return { done: false, next: "agree", text: (this.account.had() ? w.again : app ? w.once : w.twice) + (this.deps.here() ? "" : "\n\n" + w.tool), ...(app ? {} : { also: { label: w.intl, next: "other" } }) };
      }
      case "calendar": case "calendar-write":
        this.stop();
        this.calendar = field === "calendar" ? "read" : "write";
        return { done: false, next: "agree", text: w.calendar[this.calendar] };
      case "agree": case "other": this.stop(); this.other = field === "other"; void this.begin(l); break;
      case "again": this.stop(); void this.begin(l); break;
      case "wait": case "scan": break;
      default: this.stop(); return { done: false, text: "" };
    }
    const now = this.now;
    if (now === undefined) return { done: false, next: "again", text: w.why.time };
    switch (now.at) {
      case "done": return { done: true, live: true, text: this.calendar ? w.granted : now.again ? w.back : w.done };
      case "over": return { done: false, next: "again", text: w.why[now.why] + (now.said ? "\n" + now.said : "") };
      case "lacks": return { done: false, next: "again", text: w.lacks[now.lacks] };
      case "app": case "allow": case "page": return { done: false, next: "scan", text: this.calendar && now.at === "page" ? w.calendarPage : w[now.at], qr: now.url, link: { url: now.url, label: w.open } };
      default: return { done: false, next: "wait", text: w[now.at] };
    }
  }
  /** From a phone: only where an app and an account are there from before. Another account is signed out again. */
  async back(field: BackField, l: Locale): Promise<Step> {
    if (field === "begin") {
      this.stop();
      this.calendar = undefined;
      if (!this.account.had() || !this.deps.here() || !this.deps.hasApp()) return onMac(l);
      void this.begin(l, true);
    }
    const w = backWords[l], s = await this.step(field === "stop" ? "stop" : "wait", l), now = this.now;
    if (now?.at === "over" && now.why === "other") return { ...s, text: w.other };
    return s.next === "scan" ? { done: false, next: "wait", text: w.lark, link: { url: s.link!.url, label: w.open } } : s.next === "wait" ? { ...s, text: w.opening } : s;
  }
  /** The window is closed, or it starts over. An app that was created stays, and the next time goes on from there. */
  stop(): void {
    this.round++;
    this.child?.kill("SIGTERM");
    this.child = this.now = undefined;
  }
  private async begin(l: Locale, back = false): Promise<void> {
    const round = this.round, mine = () => round === this.round, had = this.account.had();
    try {
      if (!this.deps.here()) {
        this.now = { at: "fetching" };
        const lacks = await this.deps.install().catch((): Lacks => "failed");
        if (!mine()) return;
        if (lacks !== undefined) { this.now = { at: "lacks", lacks }; return; }
      }
      this.now = { at: "opening" };
      const calendar = this.calendar;
      if (calendar) {
        if (!(await this.run(calendar === "read" ? larkLogin("calendar") : larkLogin("calendar", "calendar-write"), "page", mine))) return;
      } else if (!this.account.ready()) {
        const fresh = !this.deps.hasApp();
        // What most people with this language use; the other one's site does not know their account.
        if (fresh && !(await this.run(["config", "init", "--new", "--brand", (l === "zh") !== this.other ? "feishu" : "lark"], "app", mine))) return;
        if (!(await this.run(larkLogin("login"), fresh ? "allow" : "page", mine))) return;
      }
      this.now = { at: "finishing" };
      const why = await this.account.take();
      if (back && why === "other") this.deps.leave?.();
      if (calendar && why === undefined) this.account.granted();
      if (mine()) this.now = why === undefined ? { at: "done", again: had } : { at: "over", why };
    } catch (e) { if (mine()) this.now = { at: "over", why: "failed", said: saidBy(e instanceof Error ? e.message : "") }; }
  }
  /** One command until it ends. True once the user agreed. */
  private run(args: string[], at: "app" | "allow" | "page", mine: () => boolean): Promise<boolean> {
    this.now = { at: "opening" };
    return new Promise((done) => {
      const child = this.child = this.deps.start(args);
      let said = "", shown = false;
      const over = (code: number | null) => {
        if (!mine()) return done(false);
        this.child = undefined;
        if (code !== 0) { const why = whyOf(said); this.now = { at: "over", why, ...(why === "failed" ? { said: saidBy(said) } : {}) }; }
        done(code === 0);
      };
      child.stderr!.setEncoding("utf8");
      child.stderr!.on("data", (d: string) => {
        said = (said + d).slice(-16_000);
        const url = shown || !mine() ? undefined : pageIn(said);
        if (url === undefined) return;
        shown = true;
        said = ""; // the code drawn in it and the link are of no use for telling what went wrong
        this.now = { at, url };
      });
      child.on("error", () => over(null));
      child.on("close", over);
    });
  }
}
