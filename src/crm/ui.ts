// The CRM's whole "framework": build DOM, show a status line, small controls.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../lib/crmConfig';
import { t, getLang } from './i18n';
import { ico, iconNodes } from '../lib/uiIcons';
import '../lib/keyboard';
import { normName, rankStudents, type Hints } from '../lib/nameMatch';
export { ico, iconNodes };

export type Row = Record<string, any>;
export interface Profile { id: string; email: string; full_name: string; lang: 'he' | 'ru' | 'en'; roles: string[]; active: boolean }

/** Null until src/lib/crmConfig.ts is filled in. Views only run after sign-in, so they use `db!`. */
export const db = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
export const state: { me: Profile | null } = { me: null };

type Child = Node | string | number | false | null | undefined;
/** createElement with props and children — text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  for (const k of kids) if (k != null && k !== false) el.append(typeof k === 'number' ? String(k) : k);
  return el;
}

let timer = 0;
/**
 * The status line at the bottom: green for a moment, red for longer. An open window covers the
 * whole page, whatever the z-index, so unless the line lives inside it, it goes above it (popover).
 */
export function flash(text: string, bad = false) {
  const el = document.getElementById('status')!;
  el.textContent = text;
  el.className = bad ? 'status bad' : 'status';
  el.hidden = false;
  el.removeAttribute('popover'); // also takes it down, to be put above a window opened since
  const modal = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].some((d) => d.matches(':modal') && !d.contains(el));
  if (modal && el.showPopover) {
    el.popover = 'manual';
    el.showPopover();
  }
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    el.hidden = true;
    el.removeAttribute('popover');
  }, bad ? 8000 : 1800);
}

/** Filters remembered while the CRM is open, so coming back to a list finds them as they were. */
const kept = new Map<string, string | boolean>();
export function keep<T extends HTMLInputElement | HTMLSelectElement>(key: string, el: T): T {
  const box = el instanceof HTMLInputElement && el.type === 'checkbox';
  const v = kept.get(key);
  if (v !== undefined) box ? ((el as HTMLInputElement).checked = v as boolean) : (el.value = v as string);
  const save = () => kept.set(key, box ? (el as HTMLInputElement).checked : el.value);
  el.addEventListener('input', save);
  el.addEventListener('change', save);
  return el;
}

type Result<T> = PromiseLike<{ data: T; error: { message: string; code?: string } | null }>;
/** The database refusing a delete because other records point at the row. */
const FOREIGN_KEY = '23503';
/** …or an insert because the same thing is already there (a second charge for one month). */
const DUPLICATE = '23505';
/** Read: the rows, or the error on screen (and thrown, so the view stops). */
export async function get<T>(call: Result<unknown>): Promise<T> {
  const { data, error } = await call;
  if (error) {
    flash(error.message, true);
    throw new Error(error.message);
  }
  return data as T;
}
/** Write: true and "Saved", or false and the database's refusal on screen. */
let saving = 0; // saves on their way
export async function ok(call: Result<unknown>): Promise<boolean> {
  saving++;
  const { error } = await Promise.resolve(call).finally(() => { saving--; setTimeout(idle); });
  flash(error ? (error.code === FOREIGN_KEY ? t('inUse') : error.code === DUPLICATE ? t('duplicate') : error.message) : t('saved'), !!error);
  return !error;
}

/** Redraw the current screen (set by app.ts), keeping the scroll position. */
export const nav: { refresh: () => Promise<void> } = { refresh: async () => {} };

const TEXT_FIELD = 'textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=color])';
const typing = () => !!document.activeElement?.matches(TEXT_FIELD);
let refreshWaiting = false; // a redraw waiting for the person to leave the text field they are typing in, and for its save
const idle = () => { if (refreshWaiting && !saving && !typing()) flushRefresh(); };
/** Redraw after a save, but never while a text field has the cursor: that would wipe what is being typed and drop the keyboard. */
export function refreshWhenIdle() {
  refreshWaiting = true;
  idle();
}
/** Do the waiting redraw now, if there is one (a window closed). */
export function flushRefresh() {
  if (refreshWaiting) { refreshWaiting = false; void nav.refresh(); }
}
// Later than the field's own events; moving on to another text field keeps waiting.
document.addEventListener('focusout', () => setTimeout(idle));

