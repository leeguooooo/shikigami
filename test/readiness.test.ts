import { test, expect } from "bun:test";
import { tempDir, autoCleanupTempDirs } from "./tmp";
import { modelCheck } from "../scripts/readiness.ts";
autoCleanupTempDirs();
test("probe survives interruption and requires exact challenge, host and successful process group exit", () => {
  const dir = tempDir("model-check-");
  const a = modelCheck(dir, "one");
  const { id, challenge } = a.start();
  const b = modelCheck(dir, "one");
  expect(() => b.start()).toThrow();
  expect(() => b.observe({ id: "wrong" })).toThrow();
  const result = {
    id,
    state: "ended",
    residual: true,
    reply: challenge,
    code: 0,
  };
  expect(b.observe(result)).toBe("pending");
  expect(a.verified()).toBeNull();
  expect(b.observe({ ...result, residual: false, reply: "hello" })).toBe(
    "failed",
  );
  expect(a.verified()).toBeNull();
  const next = a.start();
  expect(
    b.observe({
      ...result,
      id: next.id,
      reply: next.challenge,
      residual: false,
    }),
  ).toBe("verified");
  expect(a.verified()).toBeNumber();
  expect(modelCheck(dir, "other").verified()).toBeNull();
});
