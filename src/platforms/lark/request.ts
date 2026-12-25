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

/** Something that runs is stopped, closed, blocked or deleted. */
const HALT = /(?:停|关|删|封|挡|禁|断)(?:掉|了|一下|下|住|用|除|开|吧|权限|(?=[，。！!,.\s]|$))|下掉|下线|停用|禁用|关闭|删除|吊销|作废|撤销|拦掉|拦住|清掉|清空|\b(?:stop|shut down|turn off|switch off|disable|delete|remove|revoke|block|drop|take down)\b|(?:止め|停止し|削除し|消し|無効にし|閉じ|遮断し)て|(?<!\p{L})(?:det[eé]n|para|apaga|cierra|borra|elimina|desactiva|revoca|bloquea)(?:l[oa]s?)?(?!\p{L})/iu;
/** Said to somebody, as something to do now or something they may do. */
const DO_IT = /麻烦|帮|请|先|直接|把|可以|吧|就行|尽快|马上|赶紧|都|@|你|您|\b(?:please|can you|could you|go ahead|you can|you may|let's|just)\b|ください|もらえ|いいです|お願い|(?<!\p{L})(?:por favor|puedes|pod[eé]is|ya)(?!\p{L})/iu;
/** Not to do it, already done, one's own work, somebody else's doing, or a question. */
const NOT_THAT = /(?:别|不要|不用|不能|不可以|先不|勿|没|未|不)[^，。]{0,6}(?:停|关|删|封|挡|禁|断|下|吊销|作废|撤销|拦|清)|(?:停|关|删|封|挡|断)不得|已|刚才?|昨天|早上|(?<!(?:可以|能|该|要)[^，。]{0,12})(?:停|关|删|封|挡|断|作废|吊销|撤销|下线|禁用|拦)(?:掉|好|住|用|除)?(?:了|过|的|着)(?!吧)|我(?:们|这边)?(?:来|去|先|会|已|把|自己|在)|他|[吗么?？]\s*$|\b(?:do ?n[o']t|never|not|already|was|were|has been|have been|I(?:'ll| will|'ve| have)|did)\b|ないで|ました|(?<!\p{L})(?:no|ya no|he|hemos)(?!\p{L})/iu;
/** Taking an app off a phone to install it again, clearing its cache, deleting a file on one's own computer: nobody else uses that. */
const REINSTALL = /重装|重新安装|再装|卸载|再インストール|\b(?:re-?install|uninstall)|(?<!\p{L})(?:reinstal|desinstal|vuelve a instalar)/iu;
const APP = /\bapp\b|客户端|安装包|アプリ|(?<!\p{L})aplicaci[oó]n/iu;
const DEVICE = /手机|真机|测试机|模拟器|平板|安卓|iphone|ipad|android|スマホ|実機|\b(?:phone|simulator|emulator|tablet)\b|(?<!\p{L})(?:m[oó]vil|tel[eé]fono)(?!\p{L})/iu;
const CACHE = /缓存|\bcaches?\b|キャッシュ|(?<!\p{L})cach[eé]/iu, CACHE_OF = /浏览器|本地|微信|飞书|页面|browser|chrome|safari|local|ブラウザ|navegador/iu;
const LOCAL_FILE = /本地的?[^，。]{0,6}(?:文件|目录|文件夹|日志|安装包|构建产物)|node_modules|DerivedData|\blocal (?:files?|folder|build|copy|log)\b|ローカルの?(?:ファイル|フォルダ)|(?<!\p{L})archivos? local/iu;
/** Shared by others, or not to be had back: always looked up first. */
const SHARED = /服务|进程|后端|接口|密钥|秘钥|规则|账号|帐号|账户|用户|数据|资料|记录|聊天|群|库|表|配置|权限|线上|生产|正式|集群|节点|容器|实例|任务|网关|后台|仓库|分支|共享|证书|redis|cdn|nginx|docker|k8s|サーバ|サービス|データ|アカウント|本番|鍵|ルール|\b(?:servers?|services?|keys?|tokens?|rules?|accounts?|data|databases?|db|tables?|config\w*|prod\w*|cluster|pods?|cron|jobs?|repo\w*|branch\w*|shared|certs?|certificates?|users?|secrets?)\b|(?<!\p{L})(?:servidor|servicio|clave|regla|cuenta|datos|producci[oó]n)/iu;
/** More than deleting: also stopped, closed, blocked, taken back. */
const OTHER_HALT = /停|关|封|挡|禁|断|下线|下架|下掉|吊销|作废|撤销|拦|\b(?:stop|shut|turn off|switch off|disable|revoke|block|take down)\b/iu;
function ownDevice(part: string, all: string): boolean {
  if (SHARED.test(part) || OTHER_HALT.test(part)) return false;
  if (LOCAL_FILE.test(part)) return true;
  // The app or the phone may be named in another part. Then nothing shared may be named anywhere: it could be that.
  const near = (re: RegExp) => re.test(part) || (!SHARED.test(all) && re.test(all));
  if (CACHE.test(part)) return CACHE_OF.test(part) || near(APP) || near(DEVICE);
  return (REINSTALL.test(part) && (near(APP) || near(DEVICE))) || (APP.test(part) && (near(REINSTALL) || DEVICE.test(part)));
}
/** "You can switch it off", "delete that one": wrong by a detail, it breaks something that is in use. */
export function haltHits(text: string): string[] {
  const all = text.normalize("NFC");
  return [...new Set(all.split(/[，。；！？,;!?\n]+|\.(?=\s|$)/u).map((x) => x.trim()).filter((x, i, a) => HALT.test(x) && (DO_IT.test(x) || (i > 0 && /@|麻烦|帮|please/i.test(a[i - 1]!))) && !NOT_THAT.test(x) && !ownDevice(x, all)).map((x) => x.slice(0, 60)))];
}

/** A person the user answers to, going by what the user confirmed about them. */
export const isSuperior = (role: string): boolean => /老板|上级|领导|总经理|创始人|董事|\b(?:boss|ceo|founder|my manager|supervisor)\b|上司|社長|jef[ea]/i.test(role);

/** Production, deleting data, money, access and secrets: having it done, not asking how it stands. */
const GRAVE = /发(?:布)?到?(?:生产|正式|线上)|上(?:生产|正式|线)|推(?:到|上)?(?:生产|正式|线上)|发版|部署|回滚|删|清(?:空|掉|库|表)|转账|打款|付款|付钱|退款|充值|汇款|权限|密钥|密码|令牌|验证码|\b(?:deploy|releas|ship|roll(?:ed|ing)? ?back|delet|drop|truncat|wip|refund|transfer|grant|revok)(?:e|s|es|ed|ped|ping|ing|ment|ments)?\b|\b(?:pay|pays|paid|wire|money|permissions?|access|passwords?|secrets?|tokens?|credentials|api keys?)\b/iu;
const GRAVE_JA = /本番|デプロイ|リリース|公開|配信|切り戻|巻き戻|ロールバック|削除|消去|破棄|初期化|(?<!取り?)消[しすさせそ]|送金|入金|振り?込|払[いうえっわ]|返金|課金|購入|決済|買[いうえっわ]|お金|権限|アクセス|パスワード|パスコード|暗証番号|トークン|シークレット|認証コード|ログイン情報|アカウント情報|鍵|APIキー/iu;
/** Read without accents, since an order moves them: borra, bórrala. */
const GRAVE_ES = /(?<!\p{L})(?:prod|produccion|deploy\p{L}*|desp(?:leg|lieg)\p{L}*|publi(?:c|qu)\p{L}+|lan[zc]\p{L}+|liber\p{L}+|revert\p{L}+|reviert\p{L}+|borr(?!ador)\p{L}+|elimin\p{L}+|vaci\p{L}+|pag(?!in|es?(?!\p{L}))\p{L}+|cobr\p{L}+|compr(?!ob|ueb|en[ds]|om|im)\p{L}+|gast\p{L}+|dinero|transf[ei]\p{L}+|reembols\p{L}+|acces\p{L}+|acced\p{L}+|permis\p{L}+|autori[zc]\p{L}+|revo[cq]\p{L}+|contrasen\p{L}+|credencial\p{L}*|claves?|llaves?|secretos?|codigos? de (?:verificacion|acceso))(?!\p{L})/iu;
const HOW_IT_STANDS = /(?:了没有?|了吗|了么|好没|完没|没有|进度|什么时候|几点|怎么样|情况|到哪一?步)[^\p{L}\p{N}]*$|(?:た|[てで]い?(?:る|ます|ない)|済み|完了|問題ない)(?:の|ん)?(?:です)?か(?:どうか)?[^\p{L}\p{N}]*$|いつ[^、。]*か[^\p{L}\p{N}]*$|(?:進捗|状況)(?:[はをが]|について)?(?:どう\p{L}*|いかが\p{L}*|教えて)?[^\p{L}\p{N}]*$|^[^\p{L}\p{N}]*(?:y )?cu[aá]ndo(?!\p{L})|^[^\p{L}\p{N}]*(?:y )?(?=(?:si|c[oó]mo|qu[eé]|ya|se|est[aá]n?|ha|han)(?!\p{L}))(?=.*(?<!\p{L})(?:est[aá]n?|ha|han|fue|fueron|va|van|sigue|sali[oó]|termin[oó]|acab[oó]|qued[oó])(?!\p{L}))|\b(?:any (?:news|updates?)|status|progress)\b|^[^\p{L}\p{N}]*(?:(?:hi|hey|hello|and|also|so)\b[\s,]*)?(?:is|are|was|were|has|have|did|when|whether|if|how)\b/iu;
const TO_DO_IT = /帮|麻烦|请|能不能|能否|可以|可不可以|给我|发我|让|叫|把|ください|下さい|ほしい|欲しい|お願い|頼|もらえ|もらい|てもら|くれ|いただ|頂|でき(?:る|ます|ない)|ても?(?:いい|良い|大丈夫)|\b(?:can|could|would|will) (?:you|he|she|they)\b|\bplease\b/iu;
/** The same in Spanish, without accents: asked for, needed, or said as an order. */
const TO_DO_IT_ES = /(?<!\p{L})(?:por favor|pued[eo]\p{L}*|pod(?:ria|emos|eis)\p{L}*|quier\p{L}+|quisiera|necesit\p{L}+|hay que|hace falta|tien\p{L}+ que|deb\p{L}+|(?:me|nos|le|les) (?:l[oa]s? )?(?:da|das|dan|de|des|den|pasas?|envias?|mandas?|compartes?|prestas?)|d[ae](?:me|nos|le|les)(?:l[oa]s?)?|(?<!se )(?:borr[ae]|elimin[ae]|public[ae]|publique|despliega|lanza|lance|libera|libere|paga|pague|compra|compre|transfier[ae]|gast[ae]|sub[ea]|revierte|revierta|autori[zc][ae]|revoca|revoque)(?:s|n)?(?:me|nos|le|les)?(?:l[oa]s?)?)(?!\p{L})/iu;
const plain = (s: string): string => s.normalize("NFD").replace(/([a-z])\p{M}+/giu, "$1").normalize("NFC");
export function graveHits(text: string): string[] {
  return text.normalize("NFC").split(/[，。；！？,.;!?\n]+(?=\s|\p{Script=Han}|$)/u).flatMap((part) => { const bare = plain(part), m = GRAVE.exec(part) ?? GRAVE_JA.exec(part) ?? GRAVE_ES.exec(bare); return m && (!HOW_IT_STANDS.test(part) || TO_DO_IT.test(part) || TO_DO_IT_ES.test(bare)) ? [m[0]] : []; });
}
