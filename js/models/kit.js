// The mesh builder every model is made with: a soup of triangles, flat-shaded unless told otherwise.
//
// Points are plain [x, y, z] arrays in model space: y up, bows and fronts at -Z. Faces wind counter-clockwise seen from
// outside. `mesh.ink` is the paint on the brush; set it, then lay down shapes. `mesh.at()` moves everything made inside it.
import { BufferAttribute, BufferGeometry } from 'three';
import { TAU, hash2 } from '../core/math.js';

// --- Points ------------------------------------------------------------------------------------------
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// A point at a compass bearing from the axis: 0 = -Z (north), clockwise seen from above.
export const polar = (bearing, r, y) => [Math.sin(bearing) * r, y, -Math.cos(bearing) * r];
// Read a table of evenly spaced values at t = 0..1, smoothly (Catmull-Rom).
export function curve(table, t) {
  const n = table.length - 1, f = Math.min(Math.max(t, 0), 1) * n, i = Math.min(Math.floor(f), n - 1), k = f - i;
  const b = table[i], c = table[i + 1], a = i ? table[i - 1] : 2 * b - c, d = i + 2 <= n ? table[i + 2] : 2 * c - b;
  return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k);
}

// --- Inks --------------------------------------------------------------------------------------------
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function rgb(text) {
  const n = parseInt(text.slice(1), 16);
  return [linear(((n >> 16) & 255) / 255), linear(((n >> 8) & 255) / 255), linear((n & 255) / 255)];
}
// How a surface takes light: linear colour, gloss, how much snow may lie on it, glow, and how much its facets differ.
export const ink = (text, gloss = 0.1, snow = 1, glow = 0, vary = 0.05) => ({ c: rgb(text), gloss, snow, glow, vary });
export const tint = (i, k) => ({ ...i, c: mul(i.c, k) });
export const blend = (a, b, t) => ({ ...a, c: mix(a.c, b.c, t), gloss: a.gloss + (b.gloss - a.gloss) * t });
export const bare = (i) => ({ ...i, snow: 0 }); // the same paint where snow never settles

// --- Mesh --------------------------------------------------------------------------------------------
export class Mesh {
  constructor(seed = 1) {
    this.seed = seed | 0;
    this.n = 0; // vertices so far
    this.room = 0;
    this.ink = ink('#888888');
    this.cast = 1; // how strongly new triangles shade their neighbours in the occlusion bake
    this.win = -1; // village windows: the share of ships that must be home before it is lit
    this.windows = false;
    this.m = null; // placement as a 3x4 matrix, or null
    this.reserve(3000);
  }

  reserve(extra) {
    if (this.n + extra <= this.room) return;
    this.room = Math.max(this.n + extra, Math.ceil(this.room * 1.8));
    const grow = (old, k) => { const a = new Float32Array(this.room * k); if (old) a.set(old.subarray(0, this.n * k)); return a; };
    this.P = grow(this.P, 3); this.N = grow(this.N, 3); this.C = grow(this.C, 3); this.A = grow(this.A, 4);
    this.W = grow(this.W, 1); this.K = grow(this.K, 1);
  }

  // Move, turn (X, then Z, then Y) and scale everything `fn` makes. Scale may be a number or [x, y, z]; negative mirrors.
  at(x, y, z, turn, fn) {
    if (typeof turn === 'function') { fn = turn; turn = {}; }
    const { ry = 0, rx = 0, rz = 0, s = 1 } = turn;
    const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
    const cx = Math.cos(rx), kx = Math.sin(rx), cy = Math.cos(ry), ky = Math.sin(ry), cz = Math.cos(rz), kz = Math.sin(rz);
    // Ry * Rz * Rx * S
    const r = [
      cy * cz * sx, (-cy * kz * cx + ky * kx) * sy, (cy * kz * kx + ky * cx) * sz, x,
      kz * sx, cz * cx * sy, -cz * kx * sz, y,
      -ky * cz * sx, (ky * kz * cx + cy * kx) * sy, (-ky * kz * kx + cy * cx) * sz, z,
    ];
    return this.through(r, fn);
  }

  through(r, fn) {
    const old = this.m, oldFlip = this.flipped;
    if (old) {
      const o = old, q = new Array(12);
      for (let i = 0; i < 12; i += 4) for (let j = 0; j < 4; j++) q[i + j] = o[i] * r[j] + o[i + 1] * r[4 + j] + o[i + 2] * r[8 + j] + (j === 3 ? o[i + 3] : 0);
      r = q;
    }
    this.m = r;
    this.flipped = r[0] * (r[5] * r[10] - r[6] * r[9]) - r[1] * (r[4] * r[10] - r[6] * r[8]) + r[2] * (r[4] * r[9] - r[5] * r[8]) < 0;
    const out = fn(this);
    this.m = old; this.flipped = oldFlip;
    return out;
  }

