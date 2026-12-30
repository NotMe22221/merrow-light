// Rock broken along its joints: flat-topped blocks that fit together, each a step up or down from the next.
import { hash2 } from '../core/math.js';

// size: [along, across] the strike. strike: compass-free angle of the long side, in sim axes. keep(x, y): where blocks may be.
// Returns { list: [{ x, y, id, poly }], at(x, y) } with every outline drawn in by GAP, so that neighbours leave a sheer face.
const GAP = 0.07;
export function jointed([x0, y0, x1, y1], { size, strike = 0, seed = 1, keep = () => true }) {
  const c = Math.cos(strike), s = Math.sin(strike), [su, sv] = size;
  const toU = (x, y) => [(x * c + y * s) / su, (-x * s + y * c) / sv], toX = (u, v) => [u * su * c - v * sv * s, u * su * s + v * sv * c];
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => toU(x, y)), us = corners.map((p) => p[0]), vs = corners.map((p) => p[1]);
  const i0 = Math.floor(Math.min(...us)) - 1, i1 = Math.ceil(Math.max(...us)) + 1, j0 = Math.floor(Math.min(...vs)) - 1, j1 = Math.ceil(Math.max(...vs)) + 1;
  const seedOf = (i, j) => [i + (j & 1) * 0.5 + 0.5 + 0.62 * (hash2(i, j, seed) - 0.5), j + 0.5 + 0.5 * (hash2(i, j, seed + 1) - 0.5)]; // laid like bricks, badly
  const byCell = new Map(), list = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const [u, v] = seedOf(i, j), [x, y] = toX(u, v);
    if (x < x0 || y < y0 || x > x1 || y > y1 || !keep(x, y)) continue;
    let poly = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]; // around the seed, cut back by each neighbour in turn
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      if (!a && !b) continue;
      const [p, q] = seedOf(i + a, j + b), dx = p - u, dy = q - v, l = Math.hypot(dx, dy);
      poly = cut(poly, dx / l, dy / l, l / 2 - GAP / Math.hypot((dx / l) * su, (dy / l) * sv));
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    const block = { x, y, id: hash2(i, j, seed + 2), poly: poly.map(([p, q]) => toX(u + p, v + q)) };
    byCell.set(i * 8192 + j, block); list.push(block);
  }
  const at = (x, y) => { // the block a point stands on: the nearest seed, in the stretched space
    const [u, v] = toU(x, y), j = Math.floor(v), i = Math.floor(u);
    let best = null, d = Infinity;
    for (let b = -1; b <= 1; b++) for (let a = -2; a <= 1; a++) {
      const block = byCell.get((i + a) * 8192 + j + b);
      if (!block) continue;
      const [p, q] = seedOf(i + a, j + b), e = (p - u) ** 2 + (q - v) ** 2;
      if (e < d) { d = e; best = block; }
    }
    return best;
  };
  return { list, at };
}

// Keep the part of a convex outline on the near side of a line.
function cut(poly, nx, ny, far) {
  const out = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length], p = a[0] * nx + a[1] * ny - far, q = b[0] * nx + b[1] * ny - far;
    if (p <= 0) out.push(a);
    if (p < 0 !== q < 0 && p !== q) { const t = p / (p - q); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

// Points to hand to buildTerrain: corners, and more along the sides, no further apart than the gap between two blocks can
// be bridged without a ramp. height(x, y, block) -> number.
// Corners sharper than about 60 degrees are blunted: they would stand up as splinters.
export function blockSpots(blocks, height) {
  const spots = [];
  for (const b of blocks.list) {
    const n = b.poly.length, put = (x, y) => spots.push([x, y, height(x, y, b)]);
    b.poly.forEach((p, k) => {
      const o = b.poly[(k + n - 1) % n], q = b.poly[(k + 1) % n], ux = q[0] - p[0], uy = q[1] - p[1], vx = o[0] - p[0], vy = o[1] - p[1], l = Math.hypot(ux, uy), e = Math.hypot(vx, vy);
      if (l > 0.12 && (ux * vx + uy * vy) / (l * e || 1) < 0.5) put(p[0], p[1]);
      else { const c = Math.min(0.3, l / 3), d = Math.min(0.3, e / 3); if (l > 0.2) put(p[0] + (ux / l) * c, p[1] + (uy / l) * c); if (e > 0.2) put(p[0] + (vx / e) * d, p[1] + (vy / e) * d); }
      for (let i = 1, c = Math.round(l); i < c; i++) put(p[0] + (ux * i) / c, p[1] + (uy * i) / c);
    });
  }
  return spots;
}
