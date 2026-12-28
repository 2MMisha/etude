// The check-in page of one event (a master class or a party), for staff at the door, mostly on a phone:
// who signed up, who has arrived, who has paid, a search over everything we know about a person,
// payment taken on the spot, and a form for someone who just walks in. Route: #/event/<event id>.
import { getLang, t } from '../i18n';
import { alike } from '../../lib/nameMatch';
import { entryListButtons } from '../entryList';
import { db, field, flash, get, h, keep, ltr, money, nameIn, ok, select, telLink, today, type Row, once } from '../ui';

const METHODS = ['cash', 'bit', 'transfer', 'cheque'] as const;
const LOCALE = { he: 'he-IL', ru: 'ru-RU', en: 'en-GB' } as const;
const seatsOf = (e: Row) => Number(e.seats ?? 1) || 1;
const fieldLabel = (f: Row) => f.label?.[getLang()] || f.label?.he || f.label?.ru || f.label?.en || '';
const eventTitle = (e: Row) => e.titles?.[getLang()] || e.title || e.titles?.he || '';
const hhmm = (s: string) => String(s ?? '').slice(0, 5);
const plus = (s: string, mins: number) => {
  const m = (Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) + Number(mins)) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** Lower case, no accents: so "José" is found by "jose" and "DANA" by "dana". */
const plain = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const digits = (s: unknown) => String(s ?? '').replace(/\D/g, '');

interface Owing { total: number; paid: number; owed: number; chargeId?: string }