  // Run fn twice, the second time with x mirrored: port and starboard. fn gets the side, 1 or -1.
  both(fn) {
    fn(1);
    this.at(0, 0, 0, { s: [-1, 1, 1] }, () => fn(-1));
  }

  // Where a local point ends up in model space (for anchors made inside at()).
  out(p) {
    const m = this.m;
    return m ? [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]] : p.slice();
  }

  outDir(n) {
    const m = this.m;
    if (!m) return n;
    const s = this.flipped ? -1 : 1; // cofactor matrix: right for mirrored and uneven scales too
    return unit([
      s * ((m[5] * m[10] - m[6] * m[9]) * n[0] + (m[6] * m[8] - m[4] * m[10]) * n[1] + (m[4] * m[9] - m[5] * m[8]) * n[2]),
      s * ((m[2] * m[9] - m[1] * m[10]) * n[0] + (m[0] * m[10] - m[2] * m[8]) * n[1] + (m[1] * m[8] - m[0] * m[9]) * n[2]),
      s * ((m[1] * m[6] - m[2] * m[5]) * n[0] + (m[2] * m[4] - m[0] * m[6]) * n[1] + (m[0] * m[5] - m[1] * m[4]) * n[2]),
    ]);
  }

  // A brightness for the next facet, so big surfaces are never one dead colour.
  facet() { return 1 + this.ink.vary * (hash2(this.n, 7, this.seed) * 2 - 1); }

  vertex(p, n, k = 1, flutter = 0) { // already in model space
    const i = this.n++, c = this.ink.c;
    let o = i * 3;
    this.P[o] = p[0]; this.N[o] = n[0]; this.C[o++] = c[0] * k;
    this.P[o] = p[1]; this.N[o] = n[1]; this.C[o++] = c[1] * k;
    this.P[o] = p[2]; this.N[o] = n[2]; this.C[o] = c[2] * k;
    o = i * 4;
    this.A[o++] = this.ink.glow; this.A[o++] = this.ink.gloss; this.A[o++] = flutter; this.A[o] = this.ink.snow;
    this.W[i] = this.win; this.K[i] = this.cast;
    if (this.win >= 0) this.windows = true;
  }

  // One triangle. Optional: brightness, three normals, three flutter weights.
  tri(a, b, c, k = this.facet(), na, nb, nc, fa = 0, fb = 0, fc = 0) {
    a = this.out(a); b = this.out(b); c = this.out(c);
    const n = cross(sub(b, a), sub(c, a)), l = len(n);
    if (l < 1e-7) return; // collapsed (a sail's head, a cone's tip)
    this.reserve(3);
    if (this.flipped) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; [fb, fc] = [fc, fb]; }
    const s = (this.flipped ? -1 : 1) / l, f = [n[0] * s, n[1] * s, n[2] * s];
    this.vertex(a, na ? this.outDir(na) : f, k, fa);
    this.vertex(b, nb ? this.outDir(nb) : f, k, fb);
    this.vertex(c, nc ? this.outDir(nc) : f, k, fc);
  }

  // A flat or folded quad, split along its shorter diagonal.
  quad(a, b, c, d, k = this.facet()) {
    if (len(sub(a, c)) <= len(sub(b, d)) * 1.0001) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
    else { this.tri(a, b, d, k); this.tri(b, c, d, k); }
  }

  poly(pts) { const k = this.facet(); for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], k); }

  // A box standing on (x, y, z). `top` narrows the upper face, `skip` leaves out faces by letter: t b n s e w
  // (top, bottom, north = -Z, south, east = +X, west).
  box(x, y, z, w, h, d, { top = [1, 1], ry = 0, skip = '' } = {}) {
    if (ry) { this.at(x, y, z, { ry }, () => this.box(0, 0, 0, w, h, d, { top, skip })); return; }
    const a = w / 2, b = d / 2, p = a * top[0], q = b * top[1], Y = y + h;
    const v = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [x - p, Y, z - q], [x + p, Y, z - q], [x + p, Y, z + q], [x - p, Y, z + q]];
    if (!skip.includes('t')) this.quad(v[4], v[7], v[6], v[5]);
    if (!skip.includes('b')) this.quad(v[0], v[1], v[2], v[3]);
    if (!skip.includes('n')) this.quad(v[0], v[4], v[5], v[1]);
    if (!skip.includes('s')) this.quad(v[3], v[2], v[6], v[7]);
    if (!skip.includes('w')) this.quad(v[0], v[3], v[7], v[4]);
    if (!skip.includes('e')) this.quad(v[1], v[5], v[6], v[2]);
  }

  // A squared timber from a to b, w wide and h deep (h measured toward `up`).
  beam(a, b, w, h = w, up = [0, 1, 0], ends = true) {
    const t = unit(sub(b, a));
    let u = cross(up, t);
    if (len(u) < 1e-4) u = cross([1, 0, 0], t);
    u = unit(u);
    const v = cross(t, u), ring = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => mad(mad(p, u, (i * w) / 2), v, (j * h) / 2));
    const A = ring(a), B = ring(b);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i]); }
    if (ends) { this.quad(A[3], A[2], A[1], A[0]); this.quad(B[0], B[1], B[2], B[3]); }
  }

  // A round bar through a path. `r` is a radius, a list, or a function of 0..1. Smooth sides by default from 5 sides up.
  tube(path, r, sides = 5, { caps = true, smooth = sides > 5 } = {}) {
    const n = path.length, rad = (i) => (typeof r === 'function' ? r(i / (n - 1)) : Array.isArray(r) ? r[i] : r);
    let u = null;
    const rows = [], outs = [];
    for (let i = 0; i < n; i++) {
      const t = unit(sub(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)]));
      if (!u) u = Math.abs(t[1]) > 0.9 ? [0, 0, 1] : cross([0, 1, 0], t);
      u = unit(mad(u, t, -dot(u, t)));
      const v = cross(t, u), row = [], out = [];
      for (let j = 0; j < sides; j++) {
        const a = ((j + 0.5) / sides) * TAU, d = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
        out.push(d); row.push(mad(path[i], d, rad(i)));
      }
      rows.push(row); outs.push(out);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
      const q = (j + 1) % sides, k = this.facet(), a = rows[i][j], b = rows[i][q], c = rows[i + 1][q], d = rows[i + 1][j];
      if (smooth) { this.tri(a, b, c, k, outs[i][j], outs[i][q], outs[i + 1][q]); this.tri(a, c, d, k, outs[i][j], outs[i + 1][q], outs[i + 1][j]); }
      else { this.tri(a, b, c, k); this.tri(a, c, d, k); }
    }
    if (caps) {
      const k = this.facet(), last = n - 1;
      if (rad(0) > 0.001) for (let j = 1; j < sides - 1; j++) this.tri(rows[0][0], rows[0][j + 1], rows[0][j], k);
      if (rad(last) > 0.001) for (let j = 1; j < sides - 1; j++) this.tri(rows[last][0], rows[last][j], rows[last][j + 1], k);
    }
  }

  // A thin line: three flat sides, no ends. The cheapest thing that still has a body.
  rope(a, b, r = 0.04) { this.tube([a, b], r, 3, { caps: false }); }

  // Turn a profile [[radius, y], ...] about the vertical axis. A profile rising with its outside to the right faces out.
  // `round` smooths around the axis only, so every step of the profile stays crisp. inkOf(i, j) may repaint a cell.
  lathe(profile, sides, { round = true, inkOf = null, phase = 0, from = 0, to = TAU, x = 0, z = 0 } = {}) {
    const full = Math.abs(to - from - TAU) < 1e-6, dirs = [];
    for (let j = 0; j <= sides; j++) { const a = from + phase + ((to - from) * j) / sides; dirs.push([Math.sin(a), Math.cos(a)]); }
    if (full) dirs[sides] = dirs[0];
    const at = ([r, y], d) => [x + d[0] * r, y, z + d[1] * r];
    for (let i = 0; i < profile.length - 1; i++) {
      const p = profile[i], q = profile[i + 1], dy = q[1] - p[1], dr = q[0] - p[0], l = Math.hypot(dy, dr) || 1;
      for (let j = 0; j < sides; j++) {
        const d = dirs[j], e = dirs[j + 1];
        if (inkOf) { const c = inkOf(i, j); if (!c) continue; this.ink = c; }
        const k = this.facet();
        if (round) {
          const nd = [(d[0] * dy) / l, -dr / l, (d[1] * dy) / l], ne = [(e[0] * dy) / l, -dr / l, (e[1] * dy) / l];
          this.tri(at(p, d), at(p, e), at(q, e), k, nd, ne, ne);
          this.tri(at(p, d), at(q, e), at(q, d), k, nd, ne, nd);
        } else { this.tri(at(p, d), at(p, e), at(q, e), k); this.tri(at(p, d), at(q, e), at(q, d), k); }
      }
    }
  }

  // A surface through rows of points. Rows climb and points run counter-clockwise seen from above; `flip` turns it inside out.
  // inkOf(i, j) paints a cell (null leaves a hole); `smooth` shares normals across cells.
  grid(rows, { wrap = false, flip = false, smooth = false, inkOf = null } = {}) {
    const R = rows.length, S = rows[0].length, cols = wrap ? S : S - 1;
    const N = smooth ? gridNormals(rows, wrap, flip) : null;
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < cols; j++) {
      if (inkOf) { const c = inkOf(i, j); if (!c) continue; this.ink = c; }
      const q = (j + 1) % S, a = rows[i][j], b = rows[i][q], c = rows[i + 1][q], d = rows[i + 1][j];
      if (N) {
        const k = this.facet(), na = N[i][j], nb = N[i][q], nc = N[i + 1][q], nd = N[i + 1][j];
        if (flip) { this.tri(a, c, b, k, na, nc, nb); this.tri(a, d, c, k, na, nd, nc); }
        else { this.tri(a, b, c, k, na, nb, nc); this.tri(a, c, d, k, na, nc, nd); }
      } else if (flip) this.quad(a, d, c, b);
      else this.quad(a, b, c, d);
    }
  }

  // Cloth: smooth, and seen from both sides, so it is laid twice, back to back: hulls are drawn with their back faces culled.
  // flutter(i, j) gives the weight of a point; inkOf(i, j) paints a cell, null tears it out. sheets: 1 where the material
  // itself draws both sides (flags).
  cloth(rows, { flutter = null, inkOf = null, sheets = 2 } = {}) {
    const N = gridNormals(rows, false, false), B = N.map((row) => row.map((n) => mul(n, -1))), F = (i, j) => (flutter ? flutter(i, j) : 0);
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) {
      if (inkOf) { const c = inkOf(i, j); if (!c) continue; this.ink = c; }
      const k = this.facet(), at = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], [a, b, c, d] = at.map(([p, q]) => rows[p][q]), [fa, fb, fc, fd] = at.map(([p, q]) => F(p, q));
      const [na, nb, nc, nd] = at.map(([p, q]) => N[p][q]);
      this.tri(a, b, c, k, na, nb, nc, fa, fb, fc); this.tri(a, c, d, k, na, nc, nd, fa, fc, fd);
      if (sheets < 2) continue;
      const [ba, bb, bc, bd] = at.map(([p, q]) => B[p][q]);
      this.tri(a, c, b, k, ba, bc, bb, fa, fc, fb); this.tri(a, d, c, k, ba, bd, bc, fa, fd, fc);
    }
  }

  // Bounds of everything so far.
  bounds() {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.n * 3; i++) { const v = this.P[i], a = i % 3; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    return { lo, hi };
  }

  geometry() {
    const g = new BufferGeometry(), n = this.n;
    g.setAttribute('position', new BufferAttribute(this.P.slice(0, n * 3), 3));
    g.setAttribute('normal', new BufferAttribute(this.N.slice(0, n * 3), 3));
    g.setAttribute('color', new BufferAttribute(this.C.slice(0, n * 3), 3));
    g.setAttribute('aux', new BufferAttribute(this.A.slice(0, n * 4), 4));
    if (this.windows) g.setAttribute('win', new BufferAttribute(this.W.slice(0, n), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// Shared normals for a grid of points, from the cells around each point.
function gridNormals(rows, wrap, flip) {
  const R = rows.length, S = rows[0].length, cols = wrap ? S : S - 1, s = flip ? -1 : 1;
  const N = rows.map((row) => row.map(() => [0, 0, 0]));
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < cols; j++) {
    const q = (j + 1) % S, a = rows[i][j], b = rows[i][q], c = rows[i + 1][q], d = rows[i + 1][j];
    const n = mul(cross(sub(c, a), sub(d, b)), s);
    for (const t of [N[i][j], N[i][q], N[i + 1][q], N[i + 1][j]]) { t[0] += n[0]; t[1] += n[1]; t[2] += n[2]; }
  }
  return N.map((row) => row.map(unit));
}

// Wrap a finished mesh as a part of the contract.
export const part = (name, mesh, material = 'solid', extra = {}) => ({ name, geometry: mesh.geometry(), material, ...extra });
