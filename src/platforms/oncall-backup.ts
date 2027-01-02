// Going back to a copy of what Shikigami keeps (src/backup.ts). The service goes on running meanwhile: only what the user chose or
// taught goes back, in one step for each app. What on-call is just doing stays as it is, and everything is paused.
import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { version } from "../../package.json";
import { CHOICES, copies, copyFile, copyOf, dailyCopy, forgetCopies, isDesk, known, makeCopy, nameOf, originOf, placeIn, present, RECORDS, sound, type Copy } from "../backup.ts";
import type { Locale } from "../i18n.ts";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { FileTrouble, LEAST, readSealed, writeSealed, type BadFile, type Content } from "../backup-file.ts";
import { compareVersions, parseVersion } from "../upgrade.ts";
import type { Paused } from "./lark/oncall-controls.ts";
import type { Followup } from "./lark/followup.ts";
import { isFree, setFree } from "./lark/oncall-mandate.ts";
import type { Plan } from "./lark/oncall-policy.ts";
import type { Backups } from "./lark/oncall-app.ts";
import { Desk } from "./lark/oncall.ts";
import { followed } from "./lark/shift.ts";
import { dayKey } from "./lark/away.ts";
import { REVIEW, reviewed } from "./lark/know.ts";
import { asColleagues, brought, colleagues, forgetMoved, idsIn, meetAgain, movedView } from "./lark/moved.ts";
import { leaveEnded, type OwnLeave } from "./lark/own-leave.ts";

/** What goes back with a copy: the user's choices, and what is known of people and projects with how far the learning got. A name with a colon stands for all that begin with it. */
export const GOES_BACK = ["locale", "trial", "zone", "notify", "awake", "trusted", "delegates", "selected", "project", "send-limit:", "note:", "first-ai:", "memo:", "widen:", "heard-off", "heard-no", "heard-gone", "no-names", "tagrules",
  "kin-pair:", "person:", "met:", "apart:", "pron:", "contact:", "own:", "impress:", "impress-gone:", "gist:", "trait:", "fact:", "away:", "heard:", "circles", "placed-work", "people-hidden", "aside", "unlinked", "heirless", "nickasks", "projects", "left", "forgot", "friends",
  "know", "past", "learned:", "tidy", "book", "cards", "reread", "talk", "talk-", "groups-", "sweep", "sweep:", "doubts-no", "groupstudy", "casual", "sparing"] as const;
/** Those with rules of their own below. */
export const OWN_RULE = ["plan", "paused", "shut:", "follow:", "mandate:", "leave:me", REVIEW] as const;
const goes = (k: string): boolean => GOES_BACK.some((g) => (/[:-]$/.test(g) ? k.startsWith(g) : k === g));

export type NoWay = "gone" | "newer" | "copy";
export class NotBack extends Error { constructor(public why: NoWay) { super("backup: " + why); } }
export interface Back { /** The copy of how it was before, to undo it with. */ before?: string; /** Apps that were left alone: another account is signed in now. */ other: Desk[]; /** Files that were gone or broken and are there again, or were replaced. */ mended: string[]; /** Files that could not be. */ failed: string[] }

/** What the last one did, for the app. */
type Last = { at: number; to: number; other: string[]; mended: string[]; failed?: string[]; moved?: true };
type Row = { k: string; v: string };
function rowsOf(path: string, live = false): Row[] {
  const db = new Database(path, live ? { readwrite: true, create: false } : { readonly: true });
  try { return db.query("select k,v from local").all() as Row[]; } finally { db.close(); }
}

