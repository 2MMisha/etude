// npm run test:names (invented surnames only: this repo is public).
import assert from 'node:assert/strict';
import { matchRank, rankStudents, roman, skeleton } from './nameMatch.ts';

const s = (id, full_name, full_name_en) => ({ id, full_name, full_name_en });
const all = [
  s('albert', 'אלברט לוי', 'Albert Levi'),
  s('alexander', 'אלכסנדר ברק', 'Alexander Barak'),
  s('mikhail', 'מיכאל דגן', 'Mikhail Dagan'),
  s('faris', 'פארס נחום', 'Faris Nahum'),
  s('mia', 'מיה שחר', 'Mia Shahar'),
  s('mark', 'מארק אלון', 'Mark Alon'),
  s('moshe', 'משה גולן', 'Moshe Golan'),
  s('dana1', 'דנה רגב', 'Dana Regev'),
  s('dana2', 'דנה תמיר', 'Dana Tamir'),
  s('greg', 'גריגורי פלדמן', 'Grigory Feldman'),
];
const none = { nicks: [], recent: [] };
const ids = (typed, hints = none) => rankStudents(all, typed, hints).map((x) => x.student.id);
const finds = (id, ...typed) => { for (const t of typed) assert.deepEqual(ids(t), [id], t); };

assert.equal(roman('Щёлкин Юрий'), 'schelkin yuriy');
assert.equal(skeleton('אלכסנדר'), skeleton('Alexandr'));
assert.equal(skeleton('Михаил'), skeleton('Michael'));

finds('albert', 'Альберт', 'albert', 'אלברט', 'альб');
finds('alexander', 'Александр', 'אלכסנדר', 'Alexandr');
finds('mikhail', 'Михаил', 'Michael');
finds('faris', 'Фарис');
finds('greg', 'Feldmen', 'Feldnan', 'Фельдман');
finds('mia', 'Мия');
assert.equal(matchRank('albert', 'אלברט לוי Albert Levi'), 0);
assert.equal(matchRank('Альберт', 'אלברט לוי Albert Levi'), 2);
assert.equal(matchRank('Feldnan', 'Grigory Feldman'), 3);
assert.equal(matchRank('', 'Albert'), null);

// A nickname is found once learned, and only from two letters.
assert.deepEqual(ids('саша'), []);
const nick = { nicks: [{ nick: 'саша', student_id: 'alexander' }], recent: [] };
assert.deepEqual(rankStudents(all, 'Саш', nick).map((x) => [x.student.id, x.rank]), [['alexander', 1]]);
assert.ok(!ids('с', nick).includes('alexander'));

// Two people with one first name: both, the recent one first.
assert.deepEqual(ids('Dana'), ['dana1', 'dana2']);
assert.deepEqual(ids('дана', { nicks: [], recent: ['dana2'] }), ['dana2', 'dana1']);

assert.deepEqual(ids('Ira Roma'), []);
// Two consonants are not enough by themselves; a name written only in Hebrew is still found.
assert.equal(matchRank('Elena', 'אלונה רגב Alona Regev'), null);
assert.equal(matchRank('Alena', 'אלונה רגב Alina Regev'), 2);
assert.equal(matchRank('Elena', 'ילנה רגב Jelina Regev'), null);
assert.equal(matchRank('Дана', 'דנה רגב'), 2);
assert.equal(ids('').length, all.length);
assert.deepEqual(ids('', { nicks: [], recent: ['moshe', 'mia'] }).slice(0, 3), ['moshe', 'mia', 'albert']);

console.log('name matching: OK');
