// News headlines for the studio TV's ticker (/display/), one feed per
// language, read at build time (the site rebuilds hourly) because the TV's
// browser may not fetch other sites itself. A feed that fails gives nothing.
// Each feed's site icon comes along as a data URL (logos.<lang>), so the TV can
// show whose headline it is (owner, 2026-12-08); none found → the site's name.
import type { APIRoute } from 'astro';

const FEEDS = {
  he: 'https://www.ynet.co.il/Integration/StoryRss1854.xml',
  ru: 'https://www.newsru.co.il/il/www/news/big',
  en: 'https://www.ynet.co.il/3rdparty/mobile/rss/ynetnews/3089/',
};
const MAX = 10;
const SITES = {
  he: { name: 'ynet', home: 'https://www.ynet.co.il' },
  ru: { name: 'NEWSru.co.il', home: 'https://www.newsru.co.il' },
  en: { name: 'ynetnews', home: 'https://www.ynetnews.com' },
};

/**
 * The site's icon as a data URL: its large touch icon, else its favicon, else (ynet answers
 * robots with an empty page) Google's public site-icon service for its domain.
 */
async function logo(home: string): Promise<string> {
  const google = `https://www.google.com/s2/favicons?domain=${new URL(home).hostname.replace(/^www\./, '')}&sz=64`;
  for (const url of [`${home}/apple-touch-icon.png`, `${home}/favicon.ico`, google]) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
      const type = (res.headers.get('content-type') ?? '').split(';')[0].trim();
      if (!res.ok || !/^image\//.test(type)) continue;
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.length > 100 && bytes.length < 200_000) return `data:${type};base64,${bytes.toString('base64')}`;
    } catch {}
  }
  return '';
}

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
  const out: Record<string, unknown> = Object.fromEntries(await Promise.all(Object.entries(FEEDS).map(async ([l, url]) => [l, await titles(url)])));
  out.sites = Object.fromEntries(await Promise.all(Object.entries(SITES).map(async ([l, s]) => [l, { name: s.name, logo: await logo(s.home) }])));
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
