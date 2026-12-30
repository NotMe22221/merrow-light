// Stacks, reefs, sandbanks and wrecks. Every outline is the collision outline: see docs/CONTRACT.md, "Space".
import { add, bare, blend, ink, mad, sub, tint } from './kit.js';
import { INK } from './palette.js';
import { bakeOcclusion } from './occlude.js';
import { buildTerrain } from './terrain.js';
import { gull } from './figures.js';
import { TAU, clamp, hash2, lerp, noise2, rng, smoothstep, wrapAngle } from '../core/math.js';
import { hazardDist } from '../core/field.js';

const SKIRT = -3; // everything runs down to here, so that no trough shows a gap
const boxOf = (hz, pad) => [hz.cx - hz.bound - pad, hz.cy - hz.bound - pad, hz.cx + hz.bound + pad, hz.cy + hz.bound + pad];

// --- Stacks -----------------------------------------------------------------------------------------
// Each blob is one leaning tower of thick beds: a few big planes, shoulders broken away on one side, a tilted crag on top.
// It stands on a wave-cut apron whose edge is exactly the shoreline.
export function stack(m, hz) {
  const f = (x, y) => hazardDist(hz, x, y), r = rng(hz.seed * 7 + 3), side = r.sign();
  hz.blobs.slice().sort((a, b) => b.h - a.h).forEach((b, nth) => {
    const own = r.fork(nth), lean = ((nth % 2 ? -side : side) * Math.PI) / 2 + own.range(-0.6, 0.6);
    column(m, f, b, own, lean, hz.blobs.length === 1);
  });
  bakeOcclusion(m, { cell: clamp(hz.top / 44, 0.32, 0.75), floor: -0.2, strength: 0.95 });
}

