// The page of memory and `shikigami recall`, on invented notes, sessions and reports.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Asker } from "../src/confined.ts";
import { dailyPath, Ledger, type Matter } from "../src/daily.ts";
import { mark, rootOf } from "../src/daily-ends.ts";
import { Matters, type Hit } from "../src/matters.ts";
import { originLine } from "../src/memory-origin.ts";
import { answer, folk, memoryPage, noteReader, recall, sourcesOf } from "../src/platforms/oncall-memory.ts";
import { note } from "../src/dates.ts";
import { know } from "../src/platforms/lark/know.ts";
import { AppSession } from "../src/platforms/lark/oncall-app.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { link, setApart } from "../src/platforms/lark/people.ts";
import { History } from "../src/sessions/history.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const T = new Date(2026, 11, 28, 12).getTime(), CLAUDE = "aaaaaaaa-1111-4111-8111-111111111111", NONE = new AbortController().signal;
let desk: Desk, env: NodeJS.ProcessEnv, notes: string, history: History, page: ReturnType<typeof memoryPage>, asks: string[], reply: string;
const open = () => new Matters(":memory:", sourcesOf(() => desk, env, () => history, () => notes));
beforeEach(async () => {
  const home = tempDir("memory-");
  env = { SHIKIGAMI_HOME: join(home, "s"), HOME: home };
  notes = join(home, "notes");
  mkdirSync(join(notes, "work", "archive"), { recursive: true });
  writeFileSync(join(notes, "work", "pay.md"), "# 退款接口\n\n更新：2026-12-28\n\n- 退款超时改成 30 秒\n- 密码：sunflower\n");
  writeFileSync(join(notes, "work", "archive", "old.md"), "# 退款旧笔记\n");
  writeFileSync(join(home, "secret.md"), "# 退款外面的\n");
  symlinkSync(join(home, "secret.md"), join(notes, "work", "link.md"));
  const dir = join(home, "claude", "projects", "-x");
  mkdirSync(dir, { recursive: true });
  const line = (type: string, text: string, i: number) => JSON.stringify({ type, cwd: "/x", sessionId: CLAUDE, timestamp: new Date(T + i * 1000).toISOString(), entrypoint: "cli", ...(type === "user" ? { origin: { kind: "human" } } : {}), message: { role: type, content: text } });
  writeFileSync(join(dir, CLAUDE + ".jsonl"), Array.from({ length: 12 }, (_, i) => line(i % 2 ? "assistant" : "user", i === 3 ? "结论写进 work/pay.md 了" : "看一下退款接口的重试 " + i, i)).join("\n") + "\n");
  history = new History({ claude: join(home, "claude"), codex: join(home, "codex"), db: join(home, "sessions.sqlite") });
  history.glance(); history.read();
  desk = new Desk(undefined, join(home, "s", "oncall"));
  desk.api.identity = () => { throw Error("Lark was asked"); };
  desk.set("locale", "zh");
  setApart(desk, "wechat:wx_gu", "顾言", "call", "老顾", T);
  link(desk, { key: "wechat:wx_gu", app: "wechat", name: "顾言" }, { key: "slack:U0GU00001", app: "slack", name: "Gu Yan" }, "said", T);
  const m: Matter = { id: "a1", title: "退款超时", outcome: "超时改成 30 秒，失败重试两次", state: "done", who: "wechat:wx_gu", name: "顾言", group: false, others: [], app: "wechat", chat: "wx_gu", where: "顾言", from: T, to: T, sent: 1, session: "claude-aaaaaaaa", sessionName: "退款接口", life: false };
  const l = new Ledger(dailyPath(env));
  l.put({ day: "2026-12-28", made: T, headline: "", matters: [m], decided: [], open: [], tries: 1 });
  l.close();
  asks = []; reply = "";
  const ask: Asker = async (q) => { asks.push(q); return { ok: true, text: reply }; };
  page = memoryPage(() => desk, env, ask, open);
});
afterEach(() => { desk.db.close(); history.close(); });

