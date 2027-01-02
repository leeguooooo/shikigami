// What somebody is to the user, sorted into a few kinds. What is plain is settled here without a model: a remark that is
// nothing but such a word. All else is a guess from the chat that has to name its lines, and that shows on which days and
// from what sort of talk it is, never the words themselves.
export const KINDS = ["family", "friend", "classmate", "colleague", "former", "client", "service", "online"] as const;
export type Kind = (typeof KINDS)[number];
/** What sort of talk shows it. remark: the name the user gave them. */
export const SIGNS = ["address", "home", "school", "work", "trade", "hobby", "daily", "remark"] as const;
export type Sign = (typeof SIGNS)[number];
export interface Why { days: string[]; signs: Sign[] }
export interface Relation { kind: Kind; text: string; why: Why }

const KIN = /(?<![学师])[哥姐弟妹]|妈|爸|父|母|爷|奶奶|外公|外婆|姥|老公|老婆|妻|丈夫|爱人|儿子|女儿|舅|姨|叔|伯|姑|嫂|媳妇|女婿|外甥|侄[子女]|孙[子女]|外孙|婶婶|家人|亲戚|表[兄亲]|堂[兄亲]|家族|兄|姉|息子|娘|夫|祖[父母]|\b(?:mother|mom|mum|father|dad|parent|sister|brother|wife|husband|son|daughter|uncle|aunt|cousin|grand\w+|family|madre|mamá|padre|papá|herman[oa]|espos[oa]|marido|hij[oa]|tí[oa]|prim[oa]|abuel[oa]|familia)\b/iu, OTHERS = /同学|朋友|同事|老师|客户|哥们|兄弟|大夫|医生|老板|房东|师[兄姐弟妹]|学[长姐弟妹]|friend|classmate|colleague|amig[oa]/iu;
const CLOSE = /朋友|同学|闺蜜|哥们|对象|恋人|friend|classmate|\bdate\b|友[人達だ]|同級生|恋人|amig[oa]|novi[oa]|compañer[oa] de (?:clase|piso)/iu;
export const family = (relation: string): boolean => KIN.test(relation) && !OTHERS.test(relation);
/** Is that somebody of the user's private life? */
export const near = (relation: string): boolean => family(relation) || CLOSE.test(relation);
const WORDS: [Kind, RegExp][] = [
  ["former", /前同事|(?:以前|之前|过去)的?同事|former (?:colleague|co-?worker)|ex-?(?:colleague|co-?worker)|元同僚|ex-?compañer[oa]|antigu[oa] (?:compañer[oa]|colega)/iu],
  ["classmate", /同学|校友|同窗|师[兄姐弟妹]|学[长姐弟妹]|classmate|schoolmate|同級生|compañer[oa] de clase/iu],
  ["colleague", /同事|colleague|co-?worker|同僚|compañer[oa] de trabajo|\bcolega\b/iu],
  ["client", /客户|合作(?:方|伙伴)|供应商|甲方|乙方|客戶|\bclient\b|customer|supplier|business partner|取引先|顧客|\bcliente\b|proveedor/iu],
  ["service", /邻居|中介|快递|外卖|医生|大夫|房东|物业|师傅|家政|保姆|教练|司机|老师|销售|客服|neighbou?r|landlord|courier|doctor|teacher|coach|\bagent\b|近所|大家さん|医者|配達|vecin[oa]|caser[oa]|médic[oa]|profesor|repartidor/iu],
  ["online", /网友|粉丝|群友|online friend|follower|\bfan\b|ネットの|フォロワー|de internet|seguidor/iu],
];
/** The kind that a word for somebody belongs to. Undefined: none that is certain. */
export const kindOf = (text: string): Kind | undefined => WORDS.find(([, re]) => re.test(text))?.[0] ?? (family(text) ? "family" : near(text) || /战友|发小|室友/u.test(text) ? "friend" : undefined);

