// What the on-call tab shows: the service works through Lark and would otherwise leave an empty terminal.
import type { Desk } from "./oncall.ts";
import { copy, type Locale } from "./oncall-view.ts";
import { safe } from "./oncall-menu.ts";
import { nameRexTab } from "../../rex.ts";
import { readTabs, tabIcon } from "./tabs.ts";
import { clicks, hit, jump, type Button, type Outcome, type Target } from "./oncall-jump.ts";

const words = {
  zh: { title: "式神值班", ok: "运行正常", since: "启动于", followed: "已有会话接管的群", hint: "点「会话」看 AI 的会话，点「飞书」打开聊天，你在聊天里一开口就由你接手。\n标签被关掉会自动重开。要接管或交还聊天，在飞书里给自己发「式神 帮助」。", session: "会话", lark: "飞书", gone: "打不开，会话可能已经关了。", blocked: "Rex 不让切换。请在 Rex 设置 > General > Client Info 打开 Remote Control。", legend: "🟢 接管中  🔴 已断开" },
  en: { title: "Shikigami on call", ok: "Running", since: "since", followed: "Groups followed by a session", session: "Session", lark: "Lark", gone: "Could not open it. The session may be closed.", blocked: "Rex refused to switch. Turn on Remote Control in Rex Settings > General > Client Info.", hint: "Click Session to see the agent, or Lark to open the chat. Once you write there, the chat is yours.\nA closed tab opens again by itself. To hand over or take back chats, send yourself “Shikigami help” in Lark.", legend: "🟢 following  🔴 cut off" },
  ja: { title: "式神 当番", ok: "正常に動作中", since: "開始", followed: "セッションが担当するグループ", session: "セッション", lark: "Lark", gone: "開けません。セッションが終了した可能性があります。", blocked: "Rex が切り替えを拒否しました。Rex の設定 > General > Client Info で Remote Control をオンにしてください。", hint: "「セッション」で AI の画面、「Lark」でチャットを開きます。チャットに書き込むと本人の対応に戻ります。\nタブを閉じても自動で開き直します。対応を任せる、戻すときは Lark で自分宛に「Shikigami ヘルプ」と送ってください。", legend: "🟢 担当中  🔴 切断" },
  es: { title: "Shikigami de guardia", ok: "En marcha", since: "desde", followed: "Grupos que sigue una sesión", session: "Sesión", lark: "Lark", gone: "No se pudo abrir. Puede que la sesión esté cerrada.", blocked: "Rex no permitió cambiar. Activa Remote Control en Rex, Settings > General > Client Info.", hint: "Pulsa Sesión para ver el agente o Lark para abrir el chat. Si escribes allí, el chat vuelve a ti.\nSi se cierra la pestaña, se vuelve a abrir sola. Para ceder o retomar chats, envíate «Shikigami ayuda» en Lark.", legend: "🟢 siguiendo  🔴 desconectada" },
} satisfies Record<Locale, unknown>;

type Status = ReturnType<Desk["status"]>;
const shown = ["delivered", "sending", "drafting", "silent", "review", "handoff"] as const;

export interface Links {
  /** The state mark and Rex pane of the session that follows a group. */
  icon: (owner: string) => string | undefined;
  pane: (owner: string) => string | undefined;
  /** The latest run that drafted for a chat. */
  run: (chat: string) => string | undefined;
  names: Map<string, string>;
}

