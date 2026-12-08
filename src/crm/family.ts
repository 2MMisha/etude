// /family/ — where a family registers with the school. One login per family:
// create it, give the account holder's details, add the students, and fill in
// each student's forms. Every student also has their own link
// (/family/#/s/<token>) that opens only that student's forms, without a login,
// so it can go to the other parent or to an adult student who confirms their
// own documents. Every call goes through database functions that work out
// whose family it is (supabase/migrations/20261126000000_family_registration.sql).
import { LANGS, getLang, setLang, t as crmT, type Lang } from './i18n';
import { db, h, flash, today, money, nameIn, skeleton } from './ui';
import { receiptParts, chargeLabel, dateText, methodText } from './views/payments';
import { signInView, newPasswordView } from './auth';
import { W as CW, both, pair, contractDoc, contractSheet, signLine, fieldError, FIELD_IDS, TEXTS, type Fields, type Kind, type Terms } from './contract';
import { FORMS, PRIVACY, W, STUDENT_REL, STATE_WORD, formOf, missing, stopped, flags, visible, stateOf, resigned, dmy, expired, shownAnswer, pick, type Answers, type Ctx, type Form, type L, type Q, type Sent } from './forms';

/** The person's name in the other language, shown small next to the main one. */
const otherName = (r: Record<string, any>) => (nameIn(r) === r.full_name ? r.full_name_en ?? '' : r.full_name ?? '');

