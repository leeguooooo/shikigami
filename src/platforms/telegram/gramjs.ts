// The Telegram "CLI": operations on your own account through GramJS (MTProto), printed as JSON for chat.ts.
//
// The session (api id, api hash and the session string) lives in one file, ~/.config/shikigami/telegram.json,
// mode 600, written by `shikigami telegram login`. It is a full login to your account: it is never printed,
// logged or passed on a command line. GramJS is loaded only here, on first use.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { CliResult, CliRun } from "../types.ts";
import type { TelegramRow } from "./chat.ts";

interface SessionFile { apiId: number; apiHash: string; session: string }

export function telegramSessionPath(env: NodeJS.ProcessEnv = process.env, mustExist = true): string | null {
  const explicit = env.OCS_TELEGRAM_SESSION_FILE;
  const path = typeof explicit === "string" && explicit !== "" ? explicit : join(env.HOME || homedir(), ".config", "shikigami", "telegram.json");
  return !mustExist || existsSync(path) ? path : null;
}

function readSession(path: string): SessionFile | null {
  try {
    const v = JSON.parse(readFileSync(path, "utf8")) as Partial<SessionFile>;
    if (typeof v.apiId === "number" && typeof v.apiHash === "string" && typeof v.session === "string" && v.session !== "") return v as SessionFile;
  } catch { /* below */ }
  return null;
}

function writeSession(path: string, value: SessionFile) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, JSON.stringify(value) + "\n", { mode: 0o600 });
  chmodSync(path, 0o600);
}

// One connected client per session file for the life of the process (the poller keeps it between rounds).
type Client = import("telegram").TelegramClient;
const clients = new Map<string, Promise<Client>>();
const dialogsLoaded = new WeakSet<Client>();

async function newClient(session: string, apiId: number, apiHash: string): Promise<Client> {
  const { TelegramClient } = await import("telegram");
  const { StringSession } = await import("telegram/sessions/index.js");
  const { Logger, LogLevel } = await import("telegram/extensions/Logger.js");
  return new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: 3, baseLogger: new Logger(LogLevel.NONE) });
}

async function client(path: string): Promise<Client> {
  let c = clients.get(path);
  if (c === undefined) {
    c = (async () => {
      const s = readSession(path);
      if (s === null) throw Object.assign(new Error("no Telegram session in " + path), { errorMessage: "not_authed" });
      let tg: Client;
      try { tg = await newClient(s.session, s.apiId, s.apiHash); } catch (error) {
        throw Object.assign(new Error("the Telegram session in " + path + " is unreadable: " + (error instanceof Error ? error.message : String(error))), { errorMessage: "session_invalid" });
      }
      try { await tg.connect(); } catch (error) {
        // Nothing was sent yet: say so, so a send is not reported as possibly delivered.
        throw Object.assign(new Error("could not connect to Telegram: " + (error instanceof Error ? error.message : String(error))), { errorMessage: (error as { errorMessage?: string }).errorMessage ?? "connect_failed" });
      }
      if (!(await tg.checkAuthorization())) throw Object.assign(new Error("the Telegram session is signed out"), { errorMessage: "AUTH_KEY_UNREGISTERED" });
      return tg;
    })();
    clients.set(path, c);
    c.catch(() => clients.delete(path));
  }
  return c;
}

/** Close every client so a one-shot command can exit (GramJS keeps its socket and timers alive). */
export async function closeTelegram(): Promise<void> {
  const all = [...clients.values()];
  clients.clear();
  await Promise.all(all.map(async (c) => { try { await (await c).destroy(); } catch { /* already gone */ } }));
}

/**
 * A marked peer id as something GramJS can send to. A session string carries no access hashes, so the first
 * unknown peer loads the dialog list once; that fills GramJS' entity cache for every chat you are in.
 */
async function peer(tg: Client, chat: string) {
  const id = /^-?\d+$/.test(chat) ? Number(chat) : chat;
  try { return await tg.getInputEntity(id); } catch (error) {
    if (dialogsLoaded.has(tg)) throw error;
    dialogsLoaded.add(tg);
    await tg.getDialogs({ limit: 1000 });
    return await tg.getInputEntity(id);
  }
}

interface GramMessage {
  id: number; date?: number; message?: string; out?: boolean; className?: string;
  senderId?: { toString(): string } | null;
  sender?: { firstName?: string | null; lastName?: string | null; username?: string | null; title?: string | null; bot?: boolean | null } | null;
  replyTo?: { replyToMsgId?: number | null; forumTopic?: boolean | null; replyToTopId?: number | null } | null;
}

/** One GramJS message as a row. In a forum topic every message points at the topic's first message; that is not a quote. */
export function rowFromGram(m: GramMessage): TelegramRow {
  const s = m.sender ?? null;
  const name = s === null ? undefined : [[s.firstName, s.lastName].filter(Boolean).join(" "), s.title, s.username].find((v) => typeof v === "string" && v !== "") ?? undefined;
  const r = m.replyTo ?? null;
  const topicRoot = r !== null && r.forumTopic === true && (r.replyToTopId === undefined || r.replyToTopId === null);
  return {
    id: m.id,
    date: m.date ?? 0,
    text: m.message ?? "",
    out: m.out === true,
    sender: { id: m.senderId ? m.senderId.toString() : undefined, name, bot: s?.bot === true },
    reply_to: r !== null && !topicRoot && typeof r.replyToMsgId === "number" ? r.replyToMsgId : null,
    service: m.className === "MessageService",
  };
}

