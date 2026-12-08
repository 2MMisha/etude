// The HOBBY contract: its text (one JSON file per version, never edited once
// signed: supabase/tests pins its hash), laid out as the paper contract (Russian
// left, Hebrew right, clause against clause; one under the other on a phone),
// and the checks on the participant's details. It is signed by ticking every
// confirmation and typing one's full name at the bottom; the date is the day it is
// sent (owner: no drawn signature, no studio signature). The family page fills it
// in (hobbyContractView in family.ts); the CRM shows and prints a signed one (contractSheet).
// The database checks everything again (supabase/migrations/20261231…, 20261232…).
import V1 from './contracts/hobby-2026-27-v1.json';
import { h, today } from './ui';

type Pair = string[]; // [Russian, Hebrew]
type Text = typeof V1;
export const TEXTS: Record<string, Text> = { [V1.version]: V1 };
export type Kind = 'hobby_new' | 'hobby_continuing';
export interface Terms { from: string; to: string; prices: Record<'full' | 'half' | 'single', number | string>; bank: Record<string, string> }
export const FIELD_IDS = ['fullName', 'fullNameHe', 'teudatZehut', 'birthDate', 'phone', 'email'] as const;
export type Fields = Record<(typeof FIELD_IDS)[number], string>;
/** signature = the full name typed at the bottom. */
export interface Signed { kind: Kind; version: string; terms: Terms; fields: Fields; signature: string; signed_at: string }

/** Both languages, Russian first: what the page says around the contract, and its errors. */
export const W = {
  chooseTitle: ['Вы новый участник или продолжаете занятия?', 'האם את/ה משתתף/ת חדש/ה או ממשיך/ה?'],
  new: ['Новый ученик', 'תלמיד/ה חדש/ה'],
  continuing: ['Продолжаю с прошлого года', 'ממשיך/ה משנת הלימודים הקודמת'],
  submit: ['Отправить', 'שליחה'],
  sending: ['Отправляем…', 'שולחים…'],
  fixThese: ['Проверьте отмеченные поля.', 'בדקו את השדות המסומנים.'],
  done: ['Готово, отправлено в студию.', 'נשלח לסטודיו.'],
  print: ['Сохранить PDF / распечатать', 'שמירה כ-PDF / הדפסה'],
  signedOn: ['Подписан', 'נחתם'],
  again: ['Подписать заново', 'חתימה מחדש'],
  noPrices: ['Студия ещё не указала цены. Попробуйте позже.', 'הסטודיו עדיין לא הזין את המחירים. נסו שוב מאוחר יותר.'],
  sign: ['✍ Подписать договор HOBBY', '✍ חתימה על חוזה HOBBY'],
  signedUntil: ['✓ Договор HOBBY подписан, действует до {date}', '✓ חוזה HOBBY נחתם, בתוקף עד {date}'],
  nameMissing: ['Напишите полное имя', 'יש לכתוב שם מלא'],
  tick: ['Отметьте этот пункт', 'יש לסמן סעיף זה'],
};
const ERR = {
  empty: ['Заполните это поле', 'יש למלא שדה זה'],
  hebrew: ['Только буквы иврита', 'אותיות עבריות בלבד'],
  tz: ['Неверный номер удостоверения личности', 'מספר תעודת זהות לא תקין'],
  past: ['Дата должна быть в прошлом', 'התאריך צריך להיות בעבר'],
  phone: ['Неверный израильский номер телефона', 'מספר טלפון ישראלי לא תקין'],
  email: ['Неверный адрес электронной почты', 'כתובת דואר אלקטרוני לא תקינה'],
};
export const both = (p: Pair) => `${p[0]} / ${p[1]}`;
const dmy = (iso: string) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');
const when = (iso: string) => dmy(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(iso)));

