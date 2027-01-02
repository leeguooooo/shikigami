// `oncall signin <browser session> --why '<…>'`: a session is at a sign-in page and has the user's password manager sign in
// there, if the user agreed to that (site-grants.ts). The page and the login are read from chrome-use, not from the session.
import { createHash } from "node:crypto";
import { chromeRunner, chromeUsePath, answer, isObject, type Json } from "../chrome.ts";
import type { CliRun } from "../types.ts";
import { localeOf, type Locale } from "../../i18n.ts";
import { all, ask, decide, save, type Ask } from "./oncall-ask.ts";
import { projectKey } from "./duty.ts";
import { projectHere } from "../../sessions/folder.ts";
import { entries, guarded, key, heldUntil, isSite, mayEnter, ONCE_MS, withBrowser, type Manager, type Result, type Site } from "./site-grants.ts";
import type { Desk } from "./oncall.ts";
import { secretive } from "../../secretive.ts";
import { programPath } from "../../program-path.ts";
import { ready } from "../../keep-tools.ts";
import { shortSaid } from "../../tool-needs.ts";

export const USAGE = "signin <browser session of chrome-use> --why '<what you need it for, at most 200 characters>' [--item <id>] [--project <name>]";
const WHY = 200, FLAG: Record<Manager, string> = { bitwarden: "--bwu", "1password": "--1password" }, CALLED: Record<Manager, string> = { bitwarden: "Bitwarden", "1password": "1Password" };

/** What the user reads. The host first, as that is what they go by. */
export const siteWords: Record<Locale, { text: (s: Site, project: string, why: string) => string; title: string; how: string; money: string; /** A project that only the session names. */ said: (p: string) => string; first: (host: string) => string; undo: string }> = {
  zh: {
    first: (h) => "第一次登录 " + h, undo: "在「设置 > 信任和规则 > 正在生效的许可」里收回",
    title: "🔑 会话想登录一个网站", how: "在 Mac 的式神 App 里打开这条，用触控 ID 或密码同意。在聊天里回复不算同意，回 👎 算不同意。",
    text: (s, p, why) => "登录 " + s.host + (s.frame ? "（登录框在 " + s.frame + "）" : "") + "\n项目：" + (p || "没有") + "\n账号：" + s.name + "（" + CALLED[s.manager] + "）\n会话说：" + why,
    money: "跟钱或密码有关的网站，每次都要问你。", said: (p) => p + "（会话自己说的，只能同意这一次）",
  },
  en: {
    first: (h) => "Signed in to " + h + " for the first time", undo: "take it back under Settings > Trust and rules > In force now",
    title: "🔑 A session wants to sign in to a website", how: "Open this in the Shikigami app on your Mac and agree with Touch ID or your password. A reply here is no yes; 👎 is a no.",
    text: (s, p, why) => "Sign in to " + s.host + (s.frame ? " (the form is on " + s.frame + ")" : "") + "\nProject: " + (p || "none") + "\nAccount: " + s.name + " (" + CALLED[s.manager] + ")\nThe session says: " + why,
    money: "You are asked each time for sites with money or passwords.", said: (p) => p + " (only the session says so, so you can agree for this time alone)",
  },
  ja: {
    first: (h) => h + " に初めてログイン", undo: "「設定 > 信頼とルール > 有効な許可」で取り消せます",
    title: "🔑 セッションがウェブサイトにログインしようとしています", how: "Mac の Shikigami アプリで開き、Touch ID かパスワードで承認してください。ここへの返信は承認になりません。👎 は却下です。",
    text: (s, p, why) => s.host + " にログイン" + (s.frame ? "（フォームは " + s.frame + "）" : "") + "\nプロジェクト：" + (p || "なし") + "\nアカウント：" + s.name + "（" + CALLED[s.manager] + "）\nセッションの説明：" + why,
    money: "お金やパスワードに関わるサイトは毎回確認します。", said: (p) => p + "（セッションの申告のみ。今回限りの承認になります）",
  },
  es: {
    first: (h) => "Primer inicio de sesión en " + h, undo: "retíralo en Ajustes > Confianza y reglas > Permisos en vigor",
    title: "🔑 Una sesión quiere iniciar sesión en un sitio web", how: "Ábrelo en la app Shikigami del Mac y acepta con Touch ID o la contraseña. Responder aquí no vale como sí; 👎 es un no.",
    text: (s, p, why) => "Iniciar sesión en " + s.host + (s.frame ? " (el formulario está en " + s.frame + ")" : "") + "\nProyecto: " + (p || "ninguno") + "\nCuenta: " + s.name + " (" + CALLED[s.manager] + ")\nLa sesión dice: " + why,
    money: "En sitios con dinero o contraseñas se te pregunta cada vez.", said: (p) => p + " (solo lo dice la sesión, así que vale solo esta vez)",
  },
};

