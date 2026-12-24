// Services (owner, 2026-12-05): insurance, a competition, damage, or anything typed by hand,
// sold to one student or many. A sale becomes an ordinary charge on each student's account
// (sell_service), so it is owed and paid with the other lines everywhere.
// The ready list and its prices are the setting 'services', edited in Settings.
import { alike } from '../../lib/nameMatch';
import { getLang, t, type Lang } from '../i18n';
import { db, h, get, ok, nav, flash, money, ltr, today, field, tick, sureButton, keep, nameIn, addTableTools, type Row } from '../ui';
import { dateText } from './payments';

export type Service = { he: string; ru: string; en: string; price?: number | null };
/** Until Settings has a list: the three the owner named, without prices (prices live only in the database). */
export const DEFAULT_SERVICES: Service[] = [
  { he: 'ביטוח', ru: 'Страховка', en: 'Insurance' },
  { he: 'תחרות', ru: 'Конкурс (תחרות)', en: 'Competition' },
  { he: 'פיצוי על נזק', ru: 'Возмещение ущерба', en: 'Damage compensation' },
];
export const say = (ru: string, he: string, en: string) => ({ ru, he, en })[getLang()];
export const serviceName = (x: Row | Service, lang: Lang = getLang() as Lang) => x?.[lang] || x?.he || x?.ru || x?.en || '';

export async function serviceList(): Promise<Service[]> {
  const rows = await get<Row[]>(db!.from('settings').select('value').eq('id', 'services'));
  return Array.isArray(rows[0]?.value) ? rows[0].value : DEFAULT_SERVICES;
}

/**
 * The sale form: a ready service or one typed by hand, its price (filled from the list, can be
 * changed), date, comment, and a notification to the families' app. chosen() says who gets it.
 */
export function saleForm(items: Service[], chosen: () => { students: string[]; clients: string[] }, done: () => void, beside?: Node) {
  const which = h('select', { ariaLabel: say('Услуга', 'שירות', 'Service') },
    ...items.map((x, i) => h('option', { value: String(i), textContent: serviceName(x) })),
    h('option', { value: 'own', textContent: say('Другое — написать самому…', 'אחר — לכתוב בעצמי…', 'Other — type it…') }));
  const own = h('input', { type: 'text', placeholder: say('Название услуги', 'שם השירות', 'Service name') });
  const ownField = field(say('Название', 'שם', 'Name'), own);
  const price = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', ariaLabel: t('amount') });
  const date = h('input', { type: 'date', value: today(), ariaLabel: t('date') });
  const comment = h('input', { type: 'text', placeholder: t('comment') });
  const push = h('input', { type: 'checkbox', checked: true });
  const fill = () => {
    ownField.hidden = which.value !== 'own';
    const it = items[Number(which.value)];
    price.value = it?.price != null && which.value !== 'own' ? String(it.price) : '';
  };
  which.onchange = fill;
  fill();
  const go = h('button', { type: 'button', className: 'primary', textContent: say('Начислить', 'לחייב', 'Charge'), onclick: async () => {
    const { students, clients } = chosen();
    if (!students.length) return flash(say('Выберите хотя бы одного ученика.', 'יש לבחור לפחות תלמיד/ה אחד/ת.', 'Choose at least one student.'), true);
    const typed = own.value.trim();
    if (which.value === 'own' && !typed) return flash(say('Напишите название услуги.', 'יש לכתוב את שם השירות.', 'Type the service name.'), true);
    if (price.value === '' || !(Number(price.value) >= 0)) return flash(t('needAmount'), true);
    const it = items[Number(which.value)];
    const name = which.value === 'own' ? { he: typed, ru: typed, en: typed } : { he: it.he, ru: it.ru, en: it.en };
    const amount = Number(price.value);
    go.disabled = true;
    try {
      await get(db!.rpc('sell_service', { s: { name, amount, sold_on: date.value, comment: comment.value.trim() }, student_ids: students }));
      let sent = 0;
      if (push.checked && clients.length) {
        const line = (l: Lang) => `${serviceName(name, l)} — ${amount} ₪`;
        const msg = { he: ['שירות חדש לתשלום', line('he')], ru: ['Новая услуга к оплате', line('ru')], en: ['New service to pay', line('en')] };
        sent = (await db!.rpc('staff_push_many', { client_ids: clients, msg })).data ?? 0;
      }
      flash(`${say('Начислено ученикам', 'חויבו תלמידים', 'Charged to students')}: ${students.length}${push.checked ? ` · ${say('уведомлений', 'התראות', 'notifications')}: ${sent}` : ''}`);
      done();
    } finally {
      go.disabled = false;
    }
  } });
  return h('div', { className: 'stack' },
    h('div', { className: 'grid' }, field(say('Услуга', 'שירות', 'Service'), which), ownField, field(t('amount'), price), field(t('date'), date), field(t('comment'), comment, 'wide')),
    tick(say('Отправить уведомление в приложение семьи', 'לשלוח התראה לאפליקציה של המשפחה', "Send a notification to the family's app"), push),
    beside ? h('div', { className: 'row' }, go, beside) : go);
}

