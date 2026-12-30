// Ground that meets the sea exactly where the rules say it does. Points are laid along level lines of the shoreline's
// distance function (so the waterline is a line of vertices), the inside is filled with scattered points, and the lot is
// joined into natural facets. Positions here are sim (x east, y north); the mesh gets render space (x, height, -y).
import { delaunay } from './delaunay.js';
import { Contours } from './contour.js';
import { clamp, rng } from '../core/math.js';

const CELL = 1.2; // bins for "is there already a point near here"

// dist(x, y): signed distance to the shore, negative inland.   box: [x0, y0, x1, y1] to look in.
// lines: [{ at, gap }] level lines from the skirt (at > 0) inward; the first is the outer edge and one must be 0.
// thin(x, y): stretches the gaps of level lines there.   space(x, y, d): distance between scattered points there.
// height(x, y, d, line): height of a point; line is the index of its level line or -1.
// paint(tri) -> ink: tri = { x, y, d, h, slope: 0 flat..1 sheer, low, high, r: 0..1 random }.
// spots: [[x, y, h], ...] points with a height of their own (see blocks.js), kept `shy` of the waterline.
// smooth(x, y, d): true where facets should not show.   hollow: how much darker dips are than ridges.
// worn: below this height the sea has rounded the facets off a little; wet and flat they would flash like mirrors.
export function buildTerrain(m, { dist, box, step = 0.8, lines, thin = null, space, height, paint, spots = [], shy = 0.3, smooth = null, seed = 1, hollow = 0.5, worn = 3.5 }) {
  const r = rng(seed), C = new Contours(dist, box, step);
  const X = [], Y = [], D = [], H = []; // the points: position, distance to the shore, height
  const nx = Math.ceil((box[2] - box[0]) / CELL), ny = Math.ceil((box[3] - box[1]) / CELL), first = new Int32Array(nx * ny).fill(-1), next = []; // chains of points in square bins
  const col = (x) => clamp(Math.floor((x - box[0]) / CELL), 0, nx - 1), row = (y) => clamp(Math.floor((y - box[1]) / CELL), 0, ny - 1);
  const clear = (x, y, gap) => { // is there no point within `gap`?
    const i0 = col(x - gap), i1 = col(x + gap), j1 = row(y + gap), g2 = gap * gap;
    for (let j = row(y - gap); j <= j1; j++) for (let i = i0; i <= i1; i++) for (let p = first[j * nx + i]; p >= 0; p = next[p]) {
      const dx = X[p] - x, dy = Y[p] - y;
      if (dx * dx + dy * dy < g2) return false;
    }
    return true;
  };
  const put = (x, y, d, line, h = height(x, y, d, line)) => {
    const k = row(y) * nx + col(x);
    next.push(first[k]); first[k] = X.length;
    X.push(x); Y.push(y); D.push(d); H.push(h);
  };
  // The waterline first: nothing may crowd it out.
  const order = lines.map((_, i) => i).sort((a, b) => Math.abs(lines[a].at) - Math.abs(lines[b].at));
  for (const i of order) {
    const { at, gap } = lines[i], shore = i === order[0], room = shore ? gap * 0.3 : Math.min(gap * 0.45, Math.abs(at) * 0.8);
    for (const chain of C.line(at, gap, shore ? 0.12 : undefined)) for (const [x, y] of chain) if (clear(x, y, room * (thin ? thin(x, y) : 1))) put(x, y, at, i);
  }
  for (const [x, y, h] of spots) { const d = dist(x, y); if (d < -shy && clear(x, y, 0.1)) put(x, y, d, -1, h); }
  if (space) scatter(C, box, lines[lines.length - 1].at, space, r, clear, dist, put);

  const midway = (a, b) => dist((X[a] + X[b]) / 2, (Y[a] + Y[b]) / 2), middle = (a, b, c) => dist((X[a] + X[b] + X[c]) / 3, (Y[a] + Y[b] + Y[c]) / 3);
  const join = delaunay(X, Y, box);
  let T = join();
  const rim = lines.findIndex((l) => l.at < 0);
  const mend = (p, q) => { // an edge from the skirt to dry ground has missed the shore, or from the shore the rim: it gets a point there
    const line = D[p] > 0.01 && D[q] < -0.01 ? order[0] : rim > 0 && D[p] === 0 && D[q] < lines[rim].at * 2.2 ? rim : -1;
    if (line < 0) return;
    let lo = 0, hi = 1;
    for (let i = 0; i < 7; i++) { const t = (lo + hi) / 2; if (dist(X[p] + (X[q] - X[p]) * t, Y[p] + (Y[q] - Y[p]) * t) > lines[line].at) lo = t; else hi = t; }
    const x = X[p] + (X[q] - X[p]) * hi, y = Y[p] + (Y[q] - Y[p]) * hi;
    if (clear(x, y, 0.2)) put(x, y, lines[line].at, line);
  };
  for (let pass = 0; pass < 2; pass++) {
    const before = X.length;
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      if (D[a] || D[b] || D[c]) { mend(a, b); mend(b, c); mend(c, a); continue; }
      const x = (X[a] + X[b] + X[c]) / 3, y = (Y[a] + Y[b] + Y[c]) / 3, d = dist(x, y); // a neck too narrow for the inner lines would lie flat on the water: it gets a spine
      if (d < -0.05 && clear(x, y, 0.4)) put(x, y, d, -1);
    }
    if (X.length === before) break;
    T = join();
  }
  const n = X.length, outer = lines[0].at, tris = [];
  const sum = new Float64Array(n), count = new Float64Array(n), V = new Float64Array(n * 3);
  // Open water: beyond the skirt, a film between points of the waterline, or a web of skirt hung across a cove.
  const open = (a, b, c) => {
    if (!D[a] && !D[b] && !D[c]) return middle(a, b, c) > 0.02;
    if (D[a] <= 0 && D[b] <= 0 && D[c] <= 0) return false;
    return middle(a, b, c) > outer - 0.05 || (!D[a] && !D[b] && midway(a, b) > 0.3) || (!D[b] && !D[c] && midway(b, c) > 0.3) || (!D[c] && !D[a] && midway(c, a) > 0.3);
  };
  const lean = (p, q, r) => { sum[p] += H[q] + H[r]; count[p] += 2; };
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], c = T[t + 2];
    if (open(a, b, c)) continue;
    tris.push(a, b, c);
    lean(a, b, c); lean(b, c, a); lean(c, a, b);
  }
  const face = (a, b, c) => { // sim east, up, sim south
    const ux = X[b] - X[a], uy = Y[b] - Y[a], uh = H[b] - H[a], vx = X[c] - X[a], vy = Y[c] - Y[a], vh = H[c] - H[a];
    return [uy * vh - uh * vy, ux * vy - uy * vx, ux * vh - uh * vx];
  };
  for (let t = 0; t < tris.length; t += 3) { const f = face(tris[t], tris[t + 1], tris[t + 2]); for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) V[tris[t + k] * 3 + q] += f[q]; }
  const shade = new Float64Array(n); // hollows are darker than ridges
  for (let i = 0; i < n; i++) { const dip = count[i] ? sum[i] / count[i] - H[i] : 0; shade[i] = 1 - hollow * Math.min(1, Math.max(-0.35, dip * 0.42)); }

  m.reserve(tris.length);
  const norm = (v) => { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  for (let i = 0; i < n; i++) { const v = norm([V[i * 3], V[i * 3 + 1], V[i * 3 + 2]]); V[i * 3] = v[0]; V[i * 3 + 1] = v[1]; V[i * 3 + 2] = v[2]; }
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2], f = norm(face(a, b, c));
    const x = (X[a] + X[b] + X[c]) / 3, y = (Y[a] + Y[b] + Y[c]) / 3, d = (D[a] + D[b] + D[c]) / 3;
    m.ink = paint({ x, y, d, h: (H[a] + H[b] + H[c]) / 3, slope: 1 - f[1], low: Math.min(H[a], H[b], H[c]), high: Math.max(H[a], H[b], H[c]), r: r() });
    const k = m.facet(), soft = smooth && smooth(x, y, d) ? 1 : 0;
    for (const p of [a, b, c]) {
      const s = soft || 0.75 * Math.min(1, Math.max(0, 1 - H[p] / worn)), q = p * 3;
      m.vertex([X[p], H[p], -Y[p]], s ? norm([f[0] + (V[q] - f[0]) * s, f[1] + (V[q + 1] - f[1]) * s, f[2] + (V[q + 2] - f[2]) * s]) : f, k * shade[p]);
    }
  }
}

// Fill the inside with points no closer than space() to each other, dense where asked.
function scatter(C, box, inner, space, r, clear, dist, put) {
  let tight = Infinity;
  for (let j = 0; j < C.ny; j += 2) for (let i = 0; i < C.nx; i += 2) {
    const d = C.v[j * C.nx + i];
    if (d < inner) tight = Math.min(tight, space(C.x0 + i * C.step, C.y0 + j * C.step, d));
  }
  if (tight === Infinity) return;
  const g = tight * 0.86;
  for (let y = box[1]; y < box[3]; y += g) for (let x = box[0]; x < box[2]; x += g) {
    const px = x + r() * g, py = y + r() * g, i = Math.min(C.nx - 1, Math.round((px - C.x0) / C.step)), j = Math.min(C.ny - 1, Math.round((py - C.y0) / C.step)), near = C.v[j * C.nx + i];
    if (near > inner + 0.6) continue;
    const want = space(px, py, near);
    if (want > tight * 1.3 && r() > (tight / want) ** 2 * 3) continue; // thin out early where points are wanted far apart
    if (!clear(px, py, want)) continue;
    const d = dist(px, py);
    if (d < inner - want * 0.3) put(px, py, d, -1);
  }
}
