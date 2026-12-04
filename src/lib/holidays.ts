// Holidays for the studio screen, the apps and the morning push.
// Jewish holidays are given by their Hebrew date; every day the Gregorian date
// is turned into the Hebrew one by the built-in calendar (Intl, "hebrew"), so
// nothing has to be updated from year to year. No imports: scripts/notify.mjs
// runs this file directly in Node.
//
// mood: festive = decorated; quiet = Yom Kippur (greeting, calm look);
// memorial = no decoration, a candle, no push.
// eve: shown (and pushed) from the day before too, as Jewish holidays start in the evening.

export type Lang = 'he' | 'ru' | 'en';
type Text = Record<Lang, string>;
export type Holiday = {
  id: string;
  name: Text;
  wish: Text;
  icons: string[];
  mood: 'festive' | 'quiet' | 'memorial';
  days: number;
  eve?: boolean;
  heb?: [month: string, day: number]; // Intl's English month names: Tishri … Adar, Adar I, Adar II … Elul
  greg?: [month: number, day: number];
  shift?: Record<number, number>; // weekday of the Hebrew date (0 = Sunday) → days moved
  after?: number; // days after the (shifted) Hebrew date
};

export const HOLIDAYS: Holiday[] = [
  { id: 'rosh-hashana', heb: ['Tishri', 1], days: 2, eve: true, mood: 'festive', icons: ['shofar', 'apple', 'honey', 'pomegranate'],
    name: { he: 'ראש השנה', ru: 'Рош ха-Шана', en: 'Rosh Hashanah' },
    wish: { he: 'שנה טובה ומתוקה!', ru: 'Шана това у-метука! Доброго и сладкого года!', en: 'Shana Tova! A good and sweet year!' } },
  { id: 'yom-kippur', heb: ['Tishri', 10], days: 1, eve: true, mood: 'quiet', icons: ['shofar', 'book'],
    name: { he: 'יום כיפור', ru: 'Йом Кипур', en: 'Yom Kippur' },
    wish: { he: 'גמר חתימה טובה!', ru: 'Гмар хатима това!', en: "G'mar Chatima Tova!" } },
  { id: 'sukkot', heb: ['Tishri', 15], days: 7, eve: true, mood: 'festive', icons: ['sukkah', 'lulav', 'etrog'],
    name: { he: 'סוכות', ru: 'Суккот', en: 'Sukkot' },
    wish: { he: 'חג סוכות שמח!', ru: 'Хаг Суккот самеах!', en: 'Happy Sukkot!' } },
  { id: 'simchat-torah', heb: ['Tishri', 22], days: 1, mood: 'festive', icons: ['torah', 'starDavid', 'notes'],
    name: { he: 'שמחת תורה', ru: 'Симхат Тора', en: 'Simchat Torah' },
    wish: { he: 'חג שמח!', ru: 'Весёлой Симхат Торы!', en: 'Happy Simchat Torah!' } },
  { id: 'hanukkah', heb: ['Kislev', 25], days: 8, eve: true, mood: 'festive', icons: ['hanukkiah', 'sufganiya', 'dreidel'],
    name: { he: 'חנוכה', ru: 'Ханука', en: 'Hanukkah' },
    wish: { he: 'חג חנוכה שמח!', ru: 'Хаг Ханука самеах! Светлой Хануки!', en: 'Happy Hanukkah!' } },
  { id: 'new-year', greg: [12, 31], days: 2, mood: 'festive', icons: ['clock', 'glasses', 'fireworks', 'snowflake'],
    name: { he: 'השנה החדשה', ru: 'Новый год', en: 'New Year' },
    wish: { he: 'שנה אזרחית טובה!', ru: 'С Новым годом!', en: 'Happy New Year!' } },
  { id: 'tu-bishvat', heb: ['Shevat', 15], days: 1, mood: 'festive', icons: ['tree', 'sprout', 'grapes'],
    name: { he: 'ט״ו בשבט', ru: 'Ту би-Шват', en: 'Tu BiShvat' },
    wish: { he: 'ט״ו בשבט שמח!', ru: 'С Новым годом деревьев!', en: 'Happy Tu BiShvat!' } },
  { id: 'womens-day', greg: [3, 8], days: 1, mood: 'festive', icons: ['tulip', 'flower', 'heart'],
    name: { he: 'יום האישה הבינלאומי', ru: '8 Марта', en: "International Women's Day" },
    wish: { he: 'יום אישה שמח!', ru: 'С 8 Марта!', en: "Happy Women's Day!" } },
  // In a leap year Purim is in Adar II; 14 Adar I is not matched.
  { id: 'purim', heb: ['Adar', 14], days: 1, eve: true, mood: 'festive', icons: ['mask', 'megillah', 'hamantash'],
    name: { he: 'פורים', ru: 'Пурим', en: 'Purim' },
    wish: { he: 'פורים שמח!', ru: 'Весёлого Пурима!', en: 'Happy Purim!' } },
  { id: 'aliyah-day', heb: ['Nisan', 10], days: 1, mood: 'festive', icons: ['plane', 'starDavid'],
    name: { he: 'יום העלייה', ru: 'День алии', en: 'Aliyah Day' },
    wish: { he: 'יום עלייה שמח!', ru: 'С Днём алии!', en: 'Happy Aliyah Day!' } },
  { id: 'pesach', heb: ['Nisan', 15], days: 7, eve: true, mood: 'festive', icons: ['matzah', 'wine', 'sederPlate'],
    name: { he: 'פסח', ru: 'Песах', en: 'Passover' },
    wish: { he: 'חג פסח שמח!', ru: 'Хаг Песах самеах!', en: 'Happy Passover!' } },
  // Friday → Thursday, Sunday → Monday.
  { id: 'yom-hashoah', heb: ['Nisan', 27], shift: { 5: -1, 0: 1 }, days: 1, mood: 'memorial', icons: ['candle'],
    name: { he: 'יום הזיכרון לשואה ולגבורה', ru: 'День памяти Катастрофы', en: 'Holocaust Remembrance Day' },
    wish: { he: 'נזכור ולא נשכח', ru: 'Помним. Не забудем.', en: 'We remember. We will not forget.' } },
  { id: 'dance-day', greg: [4, 29], days: 1, mood: 'festive', icons: ['shoe', 'notes', 'star'],
    name: { he: 'יום הריקוד הבינלאומי', ru: 'Международный день танца', en: 'International Dance Day' },
    wish: { he: 'יום ריקוד שמח!', ru: 'С Международным днём танца!', en: 'Happy International Dance Day!' } },
  // Thursday → Wednesday, Friday → Wednesday, Sunday → Monday; Independence Day is the day after.
  { id: 'yom-hazikaron', heb: ['Iyar', 4], shift: { 4: -1, 5: -2, 0: 1 }, days: 1, mood: 'memorial', icons: ['candle', 'flagHalf'],
    name: { he: 'יום הזיכרון', ru: 'День памяти павших', en: 'Memorial Day' },
    wish: { he: 'יזכור עם ישראל את בניו ובנותיו', ru: 'Помним павших.', en: 'We remember the fallen.' } },
  { id: 'yom-haatzmaut', heb: ['Iyar', 4], shift: { 4: -1, 5: -2, 0: 1 }, after: 1, days: 1, mood: 'festive', icons: ['flag', 'fireworks', 'starDavid'],
    name: { he: 'יום העצמאות', ru: 'День независимости', en: 'Independence Day' },
    wish: { he: 'מזל טוב למדינת ישראל!', ru: 'С Днём независимости Израиля!', en: 'Happy Independence Day!' } },
  { id: 'victory-day', greg: [5, 9], days: 1, mood: 'festive', icons: ['star', 'flower'],
    name: { he: 'יום הניצחון', ru: 'День Победы', en: 'Victory Day' },
    wish: { he: 'יום הניצחון על גרמניה הנאצית', ru: 'С Днём Победы!', en: 'Victory Day' } },
  { id: 'lag-baomer', heb: ['Iyar', 18], days: 1, eve: true, mood: 'festive', icons: ['bonfire', 'bow'],
    name: { he: 'ל״ג בעומר', ru: 'Лаг ба-Омер', en: 'Lag BaOmer' },
    wish: { he: 'ל״ג בעומר שמח!', ru: 'С праздником Лаг ба-Омер!', en: 'Happy Lag BaOmer!' } },
  { id: 'shavuot', heb: ['Sivan', 6], days: 1, eve: true, mood: 'festive', icons: ['wheat', 'cheese', 'flower'],
    name: { he: 'שבועות', ru: 'Шавуот', en: 'Shavuot' },
    wish: { he: 'חג שבועות שמח!', ru: 'Хаг Шавуот самеах!', en: 'Happy Shavuot!' } },
  { id: 'tu-beav', heb: ['Av', 15], days: 1, mood: 'festive', icons: ['heart', 'rings', 'flower'],
    name: { he: 'ט״ו באב', ru: 'Ту бе-Ав', en: "Tu B'Av" },
    wish: { he: 'חג אהבה שמח!', ru: 'С праздником любви!', en: "Happy Tu B'Av, the day of love!" } },
];

