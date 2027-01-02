// The user's yes to signing in to websites, given once and good for later (#748). As with a yes to a kind of work
// (oncall-same.ts), it is given in the window of the signed app alone, with Touch ID, and the app keeps it. What is in the
// database here is a copy to show, and allows nothing. No password, code or user name ever comes here: chrome-use has the
// password manager hand them over, and tells only whether it worked.
import { randomUUID } from "node:crypto";
import { decide, type Ask } from "./oncall-ask.ts";
import { projectKey } from "./duty.ts";
import { projectOf } from "./know.ts";
import type { Desk } from "./oncall.ts";

export type Manager = "bitwarden" | "1password";
/** Where, and with which login. All of it is read from the browser and the password manager, nothing is taken from the session. */
export type Site = { host: string; /** The sign-in form is in a frame of another host. */ frame?: string; manager: Manager; item: string; /** The login's name, masked. */ name: string };
export type Choice = "once" | "today" | "always" | "project";
/** What the user agreed to, as the app has it: one login on one site, or all sites of a project but those with money. */
export type Grant = { id: string; project: string; site?: Site; at: number; /** None: until it was not used for 90 days. */ until?: number; last?: number; /** The phone it was agreed to on, if not on the Mac. */ phone?: string };
export type Result = "in" | /** Not seen to be signed in. */ "unsure" | /** The site says that the password is wrong. */ "wrong" | /** The site took the password and waits for a person. */ "person";
type Try = { owner: string; project: string; site: Site; at: number; answer?: "yes" | "no" | "held" | "busy"; grant?: string; result?: Result; first?: boolean };
export type Entry = { at: number; host: string; frame?: string; project: string; owner: string; manager: Manager; grant: string; result: Result; first?: boolean };

const SHOWN = "site-shown", ENDED = "site-ended", TRY = "site-try:", HELD = "site-held:", LOG = "site-log", FEW = 80, MOST = 300;
export const HOLD_MS = 3_600_000, IDLE_MS = 90 * 86_400_000, WAIT_MS = 8_000, ONCE_MS = 30 * 60_000, RUN_MS = 5 * 60_000;
/** The longest that a yes for a whole project holds when it came from a phone. */
export const PHONE_MS = 7 * 86_400_000;

/** Money and passwords: asked about each time. No list is complete, and the question says so. */
const MONEY = /(?:^|[/.-])(?:[a-z]*bank(?:ing|en|of[a-z]*)?|banco[a-z]*|banque[a-z]*|cuentas?|pay(?:pal|pay|oneer|ments?)?|[a-z]*pay|checkout|billing|wallets?|brokers?(?:age)?|securities|trading|invest(?:ing|ments?)?|crypto|stripe|alipay|tenpay|unionpay|95516|wise|revolut|venmo|klarna|adyen|coinbase|binance|kraken|okx|bybit|robinhood|fidelity|schwab|vanguard|futu(?:nn|hk)?|tigerbrokers|cmbchina|icbc|ccb|boc|abchina|bankcomm|spdb|citic(?:bank)?|smbc(?:-card)?|mufg|mizuho[a-z]*|rakuten-(?:sec|card|bank)|sbisec|netbk|monex|hsbc|citi|chase|wellsfargo|santander|bbva|caixabank|bitwarden|vaultwarden|vault|1password|lastpass|dashlane|keeper(?:security)?|keepersecurity|nordpass|proton-?pass|keytomo)(?=[.:-]|$)/i;
export const guarded = (s: Pick<Site, "host" | "frame">): boolean => MONEY.test(s.host) || (s.frame !== undefined && MONEY.test(s.frame));

