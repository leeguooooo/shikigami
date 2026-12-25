import { expect, test } from "bun:test";
import { present } from "../src/presence.ts";

const idle = (minutes: number) => '    "HIDIdleTime" = ' + minutes * 60_000_000_000;
const user = (uid: number, front: boolean, locked = false) => "<dict>" + (locked ? "<key>CGSSessionScreenIsLocked</key>\n<true/>" : "") + "<key>kCGSSessionOnConsoleKey</key>\n<" + front + "/>\n<key>kCGSSessionUserIDKey</key>\n<integer>" + uid + "</integer></dict>";
const root = (...users: string[]) => "<dict><key>IOConsoleUsers</key>\n<array>" + users.join("") + "</array></dict>";

test("at the Mac: used in the last three minutes, unlocked, and the user's own session in front", () => {
  expect(present(idle(1), root(user(501, true)), 501)).toBe(true);
  expect(present(idle(3), root(user(501, true)), 501)).toBe(false);
  expect(present(idle(0), root(user(501, true, true)), 501)).toBe(false);
  expect(present(idle(0), root(user(501, false), user(502, true)), 501)).toBe(false);
  expect(present(idle(0), root(user(502, true, true), user(501, true)), 501)).toBe(true);
});

test("what cannot be told counts as away", () => {
  for (const [a, b, uid] of [[null, root(user(501, true)), 501], [idle(0), null, 501], [idle(0), root(), 501], ["", root(user(501, true)), 501], [idle(0), root(user(501, true)), undefined]] as const) expect(present(a, b, uid)).toBe(false);
});
