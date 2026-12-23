// Trial: drafts are written and compared with the user's own answers, and nothing is ever sent.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { bar } from "../src/platforms/lark/oncall-bar.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { perform, type Panel } from "../src/platforms/lark/oncall-controls.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { WechatApi, WechatDesk } from "../src/platforms/oncall-wechat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "wxid_me0001", LIN = "wxid_lin001", before = process.env.OCS_HOME;
let history: object[], calls: string[][], main: Desk, desk: WechatDesk, prompts: string[], answer: object | null, stopped: string[];
const row = (id: number, text: string, own = false) => ({ server_id: id, server_id_str: String(id), create_time: Math.ceil(Date.now() / 1000), display_text: text, message_kind: "text", sender_wxid: own ? ME : LIN, sender_is_self: own });
const write = (...rows: object[]) => { history = [...rows.reverse(), ...history]; };
const round = async (n = 1) => { for (let i = 0; i < n; i++) await desk.scan(desk.plan(), desk.plan().targets[LIN]!); };
const rows = () => desk.trials.list().map(({ asked, draft, own, refused, why }) => ({ asked, draft, own, refused, why }));

beforeEach(async () => {
  process.env.OCS_HOME = tempDir("trial-ocs-");
  history = []; calls = []; prompts = []; stopped = []; answer = { reply: "Yes, it is back", why: "" };
  const run = async (args: readonly string[]) => {
    calls.push([...args]);
    const list = args[0] === "history" ? history : args[0] === "contacts" ? [{ username: LIN, remark: "Lin", nick_name: "Lin", display_name: "Lin" }] : args[0] === "sessions" ? [{ username: LIN, display_name: "Lin" }] : undefined;
    return { code: 0, stdout: list ? JSON.stringify({ meta: {}, rows: list }) : '{"ok":true,"sent":true}', stderr: "" };
  };
  const api = new OncallApi("ou_me");
  api.identity = () => "ou_me";
  main = new Desk(api, tempDir("trial-main-"));
  main.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk = new WechatDesk(new WechatApi("wechat-use", run, (chat) => ({ expected_account: ME, resolved_wxid: chat }), 1), tempDir("trial-"));
  main.others.push(desk);
  let id = "";
  desk.agent = (...args: string[]) => {
    if (args[0] === "result") return answer === null ? { id, state: "running" } : { id, state: "ended", code: 0, residual: false, reply: JSON.stringify(answer) };
    if (args[0] === "spawn" || args[0] === "resume") { prompts.push(args[0] + " " + args.at(-1)!); id = args[args.indexOf("--run-id") + 1]!; return { id }; }
    if (args[0] === "cancel") stopped.push(args[1]!);
    return {};
  };
  await desk.command("cover Lin");
  desk.setTrial(true);
});
afterEach(() => {
  expect(calls.filter((c) => c[0] === "send")).toEqual([]); // whatever happened
  main.db.close(); desk.db.close();
  if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before;
});

test("a draft is kept, the user's answer goes beside it, and the chat stays covered", async () => {
  write(row(1, "Is login back?"));
  await round(4);
  expect(prompts).toHaveLength(1);
  expect(rows()).toEqual([{ asked: "Is login back?", draft: "Yes, it is back", own: null, refused: false, why: null }]);
  write(row(2, "yep, since noon", true));
  await round(2);
  expect(rows()[0]!.own).toBe("yep, since noon");
  expect(desk.status().coverage).toMatchObject({ people: [{ chat: LIN }], manual: [], review: [] });
  write(row(3, "And the export?"));
  await round(3);
  expect(prompts).toHaveLength(2);
  expect(prompts[1]!.startsWith("spawn ")).toBeTrue(); // its unsent draft was never said
  expect(prompts[1]!.endsWith('["And the export?"]')).toBeTrue();
  expect(desk.status().trial).toEqual({ drafts: 2, both: 1, mine: 0, theirs: 1 });
  expect(desk.db.query("select * from local where k like 'alert:%'").all()).toEqual([]);
});

