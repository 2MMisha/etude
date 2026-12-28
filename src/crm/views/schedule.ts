// The weekly schedule table: one week as a time grid (the same grid the
// trainers' page uses) with everything that happens in the studio — group
// classes (weekly, with any change made for one date), private lessons and
// hall rentals — by day, time and hall. Click anything on the grid to change
// it; the forms under the grid add a private lesson or a rental.
import { getLang, t, LOCALE, type Key } from '../i18n';
import { db, h, get, ok, nav, select, field, sureButton, flash, money, ltr, today, studentPicker, type Row, nameIn, discountField, checkbox, ico, iconNodes, refreshWhenIdle, flushRefresh, once } from '../ui';
import { weekGrid, fitCards } from '../../lib/weekGrid';
import type { TimetableItem } from '../../lib/timetable';
import { SITE } from '../../lib/site';
import { hallNotice } from '../quickLesson';
import { guestPay } from './payments';
import { dragCards } from '../dragMove';
import { entryListButtons } from '../entryList';
import { openShare } from '../../lib/shareCard';

const CHARGED = ['done', 'no_show', 'late_cancel'] as const;
/** What was open before the last change, so the panel comes back after the redraw. */
let picked = '';
/** A #/lessons/<date>/<card key> link opens its card once; closing the window and redrawing must not open it again. */
let focusApplied = false;
addEventListener('hashchange', () => { focusApplied = false; });
/** The open window's scroll position and open sections, kept across the redraw that follows every save. */
let panelScroll = 0;
let sectState: { key: string; open: Set<string> } = { key: '', open: new Set() };
/** The status line's element: it moves into the open window (a modal window hides everything under it) and back. */
let statusEl: HTMLElement | null = null;
let panelObserver: MutationObserver | null = null;
/** Opens the window just built, the moment its screen is put on the page (before the next paint, so a redraw shows no gap). */
let pendingShow: (() => void) | null = null;
const MARK: Record<string, string> = { done: '✓ ', no_show: '✗ ', late_cancel: '✗ ', requested: '? ' };
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 = Sunday
const hhmm = (time: string) => time.slice(0, 5);
const plus = (time: string, mins: number) => {
  const [hh, mm] = time.split(':').map(Number);
  const x = Math.min(hh * 60 + mm + mins, 24 * 60 - 1);
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { timeZone: 'UTC', ...opts });
const dayText = (iso: string) => fmt(iso, { weekday: 'short', day: 'numeric', month: 'numeric' });
/** "Fri 25.12 19:00–20:30": the time range in its own left-to-right run, so a Hebrew day name cannot reverse it. */
const whenNodes = (iso: string, start: string, end: string): (Node | string)[] => [dayText(iso), ' ', ltr(`${start}–${end}`)];
/** "Sunday" … "Saturday" in the screen's language (1 January 2023 was a Sunday). */
export const WEEKDAY = (n: number) => new Date(Date.UTC(2023, 0, 1 + n)).toLocaleDateString(LOCALE[getLang()], { weekday: 'long', timeZone: 'UTC' });

/** The public page where people sign themselves up to a one-time group. */
/** A sign-up field's title in the screen's language, else any language it has. */
const fieldLabel = (f: { label?: Record<string, string> }) => f.label?.[getLang()] || f.label?.he || f.label?.ru || f.label?.en || '';
/** A stored moment as the value of a datetime-local field, in this computer's time. */
const localDT = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
/** "Title · עברית": which language a field is for, still shown once something is typed. */
const LANG_NAME = { he: 'עברית', ru: 'Русский', en: 'English' } as const;
const inLang = (label: string, el: HTMLElement) => `${label} · ${LANG_NAME[(el as HTMLElement).lang as keyof typeof LANG_NAME] ?? ''}`;
// Inside the students' app scope, so on Android an installed app opens it; /signup/ keeps working for links sent before.
/** The staff check-in page: opens in the CRM after signing in. */
const checkinLink = (eventId: string) => `${location.origin}/crm/#/event/${eventId}`;
const signupLink = (eventId: string) => `${SITE.siteUrl}/student/signup/?e=${eventId}`;

interface Entry { key: string; item: TimetableItem; lesson?: Row; group?: Row; rental?: Row; event?: Row }
type Part = HTMLElement | false | null | undefined | '';

