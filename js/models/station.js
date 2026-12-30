// The keepers' station on Merrow Rock: three men's house, yard, stores, and the gear for getting ashore.
// Everything is placed by sim position (x east, y north) and stands on whatever the rock is there.
import { add, bare, mix, tint } from './kit.js';
import { INK } from './palette.js';
import { PADS, ground } from './merrow.js';
import { house, onFace, opening, pitched, wall, walls } from './houses.js';
import { barrel, boat, lantern } from './fittings.js';
import { gull } from './figures.js';
import { DOOR, girth } from './tower.js';
import { lerp } from '../core/math.js';

const YARD = PADS.yard.h, LEE = PADS.lee.h;
// Work at a sim position with local -Z turned to a compass bearing. h: height, if not the ground's own.
const place = (m, x, y, bearing, fn, h = ground(x, y)) => m.at(x, h, -y, { ry: -bearing }, fn);
const foot = (x, y, lift = 0) => [x, ground(x, y) + lift, -y];

export function station(m) {
  const lights = [], smoke = dwelling(m, lights);
  yard(m);
  stair(m);
  leeSide(m);
  boats(m);
  landing(m, lights);
  stores(m);
  handrail(m);
  for (const [x, y, h, b] of [[-1.1, -8.6, 9.0, 2], [2.4, -8.6, 9.0, 3.6], [11.32, 10.98, 1.64, 0.8], [-9.6, 2.6, ground(-9.6, 2.6), 5], [-8.2, 6.9, ground(-8.2, 6.9), 5.6]]) gull(m, x, h, -y, -b, 0.42);
  return { lights, smoke };
}

function dwelling(m, lights) {
  const o = { bars: 1, lights };
  return place(m, 1.0, -8.55, Math.PI, () => {
    const smoke = house(m, {
      w: 5.7, d: 3.1, h: 2.25, rise: 1.5, base: 1.4, plinth: INK.graniteDark, roof: { cols: 11, rows: 5 },
      openings: [
        ['n', -1.75, 0.85, 0.72, 1.0, o], ['n', 1.75, 0.85, 0.72, 1.0, o], ['s', -1.6, 0.95, 0.6, 0.8, { ...o, lit: false }], ['s', 1.5, 0.95, 0.6, 0.8, o],
        ['w', 0, 2.35, 0.55, 0.75, o], ['w', -0.6, 0.85, 0.6, 0.95, { ...o, lit: false }], ['e', 0, 2.35, 0.55, 0.75, { ...o, lit: false }],
      ],
      stack: { pots: 3, h: 1.0 },
    });
    m.at(0, 0, -1.95, { ry: Math.PI / 2 }, () => house(m, { // the porch, to take the edge off the wind
      w: 0.95, d: 1.35, h: 1.75, rise: 0.62, base: 1.4, roof: { cols: 2, rows: 2, eave: 0.14 }, chimneys: [], openings: [['e', 0, 0.1, 0.8, 1.55, { door: true, lit: true }]],
    }));
    barrel(m, -3.1, 0, -1.2, { r: 0.3, h: 0.85, ink: INK.plankDark }); // rainwater
    return smoke[1];
  }, YARD);
}

