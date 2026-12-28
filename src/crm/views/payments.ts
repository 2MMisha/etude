// Money in: the payments card on a client's page (balance, record a payment,
// void, refund), the printable confirmation, the Debts list and the monthly
// report with its Excel export.
import { alike } from '../../lib/nameMatch';
import { getLang, t, tIn, LOCALE, type Key, type Lang } from '../i18n';
import { tillCanvas, escposFromCanvas, sendToTill } from '../escpos';
import { serviceList, clientServiceBox } from './services';
import { db, h, get, ok, nav, input, select, field, sureButton, flash, money, ltr, telLink, today, type Row, nameIn, keep, addTableTools, discountText, ico, once } from '../ui';

const METHODS = ['cash', 'transfer', 'bit', 'cheque', 'standing_order'] as const;
const monthName = (lang: Lang, iso: string) =>
  new Date(`${iso.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const dateText = (lang: Lang, iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { timeZone: 'UTC' });
const sum = (rows: Row[], key = 'amount') => rows.reduce((s, r) => s + Number(r[key]), 0);
/** What a charge is for, in a given language: "Kids 2×45, November 2026". */
export const chargeLabel = (lang: Lang, c: Row) =>
  [c.kind === 'private' ? `${tIn(lang, 'privateLesson')}: ${c.description}` : c.kind === 'entry' ? `${tIn(lang, 'oneTimeEntry')}: ${c.description}` : c.kind === 'rental' ? `${tIn(lang, 'rentals')}: ${c.description}` : c.description, c.month ? monthName(lang, c.month) : c.day && dateText(lang, c.day)].filter(Boolean).join(', ') || c.comment || '';
/** A WhatsApp chat with the text ready. Israeli numbers are typed 05x…, WhatsApp wants 9725x…. */
const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '972')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const methodText = (lang: Lang, p: Row) =>
  tIn(lang, p.method as Key) + (p.method === 'cheque' ? [` ${p.cheque_number}`, p.cheque_bank, p.cheque_date && dateText(lang, p.cheque_date)].filter(Boolean).join(', ') : '');

// ── The payments card on a client's page ─────────────────────────────────────
export async function paymentsCard(client: Row, students: Row[], charges: Row[]) {
  const [balances, payments, perCharge, bizRow, serviceItems] = await Promise.all([
    get<Row[]>(db!.from('client_balances').select('*').eq('client_id', client.id)),
    get<Row[]>(db!.from('payments').select('*, payment_lines(charge_id, amount)').eq('client_id', client.id).order('number', { ascending: false })),
    get<Row[]>(db!.from('charge_balances').select('charge_id, owed').in('student_id', students.map((s) => s.id))),
    get<Row[]>(db!.from('settings').select('value').eq('id', 'business')),
    serviceList(),
  ]);
  const bal = balances[0] ?? { balance: 0, credit: 0 };
  const chargeText = (id: string) => {
    const c = charges.find((x) => x.id === id);
    return c ? `${nameIn(students.find((s) => s.id === c.student_id))}: ${chargeLabel(getLang(), c)}` : '?';
  };
  const when = (id: string) => { const c = charges.find((x) => x.id === id)!; return c.month ?? c.day ?? ''; };
  const open = perCharge
    .filter((b) => Number(b.owed) > 0 && charges.some((c) => c.id === b.charge_id))
    .sort((a, b) => when(a.charge_id).localeCompare(when(b.charge_id)));

  const balance = Number(bal.balance);
  const headline = h('p', { className: `quote${balance > 0 ? ' owes' : ''}` },
    balance > 0 ? `${t('owes')}: ` : balance < 0 ? `${t('paidAhead')}: ` : t('settled'),
    balance !== 0 && ltr(money(Math.abs(balance))),
    Number(bal.credit) > 0 && open.length > 0 && h('button', { type: 'button', textContent: `${t('useCredit')} (${money(bal.credit)})`, onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, async () => {
      await get(db!.rpc('use_credit', { client: client.id }));
      flash(t('saved'));
      await nav.refresh();
    }) })
  );

  // Record a payment: tick what it covers; the amount follows the ticks until it is typed by hand.
  const date = h('input', { type: 'date', value: today(), required: true });
  const amount = h('input', { type: 'number', inputMode: 'decimal', step: 'any', min: 0, className: 'num', required: true });
  const chequeNumber = h('input', { type: 'text', inputMode: 'numeric', placeholder: t('chequeNumber') });
  const chequeBank = h('input', { type: 'text', placeholder: t('chequeBank') });
  const chequeDate = h('input', { type: 'date', title: t('chequeDate'), ariaLabel: t('chequeDate') });
  const cheque = h('div', { className: 'row', hidden: true }, chequeNumber, chequeBank, chequeDate);
  const method = select(METHODS.map((m): [string, string] => [m, t(m)]), 'cash', (v) => (cheque.hidden = v !== 'cheque'));
  const paperDoc = h('input', { type: 'text' });
  const comment = h('input', { type: 'text' });
  let typed = false;
  amount.oninput = () => (typed = true);
  const picks = open.map((b) => {
    const box = h('input', { type: 'checkbox' });
    const part = h('input', { type: 'number', inputMode: 'decimal', step: 'any', min: 0, max: Number(b.owed), value: Number(b.owed), className: 'num', ariaLabel: t('amount') });
    const follow = () => {
      if (!typed) amount.value = String(picks.filter((p) => p.box.checked).reduce((s, p) => s + Number(p.part.value), 0) || '');
    };
    box.onchange = part.oninput = follow;
    return { id: b.charge_id as string, box, part, row: h('label', { className: 'row pick' }, box, h('span', { className: 'grow' }, chargeText(b.charge_id)), part) };
  });
  const form = h('form', { className: 'stack' },
    ...picks.map((p) => p.row),
    h('div', { className: 'grid' }, field(t('date'), date), field(t('method'), method), field(t('amount'), amount), field(t('paperDoc'), paperDoc)),
    cheque,
    field(t('comment'), comment),
    h('div', {}, h('button', { className: 'primary', type: 'submit', textContent: t('recordPayment') }))
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    once(e.submitter as HTMLButtonElement, async () => {
      const total = Number(amount.value);
      if (!(total > 0)) return flash(t('needAmount'), true);
      const lines = picks.filter((p) => p.box.checked && Number(p.part.value) > 0).map((p) => ({ charge_id: p.id, amount: Number(p.part.value) }));
      if (sum(lines) > total + 0.001) return flash(t('tooManyLines'), true);
      const id = await get<string>(db!.rpc('record_payment', {
        p: { client_id: client.id, paid_on: date.value, method: method.value, amount: total, cheque_number: chequeNumber.value.trim(), cheque_bank: chequeBank.value.trim(), cheque_date: chequeDate.value, paper_doc: paperDoc.value.trim(), comment: comment.value.trim() },
        lines,
      }));
      form.inert = true; // recorded: nothing more from this form while the confirmation loads
      location.hash = `#/receipt/${id}`;
    });
  };

  const payRow = (p: Row) => {
    const actions = h('td', { className: 'actions' });
    // The confirmation can be opened again at any time, to print or send it once more.
    actions.append(h('a', { className: 'btn', href: `#/receipt/${p.id}`, textContent: t('confirmation') }));
    /** Swap the buttons for a reason field (and an amount, for a refund) plus a confirm button. */
    const ask = (label: Key, reasonLabel: Key, withAmount: boolean, run: (reason: string, amount: number) => Promise<void>) => {
      const reason = h('input', { type: 'text', placeholder: t(reasonLabel) });
      const part = h('input', { type: 'number', inputMode: 'decimal', step: 'any', min: 0, max: Number(p.amount), value: Number(p.amount), className: 'num', ariaLabel: t('amount') });
      actions.replaceChildren(h('div', { className: 'row' }, withAmount && part, reason, h('button', { type: 'button', className: 'danger', textContent: t(label), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, async () => {
        if (!reason.value.trim()) return flash(t('commentRequired'), true);
        if (withAmount && !(Number(part.value) > 0 && Number(part.value) <= Number(p.amount))) return flash(t('needAmount'), true);
        await run(reason.value.trim(), Number(part.value));
      }) })));
      reason.focus();
    };
    if (!p.voided) {
      if (Number(p.amount) > 0) actions.append(
        h('button', { type: 'button', textContent: t('refund'), onclick: () => ask('refund', 'refundReason', true, async (reason, back) => {
          // Money not yet put against a charge goes back first; then the lines, as negative lines on the same charges.
          let left = back - Math.min(back, Math.max(Number(p.amount) - sum(p.payment_lines), 0));
          const lines: Row[] = [];
          for (const l of p.payment_lines) {
            if (left <= 0) break;
            const take = Math.min(left, Number(l.amount));
            lines.push({ charge_id: l.charge_id, amount: -take });
            left -= take;
          }
          const id = await get<string>(db!.rpc('record_payment', { p: { client_id: client.id, paid_on: today(), method: p.method, amount: -back, comment: reason }, lines }));
          actions.inert = true;
          location.hash = `#/receipt/${id}`;
        }) })
      );
      actions.append(
        h('button', { type: 'button', textContent: t('void'), onclick: () => ask('void', 'voidReason', false, async (reason) => {
          if (await ok(db!.from('payments').update({ voided: true, void_reason: reason }).eq('id', p.id))) await nav.refresh();
        }) })
      );
    }
    return h('tr', { className: p.voided ? 'off' : '' },
      h('td', {}, h('a', { href: `#/receipt/${p.id}`, textContent: `№ ${p.number}` })),
      h('td', {}, ltr(dateText(getLang(), p.paid_on))),
      h('td', {}, methodText(getLang(), p)),
      h('td', {}, ltr(money(p.amount))),
      h('td', {},
        ...p.payment_lines.map((l: Row) => h('div', {}, chargeText(l.charge_id), ' ', ltr(money(l.amount)))),
        p.comment && h('small', {}, p.comment),
        p.voided && h('small', {}, `${t('voided')}: ${p.void_reason}`)
      ),
      h('td', {}, input(p.paper_doc, (v) => ok(db!.from('payments').update({ paper_doc: v }).eq('id', p.id)), { ariaLabel: t('paperDoc'), disabled: p.voided })),
      actions
    );
  };

  // ── A statement for the family: one month, what is still owed, or everything; Excel and Print come with the table ──
  const lang = getLang();
  const monthOf = (c: Row) => String(c.month ?? c.day ?? '').slice(0, 7);
  const owedOf = (id: string) => Number(perCharge.find((b) => b.charge_id === id)?.owed ?? 0);
  const months = [...new Set([...charges.map(monthOf), ...payments.map((p) => String(p.paid_on).slice(0, 7))].filter(Boolean))].sort().reverse();
  const stHead = h('h2');
  const stBody = h('tbody');
  const stTable = h('table', {},
    h('thead', {}, h('tr', {}, ...[t('date'), t('student'), t('whatFor'), t('stCharge'), t('paid'), t('owed')].map((x) => h('th', {}, x)))),
    stBody);
  const stScroll = h('div', { className: 'scroll' }, stTable);
  const stEmpty = h('p', { className: 'muted', textContent: t('emptyList') });
  const stBox = h('section', { className: 'card' });
  const scope = select([['owed', t('stOwed')], ['all', t('stAll')], ...months.map((m): [string, string] => [m, monthName(lang, `${m}-01`)])], 'owed', () => drawStatement(), { ariaLabel: t('statement') });
  let tillLines: [string, string][] = [];
  let tillTotal = 0;
  const drawStatement = () => {
    const v = scope.value;
    const inScope = (ym: string) => v === 'all' || v === ym;
    const rows = charges
      .filter((c) => (v === 'owed' ? owedOf(c.id) > 0 : inScope(monthOf(c))))
      .sort((a, b) => monthOf(a).localeCompare(monthOf(b)) || String(a.day ?? '').localeCompare(String(b.day ?? '')));
    const pays = v === 'owed' ? [] : payments.filter((p) => !p.voided && inScope(String(p.paid_on).slice(0, 7)));
    stHead.textContent = `${t('statement')}: ${nameIn(client)} — ${scope.selectedOptions[0]?.textContent ?? ''}`;
    const cell = (x: unknown) => h('td', {}, x === '' ? '' : ltr(money(x)));
    const totals = rows.reduce((s, c) => [s[0] + Number(c.amount), s[1] + Number(c.amount) - owedOf(c.id), s[2] + owedOf(c.id)], [0, 0, 0]);
    // The same rows for the 58 mm receipt: charges (what is still owed when that is the choice), then payments.
    tillLines = [
      ...rows.map((c): [string, string] => [
        `${c.month ? monthName(lang, c.month) : c.day ? dateText(lang, c.day) : ''} · ${nameIn(students.find((s) => s.id === c.student_id))}: ${chargeLabel(lang, c)}`,
        money(v === 'owed' ? owedOf(c.id) : c.amount)]),
      ...pays.map((p): [string, string] => [`${dateText(lang, p.paid_on)} · ${t('stPayment')} № ${p.number}`, `−${money(p.amount)}`]),
    ];
    tillTotal = totals[2];
    stBody.replaceChildren(
      ...rows.map((c) => h('tr', {},
        h('td', {}, ltr(c.month ? monthName(lang, c.month) : c.day ? dateText(lang, c.day) : '')),
        h('td', {}, nameIn(students.find((s) => s.id === c.student_id))),
        h('td', {}, chargeLabel(lang, c), discountText(c.discounts) && h('small', {}, ltr(discountText(c.discounts)))),
        cell(c.amount), cell(Number(c.amount) - owedOf(c.id)), cell(owedOf(c.id)))),
      ...pays.map((p) => h('tr', {},
        h('td', {}, ltr(dateText(lang, p.paid_on))), h('td', {}, ''),
        h('td', {}, `${t('stPayment')} № ${p.number} · ${methodText(lang, p)}`),
        cell(''), cell(p.amount), cell(''))),
      h('tr', { className: 'total' }, h('th', {}, t('total')), h('th', {}, ''), h('th', {}, ''),
        h('th', {}, ltr(money(totals[0]))), h('th', {}, ltr(money(totals[1]))), h('th', {}, ltr(money(totals[2]))))
    );
    // The table stays the same element, so its Excel / Print buttons always take what is shown now.
    stScroll.hidden = !(rows.length || pays.length);
    stEmpty.hidden = !stScroll.hidden;
    addTableTools(stBox);
  };
  // Each part is its own block with its own title, so it is clear what belongs to what.
  stBox.append(h('div', { className: 'card-head' }, stHead, h('div', { className: 'row' }, scope, tillButton(() => ({
      L: lang, biz: bizRow[0]?.value ?? {}, title: t('statement'), voided: '',
      when: `${dateText(lang, today())} ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).format(new Date())}`,
      facts: [[t('client'), nameIn(client)], [t('statement'), scope.selectedOptions[0]?.textContent ?? '']],
      lines: tillLines, total: [t('owed'), money(tillTotal)],
      words: { businessNo: t('businessNo'), signature: t('rcSignature'), thanks: t('rcThanks') },
    }), `etude-statement-${today()}.bin`))), stScroll, stEmpty);
  drawStatement();

  return h('div', { className: 'stack' },
    h('section', { className: 'card' },
      h('h2', { textContent: t('recordPayment') }),
      headline,
      form),
    h('section', { className: 'card' }, clientServiceBox(client, students, serviceItems)),
    stBox,
    h('section', { className: 'card' },
      h('h2', { textContent: t('payments') }),
      payments.length
        ? h('div', { className: 'scroll' }, h('table', {},
            h('thead', {}, h('tr', {}, ...['№', t('date'), t('method'), t('amount'), t('covers'), t('paperDoc'), ''].map((x) => h('th', {}, x)))),
            h('tbody', {}, ...payments.map(payRow))
          ))
        : h('p', { className: 'muted', textContent: t('noPayments') }))
  );
}

