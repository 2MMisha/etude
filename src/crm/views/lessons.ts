// The Trainers tab: what each trainer has earned by confirmed lessons and group
// classes, what was given to them, and what is still to give; with the list of
// payouts. Each payout covers a period: its lessons and classes, how many, how
// long, and (opened) the full list with links to the Schedule.
import { getLang, t, LOCALE, type Key } from '../i18n';
import { db, h, get, ok, nav, sureButton, flash, money, ltr, today, nameIn, addTableTools, type Row } from '../ui';
import { say } from './services';

const dateText = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const short = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { day: 'numeric', month: 'numeric', year: '2-digit', timeZone: 'UTC' });
const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const hm = (mins: number) => `${Math.floor(mins / 60)}${say(' ч', ' ש׳', ' h')}${mins % 60 ? ` ${mins % 60}${say(' мин', ' דק׳', ' min')}` : ''}`;
const CHARGED = ['done', 'no_show', 'late_cancel'];
const PAY_FROM = '2026-11-01'; // trainer pay is counted from here (class_earnings)

export async function trainersView() {
  const [trainers, balances, payouts, lessons, earned, classes] = await Promise.all([
    get<Row[]>(db!.from('trainers').select('id, full_name, archived').order('full_name')),
    get<Row[]>(db!.from('trainer_balances').select('*')),
    get<Row[]>(db!.from('trainer_payouts').select('*, trainers(full_name)').order('paid_on', { ascending: false }).order('created_at', { ascending: false }).limit(100)),
    get<Row[]>(db!.from('lessons').select('id, trainer_id, held_on, start_time, minutes, status, guest_name, hall, lesson_students(students(full_name, full_name_en))').in('status', CHARGED).gte('held_on', PAY_FROM)),
    get<Row[]>(db!.from('lesson_earnings').select('lesson_id, earned').in('status', CHARGED).gte('held_on', PAY_FROM)),
    get<Row[]>(db!.rpc('class_earnings')),
  ]);

  /** A trainer's lessons and group classes between two dates, oldest first. */
  const workOf = (tid: string, d1: string, d2: string) => [
    ...lessons.filter((l) => l.trainer_id === tid && l.held_on >= d1 && l.held_on <= d2).map((l) => ({
      date: l.held_on, time: String(l.start_time ?? '').slice(0, 5), minutes: l.minutes, kind: 'lesson',
      who: [...l.lesson_students.map((x: Row) => nameIn(x.students)), l.guest_name].filter(Boolean).join(' + '),
      status: l.status as string, pay: Number(earned.find((e) => e.lesson_id === l.id)?.earned ?? 0), link: `#/lessons/${l.held_on}/l:${l.id}`,
    })),
    ...classes.filter((c) => c.trainer_id === tid && c.held_on >= d1 && c.held_on <= d2).map((c) => ({
      date: c.held_on, time: String(c.start_time).slice(0, 5), minutes: c.minutes, kind: 'class', who: c.group_name as string,
      status: '', pay: Number(c.pay), link: `#/lessons/${c.held_on}/g:${c.slot_id}:${c.held_on}`,
    })),
  ].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  type Work = ReturnType<typeof workOf>[number];
  const summary = (w: Work[]) => {
    const n = w.filter((x) => x.kind === 'lesson').length, g = w.length - n;
    return `${n} ${say('индив.', 'פרטיים', 'private')} · ${g} ${say('групп.', 'קבוצתיים', 'group')} · ${hm(w.reduce((s, x) => s + x.minutes, 0))}`;
  };

  // The next payout starts the day after the trainer's last one ended.
  const lastTo = (tid: string) => payouts.filter((p) => p.trainer_id === tid && p.period_to).map((p) => p.period_to as string).sort().pop();

  const row = (x: Row) => {
    const b = balances.find((y) => y.trainer_id === x.id) ?? { earned: 0, paid: 0, owed: 0 };
    const amount = h('input', { type: 'number', step: 'any', className: 'num', value: Number(b.owed) > 0 ? Number(b.owed) : '', ariaLabel: t('amount') });
    const last = lastTo(x.id);
    const from = h('input', { type: 'date', value: last ? addDays(last, 1) : PAY_FROM, ariaLabel: say('С', 'מ-', 'From') });
    const to = h('input', { type: 'date', value: today(), ariaLabel: say('По', 'עד', 'To') });
    const covers = h('small', { className: 'muted' });
    const show = () => { covers.textContent = from.value && to.value ? summary(workOf(x.id, from.value, to.value)) : ''; };
    from.onchange = to.onchange = show;
    show();
    const note = h('input', { type: 'text', placeholder: t('comment') });
    return h('tr', { className: x.archived ? 'off' : '' },
      h('td', {}, x.full_name),
      h('td', {}, ltr(money(b.earned))),
      h('td', {}, ltr(money(b.paid))),
      h('td', { className: Number(b.owed) > 0 ? 'owes' : '' }, ltr(money(b.owed))),
      h('td', { className: 'actions' }, h('div', { className: 'stack' },
        h('div', { className: 'row' }, amount, from, '–', to),
        h('div', { className: 'row' }, note, h('button', { type: 'button', textContent: t('recordPayout'), onclick: async () => {
          if (!(Number(amount.value) > 0)) return flash(t('needAmount'), true);
          if (!from.value || !to.value || from.value > to.value) return flash(say('Проверьте период: «с» не позже «по».', 'יש לבדוק את התקופה: "מ-" לא אחרי "עד".', 'Check the period: "from" not after "to".'), true);
          if (await ok(db!.from('trainer_payouts').insert({ trainer_id: x.id, amount: Number(amount.value), comment: note.value.trim(), period_from: from.value, period_to: to.value }))) nav.refresh();
        } })),
        covers))
    );
  };

  /** One payout: its period and what it covers; "Open" shows every lesson and class, each linked to its place on the Schedule. */
  const payoutRows = (p: Row) => {
    const work = p.period_from ? workOf(p.trainer_id, p.period_from, p.period_to) : [];
    const list = h('tr', { hidden: true }, h('td', { colSpan: 7 }, work.length
      ? h('div', { className: 'scroll' }, h('table', {},
          h('thead', {}, h('tr', {}, ...[t('date'), say('Что', 'מה', 'What'), say('С кем', 'עם מי', 'With whom'), t('minutes'), say('Статус', 'סטטוס', 'Status'), t('earned')].map((c) => h('th', {}, c)))),
          h('tbody', {}, ...work.map((w) => h('tr', {},
            h('td', {}, h('a', { href: w.link }, ltr(`${dateText(w.date)} ${w.time}`))),
            h('td', {}, w.kind === 'lesson' ? t('privateLesson') : say('Группа', 'קבוצה', 'Group class')),
            h('td', {}, w.who),
            h('td', {}, String(w.minutes)),
            h('td', {}, w.status ? t(w.status as Key) : '✓'),
            h('td', {}, ltr(money(w.pay)))))),
          h('tfoot', {}, h('tr', {}, h('th', { colSpan: 3 }, `${t('total')}: ${summary(work)}`), h('th', {}, String(work.reduce((s, w) => s + w.minutes, 0))), h('th'), h('th', {}, ltr(money(work.reduce((s, w) => s + w.pay, 0))))))))
      : h('p', { className: 'muted', textContent: t('emptyList') })));
    const openBtn = h('button', { type: 'button', className: 'link', textContent: say('Открыть', 'לפתוח', 'Open'), onclick: () => {
      list.hidden = !list.hidden;
      openBtn.textContent = list.hidden ? say('Открыть', 'לפתוח', 'Open') : say('Скрыть', 'להסתיר', 'Hide');
      if (!list.hidden) addTableTools(list);
    } });
    return [h('tr', {},
      h('td', {}, ltr(dateText(p.paid_on))),
      h('td', {}, p.trainers.full_name),
      h('td', {}, ltr(money(p.amount))),
      h('td', {}, p.period_from ? ltr(`${short(p.period_from)} – ${short(p.period_to)}`) : '—'),
      h('td', {}, p.period_from ? summary(work) : ''),
      h('td', { className: 'muted' }, p.comment),
      h('td', { className: 'actions' }, h('div', { className: 'row' }, p.period_from && openBtn,
        sureButton('×', async () => { if (await ok(db!.from('trainer_payouts').delete().eq('id', p.id))) nav.refresh(); }, { title: t('del'), ariaLabel: t('del') })))
    ), list];
  };

  return h('div', { className: 'stack' },
    h('section', { className: 'card' },
      h('h1', { textContent: t('trainersTab') }),
      h('div', { className: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, ...[t('trainer'), t('earned'), t('given'), t('toGive'), ''].map((x) => h('th', {}, x)))),
        h('tbody', {}, ...trainers.map(row), !trainers.length && h('tr', {}, h('td', { colSpan: 5, className: 'muted', textContent: t('emptyList') })))
      ))
    ),
    h('section', { className: 'card' },
      h('h2', { textContent: t('payouts') }),
      payouts.length
        ? h('div', { className: 'scroll' }, h('table', {},
            h('thead', {}, h('tr', {}, ...[t('date'), t('trainer'), t('amount'), say('Период', 'תקופה', 'Period'), say('За что', 'על מה', 'Covers'), t('comment'), ''].map((x) => h('th', {}, x)))),
            h('tbody', {}, ...payouts.flatMap(payoutRows))))
        : h('p', { className: 'muted', textContent: t('noPayouts') })
    )
  );
}
