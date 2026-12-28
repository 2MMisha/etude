// /trainers/me/ — a trainer's own page inside the trainers' app. After signing
// in they see only what is theirs: their week as a table (private lessons and
// group classes), what is waiting for a word from them, a quick-add line and a
// form to put a new lesson on the schedule (at their own rate, for students or a
// guest; a group class in the hall refuses it, other lessons there only warn),
// and their earnings. Tapping a lesson or a class on the table opens
// what can be done with it: say what happened, ask to move or cancel, mark who
// came. Every call goes through the trainer_* functions in the database, which
// work out who is asking; this page cannot reach anyone else's data.
import { LANGS, LOCALE, getLang, setLang, t, type Key } from './i18n';
import { db, h, get, ok, nav, select, field, sureButton, flash, money, ltr, today, addTableTools, studentPicker, skeleton, once, type Row, iconNodes } from './ui';
import { signInView, newPasswordView } from './auth';
import { guestAsk, hallNotice, quickAdd } from './quickLesson';
import { weekGrid, fitCards } from '../lib/weekGrid';
import type { TimetableItem } from '../lib/timetable';

const CHARGED = ['done', 'no_show', 'late_cancel'] as const;
const MARK: Record<string, string> = { done: '✓ ', no_show: '✗ ', late_cancel: '✗ ', requested: '? ' };
const view = document.getElementById('view')!;
view.replaceChildren(skeleton('list')); // until the sign-in and the data are known
const signOutBtn = document.getElementById('signOut') as HTMLButtonElement;
let signedIn: string | null | undefined; // undefined = not heard from Supabase yet
let recovering = false;
let week = ''; // the Sunday of the week on the table ('' = this week)
let picked = ''; // what was open before the last change, so its panel comes back
const quickPick = { date: '', hall: '' }; // the quick-add line's choices, kept across redraws
let readDraft: (() => string[]) | undefined; // the new-lesson form's values, so a redraw keeps a half-typed lesson

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 = Sunday
const sundayOf = (iso: string) => addDays(iso, -weekdayOf(iso));
const hhmm = (time: string | null) => (time ?? '').slice(0, 5);
const plus = (time: string, mins: number) => {
  const [hh, mm] = time.split(':').map(Number);
  const x = Math.min(hh * 60 + mm + mins, 24 * 60 - 1);
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { timeZone: 'UTC', ...opts });
const dayText = (iso: string) => fmt(iso, { weekday: 'short', day: 'numeric', month: 'numeric' });
const when = (l: Row) => ltr(`${dayText(l.held_on)} ${hhmm(l.start_time)}`);
const card = (key: Key) => h('p', { className: 'card sign', textContent: t(key) });
const done = (p: PromiseLike<boolean>) => p.then((okay) => (okay ? nav.refresh() : undefined));
/** A button whose action runs once at a time. */
const act = (text: string, action: () => unknown, className = '') => {
  const b = h('button', { type: 'button', className, textContent: text });
  b.onclick = () => void once(b, action);
  return b;
};

interface Entry { key: string; item: TimetableItem; lesson?: Row; group?: Row }
type Part = HTMLElement | false | null | undefined | '';

