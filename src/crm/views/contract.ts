// #/contract/<id>: one signed HOBBY contract as it was signed (text version,
// prices, dates and bank details of that moment, the typed full name and date),
// with the browser's print / Save as PDF for a paper copy. A contract cannot be
// changed or deleted (migration 20261231000000).
import { db, h, get } from '../ui';
import { contractSheet, both, W, type Signed } from '../contract';

export async function contractView(id?: string) {
  const c = (await get<(Signed & { id: string; students: { client_id: string } })[]>(
    db!.from('contracts').select('*, students(client_id)').eq('id', id ?? '')))[0];
  if (!c) return h('section', { className: 'card' }, h('p', { className: 'warn', textContent: '?' }));
  return h('div', { className: 'stack sheets' },
    h('section', { className: 'card noprint' },
      h('div', { className: 'row' },
        h('a', { className: 'btn', href: `#/client/${c.students.client_id}/reg`, textContent: both(['← К клиенту', '← ללקוח']) }),
        h('span', { className: 'grow' }),
        h('button', { type: 'button', className: 'primary', textContent: `🖨 ${both(W.print)}`, onclick: () => print() }))),
    contractSheet(c));
}
