// What the desks beside Lark do alike when something goes wrong: nobody is left to believe that all is well.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { APPS, type ChatApp, type Locale } from "../i18n.ts";
import type { RoundContext, WakeCli } from "../wake-cli.ts";
import { liveAddresses, spawnerOf, whoAmI } from "../wake-cli.ts";
import { readState, updateState, type WakeState } from "../wake.ts";
import { DINGTALK_CHAT } from "./dingtalk/chat.ts";
import { endWhole, handed } from "./lark/absent-holder.ts";
import { dropThings } from "../things.ts";
import { permitted } from "./lark/oncall-policy.ts";
import { asks, TROUBLE } from "./urgent.ts";
import { clear, tell } from "./lark/notify.ts";
import { tellOrphans } from "./lark/orphans.ts";
import { Desk, home } from "./lark/oncall.ts";
import type { ChatPlatform } from "./types.ts";
import { SLACK_CHAT } from "./slack/chat.ts";
import { TELEGRAM_CHAT } from "./telegram/chat.ts";
import { splitChat } from "./wechat/accounts.ts";
import { accountsOf, WECHAT_CHAT } from "./wechat/chat.ts";
import { shutIn } from "./shut.ts";
import { takeCommand, takenRound } from "./take.ts";
import { WHATSAPP_CHAT } from "./whatsapp/chat.ts";

type Side = Exclude<ChatApp, "lark">;
/** Where each app keeps who waits for an answer. */
export const CHATS: Record<Side, ChatPlatform> = { wechat: WECHAT_CHAT, dingtalk: DINGTALK_CHAT, slack: SLACK_CHAT, telegram: TELEGRAM_CHAT, whatsapp: WHATSAPP_CHAT };

/** An app that could not be read for this long is said, once until it works again. */
export const TROUBLE_MS = 10 * 60_000;
const trouble: Record<Locale, (app: string, minutes: number, why: string) => string> = {
  en: (a, n, why) => a + " could not be read for " + n + " min, so nobody answers there for you now. Reason: " + why,
  zh: (a, n, why) => a + "已经 " + n + " 分钟读不到消息，这段时间没人替你回。原因：" + why,
  ja: (a, n, why) => a + " のメッセージを " + n + " 分間読めていません。その間は代わりに返信できません。原因: " + why,
  es: (a, n, why) => "No se puede leer " + a + " desde hace " + n + " min, así que ahora nadie responde por ti ahí. Motivo: " + why,
};
/** Said through the main desk, like a lost sign-in, and taken back the same way: when "asked-login" is gone. */
export function sayTrouble(desk: Desk & { app: Side }, main: Desk, since: number, lang: Locale, now = Date.now()): void {
  const why = desk.get<string | null>("error");
  if (!why || desk.get("asked-login") || now - since < TROUBLE_MS) return;
  desk.set("asked-login", true);
  main.set("alert:" + desk.app + ":" + (desk.acct ? desk.acct + "~" : "") + "login", { text: trouble[lang](desk.called(lang), Math.round((now - since) / 60_000), why), name: desk.called(lang), id: randomUUID(), owner: main.me() });
}

/** Where on-call keeps the things of the account that a chat belongs to. */
export const sideDir = (app: Side, chat: string): string => { const { account } = app === "wechat" ? splitChat(chat) : { account: "" }; return join(home(), account ? app + "~" + account : app); };

/** Without the watches whose session is closed while somebody's answer lies unread: on-call may see to those chats. */
export function withoutClosed(s: WakeState): WakeState {
  const lost = (chat: string, owner: string) => { const x = s.orphans?.[chat]; return x !== undefined && x.owner === owner && x.items.length > 0; };
  return s.orphans === undefined ? s : { ...s, watches: s.watches.filter((w) => !lost(w.chat, w.owner)) };
}
/** Nobody waits for an answer in this chat any more. */
export const stopWaiting = (app: Side, chat: string, env: NodeJS.ProcessEnv = process.env): boolean =>
  updateState(env, CHATS[app], (s) => {
    const n = s.watches.length, whole = handed(s).find((w) => w.chat === chat);
    // Its session hears that the chat is the user's again.
    if (whole !== undefined) endWhole(s, whole);
    dropThings(s, chat);
    s.watches = s.watches.filter((w) => w.chat !== chat); return s.watches.length < n; });

