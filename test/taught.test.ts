// Somebody asks what the user has answered before: they see their old answer, and only a yes sends it. Made-up people throughout.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { CHAT_APPS, LOCALES, type ChatApp } from "../src/i18n.ts";
import { decide, openAsks } from "../src/platforms/lark/oncall-ask.ts";
import { answers, wonder, type Told } from "../src/platforms/lark/oncall-unsure.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { move } from "../src/platforms/lark/people.ts";
import { FRESH_MS, taughtLine } from "../src/platforms/lark/taught.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const NOON = new Date(2026, 11, 24, 12).getTime(), DAY = 86_400_000, Q = "测试环境的后台怎么登录？", A = "用工号登录，入口在内网导航第一个", before = process.env.OCS_HOME;
let main: Desk, desks: Map<ChatApp, Desk>;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("taught-ocs-");
  setSystemTime(NOON);
  const dir = join(tempDir("taught-"), "oncall");
  desks = new Map(CHAT_APPS.map((app) => {
    const at = app === "lark" ? dir : join(dir, app);
    mkdirSync(at, { recursive: true });
    const d = new Desk(new OncallApi(), at);
    (d as { app: string }).app = app;
    d.exec = async () => "";
    d.present = async () => false;
    return [app, d];
  }));
  main = desks.get("lark")!;
  main.others.push(...[...desks.values()].filter((d) => d !== main));
  main.set("locale", "zh");
  main.prepare();
});
afterEach(() => { for (const d of desks.values()) d.db.close(); setSystemTime(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

/** Somebody asks, and on-call leaves it to the user. What they are shown. */
async function asks(app: ChatApp, who: string, question: string, scope = "person") {
  const d = desks.get(app)!, chat = "chat-" + who;
  d.set("room:" + chat, { own: [], status: "silent", since: 0, at: Date.now(), turns: 0, target: { chat, name: who, scope, peer: who, since: 0 } });
  await wonder(main, d, chat, { name: who, why: "open", wants: { asked: question } });
  return openAsks(main).find((a) => a.reply?.chat === chat)!;
}
/** The user answers, and it goes out or not. What the reply is written from. */
async function says(app: ChatApp, who: string, words: string | null, end: Told["end"] = "sent") {
  const d = desks.get(app)!, key = "told:chat-" + who, a = openAsks(main).find((x) => x.reply?.chat === "chat-" + who)!;
  decide(main, a.id, words === null ? "yes" : "words", "tab", words ?? undefined);
  await answers(main);
  const told = d.get<Told>(key)!;
  d.set(key, { ...told, text: "…", end });
  await answers(main);
  return told.words;
}
const kept = () => main.db.query("select k from local where k glob 'taught:*'").all().length;
const later = (ms: number) => setSystemTime(Date.now() + ms);

test("answered once: the next one who asks the same gets it after a yes, and nothing before", async () => {
  expect((await asks("lark", "ou_lin", Q)).text).not.toContain("答过");
  await says("lark", "ou_lin", A);
  later(6 * DAY);
  const a = await asks("lark", "ou_zhou", "请问测试环境后台要怎么登录呀");
  expect(a.text).toContain("12月24日你回「ou_lin」时答过：「" + A + "」");
  expect(a.state).toBe("open");
  expect(desks.get("lark")!.get("told:chat-ou_zhou")).toBeFalsy(); // nothing begins by itself
  expect(await says("lark", "ou_zhou", null)).toBe(A);
  expect(kept()).toBe(1);
});

test("another answer is used as it is said, and shown the next time", async () => {
  await asks("lark", "ou_lin", Q); await says("lark", "ou_lin", A);
  later(DAY);
  await asks("lark", "ou_zhou", Q);
  expect(await says("lark", "ou_zhou", "现在改成扫码登录了，不用工号")).toBe("现在改成扫码登录了，不用工号");
  later(DAY);
  expect((await asks("lark", "ou_wu", Q)).text).toContain("扫码登录");
});

test("a yes without an old answer stays a plain yes, and a no sends and keeps nothing", async () => {
  await asks("lark", "ou_lin", Q);
  expect(await says("lark", "ou_lin", null)).toBeNull();
  const a = await asks("lark", "ou_zhou", Q);
  decide(main, a.id, "no", "tab");
  await answers(main);
  expect(desks.get("lark")!.get("told:chat-ou_zhou")).toBeFalsy();
  expect(kept()).toBe(0);
});

test("something else is not taken for the same", async () => {
  await asks("lark", "ou_lin", Q); await says("lark", "ou_lin", A);
  for (const q of ["测试报告写完了吗？", "登录页的按钮颜色定了没有？", "在吗？"]) {
    expect((await asks("lark", "ou_" + q.length, q)).text).not.toContain("答过");
  }
});

test("too old is not shown, and is gone; one that the user stood by again counts from then", async () => {
  await asks("lark", "ou_lin", Q); await says("lark", "ou_lin", A);
  later(FRESH_MS - DAY);
  await asks("lark", "ou_zhou", Q); await says("lark", "ou_zhou", null);
  later(FRESH_MS - DAY);
  expect((await asks("lark", "ou_wu", Q)).text).toContain(A);
  later(2 * DAY);
  expect((await asks("lark", "ou_xu", Q)).text).not.toContain("答过");
  expect(kept()).toBe(0);
});

test("secrets, money, private matters, what held for that day, and what did not go out are not kept", async () => {
  const no: [string, string][] = [[Q, "密码是 example-only，用工号登录"], [Q, "账号找小王要，入口在内网"], ["年终奖金什么时候发放？", "下个月随工资一起发放"], ["体检报告在哪里领取？", "去医院前台领取就行"], ["测试环境什么时候能恢复？", "明天下午三点恢复"], [Q, "联系 admin@example.com 开通权限"], [Q, "可以"]];
  for (const [i, [q, a]] of no.entries()) { await asks("lark", "ou_n" + i, q); await says("lark", "ou_n" + i, a); }
  await asks("lark", "ou_lin", Q); await says("lark", "ou_lin", A, "failed");
  await asks("lark", "ou_group", Q, "group"); await says("lark", "ou_group", A);
  expect(kept()).toBe(0);
});

test("every chat app has it, and work and private life stay apart, also after the user moved somebody", async () => {
  await asks("wechat", "wx_lin", Q); await says("wechat", "wx_lin", A);
  for (const app of ["telegram", "whatsapp"] as const) expect((await asks(app, "p_" + app, Q)).text).toContain(A);
  for (const app of ["lark", "dingtalk", "slack"] as const) expect((await asks(app, "w_" + app, Q)).text).not.toContain("答过");
  move(main, "wechat:wx_lin", "work");
  for (const app of ["lark", "dingtalk", "slack"] as const) expect((await asks(app, "v_" + app, Q)).text).toContain(A);
  expect((await asks("telegram", "q_telegram", Q)).text).not.toContain("答过");
});

test("an answer with the name of whom it was for is shown only for them", async () => {
  await asks("lark", "Lin", "Where is the staging login page?"); await says("lark", "Lin", "Lin, the portal has a link on its first page");
  later(DAY);
  expect((await asks("lark", "Zhou", "Where is the staging login page?")).text).not.toContain("portal");
  expect((await asks("lark", "Lin", "Where was the staging login page again?")).text).toContain("portal");
});

test("the line is there in every language", () => {
  const t = { id: "1", asked: Q, words: A, who: "ou_lin", name: "Lin", at: NOON };
  for (const l of LOCALES) expect(taughtLine(t, l)).toContain(A);
});
