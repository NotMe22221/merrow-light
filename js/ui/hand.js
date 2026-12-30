// Handwriting. Words are set one at a time, each a hair off the line and with its own share of ink, so that a paragraph
// reads as written rather than typeset. All of it comes from the text itself: the same page always looks the same.
import { rng, hashString } from '../core/math.js';
import { h, s, said } from './dom.js';

// The page itself loads the keeper's hand and the print. The other hands are fetched once the game is up: the letter-writers and
// Crane whole, and of everybody who has scratched a name in the brass only the letters he needed.
const SCRATCHED = [...new Set('Jn. Ross Thos. Lockhart Robt. Spence A. Crane Wm. Rae P. Innes 1234567890 It likes this one DAE')].sort().join('');
const FONTS = 'https://fonts.googleapis.com/css2?display=swap';
const HANDS = ['Homemade Apple', 'Pinyon Script', 'Playwrite IN'], SCRATCHERS = ['IM Fell English SC', 'Petit Formal Script', 'Mrs Saint Delafield', 'Zeyada', 'Nothing You Could Do'];
const sheet = (families, text) => `${FONTS}${families.map((f) => `&family=${f.replaceAll(' ', '+')}`).join('')}${text ? `&text=${encodeURIComponent(text)}` : ''}`;

export function fetchHands() {
  const links = [[HANDS, ''], [SCRATCHERS, SCRATCHED]].map(([families, text]) => {
    const link = h('link', { rel: 'stylesheet', href: sheet(families, text) });
    // Ask for the letters themselves as well, or a page would be set in some other face until they came.
    link.addEventListener('load', () => families.forEach((f) => document.fonts.load(`20px "${f}"`, text || 'a').catch(() => {})));
    return link;
  });
  document.head.append(...links);
  return () => links.forEach((l) => l.remove());
}

// How each writer holds a pen. drift: how far words wander off the line (em). dip: words written before the nib goes back
// to the well. dry: how pale the ink gets just before that (never so pale that it is hard to read).
const WRITERS = {
  keeper: { drift: 0.035, dip: [9, 16], dry: 0.8 },
  nan: { drift: 0.05, dip: [7, 12], dry: 0.82 },
  isa: { drift: 0.055, dip: [3, 6], dry: 0.78 },
  crane: { drift: 0.008, dip: [18, 26], dry: 0.88 },
};

// Adds text to el as handwriting. washed: a Set of word numbers the sea has taken.
export function write(el, text, writer = 'keeper', washed = null) {
  const W = WRITERS[writer] || WRITERS.keeper;
  const r = rng(hashString(text));
  const words = String(text).split(' ');
  let left = r.int(...W.dip), full = left;
  words.forEach((word, i) => {
    if (i) el.append(' ');
    if (left-- <= 0) { full = left = r.int(...W.dip); }
    const wet = W.dry + (1 - W.dry) * Math.sqrt(Math.max(0, left) / full);
    const gone = washed?.has(i);
    const span = h('span.word', { style: { '--wet': wet.toFixed(2), top: `${r.range(-W.drift, W.drift).toFixed(3)}em` } }, word);
    if (gone) {
      span.classList.add('washed');
      span.setAttribute('aria-hidden', 'true');
      span.style.setProperty('--run', `${r.range(0.02, 0.09).toFixed(3)}em`);
      if (!washed.has(i - 1)) el.append(said('(washed out) ')); // one notice for each run of lost words
    }
    el.append(span);
  });
  return el;
}

// Paragraphs in somebody's hand.
export const written = (paragraphs, writer = 'keeper') => (paragraphs || []).map((p) => write(h(`p.hand.by-${writer}`), p, writer));

// Which words of a letter the sea took: short runs, thicker toward the foot of the page, never the first words or the name
// at the end. Deterministic, and never so many that the sense is lost.
export function washing(paragraphs) {
  const total = paragraphs.reduce((n, p) => n + p.split(' ').length, 0);
  const r = rng(hashString(paragraphs.join('|')) ^ 0x5ea);
  let seen = 0;
  return paragraphs.map((p, k) => {
    const n = p.split(' ').length, out = new Set();
    const signature = k === paragraphs.length - 1 && n < 4;
    for (let i = 0; i < n; i++, seen++) {
      if (signature || seen < 4 || out.has(i)) continue;
      if (!r.chance(0.05 + 0.13 * (seen / total))) continue;
      const run = r.int(1, 3);
      for (let j = 0; j < run && i + j < n; j++) out.add(i + j);
    }
    return out;
  });
}

// The mark the water left where it stopped, and the paler one where it had stopped before.
export function tideMark(seed) {
  const r = rng(hashString(String(seed)));
  const f = (p) => p.map((v) => v.toFixed(1)).join(' ');
  const shore = (y, tilt) => { // slow swells: a few points, joined through their midpoints
    const p = Array.from({ length: 9 }, (_, i) => [-6 + i * 14, y + (i / 8 - 0.5) * tilt + r.range(-2.6, 2.6)]);
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return `M${f(p[0])}${p.slice(1, -1).map((q, i) => `Q${f(q)} ${f(mid(q, p[i + 2]))}`).join('')}L108 ${p[8][1].toFixed(1)}`;
  };
  const line = (d, cls) => ['broad', 'mid', 'fine'].map((w) => s(`path.tide-line.${w}${cls}`, { d }));
  return s('svg.tide', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    line(shore(37, 13), ''), line(shore(71, -9), '.old'));
}

// Runs a list of timed steps, one after another, that can be hurried to the end at any moment.
// steps: [{ wait: ms before the step, run(hurried) }]
export function sequence(steps, { still = false, onEnd } = {}) {
  let i = 0, timer = 0, over = false;
  const end = () => { if (over) return; over = true; clearTimeout(timer); onEnd?.(); };
  const next = () => {
    if (over) return;
    if (i >= steps.length) return end();
    timer = setTimeout(() => { steps[i++].run(false); next(); }, steps[i].wait);
  };
  const finish = () => {
    if (over) return;
    clearTimeout(timer);
    while (i < steps.length) steps[i++].run(true);
    end();
  };
  if (still) finish(); else next();
  return { finish, stop() { over = true; clearTimeout(timer); }, get over() { return over; } };
}