// --- checks (the same as sign_hobby_contract) ------------------------------------
/** An Israeli ID number: up to 9 digits, padded with zeros on the left, with a valid check digit. */
export function validTz(raw: string) {
  if (!/^\d{1,9}$/.test(raw)) return false;
  const t = raw.padStart(9, '0');
  if (t === '000000000') return false;
  const sum = [...t].reduce((n, c, i) => { const d = Number(c) * ((i % 2) + 1); return n + (d > 9 ? d - 9 : d); }, 0);
  return sum % 10 === 0;
}
export const validPhone = (p: string) => /^(\+972|972|0)([23489]|5\d|7\d)\d{7}$/.test(p.replace(/[\s()-]/g, ''));
export function fieldError(id: keyof Fields, v: string): Pair | null {
  v = v.trim();
  if (!v) return ERR.empty;
  if (id === 'fullNameHe' && (!/^[א-ת׳״'" .-]+$/.test(v) || !/[א-ת]/.test(v))) return ERR.hebrew;
  if (id === 'teudatZehut' && !validTz(v)) return ERR.tz;
  if (id === 'birthDate' && !(v < today() && v >= '1900-01-01')) return ERR.past;
  if (id === 'phone' && !validPhone(v)) return ERR.phone;
  if (id === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return ERR.email;
  return null;
}

// --- the text ----------------------------------------------------------------------
/** One clause in both languages; a leading clause number is kept as one left-to-right piece, so it does not jump in Hebrew. */
function half(text: string, lang: 'ru' | 'he', tag: 'p' | 'h2' | 'h1' | 'div') {
  const m = text.match(/^(\d+(?:\.\d+)*\.)\s+/);
  return h(tag, { lang, dir: lang === 'he' ? 'rtl' : 'ltr' }, m && h('bdi', { dir: 'ltr', className: 'ct-num', textContent: m[1] }), m && ' ', m ? text.slice(m[0].length) : text);
}
export const pair = (p: Pair, tag: 'p' | 'h2' | 'h1' | 'div' = 'p', cls = '') => h('div', { className: `ct-pair ${cls}` }, half(p[0], 'ru', tag), half(p[1], 'he', tag));
// The space between keeps the languages apart where a phone shows a table row as "label: value" (labelCells reads textContent).
const two = (p: Pair) => h('div', { className: 'ct-two' }, h('div', { lang: 'ru', dir: 'ltr', textContent: p[0] }), ' / ', h('div', { lang: 'he', dir: 'rtl', textContent: p[1] }));

function fillIn(s: string, terms: Terms) {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => ({
    FULL: String(terms.prices?.full ?? '…'), HALF: String(terms.prices?.half ?? '…'), SINGLE: String(terms.prices?.single ?? '…'),
    FROM: dmy(terms.from), TO: dmy(terms.to) } as Record<string, string>)[k] ?? '');
}
const table = (head: Node[], row: Node[]) => h('table', { className: 'ct-table no-tools' },
  h('thead', {}, h('tr', {}, ...head.map((x) => h('th', {}, x)))), h('tbody', {}, h('tr', {}, ...row.map((x) => h('td', {}, x)))));

/** The whole contract. The caller gives the parts that differ between filling in and a signed copy. */
export function contractDoc(version: string, kind: Kind | null, terms: Terms, parts: { fields: Node; confirms: Node; signatures: Node }) {
  const T = TEXTS[version] ?? V1;
  const f = (p: Pair): Pair => p.map((x) => fillIn(x, terms));
  const B = terms.bank ?? {};
  return h('article', { className: 'contract' },
    h('header', { className: 'ct-head' },
      h('img', { src: '/brand/logos/logo-full-navy.svg', alt: 'ETUDE Dance School', className: 'ct-logo' }),
      pair(T.title, 'h1'),
      kind && pair(T.subtitle[kind], 'p', 'ct-sub'),
      pair(T.law, 'p', 'ct-law')),
    ...T.blocks.map((b) => {
      if ('h' in b && b.h) return pair(b.h, 'h2');
      if ('p' in b && b.p) return pair(f(b.p));
      if ('prices' in b) return table(T.prices.head.map(two), T.prices.cells.map((c) => two(f(c))));
      if ('bank' in b) return table(T.bank.map(two), ['bank', 'branch', 'account', 'owner'].map((k) => h('bdi', { dir: 'auto', textContent: B[k] ?? '' })));
      if ('fields' in b) return parts.fields;
      if ('confirms' in b) return parts.confirms;
      if ('signatures' in b) return parts.signatures;
      return null;
    }));
}

/** The bottom line: the participant's full name, typed, and the date. */
export function signLine(version: string, name: Node | string, date: string) {
  const S = (TEXTS[version] ?? V1).sign;
  return h('div', { className: 'ct-sign' },
    h('label', { className: 'field' }, h('span', { textContent: both(S.participantName) }), typeof name === 'string' ? h('strong', { textContent: name }) : name),
    h('div', { className: 'field' }, h('span', { textContent: both(S.date) }), h('strong', { dir: 'ltr', textContent: date })));
}

/** A signed contract as it was signed: the CRM's copy and the family's copy right after signing. */
export function contractSheet(c: Signed) {
  const T = TEXTS[c.version] ?? V1;
  const fields = h('dl', { className: 'ct-fields' }, ...FIELD_IDS.map((id) => h('div', {},
    h('dt', { textContent: both(T.fields[id]) }),
    h('dd', {}, h('bdi', { dir: id === 'fullNameHe' ? 'rtl' : 'auto', textContent: id === 'birthDate' ? dmy(c.fields[id]) : c.fields[id] })))));
  const confirms = h('div', { className: 'ct-confirms' },
    ...T.confirms.map((p) => h('div', { className: 'ct-check' }, h('span', { className: 'ct-box', textContent: '☑' }), pair(p, 'p', 'ct-em'))),
    h('div', { className: 'ct-check' }, h('span', { className: 'ct-box', textContent: '☑' }), pair(T.final, 'p', 'ct-strong')));
  return contractDoc(c.version, c.kind, c.terms, { fields, confirms, signatures: signLine(c.version, c.signature, when(c.signed_at)) });
}
