// buildPier: two arms of dressed stone that frame a harbour mouth, the longer one reaching across it. They are laid out from
// the haven alone: x to the right as you sail in, z negative inland. Ships are out of sight before they come this far in.
import { Mesh, add, mad, mix, part, polar, tint, unit } from './kit.js';
import { INK } from './palette.js';
import { bakeOcclusion } from './occlude.js';
import { barrel, railing } from './fittings.js';
import { coat, gull, hand } from './figures.js';
import { TAU, hashString, rng } from '../core/math.js';

const TOP = 1.55, HALF = 1.05, SKIRT = -3; // height of the walk, half its width
// Middle line of an arm from its root in the land to its head: [to the side, inland].
const LONG = [[12.8, 28], [12.9, 19.5], [11.6, 12.6], [8.6, 8.6], [5.2, 7.2]], SHORT = [[-12.6, 27], [-12.4, 19], [-11.2, 14], [-8.6, 10.6]];

export function buildPier(haven) {
  const seed = hashString(`${haven.id} pier`), m = new Mesh(seed), r = rng(seed), lights = [];
  m.at(haven.x, 0, -haven.y, { ry: -haven.face, s: [haven.id === 'stell' ? -1 : 1, 1, 1] }, () => {
    const a = arm(m, r, LONG, -1), b = arm(m, r, SHORT, 1);
    lights.push(harbourLight(m, a, haven.id === 'stell'), postLight(m, b));
    // Whoever could not wait on the quay.
    for (let i = 0; i < 4; i++) hand(m, a[0] + 0.95 + i * 0.5, TOP, a[2] - 0.55 + 0.28 * (i % 3), { h: i === 2 ? 0.66 : r.range(0.92, 1.1), ry: 2.6 + i * 0.3, coat: coat(r), hat: i % 2 ? INK.shawl : INK.black, arm: i === 0 ? 1 : 0 });
    for (let i = 0; i < 5; i++) barrel(m, b[0] - 1.3 - 0.5 * (i % 3), TOP + (i > 2 ? 0.6 : 0), b[2] - 1.5 - 0.3 * (i % 2), { r: 0.24, h: 0.6, ink: i % 2 ? INK.plank : INK.plankDark });
    gull(m, b[0] - 0.4, TOP + 0.02, b[2] + 0.9, 0.5, 0.42);
  });
  bakeOcclusion(m, { cell: 0.42, strength: 0.8, floor: -0.4 });
  return { parts: [part('pier', m)], anchors: { lights }, size: { r: 26 } };
}

// One arm; `out` is the side (+1 right of the way you walk seaward, -1 left) that takes the weather. Returns the middle of its head.
function arm(m, r, plan, out) {
  const P = [];
  for (let i = 0; i < plan.length - 1; i++) for (let k = 0; k < 4; k++) P.push(bend(plan, i + k / 4));
  P.push([plan.at(-1)[0], 0, -plan.at(-1)[1]]);
  const n = P.length, side = P.map((_, i) => { const t = unit(add(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)].map((v) => -v))); return [-t[2], 0, t[0]]; }); // right of the walk
  const at = (i, x, y) => { const p = mad(P[i], side[i], x); return [p[0], y, p[2]]; };
  // Cross-section from the weather side over the parapet to the harbour side: [across, height], a little battered.
  const cut = [[HALF + 0.75, SKIRT], [HALF + 0.42, 0.3], [HALF + 0.22, TOP + 0.78], [HALF - 0.3, TOP + 0.78], [HALF - 0.34, TOP], [-HALF + 0.25, TOP], [-HALF, TOP], [-HALF - 0.14, 0.3], [-HALF - 0.4, SKIRT]];
  const course = [INK.weed, INK.graniteDark, INK.granite, INK.graniteDark, { ...tint(INK.granite, 0.8), snow: 0.4 }, INK.granite, INK.graniteDark, INK.weed];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < cut.length - 1; k++) {
    const [x0, y0] = cut[k], [x1, y1] = cut[k + 1], q = [at(i, x0 * out, y0), at(i + 1, x0 * out, y0), at(i + 1, x1 * out, y1), at(i, x1 * out, y1)];
    m.ink = i % 3 === 1 ? tint(course[k], 0.9) : course[k];
    m.quad(...(out > 0 ? q : q.reverse()));
  }
  { const q = [2, 3, 4].map((k) => at(n - 1, cut[k][0] * out, cut[k][1])); q.push(at(n - 1, cut[1][0] * out, cut[1][1])); m.ink = INK.granite; m.poly(out > 0 ? q.reverse() : q); } // the parapet stops short of the head
  // The head: a round drum with its own low wall on the weather side
  const c = P[n - 1], drum = 1.75;
  m.at(c[0], 0, c[2], () => {
    m.lathe([[drum + 0.5, SKIRT], [drum + 0.2, 0.3], [drum, TOP + 0.02], [drum - 0.3, TOP + 0.02], [0, TOP + 0.02]], 12, { round: false, inkOf: (i) => [INK.weed, INK.graniteDark, INK.granite, { ...tint(INK.granite, 0.8), snow: 0.4 }][i] });
  });
  // Bollards, a ladder down to the boats, and fender piles on the sheltered side
  for (let i = 3; i < n; i += 3) { m.ink = INK.iron; const b = at(i, -out * (HALF - 0.22), TOP); m.box(...b, 0.24, 0.36, 0.24, { top: [1.3, 1.3], skip: 'b' }); m.ink = INK.plankDark; m.beam(at(i, -out * (HALF + 0.3), -1.2), at(i, -out * (HALF + 0.12), TOP + 0.1), 0.24); }
  m.ink = INK.iron;
  for (const d of [-0.2, 0.2]) { const p = at(n - 3, -out * (HALF + 0.2), 0), q = at(n - 4, -out * (HALF + 0.2), 0), u = unit(add(q, p.map((v) => -v))); m.rope(add(mad(p, u, 0.5 + d), [0, -0.6, 0]), add(mad(p, u, 0.5 + d), [0, TOP + 0.3, 0]), 0.035); }
  railing(m, Array.from({ length: 5 }, (_, i) => at(n - 6 + i, -out * (HALF - 0.08), TOP)), { h: 0.75, rails: 2, r: 0.035, ink: INK.iron });
  return [c[0], TOP, c[2]];
}

