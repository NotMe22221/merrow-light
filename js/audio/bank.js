// Everything that is worked out once and kept in a buffer: bells, tines, felted strings, glass, splintered wood, drops of rain; the
// noise that sea and wind are cut from; the echoes of the tower and of the open water. A strike then costs one buffer source instead
// of twenty oscillators, which is what lets a phone ring every bell on the coast at midnight.
//
// None of it needs an audio context, so it is made a few milliseconds at a time while the title is on the screen, and the first touch
// finds it ready. Every maker is a generator: each `yield` is a place where it may be put down until the next frame.
import { TAU, clamp, rng, hashString } from '../core/math.js';
import { hz } from './engine.js';

const RATE = 48000; // what nearly every device runs at. Anything struck can be played at another rate; echoes are fitted to it (engine.js)
const PAUSE = 6000; // samples of the long jobs between one yield and the next

// One dying partial. A complex number turned and shrunk a little every sample is much cheaper than Math.sin.
// With `wrap`, whatever runs off the end carries on from the start, so the buffer loops without a seam.
function ring(out, sr, f, amp, t60, at = 0, phase = 0, wrap = false) {
  if (f > sr * 0.46) return;
  const w = (TAU * f) / sr, k = 0.001 ** (1 / (t60 * sr)), c = Math.cos(w) * k, s = Math.sin(w) * k;
  const n = out.length, from = Math.round(at * sr), len = Math.round(t60 * 1.25 * sr);
  let x = amp * Math.cos(phase), y = amp * Math.sin(phase);
  for (let i = 0; i < len; i++) {
    let j = from + i;
    if (j >= n) { if (!wrap) return; j %= n; }
    out[j] += y;
    const nx = x * c - y * s;
    y = x * s + y * c;
    x = nx;
  }
}

// A burst of noise between two cut-offs, dying away.
function burst(out, sr, r, { at = 0, amp, t60, lo, hi, rise = 0.0006, wrap = false }) {
  const n = out.length, from = Math.round(at * sr), len = Math.round(t60 * 1.25 * sr);
  const kh = 1 - Math.exp((-TAU * hi) / sr), kl = 1 - Math.exp((-TAU * lo) / sr), fall = 0.001 ** (1 / (t60 * sr));
  let a = 0, b = 0, env = amp;
  for (let i = 0; i < len; i++) {
    let j = from + i;
    if (j >= n) { if (!wrap) return; j %= n; }
    a += kh * (r() * 2 - 1 - a);
    b += kl * (a - b);
    out[j] += (a - b) * env * Math.min(1, i / (rise * sr));
    env *= fall;
  }
}

// ratio, level, relative ring time. The bell's note is the second line; the third (a minor third) is what makes a bell sad.
const BELL = [[0.5, 0.2, 1.3], [1, 0.62, 1], [1.183, 0.34, 0.8], [1.506, 0.15, 0.55], [2, 0.8, 0.62], [2.514, 0.26, 0.42], [2.662, 0.2, 0.38], [3.011, 0.34, 0.34], [4.166, 0.22, 0.22], [5.433, 0.14, 0.15], [6.796, 0.08, 0.1], [8.215, 0.05, 0.07]];

function* bell(out, sr, r, f, t60, { bright = 1, split = 0.0022, clank = 0.5 } = {}) {
  for (const [ratio, amp, long] of BELL) {
    const a = amp * bright ** Math.log2(Math.max(1, ratio)), wide = split * r.range(0.6, 1.5); // no casting is quite round: each partial is a beating pair
    yield ring(out, sr, f * ratio * (1 - wide / 2), a * 0.6, t60 * long, 0, r.range(-0.6, 0.6));
    yield ring(out, sr, f * ratio * (1 + wide / 2), a * 0.4, t60 * long * 0.9, 0, r.range(-0.6, 0.6));
  }
  burst(out, sr, r, { amp: clank, t60: 0.02, lo: 1800, hi: 9000 });
}