// A remark has to be nothing but the word: "Brother Wang", "Boss Li" and "Teacher Zhao" are courtesies.
const ALONE = /^(?:我的?)?(?:老?妈妈?|老?爸爸?|母亲|父亲|老婆(?:大人)?|老公|媳妇|爷爷|奶奶|外公|外婆|姥姥|姥爷|儿子|女儿|闺女|[大二三四小]?(?:舅舅?|姨妈?|姑姑?|姑妈|伯伯|叔叔|舅妈|姨父|姨夫|姨丈|姑父|姑夫|姑丈|婶婶|伯母|舅母|舅父|叔公|姨奶奶)|[大二三四]?表?堂?(?:哥哥|姐姐|弟弟|妹妹)|表[哥姐弟妹]|堂[哥姐弟妹]|姐夫|妹夫|嫂子|弟媳|外甥女?|侄[子女]|孙[子女]|外孙女?|亲戚|(?:小学|初中|高中|大学|老)?同学|前同事|房东|物业|快递|中介|邻居|mom|mum|dad|mother|father|wife|husband|landlord|母|父|妻|夫|姉|妹|兄|弟|大家さん|mamá|papá|madre|padre|casero|casera)$/iu;
/** What the remark alone settles. Families have words that kindOf does not take for certain, so they are named here. */
export function fromRemark(remark: string): Relation | undefined {
  const text = remark.trim();
  if (!ALONE.test(text)) return undefined;
  const kind = kindOf(text) ?? "family";
  return { kind, text, why: { days: [], signs: ["remark"] } };
}

