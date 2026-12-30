// The shape of the land and of the sea bed, as the surveyors had it. The shoreline is the true one, the one that sinks ships.
// Behind it the country is made up: enough of it to print a title on. Everything here is in sea units and worked out once.
import { clamp, clamp01, fbm2, hash2, noise2, smoothstep } from '../core/math.js';
import { hazardDist } from '../core/field.js';
import { follow, linesAt, survey } from './outline.js';
import { COAST, printed } from './place.js';

const SHEET = { x0: -236, x1: 236, y0: -44, y1: 214 }; // as much of it as any window will ever show
const land = printed.hazards.filter((h) => h.kind === 'land');
const hills = COAST.flatMap((c) => c.at);
const knolls = printed.hazards.filter((h) => h.kind !== 'land').flatMap((h) => h.blobs);
const once = (f) => { const known = new Map(); return (...a) => { const k = a.join(); if (!known.has(k)) known.set(k, f(...a)); return known.get(k); }; };

// Distance to the shore, negative on land. Past the edge of the game's own coast the shore runs on north, bearing away.
export function shore(x, y) {
  const back = 113 + Math.max(0, y - 118) * 0.26 + noise2(y * 0.09, x > 0 ? 3 : 8, 71) * 4 + noise2(y * 0.33, x > 0 ? 3 : 8, 72) * 1.2 - Math.abs(x);
  let d = back;
  for (const hz of land) d = Math.min(d, hazardDist(hz, x, y));
  return d;
}

// Height of the ground. The hills stand on the headlands and die away behind them into country nobody surveyed. The towns are on
// the flat, at the heads of the bays.
const FLATS = [[-103, 51, 13], [103, 74, 12]];
function height(x, y) {
  let h = 0;
  const wx = x + noise2(x * 0.11, y * 0.11, 51) * 3.4, wy = y + noise2(x * 0.11, y * 0.11, 52) * 3.4;
  for (const [bx, by, r, top] of hills) {
    const d2 = ((wx - bx) ** 2 + (wy - by) ** 2) / (r * r * 0.46);
    if (d2 < 7) h += top * 0.8 * Math.exp(-d2);
  }
  h += 1.5 * fbm2(x * 0.06, y * 0.06, 2, 31) + 1;
  for (const [fx, fy, r] of FLATS) h *= smoothstep(r * 0.55, r * 1.35, Math.hypot(x - fx, y - fy));
  return h * smoothstep(0, 7, -shore(x, y)) * (1 - smoothstep(114, 143, Math.abs(x)));
}

// Depth of water in fathoms.
export function fathoms(x, y) {
  let d = Math.max(0, 113 + Math.max(0, y - 118) * 0.26 - Math.abs(x));
  for (const [bx, by, r] of hills) d = Math.min(d, Math.hypot(x - bx, y - by) - r);
  let k = d;
  for (const b of knolls) k = Math.min(k, (Math.hypot(x - b.x, y - b.y) - b.r) * 1.5);
  const reef = Math.abs(Math.hypot(x * 0.92, y - 95) - 30); // where the reef has been seen to lie, all round the place it turns about
  k = Math.min(k, 7 + reef * 0.9);
  return Math.max(0.5, 0.8 + k * 0.42 + fbm2(x * 0.045, y * 0.045, 3, 12) * (2.4 + k * 0.11) + Math.max(0, y - 120) * 0.05);
}

// The same function read off a one-unit grid, for the work that asks it a hundred thousand times.
function sampled(f, [x0, y0, x1, y1]) {
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, v = new Float32Array(nx * ny);
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) v[k] = f(x0 + i, y0 + j);
  return (x, y) => {
    const fx = clamp(x - x0, 0, nx - 1.001), fy = clamp(y - y0, 0, ny - 1.001), i = fx | 0, j = fy | 0, u = fx - i, w = fy - j, k = j * nx + i;
    return (v[k] * (1 - u) + v[k + 1] * u) * (1 - w) + (v[k + nx] * (1 - u) + v[k + nx + 1] * u) * w;
  };
}

