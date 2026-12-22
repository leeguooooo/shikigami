import { expect, test } from "bun:test";
import { stopRun } from "../src/platforms/lark/oncall.ts";

const ocs = (state: string | null) => (op: string) => {
  if (op === "cancel" || state === null) throw Error("Command failed: ocs " + op + " (2)");
  return { state };
};

test("a run that is already over, or unknown to OCS, does not hold up its chat", () => {
  for (const state of ["unknown", "ended", null]) expect(() => stopRun("r", ocs(state))).not.toThrow();
});

test("a run that is still going is tried again", () => {
  for (const state of ["queued", "running"]) expect(() => stopRun("r", ocs(state))).toThrow("cancel");
});
