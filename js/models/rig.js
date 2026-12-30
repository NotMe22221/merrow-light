// Spars, sails and rigging. Sails are bellied sheets with alternate panels a shade apart; ropes are thin but never hairlines.
import { add, cross, len, mad, mix, mul, sub, tint, unit } from './kit.js';
import { INK } from './palette.js';
import { lerp } from '../core/math.js';

export const ROPE = 0.035;  // running rigging and ratlines
export const STAY = 0.05;   // shrouds and stays

// A tapered pole.
export function spar(m, a, b, r0, r1 = r0 * 0.7, ink = INK.spar, sides = 5) {
  m.ink = ink;
  m.tube([a, b], [r0, r1], sides, { smooth: false });
}

// A mast stepped at [0, y, z], raked aft by `rake` (run over rise). Returns at(height) and draws a cap, truck and hoops.
export function mast(m, { z, foot, top, r = 0.13, rake = 0.04, ink = INK.spar, pole = INK.paintWhite, split = 0.62, hoops = 0 }) {
  const at = (y, ahead = 0) => [0, y, z + (y - foot) * rake - ahead];
  const joint = lerp(foot, top, split);
  spar(m, at(foot), at(joint), r, r * 0.8, ink, 6);
  spar(m, at(joint - 0.3, r * 1.3), at(top, r * 1.3), r * 0.66, r * 0.34, ink, 5);
  m.ink = INK.iron;
  m.box(0, joint - 0.06, at(joint, r * 0.6)[2], r * 2.4, 0.1, r * 4);
  m.ink = pole;
  m.box(0, top, at(top, r * 1.3)[2], r * 1.0, r * 0.6, r * 1.0);
  for (let i = 0; i < hoops; i++) { const y = lerp(foot + 0.9, joint - 0.5, (i + 0.5) / hoops); m.ink = INK.hemp; m.box(0, y, at(y)[2], r * 2.7, 0.06, r * 2.7); }
  return { at, joint, foot, top };
}

// A sail between four corners. u runs from luff (0) to leech (1), v from foot (0) to head (1).
// bag: depth of the belly. side: which way it fills, as a direction. foot, head: how much of the belly reaches those edges.
// roach: outward curve of the leech (negative = hollow). arch: how far the foot lifts in the middle.
// loose: flutter of the leech and foot; reef: bands of reef points at these v. rags: a hash, for sails eleven years overdue.
export function sail(m, tack, clew, peak, throat, { nu = 5, nv = 5, bag = 0.4, side = [1, 0, 0], foot = 0.6, head = 0.35, roach = 0, arch = 0, loose = [0.6, 0.3], ink = INK.canvas, seam = 0.88, rags = null, reef = [] } = {}) {
  const across = unit(sub(clew, tack)), up = unit(sub(throat, tack));
  let n = unit(cross(across, up));
  if (n[0] * side[0] + n[1] * side[1] + n[2] * side[2] < 0) n = mul(n, -1);
  const at = (u, v) => {
    const tall = lerp(foot, 1, Math.min(1, v / 0.35)) * lerp(1, head, Math.max(0, (v - 0.45) / 0.55) ** 1.6);
    let p = mix(mix(tack, throat, v), mix(clew, peak, v), u);
    p = mad(p, n, bag * tall * Math.sin(Math.PI * u ** 0.75));
    p = mad(p, across, roach * u * Math.sin(Math.PI * v));
    return mad(p, up, arch * (1 - v) ** 2 * Math.sin(Math.PI * u));
  };
  if (rags) { tatters(m, at, ink, rags, nu); return; }
  const dark = tint(ink, seam), band = tint(ink, 0.74), rows = [];
  for (let i = 0; i <= nv; i++) rows.push(Array.from({ length: nu + 1 }, (_, j) => at(j / nu, i / nv)));
  m.cloth(rows, {
    flutter: (i, j) => { const u = j / nu, v = i / nv; return Math.min(1, loose[0] * u ** 3 * Math.sin(Math.PI * Math.min(1, v + 0.08)) + loose[1] * (1 - v) ** 3 * Math.sin(Math.PI * u)); },
    inkOf: (i, j) => (reef.some((v) => v >= i / nv && v < (i + 1) / nv) ? band : j % 2 ? dark : ink),
  });
}