const l = (ru: string, he: string, en: string): L => ({ ru, he, en });
const T = {
  createTitle: l('Создание личного кабинета', 'יצירת אזור אישי', 'Create your account'),
  createIntro: l('Создайте личный кабинет, чтобы зарегистрировать себя или членов своей семьи в танцевальной школе. В одном аккаунте можно управлять несколькими учениками и их регистрационными документами.', 'צרו אזור אישי כדי לרשום את עצמכם או את בני המשפחה לבית הספר לריקוד. בחשבון אחד אפשר לנהל כמה תלמידים ואת מסמכי הרישום שלהם.', 'Create an account to register yourself or your family with the dance school. One account can hold several students and their registration documents.'),
  repeat: l('Повторите пароль', 'חזרו על הסיסמה', 'Repeat the password'),
  agree: l('Я подтверждаю, что ознакомился(лась) с уведомлением о конфиденциальности', 'אני מאשר/ת שקראתי את הודעת הפרטיות', 'I confirm I have read the privacy notice'),
  terms: l('Условия использования личного кабинета', 'תנאי השימוש באזור האישי', 'Terms of use of the account'),
  privacy: l('Уведомление о конфиденциальности', 'הודעת פרטיות', 'Privacy notice'),
  create: l('Создать кабинет', 'יצירת החשבון', 'Create the account'),
  haveAccount: l('Уже есть кабинет? Войти', 'כבר יש חשבון? כניסה', 'Already have an account? Sign in'),
  newAccount: l('Нет кабинета? Создать', 'אין חשבון? יצירת חשבון', 'No account yet? Create one'),
  notSame: l('Пароли не совпадают.', 'הסיסמאות אינן זהות.', 'The passwords do not match.'),
  checkMail: l('Мы отправили письмо на {email}. Подтвердите адрес по ссылке в письме и вернитесь сюда, чтобы войти.', 'שלחנו מייל אל {email}. אשרו את הכתובת דרך הקישור במייל וחזרו לכאן כדי להיכנס.', 'We sent an email to {email}. Confirm the address with the link in it, then come back here to sign in.'),
  holderTitle: l('Ваши контактные данные', 'פרטי הקשר שלך', 'Your contact details'),
  holderIntro: l('Укажите человека, который будет основным контактным лицом семьи и управлять регистрацией учеников.', 'ציינו את האדם שיהיה איש/אשת הקשר הראשי/ת של המשפחה וינהל את רישום התלמידים.', "Give the person who will be the family's main contact and manage the students' registration."),
  first: l('Имя', 'שם פרטי', 'First name'),
  last: l('Фамилия', 'שם משפחה', 'Last name'),
  phone: l('Телефон', 'טלפון', 'Phone'),
  email: l('Электронная почта', 'אימייל', 'Email'),
  birth: l('Дата рождения', 'תאריך לידה', 'Date of birth'),
  address: l('Адрес проживания', 'כתובת מגורים', 'Home address'),
  optional: l('необязательно', 'לא חובה', 'optional'),
  relation: l('Кем вы являетесь для учеников, которых регистрируете?', 'מה הקשר שלך לתלמידים שאת/ה רושם/ת?', 'What are you to the students you are registering?'),
  save: l('Сохранить', 'שמירה', 'Save'),
  continue: l('Продолжить', 'המשך', 'Continue'),
  edit: l('Изменить', 'עריכה', 'Edit'),
  cancel: l('Отмена', 'ביטול', 'Cancel'),
  studentsTitle: l('Кого вы хотите зарегистрировать?', 'את מי תרצו לרשום?', 'Who would you like to register?'),
  studentsIntro: l('Добавьте всех участников семьи, которые будут заниматься в Студии. Вы можете добавить себя, детей и других членов семьи.', 'הוסיפו את כל בני המשפחה שילמדו בסטודיו. אפשר להוסיף את עצמכם, ילדים ובני משפחה נוספים.', 'Add everyone in the family who will dance at the studio: yourself, children and other family members.'),
  addStudent: l('Добавить ученика', 'הוספת תלמיד/ה', 'Add a student'),
  studentName: l('Имя ученика', 'שם התלמיד/ה', "Student's first name"),
  studentLast: l('Фамилия ученика', 'שם המשפחה של התלמיד/ה', "Student's last name"),
  groupsKind: l('В какие группы?', 'לאילו קבוצות?', 'Which groups?'),
  groupsHobby: l('Группы HOBBY (для взрослых любителей)', 'קבוצות HOBBY (למבוגרים חובבים)', 'HOBBY groups (adult amateurs)'),
  groupsOther: l('Другие группы (дети, бальные танцы)', 'קבוצות אחרות (ילדים, ריקודים סלוניים)', 'Other groups (children, ballroom)'),
  isHolder: l('Является ли этот ученик владельцем аккаунта?', 'האם התלמיד/ה הוא/היא בעל/ת החשבון?', 'Is this student the account holder?'),
  studentRel: l('Кем ученик приходится владельцу аккаунта?', 'מה הקשר של התלמיד/ה לבעל/ת החשבון?', 'What is the student to the account holder?'),
  idNumber: l('Номер удостоверения личности или другой идентификатор', 'מספר תעודת זהות או מזהה אחר', 'ID number or other identifier'),
  studentPhone: l('Телефон ученика', 'טלפון התלמיד/ה', "Student's phone"),
  studentEmail: l('Электронная почта ученика', 'אימייל התלמיד/ה', "Student's email"),
  emailForAdult: l('Нужна совершеннолетнему ученику, который сам подтверждает свои документы', 'נדרש לתלמיד/ה בגיר/ה שמאשר/ת את המסמכים בעצמו/ה', 'Needed for an adult student who confirms their own documents'),
  forms: l('Документы', 'מסמכים', 'Documents'),
  fill: l('Заполнить', 'מילוי', 'Fill in'),
  again: l('Заполнить заново', 'מילוי מחדש', 'Fill in again'),
  link: l('Ссылка для этого ученика', 'קישור לתלמיד/ה הזה/זו', "This student's link"),
  copy: l('Скопировать ссылку', 'העתקת הקישור', 'Copy the link'),
  copied: l('Ссылка скопирована.', 'הקישור הועתק.', 'Link copied.'),
  access: l('Доступ к приложению', 'גישה לאפליקציה', 'Access to the app'),
  accessGive: l('📱 Дать доступ к приложению', '📱 מתן גישה לאפליקציה', '📱 Give access to the app'),
  accessHint: l('У ученика будет свой вход: своё расписание и уведомления о своих уроках. Оплаты он не видит.', 'לתלמיד/ה תהיה כניסה משלו/ה: מערכת השעות וההתראות על השיעורים שלו/ה. תשלומים לא יוצגו.', 'The student gets their own login: their own schedule and lesson notifications. They do not see payments.'),
  accessSent: l('Отправьте эту ссылку ученику. Он откроет её и создаст свой вход.', 'שלחו את הקישור לתלמיד/ה. הוא/היא יפתח/תפתח אותו וייצור/תיצור כניסה משלו/ה.', 'Send this link to the student. They open it and create their own login.'),
  accessHas: l('✓ У ученика есть свой вход в приложение', '✓ לתלמיד/ה יש כניסה משלו/ה לאפליקציה', '✓ The student has their own login to the app'),
  accessOff: l('Отключить доступ', 'ביטול הגישה', 'Switch off access'),
  accessCancel: l('Отменить приглашение', 'ביטול ההזמנה', 'Cancel the invitation'),
  inviteWa: l('{name}, вот твой вход в приложение студии ETUDE: {url}', '{name}, זו הכניסה שלך לאפליקציה של סטודיו ETUDE: {url}', '{name}, here is your login to the ETUDE studio app: {url}'),
  joinTitle: l('Вход в приложение ETUDE', 'כניסה לאפליקציה של ETUDE', 'Sign in to the ETUDE app'),
  joinIntro: l('Вас пригласили в приложение студии. Создайте свой вход (email и пароль) или войдите, если он уже есть.', 'הוזמנתם לאפליקציה של הסטודיו. צרו כניסה משלכם (מייל וסיסמה) או היכנסו אם כבר יש לכם.', 'You have been invited to the studio app. Create your login (email and password), or sign in if you have one.'),
  joinDone: l('Готово! Ваш вход привязан.', 'מוכן! הכניסה שלך מקושרת.', 'Done! Your login is linked.'),
  memberFamily: l('Семья', 'משפחה', 'Family'),
  memberApp: l('Открыть расписание', 'פתיחת מערכת השעות', 'Open the schedule'),
  memberPdf: l('Анкеты этого ученика семья сдаёт одним PDF.', 'את הטפסים של תלמיד/ה זה המשפחה מגישה כקובץ PDF אחד.', "The family hands in this student's forms as one PDF."),
  sendWa: l('Отправить в WhatsApp', 'שליחה בוואטסאפ', 'Send on WhatsApp'),
  waText: l('Регистрация в студии ETUDE для {name}: {url}', 'רישום לסטודיו ETUDE עבור {name}: {url}', 'ETUDE studio registration for {name}: {url}'),
  adultSelf: l('{name} — совершеннолетний ученик и сам заполняет и подтверждает свои документы. Отправьте ему/ей эту ссылку.', '{name} בגיר/ה וממלא/ת ומאשר/ת את המסמכים בעצמו/ה. שלחו לו/ה את הקישור הזה.', '{name} is an adult and fills in and confirms their own documents. Send them this link.'),
  adultHere: l('Эти документы заполняет и подтверждает сам(а) {name}.', 'את המסמכים האלה ממלא/ת ומאשר/ת {name} בעצמו/ה.', '{name} fills in and confirms these documents personally.'),
  todo: l('Что ещё нужно сделать', 'מה עוד נשאר', 'Still to do'),
  continueFill: l('Продолжить заполнение', 'המשך מילוי', 'Continue filling in'),
  send: l('Отправить', 'שליחה', 'Send'),
  sending: l('Отправляем…', 'שולחים…', 'Sending…'),
  fixThese: l('Заполните, пожалуйста:', 'נא למלא:', 'Please fill in:'),
  backToList: l('← К документам', '← למסמכים', '← Back to the documents'),
  backHome: l('← В личный кабинет', '← לאזור האישי', '← Back to the account'),
  notActive: l('Эта ссылка не активна. Обратитесь к администратору Студии.', 'הקישור אינו פעיל. נא לפנות למנהלת הסטודיו.', "This link is not active. Please contact the studio's administrator."),
  notPublished: l('Студия ещё не опубликовала этот текст.', 'הסטודיו עדיין לא פרסם את הטקסט הזה.', 'The studio has not published this text yet.'),
  docProvider: l('Сведения об Исполнителе', 'פרטי נותן השירות', 'Provider details'),
  docOffer: l('Договор публичной оферты', 'חוזה ההצעה לציבור', 'Public offer agreement'),
  docPrices: l('Стоимость занятий', 'מחירי השיעורים', 'Prices'),
  docSchedule: l('Расписание занятий', 'מערכת השעות', 'Timetable'),
  inHe: l('на иврите', 'בעברית', 'in Hebrew'),
  inEn: l('на английском', 'באנגלית', 'in English'),
  choose: l('— выберите —', '— בחירה —', '— choose —'),
  born: l('род.', 'נולד/ה', 'born'),
  nextDoc: l('Дальше: {form}', 'הבא: {form}', 'Next: {form}'),
  startDocs: l('Заполнить документы', 'מילוי המסמכים', 'Fill in the documents'),
  continueDocs: l('Продолжить: {form}', 'להמשיך: {form}', 'Continue: {form}'),
  anotherStudent: l('Добавить ещё ученика', 'הוספת תלמיד/ה נוסף/ת', 'Add another student'),
  noStudentsYet: l('Пока нет ни одного ученика. Нажмите «Добавить ученика» и заполните данные первого ученика; потом — его документы, один за другим.', 'עדיין אין תלמידים. לחצו על "הוספת תלמיד/ה" ומלאו את פרטי התלמיד/ה הראשון/ה; אחר כך — את המסמכים שלו/ה, אחד אחרי השני.', 'No students yet. Press "Add a student" and fill in the first student\u2019s details; then their documents, one after another.'),
  hobbyIntro: l('Или заполните анкеты на бумаге, отсканируйте или сфотографируйте их одним файлом PDF и загрузите сюда.', 'או מלאו את הטפסים על נייר, סרקו או צלמו אותם לקובץ PDF אחד והעלו אותו כאן.', 'Or fill in the forms on paper, scan or photograph them into one PDF file and upload it here.'),
  hobbyUpload: l('⬆ Загрузить PDF с анкетами', '⬆ העלאת PDF עם הטפסים', '⬆ Upload the PDF of the forms'),
  hobbyAgain: l('Загрузить другой файл', 'העלאת קובץ אחר', 'Upload another file'),
  hobbyDone: l('Файл получен', 'הקובץ התקבל', 'File received'),
  hobbyTodo: l('{name}: подписать договор HOBBY', '{name}: לחתום על חוזה HOBBY', '{name}: sign the HOBBY contract'),
  hobbyInAccount: l('Ученик группы HOBBY подписывает договор HOBBY.', 'תלמיד/ה בקבוצת HOBBY חותם/ת על חוזה HOBBY.', 'A HOBBY student signs the HOBBY contract.'),
  blank: l('🖨 Анкеты для заполнения от руки', '🖨 טפסים למילוי בכתב יד', '🖨 Forms to fill in by hand'),
  blankTitle: l('Регистрационные анкеты', 'טופסי רישום', 'Registration forms'),
  blankHint: l('Распечатайте или сохраните как PDF («Сохранить как PDF» в окне печати), заполните от руки и сдайте в студию.', 'הדפיסו או שמרו כ-PDF («שמירה כ-PDF» בחלון ההדפסה), מלאו בכתב יד והגישו לסטודיו.', 'Print or save as PDF ("Save as PDF" in the print window), fill in by hand and hand in at the studio.'),
  blankMinor: l('только для учеников до 18 лет', 'רק לתלמידים מתחת לגיל 18', 'only for students under 18'),
  blankPrint: l('Распечатать / сохранить PDF', 'הדפסה / שמירה כ-PDF', 'Print / save as PDF'),
  pdfOnly: l('Нужен файл PDF', 'נדרש קובץ PDF', 'A PDF file is needed'),
  pdf: l('📄 Скачать PDF с ответами', '📄 הורדת PDF עם התשובות', '📄 Download a PDF of the answers'),
  pdfTitle: l('Ответы на регистрационные формы', 'תשובות לטופסי הרישום', 'Answers to the registration forms'),
  pdfMade: l('Сформировано', 'הופק', 'Made on'),
  savePdf: l('Сохранить как PDF / распечатать', 'שמירה כ-PDF / הדפסה', 'Save as PDF / print'),
  pdfHint: l('В окне печати выберите «Сохранить как PDF».', 'בחלון ההדפסה בחרו "שמירה כ-PDF".', 'In the print window, choose "Save as PDF".'),
  fixedHint: l('Эти данные взяты из вашего кабинета. Чтобы их изменить, отредактируйте ученика в кабинете.', 'הפרטים האלה נלקחו מהחשבון שלכם. כדי לשנות אותם, ערכו את התלמיד/ה בחשבון.', 'These details come from your account. To change them, edit the student in the account.'),
  moneyTitle: l('Оплаты', 'תשלומים', 'Payments'),
  toPay: l('К оплате', 'לתשלום', 'To pay'),
  nothingToPay: l('Всё оплачено ✓', 'הכול שולם ✓', 'All paid ✓'),
  credit: l('Переплата (зачтётся в следующие оплаты)', 'יתרת זכות (תקוזז בתשלומים הבאים)', 'Credit (counted towards the next payments)'),
  chargesTitle: l('Начисления', 'חיובים', 'Charges'),
  paidMark: l('оплачено', 'שולם', 'paid'),
  owedMark: l('осталось {x}', 'נותרו {x}', '{x} left'),
  paymentsTitle: l('Мои оплаты', 'התשלומים שלי', 'My payments'),
  noPayments: l('Оплат пока нет.', 'אין עדיין תשלומים.', 'No payments yet.'),
  confirmation: l('Подтверждение', 'אישור', 'Confirmation'),
  voidedMark: l('аннулирован', 'בוטל', 'voided'),
  backAccount: l('← В кабинет', '← לאזור האישי', '← Back to the account'),
  waiting: l('Спасибо! Ваша регистрация получена и ожидает подтверждения Студии. После подтверждения здесь можно будет добавить учеников и заполнить документы.', 'תודה! ההרשמה התקבלה וממתינה לאישור הסטודיו. לאחר האישור תוכלו להוסיף כאן תלמידים ולמלא את המסמכים.', 'Thank you! Your registration has been received and is waiting for the studio to approve it. Once approved, you can add students and fill in the documents here.'),
  error: l('Что-то пошло не так. Попробуйте ещё раз.', 'משהו השתבש. נסו שוב.', 'Something went wrong. Please try again.'),
};
const t = (k: keyof typeof T) => pick(T[k], getLang());
const tr = (x: L) => pick(x, getLang());
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

