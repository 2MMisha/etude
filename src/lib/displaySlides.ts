// The TV's playlist, edited in /admin/ → TV screen and kept in src/data/display.json.
// The list is one block; the TV plays it in Hebrew, then Russian, then English.
// Plain data and one pure function, shared by the page and `npm run test:display`.
export type Lang = 'he' | 'en' | 'ru';
export type SlideType = 'today' | 'week' | 'holiday' | 'birthday' | 'news' | 'instagram' | 'review' | 'video' | 'custom';
export interface SlideConfig {
  id: string;
  type: SlideType;
  /** false = kept in the list, not shown. */
  on: boolean;
  /** An advert: plays first in every block. */
  ad?: boolean;
  /** Takes turns: neighbours with the same mark form a group, and each block plays the group's next one. */
  turn?: string | boolean;
  /** The languages whose blocks show it; missing = all three. */
  langs?: Lang[];
  /** How long it stays; a video plays to its end instead. */
  seconds?: number;
  /** video, custom: the last day it is shown, YYYY-MM-DD. */
  until?: string;
  /** video: its label in /admin/. */
  name?: string;
  /** video: a file per language, "/display/ads/name-he.mp4"; shown in the languages that have one. */
  files?: Partial<Record<Lang, string>>;
  /** video, before `files`: one file for the languages in `langs`. */
  src?: string;
  /** custom: an own slide of text and / or a picture, with a link shown as a QR code. */
  title?: Partial<Record<Lang, string>>;
  text?: Partial<Record<Lang, string>>;
  image?: string;
  link?: string;
}

/** "Show only this": one slide instead of the whole list, until a moment (ISO) or until it is taken off. */
export interface OnlySlide { id: string; until?: string }
/** The slide shown alone now, if any: also one that is off the TV or past its last day. */
export function onlyNow<T extends SlideConfig>(slides: T[], only: OnlySlide | undefined, now: Date): T | undefined {
  if (!only || (only.until && new Date(only.until) <= now)) return undefined;
  const s = slides.find((x) => x.id === only.id);
  return s && { ...s, on: true, turn: undefined, until: undefined };
}

/** The file a video plays in this language's block. */
export const videoFile = (s: SlideConfig, lang: Lang) => (s.files ? s.files[lang] : s.src);

/** One language's block, in order: the adverts, then the rest. Slides switched on for it, one of each "takes turns" group (`round` = full playlists played so far, `today` = YYYY-MM-DD, for slides with a last day). */
export function blockFor<T extends SlideConfig>(slides: T[], lang: Lang, round: number, today = ''): T[] {
  const out: T[] = [];
  let group: T[] = [];
  let mark: SlideConfig['turn'];
  const close = () => {
    if (group.length) out.push(group[round % group.length]);
    group = [];
  };
  // Stable sort: adverts first; a group never spans the border between them and the rest.
  let ad = true;
  for (const s of [...slides].sort((a, b) => Number(!!b.ad) - Number(!!a.ad))) {
    if (!!s.ad !== ad) close();
    ad = !!s.ad;
    if (!s.turn || s.turn !== mark) close(); // also when it is off: what is seen as two groups in /admin/ stays two
    mark = s.turn;
    if (!s.on || (s.langs && !s.langs.includes(lang)) || (s.until && s.until < today)) continue;
    if (s.type === 'video' && !videoFile(s, lang)) continue;
    if (s.turn) group.push(s);
    else out.push(s);
  }
  close();
  return out;
}
