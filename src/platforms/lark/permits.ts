// Everything the user allowed that is in force now and is not a setting of its own, for one list in the app (#671): what a session
// may do or read until a time, what may be told out of the notes, and what comes into Claude without a yes. Each can be taken back.
import type { Desk } from "./oncall.ts";
import { recall, standing } from "./oncall-ask.ts";
import { active, end, FREE } from "./oncall-mandate.ts";
import { letsIn, shutInbound } from "./inbound.ts";
import { endSame, sames, uses } from "./oncall-same.ts";
import { endGrant, entries, grants } from "./site-grants.ts";
import { named, releases, unrelease } from "./memory.ts";

export type PermitKind = "mandate" | "reads" | "note" | "inbound" | /** For every session in one project (oncall-same.ts). */ "same" | /** Signing in to websites (site-grants.ts). */ "site";
export interface Permit {
  kind: PermitKind; id: string;
  /** Sessions by their address, the first is the one that asked. */
  owners: string[];
  /** What it is for: the scope in words, or which note. */
  text: string;
  /** Who a note may be told: a chat or person by name. Empty: every colleague. Of "same" the project. */
  to?: string;
  at?: number; until?: number;
  /** How often it was used, and when last. */
  count?: number; last?: number;
  /** The phone it was agreed to on, if not on the Mac. */
  phone?: string;
}

export function permits(desk: Desk, at = Date.now(), inbound: () => boolean = letsIn): Permit[] {
  if (!desk.isSetUp()) return [];
  return [
    ...active(desk, at).filter((m) => m.id !== FREE).map((m): Permit => ({ kind: "mandate", id: m.id, owners: [m.owner, ...m.with], text: m.text, at: m.at, until: m.until, count: m.did.length, ...(m.did.length > 0 ? { last: m.did[m.did.length - 1]!.at } : {}) })),
    ...sames(desk, at).map((s): Permit => { const did = uses(desk).filter((a) => a.under.id === s.id); return { kind: "same", id: s.id, owners: [], text: s.text, to: s.project, at: s.at, ...(s.phone ? { phone: s.phone } : {}), until: s.until, count: did.length, ...(did.length > 0 ? { last: did[did.length - 1]!.at } : {}) }; }),
    ...grants(desk, at).map((g): Permit => { const did = entries(desk).filter((e) => e.grant === g.id && e.result === "in"); return { kind: "site", id: g.id, owners: [], text: g.site ? g.site.host + (g.site.frame ? " (" + g.site.frame + ")" : "") + " · " + g.site.name : "", to: g.project, at: g.at, ...(g.phone ? { phone: g.phone } : {}), ...(g.until !== undefined ? { until: g.until } : {}), count: did.length, ...(did.length > 0 ? { last: did[did.length - 1]!.at } : {}) }; }),
    ...standing(desk, at).map((r): Permit => ({ kind: "reads", id: r.owner, owners: [r.owner], text: "", until: r.until, count: r.count, ...(r.last[0] ? { last: r.last[0].at } : {}) })),
    ...releases(desk).filter((r) => r.state === "on").map((r): Permit => ({ kind: "note", id: r.id, owners: [], text: named(r), to: r.to === "colleagues" ? "" : r.to.name, at: r.at, ...(r.used ? { last: r.used.at } : {}) })),
    ...(inbound() ? [{ kind: "inbound", id: "claude", owners: [], text: "" } satisfies Permit] : []),
  ];
}
/** False when it is not in force any more. */
export function endPermit(desk: Desk, kind: string, id: string, at = Date.now(), inbound: () => boolean = letsIn, shut: () => boolean = shutInbound): boolean {
  if (!permits(desk, at, inbound).some((p) => p.kind === kind && p.id === id)) return false;
  switch (kind as PermitKind) {
    case "mandate": end(desk, id, at); return true;
    case "same": return endSame(desk, id, at);
    case "site": return endGrant(desk, id, at);
    case "reads": recall(desk, id); return true;
    case "note": unrelease(desk, id); return true;
    case "inbound": return shut();
  }
}
