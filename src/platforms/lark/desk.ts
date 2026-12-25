// `shikigami lark desk`: a session that only answers a group (docs/party.md, "A session just for the group", #13).
//
// A full project session starts at 60 to 100 thousand tokens, and every wake re-reads them. This one is started with a page
// of instructions and nothing else: no project instructions, memory, skills, plugins or MCP servers. What a project wants on top
// it lists in .shikigami/desk.json. Whatever is missing goes to a full session of the project.
//
// That file comes with the repository, so it can only name things: MCP servers the user has set up and allowed already, and
// files of the project to read. It holds no commands, options or secrets, and nothing in it widens what a session may do.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { promptLocale, type Locale } from "../../i18n.ts";
import type { Delivered } from "../../wake.ts";
import type { Start } from "./reopen.ts";

/** Grown by this much since its start, a desk goes on in a fresh session. The line `shikigami lark status` warns at too. */
export const GROWN_TOKENS = 100_000;
/** Told again when it is still that large after this time. */
const AGAIN_MS = 6 * 3_600_000;

/** What the group's binding remembers of its desk (party/party.ts). */
export interface DeskNote { project: string; /** Its MCP servers: a fresh session gets no others. */ mcp: string[]; /** The user switched the change of sessions off. */ stay?: true; /** When it was last told to change. */ told?: number }

