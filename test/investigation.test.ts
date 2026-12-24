import { test, expect } from "bun:test";
import { tempDir, autoCleanupTempDirs } from "./tmp";
import { investigation, investigationHint } from "../src/platforms/lark/investigation.ts";
autoCleanupTempDirs();

test("handoff retains corrections and prevents stale or duplicate work", () => {
  const env = { OCS_HOME: tempDir("case-") };
  const chat = "oc_example";
  const put = (x: object) => investigation([chat,"put","check"],env,()=>JSON.stringify(x));
  const row = {base:0, actor:"first", reason:"initial report", priority:0, summary:"No record yet",
    confidence:"reported", evidence:"ticket 1", scope:"staging at noon", next:"Check storage"};
  expect(investigation([chat,"list"],env)).toEqual([]);
  expect(() => put({...row,state:"done"})).toThrow();
  expect(investigationHint(chat,env)).toBeUndefined();
  expect(put(row)).toMatchObject({rev:1});
  expect(investigationHint(chat,env)).toContain("investigation oc_example list");
  expect(() => put(row)).toThrow("Stale");
  expect(() => put({...row,base:1,confidence:"verified"})).toThrow("New evidence");
  put({base:1,actor:"first",owner:"second",state:"paused",reason:"handoff"});
  expect(() => put({...row,base:2})).toThrow("owner");
  expect(() => put({base:2,actor:"second",summary:"changed"})).toThrow("Restate");
  put({...row,base:2,actor:"second",summary:"Record found",confidence:"verified",state:"done",evidence:"record 2"});
  expect(investigation([chat,"list"],env)).toMatchObject([{rev:3,supersedes:2,state:"done"}]);
  expect(investigation([chat,"history","check"],env)).toHaveLength(3);
  expect(investigation(["oc_other","list"],env)).toEqual([]);
  expect(() => investigation(["../tmp","list"],env)).toThrow();
});
