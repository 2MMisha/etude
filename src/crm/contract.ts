// The HOBBY contract: its text (one JSON file per version, never edited once
// signed: supabase/tests pins its hash), laid out as the paper contract (Russian
// left, Hebrew right, clause against clause; one under the other on a phone),
// the checks on the participant's details, and a signature drawn with a finger
// or the mouse. The family page fills it in (contractForm); the CRM shows a
// signed one, adds the studio's signature and prints it (contractSheet).
// The database checks everything again (supabase/migrations/20261231000000_hobby_contract.sql).
import V1 from './contracts/hobby-2026-27-v1.json';
import { h, today } from './ui';

type Pair = string[]; // [Russian, Hebrew]
type Text = typeof V1;
export const TEXTS: Record<string, Text> = { [V1.version]: V1 };
export type Kind = 'hobby_new' | 'hobby_continuing';
export interface Terms { from: string; to: string; prices: Record<'full' | 'half' | 'single', number | string>; bank: Record<string, string> }
export const FIELD_IDS = ['fullName', 'fullNameHe', 'teudatZehut', 'birthDate', 'phone', 'email'] as const;
export type Fields = Record<(typeof FIELD_IDS)[number], string>;
export interface Signed { kind: Kind; version: string; terms: Terms; fields: Fields; signature: string; signed_at: string; studio_name?: string | null; studio_signature?: string | null; studio_signed_at?: string | null }

/** Both languages, Russian first: what the page says around the contract, and its errors. */
export const W = {
  chooseTitle: ['Вы новый участник или продолжаете занятия?', 'האם את/ה משתתף/ת חדש/ה או ממשיך/ה?'],
  new: ['Новый ученик', 'תלמיד/ה חדש/ה'],
  continuing: ['Продолжаю с прошлого года', 'ממשיך/ה משנת הלימודים הקודמת'],
  submit: ['Подписать и отправить', 'חתימה ושליחה'],
  sending: ['Отправляем…', 'שולחים…'],
  clear: ['Стереть подпись', 'מחיקת החתימה'],
  drawHere: ['Распишитесь здесь пальцем или мышью', 'חתמו כאן באצבע או בעכבר'],
  fixThese: ['Проверьте отмеченные поля.', 'בדקו את השדות המסומנים.'],
  done: ['Договор подписан и отправлен в студию. Студия подпишет его со своей стороны.', 'החוזה נחתם ונשלח לסטודיו. הסטודיו יחתום עליו מצדו.'],
  print: ['Сохранить PDF / распечатать', 'שמירה כ-PDF / הדפסה'],
  waitsStudio: ['Ожидает подписи студии', 'ממתין לחתימת הסטודיו'],
  signedOn: ['Подписан', 'נחתם'],
  again: ['Подписать заново', 'חתימה מחדש'],
  noPrices: ['Студия ещё не указала цены. Попробуйте позже.', 'הסטודיו עדיין לא הזין את המחירים. נסו שוב מאוחר יותר.'],
  sign: ['✍ Подписать договор HOBBY', '✍ חתימה על חוזה HOBBY'],
  signedUntil: ['✓ Договор HOBBY подписан, действует до {date}', '✓ חוזה HOBBY נחתם, בתוקף עד {date}'],
  sigMissing: ['Нужна подпись', 'נדרשת חתימה'],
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

/** The signatures table: participant on one side, the studio on the other. */
export function signaturesTable(version: string, p: { name: Node | string; sig: Node; date: string }, s: { name: Node | string; sig: Node; date: string }) {
  const S = (TEXTS[version] ?? V1).sign;
  const cell = (label: Pair, v: Node | string) => h('div', { className: 'ct-sigrow' }, h('small', { textContent: both(label) }), typeof v === 'string' ? h('strong', { textContent: v }) : v);
  return h('div', { className: 'ct-sigs' },
    h('div', {}, h('h3', { textContent: S.participant }), cell(S.participantName, p.name), cell(S.participantSig, p.sig), cell(S.date, p.date)),
    h('div', {}, h('h3', { textContent: S.studio }), cell(S.studioName, s.name), cell(S.studioSig, s.sig), cell(S.date, s.date)));
}

const sigImg = (src?: string | null) => (src ? h('img', { src, alt: '', className: 'ct-sigimg' }) : h('div', { className: 'ct-sigimg empty' }));

/** A signed contract as it was signed: the CRM's copy and the family's copy right after signing. */
export function contractSheet(c: Signed) {
  const T = TEXTS[c.version] ?? V1;
  const fields = h('dl', { className: 'ct-fields' }, ...FIELD_IDS.map((id) => h('div', {},
    h('dt', { textContent: both(T.fields[id]) }),
    h('dd', {}, h('bdi', { dir: id === 'fullNameHe' ? 'rtl' : 'auto', textContent: id === 'birthDate' ? dmy(c.fields[id]) : c.fields[id] })))));
  const confirms = h('div', { className: 'ct-confirms' },
    ...T.confirms.map((p) => h('div', { className: 'ct-check' }, h('span', { className: 'ct-box', textContent: '☑' }), pair(p, 'p', 'ct-em'))),
    h('div', { className: 'ct-check' }, h('span', { className: 'ct-box', textContent: '☑' }), pair(T.final, 'p', 'ct-strong')));
  const studioDone = !!c.studio_signed_at;
  const signatures = signaturesTable(c.version,
    { name: c.fields.fullName, sig: sigImg(c.signature), date: when(c.signed_at) },
    { name: studioDone ? c.studio_name ?? '' : both(W.waitsStudio), sig: sigImg(c.studio_signature), date: studioDone ? when(c.studio_signed_at!) : '' });
  return contractDoc(c.version, c.kind, c.terms, { fields, confirms, signatures });
}

// --- the signature pad ----------------------------------------------------------------
/** A box to sign in with a finger or the mouse. value() is a PNG data URL, or '' while nothing is drawn. */
export function signPad() {
  const canvas = h('canvas', { width: 600, height: 200, className: 'sigpad', ariaLabel: both(W.drawHere) });
  const g = canvas.getContext('2d')!;
  g.lineWidth = 2.5;
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = '#17224a';
  let drawn = false;
  let last: [number, number] | null = null;
  const at = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) * canvas.width) / r.width, ((e.clientY - r.top) * canvas.height) / r.height];
  };
  canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); last = at(e); };
  canvas.onpointermove = (e) => {
    if (!last) return;
    const p = at(e);
    g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke();
    last = p;
    if (!drawn) { drawn = true; node.dispatchEvent(new Event('signed')); }
  };
  canvas.onpointerup = canvas.onpointercancel = () => (last = null);
  const clear = () => { g.clearRect(0, 0, canvas.width, canvas.height); drawn = false; };
  const node = h('div', { className: 'sigbox' }, canvas,
    h('div', { className: 'row' }, h('small', { className: 'muted grow', textContent: both(W.drawHere) }), h('button', { type: 'button', textContent: both(W.clear), onclick: clear })));
  return { node, value: () => (drawn ? canvas.toDataURL('image/png') : ''), clear };
}
