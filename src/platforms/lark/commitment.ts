// Wording that commits the user (#129): taking on work, promising a time, agreeing to a plan. The user decides
// that, through `party send --ask`. Narrow on purpose: a fact ("看了日志，是 token 过期") must pass.
const COMMIT_PATTERNS: RegExp[] = [
  /(?:我们这边|我这边|我们|咱们|这边|我)(?:来|会|去|就|马上)(?:改|做|修|弄|搞|处理|跟进|加|安排|上线|发版)(?![了过])/g,
  /(?:服务端|后端|前端|客户端)来(?:改|做|修|弄|搞|处理|跟进|加)/g,
  /(?:今天|今晚|明天|明早|后天|下午|晚上|马上|待会儿?|一会儿?|稍后|这周|本周|下周)(?:内|之前|前)?就?(?:给你|给到|发你|改好|修好|搞定|弄好|上线|上正式|上生产|合进|合到|提测|发版|交付)(?![的了过])/g,
  /(?:可以|行|好的?|没问题|OK|ok)[，,、 ]+(?:做|改|搞|弄|安排)(?![法式到成])/g,
  /(?:同意|答应)(?:你们?)?的?(?:方案|做法|说的|这个)|就?按你们?(?:说的|的方案)(?:来|做|办|改)|包在我身上|交给我|安排上/g,
  /\b(?:I|we)(?:'ll| will)\s+(?:fix|do|change|handle|ship|add|update|implement|deploy|merge|take care)\b/gi,
  /\b(?:by|before)\s+(?:today|tonight|tomorrow|EOD|end of (?:day|the day|week)|this week|next week)\b/gi,
  /\b(?:sounds good|agreed|deal)\b[,.! ]*(?:let's|I'll|we'll)/gi,
];

/** Excerpts of `text` that commit the user to work, a time or someone's plan. */
export function commitmentHits(text: string): string[] {
  const hits: string[] = [];
  for (const re of COMMIT_PATTERNS) for (const m of text.matchAll(re)) hits.push(m[0]);
  return [...new Set(hits)];
}
