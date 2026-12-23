#!/usr/bin/env bun
// A mail-use stand-in for test/contract/mail.test.ts. It prints the field names mail-use 4.0.2 prints; every mail,
// address and id is made up. $FAKE_MAIL is a directory: mailbox.json is the mailbox, calls.jsonl the calls.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.FAKE_MAIL!;
const args = process.argv.slice(2);
appendFileSync(join(dir, "calls.jsonl"), JSON.stringify(args) + "\n");
const box = JSON.parse(readFileSync(join(dir, "mailbox.json"), "utf8"));
const out = (value: Record<string, unknown>, code = value.success === false ? 1 : 0): never => { console.log(JSON.stringify(value)); process.exit(code); };
const flag = (name: string) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const command = args.slice(0, 2).join(" ");
if (command === "account list") out({ success: true, accounts: box.accounts, count: box.accounts.length });
if (box.fail?.[command]) out({ success: false, ...box.fail[command] });

const gid = (m: any) => m.account_id + ":" + m.folder + ":" + m.uid;
const row = (m: any) => ({
  id: String(m.uid), uid: String(m.uid), gid: gid(m), message_id: m.message_id, subject: m.subject, from: m.address, date: m.date,
  unread: true, has_attachments: false, account: "me@example.com", account_id: m.account_id, folder: m.folder, source: "imap_fetch",
});
const full = (m: any) => ({
  ...row(m), from: m.from ?? m.address, to: "me@example.com", cc: "", body: m.body ?? "", body_source: "text", body_truncated: false,
  attachments: m.attachments ?? [], in_reply_to: m.in_reply_to ?? "", references: m.references ?? "",
});
const inFolder = (folder: string) => box.mails.filter((m: any) => m.account_id === flag("--account-id") && m.folder === folder && m.date >= (flag("--since") ?? ""))
  .sort((a: any, b: any) => b.uid - a.uid);

switch (command) {
  case "email list": {
    const offset = Number(flag("--offset") ?? 0);
    out({ success: true, emails: inFolder("INBOX").slice(offset, offset + Number(flag("--limit"))).map(row), from_cache: false });
  }
  case "email folders": out({ success: true, folders: box.folders.map((name: string) => ({ name: name.split("/").pop(), path: name, attributes: "" })) });
  case "email search": out({ success: true, emails: inFolder(flag("--folder")!).map(row) });
  case "email show": {
    const ids = args.slice(2, args.findIndex((a, i) => i > 1 && a.startsWith("--")));
    const found = ids.map((id) => box.mails.find((m: any) => gid(m) === id && !m.unreadable));
    if (ids.length === 1) out(found[0] ? { success: true, ...full(found[0]) } : { success: false, error: "Email not found", error_code: "email_not_found" });
    const missing = ids.filter((_, i) => !found[i]).map((id) => ({ id: id.split(":").pop(), error: "not_found" }));
    out({ success: missing.length === 0, emails: found.filter(Boolean).map(full), failed_ids: missing });
  }
  case "email send": case "email reply": {
    if (!args.includes("--confirm") || args.includes("--dry-run")) out({ success: true, dry_run: true, confirmation_required: true });
    const file = flag("--body-file");
    box.sent = [...(box.sent ?? []), { subject: flag("--subject"), body: file ? readFileSync(file, "utf8") : flag("--body") }];
    if (command === "email send" && box.keepsCopy) {
      const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
      box.mails.push({ account_id: "work", folder: "Sent Messages", uid: 900, message_id: "<sent-1@example.com>", address: "me@example.com", subject: flag("--subject"),
        date: [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())].join("-") + " " + [p(d.getHours()), p(d.getMinutes()), p(d.getSeconds())].join(":") });
    }
    writeFileSync(join(dir, "mailbox.json"), JSON.stringify(box));
    out({ success: true, message: "Email sent successfully", from: "me@example.com" });
  }
}
out({ success: false, error: "Unknown command: " + command, error_code: "invalid_argument" }, 2);
