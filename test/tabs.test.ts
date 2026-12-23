import { version } from "../package.json";
import { expect, test } from "bun:test";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { screen } from "../src/platforms/lark/oncall-screen.ts";
import { markTabs, rexBlockOf, type TabDeps, type Tabs } from "../src/platforms/lark/tabs.ts";
import { clicks, hit, jump, type Exec } from "../src/platforms/lark/oncall-jump.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const B = (n: number) => "block:00000000-0000-0000-0000-00000000000" + n;
function rex(labels: Record<string, string>, live: Record<string, number> | null) {
  const at = { labels, live, renames: 0 };
  const deps: TabDeps = {
    roster: async () => (at.live === null ? null : new Map(Object.entries(at.live))),
    blockOf: (pid) => (pid < 10 ? B(pid) : null),
    title: async () => "Looked-up group",
    rex: (...args) => {
      if (args[1] === "list") return JSON.stringify({ windows: Object.entries(at.labels).map(([id, label]) => ({ window_id: id, label, layers: [{ blocks: [{ block_id: id }] }] })) });
      at.labels[args[2]!] = args.at(-1)!; at.renames++; return "";
    },
  };
  return { at, deps };
}
const group = (owner: string, title?: string) => [{ chat: "oc_1", owner, title }];

test("green while it follows, the user's own tab name is kept, no rename without a change", async () => {
  const { at, deps } = rex({ [B(1)]: "我的客服", [B(2)]: "Window 4e3f6fab" }, { "claude-a": 1, "claude-b": 2 });
  const both = [...group("claude-a"), { chat: "oc_2", owner: "claude-b", title: "登录联调" }];
  let tabs = await markTabs({}, both, [], deps);
  expect(at.labels).toEqual({ [B(1)]: "🟢 我的客服", [B(2)]: "🟢 登录联调" });
  at.labels[B(1)] = "🟢 改过的名字";
  tabs = await markTabs(tabs, both, [], deps);
  expect(at.labels[B(1)]).toBe("🟢 改过的名字");
  expect(at.renames).toBe(2);
});

test("a hand-over turns the old tab grey once and the new one green", async () => {
  const { at, deps } = rex({ [B(1)]: "旧", [B(2)]: "新" }, { "claude-a": 1, "claude-b": 2 });
  let tabs = await markTabs({}, group("claude-a"), [], deps);
  tabs = await markTabs(tabs, group("claude-b"), [], deps);
  expect(at.labels).toEqual({ [B(1)]: "⚪ 旧", [B(2)]: "🟢 新" });
  at.labels[B(1)] = "别的用途";
  tabs = await markTabs(tabs, group("claude-b"), [], deps);
  expect(at.labels[B(1)]).toBe("别的用途");
  await markTabs(tabs, group("claude-a"), [], deps); // and back
  expect(at.labels).toEqual({ [B(1)]: "🟢 别的用途", [B(2)]: "⚪ 新" });
});

test("red after three misses in a row, for a gone session or an unreadable group; green again after", async () => {
  const { at, deps } = rex({ [B(1)]: "群" }, { "claude-a": 1 });
  let tabs: Tabs = await markTabs({}, group("claude-a"), [], deps);
  at.live = {};
  tabs = await markTabs(tabs, group("claude-a"), [], deps);
  at.live = null; // an unreadable roster says nothing
  for (let i = 0; i < 5; i++) tabs = await markTabs(tabs, group("claude-a"), [], deps);
  at.live = {};
  tabs = await markTabs(tabs, group("claude-a"), [], deps);
  expect(at.labels[B(1)]).toBe("🟢 群");
  tabs = await markTabs(tabs, group("claude-a"), [], deps);
  expect(at.labels[B(1)]).toBe("🔴 群");
  at.live = { "claude-a": 1 };
  tabs = await markTabs(tabs, group("claude-a"), [], deps);
  expect(at.labels[B(1)]).toBe("🟢 群");
  for (let i = 0; i < 3; i++) tabs = await markTabs(tabs, group("claude-a"), ["oc_1"], deps);
  expect(at.labels[B(1)]).toBe("🔴 群");
});

test("a new session id in the same tab stays green; sessions elsewhere are left alone", async () => {
  const { at, deps } = rex({ [B(1)]: "群" }, { "claude-a": 1, "claude-c": 1, "codex-x": 99 });
  const tabs = await markTabs({}, group("claude-a"), [], deps);
  await markTabs(tabs, group("claude-c"), [], deps);
  expect(at.labels[B(1)]).toBe("🟢 群");
  await markTabs({}, [...group("claude-z@studio"), ...group("codex-x")], [], deps);
  expect(at.renames).toBe(1);
  expect(rexBlockOf(2 ** 30)).toBeNull();
});

