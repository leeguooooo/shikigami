// People from the groups beside Lark that were handed over: who counts, and who stays away.
import { afterEach, beforeEach, expect, test } from "bun:test";
import type { LarkMessage } from "../src/platforms/lark/chat.ts";
import { countGroup, groupDue, partners, type GroupReader } from "../src/platforms/lark/groups.ts";
import { refreshCircles } from "../src/platforms/lark/sweep.ts";
import { forget } from "../src/platforms/lark/know.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { circleOf, metIn, metDirect, persons } from "../src/platforms/lark/people.ts";
import { People, peopleView } from "../src/platforms/lark/people-view.ts";
import { WechatApi, WechatDesk } from "../src/platforms/oncall-wechat.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const MIN = 60_000, DAY = 86_400_000, NOW = Date.now(), CHAT = "1@chatroom", ME = "wx_me", names: Record<string, string> = { wx_lin: "林秋", wx_he: "何田", wx_bai: "白鹭" };
let id = 0;
const said = (who: string, ago: number, more: object = {}) => ({ message_id: "m" + ++id, time: NOW - ago, create_time: String(NOW - ago), msg_type: "text", content: "好", sender: { id: who, name: names[who] ?? who }, ...more }) as unknown as LarkMessage;
const who = (rows: LarkMessage[], size?: number) => partners(rows, ME, size).map((p) => p.id);

test("in a small group whoever writes counts, in others only who talks with the user", () => {
  const rows = [said("wx_lin", 100 * MIN), said(ME, 90 * MIN), said("wx_lin", 80 * MIN), said("wx_he", 85 * MIN), said("wx_bai", 5 * DAY)];
  expect(who(rows, 4).sort()).toEqual(["wx_bai", "wx_he", "wx_lin"]);
  expect(who(rows, 20)).toEqual(["wx_lin"]); // before and after the user; one side alone is not a talk
  expect(who(rows).sort()).toEqual(["wx_bai", "wx_he", "wx_lin"]); // the app does not say how many there are: three wrote
  expect(who(rows, 30)).toEqual([]);
});
test("in a large group only a mention or a quote counts", () => {
  const mine = said(ME, 60 * MIN);
  expect(who([mine, said("wx_lin", 5 * MIN, { reply_to: mine.message_id }), said("wx_he", 4 * MIN, { to_me: true }), said("wx_bai", 59 * MIN)], 200).sort()).toEqual(["wx_he", "wx_lin"]);
  const theirs = said("wx_bai", 50 * MIN);
  expect(who([theirs, said(ME, 9 * MIN, { reply_to: theirs.message_id }), said(ME, 8 * MIN, { content: "@林秋 看下" }), said("wx_lin", 7 * DAY)], 200).sort()).toEqual(["wx_bai", "wx_lin"]);
});
test("the twelve who did it most, and nobody without a name", () => {
  const rows = Array.from({ length: 9 }, (_, i) => said("p" + i, i * MIN)).concat(said("wx_x", MIN, { sender: { id: "wx_x" } }));
  expect(who(rows, 9)).toHaveLength(9);
  const many = Array.from({ length: 20 }, (_, i) => Array.from({ length: i + 1 }, () => said("p" + i, MIN, { to_me: true }))).flat();
  expect(who(many, 200)).toEqual(Array.from({ length: 12 }, (_, i) => "p" + (19 - i)));
});

let main: Desk, wechat: WechatDesk, rows: LarkMessage[], read: string[], size: number | undefined;
const reader: GroupReader = { owner: ME, past: async () => { throw Error("A direct chat was read"); }, ours: () => false, title: async () => "周末徒步", size: async () => size, group: async (c) => { read.push(c); return rows; } };
const cover = (on: boolean) => wechat.set("plan", { owner: ME, epoch: "e", allSince: 0, excluded: [], targets: on ? { [CHAT]: { scope: "group", chat: CHAT, name: "周末徒步", since: 0 } } : {} });
const view = () => peopleView(main, [], NOW, "zh").people;
beforeEach(() => {
  main = new Desk(undefined, tempDir("groups-"));
  wechat = new WechatDesk(new WechatApi("/bin/false", async () => ({ code: 1, stdout: "", stderr: "" })), tempDir("groups-wechat-"));
  read = []; size = 3; cover(true);
  rows = [said("wx_lin", 100 * MIN), said(ME, 90 * MIN), said("wx_he", 80 * MIN)];
});
afterEach(() => { main.db.close(); wechat.db.close(); });