/** The session that had a whole chat is closed, and so is the one that gave it the chat. */
const unseenWhole: Record<Locale, (app: string, name: string, n: number, owner: string) => { title: string; text: string }> = {
  en: (a, name, n, owner) => ({ title: "Nobody has seen what came from " + name, text: "⚠️ " + n + " message(s) in your " + a + " chat with " + name + " have been seen by nobody. The session that had the chat (" + owner + ") is closed. Answer yourself, or tell another session to take over the chat." }),
  zh: (a, name, n, owner) => ({ title: name + " 的消息没人看", text: "⚠️ " + a + "里和 " + name + " 的聊天有 " + n + " 条消息没人看。接手这个聊天的会话（" + owner + "）已经关了。你可以自己回，或者让别的会话接手这个聊天。" }),
  ja: (a, name, n, owner) => ({ title: name + " さんのメッセージが未確認です", text: "⚠️ " + a + " の " + name + " さんとのチャットに、誰も見ていないメッセージが " + n + " 件あります。このチャットを担当していたセッション（" + owner + "）は閉じています。ご自身で返信するか、別のセッションに引き継いでください。" }),
  es: (a, name, n, owner) => ({ title: "Nadie ha visto los mensajes de " + name, text: "⚠️ Nadie ha visto " + n + " mensaje(s) de tu chat de " + a + " con " + name + ". La sesión que llevaba el chat (" + owner + ") está cerrada. Responde tú o pide a otra sesión que se haga cargo del chat." }),
};
const wholeId = (app: Side, chat: string) => "whole:" + app + ":" + chat;
/** Since when on-call answers in this chat, as its desk says. */
export function coveredSince(side: Desk | undefined, chat: string, group: boolean): number | undefined {
  const p = side?.plan() as ReturnType<Desk["plan"]> | undefined;
  if (!side || !p || side.trial() || !permitted(p, { chat, scope: group ? "group" : "person", name: "", since: 0 })) return undefined;
  return p.targets[chat]?.since ?? p.allSince;
}
/** Chats that sessions have, looked at in every round. The user's desks are opened only when something has to be told. */
async function wholeRound(app: Side, lang: Locale, c: RoundContext): Promise<void> {
  const P = CHATS[app], sides = new Map<string, Desk | undefined>();
  const open = (chat: string) => { const dir = sideDir(app, chat); if (!sides.has(dir)) sides.set(dir, existsSync(join(dir, "desk.sqlite")) ? new Desk(undefined, dir) : undefined); return sides.get(dir); };
  const main = async <T>(use: (d: Desk) => T | Promise<T>): Promise<T | undefined> => { if (!existsSync(join(home(), "desk.sqlite"))) return undefined; const d = new Desk(); try { return d.isSetUp() || d.plan() ? await use(d) : undefined; } finally { d.db.close(); } };
  try {
    await takenRound(c, P, lang, (need) => liveAddresses(c.env, undefined, undefined, { need, sure: true }), {
      covers: (state, chat) => coveredSince(open(chat), chat, handed(state).find((w) => w.chat === chat)?.sole.group === true),
      tellUser: async (chat, name, ids) => {
        const w = handed(readState(c.env, P)).find((x) => x.chat === chat), said = unseenWhole[lang](APPS[app][lang], name, ids.length, w?.owner ?? "");
        // More came since: it is said anew.
        return await main(async (d) => { clear(d, wholeId(app, chat)); await tell(d, said.text, { id: wholeId(app, chat), tier: "fault", title: said.title, group: "chat:" + chat, open: { chat, app } }); return true; }).catch((e) => { c.log("whole chat: " + String(e)); return undefined; }) === true;
      },
    });
    const over = handed(readState(c.env, P)).filter((w) => w.sole.told !== undefined && (w.sole.gone === undefined || !w.sole.waiting?.some((x) => x.done !== true)));
    if (over.length > 0) {
      await main((d) => { for (const w of over) clear(d, wholeId(app, w.chat)); });
      updateState(c.env, P, (s) => { for (const w of handed(s)) if (over.some((x) => x.chat === w.chat)) delete w.sole.told; });
    }
  } finally { for (const side of sides.values()) side?.db.close(); }
}
/** The one chat that has this name, asked of the app. */
async function named(app: Side, name: string) {
  const make = { wechat: async () => (await import("./oncall-wechat.ts")).wechatDesks(), dingtalk: async () => (await import("./oncall-dingtalk.ts")).dingtalkDesk(), slack: async () => (await import("./oncall-slack.ts")).slackDesk(),
    telegram: async () => (await import("./oncall-telegram.ts")).telegramDesk(), whatsapp: async () => (await import("./oncall-whatsapp.ts")).whatsappDesk() }[app];
  const desks: Desk[] = [await make() ?? []].flat(), hits = [];
  try {
    for (const d of desks) for (const scope of ["person", "group"] as const) {
      // Only asks: nothing is set up by looking for a name.
      const api = d.api as { owner: string; begin?: (owner: string) => void }, me = d.api.identity();
      if (api.begin) api.begin(me); else api.owner = me;
      const t = await d.api.resolve(scope, name).catch(() => undefined);
      if (t !== undefined) hits.push({ chat: t.chat, name: t.name, ...(t.peer !== undefined ? { peer: t.peer } : {}), ...(t.scope === "group" ? { group: true as const } : {}) });
    }
  } finally { for (const d of desks) d.db.close(); }
  return hits.length === 1 ? hits[0] : undefined;
}

