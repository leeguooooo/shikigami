// One yes for the same kind of work today, in every session of one project (#609). Sessions run under the user's own
// account: they can write into our database, and send as the user in Lark. So a yes that others may use is given in the
// window of the signed app alone, and the app keeps it, out of our files. What is in the database here is a copy to show;
// it allows nothing. While the app does not run, or does not know of the yes, the user is asked as always.
import { randomUUID } from "node:crypto";
import { decide, save, type Ask } from "./oncall-ask.ts";
import { projectKey } from "./duty.ts";
import { projectOf } from "./know.ts";
import type { Did } from "./oncall-mandate.ts";
import type { Desk } from "./oncall.ts";

/** What the user agreed to, as the app has it. */
export type Same = { id: string; project: string; text: string; at: number; until: number; /** The phone it was agreed to on, if not on the Mac. */ phone?: string };
/** A session that wants to go by one. */
type Try = { owner: string; same: string; project: string; text: string; undo: string; at: number; answer?: "yes" | "no"; ask?: string; scope?: string; until?: number; agreed?: number };
const SHOWN = "same-shown", ENDED = "same-ended", TRY = "same-try:";
export const MOST_DAYS = 7, MAX_SAME = 300;
const LONGEST = MOST_DAYS * 86_400_000, WAIT_MS = 8_000, FEW = 40;

