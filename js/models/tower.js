// The light tower: coursed granite, flared at the foot, painted white with two red bands; gallery on corbels; a first-order
// lantern with diagonal astragals; and the lens. Bearings are compass radians: 0 = north, clockwise.
import { add, blend, ink, mix, mul, polar, tint, unit } from './kit.js';
import { INK } from './palette.js';
import { LAMP_H } from '../core/const.js';
import { TAU, hash2 } from '../core/math.js';

const FOOT = 6.45; // where the masonry starts
export const FLOOR = 31.6; // the gallery one walks on
const CORNICE = 30.2, RAIL = 4.12, GLASS = [33.2, 38.3];
export const girth = (y) => 2.98 + 0.95 * (1 - (y - FOOT) / (CORNICE - FOOT)) + 1.3 * Math.exp(-(y - FOOT) / 2.2);

const SIDES = 72, STONE = TAU / SIDES; // a stone is two sides wide, and every other course is shifted by one
const COURSES = []; // tops of the courses: tall blocks low down, lighter ones above
for (let y = FOOT; y < CORNICE - 0.2; y += y < 11 ? 0.9 : 0.8) COURSES.push(y);
COURSES.push(CORNICE);
const BANDS = [[13.4, 17.5], [22, 26.1]];
const band = (y) => BANDS.some(([a, b]) => y > a && y < b);

// Small windows climbing with the stair: [bearing, height of sill, lit].
const WINDOWS = [[2.62, 13.9, 1], [3.32, 18.2, 0], [2.3, 19.6, 1], [2.85, 24.3, 1], [3.75, 14.6, 1], [3.65, 25.6, 0], [2.42, 28.1, 1], [3.3, 28.4, 1], [1.2, 16.2, 0], [0.5, 23.2, 1], [5.1, 20.2, 1], [4.6, 27.2, 0]];
export const DOOR = { bearing: 2.42, sill: 8.0 };

