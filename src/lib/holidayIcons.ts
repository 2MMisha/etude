// Line icons for the holidays (src/lib/holidays.ts): 48×48, drawn with
// currentColor, so they take the colour of the text around them.
// iconSvg(name) gives the whole <svg>; holidayCards(lang) today's holidays as cards for the apps.
import { holidaysAt, type Lang } from './holidays';

export const HOLIDAY_ICONS: Record<string, string> = {
  shofar:
    '<path d="M6 29 Q21 33 32 20 Q37 14 41 8"/><path d="M6 39 Q25 42 36 24 Q39 18 43 10"/><path d="M6 29 C3 31 3 37 6 39"/><path d="M41 8 L43 10"/><path d="M15 31 Q16 36 16 40 M25 27 Q27 31 28 35"/>',
  apple:
    '<path d="M24 15 C18 10 8 13 9 25 C10 36 18 42 24 39 C30 42 38 36 39 25 C40 13 30 10 24 15 Z"/><path d="M24 15 Q24 10 27 6"/><path d="M26 11 Q32 6 37 9 Q31 14 26 11 Z"/>',
  honey:
    '<path d="M13 18 H35 V38 A4 4 0 0 1 31 42 H17 A4 4 0 0 1 13 38 Z"/><path d="M11 12 H37 V18 H11 Z"/><path d="M19 18 V25 A2 2 0 0 0 23 25 V22 A2 2 0 0 0 27 22 V18"/><path d="M19 32 H29"/>',
  pomegranate:
    '<path d="M24 14 C13 14 8 22 8 29 C8 37 15 42 24 42 C33 42 40 37 40 29 C40 22 35 14 24 14 Z"/><path d="M19 14 L18 7 L22 10 L24 6 L26 10 L30 7 L29 14"/><path d="M18 26 h.01 M24 24 h.01 M30 26 h.01 M21 32 h.01 M27 32 h.01 M24 37 h.01"/>',
  book:
    '<path d="M24 12 C18 8 10 8 6 10 V38 C10 36 18 36 24 40 C30 36 38 36 42 38 V10 C38 8 30 8 24 12 Z"/><path d="M24 12 V40"/><path d="M11 17 Q15 16 19 17 M11 23 Q15 22 19 23 M29 17 Q33 16 37 17 M29 23 Q33 22 37 23"/>',
  sukkah:
    '<path d="M6 42 H42 M10 42 V20 M38 42 V20 M6 20 H42"/><path d="M6 20 Q9 12 13 19 Q16 11 20 19 Q23 11 27 19 Q30 11 34 19 Q37 11 42 18"/><path d="M24 20 V25 M21 25 H27 L26 31 H22 Z"/>',
  lulav:
    '<path d="M24 44 V6"/><path d="M24 13 L18 6 M24 13 L30 6 M24 20 L16 13 M24 20 L32 13 M24 27 L17 21 M24 27 L31 21 M24 34 L19 29 M24 34 L29 29"/>',
  etrog:
    '<path d="M9 28 C9 18 21 12 31 15 C40 18 42 28 36 34 C30 40 15 40 9 28 Z"/><path d="M36 16 L40 11"/><path d="M38 13 Q42 12 43 9"/>',
  torah:
    '<rect x="8" y="8" width="7" height="32" rx="3.5"/><rect x="33" y="8" width="7" height="32" rx="3.5"/><path d="M11.5 4 V8 M11.5 40 V44 M36.5 4 V8 M36.5 40 V44"/><path d="M15 12 H33 M15 36 H33"/><path d="M19 19 H29 M19 24 H29 M19 29 H26"/>',
  starDavid:
    '<path d="M24 5 L40 32 H8 Z"/><path d="M24 43 L8 16 H40 Z"/>',
  hanukkiah:
    '<path d="M3 18 C3 33 45 33 45 18 M8 18 C8 30 40 30 40 18 M13 18 C13 27 35 27 35 18 M18 18 C18 24 30 24 30 18"/><path d="M24 14 V40 M16 42 H32"/><path d="M3 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M8 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M13 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M18 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M30 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M35 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M40 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M45 15 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5 M24 11 c-1.5-1.5-1.5-3 0-5 c1.5 2 1.5 3.5 0 5"/>',
  sufganiya:
    '<ellipse cx="24" cy="29" rx="17" ry="11"/><path d="M8 26 Q12 21 16 25 Q20 20 24 24 Q28 20 32 25 Q36 21 40 26"/><path d="M24 20 c-3 0-4-5 0-7 c4 2 3 7 0 7 Z"/><path d="M15 32 h.01 M21 35 h.01 M28 34 h.01 M33 31 h.01"/>',
  dreidel:
    '<path d="M24 4 V12"/><path d="M14 12 H34 V28 L24 42 L14 28 Z"/><path d="M20 17 H27 V25 H20"/>',
  tree:
    '<path d="M24 44 V27 M24 33 L18 27 M24 31 L30 25 M14 44 H34"/><path d="M24 4 C14 4 8 12 10 20 C6 26 12 32 18 30 C22 34 28 34 30 30 C36 32 42 26 38 20 C40 12 34 4 24 4 Z"/>',
  sprout:
    '<path d="M24 42 V24 M14 42 H34"/><path d="M24 29 C24 21 16 17 10 19 C10 25 16 29 24 29 Z"/><path d="M24 24 C24 15 32 10 38 12 C38 18 32 24 24 24 Z"/>',
  grapes:
    '<path d="M24 12 V6 Q28 4 32 7"/><circle cx="17" cy="17" r="4.5"/><circle cx="26" cy="17" r="4.5"/><circle cx="35" cy="17" r="4.5"/><circle cx="21" cy="25.5" r="4.5"/><circle cx="30" cy="25.5" r="4.5"/><circle cx="25.5" cy="34" r="4.5"/><circle cx="25.5" cy="42" r="3"/>',
  mask:
    '<path d="M5 18 C5 13 14 13 24 17 C34 13 43 13 43 18 C43 28 37 32 31 30 C28 29 27 25 24 25 C21 25 20 29 17 30 C11 32 5 28 5 18 Z"/><ellipse cx="15" cy="21" rx="4" ry="2.5"/><ellipse cx="33" cy="21" rx="4" ry="2.5"/><path d="M39 29 L44 44"/>',
  megillah:
    '<rect x="6" y="6" width="9" height="36" rx="4.5"/><path d="M15 10 H38 Q42 10 42 14 V38 H15"/><path d="M21 17 H36 M21 23 H36 M21 29 H31"/>',
  hamantash:
    '<path d="M24 6 L43 39 H5 Z"/><path d="M24 20 L32 33 H16 Z"/>',
  matzah:
    '<rect x="7" y="7" width="34" height="34" rx="3"/><path d="M13 14 H35 M13 21 H35 M13 28 H35 M13 35 H35" stroke-dasharray="0 4.4"/>',
  wine:
    '<path d="M13 5 H35 C35 18 31 25 24 25 C17 25 13 18 13 5 Z"/><path d="M14 12 H34"/><path d="M24 25 V38 M15 43 C18 38 30 38 33 43 Z"/>',
  sederPlate:
    '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="4"/><circle cx="35" cy="24" r="3.5"/><circle cx="29.5" cy="33.5" r="3.5"/><circle cx="18.5" cy="33.5" r="3.5"/><circle cx="13" cy="24" r="3.5"/><circle cx="18.5" cy="14.5" r="3.5"/><circle cx="29.5" cy="14.5" r="3.5"/>',
  candle:
    '<path d="M15 19 H33 L31 43 H17 Z"/><path d="M16 27 H32"/><path d="M24 19 V15"/><path d="M24 15 C20 11 22 7 24 3 C26 7 28 11 24 15 Z"/>',
  flag:
    '<path d="M8 4 V44 M4 44 H12"/><path d="M8 8 H42 V31 H8"/><path d="M8 12 H42 M8 27 H42"/><path d="M25 15 L28.5 21.5 H21.5 Z M25 24 L21.5 17.5 H28.5 Z"/>',
  flagHalf:
    '<path d="M8 4 V44 M4 44 H12"/><path d="M8 18 H38 V38 H8"/><path d="M8 21.5 H38 M8 34.5 H38"/><path d="M23 24 L26 29 H20 Z M23 32 L20 27 H26 Z"/>',
  fireworks:
    '<path d="M20 5 V11 M20 25 V31 M7 18 H13 M27 18 H33 M11 9 L15 13 M25 23 L29 27 M29 9 L25 13 M15 23 L11 27"/><path d="M36 27 V30 M36 38 V41 M29 34 H32 M40 34 H43 M31 29 L33 31 M39 37 L41 39 M41 29 L39 31 M33 37 L31 39"/><path d="M20 18 h.01 M36 34 h.01"/>',
  bonfire:
    '<path d="M7 43 L41 34 M7 34 L41 43"/><path d="M24 35 C14 33 14 23 20 17 C20 21 22 23 24 23 C22 17 26 9 31 5 C30 13 36 17 34 27 C33 32 29 35 24 35 Z"/>',
  bow:
    '<path d="M14 5 C32 12 32 36 14 43"/><path d="M14 5 V43"/><path d="M5 24 H42 M36 18 L42 24 L36 30"/><path d="M8 24 L4 20 M8 24 L4 28"/>',
  wheat:
    '<path d="M24 44 V10"/><path d="M24 10 c-2.5-2-2.5-5.5 0-8 c2.5 2.5 2.5 6 0 8 Z"/><path d="M24 17 c-4-1-6-5-5-8 c3 1 5 4 5 8 Z M24 17 c4-1 6-5 5-8 c-3 1-5 4-5 8 Z M24 25 c-4-1-6-5-5-8 c3 1 5 4 5 8 Z M24 25 c4-1 6-5 5-8 c-3 1-5 4-5 8 Z M24 33 c-4-1-6-5-5-8 c3 1 5 4 5 8 Z M24 33 c4-1 6-5 5-8 c-3 1-5 4-5 8 Z"/>',
  cheese:
    '<path d="M5 30 L35 14 L43 21 V37 H5 Z"/><path d="M5 30 H43"/><circle cx="15" cy="34" r="1.8"/><circle cx="31" cy="25" r="2"/><circle cx="37" cy="33" r="1.6"/>',
  flower:
    '<path d="M24 7 A5 5 0 1 1 31.8 11.5 A5 5 0 1 1 31.8 20.5 A5 5 0 1 1 24 25 A5 5 0 1 1 16.2 20.5 A5 5 0 1 1 16.2 11.5 A5 5 0 1 1 24 7 Z"/><circle cx="24" cy="16" r="3.5"/><path d="M24 29.5 V44 M24 38 C28 33 34 33 37 35 C33 40 28 40 24 38 Z"/>',
  tulip:
    '<path d="M24 26 C14 26 12 16 14 8 L19 13 L24 6 L29 13 L34 8 C36 16 34 26 24 26 Z"/><path d="M24 26 V44 M24 37 C20 31 14 31 11 33 C15 39 20 39 24 37 Z"/>',
  heart:
    '<path d="M24 41 C10 31 6 23 6 16 C6 10 11 6 16 6 C20 6 23 9 24 12 C25 9 28 6 32 6 C37 6 42 10 42 16 C42 23 38 31 24 41 Z"/>',
  rings:
    '<circle cx="18" cy="29" r="10"/><circle cx="30" cy="29" r="10"/><path d="M18 19 L15 15 L18 11 L21 15 Z"/>',
  clock:
    '<circle cx="24" cy="24" r="19"/><path d="M24 24 V10 M24 24 L21 14"/><path d="M24 5 V8 M43 24 H40 M24 43 V40 M5 24 H8"/>',
  glasses:
    '<g transform="rotate(-14 17 26)"><path d="M12 8 H22 L21 22 C21 26 13 26 13 22 Z M17 26 V39 M12 41 H22"/><path d="M13 15 H21"/></g><g transform="rotate(14 31 26)"><path d="M26 8 H36 L35 22 C35 26 27 26 27 22 Z M31 26 V39 M26 41 H36"/><path d="M27 15 H35"/></g><path d="M24 1 V5 M19 3 L21 6 M29 3 L27 6"/>',
  snowflake:
    '<path d="M24 5 V43 M7.5 14.5 L40.5 33.5 M7.5 33.5 L40.5 14.5"/><path d="M19 8 L24 12 L29 8 M19 40 L24 36 L29 40 M9 20 L14 19 L12 14 M39 28 L34 29 L36 34 M9 28 L14 29 L12 34 M39 20 L34 19 L36 14"/>',
  star:
    '<path d="M24 4 L29.5 17.5 L44 18.5 L33 28 L36.5 42 L24 34.5 L11.5 42 L15 28 L4 18.5 L18.5 17.5 Z"/>',
  plane:
    '<path d="M43 7 L5 21 L18 26 L22 39 L28 30 L37 36 Z"/><path d="M18 26 L43 7 M22 39 L24 28"/>',
  shoe:
    '<path d="M5 31 C5 25 14 23 22 23 C30 23 36 19 41 21 C45 23 45 29 41 32 C36 36 28 35 20 36 C12 37 5 36 5 31 Z"/><path d="M22 23 C24 28 34 28 38 21.5"/><path d="M5 31 C14 32 26 32 41 32"/><path d="M28 26 C25 17 30 10 36 8 M33 25 C36 17 40 15 44 16"/>',
  notes:
    '<path d="M17 36 V11 L39 6 V31"/><path d="M17 17 L39 12"/><ellipse cx="12" cy="36" rx="5" ry="4"/><ellipse cx="34" cy="31" rx="5" ry="4"/>',
  // A birthday on the TV (owner, 2026-12-08).
  cake:
    '<path d="M7 41h34"/><path d="M10 41V27a3 3 0 0 1 3-3h22a3 3 0 0 1 3 3v14"/><path d="M10 32c3 2.5 6 2.5 9.3 0s6.4-2.5 9.4 0 6.3 2.5 9.3 0"/><path d="M17 24v-6M24 24v-6M31 24v-6"/><path d="M17 14c-1.6-1.5-1.6-3.2 0-5.5 1.6 2.3 1.6 4 0 5.5zM24 14c-1.6-1.5-1.6-3.2 0-5.5 1.6 2.3 1.6 4 0 5.5zM31 14c-1.6-1.5-1.6-3.2 0-5.5 1.6 2.3 1.6 4 0 5.5z"/>',
  balloons:
    '<ellipse cx="18" cy="16" rx="7.5" ry="9.5"/><ellipse cx="31.5" cy="13.5" rx="6.5" ry="8.5"/><path d="M18 25.5l-1.6 2.2h3.2zM31.5 22l-1.6 2.2h3.2z"/><path d="M18 27.7c-2.5 5 2.5 8.3 0 14.3M31.5 24.2c2.5 6-3 9.5 0 17.8"/>',
};

export const iconSvg = (name: string, cls = 'hol-icon') =>
  `<svg class="${cls}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${HOLIDAY_ICONS[name] ?? ''}</svg>`;

const EVE: Record<Lang, string> = { he: 'ערב החג', ru: 'Канун праздника', en: 'Holiday eve' };

/** The holidays now (from sunset for Jewish ones) as `.hol` cards (styled by the page), '' on an ordinary day. */
export const holidayCards = (lang: Lang, now = new Date()) =>
  holidaysAt(now)
    .map(({ holiday: h, eve }) =>
      `<div class="hol hol--${h.mood}"><span class="hol__icons">${h.icons.map((i) => iconSvg(i)).join('')}</span>` +
      `<span class="hol__text"><b>${h.name[lang]}${eve ? ` · ${EVE[lang]}` : ''}</b><span>${h.wish[lang]}</span></span></div>`)
    .join('');