export async function scheduleView(arg?: string, focus?: string) {
  if (focus && !focusApplied) { picked = focus; focusApplied = true; } // #/lessons/<date>/<card key>: open that lesson or class (links from payouts)
  const day = /^\d{4}-\d{2}-\d{2}$/.test(arg ?? '') ? (arg as string) : today();
  const start = addDays(day, -weekdayOf(day));
  const end = addDays(start, 6);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const [lessons, classes, slots, rentals, trainers, rates, students, settings, waiting, events, entries, guestPaid, entryPrices, asked, changes, earnings, groupList] = await Promise.all([
    get<Row[]>(db!.from('lessons').select('*, trainers(full_name), lesson_students(id, discount_pct, discount_ils, students(full_name, full_name_en))').gte('held_on', start).lte('held_on', end).order('held_on').order('start_time')),
    get<Row[]>(db!.rpc('group_classes_between', { d1: start, d2: end })),
    get<Row[]>(db!.from('group_slots').select('*')),
    get<Row[]>(db!.from('rentals').select('*').gte('held_on', start).lte('held_on', end)),
    get<Row[]>(db!.from('trainers').select('id, full_name').eq('archived', false).order('full_name')),
    get<Row[]>(db!.from('trainer_rates').select('*').order('minutes')),
    get<Row[]>(db!.from('students').select('id, client_id, full_name, full_name_en, partner_id').eq('archived', false).order('full_name')),
    get<Row[]>(db!.from('settings').select('value').eq('id', 'halls')),
    get<Row[]>(db!.from('lessons').select('held_on').eq('status', 'planned').lt('held_on', today()).order('held_on').limit(100)),
    get<Row[]>(db!.from('events').select('*').gte('held_on', start).lte('held_on', end)),
    get<Row[]>(db!.from('entries').select('*, students(full_name, full_name_en, client_id), charges(id)').gte('held_on', start).lte('held_on', end).order('created_at')),
    get<Row[]>(db!.from('payments').select('amount, entry_id, rental_id, lesson_id').eq('voided', false).or('entry_id.not.is.null,rental_id.not.is.null,lesson_id.not.is.null')),
    get<Row[]>(db!.from('prices').select('amount').eq('kind', 'entry')),
    // Waiting for a decision, whatever week they are in: lessons trainers asked for, and their requests to move or cancel.
    get<Row[]>(db!.from('lessons').select('*, trainers(full_name), lesson_students(students(full_name, full_name_en))').eq('status', 'requested').order('held_on').order('start_time')),
    get<Row[]>(db!.from('lesson_requests').select('*, lessons(held_on, start_time, minutes, trainers(full_name), lesson_students(students(full_name, full_name_en)))').eq('status', 'pending').order('created_at')),
    // What each lesson earns its trainer: the rate times the part of the price charged after discounts.
    get<Row[]>(db!.from('lesson_earnings').select('lesson_id, earned').gte('held_on', start).lte('held_on', end)),
    get<Row[]>(db!.from('groups').select('id, name').eq('archived', false).order('name')),
  ]);
  const entryPrice = Number(entryPrices[0]?.amount ?? 0);
  const halls: string[] = settings[0]?.value ?? [];
  const hallOptions: [string, string][] = [['', '—'], ...halls.map((x): [string, string] => [x, x])];
  const trainerOptions = trainers.map((x): [string, string] => [x.id, x.full_name]);
  const trainerName = (id: string | null) => trainers.find((x) => x.id === id)?.full_name ?? '';
  const names = (l: Row) => [...l.lesson_students.map((x: Row) => nameIn(x.students)), l.guest_name].filter(Boolean).join(' + ');
  const done = (p: PromiseLike<boolean>) => p.then((okay) => { if (okay) refreshWhenIdle(); });

  // What goes on the grid: group classes as they really are that day, the
  // week's lessons that have a time and aren't cancelled, and the rentals.
  const onGrid = new Map<string, Entry[]>(dates.map((d) => [d, [
    ...classes.filter((c) => c.held_on === d && !c.cancelled).map((c): Entry => ({
      group: c, key: `g:${c.slot_id}:${c.on_date}`,
      item: { start: hhmm(c.start_time), end: plus(c.start_time, c.minutes), title: `${c.changed ? '✎ ' : ''}${c.group_name}`, column: trainerName(c.trainer_id), hall: c.hall }, // ✓ = took place, ✎ = changed for this date
    })),
    ...lessons.filter((l) => l.held_on === d && l.start_time && l.status !== 'cancelled').map((l): Entry => ({
      lesson: l, key: `l:${l.id}`,
      item: {
        start: hhmm(l.start_time), end: plus(l.start_time, l.minutes), column: l.trainers.full_name, hall: l.hall,
        title: `${MARK[l.status] ?? (l.held_on < today() ? '⚠ ' : '')}${names(l)}`, // ⚠ = its day has passed and nobody said what happened
      },
    })),
    // The grid draws a card as a rental when its "column" says so (t('rent') does, in all three languages).
    ...rentals.filter((r) => r.held_on === d).map((r): Entry => ({
      rental: r, key: `r:${r.id}`,
      item: { start: hhmm(r.start_time), end: plus(r.start_time, r.minutes), title: `${r.full_hall ? '🔒 ' : ''}${r.title || r.who}`, column: t('rent'), hall: r.hall },
    })),
    ...events.filter((e) => e.held_on === d).map((e): Entry => ({
      event: e, key: `e:${e.id}`,
      item: { start: hhmm(e.start_time), end: plus(e.start_time, e.minutes), title: `★ ${e.title}`, column: trainerName(e.trainer_id), hall: e.hall }, // ★ = a one-time group
    })),
  ]]));

  const nowParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number);
  const grid = h('div', { className: 'week' });
  // weekGrid() escapes every text it is given; the day heading below is built from the date alone.
  grid.innerHTML = weekGrid({
    dates,
    byDate: new Map([...onGrid].map(([d, list]) => [d, list.map((e) => e.item)])),
    dayHead: (iso) => `<b>${fmt(iso, { weekday: 'short' })}</b> <span dir="ltr">${fmt(iso, { day: 'numeric', month: 'numeric' })}</span>`,
    hallName: (hall) => hall || '—',
    who: (item) => item.column,
    colorClass: (item) => `c${Math.max(0, trainers.findIndex((x) => x.full_name === item.column)) % 6}`,
    isDone: (iso) => iso < today(),
    now: { date: today(), min: nowParts[0] * 60 + nowParts[1] },
    perDay: matchMedia('(max-width: 760px)').matches,
    hourPx: 100, // room for a couple's names in a 45-minute lesson
    noClasses: t('emptyList'),
  }) || `<p class="muted">${t('emptyList')}</p>`;
  setTimeout(() => fitCards(grid)); // once it is on the page and has a size

  // ── Money from someone who is not a client: a method, an amount, and straight to the confirmation ──
  const paidFor = (key: 'entry_id' | 'rental_id' | 'lesson_id', id: string) => guestPaid.filter((p) => p[key] === id).reduce((s, p) => s + Number(p.amount), 0);

  // ── One-time entries, to a one-time group or to a regular class on a date ──
  // A client's student gets it on their account; a guest is a name and pays here.
  const entriesBlock = (target: Row, defaultAmount: number, what: string): Part[] => {
    const list = entries.filter((e) => (target.event_id ? e.event_id === target.event_id : e.group_id === target.group_id && e.held_on === target.held_on));
    const guestName = h('input', { type: 'text', placeholder: t('name') });
    const who = studentPicker(students, '', (v) => (guestName.hidden = !!v), { empty: t('guest'), ariaLabel: t('student') });
    // The amount is the total for everyone: it follows the guests until staff type their own.
    let typed = false;
    const amount = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', value: defaultAmount, ariaLabel: t('amount'), oninput: () => (typed = true) });
    const guests = h('input', { type: 'number', inputMode: 'numeric', min: 0, max: 98, step: 1, className: 'num', value: 0, ariaLabel: t('entryGuestsField'), title: t('entryGuestsField') });
    guests.oninput = () => { if (!typed) amount.value = String(defaultAmount * (1 + Math.max(0, Math.floor(Number(guests.value) || 0)))); };
    const waitingList = list.filter((e) => e.waiting);
    const entryRow = (e: Row, no?: number) => {
        const paid = paidFor('entry_id', e.id);
        // A guest partner is paid for by whoever signed up: their line carries the amount.
        const signer = e.partner_of && !e.student_id && Number(e.amount) === 0 ? list.find((x) => x.id === e.partner_of) : null;
        const payer = signer ? (signer.students ? nameIn(signer.students) : signer.guest_name) : '';
        return h('div', { className: 'row' },
          h('span', { className: 'grow' },
            no && `${no}. `,
            e.students ? h('a', { href: `#/client/${e.students.client_id}/pay`, textContent: nameIn(e.students) }) : e.guest_name,
            e.phone && ' · ', e.phone && h('a', { href: `tel:${e.phone}`, dir: 'ltr', textContent: e.phone }), ' · ',
            e.seats > 1 && `${t('entryGuests').replace('{g}', String(e.seats - 1)).replace('{n}', String(e.seats))} · `, payer ? t('paidBy').replace('{name}', payer) : ltr(money(e.amount)),
            e.online && h('small', {}, t('signedOnline')),
            e.partner_of && h('small', {}, t('partnerOf')),
            // What they filled in on the sign-up page, beyond the name and phone: "title: answer" per field of the event.
            e.online && h('small', {}, Object.entries(e.details ?? {}).filter(([k]) => !k.startsWith('name_')).map(([k, v]) => {
              const f = (events.find((x) => x.id === e.event_id)?.signup_fields ?? []).find((x: Row) => x.key === k);
              return `${f ? fieldLabel(f) : k}: ${f?.type === 'yesno' ? t(v === 'yes' ? 'yes' : 'no') : v}`;
            }).join(' · ')),
            e.students ? h('small', {}, t(e.charges?.length ? 'onClientAccount' : 'chargedOnCame')) : !payer && paid >= Number(e.amount) && h('small', {}, `✓ ${t('paid')}`)
          ),
          !e.waiting && !e.students && !payer && paid < Number(e.amount) && guestPay(e.guest_name, what, Number(e.amount) - paid, { entry_id: e.id }),
          !e.waiting && h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: e.came, disabled: !!e.event_id && e.held_on > today(), title: e.event_id && e.held_on > today() ? t('cameFromDay') : '', onchange: async (ev: Event) => { const box = ev.target as HTMLInputElement; if (await ok(db!.from('entries').update({ came: box.checked }).eq('id', e.id))) refreshWhenIdle(); else box.checked = !box.checked; } }), t('evCame')),
          !e.partner_of && h('button', { type: 'button', textContent: t('guestAdd'), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, async () => { if (await ok(db!.rpc('entry_step_guests', { eid: e.id, step: 1 }))) await nav.refresh(); }) }),
          !e.partner_of && e.seats > 1 && h('button', { type: 'button', textContent: t('guestRemove'), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, async () => { if (await ok(db!.rpc('entry_step_guests', { eid: e.id, step: -1 }))) await nav.refresh(); }) }),
          sureButton('×', () => done(ok(db!.from('entries').delete().eq('id', e.id))), { title: t('del'), ariaLabel: t('del') })
        );
    };
    return [
      h('h3', { textContent: (() => {
        const taken = list.filter((e) => !e.waiting), places = taken.reduce((n, e) => n + (Number(e.seats) || 1), 0);
        return places === taken.length ? `${t('entries')} (${taken.length})` : t('entriesPlaces').replace('{n}', String(places));
      })() }),
      list.length > 0 && entryListButtons(what, list, events.find((x) => x.id === target.event_id)?.signup_fields ?? [],
        (e) => (e.students ? t('onClientAccount') : String(paidFor('entry_id', e.id)))),
      ...list.filter((e) => !e.waiting).map((e) => entryRow(e)),
      waitingList.length > 0 && h('h3', { textContent: `${t('evWaitingList')} (${waitingList.length})` }),
      ...waitingList.map((e, i) => entryRow(e, i + 1)),
      h('div', { className: 'row' }, who, guestName, amount, target.event_id && guests, h('button', { type: 'button', textContent: t('addEntry'), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, async () => {
        if (!who.value && !guestName.value.trim()) return flash(t('needName'), true);
        await get(db!.rpc('add_entry', { e: { ...target, student_id: who.value, guest_name: who.value ? '' : guestName.value.trim(), amount: Number(amount.value) || 0, ...(target.event_id && Number(guests.value) > 0 && { guests: Math.min(98, Math.floor(Number(guests.value))) }) } }));
        flash(t('saved'));
        await nav.refresh();
      }) })),
    ];
  };

  // ── The online sign-up form of a master class: name and phone always, then the fields staff choose ──
  const FIELD_TYPES = ['name_he', 'name_ru', 'name_en', 'phone', 'email', 'text', 'textarea', 'number', 'counter', 'id', 'date', 'yesno', 'choice'] as const;
  // The title a field gets in each language when it is added or its type changes (never over a title the owner typed).
  const TYPE_TITLE: Record<string, Record<'he' | 'ru' | 'en', string>> = {
    name_he: { he: 'שם מלא בעברית', ru: 'Имя и фамилия на иврите', en: 'Full name in Hebrew' },
    name_ru: { he: 'שם מלא ברוסית', ru: 'Имя и фамилия на русском', en: 'Full name in Russian' },
    name_en: { he: 'שם מלא באנגלית', ru: 'Имя и фамилия на английском', en: 'Full name in English' },
    phone: { he: 'טלפון', ru: 'Телефон', en: 'Phone' },
    email: { he: 'אימייל', ru: 'Эл. почта', en: 'Email' },
    id: { he: 'מספר תעודת זהות', ru: 'Номер удостоверения личности', en: 'ID number' },
    date: { he: 'תאריך', ru: 'Дата', en: 'Date' },
    counter: { he: 'כמות', ru: 'Количество', en: 'How many' },
    yesno: { he: 'כן / לא', ru: 'Да / нет', en: 'Yes / no' },
    choice: { he: 'בחרו אפשרות', ru: 'Выберите вариант', en: 'Choose one' },
    number: { he: 'מספר', ru: 'Число', en: 'Number' },
    text: { he: 'טקסט', ru: 'Текст', en: 'Text' },
    textarea: { he: 'הערות', ru: 'Комментарии', en: 'Comments' },
  };
  // A counter that counts tickets (the person signing up included) has its own default title.
  const TICKETS_TITLE: Record<'he' | 'ru' | 'en', string> = { he: 'כמה אורחים מגיעים איתכם?', ru: 'Сколько гостей придёт с вами?', en: 'How many guests are coming with you?' };
  const retitle = (f: Row, from: string | null) => {
    for (const l of ['he', 'ru', 'en'] as const) if (!f.label[l] || (from && f.label[l] === TYPE_TITLE[from]?.[l])) f.label[l] = TYPE_TITLE[f.type][l];
  };
  const typeKey = (x: string) => `ft${x[0].toUpperCase()}${x.slice(1)}` as Key;
  const fieldsBuilder = (fields: Row[], store: (list: Row[]) => void) => {
    const list: Row[] = fields.map((f) => ({ ...f, label: { ...f.label } }));
    const put = () => store(list);
    const redraw = new Map<Row, () => void>();
    // Tickets on or off for one counter; only one field counts tickets, and its default title follows.
    const setTickets = (f: Row, on: boolean) => {
      for (const l of ['he', 'ru', 'en'] as const) {
        if (on && (!f.label[l] || f.label[l] === TYPE_TITLE.counter[l])) f.label[l] = TICKETS_TITLE[l];
        if (!on && f.label[l] === TICKETS_TITLE[l]) f.label[l] = TYPE_TITLE.counter[l];
      }
      if (on) f.tickets = true; else delete f.tickets;
    };
    const row = (f: Row, i: number) => {
      const box = h('div', { className: 'fb-field' });
      const move = (by: number) => { list.splice(i + by, 0, ...list.splice(i, 1)); put(); };
      const label = (l: 'he' | 'ru' | 'en') => h('label', { className: 'fb-title' },
        h('small', { className: 'muted', textContent: { he: 'עברית', ru: 'Русский', en: 'English' }[l] }),
        h('input', { type: 'text', value: f.label[l] ?? '', lang: l, dir: l === 'he' ? 'rtl' : 'ltr', maxLength: 120,
          onchange: (ev: Event) => { f.label[l] = (ev.target as HTMLInputElement).value.trim(); if (Object.values(f.label).some(Boolean)) put(); else flash(t('fieldNoTitle'), true); } }));
      const draw = () => {
        box.replaceChildren(...[
          h('div', { className: 'fb-line' },
            select(FIELD_TYPES.map((x): [string, string] => [x, t(typeKey(x))]), f.type, (v) => {
              const from = f.type;
              if (f.tickets) setTickets(f, false);
              f.type = v; retitle(f, from);
              if (/^(name_|phone$|email$)/.test(v) && !list.some((x) => x.key === v)) f.key = v;
              put(); draw();
            }, { ariaLabel: t('fieldType') }),
            h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: !!f.required, onchange: (ev: Event) => { f.required = (ev.target as HTMLInputElement).checked; put(); } }), t('fieldRequired')),
            f.type === 'counter' && h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: !!f.tickets, onchange: (ev: Event) => {
              const on = (ev.target as HTMLInputElement).checked;
              if (on) for (const o of list) if (o !== f && o.tickets) { setTickets(o, false); redraw.get(o)?.(); }
              setTickets(f, on);
              put(); draw();
            } }), t('fieldTickets'))
          ),
          f.type === 'counter' && f.tickets && h('small', { className: 'muted', textContent: t('fieldTicketsHint') }),
          h('div', { className: 'fb-titles' }, label('he'), label('ru'), label('en')),
          f.type === 'choice' && h('input', { type: 'text', value: (f.options ?? []).join(', '), placeholder: t('fieldOptions'), ariaLabel: t('fieldOptions'),
            onchange: (ev: Event) => { f.options = (ev.target as HTMLInputElement).value.split(',').map((x) => x.trim()).filter(Boolean); put(); } }),
          h('div', { className: 'fb-line' },
            i > 0 && h('button', { type: 'button', textContent: '↑', ariaLabel: '↑', onclick: () => move(-1) }),
            i < list.length - 1 && h('button', { type: 'button', textContent: '↓', ariaLabel: '↓', onclick: () => move(1) }),
            sureButton('×', () => { list.splice(i, 1); put(); }, { title: t('del'), ariaLabel: t('del') })
          )
        ].filter((x): x is HTMLElement => !!x));
      };
      redraw.set(f, draw);
      draw();
      return box;
    };
    return h('div', { className: 'stack' },
      h('h3', { textContent: t('signupForm') }),
      h('p', { className: 'muted', textContent: t('signupFormHint') }),
      ...list.map(row),
      list.length < 30 && h('div', {}, h('button', { type: 'button', textContent: t('addField'), onclick: () => {
        const f: Row = { key: `f${Date.now().toString(36)}`, type: 'text', required: false, label: {} };
        retitle(f, null);
        list.push(f);
        put();
      } }))
    );
  };

  // ── Tell the families about a master class (push to the students' app) ──
  const notifyBlock = (e: Row) => {
    const aud = select([['all', t('evAudAll')], ...groupList.map((g): [string, string] => [`g:${g.id}`, g.name]), ['kids', t('evAudKids')], ['adults', t('evAudAdults')]], 'all', () => {}, { ariaLabel: t('evNotify') });
    return h('div', { className: 'row' }, h('strong', { textContent: t('evNotify') }), aud, h('button', { type: 'button', textContent: t('evSend'), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, async () => {
      const v = aud.value;
      const audience = v === 'all' ? { all: true } : v.startsWith('g:') ? { group_id: v.slice(2) } : { age: v };
      const n = await get<number>(db!.rpc('event_announce', { eid: e.id, audience }));
      flash(t('evSentTo').replace('{n}', String(n)));
    }) }));
  };

  // Title in he / ru / en: three inputs; the main title (events.title) is the first one filled.
  const LANG3 = ['he', 'ru', 'en'] as const;
  const titleInput = (l: (typeof LANG3)[number], value = '', onchange?: () => void) =>
    h('input', { type: 'text', lang: l, dir: l === 'he' ? 'rtl' : 'ltr', maxLength: 120, value, placeholder: { he: 'עברית', ru: 'Русский', en: 'English' }[l], ariaLabel: t('title'), onchange });
  const titlesOf = (inputs: HTMLInputElement[]) => {
    const titles: Row = {};
    LANG3.forEach((l, i) => { const v = inputs[i].value.trim(); if (v) titles[l] = v; });
    return { titles, title: LANG3.map((l) => titles[l]).find(Boolean) ?? '' };
  };

  // ── One-time groups (master classes) ──
  // A top summary that is always there, then sections (Who signed up open, the rest folded); which are open is kept across redraws.
  const eventPanel = (e: Row): Part[] => {
    const save = (patch: Row) => done(ok(db!.from('events').update(patch).eq('id', e.id)));
    const onChange = (key: string, numeric = false) => (ev: Event) => {
      const v = (ev.target as HTMLInputElement).value.trim();
      if (v) save({ [key]: numeric ? Number(v) : v });
    };
    const orNull = (key: string) => (ev: Event) => { const v = (ev.target as HTMLInputElement).value; save({ [key]: v === '' ? null : Number(v) }); };
    const tIn: HTMLInputElement[] = LANG3.map((l) => titleInput(l, e.titles?.[l] ?? (e.titles && Object.keys(e.titles).length ? '' : l === 'he' ? e.title : ''), () => {
      const r = titlesOf(tIn);
      if (r.title) save(r); else flash(t('needTitle'), true);
    }));
    if (sectState.key !== picked) sectState = { key: picked, open: new Set(['who']) };
    const st = sectState;
    const sect = (id: string, title: string, hint: Key, ...kids: Part[]) => {
      const d = h('details', { className: 'sect', open: st.open.has(id) },
        h('summary', {}, h('span', { className: 'sect-title', textContent: title }), h('small', { className: 'muted', textContent: t(hint) })),
        h('div', { className: 'stack sect-body' }, ...kids.filter((x): x is HTMLElement => !!x)));
      d.addEventListener('toggle', () => { if (d.open) st.open.add(id); else st.open.delete(id); });
      return d;
    };
    const mine = entries.filter((x) => x.event_id === e.id);
    const taken = mine.filter((x) => !x.waiting).reduce((n, x) => n + (Number(x.seats) || 1), 0); // people: guests take places too
    const places = e.capacity ? `${taken} / ${e.capacity}` : String(taken);
    const price = [`${t('evGuestShort')}: `, ltr(money(e.price)), e.client_price != null && ` · ${t('evClientShort')}: `, e.client_price != null && ltr(money(e.client_price))];
    const desc = (l: (typeof LANG3)[number]) => {
      const x = h('textarea', {
        rows: 3, maxLength: 2000, lang: l, dir: l === 'he' ? 'rtl' : 'ltr', placeholder: { he: 'עברית', ru: 'Русский', en: 'English' }[l],
        value: e.description?.[l] ?? '', ariaLabel: t('evDescription'),
        onchange: (ev: Event) => save({ description: { ...(e.description ?? {}), [l]: (ev.target as HTMLTextAreaElement).value.trim() } })
      });
      return field(inLang(t('evDescShort'), x), x, 'full');
    };
    const live = e.public_signup || e.in_app;
    return [
      // Top summary: the facts, always visible.
      h('div', { className: 'ev-summary' },
        h('p', { className: 'ev-line big' }, ...whenNodes(e.held_on, hhmm(e.start_time), plus(e.start_time, e.minutes))),
        h('p', { className: 'ev-line' }, `${e.hall || '—'} · ${trainerName(e.trainer_id) || '—'}`),
        h('p', { className: 'ev-line' }, ...(price.filter(Boolean) as (Node | string)[])),
        h('p', { className: 'ev-line' }, `${t('evPlacesTaken')}: `, ltr(places)),
        h('a', { className: 'btn primary', href: `#/event/${e.id}`, textContent: t('ciBtn') }),
        h('div', { className: 'stack ev-link' },
          h('input', { type: 'text', readOnly: true, value: checkinLink(e.id), ariaLabel: t('ciLink'), dir: 'ltr', onfocus: (ev: Event) => (ev.target as HTMLInputElement).select() }),
          h('div', { className: 'row' },
            h('button', { type: 'button', textContent: t('copyLink'), onclick: () => navigator.clipboard.writeText(checkinLink(e.id)).then(() => flash(t('copied'))) }),
            h('a', { className: 'btn', href: `https://wa.me/?text=${encodeURIComponent(checkinLink(e.id))}`, target: '_blank', rel: 'noopener', textContent: t('sendWhatsApp') })),
          h('small', { className: 'muted', textContent: t('ciLinkHint') }))
      ),

      sect('who', `${t('secWho')} (\u2066${places}\u2069)`, 'secWhoHint', ...entriesBlock({ event_id: e.id }, Number(e.price), `${e.title}, ${dayText(e.held_on)}`)),

      sect('main', t('secMain'), 'secMainHint',
        h('div', { className: 'grid' },
          ...tIn.map((x) => field(inLang(t('title'), x), x)),
          field(t('date'), h('input', { type: 'date', value: e.held_on, onchange: onChange('held_on') })),
          field(t('time'), h('input', { type: 'time', step: 300, value: hhmm(e.start_time), onchange: onChange('start_time') })),
          field(t('minutes'), h('input', { type: 'number', inputMode: 'numeric', min: 1, className: 'num', value: e.minutes, onchange: onChange('minutes', true) })),
          field(t('hall'), select(hallOptions, e.hall, (v) => save({ hall: v }))),
          field(t('trainer'), select([['', '—'], ...trainerOptions], e.trainer_id ?? '', (v) => save({ trainer_id: v || null })))
        )),

      sect('prices', t('secPrices'), 'secPricesHint',
        h('div', { className: 'grid' },
          field(t('guestPrice'), h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', value: Number(e.price), onchange: onChange('price', true) })),
          field(t('clientPrice'), h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', value: e.client_price ?? '', onchange: orNull('client_price') })),
          field(t('earlyOff'), h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', value: e.early_off ?? '', onchange: orNull('early_off') })),
          field(t('earlyUntil'), h('input', { type: 'date', value: e.early_until ?? '', onchange: (ev: Event) => save({ early_until: (ev.target as HTMLInputElement).value || null }) }))
        )),

      // Online sign-up: off by default. When on, anyone with the link can add themselves as a guest.
      sect('signup', t('secSignup'), 'secSignupHint',
        h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: e.public_signup, onchange: (ev: Event) => save({ public_signup: (ev.target as HTMLInputElement).checked }) }), t('openSignup')),
        h('div', { className: 'grid' },
          field(t('capacity'), h('input', { type: 'number', inputMode: 'numeric', min: 1, className: 'num', value: e.capacity ?? '', onchange: orNull('capacity') })),
          field(t('signupUntil'), h('input', { type: 'datetime-local', value: e.signup_until ? localDT(e.signup_until) : '', onchange: (ev: Event) => { const v = (ev.target as HTMLInputElement).value; save({ signup_until: v ? new Date(v).toISOString() : null }); } }))),
        h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: e.in_app, onchange: (ev: Event) => save({ in_app: (ev.target as HTMLInputElement).checked }) }), t('showInApp')),
        h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: e.pairs, onchange: (ev: Event) => save({ pairs: (ev.target as HTMLInputElement).checked }) }), t('allowPairs')),
        e.public_signup && h('div', { className: 'stack ev-link' },
          h('input', { type: 'text', readOnly: true, value: signupLink(e.id), ariaLabel: t('shareLink'), dir: 'ltr', onfocus: (ev: Event) => (ev.target as HTMLInputElement).select() }),
          h('div', { className: 'row' },
            h('button', { type: 'button', textContent: t('copyLink'), onclick: () => navigator.clipboard.writeText(signupLink(e.id)).then(() => flash(t('copied'))) }),
            h('a', { className: 'btn', href: signupLink(e.id), target: '_blank', rel: 'noopener', textContent: t('open') }),
            h('button', { type: 'button', textContent: t('shareCardBtn'), onclick: () => {
              const lang = getLang();
              const price = Number(e.price) > 0 ? ` · ${money(e.price)}` : '';
              openShare({
                lang, url: signupLink(e.id), title: e.titles?.[lang] || e.title,
                lead: [e.place, e.description?.[lang] || e.description?.he || e.description?.ru || e.description?.en].filter(Boolean).join('\n'),
                date: `${dayText(e.held_on)} ${hhmm(e.start_time)}–${plus(e.start_time, e.minutes)}${price}`,
                image: e.poster || undefined
              }, {
                title: t('shTitle'), story: t('shStory'), post: t('shPost'), cardHint: t('shCardHint'), download: t('shDownload'), shareImage: t('shShareImage'),
                link: t('shLink'), copyLink: t('shCopyLink'), copied: t('shCopied'), more: t('shMore'), instagramHint: t('shInstaHint'), scanToRead: t('shScan'), close: t('shClose')
              });
            } }))),
        live && fieldsBuilder(e.signup_fields ?? [], (list) => save({ signup_fields: list }))),

      sect('look', t('secLook'), 'secLookHint',
        ...LANG3.map(desc),
        h('div', { className: 'grid' },
          field(t('evPlace'), h('input', { type: 'text', value: e.place ?? '', placeholder: t('evPlaceHint'), onchange: (ev: Event) => save({ place: (ev.target as HTMLInputElement).value.trim() }) }), 'full')),
        h('div', { className: 'stack ev-poster' },
          field(t('evPoster'), h('input', {
            type: 'file', accept: 'image/*',
            onchange: async (ev: Event) => {
              const f = (ev.target as HTMLInputElement).files?.[0];
              if (!f) return;
              if (f.size > 5 * 1024 * 1024) return flash(t('posterBig'), true);
              const path = `events/${e.id}-${Date.now()}.${(f.name.split('.').pop() ?? 'jpg').toLowerCase()}`;
              const up = await db!.storage.from('docs').upload(path, f, { contentType: f.type });
              if (up.error) return flash(up.error.message, true);
              const url = db!.storage.from('docs').getPublicUrl(path).data.publicUrl;
              if (await ok(db!.from('events').update({ poster: url, poster_path: path }).eq('id', e.id))) {
                if (e.poster_path) await db!.storage.from('docs').remove([e.poster_path]);
                refreshWhenIdle();
              }
            }
          })),
          e.poster && h('img', { src: e.poster, alt: e.title, className: 'ev-poster-img' }),
          e.poster && h('div', { className: 'row' }, sureButton(t('remove'), async () => {
            if (e.poster_path) await db!.storage.from('docs').remove([e.poster_path]);
            save({ poster: null, poster_path: null });
          }))),
        h('div', { className: 'grid' },
          field(t('evColor'), h('input', { type: 'color', value: e.colors?.accent ?? '#17224a', onchange: (ev: Event) => save({ colors: { ...(e.colors ?? {}), accent: (ev.target as HTMLInputElement).value } }) })),
          field(t('evBackground'), h('input', { type: 'color', value: e.colors?.background ?? '#ffffff', onchange: (ev: Event) => save({ colors: { ...(e.colors ?? {}), background: (ev.target as HTMLInputElement).value } }) }))),
        h('div', { className: 'row' }, h('button', { type: 'button', textContent: t('defaultColors'), onclick: () => save({ colors: {} }) }))),

      sect('notify', t('secNotify'), 'secNotifyHint',
        live ? notifyBlock(e) : h('p', { className: 'muted', textContent: t('secNotifyOff') }),
        h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: e.remind, onchange: (ev: Event) => save({ remind: (ev.target as HTMLInputElement).checked }) }), t('evRemind')),
        h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: e.thanks, onchange: (ev: Event) => save({ thanks: (ev.target as HTMLInputElement).checked }) }), t('evThanks')),
        field(t('evAfterLink'), h('input', { type: 'url', dir: 'ltr', value: e.after_link ?? '', onchange: (ev: Event) => save({ after_link: (ev.target as HTMLInputElement).value.trim() }) }))),

      h('div', { className: 'panel-danger' }, sureButton(t('del'), () => done(ok(db!.from('events').delete().eq('id', e.id))))),
    ];
  };

  // ── Private lessons ──
  const setStatus = (l: Row, status: string) => done(ok(db!.rpc('set_lesson_status', { lid: l.id, new_status: status })));
  const lessonActions = (l: Row) => [
    // Asked for by the trainer: approve it (it becomes planned) or reject it (it goes).
    ...(l.status === 'requested'
      ? [h('button', { type: 'button', className: 'primary', textContent: t('approve'), onclick: () => setStatus(l, 'planned') })]
      : l.status === 'planned'
      ? [
          ...CHARGED.map((st) => h('button', { type: 'button', className: st === 'done' ? 'primary' : '', textContent: t(st), onclick: () => setStatus(l, st) })),
          h('button', { type: 'button', textContent: t('cancelLesson'), onclick: () => setStatus(l, 'cancelled') }),
        ]
      : [h('button', { type: 'button', textContent: `↺ ${t('backToPlanned')}`, onclick: () => setStatus(l, 'planned') })]),
    sureButton(t(l.status === 'requested' ? 'reject' : 'del'), () => done(ok(db!.from('lessons').delete().eq('id', l.id)))),
  ];
  /** "50 ₪ of 100 ₪" when a discount cuts the trainer's part, else the full rate. */
  const trainerGets = (l: Row) => {
    const e = earnings.find((x) => x.lesson_id === l.id)?.earned;
    return e != null && Number(e) !== Number(l.trainer_pay) ? `${money(e)} / ${money(l.trainer_pay)}` : money(l.trainer_pay);
  };
  const lessonPanel = (l: Row): Part[] => {
    const move = (patch: Row) => done(ok(db!.from('lessons').update(patch).eq('id', l.id)));
    // Another trainer means that trainer's price and pay for the same length.
    const changeTrainer = (id: string, el: HTMLSelectElement) => {
      const r = rates.find((x) => x.trainer_id === id && x.minutes === l.minutes);
      if (!r) {
        el.value = l.trainer_id;
        return flash(t('noRate'), true);
      }
      move({ trainer_id: id, price: r.price, trainer_pay: r.pay_kind === 'fixed' ? r.pay_value : Math.round(Number(r.price) * Number(r.pay_value)) / 100 });
    };
    const planned = l.status === 'planned' || l.status === 'requested';
    const notice = hallNotice();
    if (planned && l.start_time) notice.check(l.held_on, hhmm(l.start_time), l.minutes, l.hall, l.id);
    // A guest's share: the price split evenly between everyone in the lesson.
    const guestShare = l.guest_name ? Math.round((Number(l.price) / (l.lesson_students.length + 1)) * 100) / 100 : 0;
    const guestOwes = guestShare - paidFor('lesson_id', l.id);
    return [
      h('p', { className: 'quote' },
        `${names(l)} · ${l.trainers.full_name} ${l.minutes}′ · `, ltr(money(l.price)), ` (${t('trainerGets')}: `, ltr(trainerGets(l)), `) · ${t(l.status as Key)}`,
        l.note && h('small', {}, l.note)
      ),
      // A planned lesson can still be moved or given to another trainer; a confirmed one keeps its place.
      (l.status === 'planned' || l.status === 'requested') && h('div', { className: 'grid' },
        field(t('date'), h('input', { type: 'date', value: l.held_on, onchange: (ev: Event) => move({ held_on: (ev.target as HTMLInputElement).value }) })),
        field(t('time'), h('input', { type: 'time', step: 300, value: hhmm(l.start_time), onchange: (ev: Event) => move({ start_time: (ev.target as HTMLInputElement).value }) })),
        field(t('hall'), select(hallOptions, l.hall, (v) => move({ hall: v }))),
        field(t('trainer'), select(trainerOptions, l.trainer_id, changeTrainer))
      ),
      planned && notice.el,
      // A discount for each student of the lesson, on their share only; the charge follows it, also after the lesson.
      l.status !== 'cancelled' && l.lesson_students.length > 0 && h('div', { className: 'stack' },
        ...l.lesson_students.map((x: Row) => {
          const share = Number(l.price) / (l.lesson_students.length + (l.guest_name ? 1 : 0));
          const pays = h('span', { className: 'muted' });
          // The same sum the database makes: the share less the percent, less the shekels, not below 0.
          const show = (pct: number, ils: number) => pays.replaceChildren('= ', ltr(money(Math.max(0, Math.round((share * (1 - pct / 100) - ils) * 100) / 100))));
          show(Number(x.discount_pct), Number(x.discount_ils));
          return h('div', { className: 'row' },
            h('span', { className: 'grow' }, `${nameIn(x.students)} · `, ltr(money(Math.round(share * 100) / 100))),
            h('span', { className: 'muted' }, t('discount')),
            discountField(Number(x.discount_pct), Number(x.discount_ils),
              (p, i) => done(ok(db!.from('lesson_students').update({ discount_pct: p, discount_ils: i }).eq('id', x.id))),
              { ariaLabel: `${t('discount')}: ${nameIn(x.students)}`, onInput: show }),
            pays);
        }),
        // Free lessons (the directors' sons): the trainer is still paid the full rate.
        h('label', { className: 'tick' }, checkbox(!!l.trainer_full, (v) => move({ trainer_full: v })), t('trainerFull'))),
      l.guest_name && (CHARGED as readonly string[]).includes(l.status) && (guestOwes > 0
        ? h('div', { className: 'row' }, h('span', {}, `${t('guestPays')} (${l.guest_name}): `, ltr(money(guestOwes))),
            guestPay(l.guest_name, `${t('privateLesson')}, ${l.trainers.full_name} ${l.minutes}′, ${dayText(l.held_on)}`, guestOwes, { lesson_id: l.id }))
        : h('p', { className: 'muted' }, `✓ ${t('paid')}: ${l.guest_name}`)),
      h('div', { className: 'row' }, ...lessonActions(l)),
    ];
  };

  // ── Group classes: a change for this one date, or for every week ──
  const classPanel = (c: Row): Part[] => {
    const slot = slots.find((s) => s.id === c.slot_id)!;
    const once = (patch: Row) => done(ok(db!.from('group_slot_changes').upsert({ slot_id: c.slot_id, on_date: c.on_date, ...patch }, { onConflict: 'slot_id,on_date' })));
    const always = (patch: Row) => done(ok(db!.from('group_slots').update(patch).eq('id', slot.id)));
    return [
      h('p', { className: 'quote' }, `${c.group_name} · `, ...whenNodes(c.held_on, hhmm(c.start_time), plus(c.start_time, c.minutes)), ` · ${c.hall || '—'} · ${trainerName(c.trainer_id) || '—'}`),
      h('h3', {}, `${t('onlyThisDate')} `, ltr(dayText(c.on_date))),
      h('div', { className: 'grid' },
        field(t('date'), h('input', { type: 'date', value: c.held_on, onchange: (ev: Event) => once({ new_date: (ev.target as HTMLInputElement).value || null }) })),
        field(t('time'), h('input', { type: 'time', step: 300, value: hhmm(c.start_time), onchange: (ev: Event) => { const v = (ev.target as HTMLInputElement).value; if (v) once({ start_time: v }); } })),
        field(t('hall'), select(hallOptions, c.hall, (v) => once({ hall: v }))),
        field(t('trainer'), select([['', '—'], ...trainerOptions], c.trainer_id ?? '', (v) => once({ trainer_id: v || null })))
      ),
      h('div', { className: 'row' },
        h('button', { type: 'button', textContent: t('cancelClass'), onclick: () => once({ cancelled: true }) }),
        c.changed && h('button', { type: 'button', textContent: `↺ ${t('backToUsual')}`, onclick: () => done(ok(db!.from('group_slot_changes').delete().eq('slot_id', c.slot_id).eq('on_date', c.on_date))) })
      ),
      h('h3', { textContent: t('everyWeek') }),
      h('div', { className: 'grid' },
        field(t('weekday'), select([0, 1, 2, 3, 4, 5, 6].map((n): [string, string] => [String(n), WEEKDAY(n)]), String(slot.weekday), (v) => always({ weekday: Number(v) }))),
        field(t('time'), h('input', { type: 'time', step: 300, value: hhmm(slot.start_time), onchange: (ev: Event) => { const v = (ev.target as HTMLInputElement).value; if (v) always({ start_time: v }); } })),
        field(t('minutes'), h('input', { type: 'number', inputMode: 'numeric', min: 1, className: 'num', value: slot.minutes, onchange: (ev: Event) => { const v = Number((ev.target as HTMLInputElement).value); if (v > 0) always({ minutes: v }); } })),
        field(t('hall'), select(hallOptions, slot.hall, (v) => always({ hall: v }))),
        field(t('trainer'), select([['', '—'], ...trainerOptions], slot.trainer_id ?? '', (v) => always({ trainer_id: v || null })))
      ),
      ...entriesBlock({ group_id: c.group_id, held_on: c.held_on }, entryPrice, `${t('oneTimeEntry')}: ${c.group_name}, ${dayText(c.held_on)}`),
    ];
  };

  // ── Hall rentals ──
  const rentalPanel = (r: Row): Part[] => {
    const save = (patch: Row) => done(ok(db!.from('rentals').update(patch).eq('id', r.id)));
    const text = (key: string, type = 'text', props: Row = {}) =>
      h('input', { type, value: r[key] ?? '', ...props, onchange: (ev: Event) => { const v = (ev.target as HTMLInputElement).value.trim(); if (v || key === 'price' || key === 'note' || key === 'title') save({ [key]: key === 'price' ? (v === '' ? null : Number(v)) : key === 'minutes' ? Number(v) : v }); } });
    const paid = paidFor('rental_id', r.id);
    // Who: a client's student (the price goes on their account) or a guest by name (pays here).
    const who = studentPicker(students, r.student_id ?? '', (id) => { if (id) save({ student_id: id, who: who.text }); }, { free: true, text: r.who, ariaLabel: t('who'), empty: t('whoOrGuest') });
    who.addEventListener('focusout', () => setTimeout(() => {
      if (!who.value && who.text && (r.student_id || who.text !== r.who)) save({ student_id: null, who: who.text });
    }, 0));
    const client = students.find((s) => s.id === r.student_id)?.client_id;
    return [
      h('p', { className: 'quote' }, ico('key'), ` ${r.title ? `${r.title} — ` : ''}${r.who} · `, ...whenNodes(r.held_on, hhmm(r.start_time), plus(r.start_time, r.minutes)), ` · ${r.hall || '—'}`, r.price != null && ' · ', r.price != null && ltr(money(r.price))),
      h('div', { className: 'grid' },
        field(t('who'), who), field(t('title'), text('title')), field(t('date'), text('held_on', 'date')),
        field(t('time'), h('input', { type: 'time', step: 300, value: hhmm(r.start_time), onchange: (ev: Event) => { const v = (ev.target as HTMLInputElement).value; if (v) save({ start_time: v }); } })),
        field(t('minutes'), text('minutes', 'number', { min: 1, className: 'num' })),
        field(t('hall'), select(hallOptions, r.hall, (v) => save({ hall: v }))),
        field(t('price'), text('price', 'number', { min: 0, step: 'any', className: 'num' })),
        field(t('comment'), text('note'), 'wide')
      ),
      h('label', { className: 'row' }, h('input', { type: 'checkbox', checked: !!r.full_hall, onchange: (ev: Event) => save({ full_hall: (ev.target as HTMLInputElement).checked }) }), t('fullRental'), h('small', { className: 'muted', textContent: ` — ${t('fullRentalHint')}` })),
      r.student_id && r.price != null && h('p', { className: 'muted' }, `${t('onAccount')}: `, client ? h('a', { href: `#/client/${client}/pay`, textContent: r.who }) : r.who),
      !r.student_id && r.price != null && (paid >= Number(r.price)
        ? h('p', { className: 'muted' }, `✓ ${t('paid')}: `, ltr(money(paid)))
        : h('div', { className: 'row' }, h('span', {}, `${t('owed')}: `, ltr(money(Number(r.price) - paid))),
            guestPay(r.who, `${t('rentals')}${r.hall ? `, ${r.hall}` : ''}, ${dayText(r.held_on)} ${hhmm(r.start_time)}–${plus(r.start_time, r.minutes)}`, Number(r.price) - paid, { rental_id: r.id }))),
      h('div', { className: 'row' }, sureButton(t('del'), () => done(ok(db!.from('rentals').delete().eq('id', r.id))))),
    ];
  };

  // The panel of what was clicked, in a window over the page (a full-screen sheet on a phone).
  const panelBody = h('div', { className: 'stack panel-body' });
  const panelTitle = h('div', { className: 'panel-title' });
  const panelDlg = h('dialog', { className: 'popup sched-panel' },
    h('div', { className: 'panel-head' },
      h('button', { type: 'button', className: 'panel-close', textContent: '×', ariaLabel: t('close'), onclick: () => panelDlg.close() }),
      panelTitle),
    panelBody);
  const found = document.getElementById('status');
  if (found) statusEl = found;
  const viewEl = document.getElementById('view')!;
  // The status line lives inside the window while it is open; if a redraw or another screen takes the window away, put it back on the page.
  if (!panelObserver) {
    panelObserver = new MutationObserver(() => {
      if (statusEl && !statusEl.isConnected) viewEl.after(statusEl);
      const show = pendingShow;
      pendingShow = null;
      show?.();
    });
    panelObserver.observe(viewEl, { childList: true });
  }
  const unpick = () => {
    picked = '';
    panelScroll = 0;
    sectState = { key: '', open: new Set() };
    grid.querySelector('.is-picked')?.classList.remove('is-picked');
    if (statusEl) viewEl.after(statusEl);
  };
  // A redraw removes the old window (no close event) and builds this one, which opens again at the same scroll; only a real close forgets the card.
  panelDlg.addEventListener('close', () => {
    if (!panelDlg.isConnected) return;
    unpick();
    flushRefresh();
  });
  panelDlg.addEventListener('scroll', () => { panelScroll = panelDlg.scrollTop; });
  let downOnBackdrop = false;
  panelDlg.addEventListener('pointerdown', (ev) => { downOnBackdrop = ev.target === panelDlg; });
  panelDlg.addEventListener('click', (ev) => { if (ev.target === panelDlg && downOnBackdrop) panelDlg.close(); }); // the dimmed area outside
  const showPanel = () => {
    let finished = false;
    const go = () => {
      if (finished) return;
      if (!panelDlg.isConnected) return; // not on the page yet: try again
      finished = true;
      if (panelDlg.open) return;
      panelDlg.showModal();
      if (statusEl) panelDlg.append(statusEl);
      panelDlg.scrollTop = panelScroll;
    };
    if (panelDlg.isConnected) return go();
    // Built before it is on the page: open it the moment the page appears (the observer above), else on the next frame.
    pendingShow = go;
    let tries = 0;
    const tick = () => { go(); if (!finished && tries++ < 200) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setTimeout(function again() { go(); if (!finished && tries < 200) setTimeout(again, 50); }, 50);
  };
  const open = (d: string, n: number, scroll: boolean) => {
    const e = onGrid.get(d)![n];
    if (picked !== e.key) panelScroll = 0;
    picked = e.key;
    grid.querySelector('.is-picked')?.classList.remove('is-picked');
    grid.querySelector(`[data-ev="${d}|${n}"]`)?.classList.add('is-picked');
    const parts = e.lesson ? lessonPanel(e.lesson) : e.group ? classPanel(e.group) : e.event ? eventPanel(e.event) : rentalPanel(e.rental!);
    panelDlg.ariaLabel = e.item.title;
    panelTitle.replaceChildren(h('strong', {}, ...iconNodes(e.item.title)));
    if (!e.event) panelTitle.append(h('small', {}, ...whenNodes(d, e.item.start, e.item.end), e.item.hall ? ` · ${e.item.hall}` : ''));
    panelBody.replaceChildren(...parts.filter((x): x is HTMLElement => !!x));
    if (scroll || !panelDlg.open) showPanel();
  };
  // Hold a planned lesson or a rental and drag it to another day, time or hall (the database still refuses clashes).
  const entryOf = (ev: string) => { const [d, n] = ev.split('|'); return onGrid.get(d)?.[Number(n)]; };
  dragCards(grid, (ev) => {
    const e = entryOf(ev);
    if (e?.lesson && ['planned', 'requested'].includes(e.lesson.status)) return e.lesson.minutes;
    return e?.rental ? e.rental.minutes : null;
  }, (ev, to) => {
    const e = entryOf(ev)!;
    const row = e.lesson ?? e.rental!;
    const patch: Row = { held_on: to.date, start_time: to.time };
    if (to.hall !== (row.hall ?? '')) patch.hall = to.hall;
    if (row.held_on === to.date && hhmm(row.start_time) === to.time && !patch.hall) return;
    done(ok(db!.from(e.lesson ? 'lessons' : 'rentals').update(patch).eq('id', row.id)));
  });
  grid.onclick = (ev) => {
    const card = (ev.target as Element).closest<HTMLElement>('[data-ev]');
    if (!card) return;
    const [d, n] = card.dataset.ev!.split('|');
    open(d, Number(n), true);
  };
  // After a change the screen redraws: bring back the panel that was open, if its card is still in this week.
  let reopened = false;
  for (const [d, list] of onGrid) {
    const n = list.findIndex((e) => e.key === picked);
    if (n >= 0) { open(d, n, false); reopened = true; }
  }
  if (picked && !reopened) { picked = ''; panelScroll = 0; sectState = { key: '', open: new Set() }; } // it is gone (deleted, or another week)

  // ── Add a private lesson ──
  // Choosing a trainer offers that trainer's lesson lengths; the first student's
  // dance partner is offered as the second; up to four share a lesson.
  const firstDay = dates.includes(today()) ? today() : start;
  const date = h('input', { type: 'date', value: firstDay, required: true });
  const time = h('input', { type: 'time', step: 300, required: true });
  const minutes = h('select', { required: true });
  const price = h('input', { type: 'number', inputMode: 'decimal', step: 'any', min: 0, className: 'num' });
  const rateOf = () => rates.find((r) => r.trainer_id === trainer.value && String(r.minutes) === minutes.value);
  const showRate = () => (price.placeholder = rateOf() ? String(Number(rateOf()!.price)) : '');
  const trainer = select([['', '—'], ...trainerOptions], '', (v) => {
    minutes.replaceChildren(...rates.filter((r) => r.trainer_id === v).map((r) => h('option', { value: String(r.minutes), textContent: String(r.minutes) })));
    showRate();
  }, { required: true });
  minutes.onchange = showRate;
  const hall = select(halls.map((x): [string, string] => [x, x]), halls[0] ?? '', () => {});
  const others = [1, 2, 3].map((n) => studentPicker(students, '', undefined, { ariaLabel: `${t('student')} ${n + 1}` }));
  const first = studentPicker(students, '', (v) => (others[0].value = students.find((s) => s.id === v)?.partner_id ?? ''), { ariaLabel: t('student') });
  const guest = h('input', { type: 'text', ariaLabel: t('guestName') });
  const note = h('input', { type: 'text' });
  const notice = hallNotice();
  const recheck = () => notice.check(date.value, time.value, Number(minutes.value), hall.value);
  for (const x of [date, time, minutes, hall]) x.addEventListener('change', recheck);
  const goTo = (iso: string) => {
    for (const d of document.querySelectorAll<HTMLDialogElement>('dialog.sched-pop[open]')) d.close();
    flash(t('saved'));
    // Show the week it landed in: a new address redraws by itself, the same one needs a nudge.
    const target = `#/lessons/${iso}`;
    if (location.hash === target) nav.refresh();
    else location.hash = target;
  };
  const lessonWho = async () => {
    const group = [first.value, ...others.map((o) => o.value)].filter((id, i, all) => id && all.indexOf(id) === i);
    if (!group.length && !guest.value.trim()) return flash(t('needName'), true), false;
    return true;
  };
  const saveLesson = async () => {
    const group = [first.value, ...others.map((o) => o.value)].filter((id, i, all) => id && all.indexOf(id) === i);
    if (await recheck()) return flash(t('hallBlocked'), true);
    await get(db!.rpc('record_lesson', {
      l: { trainer_id: trainer.value, held_on: date.value, start_time: time.value, minutes: Number(minutes.value), hall: hall.value, price: price.value, note: note.value.trim(), guest_name: guest.value.trim() },
      student_ids: group,
    }));
    goTo(date.value);
  };


  // ── Add a hall rental ──
  const rDate = h('input', { type: 'date', value: firstDay, required: true });
  const rTime = h('input', { type: 'time', step: 300, required: true });
  const rMinutes = h('input', { type: 'number', inputMode: 'numeric', min: 1, value: 60, className: 'num', required: true });
  const rHall = select(halls.map((x): [string, string] => [x, x]), halls[0] ?? '', () => {});
  const rWho = studentPicker(students, '', () => {}, { free: true, ariaLabel: t('who'), empty: t('whoOrGuest') });
  const rPrice = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num' });
  const rNote = h('input', { type: 'text' });
  const rTitle = h('input', { type: 'text' });
  const rFull = h('input', { type: 'checkbox' });
  const saveRental = async () => {
    const saved = await ok(db!.from('rentals').insert({ held_on: rDate.value, start_time: rTime.value, minutes: Number(rMinutes.value), hall: rHall.value, who: rWho.text, title: rTitle.value.trim(), student_id: rWho.value || null, price: rPrice.value === '' ? null : Number(rPrice.value), note: rNote.value.trim(), full_hall: rFull.checked }));
    if (saved) goTo(rDate.value);
  };

  // ── Add a one-time group (master class) ──
  const eTitles = LANG3.map((l) => titleInput(l));
  const eDesc = LANG3.map((l) => h('textarea', { rows: 3, maxLength: 2000, lang: l, dir: l === 'he' ? 'rtl' : 'ltr', placeholder: { he: 'עברית', ru: 'Русский', en: 'English' }[l], ariaLabel: t('evDescription') }));
  const eDate = h('input', { type: 'date', value: firstDay, required: true });
  const eTime = h('input', { type: 'time', step: 300, required: true });
  const eMinutes = h('input', { type: 'number', inputMode: 'numeric', min: 1, value: 90, className: 'num', required: true });
  const eHall = select(halls.map((x): [string, string] => [x, x]), halls[0] ?? '', () => {});
  const eTrainer = select([['', '—'], ...trainerOptions], '', () => {});
  const ePrice = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', required: true });
  const eClientPrice = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', placeholder: '=' });
  const saveEvent = async () => {
    const saved = await ok(db!.from('events').insert({ ...titlesOf(eTitles), description: Object.fromEntries(LANG3.map((l, i) => [l, eDesc[i].value.trim()]).filter(([, v]) => v)), held_on: eDate.value, start_time: eTime.value, minutes: Number(eMinutes.value), hall: eHall.value, trainer_id: eTrainer.value || null, price: Number(ePrice.value) || 0, client_price: eClientPrice.value === '' ? null : Number(eClientPrice.value) }));
    if (saved) goTo(eDate.value);
  };

  // ── Requests from trainers ──
  const decide = (r: Row, approve: boolean) => done(ok(db!.rpc('decide_lesson_request', { rid: r.id, approve })));
  const requestsCard = (asked.length > 0 || changes.length > 0) && h('section', { className: 'card' },
    h('h2', { textContent: `${t('requests')} (${asked.length + changes.length})` }),
    ...asked.map((l) => h('div', { className: 'row' },
      h('span', { className: 'grow' }, `${t('newLesson')}: ${l.trainers.full_name} · ${names(l)} · `, ltr(`${dayText(l.held_on)} ${hhmm(l.start_time ?? '')}, ${l.minutes}′`), l.hall && ` · ${l.hall}`, l.note && h('small', {}, l.note)),
      h('a', { className: 'btn', href: `#/lessons/${l.held_on}`, textContent: t('open') }),
      h('button', { type: 'button', className: 'primary', textContent: t('approve'), onclick: () => setStatus(l, 'planned') }),
      sureButton(t('reject'), () => done(ok(db!.from('lessons').delete().eq('id', l.id))))
    )),
    ...changes.map((r) => h('div', { className: 'row' },
      h('span', { className: 'grow' }, `${r.lessons.trainers.full_name} · ${names(r.lessons)} · `, ltr(`${dayText(r.lessons.held_on)} ${hhmm(r.lessons.start_time ?? '')}`),
        r.kind === 'move' ? ' → ' : ` → ${t('cancelled')}`, r.kind === 'move' && ltr(`${dayText(r.new_date)} ${hhmm(r.new_time)}`), r.note && h('small', {}, r.note)),
      h('button', { type: 'button', className: 'primary', textContent: t('approve'), onclick: () => decide(r, true) }),
      h('button', { type: 'button', textContent: t('reject'), onclick: () => decide(r, false) })
    ))
  );

  // ── New event: one button, then step by step: what it is, who, when and where, the price ──
  type Step = { title: Key; parts: Part[]; check?: () => boolean | Promise<boolean> };
  const flows: Record<'lesson' | 'event' | 'rental', { label: Key; steps: Step[]; save: () => Promise<unknown> }> = {
    lesson: { label: 'kindLesson', save: saveLesson, steps: [
      { title: 'stepWho', check: lessonWho, parts: [field(t('trainer'), trainer), field(t('student'), first), field(t('secondStudent'), h('div', { className: 'row' }, ...others), 'full'),
        field(t('guestName'), guest), h('p', { className: 'muted full', textContent: t('wizLessonWho') })] },
      { title: 'stepWhen', check: async () => !(await recheck()) || (flash(t('hallBlocked'), true), false), parts: [field(t('date'), date), field(t('time'), time), field(t('minutes'), minutes), field(t('hall'), hall), h('div', { className: 'full' }, notice.el)] },
      { title: 'stepMoney', parts: [field(t('price'), price), field(t('comment'), note, 'wide'), h('p', { className: 'muted full', textContent: t('lessonPriceHint') })] },
    ] },
    event: { label: 'kindEvent', save: saveEvent, steps: [
      { title: 'stepWhat', check: () => !!titlesOf(eTitles).title || (flash(t('needTitle'), true), false), parts: [...eTitles.map((x) => field(inLang(t('title'), x), x, 'wide')), field(t('trainer'), eTrainer), ...eDesc.map((x) => field(inLang(t('evDescription'), x), x, 'wide'))] },
      { title: 'stepWhen', parts: [field(t('date'), eDate), field(t('time'), eTime), field(t('minutes'), eMinutes), field(t('hall'), eHall)] },
      { title: 'stepMoney', parts: [field(t('guestPrice'), ePrice), field(t('clientPrice'), eClientPrice), h('p', { className: 'muted full', textContent: t('wizEventMoney') })] },
    ] },
    rental: { label: 'kindRental', save: saveRental, steps: [
      { title: 'stepWho', check: () => !!rWho.text || (flash(t('needName'), true), false), parts: [field(t('who'), rWho, 'wide'), field(t('title'), rTitle), h('p', { className: 'muted full', textContent: t('wizRentalWho') })] },
      { title: 'stepWhen', parts: [field(t('date'), rDate), field(t('time'), rTime), field(t('minutes'), rMinutes), field(t('hall'), rHall),
        h('label', { className: 'row full' }, rFull, t('fullRental'), h('small', { className: 'muted', textContent: ` — ${t('fullRentalHint')}` }))] },
      { title: 'stepMoney', parts: [field(t('price'), rPrice), field(t('comment'), rNote, 'wide')] },
    ] },
  };
  let kind: keyof typeof flows | '' = '';
  let step = 0;
  const wiz = h('form', { className: 'stack wizard' });
  const drawWiz = () => {
    if (!kind) return wiz.replaceChildren(
      h('h2', { textContent: t('newEvent') }),
      h('p', { className: 'muted', textContent: t('wizWhat') }),
      h('div', { className: 'wiz-kinds' }, ...(['lesson', 'event', 'rental'] as const).map((k) =>
        h('button', { type: 'button', className: 'wiz-kind', textContent: t(flows[k].label), onclick: () => { kind = k; step = 0; drawWiz(); } })))
    );
    const f = flows[kind];
    const last = step === f.steps.length - 1;
    wiz.replaceChildren(
      h('h2', { textContent: t(f.label) }),
      h('ol', { className: 'wiz-steps' }, ...f.steps.map((x, i) => h('li', { className: i === step ? 'on' : i < step ? 'done' : '', textContent: t(x.title) }))),
      h('div', { className: 'grid' }, ...f.steps[step].parts),
      h('div', { className: 'row' },
        h('button', { type: 'button', textContent: t('wizBack'), onclick: () => { if (step) step--; else kind = ''; drawWiz(); } }),
        h('span', { className: 'grow' }),
        h('button', { type: 'submit', className: 'primary', textContent: t(last ? 'save' : 'wizNext') }))
    );
    // Not on a phone: the keyboard would cover the step before it is read.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) wiz.querySelector<HTMLElement>('.grid input, .grid select')?.focus();
  };
  // The browser checks the step's required fields before this runs; hidden steps are not on the page, so only this one counts.
  wiz.onsubmit = (ev) => {
    ev.preventDefault();
    once(ev.submitter as HTMLButtonElement, async () => { // a second tap on Save must not add it twice
      if (!kind) return;
      const f = flows[kind];
      if (f.steps[step].check && !(await f.steps[step].check!())) return;
      if (step < f.steps.length - 1) { step++; drawWiz(); } else await f.save();
    });
  };
  const status = () => document.getElementById('status')!;
  const newDlg = h('dialog', { className: 'popup sched-pop', ariaLabel: t('btnNewEvent') },
    h('button', { type: 'button', className: 'popup-close', textContent: '×', ariaLabel: t('close'), onclick: () => newDlg.close() }), wiz);
  // Only the dimmed area outside closes it: a tap on the window's own padding has the dialog as its target too.
  const outside = (e: MouseEvent) => {
    const r = newDlg.getBoundingClientRect();
    return e.target === newDlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  let downOutside = false;
  newDlg.addEventListener('pointerdown', (e) => { downOutside = outside(e); });
  newDlg.addEventListener('click', (e) => { if (downOutside && outside(e)) newDlg.close(); });
  newDlg.addEventListener('close', () => document.getElementById('view')!.after(status())); // messages show over the page again
  const newBtn = h('button', { type: 'button', className: 'primary', textContent: t('btnNewEvent'), onclick: () => { kind = ''; step = 0; drawWiz(); newDlg.append(status()); newDlg.showModal(); } });

  // Under the grid: what is not on it — cancelled lessons and classes, lessons without a time.
  const offLessons = lessons.filter((l) => !l.start_time || l.status === 'cancelled');
  const offClasses = classes.filter((c) => c.cancelled);
  const overdue = [...new Set(waiting.map((l) => addDays(l.held_on, -weekdayOf(l.held_on))))]; // weeks with a planned lesson whose day has passed
  return h('div', { className: 'stack' },
    requestsCard,
    h('section', { className: 'card' },
      h('div', { className: 'row monthbar' },
        h('a', { href: `#/lessons/${addDays(start, -7)}`, className: 'btn', textContent: '‹', ariaLabel: addDays(start, -7) }),
        // The dates are also the way to any other week: a tap opens the phone's or browser's calendar.
        (() => {
          const pick = h('input', { type: 'date', value: day, ariaLabel: t('goToDate'), tabIndex: -1, className: 'week-pick-input',
            onchange: () => { if (pick.value) location.hash = `#/lessons/${pick.value}`; } });
          const open = () => { try { pick.showPicker(); } catch { pick.focus(); pick.click(); } };
          return h('label', { className: 'week-pick', title: t('goToDate') },
            h('h1', {}, ltr(`${fmt(start, { day: 'numeric', month: 'short' })} – ${fmt(end, { day: 'numeric', month: 'short', year: 'numeric' })}`)),
            ico('calendar'), pick,
            // A computer's browser opens its calendar only through showPicker; a phone opens it from the tap itself.
            h('span', { className: 'week-pick-hit', onclick: (ev: Event) => { ev.preventDefault(); open(); } }));
        })(),
        h('a', { href: `#/lessons/${addDays(start, 7)}`, className: 'btn', textContent: '›', ariaLabel: addDays(start, 7) }),
        !dates.includes(today()) && h('a', { href: '#/lessons', className: 'btn', textContent: t('thisWeek') }),
        h('span', { className: 'grow' }),
        newBtn
      ),
      overdue.length > 0 && h('p', { className: 'warn' }, `${t('needsConfirming')} `,
        ...overdue.flatMap((w, i) => [i > 0 && ', ', h('a', { href: `#/lessons/${w}`, textContent: fmt(w, { day: 'numeric', month: 'short' }) })])),
      h('p', { className: 'muted' }, ...iconNodes(t('gridHint'))),
      h('div', { className: 'scroll' }, grid),
      (offLessons.length > 0 || offClasses.length > 0) && h('div', { className: 'stack' },
        h('h3', { textContent: t('cancelledList') }),
        ...offClasses.map((c) => h('div', { className: 'row' },
          h('span', { className: 'grow muted' }, ltr(`${dayText(c.on_date)} ${hhmm(c.start_time)}`), ` · ${c.group_name} · ${t('cancelled')}`),
          h('button', { type: 'button', textContent: `↺ ${t('backToUsual')}`, onclick: () => done(ok(db!.from('group_slot_changes').delete().eq('slot_id', c.slot_id).eq('on_date', c.on_date))) })
        )),
        ...offLessons.map((l) => h('div', { className: 'row' },
          h('span', { className: 'grow muted' }, ltr(`${dayText(l.held_on)}${l.start_time ? ` ${hhmm(l.start_time)}` : ''}`), ` · ${l.trainers.full_name} · ${names(l)} · ${t(l.status as Key)}`),
          ...lessonActions(l)
        ))
      )
    ),
    panelDlg,
    newDlg
  );
}
