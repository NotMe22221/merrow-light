// The instruments. Period ones, suggested rather than imitated: a harmonium, a concertina, bowed glass, a felted upright, low
// strings, a music box, people singing; and the plain building blocks (struck buffers, puffs of noise, sliding tones) that the
// effects are made of.
//
// Every function takes a destination node and a start time, schedules one complete sound, and registers its end with the engine.
// At vel 1 each instrument is about -20 LUFS on one middle note, so parts are balanced with plain numbers.
import { TAU, clamp } from '../core/math.js';
import { hz } from './engine.js';
import { PIANO_ZONES, BOX_ZONES } from './bank.js';

// Loudness of each harmonic, first to last.
const SPECTRA = {
  reed: [1, 0.62, 0.55, 0.4, 0.34, 0.24, 0.2, 0.15, 0.12, 0.09, 0.07, 0.05],
  squeeze: [0.75, 1, 0.7, 0.85, 0.55, 0.6, 0.42, 0.36, 0.3, 0.2, 0.17, 0.13, 0.1, 0.07],
  bow: [1, 0.6, 0.48, 0.36, 0.22, 0.2, 0.15, 0.1, 0.09, 0.07, 0.05, 0.04],
  glass: [1, 0.07, 0.03, 0.012],
  brass: [0.7, 1, 0.95, 0.85, 0.7, 0.6, 0.48, 0.38, 0.3, 0.24, 0.18, 0.14, 0.1, 0.08, 0.06, 0.05],
  throat: [1, 0.72, 0.6, 0.42, 0.34, 0.2, 0.15, 0.1, 0.07, 0.05, 0.03],
  voice: [1, 0.7, 0.5, 0.42, 0.36, 0.28, 0.22, 0.18, 0.14, 0.11, 0.09, 0.07, 0.05, 0.04],
};

// How each instrument speaks when it plays a tune, one note at a time.
// two: detune in cents of its pair of reeds or strings; tie: how much sound is left between notes; slide: seconds from pitch to pitch.
const PLAYERS = {
  squeeze: { shape: 'squeeze', two: 5, attack: 0.035, release: 0.05, tie: 0.12, slide: 0, low: 4200, vibrato: 0, level: 0.054 },
  reed: { shape: 'reed', two: 3.5, attack: 0.09, release: 0.12, tie: 0.25, slide: 0, low: 1900, vibrato: 0, level: 0.11 },
  bow: { shape: 'bow', two: 4, attack: 0.22, release: 0.3, tie: 0.6, slide: 0.05, low: 1500, vibrato: 11, level: 0.126 },
  glass: { shape: 'glass', two: 1.5, attack: 0.3, release: 0.7, tie: 0.35, slide: 0.03, low: 0, vibrato: 4, level: 0.108 },
};

