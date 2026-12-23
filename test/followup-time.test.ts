// Times as the user says them: a clear one is taken as said, an unclear one is never guessed.
import { expect, test } from "bun:test";
import { nextTime, Unclear, when, type Doubt } from "../src/platforms/lark/followup-time.ts";
import { follow, intent } from "../src/platforms/lark/oncall-policy.ts";
import { graveHits } from "../src/platforms/lark/request.ts";

const NOW = new Date(2026, 11, 23, 14, 0).getTime(); // a Wednesday
const at = (month: number, day: number, h: number, m = 0, year = 2026) => new Date(year, month - 1, day, h, m).getTime();
const doubt = (text: string): Doubt | undefined => { try { when(text, NOW); return undefined; } catch (e) { return (e as Unclear).why; } };

test("one time, in Chinese and English", () => {
  const times: [string, number][] = [
    ["明早九点", at(12, 24, 9)], ["下午三点半", at(12, 23, 15, 30)], ["明晚八点", at(12, 24, 20)], ["周五上午10点", at(12, 25, 10)], ["下周一 9:30", at(12, 28, 9, 30)],
    ["1月5日上午十点", at(1, 5, 10, 0, 2027)], ["25号九点一刻", at(12, 25, 9, 15)], ["2026-12-24 03:30", at(12, 24, 3, 30)], ["三天后上午十点", at(12, 26, 10)],
    ["tomorrow 9am", at(12, 24, 9)], ["on Friday at 14:00", at(12, 25, 14)], ["Dec 25 at noon", at(12, 25, 12)], ["２小时后", at(12, 23, 16)], ["in half an hour", at(12, 23, 14, 30)],
  ];
  for (const [text, time] of times) expect([text, when(text, NOW).at]).toEqual([text, time]);
  expect(when("两小时后", NOW).exact).toBeFalse();
});

test("what could mean two things, is over or is not understood is refused", () => {
  const cases: [string, Doubt][] = [["明早", "none"], ["", "none"], ["明天三点", "half"], ["tomorrow at 3", "half"], ["今晚十二点", "half"], ["今天九点", "past"], ["这周一九点", "past"], ["2月30日九点", "words"],
    ["有空的时候", "words"], ["明天上午九点到十点", "words"], ["next Monday 9am", "day"], ["2028-01-01 09:00", "far"], ["10小时后", "night"], ["每天", "none"], ["每周九点", "words"]];
  for (const [text, why] of cases) expect([text, doubt(text)]).toEqual([text, why]);
});

test("repeating: its days, and an end in any case", () => {
  expect(when("每个工作日 9:30 到 12月31日", NOW)).toMatchObject({ at: at(12, 24, 9, 30), repeat: { days: [1, 2, 3, 4, 5], hour: 9, minute: 30, until: new Date(2026, 11, 31, 23, 59, 59).getTime() } });
  expect(when("every Monday and Thursday 10am", NOW).repeat!.days).toEqual([1, 4]);
  const daily = when("每天九点", NOW).repeat!;
  expect(new Date(daily.until).toDateString()).toBe(new Date(2027, 0, 22).toDateString()); // 30 days when nothing is said
  expect(nextTime(daily, at(1, 22, 8, 0, 2027))).toBe(at(1, 22, 9, 0, 2027));
  expect(nextTime(daily, at(1, 22, 10, 0, 2027))).toBeNull();
  expect(doubt("每天九点 到 2028-01-01")).toBe("far");
});

test("a message to oneself is taken apart; other commands stay what they were", () => {
  expect(intent("式神 明早九点问下小林好了没？")).toEqual({ action: "follow", op: "add", when: "明早九点", rest: "小林好了没？" });
  expect(follow("Shikigami tomorrow 9am ask Karl if it is done")).toEqual({ op: "add", when: "tomorrow 9am", rest: "Karl if it is done" });
  expect(follow("式神 明天上午十点在登录联调群里问下好了没")).toEqual({ op: "add", when: "明天上午十点", rest: "好了没", group: "登录联调群" });
  expect(follow("式神 明早九点微信上问下小林好了没")).toMatchObject({ when: "明早九点", wechat: true });
  expect(follow("式神 问下小林好了没")).toMatchObject({ op: "add", when: "" });
  expect(follow("式神 跟进")).toEqual({ op: "list" });
  expect(follow("式神 取消跟进 3")).toEqual({ op: "cancel", id: "3" });
  expect(follow("式神 跟进 3 改到 明天上午十点")).toEqual({ op: "move", id: "3", when: "明天上午十点" });
  expect(follow("Shikigami move follow-up 3 to tomorrow 10am")).toEqual({ op: "move", id: "3", when: "tomorrow 10am" });
  for (const line of ["式神 接管群 每日问答", "式神 我来接手群 跟进组", "式神 有什么问题", "式神 状态", "你现在接管了谁？"]) expect([line, follow(line)]).toEqual([line, null]);
  expect(intent("式神 接管群 每日问答")).toMatchObject({ action: "start", scope: "group" });
});

