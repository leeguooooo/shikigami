import { expect, spyOn, test } from "bun:test";
import { around } from "../src/around.ts";
import { Matters } from "../src/matters.ts";
import { phoneLibrary } from "../src/platforms/phone-library.ts";

test("home samples across 500 matters using current report days and visible relationships", () => {
  const m = new Matters(":memory:", {
    reports: () => [], people: () => [], notes: () => [], sessions: () => [],
    said: () => new Map(), mentions: () => false,
  });
  const now = Date.now(), ago = (days: number) => now - days * 86400000;
  const add = (id: string, days: number, state = "done", title = id) =>
    m.db.query("insert into matter values(?,?,null,'',?,'','work',?,?)").run(id, title, state, ago(days), ago(days));
  const link = (id: string, kind: string, ref: string, name: string, days: number) =>
    m.db.query("insert into link values(?,?,?,'',?,?,?)").run(id, kind, ref, name, ago(days), kind === "person" ? "with" : "topic");
  const step = (id: string, day: string) =>
    m.db.query("insert into step values(?,?,?,?)").run(id, day, now, '{"text":"private transcript"}');
  try {
    m.db.transaction(() => {
      for (let i = 0; i < 500; i++) {
        const age = i < 200 ? i / 100 : i - 190;
        add("news" + i, age, i < 200 || i % 2 ? "open" : "done");
        link("news" + i, "word", "busy", "Busy", age);
      }
      add("progress", 65);
      for (let i = 1; i <= 5; i++) step("progress", "2026-01-0" + i);
      for (let i = 0; i < 20; i++) step("news1", "2026-01-01#" + i);
      add("waiting", 120, "waits");
      for (const days of [40, 90, 180]) {
        add("topic" + days, days);
        link("topic" + days, "project", "past", "Past", days);
        add("friend" + days, days);
        link("friend" + days, "person", "ou_private", "Ada", days);
      }
      add("hidden", 800, "waits", "/private/hidden");
      link("progress", "recording", "raw", "private audio", 65);
      link("progress", "session", "secret", "private chat", 65);
    })();
    const phone = () => phoneLibrary(m, [{ id: "card", name: "Ada", sides: [{ key: "ou_private" }] }],
      { by: "map", key: "", kind: "", from: 0, query: "" }) as any;
    const desktop = () => around(m, "", "", now)!;
    const expected = ["news0", "progress", "waiting", "topic40", "friend40"];
    const query = spyOn(m.db, "query");
    const mobile = phone();
    expect(query.mock.calls.length).toBe(3);
    query.mockRestore();
    expect(mobile.near).toHaveLength(10);
    expect(mobile.near.slice(0, 5).map((n: any) => n.name)).toEqual(expected);
    expect(mobile.more).toBe(498);
    expect(JSON.stringify(mobile)).not.toMatch(/private|hidden|recording|session|transcript|signals|days/);
    expect(phone()).toEqual(mobile);
    m.db.query("delete from matter where id='hidden'").run();
    const reads = spyOn(m.db, "query");
    const map = desktop();
    expect(reads.mock.calls.length).toBe(3);
    reads.mockRestore();
    expect(map.near.map(n => n.ref)).toEqual(expected);
    expect(map.more).toBe(503);
    expect(map.far.some(f => f.kind === "recording")).toBeTrue();
    for (const view of [map, mobile]) {
      for (const [name, index] of [["Past", 3], ["Ada", 4]] as const)
        expect(view.far.find((f: any) => f.name === name)?.of).toMatchObject([{ i: index }]);
      expect(new Set([...view.near, ...view.rest].map(n => n.ref)).size).toBe(view.near.length + view.rest.length);
    }
    // A stale step and link must not resurrect their deleted parent.
    m.db.query("delete from matter where id in ('progress','friend40')").run();
    m.db.query("delete from link where ref='past'").run();
    m.links = m.steps = () => { throw Error("per-matter query"); };
    for (const view of [desktop(), phone()]) {
      expect(view.near.map((n: any) => n.name)).toContain("friend90");
      expect(JSON.stringify(view)).not.toMatch(/progress|friend40|Past|topic40/);
    }
  } finally { m.close(); }
});

test("legacy summary sources still open without step access or extra fields", () => {
  const source = {
    ranked: () => Array.from({ length: 12 }, (_, i) => ({
      id: "internal" + i, title: "Summary " + i, outcome: "", state: "done" as const,
      waits: "", circle: "work" as const, from: 1, to: 100 - i, renamed: false, quiet: false,
    })),
    everyLink: () => [], get: () => undefined, steps: () => { throw Error("unexpected step access"); },
  };
  const map = phoneLibrary(source, [], { by: "map", key: "", kind: "", from: 0, query: "" }) as any;
  expect(map.near).toHaveLength(10);
  expect(map.near[0].name).toBe("Summary 0");
  expect(Object.keys(map.near[0]).sort()).toEqual(["at", "close", "id", "kind", "line", "n", "name", "origins", "ref", "state", "tie"]);
  expect(JSON.stringify(map)).not.toContain("internal");
});