/** How a follow-up comes back: without what was just being written, and shown before it goes out, as nobody knows what was asked in the meantime. */
function afresh(f: Followup | null): Followup | null {
  if (!f || f.state === "done") return null;
  const { run: _r, until: _u, tries: _t, seen: _s, text: _x, key: _k, askId: _i, about: _a, approved: _p, ...rest } = f;
  return { ...rest, state: f.state === "waiting" ? "waiting" : "set", show: true };
}
/** One app goes back, and is paused with it. False: the copy is of another account. */
function putBack(desk: Desk, rows: readonly Row[] | undefined, now: number, at: number): boolean {
  const was = new Map(rows?.map((r) => [r.k, r.v])), read = <T>(k: string): T | null => { const v = was.get(k); return v === undefined ? null : (JSON.parse(v) as T); };
  return desk.db.transaction(() => {
    const cur = desk.plan() as Plan | undefined, old = read<Plan>("plan"), same = rows !== undefined && !(cur && old && old.owner !== cur.owner);
    const base = same && old ? old : cur, held = desk.get<Paused | null>("paused"), then = same && old ? read<Paused>("paused") : held;
    if (base) {
      const groups = [...new Map([...(held?.groups ?? []), ...(then?.groups ?? []), ...followed(desk)].map((g) => [g.chat, g])).values()];
      for (const r of desk.rooms()) if (r.run) desk.set("cancel:" + r.run, true);
      desk.db.exec("delete from local where k glob 'room:*' or k glob 'alert:*' or k glob 'open:*'");
      desk.set("plan", {
        ...base, epoch: randomUUID(), allSince: 0, targets: {}, excluded: [...new Set([...base.excluded, ...(cur?.excluded ?? []), ...groups.map((g) => g.chat)])],
        exceptions: { ...base.exceptions, ...cur?.exceptions, ...Object.fromEntries(groups.map((g) => [g.chat, { ...g, scope: "group" as const, since: now }])) },
      } satisfies Plan);
      desk.set("paused", { all: base.allSince > 0 || then?.all === true, targets: { ...then?.targets, ...base.targets }, groups } satisfies Paused);
      desk.set("search", 0);
    }
    if (!same) return false;
    for (const { k } of desk.db.query("select k from local").all() as { k: string }[]) if (goes(k)) desk.db.run("delete from local where k=?", [k]);
    const put = desk.db.query("insert or replace into local values(?,?)");
    // Groups whose answers the user wants to see first: those of then and of now.
    const shown = [...new Set([...reviewed(desk), ...(read<string[]>(REVIEW) ?? [])])];
    if (shown.length > 0) put.run(REVIEW, JSON.stringify(shown));
    // The user's own leave: what they said last counts. One from the copy is for when nothing was said since, and it is not over.
    const off = read<OwnLeave>("leave:me");
    if (off && !desk.get("leave:me") && leaveEnded(desk) < at && off.to >= dayKey(now)) put.run("leave:me", was.get("leave:me")!);
    for (const [k, v] of was) {
      if (goes(k)) put.run(k, v);
      // A chat that the user switched off since stays off, as one that was off then is again.
      else if (k.startsWith("shut:") && desk.get(k) === undefined) put.run(k, v);
      else if (k.startsWith("follow:")) {
        // It may have been asked since: one that is still known stays as it is.
        const f = desk.get(k) ? null : afresh(read<Followup>(k));
        if (f) put.run(k, JSON.stringify(f));
      }
    }
    return true;
  }).immediate();
}

