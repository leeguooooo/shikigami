// One place decides the language, everything people read exists in four, and none of the Chinese shows elsewhere.
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectLang, localeOf, LOCALES } from "../src/i18n.ts";
import { sendMessages } from "../src/i18n-send.ts";
import { larkMessages } from "../src/platforms/lark/i18n.ts";
import { partyMessages } from "../src/platforms/lark/party/i18n.ts";
import { guideLanguage } from "../src/platforms/lark/party/cli.ts";
import { checkTexts } from "../src/platforms/check.ts";
import { xTexts } from "../src/platforms/x/i18n.ts";
import { reportMessages } from "../src/report.ts";
import { copy, language } from "../src/platforms/lark/oncall-view.ts";
import { follow } from "../src/platforms/lark/oncall-policy.ts";
import { when } from "../src/platforms/lark/followup-time.ts";
import { words } from "../src/platforms/lark/followup.ts";

const CLI = join(import.meta.dir, "../src/cli.ts");
const run = async (args: string[], env: Record<string, string>) => {
  const home = mkdtempSync(join(tmpdir(), "shikigami-lang-"));
  try {
    const r = Bun.spawn([process.execPath, CLI, ...args], {
      // Nothing of this computer: no chat CLI, no agent and no state of the user is reached.
      env: { HOME: home, PATH: "/usr/bin:/bin", SHIKIGAMI_HOME: join(home, "s"), OCS_HOME: join(home, "o"), XDG_CACHE_HOME: join(home, "c"), SHIKIGAMI_NO_UPDATE_CHECK: "1",
        OCS_LARK_CLI: "/usr/bin/false", OCS_DWS_CLI: "/usr/bin/false", OCS_WECHAT_CLI: "/usr/bin/false", OCS_MAIL_CLI: "/usr/bin/false", OCS_X_CLI: "/usr/bin/false", OCS_CHROME_USE_CLI: "/usr/bin/false", ...env },
      stdin: "ignore", stdout: "pipe", stderr: "pipe", cwd: home,
    });
    const [out, err] = await Promise.all([new Response(r.stdout).text(), new Response(r.stderr).text(), r.exited]);
    return out + err;
  } finally { rmSync(home, { recursive: true, force: true }); }
};

test("the language: what was set, then the locale, then the system, then English", () => {
  const never = () => { throw Error("asked the system"); };
  const cases: [Record<string, string>, string][] = [
    [{ SHIKIGAMI_LANG: "ja", OCS_LANG: "zh", LC_ALL: "es_ES.UTF-8" }, "ja"], [{ SHIKIGAMI_LANG: "zh-CN" }, "zh"], [{ OCS_LANG: "zh", LANG: "en_US.UTF-8" }, "zh"], [{ SHIKIGAMI_LANG: "", OCS_LANG: "es" }, "es"],
    [{ SHIKIGAMI_LANG: "fr", LANG: "zh_CN.UTF-8" }, "en"], [{ LC_ALL: "ja_JP.UTF-8", LANG: "zh_CN.UTF-8" }, "ja"], [{ LC_ALL: "en_US.UTF-8", LANG: "zh_CN.UTF-8" }, "en"], [{ LC_MESSAGES: "es_MX" }, "es"],
    [{ LC_ALL: "C", LANG: "ja_JP.UTF-8" }, "ja"], [{ LANG: "zh_TW.UTF-8" }, "zh"], [{ LANG: "de_DE.UTF-8" }, "en"], [{ LANG: "est_EE" }, "en"],
  ];
  for (const [env, l] of cases) expect([env, detectLang(env, never)]).toEqual([env, l] as never);
  // A Mac's terminal says en_US whatever the system speaks.
  for (const env of [{}, { LANG: "en_US.UTF-8" }, { LANG: "C.UTF-8" }]) {
    expect(detectLang(env, () => "ja-JP")).toBe("ja");
    expect(detectLang(env, () => "zh-Hans-JP")).toBe("zh");
    expect(detectLang(env, () => "ko-KR")).toBe("en");
    expect(detectLang(env, () => "")).toBe("en");
  }
  expect(localeOf("es")).toBe("es");
  for (const saved of [null, undefined, "fr"]) expect(localeOf(saved)).toBe("en"); // SHIKIGAMI_LANG=en in the tests
});

