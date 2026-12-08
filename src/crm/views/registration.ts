// The client page's Registration tab: what the family filled in on /family/.
// Per student: each form's state, every answer by section and question, who
// confirmed it and when, the required answers that are missing, anything the
// family asked the studio to contact them about, and staff comments. For a
// family that registered online and is already in the CRM: join the two.
import { getLang, t } from '../i18n';
import { db, h, get, ok, nav, select, field, checkbox, tick, sureButton, flash, ltr, studentPicker, type Row, nameIn } from '../ui';
import { both, W as CW } from '../contract';
import { FORMS, neededFor, pdfMissing, W, visible, missing, flags, answered, stateOf, dmy, shownAnswer, pick, STUDENT_REL, STATE_WORD, type Ctx, type Form, type L, type Q, type Sent } from '../forms';


const l = (ru: string, he: string, en: string): L => ({ ru, he, en });
const S = {
  paper: l('Анкеты сданы на бумаге', 'הטפסים הוגשו על נייר', 'Forms handed in on paper'),
  paperOn: l('Сданы на бумаге', 'הוגשו על נייר', 'Handed in on paper'),
  paperUndo: l('Отменить «на бумаге»', 'לבטל "על נייר"', 'Undo "on paper"'),
  paperHint: l('Все нужные приложения засчитываются с этой даты на 12 месяцев, как отправленные онлайн.', 'כל הנספחים הדרושים נחשבים כהוגשו מהתאריך הזה ל-12 חודשים, כמו שנשלחו באינטרנט.', 'Every form the student needs counts as sent from this date for 12 months, like one sent online.'),
  pdf: l('Анкета (PDF одним файлом)', 'הטפסים (PDF בקובץ אחד)', 'The forms (one PDF file)'),
  pdfOpen: l('Открыть PDF', 'לפתוח PDF', 'Open the PDF'),
  pdfUpload: l('Загрузить PDF', 'להעלות PDF', 'Upload the PDF'),
  pdfReplace: l('Заменить', 'להחליף', 'Replace'),
  blank: l('🖨 Пустые анкеты для заполнения от руки', '🖨 טפסים ריקים למילוי בכתב יד', '🖨 Blank forms to fill in by hand'),
  hobbyPdf: l('Хобби: приложений нет; договор HOBBY (подписывается по ссылке ученика) или все анкеты одним PDF', 'תחביב: אין נספחים; חוזה HOBBY (נחתם דרך הקישור של התלמיד/ה) או כל הטפסים בקובץ PDF אחד', "Hobby: no appendices; the HOBBY contract (signed from the student's link) or all the forms as one PDF"),
  contractOpen: l('Открыть / PDF', 'פתיחה / PDF', 'Open / PDF'),
  pdfOnly: l('Нужен файл PDF', 'נדרש קובץ PDF', 'A PDF file is needed'),
  title: l('Регистрация', 'רישום', 'Registration'),
  online: l('Семья зарегистрировалась онлайн и ждёт решения: впустить её или нет. Если эта семья уже есть в системе, соедините её с существующим клиентом (это тоже впускает).', 'המשפחה נרשמה באינטרנט וממתינה להחלטה אם לאשר אותה. אם המשפחה כבר קיימת במערכת, אחדו אותה עם הלקוח הקיים (גם זה מאשר).', 'This family registered online and is waiting for a decision: let it in or not. If it is already in the system, join it to the existing client (that lets it in too).'),
  waiting: l('ждёт подтверждения', 'ממתין לאישור', 'waiting for approval'),
  approve: l('Впустить', 'לאשר', 'Let in'),
  refuse: l('Отказать', 'לדחות', 'Refuse'),
  joinTitle: l('Эта семья уже есть в системе?', 'המשפחה כבר קיימת במערכת?', 'Is this family already in the system?'),
  joinHint: l('Сначала для каждого ученика выберите, кто он из уже существующих (если он уже есть), потом соедините семьи. Оплаты и история остаются у существующего клиента, ссылки семьи продолжают работать.', 'קודם בחרו לכל תלמיד/ה מי הוא/היא מבין הקיימים (אם קיים/ת), ואז אחדו את המשפחות. התשלומים וההיסטוריה נשארים אצל הלקוח הקיים, והקישורים של המשפחה ממשיכים לעבוד.', 'First, for each student, choose who they are among those already there (if they are), then join the families. Payments and history stay with the existing client; the family’s links keep working.'),
  joinInto: l('Соединить с клиентом…', 'איחוד עם לקוח…', 'Join with client…'),
  sameAs: l('Тот же ученик, что…', 'אותו/ה תלמיד/ה כמו…', 'Same student as…'),
  noLogin: l('Семья ещё не зарегистрировалась онлайн. Отправьте ей ссылку на регистрацию:', 'המשפחה עוד לא נרשמה באינטרנט. שלחו לה את קישור ההרשמה:', 'This family has not registered online yet. Send them the registration link:'),
  hasLogin: l('Вход семьи', 'כניסת המשפחה', 'Family login'),
  link: l('Ссылка ученика', 'קישור התלמיד/ה', "Student's link"),
  answers: l('Ответы', 'תשובות', 'Answers'),
  needsUpdate: l('Попросить обновить', 'לבקש עדכון', 'Ask to update'),
  clarified: l('Уточнено', 'הובהר', 'Clarified'),
  contact: l('Нужно связаться', 'צריך ליצור קשר', 'Contact needed'),
  notes: l('Комментарии и история обращений', 'הערות והיסטוריית פניות', 'Comments and contact history'),
  addNote: l('Добавить', 'הוספה', 'Add'),
  missingAnswers: l('Не хватает ответов', 'חסרות תשובות', 'Missing answers'),
  adult: l('совершеннолетний', 'בגיר/ה', 'adult'),
  minor: l('несовершеннолетний', 'קטין/ה', 'minor'),
  holder: l('владелец аккаунта', 'בעל/ת החשבון', 'account holder'),
  older: l('Несовершеннолетний ученик старшего возраста', 'תלמיד/ה קטין/ה בוגר/ת', 'Older minor student'),
};
const tr = (x: L) => pick(x, getLang());
export const regWord = (k: keyof typeof S) => tr(S[k]);