// What is left of a sail: strips parted along the seams, still fast to the yard, each worn away to its own length.
// The outermost cloths, sewn to the bolt-rope, last longest.
function tatters(m, at, ink, rags, n) {
  for (let j = 0; j < n; j++) {
    const u0 = j / n, w = 1 / n, edge = j === 0 || j === n - 1, long = edge ? 0.75 + 0.25 * rags(j, 1) : 0.28 + 0.72 * rags(j, 2) ** 0.8, steps = Math.max(2, Math.round(long * 4)), rows = [];
    for (let i = 0; i <= steps; i++) {
      const s = i / steps, narrow = 1 - 0.85 * Math.max(0, (s - 0.45) / 0.55) ** 1.4 * (0.6 + 0.4 * rags(j, 3)), lean = (rags(j, 4) - 0.5) * 0.8 * s * s * w;
      const mid = u0 + w * (0.5 + lean), half = (w / 2) * narrow * 0.98;
      rows.push([at(mid - half, 1 - long * s), at(mid + half, 1 - long * s)]);
    }
    const c = tint(ink, 0.72 + 0.5 * rags(j, 5));
    m.cloth(rows.reverse(), { flutter: (i) => (1 - i / steps) ** 1.5 * 0.9, inkOf: () => c });
  }
}

// A square sail hung from a yard, filled forward (-Z). `yaw` braces yard and sail together.
export function square(m, { y, z, drop, head, foot, bag = 0.5, yaw = 0, ink = INK.canvas, yard = INK.sparDark, r = 0.085, rags = null, arch = 0.25, nu = 5, nv = 3, reef = [], set = true, x = 0, roll = 0 }) {
  m.at(x, y, z, { ry: yaw, rz: roll }, () => {
    m.ink = yard;
    const w = head / 2 + 0.28;
    m.tube([[-w, 0, 0], [0, 0, 0], [w, 0, 0]], [r * 0.5, r * 1.1, r * 0.5], 5, { smooth: false });
    if (set) {
      sail(m, [-foot / 2, -drop, -0.12], [foot / 2, -drop, -0.12], [head / 2, -0.05, -0.1], [-head / 2, -0.05, -0.1],
        { nu, nv, bag, side: [0, 0, -1], foot: 0.9, head: 0.12, arch, loose: [0.12, 0.4], ink, rags, reef });
    } else { // furled: a lumpy roll of canvas along the yard
      m.ink = ink;
      m.tube([[-w * 0.92, 0.09, -0.04], [-w * 0.5, 0.13, -0.05], [0, 0.17, -0.07], [w * 0.5, 0.13, -0.05], [w * 0.92, 0.09, -0.04]], [0.05, 0.12, 0.17, 0.12, 0.05], 5, { smooth: false });
    }
  });
}

// Shrouds from both rails to the mast, with ratlines. feet: z positions of the chainplates.
export function shrouds(m, hull, head, feet, { rungs = 5, ink = INK.hemp } = {}) {
  m.both((side) => {
    const base = feet.map((z) => { const t = hull.at(z); return [hull.wide(t, 1) + 0.03, hull.sheer(t) - 0.05, z]; });
    const top = [head[0] * side + 0.05, head[1], head[2]];
    m.ink = ink;
    for (const b of base) m.rope(b, top, STAY);
    for (let i = 1; i <= rungs; i++) {
      const v = (i / (rungs + 1)) * 0.92;
      m.rope(mix(base[0], top, v), mix(base[base.length - 1], top, v), ROPE);
    }
    // Deadeyes: a short dark strake where the shrouds meet the rail.
    m.ink = INK.black;
    m.beam(add(base[0], [0, -0.04, -0.1]), add(base[base.length - 1], [0, -0.04, 0.1]), 0.09, 0.07);
  });
}