const HAN = /\p{Script=Han}/u, KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const args = ["a", "b", "c", "d"];
/** Every text of a table, with functions called on made-up values. */
function texts(table: object): [string, string][] {
  return Object.entries(table).flatMap(([k, v]): [string, string][] => {
    if (typeof v === "string") return [[k, v]];
    if (typeof v === "object" && v !== null) return texts(v);
    if (typeof v !== "function") return [];
    for (const a of [args, [["a"], "b"], [true, "b", "c"], ["a", { mentioned: ["b"], missed: ["c"], plain: false, unthreaded: "d" }], ["a", null], [1, 2, false], [[0], 9e6], [{ many: true, open: ["a"], close: ["b"] }]]) try { const out = (v as (...x: unknown[]) => unknown)(...a); if (typeof out === "string") return [[k, out]]; } catch { /* other values */ }
    throw Error("could not call " + k);
  });
}
test("no Chinese in English or Spanish text, and Japanese that is Japanese", () => {
  const tables = (l: (typeof LOCALES)[number]) => [larkMessages(l), partyMessages(l), reportMessages(l), sendMessages(l), xTexts[l], checkTexts[l], copy[l], words[l]];
  for (const l of ["en", "es"] as const) for (const t of tables(l)) for (const [k, text] of texts(t)) expect([l, k, HAN.test(text) || KANA.test(text) ? text : ""]).toEqual([l, k, ""]);
  const zh = tables("zh").map((t) => new Map(texts(t)));
  tables("ja").forEach((t, i) => { for (const [k, text] of texts(t)) if (HAN.test(text) && text.length > 12) expect([k, KANA.test(text), text === zh[i]!.get(k)]).toEqual([k, true, false]); });
});

/** A few at a time: every one is a process of its own. */
async function each<T>(list: T[], check: (x: T) => Promise<void>): Promise<void> {
  const left = [...list];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let x = left.shift(); x !== undefined; x = left.shift()) await check(x); }));
}
const PLATFORMS = ["lark", "dingtalk", "wechat", "slack", "telegram", "mail", "x", "xdm", "xiaohongshu", "douyin"];
const commands: string[][] = [
  ["help"], ["skill", "--help"], ["skill"], ["skill", "status"], ["report"], ["report", "list"], ["report", "show", "x"], ["report", "auto"], ["sessions"], ["open"], ["open", "nope"], ["status"], ["nonsense"],
  ...PLATFORMS.flatMap((p) => [[p, "--help"], [p], [p, "nonsense"], [p, "list"], [p, "status"], [p, "--what"], [p, "watch", "nope"], [p, "unwatch", "nope"], [p, "send", "--", "--text", "x"], [p, "watch", "x", "--for", "soon"]]),
  ["lark", "party", "--help"], ["lark", "party"], ["lark", "party", "list"], ["lark", "party", "join", "oc_x"], ["lark", "party", "leave", "oc_x"], ["lark", "party", "limit", "oc_x", "0"],
  ["lark", "oncall", "help"], ["lark", "oncall", "status"], ["lark", "oncall", "nonsense"], ["lark", "oncall", "cover"], ["lark", "oncall", "ask", "x"], ["lark", "oncall", "followup", "list"], ["lark", "oncall", "know"], ["lark", "oncall", "cover", "Karl"],
  ["xiaohongshu", "check"], ["douyin", "check", "--browser", "Test"], ["wechat", "oncall", "status"], ["lark", "style"], ["lark", "hook", "install"], ["lark", "cover"],
];
test("in English no command shows a Chinese character", async () => {
  await each(commands, async (c) => {
    const out = await run(c, { SHIKIGAMI_LANG: "en" });
    expect([c.join(" "), HAN.test(out) ? out : ""]).toEqual([c.join(" "), ""]);
  });
}, 300_000); // 3 s on a quiet computer, minutes on a busy one
test("a language that is not written falls back to English, and help comes in all four", async () => {
  expect(await run(["lark", "--help"], { LC_ALL: "fr_FR.UTF-8" })).toStartWith("usage: ");
  const pages = [...PLATFORMS.map((x) => [x, "--help"]), ["lark", "party", "--help"], ["skill", "--help"]];
  await each(([["zh", "用法"], ["ja", "使い方"], ["es", "uso"]] as const).flatMap(([l, start]) => pages.map((p) => ({ l, start, p }))), async ({ l, start, p }) => {
    expect([l, p, (await run(p, { SHIKIGAMI_LANG: l })).startsWith(start)]).toEqual([l, p, true]);
  });
}, 300_000);

test("the commands that help and follow-ups teach are understood, in every language", () => {
  const now = new Date(2026, 11, 23, 14, 0).getTime();
  for (const l of LOCALES) {
    const taught = [...copy[l].help.split("\n").slice(1), words[l].form.replace(/^.*?(?=Shikigami|式神)/s, ""), ...words[l].noted("n", "t", "w", "3").split("\n").slice(-2).map((x) => x.replace(/^.*?(?=Shikigami|式神)/, ""))]
      .filter((x) => /问|跟进|ask|follow|聞|フォロー|pregunta|seguimiento/.test(x) && !/接管/.test(x));
    expect(taught.length).toBeGreaterThanOrEqual(4);
    for (const line of taught) {
      const f = follow(line);
      expect([l, line, f !== null]).toEqual([l, line, true]);
      expect([line, language(line)]).toEqual([line, l]);
      if (f !== null && (f.op === "add" || f.op === "move")) expect(when(f.when, now).at).toBeGreaterThan(now);
    }
  }
});

test("the group's title picks the language of its announcement", () => {
  expect(["登录联调", "開発の相談", "Login"].map((t) => guideLanguage(t, "en"))).toEqual(["zh", "ja", "en"]);
  expect([guideLanguage("登録", "ja"), guideLanguage("Login", "es"), guideLanguage("Login", "zh")]).toEqual(["ja", "es", "en"]);
});