const REMARK: [string, RegExp][] = [["a title for a boss, often a courtesy", /.总$|老板|boss/iu], ["teacher, often a courtesy", /老师|先生$|teacher|profe/iu], ["elder brother, sister, aunt or uncle, often a courtesy", /.[哥姐叔姨]$/u], ["school", /同学|大学|高中|初中|小学|\d+级|\d+班|classmate|school/iu], ["company", /公司|集团|有限|前台|\b(?:ltd|inc|corp)\b/iu], ["service", /中介|快递|物业|房东|维修|装修|保险|房产|医生|大夫|司机|销售|客服/u], ["client or supplier", /客户|供应商|甲方|client|supplier/iu]];
export type CircleKind = "primaryClass" | "family" | "primary" | "classmate" | "school" | "gaming" | "neighbor" | "work" | "parents";
// First match wins. A class parents' group is not a reunion, and a company can call itself a family.
// Some topics help distinguish a trade or a fan club but do not describe a circle on the card.
const GROUP: [CircleKind | undefined, string, RegExp][] = [
  ["parents", "parents of pupils", /家长|家長|家校|保護者|\bparents?\b|padres de familia/iu],
  [undefined, "home building or shopping", /家装|家具|团购|拼单|拼团|代购|二手交易/u],
  [undefined, "fans", /粉丝|粉絲|后援会|\bfans?\b/iu],
  ["neighbor", "neighbours", /业主|小区|邻居|邻里|物业|住户|町内会|\bneighbou?rs?\b|vecinos/iu],
  ["work", "company", /公司|部门|项目|工作群|工作组|同事|团队|离职|同僚|職場|\b(?:office|work|company|coworkers|equipo de trabajo)\b/iu],
  ["gaming", "gaming", /游戏|遊戲|开黑|战队|电竞|手游|网游|王者荣耀|吃鸡|英雄联盟|原神|ゲーム|\b(?:games?|gaming|gamers?|esports|videojuegos)\b/iu],
  ["primaryClass", "primary school classmates", /(?:小学|小學).{0,12}(?:同学|同學|同窗|同級生)|\b(?:primary|elementary) school classmates\b/iu],
  ["primary", "primary school", /小学|小學|\b(?:primary|elementary) school\b|\bprimaria\b/iu],
  ["classmate", "classmates", /同学|同學|同窗|同級生|クラスメイト|\bclassmates?\b|compañeros de clase/iu],
  ["school", "school", /校友|学校|校园|中学|大学|高中|初中|幼儿园|[一二三四五六七八九十0-9]+(?:年?级|班)|同窓|\b(?:school|alumni|class of|university|escuela|universidad)\b/iu],
  ["family", "family", /家族|一家人|家人|亲戚|親戚|亲属|亲友|大家庭|家庭群|\b(?:family|relatives|familia)\b/iu],
  ["work", "company", /\bteam\b/iu],
];
const topic = (name: string) => { const title = name.normalize("NFKC"); return GROUP.find(([, , re]) => re.test(title)); };
/** Local display only. Keep distinct rooms with identical titles, count a shared room only once. */
export function circleHints(rooms: readonly { chat: string; name: string; category?: CircleKind }[]): { kind: CircleKind; count: number }[] {
  const counts = new Map<CircleKind, number>(), seen = new Set<string>();
  for (const { chat, name, category } of rooms) {
    if (!chat || seen.has(chat)) continue;
    const kind = category ?? topic(name)?.[0];
    if (!kind) continue;
    seen.add(chat);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return [...counts].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
}
const first = (list: [string, RegExp][], text: string): string[] => { const hit = list.find(([, re]) => re.test(text)); return hit ? [hit[0]] : []; };
/** What a remark and the names of shared groups are like. The names themselves stay here. */
export const hintsOf = (remark: string, groups: readonly string[]): string[] => [...first(REMARK, remark).map((h) => "the owner's name for them has: " + h), ...new Set(groups.flatMap((g) => topic(g)?.[1] ?? []).map((h) => "both are in a group like: " + h))];

export const RELATION = 'relation: what they are to "me". Give "kind", one of "family" (relatives, wife or husband), "friend", "classmate", "colleague" (works with "me" now), "former" (worked with "me" and one of the two left; only if a line says so), "client" (client, supplier or business partner), "service" (neighbour, agent, courier, doctor, landlord, teacher, repairs) or "online" (known only from the net, a fan); as value a word for it, such as mother, classmate or former colleague; and "signs", what sort of lines show it: "address" (how they address each other), "home" (family matters), "school", "work", "trade" (buying, or a service), "hobby", "daily" (everyday talk). ' +
  "A courtesy such as Boss, Brother, Sister or Teacher, a joke or a nickname such as husband among friends is no proof of any kind. Friendly talk alone does not make a colleague or client a friend. Hints, if there are any, can mislead: without lines that show the same they count for nothing. " +
  "It is shown as a guess with what it rests on, so where some lines point to a kind and none speaks against it, give the likeliest one, although it is not certain. ";
/** Lines in which one of the two may say that they no longer work together. */
export const PARTED = /离职|辞职|前同事|前公司|前东家|老东家|跳槽|(?:以前|之前|当年|那时).{0,8}(?:同事|公司|一起上班|共事)|(?:former|old|ex)[- ]?(?:colleague|co-?worker|company|job)|used to work|left the company|quit (?:my|the) job|退職|元同僚|前の会社|転職|dej(?:é|aste|ó) la empresa|excompañer|antigu[oa] (?:empresa|trabajo)/iu;

/** One answer about a relation, checked against its lines. gone: does this line speak of having left? */
export function relationIn(x: { kind?: unknown; value?: unknown; signs?: unknown }, days: readonly string[], gone: boolean): Relation | undefined {
  const text = typeof x.value === "string" ? x.value.trim() : "", signs = [...new Set(Array.isArray(x.signs) ? x.signs : [])].filter((s): s is Sign => s !== "remark" && (SIGNS as readonly unknown[]).includes(s));
  // The word counts more than the kind: that is what the user reads.
  const kind = kindOf(text) ?? KINDS.find((k) => k === x.kind);
  if (text === "" || kind === undefined || signs.length === 0 || days.length === 0 || ((kind === "former" || x.kind === "former") && (!gone || kind !== "former"))) return undefined;
  return { kind, text, why: { days: [...new Set(days)].sort().slice(-5), signs: signs.slice(0, 3) } };
}
/** "A friend" says less than what is noted already. */
export const vaguer = (kind: Kind, than: Kind | undefined): boolean => than !== undefined && than !== kind && ["friend", "online"].includes(kind) && !["friend", "online"].includes(than);