export function stay(m, a, b, r = STAY, ink = INK.hemp) { m.ink = ink; m.rope(a, b, r); }

// A line that hangs: brails, sheets, falls.
export function slack(m, a, b, sag = 0.2, r = ROPE, ink = INK.hemp) {
  m.ink = ink;
  m.tube([0, 0.25, 0.5, 0.75, 1].map((t) => add(mix(a, b, t), [0, -sag * Math.sin(Math.PI * t), 0])), r, 3, { caps: false });
}

// Three-cornered sails: jibs, staysails, topsails. The luff runs from tack to head.
export function jib(m, tack, head, clew, opts = {}) {
  const top = mix(head, clew, 0.03);
  return sail(m, tack, clew, top, head, { nu: 4, nv: 4, bag: Math.min(0.5, len(sub(clew, tack)) * 0.16), foot: 0.7, head: 0.2, roach: -0.05, loose: [0.45, 0.35], ...opts });
}

const swing = (a, e = 0) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];

// Boom, gaff and mainsail on a mast, swung `out` radians to leeward (positive = to starboard), with an optional gaff topsail.
export function gaffRig(m, M, { y0, y1, boom, gaff, steeve = 0.75, out = 0.36, ink = INK.canvas, bag = 0.45, nu = 6, nv = 6, topsail = null, r = 0.1, reef = [0.24], rags = null, wood = INK.spar }) {
  const lee = [Math.sign(out) || 1, 0, 0], along = swing(out, 0.06), high = swing(out * 1.3, steeve);
  const jaw = M.at(y0), throat = M.at(y1), end = mad(jaw, along, boom), tip = mad(throat, high, gaff);
  spar(m, mad(jaw, along, 0.1), end, r, r * 0.75, wood);
  spar(m, mad(throat, high, 0.08), tip, r * 0.85, r * 0.55, wood);
  const lift = (p, d) => [p[0], p[1] + d, p[2]];
  sail(m, lift(mad(jaw, along, 0.2), 0.1), lift(mad(jaw, along, boom * 0.95), 0.12), lift(mad(throat, high, gaff * 0.94), -0.1), lift(mad(throat, high, 0.2), -0.1),
    { nu, nv, bag, side: lee, foot: 0.3, head: 0.35, roach: 0.12, arch: 0.05, ink, reef, rags, loose: [0.55, 0.05] });
  const cast = m.cast; m.cast = 0.2;
  if (topsail) sail(m, M.at(y1 + 0.35, -0.12), mad(throat, high, gaff * 0.92), M.at(M.top - 0.25, -0.1), M.at(M.top - 0.2, -0.05), { nu: 3, nv: 3, bag: bag * 0.5, side: lee, foot: 0.5, head: 0.3, ink: topsail, loose: [0.35, 0] });
  stay(m, mad(throat, high, gaff * 0.62), M.at(y1 + (M.joint - y1) * 0.9), ROPE);  // peak halyards
  stay(m, tip, M.at(M.joint + 0.1), ROPE);
  stay(m, end, M.at(M.joint + 0.05), ROPE); // topping lift
  m.cast = cast;
  return { end, tip };
}

// A lug sail: a yard slung from the mast at `sling`, a third of it forward of the mast and dipping.
export function lugRig(m, M, { sling, yard, ahead = 0.3, steeve = 0.72, tack, clew, out = 0.3, ink = INK.tanDark, bag = 0.5, nu = 6, nv = 6, r = 0.09 }) {
  const lee = [Math.sign(out) || 1, 0, 0], hook = mad(M.at(sling), lee, 0.14), dir = swing(out, steeve);
  const low = mad(hook, dir, -yard * ahead), high = mad(hook, dir, yard * (1 - ahead));
  spar(m, low, high, r, r * 0.7, INK.sparDark);
  sail(m, tack, clew, mad(high, dir, -0.12), mad(low, dir, 0.12), { nu, nv, bag, side: lee, foot: 0.75, head: 0.3, roach: 0.05, arch: 0.18, ink, reef: [0.22, 0.42], loose: [0.6, 0.45] });
  return { low, high };
}
