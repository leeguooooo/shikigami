// When a follow-up is due, read from what the user said ("明早九点", "tomorrow 9am", "每周一 10:00 到 12月31日").
// Nothing is guessed: what is not understood, or could mean two times, is refused with a reason to ask the user about.
export type Repeat = { /** 0 is Sunday. */ days: number[]; hour: number; minute: number; until: number };
export type When = { at: number; /** The user named the clock time. */ exact: boolean; repeat?: Repeat; /** Nothing but a clock time. */ bare?: true };
export type Doubt = "none" | "words" | "half" | "past" | "far" | "night" | "day";
export class Unclear extends Error {
  constructor(public why: Doubt, public said = "") { super(reasons[why] + (said ? ": " + said : "")); }
}
const reasons: Record<Doubt, string> = {
  none: "No clock time given", words: "Time not understood", half: "Morning or afternoon? Use 24-hour time such as 15:00", past: "That time is over",
  far: "More than 180 days ahead", night: "That is before 9:00 or after 21:00. Give the clock time if it is meant", day: "Which day? Give the date",
};

const DAY = 86_400_000, FAR = 180 * DAY;
export const USUAL_DAYS = 30;
/** When a message may go out without the user having named the hour. */
export const daytime = (at: number): boolean => { const h = new Date(at).getHours(); return h >= 9 && h < 21; };
/** The first of its times after this moment; null when it has run out. */
export function nextTime(r: Repeat, after: number): number | null {
  const d = new Date(after);
  for (let i = 0; i < 9; i++) {
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, r.hour, r.minute);
    if (t.getTime() > after && r.days.includes(t.getDay())) return t.getTime() <= r.until ? t.getTime() : null;
  }
  return null;
}

const HAN = "零〇一二两三四五六七八九十", N = "(\\d{1,4}|[" + HAN + "]{1,3})";
function num(s: string): number {
  if (/^\d+$/.test(s)) return Number(s);
  const one = (c: string) => ({ 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 })[c] ?? NaN;
  const i = s.indexOf("十");
  if (i < 0) return [...s].reduce((n, c) => n * 10 + one(c), 0);
  return (i === 0 ? 1 : one(s.slice(0, i))) * 10 + (i === s.length - 1 ? 0 : one(s.slice(i + 1)));
}
const WEEK = "日一二三四五六", EN = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const EN_DAY = "(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?s?\\b";
const dayOf = (c: string) => (c === "天" ? 0 : WEEK.indexOf(c));
type Period = "dawn" | "morning" | "noon" | "afternoon" | "evening";
const PERIODS: [RegExp, Period][] = [
  [/^凌晨/, "dawn"], [/^(?:早上|早晨|清晨|上午|早)|^(?:in the |this )?morning\b/, "morning"], [/^中午/, "noon"], [/^下午|^(?:in the |this )?afternoon\b/, "afternoon"],
  [/^(?:傍晚|晚上|晚|夜里)|^(?:in the |this )?evening\b|^at night\b/, "evening"],
];

