// A group agent whose session was closed (docs/oncall.md, "When a group's agent is gone"): ask the owner in their
// self-chat what to do, with taps instead of commands. Nothing changes until they tap.
import { spawn } from "node:child_process";
import type { Desk } from "./oncall.ts";
import { localeOf, type Locale } from "../../i18n.ts";
import { menu, safe, picks, type Option } from "./oncall-menu.ts";

/** One check a minute; only checks that ran count, so a sleeping Mac or a restart does not add up to an absence. */
const CHECK_MS = 60_000;
const MISSES = 30;
const AGAIN_MS = 24 * 3_600_000;
/** Leave a menu the owner may be using alone; an unanswered reminder keeps its place longer. */
const MENU_MS = 10 * 60_000;
const REMINDER_MS = 6 * 3_600_000;

export type Member = { chat: string; owner: string; title?: string };
export type Session = { id: string; name: string; project: string; cwd: string; busy: boolean; keys: string[] };
/** What the reminder needs from agent party, which only the command layer may import. */
export interface PartyActions {
  members: () => Member[];
  /** False when the group is no longer assigned to this owner. */
  leave: (chat: string, owner: string) => boolean;
  /** Keep the group's settings, change only the session. */
  transfer: (chat: string, owner: string, to: string) => boolean;
}
type Absence = { owner: string; misses: number; at: number; cwd?: string; told?: number; quiet?: boolean };
type Group = { chat: string; owner: string; name: string };
export type AbsentAction =
  | { kind: "leave"; group: Group }
  | { kind: "reopen"; group: Group }
  | { kind: "quiet"; group: Group }
  | { kind: "sessions"; group: Group; skip: number }
  | { kind: "transfer"; group: Group; to: string; label: string };

const words = {
  zh: {
    reopen: "重新打开原来的会话，接着跟",
    opened: (g: string) => "「" + g + "」原来的会话已重新打开，接着跟",
    gone: (g: string) => "「" + g + "」绑定的会话已经关闭。这个群还要继续跟进么？",
    leave: "不跟了（你仍留在群里）",
    move: "换个会话接着跟",
    quiet: "先不管，别再提醒",
    pick: (g: string) => "「" + g + "」交给哪个会话？",
    none: "现在没有在线的会话。先打开一个会话，再选下一项。",
    again: "重新查找",
    more: "下一页",
    left: (g: string) => "已停止跟进「" + g + "」，你仍在群里",
    moved: (g: string, s: string) => "「" + g + "」已交给 " + s + "，原来的设置保留",
    kept: (g: string) => "「" + g + "」先保持不变，不再提醒",
    changed: "情况有变，没有改动",
    busy: "忙",
  },
  en: {
    reopen: "Reopen its session and keep following",
    opened: (g: string) => "Reopened the session of “" + g + "”. It keeps following.",
    gone: (g: string) => "The session following “" + g + "” is closed. Keep following this group?",
    leave: "Stop following (you stay in the group)",
    move: "Hand it to another session",
    quiet: "Leave it, do not remind me again",
    pick: (g: string) => "Which session takes “" + g + "”?",
    none: "No session is online. Open one, then choose below.",
    again: "Look again",
    more: "Next",
    left: (g: string) => "Stopped following “" + g + "”. You are still in the group.",
    moved: (g: string, s: string) => "“" + g + "” now goes to " + s + ". Settings kept.",
    kept: (g: string) => "“" + g + "” left as it is. No more reminders.",
    changed: "Something changed. Nothing was done.",
    busy: "busy",
  },
  ja: {
    reopen: "元のセッションを開き直して続ける",
    opened: (g: string) => "「" + g + "」の元のセッションを開き直しました。対応を続けます",
    gone: (g: string) => "「" + g + "」の担当セッションは終了しています。引き続き対応しますか？",
    leave: "対応をやめる（グループには残ります）",
    move: "別のセッションに引き継ぐ",
    quiet: "そのままにして、今後は通知しない",
    pick: (g: string) => "「" + g + "」をどのセッションに任せますか？",
    none: "オンラインのセッションがありません。開いてから下を選んでください。",
    again: "再検索",
    more: "次へ",
    left: (g: string) => "「" + g + "」の対応をやめました。グループには残っています",
    moved: (g: string, s: string) => "「" + g + "」を " + s + " に引き継ぎました。設定はそのままです",
    kept: (g: string) => "「" + g + "」はそのままにします。今後は通知しません",
    changed: "状況が変わったため、変更していません",
    busy: "作業中",
  },
  es: {
    reopen: "Reabrir su sesión y seguir",
    opened: (g: string) => "Sesión de «" + g + "» reabierta. Sigue con el grupo",
    gone: (g: string) => "La sesión que seguía «" + g + "» está cerrada. ¿Seguir con este grupo?",
    leave: "Dejar de seguirlo (sigues en el grupo)",
    move: "Pasarlo a otra sesión",
    quiet: "Dejarlo así y no avisar más",
    pick: (g: string) => "¿Qué sesión se encarga de «" + g + "»?",
    none: "No hay sesiones en línea. Abre una y elige abajo.",
    again: "Buscar de nuevo",
    more: "Siguiente",
    left: (g: string) => "Ya no se sigue «" + g + "». Sigues en el grupo",
    moved: (g: string, s: string) => "«" + g + "» pasa a " + s + " con los mismos ajustes",
    kept: (g: string) => "«" + g + "» queda igual, sin más avisos",
    changed: "Algo cambió. No se hizo nada.",
    busy: "ocupada",
  },
} satisfies Record<Locale, unknown>;