/** The sales so far: what, when, to how many, paid by how many; an unpaid sale can be deleted whole. */
async function salesTable(filter?: (studentIds: string[]) => boolean) {
  const [sales, lines] = await Promise.all([
    get<Row[]>(db!.from('service_sales').select('*').order('sold_on', { ascending: false }).order('created_at', { ascending: false }).limit(300)),
    get<Row[]>(db!.from('charges').select('id, sale_id, amount, students(id, full_name, full_name_en)').not('sale_id', 'is', null)),
  ]);
  const owed = lines.length ? await get<Row[]>(db!.from('charge_balances').select('charge_id, owed').in('charge_id', lines.map((l) => l.id))) : [];
  const owes = (id: string) => Number(owed.find((o) => o.charge_id === id)?.owed ?? 0);
  const L = getLang() as Lang;
  const rows = sales.map((s): Row => ({ ...s, lines: lines.filter((l) => l.sale_id === s.id) }))
    .filter((s) => !filter || filter(s.lines.map((l: Row) => l.students?.id)));
  if (!rows.length) return h('p', { className: 'muted', textContent: say('Услуг ещё не продавали.', 'עוד לא נמכרו שירותים.', 'No services sold yet.') });
  const box = h('div', { className: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, ...[t('date'), say('Услуга', 'שירות', 'Service'), t('students'), t('amount'), t('total'), t('paid'), t('comment'), ''].map((x) => h('th', {}, x)))),
    h('tbody', {}, ...rows.map((s) => {
      const paid = s.lines.filter((l: Row) => owes(l.id) <= 0).length;
      const anyPaid = s.lines.some((l: Row) => owes(l.id) < Number(l.amount));
      return h('tr', {},
        h('td', {}, ltr(dateText(L, s.sold_on))),
        h('td', {}, serviceName(s.name)),
        h('td', {}, h('details', {}, h('summary', {}, String(s.lines.length)),
          h('ul', {}, ...s.lines.map((l: Row) => h('li', {}, `${nameIn(l.students)} — ${owes(l.id) > 0 ? `${t('owes')} ${money(owes(l.id))}` : `✓ ${t('paid')}`}`))))),
        h('td', {}, ltr(money(s.amount))),
        h('td', {}, ltr(money(Number(s.amount) * s.lines.length))),
        h('td', {}, `${paid} / ${s.lines.length}`),
        h('td', {}, s.comment),
        h('td', { className: 'actions' }, !anyPaid && sureButton(t('del'), async () => {
          if (await ok(db!.from('service_sales').delete().eq('id', s.id))) nav.refresh();
        })));
    }))));
  addTableTools(box);
  return box;
}

