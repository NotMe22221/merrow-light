// Lofted hulls. A hull is three plan curves (floor, waterline, rail), a sheer line and a profile at each end;
// everything on deck asks the hull where the deck and the sides are, so nothing floats.
import { add, curve, mad, mix, sub, cross, unit, tint } from './kit.js';
import { INK } from './palette.js';
import { clamp01, lerp } from '../core/math.js';

const STATIONS = [0, 0.05, 0.12, 0.21, 0.32, 0.45, 0.58, 0.7, 0.8, 0.88, 0.95, 1];

// spec: len, beam (world units); depth below water.
// rail, water, floor: half-breadths along the ship as shares of beam/2, bow to stern, evenly spaced.
// sheer: height of the rail above water, bow to stern. bulwark: how far the deck lies below the rail.
// stem, stern: [foot, water, rail], how far each level stops short of the ends: rake, counters, cutaway forefoots.
// flare > 1 keeps the bow hollow low down; tumble swells the side below the rail.
// bands: [[top of band 0..1, ink], ...] from the waterline up; under, cap, inner, planks, transom: more inks.
export class Hull {
  constructor(spec) {
    this.s = { depth: 1.05, bulwark: 0.3, flare: 1.3, tumble: 0.05, stations: STATIONS, stem: [0.6, 0.08, 0], stern: [0.6, 0.3, 0], cap: INK.varnish, inner: INK.paintWhite, planks: INK.deck, under: INK.redLead, thick: 0.1, ...spec };
    this.half = this.s.len / 2;
  }

  sheer(t) { return curve(this.s.sheer, t); }
  deckY(t) { return this.sheer(t) - (typeof this.s.bulwark === 'number' ? this.s.bulwark : curve(this.s.bulwark, t)); }
  // Fore and aft position of station t at height share f (-1 keel, 0 waterline, 1 rail).
  z(t, f) {
    const ends = (e) => (f < 0 ? lerp(e[1], e[0], -f) : lerp(e[1], e[2], f ** 0.8));
    return lerp(-this.half + ends(this.s.stem), this.half - ends(this.s.stern), t);
  }
  // Half-breadth of station t at height share f.
  wide(t, f) {
    const s = this.s, b = s.beam / 2, water = curve(s.water, t);
    if (f < 0) return Math.max(0.03, b * (f > -0.6 ? lerp(water, curve(s.floor, t), -f / 0.6) : curve(s.floor, t) * lerp(1, 0.3, (-f - 0.6) / 0.4)));
    return Math.max(0.035, b * (lerp(water, curve(s.rail, t), f ** s.flare) + s.tumble * Math.sin(Math.PI * Math.min(1, f * 1.1)) * Math.min(1, water)));
  }
  side(t, f) { return [this.wide(t, f), f < 0 ? f * this.s.depth : f * this.sheer(t), this.z(t, f)]; }
  // Which station crosses a fore-and-aft position at deck level.
  at(z) { return clamp01((z - this.z(0, 1)) / (this.z(1, 1) - this.z(0, 1))); }
  deck(z) { return this.deckY(this.at(z)); }
  room(z) { return this.wide(this.at(z), 0.8) - this.s.thick; } // half-breadth inside the bulwarks

  // A point on the drawn side (facets, not the ideal curve), lifted off it by `out`; for ports, names and stripes.
  skin(t, f, out = 0.02) {
    const T = this.s.stations, i = Math.min(T.length - 2, Math.max(0, T.findIndex((v) => v > t) - 1)), F = this.levels;
    let j = 0;
    while (j < F.length - 2 && F[j + 1] <= f) j++;
    const u = (t - T[i]) / (T[i + 1] - T[i]), v = (f - F[j]) / (F[j + 1] - F[j]);
    const a = this.side(T[i], F[j]), b = this.side(T[i + 1], F[j]), c = this.side(T[i], F[j + 1]), d = this.side(T[i + 1], F[j + 1]);
    const p = mix(mix(a, b, u), mix(c, d, u), v), n = unit(cross(sub(mix(c, d, u), mix(a, b, u)), sub(mix(b, d, v), mix(a, c, v))));
    return { p: mad(p, n, out), n };
  }

  // A small patch lying on the side: w along the ship, h up it. Used for ports, names, draught marks.
  patch(m, t, f, w, h, out = 0.025) {
    const { p, n } = this.skin(t, f, out), a = unit(cross([0, 1, 0], n)), u = cross(n, a);
    m.quad(add(p, add(muls(a, -w / 2), muls(u, -h / 2))), add(p, add(muls(a, w / 2), muls(u, -h / 2))), add(p, add(muls(a, w / 2), muls(u, h / 2))), add(p, add(muls(a, -w / 2), muls(u, h / 2))));
    return p;
  }

