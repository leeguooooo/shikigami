// Who talks with the user in the groups beside Lark that a session or on-call has: handing a group over names it for this. Only
// those groups are read, once a day, and it is counted on this Mac: no text is kept and none goes to a model.
import type { LarkMessage } from "./chat.ts";
import type { FriendReader } from "./friends.ts";
import { learning } from "./know.ts";
import type { Target } from "./oncall-policy.ts";
import type { Desk } from "./oncall.ts";
import { takeContacts } from "./contact.ts";
import { FORGOT, keyOf, metBeside } from "./people.ts";
import { dayOf } from "./talk.ts";
import { messageTime } from "../../wake.ts";

export interface GroupReader extends FriendReader {
  /** What was written in a group since then, with the user's own under the owner. */
  group(chat: string, from: number): Promise<LarkMessage[]>;
  /** How many are in it, the user too. Undefined: the app does not say. */
  commonGroups?(contacts: readonly string[]): Promise<Map<string, {chat:string; name:string}[]>>;
  size(chat: string): Promise<number | undefined>;
  title(chat: string): Promise<string>;
}
const DAY = 86_400_000, HOUR = 3_600_000, BACK = 30 * DAY;
/** Below SMALL whoever writes is talking with all of them. From LARGE on, two messages in a row often have nothing to do with
 *  each other: only a mention or a quote counts. MOST: more people of one group would hide the others in the graph. */
const SMALL = 10, LARGE = 30, MOST = 12, NEAR = HOUR / 2;

export interface Partner { id: string; name: string; /** How often. */ n: number; last: number; /** How often with the user, whatever the size of the group, and on which days. */ with: number; days: string[] }
/** Those who talked with the user, or with whoever writes for them there: the ones who did it most. */
export function partners(rows: readonly LarkMessage[], me: string, size: number | undefined): Partner[] {
  const list = rows.flatMap((m) => { const at = messageTime(m), id = m.sender?.id; return at === null || !id || m.deleted || m.msg_type === "system" || !["user", undefined].includes(m.sender?.sender_type) ? [] : [{ m, at, id, name: m.sender?.name?.trim() ?? "" }]; }).sort((a, b) => a.at - b.at);
  const by = new Map(list.map((x) => [String(x.m.message_id), x.id])), mine = list.filter((x) => x.id === me), theirs = new Map<string, typeof list>();
  for (const x of list) if (x.id !== me) theirs.set(x.id, [...(theirs.get(x.id) ?? []), x]);
  // Where the app does not say, those who wrote are all there is to go by.
  const many = size ?? theirs.size + 1, out: Partner[] = [];
  for (const [id, said] of theirs) {
    const name = said.findLast((x) => x.name !== "")?.name;
    if (!name) continue; // nobody could tell who that is
    const named = [...said.filter((x) => (x.m as { to_me?: boolean }).to_me === true || by.get(String(x.m.reply_to)) === me), ...mine.filter((x) => by.get(String(x.m.reply_to)) === id || x.m.content?.includes("@" + name))];
    const after = said.filter((x) => mine.some((y) => y.at <= x.at && x.at - y.at <= NEAR)), before = said.filter((x) => mine.some((y) => y.at > x.at && y.at - x.at <= NEAR));
    const turns = many < LARGE && after.length > 0 && before.length > 0 ? [...new Set([...named, ...after, ...before])] : named, hits = many < SMALL ? said : turns;
    if (hits.length > 0) out.push({ id, name, n: hits.length, last: Math.max(...hits.map((x) => x.at)), with: turns.length, days: [...new Set(turns.map((x) => dayOf(x.at)))] });
  }
  return out.sort((a, b) => b.n - a.n || b.last - a.last).slice(0, MOST);
}

/** The groups of this app that on-call answers in by the user's word, or that a session listens to as a whole. */
function held(desk: Desk, now: number): Map<string, string> {
  const p = desk.plan(), out = new Map<string, string>();
  for (const t of Object.values((p?.targets ?? {}) as Record<string, Target>)) if (t.scope === "group" && t.in === undefined) out.set(t.chat, t.name);
  for (const w of desk.wake().watches) if (w.chatWide && w.p2p === false && w.expires > now && desk.holds(w.chat)) out.set(w.chat, out.get(w.chat) || w.sole?.name || "");
  return out;
}
/** When each of them is read the next time. */
type Next = Record<string, number>;
const slot = (desk: Desk) => "groups-" + desk.ref;
/** It goes with the learning; without Lark there is no such switch, and the group itself was the user's word. */
const wanted = (main: Desk) => learning(main).on || !main.plan();
const due = (main: Desk, desk: Desk, now: number) => { const next = main.get<Next | null>(slot(desk)) ?? {}; return [...held(desk, now)].find(([chat]) => now >= (next[chat] ?? 0)); };
export const groupDue = (main: Desk, desk: Desk, now = Date.now()): boolean => wanted(main) && due(main, desk, now) !== undefined;

/** Reads one group that is due. */
export async function countGroup(main: Desk, desk: Desk, reader: GroupReader, now = Date.now()): Promise<void> {
  const one = wanted(main) ? due(main, desk, now) : undefined;
  if (!one || reader.owner === "") return;
  const [chat, called] = one, from = Math.max(now - BACK, main.get<number | null>(FORGOT) ?? 0);
  // Groups that were taken back are not kept here: handed over again, they are read at once.
  const later = (ms: number) => { const next = main.get<Next | null>(slot(desk)) ?? {}; main.set(slot(desk), { ...Object.fromEntries([...held(desk, now).keys()].flatMap((c) => (next[c] ? [[c, next[c]]] : []))), [chat]: now + ms } satisfies Next); };
  let found: Partner[], name: string, read: LarkMessage[];
  try {
    const rows = (await reader.group(chat, from)).filter((m) => (messageTime(m) ?? 0) > from);
    read = rows;
    found = partners(rows, reader.owner, await reader.size(chat).catch(() => undefined));
    name = called || (found.length > 0 ? await reader.title(chat) : "");
  } catch { return later(HOUR); }
  if (!wanted(main) || !held(desk, now).has(chat) || (main.get<number | null>(FORGOT) ?? 0) > from) return; // meanwhile it is not wanted any more
  metBeside(main, keyOf(desk.app, chat), name, found.map((p) => ({ who: keyOf(desk.app, p.id), name: p.name, last: p.last, days: p.days })));
  takeContacts(main, desk.app, read, reader.owner, { name, direct: false });
  later(DAY);
}