/** Run a button's action once: a second tap while it is still working does nothing (no double payment, charge or entry). */
export async function once<T>(button: HTMLButtonElement, action: () => T | Promise<T>): Promise<T | undefined> {
  if (button.disabled) return;
  button.disabled = true;
  try { return await action(); } finally { button.disabled = false; }
}

// Controls. Each calls back with the new value when the user leaves the field.
export function input(value: unknown, onchange: (v: string, el: HTMLInputElement) => void, props: Record<string, unknown> = {}) {
  const el = h('input', { type: 'text', value: value ?? '', ...props });
  el.onchange = () => onchange(el.value.trim(), el);
  return el;
}
export const number = (value: unknown, onchange: (v: number | null, el: HTMLInputElement) => void, props: Record<string, unknown> = {}) =>
  input(value == null ? '' : Number(value), (v, el) => onchange(v === '' || !isFinite(Number(v)) || Number(v) < 0 ? null : Number(v), el), { type: 'number', min: 0, step: 'any', inputMode: 'decimal', className: 'num', ...props });
export function checkbox(checked: boolean, onchange: (v: boolean, el: HTMLInputElement) => void, props: Record<string, unknown> = {}) {
  const el = h('input', { type: 'checkbox', checked, ...props });
  el.onchange = () => onchange(el.checked, el);
  return el;
}
export function select(options: [string, string][], value: string, onchange: (v: string, el: HTMLSelectElement) => void, props: Record<string, unknown> = {}) {
  const el = h('select', props, ...options.map(([v, label]) => h('option', { value: v, textContent: label, selected: v === value })));
  el.onchange = () => onchange(el.value, el);
  return el;
}
export const field = (label: string, control: Node, className = '') => h('label', { className: `field ${className}` }, h('span', {}, label), control);
export const tick = (label: string, control: Node) => h('label', { className: 'tick' }, control, label);

/** A button that asks "Sure?" on the first click and acts on the second. */
export function sureButton(label: string, action: () => unknown, props: Record<string, unknown> = {}) {
  const b = h('button', { type: 'button', textContent: label, ...props });
  b.onclick = () => {
    if (b.dataset.armed) return void once(b, action);
    b.dataset.armed = '1';
    b.textContent = t('sure');
    b.classList.add('danger');
    setTimeout(() => { delete b.dataset.armed; b.textContent = label; b.classList.remove('danger'); }, 4000);
  };
  return b;
}

/** Today in Israel, as YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
/**
 * Once a month, the first time the Month tab or a client page opens: put the
 * month's fee on every active student who has a price. Only once, so a line
 * deleted on purpose stays deleted; someone who joins later is added from
 * their own page, or with the button on the Month tab.
 */
export async function fillThisMonth() {
  const ym = today().slice(0, 7);
  const { data } = await db!.from('settings').select('value').eq('id', 'filled_month').maybeSingle();
  if (data?.value === ym) return;
  const { error } = await db!.rpc('create_month_charges', { m: `${ym}-01` });
  if (error) return flash(error.message, true);
  await db!.from('settings').upsert({ id: 'filled_month', value: ym });
}
export const money = (n: unknown) => (n == null ? '—' : `${Number(n)} ₪`);
/** A formula or amount that must read left to right inside Hebrew text. */
export const ltr = (text: string) => h('bdi', { dir: 'ltr', textContent: text });
/** The outline of a screen while its data loads: grey shapes where the title, cards and rows will be (crm.css .sk). */
export type SkeletonKind = 'list' | 'tiles' | 'grid' | 'page';
export function skeleton(kind: SkeletonKind = 'list') {
  const bar = (w: string, cls = '') => h('span', { className: `sk-bar ${cls}`, style: `inline-size:${w}` });
  const rows = (n: number) => Array.from({ length: n }, (_, i) => h('div', { className: 'sk-row' }, bar(`${45 + ((i * 17) % 35)}%`, 'strong'), bar(`${25 + ((i * 11) % 30)}%`)));
  const body =
    kind === 'tiles' ? [h('div', { className: 'sk-tiles' }, ...Array.from({ length: 6 }, () => h('div', { className: 'sk-tile' }, bar('55%'), bar('40%', 'big'))))]
    : kind === 'grid' ? [h('div', { className: 'sk-tools' }, bar('6rem', 'btn'), bar('10rem'), bar('6rem', 'btn')), h('div', { className: 'sk-grid' })]
    : kind === 'page' ? [h('div', { className: 'sk-tools' }, bar('6rem', 'pill'), bar('6rem', 'pill'), bar('6rem', 'pill')), h('div', { className: 'sk-fields' }, ...Array.from({ length: 6 }, () => h('div', {}, bar('40%'), bar('100%', 'input'))))]
    : [h('div', { className: 'sk-tools' }, bar('100%', 'input')), ...rows(6)];
  return h('div', { className: 'sk', ariaBusy: 'true', ariaLabel: t('loading') }, h('div', { className: 'card' }, bar('35%', 'title'), ...body));
}