/** Where it comes from: a copy on this computer, or a file. all: the records are replaced too. */
interface Source { at: number; files: string[]; all: boolean; rows(file: string): Row[]; put(file: string, to: string): void }
function apply(main: Desk, c: Source, env: NodeJS.ProcessEnv, now: number, moved?: true): Back {
  const all = [main, ...main.others], from = new Map<Desk, Row[]>();
  // Read before anything is changed: a copy that is broken by now changes nothing.
  try { for (const d of all) { const f = nameOf(env, d.db.filename); if (c.files.includes(f)) from.set(d, c.rows(f)); } } catch { throw new NotBack("gone"); }
  let before: Copy | undefined;
  try { before = makeCopy("back", env, now, c.all); } catch { throw new NotBack("copy"); }
  const open = new Set(all.map((d) => nameOf(env, d.db.filename)));
  if (before?.missed.some((f) => open.has(f))) throw new NotBack("copy");
  // First of all nobody is answered any more, wherever that is.
  const other = all.filter((d) => !putBack(d, from.get(d), now, c.at) && from.has(d));
  if (isFree(main, now)) setFree(main, false, now);
  const mended: string[] = [], failed: string[] = [];
  const said = (f: string, e: unknown) => { failed.push(f); console.error("backup: " + f + ": " + String(e).slice(0, 200)); };
  // An app whose own database is broken could not be opened at all, and one of another computer is not here yet. It begins anew with what the copy has.
  for (const f of c.files.filter((x) => isDesk(x) && !open.has(x))) {
    const path = placeIn(env, f), there = existsSync(path);
    if (there ? sound(path) : !c.all) continue;
    try {
      const rows = c.rows(f);
      if (there) putAside(path);
      const d = new Desk(undefined, dirname(path));
      try { putBack(d, rows, now, c.at); mended.push(f); } finally { d.db.close(); }
    } catch (e) { said(f, e); }
  }
  for (const f of c.files.filter((x) => CHOICES.includes(x) || (RECORDS.includes(x) && (c.all || !sound(placeIn(env, x)))))) {
    const to = placeIn(env, f), base = f.endsWith(".sqlite"), part = to + "." + process.pid + ".back" + (base ? ".sqlite" : ".json");
    try {
      rmSync(part, { force: true });
      c.put(f, part);
      if (base) for (const x of ["-wal", "-shm"]) rmSync(to + x, { force: true });
      renameSync(part, to);
      if (RECORDS.includes(f)) mended.push(f);
    } catch (e) { rmSync(part, { force: true }); said(f, e); }
  }
  // A database that was put in place of another is opened by a new service.
  if (mended.some((f) => f.endsWith(".sqlite")) && main.get("generation")) main.set("generation", randomUUID());
  main.set("backup-last", { at: now, to: c.at, other: other.map((d) => d.ref), mended, failed, ...(moved ? { moved } : {}) } satisfies Last);
  main.event("*", "back");
  return { ...(before ? { before: before.id } : {}), other, mended, failed };
}
const newer = (its: string): boolean => { const a = parseVersion(version), b = parseVersion(its); return !!a && !!b && compareVersions(a, b) < 0; };

export function goBack(main: Desk, id: string, env: NodeJS.ProcessEnv = process.env, now = Date.now()): Back {
  const c = copies(env).find((x) => x.id === id);
  if (!c || c.files.some((f) => !existsSync(copyOf(env, id, f)))) throw new NotBack("gone");
  if (newer(c.version)) throw new NotBack("newer");
  const r = apply(main, { at: c.at, files: c.files, all: c.all === true, rows: (f) => rowsOf(copyOf(env, id, f)), put: (f, to) => copyFile(copyOf(env, id, f), to) }, env, now);
  if (c.all) { main.set("moved", null); forgetMoved(main); } else meetAgain(main, env);
  return r;
}

