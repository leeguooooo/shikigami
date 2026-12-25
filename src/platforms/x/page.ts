// What runs inside the signed-in x.com tab (chrome-use eval). It only reads: X keeps its unread marks through other calls,
// so looking here does not clear them. Nothing is left in the page.

/** Requests the web app itself sends with the notifications list; X refuses the call when one it needs is missing. */
const FEATURES = {
  rweb_video_screen_enabled: false, profile_label_improvements_pcf_label_in_post_enabled: true, responsive_web_profile_redirect_enabled: false,
  rweb_tipjar_consumption_enabled: false, verified_phone_label_enabled: false, creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true, responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  premium_content_api_read_enabled: false, communities_web_enable_tweet_community_results_fetch: true, c9s_tweet_anatomy_moderator_badge_enabled: true,
  articles_preview_enabled: true, responsive_web_edit_tweet_api_enabled: true, graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true, longform_notetweets_consumption_enabled: true, responsive_web_twitter_article_tweet_consumption_enabled: true,
  tweet_awards_web_tipping_enabled: false, content_disclosure_indicator_enabled: true, content_disclosure_ai_generated_indicator_enabled: true,
  freedom_of_speech_not_reach_fetch_enabled: true, standardized_nudges_misinfo: true, tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  longform_notetweets_rich_text_read_enabled: true, longform_notetweets_inline_media_enabled: false, responsive_web_enhance_cards_enabled: false,
};
/** The web app's own public token, the same for everybody. */
const BEARER = "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

/** Who is signed in, or why nobody is. */
const WHO = `
const cookie = (n) => (document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]+)')) || [])[1];
const who = () => {
  if (/^\\/account\\/access/.test(location.pathname)) return { error: 'challenge' };
  const id = (decodeURIComponent(cookie('twid') || '').match(/^u=(\\d+)$/) || [])[1];
  if (/^\\/(?:i\\/flow\\/(?:login|signup)|login|logout)/.test(location.pathname) || !id || !cookie('ct0')) return { error: 'signed_out' };
  return { account: id };
};`;

export const whoScript = (): string => "(() => {" + WHO + "\nreturn who();})()";

/** The newest replies and mentions, page by page back to `since` (ms). */
export const mentionsScript = (since: number, pages: number): string => "(async () => {" + WHO + `
const me = who();
if (me.error) return me;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let req;
for (let i = 0; i < 30 && !req; i++) {
  const chunks = window.webpackChunk_twitter_responsive_web;
  if (chunks) chunks.push([[Symbol()], {}, (r) => { req = r; }]);
  if (!req) await sleep(500);
}
if (!req) return { error: 'page' };
const pick = (src) => (src.match(/queryId:\\s*"([\\w-]+)"\\s*,\\s*operationName:\\s*"NotificationsTimeline"/) || [])[1];
let query;
for (const id of Object.keys(req.m)) { const src = String(req.m[id]); if (src.includes('NotificationsTimeline') && (query = pick(src))) break; }
if (!query) {
  // The part of the app with the notifications page is not loaded here: read the id from its file.
  const id = (String(req.u).match(/(\\d+):\\s*"bundle\\.Notifications"/) || [])[1];
  try { if (id) query = pick(await (await fetch(req.p + req.u(Number(id)))).text()); } catch { /* reported below */ }
}
if (!query) return { error: 'page' };
const clean = (s) => String(s || '').slice(0, 4000).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const posts = [];
let cursor;
for (let page = 0; page < ${pages}; page++) {
  if (page > 0) await sleep(1500 + Math.random() * 2500);
  const variables = { timeline_type: 'Mentions', count: 20, ...(cursor ? { cursor } : {}) };
  const r = await fetch('/i/api/graphql/' + query + '/NotificationsTimeline?variables=' + encodeURIComponent(JSON.stringify(variables)) + '&features=' + encodeURIComponent(${JSON.stringify(JSON.stringify(FEATURES))}),
    { credentials: 'include', headers: { Authorization: 'Bearer ' + decodeURIComponent('${BEARER}'), 'X-Csrf-Token': cookie('ct0'), 'X-Twitter-Auth-Type': 'OAuth2Session', 'X-Twitter-Active-User': 'yes' } });
  if (!r.ok) return { error: r.status === 401 ? 'signed_out' : r.status === 403 ? 'challenge' : r.status === 429 ? 'limited' : 'http', status: r.status };
  const list = (await r.json())?.data?.viewer_v2?.user_results?.result?.notification_timeline?.timeline?.instructions;
  if (!Array.isArray(list)) return { error: 'shape' };
  const entries = list.flatMap((x) => x.entries || []);
  cursor = undefined;
  let oldest = Infinity;
  for (const e of entries) {
    const c = e.content || {};
    if (c.cursorType === 'Bottom') cursor = c.value;
    const found = c.itemContent?.tweet_results?.result, t = found?.tweet || found;
    if (!t?.rest_id) continue;
    const u = t.core?.user_results?.result, l = t.legacy || {};
    const at = /^\\d{13}$/.test(e.sortIndex || '') ? Number(e.sortIndex) : Number((BigInt(t.rest_id) >> 22n) + 1288834974657n);
    oldest = Math.min(oldest, at);
    posts.push({ id: t.rest_id, at, author: u?.rest_id, handle: u?.core?.screen_name || u?.legacy?.screen_name, name: u?.core?.name || u?.legacy?.name,
      text: clean(t.note_tweet?.note_tweet_results?.result?.text || l.full_text), reply_to: l.in_reply_to_status_id_str || null });
  }
  if (!cursor || oldest === Infinity || oldest <= ${since}) break;
}
return { ...me, posts };` + "\n})()";