  build(m) {
    const s = this.s, T = s.stations, last = T.length - 1;
    this.levels = [-1, -0.6, 0, ...s.bands.map((b) => b[0])];
    const F = this.levels, paint = (i) => (i < 2 ? s.under : s.bands[i - 2][1]);
    const rows = F.map((f) => T.map((t) => this.side(t, f)));
    const inside = (t, y) => { const f = y / this.sheer(t); return [Math.max(0.012, this.wide(t, f) - s.thick), y, this.z(t, f) + (t < 0.02 ? s.thick : t > 0.98 ? -s.thick : 0)]; };
    const h = 0.06, up = (p) => add(p, [0, h, 0]); // the cap rail stands this much above the side
    const top = T.map((t) => up(inside(t, this.sheer(t)))), low = T.map((t) => inside(t, this.deckY(t)));
    m.both(() => {
      m.grid(rows, { flip: true, inkOf: (i) => paint(i) });
      m.ink = s.inner;
      m.grid([low, top], {});
      // The cap rail: a bright line round the deck, the first thing seen from above.
      m.ink = s.cap;
      const outer = rows[F.length - 1].map((p) => add(p, [0.035, 0, 0]));
      m.grid([rows[F.length - 1], outer, outer.map(up), top], { flip: true });
    });
    // Deck, in planked strips with a little camber.
    const lanes = [-1, -0.5, 0, 0.5, 1];
    const across = lanes.map((u) => low.map((p) => [p[0] * u, p[1] + 0.035 * s.beam * (1 - u * u) * (p[0] / s.beam), p[2]]));
    const dark = tint(s.planks, 0.88);
    m.grid(across, { inkOf: (i, j) => ((i + j) % 2 ? s.planks : dark) });
    // Flat across the stern, inside and out, and across the bow of anything too bluff for the stem to cover.
    const plate = (j, aft) => {
      const across = ([x, y, z]) => [[-aft * x, y, z], [aft * x, y, z]], rail = rows[F.length - 1][j], z0 = rail[2] + 0.02 * aft, z1 = top[j][2] - 0.03 * aft;
      m.grid(rows.map((row) => across(row[j])), { inkOf: (i) => (aft > 0 && i >= 2 && s.transom) || paint(i) });
      m.ink = s.inner; m.grid([across(low[j]), across(top[j])], { flip: true });
      m.ink = s.cap; m.box(0, rail[1], (z0 + z1) / 2, rail[0] * 2 + 0.07, h + 0.01, Math.abs(z0 - z1));
    };
    plate(last, 1);
    if (rows[F.length - 1][0][0] > 0.06) plate(0, -1);
    // Stem and keel: one bent timber.
    m.ink = s.stemInk || tint(paint(3), 0.9);
    const w = 0.1, prow = F.map((f) => [0, f < 0 ? f * s.depth : f * this.sheer(0), this.z(0, f) - 0.03]);
    prow.push([0, this.sheer(0) + 0.14, this.z(0, 1) - 0.05]);
    for (let i = 0; i < prow.length - 1; i++) if (i % 2 === 0 || i === prow.length - 2) m.beam(prow[i], prow[Math.min(i + 2, prow.length - 1)], w, 0.12, [0, 0, 1], i >= prow.length - 2);
    return this;
  }

  // Raise the side above the rail between two stations with its own deck: forecastles, bridges, poops.
  raise(m, t0, t1, h, { side, planks = this.s.planks, cap = this.s.cap, inset = 0, steps = 4, front = side, back = side } = {}) {
    const ts = Array.from({ length: steps + 1 }, (_, i) => lerp(t0, t1, i / steps));
    const base = (t) => { const p = this.side(t, 1); return [Math.max(0.03, p[0] - inset), p[1] - (inset ? 0.3 : 0), p[2]]; };
    const lift = (p) => [p[0], p[1] + h + (inset ? 0.3 : 0), p[2]], B = ts.map(base), U = B.map(lift);
    m.both(() => {
      m.ink = side; m.grid([B, U], { flip: true });
      m.ink = cap; const O = U.map((p) => add(p, [0.045, 0, 0])), O2 = O.map((p) => add(p, [0, 0.07, 0])), I = O2.map((p) => [Math.max(0, p[0] - 0.13), p[1], p[2]]);
      m.grid([U, O, O2, I], { flip: true });
      m.ink = planks; m.grid([I, I.map((p) => [0, p[1], p[2]])], { flip: true });
      m.ink = cap; for (const [i, flip] of [[0, true], [steps, false]]) m.grid([[U[i], O[i]], [[U[i][0], O2[i][1], U[i][2]], O2[i]]], { flip }); // the ends of the coping
    });
    const wall = (i, face, paint) => { // across the ship; at a break it goes on down to the deck, narrowing with the hull below the rail
      const [x, y, z] = B[i], y0 = this.deck(z) - 0.05, P = [[x, y], [x, U[i][1] + 0.07]];
      if (ts[i] > 0.01 && ts[i] < 0.99) P.unshift([Math.min(x, this.skin(ts[i], y0 / this.sheer(ts[i])).p[0] - 0.06), y0]);
      m.ink = paint; m.grid(P.map(([w, h]) => [[-w, h, z], [w, h, z]]), { flip: face < 0 });
    };
    if (t0 > 0.01) wall(0, -1, front); else wall(0, -1, side);
    wall(steps, 1, back);
    return { y: (z) => lerp(U[0][1], U[steps][1], clamp01((z - U[0][2]) / (U[steps][2] - U[0][2]))) + 0.08, z0: U[0][2], z1: U[steps][2] };
  }

  // Blade, stock and a pair of gudgeons.
  rudder(m, { top = 0.35, width = 0.55, paint = this.s.under } = {}) {
    const z = this.half - this.s.stern[1] + 0.02, d = -this.s.depth;
    m.ink = paint;
    m.beam([0, d, z + width * 0.45], [0, top, z + width * 0.3], 0.09, width, [0, 0, 1]);
    m.ink = INK.iron;
    m.box(0, -0.02, z + 0.05, 0.13, 0.07, 0.3);
  }
}

const muls = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