test("asking how a release stands is fine, having one done is not", () => {
  for (const x of ["上线了没", "v1.2 发生产了吗", "发版进度怎么样", "好了没", "if the release is out", "Is the deploy done?", "any news on the release"]) expect([x, graveHits(x)]).toEqual([x, []]);
  for (const x of ["把旧表删了吧", "帮忙上线一下", "能不能开一下权限", "你把密码发我", "to deploy it", "please get it deployed", "give me access", "Could you delete the table?", "Is it done? Then please deploy."]) expect([x, graveHits(x).length]).toEqual([x, 1]);
});

test("Japanese and Spanish times", () => {
  const times: [string, number][] = [
    ["明日9時", at(12, 24, 9)], ["明日の朝9時半", at(12, 24, 9, 30)], ["今日の午後3時", at(12, 23, 15)], ["今夜8時", at(12, 23, 20)], ["午後8時15分", at(12, 23, 20, 15)], ["明後日 10:00", at(12, 25, 10)], ["金曜日の午前10時", at(12, 25, 10)],
    ["来週の月曜9時", at(12, 28, 9)], ["12月25日正午", at(12, 25, 12)], ["1月5日10時", at(1, 5, 10, 0, 2027)], ["30分後", at(12, 23, 14, 30)], ["2時間半後", at(12, 23, 16, 30)], ["3日後の10時", at(12, 26, 10)], ["1/5 9時", at(1, 5, 9, 0, 2027)],
    ["mañana a las 9", at(12, 24, 9)], ["manana a las 9:30", at(12, 24, 9, 30)], ["mañana por la mañana a las 9 y media", at(12, 24, 9, 30)], ["hoy a las 5 de la tarde", at(12, 23, 17)], ["esta noche a las 8", at(12, 23, 20)], ["pasado mañana a las 10 menos cuarto", at(12, 25, 9, 45)],
    ["el lunes a las 9 de la mañana", at(12, 28, 9)], ["el martes a las 10", at(12, 29, 10)], ["a las 8 de la tarde del viernes", at(12, 25, 20)], ["el 25 de diciembre al mediodía", at(12, 25, 12)], ["el 3 de mayo a las 10h", at(5, 3, 10, 0, 2027)], ["en media hora", at(12, 23, 14, 30)],
    ["dentro de 2 horas", at(12, 23, 16)], ["mañana a las 4 p. m.", at(12, 24, 16)], ["el lunes de la semana que viene a las 9", at(12, 28, 9)], ["31/12 a las 10", at(12, 31, 10)],
  ];
  for (const [text, time] of times) expect([text, when(text, NOW).at]).toEqual([text, time]);
  const cases: [string, Doubt][] = [["明日3時", "half"], ["明日", "none"], ["来週の日曜9時", "day"], ["次の月曜9時", "day"], ["午後12時", "half"], ["今日9時", "past"], ["9時から10時", "words"], ["今度", "words"], ["10時間後", "night"], ["9時まで", "words"],
    ["mañana", "none"], ["mañana a las 3", "half"], ["el próximo lunes a las 9", "day"], ["el lunes que viene a las 9", "day"], ["hoy a las 9", "past"], ["mañana a las 12 de la noche", "half"], ["cuando puedas", "words"], ["mañana de 9 a 10", "words"], ["3/5 a las 10", "day"]];
  for (const [text, why] of cases) expect([text, doubt(text)]).toEqual([text, why]);
  for (const text of ["平日9:30 12月31日まで", "12月31日まで平日の9時半", "entre semana a las 9:30 hasta el 31 de diciembre", "de lunes a viernes a las 9 y media hasta el 31 de diciembre"])
    expect([text, when(text, NOW)]).toMatchObject([text, { at: at(12, 24, 9, 30), repeat: { days: [1, 2, 3, 4, 5], hour: 9, minute: 30, until: new Date(2026, 11, 31, 23, 59, 59).getTime() } }]);
  for (const text of ["毎週月曜日と木曜日の10時", "毎週月・木 10時", "todos los lunes y jueves a las 10", "cada lunes, jueves a las 10"]) expect([text, when(text, NOW).repeat!.days]).toEqual([text, [1, 4]]);
  for (const text of ["毎日9時", "毎朝9時", "todos los días a las 9", "cada día a las 9"]) expect([text, when(text, NOW).repeat!.days.length]).toEqual([text, 7]);
});

