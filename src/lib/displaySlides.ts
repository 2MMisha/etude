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
  /** Takes turns: neighbours with this mark form a group, and each block plays the group's next one. */
  turn?: boolean;
  /** The languages whose blocks show it; missing = all three. */
  langs?: Lang[];
  /** How long it stays; a video plays to its end instead. */
  seconds?: number;
  /** video: its file, "/display/ads/name.mp4". */
  src?: string;
  /** custom: an own slide of text and / or a picture, with a link shown as a QR code. */
  title?: Partial<Record<Lang, string>>;
  text?: Partial<Record<Lang, string>>;
  image?: string;
  link?: string;
}

/** One language's block, in order: slides switched on for it, one of each "takes turns" group (`round` = full playlists played so far). */
export function blockFor<T extends SlideConfig>(slides: T[], lang: Lang, round: number): T[] {
  const out: T[] = [];
  let group: T[] = [];
  const close = () => {
    if (group.length) out.push(group[round % group.length]);
    group = [];
  };
  for (const s of slides) {
    if (!s.turn) close(); // also when it is off: what is seen as two groups in /admin/ stays two
    if (!s.on || (s.langs && !s.langs.includes(lang))) continue;
    if (s.turn) group.push(s);
    else out.push(s);
  }
  close();
  return out;
}
