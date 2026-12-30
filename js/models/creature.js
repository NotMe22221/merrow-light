// The Merrow, as much of it as breaks the surface: one plate, to be repeated down the back and drawn smaller toward the
// tail, and the head as it is seen from above. An old animal, broad and slow, with half the sea growing on it.
import { Mesh, add, blend, ink, mix, part, tint, unit } from './kit.js';
import { INK } from './palette.js';
import { bakeOcclusion } from './occlude.js';
import { TAU, clamp01, hash2, noise2, rng } from '../core/math.js';

const HIDE = ink('#2c4541', 0.75, 0, 0, 0.1), WORN = ink('#5d766d', 0.6, 0, 0, 0.1), PALE = ink('#90a498', 0.45, 0, 0, 0.08), DARK = ink('#14211f', 0.8, 0, 0, 0.06);
const NECK = 6.2; // from the nose to the joint with the first plate, which is the head's origin
const LENGTH = 4.4, HALF = 2.6; // a little longer than the links of its spine (3.4), so the plates overlap like slates

export function buildCreature() {
  const back = new Mesh(3), head = new Mesh(4);
  plate(back, rng(31));
  head.at(0, 0, -NECK, () => face(head, rng(47)));
  bakeOcclusion(back, { cell: 0.22, floor: -1.2, strength: 0.7 });
  bakeOcclusion(head, { cell: 0.22, floor: -1.4, strength: 0.7 });
  return { parts: [part('plate', back), part('head', head)], anchors: { nose: [0, 0, -NECK], eyes: [[-1.95, 0.7, 2.9 - NECK], [1.95, 0.7, 2.9 - NECK]], blow: [0, 1.3, 4.6 - NECK] }, size: { len: LENGTH, half: HALF } };
}

// A barnacle about the size of a hat, sitting along `up`.
function barnacle(m, p, up, s) {
  const n = unit(up), u = unit([n[1], -n[0], 0.001]), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], k = 5;
  const ring = (r, h) => Array.from({ length: k }, (_, i) => { const a = (i / k) * TAU; return add(p, [0, 1, 2].map((c) => (u[c] * Math.cos(a) + v[c] * Math.sin(a)) * r * s + n[c] * h * s)); });
  const foot = ring(1, -0.25), lip = ring(0.5, 0.7), pit = add(p, n.map((c) => c * s * 0.35));
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    m.ink = INK.barnacle; m.quad(foot[i], foot[j], lip[j], lip[i]);
    m.ink = DARK; m.tri(lip[i], lip[j], pit);
  }
}

// Rows from the flank up over the keel and down again; the front edge tucks under the plate ahead.
function plate(m, r) {
  const cols = 10, rows = 5;
  const at = (i, j) => {
    const u = (j / cols) * 2 - 1, t = i / rows, side = Math.abs(u);
    const w = HALF * (0.94 + 0.1 * t) * (1 - 0.1 * side * (1 - t)), notch = 0.55 * side ** 2 + 0.16 * hash2(j, 5);
    const rise = 1.2 * (1 - side ** 2.4) + 0.34 * Math.max(0, 1 - side * 5) * (0.4 + 0.6 * t) - 0.95 * side ** 5, lip = 0.3 * t ** 3;
    return [u * w, rise - 0.5 + lip + 0.05 * noise2(u * 3, t * 4, 9), -LENGTH / 2 + t * LENGTH - notch * t];
  };
  const G = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i, j)));
  const paint = (i, j) => { const keel = 1 - clamp01(Math.abs(j + 0.5 - cols / 2) / 2.4), n = noise2(j * 0.7, i * 0.9, 4) * 0.5 + 0.5; return i === rows - 1 ? blend(HIDE, PALE, 0.35 + 0.4 * n) : blend(HIDE, WORN, clamp01(keel * 0.6 + n * 0.55 - 0.1)); };
  m.grid(G, { flip: true, inkOf: paint });
  // The trailing edge has thickness: a pale rim, chipped with age, and shadow beneath.
  const lip = G[rows], under = lip.map((p) => add(p, [0, -0.34, -0.5]));
  m.grid([lip, under], { flip: true, inkOf: () => tint(PALE, 0.55) });
  for (let i = 0; i < 9; i++) { // they gather on the shoulders, not on the keel
    const j = r.pick([1, 2, 2, 3, 7, 8, 8]), k = r.int(1, rows - 2), a = G[k][j], b = G[k + 1][j + 1], p = mix(a, b, r.range(0.2, 0.8)), u = (j + 0.5) / cols * 2 - 1;
    barnacle(m, p, [u * 0.75, 1, 0.1], r.range(0.13, 0.26));
  }
}