/**
 * A payment confirmation's content and its printed sheet, in language L. Shared by
 * the CRM's confirmation page and the family's account (src/crm/family.ts), so both
 * show the very same confirmation. p has the payment with clients and payment_lines.
 */
export function receiptParts(p: Row, biz: Row, L: Lang) {
  const payer: string = p.clients ? nameIn(p.clients, L) : p.payer_name;
  const refund = Number(p.amount) < 0;
  const lines: Row[] = p.payment_lines.map((l: Row) => ({ who: nameIn(l.charges.students, L), what: chargeLabel(L, l.charges), amount: Math.abs(Number(l.amount)) }));
  const spare = Math.abs(Number(p.amount)) - sum(lines);
  // From someone who is not a client there are no charges behind the payment: the line is what they paid for.
  if (!p.clients && p.what) lines.push({ who: '', what: p.what, amount: Math.abs(Number(p.amount)) });
  else if (spare > 0.001 && !refund) lines.push({ who: '', what: tIn(L, 'onAccount'), amount: spare });
  const title = `${tIn(L, refund ? 'rcRefund' : 'rcTitle')} № ${p.number}`;
  const total = money(Math.abs(Number(p.amount)));

  const facts: [string, string][] = [
    [tIn(L, 'date'), dateText(L, p.paid_on)],
    [tIn(L, refund ? 'rcTo' : 'rcFrom'), payer],
    [tIn(L, 'method'), methodText(L, p)],
    ...(p.paper_doc ? [[tIn(L, 'paperDoc'), p.paper_doc] as [string, string]] : []),
    ...(p.comment ? [[tIn(L, 'comment'), p.comment] as [string, string]] : []),
  ];
  const forWhat = (l: Row) => [l.who, l.what].filter(Boolean).join(': ');

  /** The confirmation itself. Made twice: on paper the A4 sheet carries two identical halves, one to keep and one to give. */
  const sheet = (copy: boolean) =>
    h('article', { className: `card receipt${p.voided ? ' void' : ''}${copy ? ' copy' : ''}`, lang: L, dir: L === 'he' ? 'rtl' : 'ltr' },
      h('header', {},
        h('img', { src: '/images/brand/icon.svg', alt: '' }),
        h('div', {},
          h('strong', {}, biz.name),
          h('div', {}, biz.address),
          biz.phone && h('div', {}, ltr(biz.phone)),
          biz.number && h('div', {}, `${tIn(L, 'businessNo')} `, ltr(biz.number))
        )
      ),
      h('h1', { textContent: title }),
      p.voided && h('p', { className: 'stamp', textContent: tIn(L, 'voided') }),
      h('dl', {}, ...facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, tIn(L, 'rcFor')), h('th', { className: 'sum' }, tIn(L, 'amount')))),
        h('tbody', {}, ...lines.map((l) => h('tr', {}, h('td', {}, forWhat(l)), h('td', { className: 'sum' }, ltr(money(l.amount)))))),
        h('tfoot', {}, h('tr', {}, h('th', {}, tIn(L, 'total')), h('th', { className: 'sum' }, ltr(total))))
      )
    );

  return { title, total, facts, lines, forWhat, sheet };
}