function yard(m) {
  const P = [[3.9, -9.95], [5.5, -9.55], [6.65, -8.1], [6.95, -6.4], [6.55, -4.9]], front = [[-2.1, -10.2], [-1.5, -11.15], [0.35, -11.75], [2.7, -11.7], [4.4, -10.95], [5.5, -9.55]];
  const at = ([x, y]) => [x, YARD, -y];
  m.ink = tint(INK.granite, 0.86); // flagged from wall to wall
  const slab = [...front.slice(0, 5), ...P.slice(1), [4.6, -3.9], [3.1, -5.0], [3.0, -7.0], [-1.9, -7.0]].map(([x, y]) => [x, YARD + 0.05, -y]), mid = [3.6, YARD + 0.05, 8.6];
  slab.forEach((p, i) => { const q = slab[(i + 1) % slab.length], h = mix(p, q, 0.5); m.tri(mid, p, h); m.tri(mid, h, q); });
  wall(m, P.slice(1).map(at), { h: 0.95, deep: 2.6 });
  wall(m, front.map(at), { h: 0.72, deep: 2.6 });
  m.ink = INK.granite; m.box(6.55, YARD - 0.4, 4.9, 0.55, 1.65, 0.55); m.box(6.55, YARD + 1.25, 4.9, 0.68, 0.16, 0.68, { top: [0.5, 0.5] }); // gate pier

  // Washing, because three men still have to have clean shirts.
  const a = [4.35, YARD, 9.35], b = [6.0, YARD, 6.35], line = (t, y = 0) => { const p = mix(a, b, t); return [p[0], YARD + 1.95 - 0.5 * t * (1 - t) - y, p[2]]; };
  m.ink = INK.plankDark; for (const p of [a, b]) m.tube([p, add(p, [0, 2.0, 0])], 0.06, 4);
  m.ink = INK.hemp; for (let i = 0; i < 4; i++) m.rope(line(i / 4), line((i + 1) / 4), 0.03);
  const hang = (t0, t1, drop, c, waist = 1) => m.cloth([3, 2, 1, 0].map((i) => [0, 0.5, 1].map((u) => { const k = i / 3; return add(line(lerp(t0, t1, 0.5 + (u - 0.5) * lerp(1, waist, k)), drop * k), [0.1 * Math.sin(u * 5 + i), 0, 0.07 * Math.sin(u * 4 + i * 2)]); })), { flutter: (i) => (3 - i) / 3 * 0.55, inkOf: () => c });
  hang(0.08, 0.38, 1.25, INK.linen); hang(0.45, 0.6, 0.8, INK.wool, 0.7); hang(0.66, 0.86, 0.95, tint(INK.linen, 0.86), 0.8);
}

// The way up to the door: a flight of solid stone between iron rails.
function stair(m) {
  place(m, 0, 0, DOOR.bearing, () => {
    const top = DOOR.sill + 0.02, near = girth(DOOR.sill) - 0.45, n = 10, rise = (top - YARD - 0.05) / n, run = 0.35, w = 0.85;
    m.ink = INK.granite; m.box(0, YARD - 0.4, -near - 0.6, w * 2, top - YARD + 0.4, 1.2, { skip: 'b' });
    for (let i = 1; i < n; i++) { m.ink = tint(INK.granite, 0.92 + 0.1 * (i % 2)); m.box(0, YARD - 0.4, -near - 1.2 - (i - 0.5) * run, w * 2, 0.4 + (n - i) * rise + 0.05, run, { skip: 'bs' }); }
    m.ink = { ...INK.iron, snow: 0.3 };
    for (const s of [-1, 1]) {
      const P = [[s * (w - 0.08), top, -near - 0.3], [s * (w - 0.08), top, -near - 1.15], [s * (w - 0.08), YARD + 0.1, -near - 1.15 - (n - 1) * run]];
      const up = (p) => add(p, [0, 1.05, 0]);
      m.tube([up(P[0]), up(P[1]), up(P[2])], 0.05, 4);
      for (const p of [P[0], P[1], mix(P[1], P[2], 0.33), mix(P[1], P[2], 0.66), P[2]]) m.rope(p, up(p), 0.04);
    }
  }, 0);
}

// Out of the wind, east of the tower. Two graves are left to the snow; somebody has swept the third.
function leeSide(m) {
  const stone = (y, high, c, swept) => place(m, 6.75, y, Math.PI / 2, () => {
    m.ink = c; m.box(0, -0.2, 0, 0.56, high, 0.14, { top: [0.96, 1], skip: 'b' });
    if (!swept) { m.box(0, high - 0.2, 0, 0.54, 0.12, 0.13, { top: [0.4, 1], skip: 'b' }); }
    m.ink = swept ? bare(tint(INK.turf, 1.15)) : INK.turf; m.box(0, -0.1, -0.85, 0.66, 0.3, 1.35, { top: [0.72, 0.86], skip: 'b' });
    if (swept) { m.ink = bare(tint(INK.granite, 0.75)); m.quad([-0.62, 0.05, -0.05], [0.62, 0.05, -0.05], [0.66, 0.05, -1.75], [-0.66, 0.05, -1.75]); }
  });
  stone(-0.75, 1.05, INK.granite, false); stone(0.45, 1.0, INK.graniteDark, false); stone(1.65, 0.8, INK.plank, true);
  const W = [[6.5, 2.4], [7.6, 2.4], [8.5, 1.95]].map(([x, y]) => [x, LEE, -y]);
  wall(m, W, { h: 0.85, deep: 1.7 });
  const b = [7.6, LEE + 0.05, -2.0]; // the broom, still leaning there
  m.ink = INK.plank; m.rope(add(b, [0, 0.25, 0]), add(b, [0.12, 1.5, -0.3]), 0.035); m.ink = INK.varnish; m.at(...b, { ry: 0.3, rx: -0.2 }, () => m.box(0, 0, 0, 0.36, 0.3, 0.1, { top: [0.5, 0.8] }));
}

