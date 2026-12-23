// Every Claude Code and Codex conversation on this Mac, to find one again (docs/sessions.md). The transcripts are only
// read. What is needed from them is kept in a database beside them that never leaves this Mac: the list comes from
// there, and only what was added to a transcript since the last look is read.
import { constants, Database } from "bun:sqlite";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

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
/** Changes when what is read from a transcript changes; everything is read again then. */
const VERSION = 1;

type Row = { id: string; agent: Agent; path: string; size: number; mtime: number; at: number; dir: string; title: string; first: string; entry: string; typed: number; replies: number; last: number };
type Marks = { pins: Set<string>; tabs: Map<string, string> };
/** What some lines of a transcript say. */
type Found = Partial<Pick<Row, "dir" | "title" | "first" | "entry" | "last">> & { name?: string; typed: number; replies: number; text: string[] };

const oneLine = (s: string) => [...s.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim()].slice(0, 80).join("");
const words = (content: unknown): string => typeof content === "string" ? content
  : Array.isArray(content) ? content.filter((p) => p?.type === "text" && typeof p.text === "string").map((p) => p.text).join("\n") : "";
const slug = (dir: string) => dir.replace(/[^a-zA-Z0-9]/g, "-");

/** Whether the user wrote this row. Other sessions, notices and hooks also arrive as "user". */
function byHand(o: any): boolean {
  if (o.isMeta || o.isSidechain || o.isCompactSummary || o.toolUseResult !== undefined || o.entrypoint === "sdk-cli") return false;
  const kind = typeof o.origin === "object" ? o.origin?.kind : o.origin;
  // Transcripts from before there was an origin.
  return kind !== undefined && kind !== null ? kind === "human" : !words(o.message?.content).trimStart().startsWith("<");
}