// ── The confirmation: printed (two per A4 sheet), saved as PDF or sent as a picture, in the CRM screen's language ──
export async function receiptView(id?: string) {
  const [p, settings] = await Promise.all([
    get<Row>(db!.from('payments').select('*, clients(id, full_name, full_name_en, phone, lang), payment_lines(amount, charges(kind, description, month, day, comment, students(full_name, full_name_en)))').eq('id', id).single()),
    get<Row[]>(db!.from('settings').select('value').eq('id', 'business')),
  ]);
  const biz: Row = settings[0]?.value ?? {};
  const L = getLang() as Lang; // the whole confirmation (page, PDF, picture, till receipt) is in the CRM screen's language (owner, 2026-11-28)
  const { title, total, facts, lines, forWhat, sheet } = receiptParts(p, biz, L);

  // WhatsApp gets the confirmation as a picture. A web page can't drop a file
  // into a chosen chat by itself: on a phone the share sheet does it; on a
  // computer the picture is saved and the client's chat opens, to attach it.
  const send = async () => {
    const blob = await receiptImage({ L, biz, title, voided: p.voided ? tIn(L, 'voided') : '', facts, lines: lines.map((l) => [forWhat(l), money(l.amount)]), total: [tIn(L, 'total'), total], businessNo: tIn(L, 'businessNo') });
    const file = new File([blob], `etude-${p.number}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file], title }).catch(() => {}); // closing the sheet is not an error
    h('a', { href: URL.createObjectURL(blob), download: file.name }).click();
    flash(t('shareHint'));
    if (p.clients?.phone) open(waLink(p.clients.phone, ''), '_blank', 'noopener');
  };

  return h('div', { className: 'stack sheets' },
    h('div', { className: 'row noprint' },
      p.clients ? h('a', { href: `#/client/${p.clients.id}/pay`, textContent: `← ${nameIn(p.clients)}` }) : h('a', { href: `#/lessons/${p.paid_on}`, textContent: `← ${t('lessons')}` }),
      h('span', { className: 'grow' }),
      // A payment from a non-client has no client page to void it from, so it is voided here.
      !p.clients && !p.voided && h('button', { type: 'button', textContent: t('void'), onclick: (ev: Event) => {
        const reason = h('input', { type: 'text', placeholder: t('voidReason') });
        (ev.target as HTMLElement).replaceWith(reason, h('button', { type: 'button', className: 'danger', textContent: t('void'), onclick: async () => {
          if (!reason.value.trim()) return flash(t('commentRequired'), true);
          if (await ok(db!.from('payments').update({ voided: true, void_reason: reason.value.trim() }).eq('id', p.id))) nav.refresh();
        } }));
        reason.focus();
      } }),
      h('button', { type: 'button', className: 'primary', textContent: t('print'), onclick: () => print() }),
      h('button', { type: 'button', textContent: t('sendWhatsApp'), onclick: send }),
      tillButton(() => ({
        L, biz, title, voided: p.voided ? tIn(L, 'voided') : '', facts: facts.filter(([k]) => k !== tIn(L, 'date')),
        when: `${dateText(L, p.paid_on)}${p.created_at ? ` ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).format(new Date(p.created_at))}` : ''}`,
        lines: lines.map((l) => [forWhat(l), money(l.amount)]), total: [tIn(L, 'total'), total],
        words: { businessNo: tIn(L, 'businessNo'), signature: tIn(L, 'rcSignature'), thanks: tIn(L, 'rcThanks') },
      }), `etude-${p.number}.bin`)
    ),
    sheet(false),
    sheet(true)
  );
}

