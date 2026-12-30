// Delaunay triangulation of scattered points, by insertion and edge flips. Gives land its even, natural facets.
// delaunay(X, Y, box) returns a function: each call joins whatever has been added to X and Y since the last one, and
// returns all triangles as index triples, counter-clockwise with x right and y up. box: [x0, y0, x1, y1] around every point.
export function delaunay(X, Y, [x0, y0, x1, y1]) {
  const size = Math.max(x1 - x0, y1 - y0) || 1, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const px = [mx - 40 * size, mx + 40 * size, mx], py = [my - 30 * size, my - 30 * size, my + 50 * size]; // a triangle around everything, then the points
  const T = [0, 1, 2], A = [-1, -1, -1]; // corners of each triangle; the triangle across the edge opposite each corner
  let last = 0;
  const side = (a, b, x, y) => (px[b] - px[a]) * (y - py[a]) - (py[b] - py[a]) * (x - px[a]);
  const swapNeighbour = (t, from, to) => { if (t >= 0) for (let k = 0; k < 3; k++) if (A[t * 3 + k] === from) { A[t * 3 + k] = to; return; } };
  const set = (t, a, b, c, na, nb, nc) => { const o = t * 3; T[o] = a; T[o + 1] = b; T[o + 2] = c; A[o] = na; A[o + 1] = nb; A[o + 2] = nc; };
  const inCircle = (a, b, c, d) => {
    const ax = px[a] - px[d], ay = py[a] - py[d], bx = px[b] - px[d], by = py[b] - py[d], cx = px[c] - px[d], cy = py[c] - py[d];
    return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 1e-12;
  };

  const stack = [];
  const insert = (p) => {
    const x = px[p], y = py[p];
    let t = last;
    for (let steps = 0; steps < T.length; steps++) { // walk toward the point
      const o = t * 3, a = T[o], b = T[o + 1], c = T[o + 2];
      if (side(a, b, x, y) < 0) t = A[o + 2]; else if (side(b, c, x, y) < 0) t = A[o]; else if (side(c, a, x, y) < 0) t = A[o + 1]; else break;
    }
    const o = t * 3, a = T[o], b = T[o + 1], c = T[o + 2], na = A[o], nb = A[o + 1], nc = A[o + 2], u = T.length / 3, v = u + 1;
    set(t, a, b, p, u, v, nc); set(u, b, c, p, v, t, na); set(v, c, a, p, t, u, nb); // the new point is always corner 2
    swapNeighbour(na, t, u); swapNeighbour(nb, t, v);
    stack.push(t, u, v);
    while (stack.length) {
      const f = stack.pop(), g = A[f * 3 + 2];
      if (g < 0) continue;
      const k = A[g * 3] === f ? 0 : A[g * 3 + 1] === f ? 1 : 2, d = T[g * 3 + k], q = T[f * 3], r = T[f * 3 + 1];
      if (!inCircle(q, r, p, d)) continue;
      const qd = A[g * 3 + ((k + 1) % 3)], dr = A[g * 3 + ((k + 2) % 3)], rp = A[f * 3], pq = A[f * 3 + 1];
      set(f, q, d, p, g, pq, qd); set(g, d, r, p, rp, f, dr);
      swapNeighbour(qd, g, f); swapNeighbour(rp, f, g);
      stack.push(f, g);
    }
    last = t;
  };

  return () => {
    // Neighbouring points one after another, so the walk to each new point is short.
    const from = px.length - 3, n = X.length, rows = Math.max(1, Math.round(Math.sqrt((n - from) / 2))), order = [], key = new Float64Array(n);
    for (let i = from; i < n; i++) {
      const r = Math.floor(((Y[i] - y0) / size) * rows), s = (X[i] - x0) / size;
      px.push(X[i]); py.push(Y[i]); order.push(i); key[i] = r * 4 + (r % 2 ? 1 - s : s);
    }
    order.sort((a, b) => key[a] - key[b]);
    for (const i of order) insert(i + 3);
    const out = [];
    for (let o = 0; o < T.length; o += 3) if (T[o] > 2 && T[o + 1] > 2 && T[o + 2] > 2) out.push(T[o] - 3, T[o + 1] - 3, T[o + 2] - 3);
    return out;
  };
}
