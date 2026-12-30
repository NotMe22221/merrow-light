// One sound for each thing that happens. Every effect is placed where it happened: left or right, near or far, dry or lost in the
// distance. Anything longer than a second or two is told in steps through later(), which counts game time, so that a pause menu does
// not have a ship sinking behind it.
import { clamp, clamp01, lerp } from '../core/math.js';
import { hz } from './engine.js';
import { midi } from './tunes.js';

// Her bell: which casting, what note, how loud. The smaller the vessel the higher it rings.
const BELLS = {
  smack: ['shipbell', 83, 0.6], cutter: ['shipbell', 81, 0.58], whaler: ['shipbell', 79, 0.7], barge: ['dullbell', 76, 0.64], brig: ['shipbell', 74, 0.66],
  steamer: ['shipbell', 69, 0.42], liner: ['shipbell', 62, 0.36], lifeboat: ['shipbell', 88, 0.42], ghost: ['ghostbell', 69, 0.42],
};
const WHISTLES = { steamer: [62, 69, 74], liner: [50, 57, 62] };
const IRON = new Set(['steamer', 'liner']);
// The major chord that sits best on top of whatever the score is doing: the one that shares most notes with it and grates on none.
// Over D minor it is F, over A minor C. It is never D major: that one is being kept (tunes.js).
function brightest(c, flat) {
  const roots = flat ? [5, 10, 0, 3] : [5, 0, 7];
  if (!c) return roots[0];
  const there = new Set([c.bass, ...c.hands].map((m) => m % 12));
  const fit = (r) => [r, r + 4, r + 7].reduce((sum, n) => sum + (there.has(n % 12) ? 2 : 0) - (there.has((n + 1) % 12) || there.has((n + 11) % 12) ? 3 : 0), 0);
  return roots.reduce((a, b) => (fit(b) > fit(a) ? b : a));
}

