// buildVillage: a fishing town on the slope behind a harbour mouth. Lanes follow the shore, one above another; cottages
// stand along them with their faces to the sea, dug into the hill behind, and a kirk looks over all of it.
import { Mesh, part, tint } from './kit.js';
import { INK } from './palette.js';
import { bakeOcclusion } from './occlude.js';
import { settle } from './contour.js';
import { wall } from './houses.js';
import { TOWN, cottage, endOn, kirk, netLoft } from './cottages.js';
import { barrel, boat } from './fittings.js';
import { coat, hand } from './figures.js';
import { harbourOf } from './land.js';
import { clamp, clamp01, rng } from '../core/math.js';

const LAMPLIGHT = tint(INK.lantern, 0.6), COBBLE = { ...tint(INK.granite, 0.8), snow: 0.42 }, QUAY = { ...INK.granite, snow: 0.35 };
// Each lane: how far up from the shore its house fronts stand, and how far it runs to either side of the stair.
const LANES = [{ front: 2.9, reach: 10 }, { front: 7.3, reach: 12.5 }, { front: 11.6, reach: 12 }, { front: 15.9, reach: 10 }];
const LANE = 1.35; // width of a lane

export function buildVillage(haven, field, seed = 1) {
  const m = new Mesh(seed), place = harbourOf(haven, field), chimneys = [];
  if (place) {
    const r = rng(seed), town = TOWN[haven.id] || TOWN.caul, S = place.shape, H = place.harbour;
    const G = (x, y) => S.height(x, y, S.dist(x, y)), lanes = LANES.map((L) => lane(G, H, L));
    const plots = lanes.flatMap((L, i) => plan(L, i, r, H.fx < 0 ? 1 : -1));
    // The order in which the houses wake: every ship home lights a few more.
    const order = r.shuffle(plots.map((_, i) => ((i + 0.5) / plots.length) * 0.93));
    quay(m, lanes[0], S, r);
    lanes.forEach((L, i) => { if (i) terrace(m, L, G); if (i) stair(m, lanes[i - 1], L); });
    plots.forEach((p, i) => {
      const [x, y, h, face] = p.lane.at(p.s), back = p.d / 2;
      const cx = x - Math.sin(face) * back, cy = y - Math.cos(face) * back;
      m.at(cx, h, -cy, { ry: -face }, () => p.build(m, r, town, p, (more = 0) => Math.min(0.97, order[i] + more), chimneys));
    });
    bakeOcclusion(m, { cell: 0.5, strength: 0.85, others: [ground(G, m.bounds())] });
  }
  return { parts: [part('village', m)], anchors: { chimneys }, size: { r: 16 } };
}