/** With its port, and marked where it is not encrypted: that is another place. */
const HOST = /^(?=.{1,260}$)(?:http:\/\/)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?::\d{1,5})?$/;
export const isSite = (x: unknown): x is Site => {
  const s = x as Site;
  return typeof s === "object" && s !== null && typeof s.host === "string" && HOST.test(s.host) && (s.frame === undefined || (typeof s.frame === "string" && HOST.test(s.frame))) && (s.manager === "bitwarden" || s.manager === "1password") && typeof s.item === "string" && s.item !== "" && s.item.length <= 100 && typeof s.name === "string" && s.name.length <= 80;
};
const isGrant = (x: unknown): x is Grant => {
  const g = x as Grant;
  return typeof g === "object" && g !== null && typeof g.id === "string" && g.id !== "" && typeof g.project === "string" && g.project !== "" && g.project.length <= 80 && Number.isFinite(g.at) && (g.until === undefined || Number.isFinite(g.until)) && (g.last === undefined || Number.isFinite(g.last)) && (g.site === undefined || isSite(g.site)) && (g.phone === undefined || (typeof g.phone === "string" && g.phone.length <= 80));
};
/** The same login at the same place. The whole host counts, and a frame that was not there before is another place. */
const sameSite = (a: Site, b: Site): boolean => a.host === b.host && a.frame === b.frame && a.manager === b.manager && a.item === b.item;
export const holds = (g: Grant, at: number): boolean => (g.until !== undefined ? g.until > at : at - Math.max(g.at, g.last ?? 0) < IDLE_MS);
export const key = (desk: Desk, project: string): string => projectKey(projectOf(desk, project));
/** The one that covers this. What is about money needs a yes each time, whatever is in the list. */
export function covering(list: readonly Grant[], desk: Desk, project: string, site: Site, at: number): Grant | undefined {
  if (guarded(site) || projectKey(project) === "") return undefined;
  // After a wrong password the yes for the whole project leaves this site out until they agree again: more tries could lock the account.
  const last = entries(desk).findLast((e) => e.host === site.host && e.manager === site.manager && e.result !== "unsure");
  const mine = list.filter((g) => holds(g, at) && key(desk, g.project) === key(desk, project));
  return mine.find((g) => g.site && sameSite(g.site, site)) ?? mine.find((g) => g.site === undefined && !(last?.result === "wrong" && last.at >= g.at));
}

const ended = (desk: Desk): string[] => desk.get<string[] | null>(ENDED) ?? [];
/** The copy to show. */
export const grants = (desk: Desk, at = Date.now()): Grant[] => { const out = ended(desk); return (desk.get<unknown[] | null>(SHOWN) ?? []).filter(isGrant).filter((g) => holds(g, at) && !out.includes(g.id)); };
/** Taken back, in the app or on a phone. It counts at once; the app forgets it. */
export function endGrant(desk: Desk, id: string, at = Date.now()): boolean {
  return desk.db.transaction(() => {
    if (!grants(desk, at).some((g) => g.id === id)) return false;
    desk.set(ENDED, [...ended(desk), id].slice(-FEW));
    return true;
  }).immediate();
}
/** The user lost a phone: what was agreed to on one ends at once. */
export const endFromPhones = (desk: Desk, at = Date.now()): void => { for (const g of grants(desk, at)) if (g.phone !== undefined) endGrant(desk, g.id, at); };
export const entries = (desk: Desk, from = 0, to = Infinity): Entry[] => (desk.get<Entry[] | null>(LOG) ?? []).filter((e) => e.at >= from && e.at < to);
/** Until when nobody signs in there by itself, after a time that did not work. */
export const heldUntil = (desk: Desk, host: string, at = Date.now()): number | undefined => { const u = desk.get<number | null>(HELD + host); return typeof u === "number" && u > at ? u : undefined; };

/** One command per browser, including the first check before a site is known.
 * Do not hold SQLite open across browser calls. Allow two browser timeouts plus
 * app/notification time, and fence a suspended process after another takes over. */
