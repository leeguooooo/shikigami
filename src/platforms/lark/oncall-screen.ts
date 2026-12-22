// What the on-call tab shows: the service works through Lark and would otherwise leave an empty terminal.
import type { Desk } from "./oncall.ts";
import { copy, type Locale } from "./oncall-view.ts";
import { safe } from "./oncall-menu.ts";
import { nameRexTab } from "../../rex.ts";
import { readTabs, tabIcon } from "./tabs.ts";

const words = {
  zh: { title: "式神值班", ok: "运行正常", since: "启动于", followed: "已有会话接管的群", hint: "这里只显示状态，不用操作。标签被关掉会自动重开。\n要接管或交还聊天，在飞书里给自己发「式神 帮助」。", legend: "🟢 接管中  🔴 已断开" },
  en: { title: "Shikigami on call", ok: "Running", since: "since", followed: "Groups followed by a session", hint: "Status only, nothing to do here. A closed tab opens again by itself.\nTo hand over or take back chats, send yourself “Shikigami help” in Lark.", legend: "🟢 following  🔴 cut off" },
  ja: { title: "式神 当番", ok: "正常に動作中", since: "開始", followed: "セッションが担当するグループ", hint: "状態の表示のみで、操作は不要です。タブを閉じても自動で開き直します。\n対応を任せる、戻すときは Lark で自分宛に「Shikigami ヘルプ」と送ってください。", legend: "🟢 担当中  🔴 切断" },
  es: { title: "Shikigami de guardia", ok: "En marcha", since: "desde", followed: "Grupos que sigue una sesión", hint: "Solo muestra el estado. Si se cierra la pestaña, se vuelve a abrir sola.\nPara ceder o retomar chats, envíate «Shikigami ayuda» en Lark.", legend: "🟢 siguiendo  🔴 desconectada" },
} satisfies Record<Locale, unknown>;

type Status = ReturnType<Desk["status"]>;
const shown = ["delivered", "sending", "drafting", "silent", "review", "handoff"] as const;

export function screen(s: Status, lang: Locale, icon: (owner: string) => string | undefined, names: Map<string, string>): string {
  const w = words[lang], c = copy[lang];
  const time = (at: number) => new Date(at).toLocaleString(lang, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const list = (title: string, lines: string[]) => (lines.length ? ["", title, ...lines.map((l) => "  " + l)] : []);
  const v = s.coverage;
  const party = v.separate.filter((x) => x.party);
  const events = (s.events as { at: number; chat: string; state: string }[]).filter((e) => (shown as readonly string[]).includes(e.state));
  return [
    w.title,
    (s.error ? "🔴 " + c.error + ": " + safe(String(s.error)) : "🟢 " + w.ok) + (typeof s.started === "number" ? " · " + w.since + " " + time(s.started) : ""),
    c[v.mode as "all" | "selected" | "standby"],
    ...list(c.person, v.people.map((x) => safe(x.name))),
    ...list(c.group, v.groups.map((x) => safe(x.name))),
    ...list(w.followed + "   " + w.legend, party.map((x) => (icon(x.owner ?? "") ?? "·") + " " + safe(x.name || x.chat))),
    ...list(c.manual, v.manual.map((x) => safe(names.get(x.chat) ?? x.name))),
    ...list(c.review, s.held.filter((h) => h.state === "review").map((h) => safe(h.name))),
    ...list(c.recent, events.slice(0, 8).map((e) => time(e.at) + "  " + (e.state === "handoff" ? c.manual : c[e.state as "delivered"]) + "  " + safe(names.get(e.chat) ?? ""))),
    "",
    w.hint,
  ].join("\n");
}

/** Redraw when something changed; only in a terminal, so a log file stays quiet. */
export function showScreen(desk: Desk, env: NodeJS.ProcessEnv = process.env): void {
  if (!process.stdout.isTTY) return;
  let before = "", looked = 0;
  const names = new Map<string, string>();
  const draw = async () => {
    try {
      const lang = desk.get<Locale>("locale") || "en";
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
      const next = screen(s, lang, (owner) => tabIcon(tabs[owner]), names);
      if (next !== before) process.stdout.write("\x1b[2J\x1b[H\x1b[?25l" + next + "\n");
      before = next;
    } catch { /* the service matters, not its screen */ }
  };
  void (async () => { while (!desk.stopping) { await draw(); await Bun.sleep(5_000); } })();
}