const HOLDER_REL: [string, L][] = [
  ['parent', l('Родитель', 'הורה', 'Parent')], ['guardian', l('Законный представитель', 'אפוטרופוס/ית', 'Legal guardian')],
  ['self', l('Я регистрирую себя', 'אני רושם/ת את עצמי', 'I am registering myself')], ['other', l('Другое', 'אחר', 'Other')],
];
const view = document.getElementById('view')!;
view.replaceChildren(skeleton('page')); // until the sign-in and the data are known
const signOutBtn = document.getElementById('signOut') as HTMLButtonElement;
let signedIn: string | null | undefined;
let joinToken = (() => { try { return localStorage.getItem('etude-join') ?? ''; } catch { return ''; } })();
let recovering = false;
let mode: 'create' | 'signin' = 'create';
let editing = ''; // 'holder', a student's id, or ''

type Part = Node | string | false | null | undefined;
const parts = (...xs: Part[]) => xs.filter((x): x is Node | string => !!x);
const card = (...xs: Part[]) => h('section', { className: 'card' }, ...parts(...xs));
const note = (text: string, cls = 'muted') => h('p', { className: cls, textContent: text });
const req = (label: string, optional = false) => h('span', {}, label, optional && h('small', {}, ` (${t('optional')})`));
const call = async <T>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
  const { data, error } = await db!.rpc(fn, args);
  if (error) {
    flash(error.message, true);
    throw new Error(error.message);
  }
  return data as T;
};
/** A student's link opens their documents in the students' app (its own page there). */
const linkFor = (token: string) => `${location.origin}/student/family/#/s/${token}`;
// The account lives at /student/family/; the old address /family/ forwards there.
if (location.pathname.startsWith('/family')) location.replace(`/student/family/${location.search}${location.hash}`);
const age18 = (birth: string) => {
  const d = new Date(`${birth}T12:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 18);
  return d <= new Date();
};
const split = (full: string) => {
  const i = (full ?? '').trim().indexOf(' ');
  return i < 0 ? [full ?? '', ''] : [full.slice(0, i), full.slice(i + 1)];
};
const text = (props: Record<string, unknown> = {}) => h('input', { type: 'text', ...props });
const choose = (options: [string, L][], value: string, props: Record<string, unknown> = {}) =>
  h('select', props, h('option', { value: '', textContent: t('choose') }), ...options.map(([v, lab]) => h('option', { value: v, textContent: tr(lab), selected: v === value })));
/** First and last name, in Hebrew and in English. */
function nameFields(firstLabel: string, lastLabel: string, he: string, en: string) {
  const [hf, hl] = split(he);
  const [ef, el] = split(en);
  const f = { hf: text({ value: hf, required: true, lang: 'he', dir: 'rtl' }), hl: text({ value: hl, required: true, lang: 'he', dir: 'rtl' }), ef: text({ value: ef, required: true, lang: 'en', dir: 'ltr' }), el: text({ value: el, required: true, lang: 'en', dir: 'ltr' }) };
  const node = h('div', { className: 'grid' },
    h('label', { className: 'field' }, `${firstLabel} ${t('inHe')}`, f.hf), h('label', { className: 'field' }, `${lastLabel} ${t('inHe')}`, f.hl),
    h('label', { className: 'field' }, `${firstLabel} ${t('inEn')}`, f.ef), h('label', { className: 'field' }, `${lastLabel} ${t('inEn')}`, f.el));
  return { node, he: () => `${f.hf.value.trim()} ${f.hl.value.trim()}`.trim(), en: () => `${f.ef.value.trim()} ${f.el.value.trim()}`.trim() };
}

// --- 1. the account -----------------------------------------------------------
/** A document: an uploaded file opens in a new tab; built-in text unfolds; nothing yet says so. */
function docBox(title: string, body: unknown) {
  if (body && typeof body === 'object' && 'url' in body)
    return h('p', { className: 'doc' }, h('a', { href: String((body as { url: string }).url), target: '_blank', rel: 'noopener', textContent: `📄 ${title}` }));
  const content = Array.isArray(body) ? (body as L[]).map(tr).join('\n\n') : typeof body === 'string' && body.trim() ? body : t('notPublished');
  return h('details', { className: 'doc' }, h('summary', { textContent: title }), h('div', { className: 'doc-text', textContent: content }));
}

async function createView() {
  if (mode === 'signin') {
    const box = signInView();
    return h('div', { className: 'stack' }, box, h('p', { className: 'center' }, h('button', { type: 'button', className: 'link', textContent: t('newAccount'), onclick: () => { mode = 'create'; render(); } })));
  }
  const docs = (await db!.rpc('public_docs')).data ?? {};
  const email = h('input', { type: 'email', required: true, autocomplete: 'username', dir: 'ltr' });
  const pass = h('input', { type: 'password', required: true, minLength: 8, autocomplete: 'new-password' });
  const pass2 = h('input', { type: 'password', required: true, minLength: 8, autocomplete: 'new-password' });
  const agree = h('input', { type: 'checkbox', required: true });
  const msg = h('p', { className: 'msg', role: 'status' });
  const button = h('button', { className: 'primary', type: 'submit', textContent: t('create') });
  const form = h('form', { className: 'card sign wide' },
    h('h1', { textContent: t('createTitle') }), note(t('createIntro')),
    h('label', {}, t('email'), email), h('label', {}, crmT('newPassword'), pass), h('label', {}, t('repeat'), pass2),
    docBox(t('privacy'), PRIVACY), docs.doc_privacy?.url && docBox(t('privacy'), docs.doc_privacy),
    h('label', { className: 'tick' }, agree, t('agree')),
    button, msg,
    h('button', { type: 'button', className: 'link', textContent: t('haveAccount'), onclick: () => { mode = 'signin'; render(); } })
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    msg.className = 'msg bad';
    if (pass.value !== pass2.value) return void (msg.textContent = t('notSame'));
    button.disabled = true;
    const { data, error } = await db!.auth.signUp({ email: email.value.trim(), password: pass.value, options: { emailRedirectTo: `${location.origin}/student/family/` } });
    button.disabled = false;
    if (error) return void (msg.textContent = error.message);
    // With email confirmation on, there is no session until the link in the email is opened.
    if (!data.session) {
      msg.className = 'msg';
      msg.textContent = fill(t('checkMail'), { email: email.value.trim() });
      mode = 'signin';
    }
  };
  return form;
}

// --- 2. the account holder --------------------------------------------------------
function holderForm(holder: Answers | null, email: string) {
  const names = nameFields(t('first'), t('last'), holder?.full_name ?? '', holder?.full_name_en ?? '');
  const phone = h('input', { type: 'tel', required: true, value: holder?.phone ?? '', autocomplete: 'tel', dir: 'ltr' });
  const birth = h('input', { type: 'date', value: holder?.birth_date ?? '' });
  const address = text({ value: holder?.address ?? '', autocomplete: 'street-address', required: true });
  const rel = choose(HOLDER_REL, holder?.relation ?? '', { required: true });
  const form = h('form', { className: 'card' },
    h('h1', { textContent: t('holderTitle') }), note(t('holderIntro')),
    names.node,
    h('div', { className: 'grid' },
      h('label', { className: 'field' }, t('phone'), phone),
      h('label', { className: 'field' }, t('email'), h('input', { type: 'email', value: email, disabled: true, dir: 'ltr' })),
      h('label', { className: 'field' }, req(t('birth'), true), birth),
      h('label', { className: 'field' }, t('address'), address)),
    h('label', { className: 'field' }, t('relation'), rel),
    h('div', { className: 'row' }, h('button', { className: 'primary', type: 'submit', textContent: holder ? t('save') : t('continue') }),
      holder && h('button', { type: 'button', textContent: t('cancel'), onclick: () => { editing = ''; render(); } }))
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    await call('family_save', { h: { full_name: names.he(), full_name_en: names.en(), phone: phone.value, birth_date: birth.value, address: address.value, relation: rel.value, lang: getLang() } });
    editing = '';
    render();
  };
  return form;
}

// --- 3. the students ------------------------------------------------------------------
function studentForm(s: Answers | null, holder: Answers, done: (newId?: string) => void) {
  const names = nameFields(t('studentName'), t('studentLast'), s?.full_name ?? '', s?.full_name_en ?? '');
  const birth = h('input', { type: 'date', required: true, value: s?.birth_date ?? '' });
  // Which groups: asked once, when the student is added (HOBBY signs the HOBBY contract, the others fill the appendices); later staff change it in the CRM.
  const hobbyKind = h('input', { type: 'radio', name: 'kind', value: 'hobby', required: true });
  const otherKind = h('input', { type: 'radio', name: 'kind', value: 'regular', required: true });
  const yes = h('input', { type: 'radio', name: 'holder', value: 'yes', checked: !!s?.is_holder });
  const no = h('input', { type: 'radio', name: 'holder', value: 'no', checked: !!s && !s.is_holder, required: true });
  const rel = choose(STUDENT_REL, s?.relation ?? '');
  const relBox = h('label', { className: 'field' }, t('studentRel'), rel);
  const id = text({ value: s?.id_number ?? '', dir: 'ltr', maxLength: 20, required: true });
  const address = text({ value: s?.address ?? '' });
  const phone = h('input', { type: 'tel', value: s?.phone ?? '', dir: 'ltr' });
  const email = h('input', { type: 'email', value: s?.email ?? '', dir: 'ltr' });
  const emailHint = h('small', { textContent: t('emailForAdult') });
  const sync = () => {
    relBox.hidden = yes.checked;
    rel.required = no.checked;
    const adult = !!birth.value && age18(birth.value);
    email.required = adult && no.checked;
  };
  yes.onchange = () => {
    // The holder as a student: their name and contacts are already known.
    const fresh = nameFields(t('studentName'), t('studentLast'), holder.full_name, holder.full_name_en);
    names.node.replaceWith(fresh.node);
    Object.assign(names, fresh);
    if (!phone.value) phone.value = holder.phone ?? '';
    if (!email.value) email.value = holder.email ?? '';
    if (!birth.value && holder.birth_date) birth.value = holder.birth_date;
    sync();
  };
  no.onchange = birth.onchange = sync;
  sync();
  const form = h('form', { className: 'card' },
    h('h2', { textContent: s ? `${t('edit')}: ${nameIn(s)}` : t('addStudent') }),
    !s && h('fieldset', { className: 'choice' }, h('legend', { textContent: t('groupsKind') }), h('label', { className: 'tick' }, hobbyKind, t('groupsHobby')), h('label', { className: 'tick' }, otherKind, t('groupsOther'))),
    h('fieldset', { className: 'choice' }, h('legend', { textContent: t('isHolder') }), h('label', { className: 'tick' }, yes, tr(W.yes)), h('label', { className: 'tick' }, no, tr(W.no))),
    names.node,
    h('div', { className: 'grid' },
      h('label', { className: 'field' }, t('birth'), birth),
      relBox,
      h('label', { className: 'field' }, t('idNumber'), id),
      h('label', { className: 'field' }, req(t('address'), true), address),
      h('label', { className: 'field' }, t('studentPhone'), phone),
      h('label', { className: 'field' }, t('studentEmail'), email, emailHint)),
    h('div', { className: 'row' }, h('button', { className: 'primary', type: 'submit', textContent: t('save') }),
      h('button', { type: 'button', textContent: t('cancel'), onclick: () => { editing = ''; render(); } }))
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    const saved = await call<string>('family_save_student', { sid: s?.id ?? null, s: {
      full_name: names.he(), full_name_en: names.en(), birth_date: birth.value, is_holder: yes.checked, relation: rel.value,
      id_number: id.value, address: address.value, phone: phone.value, email: email.value, kind: hobbyKind.checked ? 'hobby' : 'regular',
    } });
    done(s ? undefined : saved);
  };
  return form;
}

/** What is still missing for one student, in words: name, form, what to do. */
function todoFor(s: Answers): string[] {
  if (s.kind === 'hobby') return s.pdf || contractOk(s) ? [] : [fill(t('hobbyTodo'), { name: nameIn(s) })];
  return FORMS.flatMap((f) => {
    const state = stateOf(f.code, s.needed, s.forms[f.code]);
    const form = `${tr(W.appendix)}${f.num} — ${tr(f.title)}`;
    const word = state === 'none' ? W.missingForm : state === 'update' ? W.updateForm : state === 'ask' ? W.askForm : null;
    return word ? [fill(tr(word), { name: nameIn(s), form })] : [];
  });
}

function nextFormOf(s: Answers, sentNow = ''): Form | undefined {
  return FORMS.find((f) => f.code !== sentNow && ['none', 'update'].includes(stateOf(f.code, s.needed, s.forms[f.code])));
}
const formName = (f: Form) => `${tr(W.appendix)}${f.num} — ${tr(f.title)}`;

function formList(s: Answers, token: string) {
  return h('ul', { className: 'docs' }, ...FORMS.map((f) => {
    const sent: Sent | undefined = s.forms[f.code];
    const state = stateOf(f.code, s.needed, sent);
    return h('li', { className: `doc-row is-${state}` },
      h('span', {}, h('strong', { textContent: `${tr(W.appendix)}${f.num}` }), ` ${tr(f.title)}`),
      h('span', { className: `pill ${state}`, textContent: tr(STATE_WORD[state]) }),
      state === 'done' && sent && h('small', { className: 'muted', textContent: fill(tr(W.validUntil), { date: dmy(new Date(new Date(sent.at).setFullYear(new Date(sent.at).getFullYear() + 1)).toISOString().slice(0, 10)) }) }),
      state !== 'notNeeded' && h('a', { className: 'btn', href: `#/s/${token}/${f.code}`, textContent: state === 'none' ? t('fill') : t('again') })
    );
  }));
}

