// Everything the TV's promo slides are drawn from, made at build time (the QR codes are drawn here):
// display.astro inlines it and /data/display.json serves it, so an open TV picks up a new list.
import QRCode from 'qrcode';
import data from '../data/display.json';
import { getPublishedNews } from './news';
import { excerpt } from './richText';
import { SITE } from './site';
import type { OnlySlide, SlideConfig } from './displaySlides';

const GOOGLE_REVIEW_URL = 'https://g.page/r/CeBxKXmKBI4FEAE/review';
const qr = (url: string) => QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
const langs = ['he', 'en', 'ru'] as const;
const each = async (f: (l: (typeof langs)[number]) => string | Promise<string>) =>
  Object.fromEntries(await Promise.all(langs.map(async (l) => [l, await f(l)]))) as Record<(typeof langs)[number], string>;

export async function displayPromo() {
  const news = await Promise.all(
    (await getPublishedNews())
      .filter((post) => !post.data.hideOnDisplay)
      .sort((a, b) => b.data.date.localeCompare(a.data.date))
      .map(async (post) => ({
        image: post.data.image || '',
        date: post.data.date,
        title: post.data.title,
        text: await each((l) => excerpt(post.data.body[l], 220)),
        qr: await each((l) => qr(`${SITE.siteUrl}/${l}/news/${post.id}/`)),
      }))
  );
  const slides = await Promise.all(
    (data.slides as SlideConfig[]).map(async (s): Promise<SlideConfig & { qr?: string }> =>
      s.type === 'custom' && s.link?.startsWith('https://') && URL.canParse(s.link) ? { ...s, qr: await qr(s.link) } : s
    )
  );
  return {
    only: (data as { only?: OnlySlide }).only,
    slides,
    news,
    instagram: { qr: await qr(SITE.social.instagram), handle: SITE.social.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\/|\/$/g, '') },
    review: { qr: await qr(GOOGLE_REVIEW_URL) },
  };
}

export type Promo = Awaited<ReturnType<typeof displayPromo>>;