function boats(m) {
  // Boat shed: tarred boards, both leaves shut.
  const face = 2.02;
  m.at(6.15, ground(6.15, 6.05), -6.05, { ry: Math.PI / 2 - face }, () => {
    const w = 3.5, d = 2.5, h = 1.75, rise = 1.1;
    walls(m, w, d, h, rise, { ink: tint(INK.tar, 1.5), base: 0.8, plinth: INK.graniteDark });
    pitched(m, w, d, h, rise, { ink: INK.slate, skew: null, cols: 6, rows: 3, over: 0.2 });
    onFace(m, 'e', w, d, () => {
      m.ink = INK.paintWhite; m.box(0, 1.76, 0, 1.95, 0.1, 0.12, { skip: 'n' }); for (const s of [-1, 1]) m.box(s * 0.93, 0, 0, 0.1, 1.76, 0.12, { skip: 'nb' });
      for (const s of [-1, 1]) { m.ink = tint(INK.doorGreen, s < 0 ? 1.7 : 1.5); m.box(s * 0.44, 0.04, 0.0, 0.85, 1.7, 0.08, { skip: 'nb' }); m.ink = INK.iron; for (const y of [0.35, 1.3]) m.quad([s * 0.5 - 0.33, y, 0.065], [s * 0.5 + 0.33, y, 0.065], [s * 0.5 + 0.33, y + 0.08, 0.065], [s * 0.5 - 0.33, y + 0.08, 0.065]); }
      opening(m, 0, 2.05, 0.4, 0.4, { lit: false, margin: null });
    });
  });
  // Chocks for two boats. One boat.
  const chock = (x, y, b) => place(m, x, y, b, () => { m.ink = INK.plankDark; for (const z of [-0.7, 0.7]) { m.box(0, -0.05, z, 1.0, 0.24, 0.18, { skip: 'b' }); for (const s of [-1, 1]) m.box(s * 0.36, 0.19, z, 0.2, 0.2, 0.16, { top: [0.5, 1], skip: 'b' }); } });
  chock(9.15, 3.9, 2.45); chock(8.9, 5.55, 2.2);
  place(m, 9.15, 3.9, 2.45, () => boat(m, 0, 0.16, 0, { l: 2.7, b: 1.05, h: 0.5, paint: INK.paintWhite, strake: INK.hullGreen, inside: INK.plank, stations: 7, square: true }));

  // The derrick that lands stores, boats and keepers.
  const at = foot(10.2, 6.4), head = add(at, [0, 4.3, 0]), jib = add(at, [2.0, 4.5, -2.7]);
  m.ink = INK.graniteDark; m.box(at[0], at[1] - 0.6, at[2], 0.95, 0.85, 0.95, { top: [0.9, 0.9], skip: 'b' });
  m.ink = tint(INK.redLead, 0.9); m.tube([at, head], [0.17, 0.12], 6); m.tube([add(at, [0.1, 0.55, -0.12]), jib], [0.13, 0.09], 5);
  m.ink = INK.iron; m.rope(head, jib, 0.035); m.rope(jib, add(jib, [0, -2.5, 0]), 0.03); m.tube([add(jib, [0, -2.45, 0]), add(jib, [0.02, -2.85, 0]), add(jib, [0.16, -2.95, 0]), add(jib, [0.22, -2.78, 0])], 0.05, 4);
  m.box(at[0] - 0.1, at[1] + 0.55, at[2] + 0.28, 0.5, 0.4, 0.34); m.tube([add(at, [-0.55, 0.75, 0.3]), add(at, [0.5, 0.75, 0.3])], 0.13, 6);
  m.ink = INK.hemp; for (const [x, y] of [[7.8, 7.7], [10.6, 4.0]]) m.rope(head, foot(x, y), 0.03);
}