export async function checkinView(id?: string) {
  if (!db || !id) return h('p', { className: 'card msg bad', textContent: t('ciNoEvent') });
  const eid = id;

  // ── Data ──
  let event: Row = {};
  let entries: Row[] = [];
  const owing = new Map<string, Owing>();
  async function load() {
    const [events, rows] = await Promise.all([
      get<Row[]>(db!.from('events').select('*').eq('id', eid)),
      get<Row[]>(db!.from('entries').select('*, students(full_name, full_name_en, phone, id_number, client_id, clients(full_name, full_name_en, phone, email))').eq('event_id', eid).order('created_at')),
    ]);
    const ev = events.find((x) => x.id === eid);
    if (!ev) throw new Error(t('ciNoEvent'));
    event = ev;
    entries = rows.filter((x) => x.event_id === eid);
    const ids = entries.map((x) => x.id as string);
    const [pays, charges] = ids.length
      ? await Promise.all([
        get<Row[]>(db!.from('payments').select('amount, entry_id').eq('voided', false).in('entry_id', ids)),
        get<Row[]>(db!.from('charges').select('id, entry_id, amount').in('entry_id', ids)),
      ])
      : [[], []];
    const balances = charges.length ? await get<Row[]>(db!.from('charge_balances').select('charge_id, paid, owed').in('charge_id', charges.map((c) => c.id))) : [];
    owing.clear();
    for (const e of entries) {
      const total = Number(e.amount) || 0;
      if (e.waiting) { owing.set(e.id, { total, paid: 0, owed: 0 }); continue; }
      if (e.student_id || e.students) {
        const c = charges.find((x) => x.entry_id === e.id);
        const b = c && balances.find((x) => x.charge_id === c.id);
        owing.set(e.id, { total, paid: b ? Number(b.paid) : 0, owed: b ? Math.max(Number(b.owed), 0) : 0, chargeId: c?.id });
      } else {
        const paid = pays.filter((p) => p.entry_id === e.id).reduce((s, p) => s + Number(p.amount), 0);
        owing.set(e.id, { total, paid, owed: Math.max(total - paid, 0) });
      }
    }
  }
  await load();
  /** Owed now: a master class is charged only to those who came (charges made before that rule still count). */
  const due = (e: Row) => { const m = owing.get(e.id); return m && (e.came || m.chargeId) ? m.owed : 0; };
  const early = () => event.held_on > today(); // arrivals are marked from the day itself

  // ── Search: name, phone, email, ID and every answer of the sign-up form ──
  const answers = (e: Row) => Object.values(e.details ?? {}).map((v) => (Array.isArray(v) ? v.join(' ') : String(v ?? '')));
  const hayOf = (e: Row) => {
    const s = e.students, c = s?.clients;
    return [e.guest_name, s?.full_name, s?.full_name_en, s?.phone, s?.id_number, c?.full_name, c?.full_name_en, c?.phone, c?.email, e.phone, e.email, ...answers(e)].filter(Boolean).join(' | ');
  };
  const matches = (e: Row, q: string) => {
    if (!q.trim()) return true;
    const text = hayOf(e), hay = plain(text), dig = digits(text);
    return q.trim().split(/\s+/).every((tok) => hay.includes(plain(tok)) || (digits(tok).length >= 3 && dig.includes(digits(tok))))
      || alike(q, [e.guest_name, e.students?.full_name, e.students?.full_name_en, e.students?.clients?.full_name, e.students?.clients?.full_name_en]);
  };

  // ── Screen ──
  const search = keep('checkin.q', h('input', { type: 'search', className: 'ci-search', placeholder: t('ciSearch'), ariaLabel: t('ciSearch'), autocomplete: 'off', enterKeyHint: 'search' }));
  const chipVal = keep('checkin.chip', h('input', { type: 'hidden' }));
  const CHIPS: [string, string][] = [['all', t('ciAll')], ['not', t('ciNotArrived')], ['came', t('ciArrived')], ['owe', t('ciOwe')], ['wait', t('evWaitingList')]];
  const chipBox = h('div', { className: 'ci-chips' });
  const totals = h('div', { className: 'ci-totals' });
  const listBox = h('div', { className: 'ci-list' });
  const doorBox = h('div', {});
  let paying: { id: string; method: string; amount: string } | null = null;

  /** What they filled in on the sign-up page, as "title: answer". */
  const fields = (e: Row) => {
    const defs: Row[] = event.signup_fields ?? [];
    return Object.entries(e.details ?? {}).filter(([k, v]) => !k.startsWith('name_') && k !== 'phone' && String(v ?? '') !== '').map(([k, v]) => {
      const f = defs.find((x) => x.key === k);
      const val = Array.isArray(v) ? v.join(', ') : f?.type === 'yesno' ? t(v === 'yes' ? 'yes' : 'no') : String(v);
      return `${f ? fieldLabel(f) : k}: ${val}`;
    });
  };

  function drawTotals() {
    const live = entries.filter((e) => !e.waiting);
    const sum = (f: (e: Row) => number) => live.reduce((s, e) => s + f(e), 0);
    const m = (e: Row) => owing.get(e.id) ?? { total: 0, paid: 0, owed: 0 };
    const cell = (label: string, value: string, bad = false) => h('div', { className: `ci-total${bad ? ' bad' : ''}` }, h('b', {}, ltr(value)), h('span', { textContent: label }));
    totals.replaceChildren(
      cell(t('ciSignedUp'), String(sum(seatsOf))),
      cell(t('ciArrived'), String(sum((e) => (e.came ? seatsOf(e) : 0)))),
      cell(t('ciExpected'), money(sum((e) => m(e).total))),
      cell(t('paid'), money(sum((e) => m(e).paid))),
      cell(t('ciStillOwed'), money(sum(due)), sum(due) > 0),
    );
  }

  // One guest more or less: the database moves the places, the amount and the charge together.
  async function step(e: Row, by: 1 | -1) {
    if (!(await ok(db!.rpc('entry_step_guests', { eid: e.id, step: by })))) return;
    await load();
    paint();
  }

  async function toggle(e: Row) {
    const was = !!e.came;
    e.came = !was; // shown at once; put back, with the reason on screen, if the database refuses
    paint();
    if (!(await ok(db!.from('entries').update({ came: e.came }).eq('id', e.id)))) {
      e.came = was;
      return paint();
    }
    if (e.student_id) { await load(); paint(); } // the mark made or removed the charge
  }

  function payForm(e: Row, m: Owing, what: string) {
    const p = paying!;
    const method = select(METHODS.map((x): [string, string] => [x, t(x)]), p.method, (v) => (p.method = v));
    const amount = h('input', { type: 'number', step: 'any', min: 0, max: m.owed, className: 'num', value: p.amount, ariaLabel: t('amount'), inputMode: 'decimal', oninput: () => (p.amount = amount.value) });
    const save = h('button', { type: 'button', className: 'primary', textContent: t('recordPayment'), onclick: async () => {
      const sum = Number(amount.value);
      if (!(sum > 0)) return flash(t('needAmount'), true);
      if (sum > m.owed + 0.001) return flash(t('tooManyLines'), true);
      save.disabled = true;
      try {
        if (e.students && m.chargeId) {
          await get(db!.rpc('record_payment', { p: { client_id: e.students.client_id, paid_on: today(), method: method.value, amount: sum }, lines: [{ charge_id: m.chargeId, amount: sum }] }));
        } else {
          await get(db!.rpc('record_payment', { p: { payer_name: e.guest_name, what, amount: sum, method: method.value, entry_id: e.id }, lines: [] }));
        }
        flash(t('ciPayDone'));
        paying = null;
        await load();
        paint();
      } catch { /* get() already put the reason on screen */ }
      save.disabled = false;
    } });
    return h('div', { className: 'ci-pay' },
      h('div', { className: 'ci-pay-row' }, field(t('method'), method), field(t('amount'), amount)),
      h('div', { className: 'ci-pay-row' }, save, h('button', { type: 'button', textContent: t('ciCancel'), onclick: () => { paying = null; paint(); } })));
  }

  function card(e: Row) {
    const m = owing.get(e.id) ?? { total: 0, paid: 0, owed: 0 };
    const s = e.students;
    const name = s ? nameIn(s) : e.guest_name;
    const phone = e.phone || s?.phone || s?.clients?.phone || '';
    const seats = seatsOf(e);
    const what = `${eventTitle(event)}, ${new Date(`${event.held_on}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { timeZone: 'UTC', day: 'numeric', month: 'numeric' })}`;
    const answersText = fields(e);
    // A guest partner is paid for by whoever signed up (their entry carries the amount).
    const signer = e.partner_of && !s && Number(e.amount) === 0 ? entries.find((x) => x.id === e.partner_of) : null;
    const payer = signer ? (signer.students ? nameIn(signer.students) : signer.guest_name) : '';
    const state = payer ? t('paidBy').replace('{name}', payer)
      : e.waiting || (m.total === 0 && m.paid === 0) ? ''
      : s && !m.chargeId ? t('chargedOnCame')
      : m.owed > 0 && !due(e) ? t('ciWillPay').replace('{x}', money(m.owed))
      : m.owed > 0 ? (s ? t('ciFamilyOwes') : t('ciOwes')).replace('{x}', money(m.owed)) : s ? t('ciFamilyPaid') : t('ciPaidOk');
    return h('article', { className: `ci-card${e.came ? ' came' : ''}` },
      h('div', { className: 'ci-top' },
        h('div', { className: 'ci-who' },
          h('strong', { className: 'ci-name' }, name || '—'),
          s?.clients && nameIn(s.clients) !== nameIn(s) && h('small', {}, nameIn(s.clients)),
          phone && h('div', {}, telLink(phone)),
          h('div', { className: 'ci-people' }, seats > 1 ? t('ciGuests').replace('{g}', String(seats - 1)).replace('{n}', String(seats)) : t('ciPerson'),
            e.partner_of && ` · ${t('partnerOf')}`)),
        !e.waiting && h('button', { type: 'button', className: `ci-came${e.came ? ' on' : ''}`, ariaPressed: String(!!e.came), textContent: e.came ? `✓ ${t('ciArrived')}` : t('ciNotArrived'), disabled: early(), title: early() ? t('cameFromDay') : '', onclick: () => toggle(e) })),
      answersText.length > 0 && h('small', { className: 'ci-answers' }, answersText.join(' · ')),
      state && h('div', { className: `ci-money${due(e) > 0 ? ' owes' : ''}` }, state),
      !e.partner_of && h('div', { className: 'ci-actions' },
        h('button', { type: 'button', textContent: t('guestAdd'), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, () => step(e, 1)) }),
        seats > 1 && h('button', { type: 'button', textContent: t('guestRemove'), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, () => step(e, -1)) })),
      !e.waiting && m.owed > 0 && (paying?.id === e.id ? payForm(e, m, what)
        : h('div', { className: 'ci-actions' }, h('button', { type: 'button', className: 'primary', textContent: t('ciTakePay'), onclick: () => { paying = { id: e.id, method: 'cash', amount: String(m.owed) }; paint(); } }))),
      s?.client_id && h('a', { className: 'ci-family', href: `#/client/${s.client_id}/pay`, textContent: t('ciOpenFamily') }));
  }

  const exportBox = h('div', {});
  function paint() {
    exportBox.replaceChildren(entryListButtons(eventTitle(event), entries, event.signup_fields ?? [], (e) => String(owing.get(e.id)?.paid ?? 0)));
    const q = search.value, chip = chipVal.value || 'all';
    chipBox.replaceChildren(...CHIPS.map(([k, label]) => h('button', { type: 'button', className: 'ci-chip', ariaPressed: String(chip === k), textContent: label, onclick: () => { chipVal.value = k; chipVal.dispatchEvent(new Event('change')); paint(); } })));
    drawTotals();
    const found = entries.filter((e) => matches(e, q));
    const owes = (e: Row) => due(e) > 0;
    const main = chip === 'wait' ? [] : found.filter((e) => !e.waiting && (chip === 'all' || (chip === 'not' && !e.came) || (chip === 'came' && e.came) || (chip === 'owe' && owes(e))));
    const waiting = found.filter((e) => e.waiting && (chip === 'all' || chip === 'wait'));
    listBox.replaceChildren(
      ...main.map(card),
      ...(waiting.length > 0 ? [h('h2', { className: 'ci-sub', textContent: `${t('evWaitingList')} (${waiting.length})` })] : []),
      ...waiting.map(card),
      ...(main.length + waiting.length === 0 ? [h('p', { className: 'muted ci-none', textContent: t('ciNobody') })] : []));
  }

  // ── Someone at the door ──
  function door() {
    const name = h('input', { type: 'text', ariaLabel: t('name'), autocomplete: 'off' });
    const phone = h('input', { type: 'tel', ariaLabel: t('phone'), inputMode: 'tel', autocomplete: 'off' });
    const guests = h('input', { type: 'number', min: 0, max: 98, step: 1, value: 0, className: 'num', inputMode: 'numeric' });
    const price = Number(event.price) || 0;
    let typed = false;
    const amount = h('input', { type: 'number', min: 0, step: 'any', className: 'num', value: price, ariaLabel: t('amount'), inputMode: 'decimal', oninput: () => (typed = true) });
    guests.oninput = () => { if (!typed) amount.value = String(price * (1 + Math.max(0, Math.floor(Number(guests.value) || 0)))); };
    const add = h('button', { type: 'submit', className: 'primary', textContent: t('ciDoorAdd') });
    const form = h('form', { className: 'ci-door-form' },
      field(t('name'), name), field(t('phone'), phone), h('div', { className: 'ci-pay-row' }, field(t('ciDoorGuests'), guests), field(t('amount'), amount)), add);
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!name.value.trim()) return flash(t('needName'), true);
      const g = Math.min(98, Math.max(0, Math.floor(Number(guests.value) || 0)));
      add.disabled = true;
      try {
        const newId = await get<string>(db!.rpc('add_entry', { e: { event_id: eid, guest_name: name.value.trim(), amount: Number(amount.value) || 0, guests: g } }));
        // add_entry takes no phone; it goes in with the arrival mark.
        const patch: Row = { came: !early() };
        if (phone.value.trim()) patch.phone = phone.value.trim();
        await ok(db!.from('entries').update(patch).eq('id', newId));
        flash(t('saved'));
        await load();
        paint();
        door();
      } catch { /* shown by get() */ }
      add.disabled = false;
    };
    doorBox.replaceChildren(h('details', { className: 'card ci-door' }, h('summary', { textContent: t('ciDoor') }), form));
  }

  // ── The page ──
  const day = new Date(`${event.held_on}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' });
  const where = [event.hall, event.place].filter(Boolean).join(' · ');
  const root = h('div', { className: 'checkin' },
    h('a', { className: 'ci-back', href: `#/lessons/${event.held_on}`, textContent: t('ciBack') }),
    h('header', { className: 'card ci-head' },
      h('h1', { textContent: eventTitle(event) }),
      h('p', { className: 'ci-when' }, day, ' ', ltr(`${hhmm(event.start_time)}–${plus(event.start_time, event.minutes)}`)),
      where && h('p', { className: 'muted', textContent: where }),
      h('div', { className: 'ci-tools' },
        h('button', { type: 'button', className: 'ci-copy', textContent: t('copyLink'), onclick: () => navigator.clipboard.writeText(`${location.origin}/crm/#/event/${event.id}`).then(() => flash(t('copied'))) }),
        h('button', { type: 'button', textContent: `↻ ${t('reloadPage')}`, onclick: async () => { try { await load(); paint(); flash(t('saved')); } catch { location.reload(); } } }),
        h('button', { type: 'button', textContent: t('signOut'), onclick: () => db?.auth.signOut() }))),
    totals, exportBox, search, chipBox, listBox, doorBox);
  search.addEventListener('input', paint);
  paint();
  door();
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => search.focus());

  // Another person may be checking people in on another phone: look again every 30 seconds while this page is open.
  let seen = false;
  const timer = window.setInterval(async () => {
    if (root.isConnected) seen = true;
    else if (seen) return clearInterval(timer);
    if (document.hidden || paying || !root.isConnected) return;
    try { await load(); paint(); } catch { /* try again next time */ }
  }, 30000);
  return root;
}
