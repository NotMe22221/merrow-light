// Shorelines as polylines: samples a distance function once, then traces any of its level sets.
export class Contours {
  // f(x, y): signed distance. box: [x0, y0, x1, y1]. step: sampling distance, finer than the wiggles that matter.
  constructor(f, [x0, y0, x1, y1], step) {
    Object.assign(this, { f, x0, y0, step, nx: Math.ceil((x1 - x0) / step) + 1, ny: Math.ceil((y1 - y0) / step) + 1 });
    const { nx, ny } = this, v = (this.v = new Float64Array(nx * ny)), S = 4;
    // Far from any shore a coarse lattice is enough; the space between is filled in by blending.
    this.shore = []; // every cell that a level between -2 and 2 can cross, in reading order
    const known = new Uint8Array(nx * ny), read = (i, j) => { const k = j * nx + i; if (!known[k]) { known[k] = 1; v[k] = f(x0 + i * step, y0 + j * step); } return v[k]; };
    for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
      const i1 = Math.min(nx - 1, i + S), j1 = Math.min(ny - 1, j + S), a = read(i, j), b = read(i1, j), c = read(i, j1), d = read(i1, j1);
      const near = Math.min(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)) < S * step * 1.8 + 2 || (a < 0) !== (b < 0) || (a < 0) !== (c < 0) || (a < 0) !== (d < 0);
      for (let q = j; q <= j1; q++) for (let p = i; p <= i1; p++) {
        if (near) { read(p, q); if (p < i1 && q < j1) this.shore.push(q * nx + p); }
        else if (!known[q * nx + p]) { const s = (p - i) / (i1 - i || 1), t = (q - j) / (j1 - j || 1); v[q * nx + p] = (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t; }
      }
    }
    this.shore.sort((a, b) => a - b);
  }

  // Chains of points along f = level, inside (f < level) on the left. Closed chains have closed = true.
  trace(level) {
    const { v, nx, ny, x0, y0, step, shore } = this, few = Math.abs(level) <= 2, next = new Map(), at = new Map(), seen = new Set();
    const cross = (k, up) => { // the crossing on one grid edge, from k to the right or up, keyed by the edge
      const a = v[k] - level, b = v[up ? k + nx : k + 1] - level, key = k * 2 + up, t = a / (a - b), i = k % nx, j = (k - i) / nx;
      if (!at.has(key)) at.set(key, up ? [x0 + i * step, y0 + (j + t) * step] : [x0 + (i + t) * step, y0 + j * step]);
      return key;
    };
    const edge = (k, e) => (e === 0 ? cross(k, 0) : e === 1 ? cross(k + 1, 1) : e === 2 ? cross(k + nx, 0) : cross(k, 1)); // of a cell: below, right, above, left
    for (let q = 0, n = few ? shore.length : nx * (ny - 1); q < n; q++) {
      const k = few ? shore[q] : q;
      if (k % nx === nx - 1) continue;
      const c0 = v[k] < level, c1 = v[k + 1] < level, c2 = v[k + nx + 1] < level, c3 = v[k + nx] < level;
      if (c0 === c1 && c1 === c2 && c2 === c3) continue;
      const c = [c0, c1, c2, c3], leave = [], enter = [];
      for (let e = 0; e < 4; e++) { const a = c[e], b = c[(e + 1) % 4]; if (a && !b) leave.push(e); else if (!a && b) enter.push(e); }
      if (leave.length === 1) next.set(edge(k, leave[0]), edge(k, enter[0]));
      else { // two corners in, two out: join them if the middle is in
        const joined = (v[k] + v[k + 1] + v[k + nx + 1] + v[k + nx]) / 4 < level;
        for (const e of leave) next.set(edge(k, e), edge(k, (e + (joined ? 1 : 3)) % 4));
      }
    }
    const heads = new Set(next.keys());
    for (const to of next.values()) heads.delete(to);
    const chains = [];
    for (const start of [...heads, ...next.keys()]) {
      if (seen.has(start)) continue;
      const pts = [];
      let k = start;
      while (k !== undefined && !seen.has(k)) { seen.add(k); pts.push(at.get(k)); k = next.get(k); }
      pts.closed = k === start;
      if (pts.length > 2) chains.push(pts);
    }
    return chains;
  }

  // The same chains with points about `gap` apart, each pulled exactly onto the level. Where the straight line between two
  // of them would stray further than `stray` from the level, another is put between.
  line(level, gap, stray = Infinity) {
    return this.trace(level).map((pts) => {
      const P = pts.closed ? [...pts, pts[0]] : pts, run = [0];
      for (let i = 1; i < P.length; i++) run.push(run[i - 1] + Math.sqrt((P[i][0] - P[i - 1][0]) ** 2 + (P[i][1] - P[i - 1][1]) ** 2));
      const total = run[run.length - 1], n = Math.max(pts.closed ? 5 : 1, Math.round(total / gap)), out = [];
      let k = 0;
      for (let i = 0; i < (pts.closed ? n : n + 1); i++) {
        const s = (total * i) / n;
        while (k < run.length - 2 && run[k + 1] < s) k++;
        const t = (s - run[k]) / (run[k + 1] - run[k] || 1);
        out.push(settle(this.f, P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t, level));
      }
      return stray === Infinity ? out : this.follow(out, level, stray, pts.closed);
    });
  }

  follow(pts, level, stray, closed) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[i + 1] || (closed ? pts[0] : null);
      out.push(a);
      if (!b) break;
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      if (Math.abs(this.f(x, y) - level) > stray) out.push(settle(this.f, x, y, level));
    }
    return out;
  }
}

// Newton steps from (x, y) onto f = level.
export function settle(f, x, y, level) {
  const e = 0.05;
  for (let i = 0; i < 3; i++) {
    const d = f(x, y) - level;
    if (Math.abs(d) < 0.01) break;
    const gx = (f(x + e, y) - f(x - e, y)) / (2 * e), gy = (f(x, y + e) - f(x, y - e)) / (2 * e), g = Math.max(0.25, gx * gx + gy * gy);
    x -= (d * gx) / g; y -= (d * gy) / g;
  }
  return [x, y];
}
