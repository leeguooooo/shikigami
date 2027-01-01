// Recordings on the page of memory: which there are, which of them the user wants read, how far that is, and what came of each
// (meetings.ts). memory-use knows the apps that record. Nothing is read by an AI before the user said yes to it in the app.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Asker, Refusal } from "./confined.ts";
import type { Locale } from "./i18n.ts";
import { dayOf } from "./dates.ts";
import { Meetings, readOne, recordingsIn, type Recording } from "./meetings.ts";
import type { Fault } from "./recommended.ts";
import type { Asks } from "./tools.ts";

type Ended = "gone" | "failed" | undefined;
export type Why = Refusal | "answer" | "long";
export interface RecordingsDeps {
  /** Runs memory-use; null where it is not installed. */
  run: (args: string[], ms: number) => Promise<{ code: number | null; out: string; err: string } | null>;
  /** Brings memory-use up to date. */
  put: () => Promise<Fault | undefined>;
  ask: Asker;
  /** The AI that reads, as the user knows it. */
  ai: () => string | undefined;
  store: () => Meetings;
  /** An app that records is here, for a memory-use that is too old to say so. */
  hints: () => boolean;
  lang: () => Locale;
  /** What is remembered changed. */
  kept: () => void;
  now: () => number;
}
export const hasWeType = (home = homedir()): boolean => process.platform === "darwin" && existsSync(join(home, "Library", "Application Support", "WeType", "VoiceRecorderSessions"));

const DAY = 86_400_000, HOUR = 3_600_000, WEEK = 7 * DAY, AT_ONCE = 2, SHOWN = 200, A_DAY = 20, TRIES = 3, OPENED = 10;
/** With these the next one would fare the same. */
const EACH: ReadonlySet<Why> = new Set<Why>(["answer", "long", "slow"]);
const WORDS: Record<Locale, { read: (ai: string) => string; auto: (ai: string) => string; skip: string; local: string }> = {
  zh: {
    read: (ai) => "会把选中录音的文字总结交给 " + ai + " 读，找出定了什么、谁做什么、还有什么没定。录音的声音不读。找出来的只存在这台电脑，原来的录音不动。",
    auto: (ai) => "以后有新的录音，总结一写好就交给 " + ai + " 读。先从最近 7 天的开始，一天最多读 20 个。标了「不读」的不会读，随时能关。",
    skip: "从这个录音里记下的都会去掉，笔记里的总结也去掉，以后不再读。录音 App 里的原件不动。",
    local: "以后录音的总结只留在这台电脑，不再进你的仓库。以前同步过的，仓库的历史里还有。",
  },
  en: {
    read: (ai) => "The written summaries of the recordings you ticked go to " + ai + ", to find what was decided, who does what, and what is still open. The sound is not read. What is found stays on this computer, and the recordings stay as they are.",
    auto: (ai) => "From now on a new recording goes to " + ai + " as soon as its summary is written. It starts with the last 7 days and reads up to 20 a day. Those marked not to be read are left alone. You can turn it off at any time.",
    skip: "What was kept from this recording goes, and so does its summary in your notes. It is not read again. The original in the recording app stays.",
    local: "From now on summaries of recordings stay on this computer and no longer go to your repository. Its history keeps those that were synced.",
  },
  ja: {
    read: (ai) => "選んだ録音の要約を " + ai + " に渡し、決まったこと、だれが何をするか、まだ決まっていないことを探します。音声は読みません。見つけた内容はこのパソコンにだけ保存し、元の録音はそのままです。",
    auto: (ai) => "今後は新しい録音の要約ができしだい " + ai + " に渡します。直近 7 日分から始め、1 日 20 件までです。「読まない」にしたものは読みません。いつでも切れます。",
    skip: "この録音から残した内容と、メモにある要約を消し、今後は読みません。録音アプリの元のデータはそのままです。",
    local: "今後、録音の要約はこのパソコンにだけ残し、リポジトリには入れません。同期済みのものはリポジトリの履歴に残ります。",
  },
  es: {
    read: (ai) => "Los resúmenes escritos de las grabaciones marcadas se envían a " + ai + " para encontrar qué se decidió, quién hace qué y qué sigue abierto. El sonido no se lee. Lo encontrado se queda en este equipo y las grabaciones no cambian.",
    auto: (ai) => "A partir de ahora, cada grabación nueva se envía a " + ai + " en cuanto tiene resumen. Empieza por los últimos 7 días y lee hasta 20 al día. Las marcadas para no leer se dejan. Puedes desactivarlo cuando quieras.",
    skip: "Se quita lo guardado de esta grabación y también su resumen en tus notas. No se vuelve a leer. El original sigue en la app de grabación.",
    local: "A partir de ahora los resúmenes de grabaciones se quedan en este equipo y no van a tu repositorio. Su historial conserva los ya sincronizados.",
  },
};