export function createEffects({ engine, voices, score, chimes, later, sea }) {
  const { ctx, rand, gainNode, filterNode, to, place, dip } = engine;
  const { strike, puff, tone, harmonium, box, bell, osc, hiss, outlet, shape } = voices;
  const last = new Map(); // when each ship last made each kind of noise
  const now = () => ctx.currentTime;
  const tooSoon = (what, seconds) => { const t = now(); if (t - (last.get(what) ?? -99) < seconds) return true; last.set(what, t); if (last.size > 200) last.clear(); return false; };

  const shipOf = (id) => sea()?.ships?.find((s) => s.id === id);
  const spot = (ev) => { const s = ev.x === undefined ? shipOf(ev.id) : ev; return s ? place(s.x, s.y) : place(0, 120); };
  const havenOf = (id) => { const h = sea()?.night?.havens?.find((q) => q.id === id); return h ? place(h.x, h.y) : place(0, 90); };

  // The nearest note that belongs to the night's scale, so that no bell ever argues with the music.
  function tuned(note) {
    const classes = score.look().glow.split(' ').map((n) => midi(`${n}4`) % 12);
    for (const d of [0, -1, 1, -2, 2]) if (classes.includes((note + d + 120) % 12)) return note + d;
    return note;
  }
  function ringShip(ship, t, P, { gain = 1, dur = 0, low = 0 } = {}) {
    const [cast, note, loud] = BELLS[ship?.kind] || BELLS.smack;
    if (ship?.dark) return strike(to(P.strip), t, 'knock', { gain: 0.62 * gain * P.gain, rate: 0.8, pan: P.pan, kind: 'wood' }); // she carries no bell, or will not say so
    bell(to(P.strip), t, cast, tuned(note), { gain: loud * gain * P.gain, pan: P.pan, dur, low });
  }
  // A steam whistle: three pipes and a good deal of steam. It slides up to its note and falls off it.
  function whistle(t, kind, P, dur, gain) {
    const midis = WHISTLES[kind], end = t + dur + 0.28, out = outlet(to(P.strip), 'note', end, { pan: P.pan }), mix = filterNode('lowpass', 2400, 0.5);
    for (const m of midis) {
      const o = osc('squeeze', hz(m), t, end, 0, 0.32), d = o.detune;
      d.setValueAtTime(-110, t); d.linearRampToValueAtTime(rand.range(-7, 7), t + 0.1); d.setValueAtTime(0, t + dur); d.linearRampToValueAtTime(-170, end);
      o.connect(mix);
    }
    hiss('white', t, end).connect(filterNode('bandpass', hz(midis[0]) * 4, 0.9)).connect(gainNode(0.14)).connect(mix);
    mix.connect(out.node);
    shape(out.gain, t, gain * P.gain, 0.06, Math.max(0.05, dur - 0.06), 0.28);
  }
  const splash = (t, P, size) => {
    puff(to(P.strip), t, { f0: 1300, f1: 380, q: 0.5, rise: 0.025, fall: 0.5 + 0.5 * size, gain: 0.4 * size * P.gain, pan: P.pan });
    puff(to(P.strip), t + 0.09, { colour: 'white', filter: 'highpass', f0: 1900, f1: 3600, rise: 0.14, fall: 0.6 + 0.7 * size, gain: 0.07 * size * P.gain, pan: P.pan });
  };
  const thump = (t, P, size) => tone(to(P.strip), t, { f0: 96, f1: 36, slide: 0.22, rise: 0.003, fall: 0.42, gain: 0.95 * size * P.gain, pan: P.pan });

  function homeChord(t, P, { own = true, vel = 0.42 } = {}) {
    const root = 53 + ((brightest(score.harmony(), score.look().flat) + 7) % 12); // from the F below middle C
    harmonium(to('mid'), t, own ? [root, root + 4, root + 7, root + 12] : [root, root + 7, root + 12], 1.5, { vel, bright: 0.5, attack: 0.22, release: 1.7, pan: P.pan * 0.6 });
    if (own) [root + 16, root + 19, root + 24].forEach((m, i) => box(to('mid'), t + 0.32 + i * 0.17, m, vel * (0.66 - 0.1 * i), { pan: P.pan * 0.6 }));
    return root;
  }

  // --- Ships -----------------------------------------------------------------------------------------------------------------------------

  function hit(ship, t, P, hard) { // awful, and soon over
    thump(t, P, hard);
    if (IRON.has(ship?.kind)) { strike(to(P.strip), t, 'iron', { gain: 0.8 * hard * P.gain, rate: rand.range(0.75, 1), pan: P.pan, kind: 'wood' }); strike(to(P.strip), t + 0.16, 'iron', { gain: 0.35 * hard * P.gain, rate: 1.4, pan: P.pan, kind: 'wood' }); }
    else { strike(to(P.strip), t, 'crack', { gain: 0.8 * hard * P.gain, rate: rand.range(0.75, 1.05), pan: P.pan, kind: 'wood' }); strike(to(P.strip), t + 0.02, 'knock', { gain: 0.6 * hard * P.gain, rate: 0.55, pan: P.pan, kind: 'wood' }); }
    splash(t + 0.07, P, 0.8 * hard);
    dip('music', -7, 0.9, 0.05, 1.2);
  }

  // The bell of somebody who has stopped ringing it. Each stroke is later than the last; the final one is a hand laid on the metal.
  function bellStopping(ship, P) {
    let at = 0;
    [0, 0.8, 1.05, 1.5, 2.3].forEach((wait, i, all) => { at += wait; later(at, () => ringShip(ship, now(), P, { gain: 1.1 - 0.17 * i, dur: i === all.length - 1 ? 0.14 : 0, low: 4200 - 620 * i })); });
    return at;
  }

  const SHIPS = {
    'ship:enter'(ev) {
      const s = shipOf(ev.id), P = spot(ev);
      if (s?.dark) return;
      if (WHISTLES[s?.kind]) whistle(now(), s.kind, P, 0.45, 0.17); else ringShip(s, now(), P, { gain: 0.45 });
    },
    'ship:hail'(ev) { // the player has spoken to her, and she says that she has seen it
      const s = shipOf(ev.id), P = spot(ev), t = now(), again = tooSoon(`hail ${ev.id}`, 1);
      last.set(`follow ${ev.id}`, t);
      ringShip(s, t, P, { gain: again ? 0.55 : 0.85 });
      if (!again && !s?.dark && !s?.ghost) ringShip(s, t + rand.range(0.19, 0.23), P, { gain: 0.62 });
      if (WHISTLES[s?.kind] && !tooSoon(`whistle ${ev.id}`, 9)) whistle(t + 0.5, s.kind, P, s.kind === 'liner' ? 0.8 : 0.42, 0.2);
    },
    'ship:follow'(ev) { // canvas filling and a rope taking the strain
      if (tooSoon(`follow ${ev.id}`, 2.5)) return;
      const P = spot(ev), t = now();
      puff(to(P.strip), t, { f0: 260, f1: 760, q: 0.8, rise: 0.12, fall: 0.3, gain: 0.22 * P.gain, pan: P.pan });
      strike(to(P.strip), t + 0.16, 'knock', { gain: 0.16 * P.gain, rate: rand.range(0.42, 0.52), pan: P.pan, low: 1200, kind: 'wood' });
    },
    'ship:lose'(ev) { // the light has gone from under her: two notes of the glow, going out
      if (tooSoon(`lose ${ev.id}`, 4) || tooSoon('lose', 0.4)) return;
      const P = spot(ev), t = now(), high = tuned(76);
      [high, tuned(high - 5)].forEach((m, i) => strike(to(P.strip), t + i * 0.19, 'chime', { n: 0, rate: hz(m) / 784, gain: 0.1 * P.gain, pan: P.pan, low: 1800, kind: 'chime' }));
    },
    'ship:danger'(ev) { // her bell, in a hurry
      if (tooSoon(`danger ${ev.id}`, 3.5)) return;
      const s = shipOf(ev.id), P = spot(ev), t = now();
      for (let i = 0; i < 6; i++) ringShip(s, t + i * 0.135 + rand.range(0, 0.012), P, { gain: (i % 2 ? 0.75 : 1.05) * (1 - i * 0.05), dur: i < 5 ? 0.32 : 0 });
    },
    'ship:strike'(ev) { const s = shipOf(ev.id), P = spot(ev), t = now(); hit(s, t, P, 1); if (!s?.dark) ringShip(s, t + 0.05, P, { gain: 0.5, dur: 0.6 }); },
    'ship:collide'(ev) { const P = spot(ev), t = now(); hit(shipOf(ev.a), t, P, 0.8); strike(to(P.strip), t + 0.09, IRON.has(shipOf(ev.b)?.kind) ? 'iron' : 'crack', { gain: 0.45 * P.gain, pan: P.pan, kind: 'wood' }); },
    'ship:aground'(ev) { // the long noise of a keel finding out
      const P = spot(ev), t = now();
      puff(to(P.strip), t, { colour: 'brown', f0: 240, f1: 130, q: 1.1, rise: 0.08, hold: 0.35, fall: 0.8, gain: 0.8 * P.gain, pan: P.pan });
      for (let i = 0, at = 0; i < 7; i++) { strike(to(P.strip), t + at, i % 2 ? 'shingle' : 'knock', { gain: (0.34 - i * 0.035) * P.gain, rate: rand.range(0.4, 0.55), pan: P.pan, kind: 'wood' }); at += rand.range(0.07, 0.19); }
      tone(to(P.strip), t + 0.15, { wave: 'throat', f0: 118, f1: 74, rise: 0.15, fall: 0.85, gain: 0.09 * P.gain, low: 700, pan: P.pan });
    },
    'ship:refloat'(ev) { const P = spot(ev), t = now(); puff(to(P.strip), t, { f0: 380, f1: 900, q: 0.6, rise: 0.4, fall: 0.8, gain: 0.2 * P.gain, pan: P.pan }); ringShip(shipOf(ev.id), t + 0.55, P, { gain: 0.5 }); },
    'ship:sink'(ev) {
      const s = shipOf(ev.id), P = spot(ev), dest = to(P.strip);
      dip('music', -10, 5.5, 0.4, 3);
      const groan = (f0, f1, dur, gain) => () => tone(dest, now(), { wave: 'throat', f0, f1, rise: dur * 0.3, fall: dur * 0.7, gain: gain * P.gain, low: 520, vibrato: 25, pan: P.pan });
      later(0.2, groan(96, 61, 1.9, 0.2)); later(1.9, groan(128, 70, 1.6, 0.14)); later(3.2, groan(74, 39, 2.4, 0.24));
      if (!s?.dark) [0.5, 1.35, 2.5].forEach((at, i) => later(at, () => ringShip(s, now(), P, { gain: 0.6 - i * 0.14, low: [3200, 1300, 520][i] }))); // still ringing as it goes under
      later(1.1, () => puff(dest, now(), { f0: 900, f1: 190, q: 0.5, rise: 1.3, fall: 1.6, gain: 0.3 * P.gain, pan: P.pan }));
      for (let i = 0; i < 16; i++) { const u = i / 15; later(1.6 + 4.6 * u ** 0.8, () => strike(dest, now(), 'bubble', { gain: (0.2 - 0.12 * u) * P.gain, rate: rand.range(0.4, 0.95) * (1 + 0.3 * u), pan: P.pan + rand.range(-0.06, 0.06), kind: 'drop' })); }
    },
    'ship:home'(ev) { // two strokes for a return, as they do it at Lloyd's
      const P = havenOf(ev.haven), t = now(), root = homeChord(t + 0.3, P, { own: ev.own !== false });
      bell(to(P.strip), t, 'harbour', root + 12, { gain: 0.4 * P.gain, pan: P.pan, dur: 4 });
      if (ev.own !== false) bell(to(P.strip), t + 0.72, 'harbour', root + 12, { gain: 0.32 * P.gain, pan: P.pan, dur: 4 });
    },
    'ship:lost'() { // and one for a loss
      const t = now();
      dip('music', -12, 3.5, 0.3, 4); dip('ambience', -4, 3, 0.4, 4);
      bell(to('far'), t, 'harbour', 50, { gain: 0.32, pan: -0.1, dur: 7 });
    },

    'boat:launch'(ev) {
      const P = spot(ev), t = now();
      [0, 0.16, 0.42].forEach((at, i) => strike(to(P.strip), t + at, 'knock', { gain: (0.3 - i * 0.07) * P.gain, rate: rand.range(0.8, 1.1), pan: P.pan, kind: 'wood' }));
      splash(t + 0.3, P, 0.45);
      later(0.8, () => { for (let i = 0; i < 2; i++) ringShip({ kind: 'lifeboat' }, now() + i * 0.17, P, { gain: 0.6 }); });
    },
    'boat:home'(ev) {
      const P = ev.haven ? havenOf(ev.haven) : spot(ev), t = now();
      for (let i = 0; i < 3; i++) ringShip({ kind: 'lifeboat' }, t + i * 0.24, P, { gain: 0.7 - i * 0.12 });
      homeChord(t + 0.5, P, { vel: 0.3 });
    },
    'boat:lost'(ev) { // the cold. There is no noise in it at all, except that a noise has stopped
      const end = bellStopping({ kind: 'lifeboat' }, spot(ev));
      dip('music', -30, end + 3.5, 1.2, 5); dip('ambience', -7, end + 2.5, 2, 5);
    },
  };

  // --- The lamp ----------------------------------------------------------------------------------------------------------------------------

  const LAMP = {
    'lamp:open'() { const t = now(); strike(to('lamp'), t, 'gear', { n: 1, gain: 0.13, rate: 0.5, kind: 'tick' }); puff(to('lamp'), t, { f0: 280, f1: 820, rise: 0.05, fall: 0.32, gain: 0.16 }); },
    'lamp:shut'() { const t = now(); strike(to('lamp'), t, 'gear', { n: 2, gain: 0.11, rate: 0.42, kind: 'tick' }); puff(to('lamp'), t, { f0: 620, f1: 240, rise: 0.02, fall: 0.2, gain: 0.12 }); },
    'lamp:starve'() { // it coughs, and coughs, and is only a wick
      const t = now();
      for (let i = 0, at = 0; i < 5; i++) {
        puff(to('lamp'), t + at, { colour: 'brown', filter: 'lowpass', f0: 520 - i * 60, f1: 160, rise: 0.012, fall: 0.13, gain: 0.55 * (1 - i * 0.16) });
        tone(to('lamp'), t + at, { f0: 82 - i * 6, f1: 46, rise: 0.008, fall: 0.12, gain: 0.26 * (1 - i * 0.16) });
        at += rand.range(0.09, 0.2);
      }
      puff(to('lamp'), t + 0.5, { f0: 900, f1: 300, rise: 0.1, fall: 1.1, gain: 0.05 });
    },
    'lamp:recover'() { const t = now(); puff(to('lamp'), t, { f0: 210, f1: 640, rise: 0.16, fall: 0.5, gain: 0.16 }); strike(to('lamp'), t + 0.3, 'gear', { n: 0, gain: 0.07, rate: 0.7, kind: 'tick' }); },
    'stroke:start': (ev) => chimes.start(ev),
    'stroke:point': (ev) => chimes.point(ev),
    'stroke:end': () => chimes.end(),
    'rock:seen'(ev) { // water breaking on something that was not there a moment ago
      if (tooSoon('rock', 0.7)) return;
      const P = spot(ev), t = now();
      puff(to(P.strip), t, { f0: 420, f1: 980, q: 0.5, rise: 0.32, fall: 1.1, gain: 0.16 * P.gain, pan: P.pan });
      tone(to(P.strip), t + 0.18, { f0: 73.4, f1: 65, rise: 0.05, fall: 0.8, gain: 0.2 * P.gain, pan: P.pan });
    },
    phase({ phase }) {
      const t = now();
      if (phase === 'dusk') { // a match, the mantle catching, and the weight wound up
        puff(to('lamp'), t + 0.1, { colour: 'white', f0: 2600, f1: 4200, rise: 0.03, fall: 0.35, gain: 0.05 });
        puff(to('lamp'), t + 0.55, { f0: 190, f1: 560, rise: 0.14, fall: 0.8, gain: 0.22 });
        for (let i = 0; i < 11; i++) strike(to('air'), t + 1.5 + i * 0.12, 'gear', { gain: 0.05, rate: 0.62 + (i % 2) * 0.05, pan: 0.15, kind: 'gear' });
      } else if (phase === 'dawn') { // one bell in each harbour, for the early service
        later(1.2, () => bell(to('far'), now(), 'harbour', tuned(64), { gain: 0.16, pan: -0.7, dur: 5 }));
        later(3.6, () => bell(to('far'), now(), 'harbour', tuned(67), { gain: 0.12, pan: 0.74, dur: 5 }));
      } else if (phase === 'over') { strike(to('lamp'), t, 'gear', { n: 2, gain: 0.1, rate: 0.36, kind: 'tick' }); puff(to('lamp'), t + 0.05, { f0: 520, f1: 120, rise: 0.02, fall: 0.6, gain: 0.12 }); }
    },
    'night:end'({ result }) { if (result === 'failed') score.stop(5); },
    teach() { puff(to('room'), now(), { colour: 'white', f0: 3200, f1: 4400, q: 1.2, rise: 0.05, fall: 0.18, gain: 0.07 }); }, // a pencil, just
  };

  // --- Weather, and things sent up into it ----------------------------------------------------------------------------------------------------

  function thunder({ x, y, power = 1 }) {
    const { dist, pan } = place(x, y), near = clamp01(1 - dist / 170), loud = power * lerp(0.5, 1, near);
    later(clamp(dist / 85, 0.35, 3.4), () => {
      const t = now(), dest = to(near > 0.35 ? 'mid' : 'far');
      if (near > 0.3) { strike(dest, t, 'crack', { gain: 1.1 * near * loud, rate: 0.7, pan, kind: 'wood' }); puff(dest, t, { colour: 'white', f0: 2600, f1: 300, q: 0.4, rise: 0.004, fall: 0.5, gain: 1.6 * near * loud, pan }); }
      dip('music', -5, 2.5, 0.2, 2);
      for (let i = 0; i < 6; i++) later(i * 0.42 + rand.range(0, 0.3), () => { // it goes round the cliffs, and the last of it is only felt
        const side = clamp(pan + rand.range(-0.45, 0.45), -0.9, 0.9), fade = 1 - i * 0.13;
        puff(dest, now(), { colour: i % 3 ? 'pink' : 'brown', filter: 'lowpass', f0: rand.range(260, 560) * fade, f1: 95, q: 0.7, rise: rand.range(0.03, 0.2), fall: rand.range(0.9, 1.9), gain: (i % 3 ? 2.2 : 1.1) * loud * fade * rand.range(0.7, 1), pan: side, pan1: side * 0.5 });
      });
    });
  }

  const WEATHER = {
    lightning: thunder,
    gust({ dir = 0, power = 0.7 }) {
      const t = now(), from = -Math.sin(dir) * 0.7;
      puff(to('air'), t, { f0: 420, f1: 880, q: 0.5, rise: 0.7, fall: 1.7, gain: 1.1 * power, pan: from, pan1: -from });
      for (let i = 0, at = 0.5; i < 5; i++) { strike(to('air'), t + at, 'knock', { gain: 0.05 * power, rate: rand.range(0.9, 1.3), pan: 0.4, low: 1600, kind: 'wood' }); at += rand.range(0.05, 0.16); } // the gallery door on its latch
    },
    rocket(ev) {
      const P = spot(ev), t = now(), over = P.pan * 0.7;
      puff(to('near'), t, { colour: 'white', f0: 500, f1: 3400, q: 0.7, rise: 0.05, fall: 0.75, gain: 0.3, pan: 0, pan1: over });
      tone(to('mid'), t + 0.6, { f0: 130, f1: 44, rise: 0.003, fall: 0.5, gain: 0.45, pan: over });
      puff(to('mid'), t + 0.6, { colour: 'white', f0: 1900, f1: 420, q: 0.4, rise: 0.003, fall: 0.8, gain: 0.45, pan: over });
      for (let i = 0; i < 5; i++) later(0.75 + i * 0.75, () => strike(to('mid'), now(), 'crackle', { gain: 0.16 * (1 - i * 0.17), rate: rand.range(1.1, 1.4), dur: 1, pan: over, low: 5200, kind: 'wood' })); // sparks, coming down slowly
    },
    firework(ev) {
      const P = spot(ev), t = now(), up = rand.range(0.45, 0.8), loud = lerp(0.6, 1, P.gain);
      if (tooSoon('firework', 0.09)) return;
      tone(to('far'), t, { f0: 620, f1: 1500, rise: 0.05, fall: up, gain: 0.05 * loud, pan: P.pan, vibrato: 40 });
      tone(to('far'), t + up, { f0: 120, f1: 45, rise: 0.003, fall: 0.45, gain: 0.4 * loud, pan: P.pan });
      puff(to('far'), t + up, { colour: 'white', f0: 1500, f1: 420, q: 0.4, rise: 0.003, fall: 0.6, gain: 0.3 * loud, pan: P.pan });
      later(up + 0.25, () => strike(to('far'), now(), 'crackle', { gain: 0.16 * loud, rate: rand.range(1.2, 1.7), dur: 1.1, pan: P.pan, kind: 'wood' }));
    },
    'ice:hit'(ev) {
      const P = spot(ev), t = now();
      strike(to(P.strip), t, 'floe', { gain: 0.5 * P.gain, rate: rand.range(0.7, 1), pan: P.pan, kind: 'wood' });
      thump(t, P, 0.4);
      if (ev.broken) { strike(to(P.strip), t + 0.05, 'crack', { gain: 0.35 * P.gain, rate: 1.7, pan: P.pan, kind: 'wood' }); strike(to(P.strip), t + 0.22, 'floe', { gain: 0.3 * P.gain, rate: 1.3, pan: P.pan, kind: 'wood' }); }
      splash(t + 0.1, P, 0.4);
    },
    'wrecker:light'(ev) { // tar and driftwood
      const P = spot(ev), t = now();
      puff(to(P.strip), t, { f0: 160, f1: 520, rise: 0.12, fall: 0.8, gain: 0.7 * P.gain, pan: P.pan });
      later(0.3, () => strike(to(P.strip), now(), 'crackle', { gain: 0.28 * P.gain, dur: 1.6, pan: P.pan, kind: 'wood' }));
    },
    'wrecker:scare'(ev) { // boots on shingle, going away
      const P = spot(ev);
      strike(to(P.strip), now(), 'iron', { gain: 0.16 * P.gain, rate: 2.6, dur: 0.35, pan: P.pan, kind: 'wood' }); // the lantern, dropped
      for (let i = 0, at = 0.12; i < 12; i++) { later(at, () => strike(to(P.strip), now(), 'shingle', { gain: 0.42 * P.gain * (1 - i / 14), rate: rand.range(0.85, 1.15), pan: P.pan * (1 + i * 0.012), low: 5200 - i * 320, kind: 'wood' })); at += rand.range(0.14, 0.19); }
    },
  };

  const all = { ...SHIPS, ...LAMP, ...WEATHER };
  return { event: (ev) => all[ev.type]?.(ev), ringShip, whistle, homeChord, splash, spot, tuned }; // the rest is borrowed by omens.js
}
