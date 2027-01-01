// /latest.json: the newest version, for a Shikigami that cannot reach GitHub, and what each version brought, for one that is
// behind (../src/whats-new.ts). The page is made with the site, and worker.ts puts the newest version into it.
import { news } from "../src/news.ts";
import type { Said, Version, Lines } from "../src/whats-new.ts";
import type { Release } from "./changelog.ts";
import { TITLES } from "./notes.ts";

/** Of each version the first heading of its notes that is there in every language, and its line for agents. */
export function versions(list: readonly Release[]): Said["versions"] {
  return Object.fromEntries(list.map(({ version, date, text }): [string, Version] => {
    const title = [...text.matchAll(/^##+ (.+)$/gm)].map((m): Partial<Lines> => ({ en: m[1]!.trim(), ...TITLES[m[1]!.trim()] })).find((x): x is Lines => !!x.zh && !!x.ja && !!x.es);
    return [version, { day: date, ...(title ? { title: { en: title.en, zh: title.zh, ja: title.ja, es: title.es } } : {}), ...(news[version] ? { news: { en: news[version].en, zh: news[version].zh, ja: news[version].ja, es: news[version].es } } : {}) }];
  }));
}

const PAGE = "https://github.com/leeguooooo/shikigami/releases/latest";
/** Without an answer from GitHub no version is named: the one that was the newest when the site was made may have been taken back. */
export async function newest(ask: typeof fetch = fetch): Promise<string | undefined> {
  try {
    const r = await ask(PAGE, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(4000) });
    return /^https:\/\/github\.com\/leeguooooo\/shikigami\/releases\/tag\/v(\d+\.\d+\.\d+)$/.exec(r.headers.get("location") ?? "")?.[1];
  } catch { return undefined; }
}
