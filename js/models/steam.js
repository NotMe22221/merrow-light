// Iron and coal smoke: the tramp steamer and the liner.
import { add, bare, tint, ink } from './kit.js';
import { INK } from './palette.js';
import { Hull } from './hull.js';
import { ROPE, spar, stay } from './rig.js';
import { anchor, cowl, davits, hatch, lantern, railing, sidelights, wheel } from './fittings.js';
import { coat, hand } from './figures.js';
import { TAU, lerp } from '../core/math.js';

// A raked funnel with a painted band, a dark top, a steam pipe and guys. Returns the smoke's starting point.
function funnel(m, { y, z, h, r, rake = 0.08, body, band = null, sides = 10, oval = 1 }) {
  const at = (k) => [0, y + h * k, z + h * k * rake];
  const cut = band ? [0, 0.56, 0.62, 0.78, 0.84, 1] : [0, 0.8, 1], paint = band ? [body, tint(body, 1.02), band, body, INK.black] : [body, INK.black];
  const ring = (k, rr) => Array.from({ length: sides }, (_, j) => { const a = (j / sides) * TAU, c = at(k); return [c[0] + Math.sin(a) * rr, c[1], c[2] + Math.cos(a) * rr * oval]; });
  m.grid(cut.map((k) => ring(k, r)), { wrap: true, smooth: true, inkOf: (i) => paint[i] });
  m.ink = bare(INK.black); m.grid([ring(1, r), ring(1.012, r * 1.1), ring(1.03, r * 1.1), ring(1.03, r * 0.8)], { wrap: true }); // hot iron: snow never lies here
  m.ink = bare(INK.soot); m.poly(ring(1.03, r * 0.8));
  m.ink = INK.copper; m.tube([add(at(0.1), [0, 0, r * oval + 0.06]), add(at(0.96), [0, 0, r * oval + 0.06])], 0.05, 4, { smooth: false });
  m.cast = 0.15;
  m.both(() => { stay(m, add(at(0.86), [r, 0, 0]), [r + h * 0.22, y, z - h * 0.2], ROPE); stay(m, add(at(0.86), [r, 0, 0]), [r + h * 0.22, y, z + h * 0.3], ROPE); });
  m.cast = 1;
  return at(1.06);
}

// A row of round ports along the side; `lit` is the chance that somebody is in.
function portholes(m, hull, r, t0, t1, n, f, s = 0.11, lit = 0.7) {
  for (const side of [1, -1]) m.at(0, 0, 0, { s: [side, 1, 1] }, () => {
    for (let i = 0; i < n; i++) {
      const t = lerp(t0, t1, i / (n - 1));
      m.ink = r.chance(lit) ? INK.window : INK.windowDark;
      hull.patch(m, t, f, s, s * 1.05, 0.024);
    }
  });
}

// Windows along a wall that faces +X (or its mirror): a strip of n panes.
function panes(m, x, y, z0, z1, n, h, r, lit = 0.8) {
  const step = (z1 - z0) / n;
  for (const side of [1, -1]) m.at(0, 0, 0, { s: [side, 1, 1] }, () => {
    for (let i = 0; i < n; i++) {
      const a = z0 + step * (i + 0.2), b = z0 + step * (i + 0.8);
      m.ink = r.chance(lit) ? INK.window : INK.windowDark;
      m.quad([x, y, b], [x, y, a], [x, y + h, a], [x, y + h, b]);
    }
  });
}

// Panes facing forward (-Z) or aft.
function front(m, z, y, x0, x1, n, h, face = -1) {
  const step = (x1 - x0) / n;
  m.ink = INK.window;
  for (let i = 0; i < n; i++) {
    const a = x0 + step * (i + 0.16), b = x0 + step * (i + 0.84);
    if (face < 0) m.quad([b, y, z], [a, y, z], [a, y + h, z], [b, y + h, z]); else m.quad([a, y, z], [b, y, z], [b, y + h, z], [a, y + h, z]);
  }
}

function poleMast(m, z, foot, top, r = 0.13, rake = 0.05) {
  const at = (y) => [0, y, z + (y - foot) * rake];
  spar(m, at(foot), at(top), r, r * 0.4, INK.buff, 6);
  m.ink = INK.paintWhite; m.box(0, top, at(top)[2], 0.12, 0.09, 0.12);
  return { at, top, foot };
}

