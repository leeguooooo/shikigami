// A single draft for one participant. Never add a meeting to the notes
// available to general on-call prompts, nor put its content in the question.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { localeOf } from "../../i18n.ts";
import { dayOf } from "./talk.ts";
import { DOUBT, Meetings, ORDERS } from "../../meetings.ts";
import { personal } from "../../notes-import.ts";
import { secretive } from "../../secretive.ts";
import type { Desk } from "./oncall.ts";
import { permitted } from "./oncall-policy.ts";
import { ask, decide, type Ask } from "./oncall-ask.ts";
import { persons } from "./people.ts";

const lifetime = 30 * 60_000;
const norm = (s: string) => s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const invalid = "No unambiguous, current decision for this participant. Nothing was shared.";
const prompts = {
  zh: (to:string, ref:string) => `允许当前会话为飞书私聊「${to}」取一次会议决议草稿吗？${ref}。包含会议名和这条结论，不会自动发送。30 分钟内有效。`,
  en: (to:string, ref:string) => `Let this session get one decision draft for the Lark DM with ${to}? ${ref}. Includes the meeting title and decision. No automatic send. Valid for 30 minutes.`,
  ja: (to:string, ref:string) => `このセッションが Lark の ${to} との個別チャット用に会議名と決定事項を一度だけ取得しますか？${ref}。自動送信なし。30 分間有効。`,
  es: (to:string, ref:string) => `¿Permitir a esta sesión obtener un borrador para el chat privado de Lark con ${to}? ${ref}. Incluye el título y la decisión. No se envía automáticamente. Válido 30 minutos.`,
};
type Pending = { ask: string; digest: string; at: number; used?: true };

export async function decisionDraft(desk: Desk, args: string[], owner: string, now: number, forbidden: (text:string)=>boolean) {
  const [, item, kind, name] = args;
  if (desk.app !== "lark" || !owner || args.length !== 4 || kind !== "person" || !name?.trim() || !item || !/^[a-f0-9]{16}$/.test(item))
    throw Error("Use shikigami lark oncall memory cite <decision-id> person <name> for a covered direct chat");
  const resolve = () => {
    const plan = desk.plan();
    const byChat = new Map(Object.values(plan.targets).map(t => [t.chat,t]));
    if (plan.allSince > 0) for (const {target} of desk.rooms()) {
      if (!target || !permitted(plan,target)) continue;
      const known = byChat.get(target.chat);
      if (known && (known.peer !== target.peer || known.scope !== target.scope)) throw Error(invalid);
      byChat.set(target.chat,target);
    }
    const targets = [...byChat.values()].filter(t => permitted(plan,t) && t.scope === "person" && norm(t.name) === norm(name));
    const t = targets[0];
    if (targets.length !== 1 || !t?.peer || t.peer === plan.owner || t.in || t.assignment || t.byUser || plan.excluded.includes(t.chat) || desk.isShut(t.chat) || desk.api.identity() !== plan.owner) throw Error(invalid);
    const path = join(dirname(desk.db.filename), "meetings.sqlite");
    if (!existsSync(path)) throw Error(invalid);
    const store = new Meetings(path);
    try {
      const meeting = store.list().find(m => m.items.some(i => i.id === item));
      const decision = meeting?.items.find(i => i.id === item && i.kind === "decided");
      if (!meeting?.exact || !meeting.title || !decision || meeting.at > now || now - meeting.at > 120*86400000) throw Error(invalid);
      const people = persons(desk.db);
      const attended = meeting.attendees?.some(a => {
        const matches = people.filter(p => [p.name,...p.accounts.map(x=>x.name)].some(n => norm(n) === norm(a)));
        return matches.length === 1 && matches[0]!.accounts.some(x => x.app === "lark" && x.key === t.peer);
      });
      const content = [t.name, meeting.title, decision.text].join(" ").normalize("NFKC");
      if (!attended || !decision.text.trim() || (!meeting.id.startsWith("minutes:") && norm(decision.text) === norm(decision.quote)) || /[@]|(?:\d[ .()-]*){7}/u.test(content) || forbidden(content) || secretive(content) || personal(content) || DOUBT.test(content) || ORDERS.test(content) || /[\p{Cc}\p{Cf}“”「」『』"`]|https?:\/\//u.test(content)) throw Error(invalid);
      const day = dayOf(meeting.at);
      const digest = createHash("sha256").update(JSON.stringify([owner,plan.owner,plan.epoch,t.peer,t.chat,t.name,meeting.id,meeting.version,meeting.read,meeting.title,meeting.at,decision.id,decision.text])).digest("hex");
      return { digest, day, name:t.name, title:meeting.title, text:decision.text };
    } finally { store.close(); }
  };
  const source = resolve();
  const key = "decision-draft:" + source.digest;
  let old = desk.get<Pending | null>(key);
  if (!old || now - old.at >= lifetime) {
    if (old) {
      const previous = desk.get<Ask | null>("ask:" + old.ask);
      if (previous?.state === "open" && previous.owner === owner && previous.at === old.at) decide(desk, old.ask, "expired", undefined, undefined, old.at + lifetime);
    }
    const ref = source.day + " · " + item + " · " + source.digest.slice(0,12);
    const request = await ask(desk, owner, prompts[localeOf(desk.get("locale"))](source.name,ref), now, undefined, {relayed:true});
    if ((request.state !== "open" && request.state !== "yes") || now - request.at >= lifetime) throw Error("Expired approval. Nothing was shared.");
    desk.db.transaction(() => {
      const live = desk.get<Pending | null>(key);
      if (live && now - live.at < lifetime) {
        if (live.used || live.ask !== request.id) throw Error(invalid);
        return;
      }
      desk.set(key, {ask:request.id, digest:source.digest, at:request.at} satisfies Pending);
    }).immediate();
    old = {ask:request.id,digest:source.digest,at:request.at};
  }
  const expected = old;
  return desk.db.transaction(() => {
    const pending = desk.get<Pending | null>(key);
    const a = desk.get<Ask | null>("ask:" + expected.ask);
    if (!pending || pending.used || pending.ask !== expected.ask || pending.digest !== source.digest || !a || a.owner !== owner || a.at !== expected.at || a.at > now || now-a.at >= lifetime) throw Error(invalid);
    if (a.state === "open") return {waiting:a.id};
    if (a.state !== "yes" || !["tab","lark"].includes(a.via ?? "") || (a.by && a.by.who !== "user") || a.words || resolve().digest !== source.digest) throw Error(invalid);
    desk.set(key,{...pending,used:true});
    const title = source.title.replace(/^Lark Minutes · /, "");
    const draft = {
      zh: `${source.day}《${title}》会上定的是：${source.text}`,
      en: `At ${title} on ${source.day}, we agreed: ${source.text}`,
      ja: `${source.day} の「${title}」での決定事項は「${source.text}」です。`,
      es: `En la reunión «${title}» del ${source.day} acordamos lo siguiente: ${source.text}`,
    }[localeOf(desk.get("locale"))];
    return {reviewRequired:true, recipient:source.name, meeting:source.title, date:source.day, decision:source.text, draft};
  }).immediate();
}