/** Sessions on this Mac that can be woken; null when the roster could not be read. */
export function liveSessions(): Promise<{ sessions: Session[]; keys: Set<string> } | null> {
  return new Promise((resolve) => {
    let out = "";
    const child = spawn("ocs", ["who", "--json"], { stdio: ["ignore", "pipe", "ignore"] });
    const timer = setTimeout(() => { child.kill("SIGTERM"); resolve(null); }, 15_000);
    child.stdout.on("data", (c: Buffer) => { out += c.toString("utf8"); });
    child.on("error", () => { clearTimeout(timer); resolve(null); });
    child.on("close", (code) => {
      clearTimeout(timer);
      try { resolve(code === 0 ? roster(JSON.parse(out)) : null); } catch { resolve(null); }
    });
  });
}

export function roster(data: { entries?: Record<string, any>[] }) {
  if (!Array.isArray(data.entries)) return null;
  const keys = new Set<string>();
  const sessions: Session[] = [];
  for (const e of data.entries) {
    const own = ["id", "name", "workspaceAlias", "address", "target", "threadId"]
      .flatMap((k) => (typeof e[k] === "string" ? [e[k].toLowerCase()] : []));
    for (const k of own) keys.add(k);
    if (!["claude", "codex", "pi"].includes(e.kind) || typeof e.id !== "string" || e.id.includes("@") || e.capabilities?.wake !== "available") continue;
    sessions.push({ id: e.id, name: String(e.name ?? e.id), project: String(e.project ?? ""), cwd: String(e.cwd ?? ""), busy: e.status === "busy", keys: own });
  }
  return { sessions, keys };
}

const key = (chat: string) => "absent:" + chat;

