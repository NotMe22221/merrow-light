// The night again, at ten times the speed: a small finished piece, exactly as long as the film, in which the night writes the tune.
// The accompaniment is the night's own harmony. Every ship that comes home adds one note to the melody, on the beat and in the chord;
// every ship that is lost takes one of the accompanying voices with her. The last chord falls as the last frame is held.
import { LAST_NOTE, LOOKS, THEME_1, THEME_2 } from './tunes.js';

const REST = 2.8; // seconds between the last chord and the end of the film
const HALF = 0.5; // the finest beat a ship may land on

// One chord to a bar, for as many bars as keep the beat near a walking pace.
function plan(look, land) {
  const flat = (V) => V.chords.flatMap((c) => Array(c.bars).fill(c)), [one, two] = [flat(look.verses[0]), flat(look.verses[1])];
  const count = [8, 10, 12].reduce((a, b) => (Math.abs(land / b - 1.85) < Math.abs(land / a - 1.85) ? b : a));
  return [...one, ...two.slice(two.length - (count - one.length), two.length)].slice(0, count);
}
// Wherever the night began, it ends on the call sounded all at once: root, fifth and ninth. Or, when the creature is out, on the chord
// that has been missing since the first night.
const lastChord = (root, free) => (free ? { bass: 38, hands: [57, 62, LAST_NOTE] } : { bass: root, hands: [root + 19, root + 24, root + 26] });

export function* film(p) {
  const { reel } = p, long = p.data.seconds || 20, land = long - REST, bars = plan(p.look, land), root = bars[0].bass;
  p.ahead = 0.35; // it has to answer to the picture
  reel.grid = [];
  const left = () => land - reel.at - (p.t - p.now); // seconds of film between the bar being written and the last chord
  const has = (voice) => reel.lost < voice; // voices go in this order: the piano, the glass, the bass, the upper reeds

  for (let b = 0; b < bars.length; b++) {
    const c = bars[b], u = b / (bars.length - 1), level = 0.72 + 0.4 * u;
    p.beat = Math.min(1.1, Math.max(0.42, left() / ((bars.length - b) * 3))); // a slow machine shows a slow film: keep with it
    reel.grid.push({ at: p.t, beat: p.beat });
    p.harmony = c;
    p.pad('harmonium', has(4) ? c.hands : c.hands.slice(0, 1), 3, 0.4 * level, { bright: 0.35 + 0.3 * u, attack: b ? 0.18 : 0.05, release: 0.45 });
    if (has(3)) p.pad('strings', u > 0.45 ? [c.bass, c.bass + 12] : [c.bass], 3, 0.42 * level, { attack: 0.12, release: 0.5, bright: 0.25 + 0.2 * u });
    if (has(2) && u > 0.3 && b % 2 === 0) p.pad('glass', [c.hands[1] + 12, c.hands[2] + 12], 6, 0.2 * level, { attack: 0.7, release: 0.9 });
    if (b === 0) { p.key(root + 24, 0, 0.62); p.key(root + 31, 1, 0.62); } // the call, by way of a title
    if (b === 1) p.key(root + 26, 0, 0.6);
    if (has(1)) {
      p.key(c.bass + 12, 0, 0.3 * level);
      const [x, y, z] = c.hands;
      if (u < 0.4) { p.key(y, 1, 0.2 * level); p.key(z, 2, 0.19 * level); } else [x, y, z, y, x].forEach((m, i) => p.key(m, 0.5 + i * 0.5, (0.23 - i * 0.012) * level));
    }
    if (p.look === LOOKS.last && b % 4 === 0) p.sing('reed', b < 8 ? THEME_1.tunes[0] : THEME_2.tunes[0], 0.5, { from: (b < 8 ? b : 4) * 3, upto: (b < 8 ? b + 4 : 8) * 3 }); // only one ship that night
    yield 3;
  }

  const c = lastChord(root, reel.free);
  p.beat = 0.55;
  reel.grid.push({ at: p.t, beat: p.beat });
  reel.landed = c;
  p.harmony = c;
  p.pad('harmonium', c.hands, 2.2, 0.46, { attack: 0.06, release: 1, bright: 0.55 });
  if (has(3)) p.pad('strings', [c.bass, c.bass + 12, c.bass + 19], 2.2, 0.5, { attack: 0.08, release: 1.1, bright: 0.35 });
  p.key(c.bass, 0, 0.5); p.key(c.bass + 12, 0, 0.42); p.key(c.hands[2], 0, 0.4);
  p.bell('harbour', c.bass + 24, 0, 0.1, { dur: 2.6 });
  [c.hands[1] + 12, c.hands[2] + 12, c.hands[1] + 24].forEach((m, i) => p.tine(m, 0.5 + i * 0.5, 0.34 - i * 0.05));
}

