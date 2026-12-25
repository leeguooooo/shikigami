// `shikigami x …`: replies and mentions on X, on the shared command layer (src/wake-cli.ts).
//
// Off until the user turns it on. A public reply is a draft unless the user allowed sending (`x comments on`) and the call
// has --confirm. There are no direct messages and no new posts here.
import { detectLang, type Locale } from "../../i18n.ts";
import { sendMessages } from "../../i18n-send.ts";
import { wakeMessages } from "../../i18n-wake.ts";
import { replyStyle } from "../../reply-style.ts";
import { WAKE_SPEC, parseTtl, wakeCommand, wakeCommands, type Sent, type WakeCli, type WakeText } from "../../wake-cli.ts";
import { readState, updateState } from "../../wake.ts";
import { everythingPaused } from "../paused.ts";
import { cliRunner } from "../run.ts";
import type { CliRun } from "../types.ts";
import { chromeUsePath, look, nextLook, xRunner, type Look, type Posted } from "./browser.ts";
import { X_CHAT, X_HANDLE_RE, postId } from "./chat.ts";
import { xTexts } from "./i18n.ts";
import { changeX, xSettings } from "./settings.ts";

export const X_SPEC = { ...WAKE_SPEC, value: [...WAKE_SPEC.value, "browser", "from"] } as const;

const words = (lang: Locale): WakeText => ({
  ...wakeMessages(lang, {
    id: "x", name: { en: "X", zh: "X", ja: "X", es: "X" }, cli: "chrome-use",
    install: {
      en: "install chrome-use (github.com/leeguooooo/chrome-use) or set OCS_X_CLI", zh: "安装 chrome-use（github.com/leeguooooo/chrome-use），或用 OCS_X_CLI 指定路径",
      ja: "chrome-use をインストールするか（github.com/leeguooooo/chrome-use）、OCS_X_CLI を設定してください", es: "instala chrome-use (github.com/leeguooooo/chrome-use) o define OCS_X_CLI",
    },
    login: { en: "shikigami x on", zh: "shikigami x on", ja: "shikigami x on", es: "shikigami x on" },
    idHint: { en: "an X post id or link", zh: " X 帖子的编号或链接", ja: "X の投稿の番号かリンク", es: "un número o enlace de publicación de X" },
    passThrough: "--reply-to <id> --text <text>",
  }),
  replyStyle: lang === "zh" ? replyStyle.zh : replyStyle.en,
  ...xTexts[lang].own,
});

const say = (message: string): void => console.error("shikigami x: " + message);

/** `reply`: a draft, or with --confirm the public reply itself. */
export async function reply(run: CliRun, kind: "send" | "reply", args: readonly string[], env: NodeJS.ProcessEnv, lang: Locale = detectLang(), now = Date.now): Promise<Sent | null> {
  const T = sendMessages(lang), X = xTexts[lang];
  const fail = (message: string, code = 2) => { say(message); process.exitCode = code; return null; };
  if (kind === "send") return fail(X.onlyReply);
  const values = new Map<string, string>(), bools = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--confirm" || a === "--dry-run") { bools.add(a); continue; }
    if (a !== "--reply-to" && a !== "--text") return fail(T.unknownFlag(a));
    if (args[i + 1] === undefined) return fail(T.needsValue(a));
    values.set(a, args[++i]!);
  }
  const text = values.get("--text")?.trim() ?? "", to = postId(values.get("--reply-to") ?? "");
  if (text === "") return fail(T.required("--text"));
  if (to === null) return fail(X.badPost);
  const s = xSettings(env);
  if (!bools.has("--confirm") || bools.has("--dry-run")) {
    console.log(JSON.stringify({ dry_run: true, reply_to: to, text }));
    say(X.preview(s.comments));
    return null;
  }
  if (!s.comments) return fail(X.notSent(X.commentsOff), 1);
  if (everythingPaused(env)) return fail(X.notSent(X.paused), 1);
  const r = JSON.parse((await run(["reply", to, text])).stdout) as Posted;
  if (!r.ok) return r.sent === "no" ? fail(X.notSent(r.detail), 1) : fail(X.unclear(r.detail), 3);
  console.log(JSON.stringify({ ok: true, id: r.id, reply_to: to, url: "https://x.com/i/status/" + r.id }));
  return { id: r.id, chat: s.account, as: "user", position: now(), thread: null };
}

export function xWake(lang: Locale, env: NodeJS.ProcessEnv = process.env): WakeCli {
  const X = xTexts[lang];
  return {
    platform: X_CHAT,
    L: words(lang),
    binary: chromeUsePath,
    runner: (bin, e) => xRunner(chromeRunner(bin, e), e),
    // Rounds are cheap: xRunner decides when there really is a look.
    interval: 60,
    steady: true,
    selfIds: async () => { const { account } = xSettings(env); return account === "" ? {} : { user: account }; },
    send: (run, kind, args, e) => reply(run, kind, args, e, lang),
    status: (e) => {
      const { on, browser, comments, stopped, read, closed } = xSettings(e);
      return {
        owners: [], needsAutostart: false, json: { x: { on, browser, comments, stopped: stopped ?? null, read: read ?? null, closed: closed === true } },
        lines: [X.state(on, browser, comments), ...(on && stopped !== undefined ? [X.stopped(X.reason[stopped.reason])] : []), ...(read !== undefined ? [X.lastRead(new Date(read).toLocaleString())] : []),
          ...(on && closed === true ? [X.chromeClosed] : [])].map((l) => "shikigami x: " + l),
      };
    },
  };
}
/** Without this a closed Chrome would get a window from chrome-use, over whatever the user is doing. */
const chromeRunner = (bin: string, env: NodeJS.ProcessEnv): CliRun => cliRunner(bin, { ...env, AGENT_BROWSER_NO_AUTO_RECONNECT: "1" }, 150_000);

