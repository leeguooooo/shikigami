export type Lang = "en" | "zh";

export const OCS_LANG_ENV = "OCS_LANG";

export function detectLang(env: NodeJS.ProcessEnv = process.env): Lang {
  const explicit = env[OCS_LANG_ENV];
  if (explicit === "zh" || explicit === "en") return explicit;
  const locale = env.LC_ALL || env.LC_MESSAGES || env.LANG || "";
  return locale.toLowerCase().startsWith("zh") ? "zh" : "en";
}
