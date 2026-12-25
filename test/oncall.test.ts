import { test, expect } from "bun:test";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import {
  intent,
  transition,
  permitted,
  classify,
  type Plan,
  type Target,
} from "../src/platforms/lark/oncall-policy.ts";
import { tempDir, autoCleanupTempDirs } from "./tmp";
autoCleanupTempDirs();
const t: Target = {
  chat: "oc_direct",
  scope: "person",
  peer: "ou_peer",
  name: "A",
  since: 1,
};
const g: Target = { chat: "oc_group", scope: "group", name: "组", since: 1 };
const d = { peer: "ou_peer", direct: t.chat, group: g.chat };
const p: Plan = {
  owner: "ou_me",
  epoch: "one",
  allSince: 0,
  targets: {},
  excluded: [],
};
test("handoff commands only match deliberate requests", () => {
  expect(intent("式神 接管小林")).toEqual({
    action: "start",
    scope: "person",
    name: "小林",
  });
  expect(intent("式神，接管群 QA Room")).toEqual({
    action: "start",
    scope: "group",
    name: "QA Room",
  });
  expect(intent("接管整个 IM")).toEqual({
    action: "start",
    scope: "all",
    name: "",
  });
  expect(intent("我回来了")).toEqual({
    action: "stop",
    scope: "all",
    name: "",
  });
  expect(intent("take back group QA")).toEqual({
    action: "stop",
    scope: "group",
    name: "QA",
  });
  expect(() => intent("同事说接管整个IM")).toThrow();
});
test("all routes both types but allows per-chat handback and strict test boundaries", () => {
  const all = transition(p, "start", undefined, 12, "e");
  expect(permitted(all, t, d)).toBeTrue();
  expect(permitted(all, g, d)).toBeTrue();
  expect(permitted(all, { ...g, chat: "oc_other" }, d)).toBeFalse();
  expect(permitted(all, { ...t, peer: "ou_other" }, d)).toBeFalse();
  const less = transition(all, "stop", t, 13, "f");
  expect(permitted(less, t)).toBeFalse();
  expect(permitted(less, g)).toBeTrue();
  expect(permitted(transition(less, "start", t, 14, "g"), t)).toBeTrue();
  expect(
    permitted(transition(less, "stop", undefined, 15, "h"), g),
  ).toBeFalse();
});
const msg = (id: string, who: string, content = "help") => ({
  chat_id: t.chat,
  message_id: id,
  content,
  msg_type: "text",
  sender: { id: who, sender_type: "user" },
});
test("owner intervention beats later peer traffic, service receipts do not", () => {
  const messages = [msg("two", "ou_peer"), msg("one", "ou_me")];
  expect(classify(messages, p.owner, t, [])).toBe("handoff");
  expect(classify(messages, p.owner, t, ["one"])).toBe("draft");
  expect(classify([msg("one", "ou_peer", "已解决")], p.owner, t, [])).toBe(
    "skip",
  );
});
test("restart reconciles uncertain sends without replay and preserves handback", async () => {
  const path = tempDir("desk-");
  const api = new OncallApi(p.owner);
  const plan = transition(p, "start", t, 1, "new");
  const first = new Desk(api, path);
  first.set("plan", plan);
  first.set("room:" + t.chat, {
    since: 1,
    target: t,
    at: 1,
    pending: "question",
    sent: "unknown",
    status: "sending",
    own: [],
    turns: 1,
  });
  first.db.close();
  const second = new Desk(api, path);
  api.read = async () => ({
    messages: [msg("question", "ou_peer")],
    has_more: false,
  });
  await second.scan(plan, t);
  expect(second.rooms()[0]?.status).toBe("review");
  await second.scan(plan, t);
  expect(second.rooms()[0]?.status).toBe("review");
  second.set("room:" + t.chat, null);
  api.read = async () => ({
    messages: [msg("two", "ou_peer"), msg("one", "ou_me")],
    has_more: false,
  });
  await second.scan(plan, t);
  expect(second.rooms()[0]?.status).toBe("handoff");
  second.db.close();
});
import { draftState } from "../src/platforms/lark/oncall-policy.ts";
test("no draft while children are running or cancelled", () => {
  const r = {
    id: "r",
    host: "codex",
    session: "s",
    code: 0,
    cancel: 0,
    reason: "unknown",
    state: "unknown",
    reply: "{}",
    residual: true,
  };
  expect(draftState(r, "r")).toBe("wait");
  expect(draftState({ ...r, residual: false }, "r")).toBe("drained");
  expect(draftState({ ...r, residual: false, cancel: 1 }, "r")).toBe("review");
  expect(
    draftState({ ...r, residual: false, reason: "output-limit" }, "r"),
  ).toBe("review");
  expect(draftState({ ...r, state: "ended", residual: false }, "other")).toBe(
    "review",
  );
});

