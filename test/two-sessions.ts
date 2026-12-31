// One person, the sessions of two projects and one direct chat, in each chat app, with made-up messages. For things.test.ts and queue.test.ts.
import { afterEach, beforeEach, setSystemTime } from "bun:test";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { wakeMessages } from "../src/i18n-wake.ts";
import type { ChatApp } from "../src/i18n.ts";
import { chatPlatform } from "../src/platforms/index.ts";
import { take, type TakeDeps } from "../src/platforms/take.ts";
import type { ChatPlatform, Message } from "../src/platforms/types.ts";
import { chatView, heirLine, othersLine } from "../src/things.ts";
import { codeStamp } from "../src/wake-cli.ts";
import { pollerPath, pollOnce, readState, registerWatch, type Delivered } from "../src/wake.ts";
import { tempDir } from "./tmp";

export const NOON = new Date(2026, 11, 29, 12).getTime(), MIN = 60_000, HOUR = 60 * MIN, ME = "me0001", KIM = "kim0001";
/** One works on the shop, the other on the timetable. */
export const SHOP = "claude-aaaa0001", TIMES = "claude-bbbb0002";
export const IDS: Record<ChatApp, [string, (n: number) => string]> = {
  lark: ["oc_direct001", (n) => "om_said" + (1000 + n)], wechat: ["wxid_zhou1", (n) => String(1000000000 + n)], dingtalk: ["cidZhou0123456789==", (n) => "msg000" + (1000 + n)],
  slack: ["D0123ABCD", (n) => "D0123ABCD/1712345678." + (100000 + n)], telegram: ["700000001", (n) => "700000001/" + n], whatsapp: ["15550100001@s.whatsapp.net", (n) => "15550100001@s.whatsapp.net/3EB0A1" + (1000 + n)],
};
export const APPS = Object.keys(IDS) as ChatApp[], QUOTES = APPS.filter((a) => a !== "wechat");
export const old = { ...process.env }, no = async (): Promise<never> => { throw Error("The app was called"); };
export let app: ChatApp, CHAT = "", P: ChatPlatform, rows: Message[], n: number, woken: { owner: string; text: string }[], codes: Delivered[];
/** Does on-call answer in this chat? */
export const oncall = { on: false };
export const reset = () => { oncall.on = false; setSystemTime(NOON); process.env.OCS_HOME = tempDir("things-ocs-"); process.env.SHIKIGAMI_HOME = tempDir("things-home-"); rows = []; woken = []; codes = []; n = 0; };
export const restore = () => { setSystemTime(); for (const k of ["OCS_HOME", "SHIKIGAMI_HOME", "PATH"]) if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; };
/** Both, around every test of the file that calls this. */
export const around = () => { beforeEach(reset); afterEach(restore); };
export function start(which: ChatApp): void {
  app = which; CHAT = IDS[app][0];
  P = { ...chatPlatform(app), source: () => ({ lookup: async (_a, ids) => ({ ok: true, value: rows.filter((m) => ids.includes(m.message_id!)) }), chatMode: async () => ({ ok: true, value: "p2p" }),
    listChat: async (_a, _c, from) => ({ ok: true, value: { messages: rows.filter((m) => m.time! >= Date.parse(from)), hasMore: false } }), listThread: async () => ({ ok: true, value: [] }) }) };
}
export const add = (by: string, content: string, reply_to: string | null = null) => { const id = IDS[app][1](++n); rows.push({ chat_id: CHAT, message_id: id, msg_type: "text", content, create_time: String(Date.now()), time: Date.now(), message_position: n, sender: { id: by, name: by === KIM ? "Kim" : "Me", sender_type: "user" }, reply_to, thread_id: null }); return id; };
/** What `send` and `reply` do once the message is out. */
export const send = (owner: string, text: string, work = "", answers?: string) => { const id = add(ME, text, answers ?? null); registerWatch({ id, chat: CHAT, as: "user", owner, ttlMs: 24 * HOUR, chatWide: false, position: n, sent: true, said: { text, work, answers } }, process.env, Date.now(), P); return id; };
export const live = new Map([SHOP, TIMES].map((x) => [x, x])), deliver = async (owner: string, text: string): Promise<Delivered> => { woken.push({ owner, text }); return codes.shift() ?? 0; };
const NAME = { en: "App", zh: "App", ja: "App", es: "App" }, NONE = { en: "", zh: "", ja: "", es: "" };
/** One round. Who was woken by it. */
export const poll = async (ms = MIN) => {
  setSystemTime(Date.now() + ms);
  const from = woken.length;
  await pollOnce({ env: process.env, platform: P, run: no, now: Date.now, log: () => {}, selfIds: { user: ME }, deliver, roster: async () => live, oncall: () => oncall.on,
    text: { ...wakeMessages("en", { id: app, name: NAME, cli: "x", install: NONE, login: NONE, idHint: NONE, passThrough: "" } as never), others: (t: never, id: string) => othersLine(app, t, id, false), heir: (gone: string, chat: string, t: never) => heirLine(app, gone, chat, t, false) } as never });
  return woken.slice(from).map((w) => w.owner);
};
export const state = () => readState(process.env, P), view = () => chatView(state(), app, CHAT);
export const as = (me: string): TakeDeps & { said: string[] } => { const said: string[] = []; return { env: process.env, P, lang: "en", run: no, self: async () => [ME], me: me ? [me] : [], live: async () => live, deliver, find: async () => undefined, say: (x) => { said.push(x); }, said }; };
export const host = (owner: string) => take(as(owner), CHAT).then(() => { woken.length = 0; });

/** For whole commands: an ocs that says who runs them and takes every message, and a poller that seems to run, so that none is started. */
export function onPath(me: string): void {
  const bin = tempDir("ocs-bin-"), ocs = join(bin, "ocs"), poller = pollerPath(process.env, app);
  writeFileSync(ocs, "#!/bin/sh\n[ \"$1\" = whoami ] && echo '{\"id\":\"" + me + "\",\"name\":\"one\"}'\n[ \"$1\" = dm ] && echo \"$@\" >> '" + join(bin, "told") + "'\nexit 0\n"); chmodSync(ocs, 0o755);
  told = () => { try { return readFileSync(join(bin, "told"), "utf8"); } catch { return ""; } };
  process.env.PATH = bin + ":" + old.PATH;
  mkdirSync(dirname(poller), { recursive: true });
  writeFileSync(poller, JSON.stringify({ pid: process.pid, interval: 5, started: Date.now(), lastPoll: Date.now(), code: codeStamp() }));
}
export let told = () => "";