test("who talks in a group that was handed over is on the page, with the group", async () => {
  await countGroup(main, wechat, reader, NOW);
  expect(view().map((p) => p.name).sort()).toEqual(["何田", "林秋"]);
  expect(view()[0]).toMatchObject({ drop: true, rooms: [{ chat: "wechat:" + CHAT, name: "周末徒步" }], sides: [{ circle: "life", parts: [{ what: "met", text: "周末徒步", by: "group" }] }] });
  expect(circleOf(main, "wechat:wx_lin")).toBe("life");
  expect(persons(main.db)).toEqual([]); // nobody is made one with an account elsewhere
  expect(groupDue(main, wechat, NOW)).toBe(false); // once a day
  expect(groupDue(main, wechat, NOW + DAY)).toBe(true);
});
test("a group that was taken back is not read, and who was noted stays", async () => {
  await countGroup(main, wechat, reader, NOW);
  cover(false);
  expect(groupDue(main, wechat, NOW + DAY)).toBe(false);
  await countGroup(main, wechat, reader, NOW + DAY);
  expect(read).toHaveLength(1);
  expect(view()).toHaveLength(2);
});
test("whoever the user leaves out does not come back the next day", async () => {
  await countGroup(main, wechat, reader, NOW);
  const people = new People(main, () => [], () => NOW), { undo } = people.drop("wechat:wx_lin");
  await countGroup(main, wechat, reader, NOW + DAY);
  expect(read).toHaveLength(2);
  expect(view().map((p) => p.name)).toEqual(["何田"]);
  expect(people.undo(undo)).toBe(true);
  expect(view()).toHaveLength(2);
});
test("after everything was forgotten nothing from before is read out of the group again", async () => {
  await countGroup(main, wechat, reader, NOW);
  forget(main);
  await countGroup(main, wechat, reader, Date.now());
  expect(metIn(main.db)).toEqual([]);
  rows = [said("wx_he", -MIN)];
  await countGroup(main, wechat, reader, Date.now() + DAY);
  expect(metIn(main.db).map((m) => m.who)).toEqual(["wechat:wx_he"]);
});
test("taken back while it was read: nothing is noted; one that cannot be read is tried again in an hour", async () => {
  await countGroup(main, wechat, { ...reader, group: async () => { cover(false); return rows; } }, NOW);
  expect(metIn(main.db)).toEqual([]);
  cover(true);
  await countGroup(main, wechat, { ...reader, group: async () => { throw Error("closed"); } }, NOW);
  expect([groupDue(main, wechat, NOW + MIN), groupDue(main, wechat, NOW + 60 * MIN)]).toEqual([false, true]);
});

test("a completed sweep reads shared groups for known contacts only, without reading messages or adding strangers", async()=>{
  const who="wechat:wxid_known", key="wxid_known";
  metDirect(main,{who,name:"Lin",last:NOW-1},who);
  main.set("sweep",{on:true,id:NOW-1,top:[who],owner:ME});
  const requests:string[][]=[];
  const source={...reader,commonGroups:async(ids: readonly string[])=>{
    requests.push([...ids]);
    return new Map<string,{chat:string;name:string}[]>([key,"wxid_unknown"].map(k=>[k,[{chat:"1@chatroom",name:"小学同学群"},{chat:"2@chatroom",name:"开黑群"}]]));
  }};
  await refreshCircles(main,wechat,source,NOW);
  expect(requests).toEqual([[key]]);
  expect(metIn(main.db)[0]).toMatchObject({last:NOW-1,chats:[who],circleRooms:{"wechat:1@chatroom":"primaryClass","wechat:2@chatroom":"gaming"}});
  expect(metIn(main.db)).toHaveLength(1);
  expect(JSON.stringify(metIn(main.db))).not.toContain("开黑群");
  expect(read).toEqual([]);
  await refreshCircles(main,wechat,source,NOW+20000);
  expect(requests).toHaveLength(1);
  const stop={...reader,commonGroups:async()=>{main.set("sweep",null);return new Map([[key,[]]])}};
  await refreshCircles(main,wechat,stop,NOW+2*86400000);
  expect(metIn(main.db)[0]?.circleRooms?.["wechat:1@chatroom"]).toBe("primaryClass");
});

test("common groups use the supported contact snapshot and strip unrelated fields",async()=>{
  const seen:string[][]=[];
  const api=new WechatApi("/bin/false",async args=>{
    if (args[0]==="--build-info") return {code:0,stderr:"",stdout:JSON.stringify({schema:"wechat-use/build-info/v1",version:"1.19.58",publicRelease:true,sourceDirty:false})};
    seen.push([...args]);
    const rows=[{username:"wxid_known",remark:"private",common_groups:[{chat:"123@chatroom",name:"亲戚群",nick:"secret"}]},
      {username:"wxid_else",common_groups:[]},{username:"wxid_malformed",common_groups:[{name:"partial"}]}];
    return {code:0,stdout:JSON.stringify(rows),stderr:""};
  });
  api.membership=async()=>{};
  const result=await api.commonGroups(["wxid_known","wxid_malformed","123@chatroom"]);
  expect([...result]).toEqual([["wxid_known",[{chat:"123@chatroom",name:"亲戚群"}]]]);
  expect(seen).toEqual([["contacts","--wxid","wxid_known,wxid_malformed","--details","--json","--no-images"]]);
});

test("a failed contact batch cannot starve later contacts and only retries once",async()=>{
  for(let i=0;i<30;i++){
    const who="wechat:wxid_test"+i;
    metDirect(main,{who,name:"Member "+i,last:NOW-1},who);
  }
  main.set("sweep",{on:true,id:NOW-1,top:[],owner:ME});
  const counts:number[]=[];
  const source={...reader,commonGroups:async(ids:readonly string[])=>{
    counts.push(ids.length);
    if(ids.length===24)throw Error("offline");
    return new Map();
  }};
  for (const offset of [0,1,2,600,620,2000]) await refreshCircles(main,wechat,source,NOW+offset*1000);
  expect(counts).toEqual([24,6,24]);
});
test("an old contact tool never gets a details request",async()=>{
  const calls:string[]=[];
  const api=new WechatApi("/bin/false",async args=>{
    calls.push(args[0]!);
    return {code:0,stderr:"",stdout:JSON.stringify({schema:"wechat-use/build-info/v1",version:"1.19.57",publicRelease:true,sourceDirty:false})};
  });
  expect((await api.commonGroups(["wxid_known"])).size).toBe(0);
  expect(calls).toEqual(["--build-info"]);
});
