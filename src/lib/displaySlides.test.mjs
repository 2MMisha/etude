// npm run test:display
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { blockFor, onlyNow } from './displaySlides.ts';

const s = (id, more = {}) => ({ id, type: 'custom', on: true, ...more });
const ids = (list, lang, round, today) => blockFor(list, lang, round, today).map((x) => x.id).join(' ');

const list = [
  s('today'),
  s('v1', { turn: true, langs: ['he'] }),
  s('v2', { turn: true, langs: ['ru'] }),
  s('v3', { turn: true, langs: ['he'] }),
  s('off', { turn: true, on: false }),
  s('news'),
  s('insta', { turn: true }),
  s('review', { turn: true }),
];
assert.equal(ids(list, 'he', 0), 'today v1 news insta');
assert.equal(ids(list, 'he', 1), 'today v3 news review');
assert.equal(ids(list, 'he', 2), 'today v1 news insta');
assert.equal(ids(list, 'ru', 1), 'today v2 news review');
assert.equal(ids(list, 'en', 0), 'today news insta'); // no English video: the group is skipped
assert.equal(ids([s('a', { turn: true }), s('hidden', { on: false }), s('b', { turn: true })], 'he', 0), 'a b');
assert.equal(ids([s('a', { turn: '1' }), s('b', { turn: '1' }), s('c', { turn: '2' }), s('d', { turn: '2' })], 'he', 1), 'b d'); // two groups side by side
const v = (id, files, more) => ({ id, type: 'video', on: true, turn: '1', files, ...more });
const vids = [v('x', { he: '/x-he', ru: '/x-ru' }), v('y', { ru: '/y-ru' }), v('z', { he: '/z-he' }, { until: '2027-01-09' })];
assert.equal(ids(vids, 'he', 1, '2027-01-09'), 'z'); // the language without a file is passed over; the last day counts
assert.equal(ids(vids, 'he', 1, '2027-01-10'), 'x');
assert.equal(ids(vids, 'en', 0), '');
assert.equal(ids([], 'he', 0), '');
// Adverts play first, wherever they are in the list.
assert.equal(ids([s('today'), s('news'), s('ad', { ad: true })], 'he', 0), 'ad today news');
const adv = (id, files, more) => v(id, files, { ad: true, ...more });
const mixed = [
  s('today'),
  adv('a', { he: '/a-he' }),
  adv('b', { he: '/b-he', ru: '/b-ru' }),
  adv('gone', { he: '/g' }, { until: '2027-01-09' }),
  adv('no', { he: '/n' }, { on: false }),
];
assert.equal(ids(mixed, 'he', 0, '2027-01-10'), 'a today'); // in turn, ended and off skipped
assert.equal(ids(mixed, 'he', 1, '2027-01-10'), 'b today');
assert.equal(ids(mixed, 'ru', 0, '2027-01-10'), 'b today'); // only the languages with a file
assert.equal(ids(mixed, 'en', 0, '2027-01-10'), 'today');
assert.equal(ids([s('x', { turn: '1' }), s('ad', { ad: true, turn: '1' })], 'he', 1), 'ad x'); // no group across the border
const at = new Date('2027-01-10T18:00:00Z');
const alone = (only) => onlyNow([s('a'), s('b', { on: false, until: '2027-01-01' })], only, at);
assert.equal(ids([alone({ id: 'b' })], 'he', 0, '2027-01-10'), 'b'); // off the TV and ended, still shown
assert.equal(alone({ id: 'b', until: '2027-01-10T18:00:01Z' })?.id, 'b');
assert.equal(alone({ id: 'b', until: '2027-01-10T18:00:00Z' }), undefined);
assert.equal(alone({ id: 'gone' }), undefined);
assert.equal(alone(undefined), undefined);

// The saved list: known types, unique ids, every video there.
const { slides } = JSON.parse(readFileSync('src/data/display.json', 'utf8'));
assert.equal(new Set(slides.map((x) => x.id)).size, slides.length, 'ids repeat');
for (const x of slides) {
  assert.ok(['today', 'week', 'holiday', 'birthday', 'news', 'instagram', 'review', 'video', 'custom'].includes(x.type), x.type);
  for (const f of [x.src, x.image, ...Object.values(x.files ?? {})]) if (f?.startsWith('/')) assert.ok(existsSync('public' + decodeURIComponent(f)), `${f} is missing`);
}
console.log('display slides: ok');
