// Every vessel on the sea: buildShip(kind, seed). The three fore-and-aft working boats live here, the rest in their own files.
import { Mesh, ink, part, tint } from './kit.js';
import { INK } from './palette.js';
import { bakeOcclusion } from './occlude.js';
import { Hull } from './hull.js';
import { ROPE, STAY, gaffRig, jib, lugRig, mast, shrouds, slack, spar, stay } from './rig.js';
import { anchor, barrel, capstan, companion, hatch, lantern, skylight, wheel, windlass } from './fittings.js';
import { coat, hand } from './figures.js';
import { SHIP_TYPES } from '../content/shiptypes.js';
import { hashString, rng } from '../core/math.js';
import { brig, whaler } from './squarerig.js';
import { liner, steamer } from './steam.js';
import { barge, lifeboat } from './smallcraft.js';

const BUILDERS = { smack, cutter, lugger, brig, whaler, steamer, liner, barge, lifeboat, ghost: (m, T, r) => brig(m, T, r, true) };

export function buildShip(kind, seed = 1) {
  const T = SHIP_TYPES[kind], r = rng((hashString(kind) ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0), m = new Mesh(seed);
  const a = BUILDERS[kind](m, T, r);
  bakeOcclusion(m, { cell: Math.max(0.16, T.len / 44), floor: -0.08, strength: 0.9 });
  return {
    parts: [part('ship', m)],
    anchors: { funnel: null, ports: [], ...a },
    size: { len: T.len, beam: T.beam, mast: T.mast },
  };
}

// Letters and figures nobody can read at sea: a row of small strokes that says "number".
function number(m, hull, t, f, n) {
  for (const s of [0, 1]) m.at(0, 0, 0, { s: [s ? -1 : 1, 1, 1] }, () => {
    m.ink = INK.paintWhite;
    for (let i = 0; i < n; i++) hull.patch(m, t + (i * 0.17) / hull.half + (i > 1 ? 0.02 : 0), f, i % 2 ? 0.05 : 0.1, 0.2, 0.03);
  });
}

// A gaff ketch out of Port Caul: tanned sails, a beam trawl along the rail, one man at the tiller.
function smack(m, T, r) {
  const side = r.pick([INK.hullBlack, INK.hullBlack, INK.hullGreen, INK.hullBrown, INK.hullGrey]), line = r.pick([INK.paintWhite, INK.ochre, INK.paintWhite, INK.oxblood]);
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [1.62, 1.2, 0.95, 0.9, 1.12], bulwark: 0.32,
    rail: [0.04, 0.66, 0.93, 1, 0.98, 0.9, 0.66], water: [0.01, 0.44, 0.84, 0.97, 0.95, 0.7, 0.14], floor: [0, 0.16, 0.42, 0.56, 0.5, 0.24, 0.03],
    stem: [0.9, 0.12, 0], stern: [1.3, 0.9, 0],
    bands: [[0.14, INK.redLead], [0.42, side], [0.7, side], [0.82, line], [1, side]], cap: r.pick([INK.paintWhite, INK.varnish, INK.ochre]), inner: r.pick([INK.oxblood, INK.hullGreen, INK.buff]),
  }).build(m);
  hull.rudder(m, { top: 0.3 });
  number(m, hull, 0.13, 0.6, 5);

  const lee = r.sign(), tan = tint(r.pick([INK.tan, INK.tan, INK.tanDark, ink('#8a5535', 0, 0.06)]), r.range(0.9, 1.12)), fore = r.chance(0.3) ? INK.canvasOld : tint(tan, 1.08);
  const M = mast(m, { z: -1.2, foot: hull.deck(-1.2), top: T.mast, r: 0.14, rake: 0.02, split: 0.66, hoops: 4 });
  const Z = mast(m, { z: 2.3, foot: hull.deck(2.3), top: 5.7, r: 0.105, rake: 0.03, split: 0.8 });
  const nose = [0, 2.2, -5.75];
  spar(m, [0.12, hull.sheer(0.1) + 0.06, -2.75], nose, 0.1, 0.06);
  m.cast = 0.3;
  const main = gaffRig(m, M, { y0: 1.4, y1: 4.7, boom: 3.3, gaff: 2.65, out: 0.5 * lee, ink: tan, topsail: r.chance(0.75) ? tint(tan, 1.1) : null });
  const miz = gaffRig(m, Z, { y0: 1.6, y1: 3.7, boom: 2.0, gaff: 1.6, out: 0.4 * lee, nu: 4, nv: 4, ink: tan, bag: 0.28, r: 0.075, reef: [] });
  jib(m, [0, 1.72, -3.7], M.at(5.1), [0.9 * lee, 1.6, -1.75], { side: [lee, 0, 0], ink: tan });
  jib(m, nose, M.at(6.5), [1.05 * lee, 2.0, -2.75], { side: [lee, 0, 0], ink: fore });
  m.cast = 0.15;
  shrouds(m, hull, M.at(M.joint - 0.1), [-1.35, -1.0, -0.6], { rungs: 4 });
  shrouds(m, hull, Z.at(4.6), [2.2, 2.6], { rungs: 0 });
  stay(m, nose, M.at(T.mast - 0.15)); stay(m, nose, [0, 0.25, -3.72]);
  stay(m, M.at(T.mast - 0.1), Z.at(5.6), ROPE);
  slack(m, main.end, [0, hull.deck(1.6) + 0.1, 1.6], 0.05); slack(m, miz.end, [0, hull.sheer(1), 3.7], 0.05);
  m.cast = 1;

  hatch(m, 0, hull.deck(0.2), 0.2, 0.95, 0.8);
  windlass(m, hull.deck(-2.4), -2.35, 0.7);
  const glow = companion(m, 0, hull.deck(1.55), 1.35, { w: 0.6, h: 0.42, d: 0.6 });
  // The beam trawl: a spar with an iron hoop at each end, and the net heaped beside it.
  const o = -lee, x = hull.room(0.6) + 0.12, y = hull.sheer(0.55) + 0.12;
  spar(m, [o * x, y, -1.1], [o * (x - 0.1), y, 2.3], 0.085, 0.075, INK.plank);
  m.ink = INK.iron; for (const z of [-1.1, 2.3]) { m.beam([o * x, y - 0.28, z - 0.18], [o * x, y + 0.24, z], 0.06); m.beam([o * x, y + 0.24, z], [o * x, y - 0.28, z + 0.18], 0.06); m.beam([o * x, y - 0.28, z - 0.2], [o * x, y - 0.28, z + 0.2], 0.06); }
  m.ink = INK.hemp; m.at(o * (x - 0.42), hull.deck(0.7), 0.7, { s: [0.32, 0.3, 0.72] }, () => m.lathe([[1, 0], [0.86, 0.55], [0.4, 0.95], [0, 1.05]], 7, { round: false }));
  for (let i = 0; i < 3; i++) barrel(m, lee * (0.62 + (i % 2) * 0.12), hull.deck(-0.6), -0.72 + i * 0.32, { r: 0.13, h: 0.26 });
  capstan(m, 0, hull.deck(-0.55), -0.55, 0.9);
  hand(m, 0.12 * lee, hull.deck(3.0), 3.05, { coat: r.pick([INK.oilskin, INK.coat]), hat: INK.oilskin, arm: 2, ry: 0 });
  if (r.chance(0.7)) hand(m, -0.35 * lee, hull.deck(-1.9), -1.85, { coat: coat(r), ry: r.range(-2, 2) });
  spar(m, [0, hull.deck(3.2) + 0.32, 2.95], [0, hull.sheer(0.97) + 0.05, 3.6], 0.045, 0.06, INK.plank); // tiller

  const light = lantern(m, 0, T.mast * 0.78, M.at(T.mast * 0.78)[2] - 0.26, 1.25), aft = lantern(m, 0, hull.sheer(1) + 0.42, 3.62);
  return { mast: light, flag: [0, T.mast + 0.35, M.at(T.mast)[2]], bow: [0, hull.sheer(0), -hull.half], stern: [0, hull.sheer(1), hull.half], ports: [glow, aft] };
}