/** A phone number a phone can call with one tap. */
export const telLink = (phone: string | null | undefined) =>
  phone ? h('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}`, dir: 'ltr', className: 'tel', textContent: phone }) : '';
/** Sum of a charge's or quote's discount percentages (shekel discounts are kept under name + '_ils'). */
export const pctOf = (discounts: Row | null | undefined) =>
  Object.entries(discounts ?? {}).reduce((a: number, [k, v]) => (k.endsWith('_ils') ? a : a + Number(v)), 0);
/** Sum of its shekel discounts. */
export const ilsOf = (discounts: Row | null | undefined) =>
  Object.entries(discounts ?? {}).reduce((a: number, [k, v]) => (k.endsWith('_ils') ? a + Number(v) : a), 0);
/** "−10% −50 ₪" for a charge's or quote's discounts ('' when none). */
export const discountText = (discounts: Row | null | undefined) =>
  [pctOf(discounts) && `−${pctOf(discounts)}%`, ilsOf(discounts) && `−${money(ilsOf(discounts))}`].filter(Boolean).join(' ');
/**
 * A discount in percent or in shekels: a number and a % / ₪ switch. Saves (pct, ils) with the
 * unused one at 0; switching the unit keeps the number. onInput (optional) sees it while typing.
 * Saves on leaving the pair, not between the number and the unit: 150 typed before choosing the
 * shekel would otherwise be saved as 100%.
 */
export function discountField(pct: number, ils: number, save: (pct: number, ils: number) => void, opts: { ariaLabel?: string; onInput?: (pct: number, ils: number) => void } = {}) {
  const value = h('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', className: 'num', value: ils > 0 ? ils : pct || '', ariaLabel: opts.ariaLabel ?? '' });
  const unit = h('select', { ariaLabel: opts.ariaLabel ?? '' }, h('option', { value: '%', textContent: '%', selected: !(ils > 0) }), h('option', { value: '₪', textContent: '₪', selected: ils > 0 }));
  const read = (): [number, number] => {
    let v = Math.max(0, Number(value.value) || 0);
    if (unit.value === '%') v = Math.min(100, v);
    return unit.value === '%' ? [v, 0] : [0, v];
  };
  value.oninput = () => opts.onInput?.(...read());
  let dirty = false;
  const store = () => { if (dirty) { dirty = false; save(...read()); } };
  value.onchange = () => { dirty = true; if (document.activeElement === value) store(); }; // Enter: still in the field
  unit.onchange = () => { opts.onInput?.(...read()); dirty = true; store(); };
  const box = h('span', { className: 'row discount' }, value, unit);
  box.addEventListener('focusout', () => setTimeout(() => { if (!box.contains(document.activeElement)) store(); }));
  return box;
}

