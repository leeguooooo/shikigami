// `shikigami whatsapp connect | disconnect | chats | read`. Linking is the user's own to do: they read what it means, agree
// and scan. A session cannot do it for them.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { dirname } from "node:path";
import type { Locale } from "../../i18n.ts";
import type { CliRun } from "../types.ts";
import { history, WHATSAPP_CHAT_RE } from "./chat.ts";
import { cannot, install, usable, type Lacks } from "./install.ts";
import { endListener, leaving } from "./listen.ts";
import { childEnv, isLinked, isObject, linkedOnce, parseWacli, storeDir, wacliPath, wacliRunner } from "./wacli.ts";

interface Words {
  risk: string; agree: string; yes: RegExp; no: string; terminal: string; fetching: string; opening: string; again: string; about: string; lacks: Record<Lacks, string>;
  scan: string; done: string; failed: string; already: string; gone: string; kept: string; none: string; usage: string;
}
export const whatsappTexts: Record<Locale, Words> = {
  en: {
    risk: "WhatsApp does not allow unofficial programs, and Shikigami is one: your account may be restricted or banned. It only writes to people you have talked with, slowly.\nThis is a trial and has not run with a real account yet.",
    agree: "Agree and connect? [y/N] ", yes: /^y(es)?$/i, no: "Not connected.", terminal: "run shikigami whatsapp connect in a terminal of your own: agreeing and scanning are yours to do",
    fetching: "Downloading wacli, the program that talks to WhatsApp …", opening: "Getting a code from WhatsApp …", again: "Not connected. The code may have run out, or this computer cannot reach WhatsApp. Try again for a new one.",
    about: "Groups are chosen one by one. At most 20 messages an hour, and only to people you have talked with",
    lacks: { macos: "wacli needs macOS 15 or later", system: "there is no wacli for this system that Shikigami can use", download: process.platform === "win32" ? "Could not download wacli from GitHub. Try again later" : "could not download wacli from GitHub; try again later, or run brew install openclaw/tap/wacli", checksum: "the downloaded wacli is not the expected file, so it was deleted", broken: "the downloaded wacli does not run on this computer" },
    scan: "On your phone: WhatsApp > Settings > Linked devices > Link a device, then scan the code. Keep this window open until it is done; the first time takes a minute.",
    done: "Connected. Messages that you send with shikigami whatsapp send now wake the session when they are answered.", failed: "not connected; run it again for a new code", already: "WhatsApp is already connected. To link another account, run shikigami whatsapp disconnect first.",
    gone: "Disconnected. The messages kept on this computer are deleted.", kept: "The messages kept on this computer are deleted, but WhatsApp did not confirm. On your phone, remove Shikigami under Settings > Linked devices.", none: "WhatsApp is not connected.",
    usage: "usage: shikigami whatsapp connect | disconnect | chats [name] | read <chat>",
  },
  zh: {
    risk: "WhatsApp 不允许非官方客户端，式神就是一个：你的账号有可能被限制或封禁。式神只发给你聊过的人，而且发得慢。\n这是试用功能，还没有用真实账号跑过。",
    agree: "同意并连接？[y/N] ", yes: /^(y(es)?|是|同意)$/i, no: "没有连接。", terminal: "请在你自己的终端里运行 shikigami whatsapp connect：同意和扫码要由你本人来做",
    fetching: "正在下载 wacli（和 WhatsApp 通信的程序）……", opening: "正在向 WhatsApp 要二维码……", again: "没有连上。二维码可能过期了，或者这台电脑连不上 WhatsApp。再试一次会给新的码。",
    about: "群逐个选。每小时最多发 20 条，只发给聊过的人",
    lacks: { macos: "wacli 需要 macOS 15 或更新的系统", system: "这个系统没有式神能用的 wacli", download: process.platform === "win32" ? "从 GitHub 下载 wacli 没成功，稍后再试" : "从 GitHub 下载 wacli 没成功，稍后再试，或者运行 brew install openclaw/tap/wacli", checksum: "下载到的 wacli 和预期的文件不一致，已删除", broken: "下载到的 wacli 在这台电脑上运行不了" },
    scan: "在手机上打开 WhatsApp > 设置 > 已关联的设备 > 关联设备，扫下面的码。完成前别关这个窗口，第一次要一分钟左右。",
    done: "已连接。用 shikigami whatsapp send 发出的消息，有人回复就会叫醒会话。", failed: "没有连上，再运行一次会给新的码", already: "WhatsApp 已经连着。要换账号，先运行 shikigami whatsapp disconnect。",
    gone: "已断开，这台电脑上保存的消息已删除。", kept: "这台电脑上保存的消息已删除，但 WhatsApp 没有确认断开。请在手机的 设置 > 已关联的设备 里移除 Shikigami。", none: "还没有连接 WhatsApp。",
    usage: "用法：shikigami whatsapp connect | disconnect | chats [名字] | read <会话>",
  },
  ja: {
    risk: "WhatsApp は非公式のプログラムを認めておらず、Shikigami はその一つです。アカウントが制限または停止されることがあります。送信するのは話したことのある相手だけで、間隔も空けます。\n試用機能で、実際のアカウントではまだ動かしていません。",
    agree: "同意して接続しますか？ [y/N] ", yes: /^(y(es)?|はい)$/i, no: "接続していません。", terminal: "自分のターミナルで shikigami whatsapp connect を実行してください。同意とスキャンはご本人が行います",
    fetching: "WhatsApp と通信するプログラム wacli をダウンロードしています…", opening: "WhatsApp からコードを取得しています…", again: "接続できませんでした。コードの期限が切れたか、このコンピューターから WhatsApp につながりません。もう一度試すと新しいコードが出ます。",
    about: "グループは 1 つずつ選びます。送信は 1 時間に 20 件まで、話したことのある相手だけです",
    lacks: { macos: "wacli には macOS 15 以降が必要です", system: "このシステムで使える wacli がありません", download: process.platform === "win32" ? "GitHub から wacli をダウンロードできませんでした。後でもう一度お試しください" : "GitHub から wacli をダウンロードできませんでした。後でもう一度試すか、brew install openclaw/tap/wacli を実行してください", checksum: "ダウンロードした wacli が想定のファイルと異なるため、削除しました", broken: "ダウンロードした wacli はこのコンピューターで動きません" },
    scan: "スマートフォンで WhatsApp > 設定 > リンク済みデバイス > デバイスをリンク を開き、コードをスキャンしてください。終わるまでこのウィンドウを閉じないでください。初回は 1 分ほどかかります。",
    done: "接続しました。shikigami whatsapp send で送ったメッセージに返信があると、セッションが起きます。", failed: "接続できませんでした。もう一度実行すると新しいコードが出ます", already: "WhatsApp は接続済みです。別のアカウントにするには、先に shikigami whatsapp disconnect を実行してください。",
    gone: "切断しました。このコンピューターに保存したメッセージは削除しました。", kept: "このコンピューターに保存したメッセージは削除しましたが、WhatsApp 側の切断は確認できませんでした。スマートフォンの 設定 > リンク済みデバイス で Shikigami を削除してください。", none: "WhatsApp は未接続です。",
    usage: "使い方: shikigami whatsapp connect | disconnect | chats [名前] | read <チャット>",
  },
  es: {
    risk: "WhatsApp no permite programas no oficiales, y Shikigami es uno: tu cuenta puede quedar restringida o bloqueada. Solo escribe a personas con las que ya has hablado, y despacio.\nEs una prueba y todavía no se ha usado con una cuenta real.",
    agree: "¿Aceptar y conectar? [y/N] ", yes: /^(y(es)?|s[ií]?)$/i, no: "No se ha conectado.", terminal: "ejecuta shikigami whatsapp connect en tu propia terminal: aceptar y escanear te toca a ti",
    fetching: "Descargando wacli, el programa que habla con WhatsApp…", opening: "Pidiendo un código a WhatsApp…", again: "No se ha conectado. Puede que el código haya caducado o que este ordenador no llegue a WhatsApp. Inténtalo otra vez para obtener uno nuevo.",
    about: "Los grupos se eligen uno a uno. Como máximo 20 mensajes por hora, y solo a personas con las que ya has hablado",
    lacks: { macos: "wacli necesita macOS 15 o posterior", system: "no hay un wacli para este sistema que Shikigami pueda usar", download: process.platform === "win32" ? "No se pudo descargar wacli de GitHub. Inténtalo más tarde" : "no se pudo descargar wacli de GitHub; inténtalo más tarde o ejecuta brew install openclaw/tap/wacli", checksum: "el wacli descargado no es el archivo esperado y se ha borrado", broken: "el wacli descargado no funciona en este ordenador" },
    scan: "En el teléfono: WhatsApp > Ajustes > Dispositivos vinculados > Vincular un dispositivo, y escanea el código. No cierres esta ventana hasta que termine; la primera vez tarda un minuto.",
    done: "Conectado. Cuando respondan a los mensajes que envíes con shikigami whatsapp send, se despertará la sesión.", failed: "no se ha conectado; ejecútalo otra vez para obtener un código nuevo", already: "WhatsApp ya está conectado. Para vincular otra cuenta, ejecuta antes shikigami whatsapp disconnect.",
    gone: "Desconectado. Se han borrado los mensajes guardados en este ordenador.", kept: "Se han borrado los mensajes guardados en este ordenador, pero WhatsApp no lo ha confirmado. En el teléfono, quita Shikigami en Ajustes > Dispositivos vinculados.", none: "WhatsApp no está conectado.",
    usage: "uso: shikigami whatsapp connect | disconnect | chats [nombre] | read <chat>",
  },
};