// Cargo booms topped up from the foot of a mast over a hatch, with a winch.
function derricks(m, M, y, dir, l) {
  for (const s of [-1, 1]) {
    const heel = add(M.at(y + 0.35), [s * 0.16, 0, dir * 0.16]), end = add(heel, [s * 0.62, l * 0.68, dir * l * 0.74]);
    spar(m, heel, end, 0.075, 0.045, INK.buff, 4);
    m.cast = 0.15; stay(m, end, M.at(M.top * 0.93), ROPE); stay(m, end, add(end, [0, -l * 0.42, 0]), ROPE * 0.9); m.cast = 1;
  }
  m.ink = INK.iron; m.box(0, y, M.at(y)[2] + dir * 0.42, 0.7, 0.28, 0.3); m.tube([[-0.45, y + 0.2, M.at(y)[2] + dir * 0.42], [0.45, y + 0.2, M.at(y)[2] + dir * 0.42]], 0.13, 6, { smooth: false });
}

// A three-island tramp: raised at bow, bridge and stern, wells between, rust where the anchors weep.
export function steamer(m, T, r) {
  const side = r.pick([INK.hullBlack, INK.hullBlack, INK.hullGrey, INK.hullGreen]), house = r.pick([INK.paintWhite, INK.paintWhite, INK.buff]);
  const [body, band] = r.pick([[INK.black, INK.paintWhite], [INK.buff, INK.black], [INK.black, INK.ochre], [INK.oxblood, INK.black], [INK.hullGreen, INK.paintWhite]]);
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [1.95, 1.62, 1.42, 1.36, 1.38, 1.6], bulwark: 0.26, stations: [0, 0.05, 0.13, 0.25, 0.4, 0.57, 0.73, 0.87, 0.955, 1],
    rail: [0.04, 0.62, 0.92, 1, 1, 1, 0.94, 0.66], water: [0.01, 0.42, 0.84, 0.99, 1, 0.95, 0.68, 0.1], floor: [0, 0.2, 0.62, 0.86, 0.86, 0.66, 0.24, 0.03],
    stem: [0.25, 0.06, 0], stern: [1.5, 1.25, 0], tumble: 0.0, flare: 1.2, thick: 0.09,
    bands: [[0.2, INK.redLead], [0.6, side], [0.88, side], [0.94, INK.paintWhite], [1, side]], cap: INK.paintWhite, inner: INK.redLead, planks: INK.deckDark,
  }).build(m);
  hull.rudder(m, { top: 0.2, width: 0.62 });
  const plank = INK.deckDark, wall = { side, planks: plank, cap: INK.paintWhite };
  const fc = hull.raise(m, 0, 0.17, 0.5, { ...wall, back: house }), bd = hull.raise(m, 0.4, 0.63, 0.55, { ...wall, front: house, back: house }), pp = hull.raise(m, 0.85, 1, 0.45, { ...wall, front: house, back: side });
  portholes(m, hull, r, 0.22, 0.8, 9, 0.68, 0.13, 0.55);
  // Rust below the hawse pipes.
  m.both(() => { m.ink = INK.rust; hull.patch(m, 0.075, 0.6, 0.12, 0.7, 0.028); m.ink = INK.black; hull.patch(m, 0.07, 0.9, 0.24, 0.2, 0.032); });
  m.both(() => anchor(m, [hull.wide(0.07, 0.9) + 0.09, hull.sheer(0.07) * 0.98, hull.z(0.07, 1)], 0.8));

  // Midships: a house, the open bridge on its roof, then the funnel and the engine skylight.
  const y0 = bd.y(-0.6), zh = -0.62;
  m.ink = house; m.box(0, y0 - 0.05, zh, 2.5, 0.85, 1.5);
  front(m, zh - 0.76, y0 + 0.28, -1.1, 1.1, 5, 0.3); panes(m, 1.262, y0 + 0.28, zh - 0.66, zh + 0.66, 3, 0.28, r, 0.8);
  const y1 = y0 + 0.8;
  m.ink = plank; m.box(0, y1, zh, hull.wide(0.46, 1) * 2 + 0.1, 0.07, 1.62); // bridge deck, wing to wing
  m.ink = house; m.box(0, y1 + 0.07, zh - 0.1, 1.15, 0.72, 0.95); front(m, zh - 0.585, y1 + 0.36, -0.5, 0.5, 3, 0.3); panes(m, 0.587, y1 + 0.36, zh - 0.5, zh + 0.3, 2, 0.28, r, 1);
  m.ink = INK.slate; m.box(0, y1 + 0.79, zh - 0.1, 1.35, 0.06, 1.15);
  const w = hull.wide(0.46, 1);
  m.ink = INK.canvasOld; m.box(0, y1 + 0.07, zh - 0.8, w * 2, 0.36, 0.04); // the dodger
  m.both(() => { railing(m, [[w, y1 + 0.07, zh - 0.78], [w, y1 + 0.07, zh + 0.78], [0.7, y1 + 0.07, zh + 0.78]], { h: 0.38, rails: 2 }); });
  hand(m, w - 0.4, y1 + 0.07, zh - 0.45, { coat: INK.coat }); hand(m, -0.8, y1 + 0.07, zh - 0.5, { coat: coat(r), ry: 0.3 });

  const smoke = funnel(m, { y: y0 - 0.05, z: 0.75, h: 4.1, r: 0.54, rake: 0.07, body, band, oval: 1.1 });
  m.ink = house; m.box(0, y0 - 0.05, 0.85, 1.5, 0.5, 1.5);
  for (const [x, z, a] of [[0.92, 0.3, 0.4], [-0.92, 0.3, -0.5], [0.92, 1.35, 0.9], [-0.92, 1.35, -0.2]]) cowl(m, x, y0, z, { h: 0.85, r: 0.12, ry: a, ink: house });
  for (const s of [-1, 1]) davits(m, s, hull.wide(0.55, 1) - 0.08, bd.y(1.0), 1.0, { l: 1.9, b: 0.62, h: 0.32, tall: 0.95, out: 0.24, covered: true, stations: 4 });

  // Wells, hatches, masts and booms.
  const F = poleMast(m, -3.7, hull.deck(-3.7), T.mast, 0.14, 0.045), A = poleMast(m, 3.65, hull.deck(3.65), T.mast - 1.1, 0.13, 0.05);
  hatch(m, 0, hull.deck(-2.6), -2.55, 1.7, 1.15, { h: 0.3, cover: INK.hatch, coaming: INK.redLead }); hatch(m, 0, hull.deck(2.7), 2.72, 1.7, 1.0, { h: 0.3, cover: INK.hatch, coaming: INK.redLead }); hatch(m, 0, hull.deck(4.55), 4.6, 1.5, 0.95, { h: 0.3, coaming: INK.redLead });
  derricks(m, F, hull.deck(-3.7), 1, 2.6); derricks(m, A, hull.deck(3.65), 1, 2.5);
  m.cast = 0.15;
  stay(m, F.at(T.mast * 0.96), [0, fc.y(-7.1) + 0.1, -7.2]); stay(m, F.at(T.mast * 0.96), A.at(T.mast - 1.25), ROPE); stay(m, A.at(T.mast - 1.3), [0, pp.y(7) + 0.1, 7.1]);
  m.both(() => { for (const [M, z] of [[F, -3.35], [F, -3.0], [A, 4.0], [A, 4.35]]) stay(m, M.at(M.top * 0.72), [hull.wide(hull.at(z), 1), hull.sheer(hull.at(z)), z]); });
  m.cast = 1;
  // Poop: a steering position and a lit companion.
  m.ink = house; m.box(0, pp.y(6.0), 5.95, 0.9, 0.55, 0.7); front(m, 5.59, pp.y(6) + 0.16, -0.35, 0.35, 2, 0.24);
  wheel(m, pp.y(6.7), 6.75, 0.24);
  m.both(() => { const ts = [0.86, 0.92, 0.97, 1]; railing(m, ts.map((t) => { const p = hull.side(t, 1); return [p[0] - 0.05, pp.y(p[2]), p[2] - (t === 1 ? 0.05 : 0)]; }), { h: 0.34, rails: 2 }); });
  m.both(() => { const ts = [0.02, 0.07, 0.13, 0.17]; railing(m, ts.map((t) => { const p = hull.side(t, 1); return [Math.max(0.04, p[0] - 0.05), fc.y(p[2]), p[2]]; }), { h: 0.34, rails: 2 }); });
  hand(m, 0.3, fc.y(-6.4), -6.4, { coat: INK.oilskin }); hand(m, -0.8, hull.deck(3.3), 3.25, { coat: coat(r), ry: 2 });
  sidelights(m, hull, -1.0, 1.0);
  const light = lantern(m, 0, F.at(T.mast * 0.74)[1], F.at(T.mast * 0.74)[2] - 0.22, 1.5), aft = lantern(m, 0, pp.y(7.2) + 0.5, 7.35, 1.2);
  return { mast: light, flag: [0, T.mast + 0.35, F.at(T.mast)[2]], bow: [0, hull.sheer(0) + 0.5, -hull.half], stern: [0, hull.sheer(1) + 0.45, hull.half], funnel: smoke, ports: [[0, y0 + 0.45, zh - 0.9], [0, y1 + 0.5, zh - 0.75], [0, pp.y(6) + 0.3, 5.4], aft] };
}