const adult = (birth: string | null) => {
  if (!birth) return false;
  const d = new Date(`${birth}T12:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 18);
  return d <= new Date();
};
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });

/** One answer as text, in the screen's language. */
const shown = (q: Q, v: any) => shownAnswer(q, v, getLang());

function answersOf(f: Form, a: Row, c: Ctx, sentAt = '') {
  const signedOn = a._signed_on ?? sentAt.slice(0, 10);
  return h('div', { className: 'stack' }, ...visible(f, a, c).filter(({ qs }) => qs.length).map(({ s, qs }) => h('div', {},
    s.title && h('h4', { textContent: tr(s.title) }),
    h('dl', { className: 'answers' }, ...qs.flatMap((q) => {
      const empty = !answered(q, a[q.id]);
      const required = typeof q.req === 'function' ? q.req(a, c) : !!q.req;
      return [h('dt', { textContent: tr(q.label) }), h('dd', { className: empty && required ? 'need' : '', textContent: empty ? (required ? tr(W.unanswered).replace('{q}', '').trim() : '—') : q.id === f.signer && signedOn ? `${shown(q, a[q.id])} · ${tr(W.signedOn)}: ${dmy(signedOn)}` : shown(q, a[q.id]) })];
    }))
  )));
}

export async function registrationCard(client: Row, students: Row[], everyone: Row[], clients: Row[]) {
  const ids = students.map((s) => s.id);
  const [forms, notes, contracts] = await Promise.all([
    get<Row[]>(db!.from('student_forms').select('*').in('student_id', ids).order('submitted_at', { ascending: false })),
    get<Row[]>(db!.from('student_notes').select('*').in('student_id', ids).order('created_at', { ascending: false })),
    get<Row[]>(db!.from('contracts').select('id, student_id, kind, version, signed_at, studio_signed_at, studio_name').in('student_id', ids).order('signed_at', { ascending: false })),
  ]);
  const familyLink = `${location.origin}/student/family/`;
  const holder = { full_name: client.full_name, full_name_en: client.full_name_en, phone: client.phone, email: client.email, relation: client.relation, address: client.address };

  const top = h('section', { className: 'card' },
    h('div', { className: 'row spread' }, h('h2', { textContent: tr(S.title) }),
      // Everything open, then the browser's print (or save as PDF); menus and buttons are hidden on paper.
      h('button', { type: 'button', className: 'noprint', textContent: `🖨 ${t('printShort')}`, onclick: () => {
        document.querySelectorAll('details').forEach((d) => (d.open = true));
        print();
      } })),
    client.online && h('div', { className: 'stack' },
      h('p', { className: 'warn', textContent: tr(S.online) }),
      h('div', { className: 'row' },
        h('button', { type: 'button', className: 'primary', textContent: tr(S.approve), onclick: async () => { if (await ok(db!.rpc('approve_family', { cid: client.id }))) nav.refresh(); } }),
        sureButton(tr(S.refuse), async () => { if (await ok(db!.rpc('refuse_family', { cid: client.id }))) location.hash = '#/clients'; })),
      h('h3', { textContent: tr(S.joinTitle) }),
      h('p', { className: 'muted', textContent: tr(S.joinHint) }),
      select([['', tr(S.joinInto)], ...clients.filter((c) => c.id !== client.id && !c.user_id).map((c): [string, string] => [c.id, `${nameIn(c)}${c.phone ? ` · ${c.phone}` : ''}`])], '', async (into) => {
        if (!into) return;
        const { error } = await db!.rpc('merge_client', { from_id: client.id, into_id: into });
        if (error) return flash(error.message, true);
        location.hash = `#/client/${into}/reg`;
      })
    ),
    client.user_id
      ? h('p', { className: 'muted' }, `${tr(S.hasLogin)}: `, ltr(client.email))
      : h('div', { className: 'stack' }, h('p', { className: 'muted', textContent: tr(S.noLogin) }), h('input', { type: 'text', readOnly: true, value: familyLink, dir: 'ltr' }))
  );

  const studentBlock = (s: Row) => {
    const isAdult = adult(s.birth_date);
    const needed = neededFor(isAdult, s.kind);
    const hobby = s.kind === 'hobby';
    const c: Ctx = { adult: isAdult, student: s, holder, groups: [], docs: {} };
    const mine = forms.filter((f) => f.student_id === s.id);
    const latest = (code: string) => mine.find((f) => f.form === code); // newest first
    const rel = STUDENT_REL.find(([v]) => v === s.relation)?.[1];
    const link = `${location.origin}/student/family/#/s/${s.form_token}`;

    const rows = FORMS.map((f) => {
      const row = latest(f.code);
      const sent: Sent | undefined = row && { at: row.submitted_at, signed_by: row.signed_by, needs_update: row.needs_update, ask: row.answers?._ask ?? null, clarified: row.clarified };
      const state = stateOf(f.code, needed, sent);
      const onPaper = !!row?.answers?._paper; // handed in on paper: no answers here, the PDF has them
      const holes = row && !onPaper ? missing(f, row.answers, c) : [];
      const asks = row ? flags(f, row.answers, c) : [];
      return h('details', { className: 'block' },
        h('summary', {},
          h('strong', { textContent: `${tr(W.appendix)}${f.num} ` }), tr(f.title), ' ',
          h('span', { className: `pill ${state}`, textContent: tr(STATE_WORD[state]) }),
          holes.length > 0 && h('span', { className: 'pill none', textContent: ` ${tr(S.missingAnswers)}: ${holes.length}` }),
          asks.length > 0 && !row?.clarified && h('span', { className: 'pill ask', textContent: ` ⚠ ${tr(S.contact)}` })
        ),
        row && h('div', { className: 'stack' },
          h('p', { className: 'muted' }, onPaper ? `📄 ${tr(S.paperOn)} · ` : `${tr(W.signedBy)}: ${row.signed_by} · `, ltr(when(row.submitted_at)), mine.filter((x) => x.form === f.code).length > 1 ? ` · ${mine.filter((x) => x.form === f.code).length}×` : ''),
          ...asks.map((x) => h('p', { className: 'warn', textContent: `⚠ ${tr(x)}` })),
          holes.length > 0 && h('p', { className: 'warn', textContent: `${tr(S.missingAnswers)}: ${holes.map((q) => tr(q.label)).join('; ')}` }),
          h('div', { className: 'row' },
            tick(tr(S.needsUpdate), checkbox(row.needs_update, async (v) => { if (await ok(db!.from('student_forms').update({ needs_update: v }).eq('id', row.id))) nav.refresh(); })),
            asks.length > 0 && tick(tr(S.clarified), checkbox(row.clarified, async (v) => { if (await ok(db!.from('student_forms').update({ clarified: v }).eq('id', row.id))) nav.refresh(); }))
          ),
          !onPaper && answersOf(f, row.answers, c, row.submitted_at)
        )
      );
    });

    // Handed in on paper: one button for all the forms (the database files them as sent that day), and the scan as one PDF.
    const paperRows = mine.filter((x) => x.answers?._paper);
    const paperDate = h('input', { type: 'date', value: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date()), ariaLabel: tr(S.paper) });
    const paperBox = h('div', { className: 'row' },
      paperRows.length
        ? h('span', { className: 'grow' }, `📄 ${tr(S.paperOn)}: `, ltr(when(paperRows[0].submitted_at)))
        : h('span', { className: 'grow muted', textContent: tr(S.paperHint) }),
      !paperRows.length && paperDate,
      paperRows.length
        ? sureButton(tr(S.paperUndo), async () => { if (await ok(db!.rpc('forms_on_paper_undo', { sid: s.id }))) nav.refresh(); })
        : h('button', { type: 'button', className: 'primary', textContent: `📄 ${tr(S.paper)}`, onclick: async () => {
            if (await ok(db!.rpc('forms_on_paper', { sid: s.id, d: paperDate.value || null }))) nav.refresh();
          } }));
    const pdfInput = h('input', { type: 'file', accept: 'application/pdf', ariaLabel: tr(S.pdf) });
    pdfInput.onchange = async () => {
      const file = pdfInput.files?.[0];
      if (!file) return;
      if (file.type !== 'application/pdf') return flash(tr(S.pdfOnly), true);
      const path = `${s.id}/${Date.now()}.pdf`;
      const { error } = await db!.storage.from('forms').upload(path, file, { contentType: 'application/pdf' });
      if (error) return flash(error.message, true);
      if (s.forms_pdf) await db!.storage.from('forms').remove([s.forms_pdf]); // the old scan goes
      if (await ok(db!.from('students').update({ forms_pdf: path }).eq('id', s.id))) nav.refresh();
    };
    // The bucket is private: a link that works for five minutes, opened in a tab made before the wait (no pop-up block).
    const openPdf = async () => {
      const w = window.open('', '_blank');
      const { data, error } = await db!.storage.from('forms').createSignedUrl(s.forms_pdf, 300);
      if (error || !data) { w?.close(); return flash(error?.message ?? '?', true); }
      if (w) w.location.href = data.signedUrl; else location.href = data.signedUrl;
    };
    const pdfBox = h('div', { className: 'row' },
      h('span', { className: 'grow' }, tr(S.pdf)),
      s.forms_pdf && h('button', { type: 'button', textContent: `📎 ${tr(S.pdfOpen)}`, onclick: openPdf }),
      h('label', { className: 'btn' }, s.forms_pdf ? tr(S.pdfReplace) : `⬆ ${tr(S.pdfUpload)}`, Object.assign(pdfInput, { hidden: true })),
      s.forms_pdf && sureButton('×', async () => {
        await db!.storage.from('forms').remove([s.forms_pdf]);
        if (await ok(db!.from('students').update({ forms_pdf: '' }).eq('id', s.id))) nav.refresh();
      }, { title: t('del'), ariaLabel: t('del') }));

    const noteBox = h('textarea', { rows: 2 });
    const noteForm = h('form', { className: 'row' }, noteBox, h('button', { type: 'submit', textContent: tr(S.addNote) }));
    noteForm.onsubmit = async (e) => {
      e.preventDefault();
      if (noteBox.value.trim() && (await ok(db!.from('student_notes').insert({ student_id: s.id, body: noteBox.value.trim() })))) nav.refresh();
    };

    return h('section', { className: 'card' },
      h('h2', {}, s.full_name, h('small', { textContent: ` ${s.full_name_en || ''} · ${s.birth_date ?? '?'} · ${tr(isAdult ? S.adult : S.minor)}${s.is_holder ? ` · ${tr(S.holder)}` : rel ? ` · ${tr(rel)}` : ''}` })),
      field(tr(S.link), h('div', { className: 'row' },
        h('input', { type: 'text', readOnly: true, value: link, dir: 'ltr' }),
        h('button', { type: 'button', textContent: '⧉', title: 'Copy', onclick: async () => { await navigator.clipboard?.writeText(link); flash('✓'); } }))),
      client.online && studentPicker(everyone.filter((x) => x.id !== s.id && x.client_id !== client.id), '', async (into) => {
        if (!into) return;
        const { error } = await db!.rpc('merge_student', { from_id: s.id, into_id: into });
        if (error) return flash(error.message, true);
        nav.refresh();
      }, { empty: tr(S.sameAs), ariaLabel: tr(S.sameAs) }),
      hobby && h('p', { className: s.forms_pdf || contracts.some((k) => k.student_id === s.id) ? 'muted' : 'warn', textContent: tr(S.hobbyPdf) }),
      // HOBBY contracts, newest first: open, print, and the studio's signature.
      ...contracts.filter((k) => k.student_id === s.id).map((k) => h('div', { className: 'row' },
        h('span', { className: 'grow' }, h('strong', { textContent: '📝 HOBBY ' }), both(CW[k.kind === 'hobby_new' ? 'new' : 'continuing']), ` · ${k.version} · `, ltr(when(k.signed_at))),
        h('span', { className: `pill ${k.studio_signed_at ? 'done' : 'none'}`, textContent: k.studio_signed_at ? `✓ ${k.studio_name}` : both(CW.waitsStudio) }),
        h('a', { className: 'btn', href: `#/contract/${k.id}`, textContent: tr(S.contractOpen) }))),
      !hobby && paperBox,
      !hobby && h('p', {}, h('a', { className: 'btn', target: '_blank', rel: 'noopener', href: `${location.origin}/student/family/#/blank`, textContent: tr(S.blank) })),
      pdfBox,
      ...(hobby ? [] : rows),
      h('h3', { textContent: tr(S.notes) }),
      ...notes.filter((n) => n.student_id === s.id).map((n) => h('p', {}, ltr(when(n.created_at)), ` — ${n.body} `,
        sureButton('×', async () => { if (await ok(db!.from('student_notes').delete().eq('id', n.id))) nav.refresh(); }, { className: 'x' }))),
      noteForm
    );
  };

  return [top, ...students.filter((s) => !s.archived).map(studentBlock)];
}