export async function remind(desk: Desk, now = Date.now()) {
  const members = desk.party?.members() ?? [];
  if (!members.length || desk.get("drill") || now - (desk.get<number>("absentAt") ?? 0) < CHECK_MS) return;
  desk.set("absentAt", now);
  const live = await desk.sessions();
  if (!live) return;
  const due: { m: Member; a: Absence }[] = [];
  for (const m of members) {
    const owner = m.owner.toLowerCase();
    // Another computer's session, or a receiver without a session of its own: this roster cannot tell.
    if (owner.includes("@") || ["agy", "cursor"].includes(owner)) continue;
    const old = desk.get<Absence | null>(key(m.chat));
    const last = old?.owner === m.owner ? old : undefined;
    if (live.keys.has(owner)) {
      const cwd = live.sessions.find((s) => s.keys.includes(owner))?.cwd ?? last?.cwd;
      if (!last || last.misses || last.cwd !== cwd) desk.set(key(m.chat), { owner: m.owner, misses: 0, at: now, cwd });
      continue;
    }
    const a: Absence = { ...last, owner: m.owner, misses: (last?.misses ?? 0) + 1, at: now };
    desk.set(key(m.chat), a);
    if (a.misses >= MISSES && !a.quiet && now - (a.told ?? 0) > AGAIN_MS) due.push({ m, a });
  }
  const open = desk.get<{ at: number; reminder?: boolean } | null>("menu");
  if (!due.length || (open && now - open.at < (open.reminder ? REMINDER_MS : MENU_MS))) return;
  const { m, a } = due[0]!;
  // Before sending: a half-sent menu must not be sent again every few seconds.
  desk.set(key(m.chat), { ...a, told: now });
  let name = m.title ?? "";
  if (!name)
    try { name = (await desk.api.get("im", "chats", "get", "--params", JSON.stringify({ chat_id: m.chat }))).name ?? ""; } catch { /* the id has to do */ }
  await ask(desk, localeOf(desk.get("locale")), { chat: m.chat, owner: m.owner, name: safe(name || m.chat) });
}

function ask(desk: Desk, lang: Locale, group: Group) {
  const w = words[lang];
  return menu(desk, lang, w.gone(group.name), [
    ...(desk.reopen.can(group.owner) ? [["Fire", w.reopen, { kind: "reopen", group }] satisfies Option] : []),
    ["WAVE", w.leave, { kind: "leave", group }],
    ["PARTY", w.move, { kind: "sessions", group, skip: 0 }],
    ["Coffee", w.quiet, { kind: "quiet", group }],
  ], true);
}

/** Carry out a tap; the returned line heads the home menu, nothing means another menu was sent. */
export async function absentTap(desk: Desk, lang: Locale, action: AbsentAction): Promise<string | undefined> {
  const w = words[lang], { group } = action, party = desk.party;
  const current = party?.members().find((m) => m.chat === group.chat);
  if (!party || current?.owner !== group.owner) return w.changed;
  if (action.kind === "leave") {
    if (!party.leave(group.chat, group.owner)) return w.changed;
    desk.set(key(group.chat), null);
    return w.left(group.name);
  }
  if (action.kind === "reopen") return (await desk.reopen.open(group.owner, group.name).catch(() => null)) === null ? w.changed : w.opened(group.name);
  if (action.kind === "quiet") {
    desk.set(key(group.chat), { ...desk.get<Absence>(key(group.chat)), owner: group.owner, quiet: true });
    return w.kept(group.name);
  }
  const live = await desk.sessions();
  if (action.kind === "transfer") {
    if (!live?.sessions.some((s) => s.id === action.to) || !party.transfer(group.chat, group.owner, action.to)) return w.changed;
    desk.set(key(group.chat), null);
    return w.moved(group.name, action.label);
  }
  // The same project first, then whoever is free.
  const cwd = desk.get<Absence | null>(key(group.chat))?.cwd;
  const rank = (s: Session) => (cwd && s.cwd === cwd ? 0 : 2) + (s.busy ? 1 : 0);
  const all = [...(live?.sessions ?? [])].sort((a, b) => rank(a) - rank(b));
  const page = all.slice(action.skip, action.skip + picks.length);
  const options: Option[] = page.map((s, i) => {
    const label = safe(s.name) + (s.project && !s.name.startsWith(s.project) ? " · " + safe(s.project) : "");
    return [picks[i]!, label + (s.busy ? " (" + w.busy + ")" : ""), { kind: "transfer", group, to: s.id, label }];
  });
  const more = all.length > action.skip + picks.length;
  if (more || !page.length)
    options.push(["Fire", more ? w.more : w.again, { kind: "sessions", group, skip: more ? action.skip + picks.length : 0 }]);
  options.push(["WAVE", w.leave, { kind: "leave", group }], ["Coffee", w.quiet, { kind: "quiet", group }]);
  await menu(desk, lang, page.length ? w.pick(group.name) : w.none, options, true);
}