// Returns { windows } in model space.
export function tower(m) {
  const row = (y) => { let i = 0; while (i < COURSES.length - 2 && COURSES[i + 1] <= y + 0.01) i++; return i; };
  const col = (b) => ((Math.round((Math.PI - b) / STONE) % SIDES) + SIDES) % SIDES; // the lathe counts from south, counter-clockwise
  const holes = new Set(), margin = new Set(), cut = [];
  const open = (b, y, wide, high) => {
    const i = row(y), j = col(b) - wide / 2;
    for (let q = 0; q <= high; q++) for (let p = -1; p <= wide; p++) (q >= 0 && q < high && p >= 0 && p < wide ? holes : margin).add((i + q) * 1000 + ((j + p + SIDES) % SIDES));
    return { i, j, wide, high };
  };
  for (const [b, y, lit] of WINDOWS) cut.push({ ...open(b, y, 2, 2), lit });
  const door = open(DOOR.bearing, DOOR.sill, 4, 3);

  const white = { ...INK.white, vary: 0 }, red = { ...INK.red, vary: 0 }, bare = { ...INK.granite, vary: 0 }, dressed = blend(INK.granite, INK.white, 0.35);
  m.lathe(COURSES.map((y) => [girth(y), y]), SIDES, {
    inkOf: (i, j) => {
      const id = i * 1000 + j;
      if (holes.has(id)) return null;
      const y = (COURSES[i] + COURSES[i + 1]) / 2, stone = hash2((j + (i & 1)) >> 1, i, 6) - 0.5;
      if (margin.has(id)) return tint(dressed, 1 + stone * 0.1);
      return y < 10.8 ? tint(bare, 1 + stone * 0.42) : tint(band(y) ? red : white, 1 + stone * 0.09 - 0.05 * (i & 1));
    },
  });

  // Deep-set openings: the wall is as thick at the window as an arm is long.
  const at = (r, y, j) => { const a = j * STONE; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const recess = ({ i, j, wide, high }, deep) => {
    const y0 = COURSES[i], y1 = COURSES[i + high], g0 = girth(y0), g1 = girth(y1), a = at(g0, y0, j), b = at(g0, y0, j + wide), c = at(g1, y1, j + wide), d = at(g1, y1, j);
    const inward = mul(unit([a[0] + b[0], 0, a[2] + b[2]]), -deep), [A, B, C, D] = [a, b, c, d].map((p) => add(p, inward));
    m.ink = INK.graniteDark; m.quad(a, A, D, d); m.quad(b, c, C, B); m.quad(d, D, C, c);
    m.ink = INK.granite; m.quad(a, b, B, A);
    return [A, B, C, D];
  };
  const windows = [];
  for (const w of cut) {
    const [A, B, C, D] = recess(w, 0.42), out = mul(unit([A[0] + B[0], 0, A[2] + B[2]]), 0.03);
    m.ink = w.lit ? INK.window : INK.windowDark; m.quad(A, B, C, D);
    m.ink = INK.paintWhite;
    for (const [p, q, k] of [[mix(A, B, 0.5), mix(D, C, 0.5), 1], [mix(A, D, 0.5), mix(B, C, 0.5), 1.3]]) m.beam(add(p, mul(out, k)), add(q, mul(out, k)), 0.055, 0.04, out, false);
    if (w.lit) windows.push(add(mix(A, C, 0.5), mul(out, 8)));
    const s = mix(at(girth(COURSES[w.i]), COURSES[w.i], w.j), at(girth(COURSES[w.i]), COURSES[w.i], w.j + w.wide), 0.5); // a sill to catch the snow
    m.ink = INK.granite; m.at(s[0], s[1] - 0.12, s[2], { ry: (w.j + w.wide / 2) * STONE }, () => m.box(0, 0, 0.02, 0.92, 0.14, 0.34));
  }
  {
    const [A, B, C, D] = recess(door, 0.55), ry = (door.j + door.wide / 2) * STONE;
    m.ink = tint(INK.doorGreen, 2.2); m.quad(A, B, C, D);
    m.ink = INK.window; const p = (u, v) => add(mix(mix(A, B, u), mix(D, C, u), v), mul(unit([A[0] + B[0], 0, A[2] + B[2]]), 0.03)); m.quad(p(0.2, 0.82), p(0.8, 0.82), p(0.8, 0.94), p(0.2, 0.94));
    m.ink = INK.iron; for (const v of [0.2, 0.62]) m.quad(p(0.06, v), p(0.7, v), p(0.7, v + 0.04), p(0.06, v + 0.04));
    const g = girth(COURSES[door.i + door.high]); // a pediment, as Stevenson's office always drew them
    m.at(0, COURSES[door.i + door.high], 0, { ry }, () => {
      const f = g + 0.23, back = g - 0.27; // front flush with the lintel: a ledge here would only be a thread of snow
      m.ink = INK.granite; m.box(0, 0, g - 0.02, 2.1, 0.26, 0.5, { skip: 't' }); m.tri([-1.05, 0.26, f], [1.05, 0.26, f], [0, 0.8, f]);
      m.quad([1.05, 0.26, f], [1.05, 0.26, back], [0, 0.8, back], [0, 0.8, f]); m.quad([-1.05, 0.26, back], [-1.05, 0.26, f], [0, 0.8, f], [0, 0.8, back]);
    });
  }
  gallery(m);
  return { windows };
}

function gallery(m) {
  const g = girth(CORNICE), n = 32;
  m.ink = INK.granite; m.lathe([[g + 0.02, CORNICE - 0.32], [g + 0.17, CORNICE - 0.22], [g + 0.17, CORNICE], [g + 0.02, CORNICE + 0.04]], SIDES / 2);
  m.ink = tint(INK.white, 0.92); m.lathe([[g, CORNICE], [g, FLOOR - 0.36]], SIDES / 2);
  for (let i = 0; i < n; i++) m.at(0, 0, 0, { ry: ((i + 0.5) / n) * TAU }, () => { // corbels
    m.ink = INK.granite;
    const w = 0.15, lo = CORNICE + 0.06, hi = FLOOR - 0.34, P = [[g - 0.02, lo], [g + 0.16, lo], [g + 0.86, hi - 0.2], [g + 0.86, hi], [g - 0.02, hi]];
    const R = P.map(([z, y]) => [w, y, z]), L = P.map(([z, y]) => [-w, y, z]);
    m.poly([...R].reverse()); m.poly(L); m.quad(L[0], R[0], R[1], L[1]); m.quad(L[1], R[1], R[2], L[2]); m.quad(L[2], R[2], R[3], L[3]);
  });
  m.ink = INK.granite; m.lathe([[g, FLOOR - 0.36], [RAIL + 0.16, FLOOR - 0.36], [RAIL + 0.24, FLOOR - 0.24], [RAIL + 0.24, FLOOR - 0.04], [RAIL + 0.16, FLOOR], [2.2, FLOOR + 0.03]], SIDES / 2);
  // Railing: uprights with ball tops, two rails and a crossed panel between, as at every northern light.
  const posts = 28, h = 1.18, p = (i, y) => polar((i / posts) * TAU, RAIL, FLOOR + y);
  m.ink = { ...INK.iron, snow: 0.25 };
  for (let i = 0; i < posts; i++) {
    m.rope(p(i, 0), p(i, h + 0.05), 0.05);
    m.tube([p(i, h), p(i + 1, h)], 0.058, 4, { caps: false }); m.rope(p(i, 0.62), p(i + 1, 0.62), 0.036); m.rope(p(i, 0.14), p(i + 1, 0.14), 0.036);
    m.rope(p(i, 0.62), p(i + 1, 0.14), 0.026); m.rope(p(i, 0.14), p(i + 1, 0.62), 0.026);
  }
}

// --- The lantern ---------------------------------------------------------------------------------------
const PANES = 14, TIERS = 3, GR = 2.5;
const node = (i, k, r = GR) => polar(((i + (k % 2) / 2) / PANES) * TAU, r, GLASS[0] + ((GLASS[1] - GLASS[0]) * k) / TIERS);

export function lantern(m, glass) {
  const F = FLOOR, [y0, y1] = GLASS;
  m.ink = INK.white; m.lathe([[2.62, F], [2.62, F + 0.22], [2.54, F + 0.28], [2.54, y0 - 0.2], [2.68, y0 - 0.12], [2.92, y0 - 0.08], [2.92, y0 + 0.02], [2.48, y0 + 0.05]], SIDES / 2);
  m.lathe([[2.48, y0 + 0.05], [2.42, F + 0.06]], SIDES / 3); m.ink = INK.plankDark; m.lathe([[2.42, F + 0.06], [0, F + 0.06]], SIDES / 3); // the lamp room, within
  m.at(0, F, 0, { ry: 1.9 }, () => { // the iron door out to the gallery
    m.ink = INK.iron; m.box(0, 0.26, 2.54, 0.82, 1.12, 0.12, { skip: 'nb' }); m.ink = INK.brass; m.box(0.28, 0.75, 2.62, 0.08, 0.08, 0.08);
  });
  for (let i = 0; i < 8; i++) m.at(0, F, 0, { ry: ((i + 0.92) / 8) * TAU }, () => { m.ink = INK.brass; m.box(0, 0.62, 2.55, 0.34, 0.3, 0.07, { skip: 'nb' }); }); // ventilators
  m.ink = INK.iron; // an iron ring to stand on while washing the glass
  for (let i = 0; i < PANES; i++) { const a = polar((i / PANES) * TAU, 3.08, y0 + 0.55), b = polar(((i + 1) / PANES) * TAU, 3.08, y0 + 0.55); m.rope(a, b, 0.035); m.rope(polar((i / PANES) * TAU, 2.9, y0), a, 0.03); }

  // Diagonal astragals throw no upright shadow for a ship to lose the light in.
  m.ink = { ...INK.iron, vary: 0.02 };
  for (let k = 0; k <= TIERS; k++) for (let i = 0; i < PANES; i++) {
    m.rope(node(i, k), node(i + 1, k), k % TIERS ? 0.045 : 0.09);
    if (k === TIERS) continue;
    const o = k % 2; // the next tier sits half a pane round
    m.rope(node(i, k), node(i + o, k + 1), 0.05); m.rope(node(i, k), node(i + o - 1, k + 1), 0.05);
    const r = GR - 0.02, a = node(i, k, r), b = node(i + 1, k, r), c = node(i + o, k + 1, r), d = node(i + o - 1, k + 1, r);
    glass.ink = INK.lantern; glass.tri(b, a, c); glass.tri(a, d, c);
  }

  // Roof: a gutter, a ribbed dome, the ball that lets the heat out, and the rod.
  const dome = [[2.54, y1 - 0.02], [2.92, y1 + 0.06], [2.98, y1 + 0.2], [2.92, y1 + 0.34], [2.76, y1 + 0.74], [2.38, y1 + 1.28], [1.82, y1 + 1.78], [1.14, y1 + 2.14], [0.46, y1 + 2.32]];
  m.ink = INK.iron; m.lathe([[1.9, y1 - 0.02], dome[0]], SIDES / 3);
  m.ink = INK.lead; m.lathe(dome.slice(0, 4), SIDES / 3);
  m.ink = { ...INK.copper, vary: 0.07 }; m.lathe(dome.slice(3), SIDES / 3);
  m.ink = tint(INK.copper, 0.72);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; for (let k = 3; k < dome.length - 1; k++) m.rope(polar(a, dome[k][0], dome[k][1]), polar(a, dome[k + 1][0], dome[k + 1][1]), 0.045); }
  const b = y1 + 2.92, ball = Array.from({ length: 7 }, (_, i) => { const a = ((i / 6) * 0.94 + 0.05) * Math.PI; return [Math.sin(a) * 0.6, b - Math.cos(a) * 0.6]; });
  m.ink = INK.lead; m.lathe([[0.46, y1 + 2.3], [0.34, y1 + 2.36], [0.34, y1 + 2.46]], 12);
  m.ink = INK.brass; m.lathe(ball, 14);
  vane(m, b + 0.55);
}

