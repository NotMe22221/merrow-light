// The performance. Each scene is a list of parts; each part is a generator that writes a bar and yields its length in beats.
// `p` is the player from score.js: p.pad, p.key (piano), p.tine (music box), p.sing (one sustained voice), p.mood (the sea).
//
// The house rule is that silence is part of the music. A watch lasts two hundred seconds and is kept twelve times, so roughly a third
// of it is left to the sea.
import { clamp01, lerp, smoothstep } from '../core/math.js';
import { CALL, LAST_NOTE, LOOKS, THEME_1, THEME_2, DUSK, DAWN, DAWN_AFTER, DAY_1, DAY_2, PERIL, HOME_1, HOME_2, HOME_CLOSE, midi, tune } from './tunes.js';
import { film, arrivals, signs } from './film.js';

// How each instrument carries a tune: level, octave, and where in the world it is standing.
const LEAD = {
  piano: { vel: 0.52 }, box: { vel: 0.36, up: 12 }, reed: { vel: 0.36 }, bow: { vel: 0.44, up: -12 }, glass: { vel: 0.36, up: 12 }, squeeze: { vel: 0.62, strip: 'away' },
};

// --- Gestures shared by the scenes -------------------------------------------------------------------------------------------

function lead(p, name, notes, bar, per, level) {
  const { vel, up = 0, strip } = LEAD[name];
  if (name === 'piano' || name === 'box') {
    for (const n of notes) {
      const beat = n.beat - bar * per;
      if (beat < 0 || beat >= per) continue;
      if (name === 'piano') p.key(n.midi, beat, vel * level * (n.beats >= 2 ? 1 : 0.82)); else p.tine(n.midi + up, beat, vel * level);
    }
  } else if (bar % 4 === 0) p.sing(name, notes, vel * level, { from: bar * per, upto: (bar + 4) * per, up, strip }); // a breath every four bars
}

// The left hand and the inner voices thicken with the number of ships out.
function accompany(p, c, first, n, level) {
  const [a, b, d] = c.hands;
  if (first) p.key(c.bass + 12, 0, 0.3 * level);
  if (n >= 4.5) [a, b, d, b, a].forEach((m, i) => p.key(m, 0.5 + i * 0.5, (0.17 - i * 0.012) * level)); // broken chords, falling away
  else if (n >= 1.8) { p.key(a, 1, 0.17 * level); p.key(b, 1, 0.14 * level); p.key(d, 2, 0.15 * level); }  // rocking
  if (p.look.patter) for (let i = 0; i < 2 + Math.min(3, n / 2); i++) p.key(p.rand.pick(c.hands) + 24, p.rand.int(0, 5) * 0.5 + p.rand.range(0, 0.12), p.rand.range(0.05, 0.13));
}

// One verse. `by` names the instrument with the tune, or nothing. `thick` overrides the traffic. Returns early at dawn.
function* verse(p, V, { by = null, which = 0, pad = p.look.pad, thick, level = 1, bright } = {}) {
  const notes = V.tunes[which % V.tunes.length];
  let bar = 0;
  for (const c of V.chords) {
    p.harmony = c;
    for (let b = 0; b < c.bars; b++, bar++) {
      if (p.over) return;
      const n = thick ?? p.mood.out, late = smoothstep(0.7, 0.95, p.mood.clock);
      if (b === 0) {
        const beats = c.bars * 3;
        p.pad(pad, c.hands, beats, (0.2 + 0.035 * Math.min(n, 4)) * level, { bright: bright ?? lerp(0.28, 0.5, late) });
        p.pad('strings', [c.bass, ...(n >= 3 ? [c.bass + 12] : [])], beats, (0.24 + 0.02 * Math.min(n, 5)) * level, { attack: 0.5, bright: 0.22 });
      }
      accompany(p, c, b === 0, n, level);
      if (by) lead(p, by, notes, bar, 3, level);
      yield 3;
    }
  }
}

// Not quite silence: an open fifth very far down, and sometimes one note, as if somebody had touched the piano in passing.
function* hush(p, bars, per = 3) {
  for (let b = 0; b < bars && !p.over; b++) {
    if (b === 1 && bars > 2) p.pad('strings', [38, 45], per * 2, 0.12, { attack: 2.2, release: 3, bright: 0.12 });
    if (b === bars - 2 && p.rand.chance(0.45)) p.key(p.rand.pick([74, 69, 76]), 0, 0.2);
    yield per;
  }
}

