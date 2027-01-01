// Every Claude Code and Codex conversation on this Mac, to find one again (docs/sessions.md). The transcripts are only
// read. What is needed from them is kept in a database beside them that never leaves this Mac: the list comes from
// there, and only what was added to a transcript since the last look is read.
import { constants, Database } from "bun:sqlite";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, sep } from "node:path";
import { redact } from "../report.ts";
import { picksIn } from "./picks.ts";
import { codexAddress } from "./address.ts";

export type Agent = "claude" | "codex";

export interface Past {
  id: string; agent: Agent; title: string;
  /** Where it was started; it can only be resumed there. */
  dir: string;
  /** When something was last said, in ms. */
  last: number;
  /** Someone typed in it, and more than one quick question. */
  worth: boolean;
  pinned: boolean;
}
/** What a session is about and what it does now, for a line in a list. Private details are cut out. */
export interface Doing {
  id: string; title: string; dir: string;
  /** Empty when nothing in the last part of the transcript tells. */
  text: string;
  /** Claude Code's own summary, the last status it gave, or the last thing the user typed. */
  from: "summary" | "status" | "prompt" | "";
  /** When `text` was written, and when something was last said, in ms. */
  at: number; last: number;
  /** The talk went on for long after `text`: say when it is from. */
  stale: boolean;
  /** How it says it stands, while nothing was said since. */
  stood?: Stood;
}
/** A line `[ocs-status: done] why` at the end of a turn. */
export interface Stood { state: string; text: string; at: number; /** The choices it gave with a question. */ picks?: string[] }
export interface Roots { claude: string; codex: string; db: string }
export const roots = (env: NodeJS.ProcessEnv = process.env, home = homedir()): Roots => ({
  claude: env.CLAUDE_CONFIG_DIR || join(home, ".claude"), codex: env.CODEX_HOME || join(home, ".codex"),
  db: join(env.SHIKIGAMI_HOME || join(home, ".shikigami"), "sessions.sqlite"),
});

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const CLAUDE_FILE = new RegExp("^(" + UUID + ")\\.jsonl$"), CODEX_FILE = new RegExp("(" + UUID + ")\\.jsonl$");
const HEAD = 256 * 1024, TAIL = 64 * 1024, CHUNK = 4 * 1024 * 1024;
/** One quick question and its answer is not worth a place in the list. */
const FEW = 10;
/** How much of the end of a transcript is read for what a session does, how often at most, and how long its word holds
 * once the talk goes on. */
const RECENT = [1, 4, 16].map((mb) => mb * 1024 * 1024), AGAIN = 15_000, HOLDS = 30 * 60_000, LOOK_AGAIN = 60_000;
/** Changes when what is read from a transcript changes; everything is read again then. */
const VERSION = 1;

type Row = { id: string; agent: Agent; path: string; size: number; mtime: number; at: number; dir: string; title: string; first: string; entry: string; typed: number; replies: number; last: number };
type Marks = { pins: Set<string>; tabs: Map<string, string> };
/** What some lines of a transcript say. */
type Found = Partial<Pick<Row, "dir" | "title" | "first" | "entry" | "last">> & { name?: string; typed: number; replies: number; text: string[]; now?: Partial<Record<"summary" | "status" | "prompt", { text: string; at: number }>>; stood?: Stood;
  /** Claude Code's own check stopped a step of it, and nothing was typed since. `said`: its words after that. `went`: how
   * many steps went well later. `status`: what it says of itself at the end. */
  denied?: { at: number; said: string; went: number; status?: string } };

const oneLine = (s: string) => [...s.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim()].slice(0, 80).join("");
const words = (content: unknown): string => typeof content === "string" ? content
  : Array.isArray(content) ? content.filter((p) => p?.type === "text" && typeof p.text === "string").map((p) => p.text).join("\n") : "";