// ── The Services tab: choose students with the filters, charge them, see what was sold ──
export async function servicesView() {
  const [items, students, clients, enrollments, groups, programs, slots, trainers] = await Promise.all([
    serviceList(),
    get<Row[]>(db!.from('students').select('id, client_id, full_name, full_name_en, birth_date, kind, archived').eq('archived', false).order('full_name')),
    get<Row[]>(db!.from('clients').select('id, full_name, full_name_en, phone, archived')),
    get<Row[]>(db!.from('enrollments').select('student_id, group_id')),
    get<Row[]>(db!.from('groups').select('id, name, includes, archived, program_id').order('name')),
    get<Row[]>(db!.from('programs').select('id, name, archived').order('name')),
    get<Row[]>(db!.from('group_slots').select('group_id, trainer_id')),
    get<Row[]>(db!.from('trainers').select('id, full_name, archived').order('full_name')),
  ]);
  const familyOf = (s: Row) => clients.find((c) => c.id === s.client_id) ?? {};
  const live = students.filter((s) => !familyOf(s).archived);
  // A student's groups, and those a combined group of theirs includes (as on the Clients list).
  const groupsOf = (sid: string) => enrollments.filter((e) => e.student_id === sid).flatMap((e) => [e.group_id, ...(groups.find((g) => g.id === e.group_id)?.includes ?? [])]);
  const groupText = (sid: string) => enrollments.filter((e) => e.student_id === sid).map((e) => groups.find((g) => g.id === e.group_id)?.name).filter(Boolean).join(', ');
  const age = (b: string | null) => (b ? Math.floor((Date.now() - new Date(`${b}T12:00:00Z`).getTime()) / (365.25 * 864e5)) : null);

  const opt = (v: string, l: string) => h('option', { value: v, textContent: l });
  const search = keep('services.search', h('input', { type: 'search', placeholder: say('Поиск: ученик, семья, телефон', 'חיפוש: תלמיד/ה, משפחה, טלפון', 'Search: student, family, phone') }));
  const groupSel = keep('services.group', h('select', { ariaLabel: say('Группа', 'קבוצה', 'Group') }, opt('', say('Все группы', 'כל הקבוצות', 'All groups')), opt('none', say('Без группы', 'בלי קבוצה', 'No group')),
    ...groups.filter((g) => !g.archived).map((g) => opt(g.id, g.name))));
  const programSel = keep('services.program', h('select', { ariaLabel: say('Программа', 'תוכנית', 'Programme') }, opt('', say('Все программы', 'כל התוכניות', 'All programmes')),
    ...programs.filter((p) => !p.archived).map((p) => opt(p.id, p.name))));
  const trainerSel = keep('services.trainer', h('select', { ariaLabel: say('Тренер', 'מאמן/ת', 'Trainer') }, opt('', say('Все тренеры', 'כל המאמנים', 'All trainers')),
    ...trainers.filter((x) => !x.archived).map((x) => opt(x.id, x.full_name))));
  const ageSel = keep('services.age', h('select', { ariaLabel: say('Возраст', 'גיל', 'Age') }, opt('', say('Все возрасты', 'כל הגילאים', 'All ages')),
    opt('minor', say('До 18', 'מתחת ל-18', 'Under 18')), opt('adult', say('18 и старше', '18 ומעלה', '18 and over'))));
  const kindSel = keep('services.kind', h('select', { ariaLabel: t('studentKind') }, opt('', t('allKinds')), opt('regular', t('kindRegular')), opt('hobby', t('kindHobby'))));

  const picked = new Set<string>();
  const count = h('strong');
  const goCount = h('strong');
  const all = h('input', { type: 'checkbox', ariaLabel: say('Выбрать всех показанных', 'לבחור את כל המוצגים', 'Choose everyone shown') });
  const body = h('tbody');
  let shown: Row[] = [];
  const q = () => search.value.trim().toLowerCase();
  const draw = () => {
    shown = live.filter((s) => {
      const fam = familyOf(s);
      const gs = groupsOf(s.id);
      const a = age(s.birth_date);
      const text = [s.full_name, s.full_name_en, fam.full_name, fam.full_name_en, fam.phone, groupText(s.id)].join(' ').toLowerCase();
      return (!q() || text.includes(q()) || alike(q(), [s.full_name, s.full_name_en, fam.full_name, fam.full_name_en]))
        && (!groupSel.value || (groupSel.value === 'none' ? !gs.length : gs.includes(groupSel.value)))
        && (!programSel.value || gs.some((g) => groups.find((x) => x.id === g)?.program_id === programSel.value))
        && (!trainerSel.value || slots.some((sl) => sl.trainer_id === trainerSel.value && gs.includes(sl.group_id)))
        && (!ageSel.value || (a != null && (ageSel.value === 'adult') === a >= 18))
        && (!kindSel.value || (s.kind ?? 'regular') === kindSel.value);
    }).sort((x, y) => nameIn(x).localeCompare(nameIn(y), getLang()));
    body.replaceChildren(...shown.map((s) => {
      const box = h('input', { type: 'checkbox', checked: picked.has(s.id), ariaLabel: nameIn(s) });
      box.onchange = () => { box.checked ? picked.add(s.id) : picked.delete(s.id); counts(); };
      return h('tr', {}, h('td', {}, box), h('td', {}, nameIn(s)), h('td', {}, nameIn(familyOf(s))), h('td', {}, groupText(s.id)), h('td', {}, String(age(s.birth_date) ?? '')));
    }));
    if (!shown.length) body.append(h('tr', {}, h('td', { colSpan: 5, className: 'muted', textContent: t('emptyList') })));
    counts();
  };
  const counts = () => {
    count.textContent = `${say('Выбрано', 'נבחרו', 'Chosen')}: ${picked.size}`;
    goCount.textContent = `${say('Выбрано учеников', 'תלמידים שנבחרו', 'Students chosen')}: ${picked.size}`;
    all.checked = shown.length > 0 && shown.every((s) => picked.has(s.id));
  };
  all.onchange = () => { for (const s of shown) all.checked ? picked.add(s.id) : picked.delete(s.id); draw(); };
  for (const el of [search, groupSel, programSel, trainerSel, ageSel, kindSel]) el.addEventListener('input', draw);
  draw();
  const clear = h('button', { type: 'button', className: 'link', textContent: say('Снять выбор', 'לנקות בחירה', 'Clear the choice'), onclick: () => { picked.clear(); draw(); } });

  const form = saleForm(items, () => ({
    students: [...picked],
    clients: [...new Set(live.filter((s) => picked.has(s.id)).map((s) => s.client_id))],
  }), () => { picked.clear(); nav.refresh(); }, goCount);

  return h('div', { className: 'stack' },
    h('section', { className: 'card' },
      h('h1', { textContent: t('services') }),
      h('h2', { className: 'step', textContent: say('1. Выберите учеников', '1. בחירת תלמידים', '1. Choose students') }),
      h('div', { className: 'row' }, search, groupSel, programSel, trainerSel, ageSel, kindSel),
      // Not in the table head: phones hide it.
      h('div', { className: 'row' }, tick(say('Выбрать всех показанных', 'לבחור את כל המוצגים', 'Choose everyone shown'), all), count, clear),
      h('div', { className: 'scroll' }, h('table', { className: 'no-tools' },
        h('thead', {}, h('tr', {}, h('th'), h('th', {}, t('student')), h('th', {}, t('client')), h('th', {}, say('Группы', 'קבוצות', 'Groups')), h('th', {}, say('Возраст', 'גיל', 'Age')))),
        body)),
      h('h2', { className: 'step', textContent: say('2. Что начислить', '2. מה לחייב', '2. What to charge') }),
      form),
    h('section', { className: 'card' },
      h('h2', { textContent: say('Проданные услуги', 'שירותים שנמכרו', 'Services sold') }),
      await salesTable()));
}