test("an answer that comes before the draft still counts, also when both are the same", async () => {
  answer = null;
  write(row(1, "Is login back?"));
  await round();
  write(row(2, "Yes, it is back", true), row(3, "Great, and the export?"));
  await round();
  expect(stopped).toEqual([]);
  answer = { reply: "Yes, it is back", why: "" };
  await round();
  expect(rows()).toEqual([{ asked: "Is login back?", draft: "Yes, it is back", own: "Yes, it is back", refused: false, why: null }]);
  await round();
  expect(prompts[1]!.endsWith('["Great, and the export?"]')).toBeTrue();
});

test("more messages before the user answers make one draft for all of them", async () => {
  write(row(1, "Is login back?"));
  await round(2);
  write(row(2, "I still get a 500"));
  await round(2);
  expect(rows().map((r) => r.asked)).toEqual(["Is login back?\nI still get a 500"]);
  answer = null;
  write(row(3, "Hello?"));
  await round();
  write(row(4, "Anyone?"));
  answer = { reply: "Looking into it", why: "" };
  await round();
  expect(stopped).toHaveLength(1); // the draft for "Hello?" alone is not shown
  await round();
  expect(rows()[0]).toMatchObject({ asked: expect.stringContaining("Hello?\nAnyone?"), draft: "Looking into it" });
  expect(rows().some((r) => r.asked.endsWith("Hello?"))).toBeFalse();
});

test("saying nothing and failing the checks are shown as such; nothing stops the chat", async () => {
  answer = { reply: null, why: "just chatting" };
  write(row(1, "My cat ate the router"));
  await round(2);
  write(row(2, "haha", true));
  await round();
  answer = { reply: "I'll fix it by tomorrow", why: "" };
  write(row(3, "Can you fix it?"));
  await round(2);
  expect(rows()).toMatchObject([{ refused: true, own: null }, { draft: null, why: "just chatting", own: "haha" }]);
  expect(desk.status().trial).toMatchObject({ mine: 1 });
  history = []; // more than one page went by
  write(row(90, "still there?"));
  await round(4);
  expect(desk.status().coverage.review).toEqual([]);
});

test("the tab shows both answers; only a confirmed question ends the trial, and then replies go out from now on", async () => {
  write(row(1, "Is login back?"));
  await round(2);
  const links = (d: Desk, panel?: Panel) => ({ icon: () => undefined, pane: () => undefined, names: new Map<string, string>(), panel, trials: d.trials.list(5) });
  const show = (panel?: Panel) => screen(main.status(), "zh", links(main), [{ s: desk.status(), links: links(desk, panel) }]);
  const text = show().text;
  for (const part of ["试写中：只写草稿，不会发出去", "[正式代答]", "对方: Is login back?", "式神: Yes, it is back", "你: (还没回)"]) expect(text).toContain(part);
  expect(text.split("━━ 微信 ━━")[0]).toContain("[试写]"); // Lark is not in the trial
  await expect(perform(desk, { do: "live" }, undefined)).rejects.toThrow("Expired");
  const live = { do: "live" } as const, asked = await perform(desk, { do: "ask", name: "", then: live }, undefined);
  expect(show(asked).text).toContain("从现在起真的回复？");
  expect(bar(main, false)?.trial).toBeTrue();
  await perform(desk, live, asked);
  expect(desk.trial()).toBeFalse();
  expect(desk.status().trial).toBeNull();
  expect(desk.plan().targets[LIN]!.since).toBeGreaterThan(Date.now() - 5_000);
  expect(bar(main, false)?.trial).toBeUndefined();
  await perform(desk, { do: "trial" }, undefined);
  expect(desk.trial()).toBeTrue();
});

test("covering someone new in a trial opens no session", async () => {
  await desk.command("take back Lin");
  await desk.command("cover Lin");
  expect(desk.get("open:" + LIN)).toBeUndefined();
});
