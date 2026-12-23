import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
export function checkProfile(env: NodeJS.ProcessEnv): void {
  const path = join(env.HOME || homedir(), ".config", "stop-slop-zh", "chat-style.md");
  try {
    if (!readFileSync(path, "utf8").trim()) throw new Error("empty");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error("Cannot read chat-style.md");
  }
}

type Item = { id: string; level: string; name: string; flagged: boolean; advice: string; hits?: { line: number; excerpt: string }[] };
export function slopHits(text: string, env: NodeJS.ProcessEnv, history: string[] = []): string[] | null {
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
      .map(i => ["· " + i.id + " " + i.name + "：" + i.advice,
        // Which sentence, so one rewrite is enough (#35).
        ...(i.hits ?? []).slice(0, 3).map(h => "  第 " + h.line + " 行：" + h.excerpt)].join("\n"));
  } catch { return null; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

export function passesChatCheck(text: string, history: string[], env = process.env): boolean {
  if (!/\p{Script=Han}/u.test(text)) return true;
  try {
    checkProfile(env);
    return slopHits(text, env, history)?.length === 0;
  } catch {
    return false;
  }
}
