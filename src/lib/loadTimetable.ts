// Build-time source for the studio timetable: the CRM's site_timetable(), asked
// as a visitor. So everything built into the site (pages, /data/timetable.json,
// calendar feeds) has no names of students or renters; the TV, the trainers' app
// and /admin/ ask again with their own sign-in and get the names.
//
// If the database can't be reached, the build falls back to
// src/data/timetable.json (a saved copy without names) instead of failing.
import fallback from '../data/timetable.json';
import { crmWeeks, daysFromCrm, type CrmTimetableRow, type Timetable } from './timetable';
import { SUPABASE_URL, SUPABASE_KEY } from './crmConfig';

let cached: Promise<Timetable> | undefined;

export function getTimetable(): Promise<Timetable> {
  cached ??= fromCrm().catch((err) => {
    console.warn(`[timetable] CRM unavailable (${err.message}) — using src/data/timetable.json`);
    return fallback as Timetable;
  });
  return cached;
}

async function fromCrm(): Promise<Timetable> {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('no database configured');
  const { d1, d2 } = crmWeeks(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date()));
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/site_timetable`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ d1, d2 }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows: CrmTimetableRow[] = await res.json();
  if (!rows.length) throw new Error('the CRM has no classes in these weeks');
  return { updatedAt: new Date().toISOString(), sourceFile: 'CRM', days: daysFromCrm(rows, d1, d2) };
}