/** The program to use, downloaded when there is none that will do. */
export async function program(env: NodeJS.ProcessEnv, wait: () => void = () => {}, get: typeof install = install): Promise<{ bin: string } | { lacks: Lacks }> {
  const bin = usable(env);
  if (bin !== null) return { bin };
  const no = cannot();
  if (no) return { lacks: no };
  wait();
  return get(env);
}

/** Ends the link at WhatsApp, and deletes what was kept here either way. kept: WhatsApp did not confirm; none: nobody was linked. */
export async function unlink(env: NodeJS.ProcessEnv, bin = wacliPath(env), run: CliRun | undefined = bin === null ? undefined : wacliRunner(bin, env)): Promise<"gone" | "kept" | "none"> {
  mkdirSync(dirname(leaving(env)), { recursive: true, mode: 0o700 });
  writeFileSync(leaving(env), "", { mode: 0o600 });
  try {
    endListener(env);
    const there = await isLinked(bin, env, run), out = there !== false && run !== undefined && parseWacli(await run(["auth", "logout"])).ok;
    rmSync(storeDir(env), { recursive: true, force: true });
    return there === false ? "none" : out ? "gone" : "kept";
  } finally { rmSync(leaving(env), { force: true }); }
}

export async function whatsappSetup(args: string[], lang: Locale, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const w = whatsappTexts[lang], [op, what, ...more] = args;
  if (op === "connect" && what === undefined) {
    if (process.stdin.isTTY !== true || process.stderr.isTTY !== true) throw Error(w.terminal);
    if (await isLinked(wacliPath(env), env)) return console.log(w.already);
    // Before anything is agreed to or downloaded.
    const no = usable(env) === null ? cannot() : undefined;
    if (no) throw Error(w.lacks[no]);
    console.error(w.risk);
    const ask = createInterface({ input: process.stdin, output: process.stderr }), said = (await ask.question(w.agree)).trim();
    ask.close();
    if (!w.yes.test(said)) return console.log(w.no);
    const p = await program(env, () => console.error(w.fetching));
    if ("lacks" in p) throw Error(w.lacks[p.lacks]);
    mkdirSync(storeDir(env), { recursive: true, mode: 0o700 });
    console.error(w.scan);
    // wacli draws the code itself, on standard error.
    const code = await new Promise<number | null>((done) => { const c = spawn(p.bin, ["--store", storeDir(env), "auth"], { env: childEnv(p.bin, env), stdio: ["ignore", "ignore", "inherit"] }); c.on("error", () => done(127)); c.on("close", done); });
    const yes = await isLinked(p.bin, env);
    // Given up or failed: nothing is left behind. Without a clear answer it stays, somebody may have scanned.
    if (yes === false) rmSync(storeDir(env), { recursive: true, force: true });
    if (!yes) throw Error(w.failed + (code === 0 ? "" : " (" + code + ")"));
    const d = (await import("../oncall-whatsapp.ts")).whatsappDesk(env);
    d.sameOnly(false);
    d.ready();
    return console.log(w.done);
  }
  const bin = linkedOnce(env) ? wacliPath(env) : null;
  if (op === "disconnect" && what === undefined) {
    // First of all nobody is answered any more.
    try { (await import("../oncall-whatsapp.ts")).whatsappDesk(env).disconnected(); } catch { /* the service stops without an account */ }
    return console.log(w[await unlink(env)]);
  }
  if (op === "chats" && more.length === 0) {
    if (bin === null) throw Error(w.none);
    const r = parseWacli(await wacliRunner(bin, env)(["chats", "list", "--limit", "50", ...(what === undefined ? [] : ["--query=" + what])]));
    if (!r.ok) throw Error("WhatsApp: " + r.error.message);
    const rows = (Array.isArray(r.value) ? r.value : []).filter(isObject).filter((c) => typeof c.jid === "string" && WHATSAPP_CHAT_RE.test(c.jid));
    return console.log(JSON.stringify(rows.map((c) => ({ chat: c.jid, name: c.name, last: c.last_message_ts })), null, 1));
  }
  if (op === "read" && what !== undefined && WHATSAPP_CHAT_RE.test(what) && more.length === 0) {
    if (bin === null) throw Error(w.none);
    const r = await history(wacliRunner(bin, env), what, { newest: true, limit: 30 });
    if (!r.ok) throw Error("WhatsApp: " + r.error.message);
    return console.log(JSON.stringify(r.value.messages.reverse().map((m) => ({ id: m.message_id, time: new Date(Number(m.time)).toISOString(), from: m.sender?.name ?? m.sender?.id, text: m.content })), null, 1));
  }
  throw Error(w.usage);
}
