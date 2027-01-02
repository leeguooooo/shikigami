import { ChatActivity } from "./activity.ts";
import { detectLang } from "../../i18n.ts";
import { setup } from "./oncall-setup.ts";
import { randomUUID } from "node:crypto";
import { isAbsolute } from "node:path";
import {
  larkCliDirect,
  larkCliPath,
  larkCliRunner,
  parseLarkJson,
  isExternalChatError,
  larkExtRunner,
  type LarkMessage,
} from "./chat.ts";
import type { Target, Drill } from "./oncall-policy.ts";
import { larkOut, unmarked } from "./mark.ts";
import { larkUser, larkUserSoon, signedIn, type LarkUser } from "./login.ts";
import type { Block } from "./free.ts";
import type { Comment } from "../moments.ts";
import { heardIn, type Heard } from "../waiting.ts";

/** What on-call needs from an account. Lark fills it here, WeChat in ../oncall-wechat.ts. */
export type DeskApi = Omit<OncallApi, "bin" | "run"> & {
  memberId?(id: string): string;
  mention?(chat: string, text: string, wxid: string): Promise<void>;
  /** Answers one message of a group, and quotes it where others have written since. */ answer?(chat: string, text: string, to: string, wxid?: string): Promise<void>;
  /** Where pictures are, for an app that has no other way to tell. */ pictures?(ids: ReadonlySet<string>): Promise<Map<string, string> | undefined>;
  /** Where reading a chat takes long: the chats that were used since then. */ lately?(since: number): Promise<ReadonlySet<string>>;
  /** What is taken in the calendar of somebody, as far as they let the user see it. Left out where the app has none; Lark's is in free.ts. */ taken?(who: string, name: string, from: number, to: number): Promise<Block[]>;
  /** Reads who wrote since then, for the list of those who wait (../waiting.ts). */ glance?(from: number): Promise<void>;
  /** What others wrote since then below the user's own posts. Undefined: the app's program does not tell the comments apart. */ comments?(from: number, known: ReadonlySet<string>): Promise<Comment[] | undefined>;
  /** Answers one of them, once and for good: "unsure" unless it is certain that nothing went out. The same id never goes out twice. */ answerComment?(c: Comment, text: string, id: string): Promise<"sent" | "failed" | "gone" | "unsupported" | "unsure">;
  /** Can the app's program answer them? */ answersComments?(): Promise<boolean>;
  /** The last messages of a chat, read beside the answers. */ past?(chat: string, n: number): Promise<LarkMessage[]>;
  /** What was written in a direct chat, or in a group, since then. */ since?(chat: string, from: number, peer?: string): Promise<{ messages: LarkMessage[] }>; inGroup?(chat: string, from: number): Promise<LarkMessage[]> };

/** The app refused the message before it went anywhere: trying again is safe. */
export class NotSent extends Error {}
/** Kept back on purpose, such as to spare the account: it is not tried again by itself, and the user is told. */
export class Kept extends NotSent {}
/** More than one contact or group has that name. */
export class Several extends Error {}