// Two funnels, four rows of light. In fog she is a street going by.
export function liner(m, T, r) {
  const [body, band] = r.pick([[INK.buff, null], [ink('#a8492f', 0.3, 0.2), null], [INK.paintWhite, INK.black], [INK.buff, INK.paintWhite]]), side = r.pick([INK.hullBlack, INK.hullBlack, INK.hullGreen]);
  const hull = new Hull({
    len: T.len, beam: T.beam, sheer: [3.15, 2.72, 2.42, 2.3, 2.3, 2.36, 2.62], bulwark: 0.24,
    rail: [0.03, 0.5, 0.84, 0.98, 1, 1, 1, 0.96, 0.82, 0.42], water: [0.0, 0.3, 0.68, 0.93, 1, 1, 0.95, 0.76, 0.4, 0.04], floor: [0, 0.14, 0.5, 0.8, 0.88, 0.86, 0.68, 0.36, 0.1, 0.02],
    stem: [0.3, 0.05, 0], stern: [2.2, 1.9, 0], tumble: 0.0, flare: 1.2, thick: 0.09, stations: [0, 0.035, 0.08, 0.14, 0.22, 0.32, 0.44, 0.56, 0.68, 0.78, 0.86, 0.92, 0.965, 1],
    bands: [[0.13, INK.redLead], [0.45, side], [0.78, side], [0.83, INK.ochre], [1, INK.paintWhite]], cap: INK.paintWhite, inner: INK.paintWhite, planks: INK.deck,
  }).build(m);
  hull.rudder(m, { top: 0.15, width: 0.85 });
  const ports = [];
  portholes(m, hull, r, 0.07, 0.93, 34, 0.7, 0.115, 0.82); portholes(m, hull, r, 0.1, 0.9, 31, 0.5, 0.105, 0.7); portholes(m, hull, r, 0.15, 0.85, 26, 0.3, 0.1, 0.5);
  const fc = hull.raise(m, 0, 0.13, 0.42, { side: INK.paintWhite, planks: INK.deck, cap: INK.paintWhite, steps: 3 });

  // Two storeys of white house, a promenade round the upper one.
  const tier = (z0, z1, wide, y, h, roof = INK.deck) => { m.ink = INK.paintWhite; m.box(0, y - 0.05, (z0 + z1) / 2, wide, h + 0.05, z1 - z0, { skip: 'b' }); m.ink = roof; m.box(0, y + h, (z0 + z1) / 2, wide + 0.5, 0.07, z1 - z0 + 0.3); return y + h + 0.07; };
  const d0 = hull.deck(0) + 0.02, y1 = tier(-6.4, 7.0, 3.9, d0, 0.82), y2 = tier(-5.6, 5.9, 3.0, y1, 0.74);
  panes(m, 1.962, d0 + 0.3, -6.1, 6.7, 22, 0.3, r, 0.8); panes(m, 1.512, y1 + 0.24, -5.3, 5.6, 17, 0.32, r, 0.75);
  front(m, -6.415, d0 + 0.3, -1.6, 1.6, 6, 0.3); front(m, -5.615, y1 + 0.24, -1.2, 1.2, 5, 0.32); front(m, 7.015, d0 + 0.3, -1.6, 1.6, 6, 0.3, 1);
  m.both(() => { m.ink = INK.paintWhite; for (let i = 0; i <= 12; i++) m.beam([2.12, y1 - 0.05, lerp(-6.3, 6.9, i / 12)], [2.12, y1 + 0.33, lerp(-6.3, 6.9, i / 12)], 0.04, 0.04, [0, 0, 1], false); railing(m, [[2.12, y1, -6.4], [2.12, y1, 7.05]], { h: 0.34, rails: 2 }); });

  // Bridge, wing to wing.
  m.ink = INK.paintWhite; m.box(0, y2, -4.6, 2.1, 0.72, 1.2); front(m, -5.21, y2 + 0.3, -0.95, 0.95, 5, 0.32); panes(m, 1.062, y2 + 0.3, -5.1, -4.1, 2, 0.3, r, 1);
  m.ink = INK.deck; m.box(0, y2 + 0.72, -4.6, 2.35, 0.06, 1.45); m.box(0, y2, -4.95, 5.3, 0.07, 0.72);
  m.ink = INK.paintWhite; m.box(0, y2 + 0.07, -5.32, 5.3, 0.34, 0.04); m.both(() => { m.box(2.62, y2 + 0.07, -4.98, 0.04, 0.34, 0.7); hand(m, 1.75, y2 + 0.07, -5.0, {}); });
  hand(m, 0, y2 + 0.78, -4.8, { coat: INK.coat });

  const f1 = funnel(m, { y: y2 - 0.05, z: -1.7, h: 4.3, r: 0.68, rake: 0.13, body, band, oval: 1.25, sides: 12 }), f2 = funnel(m, { y: y2 - 0.05, z: 2.5, h: 4.3, r: 0.68, rake: 0.13, body, band, oval: 1.25, sides: 12 });
  m.ink = INK.paintWhite; m.box(0, y2 - 0.02, -1.6, 1.9, 0.4, 2.3); m.box(0, y2 - 0.02, 2.6, 1.9, 0.4, 2.3);
  for (const z of [-3.2, 0.35, 0.95, 4.4]) for (const s of [-1, 1]) cowl(m, s * 0.75, y2, z, { h: 0.95, r: 0.14, ry: s * 0.5, ink: INK.paintWhite });
  // Boats along the edge of the boat deck.
  for (const z of [-2.9, -0.9, 1.1, 3.1, 5.0]) for (const s of [-1, 1]) davits(m, s, 1.62, y2, z, { l: 1.72, b: 0.58, h: 0.34, tall: 0.86, out: 0.2, drop: 0.36, covered: true, stations: 4 });
  // Passengers taking the air.
  for (let i = 0; i < 7; i++) hand(m, r.sign() * 1.85, y1, r.range(-5, 6.4), { coat: coat(r), ry: r.range(-3, 3), h: 0.6 });

  const F = poleMast(m, -7.7, hull.deck(-7.7), T.mast, 0.15, 0.1), A = poleMast(m, 8.1, hull.deck(8.1), T.mast - 1.2, 0.14, 0.1);
  derricks(m, F, hull.deck(-7.7), -1, 2.3); hatch(m, 0, hull.deck(-9.0), -9.0, 1.3, 1.0, { h: 0.22 }); hatch(m, 0, hull.deck(8.9), 8.95, 1.5, 0.95, { h: 0.22 });
  m.cast = 0.15;
  stay(m, F.at(T.mast * 0.95), [0, fc.y(-11) + 0.05, -11.1]); stay(m, F.at(T.mast * 0.97), A.at(T.mast - 1.4), ROPE); stay(m, A.at(T.mast * 0.86), [0, hull.sheer(0.98), 11.0]);
  m.both(() => { for (const [M, z] of [[F, -7.1], [F, -6.7], [A, 8.7], [A, 9.1]]) stay(m, M.at(M.top * 0.72), [hull.wide(hull.at(z), 1), hull.sheer(hull.at(z)), z]); });
  m.cast = 1;
  m.both(() => { const ts = [0.8, 0.86, 0.92, 0.965, 1]; railing(m, ts.map((t) => { const p = hull.side(t, 1); return [p[0] - 0.05, hull.sheer(t) + 0.06, p[2] - (t === 1 ? 0.05 : 0)]; }), { h: 0.3, rails: 1 }); });
  m.ink = INK.paintWhite; m.box(0, hull.deck(9.9), 9.95, 1.2, 0.5, 0.8); front(m, 10.365, hull.deck(9.9) + 0.15, -0.5, 0.5, 2, 0.24, 1);
  m.both(() => anchor(m, [hull.wide(0.045, 0.85) + 0.07, hull.sheer(0.045) * 0.95, hull.z(0.045, 1)], 0.9));
  sidelights(m, hull, -4.9, 1.76);
  const light = lantern(m, 0, F.at(T.mast * 0.72)[1], F.at(T.mast * 0.72)[2] - 0.24, 1.7), aft = lantern(m, 0, hull.sheer(1) + 0.55, 11.3, 1.2);
  for (const z of [-5, 0, 5]) ports.push([2.4, y1 + 0.4, z], [-2.4, y1 + 0.4, z]);
  return { mast: light, flag: [0, T.mast + 0.4, F.at(T.mast)[2]], bow: [0, hull.sheer(0) + 0.42, -hull.half], stern: [0, hull.sheer(1), hull.half], funnel: f1, funnel2: f2, ports: [...ports, [0, y2 + 0.45, -5.6], aft] };
}

