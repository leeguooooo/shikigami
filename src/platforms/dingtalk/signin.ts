// Signing in to DingTalk step by step, from the window of the app or a terminal. dws does it: it opens DingTalk's page in the
// browser and waits there. What it prints on standard output says who signed in; it is not read.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import type { Locale } from "../../i18n.ts";
import { saidBy } from "../../said.ts";
import type { Step } from "../step.ts";
import { backWords, onMac, type BackField } from "../back.ts";
import { childEnv, dwsPath } from "./dws.ts";
import { program, type Lacks } from "./install.ts";

type Why = "time" | "denied" | "approval" | "offline" | "failed";
interface Words { about: string; tool: string; intl: string; fetching: string; opening: string; page: string; apply: string; approval: string; done: string; go: string; yes: RegExp; none: string; why: Record<Why, string>; lacks: Record<Lacks, string> }
export const signInWords: Record<Locale, Words> = {
  en: {
    about: "DingTalk's own sign-in page opens in your browser. Scan the code with DingTalk on your phone and choose your organization.\n\nShikigami can then read your chats and write in your name. At first replies are only drafted. They are sent once you choose to answer for real.",
    tool: "DingTalk's official program dws is installed along with it.", intl: "I use DingTalk outside China", fetching: "Installing DingTalk's program. This takes a minute …", opening: "Opening DingTalk's sign-in page …",
    page: "Scan the code on the page in your browser and choose your organization. This window goes on by itself.", apply: "Your organization has not allowed this kind of access yet. Send the request to an admin on the page in your browser.",
    approval: "The request is with your admin. Leave this window open if they answer soon. Otherwise close it, and sign in again once they have agreed.", done: "DingTalk is connected. Replies are only drafted at first. Choose whom to cover under Chats",
    go: "Go on? [y/N] ", yes: /^y(es)?$/i, none: "Not signed in.",
    why: { time: "Nobody signed in for a while, so it was stopped.", denied: "Your organization does not allow this access for you. Ask its DingTalk admin to allow the DingTalk CLI, then try again.", approval: "The admin has not agreed yet. Sign in again once they have.", offline: "DingTalk cannot be reached. Check the network and try again.", failed: "The sign-in did not go through. Try again." },
    lacks: { system: "Shikigami cannot install dws on this system. Install it from github.com/DingTalk-Real-AI/dingtalk-workspace-cli and try again.", download: "DingTalk's program could not be downloaded. Check the network and try again.", gone: "This version of DingTalk's program is no longer offered. Update Shikigami and try again.", checksum: "The downloaded file is not the one DingTalk published, so it was deleted.", broken: "The downloaded program does not run on this computer." },
  },
  zh: {
    about: "会在浏览器里打开钉钉官方的登录页。用手机钉钉扫码，再选你的组织。\n\n登录后式神能读你的聊天，能以你的名义发消息。刚连上只写草稿，你选了「正式代答」才会发出去。",
    tool: "会一并装上钉钉官方的程序 dws。", intl: "我用的是国际版钉钉", fetching: "正在安装钉钉的程序，要一分钟左右……", opening: "正在打开钉钉的登录页……",
    page: "在浏览器打开的页面上扫码，选你的组织。登录好这里会自动继续。", apply: "你的组织还没有开通这种访问。请在浏览器的页面上向管理员提交申请。",
    approval: "申请已经在管理员那里。很快能批就别关这个窗口；要等的话先关掉，批准后再点一次「登录」。", done: "已连接钉钉。先只写草稿，去「对话」里选要接管的人",
    go: "继续？[y/N] ", yes: /^(y(es)?|是|好)$/i, none: "没有登录。",
    why: { time: "等了一会儿没有人登录，已经停下。", denied: "你的组织不允许你用这种访问。请钉钉管理员开通「钉钉 CLI」的权限后再试。", approval: "管理员还没有批准，批准后再登录一次。", offline: "连不上钉钉，检查网络后再试。", failed: "登录没有成功，请再试一次。" },
    lacks: { system: "式神没法在这种系统上安装 dws。请从 github.com/DingTalk-Real-AI/dingtalk-workspace-cli 装好后再试。", download: "钉钉的程序没有下载成功，检查网络后再试。", gone: "这个版本的钉钉程序已经下架，请更新式神后再试。", checksum: "下载到的文件和钉钉发布的不一致，已删除。", broken: "下载到的程序在这台电脑上运行不了。" },
  },
  ja: {
    about: "ブラウザで DingTalk 公式のログインページが開きます。スマートフォンの DingTalk でコードを読み取り、組織を選んでください。\n\nログインすると、Shikigami はあなたのチャットを読み、あなたの名前で送信できます。最初は下書きだけで、本番の返信を選ぶまで送信しません。",
    tool: "DingTalk 公式のプログラム dws も一緒に入ります。", intl: "国際版の DingTalk を使っています", fetching: "DingTalk のプログラムを入れています。1 分ほどかかります…", opening: "DingTalk のログインページを開いています…",
    page: "ブラウザのページでコードを読み取り、組織を選んでください。終わるとここは自動で進みます。", apply: "あなたの組織ではこのアクセスがまだ許可されていません。ブラウザのページから管理者に申請してください。",
    approval: "申請は管理者に届いています。すぐ承認されるなら、このウィンドウを開いたままにしてください。時間がかかるなら閉じて、承認後にもう一度ログインしてください。", done: "DingTalk を接続しました。最初は下書きだけです。「チャット」で任せる相手を選んでください",
    go: "続けますか？ [y/N] ", yes: /^(y(es)?|はい)$/i, none: "ログインしていません。",
    why: { time: "しばらくログインがなかったため、停止しました。", denied: "あなたの組織ではこのアクセスが許可されていません。DingTalk の管理者に DingTalk CLI の許可を依頼してから、もう一度試してください。", approval: "まだ管理者が承認していません。承認後にもう一度ログインしてください。", offline: "DingTalk に接続できません。ネットワークを確認してもう一度試してください。", failed: "ログインできませんでした。もう一度試してください。" },
    lacks: { system: "このシステムには dws を自動で入れられません。github.com/DingTalk-Real-AI/dingtalk-workspace-cli から入れて、もう一度試してください。", download: "DingTalk のプログラムをダウンロードできませんでした。ネットワークを確認してください。", gone: "このバージョンの DingTalk のプログラムは配布が終わりました。Shikigami を更新してから試してください。", checksum: "ダウンロードしたファイルが DingTalk の公開したものと異なるため、削除しました。", broken: "ダウンロードしたプログラムがこのコンピューターで動きません。" },
  },
  es: {
    about: "Se abre en tu navegador la página oficial de DingTalk para iniciar sesión. Escanea el código con DingTalk en el móvil y elige tu organización.\n\nDespués Shikigami puede leer tus chats y escribir en tu nombre. Al principio solo escribe borradores; no envía nada hasta que elijas responder de verdad.",
    tool: "También se instala dws, el programa oficial de DingTalk.", intl: "Uso DingTalk fuera de China", fetching: "Instalando el programa de DingTalk. Tarda un minuto…", opening: "Abriendo la página de DingTalk…",
    page: "Escanea el código en la página del navegador y elige tu organización. Esta ventana sigue sola.", apply: "Tu organización aún no permite este acceso. Envía la solicitud a un administrador en la página del navegador.",
    approval: "La solicitud ya la tiene tu administrador. Si va a responder pronto, deja abierta esta ventana. Si no, ciérrala e inicia sesión otra vez cuando la apruebe.", done: "DingTalk está conectado. Al principio solo se escriben borradores. Elige a quién cubrir en Chats",
    go: "¿Seguir? [y/N] ", yes: /^(y(es)?|s[ií]?)$/i, none: "No se ha iniciado sesión.",
    why: { time: "Nadie inició sesión en un rato, así que se detuvo.", denied: "Tu organización no te permite este acceso. Pide al administrador de DingTalk que permita DingTalk CLI e inténtalo de nuevo.", approval: "El administrador aún no lo ha aprobado. Inicia sesión otra vez cuando lo haga.", offline: "No se puede conectar con DingTalk. Revisa la red e inténtalo de nuevo.", failed: "No se pudo iniciar sesión. Inténtalo de nuevo." },
    lacks: { system: "Shikigami no puede instalar dws en este sistema. Instálalo desde github.com/DingTalk-Real-AI/dingtalk-workspace-cli e inténtalo de nuevo.", download: "No se pudo descargar el programa de DingTalk. Revisa la red e inténtalo de nuevo.", gone: "Esta versión del programa de DingTalk ya no se ofrece. Actualiza Shikigami e inténtalo de nuevo.", checksum: "El archivo descargado no es el que publicó DingTalk, así que se borró.", broken: "El programa descargado no funciona en este ordenador." },
  },
};