export function createVoices(engine, bank) {
  const { ctx, rand, noise, gainNode, filterNode, track, canPlay } = engine;

  // Harmonics start at scattered phases: the same tone, with a lower peak. `soft` waves are the second reed or string of a pair:
  // if both were equally loud they would cancel to nothing each time they beat.
  const waves = {};
  const wave = (name, level) => (waves[name + level] ??= (() => {
    const amps = SPECTRA[name], n = amps.length + 1, re = new Float32Array(n), im = new Float32Array(n);
    amps.forEach((a, i) => { re[i + 1] = a * Math.sin(i * i * 1.9); im[i + 1] = a * Math.cos(i * i * 1.9); });
    let peak = 0;
    for (let k = 0; k < 512; k++) { let v = 0; for (let i = 1; i < n; i++) v += re[i] * Math.cos((i * k * TAU) / 512) + im[i] * Math.sin((i * k * TAU) / 512); peak = Math.max(peak, Math.abs(v)); }
    for (let i = 1; i < n; i++) { re[i] *= level / peak; im[i] *= level / peak; }
    return ctx.createPeriodicWave(re, im, { disableNormalization: true });
  })());
  const osc = (shape, f, t, end, detune = 0, level = 1) => {
    const o = ctx.createOscillator();
    if (SPECTRA[shape]) o.setPeriodicWave(wave(shape, level)); else o.type = shape;
    o.frequency.value = f;
    o.detune.value = detune;
    if ('automationRate' in o.detune) o.detune.automationRate = 'k-rate'; // vibrato needs no more, and it is a quarter of the work
    o.start(t); o.stop(end);
    return o;
  };
  const hiss = (colour, t, end, rate = 1) => {
    const s = ctx.createBufferSource(), b = noise[colour];
    s.buffer = b; s.loop = true; s.playbackRate.value = rate;
    s.start(t, rand() * b.duration * 0.95); s.stop(end);
    return s;
  };
  // A slow wobble that lives and dies with its note. It may begin a little early, so that no two start in step.
  const wobble = (f, depth, t, end) => { const g = gainNode(depth); osc('sine', f, Math.max(ctx.currentTime, t - rand() / f), end).connect(g); return g; };
  // The last two nodes of every voice: level and place.
  const outlet = (dest, kind, end, { level = 0, pan = 0, moves = false } = {}) => {
    const node = gainNode(level);
    let last = node, panner = null;
    if (moves || Math.abs(pan) > 0.02) { panner = ctx.createStereoPanner(); panner.pan.value = clamp(pan, -1, 1); node.connect(panner); last = panner; }
    last.connect(dest);
    return { node, gain: node.gain, pan: panner?.pan, voice: track(kind, end + 0.03, last) };
  };
  // Rise, hold and fall, from silence to silence.
  const shape = (g, t, peak, rise, hold, fall) => {
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + rise);
    if (hold) g.setValueAtTime(peak, t + rise + hold);
    g.exponentialRampToValueAtTime(Math.max(1e-6, peak * 0.025), t + rise + hold + fall * 0.85);
    g.linearRampToValueAtTime(0, t + rise + hold + fall);
  };

  // --- Building blocks ---

  // A buffer from the bank, struck once. `dur` damps it early; `slide` bends its pitch by that ratio on the way out.
  function strike(dest, t, name, { gain = 1, rate = 1, pan = 0, low = 0, n, dur = 0, slide = 1, kind = 'bell' } = {}) {
    if (!canPlay(kind)) return;
    const s = ctx.createBufferSource(), b = n === undefined ? bank.any(name) : bank.get(name, n);
    s.buffer = b;
    s.playbackRate.value = rate;
    const len = Math.min(dur || Infinity, b.duration / rate / Math.min(1, slide)), end = t + len;
    const out = outlet(dest, kind, end, { level: gain, pan });
    (low ? s.connect(filterNode('lowpass', low, 0.5)) : s).connect(out.node);
    if (dur) { out.gain.setValueAtTime(gain, t + len * 0.5); out.gain.linearRampToValueAtTime(0, end); }
    if (slide !== 1) { s.playbackRate.setValueAtTime(rate, t); s.playbackRate.linearRampToValueAtTime(rate * slide, end); }
    s.start(t); s.stop(end + 0.01);
  }

  // A breath of filtered noise, which may sweep from f0 to f1 and cross from pan to pan1.
  function puff(dest, t, { colour = 'pink', filter = 'bandpass', f0 = 800, f1 = f0, q = 0.8, rise = 0.02, hold = 0, fall = 0.3, gain = 1, pan = 0, pan1 = pan, kind = 'puff' } = {}) {
    if (!canPlay(kind)) return;
    const end = t + rise + hold + fall, out = outlet(dest, kind, end, { pan, moves: pan1 !== pan }), f = filterNode(filter, f0, q);
    hiss(colour, t, end + 0.01, rand.range(0.9, 1.1)).connect(f).connect(out.node);
    if (f1 !== f0) { f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, end); }
    if (pan1 !== pan) { out.pan.setValueAtTime(clamp(pan, -1, 1), t); out.pan.linearRampToValueAtTime(clamp(pan1, -1, 1), end); }
    shape(out.gain, t, gain, rise, hold, fall);
  }

  // One tone sliding from f0 to f1: thumps, groans, whistles.
  function tone(dest, t, { wave: w = 'sine', f0 = 100, f1 = f0, slide = 0, rise = 0.004, hold = 0, fall = 0.3, gain = 1, pan = 0, low = 0, vibrato = 0, kind = 'puff' } = {}) {
    if (!canPlay(kind)) return;
    const end = t + rise + hold + fall, out = outlet(dest, kind, end, { pan }), o = osc(w, f0, t, end + 0.01);
    if (f1 !== f0) { o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + (slide || rise + hold + fall)); }
    if (vibrato) wobble(5.4, vibrato, t, end).connect(o.detune);
    (low ? o.connect(filterNode('lowpass', low, 0.6)) : o).connect(out.node);
    shape(out.gain, t, gain, rise, hold, fall);
  }

  // --- Chords ---

  // Common to the three that sustain: pairs of oscillators into one filter and one bow arm, bellows or fingertip.
  function chord(dest, t, midis, dur, { wave: w, cents, low, q = 0.4, level, attack, release, pan = 0, breath, breathDepth, vibrato = 0 }) {
    if (!canPlay('note')) return;
    const end = t + dur + release, out = outlet(dest, 'note', end, { pan }), colour = filterNode('lowpass', low, q);
    const vib = vibrato ? wobble(rand.range(4.8, 5.6), vibrato, t, end) : null;
    for (const m of midis) cents.forEach((c, i) => {
      const o = osc(w, hz(m), t, end + 0.01, c + rand.range(-1, 1), i ? 0.55 : 1);
      if (vib) vib.connect(o.detune);
      o.connect(colour);
    });
    const swell = gainNode(1);
    wobble(breath, breathDepth, t, end).connect(swell.gain);
    colour.connect(swell).connect(out.node);
    const peak = level / Math.sqrt(midis.length * cents.length);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(peak * 0.72, t + attack * 0.6);
    out.gain.linearRampToValueAtTime(peak, t + Math.max(attack, dur * 0.45));
    out.gain.linearRampToValueAtTime(peak * 0.86, t + Math.max(attack + 0.01, dur));
    out.gain.linearRampToValueAtTime(peak * 0.2, t + dur + release * 0.55);
    out.gain.linearRampToValueAtTime(0, end);
  }
  const harmonium = (dest, t, midis, dur, { vel = 0.5, bright = 0.4, attack = 0.35, release = 0.7, pan = 0 } = {}) =>
    chord(dest, t, midis, dur, { wave: 'reed', cents: [-3, 4], low: 700 + 1900 * bright, level: vel * 0.17, attack, release, pan, breath: rand.range(0.2, 0.34), breathDepth: 0.1 });
  const strings = (dest, t, midis, dur, { vel = 0.5, bright = 0.3, attack = 0.9, release = 1.5, pan = 0 } = {}) =>
    chord(dest, t, midis, dur, { wave: 'bow', cents: [-7, 6], low: 380 + 1500 * bright, level: vel * 0.2, attack, release, pan, breath: rand.range(0.3, 0.6), breathDepth: 0.07, vibrato: 7 });

  // A wet finger on the rim: nearly a pure tone, with the drag of the skin heard as a little pitched breath.
  function glass(dest, t, midis, dur, { vel = 0.5, attack = 0.8, release = 1.8, pan = 0 } = {}) {
    chord(dest, t, midis, dur, { wave: 'glass', cents: [-1, 1.6], low: 6000, level: vel * 0.156, attack, release, pan, breath: rand.range(2.6, 3.6), breathDepth: 0.09, vibrato: 3 });
    if (!canPlay('note')) return;
    const end = t + dur + release * 0.6, out = outlet(dest, 'note', end, { pan }), src = hiss('white', t, end + 0.01);
    for (const m of midis.slice(-2)) src.connect(filterNode('bandpass', hz(m), 45)).connect(out.node);
    shape(out.gain, t, vel * 0.2, attack * 0.7, Math.max(0.05, dur - attack), release * 0.6);
  }

  // --- Tunes: one player, one note at a time. notes: [{ t, midi, dur, vel? }] with t in seconds from the start. ---
  function line(dest, t, notes, { voice = 'squeeze', vel = 0.5, pan = 0, bright = 1, attack, tie } = {}) {
    if (!notes.length || !canPlay('note')) return;
    const P = PLAYERS[voice], last = notes[notes.length - 1], end = t + last.t + last.dur + P.release + 0.1;
    const out = outlet(dest, 'note', end, { pan }), g = out.gain, rise = attack ?? P.attack, rest = tie ?? P.tie;
    const pair = [-P.two, P.two].map((c, i) => osc(P.shape, hz(notes[0].midi), t + notes[0].t, end, c, i ? 0.6 : 1));
    let into = out.node;
    if (P.low) { const f = filterNode('lowpass', P.low * bright, 0.5); f.connect(into); into = f; }
    if (voice === 'squeeze') for (const [f, gain, q] of [[950, 5, 1.1], [2500, 6, 1.6]]) { const b = filterNode('peaking', f, q); b.gain.value = gain; b.connect(into); into = b; }
    for (const o of pair) o.connect(into);
    const vib = P.vibrato ? wobble(rand.range(4.9, 5.5), 0, t, end) : null;
    if (vib) for (const o of pair) vib.connect(o.detune);
    g.setValueAtTime(0, t + notes[0].t);
    notes.forEach((n, i) => {
      const at = t + n.t, off = at + n.dur, peak = vel * (n.vel ?? 1) * P.level, next = notes[i + 1];
      const tied = next && next.t - (n.t + n.dur) < 0.02;
      for (const o of pair) if (i) { if (P.slide) o.frequency.setTargetAtTime(hz(n.midi), at - 0.01, P.slide); else o.frequency.setValueAtTime(hz(n.midi), at); }
      const up = Math.min(rise, n.dur * 0.4);
      g.linearRampToValueAtTime(peak * 0.9, at + up);
      g.linearRampToValueAtTime(peak, at + up + (n.dur - up) * 0.4);
      g.linearRampToValueAtTime(peak * 0.82, Math.max(at + up + (n.dur - up) * 0.41, off - P.release * (tied ? 0.8 : 0)));
      g.linearRampToValueAtTime(tied ? peak * rest : 0, tied ? off : off + P.release);
      if (!tied && next) g.setValueAtTime(0, t + next.t);
      if (vib) { vib.gain.setTargetAtTime(0, at, 0.04); if (n.dur > 0.7) vib.gain.setTargetAtTime(P.vibrato, at + 0.35, 0.3); } // held notes warm up
    });
  }

  // People, some way off, who know the words better than the tune. Each has their own idea of pitch and of time.
  function singers(dest, t, notes, { count = 6, vel = 0.5, pan = 0, loose = 1 } = {}) {
    if (!canPlay('note')) return;
    const last = notes[notes.length - 1], end = t + last.t + last.dur + 0.8, out = outlet(dest, 'note', end, { level: vel * 0.34, pan });
    const mix = gainNode(1);
    for (const [f, q, a] of [[560, 4, 1], [1040, 6, 0.5], [2500, 7, 0.16]]) mix.connect(filterNode('bandpass', f, q)).connect(gainNode(a)).connect(out.node);
    for (let s = 0; s < count; s++) {
      const o = osc('voice', 200, t, end, rand.range(-28, 28) * loose), g = gainNode(0), late = rand.range(0, 0.13) * loose, down = s % 3 === 2 ? 0 : -12;
      wobble(rand.range(4.5, 6), rand.range(8, 22), t, end).connect(o.detune);
      o.connect(g).connect(mix);
      g.gain.setValueAtTime(0, t);
      for (const n of notes) {
        const at = t + n.t + late + rand.range(0, 0.05) * loose, amp = rand.range(0.5, 1) / Math.sqrt(count);
        o.frequency.setTargetAtTime(hz(n.midi + down), at - 0.02, 0.035);
        g.gain.setTargetAtTime(amp, at, 0.05);
        if (n === last) g.gain.setTargetAtTime(0, at + n.dur * rand.range(0.5, 0.9), 0.1); // nobody agrees how long to hold it
        else g.gain.setTargetAtTime(amp * 0.25, at + n.dur - 0.12, 0.05);
      }
    }
  }

  // --- Struck keyboards, from the bank ---

  const nearest = (zones, m) => zones.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
  function piano(dest, t, midi, vel = 0.5, { dur = 0, pan = clamp((midi - 62) / 60, -0.4, 0.4) } = {}) {
    const z = nearest(PIANO_ZONES, midi);
    strike(dest, t, 'piano', { n: z, rate: 2 ** ((midi - z) / 12), gain: vel * 0.354, low: 500 + 3600 * vel, pan, dur, kind: 'note' });
  }
  // A bell from the bank at any pitch. The bank's own notes are 600 Hz for a ship's bell and 440 for a harbour's.
  const CAST = { shipbell: 600, dullbell: 600, harbour: 440, ghostbell: 440 };
  const bell = (dest, t, name, midi, opts) => strike(dest, t, name, { rate: hz(midi) / CAST[name], kind: 'bell', ...opts });
  function box(dest, t, midi, vel = 0.5, { pan = 0.15 } = {}) {
    const z = nearest(BOX_ZONES, midi);
    strike(dest, t, 'box', { n: z, rate: 2 ** ((midi - z) / 12) * (1 + rand.range(-0.0012, 0.0012)), gain: vel * 0.35, pan, kind: 'note' });
  }

  return { strike, puff, tone, harmonium, strings, glass, line, singers, piano, box, bell, osc, hiss, wobble, outlet, shape };
}