function vane(m, y) {
  m.ink = INK.iron; m.tube([[0, y - 0.1, 0], [0, y + 2.35, 0]], [0.055, 0.02], 4);
  for (const a of [0, TAU / 4]) m.rope(polar(a, -0.62, y + 0.62), polar(a, 0.62, y + 0.62), 0.03);
  m.at(0, y + 1.3, 0, { ry: 0.9 }, () => { // the arrow points into the north-westerly
    m.ink = INK.brass; m.rope([0, 0, 0.75], [0, 0, -0.72], 0.04);
    const plate = (pts) => { m.poly(pts); m.poly([...pts].reverse()); };
    plate([[0, 0, -1.1], [0, 0.2, -0.66], [0, -0.2, -0.66]]); plate([[0, 0.03, 0.36], [0, 0.3, 0.98], [0, -0.3, 0.98]]);
  });
}

// --- The lens -------------------------------------------------------------------------------------------
// Rings of prisms around the flame and, on the side that looks out to sea, the great bullseye. It turns about the axis;
// at rest it faces north. `glow` is light, `brass` is the frame that turns with it.
export function lens(glow, brass, m) {
  const Y = LAMP_H, n = 24, bright = ink('#fff3da', 0.5, 0, 1, 0), dim = tint(bright, 0.2), ring = (r, y, h, tilt) => {
    glow.ink = bright; glow.lathe([[r - tilt * 0.5, y], [r, y + h * 0.62]], n);
    glow.ink = dim; glow.lathe([[r, y + h * 0.62], [r - 0.12 - tilt, y + h]], n);
  };
  for (let k = 0; k < 5; k++) ring(1.28 - 0.035 * k * k, Y + 0.72 + k * 0.27, 0.27, 0.03 + k * 0.04); // above: throwing the light down and out
  for (let k = 0; k < 4; k++) ring(1.28 - 0.04 * k * k, Y - 0.99 - k * 0.27, 0.27, -0.02 * k);
  glow.ink = tint(bright, 0.5); glow.lathe([[1.24, Y - 0.72], [1.33, Y], [1.24, Y + 0.72]], n);
  const eye = (r0, r1, z0, z1, c) => { glow.ink = c; for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, b = ((i + 1) / 20) * TAU, q = (t, r, z) => [Math.cos(t) * r, Y + Math.sin(t) * r, -z]; glow.quad(q(b, r0, z0), q(a, r0, z0), q(a, r1, z1), q(b, r1, z1)); } };
  eye(0, 0.34, 1.62, 1.56, tint(bright, 1.25)); eye(0.34, 0.4, 1.56, 1.46, dim); eye(0.4, 0.62, 1.5, 1.45, bright); eye(0.62, 0.68, 1.45, 1.36, dim); eye(0.68, 0.88, 1.4, 1.34, bright);

  brass.ink = INK.brass;
  for (const [y, r] of [[Y - 0.71, 1.34], [Y + 0.71, 1.34], [Y - 2.02, 1.06], [Y + 2.05, 0.7]]) for (let i = 0; i < 16; i++) brass.rope(polar((i / 16) * TAU, r, y), polar(((i + 1) / 16) * TAU, r, y), 0.045);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, p = [[1.06, -2.02], [1.36, -0.71], [1.4, 0], [1.36, 0.71], [0.7, 2.05]].map(([r, y]) => polar(a, r, Y + y)); for (let k = 0; k < 4; k++) brass.rope(p[k], p[k + 1], 0.045); }
  for (let i = 0; i < 20; i++) { const q = (t) => [Math.cos(t) * 0.94, Y + Math.sin(t) * 0.94, -1.38]; brass.rope(q((i / 20) * TAU), q(((i + 1) / 20) * TAU), 0.05); }
  brass.lathe([[0.9, Y - 2.16], [1.12, Y - 2.1], [1.12, Y - 2.02], [0, Y - 2.0]], 16);
  // The pedestal it floats on, with the clockwork inside. This does not turn.
  m.ink = INK.doorGreen; m.lathe([[0.72, FLOOR + 0.02], [0.66, FLOOR + 0.3], [0.5, FLOOR + 0.42], [0.5, Y - 2.5], [0.95, Y - 2.3], [0.95, Y - 2.17], [0, Y - 2.17]], 12);
  m.ink = INK.brass; m.box(0, FLOOR + 0.7, 0.5, 0.42, 0.5, 0.14);
}

