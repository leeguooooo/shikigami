// Does on-call answer in this direct chat now? For the poller (src/host.ts), `list` and the app, for every chat app alike.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ChatApp } from "../i18n.ts";
import { handedTo, messageTime, type WakeState } from "../wake.ts";
import type { Host } from "../things.ts";
import { Desk, home, receiverRunning } from "./lark/oncall.ts";
import { readable } from "./lark/oncall-policy.ts";
import { answersDirect, control, held } from "./lark/routing.ts";
import { coveredSince, sideDir } from "./side-faults.ts";
import type { Message } from "./types.ts";

/** Since when, or undefined. Not while on-call is paused, on trial or not running, nor where the user is writing themselves. */
function since(app: ChatApp, state: WakeState, chat: string): number | undefined {
  if (!existsSync(join(home(), "desk.sqlite")) || !receiverRunning()) return undefined;
  const main = new Desk();
  try {
    if (main.get("paused")) return undefined;
    if (app === "lark") { const me = control(state)?.owner; return me === undefined || held(state, chat, me) || main.trial() ? undefined : answersDirect(state, chat, me); }
    const dir = sideDir(app, chat);
    if (!existsSync(join(dir, "desk.sqlite"))) return undefined;
    const side = new Desk(undefined, dir);
    try { return side.get("paused") ? undefined : coveredSince(side, chat, false); } finally { side.db.close(); }
  } finally { main.db.close(); }
}
/** Pictures and files stay with the sessions, which can look at them. */
export function oncallAnswers(app: ChatApp, state: WakeState, chat: string, m?: Message): boolean {
  if (handedTo(state, chat) !== undefined || (m !== undefined && !readable(m as Parameters<typeof readable>[0]))) return false;
  const from = since(app, state, chat), at = m === undefined ? null : messageTime(m);
  return from !== undefined && (at === null || at >= from);
}
/** Who has a chat that no session has as a whole. */
export const hostIn = (app: ChatApp, state: WakeState, chat: string): Host => (oncallAnswers(app, state, chat) ? { oncall: true } : null);