/** Deleting, spending, giving access, and keys: asked about each time, whatever was agreed to. A word too many here only means one more question. */
const NEVER = /删|清(?:空|掉|库|表|除)|抹掉|销毁|覆盖|不可逆|(?:撤|收|改)不回|付款|付费|付钱|花钱|花费|购买|采购|买|续费|充值|扣费|转账|打款|汇款|退款|订阅|授权|权限|密钥|秘钥|密码|令牌|凭证|证书|作废|吊销|强推|削除|消去|破棄|初期化|上書き|支払|購入|課金|決済|送金|返金|権限|アクセス権|パスワード|トークン|鍵|失効|無効化|\b(?:delet\w*|remov\w*|eras\w*|wip(?:e|es|ed|ing)|drop\w*|truncat\w*|purg\w*|destroy\w*|overwrit\w*|irreversibl\w*|pay\w*|paid|buy\w*|purchas\w*|spend\w*|refund\w*|subscri\w*|grant\w*|permissions?|access|passwords?|secrets?|tokens?|credentials?|certificates?|(?:api |ssh |signing )?keys?|revok\w*|rotat\w*|force[- ]?push\w*|rm)\b|--force\b|(?<!\p{L})(?:borr(?!ador)\p{L}+|elimin\p{L}+|vaci\p{L}+|destru\p{L}+|sobrescrib\p{L}+|irreversibl\p{L}+|pag(?:ar|os?|amos)|compr(?:ar|as?|amos)|gast\p{L}+|reembols\p{L}+|suscri\p{L}+|acceso\p{L}*|permiso\p{L}*|contrase[nñ]a\p{L}*|credencial\p{L}*|claves?|llaves?|revoc\p{L}+)(?!\p{L})/iu;
/** Production is only meant where the text that the user read says so. */
export const LIVE = /生产|正式(?:环境|服|库|站|版)?|线上|上线|发版|发布|本番|リリース|公開|\b(?:prod|production|live|releas\w*|publish\w*)\b|(?<!\p{L})(?:producci[oó]n|publi[cq]\p{L}+|lanz\p{L}+)(?!\p{L})/iu;
/** Said instead of a way back. */
export const NO_WAY = /^\s*(?:没有|没法|无法|不能|不可|撤不|なし|できない|(?:无|不用|不需要|none|nothing|no|not|cannot|can't|n\/a|impossible|ningun[ao]?|nada)(?!\p{L}))/iu;
const clean = (s: string): string => s.normalize("NFKC").replace(/[\p{Cf}]/gu, "");
export const never = (text: string): boolean => NEVER.test(clean(text));

const isSame = (x: unknown): x is Same => {
  const r = x as Same;
  return typeof r === "object" && r !== null && [r.id, r.project, r.text].every((s) => typeof s === "string" && s !== "") && r.text.length <= MAX_SAME && r.project.length <= 80 && Number.isFinite(r.at) && Number.isFinite(r.until) && r.until - r.at <= LONGEST && (r.phone === undefined || (typeof r.phone === "string" && r.phone.length <= 80));
};
const ended = (desk: Desk): string[] => desk.get<string[] | null>(ENDED) ?? [];
/** The copy to show. */
export const sames = (desk: Desk, at = Date.now()): Same[] => { const out = ended(desk); return (desk.get<unknown[] | null>(SHOWN) ?? []).filter(isSame).filter((s) => s.until > at && !out.includes(s.id)); };
const key = (desk: Desk, project: string): string => projectKey(projectOf(desk, project));
const here = (desk: Desk, s: Same, project: string): boolean => projectKey(project) !== "" && key(desk, s.project) === key(desk, project);
export const samesFor = (desk: Desk, project: string, at = Date.now()): Same[] => sames(desk, at).filter((s) => here(desk, s, project));
/** What was done under them. */
export const uses = (desk: Desk): (Ask & { under: NonNullable<Ask["under"]> })[] =>
  (desk.db.query("select v from local where k glob 'ask:*' and v glob '*\"via\":\"same\"*' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask).filter((a): a is Ask & { under: NonNullable<Ask["under"]> } => a.via === "same" && a.under !== undefined);
/** For the daily report, beside what was done under a mandate. */
export const didSame = (desk: Desk, from: number, to: number): (Did & { under: string })[] => uses(desk).filter((a) => a.at >= from && a.at <= to).map((a) => ({ at: a.at, by: a.owner, what: a.text, undo: a.under.undo, under: a.under.text }));
/** The user takes it back, in the app, or on a phone. It counts at once; the app forgets it. */
export function endSame(desk: Desk, id: string, at = Date.now()): boolean {
  return desk.db.transaction(() => {
    if (!sames(desk, at).some((s) => s.id === id)) return false;
    desk.set(ENDED, [...ended(desk), id].slice(-FEW));
    return true;
  }).immediate();
}
/** The user lost a phone: what was agreed to on one ends at once. */
export const endSamesFromPhones = (desk: Desk, at = Date.now()): void => { for (const s of sames(desk, at)) if (s.phone !== undefined) endSame(desk, s.id, at); };

/** What a session proposes with its question: the user reads it, and can make it narrower. */
export function proposal(project: string, text: string): NonNullable<Ask["same"]> {
  const said = text.replace(/\s+/g, " ").trim();
  if (said === "" || said.length > MAX_SAME) throw Error("--same '<the kind of work, what is in it, at most " + MAX_SAME + " characters>'");
  if (never(said)) throw Error("Not asked: a yes for a kind of work never covers deleting, spending, access or keys, so it must not name them, not even to leave them out: they always are. Say only what is in it, or ask without --same");
  if (projectKey(project) === "") throw Error("--same needs a project: run it in the repository, or add --project <name>");
  return { project: project.slice(0, 80), text: said };
}
/** Why the user has to be asked after all; undefined when nothing speaks against it. */
function against(s: Pick<Same, "text">, text: string, undo: string): string | undefined {
  if (never(text)) return "it deletes, spends, gives access or touches keys, and that is asked about each time";
  if (LIVE.test(clean(text)) && !LIVE.test(clean(s.text))) return "it is about production or a release, and the user's yes does not say so";
  if (undo.trim() === "" || NO_WAY.test(undo)) return "it cannot be undone";
  return undefined;
}
const pause = (ms: number) => Bun.sleep(ms);
/** `oncall ask --under <id> --undo <how>`: goes by a yes that the user gave for this kind of work. Throws when the user has to be asked. */
export async function underSame(desk: Desk, owner: string, project: string, id: string, text: string, undo: string, wait: (ms: number) => Promise<unknown> = pause, now: () => number = Date.now): Promise<{ id: string; text: string; until: number; agreed: number }> {
  const no = (why: string) => Error("Not agreed: " + why + ". Ask the user: the same without --under and --undo, with --outside");
  const at = now(), s = samesFor(desk, project, at).find((x) => x.id === id);
  if (text.trim() === "" || text.length > 1000 || undo.length > 500) throw Error("ask --under <id> --undo '<how to take it back>' '<what you do now, and why>'");
  if (!s) throw no("no yes of the user with this id holds in this project now");
  const why = against(s, text, undo);
  if (why) throw no(why);
  const k = TRY + randomUUID();
  desk.set(k, { owner, same: id, project, text: text.trim(), undo: undo.trim(), at } satisfies Try);
  try {
    while (now() - at < WAIT_MS) {
      await wait(200);
      const t = desk.get<Try | null>(k);
      if (t?.answer === "yes") return { id: t.ask!, text: t.scope!, until: t.until!, agreed: t.agreed! };
      if (t?.answer === "no") throw no("the Mac app does not have this yes, or it was taken back");
    }
    throw no("the Mac app did not confirm it. It has to run");
  } finally { desk.db.run("delete from local where k=?", [k]); }
}

/** The app's side, in the process that its own window talks to. The one of a paired phone has none of this. */
export class Shares {
  constructor(private desk: Desk, private deps: { now: () => number; mayAct: () => Promise<boolean>; say: (m: object) => void }) {}
  /** From the app alone, and kept in memory: nothing that is in a file is believed. Undefined until the app has said it. */
  private list?: Same[];

  /** The user pressed the button in the window. The text is what stood there, also when they changed it.
   *  `seen` is the project and the request in the window, `shown` how it stands there now: a session can change ours while the user reads. */
  give(id: string, seen: { project: string; request: string }, shown: (a: Ask) => string, text: string, until: number): Same | "gone" | "never" {
    const now = this.deps.now(), said = text.replace(/\s+/g, " ").trim();
    return this.desk.db.transaction(() => {
      const a = this.desk.get<Ask | null>("ask:" + id);
      if (!a || a.state !== "open" || !a.same || !canShare(a) || a.same.project !== seen.project || shown(a) !== seen.request || !(until > now) || until - now > LONGEST) return "gone";
      if (said === "" || said.length > MAX_SAME || never(said)) return "never";
      const s: Same = { id: randomUUID().slice(0, 8), project: seen.project, text: said, at: now, until };
      if (!decide(this.desk, id, "yes", "tab", undefined, now)) return "gone";
      save(this.desk, { ...this.desk.get<Ask>("ask:" + id)!, gave: { id: s.id, text: said, until } });
      return s;
    }).immediate();
  }

  /** What the app has, said after every change and when it starts. */
  told(raw: unknown): void {
    if (!Array.isArray(raw)) return;
    this.list = raw.filter(isSame).slice(-FEW).map(({ id, project, text, at, until, phone }) => ({ id, project, text, at, until, ...(phone ? { phone } : {}) }));
    this.mirror();
  }
  /** Whatever somebody wrote there meanwhile goes. */
  private mirror(): void {
    const now = this.deps.now(), live = this.list!.filter((s) => s.until > now), next = JSON.stringify(live);
    if (JSON.stringify(this.desk.get(SHOWN) ?? []) !== next) this.desk.set(SHOWN, live);
  }
  /** Those that sessions wait for, and those that were taken back. */
  async look(): Promise<void> {
    if (!this.list || !(await this.deps.mayAct())) return;
    const now = this.deps.now(), out = ended(this.desk).filter((id) => this.list!.some((s) => s.id === id));
    if (out.length > 0) {
      this.list = this.list.filter((s) => !out.includes(s.id));
      this.deps.say({ event: "same", drop: out });
    }
    this.mirror();
    for (const { k, v } of this.desk.db.query("select k, v from local where k glob '" + TRY + "*'").all() as { k: string; v: string }[]) {
      const t = JSON.parse(v) as Try | null;
      if (t === null || now - t.at > 2 * WAIT_MS) { this.desk.db.run("delete from local where k=?", [k]); continue; }
      if (t.answer) continue;
      this.desk.db.transaction(() => {
        const s = this.list!.find((x) => x.id === t.same);
        if (now - t.at > WAIT_MS || !s || s.until <= now || ended(this.desk).includes(s.id) || !here(this.desk, s, t.project) || against(s, t.text, t.undo)) { this.desk.set(k, { ...t, answer: "no" }); return; }
        const a: Ask = { id: randomUUID().slice(0, 8), owner: t.owner, text: t.text, at: now, state: "yes", via: "same", decided: now, told: true, under: { id: s.id, text: s.text, undo: t.undo } };
        save(this.desk, a);
        this.desk.set(k, { ...t, answer: "yes", ask: a.id, scope: s.text, until: s.until, agreed: s.at });
      }).immediate();
    }
  }
}
/** Only a plain question about work of a session. */
export const canShare = (a: Ask): boolean => a.same !== undefined && !a.site && !a.final && !a.blocked && !a.mandate && !a.message_for && !a.run_for && !a.phone && !a.leave && !a.inbound && !a.follow && !a.reply && !a.to && !a.calm && !a.left && !never(a.text);