test("Japanese and Spanish messages to oneself", () => {
  expect(follow("Shikigami 明日9時に田中さんに終わったか聞いて")).toEqual({ op: "add", when: "明日9時", rest: "「田中」終わったか" });
  expect(follow("式神 明日 9時に、「Ana Ruiz」さんに進捗を確認してください。")).toEqual({ op: "add", when: "明日 9時", rest: "「Ana Ruiz」進捗" });
  expect(follow("Shikigami 平日の9時に開発グループで終わったか聞いて")).toEqual({ op: "add", when: "平日の9時", rest: "終わったか", group: "開発" });
  expect(follow("Shikigami 30分後にWeChatで田中さんに届いたか聞いて")).toMatchObject({ when: "30分後", wechat: true });
  expect(follow("Shikigami 田中さんに終わったか聞いて")).toMatchObject({ op: "add", when: "" });
  expect(follow("Shikigami mañana a las 9 pregunta a Ana si ya está")).toEqual({ op: "add", when: "mañana a las 9", rest: "Ana si ya está" });
  expect(follow("Shikigami el lunes a las 10 pregúntale a Ana, por favor, si ya está")).toMatchObject({ when: "el lunes a las 10" });
  expect(follow("Shikigami mañana a las 9 pregunta en el grupo Ventas si ya está")).toMatchObject({ rest: "grupo Ventas si ya está" });
  expect(follow("Shikigami pregunta a Ana si ya está")).toMatchObject({ op: "add", when: "" });
  for (const [line, f] of [["フォロー", { op: "list" }], ["seguimientos", { op: "list" }], ["フォロー 3 を取り消して", { op: "cancel", id: "3" }], ["cancela el seguimiento 3", { op: "cancel", id: "3" }], ["フォロー 3 を明日10時に変更して", { op: "move", id: "3", when: "明日10時" }],
    ["cambia seguimiento 3 a mañana a las 10", { op: "move", id: "3", when: "mañana a las 10" }], ["cambia el seguimiento 3 al lunes a las 10", { op: "move", id: "3", when: "el lunes a las 10" }]] as const) expect([line, follow("Shikigami " + line)]).toEqual([line, f] as never);
  for (const line of ["Shikigami 対応 田中", "Shikigami 状況", "Shikigami cubrir todo", "Shikigami estado", "Shikigami cubrir Ana"]) expect([line, follow(line)]).toEqual([line, null]);
});

test("a release asked about or ordered, in Japanese and Spanish", () => {
  const asked = ["リリースが終わったか", "本番に出ましたか", "デプロイの状況", "デプロイの進捗はどうですか", "もう公開されていますか", "権限は付与済みか", "いつリリースするか", "削除が完了したかどうか", "予約の取り消しが済んだか",
    "si ya está en producción", "cómo va el despliegue", "¿ya está desplegado?", "¿Está publicado?", "¿se ha publicado ya?", "«¿cuándo sale a producción?»", "¿Cómo va el despliegue?", "si el pago ha llegado", "si han dado acceso", "si ha comprobado el borrador", "\"Is it deployed?\""];
  for (const x of asked) expect([x, graveHits(x)]).toEqual([x, []]);
  const ordered = [
    // Access and secrets.
    "dame acceso al servidor", "¿me das acceso?", "si me das acceso", "si nos puede dar los accesos", "que me dé permisos", "pásame la llave", "envíame las credenciales", "cuál es la contraseña", "la clave de la API", "autorízame",
    "アクセス権をください", "サーバーのアクセス権を付与して", "アクセス権をもらえますか", "鍵を貸して", "ログイン情報を送って", "パスワードを教えて", "権限をつけてくれるか", "APIキーを共有して", "トークンを発行していただけますか",
    // Money.
    "comprar dos licencias", "cómprame una licencia", "gasta lo que haga falta", "que pague la factura", "págalo hoy", "transfiérele el dinero", "si puede hacer el reembolso", "ライセンスを購入して", "課金してください", "代金を払って", "振り込んで", "買っておいて", "返金できるか",
    // Deleting.
    "que borre la tabla", "bórrala", "elimínalo", "si borras la tabla", "ya borra la tabla", "vacía la base", "旧テーブルを削除して", "ログを消して", "データを消してもいいか", "DBを初期化して", "状況を見て削除して", "削除するか",
    // Releasing.
    "publicar la versión nueva", "publícalo", "lanzar la versión 1.2", "subir a producción", "súbelo a producción", "si puede desplegarlo", "¿puedes desplegarlo?", "despliégalo ya", "si ya está listo publícalo", "¿Ya está? Publícalo.", "本番にデプロイしてください", "リリースして", "公開して", "ロールバックして",
  ];
  for (const x of ordered) expect([x, graveHits(x).length]).toEqual([x, 1]);
  for (const x of ["si ya ha comprobado el informe", "si ha leído el borrador", "si comprende el plan", "会議は終わったか", "資料を確認したか"]) expect([x, graveHits(x)]).toEqual([x, []]);
});
