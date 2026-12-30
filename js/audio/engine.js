// The mixing desk: buses, limiter, two reverbs, and the bookkeeping that ends every sound that was begun.
//
//   voice -> strip (tone, dip, volume) -> master -> floor -> gate -> limiter -> ceiling -> speakers
//                                      \-> tower or sea reverb -> master
//
// A strip is a place a sound can come from: the lamp room, the near water, the far dark, the score. The user's volumes sit on
// the strips, ahead of the reverb sends, so turning a slider down also turns down its echoes.
import { clamp, rng } from '../core/math.js';

export const db = (d) => 10 ** (d / 20);
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// The mix is balanced at the game's default slider positions: there, every bus is at unity.
export const SLIDER_REST = { master: 0.8, music: 0.7, sfx: 0.8, ambience: 0.8 };
const taper = (v, rest) => (clamp(v, 0, 1) / rest) ** 2;

// name: [volume bus, send to tower, send to sea, low-pass in Hz or 0]
// A reverb only costs anything while something is feeding it, so loops that never stop go to `sea` and `bed`, which have none.
const STRIPS = {
  room: ['sfx', 0.1, 0, 0],          // paper, pen, brass: at the keeper's elbow
  parlour: ['sfx', 0, 0, 0],         // the harmonium, which brings its own walls
  lamp: ['sfx', 0.2, 0, 0],          // glow chimes and the lens
  near: ['sfx', 0.05, 0.16, 0],      // the rock itself: horn, landing
  mid: ['sfx', 0, 0.3, 9000],
  far: ['sfx', 0, 0.62, 3600],
  deep: ['sfx', 0, 0.75, 1900],      // under the reef
  music: ['music', 0.32, 0, 0],
  hall: ['music', 0.6, 0, 5200],     // slow, blended instruments
  away: ['music', 0, 0.8, 2600],     // a squeeze-box somewhere along the coast
  sea: ['ambience', 0, 0, 18000],    // open; its low-pass is the fog, the snow, and the closed door
  bed: ['ambience', 0, 0, 18000],    // the lamp's roar, rain on the panes, the stove
  air: ['ambience', 0.12, 0, 18000], // small sounds in and around the lamp room
};

// At most this many of a kind at once. Anything beyond is simply not played: nobody can hear a fifteenth bell.
const LIMIT = { chime: 12, bell: 14, splash: 6, wood: 10, puff: 26, note: 44, tick: 5, drop: 8 };
const MAX_VOICES = 110;

