import { mkdtempSync, rmSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { User } from "./lark-user.ts";

// No fuzzy matching across chats. Only follow an explicit same-chat reply.
export function sourceText(value: unknown): string {
  if (typeof value === "string") {
    try {
      const obj = JSON.parse(value);
      if (obj && typeof obj === "object") return sourceText(obj);
    } catch {}
    return value
      .replace(/<card title="([^"]*)"[^>]*>/g, "$1\n")
      .replace(/<[^>]+>/g, " ")
      .trim();
  }
  if (Array.isArray(value))
    return value.map(sourceText).filter(Boolean).join("\n");
  if (value && typeof value === "object")
    return Object.entries(value)
      .filter(
        ([k, v]) =>
          ["text", "title", "content", "markdown"].includes(k) ||
          typeof v === "object",
      )
      .map(([, v]) => sourceText(v))
      .filter(Boolean)
      .join("\n");
  return "";
}
export function images(content: unknown) {
  return [
    ...new Set(
      JSON.stringify(content ?? "").match(/\bimg_[a-zA-Z0-9_-]{5,180}\b/g) ??
        [],
    ),
  ].slice(0, 8);
}
export function reference(api: User, m: any) {
  if (!/^om_[a-zA-Z0-9]+$/.test(m.reply_to)) return;
  const rows = api.call(
    "im",
    "+messages-mget",
    "--message-ids",
    m.reply_to,
  ).messages;
  const matches = rows.filter(
    (r: any) =>
      r.message_id === m.reply_to && r.chat_id === m.chat_id && !r.deleted,
  );
  if (matches.length === 1) return matches[0];
}
export function transfer(api: User, task: string, msg: string, key: string) {
  if (!/^om_[a-zA-Z0-9]+$/.test(msg) || !/^img_[a-zA-Z0-9_-]+$/.test(key))
    throw Error("Invalid attachment");
  const dir = mkdtempSync(join(tmpdir(), "shikigami-"));
  const previous = process.cwd();
  try {
    process.chdir(dir);
    api.call(
      "im",
      "+messages-resources-download",
      "--message-id",
      msg,
      "--file-key",
      key,
      "--type",
      "image",
      "--output",
      "source.png",
    );
    const files = readdirSync(dir);
    if (files.length !== 1 || !statSync(files[0]!).isFile())
      throw Error("Missing attachment");
    api.call(
      "task",
      "+upload-attachment",
      "--resource-id",
      task,
      "--file",
      files[0]!,
    );
  } finally {
    process.chdir(previous);
    rmSync(dir, { recursive: true, force: true });
  }
}
