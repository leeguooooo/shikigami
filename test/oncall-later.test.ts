// "Ask me tomorrow" as the answer to a request: it waits, comes up again once, and is no yes and no no meanwhile.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { ask, openAsks, pollAsks, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { postponed, soon } from "../src/platforms/lark/oncall-later.ts";
import { perform } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime(), NOW = at(24, 12); // a Thursday
test("what counts as later, and when that is", () => {
  const cases: [string, number][] = [
    ["明早再说", at(25, 9)], ["明早", at(25, 9)], ["明天再说吧", at(25, 9)], ["先不急，明天上午再看", at(25, 9)], ["晚点再说", at(24, 13)], ["待会儿再问我", at(24, 13)], ["过一会再说。", at(24, 13)],
    ["下午再说", at(24, 14)], ["今晚再说", at(24, 19)], ["明天下午再说", at(25, 14)], ["两小时后再说", at(24, 14)], ["明天15:30再问我", at(25, 15, 30)], ["等周一再说", at(28, 9)],
    ["later", at(24, 13)], ["Ask me tomorrow", at(25, 9)], ["ask me again in 2 hours", at(24, 14)], ["remind me tomorrow afternoon", at(25, 14)],
    ["明日また聞いて", at(25, 9)], ["後で", at(24, 13)], ["pregúntame mañana", at(25, 9)], ["luego", at(24, 13)],
  ];
  for (const [text, when] of cases) expect([text, postponed(text, NOW)]).toEqual([text, when]);
  // An answer, or something that only the session can judge.
  for (const text of ["等周五再发", "以后再说", "再说", "等测试过了再说", "你再看看", "同意", "不要", "明天发", "1 3", "yes", "do it tomorrow", "9点", "周一再发，今天别动", "下一年再说"]) expect([text, postponed(text, NOW)]).toEqual([text, undefined]);
});
test("nobody is asked in the night, and tomorrow morning after midnight is the same day", () => {
  expect(soon(at(24, 22, 30))).toBe(at(25, 9));
  expect(soon(at(24, 23, 30))).toBe(at(25, 9));
  expect(soon(at(24, 6))).toBe(at(24, 9));
  expect(soon(at(24, 7, 30))).toBe(at(24, 8, 30));
  expect(postponed("明早再说", at(25, 1))).toBe(at(25, 9));
});

const links = { pane: () => undefined, icon: () => undefined, names: new Map() } as unknown as Parameters<typeof screen>[2];
const ME = "ou_me", S = "claude-aaaa0001", before = process.env.OCS_HOME;
let desk: Desk, reactions: object[], mine: object[], sent: string[], woken: string[], lark: boolean, clock: number;
const stored = (id: string) => desk.get<Ask>("ask:" + id)!;
const say = (id: string, to: string, content: string) => mine.unshift({ message_id: id, reply_to: to, msg_type: "text", content, sender: { id: ME } });
const look = (t: number) => { clock = t; setSystemTime(t); return pollAsks(desk, t); };
beforeEach(() => {
  clock = NOW; setSystemTime(NOW);
  process.env.OCS_HOME = tempDir("later-ocs-");
  reactions = []; mine = []; sent = []; woken = []; lark = true;
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.self = async () => mine as never;
  api.get = async (...args: string[]) => {
    if (!lark) throw Error("offline");
    if (args[1] === "reactions") return { items: reactions };
    sent.push(args[args.indexOf("--text") + 1]!);
    return { message_id: "om_" + sent.length };
  };
  desk = new Desk(api, join(tempDir("later-"), "oncall"));
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "zh");
  desk.exec = async (...c) => { if (c[0] === "ocs") woken.push(c.at(-1)!); return '{"stored":true,"wake":"delivered","exit":0}'; };
});
afterEach(() => { setSystemTime(); desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("it waits without waking the session, is put to the user again on time, and is answered as usual", async () => {
  const a = await ask(desk, S, "发布 v1.2");
  say("om_r", "om_1", "明早再说");
  await look(at(24, 13));
  await look(at(24, 13, 1));
  expect(stored(a.id)).toMatchObject({ state: "open", later: at(25, 9) });
  expect(sent).toHaveLength(2); // the request, and one line that says when
  expect(sent[1]).toContain("12/25 09:00 再问你");
  expect(woken).toEqual([]);
  await look(at(25, 8, 59));
  expect(sent).toHaveLength(2);
  await look(at(25, 9));
  await look(at(25, 9, 10));
  expect(sent).toHaveLength(3);
  expect(sent[2]).toContain("发布 v1.2");
  expect(stored(a.id).later).toBeUndefined();
  say("om_r2", "om_3", "可以，发吧");
  await look(at(25, 9, 11));
  expect(stored(a.id)).toMatchObject({ state: "words", words: "可以，发吧" });
  expect(woken).toHaveLength(1);
});

test("one reply puts off a whole list, which comes back as one message; the three days start again", async () => {
  await ask(desk, S, "第一件");
  const b = await ask(desk, "claude-b", "第二件", NOW + 1000), c = await ask(desk, "claude-c", "第三件", NOW + 2000);
  await look(at(24, 14)); // still unanswered, so listed later
  await look(at(24, 14, 30));
  expect(sent.at(-1)).toContain("有 3 件事等你决定");
  say("om_r", "om_" + sent.length, "周一再说");
  await look(at(24, 15));
  expect(sent.at(-1)).toContain("这 3 件");
  expect(openAsks(desk).map((x) => x.later)).toEqual([at(28, 9), at(28, 9), at(28, 9)]);
  const n = sent.length;
  await look(at(28, 8));
  expect(openAsks(desk)).toHaveLength(3);
  await look(at(28, 9));
  expect(sent).toHaveLength(n + 1);
  expect(sent.at(-1)).toContain("有 3 件事等你决定");
  say("om_s", "om_" + sent.length, "3");
  await look(at(28, 10));
  expect([stored(b.id).state, stored(c.id).state]).toEqual(["no", "yes"]);
});

test("a thumb counts while it waits, and Lark out of reach only delays it", async () => {
  const a = await ask(desk, S, "发布 v1.2");
  await perform(desk, { do: "later", id: a.id, to: "hour" }, undefined, NOW);
  expect(stored(a.id).later).toBe(at(24, 13));
  lark = false;
  await look(at(24, 13));
  expect(stored(a.id).later).toBe(at(24, 13));
  lark = true;
  await look(at(24, 13, 6));
  expect(sent).toHaveLength(2);
  await perform(desk, { do: "later", id: a.id, to: "morning" }, undefined, clock);
  reactions = [{ reaction_type: { emoji_type: "THUMBSUP" }, operator: { operator_id: ME } }];
  await look(at(24, 13, 10));
  expect(stored(a.id).state).toBe("yes");
  await expect(perform(desk, { do: "later", id: a.id, to: "hour" }, undefined, clock)).rejects.toThrow("Already answered");
});

test("new requests do not wait for one that was put off, and the tab shows when it comes back", async () => {
  const a = await ask(desk, S, "发布 v1.2");
  await perform(desk, { do: "later", id: a.id, to: "morning" }, undefined, NOW);
  await ask(desk, "claude-b", "另一件");
  await look(at(24, 12, 31)); // half an hour, not two
  expect(sent.at(-1)).toContain("另一件");
  expect(sent.at(-1)).not.toContain("发布 v1.2");
  const text = JSON.stringify(screen(desk.status(), "zh", links));
  expect(text).toContain("12/25 09:00 再问你");
  expect(text.indexOf("另一件")).toBeLessThan(text.indexOf("发布 v1.2"));
});