/** What a table cell shows: typed values and chosen options too, not only plain text. */
function cellText(td: Element): string {
  const parts: string[] = [];
  const walk = (n: Node) => {
    if (n instanceof HTMLButtonElement) return; // actions are not data
    if (n instanceof HTMLSelectElement) return void parts.push(n.selectedOptions[0]?.textContent ?? '');
    if (n instanceof HTMLInputElement) {
      if (n.type === 'checkbox' || n.type === 'radio') return void (n.checked && parts.push('✓'));
      return void parts.push(n.value);
    }
    if (n instanceof HTMLTextAreaElement) return void parts.push(n.value);
    if (n.nodeType === Node.TEXT_NODE) return void parts.push(n.textContent ?? '');
    n.childNodes.forEach(walk);
  };
  walk(td);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** A table as rows of text, without columns that hold only buttons. */
function tableRows(table: HTMLTableElement): string[][] {
  const rows = [...table.rows].map((r) => [...r.cells].map(cellText));
  const keep = (rows[0] ?? []).map((_, i) => rows.some((r) => r[i]));
  return rows.map((r) => r.filter((_, i) => keep[i]));
}

/** "Excel" and "Print" buttons for a list given as rows of text, the first row being the headings. */
export function tableButtons(title: () => string, rows: () => string[][], hasHead = true) {
  const excel = async () => {
    const XLSX = await import('xlsx');
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows()), title().slice(0, 31).replace(/[\\/?*[\]:]/g, ' '));
    XLSX.writeFile(book, `etude-${title().replace(/[^\p{L}\p{N}]+/gu, '-')}-${today()}.xlsx`);
  };
  const printIt = () => {
    // A clean page with only this table, in the screen's direction.
    const w = window.open('', '_blank');
    if (!w) return flash(t('print'), true);
    const d = w.document;
    d.documentElement.dir = document.documentElement.dir;
    d.title = title();
    const style = d.createElement('style');
    style.textContent = 'body{font-family:Heebo,Arial,sans-serif;margin:12mm;font-size:10pt}h1{font-size:14pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:3px 6px;text-align:start;vertical-align:top}th{background:#eee}';
    const [head, ...body] = rows();
    const out = d.createElement('table');
    const row = (cells: string[], tag: 'th' | 'td') => {
      const tr = out.insertRow();
      for (const c of cells) tr.appendChild(Object.assign(d.createElement(tag), { textContent: c }));
    };
    if (hasHead) row(head, 'th');
    else row(head, 'td');
    body.forEach((r) => row(r, 'td'));
    d.head.append(style);
    d.body.append(Object.assign(d.createElement('h1'), { textContent: `${title()} — ${today()}` }), out);
    w.focus();
    w.print();
  };
  const tools = h('div', { className: 'row table-tools noprint' },
    h('button', { type: 'button', title: t('exportExcel'), onclick: excel }, ico('download'), ' Excel'),
    h('button', { type: 'button', title: t('print'), onclick: printIt }, ico('printer'), ` ${t('printShort')}`));
  return tools;
}

/** "Excel" and "Print" above every table with data on a screen (owner, 2026-11-14). */
/** Each cell gets its column's heading (data-label), so on a phone a row shows as a card: "Phone: 050…" (crm.css). */
export function labelCells(root: ParentNode) {
  for (const table of root.querySelectorAll<HTMLTableElement>('table')) {
    if (table.closest('.receipt, .no-cards')) continue;
    const heads = [...(table.tHead?.rows[0]?.cells ?? [])].map((c) => c.textContent?.trim() ?? '');
    if (!heads.length) continue;
    table.classList.add('cards');
    for (const body of table.tBodies) for (const row of body.rows) [...row.cells].forEach((c, i) => { if (heads[i] && !c.dataset.label) c.dataset.label = heads[i]; });
  }
}
// Tables are drawn, redrawn and sorted all over the CRM: label them whenever they change.
let labelling = 0;
new MutationObserver(() => { cancelAnimationFrame(labelling); labelling = requestAnimationFrame(() => labelCells(document)); })
  .observe(document.documentElement, { childList: true, subtree: true });