// The mail cutter: everything she has is mast, bowsprit and canvas.
function cutter(m, T, r) {
  const line = r.pick([INK.paintWhite, INK.ochre]);
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [1.55, 1.2, 1.0, 0.92, 0.95, 1.08], bulwark: 0.3,
    rail: [0.03, 0.5, 0.82, 0.98, 1, 0.92, 0.76, 0.46], water: [0.0, 0.3, 0.66, 0.92, 0.95, 0.76, 0.36, 0.06], floor: [0, 0.1, 0.3, 0.46, 0.44, 0.26, 0.08, 0.02],
    stem: [1.5, 0.35, 0], stern: [1.9, 1.35, 0], flare: 1.5,
    bands: [[0.13, INK.coppered], [0.45, INK.hullBlack], [0.72, INK.hullBlack], [0.82, line], [1, INK.hullBlack]], cap: INK.paintWhite, inner: INK.paintWhite, planks: INK.deck,
  }).build(m);
  hull.rudder(m, { top: 0.25, width: 0.5 });
  const lee = r.sign(), white = r.pick([INK.canvas, INK.canvas, ink('#dcd6c4', 0, 0.06)]);
  const M = mast(m, { z: -1.05, foot: hull.deck(-1.05), top: T.mast, r: 0.155, rake: 0.045, split: 0.62, hoops: 6 });
  const nose = [0, 2.35, -8.1];
  spar(m, [0, hull.sheer(0.12) + 0.1, -3.1], nose, 0.115, 0.055);
  m.cast = 0.3;
  const main = gaffRig(m, M, { y0: 1.5, y1: 6.0, boom: 6.2, gaff: 4.3, steeve: 0.84, out: 0.46 * lee, ink: white, bag: 0.66, nu: 8, nv: 6, topsail: tint(white, 1.06), r: 0.115, reef: [0.18, 0.36] });
  jib(m, [0, 1.7, -4.5], M.at(6.3), [0.95 * lee, 1.65, -1.75], { side: [lee, 0, 0], ink: white, bag: 0.4 });
  jib(m, [0, 2.05, -6.3], M.at(8.1), [1.2 * lee, 1.95, -2.6], { side: [lee, 0, 0], ink: tint(white, 1.05), bag: 0.45 });
  jib(m, nose, M.at(10.1), [1.1 * lee, 3.3, -3.7], { side: [lee, 0, 0], ink: tint(white, 1.08), bag: 0.36 });
  m.cast = 0.15;
  shrouds(m, hull, M.at(M.joint - 0.15), [-1.25, -0.85, -0.4], { rungs: 6 });
  stay(m, nose, M.at(T.mast - 0.15)); stay(m, nose, [0, 0.3, -4.2]); stay(m, [0, 1.7, -4.5], M.at(M.joint));
  m.both(() => { const t = hull.at(1.6); stay(m, M.at(T.mast - 0.3), [hull.wide(t, 1), hull.sheer(t), 1.6], ROPE); stay(m, [0, 2.2, -7.2], [hull.wide(0.1, 1), hull.sheer(0.1), hull.z(0.1, 1)], ROPE); });
  slack(m, main.end, [0, hull.sheer(0.97), 4.1], 0.06);
  m.cast = 1;

  const g1 = skylight(m, 0, hull.deck(0.4), 0.45, { w: 0.62, d: 0.95 }), g2 = companion(m, 0, hull.deck(1.9), 1.75, { w: 0.62, h: 0.48, d: 0.62 });
  hatch(m, 0, hull.deck(-2.2), -2.15, 0.66, 0.6);
  windlass(m, hull.deck(-3.0), -3.05, 0.5);
  // The post: sacks under a red cover, abaft the mast.
  m.ink = INK.wool; m.box(0.5 * lee, hull.deck(-0.35), -0.3, 0.5, 0.3, 0.62, { top: [0.7, 0.8] });
  wheel(m, hull.deck(3.0), 2.85, 0.26);
  hand(m, 0, hull.deck(3.2), 3.25, { coat: INK.coat, arm: 2 });
  hand(m, -0.5 * lee, hull.deck(1.0), 1.1, { coat: coat(r), ry: lee * 1.3 });
  hand(m, 0.3 * lee, hull.deck(-3.4), -3.4, { coat: INK.oilskin, ry: 0, hat: INK.oilskin });
  m.both(() => anchor(m, [hull.wide(0.07, 1) + 0.05, hull.sheer(0.07) + 0.08, hull.z(0.07, 1)], 0.9));
  const light = lantern(m, 0, T.mast * 0.7, M.at(T.mast * 0.7)[2] - 0.3, 1.3), aft = lantern(m, 0, hull.sheer(1) + 0.4, 4.36);
  return { mast: light, flag: [0, T.mast + 0.35, M.at(T.mast)[2]], bow: [0, hull.sheer(0), -hull.half], stern: [0, hull.sheer(1), hull.half], ports: [g1, g2, aft] };
}

