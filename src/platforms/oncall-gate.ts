// What the user set for a chat also holds for a session that writes there with `shikigami wechat|dingtalk|slack|whatsapp send`: a pause,
// their own words a moment ago, and "show me first". Lark's groups have the same in lark/party/cli.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChatApp, Locale } from "../i18n.ts";
import { deniesAi, unmark } from "../mark.ts";
import { handedTo, platformDir, readState } from "../wake.ts";
import { answersIn, whoAmI } from "../wake-cli.ts";
import { mayBeLong, tooLong, USUAL_MS, usualTexts } from "./length.ts";
import { together } from "./reasons.ts";
import { shutWhy } from "./shut.ts";
import { before, freely } from "./sides.ts";
import { plainAt, plainAtNow, plainAtWhy } from "./plain-at.ts";
import { answering } from "../things.ts";
import { takeTexts } from "./take.ts";
import { commitmentHits } from "./lark/commitment.ts";
import { hold } from "./lark/oncall-ask.ts";
import { requestHits } from "./lark/request.ts";
import { atClock, untilText } from "./lark/away.ts";
import { awayAll, reviewed } from "./lark/know.ts";
import { Desk, home, receiverRunning } from "./lark/oncall.ts";
import { appOf, keyOf } from "./lark/people.ts";
import { REST_MS } from "./lark/routing.ts";
import { recordSent, textHash } from "./lark/sent-log.ts";
import type { ChatPlatform, CliRun } from "./types.ts";
import { splitChat } from "./wechat/accounts.ts";

/** Where a send command goes and what it says. No chat: only the person is known. */
export interface Goes { chat?: string; person?: string; name?: string; text: string }
type Read = (run: CliRun, kind: "send" | "reply", args: readonly string[]) => Promise<Goes>;
/** How each app's own flags are read. An app that on-call answers in and that is missing here does not compile. */
const GOES: Record<Exclude<ChatApp, "lark">, () => Promise<Read>> = {
  wechat: async () => (await import("./wechat/cli.ts")).goes,
  dingtalk: async () => (await import("./dingtalk/cli.ts")).goes,
  slack: async () => (await import("./slack/cli.ts")).goes,
  telegram: async () => (await import("./telegram/cli.ts")).goes,
  whatsapp: async () => (await import("./whatsapp/cli.ts")).goes,
};

/** Where a message with these flags would go. Nothing is sent. */
export const goesTo = async (app: keyof typeof GOES, ...a: Parameters<Read>): Promise<Goes> => (await GOES[app]())(...a);

