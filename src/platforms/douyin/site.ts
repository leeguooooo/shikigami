// Douyin, looked at by hand through its creator site: comments under the user's newest works. No private messages.
import type { Site } from "../check.ts";

/** Works whose comments are read in one look, one request each. */
const WORKS = 5;
// The start page of the creator site is opened, not its comment page. The calls are those the comment page makes itself: works
// of the last 30 days have another list of comments than older ones.
const script = `(async () => {
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (path, params) => {
  const r = await fetch(path + '?' + new URLSearchParams({ aid: '2906', ...params }), { credentials: 'include', headers: { 'agw-js-conv': 'str' } });
  if (r.headers.get('x-vc-bdturing-parameters')) return { error: 'challenge' };
  if (r.status === 401) return { error: 'signed_out' };
  if (r.status === 429) return { error: 'limited' };
  if (!r.ok) return { error: 'http' };
  let v;
  try { v = JSON.parse(await r.text()); } catch { return { error: 'shape' }; }
  return v.status_code === 0 ? { v } : { error: v.status_code === 8 ? 'signed_out' : 'http' };
};
const list = await get('/aweme/v1/creator/item/list', { cursor: '0', count: '20' });
if (list.error) return { error: list.error };
const works = list.v.item_info_list || (list.v.total_count === 0 ? [] : null);
if (!Array.isArray(works)) return { error: 'shape' };
const comments = [];
for (const w of works.filter((w) => Number(w.comment_count) > 0).slice(0, ${WORKS})) {
  await sleep(1200 + Math.random() * 1300);
  const d = String(w.create_time).match(/(\\d{4})\\D+(\\d{1,2})\\D+(\\d{1,2})/);
  const recent = d && Date.now() - new Date(+d[1], d[2] - 1, +d[3]).getTime() <= 30 * 864e5;
  const r = recent
    ? await get('/web/api/third_party/aweme/api/comment/read/aweme/v1/web/comment/list/select/', { aweme_id: w.item_id_plain, cursor: '0', count: '10', comment_select_options: '0', sort_options: '0', channel_id: '618', app_id: '2906', device_platform: 'webapp' })
    : await get('/aweme/v1/creator/comment/list', { item_id: w.item_id, cursor: '0', count: '10', sort: 'TIME' });
  if (r.error) return { error: r.error };
  const rows = recent ? r.v.comments : r.v.comment_info_list;
  for (const c of rows || []) {
    if (recent ? c.label_type === 1 : c.is_author) continue;
    comments.push({ at: Number(c.create_time) * 1000, from: recent ? (c.user || {}).nickname : (c.user_info || {}).screen_name, text: c.text, on: w.title });
  }
}
return { comments };
})()`;

export const DOUYIN: Site = { id: "douyin", name: { en: "Douyin", zh: "抖音", ja: "抖音（Douyin）", es: "Douyin" }, url: "https://creator.douyin.com/creator-micro/home", script };
