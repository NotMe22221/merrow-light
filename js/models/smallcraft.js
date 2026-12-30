// Low in the water: the sailing barge with her coal, and the ship's lifeboat with everybody in it.
import { add, ink, mad, tint } from './kit.js';
import { INK } from './palette.js';
import { Hull } from './hull.js';
import { ROPE, STAY, jib, mast, sail, shrouds, slack, spar, stay } from './rig.js';
import { anchor, companion, hatch, lantern, wheel, windlass } from './fittings.js';
import { coat, hand, huddled } from './figures.js';
import { hash2 } from '../core/math.js';

// A spritsail barge: flat, square, loaded until the sea comes over the side, with a mainsail held out by a long sprit.
export function barge(m, T, r) {
  const side = r.pick([INK.hullBlack, INK.hullGrey, tint(INK.hullBlack, 1.2)]), trim = r.pick([INK.ochre, INK.hullGreen, INK.oxblood]);
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [1.5, 0.98, 0.7, 0.62, 0.66, 0.98], bulwark: 0.16,
    rail: [0.16, 0.8, 0.98, 1, 1, 1, 0.94, 0.72], water: [0.1, 0.7, 0.95, 1, 1, 0.98, 0.86, 0.52], floor: [0.06, 0.6, 0.88, 0.94, 0.94, 0.9, 0.62, 0.2],
    stem: [0.5, 0.1, 0], stern: [0.45, 0.15, 0], tumble: 0, thick: 0.13,
    bands: [[0.2, INK.redLead], [0.62, side], [0.8, trim], [1, side]], cap: trim, inner: trim, planks: INK.deckDark, transom: trim,
  }).build(m);
  hull.rudder(m, { top: 0.75, width: 0.8, paint: side });
  const lee = r.sign(), tan = tint(r.pick([INK.tan, INK.tanDark]), r.range(0.95, 1.1)), pale = tint(tan, 1.12);
  const M = mast(m, { z: -2.7, foot: hull.deck(-2.7), top: T.mast, r: 0.17, rake: 0.015, split: 0.62, hoops: 0 }), Z = mast(m, { z: 5.0, foot: hull.deck(5.0), top: 4.4, r: 0.09, rake: 0.05, split: 0.85 });
  const a = 0.36 * lee, aft = (d, y) => [Math.sin(a) * d, y, -2.7 + Math.cos(a) * d];
  const heel = [0.22 * lee, hull.deck(-2.7) + 0.7, -2.55], peak = aft(5.9, 8.2);
  spar(m, heel, peak, 0.13, 0.075, INK.spar);
  m.cast = 0.3;
  const lee3 = [lee, 0, 0], clew = aft(6.5, 1.55);
  sail(m, aft(0.3, 1.75), clew, mad(peak, [0, -1, 0], 0.12), aft(0.28, 6.0), { nu: 7, nv: 6, bag: 0.85, side: lee3, foot: 0.85, head: 0.45, roach: 0.1, arch: 0.35, ink: tan, loose: [0.5, 0.45] });
  sail(m, M.at(6.45, -0.15), aft(5.55, 8.2), add(M.at(T.mast - 0.32), [0.12 * lee, 0, 0.42]), M.at(T.mast - 0.2, -0.1), { nu: 5, nv: 4, bag: 0.35, side: lee3, foot: 0.7, head: 0.2, ink: pale, loose: [0.4, 0.2] });
  jib(m, [0, 1.65, -6.2], M.at(6.1), [1.15 * lee, 1.35, -2.9], { side: lee3, ink: tan, bag: 0.5 });
  const mizTip = [0.55 * lee, 4.2, 6.6];
  spar(m, [0, hull.deck(5) + 0.4, 5.05], mizTip, 0.06, 0.04, INK.spar);
  sail(m, [0.05 * lee, 1.5, 5.12], [0.62 * lee, 1.55, 6.75], mizTip, [0.04 * lee, 3.5, 5.15], { nu: 4, nv: 4, bag: 0.24, side: lee3, ink: tan, foot: 0.8, loose: [0.4, 0.3] });
  m.cast = 0.15;
  shrouds(m, hull, M.at(M.joint - 0.1), [-2.75, -2.35, -1.95], { rungs: 5 });
  stay(m, [0, 1.65, -6.2], M.at(M.joint)); stay(m, [0, 1.7, -6.3], M.at(T.mast - 0.15), ROPE); stay(m, peak, M.at(M.joint + 0.1), STAY);
  slack(m, peak, [-1.5 * lee, hull.sheer(0.8), 3.9], 0.25); slack(m, clew, [0, hull.deck(3.9) + 0.1, 3.9], 0.04);
  m.cast = 1;

  // Leeboards: great wooden fans hung from the rail.
  m.both(() => {
    const x = hull.wide(0.42, 1) + 0.1, z = -1.0, fan = [[0, 0.62], [-0.18, 0.42], [0.55, -0.55], [1.15, -0.62], [1.65, -0.42], [1.82, 0.05]].map(([dz, y]) => [y, z + dz]);
    m.ink = INK.plankDark;
    m.poly(fan.map(([y, q]) => [x + 0.1, y, q]).reverse()); m.poly(fan.map(([y, q]) => [x, y, q]));
    fan.forEach(([y, q], i) => { const [y2, q2] = fan[(i + 1) % fan.length]; m.quad([x, y, q], [x + 0.1, y, q], [x + 0.1, y2, q2], [x, y2, q2]); });
  });
  // Two holds: one battened down, one heaped with coal nobody had time to cover.
  hatch(m, 0, hull.deck(-0.7), -0.85, 2.7, 1.7, { h: 0.34, cover: INK.hatch, coaming: trim, bars: 3 });
  const y = hull.deck(2.0), hz = 2.05, hw = 2.7, hd = 2.9;
  m.ink = trim; for (const s of [-1, 1]) { m.box((s * hw) / 2, y - 0.05, hz, 0.1, 0.4, hd - 0.1); m.box(0, y - 0.05, hz + (s * hd) / 2, hw + 0.1, 0.42, 0.1); }
  const heap = [], N = 7, K = 6;
  for (let i = 0; i <= K; i++) { const row = []; for (let j = 0; j <= N; j++) { const u = (i / K) * 2 - 1, v = (j / N) * 2 - 1, edge = Math.max(Math.abs(u), Math.abs(v)); row.push([u * (hw / 2 - 0.05) + (edge < 0.95 ? (hash2(i, j, 3) - 0.5) * 0.18 : 0), y + 0.24 + (1 - edge ** 2) * 0.46 + (edge < 0.95 ? (hash2(i, j, m.seed) - 0.5) * 0.2 : 0), hz + v * (hd / 2 - 0.05)]); } heap.push(row); }
  m.ink = INK.coal; m.grid(heap, {});
  m.ink = INK.plank; m.beam([0.9, y + 0.6, hz + 0.5], [1.15, y + 1.25, hz + 0.75], 0.05); // a shovel left standing

  windlass(m, hull.deck(-5.3), -5.2, 0.9);
  const glow = companion(m, 0.5 * -lee, hull.deck(4.25), 4.3, { w: 0.62, h: 0.42, d: 0.62 });
  wheel(m, hull.deck(5.6), 5.55, 0.28);
  hand(m, 0, hull.deck(5.95), 5.98, { coat: INK.coat, arm: 2 }); if (r.chance(0.6)) hand(m, 0.9 * lee, hull.deck(-3.9), -3.9, { coat: coat(r), ry: 1 });
  m.both(() => anchor(m, [hull.wide(0.06, 1) + 0.06, hull.sheer(0.06) + 0.08, hull.z(0.06, 1)], 1.0));
  const light = lantern(m, 0, M.at(6.9)[1], M.at(6.9)[2] - 0.32, 1.4), stern = lantern(m, 0, hull.sheer(1) + 0.4, 6.35, 1.1);
  return { mast: light, flag: [0, T.mast + 0.35, M.at(T.mast)[2]], bow: [0, hull.sheer(0), -hull.half], stern: [0, hull.sheer(1), hull.half], ports: [glow, stern] };
}

