import { detectLang } from "../../i18n.ts";
import { setup } from "./oncall-setup.ts";
import { randomUUID } from "node:crypto";
import { invoke } from "../../invoke.ts";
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

/** What on-call needs from an account. Lark fills it here, WeChat in ../oncall-wechat.ts. */
export type DeskApi = Omit<OncallApi, "bin" | "run">;

/** The app refused the message before it went anywhere: trying again is safe. */
export class NotSent extends Error {}
/** More than one contact or group has that name. */
export class Several extends Error {}

export class OncallApi {
  bin = larkCliPath() || (process.platform === "win32" ? "lark-cli.exe" : "lark-cli");
  run = larkCliRunner(this.bin, process.env, 18000);
  identity(): string {
    const args = ["auth", "status", "--json"];
    const user = invoke(larkCliDirect(this.bin, args), args).identities
      ?.user;
    if (!user?.openId || user.status !== "ready")
      throw Error(setup[detectLang()].login);
    return user.openId;
  }
  async get(...args: string[]): Promise<any> {
    const res = parseLarkJson(
      await this.run([...args, "--as", "user", "--format", "json"]),
    );
    if (!res.ok)
      throw Error(args[1] + " failed " + (res.error.code ?? res.error.type));
    return res.data;
  }
  async resolve(scope: "person" | "group", name: string): Promise<Target> {
    const group = scope === "group";
    const data = await this.get(
      ...(group
        ? ["im", "+chat-search", "--query", name]
        : ["contact", "+search-user", "--query", name]),
    );
    const hits = (group ? data.chats : data.users).filter(
      (x: any) => (group ? x.name : x.localized_name) === name,
    );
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
  async say(chat: string, text: string) {
    await this.get("im", "+messages-send", "--chat-id", chat, "--text", text, "--idempotency-key", randomUUID());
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
  async send(
    t: Target,
    msg: LarkMessage,
    body: string,
    id: string,
    guard: () => Promise<void>,
    mark: () => void,
  ) {
    await guard();
    mark();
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