async function home() {
  const summary = await get<Row | null>(db!.rpc('trainer_summary'));
  if (!summary) return card('notLinked');
  const start = week || sundayOf(today());
  const end = addDays(start, 6);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const [lessons, classes, students, rates] = await Promise.all([
    get<Row[]>(db!.rpc('trainer_lessons', { d1: addDays(today(), -60), d2: addDays(today(), 365) })),
    get<Row[]>(db!.rpc('trainer_classes', { d1: start, d2: end })),
    get<Row[]>(db!.rpc('trainer_students')),
    get<Row[]>(db!.rpc('trainer_rates_mine')),
  ]);
  // Names in the screen's language: English names on a Russian or English screen, where they are filled in.
  if (getLang() !== 'he') for (const l of lessons) if (l.students_en) l.students = l.students_en;
  document.getElementById('who')!.textContent = `ETUDE — ${summary.name}`;

  // ── My week as a table ──
  const onGrid = new Map<string, Entry[]>(dates.map((d) => [d, [
    ...classes.filter((c) => c.held_on === d).map((c): Entry => ({
      group: c, key: `g:${c.slot_id}:${c.on_date}`,
      item: { start: hhmm(c.start_time), end: plus(c.start_time, c.minutes), title: c.group_name, column: t('groupClass'), hall: c.hall },
    })),
    ...lessons.filter((l) => l.held_on === d && l.start_time && l.status !== 'cancelled').map((l): Entry => ({
      lesson: l, key: `l:${l.id}`,
      item: { start: hhmm(l.start_time), end: plus(l.start_time, l.minutes), title: `${MARK[l.status] ?? (l.held_on < today() ? '⚠ ' : '')}${l.students ?? ''}`, column: t('privateLesson'), hall: l.hall },
    })),
  ]]));
  const nowParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number);
  const grid = h('div', { className: 'week' });
  // weekGrid() escapes every text it is given; the day heading is built from the date alone.
  grid.innerHTML = weekGrid({
    dates,
    byDate: new Map([...onGrid].map(([d, list]) => [d, list.map((e) => e.item)])),
    dayHead: (iso) => `<b>${fmt(iso, { weekday: 'short' })}</b> <span dir="ltr">${fmt(iso, { day: 'numeric', month: 'numeric' })}</span>`,
    hallName: (hall) => hall || '—',
    who: (item) => item.column,
    colorClass: (item) => (item.column === t('groupClass') ? 'c2' : 'c0'),
    isDone: (iso) => iso < today(),
    now: { date: today(), min: nowParts[0] * 60 + nowParts[1] },
    perDay: matchMedia('(max-width: 760px)').matches,
    noClasses: t('emptyList'),
  }) || `<p class="muted">${t('emptyList')}</p>`;
  setTimeout(() => fitCards(grid));

  // What can be done with a private lesson depends on where it stands.
  const lessonPanel = (l: Row): Part[] => {
    const box = h('div', { className: 'row' });
    const ask = (kind: 'move' | 'cancel') => {
      const date = h('input', { type: 'date', value: l.held_on, min: today(), ariaLabel: t('date') });
      const time = h('input', { type: 'time', step: 300, value: hhmm(l.start_time), ariaLabel: t('time') });
      const note = h('input', { type: 'text', placeholder: t('comment') });
      box.replaceChildren(...(kind === 'move' ? [date, time] : []), note, act(t('send'), () =>
        done(ok(db!.rpc('trainer_request_change', { lid: l.id, k: kind, d: kind === 'move' ? date.value : null, t: kind === 'move' ? time.value : null, n: note.value.trim() }))), 'primary'));
    };
    if (l.status === 'requested') box.append(sureButton(t('withdraw'), () => done(ok(db!.rpc('trainer_withdraw', { lid: l.id })))));
    else if (l.status === 'planned' && l.held_on <= today())
      box.append(...CHARGED.map((st) => act(t(st), () => done(ok(db!.rpc('trainer_confirm', { lid: l.id, st }))), st === 'done' ? 'primary' : '')));
    else if (l.status === 'planned')
      box.append(h('button', { type: 'button', textContent: t('askMove'), onclick: () => ask('move') }), h('button', { type: 'button', textContent: t('askCancel'), onclick: () => ask('cancel') }));
    return [
      h('p', { className: 'quote' }, when(l), ` · ${l.students ?? ''} · ${l.minutes}′`, l.hall && ` · ${l.hall}`, ` · ${t((l.status === 'requested' ? 'requested' : l.status) as Key)}`, l.note && h('small', {}, l.note),
        l.request && h('small', {}, l.request.kind === 'move' ? `${t('moveAsked')} ${dayText(l.request.new_date)} ${hhmm(l.request.new_time)}` : t('cancelAsked'))),
      box.childElementCount > 0 && box,
    ];
  };
  // A group class: when and where.
  const classPanel = (c: Row): Part[] => [
    h('p', { className: 'quote' }, `${c.group_name} · `, ltr(`${dayText(c.held_on)} ${hhmm(c.start_time)}–${plus(c.start_time, c.minutes)}`), ` · ${c.hall || '—'}`, Number(c.pay) > 0 && ' · ', Number(c.pay) > 0 && ltr(money(c.pay))),
  ];
  const detail = h('div', { className: 'stack detail' });
  const open = (d: string, n: number, scroll: boolean) => {
    const e = onGrid.get(d)![n];
    picked = e.key;
    grid.querySelector('.is-picked')?.classList.remove('is-picked');
    grid.querySelector(`[data-ev="${d}|${n}"]`)?.classList.add('is-picked');
    detail.replaceChildren(...(e.lesson ? lessonPanel(e.lesson) : classPanel(e.group!)).filter((x): x is HTMLElement => !!x));
    if (scroll) detail.scrollIntoView({ block: 'nearest' });
  };
  grid.onclick = (ev) => {
    const hit = (ev.target as Element).closest<HTMLElement>('[data-ev]');
    if (!hit) return;
    const [d, n] = hit.dataset.ev!.split('|');
    open(d, Number(n), true);
  };
  for (const [d, list] of onGrid) {
    const n = list.findIndex((e) => e.key === picked);
    if (n >= 0) open(d, n, false);
  }
  /** Show the week of a date with one thing open on it. */
  const goTo = (iso: string, key: string) => {
    week = sundayOf(iso);
    picked = key;
    nav.refresh();
  };
  const weekCard = h('section', { className: 'card' },
    h('div', { className: 'row monthbar' },
      h('button', { type: 'button', textContent: '‹', ariaLabel: addDays(start, -7), onclick: () => { week = addDays(start, -7); nav.refresh(); } }),
      h('h1', {}, ltr(`${fmt(start, { day: 'numeric', month: 'short' })} – ${fmt(end, { day: 'numeric', month: 'short' })}`)),
      h('button', { type: 'button', textContent: '›', ariaLabel: addDays(start, 7), onclick: () => { week = addDays(start, 7); nav.refresh(); } }),
      !dates.includes(today()) && h('button', { type: 'button', textContent: t('thisWeek'), onclick: () => { week = ''; nav.refresh(); } })
    ),
    h('p', { className: 'muted' }, ...iconNodes(t('myWeekHint'))),
    h('div', { className: 'scroll' }, grid),
    detail
  );

  // ── Waiting for a word from me: lessons whose day has come ──
  const lessonsDue = lessons.filter((l) => l.status === 'planned' && l.held_on <= today());
  const dueCard = lessonsDue.length > 0 && h('section', { className: 'card' },
    h('h2', { textContent: `${t('toConfirm')} (${lessonsDue.length})` }),
    ...lessonsDue.map((l) => h('div', { className: 'row' },
      h('span', { className: 'grow' }, when(l), ` · ${l.students ?? ''} · ${l.minutes}′`),
      ...CHARGED.map((st) => act(t(st), () => done(ok(db!.rpc('trainer_confirm', { lid: l.id, st }))), st === 'done' ? 'primary' : ''))
    ))
  );

  // ── Put a new lesson on the schedule, at my own rate ──
  const halls = summary.halls as string[];
  const qDate = h('input', { type: 'date', value: quickPick.date >= today() ? quickPick.date : today(), min: today(), ariaLabel: t('date'), onchange: () => (quickPick.date = qDate.value) });
  const qHall = select(halls.map((x): [string, string] => [x, x]), quickPick.hall || (halls[0] ?? ''), (v) => (quickPick.hall = v), { ariaLabel: t('hall') });
  const quick = h('section', { className: 'card' }, quickAdd({
    students,
    controls: [qDate, qHall],
    where: () => ({ date: qDate.value, hall: qHall.value }),
    lengths: () => rates.map((r) => r.minutes),
    direct: true,
    create: async (x) => {
      const id = await get<string>(db!.rpc('trainer_add_lesson', { l: { held_on: qDate.value, hall: qHall.value, start_time: x.start_time, minutes: x.minutes, guest_name: x.guest_name }, student_ids: x.student_ids }));
      flash(t('saved'));
      goTo(qDate.value, `l:${id}`);
    },
  }));
  const date = h('input', { type: 'date', value: today(), min: today(), required: true });
  const time = h('input', { type: 'time', step: 300, required: true });
  const minutes = select(rates.map((r): [string, string] => [String(r.minutes), `${r.minutes}′`]), String(rates[0]?.minutes ?? ''), () => {}, { required: true });
  const hall = select((summary.halls as string[]).map((x): [string, string] => [x, x]), summary.halls[0] ?? '', () => {});
  const others = [1, 2, 3].map((n) => studentPicker(students, '', undefined, { ariaLabel: `${t('student')} ${n + 1}` }));
  const first = studentPicker(students, '', (v) => (others[0].value = students.find((s) => s.id === v)?.partner_id ?? ''), { ariaLabel: t('student') });
  const guest = h('input', { type: 'text', ariaLabel: t('guestName') });
  const note = h('input', { type: 'text' });
  const notice = hallNotice();
  const recheck = () => notice.check(date.value, time.value, Number(minutes.value), hall.value);
  for (const x of [date, time, minutes, hall]) x.addEventListener('change', recheck);
  const ask = guestAsk((id) => {
    guest.value = '';
    if (!first.value) {
      first.value = id;
      others[0].value = students.find((s) => s.id === id)?.partner_id ?? '';
    } else (others.find((o) => !o.value) ?? others[2]).value = id;
  }, () => form.requestSubmit());
  // The redraw replaces the form: what the old one holds (still on screen at this point) moves into the new one.
  const fields = [date, time, minutes, hall, first, ...others, guest, note];
  readDraft?.().forEach((v, i) => { if (v) fields[i].value = v; });
  readDraft = () => fields.map((x) => x.value);
  if (time.value) void recheck();
  const submit = h('button', { className: 'primary', type: 'submit', textContent: t('putOnSchedule') });
  const form = h('form', { className: 'card' },
    h('h2', { textContent: t('scheduleLesson') }),
    h('div', { className: 'grid' },
      field(t('date'), date), field(t('time'), time), field(t('minutes'), minutes), field(t('hall'), hall),
      field(t('student'), first), field(t('guestName'), guest), field(t('comment'), note, 'wide'),
      field(t('secondStudent'), h('div', { className: 'row' }, ...others), 'full')
    ),
    ask.el,
    notice.el,
    h('div', {}, submit)
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    await once(submit, async () => {
      const group = [first.value, ...others.map((o) => o.value)].filter((id, i, all) => id && all.indexOf(id) === i);
      if (!group.length && !guest.value.trim()) return flash(t('needName'), true);
      if (guest.value.trim() && ask.check(students, [guest.value.trim()])) return;
      if (await recheck()) return flash(t('hallBlocked'), true);
      const id = await get<string>(db!.rpc('trainer_add_lesson', {
        l: { held_on: date.value, start_time: time.value, minutes: Number(minutes.value), hall: hall.value, note: note.value.trim(), guest_name: guest.value.trim() },
        student_ids: group,
      }));
      flash(t('saved'));
      readDraft = undefined; // saved: the next form starts empty
      goTo(date.value, `l:${id}`);
    });
  };

  const recent = lessons.filter((l) => (CHARGED as readonly string[]).includes(l.status)).reverse().slice(0, 30);
  const earnings = h('section', { className: 'card' },
    h('h2', { textContent: t('myEarnings') }),
    h('p', { className: 'quote' }, `${t('earned')}: `, ltr(money(summary.earned)), ` · ${t('received')}: `, ltr(money(summary.paid)), ` · ${t('toReceive')}: `, ltr(money(summary.owed))),
    recent.length > 0 && h('div', { className: 'scroll' }, h('table', {}, h('tbody', {}, ...recent.map((l) => h('tr', {},
      h('td', {}, when(l)), h('td', {}, l.students ?? ''), h('td', {}, t(l.status as Key)), h('td', {}, ltr(money(l.trainer_pay)))
    )))))
  );

  // Sign out at the bottom too, where it is easy to find on a phone (the top bar's button is small).
  const out = h('div', {}, h('button', { type: 'button', className: 'danger', textContent: t('signOut'), onclick: () => db?.auth.signOut() }));
  return h('div', { className: 'stack' }, dueCard, quick, weekCard, form, earnings, out);
}

