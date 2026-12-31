// Which of the programs that Shikigami works with are on this computer, for the page about what it is made with. Which there
// are, and what is said of each, is one list for the app, this and the README: app/credits/works.json.
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import WORKS from "../../app/credits/works.json";
import { AIS, programOf, type AiId } from "../ai.ts";
import { toolEnv } from "../tools.ts";
import { dwsPath } from "./dingtalk/dws.ts";
import { rexPath } from "./lark/tabs.ts";
import { cliRunner } from "./run.ts";
import { toolDir } from "./slack/official.ts";
import { wacliPath } from "./whatsapp/wacli.ts";

export { WORKS };
type Env = NodeJS.ProcessEnv;
const FRESH_MS = 10 * 60_000;
export interface WorksDeps { env: Env; now: () => number; /** Where the program is, null for nowhere. */ find: (id: string) => string | null; /** What it prints when asked for its version. */ ask: (id: string, bin: string) => Promise<string> }

/** The first thing that looks like a version. */
export const versionIn = (said: string): string => /\bv?(\d+\.\d+(?:\.\d+)*(?:-[\w.]+)?)/.exec(said)?.[1] ?? "";
export function findWork(id: string, env: Env): string | null {
  const slack = join(toolDir(env), "slack");
  if ((AIS as readonly string[]).includes(id)) return programOf(id as AiId, env);
  return id === "dws" ? dwsPath(env) : id === "wacli" ? wacliPath(env) : id === "rex" ? rexPath(env) : id === "slack-cli" ? (existsSync(slack) ? slack : null) : Bun.which(id, { PATH: toolEnv(env).PATH });
}
const system = (env: Env): WorksDeps => {
  const full = toolEnv(env);
  return {
    env, now: Date.now, find: (id) => findWork(id, full),
    // Rex's command does not say; its app does.
    ask: async (id, bin) => {
      const app = id === "rex" ? /^.*?\.app\//.exec(realpathSync(bin))?.[0] : undefined, plist = join(app ?? "", "Contents", "Info.plist");
      if (id === "rex") return app && process.platform === "darwin" && existsSync(plist) ? (await cliRunner("/usr/bin/plutil", full, 5_000)(["-extract", "CFBundleShortVersionString", "raw", "-o", "-", plist])).stdout : "";
      const r = await cliRunner(bin, { ...full, SHIKIGAMI_NO_UPDATE_CHECK: "1" }, 15_000)([id === "wacli" ? "version" : "--version"]);
      return r.code === 0 ? r.stdout : "";
    },
  };
};

export class Works {
  private here?: Record<string, string>;
  private at = 0;
  private looking?: Promise<void>;
  constructor(private deps: WorksDeps = system(process.env)) {}
  /** `ai`: the one in use, and whether it is one that answers without a program of its own. */
  view(ai: { on: string; served: boolean }): object {
    return { looked: this.here !== undefined, here: { ...this.here, ...(ai.on && ai.served ? { [ai.on]: "" } : {}) }, ai: ai.on };
  }
  /** Asks each once in a while, all at the same time. One that hangs or fails is there without a version. */
  look(): Promise<void> {
    if (this.here && this.deps.now() - this.at < FRESH_MS) return Promise.resolve();
    return (this.looking ??= (async () => {
      const found = await Promise.all(WORKS.map(async ({ id }) => {
        const bin = this.deps.find(id);
        return bin === null ? [] : [[id, versionIn(await this.deps.ask(id, bin).catch(() => ""))] as const];
      }));
      this.here = Object.fromEntries(found.flat());
      this.at = this.deps.now();
    })().finally(() => { this.looking = undefined; }));
  }
}