/** A hobby student: no appendices, the family uploads all the forms as one PDF (private bucket; staff open it in the CRM). */
function hobbyBox(s: Answers) {
  const input = h('input', { type: 'file', accept: 'application/pdf', hidden: true, ariaLabel: t('hobbyUpload') });
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') return flash(t('pdfOnly'), true);
    const path = `${s.id}/${Date.now()}.pdf`;
    const { error } = await db!.storage.from('forms').upload(path, file, { contentType: 'application/pdf' });
    if (error) return flash(error.message, true);
    await call('family_forms_pdf', { sid: s.id, path });
    flash(t('hobbyDone'));
    render();
  };
  return h('div', { className: 'stack' },
    contractLink(s),
    note(t('hobbyIntro')),
    s.pdf && note(`✓ ${t('hobbyDone')}`, 'ok'),
    h('label', { className: 'btn' }, s.pdf ? t('hobbyAgain') : t('hobbyUpload'), input));
}

/** A hobby student's contract runs until contract_until (the newest one signed). */
const contractOk = (s: Answers) => !!s.contract_until && s.contract_until >= today();
const contractLink = (s: Answers) => contractOk(s)
  ? note(fill(both(CW.signedUntil), { date: dmy(s.contract_until) }), 'ok')
  : h('a', { className: 'btn primary big', href: `#/s/${s.token}/hobby`, textContent: both(CW.sign) });

const joinLink = (tok: string) => `${location.origin}/student/family/#/join/${tok}`;
/** The holder gives a student of the family their own login to the app (or switches it off). */
function accessBox(s: Answers) {
  if (s.is_holder) return null;
  const act = async (fn: string) => { await call(fn, { sid: s.id }); render(); };
  if (s.member) return h('div', { className: 'stack' }, h('h3', { textContent: t('access') }), note(t('accessHas'), 'ok'),
    h('div', {}, h('button', { type: 'button', textContent: t('accessOff'), onclick: () => confirm(`${t('accessOff')}?`) && act('family_revoke') })));
  if (s.invite) {
    const url = joinLink(s.invite);
    return h('div', { className: 'stack' }, h('h3', { textContent: t('access') }), note(t('accessSent')),
      h('div', { className: 'row' },
        h('input', { type: 'text', value: url, readOnly: true, dir: 'ltr', ariaLabel: t('access'), onfocus: (e: Event) => (e.target as HTMLInputElement).select() }),
        h('button', { type: 'button', textContent: t('copy'), onclick: async () => { await navigator.clipboard?.writeText(url); flash(t('copied')); } }),
        h('a', { className: 'btn', target: '_blank', rel: 'noopener', href: `https://wa.me/?text=${encodeURIComponent(fill(t('inviteWa'), { name: nameIn(s), url }))}`, textContent: t('sendWa') })),
      h('div', {}, h('button', { type: 'button', className: 'link', textContent: t('accessCancel'), onclick: () => act('family_revoke') })));
  }
  return h('div', { className: 'stack' }, h('h3', { textContent: t('access') }), note(t('accessHint')),
    h('div', {}, h('button', { type: 'button', textContent: t('accessGive'), onclick: () => act('family_invite') })));
}

