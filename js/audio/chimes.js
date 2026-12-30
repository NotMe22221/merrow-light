// The sound of the sea lighting up under the lamp: glass, touched with a fingertip. The player hears this more than anything else in the
// game, so it is quiet, it is never in a hurry, and it follows the hand.
//
// A stroke is a walk along the night's own scale. Drawn towards the rock it comes down; drawn outwards it climbs; drawn across it
// wanders. So a ship brought home from the horizon is a falling line that comes to rest, and the ear learns it before the eye does.
import { clamp, clamp01, lerp } from '../core/math.js';
import { hz } from './engine.js';
import { midi } from './tunes.js';

const STRIDE = 5.2; // sea units between two notes, at least
const GAP = 0.155;  // seconds between two notes, at least: about six a second, and only in a hurry
const LOWEST = 71, SPAN = 24;

export function createChimes({ engine, voices, score }) {
  const { ctx, rand, to, place } = engine;
  let ladder = [], tuned = '', free = false;
  let step = 0, way = -1, from = null, at = -1, length = 0, before = -1;

  // The notes the glow may ring tonight. Once the creature is out, the F sharp is among them.
  function tuneUp() {
    const { glow, up } = score.look(), scale = free ? 'D E F# A B' : glow;
    if (tuned === scale + up) return;
    tuned = scale + up;
    const classes = scale.split(' ').map((n) => midi(`${n}4`) % 12);
    ladder = [];
    for (let m = LOWEST + up; m <= LOWEST + up + SPAN; m++) if (classes.includes(m % 12)) ladder.push(m);
    step = Math.min(step, ladder.length - 1);
  }

  function ring(t, note, gain, x, y) {
    const f = hz(note), odd = f > 960 ? 1 : 0, P = place(x, y);
    voices.strike(to('lamp'), t, 'chime', { n: 2 * rand.int(0, 3) + odd, rate: f / (odd ? 1176 : 784), gain: gain * lerp(0.62, 1, P.gain) * (1 - 0.25 * clamp01((note - 88) / 12)), pan: P.pan * 0.7, kind: 'chime' });
  }

  function start({ x, y }) {
    tuneUp();
    const t = ctx.currentTime;
    step = clamp(Math.round(lerp(1, ladder.length - 2, clamp01(Math.hypot(x, y) / 165))) + rand.int(-1, 1), 0, ladder.length - 1);
    from = { x, y };
    at = t; length = 0; before = -1; way = -1;
    ring(t, ladder[step], 0.2, x, y);
    ring(t + 0.012, ladder[step] - 12, 0.1, x, y);
  }

  function point({ x, y }) {
    if (!from) return start({ x, y });
    const t = ctx.currentTime, far = Math.hypot(x - from.x, y - from.y), wait = t - at;
    if (far < STRIDE || wait < GAP * (1 + Math.min(1, length / 40))) return; // a very long stroke thins out as it goes
    const outward = (Math.hypot(x, y) - Math.hypot(from.x, from.y)) / far, haste = clamp01((far / wait - 14) / 60);
    if (Math.abs(outward) > 0.35) way = Math.sign(outward); else if (rand.chance(0.35)) way = -way;
    from = { x, y };
    at = t;
    length++;
    if (length > 3 && rand.chance(0.12)) return; // a breath
    let next = step + way * (rand.chance(0.24) ? 2 : 1);
    if (rand.chance(0.16)) next = step - way; // it looks back over its shoulder
    if (next < 0 || next >= ladder.length) { way = -way; next = step + way * 2; }
    next = clamp(next, 0, ladder.length - 1);
    if (next === before) next = clamp(next + way, 0, ladder.length - 1); // no trills
    if (next === step) return;
    before = step;
    step = next;
    ring(t + rand.range(0, 0.012), ladder[step], lerp(0.17, 0.07, haste) * rand.range(0.8, 1.1), x, y);
  }

  // The stroke is finished: one lower, longer note, from the chord if there is one, as if the light had settled on the water.
  function end() {
    if (from && length >= 3) {
      const c = score.harmony(), low = ladder[Math.max(0, step - 2)], chord = c ? [c.bass, ...c.hands].map((m) => m % 12) : [];
      const rest = ladder.filter((m) => m <= low && chord.includes(m % 12)).pop() ?? low;
      ring(ctx.currentTime + 0.16, rest, 0.1, from.x, from.y);
      ring(ctx.currentTime + 0.17, rest - 12, 0.08, from.x, from.y);
    }
    from = null;
  }

  return { start, point, end, bloom: (on) => { free = on; } };
}
