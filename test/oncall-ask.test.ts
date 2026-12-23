// A session asks the user to decide: only the user's own answer counts, for that one request, and it goes back to that session.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { answerNote, ask, decide, openAsks, pollAsks, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { perform, type Act, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", S = "claude-aaaa0001", TEXT = "发布 v1.2 到生产。\n影响：重启约 10 秒。\n撤回：切回 v1.1。";
const before = process.env.OCS_HOME;
let desk: Desk, reactions: { reaction_type: { emoji_type: string }; operator: { operator_id: string } }[], mine: object[], sent: string[], woken: string[][], wake: string | null, lark: boolean;
const react = (emoji: string, by: string) => reactions.push({ reaction_type: { emoji_type: emoji }, operator: { operator_id: by } });
const stored = (id: string) => desk.get<Ask>("ask:" + id)!;
beforeEach(() => {
  process.env.OCS_HOME = tempDir("ask-ocs-");
  reactions = []; mine = []; sent = []; woken = []; lark = true; wake = '{"stored":true,"wake":"delivered","exit":0}';
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.self = async () => mine as never;
  api.get = async (...args: string[]) => {
    if (!lark) throw Error("offline");
    if (args[1] === "reactions") return { items: reactions };
    sent.push(args[args.indexOf("--text") + 1]!);
    return { message_id: "om_ask" + sent.length };
  };
  desk = new Desk(api, join(tempDir("ask-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  desk.exec = async (...c) => { if (c[0] === "ocs") { woken.push(c); return wake; } return ""; };
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("the user's thumb goes back to the session that asked, once; other people's do not count", async () => {
  const a = await ask(desk, S, TEXT);
  expect(sent[0]).toContain(TEXT);
  expect((await ask(desk, S, TEXT)).id).toBe(a.id); // still open: not sent again
  expect(sent).toHaveLength(1);
  react("THUMBSUP", "ou_other");
  await pollAsks(desk);
  expect(openAsks(desk)).toHaveLength(1);
  react("THUMBSUP", ME);
  await pollAsks(desk);
  await pollAsks(desk);
  expect(stored(a.id)).toMatchObject({ state: "yes", via: "lark", told: true });
  expect(woken).toHaveLength(1);
  expect(woken[0]).toContain(S);
  expect(woken[0]!.at(-1)).toContain("用户同意了");
  expect(woken[0]!.at(-1)).toContain("> 发布 v1.2 到生产。");
  expect((await ask(desk, S, TEXT)).id).not.toBe(a.id); // the old yes is used up
});

test("a written answer is passed on as words, not as a yes; no answer lapses", async () => {
  const a = await ask(desk, S, TEXT);
  mine = [{ message_id: "om_r", reply_to: "om_ask1", msg_type: "text", content: "等周五再发", sender: { id: ME } }];
  await pollAsks(desk);
  expect(stored(a.id)).toMatchObject({ state: "words", words: "等周五再发" });
  expect(woken[0]!.at(-1)).toContain("没说同意就别做");
  mine = [];
  const b = await ask(desk, S, "删掉测试表", 1_000);
  await pollAsks(desk, 1_000 + 4 * 86_400_000);
  expect(stored(b.id).state).toBe("expired");
  expect(answerNote(stored(b.id), false)).toContain("do not do it");
});

test("the tab shows the whole request; a yes needs a second click, and the first answer stands", async () => {
  lark = false; // Lark out of reach: the tab still has it
  const long = TEXT + "\n" + "很长".repeat(200) + "结尾";
  const a = await ask(desk, S, long);
  expect(stored(a.id).message).toBeUndefined();
  const view = (panel?: Panel) => screen(desk.status(), "zh", { icon: () => undefined, pane: () => undefined, names: new Map(), panel });
  const acts = (panel?: Panel) => view(panel).buttons.flatMap((b) => (b.target.kind === "act" ? [b.target.act] : []));
  expect(view().text).toContain("🙋 等你决定");
  expect(view().text).toContain("结尾");
  const yes = acts().find((x) => x.do === "ask" && x.then.do === "answer") as Extract<Act, { do: "ask" }>;
  await expect(perform(desk, yes.then, undefined)).rejects.toThrow("Expired");
  const panel = await perform(desk, yes, undefined);
  expect(view(panel).text.split("结尾").length).toBe(3);
  await perform(desk, yes.then, panel);
  expect(stored(a.id)).toMatchObject({ state: "yes", via: "tab" });
  expect(decide(desk, a.id, "no", "lark")).toBeFalse();
  expect(view().text).not.toContain("等你决定");
});

test("a session that could not be woken is told again later", async () => {
  const a = await ask(desk, S, TEXT), t = Date.now();
  decide(desk, a.id, "no", "tab");
  wake = null;
  await pollAsks(desk, t);
  await pollAsks(desk, t + 5_000);
  expect(woken).toHaveLength(1);
  wake = '{"stored":true,"wake":"delivered","exit":0}';
  await pollAsks(desk, t + 61_000);
  expect(woken).toHaveLength(2);
  expect(stored(a.id).told).toBeTrue();
});
