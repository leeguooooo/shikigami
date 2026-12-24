// Pairs the user's phone with the Mac app while they are not at the Mac (docs/oncall.md, "On your phone"). The app has
// the tunnel and the list of phones. Here is what lets a session give out the link, and the user agree in their own
// Lark. Only the signed app gets that answer, and it is about one phone and the six digits that the phone shows.
import { randomUUID } from "node:crypto";
import { ask, decide, openAsks, phoneAsks, type Ask } from "./oncall-ask.ts";
import type { Desk } from "./oncall.ts";

/** Opens the phone's app from a mail or a chat. The address is behind the #, which a browser never sends. */
export const PAIR_PAGE = "https://leeguooooo.github.io/shikigami/pair/";
const SCHEME = "shikigami-pair:", WANT = "phone:want";
const START_MS = 5_000, WAIT_MS = 60_000;
/** A link that a session waits for, and what the app says to it. */
type Want = { id: string; at: number; seen?: boolean; link?: string; until?: number; error?: string };
const drop = (desk: Desk): void => { desk.db.run("delete from local where k=?", [WANT]); };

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
      if (!w.seen && !started && around.now() - began >= START_MS) { started = true; await around.start(); }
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
    if (this.desk.plan()) await ask(this.desk, q.name.slice(0, 40), "", this.deps.now(), undefined, { phone: { key: q.key, name: q.name.slice(0, 40), code: q.code, until } });
  }
}

/** Requests of sessions. A phone is answered for in the app's own window, on the tab or in Lark, never by another phone. */
export const sessionAsks = (desk: Desk): Ask[] => openAsks(desk).filter((a) => !a.phone);