export function createEngine(ctx, bank, { seed = 1 } = {}) {
  const rand = rng(seed), TOP = Math.min(18000, ctx.sampleRate * 0.45); // a headset on a phone call can run as low as 8 or 16 kHz
  const gainNode = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filterNode = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = Math.min(f, TOP); n.Q.value = q; return n; };
  // A filter forgets what it was doing when its input turns from mono to stereo, and the ear hears that as a click. Anything shared
  // by several voices is therefore always stereo.
  const steady = (n) => { n.channelCount = 2; n.channelCountMode = 'explicit'; return n; };

  // --- Output stage ---
  const master = gainNode(1);
  const floor = steady(filterNode('highpass', 34, 0.7)); // below this nothing is heard, but the limiter would still duck for it
  const gate = gainNode(0); // closed while suspended, so that neither sleep nor waking is a click
  const limiter = steady(ctx.createDynamicsCompressor());
  limiter.threshold.value = -6; limiter.knee.value = 3; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.18;
  const unmake = gainNode(db(-2.905)); // browsers add make-up gain to a compressor and cannot be told not to: this is its size here
  const pre = gainNode(0.5);           // the ceiling's curve covers -2..2
  const ceiling = ctx.createWaveShaper(); // rounds off what the limiter's attack lets through, instead of cutting it square
  ceiling.curve = softCeiling(0.8, 0.94);
  master.connect(floor).connect(gate).connect(limiter).connect(unmake).connect(pre).connect(ceiling).connect(ctx.destination);

  // --- Reverbs ---
  // A room is dry until its echo has been worked out (bank.js). One is hung at a time: the browser needs a moment for each.
  const bare = [];
  const reverb = (dest, lowCut, name) => {
    const input = steady(filterNode('highpass', lowCut, 0.5)), conv = ctx.createConvolver();
    conv.normalize = false;
    bare.push({ conv, name });
    input.connect(conv).connect(dest);
    return input;
  };
  const furnish = () => {
    const i = bare.findIndex((b) => bank.ready(b.name));
    if (i >= 0) { const [b] = bare.splice(i, 1); b.conv.buffer = fitted(ctx, bank.ready(b.name)); }
  };
  const tower = reverb(master, 170, 'tower'), openSea = reverb(master, 60, 'openSea');

  // --- Strips, volumes, dips ---
  const strips = {}, volumes = { ...SLIDER_REST };
  const dips = { music: { until: 0, depth: 1, gains: [] }, ambience: { until: 0, depth: 1, gains: [] } };
  for (const [name, [bus, toTower, toSea, cutoff]] of Object.entries(STRIPS)) {
    const chain = [], volume = gainNode(1);
    const tone = cutoff ? steady(filterNode('lowpass', cutoff, 0.4)) : null;
    if (tone) chain.push(tone);
    if (dips[bus]) { const g = gainNode(1); dips[bus].gains.push(g.gain); chain.push(g); }
    chain.push(volume);
    chain.reduce((a, b) => a.connect(b)).connect(master);
    if (toTower) volume.connect(gainNode(toTower)).connect(tower);
    if (toSea) volume.connect(gainNode(toSea)).connect(openSea);
    strips[name] = { bus, input: chain[0], volume, tone };
  }
  // The pause menu is heard as if the door of the lamp room had been shut on the night: the world is let down to these levels and
  // the sea goes behind a low-pass. The keeper's own desk (`room`) stays as it was.
  const BEHIND_DOOR = { ambience: 0.25, music: 0.33, sfx: 0 }, DOOR_HZ = 480;
  let paused = false, haze = TOP;
  const setLevels = (tau) => {
    const t = ctx.currentTime, move = (param, v) => { if (tau) param.setTargetAtTime(v, t, tau); else param.setValueAtTime(v, t); };
    move(master.gain, taper(volumes.master, SLIDER_REST.master));
    for (const [name, s] of Object.entries(strips)) move(s.volume.gain, taper(volumes[s.bus], SLIDER_REST[s.bus]) * (paused && name !== 'room' ? BEHIND_DOOR[s.bus] : 1));
  };
  const setVolumes = (v = {}, tau = 0.04) => {
    for (const k of Object.keys(volumes)) if (Number.isFinite(v[k])) volumes[k] = v[k];
    setLevels(tau);
  };
  const setHaze = (f = haze, tau = 1.2) => { // fog and snow take the top off the sea
    haze = Math.min(f, TOP);
    strips.sea.tone.frequency.setTargetAtTime(paused ? Math.min(haze, DOOR_HZ) : haze, ctx.currentTime, tau);
  };
  const setPaused = (on) => {
    if (on === paused) return;
    paused = on;
    setLevels(0.13);
    setHaze(haze, 0.13);
    for (const k of ['air', 'bed']) strips[k].tone.frequency.setTargetAtTime(paused ? DOOR_HZ : TOP, ctx.currentTime, 0.13);
  };
  // Important sounds push the music or the sea down for a while. depth is in dB, negative.
  // A shallower dip never lifts a deeper one that is still holding.
  const dip = (bus, depth, hold, attack = 0.25, release = 1.4, at = ctx.currentTime) => {
    const d = dips[bus], v = db(depth);
    if (at < d.until && v > d.depth) return;
    d.depth = v; d.until = Math.max(d.until, at + hold);
    for (const g of d.gains) {
      g.cancelScheduledValues(at);
      g.setTargetAtTime(v, at, attack / 3);
      g.setTargetAtTime(1, d.until, release / 3);
    }
  };

  // Three loops of noise that everyone reads from random places.
  const noise = { white: bank.get('white'), pink: bank.get('pink'), brown: bank.get('brown') };

  // --- One-shot voices ---
  // Each registers its last node and its end. Sources stop themselves; sweep() cuts the last node loose so the rest is freed.
  const live = [], counts = {};
  let peakVoices = 0;
  const canPlay = (kind) => (counts[kind] || 0) < (LIMIT[kind] ?? 16) && live.length < MAX_VOICES;
  const track = (kind, end, out) => { // returns the entry: a held key does not know yet when it will end
    const v = { kind, end, out };
    live.push(v);
    counts[kind] = (counts[kind] || 0) + 1;
    peakVoices = Math.max(peakVoices, live.length);
    return v;
  };
  const sweep = () => {
    const t = ctx.currentTime - 0.05;
    for (let i = live.length - 1; i >= 0; i--) {
      const v = live[i];
      if (v.end > t) continue;
      v.out.disconnect();
      counts[v.kind]--;
      live[i] = live[live.length - 1];
      live.pop();
    }
  };

  // How a point of the sim is heard from the gallery, looking north.
  const place = (x = 0, y = 0) => {
    const dist = Math.hypot(x, y);
    return { dist, pan: clamp(x / 105, -0.85, 0.85), gain: 1 / (1 + (dist / 95) ** 1.6), strip: dist < 34 ? 'near' : dist < 105 ? 'mid' : 'far' };
  };

  const moveGate = (v, seconds) => { const t = ctx.currentTime; gate.gain.cancelScheduledValues(t); gate.gain.setTargetAtTime(v, t, seconds); };

  return {
    ctx, rand, noise, gainNode, filterNode, steady, reverb, furnish, setVolumes, dip, canPlay, track, sweep, place,
    to: (name) => strips[name].input,
    setHaze, setPaused, isPaused: () => paused,
    tap: (node) => ceiling.connect(node), // whoever else wants to hear exactly what is heard
    open: () => moveGate(1, 0.05),
    shut: () => moveGate(0, 0.015),
    stats: () => ({ voices: live.length, peakVoices, kinds: { ...counts } }),
  };
}

// An AudioParam that follows the game: always smooth, and silent about changes too small to hear, so that sixty updates a
// second do not become sixty automation events.
export function dial(param, tau = 0.25) {
  let aimed = param.value;
  return (v, t, tc = tau) => {
    if (Math.abs(v - aimed) <= Math.max(1e-5, Math.abs(aimed) * 0.02) && !(v === 0 && aimed !== 0)) return;
    aimed = v;
    param.setTargetAtTime(v, t, tc);
  };
}

// Straight up to `knee`, then bending over so that nothing ever passes `top`. Covers inputs of -2..2.
function softCeiling(knee, top) {
  const n = 2049, c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
  }
  return c;
}

// A convolver takes nothing but its own context's sample rate.
function fitted(ctx, buf) {
  if (buf.sampleRate === ctx.sampleRate) return buf;
  const k = buf.sampleRate / ctx.sampleRate, n = Math.floor(buf.length / k) - 1, out = ctx.createBuffer(2, n, ctx.sampleRate), loud = Math.sqrt(k); // fewer samples have to carry the same energy
  for (let ch = 0; ch < 2; ch++) {
    const from = buf.getChannelData(ch), to = out.getChannelData(ch);
    for (let i = 0; i < n; i++) { const at = i * k, j = Math.floor(at), u = at - j; to[i] = loud * (from[j] * (1 - u) + from[j + 1] * u); }
  }
  return out;
}
