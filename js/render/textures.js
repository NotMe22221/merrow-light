// Every texture the renderer uses, made in code. All of it is computed on the CPU so that a lost
// WebGL context can be rebuilt by three.js without help.
import * as THREE from 'three';
import { TAU, clamp01, lerp, rng, smoothstep } from '../core/math.js';
import { MAP } from '../core/const.js';
import { OCC_N, bakeField, hazardDist } from '../core/field.js';

const half = THREE.DataUtils.toHalfFloat;

// --- Tileable noise -------------------------------------------------------------------------------

// Adds gradient noise with `cells` lattice cells per tile to `out`.
function addPerlin(out, size, cells, amp, seed) {
  const r = rng(seed);
  const gx = new Float32Array(cells * cells), gy = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) { const a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const k = cells / size;
  for (let j = 0; j < size; j++) {
    const y = j * k, y0 = Math.floor(y), fy = y - y0, y1 = (y0 + 1) % cells;
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    for (let i = 0; i < size; i++) {
      const x = i * k, x0 = Math.floor(x), fx = x - x0, x1 = (x0 + 1) % cells;
      const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
      const a = y0 * cells + x0, b = y0 * cells + x1, c = y1 * cells + x0, d = y1 * cells + x1;
      const n = lerp(
        lerp(gx[a] * fx + gy[a] * fy, gx[b] * (fx - 1) + gy[b] * fy, ux),
        lerp(gx[c] * fx + gy[c] * (fy - 1), gx[d] * (fx - 1) + gy[d] * (fy - 1), ux), uy);
      out[j * size + i] += n * amp * 1.5;
    }
  }
}

function fbm(size, cells, octaves, seed, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) { addPerlin(out, size, cells << o, amp, seed + o * 31); norm += amp; amp *= gain; }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

// Bilinear read of a tile at a fractional pixel position.
function tap(a, size, x, y) {
  x = ((x % size) + size) % size; y = ((y % size) + size) % size;
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, i1 = (i + 1) % size, j1 = (j + 1) % size;
  return lerp(lerp(a[j * size + i], a[j * size + i1], fx), lerp(a[j1 * size + i], a[j1 * size + i1], fx), fy);
}

// Distance to the border between jittered cells: 1 on the border, falling to 0 inside. Reads as foam lace.
function lace(size, cells, seed, warp, warpAmt, width) {
  const r = rng(seed), px = new Float32Array(cells * cells), py = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) { px[i] = 0.08 + r() * 0.84; py[i] = 0.08 + r() * 0.84; }
  const out = new Float32Array(size * size), k = cells / size;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const w = warp[j * size + i] * warpAmt, w2 = warp[((j + size / 2) % size) * size + ((i + size / 3 | 0) % size)] * warpAmt;
    const x = i * k + w, y = j * k + w2, x0 = Math.floor(x), y0 = Math.floor(y);
    let f1 = 9, f2 = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const cx = ((x0 + a) % cells + cells) % cells, cy = ((y0 + b) % cells + cells) % cells;
      const dx = x0 + a + px[cy * cells + cx] - x, dy = y0 + b + py[cy * cells + cx] - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    out[j * size + i] = clamp01(1 - (f2 - f1) / width);
  }
  return out;
}

// RGBA8, tileable. R soft clouds, G swirling filaments, B foam lace, A sparse soft dots.
export function makeNoiseTexture(size = 256) {
  const billow = fbm(size, 4, 6, 11, 0.55), wx = fbm(size, 4, 3, 71), wy = fbm(size, 4, 3, 97), fine = fbm(size, 16, 3, 131);
  const l1 = lace(size, 8, 5, wx, 0.9, 0.55), l2 = lace(size, 19, 9, wy, 0.8, 0.6);
  const data = new Uint8Array(size * size * 4);
  const ridge = (v) => 1 - Math.min(1, Math.abs(v) * 3.4);

  // Dots: one per jittered cell with its own size and brightness.
  const dots = new Float32Array(size * size), r = rng(17), cells = 26, cw = size / cells;
  for (let cj = 0; cj < cells; cj++) for (let ci = 0; ci < cells; ci++) {
    if (r() < 0.32) { r(); continue; }
    const cx = (ci + 0.15 + r() * 0.7) * cw, cy = (cj + 0.15 + r() * 0.7) * cw, rad = 1.0 + r() * 1.5, amp = 0.35 + 0.65 * r() * r();
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy, d2 = (x - cx) ** 2 + (y - cy) ** 2;
      const o = ((y + size) % size) * size + ((x + size) % size);
      dots[o] = Math.max(dots[o], amp * Math.exp(-d2 / (rad * rad)));
    }
  }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const o = j * size + i;
    const sx = i + wx[o] * size * 0.16, sy = j + wy[o] * size * 0.16;
    const f1 = ridge(tap(billow, size, sx, sy)), f2 = ridge(tap(fine, size, sx * 1 + 40, sy * 1 + 90));
    data[o * 4] = 255 * clamp01(0.5 + billow[o] * 1.05);
    data[o * 4 + 1] = 255 * clamp01(f1 * f1 * 0.72 + f2 * f2 * 0.34);
    data[o * 4 + 2] = 255 * clamp01(Math.max(l1[o], l2[o] * 0.86) * (0.72 + 0.6 * billow[o]) + fine[o] * 0.12);
    data[o * 4 + 3] = 255 * clamp01(dots[o]);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// --- Ripples --------------------------------------------------------------------------------------

