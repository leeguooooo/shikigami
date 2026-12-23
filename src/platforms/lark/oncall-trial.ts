// Trial: on-call reads the covered chats and writes its replies, but sends none. What the user answers themselves is
// kept beside the draft, so they can see how it would have done before they let it answer.
import type { Database } from "bun:sqlite";

/** How long after a draft the user's own words still count as the answer to the same thing. */
export const ANSWER_MS = 30 * 60_000;
const KEEP_MS = 7 * 86_400_000;

export interface Trial {
  id: number;
  at: number;
  chat: string;
  name: string;
  /** What the other side wrote. */
  asked: string;
  /** Null: on-call would have said nothing. */
  draft: string | null;
  why: string | null;
  /** The checks would have stopped the draft. */
  refused: boolean;
  own: string | null;
}

export class Trials {
  constructor(private db: Database) {
    db.exec("create table if not exists trials(id integer primary key,at integer,chat text,name text,asked text,draft text,why text,refused integer,own text)");
  }
  /** `replaces`: the chat went on before the user answered, and this draft covers the earlier messages too. */
  add(t: Omit<Trial, "id">, replaces?: number): number {
    if (replaces !== undefined) this.db.run("delete from trials where id=? and own is null", [replaces]);
    this.db.run("delete from trials where at<?", [t.at - KEEP_MS]);
    return Number(this.db.run("insert into trials(at,chat,name,asked,draft,why,refused,own) values(?,?,?,?,?,?,?,?)",
      [t.at, t.chat, t.name, t.asked.slice(0, 1000), t.draft, t.why, t.refused ? 1 : 0, t.own?.slice(0, 1000) ?? null]).lastInsertRowid);
  }
  /** The user wrote in the chat. */
  answered(chat: string, text: string, now: number): void {
    this.db.run("update trials set own=substr(case when own is null then ? else own||char(10)||? end,1,1000) where id=(select max(id) from trials where chat=?) and at>?", [text, text, chat, now - ANSWER_MS]);
  }
  list(count = 50): Trial[] {
    return (this.db.query("select * from trials order by id desc limit ?").all(count) as (Omit<Trial, "refused"> & { refused: number })[]).map((x) => ({ ...x, refused: x.refused === 1 }));
  }
  /** `both`: on-call and the user answered. `mine`: only the user did. `theirs`: only on-call would have. */
  count(): { drafts: number; both: number; mine: number; theirs: number } {
    return this.db.query("select count(*) as drafts, coalesce(sum(draft is not null and own is not null),0) as both, coalesce(sum(draft is null and own is not null),0) as mine, coalesce(sum(draft is not null and own is null),0) as theirs from trials")
      .get() as { drafts: number; both: number; mine: number; theirs: number };
  }
  clear(): void { this.db.run("delete from trials"); }
}