// Nose at z = 0, neck at +Z. Station: distance from the nose, half width, height of the crown, how flat the crown is.
const SKULL = [[0, 0.7, 0.05, 0.5], [0.5, 1.5, 0.45, 0.6], [1.3, 2.1, 0.78, 0.7], [2.3, 2.42, 1.0, 0.8], [3.2, 2.5, 1.16, 0.8], [4.2, 2.36, 1.3, 0.7], [5.2, 2.2, 1.26, 0.6], [6.4, 2.3, 1.0, 0.6]];

function face(m, r) {
  const cols = 12, rows = SKULL.map(([z, w, h, flat]) => Array.from({ length: cols + 1 }, (_, j) => {
    const u = (j / cols) * 2 - 1, s = Math.abs(u), crown = (1 - s ** (2 + flat * 1.6)) * h, brow = 0.26 * Math.exp(-(((z - 2.9) / 0.7) ** 2) - ((s - 0.72) / 0.13) ** 2);
    return [u * w, crown + brow - 0.6 * s ** 6 - 0.12, z + 0.35 * s * s * (z < 1 ? 1 : 0.3)];
  }));
  m.grid(rows, { flip: true, inkOf: (i, j) => {
    const s = Math.abs((j + 0.5) / cols * 2 - 1), n = noise2(j * 0.8, i * 0.8, 12) * 0.5 + 0.5;
    if (i === 1 && s < 0.86) return DARK; // the mouth: a long quiet curve
    return blend(HIDE, i < 1 ? PALE : WORN, clamp01(0.7 - s * 0.55 + n * 0.4 - (i > 4 ? 0.25 : 0)));
  } });
  for (const side of [-1, 1]) {
    const x = 1.72 * side;
    m.ink = DARK; m.at(x, 0.62, 2.9, { rz: -0.62 * side }, () => m.lathe([[0.36, -0.1], [0.36, 0.08], [0, 0.1]], 9, { round: false }));
    m.ink = { ...INK.lantern, glow: 0.45, c: tint(INK.starboard, 0.8).c }; m.at(x, 0.62, 2.9, { rz: -0.62 * side }, () => m.lathe([[0.27, 0.1], [0.18, 0.2], [0, 0.24]], 9, { round: false }));
    m.ink = DARK; m.at(x, 0.62, 2.9, { rz: -0.62 * side }, () => m.box(0, 0.2, 0, 0.1, 0.07, 0.3)); // a goat's pupil, lying level
    m.ink = tint(HIDE, 1.2); m.beam([1.4 * side, 1.02, 2.5], [2.12 * side, 0.66, 2.62], 0.34, 0.2); m.beam([2.12 * side, 0.66, 2.62], [2.3 * side, 0.4, 3.25], 0.3, 0.2); // a heavy, sleepy lid
    m.ink = DARK; m.beam([0.16 * side, 1.18, 4.45], [0.26 * side, 1.18, 4.8], 0.1, 0.12); // blowhole
  }
  for (let i = 0; i < 15; i++) {
    const side = r.pick([-1, 1]), u = r.range(0.25, 0.8), z = r.range(3.8, 6), h = 1.25 * (1 - u ** 3.1) - 0.1;
    barnacle(m, [side * u * 2.3, h, z], [side * u * 0.8, 1, 0], r.range(0.12, 0.27));
  }
  for (let i = 0; i < 4; i++) { const x = r.range(-0.9, 0.9), z = r.range(0.5, 0.9); barnacle(m, [x, 0.4, z], [x * 0.2, 1, -0.6], r.range(0.09, 0.15)); } // on the chin, like an old man's
}