/** What dws says while it waits and when it gives up, in Chinese and in English. The later one counts. */
const SAYS: [RegExp, "page" | "apply" | "approval" | Why][] = [
  [/等待授权中|Waiting for authorization/i, "page"], [/等待提交申请中|Waiting to submit request|请在浏览器中提交授权申请|submit an authorization request in the browser/i, "apply"], [/等待管理员审批中|Waiting for admin approval/i, "approval"],
  [/授权超时|Authorization timeout/i, "time"], [/获取 Client ID 失败|no such host|dial tcp|network is unreachable|i\/o timeout/i, "offline"],
];
export function heard(text: string, was: string): string {
  let at = -1, now = was;
  for (const [says, what] of SAYS) for (const m of text.matchAll(new RegExp(says.source, "gi"))) if (m.index > at) { at = m.index; now = what; }
  return now;
}

export interface SignInDeps {
  /** dws is here already. */
  here(): boolean;
  program(): Promise<{ bin: string } | { lacks: Lacks }>;
  start(bin: string, args: string[], l: Locale): ChildProcess;
}
export const signInDeps = (env: NodeJS.ProcessEnv = process.env): SignInDeps => ({
  here: () => dwsPath(env) !== null,
  program: () => program(env),
  start: (bin, args, l) => spawn(bin, args, { env: { ...childEnv(bin, env), DWS_LANG: l === "zh" ? "zh" : "en" }, stdio: ["ignore", "ignore", "pipe"] }),
});