// Soft pedal down, felt between hammer and string: little above the sixth partial, and a second string a hair out of tune.
function* feltString(out, sr, r, midi) {
  const f = hz(midi), long = 12 * 2 ** (-(midi - 38) / 22), stiff = 0.00035 * 2 ** ((midi - 60) / 18), spread = 2 ** (0.55 / 1200);
  for (let k = 1; k <= 18; k++) {
    const fk = f * k * Math.sqrt(1 + stiff * k * k);
    if (fk > 4800) break;
    const amp = Math.exp(-0.5 * (k - 1) * (f / 262) ** 0.42) * (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * k * 0.137))) / (1 + (fk / 2600) ** 2);
    const t60 = long / (1 + 0.32 * (k - 1));
    yield ring(out, sr, fk / spread, amp * 0.7, t60 * 0.5, 0, r.range(-0.4, 0.4)); // the quick first fall
    yield ring(out, sr, fk * spread, amp * 0.32, t60 * 1.2, 0, r.range(-0.4, 0.4)); // and the long after-sound
  }
  for (const [fk, a, t] of [[92, 0.12, 0.09], [178, 0.09, 0.07], [315, 0.05, 0.05]]) ring(out, sr, fk * r.range(0.95, 1.05), a, t); // the case
  burst(out, sr, r, { amp: 0.25, t60: 0.035, lo: 60, hi: 900, rise: 0.003 });
}

