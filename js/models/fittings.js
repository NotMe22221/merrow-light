// Deck furniture shared by every vessel. All of it stands on a height the hull gives.
import { add, mad, tint, unit, sub } from './kit.js';
import { INK } from './palette.js';
import { TAU } from '../core/math.js';

export function hatch(m, x, y, z, w, d, { h = 0.16, cover = INK.hatch, coaming = INK.deckDark, bars = 2 } = {}) {
  m.ink = coaming; m.box(x, y - 0.06, z, w, h + 0.06, d, { skip: 'b' });
  m.ink = cover; m.box(x, y + h, z, w * 0.92, 0.07, d * 0.92, { top: [0.96, 0.96], skip: 'b' });
  m.ink = tint(cover, 0.7);
  for (let i = 0; i < bars; i++) m.box(x, y + h + 0.07, z + d * 0.92 * ((i + 0.5) / bars - 0.5), w * 0.94, 0.03, 0.06, { skip: 'b' });
}

// A sliding-hatch companion with a lit doorway facing aft (or forward).
export function companion(m, x, y, z, { w = 0.55, h = 0.5, d = 0.6 } = {}) {
  m.ink = INK.varnish; m.box(x, y - 0.05, z, w, h + 0.05, d, { top: [0.96, 0.96], skip: 'b' });
  m.ink = tint(INK.varnish, 0.8); m.box(x, y + h, z - 0.03, w * 1.12, 0.06, d * 1.06);
  const p = z + d / 2 + 0.012, a = w * 0.3;
  m.ink = INK.window; m.quad([x - a, y + 0.08, p], [x + a, y + 0.08, p], [x + a, y + h * 0.86, p], [x - a, y + h * 0.86, p]);
  return m.out([x, y + h * 0.5, p]);
}

// A pitched skylight with warm panes.
export function skylight(m, x, y, z, { w = 0.6, d = 0.8 } = {}) {
  const h = 0.34;
  m.ink = INK.varnish; m.box(x, y - 0.05, z, w, h * 0.5 + 0.05, d, { skip: 'bt' });
  const y0 = y + h * 0.5, y1 = y + h, a = w / 2, b = d / 2;
  m.ink = INK.varnish; m.tri([x - a, y0, z + b], [x + a, y0, z + b], [x, y1, z + b]); m.tri([x + a, y0, z - b], [x - a, y0, z - b], [x, y1, z - b]);
  m.ink = { ...INK.window, glow: 0.55 };
  m.quad([x + a, y0, z + b], [x + a, y0, z - b], [x, y1, z - b], [x, y1, z + b]);
  m.quad([x - a, y0, z - b], [x - a, y0, z + b], [x, y1, z + b], [x, y1, z - b]);
  return m.out([x, y1 + 0.05, z]);
}

export function barrel(m, x, y, z, { r = 0.15, h = 0.36, ink = INK.plank, lying = false } = {}) {
  m.at(x, y + (lying ? r : 0), z, { rx: lying ? Math.PI / 2 : 0 }, () => {
    const o = lying ? -h / 2 : 0;
    m.ink = ink;
    m.lathe([...(lying ? [[0, o]] : []), [r * 0.82, o], [r, o + h / 2], [r * 0.82, o + h], [0, o + h]], 6, { round: false });
  });
}

// A windlass or capstan: a waisted drum on a bed.
export function capstan(m, x, y, z, s = 1) {
  m.ink = INK.iron;
  m.lathe([[0.2 * s, 0], [0.12 * s, 0.12 * s], [0.12 * s, 0.26 * s], [0.18 * s, 0.34 * s], [0, 0.38 * s]].map(([r, h]) => [r, y + h]), 6, { round: false, x, z });
}
export function windlass(m, y, z, w) {
  m.ink = INK.plankDark; for (const s of [-1, 1]) m.box((s * w) / 2, y, z, 0.1, 0.36, 0.2);
  m.ink = INK.iron; m.tube([[-w / 2 - 0.12, y + 0.24, z], [w / 2 + 0.12, y + 0.24, z]], 0.1, 6, { smooth: false });
}

// A steering wheel on its box, facing the helmsman aft.
export function wheel(m, y, z, r = 0.3) {
  m.ink = INK.varnish; m.box(0, y, z - 0.12, 0.3, r * 1.3, 0.24, { top: [0.8, 0.8], skip: 'b' });
  m.ink = INK.sparDark;
  const c = [0, y + r * 1.35, z + 0.06], n = 6, p = (i, k) => add(c, [Math.cos((i / n) * TAU) * k, Math.sin((i / n) * TAU) * k, 0]);
  for (let i = 0; i < n; i++) { m.rope(p(i, r), p(i + 1, r), 0.028); if (i < n / 2) m.rope(p(i, r * 1.3), p(i + n / 2, r * 1.3), 0.02); }
}

// A lantern in an iron cage: lit glass between a base and a hood. Returns its centre in model space.
export function lantern(m, x, y, z, s = 1) {
  m.ink = INK.black; m.box(x, y - 0.13 * s, z, 0.16 * s, 0.05 * s, 0.16 * s);
  m.ink = INK.lantern; m.box(x, y - 0.08 * s, z, 0.13 * s, 0.17 * s, 0.13 * s, { skip: 'tb' });
  m.ink = INK.black; m.box(x, y + 0.09 * s, z, 0.2 * s, 0.09 * s, 0.2 * s, { top: [0.3, 0.3] });
  return m.out([x, y, z]);
}

