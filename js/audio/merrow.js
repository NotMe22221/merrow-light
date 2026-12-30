// The two great voices: the rock's horn, and the creature under it. They have the same three notes (tunes.js, CALL), which is the
// whole of the story. The horn has them in order and shouts. The creature has all of them from the beginning, and cannot put them
// together: out of order while it is frightened, in order but flat when it answers, only the first two when it asks. It gets them
// right once, outside the gap, with the way home in front of it.
import { clamp } from '../core/math.js';
import { hz } from './engine.js';

const D = 38, A = 45, E = 40; // the call, two octaves below where the tune has it
const LEVEL = 0.14;           // of its voice at gain 1

export function createMerrow({ engine, voices }) {
  const { rand, gainNode, filterNode, to } = engine;
  const { osc, hiss, wobble, outlet, puff, tone, strike } = voices;

  // One long breath through several notes. notes: [{ midi, dur, vel, bend: semitones it has drifted by the end, gap: silence after }].
  // growl: 0..1, how far the throat shakes. low: how much of it gets through whatever is in between.
  function sing(dest, t, notes, { gain = 1, pan = 0, low = 900, growl = 0, slide = 0.14, attack = 0.32, release = 0.9, sub = 0.5, breath = 0.2 } = {}) {
    const last = notes[notes.length - 1], length = notes.reduce((s, n) => s + n.dur + (n.gap || 0), 0) - (last.gap || 0), end = t + length + release;
    const out = outlet(dest, 'note', end, { pan }), g = out.gain, first = hz(notes[0].midi);
    const top = filterNode('lowpass', low, 0.6), vowel = filterNode('peaking', 360, 1.5), throat = gainNode(1);
    vowel.gain.value = 8;
    const reeds = [osc('throat', first, t, end, -5, 0.5), osc('throat', first, t, end, 6, 0.32)], chest = osc('sine', first / 2, t, end), cords = [...reeds, chest];
    for (const o of reeds) o.connect(vowel);
    vowel.connect(top); chest.connect(gainNode(0.5 * sub)).connect(top);
    hiss('pink', t, end, 0.7).connect(filterNode('bandpass', Math.min(620, low * 0.7), 0.9)).connect(gainNode(breath)).connect(throat);
    top.connect(throat).connect(out.node);
    const waver = wobble(3.1, 8 + 14 * growl, t, end);
    for (const o of cords) waver.connect(o.detune);
    if (growl) wobble(rand.range(19, 24), 0.42 * growl, t, end).connect(throat.gain);

    g.setValueAtTime(0, t);
    let at = t;
    notes.forEach((n, i) => {
      const f = hz(n.midi), vel = gain * LEVEL * (n.vel ?? 1), off = at + n.dur, tied = i < notes.length - 1 && !n.gap;
      cords.forEach((o) => {
        const k = o === chest ? 0.5 : 1;
        if (i) o.frequency.setTargetAtTime(f * k, at - slide * 0.5, slide / 2.5);
        if (n.bend) o.frequency.setTargetAtTime(f * k * 2 ** (n.bend / 12), at + n.dur * 0.55, n.dur * 0.3);
      });
      vowel.frequency.setTargetAtTime(n.midi === A ? 520 : 340, at, 0.2); // it opens its mouth on the high one
      const up = Math.min(attack, n.dur * 0.5);
      g.linearRampToValueAtTime(vel * 0.85, at + up);
      g.linearRampToValueAtTime(vel, at + up + (n.dur - up) * 0.5);
      g.linearRampToValueAtTime(vel * (tied ? 0.55 : 0.75), off);
      if (n.gap) { g.linearRampToValueAtTime(0, off + Math.min(0.4, n.gap * 0.7)); g.setValueAtTime(0, off + n.gap); }
      at = off + (n.gap || 0);
    });
    g.setTargetAtTime(0, t + length, release / 4.5);
    g.linearRampToValueAtTime(0, end);
    return length;
  }

  // --- What it sings, and when ---------------------------------------------------------------------------------------------------------

  // Nights 8 and 9, and any night that is not in the log: all three notes, never in order, and the last one gives way.
  const LOST = [
    [{ midi: E, dur: 0.95, vel: 0.8 }, { midi: A, dur: 1.05 }, { midi: D, dur: 1.5, bend: -1.6 }],
    [{ midi: A, dur: 1.1 }, { midi: D, dur: 0.8, vel: 0.8 }, { midi: E, dur: 1.6, bend: -2.2 }],
    [{ midi: E, dur: 0.8, vel: 0.75 }, { midi: D, dur: 0.75, vel: 0.85 }, { midi: A, dur: 1.9, bend: -3 }],
  ];
  // The ear is told how large it is by how slowly it can change its mind.
  function lost(t, P) { return sing(to('deep'), t, rand.pick(LOST), { gain: 1.1 * P.gain, pan: P.pan, growl: 0.75, low: 1100, breath: 0.32, slide: 0.3 }); }
  // Later on it is only asking. A question, on two notes; on Twelfth Night, one more of them for every gate it has been brought through.
  function ask(t, P, gates = 2) {
    const notes = [[{ midi: D, dur: 1.5, bend: 1.4 }], [{ midi: D, dur: 1, vel: 0.85 }, { midi: A, dur: 1.9 }], [{ midi: D, dur: 0.9, vel: 0.85 }, { midi: A, dur: 1.2, gap: 0.3 }, { midi: E, dur: 0.45, vel: 0.5, bend: -1 }]];
    return sing(to('deep'), t, notes[clamp(gates - 1, 0, 2)], { gain: 0.85 * P.gain, pan: P.pan, low: 760, breath: 0.14, slide: 0.22 });
  }
  // The horn's notes given back, as near as it can manage: in order, late on the last one, and flat.
  function answer(t, P, { gain = 0.75, flat = 0.55, wait = 0.18 } = {}) {
    return sing(to('deep'), t, [{ midi: D, dur: 1.15, vel: 0.85 }, { midi: A, dur: 1.45, gap: wait }, { midi: E, dur: 2.9, bend: -flat }], { gain: gain * P.gain, pan: P.pan, low: 820, breath: 0.16, attack: 0.45, slide: 0.24, release: 1.6 });
  }
  // All the way through and in the right order.
  function entire(t, P) {
    return sing(to('deep'), t, [{ midi: D, dur: 0.95, vel: 0.9 }, { midi: A, dur: 1.2 }, { midi: E, dur: 2.2, vel: 0.95 }], { gain: 0.9, pan: P.pan * 0.5, low: 1500, breath: 0.12, attack: 0.3, slide: 0.12, release: 0.8 });
  }
  // And the note that was missing, a step above the last one, going down with it into the sea.
  function freed(t, P) {
    sing(to('deep'), t, [{ midi: E, dur: 0.12, vel: 0.9 }, { midi: E + 2, dur: 4.6 }], { gain: 0.9, pan: P.pan * 0.5, low: 1700, breath: 0.12, attack: 0.1, slide: 0.3, release: 4 });
    sing(to('deep'), t + 0.5, [{ midi: E + 14, dur: 4.2, vel: 0.5 }], { gain: 0.5, pan: -P.pan * 0.5, low: 2200, sub: 0, breath: 0.05, attack: 1.4, release: 4 });
  }
  // Long afterwards, to nobody in particular: all four of them, the way one hums a thing one has known for years.
  function whole(t, P) {
    return sing(to('deep'), t, [{ midi: D, dur: 1.4, vel: 0.8 }, { midi: A, dur: 1.9 }, { midi: E, dur: 1.4, vel: 0.85 }, { midi: E + 2, dur: 3.2, vel: 0.95 }], { gain: 0.36, pan: P.pan * 0.5, low: 950, breath: 0.1, attack: 0.5, slide: 0.22, release: 2.8 });
  }
  function hurt(t, P) { // short, and nothing like a roar
    sing(to('deep'), t, [{ midi: A + 5, dur: 0.28, vel: 1 }, { midi: A, dur: 0.75, bend: -4, vel: 0.8 }], { gain: 1.05 * P.gain, pan: P.pan, low: 1300, attack: 0.05, slide: 0.1, growl: 0.2, breath: 0.35, sub: 0.3 });
  }
  // From under the parlour floor, by daylight. Through stone; or, later, through a wall with its side against it.
  function under(t, close) {
    if (close) return sing(to('parlour'), t, [{ midi: D, dur: 0.95, vel: 0.85 }, { midi: A, dur: 1.2, vel: 0.95 }, { midi: E, dur: 3.4, bend: -0.12 }], { gain: 0.95, low: 760, breath: 0.24, attack: 0.3, slide: 0.18, release: 1.8 });
    return sing(to('parlour'), t, [{ midi: D, dur: 1.5, vel: 0.85 }, { midi: A, dur: 1.8, vel: 0.95 }, { midi: E, dur: 4.6, bend: -0.3 }], { gain: 0.8, low: 430, breath: 0.1, attack: 0.7, slide: 0.3, release: 2.4, sub: 0.7 });
  }

  // --- The horn ------------------------------------------------------------------------------------------------------------------------

  // Into the air close by, and out to the cliffs, which send it back.
  const mouth = gainNode(1), cliffs = gainNode(0.4);
  mouth.connect(to('near')); mouth.connect(cliffs).connect(to('far'));

  const BLAST = [[50, 0, 0.62], [57, 0.62, 0.95], [52, 1.57, 1.35]], LENGTH = 2.92; // D, A, E
  // level 1: patched with what there was, short of wind and flat at the end. level 2: with a new reed. soft: let down to half pressure.
  function horn(t, level, soft) {
    const end = t + LENGTH + 0.6, worn = level < 2 && !soft, out = outlet(mouth, 'note', end, {}), g = out.gain, peak = soft ? 0.135 : 0.17;
    const bell = filterNode('lowpass', 500, 0.8), rasp = gainNode(1), pipes = [osc('brass', hz(50), t, end, 0, 0.6), osc('brass', hz(50), t, end, soft ? 9 : 26, 0.42)]; // two tones that disagree: that is the beating
    if (!worn) pipes.push(osc('brass', hz(38), t, end, -6, soft ? 0.2 : 0.34));
    for (const o of pipes) o.connect(bell);
    if (!soft) wobble(31, worn ? 0.2 : 0.12, t, end).connect(rasp.gain); // the piston
    if (worn) { const shake = wobble(5.6, 13, t, end); for (const o of pipes) shake.connect(o.detune); }
    hiss('white', t, end).connect(filterNode('bandpass', worn ? 1500 : 1100, 0.7)).connect(gainNode(worn ? 0.13 : 0.05)).connect(rasp);
    bell.connect(rasp).connect(out.node);

    g.setValueAtTime(0, t);
    BLAST.forEach(([m, at, dur], i) => {
      const last = i === 2;
      pipes.forEach((o, k) => {
        const f = hz(k === 2 ? m - 12 : m), sag = worn && last ? 0.962 : 1;
        if (i) o.frequency.setTargetAtTime(f, t + at, 0.022); else o.frequency.setValueAtTime(f * 0.97, t);
        if (!i) o.frequency.linearRampToValueAtTime(f, t + 0.12);
        if (sag < 1) o.frequency.setTargetAtTime(f * sag, t + at + 0.3, 0.5);
        if (last && !soft) o.frequency.setTargetAtTime(f * (sag < 1 ? 0.6 : 0.5), t + at + dur, 0.03); // the grunt, as the wind is cut off
      });
      g.linearRampToValueAtTime(peak * (last ? 1 : 0.9), t + at + (i ? 0.07 : soft ? 0.3 : 0.09));
      g.linearRampToValueAtTime(peak * (last ? 0.92 : 0.78), t + at + dur - 0.02);
    });
    const high = soft ? 620 : worn ? 1250 : 2300;
    bell.frequency.setValueAtTime(high * 0.35, t);
    bell.frequency.linearRampToValueAtTime(high, t + (soft ? 0.7 : 0.16));
    bell.frequency.setTargetAtTime(high * 0.35, t + LENGTH, 0.05);
    g.linearRampToValueAtTime(soft ? 0 : peak * 0.95, t + LENGTH + (soft ? 0.55 : 0.05));
    if (!soft) g.linearRampToValueAtTime(0, t + LENGTH + 0.34);

    puff(to('near'), t - 0.03, { colour: 'white', filter: 'highpass', f0: 1800, rise: 0.02, fall: 0.16, gain: soft ? 0.03 : 0.08 });
    puff(to('near'), t + LENGTH + 0.1, { f0: 1500, f1: 420, rise: 0.12, fall: 0.9, gain: soft ? 0.03 : 0.07 });
    return LENGTH;
  }
  // The third night. Some seconds after the last blast, from a long way off, in the fog: the same thing, not quite.
  const echo = (t) => sing(to('deep'), t, [{ midi: D + 12, dur: 0.7, vel: 0.8 }, { midi: A + 12, dur: 1, gap: 0.12 }, { midi: E + 12, dur: 1.7, bend: -0.8 }], { gain: 0.24, pan: 0.35, low: 520, breath: 0.05, attack: 0.4, slide: 0.3, release: 1.8 });

  // --- Its weight in the water ------------------------------------------------------------------------------------------------------------

  function surface(t, P) {
    puff(to(P.strip), t, { colour: 'brown', filter: 'lowpass', f0: 320, rise: 0.7, fall: 1.9, gain: 0.5 * P.gain, pan: P.pan });
    puff(to(P.strip), t + 0.35, { colour: 'white', filter: 'highpass', f0: 1400, f1: 2600, rise: 0.8, fall: 2.4, gain: 0.05 * P.gain, pan: P.pan }); // water running off it
    puff(to('deep'), t + 0.9, { f0: 520, f1: 260, q: 1.6, rise: 0.22, hold: 0.45, fall: 1.4, gain: 0.55 * P.gain, pan: P.pan }); // and it breathes out
  }
  function dive(t, P, gently) {
    puff(to(P.strip), t, { f0: 900, f1: 170, q: 0.6, rise: gently ? 0.9 : 0.12, fall: 1.7, gain: (gently ? 0.2 : 0.4) * P.gain, pan: P.pan });
    tone(to('deep'), t + 0.1, { f0: 74, f1: 33, rise: 0.1, fall: 1.3, gain: 0.2 * P.gain, pan: P.pan });
    for (let i = 0; i < 6; i++) strike(to(P.strip), t + 0.7 + i * rand.range(0.1, 0.22), 'bubble', { gain: 0.07 * P.gain, rate: rand.range(0.35, 0.7), pan: P.pan, kind: 'drop' });
  }

  return { lost, ask, answer, entire, freed, whole, hurt, under, horn, echo, surface, dive, HORN: LENGTH };
}