// name -> { seconds, make(out, sr, r), rate, soft: fade-in seconds, stereo, loop, peak }
const RECIPES = {
  piano: (n) => ({ seconds: Math.min(7, 11 * 2 ** (-(n - 38) / 24)), rate: 24000, soft: 0.004, make: (o, sr, r) => feltString(o, sr, r, n) }),
  box: (n) => ({ // a steel tine in a small wooden box
    seconds: 2.4, soft: 0.0004, *make(o, sr, r) {
      const f = hz(n);
      yield ring(o, sr, f, 1, 2.1); yield ring(o, sr, f * 1.0014, 0.25, 1.6); ring(o, sr, f * 2.003, 0.06, 0.8); ring(o, sr, f * 3.01, 0.035, 0.5);
      ring(o, sr, f * 6.267, 0.16, 0.2); ring(o, sr, f * 17.55, 0.03, 0.04);
      ring(o, sr, 410, 0.1, 0.05); ring(o, sr, 730, 0.06, 0.04); // the lid
      burst(o, sr, r, { amp: 0.16, t60: 0.008, lo: 2500, hi: 9000 });
    },
  }),
  chime: (n) => ({ // the glow: glass touched with a fingertip. Every variant has its own balance.
    seconds: 1.7, soft: 0.0022, *make(o, sr, r) {
      const f = 784 * (n % 2 ? 1.5 : 1);
      yield ring(o, sr, f, 1, r.range(1.1, 1.5)); yield ring(o, sr, f * r.range(1.002, 1.0034), r.range(0.2, 0.4), 0.95);
      ring(o, sr, f * 2.001, r.range(0.08, 0.22), 0.7); ring(o, sr, f * 2.756, r.range(0.03, 0.12), 0.34); ring(o, sr, f * 4.07, r.range(0.01, 0.05), 0.24);
      ring(o, sr, f * 5.404, r.range(0.02, 0.07), 0.15); ring(o, sr, f * 8.93, 0.018, 0.06);
      burst(o, sr, r, { amp: 0.05, t60: 0.012, lo: 1500, hi: 7000, rise: 0.001 });
    },
  }),
  shipbell: () => ({ seconds: 3.4, make: (o, sr, r) => bell(o, sr, r, 600, 2.9) }),
  dullbell: () => ({ seconds: 1.5, make: (o, sr, r) => bell(o, sr, r, 600, 1.05, { bright: 0.8, split: 0.016, clank: 0.9 }) }), // cracked, and hung in coal dust
  harbour: () => ({ seconds: 6, make: (o, sr, r) => bell(o, sr, r, 440, 5.6, { bright: 0.82, split: 0.0016, clank: 0.3 }) }),
  ghostbell: () => ({ // a bell heard backwards: it arrives, and then it has not rung yet
    seconds: 2.6, *make(o, sr, r) { yield* bell(o, sr, r, 440, 3.6, { bright: 0.7, clank: 0 }); o.reverse(); }, soft: 0.5, tail: 0.05,
  }),
  knock: () => ({ // wood on wood
    seconds: 0.3, *make(o, sr, r) {
      for (const [f, a, t] of [[r.range(210, 300), 1, 0.09], [r.range(520, 700), 0.6, 0.06], [r.range(1050, 1400), 0.3, 0.035], [r.range(2100, 2600), 0.12, 0.02]]) ring(o, sr, f, a, t);
      burst(o, sr, r, { amp: 0.5, t60: 0.012, lo: 300, hi: 4000 });
    },
  }),
  crack: () => ({ // planks going, one after another
    seconds: 1, *make(o, sr, r) {
      for (let i = 0; i < 22; i++) {
        const at = i < 3 ? i * 0.011 : 0.55 * r() ** 1.8, a = (i < 3 ? 1 : r.range(0.15, 0.7)) * (1 - at);
        ring(o, sr, r.range(150, 520), a, r.range(0.04, 0.1), at); ring(o, sr, r.range(600, 2100), a * 0.6, r.range(0.015, 0.05), at);
        yield burst(o, sr, r, { at, amp: a * 0.8, t60: r.range(0.01, 0.04), lo: 400, hi: 6500 });
      }
    },
  }),
  iron: () => ({ // plate ringing where it should not
    seconds: 1.6, *make(o, sr, r) {
      for (let m = 1; m <= 5; m++) for (let k = 1; k <= 4; k++) {
        const f = 74 * (m * m + 0.62 * k * k) * r.range(0.97, 1.03);
        yield ring(o, sr, f, r.range(0.4, 1) / (m + k - 1), 1.5 / (1 + f / 700), r.range(0, 0.02));
      }
      burst(o, sr, r, { amp: 0.7, t60: 0.05, lo: 200, hi: 5000 });
    },
  }),
  gear: () => ({ seconds: 0.07, *make(o, sr, r) { ring(o, sr, r.range(1700, 2300), 1, 0.018); ring(o, sr, r.range(3300, 4300), 0.6, 0.01); ring(o, sr, r.range(500, 640), 0.4, 0.03); burst(o, sr, r, { amp: 0.4, t60: 0.004, lo: 1000, hi: 8000 }); } }),
  shingle: () => ({ // one boot on wet stones
    seconds: 0.35, *make(o, sr, r) { for (let i = 0; i < 16; i++) { const at = 0.16 * r() ** 1.4; ring(o, sr, r.range(1500, 4600), r.range(0.2, 1) * (1 - at * 4), r.range(0.008, 0.022), at); } burst(o, sr, r, { amp: 1.2, t60: 0.14, lo: 700, hi: 3800, rise: 0.012 }); },
  }),
  floe: () => ({ // ice carries high notes faster than low ones, so a crack in it arrives as a falling chirp
    seconds: 1.1, *make(o, sr, r) {
      for (const [at, amp] of [[0, 1], [r.range(0.07, 0.12), 0.45], [r.range(0.2, 0.3), 0.25]]) {
        let phase = 0;
        const len = Math.round(0.5 * sr), from = Math.round(at * sr), bend = r.range(0.012, 0.02);
        for (let i = 0; i < len && from + i < o.length; i++) {
          const t = i / sr;
          phase += (TAU * (190 + 3600 / (1 + t / bend) ** 1.25)) / sr;
          o[from + i] += Math.sin(phase) * amp * Math.exp(-t * 13) * Math.min(1, t / 0.0015);
          if (i % PAUSE === 0) yield;
        }
      }
      for (let i = 0; i < 9; i++) burst(o, sr, r, { at: 0.3 * r() ** 2, amp: r.range(0.2, 0.8), t60: r.range(0.01, 0.03), lo: 900, hi: 7000 });
    },
  }),
  bubble: () => ({ // a bubble's note rises as it nears the surface
    seconds: 0.3, *make(o, sr, r) { let phase = 0; const f = r.range(320, 700), up = r.range(1.5, 3.4); for (let i = 0; i < o.length; i++) { const t = i / sr; phase += (TAU * f * (1 + up * t)) / sr; o[i] = Math.sin(phase) * Math.exp(-t * 22) * Math.min(1, t / 0.003); } },
  }),
  drip: () => ({ seconds: 0.25, *make(o, sr, r) { const f = r.range(900, 1700); ring(o, sr, f, 1, 0.09); ring(o, sr, f * 1.52, 0.4, 0.05, 0.004); burst(o, sr, r, { amp: 0.3, t60: 0.006, lo: 1500, hi: 7000 }); } }),
  rain: () => ({ // on panes: a rain of small, dry, bright ticks and a few fat drops
    seconds: 5.3, loop: true, stereo: true, *make(o, sr, r) {
      for (let i = 0; i < 520; i++) { ring(o, sr, r.range(1700, 6200), 0.08 + 0.7 * r() ** 4, r.range(0.006, 0.018), r() * 5.3, r() * TAU, true); if (i % 16 === 0) yield; }
      for (let i = 0; i < 44; i++) ring(o, sr, r.range(520, 1500), 0.15 + 0.5 * r() ** 2, r.range(0.025, 0.05), r() * 5.3, 0, true);
    },
  }),
  crackle: () => ({ // sticks burning, or a rocket's sparks
    seconds: 3.7, loop: true, *make(o, sr, r) { for (let i = 0; i < 46; i++) { const at = r() * 3.7, a = 0.1 + 0.9 * r() ** 3; yield burst(o, sr, r, { at, amp: a * 1.4, t60: r.range(0.003, 0.012), lo: 700, hi: 7500, wrap: true }); ring(o, sr, r.range(700, 2600), a * 0.5, 0.012, at, 0, true); } },
  }),
};