// RGBA16F, tileable, unit rms slope. RG = slope (v axis = downwind), B = slope squared, A = height.
// The mip chain is averaged by hand: B - R*R - G*G is then the slope variance a mip level has lost,
// which the ocean turns into roughness instead of losing it.
export function makeRippleTexture(size = 256) {
  const r = rng(404), n = size * size, sx = new Float32Array(n), sy = new Float32Array(n), h = new Float32Array(n);
  const waves = 54, tabE = new Float32Array(size), tabD = new Float32Array(size);
  for (let w = 0; w < waves; w++) {
    const mag = 3 * Math.pow(13, w / (waves - 1)), a = (r() + r() + r() - 1.5) * 1.5;
    const kx = Math.round(Math.sin(a) * mag), ky = Math.max(1, Math.round(Math.cos(a) * mag));
    const k = Math.hypot(kx, ky), ph = r() * TAU, amp = 1 / Math.pow(k, 1.08), sharp = 1.6;
    for (let i = 0; i < size; i++) {
      const p = (i / size) * TAU + ph, e = Math.exp(sharp * (Math.sin(p) - 1));
      tabE[i] = e * amp; tabD[i] = e * sharp * Math.cos(p) * amp;
    }
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const q = (((kx * i + ky * j) % size) + size) % size, o = j * size + i;
      h[o] += tabE[q]; sx[o] += tabD[q] * kx; sy[o] += tabD[q] * ky;
    }
  }
  let sum = 0, hm = 0, hs = 0;
  for (let i = 0; i < n; i++) { sum += sx[i] * sx[i] + sy[i] * sy[i]; hm += h[i]; }
  const s = 1 / Math.sqrt(sum / n); hm /= n;
  for (let i = 0; i < n; i++) hs += (h[i] - hm) ** 2;
  const hk = 1 / Math.sqrt(hs / n);
  let level = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = sx[i] * s, b = sy[i] * s;
    level[i * 4] = a; level[i * 4 + 1] = b; level[i * 4 + 2] = a * a + b * b; level[i * 4 + 3] = (h[i] - hm) * hk;
  }
  const mips = [];
  for (let w = size; ; w >>= 1) {
    mips.push({ data: Uint16Array.from(level, half), width: w, height: w });
    if (w === 1) break;
    const m = w >> 1, next = new Float32Array(m * m * 4);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) for (let c = 0; c < 4; c++) {
      const a = (j * 2 * w + i * 2) * 4 + c, b = a + 4, d = a + w * 4, e = d + 4;
      next[(j * m + i) * 4 + c] = (level[a] + level[b] + level[d] + level[e]) / 4;
    }
    level = next;
  }
  const t = new THREE.DataTexture(mips[0].data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mipmaps = mips; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// --- The chart: shorelines and lamp shadows ---------------------------------------------------------

// Lamp shadow table from createField, one texel per bearing.
export function makeOccTexture(occ) {
  const data = new Uint16Array(OCC_N * 4);
  for (let i = 0; i < data.length; i++) data[i] = half(Math.min(60000, occ ? occ[i] : 60000));
  const t = new THREE.DataTexture(data, OCC_N, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// Signed distances to every shoreline (R solid, G shoal, B tall, A water depth look) and, in a second texture, which
// low hazard (reef, wreck, shoal) each texel belongs to, so the shader can look up how recently the lamp showed it.
export function makeFieldTextures(field, size) {
  const sdf = bakeField(field, MAP, size), data = new Uint16Array(sdf.length);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4, ds = sdf[o], dg = sdf[o + 1];
    data[o] = half(ds); data[o + 1] = half(dg); data[o + 2] = half(sdf[o + 2]);
    data[o + 3] = half(Math.max(1 - smoothstep(0, 26, ds), 0.8 * (1 - smoothstep(-2, 13, dg))));
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;

  const m = 128, ids = new Uint8Array(m * m), low = [];
  field.hazards.forEach((h, i) => { if (i < 255) low.push([h, i + 1]); });
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const x = MAP.cx + ((i + 0.5) / m - 0.5) * 2 * MAP.half, y = MAP.cy + ((j + 0.5) / m - 0.5) * 2 * MAP.half;
    let best = 18, id = 0;
    for (const [h, n] of low) { const d = hazardDist(h, x, y); if (d < best) { best = d; id = n; } }
    ids[j * m + i] = id;
  }
  const idTex = new THREE.DataTexture(ids, m, m, THREE.RedFormat, THREE.UnsignedByteType);
  idTex.magFilter = idTex.minFilter = THREE.NearestFilter; idTex.generateMipmaps = false; idTex.unpackAlignment = 1; idTex.needsUpdate = true;
  return { field: t, ids: idTex };
}

// One pixel, for samplers that have nothing to show yet.
export function makeBlankTexture() {
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
}