/** For the wake commands of these apps: whose session is closed, and the user told where nobody took over. */
export const closedSessions = (app: Side, lang: Locale, self: WakeCli["selfIds"]): Pick<WakeCli, "roster" | "spawner" | "round" | "whole" | "shut" | "patient" | "oncall"> => ({
  oncall: async () => { const { oncallAnswers } = await import("./host.ts"); return (state, chat, m) => oncallAnswers(app, state, chat, m); },
  // While its session is at work, what comes in a chat it has waits for the end of the turn and comes in one wake. In a direct chat a question or trouble goes out at once, as in Lark.
  patient: (m, w) => { const said = m.content ?? ""; return w.sole !== undefined && (w.sole.all === true || (!asks(said) && !TROUBLE.test(said))); },
  shut: (chat, env) => shutIn(env, app, { chat }, lang),
  whole: async (c) => {
    const { sub, rest, run, env, deliver, ...o } = c;
    let me: readonly string[] | undefined;
    await takeCommand({ env, P: CHATS[app], lang, run, deliver, me: whoAmI(env), self: async () => (me ??= [(await self(run)).user ?? []].flat()), live: () => liveAddresses(env), find: (name) => named(app, name), say: (line) => console.log(line),
      ...(app === "wechat" ? { first: async () => (await accountsOf(run)).first?.id ?? "" } : {}) }, sub, rest, o);
  },
  roster: (env, need) => liveAddresses(env, undefined, undefined, { need, sure: true }),
  spawner: spawnerOf,
  round: async (c: RoundContext) => {
    const s = readState(c.env, CHATS[app]);
    if (handed(s).length > 0 || (s.tell ?? []).length > 0) await wholeRound(app, lang, c);
    // Where on-call was never set up nobody could be told: `status` lists it.
    if (existsSync(join(home(), "desk.sqlite")) && Object.keys(readState(c.env, CHATS[app]).orphans ?? {}).length > 0) {
      const main = new Desk();
      try {
        const sides = new Map<string, Desk | undefined>(), open = (chat: string) => { const dir = sideDir(app, chat); if (!sides.has(dir)) sides.set(dir, existsSync(join(dir, "desk.sqlite")) ? new Desk(undefined, dir) : undefined); return sides.get(dir); };
        try {
          const name = (chat: string) => { const side = open(chat); return side?.plan()?.targets[chat]?.name ?? side?.rooms().find((r) => r.target.chat === chat)?.target.name ?? null; };
          if (main.isSetUp()) await tellOrphans(c.env, lang, Date.now(), { at: { app, P: CHATS[app] }, tell: (text, about) => tell(main, text, about), clear: (id) => clear(main, id), title: async (chat) => name(chat), log: c.log });
        } finally { for (const side of sides.values()) side?.db.close(); }
      } finally { main.db.close(); }
    }
    return { errors: [], active: false, delivered: 0 };
  },
});