// How many different takes of each to keep, so that nothing repeats itself exactly.
const TAKES = { chime: 8, shipbell: 2, dullbell: 1, harbour: 1, ghostbell: 1, knock: 4, crack: 3, iron: 2, gear: 3, shingle: 4, floe: 3, bubble: 4, drip: 4, rain: 1, crackle: 1 };
export const PIANO_ZONES = [38, 43, 48, 53, 58, 63, 68, 73, 78, 83];
export const BOX_ZONES = [74, 80, 86, 92];

// --- Noise -------------------------------------------------------------------------------------------------------------------------

// colour: [seconds, sample rate]. Loops must not click, so the end is folded back over the beginning. The right ear hears the same
// loop from half way round.
const NOISE = { white: [4.1, RATE], pink: [7.3, RATE], brown: [9.7, 22050] };
function* noise(colour, r) {
  const [seconds, rate] = NOISE[colour], n = Math.round(seconds * rate), fold = Math.round(0.08 * rate), x = new Float32Array(n + fold);
  let b0 = 0, b1 = 0, b2 = 0, last = 0, mean = 0, sum = 0;
  for (let i = -4000; i < n + fold; i++) {
    const w = r() * 2 - 1;
    let v = w;
    if (colour === 'pink') { // Paul Kellet's economy filter
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      v = b0 + b1 + b2 + w * 0.1848;
    } else if (colour === 'brown') { last = 0.996 * last + w * 0.09; v = last; }
    if (i >= 0) x[i] = v;
    if (i % PAUSE === 0) yield;
  }
  for (let i = 0; i < fold; i++) x[i] = x[i] * Math.sqrt(i / fold) + x[n + i] * Math.sqrt(1 - i / fold);
  for (let i = 0; i < n; i++) mean += x[i] / n;
  for (let i = 0; i < n; i++) sum += (x[i] - mean) ** 2;
  yield;
  const k = 0.25 / Math.sqrt(sum / n), half = n >> 1, buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: rate }), left = buf.getChannelData(0), right = buf.getChannelData(1); // every colour at the same RMS
  for (let i = 0; i < n; i++) left[i] = right[(i + half) % n] = clamp((x[i] - mean) * k, -1, 1);
  return buf;
}

// --- Echoes -----------------------------------------------------------------------------------------------------------------------

// taps: discrete reflections [seconds, level, side, width]. lite: how long the tail is on a phone.
const ECHOES = {
  // A stone cylinder: quick, dense, a little hollow.
  tower: { seconds: 1.9, lite: 1.1, low: 700, high: 5200, damp: 3.2, onset: 0.004,
    taps: [[0.0071, 0.9, -0.5, 0.0009], [0.0113, 0.8, 0.5, 0.0009], [0.0146, 0.75, 0, 0.001], [0.0221, 0.55, -0.6, 0.0012], [0.0292, 0.5, 0.6, 0.0012], [0.0438, 0.34, 0, 0.0016]] },
  // Open water: a slow bloom, then the cliffs of Caul answering on the left and of Stell on the right.
  openSea: { seconds: 3.8, lite: 2, low: 420, high: 3400, damp: 1.5, onset: 0.09,
    taps: [[0.43, 0.5, -0.7, 0.03], [0.71, 0.42, 0.75, 0.04], [1.18, 0.26, -0.3, 0.07], [1.66, 0.16, 0.4, 0.09]] },
  // Tongue-and-groove, a rug, a dresser: hardly there, and no top.
  parlour: { seconds: 0.42, lite: 0.42, low: 500, high: 3000, damp: 9, onset: 0.002,
    taps: [[0.0043, 1, -0.4, 0.0007], [0.0069, 0.9, 0.5, 0.0007], [0.0112, 0.7, 0.1, 0.0009], [0.0157, 0.6, -0.5, 0.001], [0.0234, 0.4, 0.3, 0.0012]] },
};

