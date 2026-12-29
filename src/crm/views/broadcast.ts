// The Notifications tab (owner, 2026-12-17): a message to the students' app or the trainers'
// app (sent by staff_broadcast in the database), a news post told in one tap, what the system
// sends by itself, and what was sent. Staff's own phones are turned on here (push.ts).
import { tr, getLang } from '../i18n';
import { db, h, get, ok, flash, nav, ltr, number, select, field, ico, state, tick, once, type Row } from '../ui';
import { l, pick } from '../forms';
import { pushStatus, pushEnable } from '../push';

const S = {
  title: l('Сообщение', 'הודעה', 'Send a message'),
  to: l('Кому', 'למי', 'To'),
  everyone: l('Всем, у кого есть приложение', 'לכל מי שיש לו את האפליקציה', 'Everyone with the app'),
  families: l('Всем семьям', 'לכל המשפחות', 'All families'),
  group: l('Группе', 'לקבוצה', 'A group'),
  program: l('Программе', 'לתוכנית', 'A programme'),
  trainers: l('Всем тренерам', 'לכל המאמנים', 'All trainers'),
  trainer: l('Одному тренеру', 'למאמן אחד', 'One trainer'),
  choose: l('— выберите —', '— בחרו —', '— choose —'),
  head: l('Заголовок', 'כותרת', 'Title'),
  body: l('Текст', 'טקסט', 'Text'),
  hint: l('Напишите на трёх языках — каждый получит своё. Если язык оставить пустым, получат иврит (или русский, или английский — что заполнено).', 'כתבו בשלוש השפות — כל אחד יקבל בשפתו. שפה שתישאר ריקה — יקבלו עברית (או רוסית או אנגלית, מה שמולא).', 'Write in the three languages; each person gets their own. If a language is left empty they get Hebrew (or Russian, or English, whichever is filled in).'),
  send: l('Отправить', 'שליחה', 'Send'),
  sent: l('Отправлено: {n}', 'נשלח: {n}', 'Sent: {n}'),
  sentAll: l('Отправлено на все телефоны с приложением', 'נשלח לכל הטלפונים עם האפליקציה', 'Sent to every phone with the app'),
  sure: l('Отправить всем сейчас? Это нельзя вернуть.', 'לשלוח לכולם עכשיו? אי אפשר לבטל.', 'Send to all of them now? It cannot be taken back.'),
  link: l('Ссылка в уведомлении', 'קישור בהתראה', 'Link in the notification'),
  news: l('Рассказать о новости', 'לספר על חדשה', 'Tell about news'),
  noticeLabel: l('Важное объявление', 'הודעה חשובה', 'Important notice'),
  tell: l('Подставить', 'למלא בהודעה', 'Use'),
  noNews: l('Новости не загрузились.', 'החדשות לא נטענו.', 'The news did not load.'),
  auto: l('Автоматические уведомления', 'התראות אוטומטיות', 'Automatic notifications'),
  autoHint: l('Это система отправляет сама, ничего делать не нужно.', 'את אלה המערכת שולחת לבד, אין מה לעשות.', 'The system sends these by itself; nothing to do.'),
  remind: l('Напоминание перед частным уроком, минут (0 = выключено)', 'תזכורת לפני שיעור פרטי, בדקות (0 = כבוי)', 'Reminder before a private lesson, minutes (0 = off)'),
  log: l('Отправлено', 'נשלח', 'Sent'),
  empty: l('Пока ничего.', 'עדיין כלום.', 'Nothing yet.'),
  when: l('Когда', 'מתי', 'When'),
  what: l('Что', 'מה', 'Message'),
  target: l('Кому', 'למי', 'To'),
  status: l('Статус', 'סטטוס', 'Status'),
  yes: l('отправлено', 'נשלח', 'sent'),
  no: l('не отправлено', 'לא נשלח', 'not sent'),
  device: l('Уведомления на этом устройстве', 'התראות במכשיר הזה', 'Notifications on this device'),
  turnOn: l('Включить уведомления на этом устройстве', 'הפעלת התראות במכשיר הזה', 'Turn on notifications on this device'),
  on: l('Включены на этом устройстве.', 'פעילות במכשיר הזה.', 'On for this device.'),
  blocked: l('Заблокированы в настройках браузера.', 'חסומות בהגדרות הדפדפן.', 'Blocked in the browser settings.'),
  sendTest: l('Прислать мне пробное', 'לשלוח לי הודעת בדיקה', 'Send me a test'),
  tested: l('Пробное отправлено', 'הודעת הבדיקה נשלחה', 'Test sent'),
  myKinds: l('Что присылать мне', 'מה לשלוח לי', 'What to send me'),
  myKindsHint: l('Это только для вас, остальные выбирают сами. О ваших собственных действиях уведомления не приходят.', 'הבחירה היא רק שלך, כל אחד בוחר לעצמו. על פעולות שלך לא נשלחת אליך התראה.', 'This is only for you; the others choose for themselves. You get no notification about your own actions.'),
  nobody: l('никто не включил уведомления', 'אף אחד לא הפעיל התראות', 'nobody has notifications turned on'),
  unsupported: l('Это устройство не поддерживает уведомления (на iPhone — только из приложения на экране «Домой»).', 'המכשיר לא תומך בהתראות (באייפון — רק מהאפליקציה במסך הבית).', 'This device does not support notifications (on iPhone: only from the home-screen app).'),
};
const AUTO = [
  [l('Тренерам', 'למאמנים', 'Trainers'), l('урок добавлен / изменён / отменён, ответы на запросы, изменения групповых занятий, напоминание перед уроком', 'שיעור נוסף / שונה / בוטל, תשובות לבקשות, שינויים בשיעורי קבוצה, תזכורת לפני שיעור', 'a lesson added / changed / cancelled, answers to requests, group class changes, a reminder before a lesson')],
  [l('Семьям', 'למשפחות', 'Families'), l('изменения расписания, приветствие после одобрения, платёж получен, документы (по воскресеньям), напоминание об уроке, напоминания о долге, дни рождения, мастер-классы', 'שינויי לוח זמנים, ברכה אחרי אישור, תשלום התקבל, מסמכים (בימי ראשון), תזכורת לשיעור, תזכורות חוב, ימי הולדת, מאסטר קלאסים', 'schedule changes, welcome on approval, payment received, documents (Sundays), a lesson reminder, debt reminders, birthdays, master classes')],
  [l('Всем', 'לכולם', 'Everyone'), l('праздничные поздравления', 'ברכות חג', 'holiday greetings')],
  [l('Персоналу', 'לצוות', 'Staff'), l('новая семья ждёт, запросы и уроки тренеров, онлайн-записи, оплаты, отмены и возвраты, вопросы по документам, сводки в 9:00 и 21:00', 'משפחה חדשה ממתינה, בקשות ושיעורים של מאמנים, הרשמות אונליין, תשלומים, ביטולים והחזרים, שאלות על מסמכים, סיכומים ב-9:00 וב-21:00', 'a new family waiting, trainers’ requests and lessons, online sign-ups, payments, cancellations and refunds, questions about forms, summaries at 9:00 and 21:00')],
] as const;
// The kinds of staff notification; an unticked one is kept in profiles.push_off.
const KINDS = [
  ['signups', l('Записи на мастер-классы', 'הרשמות למאסטר קלאסים', 'Sign-ups to master classes')],
  ['payments', l('Оплаты, отмены и возвраты', 'תשלומים, ביטולים והחזרים', 'Payments, cancellations and refunds')],
  ['families', l('Новые семьи и вопросы по документам', 'משפחות חדשות ושאלות על מסמכים', 'New families and questions about documents')],
  ['trainers', l('Уроки и запросы тренеров', 'שיעורים ובקשות של מאמנים', "Trainers' lessons and requests")],
  ['digest', l('Сводка утром и вечером', 'סיכום בבוקר ובערב', 'Morning and evening summary')],
] as const;
const LANG_NAME = { he: 'עברית', ru: 'русский', en: 'English' } as const;
const SITE = 'https://etude.ristar.co';
const cap = (x: string, n: number) => (x.length > n ? `${x.slice(0, n - 1)}…` : x);