function readyUser(user: LarkUser | undefined): string {
  if (!signedIn(user)) throw Error(setup[detectLang()].login);
  return user.openId;
}
export class OncallApi {
  /** Told of what was read on the way, for the list of those who wait. */
  heard: (rows: Heard[]) => void = () => {};
  private hear(messages: LarkMessage[]): void {
    this.heard(messages.flatMap((m) => {
      const x = m as LarkMessage & { chat_type?: string; chat_name?: string }, group = x.chat_type === "group";
      if (!/^oc_\w+$/.test(m.chat_id ?? "") || (!group && x.chat_type !== "p2p")) return [];
      return heardIn({ chat: m.chat_id!, scope: group ? "group" : "person", name: x.chat_name || (m.sender?.id === this.owner ? "" : m.sender?.name) || "" }, [m], this.owner);
    }));
  }
  /** Three short searches: direct chats, what mentions the user in groups, and what they wrote themselves in groups. */
  async glance(from: number): Promise<void> {
    const all: LarkMessage[] = [], end = new Date().toISOString().slice(0, 19) + "Z";
    // What they wrote in direct chats comes with the first search.
    await Promise.all([["--chat-type", "p2p"], ["--chat-type", "group", "--is-at-me"], ["--chat-type", "group", "--sender", this.owner]].map(async (which) => { for (let i = 0, token = ""; i < 20; i++) {
      const r = await this.get("im", "+messages-search", "--start", new Date(from).toISOString().slice(0, 19) + "Z", "--end", end, "--no-reactions", ...which, ...(which.includes("--sender") ? [] : ["--sender-type", "user"]), "--page-size", "50", ...(token ? ["--page-token", token] : []));
      if (!Array.isArray(r.messages)) throw Error("Invalid search page");
      all.push(...r.messages);
      if (!r.has_more || !r.page_token) break;
      token = r.page_token;
    } }));
    this.hear(all);
  }
  bin = larkCliPath() || (process.platform === "win32" ? "lark-cli.exe" : "lark-cli");
  run = larkCliRunner(this.bin, process.env, 18000);
  chatActivity? = { list: new ChatActivity(), run: (args: readonly string[]) => this.run(args) };
  /** Installed since this began: found without a restart. */
  private look(): void {
    if (isAbsolute(this.bin)) return;
    const path = larkCliPath();
    if (path !== null) { this.bin = path; this.run = larkCliRunner(path, process.env, 18000); }
  }
  identity(): string {
    this.look();
    return readyUser(larkUser(larkCliDirect(this.bin, ["auth"])));
  }
  /** The same, while everything else goes on. */
  async signedInAs(): Promise<string> {
    this.look();
    return readyUser(await larkUserSoon(this.bin, (ms) => larkCliRunner(this.bin, process.env, ms)));
  }
  async get(...args: string[]): Promise<any> {
    const res = parseLarkJson(
      await this.run([...args, "--as", "user", "--format", "json"]),
    );
    if (!res.ok)
      // Its type is "authorization" where only a permission is missing: that must not read as signed out.
      throw Error(args[1] + " failed " + (res.error.code ?? (/scope/i.test(res.error.subtype) ? res.error.subtype : res.error.type)));
    // Read without the mark, so that nothing takes it for the user's words.
    if (Array.isArray(res.data.messages)) return { ...res.data, messages: unmarked(res.data.messages as LarkMessage[], this.owner) };
    return res.data;
  }
  async resolve(scope: "person" | "group", name: string): Promise<Target> {
    const group = scope === "group";
    const data = await this.get(
      ...(group
        ? ["im", "+chat-search", "--query", name]
        : ["contact", "+search-user", "--query", name]),
    );
    let hits = (group ? data.chats : data.users).filter(
      (x: any) => (group ? x.name : x.localized_name) === name,
    );
    // Of several, the one who is still in the company. When that cannot be told, they stay several.
    if (!group && hits.length > 1 && !data.has_more) {
      const ids = hits.map((x: any) => x.open_id);
      const r = await this.get("contact", "+search-user", "--user-ids", ids.join(","), "--left-organization").catch(() => null);
      const left = Array.isArray(r?.users) ? r.users.map((x: any) => x.open_id) : [];
      const here = hits.filter((x: any) => !left.includes(x.open_id));
      if (here.length === 1 && left.every((x: string) => ids.includes(x))) hits = here;
    }
    if (data.has_more || hits.length !== 1)
      throw new (hits.length > 0 ? Several : Error)(setup[detectLang()].exact);
    const x = hits[0],
      chat = group ? x.chat_id : x.p2p_chat_id,
      peer = group ? undefined : x.open_id;
    if (!/^oc_\w+$/.test(chat) || (!group && !/^ou_\w+$/.test(peer)))
      throw Error(setup[detectLang()].chat);
    return { scope, name, chat, peer, since: Date.now() };
  }
  async self(owner: string) {
    const r = await this.get(
      "im",
      "+chat-messages-list",
      "--user-id",
      owner,
      "--order",
      "desc",
      "--page-size",
      "10",
      "--no-reactions",
    );
    if (!Array.isArray(r.messages)) throw Error("Cannot read self chat");
    return r.messages as LarkMessage[];
  }
  /** Reading a chat takes seconds: read as seldom as possible. */
  slow = false;
  /** Messages since `t.since`, newest first. `_seen`: the last page read will do, where the app keeps one. */
  async read(t: Target, _seen = false) {
    const r = await this.get(
      "im",
      "+chat-messages-list",
      "--chat-id",
      t.chat,
      "--start",
      new Date(t.since).toISOString().slice(0, 19) + "Z",
      "--order",
      "desc",
      "--page-size",
      "50",
      "--no-reactions",
    );
    if (
      !Array.isArray(r.messages) ||
      r.messages.some((m: LarkMessage) => m.chat_id !== t.chat)
    )
      throw Error("Invalid chat response");
    return r as { messages: LarkMessage[]; has_more: boolean };
  }
  async discover(since: number, until: number, d?: Drill) {
    const targets = new Map<string, Target>();
    let token = "";
    for (let i = 0; i < 20; i++) {
      const r = await this.get(
        "im",
        "+messages-search",
        "--start",
        new Date(since).toISOString().slice(0, 19) + "Z",
        "--end",
        new Date(until).toISOString().slice(0, 19) + "Z",
        "--no-reactions",
        "--sender-type",
        "user",
        "--page-size",
        "50",
        ...(d ? ["--sender", d.peer] : []),
        ...(token ? ["--page-token", token] : []),
      );
      if (!Array.isArray(r.messages)) throw Error("Invalid search page");
      if (!d) this.hear(r.messages);
      for (const m of r.messages) {
        if (
          !/^oc_\w+$/.test(m.chat_id) ||
          !["p2p", "group"].includes(m.chat_type)
        )
          continue;
        if (d && ![d.group, d.direct].includes(m.chat_id)) continue;
        const group = m.chat_type === "group";
        const t: Target = {
          scope: group ? "group" : "person",
          name: m.chat_name || m.sender?.name || "",
          peer: group ? undefined : m.sender?.id,
          chat: m.chat_id,
          since,
        };
        if (!group && (!t.peer || t.peer === this.owner)) continue;
        targets.set(t.chat, t);
      }
      if (!r.has_more) return [...targets.values()];
      if (!r.page_token) break;
      token = r.page_token;
    }
    throw Error("Search overflow");
  }
  constructor(public owner: string = "") {}
  /** `person`: whose direct chat it is. */
  async say(chat: string, text: string, person?: string) {
    await this.get("im", "+messages-send", "--chat-id", chat, "--text", larkOut(text, { chat, person }), "--idempotency-key", randomUUID());
  }
  async membership(t: Target, d?: Drill) {
    if (!d || t.scope !== "group") return;
    const r = await this.get("im", "+chat-members-list", "--chat-id", t.chat);
    const ids = r.users.map((u: any) => u.member_id);
    if (
      r.chat_id !== d.group ||
      r.has_more ||
      r.truncations?.length ||
      r.bot_total !== 0 ||
      ids.length !== 2 ||
      !ids.includes(this.owner) ||
      !ids.includes(d.peer)
    )
      throw Error("Test group changed");
  }
  /** `text` is kept and compared without the mark: it is added here, for each try anew. */
  async send(
    t: Target,
    msg: LarkMessage,
    text: string,
    id: string,
    guard: () => Promise<void>,
    mark: () => void,
    approved = false,
  ) {
    await guard();
    mark();
    const body = larkOut(text, { chat: t.chat, person: t.scope === "person" ? t.peer : undefined, approved });
    const sent = parseLarkJson(
      await this.run([
        "im",
        "+messages-send",
        "--as",
        "user",
        "--chat-id",
        t.chat,
        "--text",
        body,
        "--idempotency-key",
        id,
        "--format",
        "json",
      ]),
    );
    if (sent.ok && typeof sent.data.message_id === "string")
      return sent.data.message_id;
    const ext = larkExtRunner(process.env, 18000);
    if (!ext || !isExternalChatError(sent)) throw Error("Unconfirmed send");
    const group = t.scope === "group";
    const name = group ? t.name : msg.sender?.name;
    if (!name || (!group && msg.sender?.id !== t.peer))
      throw Error("Unknown recipient");
    const match = await this.resolve(t.scope, name);
    if (match.chat !== t.chat || match.peer !== t.peer)
      throw Error("Recipient changed");
    const found = await ext(["search", "--query", name]);
    const hits =
      found.code === 0 &&
      JSON.parse(found.stdout).results?.filter(
        (v: any) => v.type === (group ? 3 : 1),
      );
    if (!hits || hits.length !== 1 || hits[0].title !== name || !hits[0].id)
      throw Error("Ambiguous recipient");
    if (!group) {
      const user = await ext(["resolve-user", "--name", name]);
      if (
        user.code !== 0 ||
        JSON.parse(user.stdout).numericUserId !== hits[0].id
      )
        throw Error("Name mismatch");
    }
    await guard();
    const out = parseLarkJson(
      await ext(
        group
          ? ["send-chat", "--chat", t.chat, "--text", body, "--as", "user"]
          : ["send-person", "--name", name, "--text", body],
      ),
    );
    if (!out.ok) throw Error("Unconfirmed external send");
    return null;
  }
}
