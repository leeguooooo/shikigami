import { expect, test } from "bun:test";
import { attachPairs, answerPair } from "../src/platforms/lark/family-pairs.ts";
import { folk, folks } from "../src/platforms/lark/folks.ts";
import type { Shown } from "../src/platforms/lark/people-view.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();
const person=(id:string, text:string):Shown=>({id,name:text,accounts:[],degree:1,sides:[{app:"wechat",circle:"life",key:id,name:text,duties:[],tags:[],parts:[{what:"relation",text,by:"read",sure:false,why:{days:[],signs:["remark"]}}]}]});
test("family labels suggest one pair, never merge people, require an explicit decision and permit correction",()=>{
  const d=new Desk(undefined,tempDir("family-pair-"));
  try{
    const a=person("a","大姨"),b=person("b","姨夫"), both=[a,b];
    a.circleHints=[{kind:"primaryClass",count:2}];
    attachPairs(d,both);
    const ref=a.kinPair!.ref;
    expect(a.kinPair).toMatchObject({state:"ask",id:"b"});
    expect(b.kinPair).toMatchObject({state:"ask",id:"a",ref});
    expect(folks(both,"","",0).people[0]).not.toHaveProperty("kinPair");
    expect(folk(both,"a")?.person).not.toHaveProperty("kinPair");
    expect(folk(both,"a",true)?.person).toMatchObject({circleHints:[{kind:"primaryClass",count:2}],kinPair:{ref,state:"ask"}});
    expect(answerPair(d,both,ref,"yes")).toBeTrue();
    attachPairs(d,both);
    expect(b.kinPair?.state).toBe("yes");
    expect(answerPair(d,both,ref,"no")).toBeFalse();
    expect(answerPair(d,both,ref,"reset")).toBeTrue();
    attachPairs(d,both);
    expect(answerPair(d,both,ref,"no")).toBeTrue();
    attachPairs(d,both);
    expect(a.kinPair?.state).toBe("no");
    attachPairs(d,[a,b,person("c","二姨")],2);
    expect(a.kinPair).toBeUndefined();
    expect(answerPair(d,both,ref,"yes")).toBeFalse();
    expect(both.map(x=>x.id)).toEqual(["a","b"]);
  } finally{d.db.close();}
});
test("an unrelated group nickname, a guess or different family ranks do not make a pair",()=>{
  const d=new Desk(undefined,tempDir("family-no-"));
  try{
    const a=person("a","大姨"),b=person("b","二姨夫");
    attachPairs(d,[a,b]);
    expect(a.kinPair).toBeUndefined();
    const c=person("c","大姨夫");
    c.sides[0]!.parts[0]!.why={signs:["home"],days:[]};
    attachPairs(d,[a,c]);
    expect(c.kinPair).toBeUndefined();
    c.sides[0]!.parts=[];
    attachPairs(d,[a,c]);
    expect(c.kinPair).toBeUndefined();
  }finally{d.db.close();}
});

test("the phone finds a circle by its label without disclosing a room name or claiming a relationship",()=>{
  const x=person("p","Lin");
  x.sides[0]!.parts=[];
  x.rooms=[{chat:"unlisted",name:"private-room"}];
  x.circleHints=[{kind:"gaming",count:1},{kind:"primaryClass",count:2},{kind:"family",count:1}];
  for(const q of ["小学同学","亲戚群","游戏群","gaming","classmates"]){
    expect(folks([x],q,"",0).total).toBe(1);
  }
  expect(folks([x],"private-room","",0).total).toBe(0);
  expect(JSON.stringify(folk([x],"p",true))).not.toContain("private-room");
});
