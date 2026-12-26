// Every flag a party command takes gets through the command line, and a wrong one is named.
import { expect, test } from "bun:test";
import { cmdLark, LARK_SPEC } from "../../src/platforms/lark/cli.ts";
import { PARTY_FLAGS } from "../../src/platforms/lark/party/cli.ts";
import { partyUse } from "../../src/platforms/lark/party/i18n.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();

const VALUE: readonly string[] = LARK_SPEC.value, BOOL: readonly string[] = LARK_SPEC.bool;
const said = async (positional: string[], flags: Record<string, string | true>) => {
  const env = { OCS_HOME: tempDir("flags-"), OCS_LARK_CLI: "/usr/bin/false", PATH: "/usr/bin:/bin" };
  try { await cmdLark({ positional: ["party", ...positional], flags: new Map(Object.entries(flags)) }, "en", env); return ""; } catch (e) { return (e as Error).message; }
};

test("send takes all its flags: with each of them it gets past the flags, to asking who the user is", async () => {
  for (const flag of PARTY_FLAGS.send!) {
    const value = VALUE.includes(flag) ? (flag === "need" || flag === "checked" ? "looked at the log" : "om_abc123") : true;
    if (flag === "topic") continue; // only with --reply-to
    expect([flag, await said(["send", "oc_group00001", "hi"], { [flag]: value })]).toEqual([flag, expect.stringContaining("cannot tell who you are")]);
  }
});

test("the parser knows every flag of the list", () => {
  for (const flag of Object.values(PARTY_FLAGS).flat()) expect([...VALUE, ...BOOL]).toContain(flag);
});

test("a wrong flag is named, with how this one command is written", async () => {
  const error = await said(["read", "oc_group00001"], { all: true });
  expect(error).toContain("party read has no --all.");
  expect(error).toContain("shikigami lark party read <oc_chat>");
  expect(error).not.toContain("send|reply");
  expect(partyUse("zh", "read")).toContain("用法: shikigami lark party read <oc_chat>");
  expect(await said(["nonsense"], {})).toContain("send <oc_chat>");
});