/** What chrome-use says about the page: the origin, that of the frame of the form, and which login it would use. Nothing secret is in it. */
export type Page = { state: "person"; origin: string; host: string; frame?: string } | { state: "form"; site: Site; origin: string; frame?: string } | { state: "in" } | { state: "several"; items: { id: string; name: string }[] } | { state: "failed"; why: string };
const text = (v: unknown, most: number): string => (typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim().slice(0, most) : "");
/** An origin as people know it: https goes without saying. */
const place = (origin: unknown): string => {
  if (typeof origin !== "string" || !/^https?:\/\//.test(origin) || URL.parse(origin)?.origin !== origin) return "";
  return origin.startsWith("https://") ? origin.slice(8) : origin;
};
// Some replies omit location. If supplied, both the origin and final URL must agree.
const matchesLocation = (d: Json, origin: string): boolean =>
  (d.origin === undefined || d.origin === origin) &&
  (d.url === undefined || (typeof d.url === "string" && URL.parse(d.url)?.origin === origin));

const missing = (tool: string) => tool + " is not installed. Open Shikigami > Tools, install and set up " + tool + ", then retry. Never share passwords or codes.";

export async function look(run: CliRun, session: string, manager: Manager, item?: string, expected?: string): Promise<Page> {
  const r = await run(["--session", session, "--json", "auth", "login", FLAG[manager], "--check", ...(expected ? ["--origin", expected] : []), ...(item ? ["--item", item] : [])]);
  if (r.code === 127) return { state: "failed", why: missing("chrome-use") };
  const got = answer(r), d = got.data;
  // One that is older than "site-signin" in tool-needs.ts does not know --check, refuses it and has not touched the page.
  if (got.success !== true && text(got.error, 300).includes("'--check'")) return { state: "failed", why: "chrome-use on this Mac is too old for this. Tell the user: update it on the Tools page of Shikigami, then this works. Everything else they agree to does not need it" };
  if (r.code !== 0 || got.success !== true || !isObject(d)) return { state: "failed", why: got.error === "no page is open" ? got.error : "chrome-use cannot confirm the sign-in page" };
  if (expected && d.origin !== undefined && d.origin !== expected) return { state: "failed", why: "the original site is no longer open" };
  if (d.needs) {
    const host = place(d.origin), frame = d.frame ? place(d.frame) : "";
    if (expected || typeof d.origin !== "string" || !host || (d.frame && !frame) || !matchesLocation(d, d.origin))
      return { state: "failed", why: "manual verification is still required. Never request a code" };
    return { state: "person", origin: d.origin, host, ...(frame ? { frame } : {}) };
  }
  if (Array.isArray(d.candidates)) return { state: "several", items: d.candidates.filter(isObject).map((c: Json) => ({ id: text(c.id, 100), name: text(c.name, 80) })).filter((c) => c.id !== "").slice(0, 20) };
  if (d.confirmation_required === true) return { state: "failed", why: "chrome-use asks the user first whether it may work on this site, in its side panel" };
  if (d.alreadySignedIn === true) {
    // chrome-use may return only the final URL on pages with no form. Check
    // that final location as well as the origin supplied before navigation.
    if (expected && ((d.url === undefined && d.origin === undefined) || !matchesLocation(d, expected)))
      return { state: "failed", why: "the original site could not be confirmed" };
    return { state: "in" };
  }
  const site = { host: place(d.origin), ...(d.frame ? { frame: place(d.frame) } : {}), manager, item: text(d.item, 100), name: text(d.name, 80) };
  return isSite(site) && typeof d.origin === "string" && matchesLocation(d, d.origin) ? { state: "form", site, origin: d.origin, ...(typeof d.frame === "string" && d.frame ? { frame: d.frame } : {}) } : { state: "failed", why: "chrome-use did not say which site this is" };
}
const WRONG = /passw|passcode|credential|incorrect|wrong|invalid|密码|密碼|パスワード|contraseña|clave/i;
/** Has chrome-use sign in, only at that origin and with that login. */
export async function enter(run: CliRun, session: string, site: Site, origin: string, frame?: string): Promise<{ result: Result; why?: string }> {
  const r = await run(["--session", session, "--json", "auth", "login", FLAG[site.manager], "--item", site.item, "--origin", origin, ...(frame ? ["--frame", frame] : [])]), got = answer(r), d = got.data;
  if (r.code === 0 && got.success === true && isObject(d)) {
    if (!matchesLocation(d, origin)) return { result: "unsure", why: "the sign-in was not confirmed" };
    if (d.needs) return { result: "person" };
    if (d.signedIn === true || d.alreadySignedIn === true) return { result: "in" };
  }
  // "Try again later" is no wrong password: the user's yes stays then. What chrome-use advises after it is not for now.
  const all = text(got.error, 600), says = /the page says: "([^"]*)"/i.exec(all)?.[1] ?? "";
  return { result: WRONG.test(says) ? "wrong" : "unsure", why: "the sign-in was not confirmed" };
}