// The next place on the grid that has not already gone by.
function slot(p) {
  const soon = p.now + 0.03, bar = p.reel.grid?.findLast((g) => g.at <= soon + 0.001) || p.reel.grid?.[0];
  if (!bar) return null;
  const k = Math.max(0, Math.ceil((soon - bar.at) / (bar.beat * HALF)));
  return { t: bar.at + k * bar.beat * HALF, strong: k % 2 === 0 };
}

// The tune. It wanders by the nearest note of the chord, turning when it comes to the edge of its range, and the range climbs as the
// harbours fill.
export function* arrivals(p) {
  const { reel } = p;
  let at = 0, last = 0, way = 1, n = 0;
  p.ahead = 0.01; // it looks up thirty times a second
  yield 0.02;
  for (;;) {
    p.t = p.now + 0.02;
    const S = slot(p), c = p.harmony;
    if (reel.home.length && S && c && S.t > at + 0.02 && reel.at < (p.data.seconds || 20) - 1.2) {
      const kind = reel.home.shift(), floor = 72 + Math.min(9, n), tones = [];
      for (const m of [c.bass, ...c.hands]) for (let k = m; k <= floor + 15; k += 12) if (k >= floor && !tones.includes(k)) tones.push(k);
      tones.sort((a, b) => a - b);
      const onward = tones.filter((m) => (m - last) * way > 0);
      if (!onward.length) way = -way;
      const from = onward.length ? onward : tones.filter((m) => m !== last);
      last = way > 0 ? from[0] : from[from.length - 1];
      if (n % 4 === 3) way = -way; // four notes one way is a scale; a tune turns
      p.t = S.t;
      const loud = S.strong ? 1 : 0.84;
      if (kind === 'steamer' || kind === 'liner') { p.bell('harbour', last - 12, 0, 0.13 * loud, { dur: 2.4 }); p.tine(last, 0, 0.42 * loud); }
      else if (kind === 'brig' || kind === 'barge' || kind === 'whaler') { p.bell('shipbell', last, 0, 0.13 * loud, { dur: 2 }); p.tine(last, 0, 0.34 * loud); }
      else p.tine(last, 0, 0.62 * loud);
      at = S.t;
      n++;
    }
    yield 0.03;
  }
}

// The few other things in the night that are given a gesture.
export function* signs(p) {
  const { reel } = p;
  p.ahead = 0.01;
  yield 0.02;
  for (;;) {
    p.t = p.now + 0.02;
    const S = reel.signs.length && slot(p), c = p.harmony;
    if (S && c) {
      const what = reel.signs.shift();
      p.t = S.t;
      if (what === 'sink') p.key(c.bass, 0, 0.95, { dur: 0.24, pan: 0 });
      else if (what === 'midnight') [[c.bass + 24, 0], [c.hands[1] + 12, 0.25], [c.hands[2] + 12, 0.5], [c.hands[1] + 24, 0.75], [c.hands[2] + 24, 1]].forEach(([m, b], i) => { p.bell(i ? 'shipbell' : 'harbour', m, b, 0.15 - i * 0.018, { dur: 2.6, pan: (i % 2 ? 1 : -1) * 0.12 * i }); });
      else if (what === 'creature:surface') p.sing('bow', [{ beat: 0, beats: 1.5, midi: 38 }, { beat: 1.5, beats: 2, midi: 45 }], 0.8);
      else if (reel.landed) [62, 69, 64, LAST_NOTE].forEach((m, i) => p.tine(m + 12, i * 0.5, 0.5)); // free at the very last frame: say all of it at once
      else [62, 69, 64].forEach((m, i) => { p.tine(m + 12, i * 0.5, 0.5); p.bell('shipbell', m + 12, i * 0.5, 0.1, { dur: 2.4 }); }); // and the fourth note is the last chord
    }
    yield 0.05;
  }
}
