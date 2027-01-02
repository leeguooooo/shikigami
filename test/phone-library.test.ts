import { expect, test } from "bun:test";
import type { Matter, Report } from "../src/daily.ts";
import { Matters } from "../src/matters.ts";
import { phoneLibrary, type LibraryRequest } from "../src/platforms/phone-library.ts";

const day = (date: string, ...matters: Matter[]): Report => ({ day: date, made: 1, headline: "", matters, decided: [], open: [], tries: 1 });
const matter = (id: string, title: string, outcome: string, fields: Partial<Matter> = {}): Matter => ({
  id, title, outcome, state: "done", who: "", name: "", group: false, others: [], app: "", chat: "", where: "",
  from: 1, to: 2, sent: 0, session: "", sessionName: "", life: false, ...fields,
});
function library(reports: Report[]) {
  const db = new Matters(":memory:", {
    reports: () => reports, people: () => [], sessions: () => [], notes: () => [],
    said: () => { throw Error("no raw search"); }, mentions: () => false,
  });
  db.sync();
  const people = [{ id: "merged", name: "Ada", sides: [{ key: "ou_hidden" }, { key: "wechat:second" }] },
    { id: "single", name: "Lin", sides: [{ key: "single" }] }];
  const read = (by: LibraryRequest["by"], fields: Partial<LibraryRequest> = {}) =>
    phoneLibrary(db, people, { by, key: "", kind: "", query: "", from: 0, ...fields }) as any;
  return { read, db };
}

test("daily library joins accounts, navigates both ways and cites dated progress", () => {
  const { read, db } = library([
    day("2026-01-01", matter("raw-first", "退款超时", "渠道响应慢", { who: "wechat:second", name: "hidden",
      where: "/private/log", app: "wechat", chat: "hidden", session: "raw-session", sessionName: "hidden", topic: "支付", project: "Atlas" })),
    day("2026-01-02", matter("raw-next", "退款", "已经修好", { first: "raw-first", to: 4, who: "ou_hidden" }),
      matter("raw-other", "账单", "确认", { project: "Atlas", who: "single" })),
  ]);
  try {
    const list = read("list", { key: "merged", query: "ＡＴＬＡＳ" });
    expect(list).toMatchObject({ total: 1, matters: [{ people: [{ id: "merged", name: "Ada" }] }] });
    const key = list.matters[0].id;
    const detail = read("detail", { key });
    expect(detail.steps.map((s: { text: string }) => s.text)).toEqual(["渠道响应慢", "已经修好"]);
    expect(detail.words.map((x: {kind:string}) => x.kind).sort()).toEqual(["project", "word"]);
    const home = read("map");
    const map = read("map", { key, kind: "matter" });
    expect(map.near).toHaveLength(3);
    expect(map.near[map.far[0].of[0].i].kind).toBe("project");
    for (const { kind, ref } of map.near) {
      const around = read("map", { kind, key: ref });
      expect(around.near.some((n: { ref: string }) => n.ref === key)).toBeTrue();
    }
    const hits = read("look", { query: "Ada" });
    expect(hits.hits.map((h: {kind:string}) => h.kind).sort()).toEqual(["matter", "person"]);
    expect(read("answer", { query: "退款进展如何？" }).from[0]).toMatchObject({ ref: key, line: "已经修好" });
    const answer = read("answer", { query: "渠道响应" });
    expect(answer.from[0]).toMatchObject({ ref: key, line: "渠道响应慢", origins: [{ kind: "report", at: new Date(2).toISOString() }] });
    expect(read("answer", { query: "hidden" })).toEqual({ text: "", from: [] });
    expect(JSON.stringify([list, detail, home, map, hits, answer])).not.toMatch(/raw-|hidden|wechat|single|private|work:|session|chat|recording/i);
    expect(read("map", { kind: "person", key })).toBeUndefined();
    const single = read("list", {key:"single"});
    expect(single.total).toBe(1);
    expect(single.matters[0].people[0].name).toBe("Lin");
    expect(JSON.stringify(single)).not.toContain("single");
    const alias = single.matters[0].people[0].id;
    expect(alias).toStartWith("card-");
    expect(read("map", {kind:"person",key:alias}).near[0].ref).toBe(single.matters[0].id);
    expect(read("list", { key: "ou_hidden" })).toBeUndefined();
    expect(db.forget("raw-first")).toBeTrue();
    expect(read("detail", { key })).toBeUndefined();
  } finally { db.close(); }
});

