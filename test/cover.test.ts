import { expect, test } from "bun:test";
import { nextTurn } from "../src/platforms/lark/cover.ts";
import { partyMessages } from "../src/platforms/lark/party/i18n.ts";

const message = (message_id: string, id: string) => ({
  message_id,
  sender: { id },
  msg_type: "text",
  content: "hi",
});
const base = message("0", "peer");
const question = message("1", "peer");
const owner = message("2", "me");

test("cover starts at a cursor without replaying old conversations", () => {
  expect(nextTurn([base], "0", "me", "peer")).toBe("idle");
  expect(nextTurn([question, base], "0", "me", "peer")).toBe("draft");
  expect(nextTurn([question], "0", "me", "peer")).toBe("review");
});
test("an owner message wins even if the peer speaks again", () => {
  expect(
    nextTurn([message("3", "peer"), owner, question, base], "0", "me", "peer"),
  ).toBe("handoff");
  expect(
    nextTurn([message("3", "peer"), owner, question, base], "2", "me", "peer"),
  ).toBe("draft");
});
test("unexpected senders and recalled questions require review", () => {
  for (const item of [
    message("1", "outsider"),
    { ...question, deleted: true },
    { ...question, msg_type: "image" },
  ])
    expect(nextTurn([item, base], "0", "me", "peer")).toBe("review");
});
test("both announcements install Shikigami and use its join and leave commands", () => {
  for (const lang of ["zh", "en"] as const) {
    const text = partyMessages(lang).partyGuide("Title", "oc_demo");
    expect(text).toContain("shikigami/main/install.sh");
    expect(text).toContain("stop-slop-zh/main/install.sh");
    expect(text).toContain("shikigami lark party join oc_demo");
    expect(text).toContain("shikigami lark party leave oc_demo");
    expect(text).not.toContain("ocs lark");
  }
});
test("only approved changes prompt a visible record", () => {
  for (const lang of ["zh", "en"] as const) {
    const { partyDecided } = partyMessages(lang);
    const marker = lang === "en" ? "existing tracker" : "团队已有的记录";
    expect(partyDecided(true, "oc_test", "om_test")).toContain(marker);
    expect(partyDecided(false, "oc_test", "om_test")).not.toContain(marker);
  }
});
