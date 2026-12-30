// Square-rigged ships: the brig, the whaler, and the Annet Grey.
import { add, ink, mix, tint } from './kit.js';
import { INK } from './palette.js';
import { Hull } from './hull.js';
import { ROPE, STAY, gaffRig, jib, mast, shrouds, slack, spar, square, stay } from './rig.js';
import { anchor, barrel, boat, capstan, companion, davits, hatch, lantern, skylight, wheel } from './fittings.js';
import { coat, hand } from './figures.js';
import { hash2 } from '../core/math.js';

// One mast with its yards, sails, top and standing rigging. `sails` run from the course upward: { y, drop, head, foot, set }.
function squareMast(m, hull, { z, top, r = 0.17, rake = 0.03, sails, yaw = 0.3, canvas, rags = null, feet, rungs = 4, rope = INK.hemp, wood = INK.spar, doubling = INK.paintWhite, roll = () => 0 }) {
  const M = mast(m, { z, foot: hull.deck(z), top, r, rake, split: 0.5, ink: wood, pole: doubling });
  m.ink = doubling === INK.paintWhite ? INK.black : wood;
  m.box(0, M.joint - 0.34, M.at(M.joint)[2] - 0.02, 1.05, 0.07, 0.72, { top: [1.12, 1.1] }); // the top
  const cast = m.cast;
  sails.forEach((s, i) => {
    m.cast = 0.3;
    square(m, { z: M.at(s.y)[2] - r - 0.1, yaw, bag: 0.1 * s.head, r: 0.1 - i * 0.012, ink: tint(canvas, 1 + i * 0.03), nv: i > 1 ? 2 : 4, rags: rags && rags(i + z), yard: rags ? wood : INK.sparDark, reef: i < 2 ? [0.8] : [], roll: roll(i, z), ...s });
  });
  m.cast = 0.15;
  if (feet) shrouds(m, hull, M.at(M.joint - 0.36), feet, { rungs, ink: rope });
  m.both(() => { stay(m, [0.48, M.joint - 0.3, M.at(M.joint)[2] + 0.05], M.at(top * 0.8), ROPE + 0.008, rope); stay(m, [0.48, M.joint - 0.3, M.at(M.joint)[2] + 0.28], M.at(top * 0.8), ROPE + 0.008, rope); });
  // Lifts: a shallow tent of rope over the course and topsail yards.
  for (const s of sails.slice(0, 2)) for (const e of [-1, 1]) stay(m, [Math.cos(yaw) * e * (s.head / 2 + 0.2), s.y, M.at(s.y)[2] - 0.2 - Math.sin(yaw) * e * (s.head / 2 + 0.2)], M.at(s.y + 1.25), ROPE, rope);
  m.cast = cast;
  return M;
}

const STATIONS = [0, 0.05, 0.13, 0.25, 0.4, 0.57, 0.73, 0.87, 0.955, 1];
const plan = {
  brig: { rail: [0.06, 0.74, 0.95, 1, 1, 0.98, 0.92, 0.78], water: [0.02, 0.56, 0.88, 0.98, 1, 0.94, 0.7, 0.18], floor: [0, 0.24, 0.55, 0.68, 0.66, 0.5, 0.22, 0.04] },
  whaler: { rail: [0.07, 0.8, 0.98, 1, 1, 0.99, 0.95, 0.82], water: [0.03, 0.66, 0.93, 1, 1, 0.95, 0.74, 0.24], floor: [0, 0.32, 0.62, 0.72, 0.7, 0.56, 0.26, 0.05] },
};

