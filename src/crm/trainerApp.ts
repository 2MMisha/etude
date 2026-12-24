// The trainer's own part of the trainers' schedule app (TrainerSchedule.astro):
// one page instead of the schedule plus a separate /trainers/me/.
//   - The schedule is refreshed from the database on opening and after signing in
//     (site_timetable), so a lesson set a minute ago is already there, with names
//     for a signed-in trainer, owner or admin. The copy built into the page has no
//     names and is what shows offline; names are never kept on the phone.
//   - The person button in the header opens "My account": sign in, lessons
//     waiting for a word, earnings, sign out.
//   - Signed in and linked to a trainer: "＋ Lesson" and a tap on an empty spot
//     of the grid open a short form (day, time, length, hall, who); a tap on one's
//     own lesson shows what can be done with it. A trainer asks the
//     administrator to move or cancel; a trainer who is also owner or admin
//     moves, cancels and deletes it directly (staff may change lessons anyway).
// Every call goes through the trainer_* functions or, for staff, the tables
// their access rules allow; this page decides nothing about rights.
import { db, h, get, ok, flash, money, ltr, today, studentPicker, sureButton, once, type Row } from './ui';
import { t, setLang, getLang, LOCALE, type Key, type Lang } from './i18n';
import { signInView, newPasswordView } from './auth';
import { guestAsk, hallNotice } from './quickLesson';
import { landing } from './dragMove';
import { daysFromCrm, type CrmTimetableRow, type TimetableItem } from '../lib/timetable';
import { svg } from '../lib/uiIcons';

const CHARGED = ['done', 'no_show', 'late_cancel'] as const;
type Day = { date: string; weekday: number; items: TimetableItem[] };

interface Me {
  name: string;
  halls: string[];
  earned: number; paid: number; owed: number;
  admin: boolean;
  lessons: Row[];
  students: Row[];
  rates: Row[];
}