test("the on-call tab says that it runs, what it covers, who follows each group and what it did", () => {
  const desk = new Desk({} as never, tempDir("oncall-screen-"));
  desk.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.event("", "online"); desk.event("oc_9", "delivered");
  const s = desk.status();
  s.coverage.separate = [
    { chat: "oc_1", name: "登录联调", scope: "group", party: true, owner: "claude-a", watch: false },
    { chat: "oc_2", name: "支付\u001b[31m群", scope: "group", party: true, owner: "claude-b", watch: false },
  ];
  const links = { icon: (owner: string) => (owner === "claude-a" ? "🟢" : "🔴"), pane: (owner: string) => (owner === "claude-a" ? B(1) : undefined), names: new Map([["oc_9", "小林"]]) };
  const { text, buttons } = screen(s, "zh", links);
  expect(text).toContain("🟢 登录联调  [会话]  [飞书]  [暂停]  [关闭]");
  expect(text).toMatch(/🔴 支付.*群  \[飞书\]  \[暂停\]  \[关闭\]/);
  const go = buttons.filter((b) => b.target.kind !== "act");
  expect(go.map((b) => b.target)).toEqual([{ kind: "pane", block: B(1) }, { kind: "chat", chat: "oc_1" }, { kind: "chat", chat: "oc_2" }]);
  // Two spaces, 🟢 and Chinese are two cells each: "[会话]" is cells 16 to 21.
  expect(go[0]).toMatchObject({ from: 16, to: 21 });
  const row = go[0]!.line + 1;
  expect(hit(text, buttons, { column: 16, row }, 80, 50)).toEqual({ kind: "pane", block: B(1) });
  expect(hit(text, buttons, { column: 15, row }, 80, 50)).toBeUndefined();
  expect(hit(text, buttons, { column: 24, row }, 80, 50)).toEqual({ kind: "chat", chat: "oc_1" });
  expect(text.split("\n")[0]).toBe("式神值班  v" + version);
  for (const part of ["🟢 运行正常", "待命 · 未开启自动代答", "🟢 登录联调", "🔴 支付", "已回复  小林"]) expect(text).toContain(part);
  expect(text).not.toContain("\u001b");
  expect(text).not.toContain("online");
  const closed = screen(s, "zh", { ...links, again: (owner) => owner === "claude-b" });
  expect(closed.text).toMatch(/🔴 支付.*群  \[重开\]  \[飞书\]/);
  expect(closed.buttons.find((b) => b.target.kind === "reopen")?.target).toMatchObject({ owner: "claude-b" });
  desk.set("error", "Lark login changed");
  expect(screen(desk.status(), "en", links).text).toContain("🔴 Check service: Lark login changed");
  desk.db.close();
});

test("only a left press counts, and wrapped or scrolled lines keep their buttons", () => {
  expect(clicks("\x1b[<0;5;7M\x1b[<0;5;7m\x1b[<64;5;7M")).toEqual([{ column: 5, row: 7 }]);
  const target = { kind: "chat", chat: "oc_1" } as const, buttons = [{ line: 1, from: 3, to: 5, target }];
  expect(hit("a".repeat(25) + "\n  [x]", buttons, { column: 4, row: 4 }, 10, 40)).toEqual(target);
  expect(hit("1\n  [x]\n3\n4", buttons, { column: 4, row: 1 }, 10, 4)).toEqual(target);
});

test("a button goes to the session's tab or the Lark chat", async () => {
  let calls: string[] = [], fail = "";
  const none = async () => null;
  const fake: Exec = async (...c) => {
    const line = c.join(" ");
    calls.push(line);
    if (fail !== "" && line.includes(fail)) return null;
    return line.startsWith("rex block inspect") ? JSON.stringify({ session_id: "session:1", block: { window_id: "window:1" } }) : "";
  };
  expect(await jump({ kind: "pane", block: B(1) }, none, fake)).toBe("ok");
  expect(calls.slice(1)).toEqual(["rex window focus window:1 -s session:1", "rex do session.select session_id=session:1 window_id=window:1"]);
  fail = "session.select";
  expect(await jump({ kind: "pane", block: B(1) }, none, fake)).toBe("blocked");
  fail = "inspect";
  expect(await jump({ kind: "pane", block: B(1) }, none, fake)).toBe("gone");
  fail = "";
  expect(await jump({ kind: "session", chat: "oc_1", name: "小林" }, async () => B(2), fake)).toBe("ok");
  expect(calls).toContain("rex block inspect " + B(2) + " -s " + B(2) + " --json");
  expect(await jump({ kind: "session", chat: "oc_1", name: "小林" }, none, fake)).toBe("gone");
  expect(await jump({ kind: "reopen", owner: "claude-a", name: "群" }, none, fake, async () => B(3))).toBe("ok");
  expect(await jump({ kind: "reopen", owner: "claude-a", name: "群" }, none, fake)).toBe("gone");
  calls = [];
  expect(await jump({ kind: "chat", chat: "oc_1" }, none, fake)).toBe("ok");
  expect(calls[0]).toMatch(/^open lark:\/\/applink\.(larksuite\.com|feishu\.cn)\/client\/chat\/open\?openChatId=oc_1$/);
  fail = "lark:"; calls = [];
  expect(await jump({ kind: "chat", chat: "oc_1" }, none, fake)).toBe("ok");
  expect(calls[1]).toStartWith("open https://applink.");
  expect(await jump({ kind: "chat", chat: "-a Calculator" }, none, fake)).toBe("gone");
});