// Red to port, green to starboard, on short boards.
export function sidelights(m, hull, z, lift = 0.25) {
  const t = hull.at(z), x = hull.wide(t, 1) - 0.02, y = hull.sheer(t) + lift;
  for (const s of [-1, 1]) {
    m.ink = INK.black; m.box(s * (x - 0.02), y - 0.1, z + 0.08, 0.05, 0.24, 0.34);
    m.ink = s < 0 ? INK.port : INK.starboard; m.box(s * (x + 0.05), y - 0.05, z, 0.1, 0.13, 0.12);
  }
}

export function anchor(m, p, s = 1) {
  m.ink = INK.iron;
  const top = p, foot = add(p, [0.03, -0.55 * s, 0.05 * s]);
  m.rope(top, foot, 0.035 * s); m.rope(add(foot, [0, 0.12 * s, -0.22 * s]), foot, 0.035 * s); m.rope(foot, add(foot, [0, 0.12 * s, 0.22 * s]), 0.035 * s);
  m.ink = INK.plankDark; m.rope(add(top, [0, -0.06 * s, -0.22 * s]), add(top, [0, -0.06 * s, 0.22 * s]), 0.035 * s);
}

// A small open boat, bow at -Z: planked outside, thwarts within, or a canvas cover on. Used on davits, chocks and beaches.
export function boat(m, x, y, z, { l = 2.2, b = 0.72, h = 0.36, ry = 0, rx = 0, rz = 0, paint = INK.paintWhite, inside = INK.plank, covered = false, strake = null, stations = 6, square = false } = {}) {
  m.at(x, y, z, { ry, rx, rz }, () => {
    const T = Array.from({ length: stations + 1 }, (_, i) => i / stations);
    const plan = (t) => Math.max(0.005, (b / 2) * Math.sin(Math.PI * t * (square ? 0.72 : 1)) ** 0.62), rise = (t) => h * (0.86 + 0.75 * (t - 0.52) ** 2 * 2);
    const top = T.map((t) => [plan(t), rise(t), (t - 0.5) * l]), bilge = T.map((t) => [plan(t) * 0.78, h * 0.36 + rise(t) * 0.05, (t - 0.5) * l * 0.93]), keel = T.map((t) => [0, h * 0.22 * Math.abs(2 * t - 1) ** 3, (t - 0.5) * l * 0.88]);
    const lip = top.map((p) => [Math.max(0, p[0] - 0.045), p[1] - 0.01, p[2]]), floor = T.map((t) => [plan(t) * (0.55 - 0.25 * Math.abs(2 * t - 1) ** 3), h * 0.32, (t - 0.5) * l * 0.88]);
    m.both(() => {
      m.grid([keel, bilge, top], { flip: true, inkOf: (i) => (i ? strake || paint : paint) });
      if (covered) { m.ink = INK.canvasOld; m.grid([top, top.map((p) => [0, p[1] + 0.12 * (1 - (2 * (p[2] / l)) ** 2), p[2]])], { flip: true }); }
      else {
        m.ink = inside; m.grid([floor.map((p) => [0, p[1], p[2]]), floor, lip], {});
        m.ink = tint(paint, 0.7); m.grid([top, lip], { flip: true });
      }
    });
    if (square) { // the transom, outside and in
      const [e, g, k, a, b] = [top, bilge, keel, lip, floor].map((row) => row[stations]), over = ([x, y, z]) => [-x, y, z];
      m.ink = strake || paint; m.quad(over(g), g, e, over(e)); m.tri(over(g), k, g);
      if (!covered) { m.ink = inside; m.quad(b, over(b), over(a), a); }
    }
    if (!covered) { m.ink = inside; for (const t of [0.3, 0.52, 0.74]) m.box(0, h * 0.66, (t - 0.5) * l, plan(t) * 1.84, 0.035, l * 0.07, { skip: 'ewb' }); }
  });
}

// A pair of davits with a boat hanging from them, outboard on side s at fore-and-aft position z.
export function davits(m, s, x, y, z, { l = 2.2, drop = 0.55, out = 0.42, tall = 1.0, ...o } = {}) {
  boat(m, s * (x + out), y + tall - drop - 0.3, z, { l, ...o });
  for (const e of [-0.34, 0.34]) {
    const foot = [s * x, y, z + e * l], knee = [s * x, y + tall * 0.75, z + e * l], tip = [s * (x + out), y + tall, z + e * l];
    m.ink = INK.iron; m.tube([foot, knee, tip], 0.045, 3, { caps: false });
    m.ink = INK.hemp; m.rope(tip, [tip[0], y + tall - drop + 0.02, tip[2]], 0.03);
  }
}

// A ventilator cowl turned to `ry`.
export function cowl(m, x, y, z, { h = 0.7, r = 0.11, ry = 0, ink = INK.buff } = {}) {
  m.at(x, y, z, { ry }, () => {
    m.ink = ink; m.tube([[0, 0, 0], [0, h * 0.74, 0], [0, h, -r * 1.3]], [r, r, r * 1.5], 6, { smooth: false });
    m.ink = INK.redLead; const c = [0, h, -r * 1.34], d = unit(sub(c, [0, h * 0.74, 0]));
    const q = mad(c, d, 0.012);
    m.box(q[0], q[1] - r * 0.7, q[2], r * 1.5, r * 1.4, 0.03);
  });
}

// Railings: stanchions along a path with n rails. Good for poops, bridges, galleries.
export function railing(m, path, { h = 0.42, rails = 2, r = 0.022, ink = INK.paintWhite } = {}) {
  m.ink = ink;
  for (let k = 1; k <= rails; k++) for (let i = 0; i < path.length - 1; i++) m.rope(add(path[i], [0, (h * k) / rails, 0]), add(path[i + 1], [0, (h * k) / rails, 0]), r);
  for (let i = 0; i < path.length - 1; i++) m.rope(path[i], add(path[i], [0, h, 0]), r);
  m.rope(path[path.length - 1], add(path[path.length - 1], [0, h, 0]), r);
}
