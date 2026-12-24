// The regular weekly group classes, read from the CRM at build time
// (public_week() in supabase/migrations/20261221000000_public_week_family_prices.sql):
// what the public Schedule page and llms-full.txt show. No one-date changes,
// private lessons or rentals. The site rebuilds hourly, so a class added or moved
// for every week in the CRM (Settings, Groups) shows here by itself.
// If the database can't be reached the list is empty and the page shows its
// "full schedule coming soon" note instead of failing the build.
import { SUPABASE_URL, SUPABASE_KEY } from './crmConfig';
import { minutesToTime } from './timetable';
import type { Lang } from './languages';

type Names = Record<Lang, string>;

// Public names for the CRM's internal group and trainer names. Add new ones here:
// an unknown name is shown as is and the build log says so.
const GROUPS: Record<string, Names> = {
  'Kids Beg 4-5': { he: 'ילדים בני 4–5, מתחילים', ru: 'Дети 4–5 лет, начинающие', en: 'Kids aged 4–5, beginners' },
  'Kids Adv 5-6': { he: 'ילדים בני 5–6, ממשיכים', ru: 'Дети 5–6 лет, продолжающие', en: 'Kids aged 5–6, improvers' },
  'Kids 10-15': { he: 'ילדים ונוער בני 10–15', ru: 'Дети и подростки 10–15 лет', en: 'Kids and teens aged 10–15' },
  'Hobby Solo Beg': { he: 'מבוגרים סולו, מתחילים', ru: 'Взрослые соло, начинающие', en: 'Adults solo, beginners' },
  'Hobby Solo Adv': { he: 'מבוגרים סולו, ממשיכים', ru: 'Взрослые соло, продолжающие', en: 'Adults solo, improvers' },
  'Hobby Couples': { he: 'מבוגרים, זוגות', ru: 'Взрослые, пары', en: 'Adults, couples' },
  'Ballroom Dance Jun': { he: 'קבוצה תחרותית צעירה', ru: 'Младшая конкурсная группа', en: 'Junior competitive group' },
  'Ballroom Standard': { he: 'קבוצה תחרותית בוגרת, סטנדרט', ru: 'Старшая конкурсная группа, стандарт', en: 'Senior competitive group, Standard' },
  'Ballroom Latin': { he: 'קבוצה תחרותית בוגרת, לטיני', ru: 'Старшая конкурсная группа, латина', en: 'Senior competitive group, Latin' },
};
const TRAINERS: Record<string, Names> = {
  Roman: { he: 'רומן', ru: 'Роман', en: 'Roman' },
  Evgeniia: { he: 'יבגניה', ru: 'Евгения', en: 'Evgenia' },
};

const warned = new Set<string>();

function publicName(dict: Record<string, Names>, kind: string, name: string): Names {
  if (dict[name]) return dict[name];
  if (name && !warned.has(`${kind} ${name}`)) {
    warned.add(`${kind} ${name}`);
    console.warn(`[schedule] no public name for ${kind} "${name}" - shown as is (add it in src/lib/publicWeek.ts)`);
  }
  return { he: name, ru: name, en: name };
}

export interface WeekSlot {
  weekday: number; // 0 = Sunday
  start: string; // "17:45"
  end: string;
  group: Names;
  program: string;
  trainer: Names;
  hall: string;
}

let cached: Promise<WeekSlot[]> | undefined;

export function getPublicWeek(): Promise<WeekSlot[]> {
  cached ??= (async () => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_week`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows: { weekday: number; start_time: string; minutes: number; group_name: string; program: string; trainer: string; hall: string }[] = await res.json();
    return rows.map((r) => {
      const start = r.start_time.slice(0, 5);
      const [h, m] = start.split(':').map(Number);
      return { weekday: r.weekday, start, end: minutesToTime(h * 60 + m + r.minutes), group: publicName(GROUPS, 'group', r.group_name), program: r.program, trainer: publicName(TRAINERS, 'trainer', r.trainer ?? ''), hall: r.hall };
    });
  })().catch((err) => {
    console.warn(`[schedule] CRM unavailable (${err.message}) - the page shows its placeholder`);
    return [];
  });
  return cached;
}
