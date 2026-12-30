// Plain stand-ins for js/models, in the same attribute format. They keep the sea playable if a builder is missing or fails.
import * as THREE from 'three';
import { hazardDist } from '../core/field.js';
import { TAU, hash2 } from '../core/math.js';
import { SHIP_TYPES } from '../content/shiptypes.js';

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

class Soup {
  constructor() { this.p = []; this.c = []; this.a = []; this.paint('#888888'); }
  paint(hex, gloss = 0.2, snow = 0, glow = 0, flutter = 0) { this.col = rgb(hex); this.aux = [glow, gloss, flutter, snow]; return this; }
  tri(a, b, c) {
    this.p.push(...a, ...b, ...c);
    const k = 0.9 + 0.2 * hash2(this.p.length, 3);
    for (let i = 0; i < 3; i++) { this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.a.push(...this.aux); }
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // Rings of points, bottom to top, counter-clockwise from above.
  rings(rows, cap = true) {
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[i].length; j++) {
      const k = (j + 1) % rows[i].length;
      this.quad(rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j]);
    }
    if (cap) { const t = rows[rows.length - 1]; for (let j = 1; j < t.length - 1; j++) this.tri(t[0], t[j], t[j + 1]); }
  }
  turn(x, z, y0, r0, y1, r1, n = 10) {
    const ring = (y, r) => Array.from({ length: n }, (_, j) => { const a = -(j / n) * TAU; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
    this.rings([ring(y0, r0), ring(y1, r1)]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 4));
    g.computeVertexNormals();
    return g;
  }
}
const one = (s, extra) => ({ parts: [{ name: 'body', geometry: s.geometry(), material: 'solid' }], anchors: {}, size: {}, ...extra });

export function buildShip(kind) {
  const T = SHIP_TYPES[kind] || SHIP_TYPES.smack, L = T.len / 2, B = T.beam / 2, s = new Soup();
  const deck = 0.5 + T.beam * 0.22;
  const ring = (y, k, sheer) => [[0, y + sheer, -L * k], [B * k * 0.8, y + sheer * 0.4, -L * 0.45], [B * k, y, L * 0.1], [B * k * 0.8, y + sheer * 0.3, L * 0.9 * k], [-B * k * 0.8, y + sheer * 0.3, L * 0.9 * k], [-B * k, y, L * 0.1], [-B * k * 0.8, y + sheer * 0.4, -L * 0.45]].reverse();
  s.paint(kind === 'liner' || kind === 'steamer' ? '#23292b' : '#3a3f3c', 0.4).rings([ring(-0.4, 0.8, 0), ring(deck, 1, 0.5)]);
  const steam = kind === 'steamer' || kind === 'liner';
  if (kind !== 'lifeboat') {
    s.paint('#6d5a42', 0.2).turn(0, -L * 0.2, deck, 0.14, T.mast, 0.06, 5);
    if (steam) {
      s.paint('#d9d9ce', 0.3, 0.6).turn(0, L * 0.15, deck, B * 0.8, deck + 1.6, B * 0.75, 8);
      s.paint('#b58a55', 0.3).turn(0, L * 0.1, deck + 1.2, B * 0.32, T.mast * 0.62, B * 0.3, 9);
    } else {
      s.paint(kind === 'smack' ? '#8f4a2b' : '#d2cab4', 0, 0, 0, 0.1);
      const y0 = deck + 0.9, y1 = T.mast * 0.86;
      s.quad([0.05, y0, -L * 0.15], [B * 0.9, y0, L * 0.75], [B * 0.5, y1, L * 0.4], [0.05, y1, -L * 0.12]);
      s.quad([0.05, y1, -L * 0.12], [B * 0.5, y1, L * 0.4], [B * 0.9, y0, L * 0.75], [0.05, y0, -L * 0.15]);
      s.tri([0.05, y0, -L * 0.95], [0.4, y0, -L * 0.25], [0.05, y1, -L * 0.2]); s.tri([0.05, y0, -L * 0.95], [0.05, y1, -L * 0.2], [0.4, y0, -L * 0.25]);
    }
  }
  return one(s, { anchors: { mast: [0, T.mast * 0.9, -L * 0.2], flag: [0, T.mast, -L * 0.2], bow: [0, deck, -L], stern: [0, deck, L], funnel: steam ? [0, T.mast * 0.62, L * 0.1] : null, ports: [] }, size: { len: T.len, beam: T.beam, mast: T.mast } });
}

export function buildFlag(shape) {
  const s = new Soup().paint('#ffffff', 0, 0, 0, 0.8), w = 1.9, h = 1.1, back = (a, b, c) => { s.tri(a, b, c); s.tri(a, c, b); };
  if (shape === 'pennant') back([0, 0, 0], [0, -h, 0], [0, -h / 2, w * 1.3]);
  else { back([0, 0, 0], [0, -h, 0], [0, -h, w]); back([0, 0, 0], [0, -h, w], [0, 0, w]); }
  return one(s);
}

