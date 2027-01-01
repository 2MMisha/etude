// The latest news posts and the "important" notice, for the CRM's Notifications tab
// (src/crm/views/broadcast.ts), so staff can tell families about a post in one tap.
import type { APIRoute } from 'astro';
import { getPublishedNews, todayInIsrael } from '../../lib/news';
import { excerpt } from '../../lib/richText';
import { ALL_LANGS } from '../../lib/languages';
import app from '../../data/student-app.json';

export const GET: APIRoute = async () => {
  const posts = (await getPublishedNews()).sort((a, b) => b.data.date.localeCompare(a.data.date)).slice(0, 30);
  const n = app.notice;
  const ours = (r: Record<string, string>, l: string) => r[l] || r.he || r.en || r.ru || '';
  const notice = {
    active: !!(n?.active && (n.title.he || n.title.en || n.title.ru) && (!n.until || n.until >= todayInIsrael())),
    title: Object.fromEntries(ALL_LANGS.map((l) => [l, ours(n?.title ?? {}, l)])),
    lead: Object.fromEntries(ALL_LANGS.map((l) => [l, excerpt(ours(n?.body ?? {}, l), 200)])),
    // As saved, so /admin/ can tell when the site shows it and send the notification then.
    raw: { title: n?.title ?? {}, body: n?.body ?? {} },
  };
  const news = posts.map((p) => ({
    id: p.id,
    date: p.data.date,
    title: p.data.title,
    lead: Object.fromEntries(ALL_LANGS.map((l) => [l, excerpt(p.data.body[l] || p.data.body.he, 200)])),
  }));
  return new Response(JSON.stringify({ news, notice }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
