// The mark on agent-written messages, in groups where the user wants one (`party label`).
const MARKS = { zh: ["[AI 代发] ", "[AI 代发，本人已确认] "], en: ["[sent by AI] ", "[sent by AI, approved by me] "] } as const;
/** `approved`: the user confirmed what the message carries out. */
export const mark = (body: string, approved = false): string => MARKS[/\p{Script=Han}/u.test(body) ? "zh" : "en"][approved ? 1 : 0] + body;
export function unmark(body: string): string {
  for (const m of Object.values(MARKS).flat()) if (body.startsWith(m)) return body.slice(m.length);
  return body;
}
