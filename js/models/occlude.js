// Soft shadow in the creases, baked into vertex colour. The mesh is dropped into a coarse grid of "how full is this cell",
// then every vertex looks out over its own hemisphere through that grid. Cheap (a few ms a model) and forgiving.
const REACH = [1.45, 2.7, 4.6, 7.4]; // how far along each ray to look, in cells
const RAYS = [[0, 0, 1, 1.2]];
for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; RAYS.push([Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0.57, 0.8]); }
const size3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z); // Math.hypot is many times slower
const WEIGHT = RAYS.reduce((s, r) => s + r[3], 0);

// cell: grid size in world units (default: a 46th of the longest side). strength 0..1. floor: height of a sea or a floor
// that blocks light from below. others: meshes that cast here but are not darkened themselves (the ground under a house).
export function bakeOcclusion(mesh, { cell = 0, strength = 1, floor = -Infinity, others = [] } = {}) {
  const { lo, hi } = mesh.bounds();
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  cell = cell || size / 46;
  const pad = 2, ox = lo[0] - pad * cell, oy = lo[1] - pad * cell, oz = lo[2] - pad * cell;
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + pad * 2 + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + pad * 2 + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + pad * 2 + 1;
  const n = nx * ny * nz;
  let full = new Float32Array(n), spare = new Float32Array(n);
  for (const m of [mesh, ...others]) fill(m, full, nx, ny, nz, ox, oy, oz, cell);
  for (const step of [1, nx, nx * ny]) { blur(full, spare, step, n); [full, spare] = [spare, full]; }
  for (let i = 0; i < full.length; i++) if (full[i] > 1) full[i] = 1;

  const { P, N, C } = mesh, inv = 1 / cell;
  const shade = new Float32Array(mesh.n);
  const twin = (i, j) => { for (let c = 0; c < 3; c++) if (P[i * 3 + c] !== P[j * 3 + c] || N[i * 3 + c] !== N[j * 3 + c]) return false; return true; };
  let lx = 9, ly = 9, lz = 9, ux = 0, uy = 0, uz = 0, vx = 0, vy = 0, vz = 0;
  for (let i = 0; i < mesh.n; i++) {
    const o = i * 3, x = P[o], y = P[o + 1], z = P[o + 2], a = N[o], b = N[o + 1], c = N[o + 2];
    const same = i < 3 ? 0 : twin(i, i - 3) ? 3 : twin(i, i - 2) ? 2 : 0; // the two halves of a quad share two corners
    if (same) { const k = (shade[i] = shade[i - same]); C[o] *= k; C[o + 1] *= k; C[o + 2] *= k; continue; }
    if (a !== lx || b !== ly || c !== lz) { // a tangent frame, shared by the corners of a facet
      lx = a; ly = b; lz = c;
      if (Math.abs(b) < 0.9) { ux = c; uy = 0; uz = -a; } else { ux = 0; uy = -c; uz = b; }
      const l = 1 / size3(ux, uy, uz); ux *= l; uy *= l; uz *= l;
      vx = b * uz - c * uy; vy = c * ux - a * uz; vz = a * uy - b * ux;
    }
    let sum = 0;
    for (let q = 0; q < RAYS.length; q++) {
      const r = RAYS[q], dx = ux * r[0] + vx * r[1] + a * r[2], dy = uy * r[0] + vy * r[1] + b * r[2], dz = uz * r[0] + vz * r[1] + c * r[2];
      let open = 1;
      for (let s = 0; s < REACH.length; s++) {
        const d = REACH[s], h = y + dy * d * cell;
        if (h < floor) { open *= 0.45; break; }
        const gx = ((x + dx * d * cell - ox) * inv) | 0, gy = ((h - oy) * inv) | 0, gz = ((z + dz * d * cell - oz) * inv) | 0;
        if (gx < 0 || gy < 0 || gz < 0 || gx >= nx || gy >= ny || gz >= nz) break;
        open *= 1 - full[gx + nx * (gy + ny * gz)] * 0.92;
      }
      sum += open * r[3];
    }
    const k = (shade[i] = 1 - strength * (1 - Math.min(1, (sum / WEIGHT) * 1.06)));
    C[o] *= k; C[o + 1] *= k; C[o + 2] *= k;
  }
}

// Spread each triangle's area over the cells it passes through.
function fill(mesh, full, nx, ny, nz, ox, oy, oz, cell) {
  const { P, K } = mesh, inv = 1 / cell;
  for (let t = 0; t < mesh.n; t += 3) {
    if (!K[t]) continue;
    const o = t * 3;
    const ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3] - ax, by = P[o + 4] - ay, bz = P[o + 5] - az, cx = P[o + 6] - ax, cy = P[o + 7] - ay, cz = P[o + 8] - az;
    const area = 0.5 * size3(by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx);
    const edge = Math.max(size3(bx, by, bz), size3(cx, cy, cz), size3(cx - bx, cy - by, cz - bz));
    const k = Math.max(1, Math.ceil(edge * inv * 1.1)), w = ((area * inv * inv) / (k * k)) * 0.8 * K[t];
    for (let i = 0; i < k; i++) for (let j = 0; j < (k - i) * 2 - 1; j++) {
      const down = j & 1, u = (i + (down ? 2 : 1) / 3) / k, v = ((j >> 1) + (down ? 2 : 1) / 3) / k;
      const gx = ((ax + bx * u + cx * v - ox) * inv) | 0, gy = ((ay + by * u + cy * v - oy) * inv) | 0, gz = ((az + bz * u + cz * v - oz) * inv) | 0;
      if (gx >= 0 && gy >= 0 && gz >= 0 && gx < nx && gy < ny && gz < nz) full[gx + nx * (gy + ny * gz)] += w;
    }
  }
}

function blur(from, to, step, n) {
  for (let i = step; i < n - step; i++) to[i] = from[i] * 0.6 + (from[i - step] + from[i + step]) * 0.2;
}
