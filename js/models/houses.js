// Stone and slate: the buildings of the station and of both towns.
// A house stands with the middle of its floor at the origin, front toward -Z, ridge along X. Its walls go on down below
// the floor, so that it can be set into a slope.
import { add, dot, len, mad, mix, sub, tint, unit } from './kit.js';
import { INK } from './palette.js';

const FACES = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 };
// Work on one wall as if standing in front of it: x to the right, y up, z toward you, origin at the foot of the wall.
export function onFace(m, face, w, d, fn) {
  const out = face === 'n' || face === 's' ? d / 2 : w / 2, a = FACES[face];
  m.at(Math.sin(a) * out, 0, Math.cos(a) * out, { ry: a }, fn);
}

// A window or a door on the wall being worked on, (x, y) the middle of its sill. Stone margins stand a little proud.
// `lights` collects the middles of lit panes, for whoever wants to put a glow there.
export function opening(m, x, y, w, h, { door = false, lit = true, margin = INK.granite, bars = 0, leaf = INK.doorGreen, win = -1, lights = null } = {}) {
  const a = w / 2, pane = (x0, y0, x1, y1, z) => m.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  if (margin) {
    m.ink = margin;
    m.box(x, y + h, -0.04, w + 0.36, 0.2, 0.2, { skip: 'n' });
    if (door) m.box(x, y - 0.24, 0.16, w + 0.5, 0.24, 0.5, { skip: 'nb' });
    else m.box(x, y - 0.1, 0, w + 0.3, 0.1, 0.28, { skip: 'n' });
    for (const s of [-1, 1]) m.box(x + s * (a + 0.07), y, -0.04, 0.14, h, 0.2, { skip: 'tbn' });
  }
  if (door) {
    m.ink = leaf; pane(x - a, y, x + a, y + h, 0.02);
    if (lit) { m.ink = INK.window; pane(x - a * 0.7, y + h * 0.8, x + a * 0.7, y + h * 0.95, 0.035); }
    return;
  }
  m.win = win; m.ink = lit ? INK.window : INK.windowDark; pane(x - a, y, x + a, y + h, 0.02); m.win = -1;
  if (lit) lights?.push(m.out([x, y + h / 2, 0.2]));
  if (!bars) return;
  m.ink = INK.paintWhite;
  pane(x - 0.025, y, x + 0.025, y + h, 0.045);
  for (let i = 1; i <= bars; i++) { const q = y + (h * i) / (bars + 1); pane(x - a, q - 0.025, x + a, q + 0.025, 0.045); }
}

// Walls with pointed gables, open below.
export function walls(m, w, d, h, rise, { ink = INK.limewash, base = 1.2, plinth = null } = {}) {
  const a = w / 2, b = d / 2, y = -base;
  m.ink = ink;
  m.quad([-a, y, b], [a, y, b], [a, h, b], [-a, h, b]); m.quad([a, y, -b], [-a, y, -b], [-a, h, -b], [a, h, -b]);
  m.quad([a, y, b], [a, y, -b], [a, h, -b], [a, h, b]); m.quad([-a, y, -b], [-a, y, b], [-a, h, b], [-a, h, -b]);
  m.tri([a, h, b], [a, h, -b], [a, h + rise, 0]); m.tri([-a, h, -b], [-a, h, b], [-a, h + rise, 0]);
  if (plinth) { m.ink = plinth; m.box(0, y, 0, w + 0.14, base + 0.22, d + 0.14, { skip: 'b' }); }
}

// A pitched roof: courses of slate over the walls, a ridge, and raised skews of stone at the gables.
export function pitched(m, w, d, h, rise, { ink = INK.slate, eave = 0.22, over = 0.06, cols = 6, rows = 3, ridge = INK.lead, skew = INK.granite, thick = 0.12 } = {}) {
  const a = w / 2 + over, slope = rise / (d / 2), b = d / 2 + eave, low = h - eave * slope + thick, top = h + rise + thick;
  for (const s of [-1, 1]) {
    m.ink = ink;
    const at = (i, j) => { const t = j / rows; return [-a + (2 * a * i) / cols, low + (top - low) * t, s * b * (1 - t)]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (s < 0) p.reverse();
      m.quad(...p);
    }
    m.ink = tint(ink, 0.6); // the dark edge under the eave
    const e = [[-a, low, s * b], [a, low, s * b], [a, low - thick, s * b], [-a, low - thick, s * b]], u = [[-a, low - thick, s * b], [a, low - thick, s * b], [a, h - 0.02, s * (d / 2)], [-a, h - 0.02, s * (d / 2)]];
    if (s > 0) { e.reverse(); u.reverse(); }
    m.quad(...e); m.quad(...u);
  }
  if (skew) {
    m.ink = skew;
    for (const x of [-1, 1]) for (const s of [-1, 1]) m.beam([x * (a - 0.06), low - 0.02, s * (b + 0.02)], [x * (a - 0.06), top + 0.02, 0], 0.26 + 0.01 * s, 0.2, [0, 1, 0], true);
  } else {
    m.ink = tint(ink, 0.6);
    for (const x of [-1, 1]) for (const s of [-1, 1]) { const q = [[x * a, low, s * b], [x * a, top, 0], [x * a, top - thick, 0], [x * a, low - thick, s * b]]; const u = [[x * a, low - thick, s * b], [x * a, top - thick, 0], [x * (w / 2), top - thick, 0], [x * (w / 2), low - thick, s * b]]; if (x * s > 0) { q.reverse(); u.reverse(); } m.quad(...q); m.quad(...u); } // the verge, and its underside
  }
  m.ink = ridge; m.box(0, top - 0.05, 0, 2 * a, 0.12, 0.24, { top: [1, 0.4], skip: 'b' });
  return top;
}

