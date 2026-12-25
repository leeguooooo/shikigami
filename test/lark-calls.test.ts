import { expect, test } from "bun:test";
import { callsInAMinute, total, type Setup } from "./lark-calls.ts";
import { autoCleanupTempDirs } from "./tmp";
autoCleanupTempDirs();

// `most`: calls in a minute. v0.41.1 made the number in `was`, counted the same way.
const cases: { name: string; setup: Setup; was: number; most: number }[] = [
  { name: "twelve quiet groups", setup: { groups: 12 }, was: 135, most: 53 },
  { name: "twelve quiet groups, three answers waited for, an old request and an old menu", setup: { groups: 12, watched: 3, asked: true }, was: 195, most: 71 },
  { name: "two busy and ten quiet groups", setup: { groups: 12, busy: 2 }, was: 423, most: 107 },
  { name: "twelve quiet groups, and other chats that nobody follows", setup: { groups: 12, others: 8 }, was: 135, most: 43 },
];
for (const c of cases) test("calls of lark-cli in a minute: " + c.name, async () => {
  const count = await callsInAMinute(c.setup);
  console.log([c.name + ": " + total(count) + " (v0.41.1: " + c.was + ")", ...Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, n]) => String(n).padStart(6) + "  " + k)].join("\n"));
  expect(total(count)).toBeLessThanOrEqual(c.most);
}, 60_000);
