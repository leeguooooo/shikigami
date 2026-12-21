/** Normalize only the command token. Preserve the remainder, including quoted text. */
const aliases = new Map([
  ["启动", "start"],
  ["继续", "continue"],
  ["停止", "stop"],
  ["值守", "attend"],
  ["后台", "background"],
  ["批准", "approve"],
]);
export function commandText(content: string) {
  return content.replace(/^\/([^\s]+)(?= |$)/, (whole, name: string) =>
    aliases.has(name) ? "/" + aliases.get(name) : whole,
  );
}

export function marked(content: unknown): content is string {
  return (
    typeof content === "string" && /^\[(?:shikigami|式神)\]/i.test(content)
  );
}
export function unmark(content: string) {
  return content.replace(/^\[(?:shikigami|式神)\]\s*/i, "");
}