/** A student's own login: their card, their forms, the way to the app. No money, nothing of the family to change. */
function memberView(m: Answers) {
  return h('div', { className: 'stack' },
    card(
      h('h1', {}, nameIn(m), h('small', { textContent: ` ${otherName(m)}` })),
      note(`${t('memberFamily')}: ${nameIn({ full_name: m.family, full_name_en: m.family_en })}`),
      h('a', { className: 'btn primary big', href: '/student/', textContent: t('memberApp') })),
    m.kind === 'hobby'
      ? card(contractLink(m), m.pdf && note(`✓ ${t('hobbyDone')}`, 'ok'))
      : card(
          nextFormOf(m) && h('a', { className: 'btn primary big', href: `#/s/${m.token}/${nextFormOf(m)!.code}`, textContent: fill(t('continueDocs'), { form: formName(nextFormOf(m)!) }) }),
          formList(m, m.token)));
}

function shareRow(token: string, name: string) {
  const url = linkFor(token);
  return h('div', { className: 'row' },
    h('input', { type: 'text', value: url, readOnly: true, dir: 'ltr', ariaLabel: t('link'), onfocus: (e: Event) => (e.target as HTMLInputElement).select() }),
    h('button', { type: 'button', textContent: t('copy'), onclick: async () => { await navigator.clipboard?.writeText(url); flash(t('copied')); } }),
    h('a', { className: 'btn', target: '_blank', rel: 'noopener', href: `https://wa.me/?text=${encodeURIComponent(fill(t('waText'), { name, url }))}`, textContent: t('sendWa') })
  );
}

async function homeView() {
  const me = await call<Answers | null>('family_me');
  const email = (await db!.auth.getUser()).data.user?.email ?? '';
  if (!me) {
    const mine = await call<Answers | null>('member_me');
    if (mine) return memberView(mine);
  }
  if (!me || editing === 'holder') return holderForm(me?.holder ?? null, email);
  const { holder, students } = me as { holder: Answers; students: Answers[] };
  // A new family waits until the studio lets it in.
  if (!me.approved) return h('div', { className: 'stack' },
    card(
      h('div', { className: 'row spread' }, h('h1', { textContent: nameIn(holder) }), h('button', { type: 'button', textContent: t('edit'), onclick: () => { editing = 'holder'; render(); } })),
      note(parts(otherName(holder), holder.phone, holder.email).join(' · ')),
      note(t('waiting'), 'warn')
    ));
  if (editing === 'new') return h('div', { className: 'stack' },
    card(h('h1', { textContent: t('studentsTitle') }), note(t('studentsIntro'))),
    studentForm(null, holder, afterStudentSaved));
  if (!students.length) return h('div', { className: 'stack' },
    card(
      h('h1', { textContent: t('studentsTitle') }), note(t('studentsIntro')), note(t('noStudentsYet')),
      h('button', { type: 'button', className: 'primary big', textContent: `+ ${t('addStudent')}`, onclick: () => { editing = 'new'; render(); } })
    ));

  const todo = students.flatMap(todoFor);
  const relWord = (code: string) => tr(HOLDER_REL.find(([v]) => v === code)?.[1] ?? l('', '', ''));
  return h('div', { className: 'stack' },
    card(
      h('div', { className: 'row spread' }, h('h1', { textContent: nameIn(holder) }), h('button', { type: 'button', textContent: t('edit'), onclick: () => { editing = 'holder'; render(); } })),
      note(parts(otherName(holder), holder.phone, holder.email, relWord(holder.relation)).join(' · '))
    ),
    card(h('h2', { textContent: todo.length ? t('todo') : tr(W.allDone) }), todo.length > 0 && h('ul', { className: 'todo' }, ...todo.map((x) => h('li', { textContent: x })))),
    ...students.map((s) => editing === s.id ? studentForm(s, holder, () => { editing = ''; render(); }) : card(
      h('div', { className: 'row spread' },
        h('h2', {}, nameIn(s), h('small', { textContent: ` ${otherName(s)} · ${t('born')} ${s.birth_date}` })),
        h('button', { type: 'button', textContent: t('edit'), onclick: () => { editing = s.id; render(); } })),
      s.kind === 'hobby' && hobbyBox(s),
      s.kind !== 'hobby' && s.needed.length === 5 && !s.is_holder && note(fill(t('adultSelf'), { name: nameIn(s) }), 'warn'),
      !(s.needed.length === 5 && !s.is_holder) && nextFormOf(s) && h('a', { className: 'btn primary big', href: `#/s/${s.token}/${nextFormOf(s)!.code}`, textContent: fill(t('continueDocs'), { form: formName(nextFormOf(s)!) }) }),
      s.kind !== 'hobby' && formList(s, s.token),
      s.kind !== 'hobby' && h('a', { className: 'btn', href: '#/blank', textContent: t('blank') }),
      Object.keys(s.forms ?? {}).length > 0 && h('a', { className: 'btn', href: `#/s/${s.token}/pdf`, textContent: t('pdf') }),
      s.kind !== 'hobby' && h('h3', { textContent: t('link') }),
      s.kind !== 'hobby' && shareRow(s.token, s.full_name),
      accessBox(s)
    )),
    h('p', {}, h('button', { type: 'button', className: 'primary big', textContent: `+ ${t('addStudent')}`, onclick: () => { editing = 'new'; render(); } })),
    await moneyCard()
  );
}

/** A new student was saved: straight on to their first document (an adult who is not the holder fills their own, from their link). */
async function afterStudentSaved(id?: string) {
  editing = '';
  const me = await call<Answers | null>('family_me');
  const s = me?.students.find((x: Answers) => x.id === id);
  const first = s && s.kind !== 'hobby' && !(s.needed.length === 5 && !s.is_holder) ? nextFormOf(s) : undefined;
  if (s?.kind === 'hobby') location.hash = `#/s/${s.token}/hobby`; // straight to the HOBBY contract
  else if (s && first) location.hash = `#/s/${s.token}/${first.code}`;
  else render();
}

// --- the family's money: what is left to pay, the charges, the payments and their confirmations ---
async function moneyCard() {
  const m = await call<Answers | null>('family_money');
  if (!m) return null;
  const lang = getLang() as Lang;
  const balance = Number(m.balance ?? 0);
  return card(
    h('h2', { textContent: t('moneyTitle') }),
    h('p', { className: balance > 0 ? 'owe-big' : 'ok' }, balance > 0 ? `${t('toPay')}: ` : t('nothingToPay'), balance > 0 && h('strong', { dir: 'ltr', textContent: money(balance) })),
    Number(m.credit ?? 0) > 0 && note(`${t('credit')}: ${money(m.credit)}`, 'muted'),
    m.charges.length > 0 && h('details', { open: balance > 0 },
      h('summary', { textContent: t('chargesTitle') }),
      h('ul', { className: 'money-list' }, ...m.charges.map((c: Answers) => h('li', {},
        h('span', {}, h('strong', { textContent: c.student }), ` — ${chargeLabel(lang, c)}`),
        h('span', { dir: 'ltr', textContent: money(c.amount) }),
        h('span', { className: `pill ${Number(c.owed) > 0 ? 'none' : 'done'}`, textContent: Number(c.owed) > 0 ? t('owedMark').replace('{x}', money(c.owed)) : t('paidMark') }))))),
    h('h3', { textContent: t('paymentsTitle') }),
    m.payments.length
      ? h('ul', { className: 'money-list' }, ...m.payments.map((p: Answers) => h('li', { className: p.voided ? 'off' : '' },
          h('span', {}, `№ ${p.number} · ${dateText(lang, p.paid_on)} · ${methodText(lang, p)}`, p.voided && h('small', { textContent: ` (${t('voidedMark')})` })),
          h('span', { dir: 'ltr', textContent: money(p.amount) }),
          h('a', { className: 'btn', href: `#/receipt/${p.id}`, textContent: t('confirmation') }))))
      : note(t('noPayments'), 'muted')
  );
}

/** One payment confirmation, the same as the CRM prints; the browser saves it as PDF. */
async function receiptPage(id: string) {
  const p = await call<Answers | null>('family_receipt', { pid: id });
  if (!p) return card(note(t('error'), 'warn'));
  const { sheet } = receiptParts(p, p.business ?? {}, (p.clients?.lang ?? getLang()) as Lang);
  return h('div', { className: 'stack sheets' },
    h('div', { className: 'row noprint' },
      h('a', { className: 'btn', href: '#/', textContent: t('backAccount') }),
      h('button', { type: 'button', className: 'primary', textContent: t('savePdf'), onclick: () => print() })),
    sheet(false));
}

