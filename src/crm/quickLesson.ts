// Shared by the CRM's Schedule tab and the trainer's page:
//   hallNotice() — what else is in a hall at a given time (hall_check in the
//     database). A group class, a master class or a full rental blocks a lesson there (the
//     database refuses it too); another private lesson or a rental only warns.
//   quickAdd() — one line, "18:30 Dana 45": finds the student by a first name
//     or surname in Hebrew or English, asks "alone or with the partner" when
//     the student has one, takes a guest's name when nobody matches, shows what
//     will be set, and sets it.
import { getLang, t, LOCALE, type Key } from './i18n';
import { db, h, get, flash, studentLabel, hints, knows, rememberName, type Row } from './ui';
import { rankStudents } from '../lib/nameMatch';

const KIND: Record<string, Key> = { group: 'groupClass', event: 'masterClass', lesson: 'privateLesson', rental: 'rent', rental_full: 'fullRental' };

export function hallNotice() {
  const el = h('div', { className: 'stack' });
  let asked = 0;
  /** Shows what is there; resolves true when a lesson may not go there. */
  const check = async (date: string, time: string, minutes: number, hall: string, skip?: string): Promise<boolean> => {
    const n = ++asked;
    if (!date || !time || !(minutes > 0) || !hall) return (el.replaceChildren(), false);
    const items = await get<Row[]>(db!.rpc('hall_check', { d: date, t: time, mins: minutes, h: hall, skip: skip ?? null }));
    if (n !== asked) return false; // a newer question is on its way
    const blocked = items.some((x) => ['group', 'event', 'rental_full'].includes(x.kind));
    el.replaceChildren(...(items.length ? [h('p', { className: 'warn' },
      blocked ? t('hallBlocked') : t('hallAlso'),
      ...items.map((x) => h('small', {}, `${t(KIND[x.kind])}${x.title ? ` ${x.title}` : ''}${x.trainer ? ` · ${x.trainer}` : ''} · `, h('span', { dir: 'ltr' }, `${x.start}–${x.end}`))))] : []));
    return blocked;
  };
  return { el, check };
}