const words: Record<Locale, { paused: string; rests: (until: string) => string; held: (id: string) => string; off: string; which: string; promise: (what: string) => string; request: (what: string) => string; denies: string; away: (name: string, until: string, keep: string) => string }> = {
  en: {
    request: (h) => "Not sent: this asks somebody for something or gives them work, in the user's name (" + h + "). First: can you find it yourself, decide it, or go on without it? Most of the time leaving the sentence out is enough. If only they can answer, run the same command with --need '<what you looked up, and why them>' before the --, and write it as a question. If the user told you in this session to send exactly this, use --now instead.",
    paused: "Not sent: the user paused everything. They start it again in the Shikigami app. If they told you in this session to send exactly this now, run the same command with --now before the --.",
    rests: (t) => "Not sent: the user wrote in this chat just now, so it is theirs until " + t + ". Look at what they said before you write. If they told you in this session to send exactly this now, run the same command with --now before the --.",
    held: (id) => "Not sent yet: the user wants to see messages to this chat first. It is with them now (" + id + "). The answer wakes you. After a yes, run exactly this command again. Go on with other work, and do not send it in another way.",
    off: "Not sent: the user wants to see messages to this chat first, and on-call is not running. Show it to them in this session.",
    promise: (w) => "Not sent: it promises something for the user (" + w + "). Say it without that, or ask them. If they agreed to exactly this in this session, run the same command with --now before the --.",
    denies: "Not sent: never deny that an AI is writing. Ask the user what to say.",
    which: "Not sent: the user paused some chats or wants to see some first, and it is not clear which chat this goes to. Give the chat by its id.",
    away: (n, u, c) => "Not sent: " + n + " is " + u + ". Leave them alone. Keep what can wait; the user is reminded on the day they are back: " + c + ". If the user told you in this session to send exactly this now, run the same command with --now before the --.",
  },
  zh: {
    request: (h) => "没发出去：这条在用户名下向别人要东西或派活（" + h + "）。先想能不能自己查到、自己定，或者先放着接着做，多数情况删掉这句就行。确实只有对方能答，就在同一条命令的 -- 前面加 --need '<自己查过什么，为什么问这个人>'，写成问句。用户在这个会话里让你原样发这一条，改用 --now。",
    paused: "没发出去：用户暂停了全部代答，在式神 App 里可以恢复。用户在这个会话里让你现在就发这一条，就在同一条命令的 -- 前面加 --now。",
    rests: (t) => "没发出去：用户刚在这个聊天里说了话，" + t + " 前由用户自己来。发之前先看用户说了什么。用户在这个会话里让你现在就发这一条，就在同一条命令的 -- 前面加 --now。",
    held: (id) => "还没发：发到这个聊天的消息，用户要先看。已经交给用户（" + id + "），答复会叫醒你。同意后原样再运行一次这条命令。先做别的，别换别的方式发。",
    off: "没发出去：发到这个聊天的消息，用户要先看，但值班没在运行。请在这个会话里给用户看。",
    promise: (w) => "没发出去：这句替用户答应了事情（" + w + "）。去掉再发，或者先问用户。用户在这个会话里同意了这一句，就在同一条命令的 -- 前面加 --now。",
    denies: "没发出去：不许否认是 AI 在写。先问用户怎么说。",
    which: "没发出去：用户暂停了一些聊天，或者有些聊天要先看，这条发给哪个聊天认不出来。请用聊天的编号指定。",
    away: (n, u, c) => "没发出去：" + n + " " + u + "，别去打扰。不急的事先记下，人回来那天会提醒用户：" + c + "。用户在这个会话里让你现在就发这一条，就在同一条命令的 -- 前面加 --now。",
  },
  ja: {
    request: (h) => "送信していません。ユーザーの名前で相手に何かを頼む内容です（" + h + "）。まず自分で調べるか決められないか、なくても進められないかを考えてください。たいていはその一文を外せば足ります。相手にしか答えられない場合は、同じコマンドの -- の前に --need '<調べたことと、この人に聞く理由>' を付け、質問の形で書いてください。このセッションでユーザーがこの文面のまま送るよう言った場合は、代わりに --now を付けてください。",
    paused: "送信していません。ユーザーがすべて一時停止しています。式神アプリで再開できます。このセッションで今すぐ送るよう言われた場合は、同じコマンドの -- の前に --now を付けてください。",
    rests: (t) => "送信していません。ユーザーが今このチャットで発言したため、" + t + " までは本人が対応します。書く前に内容を確認してください。このセッションで今すぐ送るよう言われた場合は、同じコマンドの -- の前に --now を付けてください。",
    held: (id) => "まだ送信していません。このチャットへのメッセージは先にユーザーが確認します（" + id + "）。返事があると起こされます。承認されたら同じコマンドをもう一度実行してください。別の方法では送らないでください。",
    off: "送信していません。このチャットへのメッセージは先にユーザーの確認が必要ですが、当番が動いていません。このセッションで見せてください。",
    promise: (w) => "送信していません。ユーザーに代わって約束する内容が含まれています（" + w + "）。その部分を外すか、先にユーザーに確認してください。このセッションでこの文面に同意を得ている場合は、同じコマンドの -- の前に --now を付けてください。",
    denies: "送信していません。AI が書いていることを否定してはいけません。どう答えるかユーザーに確認してください。",
    which: "送信していません。一時停止中、または先に確認するチャットがあり、宛先を特定できません。チャットの ID で指定してください。",
    away: (n, u, c) => "送信していません。" + n + " さんは" + u + "です。連絡しないでください。急がない用件は控えておくと、復帰日にユーザーへ知らせます: " + c + "。このセッションで今すぐ送るよう言われた場合は、同じコマンドの -- の前に --now を付けてください。",
  },
  es: {
    request: (h) => "No enviado: pide algo a alguien o le da trabajo en nombre del usuario (" + h + "). Primero: ¿puedes averiguarlo, decidirlo o seguir sin ello? Casi siempre basta con quitar esa frase. Si solo esa persona puede responder, repite el comando con --need '<qué miraste y por qué a ella>' antes de --, y escríbelo como pregunta. Si en esta sesión el usuario te dijo que envíes justo esto, usa --now.",
    paused: "No enviado: el usuario lo ha pausado todo. Puede reanudarlo en la app Shikigami. Si en esta sesión te dijo que lo envíes ya, repite el comando con --now antes de --.",
    rests: (t) => "No enviado: el usuario acaba de escribir en este chat y lo lleva él hasta las " + t + ". Mira qué dijo antes de escribir. Si en esta sesión te dijo que lo envíes ya, repite el comando con --now antes de --.",
    held: (id) => "Aún no enviado: el usuario quiere ver antes los mensajes a este chat. Ya lo tiene (" + id + "). Su respuesta te despierta. Tras un sí, repite exactamente este comando. No lo envíes de otra forma.",
    off: "No enviado: el usuario quiere ver antes los mensajes a este chat y la guardia no está en marcha. Enséñaselo en esta sesión.",
    promise: (w) => "No enviado: promete algo en nombre del usuario (" + w + "). Dilo sin eso o pregúntale antes. Si en esta sesión aceptó justo esto, repite el comando con --now antes de --.",
    denies: "No enviado: nunca niegues que escribe una IA. Pregunta al usuario qué decir.",
    which: "No enviado: hay chats en pausa o que el usuario quiere ver antes, y no está claro a cuál va este. Indica el chat por su id.",
    away: (n, u, c) => "No enviado: " + n + " está " + u + ". No le molestes. Guarda lo que pueda esperar; el día que vuelva se le recuerda al usuario: " + c + ". Si en esta sesión te dijo que lo envíes ya, repite el comando con --now antes de --.",
  },
};