export function screen(s: Status, lang: Locale, links: Links): { text: string; buttons: Button[] } {
  const w = words[lang], c = copy[lang], { names } = links;
  const time = (at: number) => new Date(at).toLocaleString(lang, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const lines: string[] = [], buttons: Button[] = [];
  const list = (title: string, rows: { text: string; to?: [string, Target | undefined][] }[]) => {
    if (rows.length === 0) return;
    lines.push("", title);
    for (const row of rows) {
      let text = "  " + row.text;
      for (const [label, target] of row.to ?? []) {
        if (target === undefined) continue;
        const from = Bun.stringWidth(text) + 3;
        text += "  [" + label + "]";
        buttons.push({ line: lines.length, from, to: Bun.stringWidth(text), target });
      }
      lines.push(text);
    }
  };
  const covered = (x: { chat: string; name: string }) => {
    const name = safe(names.get(x.chat) ?? x.name), run = links.run(x.chat);
    return { text: name, to: [[w.session, run === undefined ? undefined : { kind: "run", run, name }], [w.lark, { kind: "chat", chat: x.chat }]] as [string, Target | undefined][] };
  };
  const v = s.coverage;
  const events = (s.events as { at: number; chat: string; state: string }[]).filter((e) => (shown as readonly string[]).includes(e.state));
  lines.push(
    w.title,
    (s.error ? "🔴 " + c.error + ": " + safe(String(s.error)) : "🟢 " + w.ok) + (typeof s.started === "number" ? " · " + w.since + " " + time(s.started) : ""),
    c[v.mode as "all" | "selected" | "standby"],
  );
  list(c.person, v.people.map(covered));
  list(c.group, v.groups.map(covered));
  list(w.followed + "   " + w.legend, v.separate.filter((x) => x.party).map((x) => {
    const block = links.pane(x.owner ?? "");
    return { text: (links.icon(x.owner ?? "") ?? "·") + " " + safe(x.name || x.chat), to: [[w.session, block === undefined ? undefined : { kind: "pane", block }], [w.lark, { kind: "chat", chat: x.chat }]] };
  }));
  list(c.manual, v.manual.map(covered));
  list(c.review, s.held.filter((h) => h.state === "review").map(covered));
  list(c.recent, events.slice(0, 8).map((e) => ({ text: time(e.at) + "  " + (e.state === "handoff" ? c.manual : c[e.state as "delivered"]) + "  " + safe(names.get(e.chat) ?? "") })));
  lines.push("", ...w.hint.split("\n"));
  return { text: lines.join("\n"), buttons };
}

/** Redraw when something changed; only in a terminal, so a log file stays quiet. */
export function showScreen(desk: Desk, env: NodeJS.ProcessEnv = process.env): void {
  if (!process.stdout.isTTY) return;
  let before = "", looked = 0, notice = "", lang: Locale = "en";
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
      lang = desk.get<Locale>("locale") || "en";
      if (before === "") nameRexTab(words[lang].title, env);
      const s = desk.status();
      // Names cost a request to Lark: look once a minute.
      if (Date.now() - looked > 60_000) {
        looked = Date.now();
        for (const x of (await desk.details(desk.status())).coverage.separate) if (x.name) names.set(x.chat, x.name);
      }
      for (const r of desk.rooms()) names.set(r.target.chat, r.target.name);
      for (const x of s.coverage.separate) x.name ||= names.get(x.chat) ?? "";
      const tabs = readTabs(env);
      now = screen(s, lang, { icon: (owner) => tabIcon(tabs[owner]), pane: (owner) => tabs[owner]?.block, run: (chat) => desk.lastRun(chat), names });
      paint();
    } catch { /* the service matters, not its screen */ }
  };
  const say = (text: string) => { notice = text; paint(); };
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdout.write("\x1b[?1000h\x1b[?1006h");
    process.on("exit", () => process.stdout.write("\x1b[?1000l\x1b[?1006l\x1b[?25h"));
    let busy = false;
    process.stdin.on("data", (chunk: Buffer) => {
      const input = chunk.toString("utf8");
      if (input.includes("\x03")) process.kill(process.pid, "SIGINT"); // raw mode swallows Ctrl-C
      const at = clicks(input).at(-1);
      const target = at && hit(before, now.buttons, at, process.stdout.columns || 80, process.stdout.rows || 24);
      if (target === undefined || busy) return;
      busy = true;
      void jump(target).catch((): Outcome => "gone").then((r) => { busy = false; say(r === "ok" ? "" : words[lang][r]); });
    });
  }
  process.stdout.on("resize", () => { before = " "; paint(); });
  void (async () => { while (!desk.stopping) { await draw(); await Bun.sleep(5_000); } })();
}