/** The account that is signed in to again: its organization and user, and whether that is who is signed in now. */
export interface Former { owner(): string | undefined; same(): boolean; /** Signs out who came instead. */ leave(): Promise<unknown> }
/** Everybody who is known to dws here, as organization:user. */
export function known(env: NodeJS.ProcessEnv = process.env): string[] {
  const bin = dwsPath(env);
  if (bin === null) return [];
  const r = spawnSync(bin, ["profile", "list", "--format", "json"], { env: childEnv(bin, env), encoding: "utf8", timeout: 5_000 });
  try { return (JSON.parse(r.stdout) as { profiles?: { corpId?: string; userId?: string }[] }).profiles?.map((p) => p.corpId + ":" + p.userId) ?? []; } catch { return []; }
}
/** Signs one of them out. */
export function signOut(who: string, env: NodeJS.ProcessEnv = process.env): void {
  const bin = dwsPath(env);
  if (bin !== null) spawnSync(bin, ["auth", "logout", "--profile", who], { env: childEnv(bin, env), stdio: "ignore", timeout: 20_000 });
}
/** The page to sign in on, with the code filled in. The last one counts: dws makes a new one when it ran out. */
export function pageOf(text: string): { url: string; code: string } | undefined {
  const url = [...text.matchAll(/https:\/\/(?:[\w-]+\.)+dingtalk\.(?:com|io)\/[^\s"'<>]*[?&]user_code=([\w-]+)[^\s"'<>]*(?=\s)/g)].at(-1);
  return url && { url: url[0], code: url[1]! };
}
type Now = { at: "device"; url: string; code: string } | { at: "other" } | { at: "fetching" | "opening" | "page" | "apply" | "approval" } | { at: "done" } | { at: "over"; why: Why; said?: string } | { at: "lacks"; lacks: Lacks };
export class DingtalkSignIn {
  private now?: Now;
  private child?: ChildProcess;
  private round = 0;
  private intl = false;
  /** connected: finds out who signed in; throws when nobody did. */
  constructor(private connected: () => unknown, private deps: SignInDeps = signInDeps()) {}

  async step(field: string | undefined, l: Locale): Promise<Step> {
    const w = signInWords[l];
    switch (field) {
      case "start": this.stop(); return { done: false, next: "agree", text: w.about + (this.deps.here() ? "" : "\n\n" + w.tool), also: { label: w.intl, next: "intl" } };
      case "agree": case "intl": this.stop(); this.intl = field === "intl"; void this.begin(l); break;
      case "again": this.stop(); void this.begin(l); break;
      case "wait": break;
      default: this.stop(); return { done: false, text: "" };
    }
    const now = this.now;
    if (now?.at === "done") return { done: true, live: true, text: w.done };
    if (now === undefined || now.at === "over") return { done: false, next: "again", text: w.why[now?.why ?? "time"] + (now?.said ? "\n" + now.said : "") };
    if (now.at === "lacks") return { done: false, next: "again", text: w.lacks[now.lacks] };
    if (now.at === "other") return { done: false, next: "again", text: backWords[l].other };
    if (now.at === "device") return { done: false, next: "wait", text: backWords[l].dingtalk, code: now.code, link: { url: now.url, label: backWords[l].open } };
    return { done: false, next: "wait", text: w[now.at] };
  }
  /** From a phone: the page opens there, and dws itself takes no other organization. */
  async back(field: BackField, l: Locale, from: Former): Promise<Step> {
    if (field === "begin") {
      this.stop();
      const owner = from.owner();
      if (owner === undefined || !this.deps.here()) return onMac(l);
      void this.begin(l, { ...from, to: owner });
    }
    const s = await this.step(field === "stop" ? "stop" : "wait", l);
    return s.next === "wait" && !s.link ? { ...s, text: backWords[l].opening } : s;
  }
  /** The window is closed, or it starts over. dws keeps nothing of a sign-in that was not finished. */
  stop(): void {
    this.round++;
    this.child?.kill("SIGTERM");
    this.child = this.now = undefined;
  }
  private async begin(l: Locale, from?: Former & { to: string }): Promise<void> {
    const round = this.round, mine = () => round === this.round;
    this.now = { at: this.deps.here() ? "opening" : "fetching" };
    const p = await this.deps.program().catch((): { lacks: Lacks } => ({ lacks: "broken" }));
    if (!mine()) return;
    if ("lacks" in p) { this.now = { at: "lacks", lacks: p.lacks }; return; }
    this.now = { at: "opening" };
    let child: ChildProcess, state = "opening", tail = "";
    const over = (code: number | null) => {
      if (!mine() || this.now?.at === "done") return;
      this.child = undefined;
      if (from) {
        let same = false;
        if (code === 0) try { same = from.same(); } catch { code = null; /* nobody is signed in after all */ }
        // dws forgot that user, but may still know the organization.
        if (code !== 0 && /not found/.test(tail) && from.to.includes(":")) { void this.begin(l, { ...from, to: from.to.split(":")[0]! }); return; }
        if (code === 0 && !same) { this.now = { at: "opening" }; void from.leave().catch(() => {}).then(() => { if (mine()) this.now = { at: "other" }; }); return; }
        if (code !== 0 && /不一致|无法确认授权组织|does not match the target|could not be confirmed/.test(tail)) { this.now = { at: "other" }; return; }
      }
      if (code === 0) try { this.connected(); this.now = { at: "done" }; return; } catch { /* nobody is signed in after all */ }
      // Without a request to send, somebody was told no.
      const why: Why = state === "time" || state === "offline" ? state : state === "apply" || state === "approval" ? "approval" : /尚未开启CLI数据访问权限|not enabled for this organization|未获得该组织授权|未通过企业安全认证|渠道/.test(tail) ? "denied" : "failed";
      this.now = { at: "over", why, ...(why === "failed" && code !== 0 ? { said: saidBy(tail) } : {}) };
    };
    try { child = this.child = this.deps.start(p.bin, ["auth", "login", ...(from ? ["--device", "--no-browser", "--profile", from.to] : this.intl ? ["--intl"] : []), "--format", "json"], l); } catch { this.now = { at: "over", why: "failed" }; return; }
    child.stderr!.setEncoding("utf8");
    child.stderr!.on("data", (d: string) => {
      tail = (tail + d).slice(-4_000);
      state = heard(tail, state);
      const page = from && pageOf(tail);
      if (page && mine()) this.now = { at: "device", ...page };
      else if (mine() && !from && (state === "page" || state === "apply" || state === "approval")) this.now = { at: state };
    });
    child.on("error", () => over(null));
    child.on("close", over);
  }
}

/** The same steps in a terminal. True once it is connected. */
export async function walk(to: Pick<DingtalkSignIn, "step" | "stop">, l: Locale, intl: boolean, ask: (question: string) => Promise<string>, say: (text: string) => void, wait: () => Promise<unknown> = () => Bun.sleep(1_000)): Promise<boolean> {
  const w = signInWords[l];
  try {
    let s = await to.step("start", l), said = s.text;
    say(said);
    if (!w.yes.test((await ask(w.go)).trim())) { say(w.none); return false; }
    s = await to.step(intl ? "intl" : "agree", l);
    for (;;) {
      if (s.text !== said) say(said = s.text);
      if (s.next !== "wait") return s.done;
      await wait();
      s = await to.step("wait", l);
    }
  } finally { to.stop(); }
}