function claudeLine(line: Buffer, into: Found, folder: string): void {
  // Most of a transcript is the output of tools: cheap to skip, dear to parse.
  const head = line.toString("latin1", 0, 400);
  if (head.startsWith('{"type":"') && !/^\{"type":"(custom-title|ai-title|agent-name|user|assistant)"/.test(head)) return;
  if (line.includes('"toolUseResult"') || line.includes('"type":"tool_result"')) return;
  let o: any;
  try { o = JSON.parse(line.toString("utf8")); } catch { return; }
  if (o.type === "custom-title" && typeof o.customTitle === "string") { into.title = o.customTitle; return; }
  if (o.type === "ai-title" || o.type === "agent-name") { into.name = oneLine(o.aiTitle ?? o.agentName ?? "") || into.name; return; }
  if (o.type !== "user" && o.type !== "assistant") return;
  if (typeof o.cwd === "string" && (into.dir === undefined || (slug(into.dir) !== folder && slug(o.cwd) === folder))) into.dir = o.cwd;
  if (typeof o.entrypoint === "string") into.entry ??= o.entrypoint;
  if (o.isSidechain) return;
  const at = Date.parse(o.timestamp), said = words(o.message?.content).trim();
  if (o.type === "assistant") {
    into.replies++;
    if (said) into.text.push(said);
  } else {
    if (!byHand(o)) return;
    into.typed++;
    if (said) { into.text.push(said); if (!said.startsWith("<") && !said.startsWith("/")) into.first ??= oneLine(said) || undefined; }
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
    if (m.role === "user" && said !== "" && !/^(<|# AGENTS\.md)/.test(said)) { into.typed++; into.first ??= oneLine(said) || undefined; } else if (m.role === "assistant") into.replies++; else return;
    into.text.push(said);
    if (at > 0) into.last = Math.max(into.last ?? 0, at);
  } catch { /* not a line we know */ }
}

/** Whole lines from `from` on, and where the next look begins. The last line may still be being written. */
function* lines(fd: number, from: number, to: number): Generator<{ line: Buffer; end: number }> {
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

export class History {
  private db: Database;
  constructor(private at: Roots = roots()) {
    mkdirSync(dirname(at.db), { recursive: true, mode: 0o700 });
    this.db = new Database(at.db);
    chmodSync(at.db, 0o600); // what was said in the sessions is in here
    this.db.exec("pragma busy_timeout=5000; pragma journal_mode=wal; pragma synchronous=normal; pragma secure_delete=on");
    this.db.exec(`create table if not exists sessions(id text primary key, agent text, path text, size integer, mtime integer, at integer, dir text, title text, first text, entry text, typed integer, replies integer, last integer);
      create table if not exists said(id text, body text); create index if not exists said_id on said(id);
      create table if not exists pins(id text primary key); create table if not exists starts(id text primary key, cwd text, args text);
      create table if not exists tabs(id text primary key, name text)`);
    const v = (this.db.query("pragma user_version").get() as { user_version: number }).user_version;
    if (v !== VERSION) this.db.exec("delete from sessions; delete from said; pragma user_version=" + VERSION);
  }
  close(): void { this.db.close(); }

  private rows(): Map<string, Row> { return new Map((this.db.query("select * from sessions").all() as Row[]).map((r) => [r.id, r])); }

  /** The transcripts there are, by what the file system says. */
  private files(): Map<string, { agent: Agent; path: string; size: number; mtime: number }> {
    const out = new Map<string, { agent: Agent; path: string; size: number; mtime: number }>();
    const put = (id: string, agent: Agent, path: string) => { try { const f = statSync(path); if (f.isFile()) out.set(id, { agent, path, size: f.size, mtime: Math.trunc(f.mtimeMs) }); } catch { /* just deleted */ } };
    const list = (dir: string) => { try { return readdirSync(dir); } catch { return []; } };
    const projects = join(this.at.claude, "projects");
    for (const d of list(projects)) for (const f of list(join(projects, d))) { const id = CLAUDE_FILE.exec(f)?.[1]; if (id) put(id, "claude", join(projects, d, f)); }
    try { for (const f of readdirSync(join(this.at.codex, "sessions"), { recursive: true }) as string[]) { const id = CODEX_FILE.exec(f)?.[1]; if (id) put(id, "codex", join(this.at.codex, "sessions", f)); } } catch { /* no Codex here */ }
    return out;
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

  /** What still has to be read, newest first. */
  private stale(): { id: string; agent: Agent; path: string; size: number; mtime: number; row?: Row }[] {
    const rows = this.rows(), files = this.files();
    const gone = [...rows.keys()].filter((id) => !files.has(id));
    if (gone.length > 0) this.db.transaction(() => { for (const id of gone) { this.db.query("delete from sessions where id=?").run(id); this.db.query("delete from said where id=?").run(id); } })();
    return [...files].map(([id, f]) => ({ id, ...f, row: rows.get(id) })).filter((f) => f.row === undefined || f.row.size !== f.size || f.row.mtime !== f.mtime || f.row.path !== f.path)
      .sort((a, b) => b.mtime - a.mtime);
  }
  /** Transcripts never looked at. */
  unseen(): number { return this.stale().filter((f) => f.row === undefined).length; }
  /** Bytes not read yet. */
  pending(): number { return this.stale().reduce((n, f) => n + Math.max(0, f.size - (f.row?.at ?? 0)), 0); }

  /** The title and directory of transcripts never seen, from their first and last part: enough for the list. */
  glance(): void {
    const codex = this.codex();
    for (const f of this.stale()) {
      if (f.row !== undefined) continue;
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
  read(progress: () => void = () => {}): void {
    const codex = this.codex();
    for (const f of this.stale()) {
      try {
        const old = f.row !== undefined && f.row.path === f.path && f.row.at <= f.size ? f.row : undefined, from = old?.at ?? 0;
        const got: Found = { typed: 0, replies: 0, text: [], ...(old?.at ? { dir: old.dir || undefined, entry: old.entry || undefined, first: old.first || undefined } : {}) };
        let at = from;
        const fd = openSync(f.path, "r"), folder = basename(dirname(f.path));
        try { for (const { line, end } of lines(fd, from, f.size)) { if (f.agent === "claude") claudeLine(line, got, folder); else codexLine(line, got); at = end; } } finally { closeSync(fd); }
        this.save(f, got, codex, at, f.size, from);
      } catch { /* deleted or locked: next time */ }
      progress();
    }
  }

  private save(f: { id: string; agent: Agent; path: string; mtime: number }, got: Found, codex: ReturnType<History["codex"]>, at: number, size: number, from?: number): void {
    this.db.transaction(() => {
      const now = this.db.query("select * from sessions where id=?").get(f.id) as Row | null;
      // Someone else read the same part in the meantime.
      if (from !== undefined ? (now?.at ?? 0) !== from && from !== 0 : now !== null) return;
      const add = from !== undefined && from > 0 ? now : null, c = f.agent === "codex" ? codex.get(f.id) : undefined;
      if (from === 0) this.db.query("delete from said where id=?").run(f.id);
      const row: Row = {
        id: f.id, agent: f.agent, path: f.path, size, mtime: f.mtime, at, dir: c?.cwd ?? got.dir ?? add?.dir ?? now?.dir ?? "", title: c ? oneLine(c.title ?? "") : oneLine(got.title ?? "") || (add ?? now)?.title || got.name || "",
        first: (c && oneLine(c.first ?? "")) || (got.first ?? now?.first ?? ""), entry: c ? (c.archived ? "archived" : c.by === "subagent" || c.source.startsWith("{") ? "subagent" : c.source) : f.agent === "codex" ? "unknown" : got.entry ?? now?.entry ?? "",
        typed: (add?.typed ?? 0) + got.typed, replies: (add?.replies ?? 0) + got.replies, last: Math.max(add?.last ?? 0, got.last ?? 0),
      };
      this.db.query("insert or replace into sessions values($id,$agent,$path,$size,$mtime,$at,$dir,$title,$first,$entry,$typed,$replies,$last)")
        .run(Object.fromEntries(Object.entries(row).map(([k, v]) => ["$" + k, v])) as Record<string, string | number>);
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
    return { id: r.id, agent: r.agent, title: tabs.get(r.id) || r.title || r.first || basename(r.dir) || r.id.slice(0, 8), dir: r.dir, last: r.last || r.mtime, pinned: pins.has(r.id),
      worth: own && (r.typed > 1 || (r.typed === 1 && r.replies >= FEW)) };
  }

  /** Newest first. With words: those that have all of them in the title, the directory or what was said. */
  list(query = ""): Past[] {
    const marks = this.marks();
    // A subagent's transcript belongs to the session that started it.
    let rows = [...this.rows().values()].filter((r) => r.entry !== "subagent");
    for (const w of query.toLowerCase().split(/\s+/).filter(Boolean)) {
      const said = new Set((this.db.query("select distinct id from said where body like ? escape '\\'").all("%" + w.replace(/[\\%_]/g, "\\$&") + "%") as { id: string }[]).map((x) => x.id));
      rows = rows.filter((r) => said.has(r.id) || r.id.startsWith(w) || (r.title + "\n" + (marks.tabs.get(r.id) ?? "") + "\n" + r.first + "\n" + r.dir).toLowerCase().includes(w));
    }
    return rows.map((r) => this.past(r, marks)).sort((a, b) => b.last - a.last);
  }

  /** By its ID, the start of it, or its OCS address. */
  find(ref: string): Past[] {
    const id = ref.trim().toLowerCase().replace(/^(claude|codex)-(?=[0-9a-f]{8})/, "");
    if (!/^[0-9a-f][0-9a-f-]{7,35}$/.test(id)) return [];
    const marks = this.marks();
    return (this.db.query("select * from sessions where id>=? and id<?").all(id, id + "~") as Row[]).map((r) => this.past(r, marks));
  }
  path(id: string): string | undefined { const p = (this.db.query("select path from sessions where id=?").get(id) as { path: string } | null)?.path; return p !== undefined && existsSync(p) ? p : undefined; }

  pin(id: string, on: boolean): void { this.db.query(on ? "insert or ignore into pins values(?)" : "delete from pins where id=?").run(id); }

  /** How a running session was started, so that it can be started again the same way. */
  remember(id: string, cwd: string, args: string[] | undefined): void {
    this.db.query("insert or replace into starts values(?,?,?)").run(id, cwd, args === undefined ? null : JSON.stringify(args));
  }
  /** `args` is missing when one of them is not known here; undefined when it was never seen running. */
  start(id: string): { cwd: string; args?: string[] } | undefined {
    const s = this.db.query("select cwd,args from starts where id=?").get(id) as { cwd: string; args: string | null } | null;
    return s === null ? undefined : { cwd: s.cwd, ...(s.args === null ? {} : { args: JSON.parse(s.args) as string[] }) };
  }
}

const projects = new Map<string, { name: string; dir: string }>();
/** The project a directory belongs to: the repository, also for its worktrees, or the directory itself. */
export function projectOf(dir: string): { name: string; dir: string } {
  const known = projects.get(dir);
  if (known) return known;
  let root = /^(.+?)\/\.(?:claude|codex)\/worktrees\//.exec(dir)?.[1] ?? dir;
  for (let at = root; at !== dirname(at); at = dirname(at)) {
    const git = join(at, ".git");
    try {
      if (statSync(git).isDirectory()) { root = at; break; }
      // A worktree's .git is a file that names the repository.
      root = /^gitdir:\s*(.+?)\/\.git\/worktrees\//m.exec(readFileSync(git, "utf8"))?.[1] ?? at;
      break;
    } catch { /* one up */ }
  }
  const p = { name: basename(root) || root, dir: root };
  if (projects.size > 5_000) projects.clear();
  projects.set(dir, p);
  return p;
}