function column(m, f, b, r, lean, lone) {
  const h = b.h, corners = r.int(5, 6), turn = r.range(0, TAU);
  // A rough five- or six-sided plan with extra points along each side, so that the faces are planes and not a barrel.
  const plan = Array.from({ length: corners }, (_, i) => ({ a: turn + ((i + r.range(-0.24, 0.24)) / corners) * TAU, q: b.r * r.range(0.9, 1.06) }));
  const spokes = [];
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % corners], px = Math.cos(p.a) * p.q, py = Math.sin(p.a) * p.q, qx = Math.cos(q.a) * q.q, qy = Math.sin(q.a) * q.q, cuts = Math.hypot(qx - px, qy - py) > 3.2 ? 3 : 2;
    for (let k = 0; k < cuts; k++) { const t = (k + (k ? r.range(-0.12, 0.12) : 0)) / cuts, x = lerp(px, qx, t), y = lerp(py, qy, t); spokes.push({ a: Math.atan2(y, x), q: Math.hypot(x, y) * (k ? r.range(0.93, 1.03) : 1) }); }
  });
  const n = spokes.length;
  const rimAt = (a) => { // the waterline in this direction; where another column stands in the way, stop inside it
    const c = Math.cos(a), d = Math.sin(a), far = b.r * (lone ? 1.9 : 1.45);
    let t = 0;
    while (t < far && f(b.x + c * t, b.y + d * t) < 0) t += 0.25;
    if (t >= far) return b.r;
    let lo = t - 0.25, hi = t;
    for (let i = 0; i < 7; i++) { const q = (lo + hi) / 2; if (f(b.x + c * q, b.y + d * q) < 0) lo = q; else hi = q; }
    return lo;
  };
  for (const s of spokes) { s.body = Math.min(s.q, rimAt(s.a) * 0.93); s.c = Math.cos(s.a); s.d = Math.sin(s.a); }
  // Beds: thick and thin, a little out of level. Two or three shoulders have fallen away at bed joints.
  const joints = [2.1 + h * 0.02], dip = [r.range(-0.09, 0.09), r.range(-0.09, 0.09)];
  while (joints[joints.length - 1] < h * 0.86) joints.push(joints[joints.length - 1] + (r.chance(0.3) ? r.range(0.5, 0.9) : r.range(1.5, 3.4)) * (0.45 + h * 0.024));
  joints[joints.length - 1] = h;
  const falls = Array.from({ length: r.int(2, 3) }, (_, i) => ({ a: i ? r.range(0, TAU) : lean + Math.PI + r.range(-0.7, 0.7), w: r.range(0.6, 1.15), at: r.range(0.34, 0.82) * h, cut: r.range(0.2, 0.42) }));
  const taper = r.range(0.58, 0.74), crack = r.int(0, n - 1), reach = h * r.range(0.1, 0.15), nudge = spokes.map(() => joints.map(() => [r.range(-0.045, 0.045), r.range(-0.16, 0.16)]));
  const width = (s, j, y, bed) => {
    let k = lerp(1, taper, clamp((y - 2) / (h - 2), 0, 1) ** 1.15) * (1 + nudge[j][Math.min(bed, joints.length - 1)][0]);
    for (const q of falls) if (y > q.at && Math.abs(wrapAngle(s.a - q.a)) < q.w) k *= 1 - q.cut;
    return s.body * k * (j === crack ? 0.84 : 1);
  };
  const place = (s, q, y) => { const o = Math.max(0, y / h) ** 1.25 * reach; return [b.x + s.c * q + Math.sin(lean) * o, y, -(b.y + s.d * q) - Math.cos(lean) * o]; };
  const wave = (s, j, i, y) => y + (nudge[j][i][1] + dip[0] * s.c * s.body + dip[1] * s.d * s.body) * smoothstep(1, 5, y);

  const tone = r.pick([INK.rock, blend(INK.rock, INK.rockPale, 0.4), blend(INK.rock, INK.rockWarm, 0.45)]), rows = [], inks = [];
  const push = (fn, paint) => { rows.push(spokes.map(fn)); inks.push(paint); };
  apron(m, f, b, spokes, rimAt, r);
  push((s) => place(s, s.body * 0.97, 0.1), INK.rockWet);
  push((s) => place(s, s.body * 0.97, r.range(0.9, 1.35)), tint(INK.rockWet, 0.85));
  push((s) => place(s, s.body * (r.chance(0.7) ? 0.86 : 0.98), 1.75), tint(tone, 0.72)); // undercut by the sea
  for (let i = 0; i < joints.length - 1; i++) {
    const y0 = joints[i], y1 = joints[i + 1], thin = y1 - y0 < 1.1, proud = thin ? -0.1 : r.range(-0.015, 0.03), last = i === joints.length - 2;
    const paint = tint(r.chance(0.3) ? blend(tone, INK.rockWarm, 0.35) : tone, thin ? 0.68 : r.range(0.88, 1.12));
    push((s, j) => place(s, width(s, j, y0 + 0.01, i) * (1 + proud), wave(s, j, i, y0)), paint);
    if (last) break;
    push((s, j) => place(s, width(s, j, y1 - 0.01, i + 1) * (1 + proud) * 0.985, wave(s, j, i + 1, y1)), paint);
  }
  // The crag: the top slopes away from its high side and is never level.
  const high = lean + r.range(-0.9, 0.9), fall = clamp(h * 0.12, 1.2, 3.2), last = joints.length - 1;
  const crown = spokes.map((s, j) => { const q = width(s, j, h - 0.01, last) * 0.93, k = 0.5 - 0.5 * Math.cos(wrapAngle(s.a - high)); return place(s, q, h - 0.05 - fall * k - r.range(0, 0.55)); });
  crown[spokes.reduce((k, s, j) => (Math.abs(wrapAngle(s.a - high)) < Math.abs(wrapAngle(spokes[k].a - high)) ? j : k), 0)][1] = h;
  rows.push(crown);
  const lime = spokes.map(() => (r.chance(0.32) ? r.range(0.35, 0.75) : 0));
  m.grid(rows, {
    wrap: true, inkOf: (i, j) => {
      const c = inks[i], k = lime[j] * smoothstep(0.4, 0.8, i / rows.length) * (0.35 + 0.65 * hash2(j, i, 4));
      return k > 0.05 ? { ...blend(c, INK.guano, k), vary: 0.1 } : c;
    },
  });
  const mid = crown.reduce((q, p) => add(q, p), [0, 0, 0]).map((v) => v / n); mid[1] += 0.25;
  for (let j = 0; j < n; j++) { m.ink = r.pick([INK.rockPale, INK.guano, INK.grass, tone]); m.tri(mid, crown[j], crown[(j + 1) % n]); }
  for (let i = r.int(1, 3); i > 0; i--) { const p = crown[r.int(0, n - 1)], k = r.range(0.3, 0.6); gull(m, lerp(mid[0], p[0], k), lerp(mid[1], p[1], k) - 0.03, lerp(mid[2], p[2], k), r.range(0, TAU), 0.5); }
}