export async function broadcastView() {
  const [groups, programs, trainers, logRows, remind, mine] = await Promise.all([
    get<Row[]>(db!.from('groups').select('id, name').eq('archived', false).order('name')),
    get<Row[]>(db!.from('programs').select('id, name').eq('archived', false).order('sort')),
    get<Row[]>(db!.from('trainers').select('id, full_name').eq('archived', false).order('full_name')),
    get<Row[]>(db!.from('push_log').select('id, at, title, body, sent, note, answer').order('id', { ascending: false }).limit(50)),
    get<Row[]>(db!.from('settings').select('value').eq('id', 'lesson_reminder_minutes')),
    get<Row>(db!.from('profiles').select('id, push_off').eq('id', state.me!.id).single()),
  ]);
  const feed: { news: Row[]; notice: Row } | null = await fetch('/data/news.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const lang = getLang();

  // ---- a) the message ----
  const audience = select([
    ['everyone', tr(S.everyone)], ['families', tr(S.families)], ['group', tr(S.group)],
    ['program', tr(S.program)], ['trainers', tr(S.trainers)], ['trainer', tr(S.trainer)],
  ], 'everyone', () => drawRef());
  const lists: Record<string, Row[]> = { group: groups, program: programs, trainer: trainers };
  const refBox = h('span', {});
  let ref = h('select', {});
  const drawRef = () => {
    const rows = lists[audience.value];
    ref = h('select', { ariaLabel: tr(S.to) }, h('option', { value: '', textContent: tr(S.choose) }), ...(rows ?? []).map((r) => h('option', { value: r.id, textContent: r.name ?? r.full_name })));
    refBox.replaceChildren(...(rows ? [ref] : []));
  };
  const pairs = (['he', 'ru', 'en'] as const).map((lg) => {
    const dir = lg === 'he' ? 'rtl' : 'ltr';
    const head = h('input', { type: 'text', maxLength: 100, placeholder: tr(S.head), lang: lg, dir });
    const text = h('textarea', { rows: 3, maxLength: 1000, placeholder: tr(S.body), lang: lg, dir });
    return { lg, head, text, node: h('fieldset', { className: 'lang-pair' }, h('legend', { textContent: LANG_NAME[lg] }), head, text) };
  });
  let url = '';
  const urlBox = h('p', { className: 'muted' });
  const setUrl = (u: string) => {
    url = u;
    urlBox.hidden = !u;
    urlBox.replaceChildren(`${tr(S.link)}: `, ltr(u), ' ', h('button', { type: 'button', textContent: '×', ariaLabel: 'x', onclick: () => setUrl('') }));
  };
  setUrl('');
  const send = h('button', { type: 'button', className: 'primary', textContent: tr(S.send), onclick: async () => {
    const a = audience.value;
    const msg = Object.fromEntries(pairs.map((p) => [p.lg, [p.head.value.trim(), p.text.value.trim()]]));
    if (!pairs.some((p) => p.head.value.trim() && p.text.value.trim())) return flash(`${tr(S.head)} / ${tr(S.body)}`, true);
    if (lists[a] && !ref.value) return flash(tr(S.choose), true);
    if ((a === 'everyone' || a === 'families') && !confirm(tr(S.sure))) return;
    send.disabled = true;
    try {
      const n = await get<number>(db!.rpc('staff_broadcast', { audience: a, ref: lists[a] ? ref.value : null, msg, url: url || null }));
      flash(n < 0 ? tr(S.sentAll) : tr(S.sent).replace('{n}', String(n)));
      pairs.forEach((p) => { p.head.value = ''; p.text.value = ''; });
      setUrl('');
      nav.refresh();
    } finally {
      send.disabled = false;
    }
  } });
  drawRef();
  const form = h('section', { className: 'card', id: 'broadcastForm' }, h('h2', { textContent: tr(S.title) }),
    h('div', { className: 'row' }, field(tr(S.to), audience), refBox),
    h('p', { className: 'muted', textContent: tr(S.hint) }),
    ...pairs.map((p) => p.node), urlBox, h('div', {}, send));

  // ---- b) news ----
  const fill = (title: Row, lead: Row, to: string) => {
    audience.value = 'everyone';
    drawRef();
    pairs.forEach((p) => { p.head.value = cap(title[p.lg] ?? '', 100); p.text.value = cap(lead[p.lg] ?? '', 1000); });
    setUrl(to);
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const line = (label: string, title: Row, lead: Row, to: string) => h('li', {},
    h('span', {}, label, ' ', h('strong', { textContent: title[lang] || title.he || '' })),
    h('button', { type: 'button', textContent: tr(S.tell), onclick: () => fill(title, lead, to) }));
  const newsCard = h('section', { className: 'card' }, h('h2', { textContent: tr(S.news) }),
    !feed ? h('p', { className: 'muted', textContent: tr(S.noNews) }) : h('ul', { className: 'money-list' },
      ...(feed.notice.active ? [line(tr(S.noticeLabel), feed.notice.title, feed.notice.lead, `${SITE}/student/#notice`)] : []),
      ...feed.news.slice(0, 10).map((n) => line(`${n.date}`, n.title, n.lead, `${SITE}/student/#news/${n.id}`))));

  // ---- c) automatic ----
  const minutes = number(remind[0]?.value ?? 120, async (v, el) => {
    if (v == null) return void (el.value = String(remind[0]?.value ?? 120));
    await ok(db!.from('settings').upsert({ id: 'lesson_reminder_minutes', value: v }));
  }, { ariaLabel: tr(S.remind) });
  const autoCard = h('section', { className: 'card' }, h('h2', { textContent: tr(S.auto) }),
    h('p', { className: 'muted', textContent: tr(S.autoHint) }),
    h('ul', {}, ...AUTO.map(([who, what]) => h('li', {}, h('strong', { textContent: `${pick(who, lang)}: ` }), pick(what, lang)))),
    field(tr(S.remind), minutes));

  // ---- this device ----
  const deviceBox = h('p', { className: 'muted' });
  pushStatus().then((st) => {
    if (st === 'off') deviceBox.replaceChildren(h('button', { type: 'button', textContent: tr(S.turnOn), onclick: async () => { await pushEnable(); nav.refresh(); } }));
    else deviceBox.textContent = tr(S[st]);
    if (st !== 'on') return;
    const test = h('button', { type: 'button', textContent: tr(S.sendTest), onclick: () => once(test, async () => {
      await get(db!.rpc('push_test'));
      flash(tr(S.tested));
    }) });
    deviceBox.after(h('div', {}, test));
  });
  const boxes = KINDS.map(([kind, label]) => {
    const box = h('input', { type: 'checkbox', checked: !mine.push_off.includes(kind) });
    box.onchange = async () => {
      const push_off = boxes.filter((b) => !b.box.checked).map((b) => b.kind);
      if (!(await ok(db!.from('profiles').update({ push_off }).eq('id', mine.id)))) box.checked = !box.checked;
    };
    return { kind, box, node: tick(tr(label), box) };
  });
  const deviceCard = h('section', { className: 'card' }, h('h2', { textContent: tr(S.device) }), deviceBox,
    h('h3', { textContent: tr(S.myKinds) }),
    h('p', { className: 'muted', textContent: tr(S.myKindsHint) }),
    h('div', { className: 'kinds' }, ...boxes.map((b) => b.node)));

  // ---- d) sent ----
  const date = (x: string) => new Date(x).toLocaleString('en-GB', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
  const logCard = h('section', { className: 'card' }, h('h2', { textContent: tr(S.log) }),
    logRows.length === 0 ? h('p', { className: 'muted', textContent: tr(S.empty) }) :
    h('table', {},
      h('thead', {}, h('tr', {}, ...[S.when, S.what, S.target, S.status].map((x) => h('th', { textContent: tr(x) })))),
      h('tbody', {}, ...logRows.map((p) => h('tr', {},
        h('td', {}, ltr(date(p.at))),
        h('td', {}, h('strong', { textContent: p.title }), ` — ${p.body}`),
        h('td', { textContent: String(p.note ?? '').replace(/^(students|trainers|crm): /, '') }),
        h('td', {}, h('div', {}, h('span', { className: `pill ${p.sent ? 'done' : 'none'}`, textContent: tr(p.sent ? S.yes : S.no) }),
          !p.sent && p.answer ? h('div', {}, h('small', { textContent: p.answer === 'nobody' ? tr(S.nobody) : p.answer })) : null)))))));

  return h('div', { className: 'stack' }, deviceCard, form, newsCard, autoCard, logCard);
}
