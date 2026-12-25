// Xiaohongshu (RED), looked at by hand: comments and mentions, and private chats with unread messages.
import type { Site } from "../check.ts";

// The notifications page and an open chat mark things as read, so neither is opened. The start page loads the list of chats by
// itself; the comments are one call of the web app's own function, which signs it. Marking as read is another call.
const script = `(async () => {
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const blocked = () => /^\\/website-login\\/captcha/.test(location.pathname);
const store = (id) => { const app = document.querySelector('#app'), vue = app && app.__vue_app__; const p = vue && vue.config.globalProperties.$pinia; return p && p._s.get(id); };
let user;
for (let i = 0; i < 40 && !user; i++) {
  if (blocked()) return { error: 'challenge' };
  const s = store('user');
  if (s && s.userInfo && (s.userInfo.userId || s.userInfo.user_id)) user = s; else await sleep(250);
}
if (!user) return { error: /^\\/login/.test(location.pathname) || store('user') ? 'signed_out' : 'page' };
if (user.userInfo.guest || user.loggedIn === false) return { error: 'signed_out' };
const list = () => { const s = store('chatData'); return s && s.chatList && s.chatList.size > 0 ? Array.from(s.chatList.values()) : null; };
for (let i = 0; i < 24 && !list(); i++) await sleep(250);
const chats = list();
let req;
const chunks = window.webpackChunkxhs_pc_web;
if (chunks) chunks.push([[Symbol()], {}, (r) => { req = r; }]);
if (!req) return { error: 'page' };
let mentions;
for (const id of Object.keys(req.m)) {
  if (!String(req.m[id]).includes('/you/mentions",{')) continue;
  mentions = Object.values(req(id)).find((f) => typeof f === 'function' && String(f).includes('/you/mentions"'));
  if (mentions) break;
}
if (!mentions) return { error: 'shape' };
let answer;
try { answer = await mentions(20, ''); } catch (e) {
  const r = (e && e.response) || {}, codes = [e && e.code, e && e.status, r.status, r.data && r.data.code, e && e.data && e.data.code].map(Number);
  const any = (...n) => codes.some((c) => n.includes(c));
  return { error: blocked() || any(461, 471, -13002, -103) ? 'challenge' : any(-100, -101, -104) ? 'signed_out' : any(429) ? 'limited' : 'http' };
}
if (!answer || !Array.isArray(answer.messageList)) return { error: 'shape' };
return {
  comments: answer.messageList.map((m) => ({
    at: Number(m.time) * 1000, from: (m.userInfo || {}).nickname, text: (m.commentInfo || {}).content || m.title, on: (m.itemInfo || {}).content,
  })),
  chats: chats && chats.filter((c) => c.unreadCount > 0).map((c) => ({ at: Number(c.lastUpdatedTimeAt), from: c.nickname, text: c.lastMessageContent, unread: c.unreadCount })),
};
})()`;

export const XIAOHONGSHU: Site = { id: "xiaohongshu", name: { en: "Xiaohongshu", zh: "小红书", ja: "小紅書", es: "Xiaohongshu" }, url: "https://www.xiaohongshu.com/explore", script };