test("without Lark: people by all their names and accounts, notes inside the folder only", async () => {
  await know(desk, ["add", "顾言", "支付渠道"]).catch(() => {});
  expect(folk(desk, "zh")).toMatchObject([{ key: "wechat:wx_gu", keys: ["wechat:wx_gu", "slack:U0GU00001"], name: "顾言" }]);
  expect(folk(desk, "zh")[0]!.names.sort()).toEqual(["Gu Yan", "老顾"]);
  expect(noteReader(() => notes)().map((n) => n.path)).toEqual(["work/pay.md"]);
  expect(noteReader(() => null)()).toEqual([]);
});
test("a matter shows whom, where, the session and the note that the session wrote about", () => {
  expect(page.view("slack:U0GU00001")).toMatchObject({ total: 1, matters: [{ id: "a1", title: "退款超时", people: [{ name: "顾言" }] }] });
  expect(page.view("ou_other")).toMatchObject({ total: 0, matters: [] });
  const one = page.one("a1") as { links: { kind: string; id: string; ref: string; why: string }[]; steps: object[] };
  expect(one.links.map((l) => l.kind + " " + l.id + " " + l.why).sort()).toEqual(["chat wechat:wx_gu asked", "note work/pay.md cited", "person wechat:wx_gu with", "session " + CLAUDE + " worked"]);
  expect(one.links.find((l) => l.kind === "session")!.ref).toBe("claude-aaaaaaaa");
  expect(page.one("nothing")).toBeUndefined();
  const hits = (page.find("退款接口重试") as { hits: Hit[] }).hits;
  expect(hits.map((h) => h.kind)).toContain("session");
  expect(JSON.stringify(page.find("退款 sunflower"))).not.toContain("sunflower");
  expect(asks).toEqual([]); // finding asks no AI
});
test("what the user said is over in the daily report is over here, too", () => {
  const l = new Ledger(dailyPath(env)), r = l.report("2026-12-28")!, day = 86_400_000;
  l.put({ ...r, matters: [{ ...r.matters[0]!, state: "open" }] });
  const m = open();
  m.sync();
  expect(m.get("a1")!.state).toBe("open");
  expect(mark(l, rootOf(r.matters[0]!), true, Date.now())).toBeTrue();
  m.sync(Date.now() + day);
  expect(m.get("a1")!.state).toBe("done");
  l.close(); m.close();
});
test("each says where it comes from: a chat, a session, a note, a date, and what the user wrote", () => {
  writeFileSync(join(notes, "work", "old.md"), "# 退款旧规则\n\n> 更新：2026-12-20\n> 来源：Claude Code · ~/x.md\n\n- 退款旧规则三天到账\n");
  note(env, { source: "wechat", chat: "wx_gu", where: "顾言", title: "退款评审", day: "2027-01-05", from: { who: "顾言", at: T, quote: "1月5号做退款评审吧" } }, T);
  type O = { kind: string; name: string; app?: string; made?: string; at: string; ref?: string; id?: string; who?: string };
  const of = (x: unknown) => (x as { origins: O[] }).origins, find = (q: string, kind: string) => (page.find(q) as { hits: (Hit & { origins: O[] })[] }).hits.find((h) => h.kind === kind)!;
  expect(of(page.one("a1")).map((o) => [o.kind, o.app, o.name, o.made, o.ref, o.id])).toEqual([["chat", "wechat", "顾言", "ai", "wechat:wx_gu", undefined], ["session", "claude", history.list()[0]!.title, "ai", "claude-aaaaaaaa", CLAUDE]]);
  page.rename("a1", "退款等多久");
  expect(of(page.one("a1"))[0]).toEqual({ kind: "user", name: "退款等多久", made: "user", at: "" });
  const got = page.around("person", "wechat:wx_gu") as { centre: { origins: O[] }; near: { origins: O[] }[] };
  expect([of(got.centre).map((o) => o.kind), got.near.every((n) => n.origins.length > 0)]).toEqual([["chat", "session"], true]);
  expect(find("退款旧规则", "note").origins.map((o) => [o.kind, o.name])).toEqual([["note", "work/old.md"], ["import", "Claude Code · ~/x.md"]]);
  expect(find("退款评审", "date").origins).toMatchObject([{ kind: "chat", name: "顾言", who: "顾言", made: "ai", ref: "wechat:wx_gu" }]);
  const out: string[] = [];
  recall(["退款评审"], "zh", open, (s) => { out.push(s); });
  expect(out.join("\n")).toContain("来自：微信 · 顾言 · 顾言 · 2026-12-28 12:00 · AI 整理");
});
test("a recording says so, and what is not known is said or left out", () => {
  expect(originLine({ kind: "recording", app: "wetype", name: "周会", at: T, exact: false, made: "ai" }, "zh")).toBe("来自：微信输入法 · 周会 · 2026-12-28 12:00 左右 · 不知道地点 · 录音转文字后整理");
  expect(originLine({ kind: "recording", name: "Weekly", place: "Room 2", made: "ai" }, "en")).toBe("From: Weekly · Room 2 · put together from a recording");
});
test("an answer says where it is from; one with a number of its own, without a source, or about a password is dropped", async () => {
  reply = JSON.stringify({ answer: "超时改成 30 秒", from: [1] });
  expect(await page.answer("退款超时最后怎么定的", "zh", NONE)).toMatchObject({ text: "超时改成 30 秒", from: [{ kind: "matter", ref: "a1" }] });
  expect(asks[0]).not.toContain("sunflower");
  for (const r of [{ answer: "超时改成 45 秒", from: [1] }, { answer: "改了", from: [] }, { answer: null, from: [] }]) { reply = JSON.stringify(r); expect(await page.answer("退款超时最后怎么定的", "zh", NONE)).toEqual({ text: "", from: [] }); }
  const n = asks.length;
  await page.answer("退款系统的密码", "zh", NONE); await page.answer("Where do penguins live?", "en", NONE);
  expect(asks.length).toBe(n);
  const m = open(); m.sync();
  expect(await answer(m, "退款", m.search("退款"), "zh", async () => ({ ok: false, why: "slow" }), NONE)).toBeUndefined();
});
test("the app asks before it forgets, and gets nothing for a paired phone or without the permission", async () => {
  let may = true;
  const make = () => new AppSession(desk, { now: () => T, mayAct: async () => may, run: async () => null, running: () => true, touched: () => {}, tabs: () => new Map(), hasRex: () => false, sessions: () => ({}) as never, doing: () => undefined, names: () => new Map(), memory: page } as never);
  const s = make(), call = (m: object) => s.handle(JSON.stringify({ id: 1, ...m })) as Promise<any>;
  await call({ do: "hello", protocol: 1, locale: "zh" });
  expect(await call({ do: "memory" })).toMatchObject({ error: "unknown" });
  await call({ do: "hello", protocol: 1, locale: "zh", people: true });
  expect((await call({ do: "memory" })).ok).toMatchObject({ total: 1 });
  expect((await call({ do: "memory", who: "wechat:wx_gu" })).ok).toMatchObject({ total: 1 });
  expect((await call({ do: "memory", query: "退款" })).ok.hits.length).toBeGreaterThan(0);
  expect((await call({ do: "memory", matter: "a1" })).ok).toMatchObject({ title: "退款超时" });
  expect(await call({ do: "act", act: { do: "mm-name", id: "a1", text: "退款" } })).toMatchObject({ ok: {} });
  expect(await call({ do: "act", act: { do: "mm-cut", id: "a1", tag: "chat", text: "wechat:wx_gu" } })).toMatchObject({ ok: {} });
  may = false;
  expect(await call({ do: "act", act: { do: "mm-forget", id: "a1" } })).toMatchObject({ error: "readonly" });
  may = true;
  const q = await call({ do: "act", act: { do: "mm-forget", id: "a1" } });
  expect(q.ask).toMatchObject({ name: "退款" });
  expect(page.title("a1")).toBe("退款");
  await call({ do: "confirm", question: q.ask.question });
  expect(await call({ do: "memory", matter: "a1" })).toMatchObject({ error: "gone" });
});
test("the map: around one thing, its words renamed and dropped, and nothing of it for a paired phone", async () => {
  const l = new Ledger(dailyPath(env)), r = l.report("2026-12-28")!;
  l.put({ ...r, matters: [{ ...r.matters[0]!, topic: "支付", words: ["网关"] }, { ...r.matters[0]!, id: "b2", title: "网关换域名", who: "", name: "", chat: "", session: "" }] });
  l.close();
  const s = new AppSession(desk, { now: () => T, mayAct: async () => true, run: async () => null, running: () => true, touched: () => {}, tabs: () => new Map(), hasRex: () => false, sessions: () => ({}) as never, doing: () => undefined, names: () => new Map(), memory: page } as never), call = (m: object) => s.handle(JSON.stringify({ id: 1, ...m })) as Promise<any>;
  await call({ do: "hello", protocol: 1, locale: "zh" });
  expect(await call({ do: "memory", around: { kind: "", ref: "" } })).toMatchObject({ error: "unknown" });
  expect(await call({ do: "act", act: { do: "mm-drop", id: "work:网关" } })).toMatchObject({ error: expect.anything() });
  await call({ do: "hello", protocol: 1, locale: "zh", people: true });
  const at = async (kind: string, ref: string) => (await call({ do: "memory", around: { kind, ref } })).ok, names = (x: any) => x.near.map((n: { name: string }) => n.name).sort();
  expect(names(await at("", ""))).toEqual(["网关换域名", "退款超时"]);
  const one = await at("matter", "a1");
  expect(names(one)).toEqual(["支付", "网关", "退款接口", "看一下退款接口的重试 0", "顾言", "顾言"].sort());
  expect(one.near.find((n: { kind: string }) => n.kind === "session")).toMatchObject({ id: CLAUDE, ref: "claude-aaaaaaaa", tie: { why: "worked" } });
  // From a hit, which has the ID of a session.
  expect((await at("session", CLAUDE)).near.length).toBeGreaterThan(0);
  // An app without the map gets none of it.
  expect(JSON.stringify([(await call({ do: "memory", query: "网关" })).ok.hits, (await call({ do: "memory", matter: "a1" })).ok.links])).not.toContain('"word"');
  expect((await call({ do: "memory", query: "网关", map: true })).ok.hits[0]).toMatchObject({ kind: "word", ref: "work:网关" });
  expect((await call({ do: "memory", matter: "a1" })).ok.words).toMatchObject([{ name: "支付", why: "topic" }, { name: "网关", why: "given" }]);
  expect(await call({ do: "act", act: { do: "mm-word", id: "work:网关", text: "支付网关" } })).toMatchObject({ ok: {} });
  // The page that shows it goes on under the new name.
  expect((await at("word", "work:网关")).centre.ref).toBe("work:支付网关");
  expect((await at("word", "work:支付网关")).centre).toMatchObject({ name: "支付网关", also: [{ ref: "work:网关", name: "网关" }] });
  expect(await call({ do: "act", act: { do: "mm-word", id: "work:支付网关", text: "13800001111" } })).toMatchObject({ error: "gone" });
  expect(await call({ do: "act", act: { do: "mm-drop", id: "work:支付网关" } })).toMatchObject({ ok: {} });
  expect(await call({ do: "memory", around: { kind: "word", ref: "work:支付网关" } })).toMatchObject({ error: "gone" });
  expect((await at("", "")).dropped).toEqual([{ ref: "work:支付网关", name: "支付网关" }]);
  expect(await call({ do: "act", act: { do: "mm-keep", id: "work:支付网关" } })).toMatchObject({ ok: {} });
  expect(await call({ do: "act", act: { do: "mm-keep", id: "work:网关" } })).toMatchObject({ ok: {} });
  expect((await at("word", "work:网关")).near.length).toBe(2);
});
test("shikigami recall: lists, finds, shows, and says what it changed, in four languages", () => {
  const out: string[] = [], path = join(tempDir("recall-"), "m.sqlite"), run = (lang: "zh" | "en" | "ja" | "es", ...a: string[]) => { out.length = 0; return recall(a, lang, () => new Matters(path, sourcesOf(() => desk, env, () => history, () => notes)), (s) => { out.push(s); }); };
  expect([run("zh"), out.join()]).toEqual([0, expect.stringContaining("退款超时: 超时改成 30 秒") as never]);
  expect([run("zh", "退款", "超时"), out.join("\n")]).toEqual([0, expect.stringContaining("笔记  退款接口") as never]);
  expect([run("en", "show", "a1"), out.join("\n")]).toEqual([0, expect.stringContaining("a session wrote about this note") as never]);
  expect([run("en", "--json", "退款超时"), (JSON.parse(out[0]!) as { hits: Hit[] }).hits[0]!.ref]).toEqual([0, "a1"]);
  expect([run("ja", "forget", "a1"), out.join()]).toEqual([0, expect.stringContaining("忘れました") as never]);
  expect([run("es", "xyzzy"), out.join()]).toEqual([0, "No se ha encontrado nada."]);
  expect([run("en", "forget", "a1"), out.join()]).toEqual([1, "No such matter."]);
  // What starts like a command and names no matter is a search.
  expect(run("en", "show", "退款接口")).toBe(0);
  expect(out.join("\n")).toContain("note");
});
test("a quiet matter says so and stays open, until the user says that it is not over", () => {
  const now = Date.now(), DAY = 86_400_000, l = new Ledger(dailyPath(env)), r = l.report("2026-12-28")!;
  l.put({ ...r, matters: r.matters.map((m) => ({ ...m, state: "open" as const, from: now - 9 * DAY, to: now - 9 * DAY })) });
  expect(page.view("")).toMatchObject({ matters: [{ id: "a1", state: "open", quiet: true }] });
  expect(page.one("a1")).toMatchObject({ state: "open", quiet: true });
  const out: string[] = [], say = () => { out.length = 0; recall([], "zh", open, (s) => { out.push(s); }); return out.join(); };
  expect(say()).toContain("有一阵没动静");
  // However many there are, those that are quiet have a place in the list, and take none from the others.
  l.put({ day: "2026-12-29", made: T, headline: "", matters: Array.from({ length: 70 }, (_, i) => ({ ...r.matters[0]!, id: "n" + i, title: "新事 " + i, state: i % 2 ? "open" as const : "done" as const, from: now, to: now - i })), decided: [], open: [], tries: 1 });
  const shown = (memoryPage(() => desk, env, undefined, open).view("") as { matters: { state: string; quiet: boolean }[] }).matters;
  expect([shown.length, shown.filter((t) => t.state === "done").length, shown.at(-1)!.quiet]).toEqual([61, 30, true]);
  mark(l, "a1", false, now);
  l.close();
  expect(say()).not.toContain("有一阵没动静");
});
test("a date from any chat app is linked, without what was said", () => {
  const now = Date.now(), l = new Ledger(dailyPath(env)), r = l.report("2026-12-28")!;
  l.put({ ...r, matters: r.matters.map((m) => ({ ...m, from: now, to: now })) });
  l.close();
  note(env, { source: "wechat", chat: "wx_gu", where: "顾言", title: "退款超时上线", day: "2099-01-05", from: { who: "顾言", at: now, quote: "五号上，暗号 quokka" } }, now);
  const one = page.one("a1") as { links: { kind: string }[] };
  expect(one.links.filter((x) => x.kind === "date")).toMatchObject([{ name: "退款超时上线", why: "agreed" }]);
  expect(page.find("上线")).toMatchObject({ hits: [{ kind: "date", line: "2099-01-05 · 顾言" }] });
  expect(JSON.stringify([one, page.find("上线")])).not.toContain("quokka");
});