// --- 4. one student's forms (by link) ----------------------------------------------------
const stash: Record<string, Answers> = {}; // answers being typed, per student and form, kept across redraws

function control(q: Q, a: Answers, c: Ctx, redraw: () => void): Node {
  const v = a[q.id];
  const set = (x: unknown) => (a[q.id] = x);
  const options = (): [string, string][] => [...(q.dyn?.(c) ?? []).map((x): [string, string] => [x, x]), ...(q.opts ?? []).map(([id, lab]): [string, string] => [id, tr(lab)])];
  switch (q.type) {
    case 'long': {
      const el = h('textarea', { rows: 3, value: v ?? '', maxLength: 2000 });
      el.oninput = () => set(el.value);
      return el;
    }
    case 'name2': {
      const he = text({ value: v?.he ?? '', lang: 'he', dir: 'rtl', ariaLabel: t('inHe') });
      const en = text({ value: v?.en ?? '', lang: 'en', dir: 'ltr', ariaLabel: t('inEn') });
      he.oninput = en.oninput = () => set({ he: he.value, en: en.value });
      return h('div', { className: 'grid' }, h('label', { className: 'field' }, t('inHe'), he), h('label', { className: 'field' }, t('inEn'), en));
    }
    case 'select': {
      const el = h('select', {}, h('option', { value: '', textContent: t('choose') }), ...options().map(([id, lab]) => h('option', { value: id, textContent: lab, selected: id === v })));
      el.onchange = () => { set(el.value); redraw(); };
      return el;
    }
    case 'one': case 'yesno': {
      const allowed = q.only?.(c);
      const opts = q.type === 'yesno' ? [['yes', tr(W.yes)], ['no', tr(W.no)]] : options().filter(([id]) => !allowed || allowed.includes(id));
      return h('div', { className: 'choices' }, ...opts.map(([id, lab]) => {
        const r = h('input', { type: 'radio', name: q.id, value: id, checked: v === id });
        r.onchange = () => { set(id); redraw(); };
        return h('label', { className: 'tick' }, r, lab);
      }));
    }
    case 'many': case 'all': {
      const list: string[] = Array.isArray(v) ? v : [];
      return h('div', { className: 'choices' }, ...options().map(([id, lab]) => {
        const box = h('input', { type: 'checkbox', checked: list.includes(id) });
        box.onchange = () => { set(box.checked ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id)); redraw(); };
        return h('label', { className: 'tick' }, box, lab);
      }));
    }
    case 'tick': {
      const box = h('input', { type: 'checkbox', checked: v === true });
      box.onchange = () => set(box.checked);
      return h('label', { className: 'tick' }, box, tr(q.label));
    }
    default: {
      const el = h('input', { type: q.type, value: v ?? '', maxLength: 200, dir: q.type === 'text' ? 'auto' : 'ltr' });
      el.oninput = () => set(el.value);
      return el;
    }
  }
}

/** A detail the account already holds (name, date of birth, phone, email, ID, address): shown, not typed again. */
const known = (q: Q, c: Ctx) => {
  const v = q.prefill?.(c);
  return v && (typeof v !== 'object' || (v.he && v.en)) ? v : undefined;
};

function formView(token: string, page: Answers, f: Form) {
  const c: Ctx = { adult: page.adult, student: page, holder: page.holder, groups: page.groups ?? [], docs: page.docs ?? {} };
  const key = `${token}/${f.code}`;
  if (!stash[key]) {
    // Start from the last time this form was sent (all but the confirmations and the signature),
    // then fill what is still empty from what is already known: names, dates, contacts.
    const a: Answers = {};
    const before: Answers = page.last?.[f.code] ?? {};
    // What the other forms of this student already say: the same question asked there,
    // the emergency contact of appendix 1, and the name of whoever signed last.
    const others: Answers = Object.assign({}, ...Object.entries(page.last ?? {}).filter(([code]) => code !== f.code).map(([, x]) => x));
    if (others.e_name && others.e_phone) others.ec1 ??= [others.e_name, others.e_rel, others.e_phone].filter(Boolean).join(', ');
    if (others.e_more) others.ec2 ??= others.e_more;
    if (others._signed_by) others.signer = others._signed_by;
    for (const s of f.sections) for (const q of s.qs) {
      if (before[q.id] !== undefined && !resigned(f, q)) a[q.id] = before[q.id];
      else if (others[q.id] !== undefined && (!resigned(f, q) || q.id === f.signer)) a[q.id] = others[q.id];
      if (known(q, c) !== undefined) a[q.id] = known(q, c); // always as the account has it now
      const v = q.prefill?.(c);
      if (a[q.id] === undefined && v && (typeof v !== 'object' || v.he || v.en)) a[q.id] = v;
    }
    stash[key] = a;
  }
  const a = stash[key];
  const box = h('div', { className: 'stack' });
  let tried = false;
  const draw = () => {
    const holes = new Set(tried ? missing(f, a, c).map((q) => q.id) : []);
    const stop = stopped(f, a, c);
    const button = h('button', { className: 'primary', type: 'submit', textContent: t('send'), disabled: !!stop });
    const form = h('form', { className: 'stack', noValidate: true },
      ...visible(f, a, c).map(({ s, qs }) => card(
        s.title && h('h2', { textContent: tr(s.title) }),
        ...(s.text ?? []).map((p) => note(tr(p), 'doc-p')),
        ...(s.docs ?? []).filter((d) => d !== 'doc_privacy' || (c.docs[d] as { url?: string })?.url).map((d) => d === 'schedule'
          ? h('p', {}, h('a', { href: `/${getLang()}/schedule/`, target: '_blank', rel: 'noopener', textContent: t('docSchedule') }))
          : docBox(t(({ doc_provider: 'docProvider', doc_offer: 'docOffer', doc_prices: 'docPrices', doc_terms: 'terms', doc_privacy: 'privacy' } as const)[d as 'doc_offer']), c.docs[d])),
        ...qs.map((q) => h('div', { className: `q${holes.has(q.id) ? ' need' : ''}` },
          q.type !== 'tick' && h('p', { className: 'q-label' }, tr(q.label), !q.req && h('small', { textContent: ` (${t('optional')})` })),
          known(q, c) !== undefined
            ? h('p', { className: 'fixed', textContent: shownAnswer(q, known(q, c), getLang()), title: t('fixedHint') })
            : control(q, a, c, draw),
          q.id === f.signer && h('p', { className: 'sign-date' }, `${tr(W.signedOn)}: `, h('strong', { dir: 'ltr', textContent: dmy(today()) })),
          q.hint && h('small', { className: 'q-hint', textContent: tr(q.hint) }),
          q.stop && a[q.id] === q.stop[0] && note(tr(q.stop[1]), 'warn'),
          q.flag && a[q.id] === q.flag[0] && note(tr(q.flag[1]), 'warn')
        ))
      )),
      tried && holes.size > 0 && card(note(t('fixThese'), 'warn'), h('ul', {}, ...missing(f, a, c).map((q) => h('li', { textContent: tr(q.label) })))),
      h('div', { className: 'row' }, button, h('a', { className: 'btn', href: `#/s/${token}`, textContent: t('backToList') }))
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      tried = true;
      if (missing(f, a, c).length || stopped(f, a, c)) return draw();
      button.disabled = true;
      button.textContent = t('sending');
      // Only what was on screen goes: answers to questions that a later choice hid are dropped.
      const sent: Answers = {};
      for (const { qs } of visible(f, a, c)) for (const q of qs) if (a[q.id] !== undefined) sent[q.id] = a[q.id];
      sent._signed_by = sent[f.signer];
      sent._signed_on = today();
      if (flags(f, a, c).length) sent._ask = '1';
      const { error } = await db!.rpc('submit_student_form', { tok: token, f: f.code, answers: sent, lang: getLang() });
      if (error) {
        flash(error.message || t('error'), true);
        return draw();
      }
      delete stash[key];
      box.replaceChildren(card(
        h('h2', { textContent: tr(f.title) }),
        note(tr(f.done), 'ok'),
        ...flags(f, a, c).map((x) => note(tr(x), 'warn')),
        (() => {
          const next = nextFormOf(page, f.code);
          return next
            ? h('a', { className: 'btn primary big', href: `#/s/${token}/${next.code}`, textContent: fill(t('nextDoc'), { form: formName(next) }) })
            : note(tr(W.allDone), 'ok');
        })(),
        h('div', { className: 'row' },
          h('a', { className: 'btn', href: `#/s/${token}`, textContent: t('backToList') }),
          signedIn && h('a', { className: 'btn', href: '#/', textContent: t('backHome') }),
          signedIn && !nextFormOf(page, f.code) && h('a', { className: 'btn', href: '#/new', textContent: `+ ${t('anotherStudent')}` }))
      ));
      scrollTo(0, 0);
    };
    box.replaceChildren(
      card(h('p', { className: 'muted', textContent: `${nameIn(page)} · ${tr(W.appendix)}${f.num}` }), h('h1', { textContent: tr(f.title) }), f.intro && note(tr(f.intro)),
        page.adult && note(fill(t('adultHere'), { name: nameIn(page) }), 'warn'),
        page.forms[f.code] && expired(page.forms[f.code].at) && note(tr(W.renewal), 'warn')),
      form
    );
  };
  draw();
  return box;
}

