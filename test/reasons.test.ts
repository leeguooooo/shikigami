import { expect, test } from "bun:test";
import { together } from "../src/platforms/reasons.ts";

test("one reason stays as it is, several are said once and numbered", () => {
  expect(together([undefined, ""], "en")).toBeUndefined();
  expect(together([undefined, "Not sent: too long."], "en")).toBe("Not sent: too long.");
  expect(together(["Not sent: too long.\nMore", undefined, "shikigami lark: not sent, this asks for something.", "Not sent: too long.\nMore"], "en"))
    .toBe("Not sent, for 2 reasons. Put all of them right, then send it once:\n1. Too long.\n   More\n2. This asks for something.");
  for (const [lang, a, b] of [["zh", "没发出去：甲。", "shikigami lark: 没发出去，乙。"], ["ja", "送信していません。甲。", "まだ送信していません。乙。"], ["es", "No enviado: a.", "Aún no enviado: b."]] as const) {
    const [head, ...rest] = together([a, b], lang)!.split("\n");
    expect(head).toContain("2");
    expect(rest.join(" ")).not.toMatch(/没发出去|送信|enviado/i);
    expect(rest).toHaveLength(2);
  }
});