/** "Receipt 58 mm" and how it goes to the printer (USB, Bluetooth or a .bin file); the choice is kept on this computer. */
export function tillButton(make: () => Parameters<typeof tillCanvas>[0], file: string, label: Key = 'till') {
  let kept = 'usb';
  try { kept = localStorage.getItem('etude-till') ?? 'usb'; } catch { /* nothing kept */ }
  const way = select([['usb', t('tillUsb')], ['serial', t('tillBt')], ['file', t('tillFile')]], kept, () => {});
  way.ariaLabel = t(label);
  const go = h('button', { type: 'button', onclick: async () => {
    go.disabled = true;
    try {
      const done = await sendToTill(escposFromCanvas(await tillCanvas(make())), file, way.value as 'usb' | 'serial' | 'file');
      way.value = done;
      flash(done === 'file' ? t('tillFileHint') : t('tillSent'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
    } finally {
      go.disabled = false;
    }
  } }, ico('receipt'), ` ${t(label)}`);
  return h('span', { className: 'row' }, go, way);
}

interface ReceiptImage { L: Lang; biz: Row; title: string; voided: string; facts: [string, string][]; lines: [string, string][]; total: [string, string]; businessNo: string }

/** The confirmation drawn as a PNG (canvas text handles Hebrew by itself). */
async function receiptImage(d: ReceiptImage): Promise<Blob> {
  const W = 720, P = 40, SCALE = 2, rtl = d.L === 'he';
  const NAVY = '#17224a', INK = '#1b2132', SOFT = '#4a5367', LINE = '#dfe3ec';
  const font = (px: number, weight = 400) => `${weight} ${px}px Montserrat, Heebo, Arial, sans-serif`;
  await document.fonts.ready;
  const logo = new Image();
  logo.src = '/images/brand/icon.svg';
  await logo.decode().catch(() => {});

  // Drawn on a tall canvas first, then cut to the height actually used.
  const tall = Object.assign(document.createElement('canvas'), { width: W * SCALE, height: 3000 * SCALE });
  const g = tall.getContext('2d')!;
  g.scale(SCALE, SCALE);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, 3000);
  g.direction = rtl ? 'rtl' : 'ltr';
  const start = rtl ? W - P : P; // where a line of text begins…
  const end = rtl ? P : W - P; // …and where the amounts line up
  const into = (x: number, by: number) => x + (rtl ? -by : by); // "by" pixels further along the reading direction
  const put = (text: string, x: number, y: number, f: string, color: string, align: CanvasTextAlign = 'start') => {
    g.font = f;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(text, x, y);
  };
  const rule = (y: number) => {
    g.fillStyle = LINE;
    g.fillRect(P, y, W - 2 * P, 1);
  };
  /** Break a text into lines no wider than maxW. */
  const wrap = (text: string, maxW: number, f: string) => {
    g.font = f;
    const out: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      if (line && g.measureText(`${line} ${word}`).width > maxW) {
        out.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    return [...out, line];
  };

  let y = P;
  if (logo.naturalWidth) g.drawImage(logo, rtl ? W - P - 52 : P, y, 52, 52);
  const hx = into(start, 68);
  put(d.biz.name ?? '', hx, y + 20, font(20, 700), NAVY);
  let hy = y + 42;
  for (const text of [d.biz.address, d.biz.phone, d.biz.number && `${d.businessNo} ${d.biz.number}`]) {
    if (!text) continue;
    put(text, hx, hy, font(14), SOFT);
    hy += 20;
  }
  y = Math.max(y + 52, hy - 8) + 44;
  put(d.title, start, y, font(24, 700), NAVY);
  y += 20;
  if (d.voided) {
    put(d.voided.toUpperCase(), start, y + 22, font(20, 700), '#b3261e');
    y += 30;
  }
  y += 20;
  for (const [k, v] of d.facts) {
    put(k, start, y, font(14), SOFT);
    for (const part of wrap(v, W - 2 * P - 170, font(15, 600))) {
      put(part, into(start, 170), y, font(15, 600), INK);
      y += 24;
    }
    y += 4;
  }
  y += 8;
  rule(y);
  y += 26;
  for (const [what, amount] of d.lines) {
    put(amount, end, y, font(15, 600), INK, 'end');
    for (const part of wrap(what, W - 2 * P - 130, font(15))) {
      put(part, start, y, font(15), INK);
      y += 22;
    }
    y += 6;
    rule(y - 12);
    y += 14;
  }
  y += 8;
  put(d.total[0], start, y, font(19, 700), NAVY);
  put(d.total[1], end, y, font(19, 700), NAVY, 'end');
  y += P;

  const out = Object.assign(document.createElement('canvas'), { width: W * SCALE, height: Math.ceil(y) * SCALE });
  out.getContext('2d')!.drawImage(tall, 0, 0);
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error('could not draw the confirmation'))), 'image/png'));
}