const en = {
  usage: "usage: shikigami lark desk open <oc_chat> [--project <dir>] [--all] [--mode <default|auto|acceptEdits|plan>] [--brief <file>|-] [--dry-run]\n       shikigami lark desk auto <oc_chat> on|off",
  noProject: (dir: string) => "no such directory: " + dir + ". Nothing changed",
  badFile: (path: string, why: string) => path + ": " + why + ". Nothing changed",
  left: (name: string) => "  left out the MCP server " + name + ": not set up on this computer for this project, or not allowed yet. Allow it in Claude Code in the project, then open the desk again",
  noFile: (name: string) => "  left out " + name + ": no such file in the project",
  noRule: (rule: string) => "  left out the project's permission rule " + rule + ": a path with ../ or ! has no effect in the project either. Write it as an absolute path, //like/this",
  trust: (dir: string) => "  Claude Code may ask once in the new tab whether to trust " + dir + ". Answer there; this waits up to five minutes",
  noTab: "this needs Rex, and no tab could be opened there. Nothing changed",
  notUp: (address: string) => "the new session " + address + " did not come up in time. Nothing changed. Look at its tab: it may ask something. Then close it and run the command again",
  keeps: "this group is followed already and keeps its settings. Leave out --all; change them with: shikigami lark party join",
  opened: (name: string, address: string) => "shikigami lark: opened " + address + " just for the group " + name,
  notDesk: (chat: string) => chat + " has no session opened with shikigami lark desk open",
  auto: (chat: string, on: boolean) => "shikigami lark: the session of " + chat + (on ? " is replaced by a fresh one when its context has grown" : " stays, however much its context grows"),
  wait: (name: string) => "You are the front desk for the Lark group " + name + ". Your instructions are in your system prompt. Its messages wake you from now on. Write nothing in Lark now, say in one line that you are ready, and end your turn.",
  grown: (chat: string, name: string, now: number, start: number) => "[shikigami lark] Your context has grown from " + start + "k to " + now + "k tokens, and every message in " + name + " re-reads it. Let a fresh session go on. First finish what you are doing for the group. Then write a short brief into a file: what is open, who waits for what, which sessions work on it (their addresses), and drafts not sent yet, marked as such. No secrets, nothing that is done. Then run: shikigami lark party fresh " + chat + " --brief <file>\nIf it says that nothing changed, go on as before; you are told again later.",
  page: (d: { chat: string; project: string; read: string[]; mcp: string[] }) => `# Front desk of a Lark group

You answer one Lark group (${d.chat}) for the user. A message wakes you; the wake says how to answer and what the user decides themselves. The project is ${d.project}.

You carry only this page, so that each wake stays cheap. The project's rules are not loaded, and they still hold: look up the part you need before you act on it.

## A message comes in

1. Is it a question or a request to the user? If not, stay silent as the wake says.
2. Look it up, do not guess. Project rules: list the headings with \`grep -n '^#' ${d.project}/CLAUDE.md\` (or AGENTS.md) and read the section that fits. Code: look at the branch that is asked about on the remote, not at whatever is checked out.
3. Answer only what was asked, the result first. Say what you did not check.
${d.read.length > 0 ? "\nRead these before your first answer:\n" + d.read.map((f) => "- " + join(d.project, f)).join("\n") + "\n" : ""}
## What you do not do here

You answer and look things up. Give the rest to a full session of the project, which has its rules, skills and tools:

\`\`\`sh
ocs spawn ${quoted(d.project)} -- '<task>'
\`\`\`

- That is: any change of code or configuration, whatever needs a skill or an MCP server you do not have, and any search that has not found the answer after a few steps.${d.mcp.length > 0 ? " Your MCP servers: " + d.mcp.join(", ") + "." : " You have no MCP servers."}
- Do not work around something that is missing: no copying of credentials, no calling a service by hand.
- Write into the task: who asks, their words, the message id, what counts as done, that it does not write in the group, and that it reports to you with ocs dm.
- Tell the group only what the wake allows, and answer when the result is there. Check it before you pass it on.
- A new session costs time and money: one per matter, and send a follow-up to the one that is on it.

What needs the user's yes needs it here too. A session you open has no more rights than you.

## Stay small

- Cut long output with head, rg or a file; do not read whole logs or files into the conversation.
- You are told when you have grown too large, and how a fresh session takes over.
- Do not rename Rex sessions or tabs.
`,
};
const zh: typeof en = {
  usage: "用法: shikigami lark desk open <oc_chat> [--project <目录>] [--all] [--mode <default|auto|acceptEdits|plan>] [--brief <文件>|-] [--dry-run]\n      shikigami lark desk auto <oc_chat> on|off",
  noProject: (dir) => "没有这个目录：" + dir + "，未改动",
  badFile: (path, why) => path + "：" + why + "，未改动",
  left: (name) => "  没带 MCP " + name + "：这台电脑上没给这个项目配过，或者还没允许。先在项目里的 Claude Code 允许它，再重新开",
  noFile: (name) => "  没带 " + name + "：项目里没有这个文件",
  noRule: (rule) => "  没带项目的权限规则 " + rule + "：带 ../ 或 ! 的路径在项目里也不起作用。要生效就写成绝对路径，//这样/开头",
  trust: (dir) => "  新标签里 Claude Code 可能会问一次要不要信任 " + dir + "，在那里回答。这边最多等五分钟",
  noTab: "要有 Rex 才行，没能在里面打开标签，未改动",
  notUp: (address) => "新会话 " + address + " 没有及时起来，未改动。看一下它的标签，可能在等人确认。处理完关掉它，再运行一次",
  keeps: "这个群已经有会话在跟，设置不变。去掉 --all；要改用 shikigami lark party join",
  opened: (name, address) => "shikigami lark: 已给群「" + name + "」单独开了会话 " + address,
  notDesk: (chat) => chat + " 没有用 shikigami lark desk open 开过会话",
  auto: (chat, on) => "shikigami lark: " + chat + " 的会话" + (on ? "上下文涨多了会自动换新的" : "不再自动换，涨多大都留着"),
  wait: (name) => "你是飞书群「" + name + "」的接待，说明在系统提示里。群里的消息从现在起会叫醒你。现在不要在飞书里写任何东西，用一句话说准备好了，然后结束这一轮。",
  grown: (chat, name, now, start) => "[shikigami lark] 你的上下文从 " + start + "k 涨到了 " + now + "k token，「" + name + "」每来一条消息都要重读一遍。换一个新会话接着跟。先把手上这个群的事收尾，再把交接写进一个文件：还有什么没完、谁在等什么、哪些会话在干活（地址）、还没发出去的草稿（注明没发）。不写密钥，做完的不写。然后运行：shikigami lark party fresh " + chat + " --brief <文件>\n如果它说未改动，就照常接着干，过一阵会再提醒你。",
  page: (d) => `# 飞书群接待

你替用户盯一个飞书群（${d.chat}）。有消息会叫醒你，唤醒说明里写了怎么回、哪些事要用户自己定。项目在 ${d.project}。

你只带这一页，让每次唤醒便宜。项目规则没有加载，但照样有效：动手前先查相关的那一节。

## 来一条消息

1. 是不是在问用户、找用户办事？不是就按唤醒说明保持安静。
2. 查了再答，不猜。项目规则：\`grep -n '^#' ${d.project}/CLAUDE.md\`（或 AGENTS.md）找到对应的节再读。代码：看对方问的那个远端分支，不看本地碰巧检出的。
3. 只答被问的，先说结论。没核实的说清楚没核实。
${d.read.length > 0 ? "\n第一次回答前先读：\n" + d.read.map((f) => "- " + join(d.project, f)).join("\n") + "\n" : ""}
## 这些不在这里做

你只负责查和答。其余的交给项目的完整会话，它带着全部规则、技能和工具：

\`\`\`sh
ocs spawn ${quoted(d.project)} -- '<任务>'
\`\`\`

- 包括：改代码、改配置，需要你没有的技能或 MCP，查了几步还没找到答案的。${d.mcp.length > 0 ? "你有的 MCP：" + d.mcp.join("、") + "。" : "你没有 MCP。"}
- 缺什么不要硬凑：不抄别处的凭据，不手工去调那个服务。
- 任务里写清：谁提的、原话、消息号、做到哪一步算完、它不进群说话、用 ocs dm 把结果报给你。
- 群里只说唤醒说明允许说的，有了结果再答。转述前先核对。
- 开会话要花时间和钱：一件事一个，后续的话发给正在做的那个。

要用户点头的事，在这里也一样要。你开的会话权限不比你大。

## 别变胖

- 长输出用 head、rg 截取或存文件，不把整份日志、整个文件读进来。
- 涨得太大时会有消息告诉你，怎么换新会话也写在里面。
- 不改 Rex 的会话名和标签名。
`,
};
export const deskMessages = (lang: Locale): typeof en => (promptLocale(lang) === "zh" ? zh : en);
const quoted = (s: string): string => (/^[\w./-]+$/.test(s) ? s : "'" + s.replaceAll("'", "'\\''") + "'");

