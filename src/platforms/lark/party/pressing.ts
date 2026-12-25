// In a group whose every message is for the session (--all): which of them cannot wait a few minutes for the others.
// Rather once too often: a question that nobody else was asked, trouble, our name, or an answer to what we asked.
import { selfNameHits } from "./party.ts";

const ASKS = /[?？¿]|[吗么呢]\s*[。.!！~～]*$|谁|怎么|为什么|为啥|哪[个里些]|多少|几点|什么时候|能不能|能否|可不可以|是不是|有没有|帮|麻烦|请|[看查]一?下|か[。\s]*$|ください|お願い|教えて|^\W*(?:who|what|when|where|why|how|which|can|could|is|are|does|did)\b|\b(?:please|can (?:you|someone|anyone)|could you|anyone|anybody|help)\b|por favor|ayuda/iu;
export const TROUBLE = /报错|出错|错误|失败|异常|挂了|崩|卡[住死]|超时|[打登连进加看收][^，。]{0,3}不[开上了出到]|用不了|没反应|不能用|不对|有问题|故障|告警|报警|エラー|失敗|落ち|動か|できない|\b(?:errors?|fail(?:s|ed|ing|ure)?|down|broken|crash\w*|time ?out|stuck|alert)\b|(?:can|does|is|do|won)n?['’]t|cannot|\bfalla|no funciona|ca[ií]d[oa]/iu;
/** "I'll have a look" asks nobody. */
const OWN_WORK = /我们?(?:这边)?(?:来|去|先|再)?[看查问]一?[下看]/gu;
export const asks = (text: string): boolean => ASKS.test(text.replace(OWN_WORK, ""));

/** Our own question in the group, and whom it was put to (nobody in particular: anyone may answer). */
export interface Wait { at: number; of: string[] }
export const WAIT_MS = 60 * 60_000;

export function pressing(m: { text: string; from?: string; /** @-mentions somebody else or replies to them. */ toOthers: boolean }, names: readonly string[], wait: Wait | undefined, now: number): boolean {
  if (selfNameHits(m.text, names).length > 0) return true;
  if (wait !== undefined && now - wait.at < WAIT_MS && (wait.of.length > 0 ? m.from !== undefined && wait.of.includes(m.from) : !m.toOthers)) return true;
  return !m.toOthers && (asks(m.text) || TROUBLE.test(m.text));
}
