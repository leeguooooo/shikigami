// "Not now, ask me tomorrow morning" as the answer to a request: when to ask again. It is neither a yes nor a no.
// Only a text that says nothing else counts. "Do it on Friday" is an answer, and goes to the session in the user's words.
import { Unclear, when } from "./followup-time.ts";

const HOUR = 3_600_000, DAY = 24 * HOUR, FAR = 30 * DAY;
const SOON = /^(?:晚点儿?|晚些(?:时候)?|晚一点|稍后|稍晚|(?:待|等|过)?(?:一)?会儿?|等一?下|回头|later|in a (?:bit|while)|(?:また)?(?:後|あと)で|のちほど|luego|mas tarde|despues)$/;
const MORNING = /^(?:明早上?|明天(?:早上)?|明日の?朝?|tomorrow(?: morning)?|manana(?: por la manana)?)$/;
/** "… and then ask me again", with the time in front or behind. */
const AGAIN = [
  /^(.+?)(?:再|来)(?:跟我|和我)?(?:说|看看?|问我?|提醒我?|决定|定|答|回)(?:一下|吧|啊|哈)*$/,
  /^(?:ask|remind|tell|ping) me (?:again )?(.+?)(?: again)?$/,
  /^(.+?)に?(?:また|もう一度)?(?:聞いて|教えて|知らせて|言って)(?:ください)?$/,
  /^(?:recuerdamelo|preguntame|avisame)(?: otra vez| de nuevo)? (.+)$/,
];

/** The next 9:00: what the button "tomorrow morning" means, also after midnight. */
export function morning(now: number): number {
  const d = new Date(now), nine = (add: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, 9).getTime();
  return d.getHours() < 5 ? nine(0) : nine(1);
}
/** In an hour, but not in the night: nobody named the time. */
export function soon(now: number): number {
  const d = new Date(now + HOUR), h = d.getHours();
  return h >= 8 && h < 23 ? d.getTime() : new Date(d.getFullYear(), d.getMonth(), d.getDate() + (h < 8 ? 0 : 1), 9).getTime();
}

/** When to ask again, or undefined when the text is something else. */
export function postponed(text: string, now = Date.now()): number | undefined {
  const s = text.normalize("NFKC").toLowerCase().trim().normalize("NFD").replace(/([a-z])\p{M}+/gu, "$1").normalize("NFC").replace(/[\s.。!！~～,，]+$/u, "").replace(/^(?:先)?(?:不急|别急|放着)[,，\s]*/, "");
  if (SOON.test(s)) return soon(now);
  if (MORNING.test(s)) return morning(now);
  const rest = AGAIN.map((re) => re.exec(s)?.[1]).find((x) => x !== undefined)?.replace(/^(?:等到?|到|at (?=\d{1,2}:))\s*/, "").trim();
  if (rest === undefined) return undefined;
  if (SOON.test(rest)) return soon(now);
  if (MORNING.test(rest)) return morning(now);
  // Without a clock time: when that part of the day begins.
  const usual = /下午|afternoon|午後|夕方|tarde/.test(rest) ? "14:00" : /晚|夜|evening|tonight|noche/.test(rest) ? "19:00" : /中午|noon|昼|mediodia/.test(rest) ? "12:00" : "09:00";
  for (const words of [rest, rest + " " + usual, rest + usual]) {
    try {
      const w = when(words, now, true);
      if (w.repeat) return undefined;
      const at = w.at > now ? w.at : w.bare && usual === "09:00" ? w.at + DAY : now + HOUR;
      return at - now > FAR ? undefined : at;
    } catch (error) { if (!(error instanceof Unclear)) throw error; }
  }
  return undefined;
}