/** "Go": the arrow points the way the language reads. */
const next = () => (getLang() === 'he' ? '←' : '→');
const words = (s: string) => s.toLocaleLowerCase().split(/[\s\-–'"()]+/).filter(Boolean);
/** Students a typed name may mean, best first (nameMatch.ts). */
const matches = (students: Row[], name: string) => (words(name).length ? rankStudents(students, name, hints()) : []);
export const findStudents = (students: Row[], name: string) => matches(students, name).map((r) => r.student);
/** The one student to take without asking: the only match, by the start of each name as written. A nickname or another spelling is only suggested. */
const onlyOne = (found: { student: Row; rank: number }[], name: string) => {
  if (found.length !== 1) return undefined;
  const { student: s, rank } = found[0];
  const w = words(`${s.full_name ?? ''} ${s.full_name_en ?? ''}`);
  return rank === 0 && words(name).every((x) => w.some((y) => y.startsWith(x))) ? s : undefined;
};

/**
 * A name typed as a guest that is also a student's: asks which one it is, so a lesson is not
 * set for a nameless guest when the student (and their partner) was meant. check() is true
 * while the question is open; "guest" sends the form again.
 */
export function guestAsk(pick: (id: string, name: string) => void, again: () => void) {
  const el = h('div', { className: 'stack guest-ask' });
  const guests = new Set<string>(); // names already said to be guests
  const btn = (text: string, onclick: () => void) => h('button', { type: 'button', className: 'ts-btn', textContent: text, onclick });
  const check = (students: Row[], names: string[]): boolean => {
    el.replaceChildren();
    for (const name of names) {
      const found = guests.has(name) ? [] : findStudents(students, name);
      if (!found.length) continue;
      el.append(
        h('p', { className: 'warn', textContent: t('guestOrStudent').replace('{name}', name) }),
        ...found.slice(0, 12).map((s) => btn(studentLabel(s), () => {
          if (!knows(s, name)) rememberName(name, s.id);
          el.replaceChildren();
          pick(s.id, name);
        })),
        btn(`${t('guest')}: ${name}`, () => { guests.add(name); el.replaceChildren(); again(); }));
      for (const l of document.querySelectorAll<HTMLElement>('.picker-list')) l.hidden = true; // an open list would cover the question
      el.scrollIntoView({ block: 'nearest' });
      return true;
    }
    return false;
  };
  return { el, check };
}

/** "18:30 Dana Levi 45" → time, name, minutes; null when it isn't that shape. */
export const parseQuick = (text: string) => {
  const m = text.trim().match(/^(\d{1,2})[:.](\d{2})\s+(.+?)\s+(\d{2,3})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return { time: `${m[1].padStart(2, '0')}:${m[2]}`, name: m[3].trim(), minutes: Number(m[4]) };
};

export interface QuickLesson { start_time: string; minutes: number; student_ids: string[]; guest_name: string }

export function quickAdd(o: {
  students: Row[];
  /** The other choices on the line (date, hall, and in the CRM the trainer). */
  controls: HTMLElement[];
  where: () => { date: string; hall: string; who?: string };
  lengths: () => number[];
  create: (x: QuickLesson) => Promise<unknown>;
  /** Set it at once, without the card that shows it first (the trainers' app). A group class in the hall still stops it. */
  direct?: boolean;
}) {
  const input = h('input', { type: 'text', placeholder: t('quickHint'), ariaLabel: t('quickAdd'), className: 'grow' });
  const out = h('div', { className: 'stack' });
  const notice = hallNotice();
  const btn = (text: string, onclick: () => void, primary = false) => h('button', { type: 'button', className: primary ? 'primary' : '', textContent: text, onclick });
  const close = btn('×', () => out.replaceChildren());
  let busy = false; // a direct add is being saved: a second Enter or tap adds nothing

  const confirm = async (q: { time: string; minutes: number }, ids: string[], guest: string) => {
    const w = o.where();
    if (o.direct) {
      if (busy) return;
      busy = true;
      try {
        if (await notice.check(w.date, q.time, q.minutes, w.hall)) return out.replaceChildren(notice.el, h('div', { className: 'row' }, close));
        await o.create({ start_time: q.time, minutes: q.minutes, student_ids: ids, guest_name: guest });
        input.value = '';
        return out.replaceChildren();
      } finally {
        busy = false;
      }
    }
    const who = [...ids.map((id) => studentLabel(o.students.find((s) => s.id === id)!)), guest].filter(Boolean).join(' + ');
    const day = new Date(`${w.date}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' });
    const set = btn(t('putOnSchedule'), async () => {
      set.disabled = true;
      try {
        await o.create({ start_time: q.time, minutes: q.minutes, student_ids: ids, guest_name: guest });
        input.value = '';
        out.replaceChildren();
      } finally {
        set.disabled = false;
      }
    }, true);
    set.disabled = true; // until the hall has been checked
    notice.el.replaceChildren();
    out.replaceChildren(
      h('p', { className: 'quote' }, h('span', { dir: 'ltr' }, `${day} ${q.time}, ${q.minutes}′`), ` · ${w.hall}${w.who ? ` · ${w.who}` : ''} · ${who}`),
      notice.el,
      h('div', { className: 'row' }, set, close)
    );
    set.disabled = await notice.check(w.date, q.time, q.minutes, w.hall);
  };

  const pick = (q: { time: string; minutes: number }, s: Row) => {
    const partner = s.partner_id && o.students.find((x) => x.id === s.partner_id);
    if (!partner) return confirm(q, [s.id], '');
    out.replaceChildren(h('div', { className: 'row' },
      btn(`${t('alone')}: ${studentLabel(s)}`, () => confirm(q, [s.id], '')),
      btn(`${t('withPartner')} ${studentLabel(partner)}`, () => confirm(q, [s.id, partner.id], ''), true),
      close));
  };

  /** One name after another: a sure single match is taken, else it asks which; no match is the guest (one at most). */
  const together = (q: { time: string; minutes: number }, parts: string[], ids: string[], guest: string): unknown => {
    if (!parts.length) return confirm(q, ids, guest);
    if (parts.length + ids.length + (guest ? 1 : 0) > 4) return flash(t('quickFour'), true);
    const [name, ...rest] = parts;
    const found = matches(o.students, name).filter((r) => !ids.includes(r.student.id));
    const one = onlyOne(found, name);
    if (one) return together(q, rest, [...ids, one.id], guest);
    if (found.length) {
      return out.replaceChildren(h('p', { textContent: `${t('quickWho')} (${name})` }),
        h('div', { className: 'row' }, ...found.slice(0, 12).map(({ student: s }) => btn(studentLabel(s), () => together(q, rest, [...ids, s.id], guest))),
          !guest && btn(`${t('guest')}: ${name}`, () => together(q, rest, ids, name)), close));
    }
    if (guest) return flash(t('quickOneGuest'), true);
    const field = h('input', { type: 'text', value: name, ariaLabel: t('guestName') });
    out.replaceChildren(h('p', { textContent: t('quickNone') }),
      h('div', { className: 'row' }, field, btn(next(), () => (field.value.trim() ? together(q, rest, ids, field.value.trim()) : flash(t('needName'), true)), true), close));
  };

  const go = () => {
    const q = parseQuick(input.value);
    if (!q) return flash(t('quickBad'), true);
    if (!o.where().date || !o.where().hall) return flash(t('quickBad'), true);
    if (!o.lengths().includes(q.minutes)) return flash(t('noRate'), true);
    // "Dana - Avi": several people share the lesson, its price split between them.
    const parts = q.name.split(/\s*-\s*/).map((x) => x.trim()).filter(Boolean);
    if (parts.length > 1) return together(q, parts, [], '');
    const found = matches(o.students, q.name);
    const one = onlyOne(found, q.name);
    if (one) return pick(q, one);
    if (found.length) {
      return out.replaceChildren(h('p', { textContent: t('quickWho') }),
        h('div', { className: 'row' }, ...found.slice(0, 12).map(({ student: s }) => btn(studentLabel(s), () => pick(q, s))),
          btn(`${t('guest')}: ${q.name}`, () => confirm(q, [], q.name)), close));
    }
    const guest = h('input', { type: 'text', value: q.name, ariaLabel: t('guestName') });
    out.replaceChildren(h('p', { textContent: t('quickNone') }),
      h('div', { className: 'row' }, guest, btn(next(), () => (guest.value.trim() ? confirm(q, [], guest.value.trim()) : flash(t('needName'), true)), true), close));
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };

  return h('div', { className: 'stack' },
    h('h2', { textContent: t('quickAdd') }),
    h('div', { className: 'row' }, ...o.controls, input, btn(next(), go, true)),
    out);
}