/** Money from someone who is not a client: a method, an amount, and straight to the confirmation. */
export const guestPay = (payer: string, what: string, amount: number, ref: Row) => {
  const method = select(METHODS.map((m): [string, string] => [m, t(m)]), 'cash', () => {}, { ariaLabel: t('method') });
  const sum = h('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', className: 'num', value: amount, ariaLabel: t('amount') });
  return h('span', { className: 'row' }, method, sum, h('button', { type: 'button', className: 'primary', textContent: t('recordPayment'), onclick: (ev: Event) => once(ev.currentTarget as HTMLButtonElement, async () => {
    const row = (ev.target as Element).closest('span')!;
    if (!(Number(sum.value) > 0)) return flash(t('needAmount'), true);
    const id = await get<string>(db!.rpc('record_payment', { p: { payer_name: payer, what, amount: Number(sum.value), method: method.value, ...ref }, lines: [] }));
    row.inert = true;
    location.hash = `#/receipt/${id}`;
  }) }));
};

// ── Debts: every family that owes, with a ready WhatsApp reminder ────────────
export async function debtsView() {
  const [balances, clients, students, enrollments, groups] = await Promise.all([
    get<Row[]>(db!.from('client_balances').select('client_id, balance').gt('balance', 0)),
    get<Row[]>(db!.from('clients').select('id, full_name, full_name_en, phone, email, lang')),
    get<Row[]>(db!.from('students').select('id, client_id, full_name, full_name_en, phone, archived')),
    get<Row[]>(db!.from('enrollments').select('student_id, group_id')),
    get<Row[]>(db!.from('groups').select('id, name, includes, archived').order('name')),
  ]);
  const guests = await guestDebts();
  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? '';
  // A student's groups, and the groups a combined group of theirs includes (as on the Clients list).
  const groupsOf = (sid: string) => enrollments.filter((e) => e.student_id === sid).flatMap((e) => [e.group_id, ...(groups.find((g) => g.id === e.group_id)?.includes ?? [])]);
  const families: Row[] = balances
    .map((b): Row => {
      const c = clients.find((x) => x.id === b.client_id);
      const kids = students.filter((x) => x.client_id === b.client_id && !x.archived);
      const gids = [...new Set(kids.flatMap((x) => groupsOf(x.id)))];
      return { ...c, owed: Number(b.balance), kids, gids, kidsText: kids.map((x) => nameIn(x)).join(', '),
        groupsText: [...new Set(kids.flatMap((x) => enrollments.filter((e) => e.student_id === x.id).map((e) => groupName(e.group_id))))].filter(Boolean).join(', ') };
    })
    .filter((r) => r.id);

  // Filters, as on the Clients list, kept while the CRM is open.
  const say = (ru: string, he: string, en: string) => ({ ru, he, en })[getLang()];
  const search = keep('debts.search', h('input', { type: 'search', placeholder: say('Поиск: имя, телефон, ученик, группа, за что', 'חיפוש: שם, טלפון, תלמיד/ה, קבוצה, על מה', 'Search: name, phone, student, group, what for') }));
  const groupSel = keep('debts.group', h('select', { ariaLabel: say('Группа', 'קבוצה', 'Group') }, h('option', { value: '', textContent: say('Все группы', 'כל הקבוצות', 'All groups') }),
    ...groups.filter((g) => !g.archived).map((g) => h('option', { value: g.id, textContent: g.name }))));
  const minSum = keep('debts.min', h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', placeholder: say('от ₪', 'מ-₪', 'from ₪'), ariaLabel: say('Сумма от', 'סכום מ-', 'Amount from') }));
  const whoSel = keep('debts.who', h('select', { ariaLabel: say('Кто', 'מי', 'Who') },
    ...([['', say('Клиенты и не клиенты', 'לקוחות ולא לקוחות', 'Clients and non-clients')], ['clients', say('Только клиенты', 'רק לקוחות', 'Clients only')], ['guests', say('Только не клиенты', 'רק לא לקוחות', 'Non-clients only')]] as [string, string][])
      .map(([v, l]) => h('option', { value: v, textContent: l }))));
  const digits = (x: unknown) => String(x ?? '').replace(/\D/g, '');
  const found = (words: unknown[], names: unknown[]) => {
    const q = search.value.trim().toLowerCase();
    if (!q) return true;
    const text = words.map((w) => String(w ?? '')).join(' ').toLowerCase();
    return text.includes(q) || (digits(q).length >= 3 && words.map(digits).join(' ').includes(digits(q))) || alike(q, names);
  };
  const enough = (n: number) => !(Number(minSum.value) > 0) || n >= Number(minSum.value);

  type Col = { label: string; key: (r: Row) => string | number; cell: (r: Row) => Node | string | false | null | undefined; num?: boolean };
  /** A table whose headings sort it (click again for the other way), with a total line. */
  const sortable = (cols: Col[]) => {
    const head = h('thead'), body = h('tbody'), foot = h('tfoot');
    let by = '', desc = true;
    const draw = (rows: Row[]) => {
      const col = cols.find((c) => c.label === by);
      const list = [...rows].sort((a, b) => {
        if (!col) return b.owed - a.owed;
        const x = col.key(a), y = col.key(b);
        const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), getLang());
        return desc ? -r : r;
      });
      head.replaceChildren(h('tr', {}, ...cols.map((c) => h('th', {}, c.label && h('button', { type: 'button', className: 'link sort', textContent: `${c.label}${by === c.label ? (desc ? ' ▼' : ' ▲') : ''}`,
        onclick: () => { desc = by === c.label ? !desc : !!c.num; by = c.label; draw(rows); } })))));
      body.replaceChildren(...list.map((r) => h('tr', {}, ...cols.map((c) => h('td', c.label ? {} : { className: 'actions' }, c.cell(r) || '')))));
      if (!list.length) body.append(h('tr', {}, h('td', { colSpan: cols.length, className: 'muted', textContent: t('emptyList') })));
      const at = cols.findIndex((c) => c.label === t('owes'));
      foot.replaceChildren(h('tr', {}, h('th', { colSpan: at }, `${t('total')} (${list.length})`), h('th', {}, ltr(money(sum(list, 'owed')))), h('th', { colSpan: cols.length - at - 1 })));
    };
    return { table: h('div', { className: 'scroll' }, h('table', {}, head, body, foot)), draw };
  };

  const famTable = sortable([
    { label: t('name'), key: (r) => nameIn(r), cell: (r) => h('a', { href: `#/client/${r.id}/pay`, textContent: nameIn(r) }) },
    { label: t('students'), key: (r) => r.kidsText, cell: (r) => r.kidsText },
    { label: say('Группы', 'קבוצות', 'Groups'), key: (r) => r.groupsText, cell: (r) => r.groupsText },
    { label: t('phone'), key: (r) => r.phone ?? '', cell: (r) => telLink(r.phone) },
    { label: t('owes'), key: (r) => r.owed, cell: (r) => ltr(money(r.owed)), num: true },
    { label: '', key: () => '', cell: (r) => r.phone && h('a', { className: 'btn', target: '_blank', rel: 'noopener', textContent: t('remind'),
      href: waLink(r.phone, tIn(r.lang as Lang, 'remindText').replace('{name}', nameIn(r, r.lang)).replace('{amount}', money(r.owed))) }) },
  ]);
  const guestTable = sortable([
    { label: t('name'), key: (g) => g.payer, cell: (g) => g.payer },
    { label: t('phone'), key: (g) => g.phone ?? '', cell: (g) => g.phone && telLink(g.phone) },
    { label: t('what'), key: (g) => g.day, cell: (g) => h('a', { href: `#/lessons/${g.day}`, textContent: g.what }) },
    { label: t('owes'), key: (g) => g.owed, cell: (g) => ltr(money(g.owed)), num: true },
    { label: '', key: () => '', cell: (g) => guestPay(g.payer, g.what, g.owed, g.ref) },
  ]);

  const famBox = h('div', { className: 'stack' }, h('h2', { textContent: t('famHeading') }), famTable.table);
  const guestBox = h('div', { className: 'stack' }, h('h2', { textContent: t('guestDebts') }), guestTable.table);
  const draw = () => {
    const g = groupSel.value;
    famTable.draw(families.filter((r) => (!g || r.gids.includes(g)) && enough(r.owed)
      && found([r.full_name, r.full_name_en, r.phone, r.email, r.groupsText, ...r.kids.flatMap((x: Row) => [x.full_name, x.full_name_en, x.phone])],
        [r.full_name, r.full_name_en, ...r.kids.flatMap((x: Row) => [x.full_name, x.full_name_en])])));
    // A group filter keeps only guests' entries to that group's classes.
    guestTable.draw(guests.filter((x) => (!g || x.gid === g) && enough(x.owed) && found([x.payer, x.phone, x.what], [x.payer])));
    famBox.hidden = whoSel.value === 'guests';
    guestBox.hidden = whoSel.value === 'clients' || !guests.length;
    addTableTools(famBox);
    addTableTools(guestBox);
  };
  for (const el of [search, groupSel, minSum, whoSel]) el.addEventListener('input', draw);
  draw();

  return h('section', { className: 'card' },
    h('h1', { textContent: t('debtsTitle') }),
    families.length || guests.length
      ? h('div', { className: 'stack' }, h('div', { className: 'row' }, search, groupSel, whoSel, minSum), famBox, guestBox)
      : h('p', { className: 'muted', textContent: t('noDebts') })
  );
}