// Do not relay page text, a challenge value, or a vault item to the phone.
const verifyWords: Record<Locale, (site: string, why: string) => string> = {
  zh: (site, why) => site + " 还需要本人验证。" + why + "。请在原网页或验证器里操作，完成后再确认。不要在这里发送密码或验证码。",
  en: (site, why) => site + " still needs your verification for " + why + ". Verify on the original page or in your authenticator, then confirm here. Never send passwords or codes here.",
  ja: (site, why) => site + " で本人確認が必要です（" + why + "）。元のページか認証アプリで済ませてから確認してください。ここにパスワードやコードを送らないでください。",
  es: (site, why) => site + " requiere que verifiques tu identidad para " + why + ". Hazlo en la página original o en la aplicación de autenticación y confirma aquí. No envíes contraseñas ni códigos.",
};
// Apply the same filter before the initial grant request is recorded, too.
function purpose(l: Locale, why: string): string {
  const plain = why.normalize("NFKC").replace(/\p{Cf}/gu, "");
  return secretive(plain) || /(?:\p{N}[\s.-]*){4}|https?:\/\/|認証コード|確認コード|驗證碼|contraseña|código|verification code/iu.test(plain)
    ? { zh: "继续当前任务", en: "the current task", ja: "現在の作業", es: "la tarea actual" }[l] : plain;
}

const sameDay = (a: number, b: number): boolean => new Date(a).toDateString() === new Date(b).toDateString();
/** They said no to this today. */
export const refused = (desk: Desk, project: string, site: Site, at: number): boolean => all(desk).some((a: Ask) => a.site?.at.host === site.host && projectKey(a.site.project) === projectKey(project) && a.state === "no" && sameDay(a.decided ?? 0, at));

// Use the same lifetime as a one-time grant, measured from the challenge.
// Polling may be offline. A late confirmation must never restart the timer.
function pendingVerification(desk: Desk, tab: string, at: number): Ask | undefined {
  return desk.db.transaction(() => {
    let pending: Ask | undefined;
    for (const a of all(desk)) {
      if (a.verification?.tab !== tab || a.verification.checked) continue;
      const deadline = a.at + ONCE_MS;
      if (a.state === "open" && at >= deadline) {
        decide(desk, a.id, "expired", undefined, undefined, deadline);
        if (sameDay(deadline, at)) return { ...a, state: "expired" as const };
      } else if ((a.state === "open" || a.state === "yes") && at < deadline) {
        pending ??= a;
      } else if (sameDay(a.decided ?? a.at, at) || (a.state === "yes" && sameDay(deadline, at))) {
        return a; // A refusal or expiry takes precedence over legacy duplicates.
      }
    }
    return pending;
  }).immediate();
}