function landing(m, lights) {
  // Steps down from the shelf, then a short stone jetty with a light at its head.
  const a = [8.5, 6.75], b = [9.85, 8.75], h0 = PADS.boats.h + 0.02, deck = 1.2, n = 11, dir = Math.atan2(b[0] - a[0], b[1] - a[1]), run = Math.hypot(b[0] - a[0], b[1] - a[1]) / n;
  place(m, ...a, dir, () => {
    for (let i = 0; i < n; i++) { m.ink = tint(INK.granite, 0.82 + 0.1 * (i % 2)); const y = lerp(h0, deck, (i + 0.5) / n); m.box(0, -2.4, -(i + 0.5) * run, 1.25, y + 2.4, run, { skip: i ? 'bs' : 'b' }); }
    m.ink = INK.iron; const p = (t, s) => [s * 0.58, lerp(h0, deck, t), -t * n * run];
    for (const s of [-1, 1]) { for (const t of [0, 0.34, 0.67, 1]) m.rope(p(t, s), add(p(t, s), [0, 1, 0]), 0.045); m.tube([0, 0.34, 0.67, 1].map((t) => add(p(t, s), [0, 1, 0])), 0.04, 3, { caps: false }); }
  }, 0);
  place(m, 9.6, 8.45, 0.8, () => {
    const l = 5.2, w = 1.9;
    for (let i = 0; i < 4; i++) { m.ink = tint(INK.granite, 0.8 + 0.12 * (i % 2)); m.box(0, -3, -(i + 0.5) * (l / 4), w - 0.02 * (i % 2), 3 + deck, l / 4, { skip: i ? 'b' : 'b', top: [0.92, 1] }); }
    m.ink = INK.plankDark; for (const s of [-1, 1]) for (const z of [0.9, 2.4, 3.9, 5.0]) m.box(s * (w / 2 + 0.03), -1.2, -z, 0.2, 2.6, 0.22); // fenders
    m.ink = INK.black; for (const [x, z] of [[-0.62, 3.0], [0.62, 4.7]]) { m.box(x, deck, -z, 0.24, 0.34, 0.24, { top: [0.8, 0.8], skip: 'b' }); m.box(x, deck + 0.34, -z, 0.34, 0.1, 0.34); }
    m.ink = INK.iron; for (const x of [0.18, 0.62]) m.rope([x, -1.4, -l - 0.12], [x, deck + 0.35, -l - 0.05], 0.045); for (let i = 0; i < 6; i++) m.rope([0.18, -1.0 + i * 0.4, -l - 0.1], [0.62, -1.0 + i * 0.4, -l - 0.1], 0.03); // ladder
    m.tube([[-0.68, deck, -4.75], [-0.68, deck + 2.3, -4.75], [-0.5, deck + 2.6, -4.85]], 0.055, 4);
    lights.push(lantern(m, -0.42, deck + 2.42, -4.88, 1.7));
    m.ink = INK.hemp; m.lathe([[0.34, deck + 0.01], [0.36, deck + 0.14], [0.2, deck + 0.18], [0.18, deck + 0.05]], 9, { round: false, x: 0.45, z: -2.0 }); // a good coil of rope
    barrel(m, -0.5, deck, -1.5, { r: 0.24, h: 0.56 });
  }, 0);
  // The landing bell.
  place(m, 7.6, 8.1, 0.8, () => {
    m.ink = INK.plankDark; for (const s of [-1, 1]) m.box(s * 0.42, -0.4, 0, 0.13, 2.1, 0.13); m.box(0, 1.62, 0, 1.15, 0.13, 0.16);
    m.ink = INK.slate; for (const s of [-1, 1]) m.beam([-0.65, 1.9, s * 0.18], [0.65, 1.9, s * 0.18], 0.46, 0.05, [0, 0.8, 0.6 * s]);
    m.ink = INK.brass; m.lathe([[0.3, 1.0], [0.24, 1.12], [0.17, 1.4], [0.08, 1.54], [0, 1.58]], 9); m.lathe([[0, 1.04], [0.28, 1.0]], 9);
  });
}

