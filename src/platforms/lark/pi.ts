import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

export const PI_LARK_SOURCE = `// Installed by shikigami lark hook install pi
export default function shikigami(pi) {
  pi.on("tool_result", async (event) => {
    try {
      if (event.toolName !== "bash" || event.isError === true || !Array.isArray(event.content)) return;
      const command = String((event.input && event.input.command) || "");
      if (!command.includes("lark-cli") || !/\\+messages-(?:send|reply)\\b/.test(command) || /--dry-run\\b/.test(command)) return;
      const text = event.content.filter((c) => c && c.type === "text").map((c) => String(c.text)).join("\\n");
      if (!/"ok"\\s*:\\s*true/.test(text)) return;
      const ids = [...new Set([...text.matchAll(/"message_id"\\s*:\\s*"(om_[A-Za-z0-9]{1,128})"/g)].map((m) => m[1]))];
      if (ids.length === 0) return;
      const as = /"identity"\\s*:\\s*"bot"/.test(text) ? "bot" : "user";
      if (as !== "user" || text.includes("lark watch " + ids[0])) return;
      const note = [
        "You just sent Lark message " + ids.join(", ") + " (as " + as + "). Decide whether you wait for an answer:",
        "- A question, or asking someone to confirm, decide or do something: watch it and you are woken when they reply:",
        ...ids.map((id) => "    shikigami lark watch " + id + " --as " + as + "    (add --once if one answer settles it)"),
        "- A notification or FYI: do nothing.",
        "Once you have what you needed, stop watching: shikigami lark unwatch <id>.",
      ].join("\\n");
      return { content: [...event.content, { type: "text", text: note }] };
    } catch { return; }
  });
}
`;

export function piHook(action: string, env: NodeJS.ProcessEnv) {
  const configured = env.PI_CODING_AGENT_DIR;
  const base =
    configured && isAbsolute(configured)
      ? configured
      : join(homedir(), ".pi", "agent");
  const dir = join(base, "extensions"),
    file = join(dir, "shikigami.ts");
  if (existsSync(file)) {
    if (readFileSync(file, "utf8") !== PI_LARK_SOURCE)
      throw Error("Refusing to replace an unfamiliar Pi extension: " + file);
    if (action === "uninstall") unlinkSync(file);
  } else if (action === "install") {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(file, PI_LARK_SOURCE, { mode: 0o600, flag: "wx" });
  }
  return file;
}
