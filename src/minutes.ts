// A single summary exported from Lark Minutes. No account, recorder, model or directory lookup.
import { fstatSync, readSync } from "node:fs";
import { flat, hash } from "./daily.ts";
import { attendeeNames, findings, isMinutes, Meetings, meetingsPath, ORDERS, originOf, type Kind, type Recording } from "./meetings.ts";
import { personal } from "./notes-import.ts";
import { secretive } from "./secretive.ts";

const usage = "shikigami minutes import <ISO-time-with-zone> --summary-only < summary.txt | minutes decisions <meeting-id> | minutes list | minutes show <id> | minutes daily <id> on|off | minutes todo <id> <item> on|off | minutes forget <id>";
const invalid = "Expected a short UTF-8 Lark Minutes summary with a title and labelled sections. Check for private data or transcript lines.";
const sections = new Map<string, Kind>([
  ["摘要", "open"], ["会议摘要", "open"], ["智能纪要", "open"], ["summary", "open"],
  ["决议", "decided"], ["决定", "decided"], ["decisions", "decided"],
  ["待办", "task"], ["待办事项", "task"], ["action items", "task"],
  ["待确认", "open"], ["open questions", "open"],
]);

function summary(fd: number): string {
  const stat = fstatSync(fd);
  if (!stat.isFile() || !stat.size || stat.size > 32_768) throw Error(invalid);
  const bytes = Buffer.alloc(stat.size);
  if (readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length) throw Error(invalid);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n/g, "\n").trim();
}

function parse(at: string, text: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/.test(at) || !Number.isFinite(Date.parse(at)) ||
      new Date(at.slice(0, 10)).toISOString().slice(0, 10) !== at.slice(0, 10)) throw Error(usage);
  const normalized = text.normalize("NFKC");
  if (secretive(normalized) || personal(normalized) || ORDERS.test(normalized) || /[\p{Cc}\p{Cf}]/u.test(text.replace(/[\n\t]/g, "")) ||
      /逐字稿|文字记录|转写|说话人|发言人|transcript|speaker\s*\d|\b\d{1,2}:\d\d:\d\d\b|^\s*[-*#\s]*\[?\d{1,2}:\d\d/im.test(normalized)) throw Error(invalid);
  const lines = text.split("\n").map(l => l.trim().replace(/^#{1,6}\s+/, "")).filter(Boolean);
  const title = lines.shift();
  if (!title || /[:：]/.test(title) || [...title].length > 100 || sections.has(title.toLowerCase())) throw Error(invalid);
  const attendance = lines[0] && /^(参会人[员]?|与会者|attendees|participants)[:：]/i.test(lines[0]) ? lines.shift()! : "";
  if (attendance && (attendance.length > 400 || attendeeNames(attendance).length !== attendance.split(/[,，、;；]/).length)) throw Error(invalid);
  let kind: Kind | undefined;
  const items: { kind: Kind; text: string; quote: string; who?: string; dueWords?: string }[] = [];
  for (const line of lines) {
    const next = sections.get(line.replace(/[:：]$/, "").trim().toLowerCase());
    if (next) { kind = next; continue; }
    const quote = line.replace(/^[-*•]\s+/, "");
    const length = [...quote].length;
    if (!kind || length < 4 || length > 120 || items.length >= 40 || /[:：]/.test(quote)) throw Error(invalid);
    // Only explicit fields, never guess an assignee from a mention.
    const task = kind === "task" && /^@([\p{L}][\p{L}\p{M}.’'-]{0,39})\s+(.+?)(?:\s+\[(\d{4}-\d\d-\d\d)\])?$/u.exec(quote);
    items.push({ kind, text: quote, quote, ...(task ? { who: task[1]!, dueWords: task[3] ?? "" } : {}) });
  }
  // Reuse grounding, instruction rejection and uncertainty checks. Never infer an owner or deadline.
  const found = findings(JSON.stringify({ items }), text, Date.parse(at));
  if (!found?.length || found.length !== items.length) throw Error(invalid);
  const r: Recording = {
    id: "minutes:" + hash(Date.parse(at) + "\n" + title), version: hash(text), title: "Lark Minutes · " + flat(title, 100),
    at, exact: true, seconds: null, place: null, source: { app: "lark", name: "Lark Minutes" },
    text: attendance, tasks: [], decisions: [], skipped: false,
  };
  return { r, found };
}

export function minutes(args: string[], env: NodeJS.ProcessEnv, fd = 0) {
  const [verb, value, consent] = args;
  // The reference returned by recall can also be a local recorder ID.
  // Only expose the positions of decisions here, never their supporting quotes.
  if (verb === "decisions" && args.length === 2 && value && /^(?:[\w-]{1,64}|minutes:[a-f0-9]{24})$/.test(value)) {
    const db = new Meetings(meetingsPath(env));
    try {
      if (!db.versions().has(value)) throw Error("Meeting not found");
      return db.items(value).flatMap((x,i) => x.kind === "decided" ? [{ position:i+1, id:x.id }] : []);
    } finally { db.close(); }
  }
  const input = verb === "import" && args.length === 3 && value && consent === "--summary-only" ? parse(value, summary(fd)) : undefined;
  const toggle = (verb === "daily" && args.length === 3 || verb === "todo" && args.length === 4) && ["on", "off"].includes(args.at(-1)!);
  if (!input && !(verb === "list" && args.length === 1) &&
      !((toggle || (verb === "show" || verb === "forget") && args.length === 2) && value && /^minutes:[a-f0-9]{24}$/.test(value))) throw Error(usage);
  const store = new Meetings(meetingsPath(env));
  try {
    if (input) {
      const { r, found } = input;
      const count = store.put(r, found, Date.now()).length;
      return { id: r.id, count };
    }
    if (toggle) return store.db.transaction(() => {
      const meeting = store.list().find(m => m.id === value);
      if (!meeting || verb === "todo" && !meeting.items.some(x => x.kind === "task" && x.id === consent)) throw Error(usage);
      const enabled = args.at(-1) === "on";
      const key = verb === "daily" ? "daily:" + value : "todo:" + consent;
      store.set(key, enabled ? store.get(key) ?? "on" : undefined);
      return { enabled };
    }).immediate();
    const all = store.list().filter(isMinutes);
    if (verb === "list") return all.map(m => ({ id: m.id, at: new Date(m.at).toISOString(), count: m.items.length }));
    const m = all.find(x => x.id === value);
    if (!m) throw Error("Lark Minutes entry not found");
    if (verb === "forget") return { removed: store.forget(m.id) };
    return { source: originOf(m), items: m.items, attendees: m.attendees, localDaily: !!m.localDaily, localTodos: m.items.filter(x => store.get("todo:" + x.id)).map(x => x.id) };
  } finally { store.close(); }
}