/** On a client's Payments tab: charge a service to some of this family's students. */
export function clientServiceBox(client: Row, students: Row[], items: Service[]) {
  const kids = students.filter((s) => !s.archived);
  const boxes = kids.map((s) => ({ id: s.id, el: h('input', { type: 'checkbox', checked: kids.length === 1 }) }));
  return h('details', { className: 'stack' },
    h('summary', { textContent: say('＋ Начислить услугу (страховка, конкурс, ущерб…)', '＋ חיוב שירות (ביטוח, תחרות, נזק…)', '＋ Charge a service (insurance, competition, damage…)') }),
    h('div', { className: 'row' }, ...boxes.map((b, i) => tick(nameIn(kids[i]), b.el))),
    saleForm(items, () => ({ students: boxes.filter((b) => b.el.checked).map((b) => b.id), clients: [client.id] }), () => nav.refresh()));
}

/** Settings: the ready services, their names in three languages and a price (empty = typed at the sale). */
export function servicesSettings(saved: unknown) {
  const list: Service[] = Array.isArray(saved) ? saved.map((x) => ({ ...x })) : DEFAULT_SERVICES.map((x) => ({ ...x }));
  const store = () => ok(db!.from('settings').upsert({ id: 'services', value: list }));
  const body = h('tbody');
  const draw = () => body.replaceChildren(...list.map((x, i) => {
    const text = (k: 'he' | 'ru' | 'en') => {
      const el = h('input', { type: 'text', value: x[k] ?? '', lang: k, dir: k === 'he' ? 'rtl' : 'ltr', ariaLabel: k.toUpperCase() });
      el.onchange = () => { x[k] = el.value.trim(); store(); };
      return h('td', {}, el);
    };
    const price = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', value: x.price ?? '', ariaLabel: t('amount') });
    price.onchange = () => { x.price = price.value === '' ? null : Number(price.value); store(); };
    return h('tr', {}, text('he'), text('ru'), text('en'), h('td', {}, price),
      h('td', { className: 'actions' }, sureButton(t('del'), async () => { list.splice(i, 1); if (await store()) draw(); })));
  }));
  draw();
  return h('section', { className: 'card' },
    h('h2', { textContent: t('services') }),
    h('p', { className: 'muted', textContent: say('Готовые услуги для вкладки «Услуги» и карточки клиента. Пустая цена — пишется при продаже.', 'שירותים מוכנים ללשונית "שירותים" ולכרטיס הלקוח. מחיר ריק — נכתב בעת המכירה.', 'Ready services for the Services tab and the client card. An empty price is typed at the sale.') }),
    h('div', { className: 'scroll' }, h('table', { className: 'no-tools' },
      h('thead', {}, h('tr', {}, ...['עברית', 'Русский', 'English', t('amount'), ''].map((x) => h('th', {}, x)))), body)),
    h('button', { type: 'button', textContent: say('Добавить услугу', 'להוסיף שירות', 'Add a service'), onclick: async () => {
      list.push({ he: '', ru: '', en: '', price: null });
      if (await store()) draw();
    } }));
}
