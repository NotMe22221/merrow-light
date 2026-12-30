// Every page the log can print, whatever happened on the night: no holes, no stray marks, no sentence that starts small.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHT_TEXT, LETTERS, PLACES, TEACH, TEACH_BOAT, BRASS, dawnText, endingText, inWords } from '../js/content/story.js';

const clean = (text, where) => {
  assert.ok(text.length > 1, `${where}: empty`);
  assert.doesNotMatch(text, /[{}]|undefined|NaN|null| {2}|^[ .,]|\.\.(?!\.)|the The|The the/, `${where}: ${text}`);
  assert.match(text, /^[A-Z0-9“‘]/, `${where} starts small: ${text}`);
  assert.doesNotMatch(text, /[.?!] [a-z]/, `${where}, a sentence that starts small: ${text}`);
  assert.doesNotMatch(text, /'/, `${where}: a straight quote in “${text}”`);
};

test('every dawn, however it went', () => {
  const nobody = { lost: [], savedCrews: [], savedHere: [], rescued: 0, hornBlasts: 0, homeCounts: {}, homeTonight: [], tries: 0 };
  const cases = [
    {}, { clean: true }, { hornBlasts: 3 }, { hornBlasts: 3, hornOnCreature: true }, { ghostHome: true }, { fireOut: true },
    { lost: ['Bonnie Jean'] }, { lost: ['Bonnie Jean'], savedCrews: ['Bonnie Jean'] }, { lost: ['Bonnie Jean'], savedCrews: ['Bonnie Jean'], savedHere: ['Bonnie Jean'], rescued: 3 },
    { lost: ['Annie Laurie', 'lugger'], savedCrews: ['Annie Laurie'], rescued: 1 }, { lost: ['lugger'] }, { lost: ['lugger', 'lugger'] }, { lost: ['Forget Me Not', 'Provider', 'lugger', 'lugger'] },
    { lost: ['Lady Augusta'], liner: { name: 'Lady Augusta', souls: 205 }, rescued: 213 }, { homeTonight: ['Bonnie Jean'], homeCounts: { 'Bonnie Jean': 3 } }, { rescued: 9 },
    { failed: true, lost: ['Provider', 'lugger'] }, { failed: true, lost: ['Provider'], tries: 1 }, { failed: true, lost: ['Provider'], tries: 2 }, { failed: true },
  ];
  for (let n = 1; n <= 11; n++) for (const [i, c] of cases.entries()) for (const [k, p] of dawnText(n, { ...nobody, ...c }).entries()) clean(p, `night ${n}, case ${i}, paragraph ${k}`);
  for (const p of dawnText(12, { ...nobody, failed: true })) clean(p, 'the twelfth night, failed');
  const said = dawnText(2, { ...nobody, lost: ['lugger', 'lugger'] }).join(' ');
  assert.match(said, /two luggers/i);
  assert.match(dawnText(5, { ...nobody, lost: ['lugger'] }).at(-1), /^A lugger went down/);
  assert.match(dawnText(6, { ...nobody, lost: ['Lady Augusta', 'Ruth'], liner: { name: 'Lady Augusta', souls: 205 } }).join(' '), /The Lady Augusta had 205 people aboard/);
  assert.equal(dawnText(9, { ...nobody, lost: ['Bonnie Jean'], savedCrews: ['Bonnie Jean'], rescued: 0 }).join(' ').match(/Bonnie Jean/g).length, 1);
});

test('ten clean nights in a row are not all told in the same words', () => {
  const lines = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => dawnText(n, { lost: [], savedCrews: [], rescued: 0, hornBlasts: 1, homeCounts: {}, clean: true }).at(-1));
  assert.equal(new Set(lines).size, 10);
});

test('every dusk, letter and place', () => {
  for (let n = 1; n <= 12; n++) {
    const T = NIGHT_TEXT[n];
    clean(T.title, `title ${n}`);
    T.dusk.forEach((p, i) => clean(p, `dusk ${n}, ${i}`));
    T.page?.paragraphs.forEach((p) => clean(p, `page ${n}`));
  }
  for (const [n, L] of Object.entries(LETTERS)) L.paragraphs.forEach((p) => clean(p, `letter ${n}`));
  for (const p of PLACES) { clean(p.name, p.id); clean(p.hint, p.id); if (p.found) clean(p.found, p.id); p.text.forEach((t) => clean(t, p.id)); if (p.needs) assert.ok(PLACES.some((q) => q.id === p.needs)); if (p.needsLetter) assert.ok(LETTERS[p.needsLetter] && p.from > p.needsLetter, `${p.id} can only be found after its letter has been read`); }
  for (const list of [...Object.values(TEACH), [TEACH_BOAT]]) for (const t of list) { clean(t.text, 'teaching'); if (t.touch) clean(t.touch, 'teaching'); assert.ok(t.text.length < 100, `too long to read while steering: ${t.text}`); }
});

test('the ending, with and without the brig, with and without Nan’s letter', () => {
  for (const ghostHome of [true, false]) for (const letters of [{}, { 7: 'wet' }, { 7: 'dry' }]) {
    const p = endingText({ ghostHome, letters });
    p.forEach((x) => clean(x, 'ending'));
    assert.equal(p.length, ghostHome ? 7 : 6);
    assert.equal(p.some((x) => x.includes('the other half')), letters[7] === 'dry');
    assert.equal(p.at(-1), '5 January 1900. Wind west, light. Lamp sound. All well.');
  }
  assert.deepEqual(BRASS.map(([, y]) => y), BRASS.map(([, y]) => y).sort());
  assert.equal(inWords(12), 'twelve');
});