// The shoreline is found by walking out from each blob until the signed distance says "sea", so it is the true one.
export function buildHazard(hz) {
  const s = new Soup(), tall = hz.kind === 'stack' || hz.kind === 'land' || hz.kind === 'rock', n = 18;
  if (hz.kind === 'shoal') return one(s);
  s.paint(tall ? '#465350' : '#212c2b', tall ? 0.2 : 0.7, tall ? 1 : 0);
  for (const b of hz.blobs) {
    const shore = Array.from({ length: n }, (_, j) => {
      const a = -(j / n) * TAU, cx = Math.cos(a), cz = Math.sin(a);
      let r = b.r * 0.4;
      while (r < b.r + 3 && hazardDist(hz, b.x + cx * r, b.y - cz * r) < 0) r += 0.2;
      return [cx, cz, r];
    });
    const layer = (y, k) => shore.map(([cx, cz, r], j) => { const q = r * k * (0.92 + 0.16 * hash2(j, y * 7, hz.seed)); return [b.x + cx * q + y * 0.05, y, -b.y + cz * q]; });
    const H = tall ? b.h : 1.1, slope = hz.kind === 'stack' ? 0.62 : hz.kind === 'land' ? 0.5 : 0.75;
    s.rings([layer(-1.5, 1.06), layer(0.4, 1), layer(H * 0.45, 0.86), layer(H * 0.8, slope + 0.1), layer(H, slope * 0.55)]);
  }
  return one(s);
}

export function buildLighthouse() {
  const s = new Soup(), r = (y) => 3.1 + 1.6 * Math.exp(-y / 4) - y * 0.028;
  for (let i = 0; i < 6; i++) { const y0 = 5 + i * 4.4, y1 = y0 + 4.4; s.paint(i % 2 ? '#e4e3d9' : '#d8402c', 0.3, 0.4).turn(0, 0, y0, r(y0 - 5), y1, r(y1 - 5), 16); }
  s.paint('#2b3436', 0.4, 1).turn(0, 0, 31.4, 3.5, 32.1, 3.6, 16);
  s.paint('#ffdca6', 0.5, 0, 1).turn(0, 0, 32.1, 1.9, 37.4, 1.9, 12);
  s.paint('#d8402c', 0.3, 1).turn(0, 0, 37.4, 2.6, 41, 0.2, 12);
  s.paint('#d3d2c5', 0.1, 0.7).turn(9, 3, 4, 3, 8, 3, 4);
  s.paint('#48555a', 0.3, 1).turn(9, 3, 8, 3.4, 11, 0.4, 4);
  return one(s, { anchors: { lens: [0, 36, 0] } });
}

export function buildVillage(haven) {
  const s = new Soup(), dir = haven.face ?? 0, sx = Math.sin(dir), sy = Math.cos(dir), win = [];
  for (let i = 0; i < 9; i++) {
    const back = 13 + (i % 3) * 5, side = (i - 4) * 3.6, x = haven.x + sx * back + sy * side, z = -(haven.y + sy * back - sx * side), y = 1 + (i % 3) * 2.4;
    s.paint('#d3d2c5', 0.06, 0.6).turn(x, z, y - 3, 1.9, y + 2, 1.9, 4);
    s.paint('#48555a', 0.3, 1).turn(x, z, y + 2, 2.2, y + 3.8, 0.3, 4);
    const before = s.p.length / 3;
    s.paint('#ffcf8f', 0.5, 0, 0).turn(x, z, y + 0.4, 1.96, y + 1.2, 1.96, 4);
    for (let k = 0; k < s.p.length / 3 - before; k++) win[before + k] = i / 9;
  }
  const g = s.geometry(), w = new Float32Array(g.attributes.position.count).fill(-1);
  for (const k in win) w[k] = win[k];
  g.setAttribute('win', new THREE.BufferAttribute(w, 1));
  return { parts: [{ name: 'village', geometry: g, material: 'solid' }], anchors: {}, size: {}, world: true };
}

export function buildPier(haven) {
  const s = new Soup().paint('#4d4337', 0.2, 0.8), dir = haven.face ?? 0, sx = Math.sin(dir), sy = Math.cos(dir);
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) {
    const back = i * 3.4, x = haven.x + sx * back + sy * k * haven.r * 0.95, z = -(haven.y + sy * back - sx * k * haven.r * 0.95);
    s.turn(x, z, -1, 0.7, 1.5, 0.7, 5);
  }
  return { ...one(s), world: true };
}

export function buildBuoy() {
  const s = new Soup();
  s.paint('#e0432d', 0.4, 0.4).turn(0, 0, -0.4, 1.0, 0.8, 0.9, 9);
  s.turn(0, 0, 0.8, 0.5, 3, 0.15, 6);
  return one(s, { anchors: { light: [0, 3.2, 0] } });
}

export function buildIce(seed = 0) {
  const s = new Soup().paint('#a9c4c0', 0.6, 1), n = 7, ring = (y, k) => Array.from({ length: n }, (_, j) => { const a = -(j / n) * TAU, r = k * (0.75 + 0.35 * hash2(j, seed, 5)); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  s.rings([ring(-0.4, 1.02), ring(0.16, 1), ring(0.24, 0.86)]);
  return one(s);
}

export function buildWrecker() {
  const s = new Soup().paint('#26323a', 0.05);
  s.turn(1.4, 0, 0, 0.45, 1.7, 0.25, 6); s.turn(-1.5, 0.5, 0, 0.45, 1.8, 0.25, 6);
  s.paint('#4d4337', 0.1).turn(0, 0, 0, 0.8, 0.5, 0.4, 6);
  return one(s, { anchors: { fire: [0, 0.8, 0] } });
}
