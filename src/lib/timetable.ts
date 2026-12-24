// The studio timetable's shape and small helpers. The data comes from the CRM's
// site_timetable() (supabase/migrations): at build time through loadTimetable.ts,
// and live in the trainers' app, on the TV and in /admin/. Names of students and
// renters come only to a signed-in owner, admin or trainer.

export interface TimetableItem {
  start: string; // "18:00"
  end: string; // "19:00"
  title: string; // e.g. "Adv Hobby Gr"
  column: string; // teacher(s), e.g. "Roman"; a rental "Big Hall (RENT 1)"; a whole-hall block "Big Hall"
  hall?: string; // "Big Hall" / "Small Hall"
}

export interface TimetableDay {
  date: string | null; // ISO "2026-10-04"
  weekday: number; // 0 = Sunday … 6 = Saturday
  items: TimetableItem[];
}

export interface Timetable {
  updatedAt: string; // ISO timestamp
  sourceFile: string; // "CRM", or the saved copy's file
  days: TimetableDay[];
}

/** Columns whose label matches this are rentals, not studio classes — hidden on the public site. */
export const RENTAL_COLUMN = /\brent\b|השכרה|аренд/i;

export function minutesToTime(m: number): string {
  const mm = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * The classes for a given local date: the exact dated day if the timetable
 * has it, otherwise the most recent uploaded day with the same weekday (a
 * regular week repeats) — flagged so the screen can say so.
 */
export function dayFor(tt: Timetable, date: Date): { day: TimetableDay | null; fromTemplate: boolean } {
  const iso = isoOf(date);
  const exact = tt.days.find((d) => d.date === iso);
  if (exact) return { day: exact, fromTemplate: false };
  const sameWeekday = tt.days
    .filter((d) => d.weekday === date.getDay() && (!d.date || d.date < iso))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return { day: sameWeekday[0] ?? null, fromTemplate: !!sameWeekday[0] };
}

/** Sunday-to-Saturday week (ISO dates) containing `date`. */
export function weekOf(date: Date): string[] {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
  return Array.from({ length: 7 }, (_, i) => isoOf(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
}

/** What a private lesson is called for everyone who may not see names (site_timetable). */
export const PRIVATE_LESSON = 'Private lesson';

/** The weeks every screen asks site_timetable() for: last week to five weeks ahead of `today` (ISO). */
export function crmWeeks(today: string): { d1: string; d2: string } {
  const day = (n: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - d.getUTCDay() + n);
    return d.toISOString().slice(0, 10);
  };
  return { d1: day(-7), d2: day(41) };
}

/** One row of site_timetable() in the database (classes, master classes, private lessons, rentals). */
export interface CrmTimetableRow { on_date: string; start_time: string; minutes: number; kind: string; title: string; trainer: string; hall: string }

/** site_timetable() rows for d1..d2 as dated days as every screen draws them. */
export function daysFromCrm(rows: CrmTimetableRow[], d1: string, d2: string): { date: string; weekday: number; items: TimetableItem[] }[] {
  const days = [];
  for (let date = d1; date <= d2; ) {
    const items: TimetableItem[] = rows
      .filter((r) => r.on_date === date)
      .map((r) => {
        const start = r.start_time.slice(0, 5);
        return {
          start,
          end: minutesToTime(timeToMinutes(start) + r.minutes),
          title: r.kind === 'event' ? `★ ${r.title}` : r.title,
          // The trainer's column; a rental is "<hall> (rent)"; no trainer = the whole hall.
          column: r.kind === 'rental' ? `${r.hall} (rent)` : r.trainer || r.hall,
          hall: r.hall || undefined,
        };
      });
    const d = new Date(`${date}T12:00:00Z`);
    days.push({ date, weekday: d.getUTCDay(), items });
    d.setUTCDate(d.getUTCDate() + 1);
    date = d.toISOString().slice(0, 10);
  }
  return days;
}