// The last fourteen seconds of a watch.
const RISING = tune('A4:1 C5:2 | B4:1 D5:2 | C5:1 E5:2 | G5:3');
function* daybreak(p) {
  p.tempo = 62;
  p.sing('bow', RISING, 0.4, { up: -12 });
  p.sing('glass', RISING, 0.24);
  let level = 0.8;
  for (const c of DAWN) {
    p.harmony = c;
    p.pad('harmonium', c.hands, c.bars * 3, 0.34 * level, { bright: 0.55 });
    p.pad('strings', [c.bass, c.bass + 7, c.bass + 12], c.bars * 3, 0.34 * level, { bright: 0.35 });
    p.tine(c.hands[2] + 12, 1, 0.22); p.tine(c.hands[1] + 24, 2, 0.16);
    level += 0.14;
    yield c.bars * 3;
  }
  yield 600;
}

// --- The watch ---------------------------------------------------------------------------------------------------------------

function* watch(p) {
  if (p.look.tempo > 120) return yield* gale(p);
  if (p.look === LOOKS.last) return yield* twelfth(p);
  const L = p.look;
  p.tempo = L.tempo;
  yield 3;
  for (let n = 0; !p.over; n++) {
    // First the harmony alone (on the first night, the call is lying in its bass); then the night's own songs; every fourth
    // verse, the Merrow tune.
    const merrow = n % 4 === 3, V = merrow ? (n % 8 === 3 ? THEME_1 : THEME_2) : L.verses[(n >> 1) % L.verses.length];
    const by = n === 0 ? null : merrow ? L.leads[1] : L.leads[(n - 1) % L.leads.length];
    p.tempo = L.tempo * p.rand.range(0.97, 1.03);
    yield* verse(p, V, { by, which: n >> 2 });
    yield* hush(p, L.air + (p.mood.out < 0.8 ? 1 : 0));
  }
  yield* daybreak(p);
}

// Storm. In six, and the bass never stops saying the call: root, fifth, ninth, whatever the root may be.
function* gale(p) {
  const L = p.look;
  p.tempo = L.tempo;
  yield 6;
  for (let n = 0; !p.over; n++) {
    const V = L.verses[n % L.verses.length];
    let bar = 0;
    for (const c of V.chords) {
      p.harmony = c;
      for (let b = 0; b < c.bars && !p.over; b++, bar++) {
        const press = 0.75 + 0.25 * Math.sin((bar / 8) * Math.PI) + 0.35 * p.mood.danger; // each verse leans in and out like a sea
        [0, 7, 14, 0, 7, 14].forEach((up, i) => p.key(c.bass + up, i, (i % 3 ? 0.24 : 0.36) * press, { dur: 1.3, pan: up / 40 - 0.2 }));
        if (b === 0) { p.pad('strings', c.hands, c.bars * 6, 0.3 * press, { attack: 0.3, bright: 0.42 }); p.pad('strings', [c.bass, c.bass + 12], c.bars * 6, 0.3 * press, { attack: 0.2, bright: 0.3 }); }
        if (bar % 2 === 0) p.drum(0.4 * press);
        if (n > 0 && bar % 4 === 0) p.sing('bow', V.tunes[0], 0.5, { from: bar * 6, upto: (bar + 4) * 6 });
        yield 6;
      }
    }
    yield* hush(p, L.air, 6);
  }
  yield* daybreak(p);
}

// Twelfth Night. The tune alone; past the first gate, a bass; past the second, chords; past the third, one chord that will not settle,
// with the E on top of it, for as long as it takes.
const WAITING = { bass: midi('A1'), hands: [midi('G3'), midi('D4'), midi('E4')], bars: 2 };
function* twelfth(p) {
  p.tempo = p.look.tempo;
  yield 3;
  for (let n = 0; !p.over; n++) {
    const V = n % 2 ? THEME_2 : THEME_1, by = ['reed', 'bow', 'piano'][n % 3];
    let bar = 0;
    for (const c of V.chords) {
      if (p.over) break;
      const g = p.mood.gates;
      if (g >= 3) break;
      p.harmony = c;
      if (g >= 1) p.pad('strings', [c.bass, c.bass + 12], 3, 0.3, { attack: 0.5, bright: 0.24 });
      if (g >= 2) { p.pad('harmonium', c.hands, 3, 0.28, { bright: 0.42 }); accompany(p, c, true, 2, 1); }
      if (g < 1 && bar % 4 === 0) p.pad('strings', [38], 12, 0.12, { attack: 3, bright: 0.12 });
      lead(p, by, V.tunes[0], bar, 3, 0.95);
      bar++;
      yield 3;
    }
    if (p.mood.gates >= 3) {
      p.harmony = WAITING;
      const more = Math.min(1, 0.55 + 0.12 * n);
      p.pad('strings', [WAITING.bass, WAITING.bass + 12, ...WAITING.hands], 6, 0.4 * more, { attack: 2, release: 2.4, bright: 0.34 });
      p.pad('glass', [midi('E5'), midi('A5')], 6, 0.2 * more, { attack: 2.2 });
      p.key(midi('E4'), 3, 0.3); p.key(midi('E5'), 4.5, 0.16);
      yield 6;
    } else yield* hush(p, 1);
  }
  yield* daybreak(p);
}