const hhmm = (x: string | null) => (x ?? '').slice(0, 5);
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const nowHm = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const endOf = (l: Row) => {
  const [hh, mm] = hhmm(l.start_time).split(':').map(Number);
  const m = hh * 60 + mm + Number(l.minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** Has the lesson ended (Israel time)? */
const over = (l: Row) => l.held_on < today() || (l.held_on === today() && endOf(l) <= nowHm());
const dayText = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' });
/** A button whose action runs once at a time: a second tap while saving does nothing. */
const btn = (text: string, action: () => unknown, kind = '') => {
  const b = h('button', { type: 'button', className: `ts-btn${kind ? ` ts-btn--${kind}` : ''}`, textContent: text });
  b.onclick = () => void once(b, action);
  return b;
};

export interface TrainerAppHooks {
  /** New days from the database, in the Sheet's shape; the page filters and redraws. */
  setDays: (days: Day[]) => void;
  /** Show the week of this date. */
  showDate: (iso: string) => void;
  /** The page's language. */
  lang: () => Lang;
  /** A hall's name on the screen. */
  hallName: (hall: string) => string;
  /** Fresh data was drawn (the "there are changes" bar takes it as the new base). */
  onFresh?: () => void;
}

export function startTrainerApp(o: TrainerAppHooks) {
  let user: string | null | undefined; // undefined = Supabase has not answered yet
  let me: Me | null = null;
  let notLinked = false;
  let recovering = false;
  const meBtn = document.getElementById('meBtn') as HTMLButtonElement;
  const addBtn = document.getElementById('addLesson') as HTMLButtonElement;
  // One muted line under the button: the fastest way to add a lesson is to tap an empty spot.
  const tapHint = document.createElement('p');
  tapHint.className = 'ts-muted ts-taphint';
  tapHint.hidden = true;
  addBtn.after(tapHint);
  const sheet = h('dialog', { className: 'ts-dlg ts-sheet' });
  const form = h('dialog', { className: 'ts-dlg ts-sheet' });
  document.body.append(sheet, form);
  // The account sheet closes on a tap outside it (not on its padding); the new-lesson form only by its ×, so nothing typed is lost.
  sheet.addEventListener('click', (e) => {
    if (e.target !== sheet) return;
    const r = sheet.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
  });

  const syncLang = () => { if (getLang() !== o.lang()) setLang(o.lang()); };

  // ── The schedule, fresh from the database (the build's range: last week to five weeks ahead) ──
  const range = () => {
    const sunday = addDays(today(), -new Date(`${today()}T12:00:00Z`).getUTCDay());
    return { d1: addDays(sunday, -7), d2: addDays(sunday, 41) };
  };
  async function loadDays() {
    if (!db) return;
    const { d1, d2 } = range();
    const { data, error } = await db.rpc('site_timetable', { d1, d2 });
    if (error || !data?.length) return; // offline or nothing: keep the built copy
    o.setDays(daysFromCrm(data as CrmTimetableRow[], d1, d2));
    o.onFresh?.();
  }
  /** What the schedule in the CRM is now, as one string (src/lib/freshness.ts compares it). */
  async function check() {
    if (!db) return null;
    const { data, error } = await db.rpc('site_timetable', range());
    return error ? null : JSON.stringify(data);
  }

  // ── Who I am, my lessons, my students and rates ──
  async function loadMe() {
    me = null;
    notLinked = false;
    if (!db || !user) return;
    const summary = await get<Row | null>(db.rpc('trainer_summary')).catch(() => null);
    if (!summary) { notLinked = true; return; }
    const [lessons, students, rates, prof] = await Promise.all([
      get<Row[]>(db.rpc('trainer_lessons', { d1: addDays(today(), -60), d2: addDays(today(), 365) })),
      get<Row[]>(db.rpc('trainer_students')),
      get<Row[]>(db.rpc('trainer_rates_mine')),
      db.from('profiles').select('roles').eq('id', user).maybeSingle(),
    ]);
    const roles: string[] = (prof.data?.roles as string[]) ?? [];
    me = {
      name: summary.name, halls: summary.halls ?? [], earned: summary.earned, paid: summary.paid, owed: summary.owed,
      admin: roles.includes('owner') || roles.includes('admin'),
      lessons, students, rates,
    };
  }

  function relabel() {
    syncLang();
    meBtn.setAttribute('aria-label', t('tsAccount'));
    meBtn.title = t('tsAccount');
    meBtn.classList.toggle('is-in', !!me);
    addBtn.innerHTML = `${svg('plus')} `;
    addBtn.append(t('tsAdd'));
    addBtn.hidden = !me;
    tapHint.textContent = t('tsTapHint');
    tapHint.hidden = !me;
    if (sheet.open) drawSheet();
  }

  async function reload() {
    await Promise.all([loadMe(), loadDays()]);
    relabel();
  }
  const after = async (p: PromiseLike<boolean>) => {
    if (!(await p)) return;
    flash(t('saved'));
    for (const d of [sheet, form]) d.close();
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
    await reload();
  };

  // ── My account: sign in, or what waits for me and my earnings ──
  function drawSheet() {
    syncLang();
    const head = h('div', { className: 'ts-sheet__head' },
      h('h3', { className: 'ts-dlg__title', textContent: me ? me.name : t('tsLogin') }),
      btn('×', () => sheet.close(), 'icon'));
    if (!db) return sheet.replaceChildren(head, h('p', { textContent: t('notConnected') }));
    if (recovering) return sheet.replaceChildren(head, newPasswordView(() => { recovering = false; drawSheet(); }));
    if (!user) return sheet.replaceChildren(head, h('p', { className: 'ts-muted', textContent: t('tsOpenAccount') }), signInView());
    const out = btn(t('signOut'), () => { db!.auth.signOut(); sheet.close(); }, 'out');
    if (!me) return sheet.replaceChildren(head, h('p', { textContent: notLinked ? t('notLinked') : t('loading') }), out);
    const due = me.lessons.filter((l) => l.status === 'planned' && over(l));
    const recent = me.lessons.filter((l) => (CHARGED as readonly string[]).includes(l.status)).reverse().slice(0, 20);
    const names = (l: Row) => (getLang() !== 'he' && l.students_en) || l.students || '';
    sheet.replaceChildren(
      head,
      h('div', { className: 'ts-money' },
        h('div', {}, h('small', { textContent: t('earned') }), h('b', {}, ltr(money(me.earned)))),
        h('div', {}, h('small', { textContent: t('received') }), h('b', {}, ltr(money(me.paid)))),
        h('div', {}, h('small', { textContent: t('toReceive') }), h('b', {}, ltr(money(me.owed))))),
      due.length === 0 ? '' : h('section', {},
        h('h4', { textContent: `${t('toConfirm')} (${due.length})` }),
        ...due.map((l) => h('div', { className: 'ts-due' },
          h('p', {}, ltr(`${dayText(l.held_on)} ${hhmm(l.start_time)}`), ` · ${names(l)} · ${l.minutes}′`),
          h('div', { className: 'ts-row' }, ...CHARGED.map((st) => btn(t(st), () => after(ok(db!.rpc('trainer_confirm', { lid: l.id, st }))), st === 'done' ? 'primary' : '')))))),
      recent.length === 0 ? '' : h('section', {},
        h('h4', { textContent: t('tsLastLessons') }),
        h('ul', { className: 'ts-list' }, ...recent.map((l) => h('li', {},
          h('span', {}, ltr(`${dayText(l.held_on)} ${hhmm(l.start_time)}`), ` · ${names(l)}`, l.status !== 'done' ? ` · ${t(l.status as Key)}` : ''),
          h('b', {}, ltr(money(l.trainer_pay))))))),
      out
    );
  }
  meBtn.addEventListener('click', () => { drawSheet(); sheet.showModal(); });

  // ── A new lesson: day, time, length, hall, who ──
  function openForm(at: { date?: string; time?: string; hall?: string } = {}) {
    if (!me) return;
    syncLang();
    const m = me;
    const date = h('input', { type: 'date', value: at.date && at.date >= today() ? at.date : today(), min: today(), required: true });
    const time = h('input', { type: 'time', step: 300, value: at.time ?? '', required: true });
    let minutes = m.rates[0]?.minutes ?? 45;
    let hall = at.hall && m.halls.includes(at.hall) ? at.hall : m.halls[0] ?? '';
    const chips = (values: (string | number)[], current: () => string | number, set: (v: any) => void, label: (v: any) => string) => {
      const row = h('div', { className: 'ts-chips' });
      const draw = () => row.replaceChildren(...values.map((v) => h('button', { type: 'button', textContent: label(v), ariaPressed: String(v === current()), onclick: () => { set(v); draw(); recheck(); } })));
      draw();
      return row;
    };
    const notice = hallNotice();
    const recheck = () => notice.check(date.value, time.value, minutes, hall);
    for (const x of [date, time]) x.addEventListener('change', recheck);

    // Who: a student from my list or a guest's name; a student with a partner brings the partner unless untucked.
    const who = h('div', { className: 'ts-who' });
    const partnerBox = h('label', { className: 'ts-tick', hidden: true });
    let partnerId = '';
    const pickers: (HTMLDivElement & { value: string; text: string })[] = [];
    const addPicker = () => {
      const p = studentPicker(m.students, '', (id) => { if (p === pickers[0]) offerPartner(id); }, { free: true, empty: t('whoOrGuest'), ariaLabel: t('tsWho') });
      pickers.push(p);
      who.append(p);
      more.hidden = pickers.length >= 4;
    };
    const offerPartner = (id: string) => {
      const s = m.students.find((x) => x.id === id);
      const partner = s?.partner_id && m.students.find((x) => x.id === s.partner_id);
      partnerId = partner ? partner.id : '';
      partnerBox.hidden = !partner;
      if (partner) partnerBox.replaceChildren(h('input', { type: 'checkbox', checked: true }), ` ${t('withPartner')} ${getLang() !== 'he' && partner.full_name_en ? partner.full_name_en : partner.full_name}`);
    };
    // The student meant by a typed name: chosen in that field, the partner offered; the trainer then sends the form.
    const ask = guestAsk((id, name) => {
      const p = pickers.find((x) => !x.value && x.text === name);
      if (!p) return;
      p.value = id;
      if (p === pickers[0]) offerPartner(id);
    }, () => f.requestSubmit());
    const more = h('button', { type: 'button', className: 'ts-link', textContent: t('tsMoreStudent'), onclick: () => addPicker() });
    addPicker();

    const submit = h('button', { type: 'submit', className: 'ts-btn ts-btn--primary', textContent: t('putOnSchedule') });
    const f = h('form', { className: 'ts-form' },
      h('div', { className: 'ts-sheet__head' }, h('h3', { className: 'ts-dlg__title', textContent: t('tsNewLesson') }), btn('×', () => form.close(), 'icon')),
      h('div', { className: 'ts-two' }, h('label', {}, h('span', { textContent: t('date') }), date), h('label', {}, h('span', { textContent: t('time') }), time)),
      h('div', { className: 'ts-field' }, h('span', { textContent: t('tsLength') }), chips(m.rates.map((r) => r.minutes), () => minutes, (v) => (minutes = v), (v) => `${v}′`)),
      m.halls.length > 1 && h('div', { className: 'ts-field' }, h('span', { textContent: t('hall') }), chips(m.halls, () => hall, (v) => (hall = v), (v) => o.hallName(v))),
      h('div', { className: 'ts-field' }, h('span', { textContent: t('tsWho') }), who, ask.el, partnerBox, more),
      notice.el,
      submit
    );
    f.onsubmit = async (e) => {
      e.preventDefault();
      const ids = pickers.map((p) => p.value).filter(Boolean);
      const partnerOn = partnerId && !partnerBox.hidden && (partnerBox.querySelector('input') as HTMLInputElement | null)?.checked;
      if (partnerOn) ids.splice(1, 0, partnerId);
      const unique = ids.filter((id, i) => ids.indexOf(id) === i).slice(0, 4);
      const guests = pickers.filter((p) => !p.value && p.text).map((p) => p.text);
      if (ask.check(m.students, guests)) return;
      if (guests.length > 1) return flash(t('quickOneGuest'), true);
      if (!unique.length && !guests.length) return flash(t('needName'), true);
      if (unique.length + guests.length > 4) return flash(t('quickFour'), true);
      submit.disabled = true;
      try {
        if (await recheck()) return flash(t('hallBlocked'), true);
        await get<string>(db!.rpc('trainer_add_lesson', {
          l: { held_on: date.value, start_time: time.value, minutes, hall, guest_name: guests[0] ?? '' },
          student_ids: unique,
        }));
        flash(t('saved'));
        form.close();
        await reload();
        o.showDate(date.value);
      } finally {
        submit.disabled = false;
      }
    };
    form.replaceChildren(f);
    form.showModal();
    recheck();
  }
  addBtn.addEventListener('click', () => openForm({ date: undefined }));

  /** A tap on an empty spot of the grid: a new lesson there (signed-in trainers only). */
  function tapEmpty(ev: MouseEvent) {
    if (!me) return false;
    const where = landing(ev.clientX, ev.clientY, ev.clientY, 15, 45);
    // A day with nothing on it (a phone shows only its heading): that day, any time.
    const head = (ev.target as Element).closest<HTMLElement>('.wg-head[data-date]');
    if (!where && !head) return false;
    openForm(where ?? { date: head!.dataset.date });
    return true;
  }

  /** My lesson behind a card on the grid (matched by trainer, day and start). */
  const lessonAt = (date: string, item: TimetableItem) =>
    me && item.column === me.name ? me.lessons.find((l) => l.held_on === date && hhmm(l.start_time) === item.start && l.status !== 'cancelled') : undefined;

  /** What can be done with my lesson, for the card's dialog; null when it isn't mine. */
  function actionsFor(date: string, item: TimetableItem): HTMLElement | null {
    const l = lessonAt(date, item);
    if (!l) return null;
    syncLang();
    const admin = me!.admin;
    const box = h('div', { className: 'ts-act' });
    const status = h('p', { className: 'ts-muted' }, `${t('tsMyLesson')} · ${l.minutes}′ · ${t(l.status as Key)}`,
      l.request && h('small', {}, ' · ', l.request.kind === 'move' ? `${t('moveAsked')} ${dayText(l.request.new_date)} ${hhmm(l.request.new_time)}` : t('cancelAsked')));
    const area = h('div', { className: 'ts-form' });
    const ask = (kind: 'move' | 'cancel') => {
      const d = h('input', { type: 'date', value: l.held_on, min: today() });
      const tm = h('input', { type: 'time', step: 300, value: hhmm(l.start_time) });
      const note = h('input', { type: 'text', placeholder: t('comment') });
      const send = admin
        ? btn(kind === 'move' ? t('save') : t('tsCancel'), () => after(kind === 'move'
          ? ok(db!.from('lessons').update({ held_on: d.value, start_time: tm.value }).eq('id', l.id))
          : ok(db!.rpc('set_lesson_status', { lid: l.id, new_status: 'cancelled' }))), 'primary')
        : btn(t('send'), () => after(ok(db!.rpc('trainer_request_change', { lid: l.id, k: kind, d: kind === 'move' ? d.value : null, t: kind === 'move' ? tm.value : null, n: note.value.trim() }))), 'primary');
      area.replaceChildren(
        kind === 'move' ? h('div', { className: 'ts-two' }, h('label', {}, h('span', { textContent: t('date') }), d), h('label', {}, h('span', { textContent: t('time') }), tm)) : '',
        admin ? '' : note,
        send);
    };
    if (l.status === 'requested') box.append(sureButton(t('withdraw'), () => after(ok(db!.rpc('trainer_withdraw', { lid: l.id }))), { className: 'ts-btn' }));
    else if (l.status === 'planned' && over(l)) box.append(...CHARGED.map((st) => btn(t(st), () => after(ok(db!.rpc('trainer_confirm', { lid: l.id, st }))), st === 'done' ? 'primary' : '')));
    else if (l.status === 'planned') {
      box.append(btn(admin ? t('tsMove') : t('askMove'), () => ask('move')), btn(admin ? t('tsCancel') : t('askCancel'), () => ask('cancel')));
      if (admin) box.append(sureButton(t('del'), () => after(ok(db!.from('lessons').delete().eq('id', l.id))), { className: 'ts-btn ts-btn--out' }));
    }
    return h('div', { className: 'ts-mine' }, status, box.childElementCount ? box : '', area);
  }

  // ── Sign-in state ──
  if (db) {
    db.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') { recovering = true; setTimeout(() => { drawSheet(); if (!sheet.open) sheet.showModal(); }); }
      const who = session?.user.id ?? null;
      if (who === user && event !== 'PASSWORD_RECOVERY') return; // focus repeats SIGNED_IN
      const first = user === undefined;
      user = who;
      // outside the callback: Supabase holds a lock while it runs
      setTimeout(async () => {
        if (!first && !who) return location.reload(); // signed out: the names go off the screen
        await reload(); // signed in: the schedule again, now with names
        if (sheet.open) drawSheet();
      });
    });
  } else relabel();

  return { actionsFor, tapEmpty, relabel, refresh: reload, check };
}
