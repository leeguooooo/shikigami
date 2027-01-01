// The mail page's "let the AI go through it" beside on-call: the app notes that the user wants a round, and the service of
// on-call does it (mail/round.ts). It never starts one by itself.
import { voiceOf } from "../voice.ts";
import { sorter } from "../confined.ts";
import type { Desk } from "./lark/oncall.ts";
import type { MailRound } from "./lark/oncall-app.ts";
import { jump } from "./lark/oncall-jump.ts";
import { sessionWith } from "./lark/oncall-session.ts";
import { accounts, isObject, mailCliPath, refuseMail, type Json } from "./mail/chat.ts";
import { dayOf, note } from "../dates.ts";
import { begin, DAYS, dismiss, locate, look, noted, reopen, round, stop, trouble, unreadBy, working, workPrompt, type Deps, type Trouble } from "./mail/round.ts";
import { cliRunner } from "./run.ts";
import { saidBy } from "../said.ts";
import { chatPlatform } from "./index.ts";
import { readState, removeWatch } from "../wake.ts";
import { mailSignInDeps, type MailSignInDeps } from "./mail/signin.ts";
import { mailWords } from "./mail/signin-words.ts";

const mailUse = (env: NodeJS.ProcessEnv) => { const bin = mailCliPath(env); return bin === null ? null : cliRunner(bin, env, 90_000, refuseMail); };

/** Runs beside the Lark receiver, which holds the service lock. */
export async function followMail(main: Desk, d: Deps = { env: process.env, now: Date.now, mail: () => mailUse(process.env), ask: sorter("mail") }): Promise<void> {
  while (!main.stopping) {
    try { await round(d); } catch { /* the next look */ }
    await Bun.sleep(2_000);
  }
}

/** The mailboxes in mail-use, for the page to show or to offer connecting one. Asked now and then: a snapshot cannot wait for a program. */
const boxes = new WeakMap<NodeJS.ProcessEnv, { at: number; list?: string[] }>();
const BOXES_MS = 5 * 60_000;
export async function lookAtBoxes(env: NodeJS.ProcessEnv = process.env, mail: Deps["mail"] = () => mailUse(env), now = Date.now()): Promise<void> {
  const was = boxes.get(env), run = mail();
  boxes.set(env, { ...was, at: now }); // whoever asks meanwhile does not start another look
  const all = run === null ? null : await accounts(run);
  if (all === null || all.ok) boxes.set(env, { at: now, list: all === null ? [] : all.value.map((a) => a.email || a.id) });
}