const DAY = 864e5;
const hebFmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** A Y-M-D date as a UTC midnight timestamp. */
const ms = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const hebOf = (t: number) => {
  const p = hebFmt.formatToParts(new Date(t));
  return { month: p.find((x) => x.type === 'month')!.value, day: Number(p.find((x) => x.type === 'day')!.value) };
};

/** Does holiday h start on day t (UTC midnight)? */
function startsOn(h: Holiday, t: number): boolean {
  const d = new Date(t);
  if (h.greg) return d.getUTCMonth() + 1 === h.greg[0] && d.getUTCDate() === h.greg[1];
  // The Hebrew date itself may lie up to 3 days away once moved.
  for (let k = -3; k <= 3; k++) {
    const b = t + k * DAY;
    const { month, day } = hebOf(b);
    const m = month === 'Adar II' ? 'Adar' : month;
    if (m !== h.heb![0] || day !== h.heb![1]) continue;
    const moved = (h.shift?.[new Date(b).getUTCDay()] ?? 0) + (h.after ?? 0);
    if (b + moved * DAY === t) return true;
  }
  return false;
}

export type HolidayToday = { holiday: Holiday; eve: boolean; day: number };

/** The holidays on a date (YYYY-MM-DD, Israel): day N of each, or its eve. */
export function holidaysOn(ymd: string): HolidayToday[] {
  const t = ms(ymd);
  const out: HolidayToday[] = [];
  for (const h of HOLIDAYS) {
    if (h.eve && startsOn(h, t + DAY)) out.push({ holiday: h, eve: true, day: 0 });
    else for (let i = 0; i < h.days; i++) if (startsOn(h, t - i * DAY)) { out.push({ holiday: h, eve: false, day: i + 1 }); break; }
  }
  return out;
}