// A ship's boat, clinker-built: every strake laps the one below. Six oars, a lantern, and as many as would fit.
export function lifeboat(m, T, r) {
  const L = T.len, B = T.beam, paint = INK.paintWhite, n = 8, K = 5;
  const T8 = Array.from({ length: n + 1 }, (_, i) => i / n);
  const half = (t) => Math.max(0.025, (B / 2) * Math.max(0, Math.sin(Math.PI * t)) ** 0.6), rise = (t) => 0.5 + 0.42 * Math.abs(2 * t - 1) ** 2.4;
  const line = (k, out = 0) => T8.map((t) => { const u = k / K, w = half(t) * Math.sin((Math.PI / 2) * (0.12 + 0.88 * u)) ** 0.8; return [w + out * Math.min(1, half(t) * 4), -0.55 + (rise(t) + 0.55) * u ** 1.25, (t - 0.5) * L * (0.86 + 0.14 * u)]; });
  const trim = r.pick([INK.oxblood, INK.hullGreen, INK.ochre]);
  m.both(() => {
    for (let k = 0; k < K; k++) { // each strake stands proud of the one below, so its foot throws a line of shadow
      const lo = line(k, 0.035), hi = line(k + 1, 0);
      m.ink = k === K - 1 ? trim : k % 2 ? tint(paint, 0.93) : paint;
      m.grid([lo, hi], { flip: true });
      if (k) { m.ink = tint(paint, 0.35); m.grid([line(k, 0), lo], { flip: true }); }
    }
    const top = line(K, 0), inner = top.map((p) => [Math.max(0, p[0] - 0.06), p[1], p[2]]), low = line(1.6, -0.05).map((p) => [Math.max(0, p[0]), 0.12, p[2]]);
    const up = (p) => add(p, [0, 0.05, 0]), lip = top.map((p) => [p[0] + 0.03 * Math.min(1, p[0] * 4), p[1], p[2]]);
    m.ink = INK.varnish; m.grid([top, lip, lip.map(up), inner.map(up)], { flip: true });
    m.ink = INK.plank; m.grid([low, inner.map(up)], {});
    m.ink = INK.plankDark; m.grid([low.map((p) => [0, p[1], p[2]]), low], {});
  });
  m.ink = INK.varnish;
  for (const e of [0, 1]) { const z = (e - 0.5) * L; m.beam([0, -0.5, z * 0.86], [0, rise(e) + 0.12, z * 1.005], 0.07, 0.09, [0, 0, 1]); }
  for (const t of [0.26, 0.42, 0.58, 0.74]) m.box(0, 0.32, (t - 0.5) * L, half(t) * 1.8, 0.045, 0.2);
  // Oars, three a side, blades down and a little out of time.
  for (const s of [-1, 1]) [0.3, 0.46, 0.62].forEach((t, i) => {
    const z = (t - 0.5) * L, lock = [s * half(t), rise(t) + 0.08, z], tip = [s * (half(t) + 1.35), 0.02 + r.range(0, 0.1), z + 0.3 + r.range(-0.12, 0.12)], back = [s * half(t) * 0.12, rise(t) + 0.26, z - 0.16];
    m.ink = INK.varnish; m.tube([back, lock, tip], 0.032, 4, { smooth: false });
    m.ink = INK.paintWhite; m.beam(mad(tip, [-s, 0.02, -0.2], 0.42), tip, 0.13, 0.03);
    m.at(0, 0.3, 0, () => hand(m, s * half(t) * 0.34, 0.03, z + 0.12, { h: 0.52, ry: Math.PI, coat: coat(r), arm: 2, lean: 0.18 }));
  });
  const wraps = [INK.shawl, INK.wool, tint(INK.coat, 1.6), ink('#8b8a7c', 0.09, 0.3), INK.oilskin, tint(INK.shawl, 0.7)];
  for (const [x, z, s] of [[0, -1.18, 0.5], [0.3, -0.88, 0.44], [-0.3, -0.86, 0.5], [0, 0.72, 0.5], [0.32, 0.92, 0.42], [-0.34, 0.9, 0.5], [0.02, 1.02, 0.3], [0, 0.02, 0.4]]) huddled(m, x, 0.3, z, { s, ry: r.range(-0.6, 0.6) + Math.PI, wrap: r.pick(wraps), hood: r.chance(0.5) });
  hand(m, 0, 0.42, 1.38, { h: 0.6, coat: INK.oilskin, hat: INK.oilskin, arm: 2 });
  // A lantern held up on a boathook in the bow.
  spar(m, [0.1, 0.35, -1.25], [0.1, T.mast - 0.15, -1.38], 0.035, 0.028, INK.plank, 4);
  const light = lantern(m, 0.1, T.mast - 0.32, -1.52, 1.5);
  return { mast: light, flag: [0.1, T.mast + 0.05, -1.38], bow: [0, rise(0), -L / 2], stern: [0, rise(1), L / 2], ports: [] };
}
