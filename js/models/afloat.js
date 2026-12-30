// Things that ride the sea: harbour flags, drift ice, and the bell buoy.
import { Mesh, add, bare, ink, part, polar, tint } from './kit.js';
import { INK } from './palette.js';
import { gull } from './figures.js';
import { bakeOcclusion } from './occlude.js';
import { TAU, clamp01, rng } from '../core/math.js';

// --- Flags --------------------------------------------------------------------------------------------
// White, to be tinted. The top of the hoist is at the origin; the flag hangs down from there and flies toward +Z, one sheet
// thick, because its material is drawn from both sides. The three outlines must tell apart at a dozen pixels.
const FLAG = {
  pennant: { long: 3.0, high: 1.6, edge: (v) => [1, 0.5 + (v - 0.5) * 0.06] }, // everything runs to a point
  square: { long: 1.85, high: 1.75, edge: (v) => [1, v] },
  swallowtail: { long: 2.7, high: 1.6, edge: (v) => [1 - 0.46 * (1 - Math.abs(2 * v - 1)), v] },
};

export function buildFlag(shape) {
  const F = FLAG[shape] || FLAG.square, m = new Mesh(1), cols = 9, rows = 6;
  const canvas = ink('#ffffff', 0, 0, 0, 0.02);
  const at = (i, j) => {
    const v = i / rows, u = j / cols, [reach, ends] = F.edge(v), z = u * F.long * reach, y = -F.high * (1 - (v + (ends - v) * u));
    return [0.2 * Math.sin(z * 2.6 - y * 0.55) * clamp01(z * 0.9), y - 0.0125 * z * z, z];
  };
  m.cloth(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i, cols - j))), {
    sheets: 1, flutter: (i, j) => clamp01((at(i, cols - j)[2] / F.long) ** 1.15), inkOf: (i, j) => (j === cols - 1 ? tint(canvas, 0.86) : canvas),
  });
  return { parts: [part('flag', m)], anchors: {}, size: { len: F.long, high: F.high } };
}

// --- Ice ----------------------------------------------------------------------------------------------
// A floe of radius 1, to be scaled: a broken plate with a rafted rim, sometimes another plate shoved up on top of it.
export function buildIce(seed = 1) {
  const m = new Mesh(seed), r = rng(seed * 131 + 7), n = r.int(7, 9);
  const deep = ink('#2f6f6b', 0.75, 0, 0, 0.1), side = ink('#86b7b1', 0.7, 0.2, 0, 0.12), top = ink('#c9d9d5', 0.3, 1, 0, 0.06), crack = ink('#5b9591', 0.8, 0.1, 0, 0.1);
  const A = Array.from({ length: n }, (_, i) => ((i + r.range(-0.4, 0.4)) / n) * TAU), R = A.map(() => r.range(0.78, 1.08)), tilt = r.range(0, TAU);
  const ring = (k, y, lift = 0) => A.map((a, i) => [Math.cos(a) * R[i] * k, y + lift * Math.cos(a - tilt), -Math.sin(a) * R[i] * k]);
  const rim = ring(0.97, 0.2).map((p) => [p[0], p[1] + r.range(0, 0.1), p[2]]);
  m.grid([ring(0.86, -0.5), ring(1.02, -0.05), rim, ring(0.84, 0.17), ring(0.45, 0.15)], { wrap: true, inkOf: (i, j) => [deep, side, (j + seed) % 4 ? top : side, (j * 7 + seed) % 6 ? top : crack][i] });
  m.ink = top; m.poly(ring(0.45, 0.15));
  const slab = (x, z, s, ry, rx, thick) => m.at(x, 0.16, z, { ry, rx }, () => {
    const k = r.int(5, 6), P = Array.from({ length: k }, (_, i) => { const a = ((i + r.range(-0.25, 0.25)) / k) * TAU; return [Math.cos(a) * s * r.range(0.8, 1.1), 0, -Math.sin(a) * s * r.range(0.7, 1)]; });
    m.grid([P.map((p) => add(p, [0, -thick * 1.4, 0])), P.map((p) => add(p, [0, thick, 0]))], { wrap: true, inkOf: () => side });
    m.ink = top; m.poly(P.map((p) => add(p, [0, thick, 0])));
  });
  slab(Math.cos(tilt) * 0.42, -Math.sin(tilt) * 0.42, r.range(0.3, 0.42), r.range(0, 6), r.range(-0.42, -0.2), 0.08);
  if (seed % 2) slab(-Math.cos(tilt + 0.8) * 0.55, Math.sin(tilt + 0.8) * 0.55, r.range(0.2, 0.28), r.range(0, 6), r.range(0.3, 0.6), 0.07);
  for (let i = 0; i < 4; i++) { const a = tilt + r.range(-0.9, 0.9), q = r.range(0.72, 0.9), s = r.range(0.09, 0.17); m.ink = side; m.at(Math.cos(a) * q, 0.12, -Math.sin(a) * q, { ry: r.range(0, 6), rx: r.range(-0.4, 0.4) }, () => m.box(0, 0, 0, s * 1.4, s * 1.5, s, { top: [0.6, 0.7] })); } // a pressure ridge
  const q0 = tilt + r.range(1.2, 1.9), q1 = q0 + r.range(2.2, 3.4), from = [Math.cos(q0) * 0.8, 0.168, -Math.sin(q0) * 0.8], to = [Math.cos(q1) * 0.8, 0.168, -Math.sin(q1) * 0.8], bend = add([(from[0] + to[0]) / 2, 0.158, (from[2] + to[2]) / 2], [r.range(-0.16, 0.16), 0, r.range(-0.16, 0.16)]);
  m.ink = bare(crack); m.beam(from, bend, 0.05, 0.03); m.beam(bend, to, 0.035, 0.03); // a lead that has frozen over
  bakeOcclusion(m, { cell: 0.09, floor: -0.12, strength: 0.6 });
  return { parts: [part('ice', m)], anchors: {}, size: { r: 1 } };
}

