// A title describes a relationship to the owner. Even a unique pair is only
// a question until the owner confirms it. It never identifies two accounts
// as the same person, changes trust or supplies context to a reply.
import { createHash } from "node:crypto";
import type { Desk } from "./oncall.ts";
import type { Shown } from "./people-view.ts";

export type KinPair = { ref:string; id:string; name:string; role:string; other:string; state:"ask"|"yes"|"no" };
type Role = { person:Shown; title:string; side:string; rank:string; first:boolean };
const titles = new Map([
  ["姨","a"],["姨妈","a"],["姨父","b"],["姨夫","b"],["姨丈","b"],
  ["姑","c"],["姑姑","c"],["姑妈","c"],["姑父","d"],["姑夫","d"],
  ["舅","e"],["舅舅","e"],["舅妈","f"],["舅母","f"],
  ["叔","g"],["叔叔","g"],["婶","h"],["婶婶","h"],["婶妈","h"],
  ["伯","i"],["伯伯","i"],["伯父","i"],["伯母","j"],
]);
const families="abcdefghij";
function role(person:Shown):Role|undefined {
  if (person.left) return;
  const parts = person.sides.flatMap(s=>s.parts.filter(p=>p.what==="relation" && p.text));
  if (!parts.length || parts.some(p => !p.sure && !p.why?.signs.includes("remark"))) return;
  const labels = new Set(parts.map(p=>p.text));
  if (labels.size!==1) return;
  const title = [...labels][0]!.trim().normalize("NFKC").replace(/^我的?/,"");
  const match = /^([大二三四五六七八九小]?)(.+)$/.exec(title);
  if (!match) return;
  const k=titles.get(match[2]!);
  if (!k) return;
  const i=families.indexOf(k);
  return {person,title,side:families[i-i%2]!,rank:match[1]!,first:i%2===0};
}
const prefix="kin-pair:";
type Store=Pick<Desk,"get"|"set">;
export function attachPairs(desk:Store,people:Shown[],limit=people.length):void{
  const roles=people.flatMap(p=>{delete p.kinPair;const r=role(p);return r?[r]:[];});
  const visible=new Set(people.slice(0,limit));
  // Numbered titles must agree. Unnumbered ones are usable only when there
  // is exactly one possible counterpart in each direction, before pagination.
  const peers=(r:Role)=>roles.filter(x=>x.first!==r.first && x.side===r.side && (!x.rank||!r.rank||x.rank===r.rank));
  for (const a of roles) {
    if (!a.first || !visible.has(a.person)) continue;
    const candidates=peers(a), b=candidates[0];
    if (!b || candidates.length!==1 || peers(b).length!==1 || !visible.has(b.person) || a.person.id===b.person.id) continue;
    const ref=createHash("sha256").update(JSON.stringify([a.person.id,a.title,b.person.id,b.title])).digest("hex").slice(0,32);
    const answer=desk.get<string>(prefix+ref);
    const state=answer==="yes"||answer==="no"?answer:"ask";
    for(const [p,q] of [[a,b],[b,a]] as const) p.person.kinPair={ref,id:q.person.id,name:q.person.name,role:p.title,other:q.title,state};
  }
}

export function answerPair(desk: Store,people:Shown[],ref:string,value:string):boolean{
  if (!/^[a-f0-9]{32}$/.test(ref)||!["yes","no","reset"].includes(value))return false;
  const pair=people.filter(p=>p.kinPair?.ref===ref);
  if (pair.length!==2 || pair[0]!.kinPair!.id!==pair[1]!.id || pair[1]!.kinPair!.id!==pair[0]!.id) return false;
  if ((value==="reset") === (pair[0]!.kinPair!.state==="ask")) return false;
  desk.set(prefix+ref,value==="reset"?null:value);
  return true;
}