/** Everything that goes back with a copy and nothing else: no sign-ins, no sessions, nothing that is just being written. */
export function pack(env: NodeJS.ProcessEnv = process.env, now = Date.now()): Content {
  const c: Content = { at: now, version, from: originOf(env), desks: [], files: [], missed: [] };
  const dir = mkdtempSync(join(tmpdir(), "shikigami-backup-"));
  try {
    for (const f of present(env)) try {
      if (isDesk(f)) { c.desks.push({ file: f, rows: rowsOf(placeIn(env, f), true).filter((r) => carried(r.k)).flatMap((r): [string, string][] => { const v = r.k.startsWith("follow:") ? afresh(JSON.parse(r.v) as Followup | null) : undefined; return v === null ? [] : [[r.k, v ? JSON.stringify(v) : r.v]]; }) }); continue; }
      const to = join(dir, basename(f));
      copyFile(placeIn(env, f), to);
      c.files.push({ file: f, data: readFileSync(to).toString("base64") });
    } catch (e) { if (existsSync(placeIn(env, f))) { c.missed.push(f); console.error("backup: " + f + ": " + String(e).slice(0, 200)); } }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const lark = c.desks.find((d) => d.file === "home/oncall/desk.sqlite");
  if (!lark) throw new NotBack("gone");
  const self = lark.rows.some((r) => r[0] === "plan") ? rowsOf(placeIn(env, lark.file), true).find((r) => r.k === "self") : undefined;
  return self ? { ...c, self: JSON.parse(self.v) as string } : c;
}
const carried = (k: string): boolean => goes(k) || OWN_RULE.some((o) => o !== "mandate:" && (o.endsWith(":") ? k.startsWith(o) : k === o));
/** With whom each ID in Lark is, so that they are known again under another. Not signed in or not reached: the file is made without. */
export async function packAll(main: () => Desk, env: NodeJS.ProcessEnv = process.env, now = Date.now()): Promise<Content> {
  const c = pack(env, now), owner = c.desks.flatMap((d) => (d.file === "home/oncall/desk.sqlite" ? d.rows : [])).find((r) => r[0] === "plan")?.[1];
  if (c.self === undefined || owner === undefined) return c;
  const me = (JSON.parse(owner) as Plan).owner, ids = [...new Set(c.desks.flatMap((d) => d.rows.flatMap((r) => idsIn(r[0] + " " + r[1]))))].filter((x) => x !== me);
  if (ids.length === 0) return { ...c, people: [], all: 0 };
  try { return { ...c, people: await Promise.race([colleagues(main(), ids), Bun.sleep(45_000).then((): never => { throw Error("too slow"); })]), all: ids.length }; } catch (e) { console.error("backup: colleagues: " + String(e).slice(0, 120)); return { ...c, all: ids.length }; }
}
/** Of another computer? Then its records are taken as well. */
export const foreign = (c: Content, env: NodeJS.ProcessEnv = process.env): boolean => c.from !== originOf(env);

/** by: whether the app can ask, before it goes on, if the other computer has stopped. */
export function unpack(main: Desk, c: Content, env: NodeJS.ProcessEnv = process.env, now = Date.now(), by: "app" | "cli" = "cli"): Back {
  if (newer(c.version)) throw new NotBack("newer");
  const desks = new Map(c.desks.filter((d) => isDesk(d.file)).map((d) => [d.file, d.rows.filter((r) => typeof r[0] === "string" && typeof r[1] === "string" && carried(r[0])).map(([k, v]) => ({ k, v }))]));
  const files = new Map(c.files.filter((f) => known(f.file) && !isDesk(f.file)).map((f) => [f.file, f.data])), all = foreign(c, env);
  try { for (const rows of desks.values()) for (const r of rows) JSON.parse(r.v); } catch { throw new NotBack("gone"); }
  if (!main.isSetUp()) main.prepare();
  const r = apply(main, {
    at: c.at, files: [...desks.keys(), ...files.keys()], all, rows: (f) => desks.get(f)!,
    put(f, to) { mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); writeFileSync(to, Buffer.from(files.get(f)!, "base64"), { mode: 0o600 }); if (!sound(to)) throw Error("It cannot be read"); },
  }, env, now, all ? true : undefined);
  if (all) {
    main.set("moved", { at: now, by } satisfies Moved);
    // Not where this computer had an account of its own already: then that one stayed.
    const owner = (main.plan() as Plan | undefined)?.owner;
    if (typeof c.self === "string" && owner && !r.other.includes(main)) brought(main, owner, c.self, asColleagues(c.people), Number.isSafeInteger(c.all) ? c.all! : 0);
  }
  return r;
}
type Moved = { at: number; by: "app" | "cli" };
/** What is here came from another computer, and on-call has not gone on since. Is that one stopped? Both would answer. */
export const movedHere = (main: Desk): Moved | undefined => ([main, ...main.others].some((d) => d.get("paused")) ? main.get<Moved | null>("moved") ?? undefined : undefined);

