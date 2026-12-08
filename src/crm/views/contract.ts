// #/contract/<id>: one signed HOBBY contract as it was signed (text version,
// prices, dates and bank details of that moment), the studio's signature added
// here once, and the browser's print / Save as PDF for the paper copy.
// A contract cannot be changed or deleted (see the migration 20261231000000).
import { db, h, get, ok, nav, flash, state, today } from '../ui';
import { contractSheet, signPad, both, W, type Signed } from '../contract';

const S = {
  back: ['← К клиенту', '← ללקוח'],
  studioTitle: ['Подпись студии', 'חתימת הסטודיו'],
  studioName: ['Имя и фамилия исполнителя', 'שם מלא של נותן השירות'],
  studioSign: ['Подписать от имени студии', 'חתימה בשם הסטודיו'],
};

export async function contractView(id?: string) {
  const c = (await get<(Signed & { id: string; students: { client_id: string } })[]>(
    db!.from('contracts').select('*, students(client_id)').eq('id', id ?? '')))[0];
  if (!c) return h('section', { className: 'card' }, h('p', { className: 'warn', textContent: '?' }));
  const top = h('section', { className: 'card noprint' },
    h('div', { className: 'row' },
      h('a', { className: 'btn', href: `#/client/${c.students.client_id}/reg`, textContent: both(S.back) }),
      h('span', { className: 'grow' }),
      h('button', { type: 'button', className: 'primary', textContent: `🖨 ${both(W.print)}`, onclick: () => print() })));
  if (c.studio_signed_at) return h('div', { className: 'stack sheets' }, top, contractSheet(c));
  // Waiting for the studio: name, signature, today's date.
  const name = h('input', { type: 'text', value: state.me?.full_name ?? '', required: true });
  const pad = signPad();
  const sign = h('button', { type: 'button', className: 'primary', textContent: both(S.studioSign), onclick: async () => {
    const sig = pad.value();
    if (name.value.trim().length < 2 || !sig) return flash(both(W.sigMissing), true);
    if (await ok(db!.rpc('studio_sign_contract', { cid: c.id, name: name.value, sig }))) nav.refresh();
  } });
  return h('div', { className: 'stack sheets' }, top,
    h('section', { className: 'card noprint' },
      h('h2', { textContent: both(S.studioTitle) }), h('p', { className: 'warn', textContent: both(W.waitsStudio) }),
      h('label', { className: 'field' }, h('span', { textContent: both(S.studioName) }), name),
      pad.node, h('p', { className: 'muted', textContent: today().split('-').reverse().join('.') }), sign),
    contractSheet(c));
}
