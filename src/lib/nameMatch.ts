// Finding a person by a name typed in another language or spelling, or by a nickname.
// It only suggests: a person always chooses. No imports, so Node can run it as it is.

// Russian letters in Latin ones; a to ya in alphabet order, then ё.
const LATIN = 'a b v g d e zh z i y k l m n o p r s t u f kh ts ch sh sch . y . e yu ya'.split(' ').map((x) => x.replace('.', ''));
const lower = (s: string) => s.toLowerCase().normalize('NFC');
/** Lower case, no accents or niqqud. */
const plain = (s: string) => lower(s).normalize('NFD').replace(/\p{M}/gu, '');
/** The same, with Russian letters in Latin ones. */
export const roman = (s: string) => plain(lower(s).replace(/[а-яё]/g, (c) => (c === 'ё' ? 'e' : LATIN[c.charCodeAt(0) - 0x430])));
/** Trimmed, lower case, single spaces: how a nickname is kept. */
export const normName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
// Apostrophes and geresh belong to their word; spaces, dashes and quotes separate words.
const words = (s: string) => plain(s).replace(/['’`׳]/g, '').split(/[\s\-–—־"״()|.,]+/).filter(Boolean);

// The consonant each sound stands for; anything not listed (vowels, h, aleph, ayin, yod) is dropped.
const CODES: Record<string, string> = {};
for (const [code, sounds] of Object.entries({
  B: 'b v w ב в б',
  P: 'p f ph פ ף п ф',
  G: 'g ג г',
  K: 'k c q kh ch ח כ ך ק к х',
  KS: 'x',
  S: 's z sh ts tz sch j ש ס ז צ ץ ж з с ц ч ш щ',
  D: 'd ד д',
  T: 't th ט ת т',
  L: 'l ל л', M: 'm מ ם м', N: 'n נ ן н', R: 'r ר р',
})) for (const s of sounds.split(' ')) CODES[s] = code;

/** A word's consonants, the same for Hebrew, Russian and Latin spellings of a name. */
export function skeleton(word: string) {
  const w = plain(word).replace(/^ו|וו/g, 'v'); // vav is a consonant only at the start or doubled
  return (w.match(/sch|sh|ch|kh|ph|th|ts|tz|./gu) ?? []).map((x) => CODES[x] ?? '').join('').replace(/(.)\1+/g, '$1');
}

/** Edit distance. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const hebrew = (s: string) => /[א-ת]/.test(s);
/** Two consonants alone say little (Elena, Alona, Leon): the vowels must agree too, or, across the Hebrew
 *  script, the name must be written in no other way (`only`: all the person's names are in one script). */
const shortMatch = (typed: string, word: string, only: boolean) =>
  hebrew(typed) !== hebrew(word) ? only : hebrew(word) || distance(roman(typed), roman(word)) <= 1;

function wordRank(typed: string, word: string, only: boolean): number | null {
  if (word.startsWith(typed)) return 0;
  const t = roman(typed), w = roman(word), ts = skeleton(typed), ws = skeleton(word);
  if (w.startsWith(t) || (ts.length >= 3 && ws.startsWith(ts)) || (ts.length === 2 && ws === ts && shortMatch(typed, word, only))) return 2;
  const off = t.length >= 6 ? 2 : t.length >= 4 ? 1 : 0;
  if (off && Math.min(distance(t, w), distance(t, w.slice(0, t.length))) <= off) return 3;
  return ts.length >= 4 && ws.length >= 4 && distance(ts, ws) <= 1 ? 3 : null;
}

/** How well a typed name fits a person's names (all joined by a space): 0 as written,
 *  2 another language or spelling, 3 a typo, null not them. 1 is a learned nickname. */
export function matchRank(typed: string, names: string): number | null {
  const q = words(typed), w = words(names);
  if (!q.length) return null;
  if (plain(names).includes(plain(typed.trim()))) return 0;
  const only = w.every(hebrew) || !w.some(hebrew);
  let worst = 0;
  for (const x of q) {
    let best: number | null = null;
    for (const y of w) {
      const r = wordRank(x, y, only);
      if (r !== null && (best === null || r < best)) best = r;
    }
    if (best === null) return null;
    worst = Math.max(worst, best);
  }
  return worst;
}

/** For search boxes: the name spelled differently. Text with digits is a phone or an ID, not a name. */
export const alike = (typed: string, names: unknown[]) => !/\d/.test(typed) && matchRank(typed, names.join(' ')) !== null;

export interface Hints { nicks: { nick: string; student_id: string }[]; recent: string[] }
type Person = { id?: any; full_name?: any; full_name_en?: any };

/** The students a typed name may mean: best fit first, then the recent ones. Empty text: everyone. */
export function rankStudents<T extends Person>(students: T[], typed: string, hints: Hints): { student: T; rank: number }[] {
  const q = normName(typed);
  const at = new Map(hints.recent.map((id, i) => [id, i]));
  const place = (s: T) => at.get(s.id) ?? at.size;
  const found: { student: T; rank: number }[] = [];
  for (const student of students) {
    let rank = q ? matchRank(q, `${student.full_name ?? ''} ${student.full_name_en ?? ''}`) : 0;
    if (rank !== 0 && q.length >= 2 && hints.nicks.some((n) => n.student_id === student.id && n.nick.startsWith(q))) rank = 1;
    if (rank !== null) found.push({ student, rank });
  }
  // A typo is only guessed at when nothing better fits.
  const sure = found.some((x) => x.rank < 3);
  return found.filter((x) => !sure || x.rank < 3).sort((a, b) => a.rank - b.rank || place(a.student) - place(b.student));
}