/** Sunset in Rishon LeZion on a date, as minutes after UTC midnight (NOAA's short formula, within a few minutes). */
export function sunsetUtc(ymd: string): number {
  const rad = Math.PI / 180, lat = 31.96 * rad, lng = 34.8;
  const n = (ms(ymd) - Date.UTC(Number(ymd.slice(0, 4)), 0, 1)) / DAY;
  const g = ((2 * Math.PI) / 365) * n;
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl)) / rad;
  return 720 - 4 * lng - eqt + 4 * ha;
}

/** The holidays at a moment: a Hebrew date starts at sunset, so after sunset the
 *  Jewish holidays are those of tomorrow (the eve becomes day 1, the last day ends);
 *  31.12, 8 March and the other civil dates go by the calendar day. */
export function holidaysAt(now = new Date()): HolidayToday[] {
  const ymd = israelToday(now);
  const night = now.getTime() >= ms(ymd) + sunsetUtc(ymd) * 60e3;
  const heb = night ? new Date(ms(ymd) + DAY).toISOString().slice(0, 10) : ymd;
  return [...holidaysOn(heb).filter((x) => !x.holiday.greg), ...holidaysOn(ymd).filter((x) => x.holiday.greg)];
}

/** Today's date in Israel, YYYY-MM-DD. */
export const israelToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