/** All of a student's sent forms with every answer, laid out for paper; the browser saves it as PDF. */
/** Every appendix blank, to print and fill in by hand (regular students). No data, no login. */
async function blankView() {
  const c: Ctx = { adult: false, student: {}, holder: {}, groups: [], docs: {} };
  // Links in the forms (the studio's documents, the schedule) print as QR codes with the address under them.
  // @ts-expect-error qrcode ships no types (used the same way in src/lib/shareCard.ts)
  const QRp = import('qrcode');
  const [docs, QR] = await Promise.all([db!.rpc('public_docs').then((x) => (x.data ?? {}) as Record<string, unknown>), QRp.then((m: { default: { toDataURL: (u: string, o: object) => Promise<string> } }) => m.default)]);
  const DOC_WORD = { doc_provider: 'docProvider', doc_offer: 'docOffer', doc_prices: 'docPrices', doc_terms: 'terms', doc_privacy: 'privacy' } as const;
  const qr = async (title: string, url: string) => h('figure', { className: 'qr-link' },
    h('img', { src: await QR.toDataURL(url, { margin: 1, width: 240 }), alt: '', width: 120, height: 120 }),
    h('figcaption', {}, h('strong', { textContent: title }), h('br'), h('span', { dir: 'ltr', textContent: url })));
  const links = async (d: string) => {
    if (d === 'schedule') return qr(t('docSchedule'), `${location.origin}/${getLang()}/schedule/`);
    const doc = docs[d] as { url?: string } | undefined;
    return doc?.url ? qr(t(DOC_WORD[d as 'doc_offer']), doc.url) : null;
  };
  const box = (x: string) => `☐ ${x}`;
  const answer = (q: Q) => {
    const opts = q.opts?.map(([, x]) => tr(x)) ?? q.dyn?.(c) ?? [];
    if (q.type === 'yesno') return h('dd', { textContent: [box(tr(l('Да', 'כן', 'Yes'))), box(tr(l('Нет', 'לא', 'No')))].join('    ') });
    if (opts.length) return h('dd', { textContent: opts.map(box).join('    ') });
    if (q.type === 'all' || q.type === 'tick') return h('dd', { textContent: box('') });
    if (q.type === 'name2') return h('dd', {}, h('div', { className: 'blank-line', textContent: 'עברית:' }), h('div', { className: 'blank-line', textContent: 'English:' }));
    return h('dd', { className: q.type === 'long' ? 'blank-line tall' : 'blank-line' });
  };
  return h('div', { className: 'stack pdf' },
    h('div', { className: 'row noprint' },
      signedIn && h('a', { className: 'btn', href: '#/', textContent: t('backHome') }),
      h('button', { type: 'button', className: 'primary', textContent: t('blankPrint'), onclick: () => print() })),
    note(t('blankHint'), 'muted noprint'),
    h('header', {}, h('h1', {}, 'ETUDE — ', t('blankTitle'))),
    ...await Promise.all(FORMS.map(async (f) => h('section', { className: 'pdf-form' },
      h('h2', { textContent: `${tr(W.appendix)}${f.num} — ${tr(f.title)}${f.code === 'f3' ? ` (${t('blankMinor')})` : ''}` }),
      f.intro && note(tr(f.intro)),
      ...await Promise.all(f.sections.map(async (x) => h('div', {},
        x.title && h('h3', { textContent: tr(x.title) }),
        ...(x.text ?? []).map((p) => note(tr(p), 'doc-p')),
        ...await Promise.all((x.docs ?? []).map(links)),
        x.qs.length > 0 && h('dl', { className: 'answers' }, ...x.qs.flatMap((q) => [h('dt', { textContent: tr(q.label) }), answer(q)]))))),
      h('dl', { className: 'answers' },
        h('dt', { textContent: tr(W.signedBy) }), h('dd', { className: 'blank-line' }),
        h('dt', { textContent: tr(W.signedOn) }), h('dd', { className: 'blank-line' }))))));
}

function pdfView(token: string, page: Answers) {
  const c: Ctx = { adult: page.adult, student: page, holder: page.holder, groups: page.groups ?? [], docs: page.docs ?? {} };
  const lang = getLang();
  const sent = FORMS.filter((f) => page.last?.[f.code]);
  const sheet = h('div', { className: 'stack pdf' },
    h('div', { className: 'row noprint' },
      h('a', { className: 'btn', href: `#/s/${token}`, textContent: t('backToList') }),
      h('button', { type: 'button', className: 'primary', textContent: t('savePdf'), onclick: () => print() })),
    note(t('pdfHint'), 'muted noprint'),
    h('header', {},
      h('h1', {}, 'ETUDE — ', t('pdfTitle')),
      h('p', {}, h('strong', { textContent: nameIn(page) }), ` · ${otherName(page)} · ${t('born')} ${dmy(page.birth_date)}`),
      h('p', { className: 'muted', textContent: `${t('pdfMade')}: ${dmy(today())}` })),
    ...sent.map((f) => {
      const a = page.last[f.code];
      const at = page.forms?.[f.code]?.at ?? '';
      return h('section', { className: 'pdf-form' },
        h('h2', { textContent: `${tr(W.appendix)}${f.num} — ${tr(f.title)}` }),
        h('p', { className: 'muted', textContent: `${tr(W.signedBy)}: ${a._signed_by ?? ''} · ${tr(W.signedOn)}: ${dmy(a._signed_on ?? at.slice(0, 10))}` }),
        ...visible(f, a, c).filter(({ qs }) => qs.length).map(({ s, qs }) => h('div', {},
          s.title && h('h3', { textContent: tr(s.title) }),
          h('dl', { className: 'answers' }, ...qs.flatMap((q) => [
            h('dt', { textContent: tr(q.label) }),
            h('dd', { textContent: shownAnswer(q, a[q.id], lang) || '—' }),
          ])))));
    }));
  return sheet;
}

/**
 * The HOBBY contract for one hobby student: first "new" or "continuing" (chosen
 * already for someone who signed last year; it can be changed), then the whole
 * contract with the details, the confirmations and the signature in their places.
 * Everything on it is in Russian and Hebrew, like the paper contract.
 */