// --- Laying out -----------------------------------------------------------------------------------------
// The house fronts of a lane: the line of the shore, moved inland. at(s) reads it: s runs to the right as you look inland,
// 0 at the stair; the answer is [x, y, height of the paving, bearing of the sea].
function lane(G, H, { front, reach }) {
  const ease = (list) => list.map((p, i) => { const a = list[Math.max(0, i - 1)], b = list[Math.min(list.length - 1, i + 1)]; return p.map((v, k) => (a[k] + 2 * v + b[k]) / 4); });
  const n = Math.ceil((reach + 3) / 0.9);
  let P = Array.from({ length: 2 * n + 1 }, (_, i) => { const l = (i - n) * 0.9, t = H.shore(l) + front; return [H.x + H.fx * t + H.fy * l, H.y + H.fy * t - H.fx * l]; });
  for (let i = 0; i < 6; i++) P = ease(P);
  P = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(2 * n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0], p[1], G(p[0], p[1]) + 0.2, (b[1] - a[1]) / l, (a[0] - b[0]) / l]; });
  P = ease(ease(P));
  const run = [0];
  for (let i = 1; i < P.length; i++) run.push(run[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (s) => {
    let i = 0;
    while (i < P.length - 2 && run[i + 1] < run[n] + s) i++;
    const t = clamp01((run[n] + s - run[i]) / (run[i + 1] - run[i])), v = P[i].map((a, k) => a + (P[i + 1][k] - a) * t);
    return [v[0], v[1], front < 4 ? QUAY_TOP : v[2], Math.atan2(v[3], v[4])];
  };
  return { front, reach, at };
}
const QUAY_TOP = 1.32;

// Who stands where along a lane. The kirk has the north end of the top lane; lofts stand on the quay.
function plan(L, i, r, north) {
  const plots = [];
  for (const side of [-1, 1]) {
    let s = 0.85;
    if (i === 3 && side === north) { plots.push({ lane: L, s: side * 5.6, d: 3, build: kirk, side }); continue; }
    while (s < L.reach - 2) {
      const gable = r.chance(i === 0 ? 0.55 : 0.2), loft = i === 0 && s > L.reach - 5, tall = !gable && !loft && r.chance(0.28);
      const wide = loft ? 2.9 : gable ? r.range(2.5, 2.9) : tall ? r.range(2.9, 3.4) : r.range(3, 4.1), d = loft ? 3.3 : gable ? 3.1 : r.range(2.4, 2.75);
      plots.push({ lane: L, s: side * (s + wide / 2), wide, d, build: loft ? netLoft : gable ? endOn : cottage, tall });
      s += wide + (r.chance(0.22) ? r.range(1, 1.7) : r.range(0.12, 0.45));
    }
  }
  return plots;
}

// --- Ground works ---------------------------------------------------------------------------------------
// A lane is paved level and held up by a wall on its seaward side.
function terrace(m, L, G) {
  const n = Math.round((2 * L.reach) / 1.8), edge = Array.from({ length: n + 1 }, (_, k) => {
    const [x, y, h, f] = L.at(-L.reach + (2 * L.reach * k) / n), ox = x + Math.sin(f) * LANE, oy = y + Math.cos(f) * LANE, ix = x - Math.sin(f) * 0.3, iy = y - Math.cos(f) * 0.3;
    return { out: [ox, h, -oy], in: [ix, h, -iy], foot: [ox, G(ox, oy) - 0.7, -oy] };
  }), low = (e) => [e.in[0], e.foot[1], e.in[2]];
  for (let k = 0; k < n; k++) {
    const a = edge[k], b = edge[k + 1];
    m.ink = COBBLE; m.quad(a.out, b.out, b.in, a.in);
    m.ink = INK.graniteDark; m.quad(a.foot, b.foot, b.out, a.out); m.quad(low(b), low(a), a.in, b.in);
  }
  for (const [e, flip] of [[edge[0], false], [edge[n], true]]) { const q = [e.out, e.in, low(e), e.foot]; m.quad(...(flip ? q.reverse() : q)); }
  wall(m, edge.map((e) => e.out), { h: 0.3, thick: 0.24, deep: 0.1 });
}

// Steps from the paving of one lane up to the next, where the houses leave a gap for them.
function stair(m, low, high) {
  const [x0, y0, h0] = low.at(0), [x1, y1, h1, g] = high.at(0), ex = x1 + Math.sin(g) * LANE, ey = y1 + Math.cos(g) * LANE, n = Math.max(3, Math.round((h1 - h0) / 0.24));
  const dx = ex - x0, dy = ey - y0, run = Math.hypot(dx, dy) / n;
  m.at(x0, 0, -y0, { ry: -Math.atan2(dx, dy) }, () => {
    for (let i = 0; i < n; i++) { m.ink = i % 3 ? COBBLE : QUAY; const top = h0 + ((h1 - h0) * (i + 1)) / n; m.box(0, h0 - 0.8, -(i + 0.5) * run, 1.05, top - h0 + 0.8, run + 0.02, { skip: 'bn' }); }
  });
}

// The quay: dressed stone along the water's edge, and what a fishing town leaves lying about on it.
function quay(m, L, S, r) {
  const reach = L.reach + 1.5, n = 16, edge = Array.from({ length: n + 1 }, (_, k) => {
    const [x, y, , f] = L.at(-reach + (2 * reach * k) / n), [ox, oy] = settle(S.dist, x + Math.sin(f) * (L.front - 0.1), y + Math.cos(f) * (L.front - 0.1), -0.1);
    return { out: [ox, QUAY_TOP, -oy], lip: [ox - Math.sin(f) * 0.5, QUAY_TOP, -(oy - Math.cos(f) * 0.5)], in: [x - Math.sin(f) * 0.3, QUAY_TOP, -(y - Math.cos(f) * 0.3)] };
  });
  // Where the shore turns a corner the quay stops at it: its edge never doubles back.
  const ahead = (a, b) => (b.out[0] - a.out[0]) * (b.in[0] - a.in[0]) + (b.out[2] - a.out[2]) * (b.in[2] - a.in[2]) > 0.4 * ((2 * reach) / n) ** 2;
  let first = 0, last = n;
  while (first < n / 2 && !ahead(edge[first], edge[first + 1])) first++;
  while (last > n / 2 && !ahead(edge[last - 1], edge[last])) last--;
  edge.forEach((e, k) => { const { out, lip } = edge[clamp(k, first, last)]; e.out = out; e.lip = lip; });
  const down = (p, h) => [p[0], h, p[2]];
  const face = (a, b) => { m.ink = INK.weed; m.quad(down(a, -3), down(b, -3), down(b, 0.25), down(a, 0.25)); m.ink = INK.graniteDark; m.quad(down(a, 0.25), down(b, 0.25), b, a); };
  for (let k = 0; k < n; k++) {
    const a = edge[k], b = edge[k + 1];
    face(a.out, b.out); face(b.in, a.in);
    m.ink = INK.granite; m.quad(a.out, b.out, b.lip, a.lip);
    m.ink = COBBLE; m.quad(a.lip, b.lip, b.in, a.in);
  }
  const [s, e] = [edge[0], edge[n]];
  face(s.in, s.out); face(e.out, e.in);
  m.ink = INK.granite; m.tri(s.out, s.lip, s.in); m.tri(e.out, e.in, e.lip);
  // out: how far from the house fronts toward the water, 0 to 2.7
  const spot = (s, out, fn) => { const [x, y, h, f] = L.at(s); m.at(x + Math.sin(f) * out, h, -(y + Math.cos(f) * out), { ry: -f }, fn); };
  [[-7.6, 0.4], [-3.2, -0.3], [6.6, 0.2]].forEach(([s, turn], i) => spot(s, 1.55, () => boat(m, 0, 0.12, 0, { l: 2.7, b: 0.95, h: 0.46, ry: turn, rz: i % 2 ? 0.24 : -0.2, paint: [INK.hullGreen, INK.hullBlack, INK.oxblood][i], strake: INK.paintWhite })));
  for (const s of [-5.4, 1.6, 8.6]) spot(s, 2.2, () => { // a lamp on a post
    m.ink = INK.iron; m.rope([0, 0, 0], [0, 2.1, 0], 0.06); m.box(0, 2.36, 0, 0.4, 0.14, 0.4, { top: [0.3, 0.3] });
    m.ink = LAMPLIGHT; m.box(0, 2.08, 0, 0.26, 0.28, 0.26, { top: [1.2, 1.2] });
  });
  for (const s of [-9.2, 3.8, 9.4]) for (const [x, z] of [[0, 0.5], [0.52, 0.62], [0.2, 1.05]]) spot(s + x + r.range(-0.03, 0.03), z, () => barrel(m, 0, 0, 0, { r: 0.24, h: r.range(0.52, 0.62), ink: r.chance(0.6) ? INK.plank : INK.plankDark }));
  for (let i = 0; i < 6; i++) spot(-1.5 + (i % 3) * 0.55, 0.5 + 0.06 * i, () => { m.ink = INK.hemp; m.box(0, i > 2 ? 0.34 : 0, 0, 0.48, 0.34, 0.36, { ry: r.range(-0.3, 0.3), top: [0.8, 0.7] }); }); // creels
  // Half the town out in boats, and the other half waiting for them.
  for (let i = 0; i < 9; i++) { const s = r.range(-2.4, 3.4); spot(s, r.range(1.7, 2.45), () => hand(m, 0, 0, 0, { h: r.range(0.92, 1.12) * (i === 4 ? 0.62 : 1), ry: r.range(-0.7, 0.7), coat: coat(r), hat: r.pick([INK.black, INK.shawl, INK.hullBrown]), arm: r.chance(0.2) ? 1 : 0 })); }
}

// The hill as a coarse sheet, only to shade the walls where they meet it.
function ground(G, { lo, hi }) {
  const g = new Mesh(1), s = 1.5, nx = Math.ceil((hi[0] - lo[0]) / s), nz = Math.ceil((hi[2] - lo[2]) / s);
  const rows = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => { const x = lo[0] + i * s, z = lo[2] + j * s; return [x, G(x, -z), z]; }));
  g.grid(rows, { flip: true });
  return g;
}
