// Who comes, when and from where: the harbour office's four words turned into a night's arrivals. Everything is dealt from the
// chart's own seed, so the same chart always brings the same ships.
import { TAU, clamp, headingOf, rng } from '../core/math.js';
import { SHIP_TYPES } from '../content/shiptypes.js';
import { HAVENS, KEEP_CLEAR, offshore } from './place.js';

// rate: ships a minute while they are coming. out: share of them that are leaving. allow: how many may be lost.
const PACE = {
  quiet: { rate: 2.6, out: 0, allow: 2 },
  steady: { rate: 3.8, out: 0.08, allow: 2 },
  busy: { rate: 5.2, out: 0.2, allow: 3 },
  regatta: { rate: 8, out: 0.22, allow: 4 },
};
// How often each kind turns up, and the most of her there may be in one night.
const OFTEN = { smack: [5, 99], cutter: [1.4, 4], brig: [2, 6], steamer: [2, 5], barge: [1.3, 4], whaler: [1, 3], liner: [0.6, 1], lugger: [1.1, 4] };
const EASY = ['smack', 'cutter', 'lugger', 'brig', 'steamer', 'whaler', 'barge', 'liner']; // to begin and end a night with

const LAMP_REACH = 128;             // past this the lamp is no help: nothing should lie in a ship's way there
// Where ships come onto the chart: anywhere along the top, or down either side as far as the headlands. All of it is more than
// 150 units from the lamp. GATE is walked from the north-west corner's foot to the north-east's.
const SIDE = 96, TOP = 197, FOOT = 142;
const GATE = [[-SIDE, FOOT], [-SIDE, 182], [-80, TOP], [80, TOP], [SIDE, 182], [SIDE, FOOT]];
const GATE_RUNS = GATE.slice(1).map((p, i) => Math.hypot(p[0] - GATE[i][0], p[1] - GATE[i][1])), GATE_LONG = GATE_RUNS.reduce((a, b) => a + b);
function gateAt(u) {
  let s = u * GATE_LONG, i = 0;
  while (i < GATE_RUNS.length - 1 && s > GATE_RUNS[i]) s -= GATE_RUNS[i++];
  const [a, b] = [GATE[i], GATE[i + 1]], t = s / GATE_RUNS[i];
  return [round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t)];
}
const round = (v) => Math.round(v * 10) / 10;
const DAWN = 14, HURRY = 1.3;       // every ship has time to get in before dawn, with this much to spare for the long way round

export const allowance = (pace) => PACE[pace].allow;

// The first thing on a straight run from A to B: { mine, land, far } or null. mine: it is something the player drew. far: it is
// out of the lamp's reach.
function firstInTheWay(field, mine, a, b, whirls = [], margin = 2.4) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let s = 0; s < L;) {
    const x = a[0] + ((b[0] - a[0]) * s) / L, y = a[1] + ((b[1] - a[1]) * s) / L;
    const { d, hazard } = field.nearest(x, y);
    if (d < margin) return { mine: mine.has(hazard.id), land: hazard.kind === 'land', far: Math.hypot(x, y) > LAMP_REACH };
    if (whirls.some((w) => Math.hypot(w.x - x, w.y - y) < w.r * 0.5)) return { mine: true, land: false, far: false };
    s += Math.max(1, (d - margin) * 0.9);
  }
  return null;
}

// When they come: one ship at once, then waves that crowd closer as the night goes on, with quiet water between, and a last
// straggler. count includes the first and the last.
function timetable(count, end, waves, r) {
  const start = r.range(2.6, 4.4), span = end - start, inner = count - 2;
  if (inner < waves) return Array.from({ length: count }, (_, i) => start + (span * i) / Math.max(1, count - 1));
  const share = waves === 2 ? [0.42, 0.58] : [0.25, 0.32, 0.43], rest = clamp(span / (count + waves) * 2, 11, 24);
  const sizes = share.map((s) => Math.max(1, Math.round(inner * s)));
  while (sizes.reduce((a, b) => a + b) > inner) sizes[sizes.indexOf(Math.max(...sizes))]--;
  while (sizes.reduce((a, b) => a + b) < inner) sizes[waves - 1]++;
  // Every wave is given room by its size, but less for each ship in the later ones.
  const need = sizes.map((n, i) => n ** (1 - 0.12 * i)), open = Math.max(span * 0.35, span - rest * waves), total = need.reduce((a, b) => a + b);
  const lull = (span - open) / waves, out = [start];
  let t = start;
  sizes.forEach((n, i) => {
    const wide = (open * need[i]) / total, gap = wide / n;
    for (let k = 0; k < n; k++) out.push(t + gap * (k + (i ? 0.5 : 1)) + r.range(-0.22, 0.22) * gap);
    t += wide + lull;
  });
  out.push(end);
  return out.sort((a, b) => a - b);
}

function dealKinds(kinds, count, r) {
  const seen = {}, deal = [];
  while (deal.length < count) {
    const free = kinds.filter((k) => (seen[k] || 0) < OFTEN[k][1]), from = free.length ? free : kinds;
    let roll = r() * from.reduce((s, k) => s + OFTEN[k][0], 0), kind = from[0];
    for (const k of from) { roll -= OFTEN[k][0]; if (roll <= 0) { kind = k; break; } }
    seen[kind] = (seen[kind] || 0) + 1;
    deal.push(kind);
  }
  // The night opens and closes with whatever is easiest to handle.
  const easiest = (list) => list.reduce((best, k, i) => (EASY.indexOf(k) < EASY.indexOf(list[best]) ? i : best), 0);
  const first = deal.splice(easiest(deal), 1)[0], last = deal.length ? deal.splice(easiest(deal), 1)[0] : null;
  return [first, ...deal, ...(last ? [last] : [])];
}