/** `roll`: a clock time without a day may be over for today, for a caller that knows the days. */
export function when(text: string, now = Date.now(), roll = false): When {
  let s = text.normalize("NFKC").toLowerCase().trim();
  const today = new Date(now), base = (add: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + add);
  let day: Date | undefined, days: number[] | undefined, until: Date | undefined, period: Period | undefined, offset: number | undefined, full = false;
  let clock: { h: number; m: number; colon?: boolean; zero?: boolean; half?: "am" | "pm" } | undefined;
  const eat = (re: RegExp) => { const m = re.exec(s); if (m) s = s.slice(m[0].length); return m; };
  const once = <T>(old: T | undefined, value: T): T => { if (old !== undefined) throw new Unclear("words", text); return value; };
  const real = (y: number, m: number, d: number) => { const t = new Date(y, m - 1, d); if (t.getMonth() !== m - 1 || t.getDate() !== d) throw new Unclear("words", text); return t; };
  /** Without a year: the next time that this date comes. */
  const coming = (m: number, d: number) => { const t = real(today.getFullYear(), m, d); return t < base(0) ? real(today.getFullYear() + 1, m, d) : t; };
  const date = (): Date | undefined => {
    let m = eat(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:t(?=\d))?/) ?? eat(/^(\d{4})年(\d{1,2})月(\d{1,2})[日号]?/);
    if (m) { full = true; return real(+m[1]!, +m[2]!, +m[3]!); }
    if ((m = eat(RegExp("^" + N + "月" + N + "[日号]?")))) return coming(num(m[1]!), num(m[2]!));
    if ((m = eat(/^(\d{1,2})\/(\d{1,2})(?!\d)/))) { if (+m[1]! <= 12 && +m[2]! <= 12 && m[1] !== m[2] && !/\p{Script=Han}/u.test(text)) throw new Unclear("day", text); return coming(+m[1]!, +m[2]!); }
    if ((m = eat(RegExp("^" + N + "[号日]")))) { const t = real(today.getFullYear(), today.getMonth() + 1, num(m[1]!)); if (t < base(0)) throw new Unclear("past", text); return t; }
    if ((m = eat(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4})\b)?/))) { const n = MONTHS.indexOf(m[1]!) + 1; return m[3] ? real(+m[3], n, +m[2]!) : coming(n, +m[2]!); }
    return undefined;
  };
  while ((s = s.replace(/^(?:[\s,、。]|的)+/, "")) !== "") {
    let m: RegExpExecArray | null;
    // Repeating, and until when.
    if (eat(/^每(?:天|日)|^every ?day\b|^daily\b/)) { days = once(days, [0, 1, 2, 3, 4, 5, 6]); continue; }
    if (eat(/^(?:每个?)?工作日|^(?:every |on )?weekdays?\b/)) { days = once(days, [1, 2, 3, 4, 5]); continue; }
    if ((m = eat(/^每个?(?:周|星期|礼拜)((?:[、,和]?(?:周|星期)?[一二三四五六日天](?![点时]))+)/))) { days = once(days, [...new Set([...m[1]!].filter((c) => c === "天" || WEEK.includes(c)).map(dayOf))]); continue; }
    if ((m = eat(RegExp("^every (" + EN_DAY + "(?:(?: ?, ?| and | & )(?:and )?" + EN_DAY + ")*)")))) { days = once(days, [...new Set(m[1]!.match(RegExp(EN_DAY, "g"))!.map((d) => EN.indexOf(d.slice(0, 3))))]); continue; }
    if (eat(/^(?:直到|到|until\b|till\b)\s*/)) { until = once(until, date() ?? (() => { throw new Unclear("words", text); })()); eat(/^(?:为止|结束)/); continue; }
    // From now on.
    if ((m = eat(/^(半)个?小时(?:之|以)?后|^(半)个?钟头后/)) || eat(/^in half an hour\b/)) { offset = once(offset, 30 * 60_000); continue; }
    if ((m = eat(RegExp("^" + N + "个?(半)?(?:小时|钟头)(半)?(?:之|以)?后")))) { offset = once(offset, (num(m[1]!) + (m[2] || m[3] ? 0.5 : 0)) * 3_600_000); continue; }
    if ((m = eat(RegExp("^" + N + "分钟(?:之|以)?后")))) { offset = once(offset, num(m[1]!) * 60_000); continue; }
    if ((m = eat(/^in (\d{1,3}|an?|one|two|three) (minute|min|hour|hr)s?\b/))) { offset = once(offset, ({ a: 1, an: 1, one: 1, two: 2, three: 3 }[m[1]!] ?? Number(m[1])) * (m[2]!.startsWith("m") ? 60_000 : 3_600_000)); continue; }
    if ((m = eat(RegExp("^" + N + "天(?:之|以)?后")))) { day = once(day, base(num(m[1]!))); continue; }
    if ((m = eat(/^in (\d{1,3}) days\b/))) { day = once(day, base(+m[1]!)); continue; }
    // The day.
    if (eat(/^今(?=[早晚])/)) { day = once(day, base(0)); continue; }
    if (eat(/^明(?=[早晚])/)) { day = once(day, base(1)); continue; }
    if (eat(/^tonight\b/)) { day = once(day, base(0)); period = once(period, "evening"); continue; }
    if (eat(/^(?:今天|今日|today\b)/)) { day = once(day, base(0)); continue; }
    if (eat(/^(?:大后天)/)) { day = once(day, base(3)); continue; }
    if (eat(/^(?:后天|(?:the )?day after tomorrow\b)/)) { day = once(day, base(2)); continue; }
    if (eat(/^(?:明天|明日|tomorrow\b)/)) { day = once(day, base(1)); continue; }
    if ((m = eat(/^(下下|下|这|本)?个?(?:周|星期|礼拜)([一二三四五六日天])(?![点时])/))) {
      const to = dayOf(m[2]!), monday = (today.getDay() + 6) % 7;
      day = once(day, base(m[1] === undefined ? (to - today.getDay() + 7) % 7 : { 这: 0, 本: 0, 下: 7, 下下: 14 }[m[1] as "下"] - monday + ((to + 6) % 7)));
      continue;
    }
    if (RegExp("^next " + EN_DAY).test(s)) throw new Unclear("day", text); // this week's or the one after: people differ
    if ((m = eat(RegExp("^(?:on |this )?(" + EN_DAY + ")")))) { day = once(day, base((EN.indexOf(m[1]!.slice(0, 3)) - today.getDay() + 7) % 7)); continue; }
    const at = /^(?:on |the )?(?=\d{4}[-/.年]|[\d${HAN}]|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.exec(s);
    if (at) { const before = s; s = s.slice(at[0].length); const d = date(); if (d) { day = once(day, d); continue; } s = before; }
    // The clock.
    const p = PERIODS.find(([re]) => re.test(s));
    if (p) { eat(p[0]); period = once(period, p[1]); continue; }
    if (eat(/^(?:at )?noon\b/)) { clock = once(clock, { h: 12, m: 0 }); continue; }
    if ((m = eat(/^(?:at )?(\d{1,2}):(\d{2})(?!\d)(?::00)?(?: ?(am|pm)\b)?/))) { clock = once(clock, { h: +m[1]!, m: +m[2]!, colon: true, zero: m[1]!.startsWith("0"), half: m[3] as "am" | undefined }); continue; }
    if ((m = eat(/^(?:at )?(\d{1,2}) ?(am|pm)\b/))) { clock = once(clock, { h: +m[1]!, m: 0, half: m[2] as "am" }); continue; }
    if ((m = eat(/^at (\d{1,2})(?:(?: o'?clock)|(?![\d:]))/))) { clock = once(clock, { h: +m[1]!, m: 0 }); continue; }
    if ((m = eat(RegExp("^" + N + "(?:点钟?|时)(?:(半)|([一三13])刻|(?:过)?" + N + "分?)?(?:整)?")))) { clock = once(clock, { h: num(m[1]!), m: m[2] ? 30 : m[3] ? num(m[3]) * 15 : m[4] ? num(m[4]) : 0 }); continue; }
    throw new Unclear("words", s);
  }
  if (offset !== undefined) {
    if (day || days || until || period || clock || offset <= 0) throw new Unclear("words", text);
    const at = Math.ceil((now + offset) / 60_000) * 60_000;
    if (offset > FAR) throw new Unclear("far", text);
    if (!daytime(at)) throw new Unclear("night", text);
    return { at, exact: false };
  }
  if (clock === undefined) throw new Unclear("none", text);
  const h = hour(clock, period, full, text), minute = clock.m;
  if (!(minute >= 0 && minute < 60)) throw new Unclear("words", text);
  if (days) {
    if (day || days.length === 0) throw new Unclear("words", text);
    const end = until ?? base(USUAL_DAYS), repeat: Repeat = { days: [...days].sort(), hour: h, minute, until: new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59).getTime() };
    if (repeat.until - now > FAR + DAY) throw new Unclear("far", text);
    const at = nextTime(repeat, now);
    if (at === null) throw new Unclear("past", text);
    return { at, exact: true, repeat };
  }
  if (until) throw new Unclear("words", text);
  const on = day ?? base(0), at = new Date(on.getFullYear(), on.getMonth(), on.getDate(), h, minute).getTime();
  if (at <= now && !(roll && !day)) throw new Unclear("past", text);
  if (at - now > FAR) throw new Unclear("far", text);
  return { at, exact: true, ...(day ? {} : { bare: true as const }) };
}

function hour(c: { h: number; colon?: boolean; zero?: boolean; half?: "am" | "pm" }, period: Period | undefined, full: boolean, text: string): number {
  const { h } = c, no = (why: Doubt = "words"): never => { throw new Unclear(why, text); };
  if (!(h >= 0 && h < 24)) return no();
  if (c.half) return h < 1 || h > 12 || (period === "morning" && c.half === "pm") || ((period === "afternoon" || period === "evening") && c.half === "am") ? no() : (h % 12) + (c.half === "pm" ? 12 : 0);
  if (period === "dawn") return h === 12 ? 0 : h <= 6 ? h : no();
  if (period === "morning") return h >= 1 && h <= 12 ? h : no();
  if (period === "noon") return h === 11 || h === 12 || h === 13 ? h : h === 1 || h === 2 ? h + 12 : no();
  if (period === "afternoon") return h >= 12 && h < 19 ? h : h >= 1 && h <= 7 ? h + 12 : no();
  if (period === "evening") return h >= 17 ? h : h >= 5 && h <= 11 ? h + 12 : no(h === 12 || h === 0 ? "half" : "words");
  // A bare 3 can be either; 9 is the morning, as people say it.
  return h >= 8 || h === 0 || c.zero || (full && c.colon) ? h : no("half");
}