// The keeper, coat buttoned up, one hand on the rail, looking out over the side the camera is usually on.
export function keeper(m, bearing) {
  const p = polar(bearing, RAIL - 0.52, FLOOR + 0.02);
  m.at(p[0], p[1], p[2], { ry: -bearing }, () => { // facing -Z, outward
    m.ink = INK.black; for (const s of [-1, 1]) m.box(0.12 * s, 0, -0.03, 0.16, 0.16, 0.34, { top: [0.9, 0.8] });
    m.ink = tint(INK.coat, 0.7); m.box(0, 0.12, 0, 0.42, 0.5, 0.3, { top: [1.05, 1.0], skip: 'b' });
    m.ink = INK.coat;
    m.lathe([[0.33, 0.42], [0.29, 0.95], [0.32, 1.36], [0.2, 1.52], [0.1, 1.56]], 8, { round: false });
    m.ink = INK.brass; for (const y of [0.85, 1.05, 1.25]) for (const s of [-1, 1]) m.box(0.09 * s, y, -0.3, 0.05, 0.05, 0.06);
    m.ink = INK.skin; m.box(0, 1.52, -0.02, 0.24, 0.27, 0.25);
    m.ink = INK.gull; m.box(0, 1.5, -0.12, 0.2, 0.12, 0.1, { top: [0.8, 1] }); // whiskers
    m.ink = INK.black; m.box(0, 1.74, -0.17, 0.27, 0.03, 0.2); m.lathe([[0.16, 1.74], [0.21, 1.84], [0.19, 1.9], [0, 1.92]], 8, { round: false });
    m.ink = INK.coat;
    m.beam([0.28, 1.36, 0], [0.42, 1.08, -0.18], 0.15); m.beam([0.42, 1.08, -0.18], [0.36, 1.16, -0.46], 0.13);
    m.beam([-0.28, 1.36, 0], [-0.36, 0.92, 0.04], 0.15); m.beam([-0.36, 0.92, 0.04], [-0.33, 0.68, -0.08], 0.13);
    m.ink = INK.skin; m.box(0.36, 1.13, -0.5, 0.11, 0.1, 0.13); m.box(-0.33, 0.56, -0.1, 0.1, 0.13, 0.12);
  });
  return p;
}
