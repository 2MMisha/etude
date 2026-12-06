// News headlines for the studio TV's ticker (/display/), one feed per
// language, read at build time (the site rebuilds hourly) because the TV's
// browser may not fetch other sites itself. A feed that fails gives nothing.
import type { APIRoute } from 'astro';

const FEEDS = {
  he: 'https://www.ynet.co.il/Integration/StoryRss1854.xml',
  ru: 'https://www.newsru.co.il/il/www/news/big',
  en: 'https://www.ynet.co.il/3rdparty/mobile/rss/ynetnews/3089/',
};
const MAX = 10;

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function titles(url: string): Promise<string[]> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<item[\s>][\s\S]*?<title>([\s\S]*?)<\/title>/g)]
      .map((m) => decode(m[1]))
      .filter(Boolean)
      .slice(0, MAX);
  } catch {
    return [];
  }
}

export const GET: APIRoute = async () => {
  const out = Object.fromEntries(await Promise.all(Object.entries(FEEDS).map(async ([l, url]) => [l, await titles(url)])));
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