/** What sessions wrote through here, so that it is not taken for the user's own words. */
const wrotePath = (env: NodeJS.ProcessEnv, app: string) => join(platformDir(env, app), "wrote.json");
function wrote(env: NodeJS.ProcessEnv, app: string): string[] {
  try { const x: unknown = JSON.parse(readFileSync(wrotePath(env, app), "utf8")); return Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []; } catch { return []; }
}
const print = (text: string) => textHash(text.replace(/\s+/g, ""));
/** Did a session write this through here? */
export const wroteHere = (env: NodeJS.ProcessEnv, app: string, text: string): boolean => wrote(env, app).includes(print(text));
function noteWrote(env: NodeJS.ProcessEnv, app: string, text: string): void {
  mkdirSync(platformDir(env, app), { recursive: true, mode: 0o700 });
  writeFileSync(wrotePath(env, app), JSON.stringify([print(text), ...wrote(env, app)].slice(0, 50)), { mode: 0o600 });
}

/** Under the user's account it looks like their own word: the daily report tells it apart by this. */
export const sessionSent = (app: ChatApp, sent: { id: string; chat: string; direct?: true }, env: NodeJS.ProcessEnv): void => recordSent(env, { ids: [sent.id], ...(sent.direct ? { to: app + ":" + sent.chat } : {}) });

/** When the user last wrote there themselves, within the time a chat stays theirs. */
async function spoke(P: ChatPlatform, run: CliRun, me: readonly string[], chat: string, ours: (id: string, text: string) => boolean, env: NodeJS.ProcessEnv, now: number): Promise<number | undefined> {
  const r = await P.source(run).listChat("user", chat, new Date(now - REST_MS).toISOString());
  if (!r.ok) return undefined; // then the send fails by itself, or it goes out as it did before
  const known = new Set(wrote(env, P.id));
  const own = r.value.messages.filter((m) => m.sender?.id !== undefined && me.includes(m.sender.id) && m.deleted !== true && m.msg_type !== "system");
  const at = own.filter((m) => { const text = String(m.content ?? ""); return unmark(text) === text && !known.has(print(text)) && !ours(String(m.message_id), text); }).map((m) => Number((m as { time?: number }).time ?? m.message_position)).filter((t) => t > now - REST_MS);
  return at.length > 0 ? Math.max(...at) : undefined;
}

/** Do they write there themselves, although they are on leave? Then they may be answered. */
async function writes(g: Gate, chat: string, id: string, since: number): Promise<boolean> {
  const r = await g.P.source(g.run).listChat("user", chat, new Date(since).toISOString());
  return r.ok && r.value.messages.some((m) => m.sender?.id === id && m.deleted !== true && Number((m as { time?: number }).time ?? m.message_position) >= since);
}