export class Recordings {
  private all: Recording[] | undefined;
  private waiting = 0;
  private synced = false;
  private looked = 0;
  /** memory-use is from before it could list them. */
  private old = false;
  private shown = false;
  private ticked = new Set<string>();
  private open = new Set<string>();
  private failed = new Map<string, { why: Why; n: number; at: number }>();
  private doing: { what: "list" | "update" | "read"; n: number; of: number; title: string } | undefined;
  private trouble: { what: "list" | "update" | "read" | "ai" | "skip" | "local"; why?: string } | undefined;
  private stop: AbortController | undefined;
  private day = { day: "", n: 0 };
  private store: Meetings | undefined;
  changed: () => void = () => {};
  constructor(private deps: RecordingsDeps) {}
  private kept(): Meetings { return (this.store ??= this.deps.store()); }

  /** What there is, from files on this computer only. */
  async look(since?: string): Promise<boolean> {
    const r = await this.deps.run(["recordings", "--json", ...(since ? ["--since", since] : [])], 60_000);
    this.old = r?.code === 2 && /invalid choice|unrecognized arguments/i.test(r.err);
    const got = r?.code === 0 ? recordingsIn(r.out) : undefined;
    if (!got) return false;
    if (since) { const now = new Map(got.list.map((x) => [x.id, x])); this.all = [...got.list, ...(this.all ?? []).filter((x) => !now.has(x.id))].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)); }
    else { this.all = got.list; this.looked = this.deps.now(); }
    this.waiting = got.waiting; this.synced = got.synced;
    return true;
  }
  private state(r: Recording, had: Map<string, string>): "skipped" | "failed" | "new" | "changed" | "read" {
    const v = had.get(r.id);
    return r.skipped ? "skipped" : this.failed.has(r.id) ? "failed" : v === undefined ? "new" : v === r.version ? "read" : "changed";
  }
  /** Undefined: nobody records here. */
  view(): object | undefined {
    if (!this.shown && !this.doing && !this.all?.length && !(this.old && this.deps.hints())) return undefined;
    const store = this.kept(), had = store.versions(), list = this.all ?? [], at = (ms: number) => new Date(ms).toISOString();
    return {
      shown: this.shown, app: list.length > 0 && list.some((r) => r.source.app !== "wetype") ? "" : "wetype", count: list.length, fresh: list.filter((r) => ["new", "changed"].includes(this.state(r, had))).length, auto: store.get("auto") !== undefined, waiting: this.waiting, synced: this.synced, ticked: this.ticked.size,
      ...(this.doing ? { doing: this.doing } : {}), ...(this.trouble ? { trouble: this.trouble } : {}),
      ...(this.shown ? { list: list.slice(0, SHOWN).map((r) => { const state = this.state(r, had), items = had.has(r.id) ? store.items(r.id) : []; return {
        id: r.id, title: r.title, at: at(Date.parse(r.at)), exact: r.exact, seconds: r.seconds ?? 0, place: r.place ?? "", app: r.source.app, state, on: this.ticked.has(r.id), count: items.length,
        ...(state === "failed" ? { why: this.failed.get(r.id)!.why } : {}), ...(this.open.has(r.id) && had.has(r.id) ? { open: true, items } : {}) }; }) } : {}),
    };
  }

  async act(verb: string, words: string, l: Locale): Promise<Ended | Asks> {
    const r = this.all?.find((x) => x.id === words), w = WORDS[l], store = this.kept();
    switch (verb) {
      // Each time the page comes up, and no oftener than every ten minutes.
      case "peek": if (!this.doing && this.deps.now() - this.looked > HOUR / 6) { if (!(await this.look())) this.looked = this.deps.now(); } break;
      case "stop": this.stop?.abort(); return undefined;
      case "calm": this.trouble = undefined; break;
      case "look": if (this.doing) return "failed"; this.shown = true; this.trouble = undefined; void this.list(); break;
      // From what was found in a search.
      case "show": this.shown = true; this.open.add(words); if (!this.doing && !r) void this.list(); break;
      case "shut": this.shown = false; this.ticked.clear(); this.open.clear(); this.trouble = undefined; break;
      case "one": if (!r || r.skipped) return "gone"; if (!this.ticked.delete(r.id)) this.ticked.add(r.id); break;
      case "all": {
        // One press takes what was not read yet, the next one nothing.
        const had = store.versions(), want = (this.all ?? []).filter((x) => ["new", "changed", "failed"].includes(this.state(x, had)));
        if (want.length === 0) return "gone";
        if (want.every((x) => this.ticked.has(x.id))) this.ticked.clear(); else for (const x of want) this.ticked.add(x.id);
        break;
      }
      case "open": if (!r) return "gone"; if (!this.open.delete(r.id)) this.open.add(r.id); break;
      case "read": {
        if (this.doing) return "failed";
        const ids = new Set(this.ticked), ai = this.deps.ai();
        if (ids.size === 0) return "gone";
        if (!ai) { this.trouble = { what: "ai" }; break; }
        return { name: String(ids.size), detail: w.read(ai), do: async () => { void this.read((this.all ?? []).filter((x) => ids.has(x.id) && !x.skipped), l); return undefined; } };
      }
      case "drop": if (!store.drop(words)) return "gone"; this.deps.kept(); break;
      case "skip": {
        if (!r || this.doing) return r ? "failed" : "gone";
        const go = () => this.skip(r, true);
        if (store.items(r.id).length > 0) return { name: r.title, detail: w.skip, do: go };
        return go();
      }
      case "unskip": return r && !this.doing ? this.skip(r, false) : "gone";
      case "auto": {
        if (store.get("auto") !== undefined) { store.set("auto", undefined); break; }
        const ai = this.deps.ai();
        if (!ai) { this.trouble = { what: "ai" }; break; }
        return { name: ai, detail: w.auto(ai), do: async () => { store.set("auto", String(this.deps.now())); this.changed(); void this.round(); return undefined; } };
      }
      case "local": return this.synced ? { name: "", detail: w.local, do: async () => {
        const ok = (await this.deps.run(["recordings", "sync", "off"], 120_000))?.code === 0;
        if (ok) this.synced = false; else this.trouble = { what: "local" };
        this.changed();
        return undefined;
      } } : "gone";
      default: return "gone";
    }
    this.changed();
    return undefined;
  }
  private async skip(r: Recording, on: boolean): Promise<Ended> {
    if ((await this.deps.run(["recordings", on ? "skip" : "unskip", r.id], 120_000))?.code !== 0) { this.trouble = { what: "skip" }; this.changed(); return undefined; }
    r.skipped = on;
    if (on) { this.ticked.delete(r.id); this.open.delete(r.id); this.failed.delete(r.id); if (this.kept().forget(r.id)) this.deps.kept(); }
    this.changed();
    return undefined;
  }
  private async list(): Promise<void> {
    const step = (what: "list" | "update") => { this.doing = { what, n: 0, of: 0, title: "" }; this.changed(); };
    step("list");
    let ok = false;
    try {
      ok = await this.look();
      if (!ok && this.old) {
        step("update");
        const f = await this.deps.put();
        ok = f === undefined && (await this.look());
        if (!ok) this.trouble = { what: "update", ...(f === "download" ? { why: f } : {}) };
      } else if (!ok) this.trouble = { what: "list" };
    } catch { this.trouble = { what: "list" }; }
    this.doing = undefined;
    this.changed();
  }
  /** Reads these, and shows what came of each. What was done stays when it is stopped. */
  private async read(list: Recording[], l: Locale, shown = true): Promise<void> {
    if (this.doing || list.length === 0) return;
    const stop = (this.stop = new AbortController()), todo = [...list], store = this.kept(), now = (title: string, n: number) => { this.doing = { what: "read", n, of: list.length, title }; this.changed(); };
    let done = 0;
    this.trouble = undefined;
    now(list[0]!.title, 0);
    const work = async () => {
      for (let r = todo.shift(); r && !stop.signal.aborted; r = todo.shift()) {
        now(r.title, done);
        const got = await readOne(r, this.deps.ask, l, stop.signal).catch((): Awaited<ReturnType<typeof readOne>> => ({ ok: false, why: "failed" }));
        if (stop.signal.aborted) return;
        if (got.ok) {
          // Marked not to be read, in the meantime.
          if (!r.skipped) { store.put(r, got.items, this.deps.now()); if (shown && this.open.size < OPENED) this.open.add(r.id); }
          this.failed.delete(r.id); this.ticked.delete(r.id); this.deps.kept();
        } else {
          if (!EACH.has(got.why)) { if (shown) this.trouble = { what: "read", why: got.why }; todo.length = 0; }
          this.failed.set(r.id, { why: got.why, n: (this.failed.get(r.id)?.n ?? 0) + 1, at: this.deps.now() });
        }
        now(r.title, ++done);
      }
    };
    try { await Promise.all(Array.from({ length: AT_ONCE }, work)); } finally { this.doing = undefined; this.stop = undefined; this.changed(); }
  }
  /** New ones by themselves, once the user said yes to that. */
  async round(): Promise<void> {
    const store = this.kept(), now = this.deps.now();
    if (store.get("auto") === undefined || this.doing || !this.deps.ai() || !(await this.look(dayOf(now - WEEK)))) return;
    if (this.day.day !== dayOf(now)) this.day = { day: dayOf(now), n: 0 };
    const had = store.versions(), want = this.all!.filter((r) => {
      const f = this.failed.get(r.id);
      return !r.skipped && had.get(r.id) !== r.version && Date.parse(r.at) >= now - WEEK && !(f && (f.n >= TRIES || now - f.at < HOUR));
    }).slice(0, A_DAY - this.day.n);
    this.day.n += want.length;
    await this.read(want, this.deps.lang(), false);
  }
}