export async function withBrowser(desk: Desk, tab: string, now: () => number, work: (active: () => void) => Promise<void>): Promise<void> {
  const k = "signin-running:" + tab, token = randomUUID();
  const current = () => desk.get<{ token: string; until: number } | null>(k);
  desk.db.transaction(() => {
    if ((current()?.until ?? 0) > now()) throw Error("Another sign-in check is running in this browser. Do not submit the form again.");
    desk.set(k, { token, until: now() + 2 * RUN_MS });
  }).immediate();
  try {
    await work(() => {
      const lock = current();
      if (lock?.token !== token || lock.until <= now()) throw Error("Sign-in check expired. Check the original page before continuing.");
    });
  } finally {
    desk.db.transaction(() => {
      if (current()?.token === token) desk.db.run("delete from local where k=?", [k]);
    }).immediate();
  }
}

export type Leave = { ok: true; grant: string; done: (r: Result) => void } | { ok: false; why: "ask" | "held" | "busy" | "app" };
/** For the command of a session: whether it may sign in there now. */
export async function mayEnter(desk: Desk, owner: string, project: string, site: Site, wait: (ms: number) => Promise<unknown> = (ms) => Bun.sleep(ms), now: () => number = Date.now): Promise<Leave> {
  if (!isSite(site)) throw Error("Not a site to sign in to");
  if (heldUntil(desk, site.host, now()) !== undefined) return { ok: false, why: "held" };
  const at = now(), k = TRY + randomUUID();
  desk.set(k, { owner, project, site, at } satisfies Try);
  while (now() - at < WAIT_MS) {
    await wait(200);
    const t = desk.get<Try | null>(k);
    if (!t?.answer) continue;
    if (t.answer === "yes") return { ok: true, grant: t.grant!, done: (result) => { const x = desk.get<Try | null>(k); if (x) desk.set(k, { ...x, result }); } };
    desk.db.run("delete from local where k=?", [k]);
    return { ok: false, why: t.answer === "no" ? "ask" : t.answer };
  }
  desk.db.run("delete from local where k=?", [k]);
  return { ok: false, why: "app" };
}

/** The app's side, in the process that its own window talks to. The one of a paired phone has none of this. */
export class Sites {
  constructor(private desk: Desk, private deps: { now: () => number; mayAct: () => Promise<boolean>; say: (m: object) => void }) {}
  /** From the app alone, and kept in memory: nothing that is in a file is believed. */
  private list?: Grant[];
  /** For one time, and gone when the app ends. */
  private once: { ask: string; owner: string; project: string; site: Site; until: number }[] = [];

  /** The user agreed in the window, after Touch ID. `seen` is what stood there: a session can change ours while they read. */
  give(id: string, seen: { project: string; site: Site; request: string }, shown: (a: Ask) => string, choice: Choice, end: number): Grant | "once" | "gone" | "never" {
    const now = this.deps.now();
    return this.desk.db.transaction(() => {
      const a = this.desk.get<Ask | null>("ask:" + id);
      if (!a || a.state !== "open" || !a.site || !isSite(seen.site) || !sameSite(a.site.at, seen.site) || a.site.project !== seen.project || shown(a) !== seen.request) return "gone";
      if (choice !== "once" && (guarded(seen.site) || projectKey(seen.project) === "")) return "never";
      if (choice === "today" && !(end > now && end - now <= 86_400_000)) return "gone";
      if (choice === "project" && end !== 0 && !(end > now && end - now <= PHONE_MS)) return "gone";
      if (!decide(this.desk, id, "yes", "tab", undefined, now, "site")) return "gone";
      if (choice === "once") { this.once.push({ ask: id, owner: a.owner, project: seen.project, site: seen.site, until: now + ONCE_MS }); return "once"; }
      return { id: randomUUID().slice(0, 8), project: seen.project, ...(choice === "project" ? {} : { site: seen.site }), at: now, ...(choice === "today" || (choice === "project" && end !== 0) ? { until: end } : {}) };
    }).immediate();
  }