/** A broken database is kept beside, for whoever may still get something out of it. */
const putAside = (path: string): void => { const at = Date.now(); for (const x of ["", "-wal", "-shm"]) if (existsSync(path + x)) renameSync(path + x, path.replace(/\.sqlite$/, ".broken-" + at + ".sqlite") + x); };
/** The desk, also where its database is broken: that is put aside then, so that a copy can take its place. */
export function deskAnyway(open: () => Desk, env: NodeJS.ProcessEnv = process.env): Desk {
  const path = placeIn(env, "home/oncall/desk.sqlite");
  if (existsSync(path) && !sound(path)) putAside(path);
  return open();
}
/** Beside the service: one copy a day. */
export async function followBackup(main: Desk, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  while (!main.stopping) {
    try { dailyCopy(env); main.set("backup-failed", null); } catch (e) { main.set("backup-failed", Date.now()); console.error("backup: " + String(e).slice(0, 200)); }
    for (let i = 0; i < 360 && !main.stopping; i++) await Bun.sleep(5_000);
  }
}
/** For the app. */
export const backupPage = (main: () => Desk, env: NodeJS.ProcessEnv = process.env): Backups => ({
  view(l) {
    const desk = main(), last = desk.get<Last | null>("backup-last"), mine = parseVersion(version), all = [desk, ...desk.others], iso = (at: number) => new Date(at).toISOString();
    return {
      ...(typeof desk.get("backup-failed") === "number" ? { failed: true } : {}),
      list: copies(env).map((c) => { const its = parseVersion(c.version); return { id: c.id, at: iso(c.at), why: c.why, version: c.version, ...(c.missed.length > 0 ? { gaps: true } : {}), ...(mine && its && compareVersions(mine, its) < 0 ? { newer: true } : {}) }; }),
      ...(last && Date.now() - last.at < 864e5 ? { last: { at: iso(last.at), to: iso(last.to), other: last.other.flatMap((r) => all.find((d) => d.ref === r)?.called(l) ?? []), ...(last.moved ? { moved: true, ...(movedView(desk) ? { people: movedView(desk) } : {}) } : {}), ...(last.failed?.length ? { failed: true } : {}) } } : {}),
    };
  },
  back(id) { goBack(main(), id, env); },
  async save(path, password) { if (!isAbsolute(path) || password.length < LEAST) throw new FileTrouble("format"); const c = await packAll(main, env); writeSealed(path, c, password); return c.missed.length === 0; },
  open(path, password, l) { const c = readSealed(path, password); if (newer(c.version)) throw new FileTrouble("newer"); return { at: c.at, detail: inside(c, foreign(c, env), l), go() { unpack(main(), c, env, Date.now(), "app"); } }; },
  moved: () => movedHere(main())?.by === "app",
  forget() { forgetCopies(env); },
});

