// The page of tools in the Mac app: what else the user's AI could do, with the programs of the "use" family. Everything is
// done by their own manager, use (github.com/leeguooooo/plugins). Which tools there are, and every word about one, comes from
// there; here is only what is asked before something changes, and how it stands.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { sessionAi } from "./ai.ts";
import { ownRunner } from "./own-process.ts";
import type { CliRun } from "./platforms/types.ts";
import { working } from "./auto-update.ts";
import { autoUpdates, cacheDir, type Env } from "./update-state.ts";
import { compareVersions, parseVersion } from "./upgrade.ts";
import type { Locale } from "./i18n.ts";
/** The published list as of this version (showcase.json and catalog.json of github.com/leeguooooo/plugins), for the first look. */
import SHIPPED from "./tools-list.json";

const RAW = "https://raw.githubusercontent.com/leeguooooo/plugins/main/";
/** use says with this that somebody else installs or upgrades. */
export const BUSY = 75;
const HOME = "https://github.com/leeguooooo/";
const AGAIN_MS = 5_000, PATIENCE_MS = 10 * 60_000, FILM_MAX = 12 * 1024 * 1024, FRESH_MS = 60_000;

type Text = Record<Locale, string>;
type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is Text => isObject(v) && typeof v.en === "string" && Object.keys(v).every((k) => ["zh", "en", "ja", "es"].includes(k));
/** The same with every text in four languages as the one in the user's. */
export function said(v: unknown, l: Locale): unknown {
  if (isText(v)) return v[l] || v.en;
  if (Array.isArray(v)) return v.map((x) => said(x, l));
  return isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, said(x, l)])) : v;
}
const json = (s: string): Obj | null => { try { const v = JSON.parse(s.slice(Math.max(0, s.indexOf("{")))); return isObject(v) ? v : null; } catch { return null; } };
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObject) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Programs that installers put in the usual places are found too: a service has no PATH of a shell. */
export function toolEnv(env: Env): NodeJS.ProcessEnv {
  const home = env.HOME || homedir(), had = (env.PATH ?? "").split(delimiter).filter(Boolean);
  return { ...env, PATH: [...new Set([...had, join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"])].join(delimiter) } as NodeJS.ProcessEnv;
}
function plainRunner(bin: string, env: NodeJS.ProcessEnv, ms: number): CliRun {
  return async (args) => {
    const p = Bun.spawn([bin, ...args], { env, stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: ms });
    const [stdout, stderr, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    return { code, stdout, stderr };
  };
}
const listPath = (env: Env) => join(cacheDir(env), "tools-list.json");
const usePath = (env: Env): string | null => Bun.which("use", { PATH: toolEnv(env).PATH });
export interface ToolDeps {
  /** use, or null where it is not installed. The time is how long it may take. */
  use: (ms: number) => CliRun | null;
  /** Installs use itself, or a newer one. */
  bring: () => Promise<boolean>;
  /** A published file, of the family or of one tool. */
  get: (file: string, repo?: string) => Promise<Obj | null>;
  /** Fetches the short clip of a tool once, and says where it is kept. */
  film: (id: string, url: string) => Promise<string | null>;
  /** Shows the page of the store with the Chrome extension. */
  extension: () => Promise<boolean>;
  /** Opens a session of the user's AI with a task, and says its address. */
  start: (title: string, task: string) => Promise<string | null>;
  /** How such a session stands; null when it is gone. */
  look: (address: string) => { done: boolean; text: string } | null;
  now: () => number;
  wait: (ms: number) => Promise<unknown>;
  /** The list that comes with Shikigami, for a page that was never read here. */
  shipped?: () => Obj;
  /** What the last look found, kept on this computer. */
  kept?: () => Obj | null;
  keep?: (list: Obj) => void;
}
export const toolDeps = (env: Env = process.env, cwd: () => string = () => env.HOME || homedir(), look: ToolDeps["look"] = () => null): ToolDeps => {
  const full = toolEnv(env), runner = (bin: string, ms: number) => ownRunner(bin, full, ms, plainRunner(bin, full, ms));
  return {
    use: (ms) => { const bin = usePath(env); return bin === null ? null : runner(bin, ms); },
    bring: async () => {
      const dir = mkdtempSync(join(tmpdir(), "shikigami-use-"));
      try {
        const got = await fetch(RAW + "install-use.sh", { signal: AbortSignal.timeout(30_000) });
        if (!got.ok) return false;
        writeFileSync(join(dir, "install-use.sh"), await got.text());
        return (await runner("/bin/sh", 180_000)([join(dir, "install-use.sh")])).code === 0 && usePath(env) !== null;
      } catch { return false; } finally { rmSync(dir, { recursive: true, force: true }); }
    },
    get: async (file, repo = "plugins") => { try { const r = await fetch(RAW.replace("/plugins/", "/" + repo + "/") + file, { signal: AbortSignal.timeout(20_000) }); return r.ok ? json(await r.text()) : null; } catch { return null; } },
    film: async (id, url) => {
      const at = join(cacheDir(env), "films", id + "-" + Bun.hash(url).toString(36) + ".gif");
      if (existsSync(at)) return at;
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(60_000) }), b = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
        if (b === null || b.length > FILM_MAX || !b.subarray(0, 4).equals(Buffer.from("GIF8"))) return null;
        mkdirSync(join(at, ".."), { recursive: true });
        writeFileSync(at + ".part", b);
        renameSync(at + ".part", at);
        return at;
      } catch { return null; }
    },
    extension: async () => { const bin = Bun.which("chrome-use", { PATH: full.PATH }); return bin !== null && (await runner(bin, 90_000)(["extension", "install"])).code === 0; },
    start: async (title, task) => {
      const ai = sessionAi(env), r = spawnSync("ocs", ["spawn", cwd(), ...(ai ? ["--host", ai] : []), "--no-report", "--json", "--title", title, "--", task], { env: full, encoding: "utf8", timeout: 60_000 });
      const out = json((r.stdout ?? "").trim().split("\n").at(-1) ?? "");
      return typeof out?.address === "string" && out.started !== false ? out.address : null;
    },
    look, now: Date.now, wait: (ms) => Bun.sleep(ms),
    shipped: () => ({ groups: SHIPPED.groups, tools: SHIPPED.tools.map(({ platforms, ...t }) => ({ ...t, supported: platforms.includes(process.platform + "-" + process.arch) })) }),
    kept: () => { try { const v = JSON.parse(readFileSync(listPath(env), "utf8")); return isObject(v) ? v : null; } catch { return null; } },
    keep: (v) => {
      const at = listPath(env), part = at + "." + process.pid + ".tmp";
      try { mkdirSync(cacheDir(env), { recursive: true }); writeFileSync(part, JSON.stringify(v) + "\n", { mode: 0o600 }); renameSync(part, at); } catch { rmSync(part, { force: true }); }
    },
  };
};

interface Words {
  source: (at: string) => string; brings: string; installs: Record<string, string>; manager: string; sees: string; own: string;
  goes: string; stays: string; yours: string; stops: (what: string) => string;
  kinds: Record<string, string>; kept: Record<string, string>; left: Record<string, string>; uses: Record<string, string>;
  help: (tool: string, id: string, step: string) => string; end: string;
}
const WORDS: Record<Locale, Words> = {
  zh: {
    source: (at) => "来源：" + at, brings: "会装：", manager: "工具管家 use，用来装和更新这些工具", sees: "它能看到：", own: "只能个人研究用，不能商用",
    installs: { command: "一个程序", skill: "一份给 Claude Code 和 Codex 看的用法", extension: "一个 Chrome 扩展，要你在商店里点一下", app: "一个 App", service: "一个后台服务", "phone-app": "手机上的一个小程序" },
    goes: "会移除：", stays: "留在这台电脑上：", yours: "要你自己处理：", stops: (x) => "式神在用它，卸掉以后会停：" + x,
    kinds: { command: "程序", skill: "给 AI 看的用法", plugin: "插件", service: "后台服务", app: "App", files: "程序文件", checkout: "下载的源码", pin: "版本固定记录", "browser-extension": "Chrome 扩展", "phone-app": "手机上的小程序" },
    kept: { settings: "设置", accounts: "账号", vault: "密码库登录", notes: "笔记", profile: "个人资料", chats: "微信数据", flows: "录好的手机操作" },
    left: { "browser-extension": "Chrome 扩展，到 Chrome 的扩展页里移除", "phone-app": "手机上的小程序，在手机上删" },
    uses: { douyin: "抖音", mail: "邮件", wechat: "微信", wecom: "企业微信", sessions: "会话之间传话和叫醒" },
    help: (tool, id, step) => "我刚装了「" + tool + "」（" + id + "），还差一步才能用：" + step + "。请先运行 use doctor --ready --json " + id + " 看差什么，再读它的 skill，带我一步一步弄好。要我填密码、验证码或扫码时停下来让我自己来，不要让我把密码发给你。弄好以后再查一次，告诉我能不能用了。",
    end: "\n\n做完以后，最后一行单独写：[ocs-status: done] 加一句话的结果。",
  },
  en: {
    source: (at) => "Source: " + at, brings: "Installs:", manager: "use, the program that installs and updates these tools", sees: "It can see:", own: "For personal research only, not for commercial use",
    installs: { command: "a program", skill: "instructions for Claude Code and Codex", extension: "a Chrome extension, which you add in the store", app: "an app", service: "a background service", "phone-app": "a helper app on the phone" },
    goes: "Will be removed:", stays: "Stays on this computer:", yours: "Left for you:", stops: (x) => "Shikigami uses it. Without it these stop: " + x,
    kinds: { command: "program", skill: "instructions for the AI", plugin: "plugin", service: "background service", app: "app", files: "program files", checkout: "downloaded source", pin: "pinned version", "browser-extension": "Chrome extension", "phone-app": "app on the phone" },
    kept: { settings: "settings", accounts: "accounts", vault: "vault login", notes: "notes", profile: "personal details", chats: "WeChat data", flows: "saved phone steps" },
    left: { "browser-extension": "the Chrome extension: remove it on Chrome's extensions page", "phone-app": "the helper app on the phone: delete it there" },
    uses: { douyin: "Douyin", mail: "mail", wechat: "WeChat", wecom: "WeCom", sessions: "messages between sessions" },
    help: (tool, id, step) => "I just installed \"" + tool + "\" (" + id + "). One step is missing before it works: " + step + ". First run use doctor --ready --json " + id + " to see what is missing, then read its skill and take me through it step by step. When a password, a code or a scan is needed, stop and let me do it; never ask me to send you a password. Check again at the end and tell me whether it works.",
    end: "\n\nWhen you are done, write a last line of its own: [ocs-status: done] and the result in one sentence.",
  },
  ja: {
    source: (at) => "入手元：" + at, brings: "入るもの：", manager: "これらのツールを入れて更新する use", sees: "見られるもの：", own: "個人の研究用途のみ。商用利用はできません",
    installs: { command: "プログラム", skill: "Claude Code と Codex 向けの使い方", extension: "Chrome 拡張機能（ストアで追加します）", app: "アプリ", service: "バックグラウンドのサービス", "phone-app": "スマホ側の補助アプリ" },
    goes: "削除するもの：", stays: "このパソコンに残るもの：", yours: "ご自分で行うこと：", stops: (x) => "式神が使っています。削除すると止まるもの：" + x,
    kinds: { command: "プログラム", skill: "AI 向けの使い方", plugin: "プラグイン", service: "バックグラウンドのサービス", app: "アプリ", files: "プログラムのファイル", checkout: "ダウンロードしたソース", pin: "固定したバージョン", "browser-extension": "Chrome 拡張機能", "phone-app": "スマホのアプリ" },
    kept: { settings: "設定", accounts: "アカウント", vault: "保管庫のログイン", notes: "メモ", profile: "個人情報", chats: "WeChat のデータ", flows: "保存したスマホの操作" },
    left: { "browser-extension": "Chrome 拡張機能：Chrome の拡張機能ページで削除してください", "phone-app": "スマホの補助アプリ：スマホで削除してください" },
    uses: { douyin: "抖音", mail: "メール", wechat: "WeChat", wecom: "WeCom", sessions: "セッション間の連絡" },
    help: (tool, id, step) => "「" + tool + "」（" + id + "）を入れました。使うにはあと一つ必要です：" + step + "。まず use doctor --ready --json " + id + " で足りないものを確かめ、skill を読んで、順番に案内してください。パスワード、確認コード、読み取りが必要なときは止まって私に任せてください。パスワードを送るよう求めないでください。最後にもう一度確かめて、使えるかどうか教えてください。",
    end: "\n\n終わったら、最後の行に [ocs-status: done] と結果を一文で書いてください。",
  },
  es: {
    source: (at) => "Origen: " + at, brings: "Instala:", manager: "use, el programa que instala y actualiza estas herramientas", sees: "Puede ver:", own: "Solo para investigación personal, no para uso comercial",
    installs: { command: "un programa", skill: "instrucciones para Claude Code y Codex", extension: "una extensión de Chrome, que añades en la tienda", app: "una app", service: "un servicio en segundo plano", "phone-app": "una app auxiliar en el móvil" },
    goes: "Se quitará:", stays: "Se queda en este equipo:", yours: "Te queda a ti:", stops: (x) => "Shikigami la usa. Sin ella dejan de funcionar: " + x,
    kinds: { command: "programa", skill: "instrucciones para la IA", plugin: "complemento", service: "servicio en segundo plano", app: "app", files: "archivos del programa", checkout: "código descargado", pin: "versión fijada", "browser-extension": "extensión de Chrome", "phone-app": "app en el móvil" },
    kept: { settings: "ajustes", accounts: "cuentas", vault: "sesión de la bóveda", notes: "notas", profile: "datos personales", chats: "datos de WeChat", flows: "pasos guardados del móvil" },
    left: { "browser-extension": "la extensión de Chrome: quítala en la página de extensiones", "phone-app": "la app auxiliar del móvil: bórrala allí" },
    uses: { douyin: "Douyin", mail: "el correo", wechat: "WeChat", wecom: "WeCom", sessions: "los mensajes entre sesiones" },
    help: (tool, id, step) => "Acabo de instalar «" + tool + "» (" + id + "). Falta un paso para poder usarla: " + step + ". Primero ejecuta use doctor --ready --json " + id + " para ver qué falta, luego lee su skill y guíame paso a paso. Cuando haga falta una contraseña, un código o escanear algo, para y déjame hacerlo; nunca me pidas que te envíe una contraseña. Al final compruébalo otra vez y dime si funciona.",
    end: "\n\nAl terminar, escribe una última línea aparte: [ocs-status: done] y el resultado en una frase.",
  },
};
/** What is said of a step to the AI that helps with it. The app has its own words for the user. */
const lines = (head: string, items: string[]): string => (items.length === 0 ? "" : head + "\n" + [...new Set(items)].map((x) => "· " + x).join("\n"));

type Ended = "gone" | "failed" | undefined;
export type Asks = { name: string; detail?: string; do: () => Promise<Ended> };
type Job = { id: string; doing: "install" | "upgrade" | "remove" | "open"; waits?: true };
interface Try { id: string; say: string; state: "starts" | "works" | "done" | "failed"; text: string; address: string }

export class Tools {
  private shown: Obj[] = [];
  private groups: Obj[] = [];
  private ready = new Map<string, Obj>();
  private pages = new Map<string, unknown>();
  private asked = false;
  private read = 0;
  private reading: Promise<void> | undefined;
  private job: Job | undefined;
  private tried: Try | undefined;
  /** list: no list of tools could be had. Others name the job that did not work, with the tool. */
  private trouble: { what: "list" | Job["doing"]; id?: string } | undefined;
  /** Whether anything here says what is installed: false while only the list that came along shows. */
  private known = false;
  changed: () => void = () => {};

  constructor(private deps: ToolDeps, private uses: () => Record<string, string[]> = () => ({})) {
    const was = deps.kept?.(), old = this.take(was);
    if (old) { this.known = true; for (const r of list(was!.ready)) this.ready.set(str(r.name), r); }
    else this.take(deps.shipped?.());
  }
  /** Names go to a command, and nothing but the family's own is ever installed from here. */
  private take(v: Obj | null | undefined): boolean {
    const tools = list(v?.tools).filter((t) => /^[a-z][a-z0-9-]{1,40}$/.test(str(t.name)) && !(t.source !== undefined && !str(t.source).startsWith(HOME)));
    if (tools.length === 0) return false;
    this.shown = tools; this.groups = list(v!.groups);
    return true;
  }
  private keep(): void { this.deps.keep?.({ groups: this.groups, tools: this.shown, ready: [...this.ready.values()] }); }
  /** Reads the list before anybody opens the page, unless that was done lately. */
  async warm(): Promise<void> { if (this.read === 0 && !this.job) await this.look(); }

  // ---- what there is ----

  private async say(args: string[], ms: number): Promise<{ code: number | null; out: Obj | null }> {
    const run = this.deps.use(ms);
    if (run === null) return { code: null, out: null };
    const r = await run(args).catch(() => ({ code: null, stdout: "" }));
    return { code: r.code, out: json(r.stdout) };
  }
  /** One look at a time, and whoever asks meanwhile gets the same one. */
  private look(): Promise<void> {
    return (this.reading ??= this.lookNow().finally(() => { this.reading = undefined; this.changed(); }));
  }
  private async lookNow(): Promise<void> {
    let { out } = await this.say(["catalog", "--json"], 60_000);
    if (list(out?.tools).length === 0) {
      // No use here, or one from before it had a list: the published one, with nothing installed as far as is known.
      const [show, all] = await Promise.all([this.deps.get("showcase.json"), this.deps.get("catalog.json")]);
      const more = new Map(list(all?.plugins).map((p) => [p.name, p]));
      out = show && { groups: show.groups, tools: list(show.tools).map((t) => ({ ...t, installed: false, version: more.get(t.name)?.version, ...(more.get(t.name)?.commercial === false ? { commercial: false } : {}) })) };
    }
    if (!this.take(out)) {
      if (this.shown.length === 0) { this.trouble = { what: "list" }; return; }
      // No new list. What is installed can be told all the same.
      await this.check(this.shown.map((t) => str(t.name)));
      this.known = true;
      return;
    }
    if (this.trouble?.what === "list") this.trouble = undefined;
    this.known = true; this.read = this.deps.now();
    for (const t of this.shown) if (t.installed !== true) this.ready.delete(str(t.name));
    await this.check(this.shown.filter((t) => t.installed === true).map((t) => str(t.name)));
    this.keep();
  }
  /** How one tool stands now, before something is done to it: what shows may be from the last time. */
  private async fresh(t: Obj): Promise<void> {
    if (this.deps.use(1) === null) return;
    await this.check([str(t.name)]);
    const r = this.ready.get(str(t.name));
    if (r) t.installed = r.installed === true;
  }
  /** Whether these can be used now, and what is missing. */
  private async check(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    this.changed(); // the list shows while they are asked
    const { out } = await this.say(["doctor", "--ready", "--json", ...ids], 90_000);
    for (const r of list(out?.readiness)) this.ready.set(str(r.name), r);
  }

  private state(t: Obj): string {
    const r = this.ready.get(str(t.name));
    // Only the list that came along, or one that says nothing of this computer.
    if (!r && t.installed === undefined) return this.known ? "unclear" : "looking";
    if (r ? r.installed !== true : t.installed !== true) return "none";
    return !r ? "looking" : r.ready === true ? "ready" : r.ready === false ? "step" : "unclear";
  }
  view(l: Locale): object {
    if (this.tried && (this.tried.state === "works")) {
      const at = this.deps.look(this.tried.address);
      if (at) { this.tried.text = at.text || this.tried.text; if (at.done) this.tried.state = "done"; }
    }
    const uses = this.uses(), { address, ...tried } = this.tried ?? { address: "" };
    return {
      asked: this.asked, looking: this.reading !== undefined, ...(this.trouble ? { trouble: this.trouble } : {}), ...(this.job ? { job: this.job } : {}),
      groups: said(this.groups, l),
      items: this.shown.map((t) => {
        const id = str(t.name), r = this.ready.get(id), state = this.state(t), have = str(r?.version), latest = str(t.version), page = this.pages.get(id);
        const a = parseVersion(have), b = parseVersion(latest);
        return { ...(said({ group: t.group, title: t.title, line: t.line, icon: t.icon, colors: t.colors, needs: t.needs, sees: t.sees ?? [], asks: t.asks ?? [], installs: t.installs ?? [] }, l) as Obj),
          id, state, ...(state === "step" ? { step: str(r?.step) } : {}), ...(have ? { version: have } : {}), latest, ...(a && b && compareVersions(a, b) < 0 ? { behind: true } : {}),
          source: str(t.source) || HOME + id, sensitive: t.sensitive === true, unsupported: t.supported === false, lacking: t.lacking ?? [], personal: t.commercial === false,
          ...(state !== "none" && uses[id]?.length ? { uses: uses[id] } : {}), ...(page ? { page: said(page, l) } : {}) };
      }),
      ...(this.tried ? { tried: { ...tried, ...(address ? { session: address } : {}) } } : {}),
    };
  }

  // ---- what the user presses ----

  async act(verb: string, id: string, text: string, l: Locale): Promise<Ended | Asks> {
    const w = WORDS[l];
    if (verb === "tl-list") {
      const first = !this.asked;
      this.asked = true;
      if (first || this.trouble?.what === "list" || this.deps.now() - this.read > FRESH_MS) void this.look();
      return undefined;
    }
    if (verb === "tl-calm") { this.trouble = undefined; return undefined; }
    if (verb === "tl-end") { this.tried = undefined; return undefined; }
    const t = this.shown.find((x) => x.name === id);
    if (!t) return "gone";
    const title = str(said(t.title, l));
    if (verb === "tl-look") {
      if (!this.pages.has(id)) void this.readPage(id);
      return undefined;
    }
    if (verb === "tl-try") {
      const p = this.pages.get(id), one = list(isObject(p) ? p.tries : [])[Number(text)], say = str(said(one?.say, l));
      if (!say || this.state(t) !== "ready") return "gone";
      return { name: say, do: async () => { this.open(id, say, title, say + w.end); return undefined; } };
    }
    if (this.job) return "failed"; // the page has no button for it then
    if (["tl-install", "tl-remove", "tl-upgrade", "tl-fix"].includes(verb)) {
      const was = this.state(t);
      await this.fresh(t);
      if (this.job) return "failed"; // another press meanwhile
      if (this.state(t) !== was) this.changed();
    }
    if (verb === "tl-install") {
      if (this.state(t) !== "none" || t.supported === false) return "gone";
      const sees = [...(said(t.sees ?? [], l) as string[])], needs = str(said(t.needs, l));
      const detail = [w.source(str(t.source) || HOME + id),
        lines(w.brings, [...(this.deps.use(1) === null ? [w.manager] : []), ...(Array.isArray(t.installs) ? t.installs : []).map((k) => w.installs[str(k)] ?? str(k))]),
        lines(w.sees, sees), needs, t.commercial === false && w.own].filter(Boolean).join("\n\n");
      return { name: title, detail, do: async () => { void this.work({ id, doing: "install" }, ["install", id, "--agents", "--json"]); return undefined; } };
    }
    if (this.state(t) === "none") return "gone";
    if (verb === "tl-upgrade") { void this.work({ id, doing: "upgrade" }, ["upgrade", id, "--json"]); return undefined; }
    if (verb === "tl-fix") {
      const step = str(this.ready.get(id)?.step);
      if (!step) return "gone";
      if (id === "chrome-use" && step === "extension") { void this.show(id); return undefined; }
      return (await this.deps.start(title, w.help(title, id, step))) === null ? "failed" : undefined;
    }
    if (verb === "tl-remove") {
      const { code, out } = await this.say(["uninstall", id, "--dry-run", "--json"], 80_000);
      if (code !== 0 || out === null) return "failed";
      const home = homedir(), at = (x: Obj) => { const p = str(x.path); return p === "" ? str(x.id) : p.startsWith(home + "/") ? "~" + p.slice(home.length) : p; };
      const row = (names: Record<string, string>) => (x: Obj) => (names[str(x.kind)] ?? str(x.kind)) + "  " + at(x), uses = this.uses()[id] ?? [];
      const detail = [uses.length > 0 && w.stops(uses.map((u) => w.uses[u] ?? u).join(l === "zh" || l === "ja" ? "、" : ", ")), lines(w.goes, list(out.items).map(row(w.kinds))), lines(w.stays, list(out.keep).map(row(w.kept))),
        lines(w.yours, list(out.manual).map((x) => w.left[str(x.kind)] ?? row(w.kinds)(x)))].filter(Boolean).join("\n\n");
      return { name: title, detail, do: async () => { void this.work({ id, doing: "remove" }, ["uninstall", id, "--yes", "--json"]); return undefined; } };
    }
    return "gone";
  }

  /** The longer page of a tool, and then its clip: only once somebody opens it, and only from the tool's own repository. */
  private async readPage(id: string): Promise<void> {
    const { out } = await this.say(["catalog", id, "--json"], 60_000), one = list(out?.tools)[0];
    // Without use, or with an old one, the page is read where the tool publishes it: this is when it is needed most.
    const repo = str(this.shown.find((t) => t.name === id)?.source).slice(HOME.length) || id;
    const p = one ? one.page : /^[\w-]+$/.test(repo) ? await this.deps.get("use-page.json", repo) : null, page = isObject(p) ? p : {}, url = str(isObject(page.clip) ? page.clip.url : "");
    this.pages.set(id, page); this.changed();
    const film = url.startsWith(HOME + id + "/") || url.startsWith("https://raw.githubusercontent.com/leeguooooo/" + id + "/") ? await this.deps.film(id, url) : null;
    if (film) { this.pages.set(id, { ...page, film }); this.changed(); }
  }
  private async show(id: string): Promise<void> {
    this.job = { id, doing: "open" }; this.trouble = undefined; this.changed();
    if (!(await this.deps.extension())) this.trouble = { what: "open", id };
    this.job = undefined;
    await this.check([id]);
    this.changed();
  }
  /** One at a time. While something else installs it waits, and says so. */
  private async work(job: Job, args: string[]): Promise<void> {
    this.job = job; this.trouble = undefined; this.changed();
    let ok = false;
    try {
      // use brings what the family needs. One without a list is too old for --agents and uninstall as well.
      const able = this.deps.use(1) !== null && (await this.say(["catalog", "--help"], 15_000)).code === 0;
      if (able || (await this.deps.bring())) {
        const until = this.deps.now() + PATIENCE_MS;
        for (;;) {
          const { code, out } = await this.say(args, 9 * 60_000);
          if (code !== BUSY || this.deps.now() >= until) { ok = code === 0 && out !== null; break; }
          job.waits = true; this.changed();
          await this.deps.wait(AGAIN_MS);
        }
      }
      delete job.waits;
      this.ready.delete(job.id);
      const { out } = await this.say(["doctor", "--ready", "--json", job.id], 90_000);
      for (const r of list(out?.readiness)) this.ready.set(str(r.name), r);
      const there = this.ready.get(job.id)?.installed === true, t = this.shown.find((x) => x.name === job.id);
      if (t) t.installed = there;
      // An install that ended well and left nothing did not work, whatever it said.
      if (job.doing === "remove" ? there : !there) ok = false;
    } catch { ok = false; }
    this.keep();
    if (!ok) this.trouble = { what: job.doing, id: job.id };
    if (this.job === job) this.job = undefined;
    this.changed();
  }
  private open(id: string, say: string, title: string, task: string): void {
    const now: Try = (this.tried = { id, say, state: "starts", text: "", address: "" });
    void this.deps.start(title, task).catch(() => null).then((address) => { now.state = address === null ? "failed" : "works"; now.address = address ?? ""; this.changed(); });
  }
}

// ---- kept up to date with Shikigami --------------------------------------------------------------------------------

type Note = { at?: number; off?: boolean };
const notePath = (env: Env) => join(cacheDir(env), "tools.json");
const readNote = (env: Env): Note => { try { const v = JSON.parse(readFileSync(notePath(env), "utf8")); return isObject(v) ? v : {}; } catch { return {}; } };
function note(env: Env, change: Note) {
  mkdirSync(cacheDir(env), { recursive: true });
  const next = notePath(env) + "." + process.pid + ".tmp";
  writeFileSync(next, JSON.stringify({ ...readNote(env), ...change }) + "\n");
  renameSync(next, notePath(env));
}
/** One switch for Shikigami and the tools: on, they are upgraded once a day; off, they do not update themselves either. Whoever
 * set up use's own schedule keeps it as it is. Called by the process that looks for a new Shikigami. */
export async function keepTools(env: Env = process.env, deps: Pick<ToolDeps, "use" | "now"> = toolDeps(env), busy = () => working(env)): Promise<"none" | "theirs" | "off" | "rests" | "busy" | "done"> {
  if (env.CI || env.USE_NO_AUTOUPDATE || env.USE_NO_UPDATE_CHECK) return "none";
  const run = deps.use(20 * 60_000);
  if (run === null) return "none";
  const say = async (...args: string[]) => { const r = await run(args); return { code: r.code, out: json(r.stdout) }; };
  const now = await say("auto", "status", "--json");
  if (now.code !== 0 || !isObject(now.out?.config)) return "none";
  if (now.out.config.enabled === true) return "theirs";
  const was = readNote(env);
  if (!autoUpdates(env)) {
    // Off is only noted as ours when it was on: a user who turned the tools off by hand finds them off later too.
    if (now.out.members === true && (await say("auto", "disable", "--members", "--json")).code === 0) note(env, { off: true });
    return "off";
  }
  if (was.off) { if ((await say("auto", "enable", "--members", "--json")).code === 0) note(env, { off: false }); }
  else if (now.out.members === false) return "off";
  if (deps.now() - (was.at ?? 0) < 24 * 3_600_000 && (was.at ?? 0) <= deps.now()) return "rests";
  if (busy()) return "busy"; // on-call may be reading or sending with one of them
  const have = list((await say("status", "--json")).out?.clis).map((c) => str(c.name)).filter((n) => n && !["shikigami", "lark-use", "lark-cli-ext"].includes(n));
  if (have.length > 0 && (await say("upgrade", ...have, "--json")).code === BUSY) return "busy"; // with the next look, in an hour
  note(env, { at: deps.now() });
  return "done";
}
