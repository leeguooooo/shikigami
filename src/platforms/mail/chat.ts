// Mail for message wake (src/wake.ts), through mail-use (https://github.com/leeguooooo/mail-use). No IMAP here.
//
// A chat is one mailbox: a mail-use account id, its INBOX. A message is its Message-ID, a thread the first Message-ID in
// References. Positions are IMAP UIDs, which only grow within a folder. Everything in a mail, headers included, is
// written by somebody else: ids are escaped before they reach a command line, and names are cut to one short line.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { Capabilities, ChatError, ChatPlatform, ChatResult, ChatSource, CliResult, CliRun, Message } from "../types.ts";

export const MAIL_CHAT_RE = /^[A-Za-z0-9][A-Za-z0-9._@+-]{0,100}$/;
/** A Message-ID without its angle brackets, anything a shell could read escaped as %XX (mailId). */
export const MAIL_MESSAGE_RE = /^[A-Za-z0-9%][A-Za-z0-9.+_=@%-]{2,300}$/;
/** mail-use's own handle: <account>:<folder>:<uid>. */
export const MAIL_GID_RE = /^[A-Za-z0-9][A-Za-z0-9._@+-]{0,100}:[^\r\n]{1,200}:[1-9]\d{0,11}$/;

export const MAIL_CAPABILITIES: Capabilities = {
  tasks: false, groups: false, attachments: false, commentImages: false,
  wake: true, threads: true, party: false,
};

export type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
/** One line, no control characters, at most n characters. */
export const line = (v: unknown, n: number): string => { const s = text(v).replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };

export function mailCliPath(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.OCS_MAIL_CLI;
  if (typeof explicit === "string" && explicit !== "") return existsSync(explicit) ? explicit : null;
  for (const dir of [...(env.PATH ?? "").split(delimiter), join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"]) {
    if (dir !== "" && existsSync(join(dir, "mail-use"))) return join(dir, "mail-use");
  }
  return null;
}

const ALLOWED = new Set(["account list", "email list", "email show", "email search", "email folders", "email send", "email reply"]);
/** For cliRunner: this adapter reads and sends. It never marks, moves, flags or deletes mail. */
export function refuseMail(args: readonly string[]): string | null {
  const command = args.slice(0, 2).join(" ");
  return ALLOWED.has(command) ? null : "shikigami does not run mail-use " + command;
}

/** Message-ID header → the id shikigami stores and prints; null when there is none. */
export function mailId(raw: unknown): string | null {
  const bare = text(raw).trim().replace(/^<|>$/g, "").trim();
  if (bare === "") return null;
  const escape = (c: string) => [...new TextEncoder().encode(c)].map((b) => "%" + b.toString(16).toUpperCase().padStart(2, "0")).join("");
  const id = bare.replace(/[^A-Za-z0-9.+_=@-]/gu, escape).replace(/^[^A-Za-z0-9%]/, escape);
  return MAIL_MESSAGE_RE.test(id) ? id : "sha256-" + createHash("sha256").update(bare).digest("hex");
}

/** Message-IDs in a References or In-Reply-To header, in order. */
export function mailRefs(raw: unknown): string[] {
  const all = text(raw);
  const tokens = all.match(/<[^<>\s]+>/g) ?? all.split(/\s+/);
  return tokens.map(mailId).filter((x): x is string => x !== null);
}

/** Oldest known message of the conversation: the first reference, else what it answers, else the message itself. */
export const mailThread = (mail: Json): string | null => mailRefs(mail.references)[0] ?? mailRefs(mail.in_reply_to)[0] ?? mailId(mail.message_id);

/** A person has to fix these: the authorization code, the account, a missing mail-use. */
const AUTH = new Set(["auth_failed", "account_not_found"]);

export function mailJson(result: CliResult): ChatResult<Json> {
  let value: unknown = null;
  try { value = JSON.parse(result.stdout); } catch { /* below */ }
  if (result.code !== null && isObject(value) && value.success === true) return { ok: true, value };
  const code = isObject(value) ? text(value.error_code) : "";
  const message = isObject(value) ? text(value.error) : "";
  const error: ChatError = {
    type: result.code === null ? "timeout" : "mail-use", subtype: code, exit: result.code,
    message: line(message || code || result.stderr || "no JSON from mail-use", 300), auth: AUTH.has(code) || result.code === 127,
  };
  return { ok: false, error };
}

const rowsOf = (value: Json): Json[] => (Array.isArray(value.emails) ? value.emails.filter(isObject) : []);
const uidOf = (row: Json): number => Number(row.uid ?? row.id);
const usable = (row: Json): boolean => Number.isSafeInteger(uidOf(row)) && uidOf(row) > 0 && MAIL_GID_RE.test(text(row.gid));

export interface MailAccount { id: string; email: string }
export async function accounts(run: CliRun): Promise<ChatResult<MailAccount[]>> {
  const r = mailJson(await run(["account", "list", "--json"]));
  if (!r.ok) return r;
  const list = Array.isArray(r.value.accounts) ? r.value.accounts.filter(isObject) : [];
  return { ok: true, value: list.map((a) => ({ id: text(a.id), email: text(a.email).toLowerCase() })).filter((a) => MAIL_CHAT_RE.test(a.id)) };
}

/** Highest UID in the INBOX: what arrives later is above it. */
export async function inboxTop(run: CliRun, account: string): Promise<ChatResult<number>> {
  const r = mailJson(await run(["email", "list", "--account-id", account, "--folder", "INBOX", "--limit", "20", "--live", "--json"]));
  return r.ok ? { ok: true, value: Math.max(0, ...rowsOf(r.value).map(uidOf).filter(Number.isSafeInteger)) } : r;
}

export const day = (ms: number): string => {
  const d = new Date(ms), pad = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
};

const PAGE = 100;
const MAX_PAGES = 10;
/**
 * INBOX rows of the days since `since`, a day more than asked: IMAP compares whole days in the server's time zone, and the
 * times mail-use prints follow the zone its daemon started in. The poller's cursor (a UID) decides what is new.
 * mail-use lists the highest UIDs first.
 */
async function inboxSince(run: CliRun, account: string, since: number): Promise<ChatResult<{ rows: Json[]; hasMore: boolean }>> {
  const rows = new Map<number, Json>();
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = mailJson(await run(["email", "list", "--account-id", account, "--folder", "INBOX", "--since", day(since - 86_400_000),
      "--limit", String(PAGE), "--offset", String(page * PAGE), "--live", "--json"]));
    if (!r.ok) return r;
    const all = rowsOf(r.value);
    for (const x of all.filter(usable)) rows.set(uidOf(x), x);
    if (all.length < PAGE) return { ok: true, value: { rows: sorted(rows), hasMore: false } };
  }
  return { ok: true, value: { rows: sorted(rows), hasMore: true } };
}
const sorted = (rows: Map<number, Json>): Json[] => [...rows.values()].sort((a, b) => uidOf(a) - uidOf(b));