  /** What the app has, said after every change and when it starts. */
  told(raw: unknown): void {
    if (!Array.isArray(raw)) return;
    this.list = raw.filter(isGrant).slice(-FEW);
    this.mirror();
  }
  private mirror(): void {
    const now = this.deps.now(), live = this.list!.filter((g) => holds(g, now)), next = JSON.stringify(live);
    if (JSON.stringify(this.desk.get(SHOWN) ?? []) !== next) this.desk.set(SHOWN, live);
  }
  async look(): Promise<void> {
    if (!this.list || !(await this.deps.mayAct())) return;
    const now = this.deps.now(), drop = ended(this.desk).filter((id) => this.list!.some((g) => g.id === id));
    if (drop.length > 0) { this.list = this.list.filter((g) => !drop.includes(g.id)); this.deps.say({ event: "site", drop }); }
    this.once = this.once.filter((o) => o.until > now);
    const rows = (this.desk.db.query("select k, v from local where k glob '" + TRY + "*' order by rowid").all() as { k: string; v: string }[]).map(({ k, v }) => ({ k, t: JSON.parse(v) as Try | null }));
    for (const { k, t } of rows) {
      if (t === null || !isSite(t.site) || (!t.answer && now - t.at > 2 * WAIT_MS)) this.desk.db.run("delete from local where k=?", [k]);
      // One that never said how it went counts as one that did not work.
      else if (t.answer === "yes" && (t.result || now - t.at > RUN_MS)) { this.close(t, t.result ?? "unsure"); this.desk.db.run("delete from local where k=?", [k]); }
    }
    this.mirror();
    for (const { k, t } of rows) {
      if (t === null || t.answer || !isSite(t.site) || now - t.at > WAIT_MS) continue;
      this.desk.db.transaction(() => {
        const say = (x: Partial<Try>) => this.desk.set(k, { ...t, ...x });
        if (heldUntil(this.desk, t.site.host, now) !== undefined) return say({ answer: "held" });
        if (rows.some((r) => r.k !== k && r.t?.site?.host === t.site.host && (this.desk.get<Try | null>(r.k))?.answer === "yes")) return say({ answer: "busy" });
        const one = this.once.findIndex((o) => o.owner === t.owner && o.project === t.project && sameSite(o.site, t.site));
        if (one >= 0) { const [o] = this.once.splice(one, 1); return say({ answer: "yes", grant: "once:" + o!.ask }); }
        const g = covering(this.list!.filter((x) => !ended(this.desk).includes(x.id)), this.desk, t.project, t.site, now);
        say(g ? { answer: "yes", grant: g.id, ...(g.site === undefined && !entries(this.desk).some((e) => e.host === t.site.host && e.result === "in" && key(this.desk, e.project) === key(this.desk, t.project)) ? { first: true } : {}) } : { answer: "no" });
      }).immediate();
    }
  }
  private close(t: Try, result: Result): void {
    const now = this.deps.now(), { host, frame, manager } = t.site;
    this.desk.set(LOG, [...entries(this.desk), { at: now, host, ...(frame ? { frame } : {}), project: t.project, owner: t.owner, manager, grant: t.grant!, result, ...(t.first && result === "in" ? { first: true } : {}) } satisfies Entry].slice(-MOST));
    if (result === "in") { this.list = this.list!.map((g) => (g.id === t.grant ? { ...g, last: now } : g)); if (!t.grant!.startsWith("once:")) this.deps.say({ event: "site", used: t.grant, when: now }); return; }
    if (result === "person") return;
    this.desk.set(HELD + host, now + HOLD_MS);
    // With a wrong password no yes is left for this login. That for a whole project stays, without this site: see covering.
    if (result === "wrong") { const drop = this.list!.filter((g) => g.site && sameSite(g.site, t.site)).map((g) => g.id); if (drop.length > 0) { this.list = this.list!.filter((g) => !drop.includes(g.id)); this.deps.say({ event: "site", drop }); } }
  }
}