// Head gear: bowsprit, jibboom, dolphin striker, and three jibs.
function headGear(m, hull, M, { lee, canvas, rope = INK.hemp, wood = INK.spar, jibs = 3, rags = null, reach = 3.9 }) {
  const root = [0, hull.sheer(0.08) - 0.02, -hull.half + 1.1], cap = [0, hull.sheer(0) + 0.72, -hull.half - 1.3], end = [0, hull.sheer(0) + 1.55, -hull.half - reach];
  spar(m, root, cap, 0.17, 0.13, wood); spar(m, add(mix(root, cap, 0.62), [0, 0.13, 0]), end, 0.095, 0.05, wood);
  const strike = add(cap, [0, -0.85, 0.05]);
  spar(m, cap, strike, 0.05, 0.04, wood);
  m.cast = 0.15;
  stay(m, end, strike, ROPE, rope); stay(m, strike, [0, 0.55, -hull.half + 0.25], ROPE, rope);
  const tops = [M.at(M.joint + 0.1), M.at(M.top * 0.76), M.at(M.top * 0.9)], tacks = [mix(root, cap, 0.95), mix(cap, end, 0.5), end];
  for (let i = 0; i < 3; i++) stay(m, add(tacks[i], [0, 0.08, 0]), tops[i], STAY, rope);
  m.cast = 0.3;
  for (let i = 0; i < jibs; i++) {
    const tack = add(mix(tacks[i], tops[i], 0.04), [0, 0.06, 0]), head = mix(tacks[i], tops[i], 0.86);
    const clew = [(0.95 + i * 0.12) * lee, hull.sheer(0) + 0.35 + i * 0.5, -hull.half + 1.25 - i * 0.95];
    jib(m, tack, head, clew, { side: [lee, 0, 0], ink: tint(canvas, 1 + i * 0.03), nu: rags ? 5 : 3, nv: 3, rags: rags && rags(i + 40) });
  }
  m.cast = 1;
}

// White band and black painted ports, as if she carried guns.
function paintedPorts(m, hull, t0, t1, n, f0, f1, dark = INK.black) {
  m.both(() => { m.ink = dark; for (let i = 0; i < n; i++) hull.patch(m, t0 + ((t1 - t0) * (i + 0.5)) / n, (f0 + f1) / 2, 0.34, (f1 - f0) * 1.42 * 0.98, 0.03); });
}

