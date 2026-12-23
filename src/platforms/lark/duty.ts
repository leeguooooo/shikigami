// What a duty is made of: project, area, module and the details, each of them optional. Areas and projects have several
// names ("后端" and "backend", "Shop" and "商城"), and comparing goes by what is meant.
import type { Locale } from "./oncall-view.ts";

export type Duty = {
  project?: string;
  /** One of AREAS, or any other word as it was given. */
  area?: string;
  module?: string;
  /** The details. Empty when the parts say it all. */
  text: string;
};
export const PARTS = ["project", "area", "module"] as const;
export type Part = (typeof PARTS)[number];
export const LONGEST: Record<Part, number> = { project: 30, area: 16, module: 30 };

const names = {
  frontend: { zh: "前端", en: "Frontend", ja: "フロントエンド", es: "Frontend", more: ["front", "fe", "フロント"] },
  backend: { zh: "后端", en: "Backend", ja: "バックエンド", es: "Backend", more: ["back", "be", "服务端", "server", "server side", "サーバーサイド", "servidor"] },
  client: { zh: "客户端", en: "App", ja: "アプリ", es: "App", more: ["client", "mobile", "移动端", "クライアント", "cliente", "móvil"] },
  test: { zh: "测试", en: "Testing", ja: "テスト", es: "Pruebas", more: ["test", "tests", "qa"] },
  product: { zh: "产品", en: "Product", ja: "プロダクト", es: "Producto", more: ["pm", "产品经理", "product manager"] },
  design: { zh: "设计", en: "Design", ja: "デザイン", es: "Diseño", more: ["designer", "ui", "ux", "ui/ux"] },
  ops: { zh: "运维", en: "Ops", ja: "運用", es: "Operaciones", more: ["operations", "devops", "sre", "インフラ"] },
} satisfies Record<string, Record<Locale, string> & { more: string[] }>;
type Area = keyof typeof names;
export const AREAS = Object.keys(names) as Area[];
const isKnown = (area: string): area is Area => Object.hasOwn(names, area);

/** For comparing: case, spaces and punctuation do not matter. */
export const key = (s = ""): string => s.toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu, "");
export const projectKey = (s = ""): string => key(s).replace(/(?:项目|專案|プロジェクト|project)$/u, "").replace(/^proyecto/, "") || key(s);
const spoken = (area: Area): string[] => [area, ...Object.values(names[area]).flat()];
const known = (s: string): Area | undefined => {
  const k = key(s), short = k.replace(/(?:开发|工程师|エンジニア|開発|development|developer|dev|engineering|engineer)$/u, "");
  return AREAS.find((a) => spoken(a).some((w) => key(w) === k || key(w) === short));
};
/** The area as it is kept: a known one under one name in every language, any other word as it is. */
export const areaOf = (s: string): string => known(s) ?? s;
export const areaName = (area: string, lang: Locale): string => (isKnown(area) ? names[area][lang] : area);
/** Words long enough to look for inside a sentence. */
const wide = /[^\x00-\u{24f}]/u;
const said = (area: string): string[] => (isKnown(area) ? spoken(area).filter((w) => w.length > 4 || wide.test(w)) : [area]);
/** Control characters and line breaks have no place in a part. */
export const clean = (s: string): string => s.replace(/[\p{Cc}\p{Zl}\p{Zp}\u{202a}-\u{202e}\u{2066}-\u{2069}]/gu, " ").replace(/\s+/g, " ").trim();

const val = (d: Duty, p: Part) => (p === "project" ? projectKey(d.project) : key(d[p]));
export const named = (d: Duty): boolean => PARTS.some((p) => val(d, p) !== "");
export const sameText = (a: Duty, b: Duty): boolean => key(a.text) === key(b.text);
/** Every part that "a" names is the same in "b", which may name more. */
export const within = (a: Duty, b: Duty): boolean => PARTS.every((p) => val(a, p) === "" || val(a, p) === val(b, p));
export const samePlace = (a: Duty, b: Duty): boolean => within(a, b) && within(b, a);
/** With an area or a module, a place is one duty however its details are worded. A project alone can hold several. */
export const single = (d: Duty): boolean => val(d, "area") !== "" || val(d, "module") !== "";

/** Does "a" already say what "b" says? */
export const covers = (a: Duty, b: Duty): boolean =>
  !named(b) ? sameText(a, b) : named(a) && within(b, a) && (b.text === "" || sameText(a, b) || (samePlace(a, b) && single(b)));
/** Does the user's no to "a" also hold for "b"? "Not the backend of Shop" includes each of its modules. */
export const rejects = (a: Duty, b: Duty): boolean => {
  if (a.text !== "" && sameText(a, b) && (!named(a) || !named(b))) return true;
  if (!named(a)) return false;
  return a.text === "" ? within(a, b) : samePlace(a, b) && (single(a) || sameText(a, b));
};
/** "now" was "before" until the user corrected it: does "b" go back to something they changed? */
export const undoes = (now: Duty, before: Duty, b: Duty): boolean =>
  named(b) && within(b, before) && PARTS.some((p) => val(b, p) !== "" && val(before, p) !== val(now, p));
export const corrected = (now: Duty, before: Duty): boolean => PARTS.some((p) => val(before, p) !== "" && val(before, p) !== val(now, p));

/** "Shop · Backend · Login (runs the releases)" */
export function phrase(d: Duty, lang: Locale): string {
  const place = [d.project, d.area && areaName(d.area, lang), d.module].filter(Boolean).join(" · ");
  return place === "" ? d.text : place + (d.text === "" ? "" : " (" + d.text + ")");
}

/** Does the text speak of this name? A Latin name has to stand alone: "app" is not in "happy". */
export function mentions(text: string, name: string): boolean {
  if (key(name).length < 2) return false;
  if (wide.test(name)) return key(text).includes(key(name));
  const words = name.toLowerCase().split(/[\p{P}\p{Z}\s]+/u).filter(Boolean).map((w) => w.replace(/[$+<=>^|~]/g, "\\$&"));
  return new RegExp("(?<![a-z0-9])" + words.join("[\\p{P}\\p{Z}\\s]*") + "(?![a-z0-9])", "iu").test(text);
}
/** How well a duty fits what a message is about; 0 when neither its project nor its module comes up. */
export function fit(d: Duty, text: string, also: Record<string, string[]>): number {
  const project = d.project !== undefined && [d.project, ...(also[d.project] ?? [])].some((n) => mentions(text, n));
  const part = d.module !== undefined && mentions(text, d.module);
  return !project && !part ? 0 : Number(project) * 2 + Number(part) * 2 + Number(d.area !== undefined && said(d.area).some((n) => mentions(text, n)));
}
/** Looking something up by area, in any language. An entry without parts may have it in its sentence. */
export function inArea(d: Duty, word: string): boolean {
  const area = known(word);
  return area !== undefined && (d.area === area || (d.area === undefined && said(area).some((w) => mentions(d.text, w))));
}
