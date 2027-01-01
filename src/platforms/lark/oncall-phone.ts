// Pairs the user's phone with the Mac app while they are not at the Mac (docs/oncall.md, "On your phone"). The app has
// the tunnel and the list of phones. Here is what lets a session give out the link, and the user agree in their own
// Lark. Only the signed app gets that answer, and it is about one phone and the six digits that the phone shows.
import { randomUUID } from "node:crypto";
import { ask, decide, openAsks, phoneAsks, type Ask } from "./oncall-ask.ts";
import { endSamesFromPhones } from "./oncall-same.ts";
import { endFromPhones } from "./site-grants.ts";
import type { Locale } from "../../i18n.ts";
import type { Desk } from "./oncall.ts";

/** Opens the phone's app from a mail or a chat. The address is behind the #, which a browser never sends. */
export const PAIR_PAGE = "https://leeguooooo.github.io/shikigami/pair/";
const SCHEME = "shikigami-pair:", WANT = "phone:want";
/** The user lost their phone: the app has to forget what its phones may agree to. */
const LOST = "phone:lost";
const START_MS = 5_000, WAIT_MS = 60_000;
/** A link that a session waits for, and what the app says to it. */
type Want = { id: string; at: number; seen?: boolean; link?: string; until?: number; error?: string };
const drop = (desk: Desk): void => { desk.db.run("delete from local where k=?", [WANT]); };