async function render() {
  signOutBtn.hidden = !signedIn;
  signOutBtn.textContent = t('signOut');
  document.getElementById('toSchedule')!.textContent = t('toSchedule');
  document.getElementById('langs')!.replaceChildren(
    ...LANGS.map((l) => h('button', { type: 'button', textContent: l.toUpperCase(), ariaPressed: String(l === getLang()), onclick: () => { setLang(l); render(); } }))
  );
  if (!db) return view.replaceChildren(card('notConnected'));
  if (recovering) return view.replaceChildren(newPasswordView(() => { recovering = false; render(); }));
  if (!signedIn) return view.replaceChildren(signInView());
  try {
    view.replaceChildren(await home());
    addTableTools(view);
  } catch (e) {
    view.replaceChildren(h('p', { className: 'card msg bad', textContent: e instanceof Error ? e.message : String(e) }));
  }
}

nav.refresh = async () => {
  const y = scrollY;
  await render();
  scrollTo(0, y);
};

setLang(getLang());
signOutBtn.onclick = () => db?.auth.signOut();
if (db) {
  db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovering = true;
    // Supabase repeats SIGNED_IN whenever the tab regains focus; only a change of person redraws.
    const who = session?.user.id ?? null;
    if (who === signedIn && event !== 'PASSWORD_RECOVERY') return;
    signedIn = who;
    readDraft = undefined; // another person's half-typed lesson goes
    setTimeout(render); // outside the callback: Supabase holds a lock while it runs
  });
} else render();
