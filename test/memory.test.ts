// The user's own notes in drafts: only what they released, only where they released it. All notes here are made up.
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { Meetings } from "../src/meetings.ts";
import { dirname, join } from "node:path";
import { OncallApi } from "../src/platforms/lark/oncall-api.ts";
import { decide, openAsks } from "../src/platforms/lark/oncall-ask.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { matching, memory, outdated, readNote, recalled, refusal, releases, sections, settleReleases, strays, withoutNotes } from "../src/platforms/lark/memory.ts";
import { findNotes } from "../src/notes-dir.ts";
import type { Target } from "../src/platforms/lark/oncall-policy.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ME = "ou_me", LIN = "ou_lin", ASK = "测试环境的域名是啥来着", today = new Date().toISOString().slice(0, 10);
const before = process.env.OCS_HOME;
let desk: Desk, root: string, chat: object[], prompts: string[], runs: string[], reply: object, sent: string[], external: Record<string, boolean>;
const direct: Target = { chat: "oc_lin", scope: "person", peer: LIN, name: "Lin", since: 1 };
const note = (path: string, text: string) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
const hears = (id: string, content: string, from = LIN) => { chat = [{ message_id: id, chat_id: "oc_lin", msg_type: "text", content, create_time: String(Date.now()), sender: { id: from, sender_type: "user" } }, ...chat]; };
const lines = async (run: () => Promise<void>) => { const out: string[] = [], log = spyOn(console, "log").mockImplementation((s: string) => { out.push(s); }); try { await run(); } finally { log.mockRestore(); } return out.join("\n"); };
const say = (...args: string[]) => lines(() => memory(desk, args, desk, () => "claude-one"));
const allow = async (...args: string[]) => { await say("allow", ...args); const a = openAsks(desk).at(-1)!; decide(desk, a.id, "yes", "tab"); settleReleases(desk, desk); return a; };
const round = async (n = 1) => { for (let i = 0; i < n; i++) await desk.scan(desk.plan(), direct); };
const status = () => { const r = desk.rooms().find((x) => x.target.chat === "oc_lin")!; return [r.status, r.why]; };

