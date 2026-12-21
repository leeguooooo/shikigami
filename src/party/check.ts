import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { parseLarkJson, type LarkMessage, type LarkRun } from "../platforms/lark/chat.ts";

export function checkProfile(env: NodeJS.ProcessEnv): void {
  const path = join(env.HOME || homedir(), ".config", "stop-slop-zh", "chat-style.md");
  try {
    if (!readFileSync(path, "utf8").trim()) throw new Error("empty");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error("Cannot read chat-style.md");
  }
}

export async function recentOwn(run: LarkRun, chat: string, me: string): Promise<LarkMessage[]> {
  const listed = parseLarkJson(await run(["im", "+chat-messages-list", "--chat-id", chat, "--as", "user",
    "--order", "desc", "--page-size", "50", "--no-reactions", "--format", "json"]));
  if (!listed.ok || !Array.isArray(listed.data.messages)) throw new Error("Cannot check recent messages");
  return (listed.data.messages as LarkMessage[]).filter(m =>
    (!m.chat_id || m.chat_id === chat) && m.sender?.id === me && !m.deleted &&
    (!m.msg_type || m.msg_type === "text" || m.msg_type === "post") &&
    typeof m.content === "string" && m.content.trim()
  ).slice(0, 10).reverse();
}

type Item = { id: string; level: string; name: string; flagged: boolean; advice: string };
export async function slopHits(text: string, env: NodeJS.ProcessEnv, history: string[] = []): Promise<string[] | null> {
  if (!/\p{Script=Han}/u.test(text)) return null;
  const bin = env.OCS_STOP_SLOP ?? "stop-slop";
  if (!bin || bin === "off") return null;
  const dir = mkdtempSync(join(tmpdir(), "party-draft-"));
  try {
    const draft = join(dir, "message.txt");
    writeFileSync(draft, text, { mode: 0o600 });
    const raw = execFileSync(bin, ["detect", draft, "--chat", "--history", "-", "--json"], {
      input: JSON.stringify(history.slice(-10)), encoding: "utf8", stdio: ["pipe", "pipe", "ignore"],
      timeout: 10000, env: { PATH: env.PATH ?? process.env.PATH },
    });
    const report = JSON.parse(raw) as { meta: {mode: string}; items: Item[] };
    if (report.meta?.mode !== "chat" || !Array.isArray(report.items) ||
        !report.items.some(item => item.id === "IM3" && typeof item.flagged === "boolean")) return null;
    return report.items.filter(i => (i.level === "A" || i.level === "B") && i.flagged)
      .map(i => "· " + i.id + " " + i.name + "：" + i.advice);
  } catch { return null; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