// --- The bell buoy ------------------------------------------------------------------------------------
export function buildBuoy() {
  const m = new Mesh(5), n = 12, legs = [0.25, 0.75, 1.25, 1.75].map((k) => k * Math.PI);
  m.ink = INK.weed; m.lathe([[0.5, -1.1], [1.02, -0.45], [1.12, -0.02]], n, { round: false });
  m.ink = INK.red; m.lathe([[1.12, -0.02], [1.12, 0.42], [0.98, 0.62]], n, { round: false });
  m.ink = tint(INK.red, 0.8); m.lathe([[0.98, 0.62], [0, 0.68]], n, { round: false });
  m.ink = INK.black; m.lathe([[1.12, 0.14], [1.24, 0.17], [1.24, 0.31], [1.12, 0.34]], n, { round: false }); // rubbing strake
  for (const a of legs) {
    const p = (r, y) => polar(a, r, y), q = (r, y) => polar(a + Math.PI / 2, r, y);
    m.ink = INK.red; m.tube([p(0.82, 0.6), p(0.3, 2.72)], 0.075, 4, { caps: false });
    m.ink = tint(INK.red, 0.85); m.rope(p(0.62, 1.42), q(0.62, 1.42), 0.05); m.rope(p(0.4, 2.3), q(0.4, 2.3), 0.05); m.rope(p(0.8, 0.68), q(0.62, 1.42), 0.035);
    m.ink = INK.iron; m.rope(p(0.6, 1.5), p(0.42, 1.36), 0.05); // four clappers, so that any sea rings it
  }
  m.ink = INK.brass; m.lathe([[0.42, 1.16], [0.34, 1.32], [0.27, 1.62], [0.13, 1.8], [0, 1.84]], 9); m.lathe([[0, 1.24], [0.4, 1.16]], 9);
  m.ink = INK.iron; m.rope([0, 1.82, 0], [0, 2.34, 0], 0.05);
  m.ink = tint(INK.red, 0.7); m.lathe([[0.1, 2.68], [0.44, 2.7], [0.44, 2.8], [0, 2.82]], n, { round: false });
  m.ink = INK.lantern; m.lathe([[0.17, 2.82], [0.17, 3.16]], 8);
  m.ink = INK.black; for (const a of legs) m.rope(polar(a, 0.2, 2.8), polar(a, 0.2, 3.18), 0.025); m.lathe([[0.27, 3.16], [0.2, 3.28], [0, 3.4]], 8, { round: false });
  gull(m, 0.05, 3.36, 0, 0.8, 0.42);
  bakeOcclusion(m, { cell: 0.14, floor: -0.1, strength: 0.75 });
  return { parts: [part('buoy', m)], anchors: { light: [0, 3.0, 0] }, size: { r: 1.2, h: 3.6 } };
}