const only = (list: unknown[]) => list.filter((m): m is GramMessage => typeof m === "object" && m !== null && typeof (m as GramMessage).id === "number" && (m as GramMessage).className !== "MessageEmpty");

/** The operations chat.ts and cli.ts ask for. Each prints one JSON object. */
async function operate(tg: Client, args: string[]): Promise<unknown> {
  const [op, chat = "", ...rest] = args;
  switch (op) {
    case "me": {
      const me = await tg.getMe();
      return { id: me.id.toString() };
    }
    case "info": {
      const p = await peer(tg, chat);
      const kind = p.className === "InputPeerUser" || p.className === "InputPeerSelf" ? "user" : p.className === "InputPeerChat" ? "group" : "channel";
      return { chat, kind };
    }
    case "history": {
      const [since = "0", limit = "200"] = rest;
      const n = Math.min(Number(limit), 500);
      // reverse: oldest first, starting after offsetDate.
      const list = await tg.getMessages(await peer(tg, chat), { reverse: true, offsetDate: Number(since), limit: n + 1 });
      const messages = only([...list]).map(rowFromGram);
      return { messages: messages.slice(0, n), more: messages.length > n };
    }
    case "get": {
      const list = await tg.getMessages(await peer(tg, chat), { ids: rest.map(Number) });
      return { messages: only([...list]).map(rowFromGram) };
    }
    case "send": {
      const [text = "", replyTo] = rest;
      const target = await peer(tg, chat);
      const sent = await tg.sendMessage(target, { message: text, ...(replyTo !== undefined ? { replyTo: Number(replyTo) } : {}) });
      const { utils } = await import("telegram");
      return { chat: utils.getPeerId(target).toString(), message: rowFromGram(sent as unknown as GramMessage) };
    }
  }
  throw Object.assign(new Error("unknown operation " + String(op)), { errorMessage: "bad_request" });
}

export function telegramRunner(path: string, timeoutMs = 60_000): CliRun {
  return async (args): Promise<CliResult> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<"timeout">((resolve) => { timer = setTimeout(() => resolve("timeout"), timeoutMs); });
    try {
      const value = await Promise.race([client(path).then((tg) => operate(tg, [...args])), timeout]);
      if (value === "timeout") return { code: null, stdout: "", stderr: "Telegram did not answer in " + timeoutMs / 1000 + "s" };
      return { code: 0, stdout: JSON.stringify(value), stderr: "" };
    } catch (error) {
      // RPCError carries Telegram's code (FLOOD_WAIT, AUTH_KEY_UNREGISTERED…) in errorMessage.
      const code = typeof (error as { errorMessage?: unknown }).errorMessage === "string" ? (error as { errorMessage: string }).errorMessage : "";
      const message = error instanceof Error ? error.message : String(error);
      return { code: 1, stdout: JSON.stringify({ error: code, message }), stderr: "" };
    } finally {
      clearTimeout(timer);
    }
  };
}

/**
 * Sign in once from a terminal: api id and hash from https://my.telegram.org, then phone, code and 2FA password.
 * Prompts go to this terminal only; the session is written to the session file and never shown.
 */
export async function telegramLogin(env: NodeJS.ProcessEnv, flags: Map<string, string | true>): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY || env.CLAUDECODE !== undefined) {
    throw new Error("shikigami telegram login asks for your phone, login code and password: run it yourself in a terminal");
  }
  const path = telegramSessionPath(env, false)!;
  const ask = (q: string) => { const a = prompt(q); if (a === null || a.trim() === "") throw new Error("cancelled"); return a.trim(); };
  const flag = (k: string) => (typeof flags.get(k) === "string" ? (flags.get(k) as string) : undefined);
  const apiId = Number(flag("api-id") ?? env.TELEGRAM_API_ID ?? ask("api_id (https://my.telegram.org → API development tools):"));
  const apiHash = flag("api-hash") ?? env.TELEGRAM_API_HASH ?? ask("api_hash:");
  if (!Number.isInteger(apiId) || apiId <= 0 || !/^[0-9a-f]{32}$/i.test(apiHash)) throw new Error("api_id is a number and api_hash 32 hex digits");
  const tg = await newClient("", apiId, apiHash);
  try {
    await tg.start({
      phoneNumber: async () => ask("phone number (+81…):"),
      phoneCode: async () => ask("login code Telegram sent you:"),
      password: async () => ask("two-step verification password:"),
      onError: (error) => { console.error(error.message); return Promise.resolve(true); },
    });
    const session = tg.session.save() as unknown as string;
    writeSession(path, { apiId, apiHash, session });
    const me = await tg.getMe();
    console.log("signed in as " + [me.firstName, me.lastName].filter(Boolean).join(" ") + (me.username ? " (@" + me.username + ")" : "") + "; session saved to " + path + " (mode 600)");
  } finally {
    await tg.destroy().catch(() => {});
  }
}