function stores(m) {
  place(m, -6.25, 4.35, 3.5, () => { // paraffin, kept well away from the kitchen
    house(m, { w: 2.9, d: 2.2, h: 1.75, rise: 1.05, base: 1.2, ink: tint(INK.granite, 0.9), roof: { cols: 6, rows: 3 }, chimneys: [], openings: [['n', -0.5, 0.05, 0.8, 1.45, { door: true, lit: false, leaf: tint(INK.redLead, 0.8) }], ['n', 0.85, 0.8, 0.45, 0.55, { lit: false }], ['w', 0, 0.8, 0.5, 0.6, { lit: false }]] });
    for (const [x, z] of [[1.0, -1.45], [1.45, -1.5], [1.2, -1.85]]) barrel(m, x, 0, z, { r: 0.24, h: 0.62, ink: tint(INK.rust, 0.9) });
  });
  // The fog horn: air tank, pipe, and the trumpet looking north-west.
  place(m, -8.35, 5.0, 5.35, () => {
    m.ink = INK.iron; m.box(0, 0, 0.15, 0.7, 0.55, 0.7, { top: [0.7, 0.7], skip: 'b' }); m.tube([[0, 0.4, 0.15], [0, 1.05, 0.15]], 0.12, 6);
    m.ink = INK.black; m.tube([[0, 1.05, 0.7], [0, 1.1, 0.1], [0, 1.18, -0.7], [0, 1.26, -1.2], [0, 1.3, -1.42]], [0.09, 0.12, 0.2, 0.36, 0.56], 10, { caps: false });
    m.ink = tint(INK.redLead, 0.8); m.at(0, 1.3, -1.42, { rx: -1.39 }, () => m.lathe([[0.56, 0], [0.33, -0.22], [0, -0.7]], 10, { round: false })); // the inside of the bell
    m.ink = tint(INK.doorGreen, 1.3); m.tube([[0.75, 0.42, -0.5], [0.75, 0.42, 1.0]], 0.36, 9); m.ink = INK.iron; m.tube([[0.75, 0.75, 0.7], [0.4, 1.05, 0.8], [0, 1.05, 0.68]], 0.05, 4);
  });
  // Flagstaff, with a yard for signals.
  const f = foot(-6.3, -0.9), up = (y, x = 0, z = 0) => add(f, [x, y, z]);
  m.ink = INK.granite; m.box(f[0], f[1] - 0.3, f[2], 0.8, 0.6, 0.8, { top: [0.85, 0.85], skip: 'b' });
  m.ink = INK.paintWhite; m.tube([up(0), up(5.2), up(9.4)], [0.12, 0.1, 0.05], 6); m.tube([up(6.3, -1.25, 0.9), up(6.3, 1.25, -0.9)], [0.05, 0.05], 4); m.box(f[0], f[1] + 9.4, f[2], 0.16, 0.12, 0.16);
  m.ink = INK.hemp; for (const [x, y] of [[-6.6, -2.6], [-7.3, 0.8], [-5.0, -2.4]]) m.rope(up(6.2), foot(x, y), 0.03);
  for (const s of [-1, 1]) m.rope(up(6.25, 1.15 * s, -0.83 * s), up(0.6, 0.12 * s, -0.09 * s), 0.02);
}

// An iron rail to hold on to all the way from the yard gate to the head of the landing steps.
function handrail(m) {
  const way = [[7.0, -4.4, LEE], [7.4, -3.1, LEE], [7.5, -1.9, LEE], [7.6, -1.0, LEE], [8.5, -0.2, LEE], [8.35, 0.9, LEE], [8.6, 1.9, LEE], [9.5, 2.9], [10.5, 3.7], [10.5, 5.2]], P = way.map(([x, y, h = ground(x, y)]) => [x, h, -y]);
  m.ink = { ...INK.iron, snow: 0.3 };
  P.forEach((p, i) => { m.rope(add(p, [0, -0.4, 0]), add(p, [0, 1.02, 0]), 0.045); if (i) for (const h of [1.0, 0.55]) m.rope(add(P[i - 1], [0, h, 0]), add(p, [0, h, 0]), 0.035); });
  m.ink = tint(INK.granite, 1.05); // stepping stones, a little proud of the grass
  for (const [x, y, b] of [[5.9, -4.2, 0.2], [5.95, -3.2, 0.1], [5.95, -2.2, 0], [5.9, -1.2, -0.1], [5.85, -0.2, 0.1], [5.8, 0.8, 0], [5.6, 1.8, -0.2], [5.45, 2.9, 0], [5.6, 4.0, 0.4], [7.9, 4.6, 1.4], [7.0, 4.3, 1.3], [8.6, 6.2, 0.4]]) place(m, x, y, b, () => m.box(0, -0.2, 0, 0.82, 0.27, 0.7, { top: [0.94, 0.94], skip: 'b' }));
}