// Catmull-Rom through the plan, in model axes.
function bend(plan, f) {
  const i = Math.floor(f), t = f - i, p = (k) => plan[Math.min(Math.max(k, 0), plan.length - 1)];
  const v = [0, 1].map((c) => { const [a, b, d, e] = [p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c]]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); });
  return [v[0], 0, -v[1]];
}

// The harbour light proper: a little tower, a gallery, a lantern. Port Caul's has a red waist, Stell's is plain white.
function harbourLight(m, [x, y, z], plain) {
  m.at(x, y, z, () => {
    m.ink = INK.granite; m.lathe([[0.92, 0], [0.88, 0.3], [0.7, 0.36]], 8, { round: false });
    m.lathe([[0.74, 0.34], [0.68, 1.2], [0.6, 2.15], [0.55, 2.9]], 8, { round: false, inkOf: (i) => (i === 1 && !plain ? INK.red : INK.white) });
    m.ink = INK.iron; m.lathe([[0.55, 2.86], [0.86, 2.98], [0.86, 3.08], [0, 3.08]], 8, { round: false });
    m.ink = INK.lantern; m.lathe([[0.36, 3.08], [0.36, 3.72]], 8, { round: false });
    m.ink = INK.iron;
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, q = polar(a, 0.8, 3.08), p = polar(a + TAU / 8, 0.8, 3.08); m.rope(q, add(q, [0, 0.42, 0]), 0.025); m.rope(add(q, [0, 0.42, 0]), add(p, [0, 0.42, 0]), 0.025); if (i % 2) m.rope(polar(a, 0.39, 3.08), polar(a, 0.39, 3.74), 0.035); }
    m.ink = plain ? INK.black : INK.red; m.lathe([[0.52, 3.7], [0.42, 3.9], [0.12, 4.2], [0, 4.5]], 8, { round: false });
    m.ink = INK.doorGreen; m.box(0.71, 0.3, 0, 0.06, 1.0, 0.5);
    m.ink = INK.window; m.box(0.63, 1.65, 0, 0.05, 0.4, 0.26);
  });
  return m.out([x, y + 3.4, z]);
}

// The lesser light on the other arm: an iron post and a lantern to climb to.
function postLight(m, [x, y, z]) {
  m.at(x, y, z, () => {
    m.ink = INK.iron;
    const legs = [0, 1, 2].map((i) => (i / 3) * TAU), foot = legs.map((a) => polar(a, 0.6, 0)), head = legs.map((a) => polar(a, 0.2, 2.3));
    legs.forEach((_, i) => { const j = (i + 1) % 3; m.rope(foot[i], head[i], 0.06); m.rope(mix(foot[i], head[i], 0.55), mix(foot[j], head[j], 0.55), 0.035); });
    m.box(0, 2.28, 0, 0.62, 0.08, 0.62);
    m.ink = INK.lantern; m.box(0, 2.36, 0, 0.34, 0.42, 0.34, { top: [1.15, 1.15], skip: 'tb' });
    m.ink = INK.iron; m.box(0, 2.78, 0, 0.56, 0.24, 0.56, { top: [0.2, 0.2] });
  });
  return m.out([x, y + 2.6, z]);
}