const LOSS = [
  /^(?:我的?)?手机(?:丢了|不见了|找不到了|被偷了?|掉了)$/u,
  /^(?:(?:i['’]?ve |i )?lost my phone|(?:my )?phone (?:is |was )?(?:lost|stolen))$/iu,
  /^(?:スマホ|携帯|iPhone)(?:を)?(?:なくした|なくしました|失くした|失くしました|紛失した|紛失しました|盗まれた|盗まれました)$/iu,
  /^(?:he perdido|perd[ií]) (?:el|mi) (?:m[oó]vil|tel[eé]fono|celular)$|^me (?:han robado|robaron) el (?:m[oó]vil|tel[eé]fono|celular)$/iu,
];
/** Whether the user says so. It has to be called by name: "I lost my phone" alone may be a note. Whoever else says it only causes more questions. */
export const lostSaid = (text: string): boolean => { const s = /^(?:式神|shikigami)[\s，,:：、]*(.+?)[\s。.!！]*$/iu.exec(text.trim())?.[1]; return s !== undefined && LOSS.some((x) => x.test(s)); };
export const lostWords: Record<Locale, string> = {
  zh: "已收回：手机上批过的网站登录都不算了，手机也不能再替你同意登录和高风险的事。式神 App 没在运行的话，等它打开时处理完。那台手机还连着 Mac，回到 Mac 后在「设置 > 设备和备份」里断开它。",
  en: "Taken back: website sign-ins that were agreed to on a phone no longer hold, and no phone can agree to sign-ins or high-risk work for you. If the Shikigami app is not running, it finishes this when it opens. The phone is still connected to the Mac: disconnect it there in Settings > Devices and backup.",
  ja: "取り消しました。スマホで承認したサイトへのログインは無効になり、スマホからログインや高リスクの作業を承認することもできません。式神 App が動いていない場合は、次に開いたときに完了します。そのスマホはまだ Mac につながっています。Mac の「設定 > デバイスとバックアップ」で切断してください。",
  es: "Retirado: los inicios de sesión aceptados en un móvil ya no valen, y ningún móvil puede aceptar por ti inicios de sesión ni tareas de alto riesgo. Si la app Shikigami no está abierta, lo termina al abrirse. El móvil sigue conectado al Mac: desconéctalo allí en Ajustes > Dispositivos y copias.",
};
/** What is in force ends here and now; the app does the rest. */
export function lostPhone(desk: Desk, at = Date.now()): void { desk.set(LOST, at); endFromPhones(desk, at); endSamesFromPhones(desk, at); }

export interface Around { now: () => number; sleep: (ms: number) => Promise<unknown>; /** Starts the Mac app if it does not run. */ start: () => Promise<unknown>; /** The service reads answers in Lark. */ running: () => boolean }
/** `oncall phone`: a link that pairs one phone, once the user agrees. */
export async function phone(desk: Desk, args: string[], around: Around): Promise<void> {
  if (args.length > 0) throw Error("phone");
  const id = randomUUID(), began = around.now();
  let started = false;
  desk.set(WANT, { id, at: began } satisfies Want);
  try {
    while (around.now() - began < WAIT_MS) {
      const w = desk.get<Want | null>(WANT);
      if (w?.id !== id) throw Error("Another session asked for a link at the same time. Use that one, or try again");
      if (w.error) throw Error("The Mac app could not make a link: " + w.error);
      if (w.link?.startsWith(SCHEME)) {
        const lark = !!desk.plan() && around.running();
        return console.log(JSON.stringify({ link: PAIR_PAGE + "#" + w.link.slice(SCHEME.length), until: new Date(w.until ?? 0).toISOString(), agree: lark ? ["lark", "mac"] : ["mac"],
          note: "For the user's own phone only: they open it there, compare the six digits with those in " + (lark ? "their Lark or on the Mac" : "the Mac app") + ", and agree there. Never agree for them." }));
      }
      if (!w.seen && !started && around.now() - began >= START_MS) {
        started = true;
        if ((await around.start()) === null) throw Error("The Mac app is not on this computer. Tell the user; once they agree, run: shikigami app install");
      }
      await around.sleep(300);
    }
    throw Error(desk.get<Want | null>(WANT)?.seen ? "The Mac app got no connection. Check the network and try again" : "The Mac app did not answer. It has to be installed, signed by the author and up to date (docs/oncall.md, \"The Mac app\")");
  } finally { if (desk.get<Want | null>(WANT)?.id === id) drop(desk); }
}

/** The app's side, in the process that its own window talks to. The one of a paired phone has none of this. */
export class Phones {
  constructor(private desk: Desk, private deps: { now: () => number; mayAct: () => Promise<boolean>; say: (m: object) => void }) {}

  /** Is there something for the app to do? */
  async look(): Promise<void> {
    const now = this.deps.now(), w = this.desk.get<Want | null>(WANT);
    if (w && now - w.at > WAIT_MS) drop(this.desk);
    else if (w && !w.seen && (await this.deps.mayAct())) {
      this.desk.set(WANT, { ...w, seen: true });
      this.deps.say({ event: "phone", want: true });
    }
    if (this.desk.get(LOST) != null && (await this.deps.mayAct())) { this.deps.say({ event: "phone", lost: true }); this.desk.db.run("delete from local where k=?", [LOST]); }
    for (const a of phoneAsks(this.desk)) {
      if (a.state === "open" || a.told || !(await this.deps.mayAct())) continue;
      this.desk.set("ask:" + a.id, { ...a, told: true } satisfies Ask);
      if (now <= a.phone.until && (a.state === "yes" || a.state === "no")) this.deps.say({ event: "phone", answer: { key: a.phone.key, yes: a.state === "yes" } });
    }
  }

  /** What the app says about it, after every change. */
  async told(raw: unknown): Promise<void> {
    const m = (raw ?? {}) as Record<string, unknown>, q = (m.asking ?? undefined) as Record<string, unknown> | undefined;
    const link = typeof m.link === "string" && m.link.length < 2_000 ? m.link : "", until = Date.parse(String(m.until)) || 0;
    const w = this.desk.get<Want | null>(WANT);
    if (w?.seen && typeof m.error === "string") this.desk.set(WANT, { ...w, error: m.error.slice(0, 200) });
    else if (w?.seen && link) this.desk.set(WANT, { ...w, link, until });
    const same = (a: { phone: { key: string; code: string } }) => a.phone.key === q?.key && a.phone.code === q?.code;
    // Answered on the Mac, given up, or another phone took its place.
    const all = phoneAsks(this.desk);
    for (const a of all) if (a.state === "open" && !same(a)) decide(this.desk, a.id, "expired", undefined, undefined, this.deps.now());
    if (!q || all.some(same)) return;
    if (typeof q.key !== "string" || typeof q.name !== "string" || typeof q.code !== "string" || !/^\d{6}$/.test(q.code) || until <= this.deps.now()) return;
    if (this.desk.plan()) await ask(this.desk, q.name.slice(0, 40), "", this.deps.now(), undefined, { phone: { key: q.key, name: q.name.slice(0, 40), code: q.code, until, ...(q.mac === true ? { mac: true } : {}) } });
  }
}

/** Requests of sessions. A phone is answered for in the app's own window, on the tab or in Lark, never by another phone. */
export const sessionAsks = (desk: Desk): Ask[] => openAsks(desk).filter((a) => !a.phone);