const LINK = /^[a-z][a-z0-9+.-]*:\/\/\S+\s*/i;
/** Without a link in front, which tells nobody anything. */
const readable = (s: string): string => { let t = s.trim(); while (LINK.test(t)) t = t.replace(LINK, ""); return /[\p{L}\p{N}]/u.test(t) ? t : ""; };
const flat = (s: string) => [...s.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim()].slice(0, 600).join("");
/** What the user typed, unless it is a command, a link or a notice. */
const sentence = (said: string) => (/^(?:[</]|\[(?:ocs|shikigami|Request interrupted))/.test(said) ? "" : readable(flat(said)));
function statusIn(said: string, at: number, into: Found): void {
  const reason = [...said.matchAll(/^\[ocs-status: ?[a-z-]+\][ \t]*(\S.*)$/gm)].at(-1)?.[1];
  if (reason) (into.now ??= {}).status = { text: flat(reason), at };
  const last = [...said.matchAll(/^\[ocs-status: ?([a-z-]+)\](.*)$/gm)].at(-1);
  if (last) { const picks = last[1] === "needs-user" ? picksIn(said) : []; into.stood = { state: last[1]!, text: flat(last[2]!), at, ...(picks.length > 0 ? { picks } : {}) }; }
}
const slug = (dir: string) => dir.replace(/[^a-zA-Z0-9]/g, "-");

/** Whether the user wrote this row. Other sessions, notices and hooks also arrive as "user". */
export function byHand(o: any): boolean {
  if (o.isMeta || o.isSidechain || o.isCompactSummary || o.toolUseResult !== undefined || o.entrypoint === "sdk-cli") return false;
  const kind = typeof o.origin === "object" ? o.origin?.kind : o.origin;
  // Transcripts from before there was an origin.
  return kind !== undefined && kind !== null ? kind === "human" : !words(o.message?.content).trimStart().startsWith("<");
}

function claudeLine(line: Buffer, into: Found, folder: string): void {
  // Most of a transcript is the output of tools: cheap to skip, dear to parse.
  // The order of the fields says nothing: of the system's lines only a summary is of use, wherever its type stands.
  const head = line.toString("latin1", 0, 400);
  if (head.startsWith('{"type":"') && !/^\{"type":"(custom-title|ai-title|agent-name|user|assistant)"/.test(head) && !(head.startsWith('{"type":"system"') && line.includes('"away_summary"'))) return;
  if (line.includes('"toolUseResult"') || line.includes('"type":"tool_result"')) {
    if (!line.includes('"toolDenialKind":"automode-blocked"')) { if (into.denied && !line.includes('"is_error":true') && !line.includes('"isSidechain":true')) into.denied.went++; return; }
    try { const d = JSON.parse(line.toString("utf8")); if (!d.isSidechain && d.toolDenialKind === "automode-blocked") into.denied = { at: Date.parse(d.timestamp) || 0, said: "", went: 0 }; } catch { /* not a whole line */ }
    return;
  }
  let o: any;
  try { o = JSON.parse(line.toString("utf8")); } catch { return; }
  if (o.type === "custom-title" && typeof o.customTitle === "string") { into.title = o.customTitle; return; }
  if (o.type === "ai-title" || o.type === "agent-name") { into.name = oneLine(o.aiTitle ?? o.agentName ?? "") || into.name; return; }
  if (o.type === "system" && o.subtype === "away_summary" && typeof o.content === "string" && !o.isSidechain) {
    const text = flat(o.content.replace(/\s*\((?:turn off|disable) recaps[^)]*\)\s*$/i, ""));
    if (text) (into.now ??= {}).summary = { text, at: Date.parse(o.timestamp) || 0 };
    return;
  }
  if (o.type !== "user" && o.type !== "assistant") return;
  if (typeof o.cwd === "string" && (into.dir === undefined || (slug(into.dir) !== folder && slug(o.cwd) === folder))) into.dir = o.cwd;
  if (typeof o.entrypoint === "string") into.entry ??= o.entrypoint;
  if (o.isSidechain) return;
  const at = Date.parse(o.timestamp), said = words(o.message?.content).trim();
  if (o.type === "assistant") {
    into.replies++;
    if (said) {
      into.text.push(said);
      statusIn(said, at || 0, into);
      if (into.denied) { into.denied.said = flat(said.replace(/^\[ocs-status:.*$/gm, "")) || into.denied.said; into.denied.status = [...said.matchAll(/^\[ocs-status: ?([a-z-]+)\]/gm)].at(-1)?.[1] ?? (into.denied.status === "done" ? "done" : undefined); }
    }
  } else {
    if (!byHand(o)) return;
    into.typed++;
    into.denied = undefined; // they know, and said what they think
    into.stood = undefined;
    if (said) {
      into.text.push(said);
      const text = sentence(said);
      if (text) { into.first ??= oneLine(text); (into.now ??= {}).prompt = { text, at: at || 0 }; }
    }
  }
  if (at > 0) into.last = Math.max(into.last ?? 0, at);
}

function codexLine(line: Buffer, into: Found): void {
  if (!/"type":"message"/.test(line.toString("latin1", 0, 300))) return;
  try {
    const o = JSON.parse(line.toString("utf8")), m = o.payload, at = Date.parse(o.timestamp);
    if (o.type !== "response_item" || m?.type !== "message" || !Array.isArray(m.content)) return;
    const said = m.content.filter((p: any) => typeof p?.text === "string").map((p: any) => p.text).join("\n").trim();
    // What Codex tells the model about the machine and the project also comes as the user's.
    if (m.role === "user" && said !== "" && !/^(<|# AGENTS\.md)/.test(said)) {
      into.typed++;
      into.stood = undefined;
      const text = sentence(said);
      if (text) { into.first ??= oneLine(text); (into.now ??= {}).prompt = { text, at: at || 0 }; }
    } else if (m.role === "assistant") { into.replies++; statusIn(said, at || 0, into); } else return;
    into.text.push(said);
    if (at > 0) into.last = Math.max(into.last ?? 0, at);
  } catch { /* not a line we know */ }
}

/** Whole lines from `from` on, and where the next look begins. The last line may still be being written. */
export function* lines(fd: number, from: number, to: number): Generator<{ line: Buffer; end: number }> {
  let rest = Buffer.alloc(0), at = from;
  const chunk = Buffer.alloc(CHUNK);
  while (at < to) {
    const n = readSync(fd, chunk, 0, Math.min(CHUNK, to - at), at);
    if (n <= 0) return;
    const buf = rest.length === 0 ? chunk.subarray(0, n) : Buffer.concat([rest, chunk.subarray(0, n)]), base = at + n - buf.length;
    at += n;
    let begin = 0;
    for (let nl = buf.indexOf(10, rest.length); nl >= 0; nl = buf.indexOf(10, begin)) {
      yield { line: buf.subarray(begin, nl), end: base + nl + 1 };
      begin = nl + 1;
    }
    rest = Buffer.from(buf.subarray(begin));
  }
}

// A rollout can be hundreds of MB. Start at its tail and ignore the first partial line.
function lastPermission(path: string): unknown {
  const fd = openSync(path, "r");
  try {
    const size = statSync(path).size;
    for (let bytes = TAIL; ; bytes *= 2) {
      const from = Math.max(0, size - bytes);
      let partial = from > 0, found = false, profile: unknown;
      for (const { line } of lines(fd, from, size)) {
        if (partial) { partial = false; continue; }
        if (!line.subarray(0, 300).includes('"turn_context"')) continue;
        const event = JSON.parse(line.toString("utf8"));
        if (event.type !== "turn_context") continue;
        found = true;
        profile = event.payload?.active_permission_profile?.id;
      }
      if (found || !from) return profile;
    }
  } finally { closeSync(fd); }
}

/** Where in a transcript a time begins, or a little before: lines are in the order they were written. */
function seek(fd: number, size: number, from: number): number {
  const part = Buffer.alloc(1024 * 1024);
  let lo = 0, hi = size;
  while (hi - lo > part.length) {
    const mid = Math.floor((lo + hi) / 2), n = readSync(fd, part, 0, part.length, mid), at = Date.parse(/"timestamp":"(20[^"]{10,30})"/.exec(part.toString("latin1", 0, n))?.[1] ?? "");
    if (at < from) lo = mid; else hi = mid;
  }
  return lo;
}

/** A transcript of which something was not read yet. */
export type Stale = { id: string; agent: Agent; path: string; size: number; mtime: number; row?: Row };

/** What stands at the start and right before `at`: another print there, and the file was written anew. */
const EDGE = 4096;
function print(fd: number, at: number): string {
  const n = Math.min(EDGE, at), buf = Buffer.alloc(2 * n);
  return Bun.hash(buf.subarray(0, readSync(fd, buf, 0, n, 0) + readSync(fd, buf, n, n, at - n))).toString(36);
}

/** Changed without having grown: nobody added a line, so it is another text. `size` is -1 while it was only glanced at. */
const rewritten = (f: { size: number; mtime: number }, had: { size: number; mtime: number }) => had.size >= 0 && f.size <= had.size && (f.size !== had.size || f.mtime !== had.mtime);

export class History {
  private db: Database;
  /** Some transcripts could not be looked at the last time: what is shown of them may be old. */
  unreadable = false;
  constructor(private at: Roots = roots()) {
    mkdirSync(dirname(at.db), { recursive: true, mode: 0o700 });
    this.db = new Database(at.db);
    chmodSync(at.db, 0o600); // what was said in the sessions is in here
    this.db.exec("pragma busy_timeout=5000; pragma journal_mode=wal; pragma synchronous=normal; pragma secure_delete=on");
    this.db.exec(`create table if not exists sessions(id text primary key, agent text, path text, size integer, mtime integer, at integer, dir text, title text, first text, entry text, typed integer, replies integer, last integer);
      create table if not exists said(id text, body text); create index if not exists said_id on said(id);
      create table if not exists pins(id text primary key); create table if not exists starts(id text primary key, cwd text, args text); create table if not exists terminals(id text primary key, app text);
      create table if not exists tabs(id text primary key, name text);
      create table if not exists prints(id text primary key, at integer, print text)`);
    const v = (this.db.query("pragma user_version").get() as { user_version: number }).user_version;
    if (v !== VERSION) this.db.exec("delete from sessions; delete from said; pragma user_version=" + VERSION);
  }
  close(): void { this.db.close(); }

  private rows(): Map<string, Row> { return new Map((this.db.query("select * from sessions").all() as Row[]).map((r) => [r.id, r])); }

  /** The transcripts there are, by what the file system says, and which files and directories it would not show. */
  private files(): { files: Map<string, { agent: Agent; path: string; size: number; mtime: number }>; unread: string[] } {
    const out = new Map<string, { agent: Agent; path: string; size: number; mtime: number }>(), unread: string[] = [];
    // Only what is surely not there is gone.
    const no = (path: string, error: unknown) => { if (!["ENOENT", "ENOTDIR"].includes((error as { code?: string }).code ?? "")) unread.push(path); };
    const put = (id: string, agent: Agent, path: string) => { try { const f = statSync(path); if (f.isFile()) out.set(id, { agent, path, size: f.size, mtime: Math.trunc(f.mtimeMs) }); } catch (error) { no(path, error); } };
    const list = (dir: string) => { try { return readdirSync(dir); } catch (error) { no(dir, error); return []; } };
    const projects = join(this.at.claude, "projects");
    for (const d of list(projects)) for (const f of list(join(projects, d))) { const id = CLAUDE_FILE.exec(f)?.[1]; if (id) put(id, "claude", join(projects, d, f)); }
    // By hand: read as a whole, one directory that is closed would hide all of them.
    const walk = (dir: string) => {
      let all;
      try { all = readdirSync(dir, { withFileTypes: true }); } catch (error) { return no(dir, error); }
      for (const f of all) { const path = join(dir, f.name); if (f.isDirectory()) walk(path); else { const id = CODEX_FILE.exec(f.name)?.[1]; if (id) put(id, "codex", path); } }
    };
    walk(join(this.at.codex, "sessions"));
    return { files: out, unread };
  }

  /** Codex keeps its own list, with titles and where each came from. */
  private codex(): Map<string, { cwd: string; title: string; first: string; source: string; by: string | null; archived: number }> {
    try {
      const name = readdirSync(this.at.codex).filter((f) => /^state_\d+\.sqlite$/.test(f)).sort((a, b) => parseInt(b.slice(6)) - parseInt(a.slice(6)))[0];
      if (name === undefined) return new Map();
      const path = join(this.at.codex, name), sql = "select id,cwd,title,first_user_message as first,source,thread_source as by,archived,name from threads";
      const read = (db: Database) => { try { return db.query(sql).all() as any[]; } finally { db.close(); } };
      let all: any[];
      try { all = read(new Database(path, { readonly: true })); }
      // Closed cleanly there is no log beside it, and SQLite wants to create one.
      catch { all = read(new Database("file:" + encodeURI(path) + "?immutable=1", constants.SQLITE_OPEN_READONLY | constants.SQLITE_OPEN_URI)); }
      return new Map(all.map((t) => [t.id, { ...t, title: t.name || t.title }]));
    } catch { return new Map(); }
  }

  /** What still has to be read, newest first. Looks at every transcript there is: whoever needs it twice passes it on. */
  stale(): Stale[] {
    const rows = this.rows(), { files, unread } = this.files();
    this.unreadable = unread.length > 0;
    const gone = [...rows.values()].filter((r) => !files.has(r.id) && !unread.some((x) => r.path === x || r.path.startsWith(x + sep))).map((r) => r.id);
    if (gone.length > 0) this.db.transaction(() => { for (const id of gone) { this.db.query("delete from sessions where id=?").run(id); this.db.query("delete from said where id=?").run(id); this.db.query("delete from prints where id=?").run(id); } })();
    return [...files].map(([id, f]) => ({ id, ...f, row: rows.get(id) })).filter((f) => f.row === undefined || f.row.size !== f.size || f.row.mtime !== f.mtime || f.row.path !== f.path)
      .sort((a, b) => b.mtime - a.mtime);
  }
  /** Transcripts never looked at. */
  unseen(of = this.stale()): number { return of.filter((f) => f.row === undefined).length; }
  /** Bytes not read yet. */
  pending(of = this.stale()): number { return of.reduce((n, f) => n + Math.max(0, f.size - (f.row === undefined || rewritten(f, f.row) ? 0 : f.row.at)), 0); }

  /** The title and directory of transcripts never seen, from their first and last part: enough for the list. `only`: the
   * start of an ID. */
  glance(only = "", of = this.stale()): void {
    const unread = of.filter((f) => f.row === undefined && f.id.startsWith(only));
    // Codex's own list is long, and an ID that nobody knows is asked for again and again.
    if (unread.length === 0) return;
    const codex = this.codex();
    for (const f of unread) {
      const got: Found = { typed: 0, replies: 0, text: [] };
      try {
        const fd = openSync(f.path, "r"), folder = basename(dirname(f.path));
        try {
          const read = (from: number, to: number) => { for (const { line } of lines(fd, from, to)) if (f.agent === "claude") claudeLine(line, got, folder); else codexLine(line, got); };
          read(0, Math.min(HEAD, f.size));
          if (f.size > HEAD) read(Math.max(HEAD, f.size - TAIL), f.size);
        } finally { closeSync(fd); }
      } catch { continue; }
      // Read in full later: `size` says that nothing was yet.
      this.save(f, got, codex, 0, -1);
    }
  }

  /** Reads what is new. Reading the first time takes a while: about a minute for 15 GB. */
  read(progress: () => void = () => {}, of = this.stale()): void {
    if (of.length === 0) return;
    const codex = this.codex();
    for (const f of of) {
      try {
        const fd = openSync(f.path, "r"), folder = basename(dirname(f.path));
        try {
          const had = f.row && (this.db.query("select at,print from prints where id=?").get(f.id) as { at: number; print: string } | null);
          const anew = f.row !== undefined && (rewritten(f, f.row) || (had != null && had.at === f.row.at && had.at <= f.size && print(fd, had.at) !== had.print));
          const old = f.row !== undefined && !anew && f.row.path === f.path && f.row.at <= f.size ? f.row : undefined, from = old?.at ?? 0;
          const got: Found = { typed: 0, replies: 0, text: [], ...(old?.at ? { dir: old.dir || undefined, entry: old.entry || undefined, first: old.first || undefined } : {}) };
          let at = from;
          for (const { line, end } of lines(fd, from, f.size)) { if (f.agent === "claude") claudeLine(line, got, folder); else codexLine(line, got); at = end; }
          this.save(f, got, codex, at, f.size, from, { anew, print: print(fd, at) });
        } finally { closeSync(fd); }
      } catch { /* deleted or locked: next time */ }
      progress();
    }
  }

  private save(f: { id: string; agent: Agent; path: string; mtime: number }, got: Found, codex: ReturnType<History["codex"]>, at: number, size: number, from?: number, whole?: { anew: boolean; print: string }): void {
    this.db.transaction(() => {
      let now = this.db.query("select * from sessions where id=?").get(f.id) as Row | null;
      // Someone else read the same part in the meantime.
      if (from !== undefined ? (now?.at ?? 0) !== from && from !== 0 : now !== null) return;
      if (whole?.anew) now = null; // nothing of the text before
      const add = from !== undefined && from > 0 ? now : null, c = f.agent === "codex" ? codex.get(f.id) : undefined;
      if (from === 0) this.db.query("delete from said where id=?").run(f.id);
      const row: Row = {
        id: f.id, agent: f.agent, path: f.path, size, mtime: f.mtime, at, dir: c?.cwd ?? got.dir ?? add?.dir ?? now?.dir ?? "", title: c ? oneLine(c.title ?? "") : oneLine(got.title ?? "") || (add ?? now)?.title || got.name || "",
        first: (c && oneLine(c.first ?? "")) || (got.first ?? now?.first ?? ""), entry: c ? (c.archived ? "archived" : c.by === "subagent" || c.source.startsWith("{") ? "subagent" : c.source) : f.agent === "codex" ? "unknown" : got.entry ?? now?.entry ?? "",
        typed: (add?.typed ?? 0) + got.typed, replies: (add?.replies ?? 0) + got.replies, last: Math.max(add?.last ?? 0, got.last ?? 0),
      };
      this.db.query("insert or replace into sessions values($id,$agent,$path,$size,$mtime,$at,$dir,$title,$first,$entry,$typed,$replies,$last)")
        .run(Object.fromEntries(Object.entries(row).map(([k, v]) => ["$" + k, v])) as Record<string, string | number>);
      if (whole) this.db.query("insert or replace into prints values(?,?,?)").run(f.id, at, whole.print);
      if (from !== undefined && got.text.length > 0) this.db.query("insert into said values(?,?)").run(f.id, got.text.join("\n"));
    }).immediate();
  }

  /** What the tab of a session was called when it was last seen: the name the user knows it by. */
  tab(id: string, name: string): void { this.db.query("insert into tabs values(?,?) on conflict(id) do update set name=excluded.name where name<>excluded.name").run(id, name); }
  private marks(): Marks {
    const pins = this.db.query("select id from pins").all() as { id: string }[], tabs = this.db.query("select id,name from tabs").all() as { id: string; name: string }[];
    return { pins: new Set(pins.map((p) => p.id)), tabs: new Map(tabs.map((t) => [t.id, t.name])) };
  }

  private past(r: Row, { pins, tabs }: Marks): Past {
    const own = r.agent === "claude" ? r.entry !== "" && r.entry !== "sdk-cli" : r.entry === "cli";
    return { id: r.id, agent: r.agent, title: [tabs.get(r.id), r.title, r.first].map((x) => readable(x ?? "")).find(Boolean) || basename(r.dir) || r.title || r.id.slice(0, 8), dir: r.dir, last: r.last || r.mtime, pinned: pins.has(r.id),
      worth: own && (r.typed > 1 || (r.typed === 1 && r.replies >= FEW)) };
  }

  /** Newest first. With words: those that have all of them in the title, the directory or what was said. */
  list(query = ""): Past[] {
    const marks = this.marks();
    // A subagent's transcript belongs to the session that started it.
    let rows = [...this.rows().values()].filter((r) => r.entry !== "subagent");
    const all = rows.length;
    // The longest first, as the fewest have it: then the others are only looked for in those.
    for (const w of [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length)) {
      if (rows.length === 0) break;
      const few = rows.length * 4 < all, like = "%" + w.replace(/[\\%_]/g, "\\$&") + "%";
      const said = new Set((this.db.query("select distinct id from said where " + (few ? "id in (select value from json_each(?)) and " : "") + "body like ? escape '\\'").all(...(few ? [JSON.stringify(rows.map((r) => r.id)), like] : [like])) as { id: string }[]).map((x) => x.id));
      rows = rows.filter((r) => said.has(r.id) || r.id.startsWith(w) || (r.title + "\n" + (marks.tabs.get(r.id) ?? "") + "\n" + r.first + "\n" + r.dir).toLowerCase().includes(w));
    }
    return rows.map((r) => this.past(r, marks)).sort((a, b) => b.last - a.last);
  }

  /** By its ID, the start of it, or its OCS address. */
  /** How many of these pieces each session has in what was said, for those that have most of them. */
  share(pieces: readonly string[]): Map<string, number> {
    const q = pieces.slice(0, 12);
    if (q.length === 0) return new Map();
    const rows = this.db.query("select id, " + q.map(() => "max(body like ? escape '\\')").join("+") + " n from said group by id having n>=?").all(...q.map((w) => "%" + w.replace(/[\\%_]/g, "\\$&") + "%"), Math.ceil(q.length * 0.7)) as { id: string; n: number }[];
    return new Map(rows.map((r) => [r.id, r.n]));
  }
  says(id: string, text: string): boolean { return this.db.query("select 1 from said where id=? and instr(body, ?)>0 limit 1").get(id, text) !== null; }
  find(ref: string): Past[] {
    const address = ref.trim().toLowerCase();
    if (/^codex-[0-9a-f]{8}$/.test(address)) {
      const ids = this.db.query("select id from sessions where agent='codex' and entry <> 'subagent'").all() as { id: string }[];
      return ids.filter(r => codexAddress(r.id) === address).flatMap(r => this.find(r.id));
    }
    const id = address.replace(/^(claude|codex)-(?=[0-9a-f]{8})/, "");
    if (!/^[0-9a-f][0-9a-f-]{7,35}$/.test(id)) return [];
    const marks = this.marks();
    return (this.db.query("select * from sessions where id>=? and id<?").all(id, id + "~") as Row[]).map((r) => this.past(r, marks));
  }
  path(id: string): string | undefined { const p = (this.db.query("select path from sessions where id=?").get(id) as { path: string } | null)?.path; return p !== undefined && existsSync(p) ? p : undefined; }

  /** A permission ID is not itself a CLI profile. Only use a matching local configuration. */
  codexArgs(path: string): string[] {
    let profile: unknown;
    try { profile = lastPermission(path); } catch { return []; }
    if (typeof profile !== "string" || !/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(profile)) return [];
    try {
      const config = Bun.TOML.parse(readFileSync(join(this.at.codex, profile + ".config.toml"), "utf8")) as { default_permissions?: unknown; permissions?: object };
      if (config.default_permissions === profile && config.permissions && Object.hasOwn(config.permissions, profile)) return ["-p", profile];
    } catch { /* Let Codex resolve the saved permissions in its base config. */ }
    return [];
  }

  private ends = new Map<string, { size: number; mtime: number; read: number; to: number; print: string; got: Found }>();
  private missed = new Map<string, number>();
  /** What a session does now, by its ID, the start of it or its OCS address (claude-1a2b3c4d). Only the end of its
   * transcript is read, then what was added, at most every 15 seconds. Undefined: no such session. */
  doing(ref: string, now = Date.now(), fresh = false): Doing | undefined {
    let hits = this.find(ref);
    const id = ref.trim().toLowerCase().replace(/^(claude|codex)-/, "");
    if (hits.length === 0 && /^[0-9a-f]{8}[0-9a-f-]*$/.test(id) && now - (this.missed.get(id) ?? 0) >= LOOK_AGAIN) {
      if (this.missed.size > 1_000) this.missed.clear();
      this.missed.set(id, now);
      this.glance(ref.startsWith("codex-") ? "" : id);
      hits = this.find(ref);
    }
    // Older activity logs used UUID prefixes. Only fall back for display, never to open a group.
    if (!hits.length && /^codex-[0-9a-f]{8}$/i.test(ref)) hits = this.find(id).filter(p => p.agent === "codex");
    const p = hits.length === 1 ? hits[0]! : undefined, path = p && this.path(p.id);
    if (!p || !path) return undefined;
    let end = this.ends.get(p.id);
    try {
      const f = statSync(path), mtime = Math.trunc(f.mtimeMs);
      if (!end || ((end.size !== f.size || end.mtime !== mtime) && (fresh || now - end.read >= AGAIN))) {
        const fd = openSync(path, "r"), folder = basename(dirname(path)), same = end !== undefined && !rewritten({ size: f.size, mtime }, end) && end.to <= f.size && f.size - end.to <= RECENT.at(-1)!;
        let got: Found = { typed: 0, replies: 0, text: [] }, to = 0, mark = "";
        const read = (from: number) => { for (const { line, end: at } of lines(fd, from, f.size)) { if (p.agent === "claude") claudeLine(line, got, folder); else codexLine(line, got); got.text.length = 0; to = at; } };
        try {
          const old = same && print(fd, end!.to) === end!.print ? end : undefined;
          if (old) { got = old.got; read(to = old.to); }
          // Further back only while nothing was found. A first line that is cut off is not one we know.
          else for (const back of RECENT) { got = { typed: 0, replies: 0, text: [] }; read(Math.max(0, f.size - back)); if (got.now || back >= f.size) break; }
          mark = print(fd, to);
        } finally { closeSync(fd); }
        this.ends.set(p.id, end = { size: f.size, mtime, read: now, to, print: mark, got });
      }
    } catch { if (!end) return undefined; }
    const { got } = end, last = Math.max(p.last, got.last ?? 0), at = got.now ?? {};
    const holds = (["summary", "status"] as const).find((k) => at[k] && last - at[k].at <= HOLDS);
    // What was typed stands until something else is, however long the work on it takes.
    const from = holds ?? (at.prompt ? "prompt" : at.summary ? "summary" : at.status ? "status" : ""), said = from === "" ? undefined : at[from]!;
    // A name given a moment ago is not in the list yet.
    const tab = (this.db.query("select name from tabs where id=?").get(p.id) as { name: string } | null)?.name, title = (!readable(tab ?? "") && readable(oneLine(got.title ?? ""))) || p.title;
    return { id: p.id, title: redact(title).text, dir: p.dir, text: redact(said?.text ?? "").text, from, at: said?.at ?? 0, last, stale: from !== "" && from !== "prompt" && holds === undefined,
      ...(got.stood && last - got.stood.at < 1_000 ? { stood: { ...got.stood, text: redact(got.stood.text).text, ...(got.stood.picks ? { picks: got.stood.picks.map((x) => redact(x).text) } : {}) } } : {}) };
  }

  private stands = new Map<string, { to: number; size: number; mtime: number; print: string; list: Stood[] }>();
  /** What a session said of its work, oldest first: every status it gave, and without a state Claude Code's summaries and
   * the lines with which it ended a turn. From the last part of its transcript; then only what was added is read. */
  statuses(ref: string): Stood[] {
    const hits = this.find(ref), p = hits.length === 1 ? hits[0]! : undefined, path = p && this.path(p.id);
    if (!p || !path) return [];
    let had = this.stands.get(p.id);
    try {
      const { size, mtimeMs } = statSync(path), mtime = Math.trunc(mtimeMs);
      if (!had || had.size !== size || had.mtime !== mtime) {
        const fd = openSync(path, "r"), folder = basename(dirname(path));
        try {
          if (!had || had.to > size || rewritten({ size, mtime }, had) || print(fd, had.to) !== had.print) this.stands.set(p.id, had = { to: Math.max(0, size - RECENT.at(-1)!), size, mtime, print: "", list: [] });
          for (const { line, end } of lines(fd, had.to, size)) {
            had.to = end;
            const over = line.includes('"stop_reason":"end_turn"');
            if (!over && !line.includes("[ocs-status:") && !line.includes('"away_summary"')) continue;
            const got: Found = { typed: 0, replies: 0, text: [] };
            if (p.agent === "claude") claudeLine(line, got, folder); else codexLine(line, got);
            const add = (s: Stood) => { had!.list.push({ ...s, text: redact(s.text).text }); };
            if (over && got.last) for (const said of got.text.join("\n").split("\n").filter((x) => !x.startsWith("[ocs-status:")).map(flat).filter((x) => x.length >= 12).slice(0, 12).map((x, i, all) => (i === 0 ? x : [...all[0]!].slice(0, 60).join("") + " / " + x))) add({ state: "", text: said, at: got.last });
            if (got.stood) add(got.stood); else if (got.now?.summary) add({ state: "", ...got.now.summary });
          }
          Object.assign(had, { size, mtime, print: print(fd, had.to) });
        } finally { closeSync(fd); }
      }
    } catch { /* deleted: what is known */ }
    return had?.list ?? [];
  }

  /** What a session said at the end of each of its turns in a time, oldest first. Of a long transcript only that part is read. */
  turns(id: string, from: number, to: number): Stood[] {
    const p = this.find(id)[0], path = p && this.path(p.id), out: Stood[] = [];
    if (!p || !path) return out;
    try {
      const { size, mtimeMs } = statSync(path);
      if (mtimeMs < from) return out;
      const fd = openSync(path, "r"), folder = basename(dirname(path));
      try {
        for (const { line } of lines(fd, seek(fd, size, from), size)) {
          if (!line.includes(p.agent === "claude" ? '"stop_reason":"end_turn"' : '"phase":"final_answer"')) continue;
          const got: Found = { typed: 0, replies: 0, text: [] };
          if (p.agent === "claude") claudeLine(line, got, folder); else codexLine(line, got);
          const at = got.last ?? 0, said = got.text.join("\n").replace(/```[\s\S]*?(?:```|$)/g, " ").replace(/^\[ocs-status:.*$/gm, "");
          if (at >= to) break;
          // What it gives as the reason of its status is the whole of it in a few words.
          const text = [got.stood?.text, said].map((x) => flat(x ?? "")).filter(Boolean).join(" / ");
          if (at >= from && text !== "") out.push({ state: got.stood?.state ?? "", text: redact(text).text, at });
        }
      } finally { closeSync(fd); }
    } catch { /* deleted: what was read */ }
    return out;
  }

  /** What a session that is at rest wants to do and may not: only the user's own words in its tab let it go on. One that
   * found another way, or says it is done, does not wait. */
  blocked(id: string, now = Date.now()): { text: string; at: number } | undefined {
    const d = this.doing(id, now, true) && this.ends.get(id)?.got.denied;
    if (!d || d.said === "" || d.status === "done" || (d.status !== "needs-user" && d.went > 3)) return undefined;
    return { text: redact(d.said).text, at: d.at };
  }

  /** What a session waits for the user with, by the last line of its turn. */
  awaits(id: string, now = Date.now()): { text: string; at: number; picks?: string[] } | undefined {
    const s = this.doing(id, now, true)?.stood;
    return s?.state === "needs-user" && s.text !== "" ? { text: s.text, at: s.at, ...(s.picks ? { picks: s.picks } : {}) } : undefined;
  }

  /** When the user last typed something in it, in ms; 0 when the end of its transcript does not tell. */
  typedAt(id: string, now = Date.now()): number { return this.doing(id, now) === undefined ? 0 : this.ends.get(id)?.got.now?.prompt?.at ?? 0; }

  pin(id: string, on: boolean): void { this.db.query(on ? "insert or ignore into pins values(?)" : "delete from pins where id=?").run(id); }

  /** How a running session was started, so that it can be started again the same way. */
  remember(id: string, cwd: string, args: string[] | undefined): void {
    this.db.query("insert or replace into starts values(?,?,?)").run(id, cwd, args === undefined ? null : JSON.stringify(args));
  }
  /** The terminal a session was last seen in. */
  ran(id: string, app: string): void { this.db.query("insert or replace into terminals values(?,?)").run(id, app); }
  /** That of this session, or without an id the one a session was seen in last. */
  terminal(id?: string): string | undefined {
    return (id === undefined ? this.db.query("select app from terminals order by rowid desc limit 1").get() as { app: string } | null : this.db.query("select app from terminals where id=?").get(id) as { app: string } | null)?.app;
  }
  /** `args` is missing when one of them is not known here; undefined when it was never seen running. */
  start(id: string): { cwd: string; args?: string[] } | undefined {
    const s = this.db.query("select cwd,args from starts where id=?").get(id) as { cwd: string; args: string | null } | null;
    return s === null ? undefined : { cwd: s.cwd, ...(s.args === null ? {} : { args: JSON.parse(s.args) as string[] }) };
  }
}

/** Would only looking at it have macOS ask the user? Nobody may be there to answer, and nothing would say what the question is for. */
export function asksFirst(dir: string, home = homedir(), mac = process.platform === "darwin"): boolean {
  return mac && ["Documents", "Desktop", "Downloads"].some((d) => (dir + sep).toLowerCase().startsWith(join(home, d).toLowerCase() + sep));
}
const here = () => { try { return process.cwd(); } catch { return ""; } };
const projects = new Map<string, { name: string; dir: string }>();
/** The project a directory belongs to: the repository, also for its worktrees, or the directory itself. Where macOS would ask, its path has to do,
 * unless this program was started there. */
export function projectOf(dir: string, closed = asksFirst(dir) && dir !== here()): { name: string; dir: string } {
  const known = projects.get(dir);
  if (known) return known;
  let root = /^(.+?)\/\.(?:claude|codex)\/worktrees\//.exec(dir)?.[1] ?? dir;
  if (!closed) for (let at = root; at !== dirname(at); at = dirname(at)) {
    const git = join(at, ".git");
    try {
      if (statSync(git).isDirectory()) { root = at; break; }
      // A worktree's .git is a file that names the repository.
      root = /^gitdir:\s*(.+?)\/\.git\/worktrees\//m.exec(readFileSync(git, "utf8"))?.[1] ?? at;
      break;
    } catch { /* one up */ }
  }
  // A worktree that was removed is known by its name alone: starmap-login beside the repository starmap.
  if (!closed && root === dir && !existsSync(dir)) for (let at = root.lastIndexOf("-"); at > root.lastIndexOf("/") + 1; at = root.lastIndexOf("-", at - 1)) {
    if (existsSync(join(root.slice(0, at), ".git"))) { root = root.slice(0, at); break; }
  }
  const p = { name: basename(root) || root, dir: root };
  if (projects.size > 5_000) projects.clear();
  projects.set(dir, p);
  return p;
}
/** Is that a project at all? Not the home folder, nor one for things that do not last. */
export function inProject(cwd: string, home = homedir()): boolean {
  const { dir } = projectOf(cwd), plain = (d: string) => d.replace(/^\/private(?=\/)/, "").replace(/[\\/]+$/, "");
  const at = plain(dir);
  return at !== "" && at !== plain(home) && !["/tmp", "/var/tmp", "/var/folders", plain(tmpdir())].some((t) => at === t || at.startsWith(t + sep));
}