/** So many mails go to one session at most. */
const AT_ONCE = 30;
const iso = (at?: number) => (at ? new Date(at).toISOString() : undefined);
/** The page's part of it. Whether the app may press the buttons was checked before. */
export function mailRound(running: () => boolean, env: NodeJS.ProcessEnv = process.env, mail: Deps["mail"] = () => mailUse(env), now: () => number = Date.now,
  browse: (url: string) => Promise<boolean> = async (url) => (await Bun.spawn(["/usr/bin/open", url]).exited) === 0, tool: Pick<MailSignInDeps, "mail" | "note"> = mailSignInDeps(env)): MailRound {
  /** The mail the user looks at. It is in this program's memory only. */
  let open: { id: string; text: string } | undefined;
  let opening = false;
  const gmail = (account: string) => /@(?:gmail|googlemail)\.com$/i.test(account);
  return {
    view() {
      try {
        const s = look(env, now()), had = boxes.get(env);
        if (!had || now() - had.at > BOXES_MS) void lookAtBoxes(env, mail, now()).catch(() => {});
        return {
          ...(had?.list ? { joins: true, boxes: had.list } : {}),
          days: DAYS, trouble: s.trouble ?? "", ...(s.trouble && s.said ? { said: s.said } : {}), ...(s.run ? { running: true, done: s.run.done, total: s.run.total } : {}),
          ...(s.last ? { last: iso(s.last.at), read: s.last.read, withheld: s.last.withheld, more: s.last.more === true, stopped: s.last.stopped === true, unread: s.last.unread ?? [] } : {}),
          items: s.items.map((x) => ({ id: x.id, who: x.who, address: x.address, subject: x.subject, account: x.account, at: iso(x.at), kind: x.kind, what: x.what, why: x.why, due: x.due ?? "", draft: x.draft ?? "", withheld: x.withheld === true, gmail: gmail(x.account), noted: x.noted === true, group: x.group?.id ?? "", groupName: x.group?.name ?? "", working: x.session !== undefined, canNote: x.due !== undefined && x.due >= dayOf(now()) })),
          ...(open ? { open } : {}),
        };
      } catch (e) { console.error(e instanceof Error ? e.message : e); return undefined; }
    },
    async act(verb, id, locale, room) {
      const no = (why: Trouble, said?: string) => { trouble(env, why, now(), said); return undefined; };
      /** What mail-use said goes to the user in small print. */
      const failed = (r: Json | null): "failed" => { const said = saidBy(String(r?.error ?? r?.error_code ?? "")); if (said !== "") throw Error("mail-use: " + said); return "failed"; };
      if (verb === "ml-cut") {
        // Without --confirm it only says which one it is. One from before 4.2 cannot do it.
        const at = await tool.mail(["account", "remove", id]), box = isObject(at?.account) ? at.account : undefined;
        if (at?.error_code === "account_not_found") { await lookAtBoxes(env, mail, now()); return "gone"; }
        if (at?.dry_run !== true || typeof box?.id !== "string") return failed(at);
        const account = box.id, P = chatPlatform("mail"), waits = () => readState(env, P).watches.filter((w) => w.chat === account), w = mailWords[locale].cut, n = waits().filter((x) => x.expires > now()).length;
        return { name: id, detail: [...(n > 0 ? [w.waits(n)] : []), w.pages, w.others, w.code, w.kept, w.still].join("\n"), do: async () => {
          const r = await tool.mail(["account", "remove", account, "--confirm"]);
          if (r?.success !== true) return failed(r);
          for (const x of waits()) removeWatch(x.id, env, P);
          await tool.note(id, null).catch(() => false);
          await lookAtBoxes(env, mail, now());
          return undefined;
        } };
      }
      if (verb === "ml-stop") { stop(env, now()); return undefined; }
      if (verb === "ml-calm") { trouble(env, undefined, now()); return undefined; }
      if (verb === "ml-dismiss") return dismiss(env, id, now()) ? undefined : "gone";
      if (verb === "ml-shut") { open = undefined; return undefined; }
      if (verb === "ml-work") {
        const ids = [...new Set(id.split(","))].slice(0, AT_ONCE), items = look(env, now()).items.filter((i) => ids.includes(i.id)), cli = mail();
        if (items.length === 0) return "gone";
        if (!room || cli === null || opening) return "failed";
        opening = true;
        try {
          const show = room.show ?? (async (block: string) => (await jump({ kind: "pane", block }, async () => null, room.run)) !== "gone");
          // One session has all of them already.
          const old = items[0]!.session;
          if (old !== undefined && items.every((i) => i.session === old) && await show(old)) return undefined;
          const found = await locate(cli, items);
          if (found === "failed") return found;
          const there = items.filter((i) => found.has(i.id)), gids = there.map((i) => String(found.get(i.id)!.gid));
          if (gids.length === 0) return "gone";
          if (!gids.every((g) => /^[\w.@:+=/-]+$/.test(g))) return "failed";
          const group = items[0]!.group, title = group && items.every((i) => i.group?.id === group.id) ? group.name : items[0]!.who + (items.length > 1 ? " +" + (items.length - 1) : "");
          const prompt = workPrompt(gids, locale, voiceOf(env));
          if (room.open) return (await room.open(title, prompt, room.cwd())) ? undefined : "failed";
          const block = await sessionWith(room.run, room.cwd(), title, prompt, locale);
          if (block === null) return "failed";
          working(env, there.map((i) => i.id), block, now());
          await show(block);
          return undefined;
        } finally { opening = false; }
      }
      const x = verb === "ml-round" ? undefined : look(env, now()).items.find((i) => i.id === id);
      if (x && verb === "ml-note") {
        if (!x.due || !note(env, { source: "mail", chat: x.address, where: x.who, title: x.what, day: x.due, from: { who: x.who, at: x.at, quote: x.subject } }, now())) return "gone";
        noted(env, id, now());
        return undefined;
      }
      if (x && (verb === "ml-open" || (verb === "ml-gmail" && gmail(x.account)))) {
        const cli = mail(), got = cli === null ? "failed" : await reopen(cli, x);
        if (typeof got === "string") return got;
        if (verb === "ml-open") { open = { id, text: got.text }; return undefined; }
        return got.message !== null && await browse("https://mail.google.com/mail/?authuser=" + encodeURIComponent(x.account) + "#search/" + encodeURIComponent("rfc822msgid:" + got.message.replace(/^<|>$/g, ""))) ? undefined : "failed";
      }
      if (verb !== "ml-round") return "gone";
      const s = look(env, now()), run = mail();
      if (s.run) return undefined;
      if (!running()) return no("service");
      if (run === null) return no("no_cli");
      const all = await accounts(run);
      if (!all.ok) { const { why, said } = unreadBy(all.error); return no(why, said); }
      if (all.value.length === 0) return no("no_account");
      const start = async () => { begin(env, all.value.map((a) => a.id), locale, now()); return undefined; };
      // Asked the first time, and again once there is a mailbox that the yes was not about.
      if (all.value.every((a) => s.agreed?.includes(a.id))) return start();
      return { name: "", detail: all.value.map((a) => a.email || a.id).join("\n"), do: start };
    },
  };
}
