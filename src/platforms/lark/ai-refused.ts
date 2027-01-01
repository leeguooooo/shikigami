// The user hears it when their account may not use a model that they picked: from then on the usual one does the work.
import { AI_NAME, newlyRefused } from "../../ai.ts";
import { localeOf, type Locale } from "../../i18n.ts";
import { tell } from "./notify.ts";
import type { Desk } from "./oncall.ts";

const TEXT: Record<Locale, (ai: string, model: string) => { title: string; body: string }> = {
  zh: (a, m) => ({ title: "你的账号用不了 " + m, body: "先用 " + a + " 平常用的模型，不会停。明天再试一次，也可以到设置里换一个。" }),
  en: (a, m) => ({ title: "Your account cannot use " + m, body: "The usual model of " + a + " does the work, so nothing stops. It is tried again tomorrow. You can pick another one in the settings." }),
  ja: (a, m) => ({ title: "このアカウントでは " + m + " を使えません", body: a + " のいつものモデルで続けるので、止まりません。明日もう一度試します。設定で別のモデルも選べます。" }),
  es: (a, m) => ({ title: "Tu cuenta no puede usar " + m, body: "Sigue con el modelo habitual de " + a + ", así que nada se detiene. Mañana se prueba de nuevo. En los ajustes puedes elegir otro." }),
};
export function sayRefused(main: Desk, env: NodeJS.ProcessEnv = process.env): void {
  for (const x of newlyRefused(env)) {
    const w = TEXT[localeOf(main.get("locale"))](AI_NAME[x.id], x.model!);
    void tell(main, w.title + "\n" + w.body, { tier: "fyi", id: "ai-refused:" + x.id + "/" + x.model, title: w.title, body: w.body, open: { page: "settings" } }).catch(() => {});
  }
}
/** Beside everything else, as it can be any of the questions that finds out. */
export async function followRefused(main: Desk & { stopping?: boolean }): Promise<void> {
  while (!main.stopping) { try { sayRefused(main); } catch { /* next time */ } await Bun.sleep(20_000); }
}
