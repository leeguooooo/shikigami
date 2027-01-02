// Learning about people from a chat app beside Lark: those the user named, only the direct chat with them, and who talks
// in the groups that were handed over. With one switch for each app those talked with most, too (lark/sweep.ts).
import { befriended, friends } from "./lark/friends.ts";
import { countGroup, groupDue, type GroupReader } from "./lark/groups.ts";
import { paused } from "./lark/know.ts";
import type { Desk } from "./lark/oncall.ts";
import { hiddenApp } from "./lark/people.ts";
import { counting, refreshCircles, resting, sweeping, sweepStep, type Room } from "./lark/sweep.ts";
import { countPrivate, privateDue } from "./lark/talk.ts";

/** Asked this often whether something is due. */
export const STUDY_MS = 20_000;
/** While chats are still to be counted it goes on so soon, and counts one after the other for so long. */
const SOON_MS = 1_000, ROUND_MS = 60_000;
/** The app may be closed: not counted again at once. */
const AGAIN_MS = 10 * 60_000;
const tried = new WeakMap<Desk, number>();
/** One look, beside the answers, and when to look again. times: when each chat was last used, where the app has such a list. rooms: all there are, where all of it can be learned from. */
export async function study(desk: Desk & { app: Exclude<Desk["app"], "lark"> }, main: Desk, open: () => GroupReader, times: () => Promise<{ chat: string; at: number }[]> = async () => [], rooms?: () => Promise<Room[]>): Promise<number> {
  const app = desk.app, count = Date.now() >= (tried.get(desk) ?? 0) && privateDue(main, Date.now(), app, desk.ref), named = friends(main).some((f) => f.key.startsWith(app + ":") && desk.holds(f.chat)), groups = groupDue(main, desk), all = rooms !== undefined && desk.ref === app && sweeping(main, app);
  // "Pause everything" holds for reading too, and nobody is read about whom the user does not want to see.
  if (paused(main, desk) || hiddenApp(main, app) || (!named && !groups && !all && !(count && app === "wechat"))) return STUDY_MS;
  if (count) tried.set(desk, Date.now() + AGAIN_MS);
  const from = open(), reader: GroupReader = desk.acct || desk.label ? Object.assign(Object.create(from) as GroupReader, { holds: (c: string) => desk.holds(c) }) : from;
  if (groups) await countGroup(main, desk, reader).catch(() => {});
  if (count && (named || app === "wechat")) await countPrivate(main, reader, times, Date.now(), app, desk.ref).catch(() => {});
  let more = false;
  if (all) for (const until = Date.now() + ROUND_MS; ;) {
    const was = counting(main, app);
    await sweepStep(main, reader, rooms, Date.now(), undefined, app).catch(() => {});
    // Counting takes no AI and does not wait for the computer. It ends where nothing changes any more.
    const now = counting(main, app);
    more = now !== undefined && now !== was;
    if (!more || Date.now() >= until || main.stopping || paused(main, desk) || hiddenApp(main, app)) break;
  }
  if (all && !more && app === "wechat") await refreshCircles(main, desk, reader, rooms).catch(() => {});
  if ((named || all) && !hiddenApp(main, app)) await befriended(main, reader, Date.now(), app, () => resting(main, app));
  return more ? SOON_MS : STUDY_MS;
}