const words: Record<Locale, { none: string; why: Record<Copy["why"], string>; gaps: string; how: string; usage: string; typed: string; ask: (when: string) => string; done: string; undo: (id: string) => string; other: (app: string) => string; no: Record<NoWay, string>; same: string }> = {
  en: { none: "No copies yet. The first is made once on-call runs.", why: { day: "daily", update: "before an update", back: "before going back" }, gaps: "part of it could not be read", how: "Go back to one: shikigami backup back <id>", usage: "Usage: shikigami backup | shikigami backup back <id>", typed: "Going back is for the user to do: in the Shikigami app, or in a terminal of their own",
    ask: (w) => "Go back to " + w + "? Covered chats, settings, people and follow-ups become what they were. Everything is paused afterwards. [y/N] ", done: "Done. Everything is paused: go on with shikigami oncall resume", undo: (id) => "To undo it: shikigami backup back " + id, other: (a) => a + " was left as it is, another account is signed in there now. It is paused too", no: { gone: "That copy is not there or cannot be read. Nothing was changed", newer: "That copy is from a newer Shikigami. Update first. Nothing was changed", copy: "What is there now could not be copied first, so nothing was changed" }, same: "Nothing was changed" },
  zh: { none: "还没有备份。值班开起来以后会存第一份。", why: { day: "每天一份", update: "更新前", back: "恢复前" }, gaps: "有一部分没读到", how: "恢复到某一份：shikigami backup back <编号>", usage: "用法: shikigami backup | shikigami backup back <编号>", typed: "恢复要用户本人来做，在式神 App 里点，或者在自己的终端里运行",
    ask: (w) => "恢复到 " + w + "？接管、设置、人脉和跟进会变回那时的样子，恢复后全部暂停。[y/N] ", done: "已恢复，现在全部暂停。继续值班：shikigami oncall resume", undo: (id) => "想退回去：shikigami backup back " + id, other: (a) => a + " 没有动，现在登录的是另一个账号。它也暂停了", no: { gone: "这份备份不在了，或者读不出来。什么都没动", newer: "这份备份来自更新的式神，先更新再恢复。什么都没动", copy: "没能先给现在的数据留一份，所以什么都没动" }, same: "什么都没动" },
  ja: { none: "バックアップはまだありません。当番が動き始めると最初の 1 つを作ります。", why: { day: "毎日", update: "更新の前", back: "復元の前" }, gaps: "一部を読み取れませんでした", how: "復元する: shikigami backup back <番号>", usage: "使い方: shikigami backup | shikigami backup back <番号>", typed: "復元はご本人が行ってください。式神アプリか、ご自分のターミナルでできます",
    ask: (w) => w + " に戻しますか？対応するチャット、設定、人の情報、フォローアップがその時の状態に戻り、すべて一時停止になります。[y/N] ", done: "復元しました。すべて一時停止中です。再開: shikigami oncall resume", undo: (id) => "取り消す: shikigami backup back " + id, other: (a) => a + " は別のアカウントでログイン中のため、そのままです。こちらも一時停止しました", no: { gone: "そのバックアップがないか、読み取れません。何も変更していません", newer: "新しい版の式神で作ったバックアップです。先に更新してください。何も変更していません", copy: "今のデータを先に保存できなかったため、何も変更していません" }, same: "何も変更していません" },
  es: { none: "Aún no hay copias. La primera se hace cuando la guardia esté en marcha.", why: { day: "diaria", update: "antes de actualizar", back: "antes de restaurar" }, gaps: "una parte no se pudo leer", how: "Volver a una: shikigami backup back <id>", usage: "Uso: shikigami backup | shikigami backup back <id>", typed: "Restaurar le toca al usuario: en la app Shikigami o en su propia terminal",
    ask: (w) => "¿Volver a " + w + "? Los chats cubiertos, los ajustes, las personas y los seguimientos quedarán como entonces, y todo en pausa. [y/N] ", done: "Hecho. Todo está en pausa; para seguir: shikigami oncall resume", undo: (id) => "Para deshacerlo: shikigami backup back " + id, other: (a) => a + " queda como está: ahora hay otra cuenta. También está en pausa", no: { gone: "Esa copia no está o no se puede leer. No se cambió nada", newer: "Esa copia es de un Shikigami más nuevo. Actualiza primero. No se cambió nada", copy: "No se pudo guardar antes lo que hay ahora, así que no se cambió nada" }, same: "No se cambió nada" },
};
const fileWords: Record<Locale, { made: (when: string, version: string) => string; missed: string; foreign: string; nobody: string; no: Record<BadFile, string>; password: string; again: string; short: string; differ: string; saved: (path: string) => string; there: string; ask: string; usage: string; signin: string; part: string; stopped: string }> = {
  en: { made: (w, v) => "Made " + w + " with Shikigami " + v + ".", missed: "Part of it could not be read when it was made.", foreign: "It is from another computer. Stop on-call there first: with both running, people get two answers. The daily report, memory, dates and to-dos here are replaced too.", nobody: "Your colleagues could not be looked up in Lark when it was made. If this computer uses another Lark app, what was learned about them is learned anew.", no: { format: "This is no backup of Shikigami, or it is damaged", password: "The password is wrong, or the file is damaged", newer: "This file is from a newer Shikigami. Update first" },
    password: "Password: ", again: "The same again: ", short: "At least " + LEAST + " characters", differ: "The two are not the same", saved: (p) => "Saved to " + p + ". Without the password nobody can open it, and it cannot be recovered. Keep it.", there: "There is a file of that name already", ask: "Go back to it? Everything is paused afterwards. [y/N] ", usage: "Usage: shikigami backup save <file> | shikigami backup open <file>", signin: "Sign in to the chat apps on this computer, then run shikigami oncall prepare", part: "Some of it could not be put in place. Stop on-call and try once more", stopped: "What is here came from another computer. Is on-call stopped there? With both running, people get two answers. [y/N] " },
  zh: { made: (w, v) => w + " 存的，式神 " + v + "。", missed: "存的时候有一部分没读到。", foreign: "这份来自另一台电脑。先停掉那台的值班，两台都开着会重复回复。这台上的日报、记忆、日程和待办也会换掉。", nobody: "存的时候没能在飞书里查到同事。这台电脑用的飞书应用不同的话，同事的资料要重新学。", no: { format: "这不是式神的备份文件，或者文件坏了", password: "密码不对，或者文件坏了", newer: "这份文件来自更新的式神，先更新" },
    password: "密码：", again: "再输一遍：", short: "至少 " + LEAST + " 个字符", differ: "两次输的不一样", saved: (p) => "已存到 " + p + "。没有密码谁也打不开，忘了也找不回来，请记好。", there: "已经有同名的文件", ask: "用它恢复？恢复后全部暂停。[y/N] ", usage: "用法: shikigami backup save <文件> | shikigami backup open <文件>", signin: "接着在这台电脑上登录各聊天软件，再运行 shikigami oncall prepare", part: "有一部分没换成。先停掉值班，再试一次", stopped: "这里的数据来自另一台电脑。那台的值班停了吗？两台都开着会重复回复。[y/N] " },
  ja: { made: (w, v) => w + " に式神 " + v + " で保存。", missed: "保存時に一部を読み取れませんでした。", foreign: "別のコンピューターのものです。先にそちらの当番を止めてください。両方動いていると返信が重複します。このコンピューターの日報、記憶、予定、ToDo も置き換わります。", nobody: "保存時に Lark で同僚を確認できませんでした。このコンピューターの Lark アプリが違う場合、同僚の情報は学び直しになります。", no: { format: "式神のバックアップではないか、ファイルが壊れています", password: "パスワードが違うか、ファイルが壊れています", newer: "新しい版の式神で作ったファイルです。先に更新してください" },
    password: "パスワード: ", again: "もう一度: ", short: LEAST + " 文字以上にしてください", differ: "2 回の入力が一致しません", saved: (p) => p + " に保存しました。パスワードがないと誰も開けず、復旧もできません。控えておいてください。", there: "同じ名前のファイルがあります", ask: "これで復元しますか？復元後はすべて一時停止になります。[y/N] ", usage: "使い方: shikigami backup save <ファイル> | shikigami backup open <ファイル>", signin: "次にこのコンピューターで各チャットアプリにログインし、shikigami oncall prepare を実行してください", part: "一部を置き換えられませんでした。当番を止めてからもう一度お試しください", stopped: "ここのデータは別のコンピューターのものです。そちらの当番は止めましたか？両方動いていると返信が重複します。[y/N] " },
  es: { made: (w, v) => "Hecha el " + w + " con Shikigami " + v + ".", missed: "Una parte no se pudo leer al hacerla.", foreign: "Es de otro equipo. Detén antes la guardia allí: con las dos en marcha se responde dos veces. También se sustituyen el informe diario, la memoria, las fechas y las tareas de este equipo.", nobody: "Al hacerla no se pudo consultar a tus colegas en Lark. Si este equipo usa otra app de Lark, lo aprendido sobre ellos se aprende de nuevo.", no: { format: "No es una copia de Shikigami o está dañada", password: "La contraseña no es correcta o el archivo está dañado", newer: "El archivo es de un Shikigami más nuevo. Actualiza primero" },
    password: "Contraseña: ", again: "Otra vez: ", short: "Al menos " + LEAST + " caracteres", differ: "No coinciden", saved: (p) => "Guardada en " + p + ". Sin la contraseña nadie puede abrirla ni recuperarla. Guárdala bien.", there: "Ya hay un archivo con ese nombre", ask: "¿Restaurar con ella? Después todo queda en pausa. [y/N] ", usage: "Uso: shikigami backup save <archivo> | shikigami backup open <archivo>", signin: "Ahora inicia sesión en los chats en este equipo y ejecuta shikigami oncall prepare", part: "Una parte no se pudo sustituir. Detén la guardia e inténtalo otra vez", stopped: "Estos datos vienen de otro equipo. ¿Está detenida allí la guardia? Con las dos en marcha se responde dos veces. [y/N] " },
};
/** What the user should know of a file before they say yes. */
const inside = (c: Content, other: boolean, l: Locale): string => { const w = fileWords[l]; return [w.made(when(c.at), c.version), ...(c.missed.length > 0 ? [w.missed] : []), ...(other ? [w.foreign] : []), ...(other && c.all && !c.people ? [w.nobody] : [])].join("\n"); };
const yes = (said: string | null): boolean => /^(?:y|yes|是|好|はい|s|sí|si)$/i.test(said?.trim() ?? "");
/** Before on-call goes on with what came from another computer: undefined where there is nothing to ask. */
export function stoppedThere(main: Desk, l: Locale, ask: (q: string) => string | null): boolean { return !movedHere(main) || yes(ask(fileWords[l].stopped)); }