import {
  coverage,
  render,
  language,
  copy,
  routes,
} from "../src/platforms/lark/oncall-view.ts";
test("show typed selection, discovered rooms, handback, review and distinct listeners", () => {
  const selected = transition(
    transition(p, "start", t, 1, "a"),
    "start",
    g,
    1,
    "b",
  );
  const own = coverage(selected, [], []);
  expect(own.mode).toBe("selected");
  expect(own.people[0]?.name).toBe(t.name);
  expect(own.groups[0]?.name).toBe(g.name);
  const all = transition(selected, "start", undefined, 3, "c");
  const less = transition(all, "stop", t, 4, "d");
  const seen = coverage(less, [{ target: g, status: "review" }], []);
  expect(seen.mode).toBe("all");
  expect(seen.manual[0]?.name).toBe(t.name);
  expect(seen.review[0]?.name).toBe(g.name);
  const listeners = routes(
    {
      party: { members: [{ chat: g.chat, title: g.name }] },
      watches: [
        { chat: g.chat, expires: 8 },
        { chat: t.chat, expires: 1 },
      ],
    } as any,
    5,
  );
  expect(listeners).toHaveLength(1);
  expect(listeners[0]?.watch).toBeTrue();
  const v = coverage(
    all,
    [
      { target: g, status: "delivered" },
      { target: t, status: "handoff" },
    ],
    listeners,
  );
  expect(v.manual[0]?.name).toBe(t.name);
  expect(v.groups).toHaveLength(0);
  expect(v.separate).toHaveLength(1);
});
test("localized controls preserve foreign names and distinguish scope words", () => {
  for (const [line, lang] of [
    ["Shikigami cover group Team A", "en"],
    ["式神 接管群 Team A", "zh"],
    ["Shikigami 対応 グループ Team A", "ja"],
    ["Shikigami cubrir grupo Team A", "es"],
  ] as const) {
    expect(language(line)).toBe(lang);
    expect(intent(line)).toEqual({
      action: "start",
      scope: "group",
      name: "Team A",
    });
    for (const example of copy[lang].help.split("\n").slice(1))
      expect(() => intent(example)).not.toThrow();
  }
  expect(intent("Shikigami cubrir todo")).toMatchObject({ scope: "all" });
  expect(intent("Shikigami cover Todo")).toMatchObject({ scope: "person" });
  expect(intent("Shikigami 対応 すべて")).toMatchObject({ scope: "all" });
  expect(intent("式神 状态 2")).toEqual({ action: "status", page: 2 });
});
test("status pagination never drops a name", () => {
  const rooms = Array.from({ length: 55 }, (_, i) => ({
    target: { ...t, name: "Contact-" + i + "!", chat: "oc_" + i },
    status: "delivered",
  }));
  const v = coverage(transition(p, "start", undefined, 1, "a"), rooms, []);
  const pages = [1, 2, 3].map((page) =>
    render(
      { coverage: v, online: true, error: null, drill: false },
      "en",
      page,
    ),
  );
  for (const r of rooms)
    expect(pages.filter((page) => page.includes(r.target.name))).toHaveLength(
      1,
    );
  expect(pages[0]).toContain("Shikigami status 2");
});
test("self chat help and errors follow the command language without changing coverage", async () => {
  const api = new OncallApi(p.owner);
  const desk = new Desk(api, tempDir("desk-lang-"));
  api.identity = () => p.owner;
  desk.set("plan", p);
  desk.set("self", "oc_self");
  let answer = "";
  api.get = async (...args: string[]) => {
    answer = args[args.indexOf("--text") + 1]!;
  };
  for (const [i, line] of [
    "Shikigami help",
    "Shikigami invalid",
    "式神 帮助",
    "Shikigami ayuda",
    "Shikigami ヘルプ",
  ].entries()) {
    api.self = async () => [
      { ...msg("id" + i, p.owner, line), chat_id: "oc_self" },
    ];
    await desk.control();
    expect(answer).toBe(
      line.endsWith("invalid")
        ? copy.en.invalid + "\n" + copy.en.help
        : copy[language(line)].help,
    );
    expect(desk.plan()).toEqual(p);
  }
  desk.db.close();
});
test("bare names give a menu and discovery questions cannot start a takeover", async () => {
  const api = new OncallApi(p.owner);
  const desk = new Desk(api, tempDir("desk-menu-"));
  api.identity = () => p.owner;
  desk.set("plan", p);
  desk.set("self", "oc_self");
  let answer = "";
  api.get = async (...args: string[]) => {
    answer = args[args.indexOf("--text") + 1]!;
  };
  for (const [i, line] of [
    "Shikigami",
    "式神",
    "式神现在接管了哪些群？",
    "式神 接管整个 IM？",
    "Shikigami cover all?",
  ].entries()) {
    api.self = async () => [
      { ...msg("id" + i, p.owner, line), chat_id: "oc_self" },
    ];
    await desk.control();
    const lang = language(line);
    expect(answer).toContain(copy[lang].standby);
    if (i < 2) expect(answer).toContain("☕");
    expect(desk.plan()).toEqual(p);
  }
  desk.db.close();
});
import {
  menu,
  pollMenu,
  selection,
} from "../src/platforms/lark/oncall-menu.ts";
function reactions(icons: string[]) {
  return {
    has_more: false,
    items: icons.map((emoji_type) => ({
      operator: { operator_id: p.owner, operator_type: "user" },
      reaction_type: { emoji_type },
    })),
  };
}
test("a missing reaction is a choice only for a complete, unambiguous owner list", () => {
  const icons = ["Coffee", "Fire", "PARTY"];
  expect(selection(icons, p.owner, reactions(icons))).toBeUndefined();
  expect(
    selection(icons, p.owner, { ...reactions(icons.slice(1)), has_more: true }),
  ).toBeUndefined();
  expect(selection(icons, p.owner, reactions(["Fire"]))).toBeUndefined();
  expect(
    selection(icons, "different", reactions(icons.slice(1))),
  ).toBeUndefined();
  expect(selection(icons, p.owner, reactions(icons.slice(1)))).toBe("Coffee");
});
test("self menu only changes coverage after confirmation and rechecks identity and epoch", async () => {
  const api = new OncallApi(p.owner);
  api.identity = () => p.owner;
  const desk = new Desk(api, tempDir("oncall-reactions-"));
  desk.set("plan", p);
  let buttons: string[] = [],
    id = 0;
  api.get = async (...args: string[]) => {
    if (args[1] === "+messages-send") {
      buttons = [];
      return { message_id: "om_" + ++id };
    }
    if (args[1] === "+chat-list")
      return {
        chats: [
          {
            name: "A",
            chat_id: t.chat,
            chat_status: "normal",
            chat_mode: "p2p",
            p2p_target_id: t.peer,
            p2p_target_type: "user",
          },
          {
            name: "System",
            chat_id: "oc_bot",
            chat_mode: "p2p",
            chat_status: "normal",
            p2p_target_type: "bot",
          },
        ],
      };
    if (args[2] === "create") {
      const rt = JSON.parse(args.at(-1)!).reaction_type;
      buttons.push(rt.emoji_type);
      return { operator: { operator_id: p.owner }, reaction_type: rt };
    }
    if (args[2] === "list") return reactions(buttons);
  };
  api.resolve = async () => t;
  const tap = async (icon: string) => {
    expect(buttons).toContain(icon);
    buttons = buttons.filter((x) => x !== icon);
    await pollMenu(desk);
  };
  await menu(desk, "en", "status");
  await tap("Loudspeaker");
  await tap("ROSE");
  expect(desk.get("locale")).toBe("ja");
  await tap("Coffee");
  expect(buttons).not.toContain("CAKE");
  await tap("ROSE");
  expect(desk.plan()).toEqual(p);
  await tap("CheckMark");
  expect(desk.plan().targets[t.chat]?.peer).toBe(t.peer);
  await tap("Fire");
  await tap("CrossMark");
  expect(desk.plan().allSince).toBe(0);
  await tap("Fire");
  const stale = desk.get<any>("menu");
  desk.set("menu", { ...stale, at: 0 });
  await tap("CheckMark");
  expect(desk.plan().allSince).toBe(0);
  await tap("Fire");
  desk.set("plan", { ...p, epoch: "other" });
  await tap("CheckMark");
  expect(desk.plan().allSince).toBe(0);
  await tap("Fire");
  await tap("CheckMark");
  expect(desk.plan().allSince).toBeGreaterThan(0);
  await tap("WAVE");
  await tap("CheckMark");
  expect(desk.plan().allSince).toBe(0);
  desk.db.close();
});
import { appropriateLanguage } from "../src/platforms/lark/oncall-policy.ts";
test("foreign questions are not answered in Chinese just because the operator is Chinese", () => {
  expect(appropriateLanguage("Why does login fail?", "哪个接口？")).toBeFalse();
  expect(appropriateLanguage("¿Qué parámetro falta?", "缺少参数")).toBeFalse();
  expect(appropriateLanguage("Quel endpoint ?", "Lequel ?")).toBeTrue();
  expect(appropriateLanguage("どのAPIですか", "認証用です")).toBeTrue();
  expect(appropriateLanguage("登录返回 401", "哪个环境？")).toBeTrue();
});