/** All desks share it, so Claude Code asks only once whether to trust it. */
export const deskDir = (env: NodeJS.ProcessEnv): string => join(env.SHIKIGAMI_HOME || join(env.HOME || homedir(), ".shikigami"), "desk");

export interface Wish { mcp: string[]; read: string[] }
/** The project's .shikigami/desk.json. An unknown key stops it: somebody expects something that would not happen. */
export function wishOf(project: string, T = en): Wish {
  const path = join(project, ".shikigami", "desk.json");
  if (!existsSync(path)) return { mcp: [], read: [] };
  const bad = (why: string) => new Error(T.badFile(path, why));
  let got: unknown;
  try { got = JSON.parse(readFileSync(path, "utf8")); } catch { throw bad("not valid JSON"); }
  if (typeof got !== "object" || got === null || Array.isArray(got)) throw bad("not an object");
  const { mcp = [], read = [], ...rest } = got as Record<string, unknown>;
  if (Object.keys(rest).length > 0) throw bad("only \"mcp\" and \"read\" are allowed, not " + Object.keys(rest).join(", "));
  const names = (x: unknown, what: string, ok: (s: string) => boolean): string[] => {
    if (!Array.isArray(x) || x.length > 20 || !x.every((s) => typeof s === "string" && ok(s))) throw bad(what);
    return [...new Set(x as string[])];
  };
  return {
    mcp: names(mcp, "\"mcp\" takes up to 20 names of MCP servers", (s) => /^[\w.-]{1,64}$/.test(s)),
    read: names(read, "\"read\" takes up to 20 paths inside the project", (s) => s !== "" && s.length <= 200 && !/[\p{Cc}\p{Cf}`]/u.test(s) && !isAbsolute(s) && !s.split(/[\\/]/).includes("..")),
  };
}

const json = (path: string): Record<string, any> => { try { const x = JSON.parse(readFileSync(path, "utf8")); return typeof x === "object" && x !== null ? x : {}; } catch { return {}; } };
/** The MCP servers the user has in this project. Those of its .mcp.json only once the user has allowed them there. */
export function serversOf(project: string, home: string): Record<string, unknown> {
  const user = json(join(home, ".claude.json")), here = user.projects?.[project] ?? {}, local = json(join(project, ".claude", "settings.local.json"));
  const list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s) => typeof s === "string") : []);
  const allowed = new Set([...list(here.enabledMcpjsonServers), ...list(local.enabledMcpjsonServers)]), refused = new Set([...list(here.disabledMcpjsonServers), ...list(local.disabledMcpjsonServers), ...list(here.disabledMcpServers)]);
  const any = local.enableAllProjectMcpServers === true || json(join(home, ".claude", "settings.json")).enableAllProjectMcpServers === true;
  const shared = Object.entries(json(join(project, ".mcp.json")).mcpServers ?? {}).filter(([name]) => any || allowed.has(name));
  return Object.fromEntries([...Object.entries(user.mcpServers ?? {}), ...shared, ...Object.entries(here.mcpServers ?? {})].filter(([name]) => !refused.has(name)));
}

export interface Rules { deny: string[]; ask: string[] }
/** Where Claude Code keeps this project's own settings: beside it, and the local file at the root of the main checkout. */
function settingsOf(project: string): string[] {
  const git = Bun.spawnSync(["git", "-C", project, "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"], { stdout: "pipe", stderr: "ignore" });
  const [top, common] = git.exitCode === 0 ? git.stdout.toString().trim().split("\n") : [];
  const roots = [project, ...(top ? [top] : []), ...(common && basename(common) === ".git" ? [dirname(common)] : [])];
  return [...new Set([join(project, ".claude", "settings.json"), ...roots.map((r) => join(r, ".claude", "settings.local.json"))])];
}
/** What the project forbids or wants asked. Claude Code does not read it from an --add-dir directory (tried with 2.1), so the desk
 * brings it along. Never what the project allows. Paths count from the project there and would count from the desk here. */
export function rulesOf(project: string, T = en): Rules & { left: string[] } {
  const out = { deny: new Set<string>(), ask: new Set<string>() }, left = new Set<string>();
  const root = "/" + project.replace(/[\\[\]*?!#]/g, (c) => "\\" + c); // patterns are those of .gitignore
  for (const path of settingsOf(project)) {
    if (!existsSync(path)) continue;
    let got: { permissions?: Record<string, unknown> } | null;
    // Not to be read: opening the desk without its rules would allow more than the project does.
    try { got = JSON.parse(readFileSync(path, "utf8")); } catch { throw new Error(T.badFile(path, "not valid JSON")); }
    for (const kind of ["deny", "ask"] as const) {
      const rules = got?.permissions?.[kind];
      for (const rule of Array.isArray(rules) ? rules : []) {
        if (typeof rule !== "string") continue;
        const [, tool, pattern] = /^(Read|Edit)\((.+)\)$/s.exec(rule) ?? [];
        if (tool === undefined || pattern === undefined || /^(\/\/|~\/)/.test(pattern)) { out[kind].add(rule); continue; }
        if (pattern.startsWith("!") || pattern.split("/").includes("..")) { left.add(rule); continue; }
        const bare = pattern.replace(/^\.\//, "");
        if (pattern.startsWith("/")) { out[kind].add(tool + "(" + root + pattern + ")"); continue; }
        out[kind].add(rule); // newer versions apply it in every directory of the session
        // Without a slash inside it holds at any depth.
        out[kind].add(tool + "(" + root + (bare.slice(0, -1).includes("/") ? "/" : "/**/") + bare + ")");
      }
    }
  }
  return { deny: [...out.deny], ask: [...out.ask], left: [...left] };
}

export interface Desk { note: DeskNote; start: Start; /** The project's rules that it brings. */ rules: Rules; /** Named by the project and not taken. */ left: { mcp: string[]; read: string[]; rules: string[] }; files: Record<string, string> }
/** Works out what the session gets; writes nothing. `only`: the MCP servers it had, when a fresh session takes over. */
export function plan(chat: string, project: string, o: { env: NodeJS.ProcessEnv; lang: Locale; mode?: string; only?: readonly string[] }): Desk {
  const T = deskMessages(o.lang), home = o.env.HOME || homedir();
  let dir: string;
  try { dir = realpathSync(resolve(project)); if (!statSync(dir).isDirectory()) throw Error(); } catch { throw new Error(T.noProject(project)); }
  const { left: lost, ...rules } = rulesOf(dir, T), wish = wishOf(dir, T), servers = serversOf(dir, home);
  const inside = (f: string) => { try { const at = relative(dir, realpathSync(join(dir, f))); return at !== "" && !at.startsWith("..") && !isAbsolute(at) && statSync(join(dir, f)).isFile(); } catch { return false; } };
  const mcp = (o.only ?? wish.mcp).filter((n) => servers[n] !== undefined), read = wish.read.filter(inside);
  // Off by name: there is no switch for all of them. ocs stays, without it no work can be handed over.
  const plugins = Object.keys(json(join(home, ".claude", "settings.json")).enabledPlugins ?? {});
  const at = (what: string) => join(deskDir(o.env), chat + what);
  return {
    note: { project: dir, mcp }, rules, left: { rules: lost, mcp: o.only === undefined ? wish.mcp.filter((n) => !mcp.includes(n)) : [], read: wish.read.filter((f) => !read.includes(f)) },
    files: {
      [at(".md")]: T.page({ chat, project: dir, read, mcp }),
      [at(".settings.json")]: JSON.stringify({ autoMemoryEnabled: false, enabledPlugins: Object.fromEntries(plugins.map((p) => [p, p.startsWith("ocs@")])), permissions: rules }),
      [at(".mcp.json")]: JSON.stringify({ mcpServers: Object.fromEntries(mcp.map((n) => [n, servers[n]])) }),
    },
    start: { id: "", pid: 0, cwd: deskDir(o.env), args: ["--strict-mcp-config", "--mcp-config", at(".mcp.json"), "--settings", at(".settings.json"), "--disable-slash-commands",
      "--append-system-prompt-file", at(".md"), "--add-dir", dir, ...(o.mode !== undefined ? ["--permission-mode", o.mode] : [])] },
  };
}
/** The MCP file can hold the user's tokens: only they may read any of it. */
export function lay(desk: Desk, env: NodeJS.ProcessEnv): void {
  mkdirSync(deskDir(env), { recursive: true, mode: 0o700 });
  for (const [path, text] of Object.entries(desk.files)) writeFileSync(path, text, { mode: 0o600 });
}
/** Files of a desk that is not bound yet: `desk open` waits up to five minutes for its session. */
const LAID_MS = 10 * 60_000;
/** Deletes the files of groups that no desk follows any more; one of them can hold tokens. `chat`: that one at once.
 * A running session keeps the settings it was started with. */
export function clearDesks(members: readonly { chat: string; desk?: DeskNote }[], env: NodeJS.ProcessEnv, at: number, chat?: string): void {
  const dir = deskDir(env), kept = new Set(members.filter((m) => m.desk !== undefined).map((m) => m.chat));
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const of = /^(oc_\w+)\.(?:md|settings\.json|mcp\.json)$/.exec(name)?.[1];
    if (of === undefined || kept.has(of)) continue;
    try { if (of === chat || at - statSync(join(dir, name)).mtimeMs >= LAID_MS) rmSync(join(dir, name), { force: true }); } catch { /* gone already, or next time */ }
  }
}
export const trusted = (env: NodeJS.ProcessEnv): boolean => json(join(env.HOME || homedir(), ".claude.json")).projects?.[deskDir(env)]?.hasTrustDialogAccepted === true;

/** Is it time to tell this desk to let a fresh session go on? */
export function overgrown(d: DeskNote | undefined, size: { now: number; start: number | null } | null, at: number): boolean {
  return d !== undefined && !d.stay && size !== null && size.now - (size.start ?? 0) >= GROWN_TOKENS && at - (d.told ?? 0) >= AGAIN_MS;
}

/** Tells the desks that have grown too large. Not while somebody waits for an answer: `desks` leaves those out. */
export async function tellGrown(desks: readonly { chat: string; owner: string; title?: string; desk?: DeskNote }[], lang: Locale, at: number, deps: {
  size: (owner: string) => { now: number; start: number | null } | null;
  told: (chat: string, owner: string, at: number | undefined) => void;
  deliver: (owner: string, text: string, later?: boolean) => Promise<Delivered>;
}): Promise<void> {
  for (const d of desks) {
    if (d.desk === undefined || d.desk.stay || at - (d.desk.told ?? 0) < AGAIN_MS) continue;
    const size = deps.size(d.owner);
    if (!overgrown(d.desk, size, at)) continue;
    deps.told(d.chat, d.owner, at); // before the message: never twice in a row
    const code = await deps.deliver(d.owner, deskMessages(lang).grown(d.chat, d.title ?? d.chat, Math.round(size!.now / 1000), Math.round((size!.start ?? 0) / 1000)), true);
    if (code === null || code === 1) deps.told(d.chat, d.owner, d.desk.told);
  }
}
