// Is the user at this Mac right now? Then a notification here is enough at first (docs/oncall.md, "Decisions that sessions need from you").
// Only the time since the last key or mouse event and the state of the screen lock are read. Anything unclear counts as away.
/** A Mac nobody touched for this long counts as left. */
export const AWAY_MS = 3 * 60_000;

/** `idle`: ioreg's HIDIdleTime in nanoseconds; `root`: ioreg's root as XML, with the sessions at the screen. */
export function present(idle: string | null, root: string | null, uid: number | undefined): boolean {
  const ns = /"HIDIdleTime" = (\d+)/.exec(idle ?? "")?.[1];
  if (ns === undefined || Number(ns) / 1e6 >= AWAY_MS || root === null || uid === undefined) return false;
  const users = /<key>IOConsoleUsers<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(root)?.[1];
  // Somebody else may be at the screen, with the user's session behind it.
  const mine = users?.split("</dict>").find((d) => new RegExp("<key>kCGSSessionUserIDKey</key>\\s*<integer>" + uid + "</integer>").test(d));
  const is = (key: string) => new RegExp("<key>" + key + "</key>\\s*<true/>").test(mine ?? "");
  return is("kCGSSessionOnConsoleKey") && !is("CGSSessionScreenIsLocked");
}

export async function atMac(exec: (...command: string[]) => Promise<string | null>): Promise<boolean> {
  if (process.platform !== "darwin") return false;
  const [idle, root] = await Promise.all([exec("/usr/sbin/ioreg", "-c", "IOHIDSystem", "-r", "-d", "1"), exec("/usr/sbin/ioreg", "-n", "Root", "-d", "1", "-a")]);
  return present(idle, root, process.getuid?.());
}