// Danger is heard before the bar line: low strings on the beat, then on the half beat, then with the flat second grinding on top.
function* pulse(p) {
  p.ahead = 0.14;
  for (;;) {
    const d = p.mood.danger, tired = 1 - 0.6 * p.mood.strain;
    if (d < 0.25 || p.over) { yield 0.25; continue; }
    p.thud(73.42, (0.3 + 0.7 * d) * tired);
    if (d > 0.5) p.thud(110, 0.4 * d * tired, 0.25);
    if (d > 0.72) p.thud(77.78, 0.45 * d * tired, 0.5);
    yield p.tempo > 120 ? (d > 0.55 ? 1.5 : 3) : d > 0.55 ? 0.5 : 1;
  }
}

// --- The rest of the day --------------------------------------------------------------------------------------------------------

// The Merrow tune: with the hole in it, or, once somebody has let the creature out, as the ending has it.
const themes = (p) => (p.data.free ? [HOME_1, HOME_2] : [THEME_1, THEME_2]);

function* title(p) {
  const [first, second] = themes(p);
  p.tempo = 56;
  yield 2;
  if (!p.data.again) {
    CALL.slice(0, 2).forEach((m, i) => p.key(m, i, 0.5)); // picked out with one finger
    yield 3;
    p.key(CALL[2], 0, 0.5);
    if (p.data.free) p.key(LAST_NOTE, 3, 0.5);
    p.pad('glass', p.data.free ? [57, 62, LAST_NOTE] : [57, 62], 9, 0.14, { attack: 2.5, release: 3 });
    yield 9;
  }
  for (let box = !!p.data.again; ; box = !box) { // back from the ledger, where it was the piano: the music box has its turn first
    yield* verse(p, first, box ? { by: 'box', pad: 'glass', thick: 1 } : { by: 'piano', pad: 'harmonium', thick: 0 });
    yield* verse(p, second, box ? { by: 'bow', pad: 'strings', thick: 3 } : { by: 'piano', pad: 'harmonium', thick: 2 });
    yield* hush(p, box ? 9 : 5);
  }
}

function* dusk(p) {
  p.tempo = 50;
  yield 3;
  for (let n = 0; ; n++) {
    yield* verse(p, DUSK, { by: n % 2 ? 'reed' : 'piano', which: n, pad: n % 2 ? 'strings' : 'harmonium', thick: 0, level: 0.92 });
    yield* hush(p, 4);
  }
}

// The page after a night. If a name had to be ruled through, somebody first plays one line of the hymn for those in peril.
function* dawn(p) {
  const heavy = p.data.failed || p.data.clean === false;
  p.tempo = 52;
  yield 2;
  if (heavy && !p.data.again) yield* peril(p);
  p.tempo = heavy ? 48 : 56;
  if (p.data.again) yield 6;
  for (;;) {
    yield* verse(p, DAWN_AFTER, { by: heavy ? 'reed' : 'piano', pad: 'harmonium', thick: heavy ? 0 : 2, level: heavy || p.data.again ? 0.8 : 1, bright: 0.5 });
    yield* hush(p, 8);
  }
}
function* peril(p) {
  p.sing('reed', PERIL.tune, 0.42);
  for (const c of PERIL.chords) p.pad('harmonium', c.midis, c.beats, 0.24, { beat: c.beat, attack: 0.25, release: 0.5, bright: 0.3 });
  yield 16;
}

// Daylight and small jobs: one, two-three, on the squeeze-box, and then the player goes off to look for a spanner.
function* day(p) {
  p.tempo = 92;
  yield 3;
  for (let n = 0; ; n++) {
    for (const V of n % 2 ? [DAY_2, DAY_1] : [DAY_1, DAY_2, DAY_1]) {
      let bar = 0;
      for (const c of V.chords) {
        p.harmony = c;
        p.key(c.bass + 12, 0, 0.36, { dur: 1.4 });
        for (const b of [1, 2]) for (const m of c.hands.slice(0, 2)) p.key(m, b, b === 1 ? 0.17 : 0.14, { dur: 0.7 });
        if (bar % 4 === 0) p.sing(n % 2 ? 'reed' : 'squeeze', V.tunes[0], n % 2 ? 0.34 : 0.3, { from: bar * 3, upto: (bar + 4) * 3 });
        bar++;
        yield 3;
      }
    }
    yield 42;
  }
}

// Reading back through the log.
function* ledger(p) {
  const [first, second] = themes(p);
  p.tempo = 50;
  yield 3;
  for (;;) {
    yield* verse(p, second, { by: 'piano', pad: 'harmonium', thick: 0, level: 0.85 });
    yield* hush(p, 9);
    yield* verse(p, first, { by: 'box', pad: 'glass', thick: 0, level: 0.8 });
    yield* hush(p, 9);
  }
}