// A lugger with no lamp, no name and nothing to declare.
function lugger(m, T, r) {
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [1.5, 1.1, 0.86, 0.82, 1.12], bulwark: 0.3,
    rail: [0.03, 0.6, 0.92, 1, 0.98, 0.88, 0.62], water: [0, 0.36, 0.78, 0.95, 0.92, 0.66, 0.12], floor: [0, 0.12, 0.38, 0.5, 0.44, 0.2, 0.03],
    stem: [0.7, 0.06, 0], stern: [0.7, 0.35, 0], bands: [[0.14, INK.soot], [0.5, INK.tar], [0.78, INK.tar], [0.86, tint(INK.oxblood, 0.7)], [1, INK.tar]],
    cap: INK.plankDark, inner: INK.plankDark, planks: INK.deckDark, under: INK.soot,
  }).build(m);
  hull.rudder(m, { top: 0.7, width: 0.6, paint: INK.tar });
  const lee = r.sign(), dark = tint(r.pick([INK.tanDark, INK.tanDark, ink('#4b3a33', 0, 0.06)]), r.range(0.85, 1.05));
  const F = mast(m, { z: -1.9, foot: hull.deck(-1.9), top: T.mast, r: 0.14, rake: -0.02, split: 0.9, pole: INK.spar }), Z = mast(m, { z: 2.75, foot: hull.deck(2.75), top: 6.4, r: 0.105, rake: 0.05, split: 0.9, pole: INK.spar });
  const nose = [0, 1.95, -6.1];
  spar(m, [-0.14, hull.sheer(0.1), -2.9], nose, 0.095, 0.055, INK.sparDark);
  spar(m, [0.1, hull.sheer(1), 3.4], [0.1, hull.sheer(1) + 0.12, 5.2], 0.07, 0.045, INK.sparDark); // the outrigger that spreads the mizzen
  m.cast = 0.3;
  const w = hull.wide(0.12, 1);
  lugRig(m, F, { sling: 7.9, yard: 4.9, ahead: 0.3, steeve: 0.62, tack: [0.12 * lee, 1.45, -3.55], clew: [1.55 * lee, 1.45, 1.55], out: 0.42 * lee, ink: dark, bag: 0.62, nu: 7 });
  lugRig(m, Z, { sling: 5.6, yard: 2.9, ahead: 0.24, steeve: 0.78, tack: [0.1 * lee, 1.5, 2.25], clew: [0.85 * lee, 1.5, 4.9], out: 0.36 * lee, ink: tint(dark, 1.12), bag: 0.34, nu: 5, nv: 5, r: 0.075 });
  jib(m, nose, F.at(8.2), [1.05 * lee, 1.95, -2.75], { side: [lee, 0, 0], ink: tint(dark, 0.9), bag: 0.36 });
  m.cast = 0.15;
  stay(m, nose, F.at(8.7)); stay(m, F.at(8.0), [-lee * (w + 0.7), hull.sheer(0.4), -0.7], STAY); stay(m, F.at(8.0), [-lee * (w + 0.75), hull.sheer(0.45), -0.2], STAY); stay(m, Z.at(5.8), [-lee * hull.wide(0.85, 1), hull.sheer(0.85), 2.6], ROPE);
  slack(m, [0.85 * lee, 1.5, 4.9], [0.1, hull.sheer(1) + 0.12, 5.15], 0.02);
  m.cast = 1;

  hatch(m, 0, hull.deck(-0.2), -0.2, 1.0, 1.3, { cover: tint(INK.tar, 1.4), coaming: INK.plankDark });
  // Tubs roped in pairs and half hidden under a sheet.
  for (let i = 0; i < 6; i++) barrel(m, -lee * (0.42 + (i % 2) * 0.32), hull.deck(1.3) + (i > 3 ? 0.24 : 0), 0.95 + Math.floor(i / 2) * 0.3 - (i > 3 ? 0.45 : 0), { r: 0.14, h: 0.3, lying: true, ink: INK.plankDark });
  m.ink = tint(INK.canvasOld, 0.45); m.box(-lee * 0.6, hull.deck(1.3) + 0.24, 1.42, 0.72, 0.16, 0.5, { top: [0.6, 0.6] });
  hand(m, 0, hull.deck(3.1), 3.15, { coat: INK.black, arm: 2 });
  hand(m, 0.5 * lee, hull.deck(0.8), 0.9, { coat: INK.black, ry: -1.2 * lee, lean: 0.12 });
  hand(m, 0.1, hull.deck(-2.7), -2.75, { coat: INK.coat, lean: -0.1 });
  return { mast: [0, T.mast * 0.8, F.at(7.2)[2] - 0.2], flag: [0, T.mast + 0.2, F.at(T.mast)[2]], bow: [0, hull.sheer(0), -hull.half], stern: [0, hull.sheer(1), hull.half], ports: [] };
}