/** For the clients list: which clients need a look (registered online, or asked to be contacted). */
export async function attention() {
  const rows = await get<Row[]>(db!.from('student_forms').select('student_id, form, submitted_at, clarified, answers->>_ask').order('submitted_at', { ascending: false }));
  const seen = new Set<string>();
  const asking = new Set<string>();
  for (const r of rows) {
    const k = `${r.student_id}/${r.form}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (r._ask === '1' && !r.clarified) asking.add(r.student_id);
  }
  return asking;
}

/**
 * What the forms say about one student, in their card on the client page: the
 * things staff need day to day (emergency contacts, health fund, health notes,
 * who collects the child, payment way, group wanted). The full answers stay on
 * the Registration tab; this reads the same rows, so there is one source.
 */
export function formFacts(studentId: string, clientId: string, forms: Row[]) {
  const latest = (code: string) => forms.find((f) => f.student_id === studentId && f.form === code)?.answers as Row | undefined; // newest first
  const lang = getLang();
  const q = (code: string, id: string) => FORMS.find((f) => f.code === code)?.sections.flatMap((s) => s.qs).find((x) => x.id === id);
  const ans = (code: string, id: string) => {
    const a = latest(code);
    const question = q(code, id);
    return a && question ? shownAnswer(question, a[id], lang) : '';
  };
  const F = {
    title: l('Из анкет', 'מהטפסים', 'From the forms'),
    emergency: l('Экстренный контакт', 'איש קשר לחירום', 'Emergency contact'),
    kupah: l('Больничная касса', 'קופת חולים', 'Health fund'),
    health: l('Здоровье', 'בריאות', 'Health'),
    cert: l('⚠ нужна справка от врача', '⚠ נדרש אישור רפואי', "⚠ doctor's certificate needed"),
    collect: l('Кто забирает', 'מי אוסף/ת', 'Who collects'),
    alone: l('Уходит сам(а)', 'עוזב/ת לבד', 'Leaves alone'),
    pay: l('Способ оплаты', 'אופן תשלום', 'Payment way'),
    group: l('Желаемая группа', 'קבוצה מבוקשת', 'Group wanted'),
    all: l('Все ответы →', 'כל התשובות ←', 'All answers →'),
  };
  const f1 = latest('f1'), f2 = latest('f2'), f3 = latest('f3');
  if (!f1 && !f2 && !f3) return null;
  const rows: [L, string][] = [];
  const add = (label: L, text: string) => { if (text.trim()) rows.push([label, text]); };
  add(F.emergency, [f1 && [f1.e_name, f1.e_rel, f1.e_phone].filter(Boolean).join(', '), f1?.e_more, f2?.ec1, f2?.ec2].filter(Boolean).filter((x, i, all) => all.indexOf(x) === i).join('\n'));
  add(F.kupah, ans('f2', 'kupah'));
  if (f2) add(F.health, [
    Object.entries(f2).some(([k, v]) => /^h\d/.test(k) && v === 'yes') ? tr(F.cert) : '',
    ...['allergy', 'conditions', 'injuries', 'meds', 'doctor_recs'].map((id) => (f2[id] ? `${tr(q('f2', id)!.label)}: ${f2[id]}` : '')),
  ].filter(Boolean).join('\n'));
  if (f3) {
    add(F.collect, [ans('f3', 'leave'), f3.auth1, f3.auth2, f3.auth3, f3.auth4].filter(Boolean).join('\n'));
    if (f3.alone_ok === 'yes') add(F.alone, [ans('f3', 'days'), f3.alone_more].filter(Boolean).join('\n'));
  }
  add(F.pay, ans('f1', 'pay'));
  add(F.group, [ans('f1', 'group'), ans('f1', 'year')].filter(Boolean).join(' · '));
  return h('div', { className: 'stack' },
    h('h3', { textContent: tr(F.title) }),
    h('dl', { className: 'answers' }, ...rows.flatMap(([label, text]) => [h('dt', { textContent: tr(label) }), h('dd', { textContent: text })])),
    h('a', { href: `#/client/${clientId}/reg`, textContent: tr(F.all) }));
}