test("only visible summaries count toward pages and search", () => {
  const { read, db } = library([day("2026-01-01",
    ...Array.from({ length: 32 }, (_, i) => matter(String(i), "Item " + i, "Done")),
    ...["ｐａｓｓｗｏｒｄ: hidden", "pass\u200bword: hidden", "C:\\hidden", "/tmp/hidden", "“hidden”", "ou_hidden", "hidden@a.b"]
      .map((s, i) => matter("unsafe" + i, s, "hidden")),
    matter("safe", "Visible", "token: hidden", { topic: "/hidden", project: "wxid_hidden", waits: "hidden" }))]);
  try {
    expect(read("list").matters).toHaveLength(30);
    expect(read("list", { from: 30 })).toMatchObject({ total: 33 });
    expect(read("list", { from: 30 }).matters).toHaveLength(3);
    expect(read("look", { query: "hidden" })).toEqual({ hits: [] });
    const key = read("list", { query: "Visible" }).matters[0].id;
    expect(read("detail", { key })).toMatchObject({ steps: [], words: [], outcome: "", waits: "" });
  } finally { db.close(); }
});

test("only safe pair sides on home and visible detachable steps get opaque handles", () => {
  const { db, read } = library([
    day("2026-01-01", matter("raw-root", "Root", "Start"), matter("raw-other", "Other", "/private/path"),
      matter("raw-hidden", "/private/title", "Hidden")),
    day("2026-01-02", matter("raw-step", "Later", "Next", { first: "raw-root", to: 3 })),
    day("2026-01-03", matter("raw-secret", "Last", "/private/path", { first: "raw-root", to: 4 })),
  ]);
  try {
    const home = (fields: Partial<LibraryRequest> = {}, b = "raw-other") =>
      phoneLibrary(db, [], { by: "list", key: "", kind: "", query: "", from: 0, ...fields },
        { id: "raw-pair", a: "raw-root", b }) as any;
    const { pair } = home();
    expect(pair.a.id).toBe(read("list", { query: "Root" }).matters[0].id);
    expect(pair.b).toMatchObject({ title: "Other", outcome: "" });
    expect(pair.id).toBeTruthy();
    expect(home({ query: "Other" }).pair).toBeUndefined();
    expect(home({ from: 1 }).pair).toBeUndefined();
    expect(home({}, "raw-hidden").pair).toBeUndefined();
    const { steps } = read("detail", { key: pair.a.id });
    expect(steps).toHaveLength(2);
    expect(steps[0].id).toBeUndefined();
    expect(steps[1]).toMatchObject({ apart: true, text: "Next" });
    expect(steps[1].id).toBeTruthy();
    expect(JSON.stringify([pair, steps])).not.toMatch(/raw-|private/);
  } finally { db.close(); }
});

test("a month filter covers only visible progress and honors the selected person", () => {
  const a = new Date(2025,1,3,12).getTime(), b = new Date(2026,7,2,12).getTime();
  const {read,db}=library([day("2025-02-03",matter("ma","蓝桥讨论","已经完成",{who:"ou_hidden",from:a,to:a})),
    day("2026-08-02",matter("mb","花园计划","查看细节",{from:b,to:b}))]);
  try{
    expect(read("list",{kind:"2025-02"})).toMatchObject({months:["2026-08","2025-02"],total:1,matters:[{title:"蓝桥讨论"}]});
    expect(read("list",{kind:"2026-08",key:"merged"})).toMatchObject({months:["2025-02"],total:0});
  }finally{db.close()}
});
