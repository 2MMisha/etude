// npm run test:display
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { blockFor } from './displaySlides.ts';

const s = (id, more = {}) => ({ id, type: 'custom', on: true, ...more });
const ids = (list, lang, round) => blockFor(list, lang, round).map((x) => x.id).join(' ');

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
assert.equal(ids([], 'he', 0), '');

// The saved list: known types, unique ids, every video there.
const { slides } = JSON.parse(readFileSync('src/data/display.json', 'utf8'));
assert.equal(new Set(slides.map((x) => x.id)).size, slides.length, 'ids repeat');
for (const x of slides) {
  assert.ok(['today', 'week', 'holiday', 'birthday', 'news', 'instagram', 'review', 'video', 'custom'].includes(x.type), x.type);
  for (const f of [x.src, x.image]) if (f?.startsWith('/')) assert.ok(existsSync('public' + decodeURIComponent(f)), `${f} is missing`);
}
console.log('display slides: ok');
