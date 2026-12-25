/** The user's own names that `text` uses, outside an @-mention (#130): the agent speaks as the user, so naming
 * them reads as the user talking about themselves in the third person. ASCII names match as whole words, any case. */
export function selfNameHits(text: string, names: ReadonlyArray<string>): string[] {
  const hits = new Set<string>();
  for (const raw of names) {
    const name = raw.trim();
    if ([...name].length < 2) continue;
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Not inside an identifier: a branch (fix/leo-zt1-x), a path (/Users/leo/), a mail (leo@…) or a host (leo.dev).
    const re = /^[\x00-\x7f]+$/.test(name)
      ? new RegExp("(?<![A-Za-z0-9_@/.\\-])" + esc + "(?![A-Za-z0-9_@/\\-]|\\.\\w)", "i")
      : new RegExp("(?<![A-Za-z0-9_@/.\\-])" + esc + "(?![A-Za-z0-9_@/\\-]|\\.\\w)");
    if (re.test(text)) hits.add(name);
  }
  return [...hits];
}