// A tail of noise whose top dies sooner than its bottom, plus the reflections. Scaled to unit energy, so that a send of 1 comes back
// as loud as the dry sound.
function* echo({ low, high, damp, onset, taps }, seconds, r) {
  const n = Math.round(seconds * RATE), buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE }), BLOCK = 64;
  let energy = 0;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let a = 0, b = 0;
    for (let from = 0; from < n; from += BLOCK) { // the filter and the envelope move slowly: once a block is often enough
      const t = from / RATE, cut = 1 - Math.exp((-TAU * (high * Math.exp(-t * damp) + low)) / RATE);
      const at = (s) => (1 - Math.exp(-s / onset)) * Math.exp((-6.9 * s) / seconds) * clamp((seconds - s) / 0.05, 0, 1);
      let env = at(t) / Math.sqrt(cut); // the division keeps the level steady while the filter closes
      const step = (at(t + BLOCK / RATE) / Math.sqrt(cut) - env) / BLOCK;
      for (let i = from; i < Math.min(n, from + BLOCK); i++) {
        a += cut * (r() * 2 - 1 - a);
        b += cut * (a - b);
        d[i] = b * env;
        env += step;
      }
      if (from % (BLOCK * 96) === 0) yield;
    }
    for (const [at, amp, side, width] of taps) {
      const k = Math.round(at * RATE), w = Math.max(1, Math.round(width * RATE)), g = amp * (ch ? 1 + side : 1 - side);
      for (let i = 0; i < w * 5 && k + i < n; i++) d[k + i] += g * (r() * 2 - 1) * Math.exp(-i / w);
    }
    for (let i = 0; i < n; i++) energy += d[i] * d[i];
    yield;
  }
  const k = 1 / Math.sqrt(energy / 2);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] *= k; }
  return buf;
}

// --- Struck things, from the recipes above ----------------------------------------------------------------------------------------------

function* struck(name, n, r) {
  const rec = RECIPES[name](n), sr = rec.rate || RATE, len = Math.round(rec.seconds * sr), channels = rec.stereo ? 2 : 1;
  const buf = new AudioBuffer({ numberOfChannels: channels, length: len, sampleRate: sr });
  let peak = 0;
  for (let ch = 0; ch < channels; ch++) {
    const o = buf.getChannelData(ch);
    yield* rec.make(o, sr, r);
    if (!rec.loop) {
      const a = Math.round((rec.soft || 0.0003) * sr), z = Math.round((rec.tail || 0.03) * sr);
      for (let i = 0; i < a; i++) o[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
      for (let i = 0; i < z; i++) o[len - 1 - i] *= i / z;
    }
    for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(o[i]));
  }
  yield;
  for (let ch = 0; ch < channels; ch++) { const o = buf.getChannelData(ch); for (let i = 0; i < len; i++) o[i] *= 0.9 / peak; }
  return buf;
}

export function createBank({ seed = 1, lite = false } = {}) {
  const made = new Map(), begun = new Map(), rand = rng(seed ^ hashString('takes')); // key -> buffer, key -> its maker
  const begin = (name, n) => {
    const r = rng(hashString(`${name}:${n}`) ^ seed);
    return NOISE[name] ? noise(name, r) : ECHOES[name] ? echo(ECHOES[name], lite ? ECHOES[name].lite : ECHOES[name].seconds, r) : struck(name, n, r);
  };
  // One more step of a job. True when it is finished.
  function step(name, n) {
    const key = `${name}:${n}`;
    if (made.has(key)) return true;
    if (!begun.has(key)) begun.set(key, begin(name, n));
    const { done, value } = begun.get(key).next();
    if (done) { made.set(key, value); begun.delete(key); }
    return done;
  }
  const ready = (name, n = 0) => made.get(`${name}:${n}`) || null;
  const get = (name, n = 0) => { while (!step(name, n)); return ready(name, n); }; // wanted before its turn: finished on the spot

  // In the order in which they are likely to be wanted.
  const queue = [['white', 0], ['pink', 0], ['brown', 0], ['tower', 0]];
  for (const n of BOX_ZONES) queue.push(['box', n]);
  for (const n of PIANO_ZONES) queue.push(['piano', n]);
  queue.push(['openSea', 0]);
  for (const [name, n] of Object.entries(TAKES)) for (let i = 0; i < n; i++) queue.push([name, i]);
  queue.push(['parlour', 0]);
  // A few milliseconds of whatever is next. At least one step, and not many: some browsers keep a very coarse clock.
  function work(ms) {
    const until = performance.now() + ms;
    for (let i = 0; i < 24 && queue.length; i++) {
      if (step(...queue[0])) queue.shift();
      if (performance.now() >= until) return;
    }
  }

  return { get, ready, work, any: (name) => get(name, Math.floor(rand() * TAKES[name])), stats: () => ({ made: made.size, waiting: queue.length }) };
}