/** What people who are not clients still owe for things already held: one-time entries, hall rentals, their share of a private lesson. */
async function guestDebts(): Promise<Row[]> {
  const now = today();
  const [entries, rentals, lessons, paid] = await Promise.all([
    get<Row[]>(db!.from('entries').select('id, held_on, group_id, came, guest_name, phone, amount, events(title), groups(name)').is('student_id', null).gt('amount', 0).lte('held_on', now)),
    get<Row[]>(db!.from('rentals').select('id, held_on, start_time, hall, who, price').is('student_id', null).gt('price', 0).lte('held_on', now)),
    get<Row[]>(db!.from('lessons').select('id, held_on, minutes, price, guest_name, trainers(full_name), lesson_students(id)').neq('guest_name', '').in('status', ['done', 'no_show', 'late_cancel']).gt('price', 0)),
    get<Row[]>(db!.from('payments').select('amount, entry_id, rental_id, lesson_id').eq('voided', false).or('entry_id.not.is.null,rental_id.not.is.null,lesson_id.not.is.null')),
  ]);
  const paidFor = (key: string, id: string) => sum(paid.filter((p) => p[key] === id));
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCALE[getLang()], { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: '2-digit' });
  const out: Row[] = [
    // A master class is owed only by those who came.
    ...entries.filter((e) => e.group_id || e.came).map((e) => ({ payer: e.guest_name, phone: e.phone, day: e.held_on, what: `${t('oneTimeEntry')}: ${e.events?.title ?? e.groups?.name ?? ''}, ${day(e.held_on)}`, owed: Number(e.amount) - paidFor('entry_id', e.id), gid: e.group_id, ref: { entry_id: e.id } })),
    ...rentals.map((r) => ({ payer: r.who, phone: '', day: r.held_on, what: `${t('rentals')}${r.hall ? `, ${r.hall}` : ''}, ${day(r.held_on)} ${String(r.start_time).slice(0, 5)}`, owed: Number(r.price) - paidFor('rental_id', r.id), ref: { rental_id: r.id } })),
    ...lessons.map((l) => ({ payer: l.guest_name, phone: '', day: l.held_on, what: `${t('privateLesson')}, ${l.trainers?.full_name ?? ''} ${l.minutes}′, ${day(l.held_on)}`,
      owed: Math.round((Number(l.price) / (l.lesson_students.length + 1)) * 100) / 100 - paidFor('lesson_id', l.id), ref: { lesson_id: l.id } })),
  ];
  return out.filter((g) => g.owed > 0.004).map((g): Row => ({ ...g, owed: Math.round(g.owed * 100) / 100 })).sort((a, b) => a.day.localeCompare(b.day));
}