/** `shikigami backup save` and `open`. */
export async function fileCommand(open: () => Desk, args: string[], l: Locale, io: { person: boolean; ask: (q: string) => string | null; hidden: (q: string) => Promise<string>; say: (s: string) => void }, env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const w = fileWords[l], no = (s: string) => { io.say(s); return 1; };
  if (args.length !== 2 || !args[1] || args[1].startsWith("-")) return no(w.usage);
  if (!io.person) return no(words[l].typed);
  const path = resolve(args[1]);
  try {
    if (args[0] === "save") {
      if (existsSync(path)) return no(w.there);
      const password = await io.hidden(w.password);
      if (password.length < LEAST) return no(w.short);
      if ((await io.hidden(w.again)) !== password) return no(w.differ);
      const c = await packAll(open, env);
      writeSealed(path, c, password);
      io.say([w.saved(path), ...(c.missed.length > 0 ? [w.missed] : [])].join("\n"));
      return 0;
    }
    if (!existsSync(path)) return no(w.no.format);
    const c = readSealed(path, await io.hidden(w.password)), other = foreign(c, env);
    if (newer(c.version)) return no(w.no.newer);
    io.say(inside(c, other, l));
    if (!yes(io.ask(w.ask))) return no(words[l].same);
    const main = open(), r = unpack(main, c, env);
    io.say([words[l].done, ...r.other.map((d) => words[l].other(d.called(l))), ...(r.failed.length > 0 ? [w.part] : []), ...(other ? [w.signin] : []), ...(r.before ? [words[l].undo(r.before)] : [])].join("\n"));
    return r.failed.length > 0 ? 1 : 0;
  } catch (e) {
    if (e instanceof FileTrouble) return no(w.no[e.why]);
    if (e instanceof NotBack) return no(words[l].no[e.why]);
    throw e;
  }
}
export const notBack = (e: NotBack, l: Locale): string => words[l].no[e.why];
const when = (at: number): string => new Date(at).toLocaleString("sv").slice(0, 16);

