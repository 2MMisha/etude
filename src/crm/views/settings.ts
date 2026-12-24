// Settings: the price list (programmes at 1–3 classes a week, unlimited,
// one-time entry, private lessons, rentals), the groups and the discount sizes.
import { t, getLang } from '../i18n';
import { pick, type L } from '../forms';
import { WEEKDAY } from './schedule';
import { tillButton } from './payments';
import { servicesSettings } from './services';
import { db, h, get, ok, nav, input, number, checkbox, select, field, tick, sureButton, flash, type Row, discountField, ico, once, refreshWhenIdle } from '../ui';

const PER_WEEK = [1, 2, 3];

/** Settings cards the person opened, kept across redraws. */
const OPEN = new Set<string>();

export async function settingsView() {
  const [programs, prices, groups, settings, trainers, rates, slots, profiles] = await Promise.all([
    get<Row[]>(db!.from('programs').select('*').order('sort').order('name')),
    get<Row[]>(db!.from('prices').select('*').order('sort').order('label')),
    get<Row[]>(db!.from('groups').select('*').order('name')),
    get<Row[]>(db!.from('settings').select('*')),
    get<Row[]>(db!.from('trainers').select('*').order('full_name')),
    get<Row[]>(db!.from('trainer_rates').select('*').order('minutes')),
    get<Row[]>(db!.from('group_slots').select('*').order('weekday').order('start_time')),
    get<Row[]>(db!.from('profiles').select('id, email, roles')),
  ]);
  const set = (table: string, id: string, patch: Row) => ok(db!.from(table).update(patch).eq('id', id));
  /** After a button that adds or removes a row: redraw. */
  const then = (p: Promise<boolean>) => p.then((done) => (done ? nav.refresh() : undefined));
  /** After a changed field: redraw once nothing is being typed. */
  const changed = (p: Promise<boolean>) => p.then((done) => { if (done) refreshWhenIdle(); });
  /** An add button or form: a second tap while it is saving does nothing. */
  const add = (button: EventTarget | null, insert: () => Promise<boolean>) => once(button as HTMLButtonElement, () => then(insert()));

  /** A price cell: typing a number saves it, clearing it removes the row. */
  const priceCell = (existing: Row | undefined, values: Row, label: string) =>
    // `existing` is kept up to date here: the redraw may wait while the next cell is being typed in.
    number(existing?.amount, async (v) => {
      if (v == null) {
        if (existing && (await ok(db!.from('prices').delete().eq('id', existing.id)))) { existing = undefined; refreshWhenIdle(); }
      } else if (existing) changed(set('prices', existing.id, { amount: v }));
      else {
        const call = await db!.from('prices').insert({ ...values, amount: v }).select('id').single();
        if (await ok(Promise.resolve(call))) { existing = call.data!; refreshWhenIdle(); }
      }
    }, { ariaLabel: label });

  const newProgram = h('input', { type: 'text', placeholder: t('name'), required: true });
  const programForm = h('form', { className: 'row' }, newProgram, h('button', { type: 'submit', textContent: t('addProgramme') }));
  programForm.onsubmit = (e) => {
    e.preventDefault();
    add(e.submitter, () => ok(db!.from('programs').insert({ name: newProgram.value.trim(), sort: programs.length })));
  };

  const programmes = h('section', { className: 'card' },
    h('h2', { textContent: t('programmes') }),
    h('p', { className: 'muted', textContent: `${t('priceHint')} ${t('historyHint')}` }),
    h('div', { className: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, t('name')), h('th', {}, t('minutes')), ...PER_WEEK.map((n) => h('th', {}, `${n}× ${t('perWeek')}`)), h('th', {}, t('archived')), h('th'))),
      h('tbody', {}, ...programs.map((p) => h('tr', { className: p.archived ? 'off' : '' },
        h('td', {}, input(p.name, (v, el) => (v ? set('programs', p.id, { name: v }) : (el.value = p.name)), { ariaLabel: t('name') })),
        h('td', {}, number(p.minutes, (v, el) => (v ? set('programs', p.id, { minutes: v }) : (el.value = p.minutes)), { ariaLabel: t('minutes'), inputMode: 'numeric' })),
        ...PER_WEEK.map((n) => h('td', {}, priceCell(prices.find((x) => x.program_id === p.id && x.per_week === n), { kind: 'group', program_id: p.id, per_week: n }, `${p.name} ${n}×`))),
        h('td', {}, checkbox(p.archived, (v) => changed(set('programs', p.id, { archived: v })), { ariaLabel: t('archived') }))
        , h('td', { className: 'actions' }, sureButton('×', () => then(ok(db!.from('programs').delete().eq('id', p.id))), { title: t('del'), ariaLabel: t('del') }))
      )))
    )),
    programForm
  );

  /** Labelled price rows (private lessons, rentals): edit, remove, add. */
  const labelled = (kind: string, title: string) => {
    const label = h('input', { type: 'text', placeholder: t('label'), required: true });
    const amount = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', placeholder: '₪', required: true });
    const form = h('form', { className: 'row' }, label, amount, h('button', { type: 'submit', textContent: t('add') }));
    form.onsubmit = (e) => {
      e.preventDefault();
      add(e.submitter, () => ok(db!.from('prices').insert({ kind, label: label.value.trim(), amount: Number(amount.value) })));
    };
    return h('div', {},
      h('h3', { textContent: title }),
      ...prices.filter((x) => x.kind === kind).map((x) => h('div', { className: 'row' },
        input(x.label, (v, el) => (v ? set('prices', x.id, { label: v }) : (el.value = x.label)), { ariaLabel: t('label') }),
        number(x.amount, (v, el) => (v == null ? (el.value = x.amount) : set('prices', x.id, { amount: v })), { ariaLabel: t('amount') }),
        sureButton('×', () => then(ok(db!.from('prices').delete().eq('id', x.id))), { title: t('del'), ariaLabel: t('del') })
      )),
      form
    );
  };
  const single = (kind: string, title: string) =>
    h('label', { className: 'row' }, h('span', { className: 'grow' }, title), priceCell(prices.find((x) => x.kind === kind), { kind }, title));

  const others = h('section', { className: 'card' },
    h('h2', { textContent: t('otherPrices') }),
    single('unlimited', `${t('unlimited')}, ${t('perMonth')}`),
    single('entry', t('oneTimeEntry')),
    labelled('rental', t('rentals'))
  );

  const programOptions = programs.filter((p) => !p.archived).map((p): [string, string] => [p.id, p.name]);
  const groupName = h('input', { type: 'text', placeholder: t('name'), required: true });
  const groupProgram = select(programOptions, '', () => {});
  const groupForm = h('form', { className: 'row' }, groupName, groupProgram, h('button', { type: 'submit', textContent: t('add') }));
  groupForm.onsubmit = (e) => {
    e.preventDefault();
    add(e.submitter, () => ok(db!.from('groups').insert({ name: groupName.value.trim(), program_id: groupProgram.value })));
  };
  // Words for the groups table, in the three languages.
  const gsay = (ru: string, he: string, en: string) => pick({ ru, he, en }, getLang());
  const groupsCard = h('section', { className: 'card' },
    h('h2', { textContent: t('groupsTitle') }),
    h('p', { className: 'muted', textContent: gsay('«Раз в неделю» — сколько раз в неделю считается новый ученик группы (от этого цена). «Включает группы» — для общей группы: её ученики ходят и на занятия этих групп (например, Ballroom ЛА+СТ включает Latin и Standard).', '"פעמים בשבוע" — כמה פעמים בשבוע נחשב/ת תלמיד/ה חדש/ה בקבוצה (המחיר נגזר מזה). "כולל קבוצות" — לקבוצה משולבת: התלמידים שלה משתתפים גם בשיעורים של הקבוצות האלה (למשל Ballroom LA+ST כולל Latin ו-Standard).', '"Times a week": how many classes a week a new student of the group counts as (the price follows). "Includes groups": for a combined group, its students also attend these groups\u2019 classes (e.g. Ballroom LA+ST includes Latin and Standard).') }),
    h('div', { className: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, t('name')), h('th', {}, t('programme')), h('th', {}, gsay('Раз в неделю', 'פעמים בשבוע', 'Times a week')), h('th', {}, gsay('Включает группы', 'כולל קבוצות', 'Includes groups')), h('th', {}, t('archived')), h('th'))),
      h('tbody', {}, ...groups.map((g) => h('tr', { className: g.archived ? 'off' : '' },
        h('td', {}, input(g.name, (v, el) => (v ? set('groups', g.id, { name: v }) : (el.value = g.name)), { ariaLabel: t('name') })),
        h('td', {}, select(programs.map((p): [string, string] => [p.id, p.name]), g.program_id, (v) => set('groups', g.id, { program_id: v }), { ariaLabel: t('programme') })),
        // How many classes a week a new student of this group counts as (the price comes from it).
        h('td', {}, number(g.per_week_default, (v) => set('groups', g.id, { per_week_default: v ? Math.min(7, Math.round(v)) : null }), { max: 7, inputMode: 'numeric', ariaLabel: gsay('Раз в неделю', 'פעמים בשבוע', 'Times a week') })),
        // A combined group: its students also attend these groups' classes (Ballroom LA+ST = Latin + Standard).
        h('td', {}, h('div', { className: 'chips' }, ...groups.filter((x) => x.id !== g.id && !x.archived && x.program_id === g.program_id).map((x) => {
          const on = (g.includes ?? []).includes(x.id);
          return h('button', { type: 'button', textContent: x.name, ariaPressed: String(on), onclick: () =>
            then(set('groups', g.id, { includes: on ? g.includes.filter((y: string) => y !== x.id) : [...(g.includes ?? []), x.id] })) });
        }))),
        h('td', {}, checkbox(g.archived, (v) => changed(set('groups', g.id, { archived: v })), { ariaLabel: t('archived') }))
        , h('td', { className: 'actions' }, sureButton('×', () => then(ok(db!.from('groups').delete().eq('id', g.id))), { title: t('del'), ariaLabel: t('del') }))
      )))
    )),
    programOptions.length > 0 && groupForm
  );

  // Each in percent or in shekels a month: two settings, the unused one 0.
  const pct = (key: string, title: string) => {
    const val = (id: string) => Number(settings.find((x) => x.id === id)?.value ?? 0);
    return h('div', { className: 'row' }, h('span', { className: 'grow' }, title),
      discountField(val(`${key}_pct`), val(`${key}_ils`), (p, i) => ok(db!.from('settings').upsert([{ id: `${key}_pct`, value: p }, { id: `${key}_ils`, value: i }])), { ariaLabel: title }));
  };
  const discounts = h('section', { className: 'card' },
    h('h2', { textContent: t('discountsTitle') }),
    pct('second_child', t('secondChild')),
    pct('full_year', t('fullYear'))
  );

  // Printed at the top of every payment confirmation.
  const biz: Row = settings.find((x) => x.id === 'business')?.value ?? {};
  const bizField = (key: string, label: string, props: Record<string, unknown> = {}) =>
    field(label, input(biz[key], (v) => { biz[key] = v; ok(db!.from('settings').upsert({ id: 'business', value: biz })); }, props));
  const business = h('section', { className: 'card' },
    h('h2', { textContent: t('business') }),
    h('div', { className: 'grid' }, bizField('name', t('name')), bizField('address', t('address')), bizField('phone', t('phone'), { type: 'tel' }), bizField('number', t('bizNumber'), { inputMode: 'numeric' })),
    // A test receipt for the 58 mm printer: Hebrew, Russian and English lines, nothing real.
    tillButton(() => ({
      L: getLang() as 'he' | 'ru' | 'en', biz, title: `${t('rcTitle')} № 0`, voided: '',
      when: new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      facts: [[t('rcFrom'), 'בדיקה · Проверка · Test'], [t('method'), 'Bit']],
      lines: [['שיעור ניסיון · Пробный урок', '1 ₪'], ['Test line ABC 123', '1 ₪']], total: [t('total'), '2 ₪'],
      words: { businessNo: t('businessNo'), signature: t('rcSignature'), thanks: t('rcThanks') },
    }), 'etude-test.bin', 'tillTest')
  );

  // Each trainer: the lesson lengths they give, what the client pays and what the trainer gets.
  const KINDS: [string, string][] = [['percent', t('percentKind')], ['fixed', t('fixedKind')]];
  const trainerBlock = (x: Row) => {
    const minutes = h('input', { type: 'number', inputMode: 'numeric', min: 1, className: 'num', placeholder: t('minutes'), ariaLabel: t('minutes') });
    const price = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', placeholder: t('price'), ariaLabel: t('price') });
    const pay = h('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', className: 'num', value: 100, ariaLabel: t('trainerGets') });
    const kind = select(KINDS, 'percent', () => {}, { ariaLabel: t('trainerGets') });
    return h('div', { className: `stack block${x.archived ? ' off' : ''}` },
      h('div', { className: 'row' },
        input(x.full_name, (v, el) => (v ? set('trainers', x.id, { full_name: v }) : (el.value = x.full_name)), { ariaLabel: t('name') }),
        // The login this trainer signs in with in the trainers' app (an account that has the Trainer role).
        select([['', `— ${t('login')} —`], ...profiles.filter((p) => p.roles.includes('trainer')).map((p): [string, string] => [p.id, p.email])], x.user_id ?? '', (v) => set('trainers', x.id, { user_id: v || null }), { ariaLabel: t('login') }),
        h('label', { className: 'tick' }, checkbox(x.archived, (v) => changed(set('trainers', x.id, { archived: v }))), t('archived')),
        sureButton('×', () => then(ok(db!.from('trainers').delete().eq('id', x.id))), { title: t('del'), ariaLabel: t('del') })
      ),
      h('div', { className: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, t('minutes')), h('th', {}, t('price')), h('th', { colSpan: 2 }, t('trainerGets')), h('th'))),
        h('tbody', {},
          ...rates.filter((r) => r.trainer_id === x.id).map((r) => r.minutes === 90 && rates.some((q) => q.trainer_id === x.id && q.minutes === 45)
            // Kept by the database as two 45-minute lessons; changes follow the 45-minute row.
            ? h('tr', {}, h('td', {}, '90'), h('td', {}, String(Number(r.price))), h('td', {}, String(Number(r.pay_value))), h('td', {}, KINDS.find((k) => k[0] === r.pay_kind)?.[1] ?? ''), h('td', { className: 'muted' }, '= 2 × 45'))
            : h('tr', {},
            h('td', {}, String(r.minutes)),
            h('td', {}, number(r.price, (v, el) => (v == null ? (el.value = r.price) : set('trainer_rates', r.id, { price: v })), { ariaLabel: t('price') })),
            h('td', {}, number(r.pay_value, (v, el) => (v == null ? (el.value = r.pay_value) : set('trainer_rates', r.id, { pay_value: v })), { ariaLabel: t('trainerGets') })),
            h('td', {}, select(KINDS, r.pay_kind, (v) => set('trainer_rates', r.id, { pay_kind: v }), { ariaLabel: t('trainerGets') })),
            h('td', { className: 'actions' }, sureButton('×', () => then(ok(db!.from('trainer_rates').delete().eq('id', r.id))), { title: t('del'), ariaLabel: t('del') }))
          )),
          h('tr', {}, h('td', {}, minutes), h('td', {}, price), h('td', {}, pay), h('td', {}, kind),
            h('td', { className: 'actions' }, h('button', { type: 'button', textContent: t('addRate'), onclick: (ev: Event) => {
              if (!(Number(minutes.value) > 0) || price.value === '') return;
              add(ev.currentTarget, () => ok(db!.from('trainer_rates').insert({ trainer_id: x.id, minutes: Number(minutes.value), price: Number(price.value), pay_kind: kind.value, pay_value: Number(pay.value) || 0 })));
            } }))
          )
        )
      ))
    );
  };
  const newTrainer = h('input', { type: 'text', placeholder: t('name'), required: true });
  const trainerForm = h('form', { className: 'row' }, newTrainer, h('button', { type: 'submit', textContent: t('addTrainer') }));
  trainerForm.onsubmit = (e) => {
    e.preventDefault();
    add(e.submitter, () => ok(db!.from('trainers').insert({ full_name: newTrainer.value.trim() })));
  };
  const trainersCard = h('section', { className: 'card' },
    h('h2', { textContent: t('ratesTitle') }),
    h('p', { className: 'muted', textContent: `${t('ratesHint')} ${t('loginHint')}` }),
    ...trainers.map(trainerBlock),
    trainerForm
  );

  // When each group meets: these rows are the group classes on the weekly schedule table.
  const halls: string[] = settings.find((x) => x.id === 'halls')?.value ?? [];
  const dayOptions = [0, 1, 2, 3, 4, 5, 6].map((n): [string, string] => [String(n), WEEKDAY(n)]);
  const hallOptions: [string, string][] = [['', '—'], ...halls.map((x): [string, string] => [x, x])];
  const trainerOptions: [string, string][] = [['', '—'], ...trainers.filter((x) => !x.archived).map((x): [string, string] => [x.id, x.full_name])];
  const liveGroups = groups.filter((g) => !g.archived);
  const slotGroup = select(liveGroups.map((g): [string, string] => [g.id, g.name]), '', (v) => {
    const g = groups.find((x) => x.id === v);
    slotMinutes.value = String(programs.find((p) => p.id === g?.program_id)?.minutes ?? 60);
  }, { ariaLabel: t('groupsTitle') });
  const slotDay = select(dayOptions, '0', () => {}, { ariaLabel: t('weekday') });
  const slotTime = h('input', { type: 'time', step: 300, required: true, ariaLabel: t('time') });
  const slotMinutes = h('input', { type: 'number', inputMode: 'numeric', min: 1, className: 'num', ariaLabel: t('minutes'), value: programs.find((p) => p.id === liveGroups[0]?.program_id)?.minutes ?? 60 });
  const slotHall = select(hallOptions, halls[0] ?? '', () => {}, { ariaLabel: t('hall') });
  const slotTrainer = select(trainerOptions, '', () => {}, { ariaLabel: t('trainer') });
  const slotsCard = h('section', { className: 'card' },
    h('h2', { textContent: t('slotsTitle') }),
    h('div', { className: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, ...[t('groupsTitle'), t('weekday'), t('time'), t('minutes'), t('hall'), t('trainer'), ''].map((x) => h('th', {}, x)))),
      h('tbody', {},
        ...slots.map((x) => h('tr', { className: groups.find((g) => g.id === x.group_id)?.archived ? 'off' : '' },
          h('td', {}, groups.find((g) => g.id === x.group_id)?.name ?? '?'),
          h('td', {}, select(dayOptions, String(x.weekday), (v) => changed(set('group_slots', x.id, { weekday: Number(v) })), { ariaLabel: t('weekday') })),
          h('td', {}, h('input', { type: 'time', step: 300, value: x.start_time.slice(0, 5), ariaLabel: t('time'), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value; if (v) changed(set('group_slots', x.id, { start_time: v })); } })),
          h('td', {}, number(x.minutes, (v, el) => (v ? set('group_slots', x.id, { minutes: v }) : (el.value = x.minutes)), { ariaLabel: t('minutes'), inputMode: 'numeric' })),
          h('td', {}, select(hallOptions, x.hall, (v) => set('group_slots', x.id, { hall: v }), { ariaLabel: t('hall') })),
          h('td', {}, select(trainerOptions, x.trainer_id ?? '', (v) => set('group_slots', x.id, { trainer_id: v || null }), { ariaLabel: t('trainer') })),
          h('td', { className: 'actions' }, sureButton('×', () => then(ok(db!.from('group_slots').delete().eq('id', x.id))), { title: t('del'), ariaLabel: t('del') }))
        )),
        liveGroups.length > 0 && h('tr', {}, h('td', {}, slotGroup), h('td', {}, slotDay), h('td', {}, slotTime), h('td', {}, slotMinutes), h('td', {}, slotHall), h('td', {}, slotTrainer),
          h('td', { className: 'actions' }, h('button', { type: 'button', textContent: t('addSlot'), onclick: (ev: Event) => {
            if (!slotTime.value || !(Number(slotMinutes.value) > 0)) return;
            add(ev.currentTarget, () => ok(db!.from('group_slots').insert({ group_id: slotGroup.value, weekday: Number(slotDay.value), start_time: slotTime.value, minutes: Number(slotMinutes.value), hall: slotHall.value, trainer_id: slotTrainer.value || null })));
          } }))
        )
      )
    ))
  );

  // The documents families open when they register (/family/): one file each, in the public "docs" bucket.
  const L3 = (ru: string, he: string, en: string): L => ({ ru, he, en });
  const say = (ru: string, he: string, en: string) => pick(L3(ru, he, en), getLang());
  const DOCS: [string, string][] = [
    ['doc_offer', say('Договор публичной оферты', 'חוזה ההצעה לציבור', 'Public offer agreement')],
    ['doc_provider', say('Сведения об Исполнителе (карточка Исполнителя)', 'פרטי נותן השירות', 'Provider details')],
    ['doc_prices', say('Стоимость занятий (показывается в Приложении №1)', 'מחירי השיעורים (מוצג בנספח 1)', 'Prices (shown in appendix 1)')],
    ['doc_privacy', say('Уведомление о конфиденциальности (файл, в дополнение к тексту в Приложении №6)', 'הודעת פרטיות (קובץ, בנוסף לטקסט בנספח 6)', 'Privacy notice (a file, in addition to the text in appendix 6)')],
  ];
  const docRow = ([id, label]: [string, string]) => {
    const now = settings.find((x) => x.id === id)?.value;
    const file = now && typeof now === 'object' ? (now as { url: string; name: string }) : null;
    const pickFile = h('input', { type: 'file', accept: '.pdf,.doc,.docx,.png,.jpg,.jpeg', ariaLabel: label });
    pickFile.onchange = async () => {
      const f = pickFile.files?.[0];
      if (!f) return;
      // A new name each time, so a family never sees an old copy from its browser's cache.
      const path = `${id}/${Date.now()}.${(f.name.split('.').pop() ?? 'pdf').toLowerCase()}`;
      const up = await db!.storage.from('docs').upload(path, f, { contentType: f.type });
      if (up.error) return flash(up.error.message, true);
      const url = db!.storage.from('docs').getPublicUrl(path).data.publicUrl;
      if (await ok(db!.from('settings').upsert({ id, value: { url, name: f.name, path } }))) {
        if (file && (now as Row).path) await db!.storage.from('docs').remove([(now as Row).path]);
        refreshWhenIdle();
      }
    };
    return h('div', { className: 'block stack' },
      h('strong', { textContent: label }),
      file
        ? h('div', { className: 'row' }, h('a', { href: file.url, target: '_blank', rel: 'noopener' }, ico('file'), ` ${file.name}`),
            sureButton(t('remove'), async () => {
              if ((now as Row).path) await db!.storage.from('docs').remove([(now as Row).path]);
              if (await ok(db!.from('settings').upsert({ id, value: '' }))) nav.refresh();
            }))
        : h('p', { className: 'muted', textContent: say('Файл не загружен — семьи видят «ещё не опубликован».', 'לא הועלה קובץ — המשפחות רואות "עדיין לא פורסם".', 'No file yet — families see "not published yet".') }),
      field(file ? say('Заменить файл', 'החלפת הקובץ', 'Replace the file') : say('Загрузить файл', 'העלאת קובץ', 'Upload a file'), pickFile)
    );
  };
  const docs = h('section', { className: 'card' },
    h('h2', { textContent: say('Документы для регистрации семей', 'מסמכים לרישום משפחות', 'Documents for family registration') }),
    h('p', { className: 'muted', textContent: say('Файлы (PDF, Word или фото, до 10 МБ), которые семьи открывают на странице регистрации.', 'קבצים (PDF, וורד או תמונה, עד 10MB) שהמשפחות פותחות בדף ההרשמה.', 'Files (PDF, Word or a photo, up to 10 MB) that families open on the registration page.') }),
    ...DOCS.map(docRow),
    h('p', { className: 'muted' }, say('Ссылка на регистрацию для всех семей: ', 'קישור ההרשמה לכל המשפחות: ', 'Registration link for every family: '), h('bdi', { dir: 'ltr', textContent: `${location.origin}/student/family/` }))
  );

  // The HOBBY contract: the dates and prices of each variant and the bank details printed on it.
  // A sent HOBBY form keeps what was here that day (submit_student_form adds _terms); changes count from the next one.
  const hc: Row = settings.find((x) => x.id === 'hobby_contract')?.value ?? {};
  const saveHc = () => ok(db!.from('settings').upsert({ id: 'hobby_contract', value: hc }));
  const hcPrice = (k: 'new' | 'continuing', p: 'full' | 'half' | 'single', label: string) =>
    field(label, number(hc[k]?.[p], (v) => { hc[k] = { ...hc[k], [p]: v }; saveHc(); }, { min: 0 }));
  const hcText = (group: string | null, key: string, label: string, props: Record<string, unknown> = {}) =>
    field(label, input(group ? hc[group]?.[key] : hc[key], (v) => { if (group) hc[group] = { ...hc[group], [key]: v }; else hc[key] = v; saveHc(); }, props));
  const PR: ['full' | 'half' | 'single', string][] = [['full', say('Полный месяц (8 занятий), ₪', 'חודש מלא (8 שיעורים), ₪', 'Full month (8 classes), ₪')], ['half', say('Полмесяца (4 занятия), ₪', 'חצי חודש (4 שיעורים), ₪', 'Half month (4 classes), ₪')], ['single', say('Разовое, ₪', 'שיעור בודד, ₪', 'Single class, ₪')]];
  const hobbyCard = h('section', { className: 'card' },
    h('h2', { textContent: say('Договор HOBBY', 'חוזה HOBBY', 'HOBBY contract') }),
    h('p', { className: 'muted', textContent: say('Отправленные формы хранят цены дня отправки: изменения действуют для новых.', 'טפסים שנשלחו שומרים את המחירים של יום השליחה: השינויים חלים על חדשים.', 'Forms already sent keep the prices of the day they were sent: changes apply to new ones.') }),
    // Which prices each group's form shows; a group left empty is not offered in the HOBBY form.
    h('h3', { textContent: say('Группы в форме HOBBY и их цены', 'הקבוצות בטופס HOBBY והמחירים שלהן', 'Groups in the HOBBY form and their prices') }),
    h('div', { className: 'grid' }, ...liveGroups.map((g) => h('div', { className: 'stack' }, field(g.name, select(
      [['', '—'], ['new', say('Цены для новых', 'מחירים לחדשים', 'New participants\' prices')], ['continuing', say('Цены для продолжающих', 'מחירים לממשיכים', 'Continuing prices')]],
      hc.groups?.[g.name] ?? '', (v) => {
        const next = { ...(hc.groups ?? {}) };
        if (v) next[g.name] = v; else delete next[g.name];
        hc.groups = next;
        saveHc().then(refreshWhenIdle);
      })),
      // Couples: the price is per person; the form's text says so.
      hc.groups?.[g.name] && tick(say('цена с человека', 'מחיר לאדם', 'price per person'), checkbox((hc.per_person ?? []).includes(g.name), (v) => {
        hc.per_person = [...(hc.per_person ?? []).filter((x: string) => x !== g.name), ...(v ? [g.name] : [])];
        saveHc();
      }))))),
    h('div', { className: 'grid' }, hcText(null, 'from', say('Действует с', 'בתוקף מ-', 'Valid from'), { type: 'date' }), hcText(null, 'to', say('по', 'עד', 'to'), { type: 'date' })),
    h('h3', { textContent: say('Новые участники', 'משתתפים חדשים', 'New participants') }),
    h('div', { className: 'grid' }, ...PR.map(([p, label]) => hcPrice('new', p, label))),
    h('h3', { textContent: say('Продолжающие с прошлого года', 'ממשיכים משנה קודמת', 'Continuing from last year') }),
    h('div', { className: 'grid' }, ...PR.map(([p, label]) => hcPrice('continuing', p, label))),
    h('h3', { textContent: say('Реквизиты для перевода', 'פרטי העברה בנקאית', 'Bank details') }),
    h('div', { className: 'grid' }, hcText('bank', 'bank', say('Банк', 'בנק', 'Bank')), hcText('bank', 'branch', say('Отделение', 'סניף', 'Branch'), { inputMode: 'numeric' }),
      hcText('bank', 'account', say('№ счёта', 'מס׳ חשבון', 'Account no.'), { inputMode: 'numeric' }), hcText('bank', 'owner', say('Владелец счёта', 'שם בעל החשבון', 'Account holder'))));

  // The rare big cards fold away; which ones were opened is kept while the CRM stays open.
  const fold = (card: HTMLElement, id: string) => {
    const head = card.querySelector('h2')!;
    const box = h('details', { className: 'card fold', id, open: OPEN.has(id) }, h('summary', {}, head));
    box.append(...[...card.childNodes].filter((n) => n !== box.firstChild));
    box.addEventListener('toggle', () => { if (box.open) OPEN.add(id); else OPEN.delete(id); });
    return box;
  };
  const servicesCard = servicesSettings(settings.find((x) => x.id === 'services')?.value);
  const cards: [string, HTMLElement][] = [
    ['set-prices', programmes], ['set-trainers', trainersCard], ['set-other', others], ['set-groups', groupsCard], ['set-slots', slotsCard],
    ['set-discounts', discounts], ['set-services', servicesCard], ['set-school', business], ['set-hobby', fold(hobbyCard, 'set-hobby')], ['set-docs', fold(docs, 'set-docs')],
  ];
  for (const [id, el] of cards) el.id = id;
  // Buttons, not links: the address bar belongs to the CRM's own routing.
  const chips = h('nav', { className: 'chips set-nav', ariaLabel: t('settings') }, ...cards.map(([id, el]) => h('button', {
    type: 'button', className: 'chip', textContent: el.querySelector('h2')?.textContent ?? id,
    onclick: () => { if (el instanceof HTMLDetailsElement) el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  })));
  return h('div', { className: 'stack' }, h('h1', { textContent: t('settings') }), chips, ...cards.map(([, el]) => el));
}