// ── Reports: one month of money, and the Excel file for the accountant ───────
const shift = (ym: string, by: number) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

export async function reportsView(arg?: string) {
  const ym = /^\d{4}-\d{2}$/.test(arg ?? '') ? (arg as string) : today().slice(0, 7);
  const [payments, charges, lessons, expenses] = await Promise.all([
    get<Row[]>(db!.from('payments').select('*, clients(full_name, full_name_en), payment_lines(amount, charges(kind, description, month, day, comment, students(full_name, full_name_en)))').gte('paid_on', `${ym}-01`).lt('paid_on', `${shift(ym, 1)}-01`).order('number')),
    get<Row[]>(db!.from('charges').select('id, amount').eq('month', `${ym}-01`)),
    // Lessons that count (charged), with what they earn after discounts.
    get<Row[]>(db!.from('lesson_earnings').select('earned').in('status', ['done', 'no_show', 'late_cancel']).gte('held_on', `${ym}-01`).lt('held_on', `${shift(ym, 1)}-01`)),
    get<Row[]>(db!.from('expenses').select('*').gte('spent_on', `${ym}-01`).lt('spent_on', `${shift(ym, 1)}-01`).order('spent_on')),
  ]);
  // Group classes given that month earn too.
  const classPay = sum((await get<Row[]>(db!.rpc('class_earnings'))).filter((c) => String(c.held_on).startsWith(ym)), 'pay');
  const owed = charges.length ? sum(await get<Row[]>(db!.from('charge_balances').select('owed').in('charge_id', charges.map((c) => c.id))), 'owed') : 0;
  const live = payments.filter((p) => !p.voided);
  const lang = getLang();
  const covers = (p: Row) => p.payment_lines.map((l: Row) => `${nameIn(l.charges.students)}: ${chargeLabel(lang, l.charges)} (${Number(l.amount)})`).join('; ') || p.what;
  const payerOf = (p: Row): string => (p.clients ? nameIn(p.clients) : p.payer_name);

  // An expense always says what it was for.
  const spentOn = h('input', { type: 'date', value: today().slice(0, 7) === ym ? today() : `${ym}-01`, required: true, ariaLabel: t('date') });
  const spent = h('input', { type: 'number', inputMode: 'decimal', step: 'any', min: 0, className: 'num', required: true, ariaLabel: t('amount') });
  const whatFor = h('input', { type: 'text', required: true, ariaLabel: t('whatFor') });
  const expenseForm = h('form', { className: 'row' }, field(t('date'), spentOn), field(t('amount'), spent), field(t('whatFor'), whatFor), h('button', { type: 'submit', textContent: t('addExpense') }));
  expenseForm.onsubmit = (e) => {
    e.preventDefault();
    once(e.submitter as HTMLButtonElement, async () => {
      if (!whatFor.value.trim()) return flash(t('commentRequired'), true);
      if (await ok(db!.from('expenses').insert({ spent_on: spentOn.value, amount: Number(spent.value), comment: whatFor.value.trim() }))) await nav.refresh();
    });
  };

  const exportExcel = async () => {
    const XLSX = await import('xlsx');
    const sheet = XLSX.utils.json_to_sheet(payments.map((p) => ({
      [t('date')]: p.paid_on, '№': p.number, [t('paperDoc')]: p.paper_doc, [t('client')]: payerOf(p), [t('method')]: methodText(lang, p),
      [t('amount')]: Number(p.amount), [t('covers')]: covers(p), [t('comment')]: p.comment, [t('voided')]: p.voided ? p.void_reason : '',
    })));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, ym);
    XLSX.writeFile(book, `etude-payments-${ym}.xlsx`);
  };

  return h('section', { className: 'card' },
    h('div', { className: 'row monthbar' },
      h('a', { href: `#/reports/${shift(ym, -1)}`, className: 'btn', textContent: '‹', ariaLabel: shift(ym, -1) }),
      h('h1', { textContent: monthName(lang, ym) }),
      h('a', { href: `#/reports/${shift(ym, 1)}`, className: 'btn', textContent: '›', ariaLabel: shift(ym, 1) }),
      h('button', { type: 'button', className: 'primary', textContent: t('exportExcel'), disabled: !payments.length, onclick: exportExcel })
    ),
    h('h2', { textContent: t('summaryHead') }),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', { textContent: t('what') }), h('th', { textContent: t('amount') }))), h('tbody', {},
      ...METHODS.filter((m) => live.some((p) => p.method === m)).map((m) => h('tr', {}, h('td', {}, t(m)), h('td', {}, ltr(money(sum(live.filter((p) => p.method === m))))))),
      h('tr', {}, h('th', {}, t('received')), h('th', {}, ltr(money(sum(live))))),
      h('tr', {}, h('td', {}, t('charged')), h('td', {}, ltr(money(sum(charges))))),
      h('tr', {}, h('td', {}, t('stillOwed')), h('td', {}, ltr(money(owed)))),
      h('tr', {}, h('td', {}, t('trainersEarned')), h('td', {}, ltr(money(sum(lessons, 'earned') + classPay)))),
      h('tr', {}, h('td', {}, t('expenses')), h('td', {}, ltr(money(sum(expenses))))),
      h('tr', {}, h('th', {}, t('leftOver')), h('th', {}, ltr(money(sum(live) - sum(lessons, 'earned') - classPay - sum(expenses)))))
    )),
    h('h2', { textContent: t('expenses') }),
    expenseForm,
    expenses.length > 0 && h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...[t('date'), t('whatFor'), t('amount'), ''].map((x) => h('th', { textContent: x })))), h('tbody', {}, ...expenses.map((x) => h('tr', {},
      h('td', {}, ltr(dateText(lang, x.spent_on))),
      h('td', {}, x.comment),
      h('td', {}, ltr(money(x.amount))),
      h('td', { className: 'actions' }, sureButton('×', async () => { if (await ok(db!.from('expenses').delete().eq('id', x.id))) nav.refresh(); }, { title: t('del'), ariaLabel: t('del') }))
    ))))),
    h('h2', { textContent: t('payments') }),
    payments.length
      ? h('div', { className: 'scroll' }, h('table', {},
          h('thead', {}, h('tr', {}, ...['№', t('date'), t('client'), t('method'), t('amount'), t('covers')].map((x) => h('th', {}, x)))),
          h('tbody', {}, ...payments.map((p) => h('tr', { className: p.voided ? 'off' : '' },
            h('td', {}, h('a', { href: `#/receipt/${p.id}`, textContent: `№ ${p.number}` })),
            h('td', {}, ltr(dateText(lang, p.paid_on))),
            h('td', {}, payerOf(p)),
            h('td', {}, methodText(lang, p)),
            h('td', {}, ltr(money(p.amount))),
            h('td', {}, covers(p), p.voided && h('small', {}, `${t('voided')}: ${p.void_reason}`))
          )))
        ))
      : h('p', { className: 'muted', textContent: t('noPayments') })
  );
}