export function brig(m, T, r, ghost = false) {
  const side = ghost ? ink('#3c4a47', 0.1, 0, 0, 0.22) : r.pick([INK.hullBlack, INK.hullBlack, INK.hullGreen, INK.hullBrown]);
  const band = ghost ? ink('#6e7d76', 0.1, 0, 0, 0.2) : r.pick([INK.paintWhite, INK.paintWhite, INK.ochre]);
  const under = ghost ? ink('#33433c', 0.1, 0, 0, 0.3) : INK.coppered, wood = ghost ? ink('#6c756c', 0.1, 0, 0, 0.15) : INK.spar, rope = ghost ? ink('#4d5a55', 0.1, 0) : INK.hemp;
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [2.25, 1.75, 1.45, 1.35, 1.4, 1.75], bulwark: 0.42, stations: STATIONS, ...plan.brig,
    stem: [1.2, 0.35, 0], stern: [1.0, 0.75, 0], flare: 1.4, tumble: 0.06, thick: 0.13,
    bands: [[0.13, under], [0.54, side], [0.82, band], [1, side]],
    under, cap: ghost ? tint(wood, 0.9) : INK.varnish, inner: ghost ? tint(side, 1.1) : r.pick([INK.hullGreen, INK.paintWhite, INK.buff]), planks: ghost ? ink('#7c877e', 0.1, 0, 0, 0.2) : INK.deck, transom: side,
  }).build(m);
  hull.rudder(m, { top: 0.6, width: 0.62, paint: under });
  if (!ghost) paintedPorts(m, hull, 0.13, 0.9, 9, 0.54, 0.82);
  else paintedPorts(m, hull, 0.13, 0.9, 9, 0.54, 0.82, tint(side, 0.45));
  // Beakhead: knee, scroll and trailboards.
  m.ink = side; m.beam([0, hull.sheer(0) * 0.62, -hull.half + 0.12], [0, hull.sheer(0) + 0.28, -hull.half - 0.62], 0.12, 0.5, [0, 0, 1]);
  m.ink = ghost ? band : INK.paintWhite; m.box(0, hull.sheer(0) + 0.1, -hull.half - 0.68, 0.17, 0.46, 0.18, { top: [0.6, 0.6] });
  // Stern windows: a lit cabin.
  const zs = hull.half + 0.02, ports = [];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.52, y = hull.sheer(1) * 0.62;
    m.ink = band; m.box(x, y - 0.06, zs, 0.38, 0.44, 0.05);
    m.ink = ghost ? INK.windowDark : INK.window; m.quad([x - 0.13, y, zs + 0.035], [x + 0.13, y, zs + 0.035], [x + 0.13, y + 0.31, zs + 0.035], [x - 0.13, y + 0.31, zs + 0.035]);
  }
  if (!ghost) ports.push([0, hull.sheer(1) * 0.7, zs + 0.2]);

  const lee = r.sign(), yaw = 0.3 * lee, canvas = ghost ? INK.ghostSail : r.pick([INK.canvas, INK.canvas, INK.canvasOld]);
  const rags = ghost ? (k) => (a, b) => hash2(Math.round(k * 10) + a * 13, b, m.seed + 3) : null;
  const extra = ghost ? { rags, rope, wood, doubling: wood, roll: (i, z) => (hash2(i, Math.round(z), 5) - 0.5) * 0.14 } : {};
  const S = (y, drop, head, foot) => ({ y, drop, head, foot, nu: ghost ? 7 : 4 });
  const F = squareMast(m, hull, { z: -3.05, top: T.mast - 0.7, yaw, canvas, feet: [-3.05, -2.65, -2.25], ...extra, sails: [S(5.35, 2.75, 5.6, 5.3), S(8.0, 2.4, 4.4, 5.3), S(10.0, 1.8, 3.4, 4.2), S(11.45, 1.3, 2.5, 3.2)] });
  const N = squareMast(m, hull, { z: 1.75, top: T.mast, yaw, canvas, feet: [1.75, 2.2, 2.65], ...extra, sails: [S(5.75, 2.9, 5.8, 5.5), S(8.5, 2.5, 4.6, 5.5), S(10.65, 1.95, 3.6, 4.4), S(12.2, 1.4, 2.6, 3.4)] });
  headGear(m, hull, F, { lee, canvas, rope, wood, rags });
  m.cast = 0.3;
  const drive = gaffRig(m, N, { y0: 2.75, y1: 5.2, boom: 4.5, gaff: 3.0, out: 0.42 * lee, ink: tint(canvas, 0.96), nu: ghost ? 6 : 5, nv: 4, reef: [], bag: 0.4, r: 0.085, wood, rags: rags && rags(77) });
  m.cast = 0.15;
  stay(m, N.at(N.joint), [0, hull.sheer(0.3), -2.9], STAY, rope); stay(m, N.at(T.mast * 0.8), F.at(F.joint), STAY, rope); stay(m, N.at(T.mast - 0.3), F.at(T.mast * 0.8), ROPE, rope);
  m.both(() => stay(m, N.at(T.mast - 0.3), [hull.wide(0.78, 1), hull.sheer(0.78), 3.4], ROPE, rope));
  m.cast = 1;

  hatch(m, 0, hull.deck(-0.9), -0.95, 1.3, 1.1, ghost ? { cover: under, coaming: wood } : {});
  if (ghost) crewOfTheAnnetGrey(m, hull, lee);
  else {
    m.ink = INK.paintWhite; m.box(0, hull.deck(-1.9) - 0.05, 0.55, 1.35, 0.85, 1.15); // the galley, and a boat on its roof
    m.ink = INK.slate; m.box(0, hull.deck(0.55) + 0.8, 0.55, 1.5, 0.07, 1.3);
    m.ink = INK.black; m.box(0.46, hull.deck(0.55) + 0.87, 0.2, 0.13, 0.42, 0.13);
    m.ink = INK.window; const g = hull.deck(0.55); m.both(() => m.quad([0.69, g + 0.32, 0.72], [0.69, g + 0.32, 0.42], [0.69, g + 0.6, 0.42], [0.69, g + 0.6, 0.72]));
    boat(m, 0, g + 0.87, 0.6, { l: 1.9, b: 0.72, covered: r.chance(0.5), stations: 5 });
    ports.push(skylight(m, 0, hull.deck(3.6), 3.45, { w: 0.75, d: 1.0 }));
    wheel(m, hull.deck(5.0), 4.75, 0.3);
    hand(m, 0, hull.deck(5.2), 5.2, { coat: INK.coat, arm: 2 });
    hand(m, 0.7 * lee, hull.deck(4.2), 4.3, { coat: INK.black, ry: 0.4 });
    hand(m, -0.6, hull.deck(-4.4), -4.4, { coat: coat(r), ry: 0.2 }); hand(m, 0.9 * lee, hull.deck(-1.6), -1.75, { coat: coat(r), ry: 1.6 * lee });
    for (let i = 0; i < 2; i++) barrel(m, -0.95 * lee, hull.deck(2.6), 2.35 + i * 0.36, { r: 0.15, h: 0.34 });
  }
  capstan(m, 0, hull.deck(-4.7), -4.75, 1.1);
  m.both(() => anchor(m, [hull.wide(0.08, 1) + 0.06, hull.sheer(0.08) + 0.12, hull.z(0.08, 1)], 1.2));
  slack(m, drive.end, [0.4 * lee, hull.sheer(0.98), 5.9], 0.06, ROPE, rope);
  const light = ghost ? F.at(F.joint + 0.5, 0.5) : lantern(m, 0, F.joint + 0.42, F.at(F.joint)[2] - 0.46, 1.4), aft = ghost ? null : lantern(m, 0, hull.sheer(1) + 0.5, 6.05, 1.2);
  if (aft) ports.push(aft);
  return { mast: light, flag: [0, T.mast + 0.35, N.at(T.mast)[2]], bow: [0, hull.sheer(0), -hull.half], stern: [0, hull.sheer(1), hull.half], ports };
}

