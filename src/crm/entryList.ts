// The people signed up to an event (or a class on a date) as a list for Excel and print.
import { getLang, t } from './i18n';
import { nameIn, tableButtons, type Row } from './ui';

const label = (f: Row) => f.label?.[getLang()] || f.label?.he || f.label?.ru || f.label?.en || '';

/** `entries` with `students(...)` joined; `fields` = the event's sign-up fields; `paid` = what the Paid column says. */
export function entryListButtons(title: string, entries: Row[], fields: Row[], paid: (e: Row) => string) {
  const nameOf = (e: Row) => (e.students ? nameIn(e.students) : e.guest_name ?? '');
  // Names, phone and email have columns of their own; every other question of the form gets one.
  const extra = fields.filter((f) => !String(f.type).startsWith('name_') && f.type !== 'phone' && f.type !== 'email');
  const answer = (e: Row, f: Row) => {
    const v = e.details?.[f.key];
    if (v == null || v === '') return '';
    return Array.isArray(v) ? v.join(', ') : f.type === 'yesno' ? t(v === 'yes' ? 'yes' : 'no') : String(v);
  };
  const rows = () => [
    ['#', t('name'), t('phone'), t('email'), t('listPlaces'), ...extra.map(label), t('amount'), t('paid'), t('evCame'), t('listNote')],
    ...[...entries].sort((a, b) => Number(!!a.waiting) - Number(!!b.waiting)).map((e, i) => {
      const partnerOf = e.partner_of && entries.find((x) => x.id === e.partner_of);
      return [
        String(i + 1), nameOf(e), e.phone || e.students?.phone || '', e.email || '', String(e.seats ?? 1), ...extra.map((f) => answer(e, f)),
        String(Number(e.amount) || 0), e.waiting ? '' : paid(e), e.came ? '\u2713' : '',
        [e.waiting && t('evWaitingList'), partnerOf && `${t('partnerOf')}: ${nameOf(partnerOf)}`].filter(Boolean).join(' \u00b7 '),
      ];
    }),
  ];
  return tableButtons(() => title, rows);
}
