// `shikigami skill`: the installer puts the agent skill next to the command, so an agent knows Shikigami is there.
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Locale } from "./i18n.ts";
import SKILL from "../skills/shikigami/SKILL.md" with { type: "text" };

type Env = Record<string, string | undefined>;
const MARK = "<!-- Managed by shikigami:";

export type SkillState = "missing" | "current" | "outdated" | "yours";
export interface SkillPlace { agent: string; path: string; state: SkillState }

/** One place per agent whose own directory exists. */
export function skillPlaces(env: Env = process.env, home = env.HOME || homedir()): SkillPlace[] {
  const agents: [string, string][] = [
    ["Claude Code", env.CLAUDE_CONFIG_DIR || join(home, ".claude")],
    ["Codex", env.CODEX_HOME || join(home, ".codex")],
    ["Pi", env.PI_CODING_AGENT_DIR || join(home, ".pi", "agent")],
  ];
  const found = agents.filter(([, root]) => existsSync(root));
  // A linked folder belongs to whoever linked it, unless it leads to the shared one that `npx skills add` makes.
  const real = (p: string) => { try { return realpathSync(p); } catch { return p; } };
  const own = new Set([...found.map(([, root]) => join(real(root), "skills", "shikigami")), join(real(home), ".agents", "skills", "shikigami")]);
  return found.map(([agent, root]) => {
    const dir = join(root, "skills", "shikigami"), path = join(dir, "SKILL.md");
    if (!existsSync(path)) return { agent, path, state: own.has(real(dir)) || !existsSync(dir) ? "missing" : "yours" };
    const now = readFileSync(path, "utf8");
    if (!own.has(real(dir)) || !now.includes(MARK)) return { agent, path, state: "yours" };
    return { agent, path, state: now === SKILL ? "current" : "outdated" };
  });
}

const words = {
  en: {
    usage: "usage: shikigami skill install | status | uninstall\n  The skill tells Claude Code, Codex and Pi when and how to use Shikigami. The installer and `shikigami upgrade` keep it current;\n  SHIKIGAMI_INSTALL_SKILL=0 leaves it alone.",
    none: "shikigami: found no Claude Code, Codex or Pi here; after installing one, run: shikigami skill install",
    installed: "skill installed for ", current: "skill is current for ", removed: "skill removed from ", yours: "kept your own skill for ",
    missing: "no skill for ", outdated: "skill is out of date for ",
    next: "Open a new session and say what you need, e.g. “follow this Lark group”.",
  },
  zh: {
    usage: "用法: shikigami skill install | status | uninstall\n  skill 告诉 Claude Code、Codex 和 Pi 什么时候用、怎么用式神。安装脚本和 shikigami upgrade 会更新它；\n  设 SHIKIGAMI_INSTALL_SKILL=0 就不动它。",
    none: "shikigami: 这台电脑上没找到 Claude Code、Codex 或 Pi；装好后运行 shikigami skill install",
    installed: "skill 已装到 ", current: "skill 已是最新：", removed: "skill 已从这里删除：", yours: "保留你自己的 skill：",
    missing: "还没装 skill：", outdated: "skill 需要更新：",
    next: "新开一个会话，直接说要做什么，比如「接管这个飞书群」。",
  },
  ja: {
    usage: "使い方: shikigami skill install | status | uninstall\n  スキルは、いつどのように式神を使うかを Claude Code、Codex、Pi に伝えます。インストーラーと `shikigami upgrade` が最新に保ちます。\n  SHIKIGAMI_INSTALL_SKILL=0 を設定すると変更しません。",
    none: "shikigami: このパソコンに Claude Code、Codex、Pi が見つかりません。インストール後に shikigami skill install を実行してください",
    installed: "スキルをインストールしました: ", current: "スキルは最新です: ", removed: "スキルを削除しました: ", yours: "自作のスキルをそのまま残しました: ",
    missing: "スキルがありません: ", outdated: "スキルが古くなっています: ",
    next: "新しいセッションを開いて、「この Lark グループを見ておいて」のように頼んでください。",
  },
  es: {
    usage: "uso: shikigami skill install | status | uninstall\n  La skill explica a Claude Code, Codex y Pi cuándo y cómo usar Shikigami. El instalador y `shikigami upgrade` la mantienen al día;\n  con SHIKIGAMI_INSTALL_SKILL=0 no se toca.",
    none: "shikigami: aquí no hay Claude Code, Codex ni Pi; cuando instales alguno, ejecuta: shikigami skill install",
    installed: "skill instalada para ", current: "skill al día para ", removed: "skill eliminada de ", yours: "se conserva tu propia skill para ",
    missing: "sin skill para ", outdated: "skill desactualizada para ",
    next: "Abre una sesión nueva y di lo que necesitas, p. ej. «sigue este grupo de Lark».",
  },
} satisfies Record<Locale, Record<SkillState | "usage" | "none" | "installed" | "removed" | "next", string>>;

/** Returns the exit code. */
export function cmdSkill(args: string[], lang: Locale, env: Env = process.env, log: (s: string) => void = console.log): number {
  const w = words[lang], op = args[0];
  if (args.includes("--help") || args.includes("-h")) { log(w.usage); return 0; }
  if (args.length !== 1 || !["install", "status", "uninstall"].includes(op!)) { console.error(w.usage); return 1; }
  const places = skillPlaces(env);
  if (places.length === 0) { log(w.none); return 0; }
  let changed = false;
  for (const { agent, path, state } of places) {
    const at = agent + " (" + path + ")";
    if (op === "status" || state === "yours") log(w[state] + at);
    else if (op === "uninstall") {
      if (state === "missing") continue;
      rmSync(path);
      log(w.removed + at);
    } else if (state === "current") log(w.current + at);
    else {
      mkdirSync(join(path, ".."), { recursive: true });
      const next = path + "." + process.pid + ".tmp";
      writeFileSync(next, SKILL);
      renameSync(next, path);
      changed = true;
      log(w.installed + at);
    }
  }
  if (changed) log(w.next);
  return 0;
}