type Around = { /** The project of the session's folder, "" for none. */ here?: string; run?: CliRun; now?: () => number; wait?: (ms: number) => Promise<unknown>; print?: (s: string) => void; manager?: Manager; installed?: (tool: string) => boolean };
export async function signin(desk: Desk, args: string[], session: () => string, around: Around = {}): Promise<void> {
  const rest = [...args], value = (f: string): string | undefined => { const i = rest.indexOf(f); if (i < 0) return undefined; const [, v] = rest.splice(i, 2); if (v === undefined || v.startsWith("--")) throw Error(USAGE); return v; };
  const reason = value("--why")?.replace(/\s+/g, " ").trim() ?? "", item = value("--item"), named = value("--project"), now = around.now ?? Date.now, print = around.print ?? console.log;
  if (rest.length !== 1 || rest[0]!.startsWith("-") || reason === "" || [...reason].length > WHY) throw Error(USAGE);
  // What the user allowed for a project is for sessions in its folder. One that only says a project gets a yes for this time at most.
  const me = session(), project = (around.here ?? projectHere(me)).slice(0, 80), said = project === "" ? (named ?? "").replace(/\s+/g, " ").trim().slice(0, 80) : "";
  if (named !== undefined && project !== "" && key(desk, named) !== key(desk, project)) throw Error("Not signed in: this session was opened in the project " + project + ", not in " + named.slice(0, 80) + ". Leave --project out");
  const manager = around.manager ?? (process.env.AGENT_BROWSER_AUTO_LOGIN?.toLowerCase() === "1password" ? "1password" : "bitwarden");
  const l = localeOf(desk.get("locale")), why = purpose(l, reason);
  // Bind retries to the browser session, independent of language, purpose and vault selection.
  const browser = rest[0]!, tab = createHash("sha256").update(browser).digest("hex");
  return withBrowser(desk, tab, now, attempt);

  async function attempt(active: () => void): Promise<void> {
    const previous = pendingVerification(desk, tab, now());
    if (previous) {
      if (previous.state !== "open" && (previous.state !== "yes" || now() >= previous.at + ONCE_MS))
        throw Error("Verification declined or expired. Do not sign in again today.");
      if (previous.owner !== me) throw Error("Another session is verifying this browser. Only the original session can check it. Do not submit the form again.");
      if (previous.state === "open") throw Error("Not signed in yet: waits for the user (" + previous.id + "). Do not submit the form again or request a code.");
    }
    const bin = around.run ? "" : chromeUsePath(process.env, "OCS_CHROME_USE_CLI");
    if (bin === null) throw Error(missing("chrome-use"));
    const installed = around.installed ?? ((name: string) => !!around.run || programPath(process.env, name) !== null);
    if (manager === "bitwarden" && !installed("bitwarden-use") && !installed("bwu")) throw Error(missing("bitwarden-use"));
    if (!around.run) { const old = await ready("site-signin"); if (old) throw Error("Not signed in, and the page was not touched. " + shortSaid(old, localeOf(desk.get("locale")), old.tool === "bitwarden-use" ? "site-vault" : "site-signin")); }
    const cli = around.run ?? chromeRunner(bin, process.env);
    const run: CliRun = async args => {
      active();
      let result;
      try { result = await cli(args); }
      catch { throw Error("The browser did not respond. Check the original page before continuing."); }
      active();
      return result;
    };
    if (previous?.verification) {
      const origin = previous.verification.origin;
      if (!place(origin)) throw Error("The original site could not be confirmed.");
      if (now() >= previous.at + ONCE_MS) throw Error("Verification expired. Do not sign in again today.");
      const check = await look(run, browser, manager, item, origin);
      if (check.state !== "in") throw Error("Sign-in not confirmed on the original site. Leave the page open. Do not submit the form again or request a code.");
      desk.db.transaction(() => {
        const current = desk.get<Ask>("ask:" + previous.id);
        if (current?.state !== "yes" || current.owner !== me || current.verification?.tab !== tab ||
            current.verification.origin !== origin || current.verification.checked ||
            current.at !== previous.at || now() >= current.at + ONCE_MS)
          throw Error("Verification is no longer active.");
        save(desk, { ...current, verification: { ...current.verification, checked: true } });
      }).immediate();
      return print("The browser reports no sign-in form on the original site. Check access before continuing.");
    }
    const page = await look(run, browser, manager, item);
    if (page.state === "failed") throw Error("Not signed in: " + page.why);
    if (page.state === "in") return print("No sign-in form was found. Check access on the original page before continuing.");
    if (page.state === "several") throw Error("Not signed in: there are several logins for this site. Ask the user which one, then add --item <id>:\n" + page.items.map((x) => x.id + "  " + x.name).join("\n"));
    const requestVerification = async (origin: string, host: string, frame?: string): Promise<never> => {
      active();
      if (pendingVerification(desk, tab, now())) throw Error("Verification pending. Do not submit the form again.");
      const verify = verifyWords[l](host + (frame ? " (" + frame + ")" : ""), why);
      const request = await ask(desk, me, verify, now(), undefined, { verification: { tab, origin } });
      throw Error("Not signed in yet: " + host + " waits for the user (" + request.id + "). Leave the page open. After confirmation run the same command for a check only. Never ask for a code.");
    };
    if (page.state === "person") return requestVerification(page.origin, page.host, page.frame);
    const { site, origin, frame } = page;
    const held = () => Error("Not signed in: the last time at " + site.host + " did not work, so nobody signs in there by itself until " + new Date(heldUntil(desk, site.host, now()) ?? now()).toLocaleTimeString("sv-SE").slice(0, 5) + ". Tell the user what the page shows. Do not try in another way");
    const may = await mayEnter(desk, me, project, site, around.wait, now);
    if (!may.ok) {
      active();
      if (may.why === "held") throw held();
      if (may.why === "busy") throw Error("Not signed in: another session is signing in at " + site.host + " now. Look again in a minute, you may be signed in then");
      if (may.why === "app") throw Error("Not signed in: the Shikigami app on this Mac does not answer. It has to run, as it keeps what the user agreed to");
      if (refused(desk, project, site, now())) throw Error("Not signed in: the user said no to " + site.host + " today. Do not ask again today, and do not go around it");
      const w = siteWords[l], a = await ask(desk, me, w.text(site, said ? w.said(said) : project, why) + (guarded(site) ? "\n" + w.money : ""), now(), undefined, { site: { project, at: site, why } });
      return print("The user is asked (" + a.id + "), in the app on their Mac. Go on with other work: their answer wakes you, and then you run the same command again. It waits until they are back. Do not sign in in another way, and do not ask them for the password.");
    }
    let out: { result: Result; why?: string } = { result: "unsure" };
    try {
      if (pendingVerification(desk, tab, now())) {
        out = { result: "person" };
        throw Error("Verification pending. Do not submit the form again.");
      }
      out = await enter(run, browser, site, origin, frame);
      if (out.result === "person") return await requestVerification(origin, site.host, site.frame);
    } finally { may.done(out.result); }
    if (out.result === "in") return print("Signed in at " + site.host + ". The user sees this in their record. It covers what you said you need it for: what costs money, deletes, or changes a password or access is still asked about on its own.");
    throw Error("Not signed in: " + (out.why || "the site was not seen to take it") + (out.result === "wrong" ? ". The user has to agree to this login anew" : "") + ". Nobody signs in there by itself for an hour. Tell the user");
  }
}
/** For the daily report: the sites that a yes for a whole project was used at for the first time. */
export const didSignIn = (desk: Desk, from: number, to: number): { at: number; by: string; what: string; undo: string }[] => { const w = siteWords[localeOf(desk.get("locale"))]; return entries(desk, from, to + 1).filter((e) => e.first).map((e) => ({ at: e.at, by: e.owner, what: w.first(e.host), undo: w.undo })); };