/** `on`: one look to see that it works. Afterwards only what is newer counts, unless X itself had ended it: then it goes on there. */
export async function turnOn(browser: string, env: NodeJS.ProcessEnv, chrome: CliRun, lookNow: typeof look = look, now = Date.now): Promise<Look> {
  const seen = await lookNow(chrome, browser, "", now(), "shikigami-x-on");
  if (!seen.ok) return seen;
  const newest = Math.max(now(), ...seen.posts.map((p) => Number(p.at)).filter(Number.isFinite));
  changeX(env, (s) => {
    const goesOn = s.on && s.account === seen.account;
    Object.assign(s, { on: true, turned: now(), browser, account: seen.account, since: goesOn ? s.since : newest, next: goesOn ? 0 : nextLook(now(), Math.random()), failures: 0, closed: false });
    if (!goesOn) delete s.read;
    delete s.stopped;
  });
  // The next stop is told at once, also within an hour of the last.
  updateState(env, X_CHAT, (state) => { state.authNotified = 0; });
  return seen;
}

/** `watch`: replies to one post, or everything that comes in, or only from one person. */
async function watch(cli: WakeCli, parsed: { positional: string[]; flags: Map<string, string | true> }, env: NodeJS.ProcessEnv): Promise<void> {
  const { L } = cli, W = wakeCommands(cli);
  const flag = (name: string) => { const v = parsed.flags.get(name); return typeof v === "string" ? v : undefined; };
  for (const key of parsed.flags.keys()) if (!["to", "for", "once", "from"].includes(key)) throw Error(L.usage);
  const given = parsed.positional[1], from = flag("from");
  if (parsed.positional.length > 2 || (given !== undefined && from !== undefined) || (from !== undefined && !X_HANDLE_RE.test(from))) throw Error(L.usage);
  const post = given === undefined ? undefined : postId(given), handle = from?.replace(/^@/, "").toLowerCase();
  if (post === null) throw Error(L.badMessageId(given!));
  await W.watch({
    id: post ?? "mentions" + (handle !== undefined ? "-" + handle : ""), chat: xSettings(env).account, as: "user", owner: W.resolveOwner(flag("to"), L, env), ttlMs: parseTtl(flag("for"), L),
    chatWide: false, once: parsed.flags.has("once"), thread: null, position: Date.now(), ...(post === undefined ? { match: handle !== undefined ? { from: "@" + handle } : {} } : {}),
  }, L, env);
}

export async function cmdX(parsed: { positional: string[]; flags: Map<string, string | true> }, lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const cli = xWake(lang, env), { L } = cli, X = xTexts[lang], W = wakeCommands(cli), [sub, arg] = parsed.positional, only = (...allowed: string[]) => {
    for (const key of parsed.flags.keys()) if (!allowed.includes(key)) throw Error(L.usage);
  };
  if (sub === "on") {
    only("browser");
    const browser = parsed.flags.get("browser");
    if (parsed.positional.length !== 1) throw Error(L.usage);
    if (process.platform === "win32") throw Error(L.windows);
    if (typeof browser !== "string" || browser.trim() === "" || browser.startsWith("-")) throw Error("shikigami x: " + X.noBrowser);
    const bin = chromeUsePath(env);
    if (bin === null) throw Error(L.noCli);
    const seen = await turnOn(browser, env, chromeRunner(bin, env));
    if (!seen.ok) throw Error("shikigami x: " + X.notOn(X.reason[seen.reason]));
    console.log("shikigami x: " + X.on(browser));
    if (readState(env, X_CHAT).watches.some((w) => w.expires > Date.now())) await W.reportPoller(L, env);
    return;
  }
  if (sub === "off") {
    only();
    if (parsed.positional.length !== 1) throw Error(L.usage);
    changeX(env, (s) => { s.on = false; delete s.stopped; });
    console.log("shikigami x: " + X.turnedOff);
    if (W.readPoller(env) !== null) await W.stop(L, env);
    return;
  }
  if (sub === "comments") {
    only();
    if (parsed.positional.length !== 2 || (arg !== "on" && arg !== "off")) throw Error(L.usage);
    changeX(env, (s) => { s.comments = arg === "on"; });
    console.log("shikigami x: " + X.comments(arg === "on"));
    return;
  }
  if (parsed.flags.has("browser") || parsed.flags.has("wide") || parsed.flags.has("as") || (parsed.flags.has("from") && sub !== "watch")) throw Error(L.usage);
  // Everything that looks or writes needs the user's switch. `serve` may start without it, it only does nothing then: as a
  // login item it would be started again and again if it failed.
  if (["watch", "reply", "start"].includes(sub ?? "") || (sub === "autostart" && arg === "on")) {
    const s = xSettings(env);
    if (!s.on) throw Error("shikigami x: " + X.off);
    if (s.stopped !== undefined && sub !== "reply") throw Error("shikigami x: " + X.stopped(X.reason[s.stopped.reason]));
  }
  if (sub === "watch") {
    if (process.platform === "win32") throw Error(L.windows);
    if (chromeUsePath(env) === null) throw Error(L.noCli);
    return watch(cli, parsed, env);
  }
  return wakeCommand(cli, parsed, env);
}
