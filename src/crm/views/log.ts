// Activity log (stage 5): who changed what and when. Every table records its
// changes in activity_log (the database's log_change trigger); staff can read
// it. This screen shows the latest changes in plain words, with filters by
// what was changed, by person and by date.
import { tr } from '../i18n';
import { db, h, get, ltr, field, type Row, nameIn } from '../ui';
import { l, type L } from '../forms';

const S = {
  title: l('Журнал изменений', 'יומן שינויים', 'Activity log'),
  hint: l('Последние 300 изменений. Кто добавил, изменил или удалил запись, и что именно.', '300 השינויים האחרונים: מי הוסיף, שינה או מחק רשומה, ומה בדיוק.', 'The latest 300 changes: who added, changed or deleted a record, and what exactly.'),
  everything: l('Всё', 'הכול', 'Everything'),
  everyone: l('Все', 'כולם', 'Everyone'),
  since: l('С даты', 'מתאריך', 'Since'),
  insert: l('добавил(а)', 'הוסיף/ה', 'added'),
  update: l('изменил(а)', 'שינה/תה', 'changed'),
  delete: l('удалил(а)', 'מחק/ה', 'deleted'),
  system: l('система', 'המערכת', 'the system'),
  family: l('семья', 'משפחה', 'a family'),
  tableLabel: l('Что менялось', 'מה השתנה', 'What changed'),
  whoLabel: l('Кто', 'מי', 'Who'),
  colWhen: l('Когда', 'מתי', 'When'),
  colWho: l('Кто', 'מי', 'Who'),
  colWhat: l('Что', 'מה', 'What'),
  colDetails: l('Подробности', 'פרטים', 'Details'),
  empty: l('Ничего не найдено.', 'לא נמצא דבר.', 'Nothing found.'),
};
const TABLES: Record<string, L> = {
  clients: l('Клиент', 'לקוח', 'Client'), students: l('Ученик', 'תלמיד/ה', 'Student'), enrollments: l('Запись в группу', 'רישום לקבוצה', 'Group enrolment'),
  charges: l('Начисление', 'חיוב', 'Charge'), payments: l('Оплата', 'תשלום', 'Payment'), payment_lines: l('Строка оплаты', 'שורת תשלום', 'Payment line'),
  prices: l('Цена', 'מחיר', 'Price'), programs: l('Программа', 'תוכנית', 'Programme'), groups: l('Группа', 'קבוצה', 'Group'),
  group_slots: l('Время занятия', 'זמן שיעור', 'Class time'), group_slot_changes: l('Изменение занятия', 'שינוי שיעור', 'Class change'),
  lessons: l('Частный урок', 'שיעור פרטי', 'Private lesson'), lesson_students: l('Ученик урока', 'תלמיד/ה בשיעור', 'Lesson student'),
  lesson_requests: l('Запрос тренера', 'בקשת מאמן/ת', "Trainer's request"), trainers: l('Тренер', 'מאמן/ת', 'Trainer'),
  trainer_rates: l('Ставка тренера', 'תעריף מאמן/ת', 'Trainer rate'), trainer_payouts: l('Выплата тренеру', 'תשלום למאמן/ת', 'Trainer payout'),
  expenses: l('Расход', 'הוצאה', 'Expense'), events: l('Мастер-класс', 'כיתת אמן', 'Master class'), entries: l('Разовый вход', 'כניסה חד-פעמית', 'One-time entry'),
  rentals: l('Аренда', 'השכרה', 'Rental'), profiles: l('Учётная запись', 'חשבון', 'Account'), settings: l('Настройка', 'הגדרה', 'Setting'),
  student_nicknames: l('Прозвище ученика', 'כינוי של תלמיד/ה', 'Student nickname'),
  student_forms: l('Анкета', 'טופס', 'Form'), student_notes: l('Комментарий', 'הערה', 'Comment'),
  class_sessions: l('Проведённое занятие', 'שיעור שהתקיים', 'Class held'), attendance: l('Посещаемость', 'נוכחות', 'Attendance'),
};
// The commonest column names in words; any other column stays as it is.
const COLUMNS: Record<string, L> = {
  nick: l('Прозвище', 'כינוי', 'Nickname'), full_name: l('Имя', 'שם', 'Name'), full_name_en: l('Имя (англ.)', 'שם (אנגלית)', 'Name (English)'), phone: l('Телефон', 'טלפון', 'Phone'), email: l('Эл. почта', 'אימייל', 'Email'),
  amount: l('Сумма', 'סכום', 'Amount'), price: l('Цена', 'מחיר', 'Price'), held_on: l('Дата', 'תאריך', 'Date'), paid_on: l('Дата оплаты', 'תאריך תשלום', 'Paid on'),
  spent_on: l('Дата расхода', 'תאריך הוצאה', 'Spent on'), start_time: l('Время', 'שעה', 'Time'), minutes: l('Минуты', 'דקות', 'Minutes'), hall: l('Зал', 'אולם', 'Hall'),
  status: l('Статус', 'סטטוס', 'Status'), roles: l('Роли', 'תפקידים', 'Roles'), push_off: l('Выключенные уведомления', 'התראות כבויות', 'Notifications off'), note: l('Комментарий', 'הערה', 'Comment'), comment: l('Комментарий', 'הערה', 'Comment'),
  method: l('Способ оплаты', 'אמצעי תשלום', 'Method'), month: l('Месяц', 'חודש', 'Month'), name: l('Название', 'שם', 'Name'), title: l('Название', 'כותרת', 'Title'),
  description: l('Описание', 'תיאור', 'Description'), archived: l('В архиве', 'בארכיון', 'Archived'), birth_date: l('Дата рождения', 'תאריך לידה', 'Birth date'),
  voided: l('Аннулировано', 'מבוטל', 'Voided'), void_reason: l('Причина', 'סיבה', 'Reason'), who: l('Кто', 'מי', 'Who'), guest_name: l('Гость', 'אורח/ת', 'Guest'),
  weekday: l('День недели', 'יום בשבוע', 'Weekday'), capacity: l('Мест', 'מקומות', 'Places'), address: l('Адрес', 'כתובת', 'Address'), kind: l('Тип', 'סוג', 'Type'),
  list_amount: l('Сумма до скидок', 'סכום לפני הנחות', 'Price before discounts'), seats: l('Человек', 'אנשים', 'People'), came: l('Пришёл', 'הגיע/ה', 'Came'),
  waiting: l('В листе ожидания', 'ברשימת המתנה', 'On waiting list'), partner_of: l('Пара для', 'בן/בת זוג של', 'Partner of'), details: l('Подробности', 'פרטים', 'Details'),
  day: l('День', 'יום', 'Day'), discount_pct: l('Скидка, %', 'הנחה, %', 'Discount, %'), discount_ils: l('Скидка, ₪', 'הנחה, ₪', 'Discount, ₪'),
  trainer_pay: l('Оплата тренеру', 'תשלום למאמן/ת', 'Trainer pay'), trainer_full: l('Тренеру полностью', 'למאמן/ת במלואו', 'Trainer gets full'), lang: l('Язык', 'שפה', 'Language'),
  active: l('Активен', 'פעיל', 'Active'), hall_name: l('Зал', 'אולם', 'Hall'), full_hall: l('Весь зал', 'כל האולם', 'Full hall'), payer_name: l('Плательщик', 'משלם/ת', 'Payer'),
  what: l('За что', 'עבור מה', 'For'), number: l('Номер', 'מספר', 'Number'), reason: l('Причина', 'סיבה', 'Reason'), place: l('Место', 'מקום', 'Place'),
  per_week: l('В неделю', 'בשבוע', 'Per week'), pay_value: l('Размер оплаты', 'גובה התשלום', 'Pay amount'), pay_kind: l('Вид оплаты', 'סוג תשלום', 'Pay type'),
};
const colName = (k: string) => (COLUMNS[k] ? tr(COLUMNS[k]) : k);
// Fields that say nothing to a person.
const NOISE = new Set(['id', 'created_at', 'created_by', 'updated_at', 'form_token', 'user_id', 'client_id', 'student_id', 'group_id', 'program_id', 'trainer_id', 'charge_id', 'payment_id', 'lesson_id', 'slot_id', 'event_id', 'decided_by', 'answers']);
/** A short name for a row: its name, title or description. */
const nameOf = (r: Row | null) => (r ? (r.full_name != null ? nameIn(r) : null) ?? r.name ?? r.title ?? r.who ?? r.description ?? r.guest_name ?? r.label ?? r.nick ?? (r.number != null ? `№ ${r.number}` : '') : '');
const show = (v: unknown) => (v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export async function logView(filter?: string) {
  const [table = '', who = '', since = ''] = (filter ?? '').split('~').map(decodeURIComponent);
  let q = db!.from('activity_log').select('*').order('id', { ascending: false }).limit(300);
  if (table) q = q.eq('table_name', table);
  if (who) q = who === 'system' ? q.is('actor', null) : q.eq('actor', who);
  if (since) q = q.gte('at', since);
  const [rows, people] = await Promise.all([get<Row[]>(q), get<Row[]>(db!.from('profiles').select('id, full_name, email, roles'))]);
  const go = (t: string, w: string, s: string) => { location.hash = `#/log/${[t, w, s].map(encodeURIComponent).join('~')}`; };
  const person = (id: string | null) => {
    if (!id) return tr(S.system);
    const p = people.find((x) => x.id === id);
    if (!p) return '?';
    const staff = p.roles.includes('owner') || p.roles.includes('admin') || p.roles.includes('trainer');
    return p.full_name || p.email || (staff ? '?' : tr(S.family));
  };
  const tableSel = h('select', { ariaLabel: tr(S.tableLabel) }, h('option', { value: '', textContent: tr(S.everything) }),
    ...Object.entries(TABLES).map(([k, v]) => h('option', { value: k, textContent: tr(v), selected: k === table })));
  const whoSel = h('select', { ariaLabel: tr(S.whoLabel) }, h('option', { value: '', textContent: tr(S.everyone) }), h('option', { value: 'system', textContent: tr(S.system), selected: who === 'system' }),
    ...people.filter((p) => p.roles.some((r: string) => r !== 'client')).map((p) => h('option', { value: p.id, textContent: p.full_name || p.email, selected: p.id === who })));
  const sinceIn = h('input', { type: 'date', value: since, ariaLabel: tr(S.since) });
  tableSel.onchange = whoSel.onchange = sinceIn.onchange = () => go(tableSel.value, whoSel.value, sinceIn.value);

  const what = (r: Row) => {
    if (r.action === 'update') {
      const keys = Object.keys(r.new ?? {}).filter((k) => !NOISE.has(k) && JSON.stringify(r.old?.[k]) !== JSON.stringify(r.new?.[k]));
      if (keys.length) return keys.map((k) => `${colName(k)}: ${show(r.old?.[k])} → ${show(r.new?.[k])}`).join('\n');
      // Only links between records changed (a login linked to a trainer, a student moved to a family…): name them.
      return Object.keys(r.new ?? {}).filter((k) => k !== 'updated_at' && JSON.stringify(r.old?.[k]) !== JSON.stringify(r.new?.[k])).map(colName).join(', ');
    }
    return nameOf(r.new ?? r.old) || (r.table_name === 'settings' ? r.row_id : '');
  };
  const link = (r: Row) => {
    const row = r.new ?? r.old ?? {};
    if (r.table_name === 'clients' && r.action !== 'delete') return `#/client/${r.row_id}`;
    if (['students', 'payments', 'student_forms', 'student_notes'].includes(r.table_name) && row.client_id) return `#/client/${row.client_id}`;
    if (r.table_name === 'payments' && r.action !== 'delete') return `#/receipt/${r.row_id}`;
    return '';
  };

  return h('section', { className: 'card' },
    h('h1', { textContent: tr(S.title) }),
    h('p', { className: 'muted', textContent: tr(S.hint) }),
    h('div', { className: 'row' }, field(tr(S.tableLabel), tableSel), field(tr(S.whoLabel), whoSel), field(tr(S.since), sinceIn)),
    rows.length
      ? h('div', { className: 'scroll' }, h('table', { className: 'log' },
          h('thead', {}, h('tr', {}, ...[S.colWhen, S.colWho, S.colWhat, S.colDetails].map((x) => h('th', { textContent: tr(x) })))),
          h('tbody', {}, ...rows.map((r) => h('tr', {},
            h('td', {}, ltr(new Date(r.at).toLocaleString('en-GB', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' }))),
            h('td', { textContent: person(r.actor) }),
            h('td', {}, `${tr(S[r.action as 'insert' | 'update' | 'delete'] ?? S.update)} · `, link(r) ? h('a', { href: link(r), textContent: TABLES[r.table_name] ? tr(TABLES[r.table_name]) : r.table_name }) : (TABLES[r.table_name] ? tr(TABLES[r.table_name]) : r.table_name)),
            h('td', { className: 'log-what', textContent: what(r) })
          )))
        ))
      : h('p', { className: 'muted', textContent: tr(S.empty) })
  );
}
