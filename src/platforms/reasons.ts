// Everything that keeps a message back is said at once: told one by one, a session wrote the same message anew for each (#800).
import type { Locale } from "../i18n.ts";

const head: Record<Locale, (n: number) => string> = {
  en: (n) => "Not sent, for " + n + " reasons. Put all of them right, then send it once:",
  zh: (n) => "没发出去，要改的有 " + n + " 处，一起改完再发一次：",
  ja: (n) => "送信していません。理由は " + n + " つあります。すべて直してから、もう一度だけ送ってください：",
  es: (n) => "No enviado, por " + n + " motivos. Corrígelos todos y envíalo una sola vez:",
};
/** What each reason begins with where it stands alone. */
const ALONE = /^(?:shikigami [a-z]+: )?(?:not sent(?: yet)?[:.,] ?|(?:aún )?no enviado[:.,] ?|没发出去[：，。] ?|还没发[：，。] ?|(?:まだ)?送信していません[：、。] ?)/i;
const upper = (s: string): string => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/** One reason stays as it is; undefined: nothing speaks against it. */
export function together(reasons: readonly (string | undefined)[], lang: Locale): string | undefined {
  const all = [...new Set(reasons.filter((r): r is string => r !== undefined && r !== ""))];
  return all.length < 2 ? all[0] : [head[lang](all.length), ...all.map((r, i) => i + 1 + ". " + upper(r.replace(ALONE, "")).replace(/\n/g, "\n   "))].join("\n");
}
