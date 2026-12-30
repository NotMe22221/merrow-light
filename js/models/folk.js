// The wreckers: ordinary people from along the shore, with a fire set low and shaded on the landward side, so that from the
// sea it looks like a harbour. The fire is at the origin; -Z is the sea.
import { Mesh, add, mix, part, polar, tint } from './kit.js';
import { INK } from './palette.js';
import { bakeOcclusion } from './occlude.js';
import { TAU, rng } from '../core/math.js';

export function buildWrecker(seed = 1) {
  const m = new Mesh(seed), r = rng(seed * 77 + 5);
  brazier(m, r);
  // One warms a hand, one stands behind a blanket and holds it up, and the third is very small. All of them keep within 1.4 of
  // the fire and to landward: there may be a cliff's edge in front of it.
  figure(m, -1.1, 0.05, { h: 1.85, coat: INK.oilskin, hat: INK.black, reach: [0.2, 1.08, -0.58], stoop: 0.5, r });
  const b = figure(m, 0.7, 1.16, { h: 1.75, coat: INK.coat, hat: tint(INK.hullBrown, 0.8), reach: [0.46, 1.52, -0.32], stoop: 0.2, r });
  figure(m, 0.98, -0.08, { h: 1.02, coat: INK.shawl, hat: null, reach: [0.12, 0.9, -0.5], stoop: 0.16, r });
  const a = [-0.98, 1.8, 0.92]; // the blanket hangs from a pole to that raised hand
  m.ink = INK.plankDark; m.beam([a[0], -0.4, a[2]], add(a, [0, 0.2, 0]), 0.08);
  m.cloth([3, 2, 1, 0].map((i) => [0, 1, 2, 3, 4].map((j) => { const p = mix(a, b, j / 4), k = i / 3; return add(p, [0.04 * Math.sin(j * 2 + i), -1.4 * k - 0.26 * Math.sin((Math.PI * j) / 4) * (1 - k), 0.1 * Math.sin(j * 1.9) + 0.14 * k]); })), { flutter: (i) => ((3 - i) / 3) * 0.5, inkOf: () => tint(INK.canvasOld, 0.55) });
  m.ink = INK.plankDark; // driftwood for later
  for (let i = 0; i < 4; i++) m.beam([-0.9 + 0.1 * i, 0.08 + 0.1 * (i % 2), 1.24 - 0.06 * i], [0.02 + 0.06 * i, 0.1 + 0.08 * (i % 3), 1.34 - 0.13 * i], 0.11);
  bakeOcclusion(m, { cell: 0.14, floor: -0.05, strength: 0.8 });
  return { parts: [part('wreckers', m)], anchors: { fire: [0, 0.8, 0] }, size: { r: 1.5, h: 1.9 } };
}

function brazier(m, r) {
  const n = 9;
  m.ink = INK.iron;
  for (let i = 0; i < 3; i++) m.rope(polar((i / 3) * TAU, 0.42, -0.3), polar((i / 3) * TAU, 0.22, 0.42), 0.05);
  for (const [y, q] of [[0.36, 0.26], [0.58, 0.37], [0.82, 0.45]]) for (let i = 0; i < n; i++) m.rope(polar((i / n) * TAU, q, y), polar(((i + 1) / n) * TAU, q, y), 0.035);
  for (let i = 0; i < n; i++) m.rope(polar((i / n) * TAU, 0.24, 0.34), polar((i / n) * TAU, 0.46, 0.84), 0.03);
  m.cast = 0; // light does not cast shade
  m.ink = INK.ember; m.lathe([[0.2, 0.38], [0.34, 0.6], [0.38, 0.76], [0.2, 0.86], [0, 0.9]], n, { round: false });
  for (let i = 0; i < 6; i++) { // flames, leaning off the wind
    const a = r.range(0, TAU), q = r.range(0.04, 0.24), h = r.range(0.4, 0.85), p = polar(a, q, 0.78), w = r.range(0.1, 0.17);
    m.ink = i % 2 ? INK.ember : { ...INK.lantern, glow: 1 };
    m.lathe([[w, p[1]], [w * 0.75, p[1] + h * 0.4], [0, p[1] + h]], 4, { round: false, phase: a, x: p[0], z: p[2] });
  }
  m.cast = 1;
}

// Someone bent against the cold, facing the fire. reach: where the free hand goes, in the figure's own space; returns that
// point in the model's.
function figure(m, x, z, { h, coat, hat, reach, stoop, r }) {
  return m.at(x, 0, z, { ry: Math.atan2(x, z) + r.range(-0.1, 0.1), s: h / 1.8 }, () => {
    m.ink = INK.black; for (const q of [-1, 1]) m.box(0.12 * q, -0.12, 0, 0.16, 0.28, 0.32);
    m.ink = tint(coat, 0.75); m.lathe([[0.37, 0.12], [0.33, 0.55], [0.27, 0.88], [0, 0.96]], 7, { round: false });
    m.at(0, 0.8, 0.04, { rx: -stoop }, () => {
      m.ink = coat; m.lathe([[0, -0.04], [0.27, 0], [0.35, 0.34], [0.31, 0.55], [0.12, 0.7], [0, 0.71]], 7, { round: false });
      m.at(0, 0.62, -0.1, { rx: stoop * 0.55 }, () => {
        m.ink = INK.skin; m.box(0, 0, -0.04, 0.22, 0.25, 0.23);
        if (hat) { m.ink = hat; m.lathe([[0, 0.17], [0.3, 0.18], [0.26, 0.22], [0.16, 0.23], [0.14, 0.36], [0, 0.38]], 7, { round: false, z: -0.02 }); }
        else { m.ink = tint(coat, 0.85); m.lathe([[0.26, -0.12], [0.2, 0.18], [0.1, 0.32], [0, 0.34]], 7, { round: false, z: 0.07 }); } // a shawl over the head
      });
    });
    const lean = 0.5 * Math.sin(stoop), side = Math.sign(reach[0]);
    m.ink = tint(coat, 0.9);
    const arm = (from, to) => { const elbow = add(mix(from, to, 0.5), [0.09 * Math.sign(from[0]), -0.1, 0.03]); m.beam(from, elbow, 0.14); m.beam(elbow, to, 0.12); };
    arm([0.29 * side, 1.26, -lean], reach); arm([-0.29 * side, 1.26, -lean], [-0.12 * side, 0.86, -0.3 - lean]);
    m.ink = INK.skin; m.box(reach[0], reach[1] - 0.05, reach[2], 0.1, 0.1, 0.1);
    return m.out(reach);
  });
}