// Nine at the rail. One of them puts up a hand, the way you do when you have only been gone for the afternoon.
function crewOfTheAnnetGrey(m, hull, lee) {
  const grey = ink('#7f8d86', 0, 0, 0, 0.2), s = -lee, at = [-4.3, -2.0, -1.3, -0.45, 0.25, 0.9, 3.2, 3.8];
  at.forEach((z, i) => hand(m, s * (hull.room(z) - 0.16), hull.deck(z), z, { h: i === 4 ? 0.6 : 0.7, coat: tint(grey, 0.75 + 0.08 * (i % 4)), hat: tint(grey, 0.5), ry: -s * Math.PI / 2 + (i % 3 - 1) * 0.25, arm: i === 3 ? 1 : 0 }));
  hand(m, 0, hull.deck(5.0), 5.0, { h: 0.7, coat: tint(grey, 0.7), hat: tint(grey, 0.5), arm: 2 });
}

// A Dundee whaler: bluff, white-booted, try-works smoking amidships, a barrel at the masthead for the lookout.
export function whaler(m, T, r) {
  const side = r.pick([INK.hullBlack, INK.hullBlack, INK.hullGreen]);
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [2.35, 1.85, 1.55, 1.45, 1.5, 1.8], bulwark: 0.4, stations: STATIONS, ...plan.whaler, stem: [0.9, 0.25, 0], stern: [0.9, 0.6, 0], tumble: 0.08, thick: 0.13,
    bands: [[0.14, INK.redLead], [0.78, side], [0.86, INK.paintWhite], [1, side]], cap: INK.paintWhite, inner: INK.buff, planks: INK.deckDark, transom: side,
  }).build(m);
  hull.rudder(m, { top: 0.6, width: 0.62 });
  const lee = r.sign(), yaw = 0.28 * lee, canvas = r.pick([INK.canvasOld, INK.canvas]);
  const S = (y, drop, head, foot, set = true) => ({ y, drop, head, foot, set, nu: 4 });
  const F = squareMast(m, hull, { z: -3.7, top: T.mast - 0.9, yaw, canvas, feet: [-3.7, -3.3, -2.95], sails: [S(4.9, 2.4, 5.4, 5.1), S(7.6, 2.4, 4.4, 5.1), S(9.7, 1.85, 3.4, 4.2)] });
  const N = squareMast(m, hull, { z: 0.5, top: T.mast, yaw, canvas, feet: [0.5, 0.9, 1.25], sails: [S(5.1, 2.5, 5.6, 5.3, false), S(8.0, 2.55, 4.6, 5.3), S(10.3, 2.0, 3.6, 4.4)] });
  const Z = mast(m, { z: 4.0, foot: hull.deck(4.0), top: 9.4, r: 0.12, rake: 0.05, split: 0.62 });
  headGear(m, hull, F, { lee, canvas, jibs: 2, reach: 3.3 });
  m.cast = 0.3;
  gaffRig(m, Z, { y0: 2.7, y1: 5.1, boom: 3.1, gaff: 2.4, out: 0.42 * lee, ink: canvas, nu: 4, nv: 4, reef: [], bag: 0.36, r: 0.08, topsail: tint(canvas, 1.04) });
  m.cast = 0.15;
  shrouds(m, hull, Z.at(5.6), [4.0, 4.4], { rungs: 0 });
  stay(m, N.at(N.joint), [0, hull.sheer(0.22), -3.55]); stay(m, N.at(T.mast * 0.8), F.at(F.joint)); stay(m, Z.at(Z.joint), [0, hull.deck(0.8) + 0.4, 0.75]); stay(m, Z.at(9.0), N.at(N.joint), ROPE);
  m.cast = 1;
  // Crow's nest.
  m.ink = INK.paintWhite; const nest = N.at(T.mast - 1.5, 0.12);
  m.lathe([[0, 0], [0.26, 0], [0.3, 0.3], [0.27, 0.62], [0.2, 0.62], [0, 0.5]].map(([a, b]) => [a, b + nest[1]]), 6, { round: false, z: nest[2] });
  hand(m, 0, nest[1] + 0.2, nest[2], { h: 0.62, coat: INK.oilskin });

  // Try-works: brick furnace, two iron pots, twin flues.
  const y = hull.deck(-1.6);
  m.ink = INK.brick; m.box(0, y - 0.05, -1.55, 1.5, 0.72, 1.15);
  m.ink = tint(INK.brick, 0.7); m.box(0, y + 0.67, -1.55, 1.62, 0.07, 1.25);
  m.both(() => { m.ink = INK.iron; m.lathe([[0.3, 0], [0.34, 0.16], [0.28, 0.16], [0, 0.04]].map(([a, b]) => [a, b + y + 0.74]), 7, { round: false, x: 0.38, z: -1.42 }); m.ink = INK.brick; m.box(0.3, y + 0.74, -1.98, 0.26, 0.5, 0.24); });
  m.ink = INK.ember; m.both(() => m.quad([0.24, y + 0.1, -0.968], [0.54, y + 0.1, -0.968], [0.54, y + 0.36, -0.968], [0.24, y + 0.36, -0.968]));
  // Whaleboats: white, sharp at both ends, and all but one laid up under canvas for the winter.
  for (const [s, z] of [[-1, -1.7], [1, -1.7], [-lee, 2.0], [lee, 2.0], [lee, 4.75]]) davits(m, s, hull.wide(hull.at(z), 1) + 0.02, hull.sheer(hull.at(z)) - 0.1, z, { l: 2.5, b: 0.62, h: 0.3, tall: 1.05, out: 0.36, strake: r.chance(0.5) ? INK.ochre : null, stations: 4, covered: s !== lee || z !== 2 });

  hatch(m, 0, hull.deck(-0.35), -0.3, 1.1, 0.8);
  const ports = [skylight(m, 0, hull.deck(3.0), 2.75, { w: 0.7, d: 0.8 }), companion(m, 0, hull.deck(4.9), 4.85, { w: 0.7, h: 0.42, d: 0.55 })];
  wheel(m, hull.deck(5.5), 5.4, 0.28);
  hand(m, 0, hull.deck(5.8), 5.82, { arm: 2 }); hand(m, 0.62, hull.deck(-0.9), -0.85, { coat: INK.oilskin, ry: 0.4 }); hand(m, -0.7, hull.deck(1.6), 1.6, { coat: coat(r), ry: 2 }); hand(m, 0.4, hull.deck(-4.9), -4.9, { coat: coat(r) });
  for (let i = 0; i < 3; i++) barrel(m, (i % 2 ? -1 : 1) * 0.98, hull.deck(1.4), 0.95 + Math.floor(i / 2) * 0.38, { r: 0.17, h: 0.4 });
  m.both(() => anchor(m, [hull.wide(0.08, 1) + 0.06, hull.sheer(0.08) + 0.12, hull.z(0.08, 1)], 1.2));
  const light = lantern(m, 0, F.joint + 0.35, F.at(F.joint)[2] - 0.46, 1.4), aft = lantern(m, 0, hull.sheer(1) + 0.45, 6.3, 1.2);
  ports.push(aft);
  return { mast: light, flag: [0, T.mast + 0.35, N.at(T.mast)[2]], bow: [0, hull.sheer(0), -hull.half], stern: [0, hull.sheer(1), hull.half], ports, tryworks: [0, y + 1.3, -1.9] };
}
