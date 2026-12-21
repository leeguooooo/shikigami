// Platform registry: the only place core code learns which platforms exist (docs/platforms.md).
import type { Config } from "../policy.ts";
import type { TaskPlatform } from "./types.ts";
import { User as LarkTasks, LARK_CHAT_RE } from "./lark/tasks.ts";

export type PlatformId = "lark" | "dingtalk";

/** `platform` in config.json; Lark when absent (configurations written before there was a choice). */
export function platformId(cfg: Pick<Config, "platform">): string {
  return cfg.platform ?? "lark";
}

const taskPlatforms: Record<string, (cfg: Config) => TaskPlatform> = {
  lark: (cfg) => new LarkTasks(cfg),
};

/** Register a task platform. Built-in platforms register themselves at the bottom of this file. */
export function registerTaskPlatform(id: string, create: (cfg: Config) => TaskPlatform) {
  taskPlatforms[id] = create;
}

const chatIds: Record<string, RegExp> = { lark: LARK_CHAT_RE };

/** Whether `id` is a chat id of `platform`, without signing in (the executor checks approved external sends with it). */
export function isChatIdOf(platform: string, id: string): boolean {
  return chatIds[platform]?.test(id) === true;
}

export function createTaskPlatform(cfg: Config): TaskPlatform {
  const create = taskPlatforms[platformId(cfg)];
  if (!create) throw Error("Unknown platform: " + platformId(cfg) + " (known: " + Object.keys(taskPlatforms).join(", ") + ")");
  const api = create(cfg);
  if (!api.capabilities.tasks) throw Error("Platform " + api.id + " has no tasks; it supports message wake only");
  return api;
}