async function hobbyContractView(token: string, page: Answers) {
  const { data: info } = await db!.rpc('hobby_contract_page', { tok: token });
  if (!info) return card(note(t('notActive'), 'warn'));
  const set = info.terms as Answers; // version, from, to, new, continuing, bank
  const version = String(set.version);
  const T = TEXTS[version];
  const before = (info.signed as Answers[]).find((x) => x.version === version);
  const self = !!page.is_holder;
  const f: Fields = {
    fullName: page.full_name_en ?? '',
    fullNameHe: /[א-ת]/.test(page.full_name ?? '') ? page.full_name : '',
    teudatZehut: String(page.id_number ?? '').replace(/\D/g, '').slice(0, 9),
    birthDate: page.birth_date ?? '',
    phone: page.phone || (self ? page.holder?.phone : '') || '',
    email: page.email || (self ? page.holder?.email : '') || '',
  };
  const checks = [false, false, false, false, false, false];
  let signName = ''; // the full name typed at the bottom: that is the signature
  let kind: 'new' | 'continuing' | '' = info.continuing ? 'continuing' : '';
  let again = !before;
  const box = h('div', { className: 'stack' });

  const draw = () => {
    const choice = h('fieldset', { className: 'choice ct-choice' }, h('legend', { textContent: both(CW.chooseTitle) }),
      ...(['new', 'continuing'] as const).map((k) => {
        const r = h('input', { type: 'radio', name: 'ct-kind', value: k, checked: kind === k });
        r.onchange = () => { kind = k; draw(); };
        return h('label', { className: 'tick' }, r, both(CW[k]));
      }));
    const top = card(
      h('p', { className: 'muted noprint' }, signedIn ? h('a', { href: '#/', textContent: t('backHome') }) : '', ` ${nameIn(page)}`),
      before && note(`✓ ${both(CW.signedOn)}: ${dmy(String(before.signed_at).slice(0, 10))}`, 'ok'),
      before && !again && h('button', { type: 'button', textContent: both(CW.again), onclick: () => { again = true; draw(); } }),
      again && choice);
    if (!again || !kind) return void box.replaceChildren(top);

    const terms: Terms = { from: set.from, to: set.to, prices: set[kind] ?? {}, bank: set.bank ?? {} };
    const priced = ['full', 'half', 'single'].every((x) => String(terms.prices[x as 'full'] ?? '') !== '');
    let tried = false;
    const errs: Record<string, HTMLElement> = {};
    const err = (k: string) => (errs[k] = h('small', { className: 'ct-err', role: 'alert' }));
    const show = (k: string, p: string[] | null) => {
      errs[k].textContent = p ? both(p) : '';
      errs[k].closest('.ct-q')?.classList.toggle('need', !!p);
    };
    const fields = h('div', { className: 'ct-fields-in' }, ...FIELD_IDS.map((id) => {
      const el = h('input', { type: { birthDate: 'date', email: 'email', phone: 'tel' }[id as string] ?? 'text', value: f[id], required: true, maxLength: 200 });
      if (id === 'fullNameHe') Object.assign(el, { lang: 'he', dir: 'rtl' });
      if (['teudatZehut', 'birthDate', 'phone', 'email'].includes(id)) el.dir = 'ltr';
      if (id === 'teudatZehut') Object.assign(el, { inputMode: 'numeric', maxLength: 9, autocomplete: 'off' });
      if (id === 'birthDate') el.max = today();
      el.oninput = () => {
        f[id] = el.value;
        if (tried) show(id, fieldError(id, el.value));
      };
      return h('label', { className: 'field ct-q' }, h('span', { textContent: both(T.fields[id]) }), el, err(id));
    }));
    const tickRow = (p: string[], i: number, cls: string) => {
      const b = h('input', { type: 'checkbox', checked: checks[i] });
      b.onchange = () => { checks[i] = b.checked; if (tried) show(`c${i}`, b.checked ? null : CW.tick); };
      return h('label', { className: 'ct-check ct-q' }, b, h('div', {}, pair(p, 'p', cls), err(`c${i}`)));
    };
    const confirms = h('div', { className: 'ct-confirms' }, ...T.confirms.map((p, i) => tickRow(p, i, 'ct-em')), tickRow(T.final, 5, 'ct-strong'));
    const signIn = h('input', { type: 'text', value: signName, maxLength: 200, autocomplete: 'name' });
    signIn.oninput = () => { signName = signIn.value; if (tried) show('sig', signName.trim().length >= 2 ? null : CW.nameMissing); };
    const signatures = h('div', { className: 'ct-q' }, signLine(version, signIn, dmy(today())), err('sig'));
    const msg = h('p', { className: 'warn', role: 'status' });
    const send = h('button', { type: 'button', className: 'primary big', textContent: both(CW.submit), disabled: !priced });
    send.onclick = async () => {
      tried = true;
      let bad = false;
      for (const id of FIELD_IDS) { const e = fieldError(id, f[id]); show(id, e); bad ||= !!e; }
      checks.forEach((c, i) => { show(`c${i}`, c ? null : CW.tick); bad ||= !c; });
      const sig = signName.trim();
      show('sig', sig.length >= 2 ? null : CW.nameMissing);
      bad ||= sig.length < 2;
      msg.textContent = bad ? both(CW.fixThese) : '';
      if (bad) return box.querySelector('.ct-q.need')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      send.disabled = true;
      send.textContent = both(CW.sending);
      const clean = Object.fromEntries(FIELD_IDS.map((id) => [id, f[id].trim()])) as Fields;
      const { error } = await db!.rpc('sign_hobby_contract', { tok: token, k: kind, f: clean, ch: checks, sig, lang: getLang() });
      if (error) {
        flash(error.message || t('error'), true);
        send.disabled = false;
        send.textContent = both(CW.submit);
        return;
      }
      // The family's copy, from what is on screen; later the ID number is shown only in the CRM.
      box.replaceChildren(
        card(note(both(CW.done), 'ok'), h('div', { className: 'row noprint' },
          h('button', { type: 'button', className: 'primary', textContent: both(CW.print), onclick: () => print() }),
          signedIn && h('a', { className: 'btn', href: '#/', textContent: t('backHome') }))),
        contractSheet({ kind: `hobby_${kind}` as Kind, version, terms, fields: { ...clean, teudatZehut: clean.teudatZehut.padStart(9, '0') }, signature: sig, signed_at: new Date().toISOString() }));
      scrollTo(0, 0);
    };
    box.replaceChildren(top,
      contractDoc(version, `hobby_${kind}` as Kind, terms, { fields, confirms, signatures }),
      card(!priced && note(both(CW.noPrices), 'warn'), msg, send));
  };
  draw();
  return box;
}

async function studentView(token: string, code?: string) {
  const { data: page } = /^[0-9a-f-]{36}$/i.test(token) ? await db!.rpc('student_by_token', { tok: token }) : { data: null };
  if (!page) return card(note(t('notActive'), 'warn'));
  if (code === 'pdf') return pdfView(token, page);
  if (page.kind === 'hobby') return code === 'hobby' ? hobbyContractView(token, page)
    : card(h('h1', { textContent: nameIn(page) }), note(t('hobbyInAccount')), h('a', { className: 'btn primary big', href: `#/s/${token}/hobby`, textContent: both(CW.sign) }), signedIn && h('a', { href: '#/', textContent: t('backHome') }));
  if (code && page.needed.includes(code)) return formView(token, page, formOf(code));
  const todo = todoFor({ ...page, full_name: page.full_name });
  return h('div', { className: 'stack' },
    signedIn && h('a', { href: '#/', textContent: t('backHome') }),
    card(
      h('h1', {}, nameIn(page), h('small', { textContent: ` ${otherName(page)} · ${t('born')} ${page.birth_date}` })),
      page.adult && note(fill(t('adultHere'), { name: nameIn(page) }), 'warn'),
      nextFormOf(page) && h('a', { className: 'btn primary big', href: `#/s/${token}/${nextFormOf(page)!.code}`, textContent: Object.keys(page.forms).length ? fill(t('continueDocs'), { form: formName(nextFormOf(page)!) }) : t('startDocs') }),
      formList(page, token),
      Object.keys(page.forms ?? {}).length > 0 && h('a', { className: 'btn', href: `#/s/${token}/pdf`, textContent: t('pdf') })
    ),
    card(h('h2', { textContent: todo.length ? t('todo') : tr(W.allDone) }), todo.length > 0 && h('ul', { className: 'todo' }, ...todo.map((x) => h('li', { textContent: x }))))
  );
}

// --- the page -------------------------------------------------------------------------
async function render() {
  document.getElementById('langs')!.replaceChildren(...LANGS.map((x) => h('button', { type: 'button', textContent: x.toUpperCase(), ariaPressed: String(x === getLang()), onclick: () => { setLang(x); render(); } })));
  signOutBtn.hidden = !signedIn;
  signOutBtn.textContent = crmT('signOut');
  const [, route, token, code] = location.hash.split('/');
  try {
    if (route === 's' && token) return view.replaceChildren(await studentView(token, code));
    if (route === 'blank') return view.replaceChildren(await blankView());
    if (route === 'receipt' && token && signedIn) return view.replaceChildren(await receiptPage(token));
    // An invitation: kept until the login exists, then taken once.
    if (route === 'join' && token) {
      try { localStorage.setItem('etude-join', token); } catch { /* private mode: taken now or not at all */ }
      joinToken = token;
      history.replaceState(null, '', '#/');
    }
    if (signedIn && joinToken) {
      const tok = joinToken;
      joinToken = '';
      try { localStorage.removeItem('etude-join'); } catch { /* nothing kept */ }
      const { error } = await db!.rpc('accept_invite', { tok });
      flash(error ? error.message : t('joinDone'), !!error);
    }
    if (route === 'new') {
      editing = 'new';
      history.replaceState(null, '', '#/'); // so Save and Cancel come back to the account
    }
    if (recovering) return view.replaceChildren(newPasswordView(() => { recovering = false; render(); }));
    if (!signedIn) return view.replaceChildren(joinToken ? h('div', { className: 'stack' }, card(h('h1', { textContent: t('joinTitle') }), note(t('joinIntro'))), await createView()) : await createView());
    view.replaceChildren(await homeView());
  } catch (e) {
    view.replaceChildren(card(note(e instanceof Error ? e.message : t('error'), 'warn')));
  }
}

setLang(getLang());
signOutBtn.onclick = () => db?.auth.signOut();
addEventListener('hashchange', () => {
  editing = '';
  const outline = setTimeout(() => view.replaceChildren(skeleton('page')), 120); // a slow screen shows its outline
  render().then(() => { clearTimeout(outline); scrollTo(0, 0); });
});
db!.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') recovering = true;
  const who = session?.user.id ?? null;
  if (who === signedIn && event !== 'PASSWORD_RECOVERY') return;
  signedIn = who;
  setTimeout(render);
});
