// The harmonium in the parlour, by daylight, under the player's own hands; and what answers it.
import { clamp01, lerp } from '../core/math.js';
import { hz } from './engine.js';

const MOST = 6;       // reeds that will speak at once: there is only so much wind
const BREATH = 16;    // seconds a key can be held before the bellows are empty, and nothing can ever be left sounding
const LISTEN = 6;     // seconds the room stays quiet after the last key

export function createParlour({ engine, bank, voices, merrow }) {
  const { ctx, rand, gainNode, filterNode, to, dip } = engine;
  const { osc, hiss, outlet, strike, puff, tone } = voices;
  const down = new Map(); // midi -> its voice, oldest first
  let room = null, bellows = null, quietUntil = 0;

  function enter() {
    if (room) return room;
    room = gainNode(1);
    room.connect(to('parlour'));
    bank.get('parlour'); // so small a room is worked out at once
    room.connect(gainNode(0.75)).connect(engine.reverb(to('parlour'), 90, 'parlour'));
    bellows = gainNode(1);
    bellows.connect(room);
    return room;
  }
  // One pair of bellows for all of them: the more keys are down, the less wind there is for each.
  const share = (t) => bellows.gain.setTargetAtTime(1 / (1 + 0.17 * Math.max(0, down.size - 1)), t, 0.09);
  const wood = (t, gain, rate) => strike(enter(), t, 'knock', { gain, rate: rate * rand.range(0.97, 1.03), low: 1500, kind: 'key' });

  function press(midi, dead) {
    const t = ctx.currentTime + 0.004, pan = (midi - 68) / 40;
    wood(t, 0.075, 1.75);
    if (dead) return puff(enter(), t + 0.02, { f0: 760, f1: 520, q: 0.9, rise: 0.05, fall: 0.38, gain: 0.08, pan, kind: 'key' }); // wind through a reed that does not move
    if (down.size >= MOST) lift(down.keys().next().value);

    const f = hz(midi), slow = lerp(0.17, 0.085, clamp01((midi - 60) / 16)), end = t + BREATH;
    const out = outlet(bellows, 'reed', end, { pan }), body = filterNode('lowpass', 2100, 0.5), nose = filterNode('peaking', 1150, 1.2);
    nose.gain.value = 5;
    const astray = Math.sin(midi * 12.9898) * 5; // cents: every key is out in its own way, and always the same way
    const reeds = [osc('reed', f, t, end, astray - 3.5, 0.6), osc('reed', f, t, end, astray + 5, 0.4), osc('reed', f * 2, t, end, astray + 2, 0.1)];
    for (const o of reeds) { o.connect(nose); const c = o.detune.value; o.detune.setValueAtTime(c - 22, t); o.detune.setTargetAtTime(c, t + 0.02, slow * 0.6); } // it speaks a little flat, and finds its note
    const wind = hiss('pink', t, end), breath = filterNode('bandpass', 1250, 0.8);
    wind.connect(breath).connect(gainNode(0.075)).connect(out.node);
    nose.connect(body).connect(out.node);
    out.gain.setValueAtTime(0, t);
    out.gain.setTargetAtTime(0.044, t + 0.015, slow * 0.55);
    out.gain.setTargetAtTime(0, end - 2.5, 0.6);
    down.set(midi, { out, sources: [...reeds, wind] });
    share(t);
  }
  function lift(midi) {
    const v = down.get(midi);
    if (!v) return;
    down.delete(midi);
    const t = ctx.currentTime;
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setTargetAtTime(0, t, 0.055);
    for (const s of v.sources) s.stop(t + 0.42);
    v.out.voice.end = t + 0.45;
    share(t + 0.1);
    wood(t + 0.01, 0.035, 1.35);
  }

  function key(midi, on, dead) {
    const t = ctx.currentTime;
    if (on && !down.has(midi)) press(midi, dead);
    else if (!on) lift(midi);
    quietUntil = Math.max(quietUntil, t + LISTEN);
  }

  // D, A, E in the glasses on the dresser. Nobody has touched them.
  function glasses(t) {
    [[74, 0, 3.2], [81, 0.3, 3], [88, 0.65, 2.5]].forEach(([m, at, long], i) => {
      const f = hz(m), quiet = 0.012 - i * 0.002;
      for (const [off, share] of [[0, 1], [0.9 + i * 0.35, 0.6]]) tone(enter(), t + at, { f0: f + off, rise: 0.5, hold: 0.35, fall: long - 0.4, gain: quiet * share, pan: 0.3 + i * 0.12, kind: 'key' });
      tone(enter(), t + at, { f0: f * 2.74, rise: 0.4, fall: long * 0.5, gain: quiet * 0.12, pan: 0.36, kind: 'key' });
    });
    return 4;
  }
  function answer(how) {
    const t = ctx.currentTime + 0.02, long = how === 'glass' ? glasses(t) : merrow.under(t, how === 'close') + 2;
    dip('ambience', how === 'glass' ? -9 : -6, long, 0.5, 2);
    quietUntil = Math.max(quietUntil, t + long + 1.5);
  }

  return {
    key, answer,
    letGo() { for (const m of [...down.keys()]) lift(m); quietUntil = 0; },
    listening: () => down.size > 0 || ctx.currentTime < quietUntil,
  };
}