// The wave-cut shelf round the foot of a column. It has more spokes than the column, so that it keeps to the shoreline.
function apron(m, f, b, spokes, rimAt, r) {
  const n = spokes.length, at = (a, q, y) => [b.x + Math.cos(a) * q, y, -(b.y + Math.sin(a) * q)], feet = [];
  const foot = (a, body) => ({ a, body, rim: rimAt(a) });
  spokes.forEach((s, j) => {
    const next = spokes[(j + 1) % n], wide = wrapAngle(next.a - s.a), near = foot(s.a, s.body), last = foot(s.a + wide, next.body);
    const body = (t) => (s.body * next.body * Math.sin(wide)) / (s.body * Math.sin(wide * t) + next.body * Math.sin(wide * (1 - t))); // the column's side is straight
    const halve = (p, q, t0, t1, deep) => {
      const x = b.x + (Math.cos(p.a) * p.rim + Math.cos(q.a) * q.rim) / 2, y = b.y + (Math.sin(p.a) * p.rim + Math.sin(q.a) * q.rim) / 2;
      if (!deep || Math.abs(f(x, y)) < 0.14) return [];
      const t = (t0 + t1) / 2, mid = foot(s.a + wide * t, body(t));
      return [...halve(p, mid, t0, t, deep - 1), mid, ...halve(mid, q, t, t1, deep - 1)];
    };
    feet.push(near, ...halve(near, last, 0, 1, 3));
  });
  const paint = [INK.weed, INK.rockWet, tint(INK.rockWet, 0.9)];
  m.grid([
    feet.map((p) => at(p.a, p.rim + 1.2, SKIRT)), feet.map((p) => at(p.a, p.rim, 0)),
    feet.map((p) => at(p.a, lerp(p.body, p.rim, r.range(0.45, 0.85)), r.range(0.25, 0.95))), feet.map((p) => at(p.a, p.body * 0.92, r.range(0.8, 1.25))),
  ], { wrap: true, inkOf: (i) => paint[i] });
}

// --- Reefs ------------------------------------------------------------------------------------------
// Tilted beds sawn off by the sea: a shelf just awash, its rim on the shoreline, and rows of slabs all leaning the same way.
export function reef(m, hz, { teeth = 1 } = {}) {
  const f = (x, y) => hazardDist(hz, x, y), r = rng(hz.seed * 13 + 1), strike = r.range(0, Math.PI), sx = Math.cos(strike), sy = Math.sin(strike), seaward = r.sign();
  buildTerrain(m, {
    dist: f, box: boxOf(hz, 2), step: 0.6, seed: hz.seed, hollow: 0.8,
    lines: [{ at: 1.2, gap: 1.7 }, { at: 0, gap: 0.95 }, { at: -0.42, gap: 1.15 }], space: () => 1.25,
    height: (x, y, d, line) => { // a dry rim, and pools behind it
      if (line === 0 || line === 1) return line ? 0 : SKIRT;
      return d > -0.5 ? 0.12 + 0.24 * hash2(Math.round(x * 7), Math.round(y * 7), 3) : lerp(0.2, 0, smoothstep(0.5, 1.3, -d)) + 0.32 * noise2(x * 0.7, y * 0.7, hz.seed + 1);
    },
    paint: (t) => (t.r < 0.45 ? INK.weed : bare(INK.rockWet)),
  });
  // Slabs along the strike, row behind row. Each is a wedge: steep broken face on one side, long back on the other.
  const row = 1.45, slab = (u, v, l) => {
    const at = (a, b) => [hz.cx + sx * a - sy * b, hz.cy + sy * a + sx * b], ends = [at(u - l / 2, v), at(u + l / 2, v), at(u, v + 0.6 * seaward), at(u, v - 0.75 * seaward)];
    const deep = Math.max(...ends.map((p) => f(p[0], p[1])));
    if (deep > -0.12) return false;
    const top = Math.min(1.12, 0.34 + 0.3 * Math.min(3, -deep) + r.range(-0.05, 0.42)), back = r.range(0.75, 1.15), P = (a, y, b) => { const q = at(u + a * l, v + b * seaward); return [q[0], y, -q[1]]; };
    const crest = [-0.42, r.range(-0.2, 0.05), 0.2, 0.44].map((a, i) => P(a, top * [0.45, 1, r.range(0.6, 0.95), 0.35][i], 0.16 + r.range(-0.08, 0.08)));
    const face = [-0.5, -0.16, 0.18, 0.5].map((a) => P(a, -0.35, 0.42)), foot = [-0.5, -0.16, 0.18, 0.5].map((a) => P(a, -0.35, -back));
    const wet = r.chance(0.3) ? tint(INK.rockWarm, 0.75) : tint(INK.rockWet, r.range(1.25, 1.8)), flip = seaward < 0;
    const paint = [{ ...wet, snow: 0, gloss: 0.6 }, { ...tint(wet, 0.55), snow: 0, gloss: 0.7 }];
    m.grid([foot, crest, face], { flip, inkOf: (i) => paint[i] });
    m.ink = paint[1]; for (const e of [0, 3]) { const t = [foot[e], face[e], crest[e]]; if ((e === 0) !== flip) t.reverse(); m.tri(...t); }
    return true;
  };
  const R = hz.bound;
  for (let v = -R; v < R; v += row * r.range(0.85, 1.15)) for (let u = -R + r.range(0, 1.5); u < R;) { const l = r.range(1.3, 3.1); if (r() < teeth && !slab(u + l / 2, v, l)) slab(u + l / 2, v, l * 0.55); u += l * r.range(0.8, 1.2); }
  if (teeth === 1) bakeOcclusion(m, { cell: 0.42, floor: -0.35, strength: 0.7 });
}