export const BODY_CHARS = 2000;
const SHOW_AT_ONCE = 20;

/** One mail with its thread headers. */
export async function showMail(run: CliRun, gid: string): Promise<ChatResult<Json>> {
  return mailJson(await run(["email", "show", gid, "--text-only", "--body-max-len", String(BODY_CHARS), "--json"]));
}

/** Bodies and thread headers by gid. What mail-use could not read is in `failed` with its reason. */
async function showAll(run: CliRun, gids: string[]): Promise<ChatResult<{ mails: Map<string, Json>; failed: Map<string, string> }>> {
  const mails = new Map<string, Json>(), failed = new Map<string, string>();
  for (let i = 0; i < gids.length; i += SHOW_AT_ONCE) {
    const batch = gids.slice(i, i + SHOW_AT_ONCE);
    const result = await run(["email", "show", ...batch, "--text-only", "--body-max-len", String(BODY_CHARS), "--json"]);
    const r = mailJson(result);
    let value: unknown = null;
    if (r.ok) value = r.value;
    else {
      // One unreadable mail makes the whole call "fail"; the others are still there.
      try { value = JSON.parse(result.stdout); } catch { /* not a partial answer */ }
      const single = batch.length === 1 && ["email_not_found", "size_limit"].includes(r.error.subtype);
      if (result.code === null || !isObject(value) || !(Array.isArray(value.emails) || single)) return r;
    }
    const found = isObject(value) ? (Array.isArray(value.emails) ? value.emails.filter(isObject) : r.ok ? [value] : []) : [];
    for (const m of found) if (batch.includes(text(m.gid))) mails.set(text(m.gid), m);
    const reasons = isObject(value) && Array.isArray(value.failed_ids) ? value.failed_ids.filter(isObject) : [];
    for (const gid of batch) if (!mails.has(gid)) {
      const why = reasons.find((x) => gid === text(x.id) || gid.endsWith(":" + text(x.id)));
      failed.set(gid, line(why?.error, 100) || (r.ok ? "not returned" : r.error.message));
    }
  }
  return { ok: true, value: { mails, failed } };
}

