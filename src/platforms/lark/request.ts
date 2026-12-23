// Wording that asks somebody else for something or gives them work. Sent as the user, "send it to me once it is
// decided" reads as an order, and to the wrong person it embarrasses them. Such a message needs a reason first.
// Questions about facts ("哪个接口报错") and thanks pass.
const REQUEST_PATTERNS: RegExp[] = [
  /(?:发|传|贴|丢|甩|提供|同步|告诉|通知)(?:给)?(?:我们|我|这边)(?![\p{Script=Han}]{0,4}[了过的])(?:一?下|一份|一声|吧|哈)?/gu,
  /(?:定了|有了|好了|完了|出来|到时候?|回头|确认后|确定后|拿到后?)(?:之后|以后|就|再|后)?(?:发|给|传|说|告诉|同步|通知)(?:我们|我|一?下|一声)/g,
  /(?<!别|不用|不)(?:给我们?|给这边)(?:一?下|一个|一份|个|份|发|提供|开|配)(?![\p{Script=Han}]{0,3}[了过的])/gu,
  /(?:麻烦|辛苦|劳烦|拜托)(?!了|啦|你了|您了|大家了|[，。！!,.\s]|$)[^，。\n]{1,12}/g,
  /帮(?:我们?|忙)(?!了|过)[^，。\n]{1,10}/g,
  /(?:你们?|您|@[^\s@]{1,20}\s*)(?:那边|这边)?(?:来|去|先|再)?(?:改|查|看|确认|提供|处理|弄|加|补|发|定|配|跟进|安排)(?:一?下|吧|一个|一份)/g,
  /\b(?:can|could|would|will) you (?:please )?(?:send|share|provide|give|check|fix|add|look|confirm|update|change|make)\b/gi,
  /\bplease (?:send|share|provide|give|check|fix|add|look|confirm|update|change|let (?:me|us) know)\b/gi,
  /\b(?:send|give|get|ping) (?:me|us)\b/gi,
];

export function requestHits(text: string): string[] {
  const hits: string[] = [];
  for (const re of REQUEST_PATTERNS) for (const m of text.matchAll(re)) hits.push(m[0].trim());
  return [...new Set(hits)];
}

/** A person the user answers to, going by what the user confirmed about them. */
export const isSuperior = (role: string): boolean => /老板|上级|领导|总经理|创始人|董事|\b(?:boss|ceo|founder|my manager|supervisor)\b|上司|社長|jef[ea]/i.test(role);