beforeEach(() => {
  process.env.OCS_HOME = tempDir("memory-ocs-");
  root = tempDir("memory-notes-");
  mkdirSync(join(root, ".git"));
  note("work/test.md", "# Shop\n\n> 更新：" + today + "\n\n## 测试环境\n\n- 域名 shop-test.example.com，上周换过，旧的别用了\n\n## 数据库\n\n- 密码：not-a-real-one\n\n## 家里网络\n\n- 路由器在客厅\n");
  note("home/vpn.md", "# VPN\n\n- 出口 exit-7.vpn.example.net，端口 48213，走东京那台小机器转发流量\n");
  chat = []; prompts = []; runs = []; sent = []; external = {}; reply = { reply: "shop-test.example.com, it changed last week", why: "" };
  const api = new OncallApi(ME);
  api.identity = () => ME;
  api.membership = async () => {};
  api.read = async () => ({ messages: chat as never, has_more: false });
  api.resolve = async (scope, name) => ({ scope, name, chat: name === "Lin" ? "oc_lin" : "oc_" + name.toLowerCase(), since: 0 });
  api.get = async (...a: string[]) => { if (a[1] !== "chats") return {}; const id = JSON.parse(a.at(-1)!).chat_id; if (!(id in external)) throw Error("unknown"); return { external: external[id] }; };
  api.send = (async (_t: unknown, _m: unknown, text: string, _r: string, guard: () => Promise<void>, noted: () => void) => { await guard(); noted(); sent.push(text); }) as never;
  desk = new Desk(api, tempDir("memory-desk-"));
  desk.present = async () => false;
  desk.exec = async () => null;
  desk.notes = () => root;
  desk.set("locale", "zh");
  desk.set("plan", { owner: ME, epoch: "one", allSince: 0, targets: { oc_lin: direct }, excluded: [] });
  desk.agent = (...a) => {
    if (a[0] === "spawn" || a[0] === "resume") { prompts.push(a.at(-1)!); runs.push(a[0]); return { id: a[a.indexOf("--run-id") + 1] }; }
    return { id: a[1], state: "ended", code: 0, residual: false, reply: JSON.stringify(reply) };
  };
});
afterEach(() => { desk.db.close(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("the answer comes from the note once the user said yes, and from nothing before", async () => {
  hears("om_1", ASK);
  expect((await recalled(desk, "oc_lin", "Lin", ASK)).text).toBe("");
  expect(await say("allow", "work/test.md#测试环境", "person", "Lin")).toContain("Nothing is told before their yes");
  const a = openAsks(desk)[0]!;
  expect(a.text).toContain("work/test.md#测试环境");
  expect(a.text).toContain("对方不在你的公司"); // Lark did not say that he is inside
  expect(a.text).not.toContain("example.com");
  settleReleases(desk, desk);
  expect((await recalled(desk, "oc_lin", "Lin", ASK)).text).toBe("");
  decide(desk, a.id, "yes", "tab");
  settleReleases(desk, desk);
  await round(2);
  expect(prompts[0]).toContain("shop-test.example.com");
  expect(prompts[0]).toContain(today);
  expect(prompts[0]).not.toContain("not-a-real-one");
  expect(prompts[0]).not.toContain("exit-7");
  expect(sent).toEqual(["shop-test.example.com, it changed last week"]);
  expect(await say()).toContain('"in":"Lin"');
});

test("anything but a plain yes releases nothing", async () => {
  for (const state of ["no", "words"] as const) {
    await say("allow", "work/test.md#测试环境", "person", "Lin");
    decide(desk, openAsks(desk)[0]!.id, state, "tab", "先别");
    settleReleases(desk, desk);
    expect(releases(desk)).toEqual([]);
  }
});

test("a released note reaches only the chat it was released for; colleagues are those Lark counts as inside", async () => {
  await allow("work/test.md#测试环境", "person", "Lin");
  expect((await recalled(desk, "oc_owen", "Owen", ASK)).text).toBe("");
  await allow("work/test.md#测试环境", "colleagues");
  external = { oc_owen: false, oc_client: true };
  expect((await recalled(desk, "oc_owen", "Owen", ASK)).text).toContain("shop-test");
  expect((await recalled(desk, "oc_client", "Client", ASK)).text).toBe("");
  expect((await recalled(desk, "oc_nobody", "?", ASK)).text).toBe(""); // Lark did not answer
});

test("secrets, family and the like stay out of a released note, and a note of nothing else is not even asked about", async () => {
  const a = await allow("work/test.md", "person", "Lin");
  expect(a.text).toContain("其中 2 段");
  for (const q of ["数据库密码是多少", "家里网络路由器在哪"]) expect((await recalled(desk, "oc_lin", "Lin", q)).text).toBe("");
  await expect(say("allow", "work/test.md#数据库", "person", "Lin")).rejects.toThrow("secret");
  const s = (text: string) => refusal({ path: "a.md", trail: [], text });
  expect(["bw:server/root", "体检约在周三", "月薪 3 万", "住址在江边", "老婆的生日", "aB3dE5fG7hI9jK1lM3nO5pQ7", "13800138000", "https://me:pass12@example.com"].map(s)).toEqual(["secret", "health", "money", "address", "family", "secret", "identity", "secret"]);
  expect(["域名 shop-test.example.com", "Node 22，端口 8080", "JSON 有 3 元素", "docs/api/v2/test-environment/setup"].map(s)).toEqual([undefined, undefined, undefined, undefined]);
});

test("what a draft has from a note that is not released is not sent, however it got there", async () => {
  hears("om_1", "你那边 VPN 出口是哪个");
  reply = { reply: "exit-7.vpn.example.net", why: "" };
  await round(2);
  expect(sent).toEqual([]);
  expect(status()).toEqual(["review", "notes"]);
  const held = (text: string, said = "") => strays(desk, "oc_lin", text, () => said);
  expect(await held("端口是 48213")).toBeTrue();
  expect(await held("走东京那台小机器转发流量就行")).toBeTrue();
  expect(await held("exit-7.vpn.example.net 是好的", "exit-7.vpn.example.net 通吗")).toBeFalse(); // they named it
  expect(await held("我晚点看下")).toBeFalse();
});

test("taken back: the note is gone from the next draft, and so is the conversation that knew it", async () => {
  await allow("work/test.md#测试环境", "person", "Lin");
  hears("om_1", ASK);
  await round(2);
  chat = [{ message_id: "om_2", chat_id: "oc_lin", msg_type: "text", content: sent[0], create_time: String(Date.now()), sender: { id: ME, sender_type: "user" } }, ...chat];
  await round();
  expect(status()[0]).toBe("delivered");
  hears("om_3", "旧的域名还通吗");
  await round();
  expect(runs).toEqual(["spawn", "resume"]);
  await say("stop", releases(desk)[0]!.id);
  hears("om_4", "测试环境现在能用吗");
  await round();
  expect(runs).toEqual(["spawn", "resume", "spawn"]);
  expect(prompts[2]).not.toContain("The owner noted this");
});

test("without memory-use everything goes on as before", async () => {
  desk.notes = () => null;
  hears("om_1", ASK);
  reply = { reply: "It is on port 8080", why: "" };
  await round(2);
  expect(sent).toEqual(["It is on port 8080"]);
  expect(JSON.parse(await say())).toEqual({ installed: false, notes: [] });
  await expect(say("allow", "work/test.md", "colleagues")).rejects.toThrow("not set up");
});

test("the folder comes from memory-use itself, and none is no error", () => {
  const home = tempDir("memory-home-"), bin = join(home, "bin"), env = { HOME: home, PATH: bin };
  expect(findNotes(env)).toBeNull();
  mkdirSync(bin);
  const tool = (body: string) => { writeFileSync(join(bin, "memory-use"), "#!/bin/sh\n" + body + "\n"); chmodSync(join(bin, "memory-use"), 0o755); };
  tool("echo 'memory repo not found' >&2; exit 1");
  expect(findNotes(env)).toBeNull();
  tool('echo "' + root + '"');
  expect(findNotes(env)).toEndWith(root.split("/").at(-1)!);
});

test("the runs that write drafts find no notes", () => {
  const home = tempDir("memory-shiki-"), env = withoutNotes({ SHIKIGAMI_HOME: home, MEMORY_USE_DIR: root });
  expect(env.MEMORY_USE_DIR).toBe(join(home, "oncall", "no-notes"));
  expect(existsSync(join(env.MEMORY_USE_DIR!, ".git"))).toBeTrue();
  expect(env.MEMORY_USE_RECALL_OFF).toBe("1");
});

test("a path leads nowhere but to a note in the folder", () => {
  const outside = tempDir("memory-outside-");
  writeFileSync(join(outside, "x.md"), "x");
  symlinkSync(join(outside, "x.md"), join(root, "link.md"));
  symlinkSync(outside, join(root, "dir"));
  for (const p of ["../x.md", "/etc/x.md", ".git/x.md", "link.md", "dir/x.md", "work", "work/none.md", "archive/x.md"]) expect(() => readNote(root, p)).toThrow();
});

test("an outdated note is no answer", async () => {
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10), with_ = (head: string) => outdated("# A\n\n> " + head + "\n\ntext");
  expect([with_("更新：" + day(3)), with_("更新：" + day(200)), with_("更新：" + day(200) + " · 复核：长期"), with_("更新：" + day(40) + " · 复核：30d"), with_("状态：已废弃"), with_("冲突：[b](b.md)")]).toEqual([false, true, false, true, true, true]);
  note("work/old.md", "# 旧环境\n\n> 更新：" + day(200) + "\n\n- 域名 old.example.com\n");
  await expect(say("allow", "work/old.md", "person", "Lin")).rejects.toThrow("outdated");
});

test("one pair of characters in common is no match, and headings in code are no headings", () => {
  const all = sections("a.md", "# 甲\n\n## 测试环境\n域名 x\n```sh\n# 不是标题\n```\n## 发布\n周四发布").map((s) => ({ s, id: "1" }));
  expect(all.map((x) => x.s.trail)).toEqual([["甲", "测试环境"], ["甲", "发布"]]);
  expect(matching(all, ASK).map((x) => x.s.trail[1])).toEqual(["测试环境"]);
  expect(matching(all, "发布了吗")).toEqual([]);
  expect(matching(all, "在吗")).toEqual([]);
});

test("WeChat keeps its own list and has no colleagues", async () => {
  const wechat = new Desk(desk.api, tempDir("memory-wechat-"));
  try {
    wechat.app = "wechat"; wechat.notes = () => root;
    wechat.set("plan", desk.plan());
    await allow("work/test.md#测试环境", "person", "Lin");
    expect((await recalled(wechat, "oc_lin", "Lin", ASK)).text).toBe("");
    await expect(memory(wechat, ["allow", "work/test.md#测试环境", "colleagues"], desk, () => "claude-one")).rejects.toThrow("WeChat");
    await lines(() => memory(wechat, ["allow", "work/test.md#测试环境", "group", "Team"], desk, () => "claude-one"));
    expect(openAsks(wechat)).toEqual([]);
    decide(desk, openAsks(desk)[0]!.id, "yes", "tab");
    settleReleases(desk, wechat);
    expect((await recalled(wechat, "oc_team", "Team", ASK)).text).toContain("shop-test");
    expect(releases(desk)).toHaveLength(1);
  } finally { wechat.db.close(); }
});


function decision(text = "蓝桥发布改在周五", who = "Lin", kind: "decided" | "open" = "decided") {
  desk.set("person:lin", {id:"lin",name:"Lin",accounts:[{key:LIN,app:"lark",name:"Lin"}]});
  const store = new Meetings(join(dirname(desk.db.filename),"meetings.sqlite"));
  try {
    return store.put({id:"record1", title:"蓝桥例会",version:"first",at:new Date(Date.now()-60000).toISOString(),exact:true,
      seconds:null,place:null,source:{app:"wetype",name:"WeType"},text:"参会人："+who,tasks:[],decisions:[],skipped:false},
      [{kind,text,quote:"private supporting quote",who:"",due:""}],Date.now())[0]!.id;
  } finally {store.close();}
}
test("meeting draft is for one approved participant, session and decision only", async () => {
  const id = decision(), args = ["cite", id, "person", "Lin"];
  const q = JSON.parse(await say(...args));
  const a = openAsks(desk)[0]!;
  expect(q.waiting).toBe(a.id);
  expect(a.text).not.toContain("蓝桥");
  expect(await say(...args)).toContain(a.id);
  decide(desk,a.id,"yes","tab");
  const draft = await say(...args);
  expect(JSON.parse(draft)).toMatchObject({reviewRequired:true,recipient:"Lin",meeting:"蓝桥例会",decision:"蓝桥发布改在周五"});
  expect(JSON.parse(draft).draft).toContain("蓝桥例会");
  expect(draft).not.toContain("private supporting quote");
  await expect(say(...args)).rejects.toThrow();
  expect((await recalled(desk,direct.chat,direct.name,"蓝桥发布")).text).toBe("");
  expect(sent).toEqual([]);
  expect(prompts).toEqual([]);
});
test("meeting draft cannot travel to a group, a namesake or a person outside the roster",async()=>{
  const id = decision();
  await expect(say("cite",id,"group","Lin")).rejects.toThrow();
  await expect(say("cite",id,"person","Owen")).rejects.toThrow();
  desk.set("person:other",{id:"other",name:"Lin",accounts:[{key:"ou_other",app:"lark",name:"Lin"}]});
  await expect(say("cite",id,"person","Lin")).rejects.toThrow();
  expect(openAsks(desk)).toHaveLength(0);
});
test("meeting draft cannot use uncertain, sensitive or deleted decisions",async()=>{
  for (const args of [["也许周五"],["新的密码是 123456"],["发布计划","Owen"],["待确认事项","Lin","open"],["private supporting quote"]] as [string, string?, ("open"|"decided")?][]){
    const id=decision(args[0],args[1],args[2]);
    await expect(say("cite",id,"person","Lin")).rejects.toThrow();
  }
  const id=decision();
  await say("cite",id,"person","Lin");
  decide(desk,openAsks(desk)[0]!.id,"yes","tab");
  const store=new Meetings(join(dirname(desk.db.filename),"meetings.sqlite"));
  try{store.forget("record1");}finally{store.close();}
  await expect(say("cite",id,"person","Lin")).rejects.toThrow();
});

test("a session's chat answer or a refusal does not release a decision", async () => {
  const args = ["cite",decision(),"person","Lin"];
  await say(...args);
  decide(desk,openAsks(desk)[0]!.id,"yes","chat");
  await expect(say(...args)).rejects.toThrow();
  const next = ["cite",decision("蓝桥改在周六发布"),"person","Lin"];
  await say(...next);
  decide(desk,openAsks(desk)[0]!.id,"no","tab");
  await expect(say(...next)).rejects.toThrow();
});

test("a changed attendee or expired permission cannot deliver an approved draft", async () => {
  const args = ["cite",decision(),"person","Lin"];
  await say(...args);
  const q=openAsks(desk)[0]!;
  decide(desk,q.id,"yes","tab");
  const later=await lines(()=>memory(desk,args,desk,()=>"claude-one",q.at+31*60_000));
  expect(JSON.parse(later)).not.toHaveProperty("decision");
  desk.set("person:lin",null);
  await expect(say(...args)).rejects.toThrow();
});

test("a discovered direct room is eligible only while covered and a stale open request is replaced", async () => {
  const id=decision(), args=["cite",id,"person","Lin"];
  desk.set("plan",{...desk.plan(),targets:{},allSince:1});
  desk.set("room:oc_lin",{target:direct});
  const q=JSON.parse(await say(...args));
  const now=Date.now()+31*60_000;
  const retry=()=>lines(()=>memory(desk,args,desk,()=>"claude-one",now));
  const next=JSON.parse(await retry());
  expect(next.waiting).not.toBe(q.waiting);
  expect(openAsks(desk).map(x=>x.id)).toEqual([next.waiting]);
  decide(desk,next.waiting,"yes","tab",undefined,now);
  desk.set("plan",{...desk.plan(),excluded:[direct.chat]});
  await expect(retry()).rejects.toThrow();
});