// --- The ending ----------------------------------------------------------------------------------------------------------------

const HOME = { bass: midi('D2'), hands: [midi('A3'), midi('D4'), LAST_NOTE], bars: 4 };
function* ending(p) {
  if (p.data.again) return yield* lampStillLit(p);
  p.tempo = 54;
  if (!p.data.freed) { // reached without hearing it go: say the call here, and wait
    yield 4;
    CALL.slice(0, 2).forEach((m, i) => { p.key(m, i, 0.5); p.key(m - 12, i, 0.34); });
    yield 3;
    p.key(CALL[2], 0, 0.5); p.key(CALL[2] - 12, 0, 0.34);
    p.pad('strings', [45, 55, 62, 64], 6, 0.2, { attack: 2.4, bright: 0.25 });
    yield 6;
  }

  // The missing note, from the bottom of the sea to the top of the tower.
  p.harmony = HOME;
  p.pad('strings', [38, 45, 50, 57], 12, 0.62, { attack: 2.6, release: 3.5, bright: 0.4 });
  p.pad('harmonium', [62, 66, 69], 12, 0.42, { attack: 2, release: 3, bright: 0.5 });
  p.pad('glass', [78, 81, 86], 12, 0.3, { attack: 3, release: 4 });
  p.key(LAST_NOTE, 0, 0.6); p.key(LAST_NOTE - 12, 0, 0.4);
  [74, 78, 81, 86, 90].forEach((m, i) => p.tine(m, 2 + i * 1.5, 0.26));
  yield 15;

  // Once as a hymn in a small room.
  yield* hymn(p, HOME_1, { level: 0.86, by: ['piano'] });
  yield* hymn(p, HOME_2, { level: 1, by: ['piano', 'bow'] });
  yield 2;
  // And once as if everybody it ever frightened were singing it.
  yield* hymn(p, HOME_1, { level: 1.25, by: ['reed', 'bow', 'glass'], full: true });
  yield* hymn(p, HOME_2, { level: 1.5, by: ['reed', 'bow', 'glass', 'choir'], full: true });
  p.tempo = 48;
  yield* hymn(p, HOME_CLOSE, { level: 1.15, by: ['piano', 'reed', 'bow'], full: false });
  yield 9;
  yield* lampStillLit(p);
}

// Afterwards. A music box runs down, one note further through the call than it used to go.
function* lampStillLit(p) {
  for (let n = 0; ; n++) {
    p.tempo = Math.max(34, 46 - n * 4);
    p.pad('glass', [62, 69], 12, 0.12, { attack: 3, release: 4 });
    p.tine(74, 0, 0.3); p.tine(81, 1, 0.3); yield 3;
    p.tine(76, 0, 0.28); yield 3;
    p.tine(78, 0, 0.3); if (n % 2) p.key(50, 0, 0.24); yield 3;
    yield 21 + Math.min(n, 6) * 6;
  }
}

function* hymn(p, V, { level, by, full = false }) {
  let bar = 0;
  for (const c of V.chords) {
    p.harmony = c;
    for (let b = 0; b < c.bars; b++, bar++) {
      const beats = c.bars * 3, soft = level * 0.3;
      if (b === 0) {
        p.pad('harmonium', c.hands, beats, soft * 1.05, { bright: full ? 0.6 : 0.42, attack: 0.25 });
        p.pad('strings', full ? [c.bass, c.bass + 12, ...c.hands.slice(0, 2)] : [c.bass], beats, soft * (full ? 1.25 : 0.95), { attack: 0.4, bright: full ? 0.48 : 0.25 });
        p.key(c.bass + 12, 0, 0.34 * level);
      }
      if (full) { // running quavers under the second verse
        const [a, m, d] = c.hands;
        [a, m, d, a + 12, d].forEach((k, i) => p.key(k, 0.5 + i * 0.5, 0.15 * level));
        if (bar % 2) p.tine(d + 12, 1.5, 0.16 * level);
      } else { p.key(c.hands[1], 1, 0.15 * level); p.key(c.hands[2], 2, 0.14 * level); }
      for (const name of by) {
        if (name !== 'choir') lead(p, name, V.tunes[0], bar, 3, clamp01(level * (name === 'glass' ? 0.5 : 0.85)));
        else if (bar % 4 === 0) p.choir(V.tunes[0], 0.34, { from: bar * 3, upto: (bar + 4) * 3 });
      }
      yield 3;
    }
  }
}

export const SCENES = { title: [title], dusk: [dusk], watch: [watch, pulse], dawn: [dawn], day: [day], ledger: [ledger], ending: [ending], film: [film, arrivals, signs] };