// A chimney standing through the ridge, with a cope and its pots. Returns where the smoke comes from.
export function chimney(m, x, y, z, { w = 0.6, d = 0.8, h = 1.1, pots = 2, ink = INK.granite, sunk = 1 } = {}) {
  m.ink = ink; m.box(x, y - sunk, z, w, h + sunk, d, { skip: 'b' });
  m.ink = tint(ink, 0.85); m.box(x, y + h, z, w + 0.16, 0.14, d + 0.16);
  for (let i = 0; i < pots; i++) { m.ink = INK.brick; m.box(x, y + h + 0.14, z + (pots > 1 ? (i / (pots - 1) - 0.5) * d * 0.62 : 0), 0.2, 0.34, 0.2, { top: [0.8, 0.8], skip: 'b' }); }
  return m.out([x, y + h + 0.5, z]);
}

// A wall along a path of [x, y, z] feet, its courses going down `deep` below them, mitred at the corners, with a coping.
export function wall(m, path, { h = 0.95, thick = 0.4, deep = 0.8, ink = INK.graniteDark, cope = INK.granite, closed = false } = {}) {
  const n = path.length, flat = (a, b) => unit([b[0] - a[0], 0, b[2] - a[2]]);
  const mitre = path.map((p, i) => {
    const a = path[i || !closed ? Math.max(0, i - 1) : n - 1], b = path[i < n - 1 || !closed ? Math.min(n - 1, i + 1) : 0];
    const u = a === p ? flat(p, b) : flat(a, p), v = b === p ? u : flat(p, b), t = unit(add(u, v)), k = 1 / Math.max(0.5, dot(t, u));
    return [t[2] * k, 0, -t[0] * k]; // to the left, walking along the wall
  });
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n, parts = Math.max(1, Math.round(len(sub(path[j], path[i])) / 1.5));
    for (let k = 0; k < parts; k++) {
      const at = (t, side, y) => add(mad(mix(path[i], path[j], t), mix(mitre[i], mitre[j], t), side), [0, y, 0]), a = k / parts, b = (k + 1) / parts, o = thick / 2, w = o * 0.8, c = o * 0.95;
      m.ink = ink;
      m.quad(at(b, o, -deep), at(a, o, -deep), at(a, w, h), at(b, w, h)); m.quad(at(a, -o, -deep), at(b, -o, -deep), at(b, -w, h), at(a, -w, h));
      const ends = [[a, -1, !closed && i === 0 && k === 0], [b, 1, !closed && i === n - 2 && k === parts - 1]];
      for (const [t, s, bare] of ends) if (bare) { m.ink = ink; m.quad(at(t, -o * s, -deep), at(t, o * s, -deep), at(t, w * s, h), at(t, -w * s, h)); m.ink = cope; m.quad(at(t, -c * s, h), at(t, c * s, h), at(t, c * s, h + 0.13), at(t, -c * s, h + 0.13)); }
      m.ink = cope;
      m.quad(at(b, c, h), at(a, c, h), at(a, c, h + 0.13), at(b, c, h + 0.13)); m.quad(at(a, -c, h), at(b, -c, h), at(b, -c, h + 0.13), at(a, -c, h + 0.13));
      m.quad(at(b, c, h + 0.13), at(a, c, h + 0.13), at(a, -c, h + 0.13), at(b, -c, h + 0.13));
    }
  }
}

// The whole thing. openings: [[face, x, y, w, h, options], ...]. chimneys: list of -1 / 1 for the gable ends. Returns smoke points.
export function house(m, { w = 5, d = 3.2, h = 2.1, rise = 1.5, base = 1.2, ink = INK.limewash, plinth = null, roof = {}, openings = [], chimneys = [-1, 1], stack = {} } = {}) {
  walls(m, w, d, h, rise, { ink, base, plinth });
  pitched(m, w, d, h, rise, roof);
  for (const [face, x, y, ow, oh, o] of openings) onFace(m, face, w, d, () => opening(m, x, y, ow, oh, o));
  return chimneys.map((s) => chimney(m, s * (w / 2 - 0.34), h + rise, 0, { ink, ...stack }));
}