/** `row` is the list entry (its `from` is the bare address of the envelope), `mail` the opened message, absent when it could not be read. */
export function toMailMessage(row: Json, mail: Json | null, account: string, problem = ""): Message {
  const address = (/<([^<>]+)>\s*$/.exec(text(row.from))?.[1] ?? text(row.from)).trim().toLowerCase();
  const name = line(text(mail?.from).replace(/<[^<>]*>\s*$/, "").replace(/"/g, ""), 60);
  const subject = line(mail?.subject ?? row.subject, 300);
  const files = (Array.isArray(mail?.attachments) ? mail.attachments.filter(isObject) : []).filter((a) => a.is_real_attachment !== false)
    .slice(0, 10).map((a) => line(a.filename, 80) || "?");
  const head = ["Subject: " + subject, ...(files.length > 0 ? ["Attachments (not opened): " + files.join(", ")] : [])];
  return {
    // The rare mail without a Message-ID: its place in the mailbox.
    message_id: mailId(row.message_id) ?? mailId(mail?.message_id) ?? uidOf(row) + "." + account + "@no-message-id",
    chat_id: account,
    content: [...head, "", mail === null ? "(the body could not be read: " + problem + ")" : text(mail.body).trim() + (mail.body_truncated === true ? " …" : "")].join("\n"),
    msg_type: "text",
    deleted: false,
    // The address is always shown: a display name is free text and may hold somebody else's address.
    sender: { id: address, name: name !== "" && name.toLowerCase() !== address ? name + " <" + line(address, 100) + ">" : line(address, 100) },
    reply_to: mail === null ? null : mailRefs(mail.in_reply_to)[0] ?? null,
    thread_id: mail === null ? null : mailThread(mail),
    message_position: uidOf(row),
    create_time: text(row.date),
    subject,
    gid: text(row.gid),
  };
}

const fold = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
/**
 * `from`: a whole address, "@domain", or part of the name or address when it has no @. `subject`: part of the subject.
 * With an @ only the real address counts, so a display name cannot pretend. The address itself can still be forged.
 */
export function mailMatches(match: Readonly<Record<string, string>>, message: Message): boolean {
  const address = fold(message.sender?.id ?? "");
  const from = fold(match.from ?? ""), subject = fold(match.subject ?? "");
  if (from === "" && subject === "") return false;
  if (from.startsWith("@") ? !address.endsWith(from) : from.includes("@") ? address !== from : !fold(message.sender?.name ?? "").includes(from)) return false;
  return fold(text(message.subject)).includes(subject);
}

/** Opened mails per runner (one per poller): each is read once while it stays in the listing window. */
const opened = new WeakMap<CliRun, Map<string, Message>>();
const attempts = new WeakMap<CliRun, Map<string, number>>();
const memo = <T>(store: WeakMap<CliRun, Map<string, T>>, run: CliRun): Map<string, T> => { let m = store.get(run); if (m === undefined) store.set(run, m = new Map()); return m; };
const MAX_READS = 3;

export function mailChatSource(run: CliRun): ChatSource {
  return {
    // IMAP has no lookup by Message-ID that works everywhere; send, reply and watch record the position themselves.
    lookup: async () => ({ ok: true, value: [] }),
    // Never "p2p": a mailbox gets mail from everybody, and only answers count.
    chatMode: async () => ({ ok: true, value: "group" }),
    listChat: async (_as, chat, start) => {
      const listed = await inboxSince(run, chat, Date.parse(start));
      if (!listed.ok) return listed;
      const { rows, hasMore } = listed.value;
      const known = memo(opened, run), tries = memo(attempts, run);
      const live = new Set(rows.map((r) => text(r.gid)));
      for (const m of [known, tries]) for (const gid of m.keys()) if (gid.startsWith(chat + ":") && !live.has(gid)) m.delete(gid);
      const shown = await showAll(run, [...live].filter((gid) => !known.has(gid)));
      if (!shown.ok) return shown;
      const messages: Message[] = [];
      for (const row of rows) {
        const gid = text(row.gid);
        const mail = shown.value.mails.get(gid);
        if (mail !== undefined) known.set(gid, toMailMessage(row, mail, chat));
        else if (!known.has(gid)) {
          const problem = shown.value.failed.get(gid) ?? "unknown";
          const n = (tries.get(gid) ?? 0) + 1;
          tries.set(gid, n);
          // Its thread is unknown, so stop before it and read it again next round; after that the envelope has to do.
          if (n < MAX_READS && !/size|large/i.test(problem)) return { ok: true, value: { messages, hasMore: true } };
          known.set(gid, toMailMessage(row, null, chat, problem));
        }
        messages.push(known.get(gid)!);
      }
      return { ok: true, value: { messages, hasMore } };
    },
    // Every mail of a thread arrives in the same INBOX listing and carries its thread_id.
    listThread: async () => ({ ok: true, value: [] }),
  };
}

const quote = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";

export const MAIL_CHAT: ChatPlatform = {
  id: "mail",
  name: "Mail",
  ids: { message: MAIL_MESSAGE_RE, chat: MAIL_CHAT_RE, thread: MAIL_MESSAGE_RE },
  capabilities: MAIL_CAPABILITIES,
  matches: mailMatches,
  replyCommand: (m) => "shikigami mail reply -- " + quote(text(m.gid)) + " --body '…'",
  source: mailChatSource,
};
