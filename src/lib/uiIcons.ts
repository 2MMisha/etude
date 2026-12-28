// Line icons used instead of emoji everywhere on the pages (owner, 2026-12-08: "icons,
// not emoji"). 24×24, drawn with the text colour, in the style of the Lucide set (the
// same as the CRM's tab icons). svg() gives the markup for pages that build HTML strings
// (the week grid, the trainers' pages, /admin/); ico() a node for pages that build DOM.
// Marks inside text that comes from data (a "★" master class, a "🔑" rental, "⚠" not
// confirmed yet, "✎" changed for one date, "🔒" full rental) become icons where they are
// drawn: withIcons() for HTML strings, iconNodes() for DOM. Plain-text channels (push
// notifications, calendar feeds, WhatsApp texts) keep the characters.
const PATHS = {
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01',
  printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  file: 'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  receipt: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1-2-1zM16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v-11',
  alert: 'M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3zM12 9v4M12 17h.01',
  key: 'M15.5 7.5l3 3L22 7l-3-3M21 2l-9.6 9.6M7.5 21.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z',
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4',
  megaphone: 'M3 11l18-5v12L3 14v-3zM11.6 16.8a3 3 0 1 1-5.8-1.6',
  sign: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
  pencil: 'M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  refresh: 'M21 12a9 9 0 0 1-15.5 6.2L3 15.5M3 21v-5.5h5.5M3 12a9 9 0 0 1 15.5-6.2L21 8.5M21 3v5.5h-5.5',
  plus: 'M12 5v14M5 12h14',
  done: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3',
  calendar: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 2v4M8 2v4M3 10h18',
  copy: 'M8 8h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2',
  link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01',
  up: 'M12 19V5M5 12l7-7 7 7',
  down: 'M12 5v14M19 12l-7 7-7-7',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
};
export type IconName = keyof typeof PATHS;

export const svg = (name: IconName) =>
  `<svg class="ui-ico" viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-0.18em;flex:none"><path d="${PATHS[name]}"/></svg>`;

/** An icon as a node (the markup is fixed here, never from data). */
export function ico(name: IconName) {
  const s = document.createElement('span');
  s.className = "ui-ico-wrap";
  s.innerHTML = svg(name);
  return s.firstElementChild!;
}

const MARKS: Record<string, IconName> = { '⚠': 'alert', '🔑': 'key', '🔒': 'lock', '★': 'star', '✎': 'pencil' };
const MARK_RE = /(⚠️?|🔑|🔒|★|✎)/g;
/** Text already escaped for HTML, with the marks drawn as icons. */
export const withIcons = (escaped: string) => escaped.replace(MARK_RE, (m) => svg(MARKS[m.replace('️', '')]));
/** Text with the marks as icon nodes, for DOM pages (text stays text). */
export const iconNodes = (text: string): (string | Element)[] =>
  text.split(MARK_RE).filter((x) => x !== '' && x !== '️').map((x) => (MARKS[x.replace('️', '')] ? ico(MARKS[x.replace('️', '')]) : x));
