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