export interface Gate { P: ChatPlatform; lang: Locale; run: CliRun; kind: "send" | "reply"; args: readonly string[]; owner: string; me: () => Promise<readonly string[]>; now?: boolean; /** Why somebody else has to be asked for something. */ need?: string; /** Of two accounts the one that is not the first. */ account?: string; /** The addresses of the session that runs this. */ self?: (env: NodeJS.ProcessEnv) => string[]; /** Why it has to wait its turn (queue.ts), asked once nothing else is in the way. */ turn?: (to: Goes) => Promise<string | undefined> }
/** Why this may not go out now; undefined: it may. */
export async function gate(g: Gate, env: NodeJS.ProcessEnv = process.env, main: () => Desk = () => new Desk(), running: () => boolean = receiverRunning, at = Date.now()): Promise<string | undefined> {
  const no = await check(g, env, main, running, at);
  if (typeof no === "string") return no;
  if (g.turn !== undefined && Object.hasOwn(GOES, g.P.id) && !g.args.includes("--dry-run")) {
    const { queue, things } = readState(env, g.P);
    const waits = queue?.length || Object.keys(things ?? {}).length > 0 ? await g.turn(await (await GOES[g.P.id as keyof typeof GOES]())(g.run, g.kind, g.args)) : undefined;
    if (waits !== undefined) return waits;
  }
  // The user's yes counts once, so it is used up only when the message really goes out.
  return no?.();
}
async function check(g: Gate, env: NodeJS.ProcessEnv, main: () => Desk, running: () => boolean, at: number): Promise<string | undefined | (() => Promise<string | undefined>)> {
  const app = g.P.id as keyof typeof GOES, mine = g.account ?? "", dir = join(home(), mine ? app + "~" + mine : app), w = words[g.lang];
  if (!Object.hasOwn(GOES, app) || g.args.includes("--dry-run")) return undefined;
  // Another session answers that message. That holds without on-call too, and also for one sent with --now.
  let where: Goes | undefined;
  // Switched off by the user: nothing gets by that, not --now and not a session that had the chat.
  const shut = await shutWhy(env, app, async () => (where = await (await GOES[app]())(g.run, g.kind, g.args)), g.lang);
  if (shut !== undefined) return shut;
  const state = readState(env, g.P), answers = g.kind === "reply" ? answersIn(g.args) : undefined, other = answering(state, answers, at), wholes = state.watches.filter((x) => x.sole !== undefined && x.expires > at);
  if (other !== undefined && !(g.self ?? whoAmI)(env).includes(other.toLowerCase())) return takeTexts(g.lang).answering(other, answers!);
  // What has to be written anew. Whoever is told of one of these is told of all.
  const text: (string | undefined)[] = [];
  if (wholes.length > 0) {
    where ??= await (await GOES[app]())(g.run, g.kind, g.args);
    const { chat, person } = where;
    // Having the whole chat gives no more rights: what on-call may not say there, no session may.
    if (wholes.some((x) => (chat !== undefined ? x.chat === chat : person !== undefined ? x.sole!.peer === person : x.sole!.group !== true))) {
      if (deniesAi(where.text)) return w.denies;
      const hits = g.now ? [] : commitmentHits(where.text);
      if (hits.length > 0) text.push(w.promise(hits.join(", ")));
    }
  }
  // Looked up only when there is an @ at all. A chat that is not known counts as a group: without the @ it can go out anyway.
  if (!g.now && !g.args.some((a) => /^--mention(?:=|$)/.test(a)) && g.args.some((a) => plainAt(app, a) !== undefined)) {
    where ??= await (await GOES[app]())(g.run, g.kind, g.args);
    const at = plainAt(app, where.text);
    if (at !== undefined && where.person === undefined) {
      const mode = where.chat === undefined ? undefined : await g.P.source(g.run).chatMode("user", where.chat);
      if (!(mode?.ok && mode.value === "p2p")) text.push(plainAtWhy[g.lang](at) + plainAtNow[g.lang]);
    }
  }
  // Asking others for something needs a reason, also where on-call was never set up. The words are in the arguments, or in a file they name.
  const asks = (text: string) => { const hits = g.now || (g.need?.trim().length ?? 0) >= 8 ? [] : requestHits(text); return hits.length > 0 ? w.request(hits.join(", ")) : undefined; };
  const early = asks(where?.text ?? g.args.join("\n"));
  const long = async (to: Goes, ours?: (id: string, text: string) => boolean) => {
    if (g.now || to.chat === undefined || !mayBeLong(to.text, env)) return undefined;
    const r = await g.P.source(g.run).listChat("user", to.chat, new Date(at - USUAL_MS).toISOString()), known = new Set(wrote(env, app));
    if (!r.ok) return undefined; // then the send fails by itself, or it goes out as it did before
    const { own, others } = usualTexts(r.value.messages, await g.me(), env, (id, text) => known.has(print(text)) || ours?.(id, text) === true);
    // Of a group this is no person that anybody has set something for.
    return tooLong({ env, app, chat: to.chat, person: keyOf(app, to.person ?? to.chat), text: to.text, lang: g.lang, own: own.slice(-20), others: others.slice(-20) }, at);
  };
  const plain = async () => (g.args.some((a) => mayBeLong(a, env)) ? long(where ??= await (await GOES[app]())(g.run, g.kind, g.args)) : undefined);
  const said = async () => together([...text, early, await plain()], g.lang);
  if (!existsSync(join(dir, "desk.sqlite"))) return said();
  const desk = new Desk(undefined, dir);
  try {
    const p = desk.plan();
    if (!p) return await said();
    const first = reviewed(desk), stopped = (desk.get("paused") ?? null) !== null;
    const to = where ?? await (await GOES[app]())(g.run, g.kind, g.args), asked = early ?? asks(to.text);
    // Why nobody may write there now, if so. What is wrong with the text is said along with it: it would be told next.
    let hint: string | undefined, closed: string | undefined;
    const no = async (much?: () => Promise<string | undefined>) => together([closed, ...text, asked, await much?.()], g.lang);
    const known = [...Object.values(p.targets), ...desk.rooms().map((r) => r.target)], chat = to.chat ?? known.find((t) => to.person !== undefined && t.peer === to.person)?.chat;
    const resting = g.now ? [] : awayAll(env).filter((l) => appOf(l.who) === app && (app !== "wechat" || splitChat(l.who.slice(app.length + 1)).account === mine)), who = [to.person, known.find((t) => t.chat === chat && t.scope === "person")?.peer, chat];
    for (const l of resting) {
      const id = l.who.slice(app.length + 1);
      if (!(who.includes(id) || g.args.some((a) => a.includes(mine ? splitChat(id).chat : id))) || (chat !== undefined && (await writes(g, chat, id, Math.max(atClock(l.from), at - 86_400_000))))) continue;
      closed = w.away(l.name, untilText(l, g.lang), "shikigami " + app + " oncall away '" + l.name.replace(/'/g, "") + "' later '…'");
      break;
    }
    if (chat === undefined) {
      if (first.length > 0 || (!g.now && stopped)) closed ??= w.which;
      const why = await no();
      if (why !== undefined) return why;
    } else {
      if (!g.now && stopped) closed ??= w.paused;
      // The user left the group to on-call, or the session should know that on-call answers there.
      const side = before(app, chat, () => (g.self ?? whoAmI)(env), state, g.lang, "--now", at, (_a, _c, use) => use(desk));
      if (side.no !== undefined && !g.now) closed ??= side.no;
      hint = side.hint;
      const texts = new Set(desk.get<string[] | null>("ours") ?? []), ids = new Set((desk.get<{ id: string }[] | null>("sent") ?? []).map((x) => x.id));
      const ours = (id: string, text: string) => ids.has(id) || texts.has(String(Bun.hash(text.replace(/\s+/g, ""))));
      const last = g.now || closed !== undefined ? undefined : await spoke(g.P, g.run, await g.me(), chat, ours, env, at);
      if (last !== undefined) closed = w.rests(new Date(last + REST_MS).toTimeString().slice(0, 5));
      const why = await no(() => long({ ...to, chat, person: to.person ?? known.find((t) => t.chat === chat)?.peer }, ours));
      if (why !== undefined) return why;
      // In a trial nothing goes out unseen, also from a session that has the whole chat. One that nobody ever ended or chose does not count.
      if (first.includes(chat) || (desk.trial() && desk.get("untried") !== true && handedTo(state, chat, at) !== undefined && !freely(desk, state, chat, at))) {
        if (!running()) return w.off;
        const title = known.find((t) => t.chat === chat)?.name || to.name || chat;
        return async () => {
          const got = await hold(main(), g.owner, { chat, title, text: to.text }, at);
          if (got !== "go") return w.held(got.id);
          noteWrote(env, g.P.id, to.text);
          return undefined;
        };
      }
    }
    return async () => { noteWrote(env, g.P.id, to.text); if (hint !== undefined) console.error("shikigami " + app + ": " + hint); return undefined; };
  } finally { desk.db.close(); }
}