const whole = [SHEET.x0, SHEET.y0, SHEET.x1, SHEET.y1];
const shoreMap = once(() => survey(shore, whole, 1));
export const shoreLine = once((off, gap) => linesAt(shoreMap(), off, gap).filter((l) => !l.closed || Math.abs(l[0][0]) < 95));
// The land on one side as a closed outline, for filling and for keeping the sea's own lines off it.
export const country = once(() => shoreLine(0, 0.9).filter((l) => !l.closed && l.length > 60).map((l) => {
  const east = l[0][0] > 0, x = east ? SHEET.x1 + 20 : SHEET.x0 - 20, [a, b] = [l[0], l[l.length - 1]];
  return [...l, [b[0], b[1] > 80 ? SHEET.y1 + 20 : SHEET.y0 - 20], [x, b[1] > 80 ? SHEET.y1 + 20 : SHEET.y0 - 20], [x, a[1] > 80 ? SHEET.y1 + 20 : SHEET.y0 - 20], [a[0], a[1] > 80 ? SHEET.y1 + 20 : SHEET.y0 - 20]];
}));

const bed = once(() => survey(fathoms, [-140, SHEET.y0, 140, SHEET.y1], 2));
export const fathomLine = once((depth) => linesAt(bed(), depth, 1.2));

// Hachures: strokes down the slope from each contour to the next, in rows, heavier where it is steep and on the side away from
// the light, and fewer and fewer of them inland, where nobody had walked. gap: distance between strokes. Each is
// [x, y, x, y, ..., weight 0..1].
export const hachures = once((gap) => {
  const out = [], RISE = 1.35, e = 0.7;
  for (const [x0, x1] of [[-146, -78], [74, 146]]) {
    const box = [x0, SHEET.y0, x1, SHEET.y1], ground = sampled(height, box), map = survey(ground, box, 1);
    const fall = (x, y) => [ground(x - e, y) - ground(x + e, y), ground(x, y - e) - ground(x, y + e)];
    for (let top = 16; top >= 1; top--) for (const line of follow(map, top * RISE)) spaced(line, gap).forEach(([x, y], i) => {
      const jump = hash2(Math.round(x * 9), Math.round(y * 9), top);
      let [gx, gy] = fall(x, y), g = Math.hypot(gx, gy) || 1e-6;
      const steep = clamp01((g / (2 * e) - 0.1) / 0.95);
      if (steep < 0.05 || (steep < 0.3 && (i + top) % 2) || jump < smoothstep(108, 131, Math.abs(x) + noise2(y * 0.05, 3, 18) * 8)) return;
      const long = Math.min(5, (RISE / (g / (2 * e))) * (0.78 + 0.2 * jump)), pts = [x, y];
      for (let k = 0; k < 3; k++) {
        x += (gx / g) * (long / 3); y += (gy / g) * (long / 3);
        pts.push(x, y);
        [gx, gy] = fall(x, y); g = Math.hypot(gx, gy) || 1e-6;
      }
      if (ground(x, y) < 0.12) return;
      const dark = 0.5 + 0.5 * ((pts[6] - pts[0]) * 0.72 - (pts[7] - pts[1]) * 0.7) / (Math.hypot(pts[6] - pts[0], pts[7] - pts[1]) || 1);
      pts.push(clamp(steep * 0.5 + dark * 0.62 - 0.12, 0.03, 0.99));
      out.push(pts);
    });
  }
  return out;
});
function spaced(line, gap) {
  const out = [], P = line.closed ? [...line, line[0]] : line;
  let due = gap * 0.5;
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], d = Math.hypot(bx - ax, by - ay);
    for (; due < d; due += gap) out.push([ax + ((bx - ax) * due) / d, ay + ((by - ay) * due) / d]);
    due -= d;
  }
  return out;
}