// --- Sandbank ---------------------------------------------------------------------------------------
export function shoal(m, hz) {
  const f = (x, y) => hazardDist(hz, x, y);
  buildTerrain(m, {
    dist: f, box: boxOf(hz, 2), step: 0.9, seed: hz.seed, hollow: 0.2,
    lines: [{ at: 1.8, gap: 3 }, { at: 0, gap: 1.8 }], space: () => 2.1,
    height: (x, y, d, line) => (line === 0 ? -2.2 : line === 1 ? -0.62 : -0.5 - 0.1 * noise2(x * 0.5 + y * 0.2, y * 0.16, hz.seed) + Math.min(0.12, -d * 0.02)),
    paint: () => INK.sand,
  });
}

// --- Wreck ------------------------------------------------------------------------------------------
// Ribs like a comb, a sternpost, a mast that went over the side, lying heeled in their own small reef.
export function wreck(m, hz) {
  const b = hz.blobs[0], r = rng(hz.seed * 5 + 2), L = b.r, W = b.r * 0.4, list = r.sign();
  reef(m, hz, { teeth: 0.4 });
  const timber = ink('#635a4d', 0.25, 0.6, 0, 0.16), black = ink('#38342e', 0.35, 0.4, 0, 0.18);
  m.at(b.x, -0.3, -b.y, { ry: r.range(0, TAU), rz: list * 0.3, rx: -0.07 }, () => {
    m.ink = black; m.beam([0, 0.05, L], [0, 0.1, -L], 0.22, 0.34);
    for (let i = 0; i < 8; i++) {
      const u = i / 7, z = lerp(-L * 0.84, L * 0.8, u), wide = W * Math.sin(Math.PI * lerp(0.2, 0.86, u)) ** 0.6;
      for (const s of [-1, 1]) {
        const whole = r.chance(0.72) ? r.range(0.78, 1) : r.range(0.3, 0.55), pts = [];
        for (let k = 0; k <= 4; k++) { const a = (k / 4) * whole; pts.push([s * wide * Math.min(1, 1.9 * a) ** 0.7 * (1 - 0.2 * Math.max(0, a - 0.6)), 0.15 + 2.5 * a ** 1.7, z + r.range(-0.03, 0.03)]); }
        m.ink = r.chance(0.5) ? timber : black;
        m.tube(pts, (t) => 0.13 - t * 0.05, 4, { smooth: false });
      }
    }
    m.ink = timber;
    for (let k = 0; k < 4; k++) { const y = 0.75 + k * 0.36, x = -list * W * (0.86 + k * 0.05), z0 = r.range(-0.7, -0.2) * L, z1 = r.range(0.2, 0.75) * L; m.beam([x, y, z0], [x, y + 0.03, z1], 0.07, 0.27); } // planking left on the weather side
    m.ink = black; m.beam([0, 0, L * 0.96], [0, 2.7, L * 1.12], 0.2, 0.28, [0, 0, 1]); m.beam([0, 0, -L * 0.96], [0, 1.9, -L * 1.22], 0.18, 0.28, [0, 0, 1]);
    const foot = [0, 0.3, -L * 0.15], tip = [list * W * 1.5, 4.7, -L * 0.62], along = (t) => [lerp(foot[0], tip[0], t), lerp(foot[1], tip[1], t), lerp(foot[2], tip[2], t)];
    m.ink = timber; m.tube([foot, tip], [0.19, 0.12], 6, { smooth: false }); m.tube([tip, add(tip, [0.06, 0.5, -0.1])], [0.1, 0.01], 4, { caps: false, smooth: false });
    const from = add(along(0.62), [-0.85, 0.5, 0.35]), to = add(along(0.62), [0.9, -0.55, -0.35]);
    m.tube([from, to], [0.05, 0.08], 4, { smooth: false }); // a yard still slung there, and a rag on it
    m.ink = INK.hemp; for (const e of [[-list * W, 0.9, L * 0.5], [-list * W * 0.9, 0.8, -L * 0.6], [0, 1.7, -L * 1.18]]) m.rope(along(0.93), e, 0.04);
    const rag = tint(INK.canvasOld, 0.75);
    m.cloth([3, 2, 1, 0].map((i) => [0, 1, 2].map((j) => add(mad(from, sub(to, from), 0.08 + j * 0.38), [0.14 * i, -0.42 * i * (1 - 0.18 * j), 0.1 * i]))), { flutter: (i) => (1 - i / 3) * 0.8, inkOf: () => rag });
  });
  bakeOcclusion(m, { cell: 0.24, floor: -0.35, strength: 0.8 });
}

export { SKIRT, boxOf };
