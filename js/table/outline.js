// Lines drawn at a given distance from something: its edge at 0, the engraver's water lining at 1, 2, 3. A field is sampled once over a
// box, on a square lattice, and any level of it can then be followed from square to square. (js/models/contour.js does the same for
// shores alone, and leaves out whatever is far from one.)

export function survey(f, [x0, y0, x1, y1], step) {
  const nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, v = new Float64Array(nx * ny);
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[k++] = f(x0 + i * step, y0 + j * step);
  return { f, x0, y0, step, nx, ny, v };
}

// Chains of points about `gap` apart where f = level, the lower side on the left. One that comes back to where it began has closed = true.
export function linesAt(map, level, gap) {
  return follow(map, level).map((pts) => Object.assign(even(pts, gap).map(([x, y]) => settle(map.f, x, y, level)), { closed: pts.closed }));
}

// The same chains as they cross the lattice, uneven and not quite exact.
export function follow({ v, nx, ny, x0, y0, step }, level) {
  const next = new Map(); // from one side of a square to another. A side is known by twice the point it starts from, and one more if it goes up
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i, a = v[k] < level, b = v[k + 1] < level, c = v[k + nx + 1] < level, d = v[k + nx] < level;
    if (a === b && b === c && c === d) continue;
    const low = [a, b, c, d], sides = [k * 2, k * 2 + 3, (k + nx) * 2, k * 2 + 1], out = [], into = [];
    for (let e = 0; e < 4; e++) if (low[e] !== low[(e + 1) % 4]) (low[e] ? out : into).push(e);
    // Two corners low and two high: they are joined if the middle is low.
    const by = out.length > 1 && (v[k] + v[k + 1] + v[k + nx + 1] + v[k + nx]) / 4 < level ? 1 : 3;
    for (const e of out) next.set(sides[e], sides[out.length > 1 ? (e + by) % 4 : into[0]]);
  }
  const place = (side) => {
    const k = side >> 1, up = side & 1, i = k % nx, j = (k - i) / nx, a = v[k] - level, t = a / (a - v[up ? k + nx : k + 1] + level);
    return [x0 + (i + (up ? 0 : t)) * step, y0 + (j + (up ? t : 0)) * step];
  };
  const heads = new Set(next.keys()), chains = [];
  for (const to of next.values()) heads.delete(to);
  for (const start of [...heads, ...next.keys()]) {
    const pts = [];
    let side = start;
    while (next.has(side)) { const to = next.get(side); pts.push(place(side)); next.delete(side); side = to; }
    if (!pts.length) continue;
    pts.closed = side === start;
    if (!pts.closed) pts.push(place(side));
    if (pts.length > 2) chains.push(pts);
  }
  return chains;
}

function even(pts, gap) {
  const P = pts.closed ? [...pts, pts[0]] : pts, run = [0], out = [];
  for (let i = 1; i < P.length; i++) run.push(run[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = run[run.length - 1], n = Math.max(pts.closed ? 5 : 1, Math.round(total / gap));
  for (let i = 0, k = 0; i < n + (pts.closed ? 0 : 1); i++) {
    const s = (total * i) / n;
    while (k < run.length - 2 && run[k + 1] < s) k++;
    const t = (s - run[k]) / (run[k + 1] - run[k] || 1);
    out.push([P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t]);
  }
  return out;
}

// Downhill or up from (x, y) until f is what it should be.
function settle(f, x, y, level) {
  const e = 0.05;
  for (let i = 0; i < 3; i++) {
    const d = f(x, y) - level;
    if (Math.abs(d) < 0.01) break;
    const gx = (f(x + e, y) - f(x - e, y)) / (2 * e), gy = (f(x, y + e) - f(x, y - e)) / (2 * e), g = Math.max(0.25, gx * gx + gy * gy);
    x -= (d * gx) / g; y -= (d * gy) / g;
  }
  return [x, y];
}
