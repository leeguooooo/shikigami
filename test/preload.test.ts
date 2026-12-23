import { expect, test } from "bun:test";
import { homedir } from "node:os";
import { home } from "../src/platforms/lark/oncall.ts";

test("without a directory of its own a test gets a temporary one, not the user's", () => {
  expect(home()).toContain("shikigami-test-home-");
  expect(home().startsWith(homedir() + "/.shikigami")).toBeFalse();
});