// field: the night's. mine: ids of the hazards the player drew.
export function arrivalsFor({ traffic, field, mine, whirls, duration, seed }) {
  const r = rng(seed), P = PACE[traffic.pace], waves = duration < 150 ? 2 : 3;
  const way = (kind) => (165 / SHIP_TYPES[kind].speed) * HURRY; // from the gate to either harbour, not quite straight
  const end = Math.max(duration * 0.42, duration - DAWN - way(EASY.find((k) => traffic.kinds.includes(k))));
  const count = Math.max(4, Math.round((P.rate * end) / 60) + 1);
  const times = timetable(count, end, waves, r), kinds = dealKinds(traffic.kinds, count, r);

  // Harbours turn about, never three running for one of them.
  const ports = [];
  for (let i = 0; i < count; i += 2) ports.push(...r.shuffle(HAVENS.map((h) => h.id)));
  // Outward bound, from the harbour mouth: never the first ship, and never a liner, who would not fit.
  const leaving = new Set(r.shuffle(times.map((_, i) => i).slice(1, -1)).filter((i) => kinds[i] !== 'liner').slice(0, Math.round(count * P.out)));

  const list = [];
  times.forEach((when, i) => {
    let kind = kinds[i], t = Math.round(when * 2) / 2;
    if (leaving.has(i)) {
      const haven = HAVENS.find((h) => h.id === ports[i]), off = haven.r + 6;
      list.push({ t, kind, from: [round(haven.x - Math.sin(haven.face) * off), round(haven.y - Math.cos(haven.face) * off)], to: 'sea' });
      return;
    }
    // A slow ship due late would still be out at dawn: she comes sooner, or something quicker comes instead.
    if (t + way(kind) > duration - 4) kind = traffic.kinds.filter((k) => t + way(k) <= duration - 4).sort((a, b) => way(b) - way(a))[0] || kind;
    const haven = HAVENS.find((h) => h.id === ports[i]);
    list.push({ t, kind, from: entry({ r, field, mine, whirls, haven, t, others: list, easy: i === count - 1 }), to: haven.id });
  });
  return list;
}
// Where she comes in: most often where her straight course home runs over something that has been drawn.
function entry({ r, field, mine, whirls, haven, t, others, easy }) {
  const before = others.filter((a) => a.from[1] >= FOOT), options = [], n = 32;
  const beside = (p, since) => before.reduce((d, a) => (t - a.t < since ? Math.min(d, Math.hypot(a.from[0] - p[0], a.from[1] - p[1])) : d), 99);
  for (let i = 0; i < n; i++) {
    const from = gateAt((i + r.range(0.1, 0.9)) / n), hit = firstInTheWay(field, mine, from, [haven.x, haven.y], whirls);
    let weight = !hit ? 1 : hit.far ? 0.004 : hit.mine ? 8 : hit.land ? 0.1 : 3;
    if (easy) weight = !hit ? 5 : hit.far ? 0.004 : hit.land ? 0.1 : 1;
    if (beside(from, 10) < 24) weight *= 0.002; else if (beside(from, 45) < 14) weight *= 0.3; // not on another's heels, nor always in her wake
    if (field.nearest(...from).d < 10) weight *= 0.001;
    options.push([weight, from]);
  }
  let roll = r() * options.reduce((s, o) => s + o[0], 0);
  for (const [w, from] of options) { roll -= w; if (roll <= 0) return from; }
  return options[n - 1][1];
}

// --- Other things in the water ---
// Floes come down with the wind, so most of them start on the side it blows from.
export function floesFor({ field, windDir, seed }) {
  const r = rng(seed ^ 0x1ce), out = [];
  for (let i = 0; i < 400 && out.length < 13; i++) {
    const x = r.range(-88, 88), y = r.range(58, 182), size = round(r.range(2.6, 5));
    const up = (-(x * Math.sin(windDir)) - (y - 115) * Math.cos(windDir)) / 100; // 1 well upwind, -1 well down
    if (!r.chance(0.6 + 0.35 * up)) continue;
    if (field.nearest(x, y).d < size + 3 || offshore(x, y) < 10 || Math.hypot(x, y) < 40) continue;
    if (KEEP_CLEAR.some((c) => Math.hypot(c.x2 - x, c.y2 - y) < c.r + 6) || out.some((f) => Math.hypot(f.x - x, f.y - y) < 17)) continue;
    out.push({ x: round(x), y: round(y), r: size, rot: round(r.range(0, TAU)) });
  }
  return out;
}

// It lies where there is most room for it, far enough up the chart to be a surprise, going round.
export function berthFor({ field, seed }) {
  const r = rng(seed ^ 0x5ea);
  let best = { x: 0, y: 130 }, room = -1;
  for (let y = 104; y <= 160; y += 8) for (let x = -48; x <= 48; x += 8) {
    const d = Math.min(40, field.nearest(x, y).d) + r.range(0, 5);
    if (d > room) { room = d; best = { x, y }; }
  }
  return { ...best, heading: round(headingOf(-best.x, 95 - best.y) + 1.5) };
}