export function addTableTools(root: HTMLElement) {
  for (const table of root.querySelectorAll<HTMLTableElement>('table')) {
    // Once per table (a view that redraws a table may call this again), and only for real lists.
    if (table.dataset.tools || table.closest('.receipt, .no-tools') || (table.tBodies[0]?.rows.length ?? 0) < 2) continue;
    table.dataset.tools = '1';
    const box = table.closest('.scroll') ?? table;
    const title = () => {
      // The nearest heading above the table names the file and the printout.
      let el: Element | null = box;
      while (el && el !== root) {
        for (let s = el.previousElementSibling; s; s = s.previousElementSibling) {
          const head = s.matches('h1, h2, h3') ? s : s.querySelector('h1, h2, h3');
          if (head?.textContent?.trim()) return head.textContent.trim();
        }
        el = el.parentElement;
      }
      return document.title;
    };
    const tools = tableButtons(title, () => tableRows(table), !!table.tHead);
    // The buttons go on the line of the table's own heading (one above it in the same block,
    // no other table between), so the heading stays close to its table; else just above it.
    let head: Element | null = box.previousElementSibling;
    while (head && !head.matches('h1, h2, h3') && !head.matches('table, .scroll, .card-head')) head = head.previousElementSibling;
    if (head?.matches('.card-head')) {
      if (!head.querySelector('.table-tools')) head.append(tools); else box.before(tools);
    } else if (head?.matches('h1, h2, h3') && !head.parentElement?.matches('.card-head')) {
      const line = h('div', { className: 'card-head' });
      head.before(line);
      line.append(head, tools);
    } else box.before(tools);
  }
}

/** How a student is named in a list: the Hebrew name, and the English one in brackets. */
/** A person's name in a language (the screen's by default): the Hebrew name in Hebrew;
 *  in Russian or English the English name when there is one, else the Hebrew. */
export const nameIn = (r: Row | null | undefined, lang: string = getLang()): string =>
  !r ? '' : lang !== 'he' && String(r.full_name_en ?? '').trim() ? String(r.full_name_en).trim() : r.full_name ?? '';
export const studentLabel = (s: Row) => nameIn(s);

// Nicknames and recent students for the pickers: asked once, again for another person.
const noHints = (): Hints => ({ nicks: [], recent: [] });
let hintData = noHints();
let hintsAsked = false;
let hintsUser: string | null | undefined;
export const hints = () => hintData;
export function forgetHints() {
  hintData = noHints();
  hintsAsked = false;
}
db?.auth.onAuthStateChange((_event, session) => {
  const who = session?.user.id ?? null;
  if (hintsUser !== undefined && who !== hintsUser) forgetHints();
  hintsUser = who;
});
function loadHints() {
  if (!db || hintsAsked) return;
  hintsAsked = true;
  const asked = hintsUser;
  db.rpc('student_hints').then(({ data, error }) => {
    if (error || !data) hintsAsked = false; // silent: the next picker tries again
    else if (asked === hintsUser) hintData = data as Hints;
  }, () => (hintsAsked = false));
}
/** Keep a typed name that didn't find the student who was then chosen. Silent. */
export function rememberName(typed: string, id: string) {
  const nick = normName(typed);
  if (nick.length < 2 || nick.length > 40) return;
  db?.rpc('remember_name', { typed: nick, sid: id }).then(({ error }) => {
    if (!error && !hintData.nicks.some((n) => n.nick === nick && n.student_id === id)) hintData.nicks.push({ nick, student_id: id });
  }, () => {});
}
/** Whether a typed name finds this student as it is (not merely by a guess at a typo). */
export const knows = (s: Row, typed: string) => (rankStudents([s], typed, hintData)[0]?.rank ?? 3) < 3;

/**
 * A student picker with search, instead of the system drop-down: type part of a
 * name in Hebrew or English, choose from the list under the field (tap, or arrows
 * and Enter), × clears it. Behaves like a <select> for the code around it: it has
 * .value (the student id, '' for none) and calls onchange(id) on a choice.
 * `empty` names the "nobody" choice (e.g. "Guest"); `required` refuses the form without a choice.
 * `free`: a name that matches nobody may stay typed (a guest); it is .text, and .value is ''.
 * Names in another language or spelling are suggested too (nameMatch.ts); choosing after a
 * name that found nobody remembers it as that student's nickname.
 */