/** `shikigami backup`. person: somebody sits at this terminal, and no session runs it. */
export function backupCommand(open: () => Desk, args: string[], l: Locale, io: { person: boolean; ask: (q: string) => string | null; say: (s: string) => void }, env: NodeJS.ProcessEnv = process.env): number {
  const w = words[l], list = copies(env);
  if (args.length === 0) {
    io.say(list.length === 0 ? w.none : [...list.map((c) => [c.id, when(c.at), w.why[c.why], c.version, ...(c.missed.length > 0 ? [w.gaps] : [])].join("  ")), "", w.how].join("\n"));
    return 0;
  }
  const c = list.find((x) => x.id === args[1]);
  if (args[0] !== "back" || args.length !== 2) { io.say(w.usage); return 1; }
  if (!io.person) { io.say(w.typed); return 1; }
  if (!c) { io.say(w.no.gone); return 1; }
  if (!yes(io.ask(w.ask(when(c.at))))) { io.say(w.same); return 1; }
  const main = open();
  try {
    const r = goBack(main, c.id, env);
    io.say([w.done, ...r.other.map((d) => w.other(d.called(l))), ...(r.before ? [w.undo(r.before)] : [])].join("\n"));
    return 0;
  } catch (e) { if (!(e instanceof NotBack)) throw e; io.say(w.no[e.why]); return 1; }
}
