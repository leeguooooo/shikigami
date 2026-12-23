// How the user answers a question with a reaction.
const YES = new Set(["THUMBSUP", "OK", "DONE", "CheckMark"]);
const NO = new Set(["ThumbsDown", "No", "CrossMark"]);

/** The user's own reaction on an ask: yes, no, or null (none, or both kinds). Other people's reactions do not count. */
export function verdict(reactions: Array<{ emoji?: string; by?: string }>, self: string): "yes" | "no" | null {
  const mine = reactions.filter((r) => r.by === self).map((r) => r.emoji ?? "");
  const yes = mine.some((e) => YES.has(e));
  const no = mine.some((e) => NO.has(e));
  return yes === no ? null : yes ? "yes" : "no";
}