export function studentPicker(students: Row[], value: string, onchange: (id: string) => void = () => {}, opts: { empty?: string; required?: boolean; ariaLabel?: string; free?: boolean; text?: string } = {}) {
  let current = value;
  const labelOf = (id: string) => { const s = students.find((x) => x.id === id); return s ? studentLabel(s) : ''; };
  const field = h('input', { type: 'text', autocomplete: 'off', placeholder: opts.empty ?? '—', required: !!opts.required, ariaLabel: opts.ariaLabel ?? '', value: labelOf(current) || (opts.free ? opts.text ?? '' : ''), spellcheck: false, autocapitalize: 'words', enterKeyHint: 'done' });
  field.setAttribute('autocorrect', 'off'); // an iPhone would "correct" a guest's name
  const list = h('ul', { className: 'picker-list', role: 'listbox', hidden: true });
  const clear = h('button', { type: 'button', className: 'x', textContent: '×', title: opts.empty ?? '—', ariaLabel: opts.empty ?? '—', hidden: !current });
  const box = h('div', { className: 'picker' }, field, clear, list) as HTMLDivElement & { value: string; text: string };
  let shown: Row[] = [];
  let active = -1;
  let moved = false; // the arrows were used: keep their row
  let missed = ''; // the last typed name that found nobody
  loadHints();
  const choose = (id: string) => {
    const s = students.find((x) => x.id === id);
    const typed = normName(field.value);
    // Not remembered if it was only the start of a name that then found them.
    if (s && missed && !knows(s, missed) && !(typed.startsWith(missed) && knows(s, typed))) rememberName(missed, id);
    missed = '';
    current = id;
    field.value = labelOf(id);
    clear.hidden = !id;
    list.hidden = true;
    onchange(id);
  };
  const draw = () => {
    const q = field.value.trim();
    const ranked = rankStudents(students, q, hintData).slice(0, 50);
    const lost = !!q && !ranked.length;
    shown = lost
      ? hintData.recent.map((id) => students.find((s) => s.id === id)).filter((s): s is Row => !!s).slice(0, 8)
      : ranked.map((r) => r.student);
    // Enter takes the first row only when it is surely meant; a guest's name must not become a student.
    if (!moved) active = lost || (opts.free && ranked[0]?.rank > 1) || !shown.length ? -1 : 0;
    active = Math.min(active, shown.length - 1);
    list.replaceChildren(...shown.map((s, i) => {
      const li = h('li', { role: 'option', textContent: studentLabel(s), ariaSelected: String(i === active) });
      li.onmousedown = (e) => { e.preventDefault(); choose(s.id); }; // before the field loses focus
      return li;
    }));
    // A guest's name: say so in the list, or it would only cover what is under it.
    if (opts.free && q && !current && shown.length && !(ranked[0]?.rank < 2)) {
      list[lost ? 'prepend' : 'append'](h('li', { role: 'option', textContent: `${t('guest')}: ${q}`, onmousedown: (e: Event) => { e.preventDefault(); list.hidden = true; } }));
    }
    if (lost && shown.length) list.prepend(h('li', { role: 'presentation', className: 'picker-note', textContent: t('notFoundPick'), onmousedown: (e: Event) => e.preventDefault() }));
    list.hidden = !shown.length;
  };
  field.onfocus = () => { field.select(); moved = false; draw(); };
  field.oninput = () => {
    if (opts.free && current) { current = ''; clear.hidden = true; onchange(''); } // typing again: a guest until a student is chosen
    const q = normName(field.value);
    // The longest try counts: deleting letters doesn't shorten it.
    if (q.length >= 2 && !missed.startsWith(q) && (rankStudents(students, q, hintData)[0]?.rank ?? 3) === 3) missed = q;
    moved = false;
    draw();
  };
  field.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = Math.max(shown.length, 1);
      active = active < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      moved = true;
      draw();
    } else if (e.key === 'Enter' && !list.hidden) {
      e.preventDefault();
      if (shown[active]) choose(shown[active].id);
      else list.hidden = true;
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault(); // closes the list, not the window it is in
      list.hidden = true;
    }
  };
  // Leaving the field without a choice puts back what was chosen (or nothing).
  field.onblur = () => { list.hidden = true; if (!opts.free || current) field.value = labelOf(current); };
  clear.onclick = () => choose('');
  Object.defineProperty(box, 'value', {
    get: () => current,
    set: (id: string) => { missed = ''; current = id ?? ''; field.value = labelOf(current); clear.hidden = !current; },
  });
  Object.defineProperty(box, 'text', { get: () => (current ? labelOf(current) : field.value.trim()) });
  return box;
}
