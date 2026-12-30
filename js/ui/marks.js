// Every small drawing in the interface: flags, vessels, lamps, instruments and pen marks.
// They are drawn the way a chart or a ledger would draw them, one weight of line, no shading.
import { rng, hashString } from '../core/math.js';
import { HAVENS } from '../core/const.js';
import { drawing, s } from './dom.js';

// --- Havens. Shape says it as well as colour. ---
const FLAGS = {
  pennant: 'M2.5 2 21 7 2.5 12Z',
  square: 'M2.5 2H17V12H2.5Z',
  swallowtail: 'M2.5 2H21L16 7l5 5H2.5Z',
};

export const havenName = (id) => HAVENS[id]?.name ?? 'open sea';

export function flag(haven, cls = '') {
  const H = HAVENS[haven] || HAVENS.sea;
  const shape = FLAGS[H.flag];
  return drawing('0 0 23 18', `.flag${cls}`,
    shape && s('path.flag-cloth', { d: shape, fill: H.color }),
    s('path.flag-staff', { d: shape ? 'M2 1V17.5' : 'M2 17.5V6M-1 6H5' }));
}

// --- Vessels, side on, bow to the right. f: filled shapes, l: lines. ---
const squares = (x, tops) => tops.map(([y, w, d]) => `M${x - w} ${y}h${w * 2}l.8 ${d}h${-(w * 2 + 1.6)}Z`).join('');
const VESSELS = {
  smack: { f: 'M5 22.5 42 21.5C41 25 39.5 27.5 37 28H11C8 27.5 6 25.5 5 22.5ZM20 20.5 8 19.5 10 9 20 6ZM22 5.5 40 20.3 22 20Z', l: 'M21 22V3.5M40 21.8 46.5 19.8' },
  cutter: { f: 'M4 23 44 22C42.5 26 40 28 37 28H12C8 28 5.5 26 4 23ZM21 21 6 20.5 9.5 10.5 21 7.5ZM20.6 6.4 12 9 20.6 2.5ZM23.4 4 45 20.4 35 20.8ZM23.4 9 32.4 21H23.4Z', l: 'M22 23V1' },
  brig: { f: `M3.5 21.5 6 23H40L44.5 21C43.5 25.5 41 28 38 28H10C7 28 5 25.5 3.5 21.5Z${squares(16, [[15.8, 5.6, 5.4], [10, 4.6, 5], [5, 3.6, 4.2]])}${squares(31, [[15.8, 5.2, 5.4], [10, 4.3, 5], [5, 3.3, 4.2]])}M37.4 9.5 45.6 19.6 38.6 20Z`, l: 'M16 23V2.5M31 23V2.5M43 21.6 47.5 19.4' },
  steamer: { f: 'M3 20.5H45.5L43 28H6ZM14 16H32.5V19.6H14ZM21.4 7.6 26.2 7V15.2H21.4Z', l: 'M9 20V6.5M39 20V6.5M23 5C19.5 1.6 14.5 5.6 5 2.6' },
  barge: { f: 'M3 23.5 44 23 42.5 28H6ZM17.4 7.6V21.5L5 20.6 7.4 6ZM19.4 8.5 33 21.8H19.4Z', l: 'M18.4 23V4.5M18.4 21.5 6 3.5' },
  whaler: { f: `M3 21.4 45 20.4C44 25.5 42 28 39 28H8C5 27.5 3.5 25 3 21.4ZM10.4 8.4 3.8 10.4 5 19 10.4 19.5Z${squares(22.5, [[13.6, 5, 5.8], [7, 4, 5.6]])}${squares(34, [[14, 4.4, 5.4], [8, 3.6, 5]])}`, l: 'M11.4 21V6M22.5 21V3M34 21V4.5M44 20.8 47.6 18.6' },
  liner: { f: 'M1 18.6H47L44 28H5ZM10 13.8H37.5V17.6H10ZM16.6 4.6 21.4 4V13H16.6ZM26.4 4.6 31.2 4V13H26.4Z', l: 'M6 18V4M42 18V4M18 2.2C14.5.4 11 2.8 6.4 1.4' },
  lugger: { f: 'M6 23 42 22.4C41 26.5 39 28 36 28H12C9 28 7 26 6 23ZM10 10 21 6.4 22 21.2H9.4ZM26 9 36 5 38 20.6H25.4Z', l: 'M16 23V5M31 23V3.6' },
  lifeboat: { f: 'M8 22C14 24.2 34 24.2 41 21.4 40 26 36 28.4 32 28.4H17C12 28.4 9 26 8 22ZM14.4 20.8a1.9 1.9 0 1 1 3.8 0ZM21.4 21.4a1.9 1.9 0 1 1 3.8 0ZM28.4 21a1.9 1.9 0 1 1 3.8 0Z', l: 'M17 24 11 30.5M25 24.4 20.5 31M33 24 29.5 30.5' },
  merrow: { f: 'M1 28C3.4 19.6 10 19.6 12.6 28ZM14 28C17 14.6 26.4 14.6 30 28ZM31.6 28C31.6 20 35.4 14.4 41 14.6 45.4 14.8 47.6 18 46.8 21 45.4 23.6 40.6 22.6 40 28ZM17.6 18.6 21 12.8 23.4 17.2ZM5 22.6 7.4 18.4 9 22.4Z', l: '' },
};
VESSELS.ghost = VESSELS.brig;

export function vessel(kind, cls = '') {
  const V = VESSELS[kind] || VESSELS.smack;
  return drawing('0 0 48 32', `.vessel${kind === 'ghost' ? '.faint' : ''}${cls}`,
    s('path.vessel-body', { d: V.f }), V.l && s('path.vessel-line', { d: V.l }));
}

// --- Lamps: one for each thing done right in a night. ---
export function lamp(lit) {
  return drawing('0 0 40 54', `.lamp${lit ? '.lit' : ''}`,
    s('ellipse.lamp-halo', { cx: 20, cy: 31, rx: 19, ry: 21 }),
    s('path.lamp-glass', { d: 'M12.5 19.5H27.5L30 42H10Z' }),
    s('path.lamp-flame', { d: 'M20 24c4 5.6 5 8.2 5 10.8a5 5 0 0 1-10 0C15 32.2 16.5 29.6 20 24Z' }),
    s('path.lamp-wick', { d: 'M20 33.5V41' }),
    s('path.lamp-iron', { d: 'M14.5 11.5h11L30 18.5H10ZM8.5 42.5h23V47.5h-23Z' }),
    s('path.lamp-wire', { d: 'M20 11.5V8.5M16 6.5a4 4 0 1 1 8 0 4 4 0 0 1-8 0M16.2 19.5 15 42M23.8 19.5 25 42M11.3 30.5H28.7' }));
}

// --- Things to press at sea. Each is drawn twice: a dark casing first, so it holds up over the beam. ---
// The class must not be the name of a screen: `pause` is one.
const cased = (viewBox, cls, kids) => drawing(viewBox, `.icon${cls}`, s('g.casing', kids()), s('g.face', kids()));
export const icon = {
  horn: () => cased('0 0 28 28', '.horn', () => [
    s('path.solid', { d: 'M3.5 11.8V16.2L7.5 15.8 19 21V7L7.5 12.2Z' }), s('path', { d: 'M8.5 16.5V21.5M22.5 9.5Q25.5 14 22.5 18.5' })]),
  rocket: () => cased('0 0 28 28', '.rocket', () => [
    s('path.solid', { d: 'M14 2.5 17.8 8.5V16.5H10.2V8.5Z' }), s('path', { d: 'M14 16.5V26M5.5 5.5 7.5 7.2M22.5 5.5 20.5 7.2M4.5 12H7M23.5 12H21' })]),
  pause: () => cased('0 0 28 28', '.two-bars', () => [s('path', { d: 'M10 7V21M18 7V21' })]),
};

// The night, from sundown to sunup, as the moon crosses it. Everything but the moon stands still.
// marks: the times (0..1) at which ships are due; r: radius of the arc; half: half its angle in radians.
export function nightArc({ width, rise, marks = [] }) {
  const half = width / 2, r = (half * half + rise * rise) / (2 * rise), spread = Math.asin(half / r);
  const pad = 14, w = width + pad * 2, top = 13, cy = top + r;
  const at = (t, d = 0) => { const a = (t * 2 - 1) * spread; return [w / 2 + Math.sin(a) * (r + d), cy - Math.cos(a) * (r + d)]; };
  const tick = (t, a, b) => { const p = at(t, a), q = at(t, b); return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };
  const [x0, y0] = at(0), [x1, y1] = at(1);
  const line = `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`;
  let ticks = '';
  for (let i = 1; i < 8; i++) ticks += tick(i / 8, 0, i === 4 ? -7 : -4);
  const sun = (x, y) => s('path.arc-sun', { d: `M${x - 4.5} ${y + 0.5}a4.5 4.5 0 0 1 9 0Z` });
  const kids = () => [s('path.arc-line', { d: line }), s('path.arc-ticks', { d: ticks }), sun(x0, y0), sun(x1, y1)];
  const height = Math.ceil(y0 + 6);
  const el = drawing(`0 0 ${w} ${height}`, '.arc', s('g.casing', kids()), s('g.face', kids()),
    marks.map((t) => { const [cx, my] = at(t, 5.5); return s('circle.arc-due', { cx: cx.toFixed(1), cy: my.toFixed(1), r: 1.4 }); }));
  el.setAttribute('width', w); el.setAttribute('height', height);
  return { el, w, height, cx: w / 2, cy, r, spread };
}

// The lamp's pressure. The needle is a separate element, so that moving it is one transform.
export const GAUGE_SWEEP = 260;
export function gaugeFace(low) {
  const at = (v, r) => { const a = ((v - 0.5) * GAUGE_SWEEP * Math.PI) / 180; return [50 + Math.sin(a) * r, 50 - Math.cos(a) * r]; };
  const arc = (a, b, r) => { const p = at(a, r), q = at(b, r); return `M${p[0].toFixed(2)} ${p[1].toFixed(2)}A${r} ${r} 0 ${(b - a) * GAUGE_SWEEP > 180 ? 1 : 0} 1 ${q[0].toFixed(2)} ${q[1].toFixed(2)}`; };
  let ticks = '';
  for (let i = 0; i <= 10; i++) { const p = at(i / 10, 37), q = at(i / 10, i % 5 ? 32.5 : 29); ticks += `M${p[0].toFixed(2)} ${p[1].toFixed(2)}L${q[0].toFixed(2)} ${q[1].toFixed(2)}`; }
  const p = at(low, 38.5), q = at(low, 27);
  return drawing('0 0 100 100', '.gauge-face',
    s('defs', s('linearGradient', { id: 'ml-brass', x1: 0.15, y1: 0, x2: 0.85, y2: 1 },
      [[0, '#f0d9a4'], [0.3, '#c39c55'], [0.62, '#7c5c2a'], [0.86, '#c9a560'], [1, '#8d6a33']].map(([o, c]) => s('stop', { offset: o, 'stop-color': c })))),
    s('circle.gauge-rim', { cx: 50, cy: 50, r: 49 }),
    s('circle', { cx: 50, cy: 50, r: 45, fill: 'none', stroke: 'url(#ml-brass)', 'stroke-width': 5 }),
    s('circle.gauge-glass', { cx: 50, cy: 50, r: 42.5 }),
    s('path.gauge-low', { d: arc(0, low, 34.5) }),
    s('path.gauge-arc', { d: arc(low, 1, 37) }),
    s('path.gauge-ticks', { d: ticks }),
    s('path.gauge-mark', { d: `M${p[0].toFixed(2)} ${p[1].toFixed(2)}L${q[0].toFixed(2)} ${q[1].toFixed(2)}` }),
    s('path.gauge-flame', { d: 'M50 66c3.6 5 4.8 7.2 4.8 9.6a4.8 4.8 0 0 1-9.6 0C45.2 73.2 46.8 71 50 66Z' }));
}
export const gaugeNeedle = () => drawing('0 0 100 100', '.gauge-needle',
  s('path', { d: 'M50 15 52.2 50 51.6 61H48.4L47.8 50Z' }), s('circle', { cx: 50, cy: 50, r: 4.6 }));

// The place where she will strike: two strokes of a red pencil.
export const dangerMark = () => {
  const d = 'M11.5 10.5 36 37M37 11 11 36.5';
  return drawing('0 0 48 48', '.danger-mark', s('path.casing', { d }), s('path.face', { d }));
};
export const inwardMark = () => {
  const d = 'M4 3 13 10 4 17';
  return drawing('0 0 18 20', '.inward', s('path.casing', { d }), s('path.face', { d }));
};

// --- Pen marks. Stretched to fit whatever they are drawn round or through. ---
export function inkRing(seed) {
  const r = rng(hashString(String(seed))), j = (v, a) => (v + r.range(-a, a)).toFixed(1);
  return s('svg.ring', { viewBox: '0 0 100 40', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { pathLength: 1, d: `M${j(16, 4)} ${j(27, 2)}C${j(0, 1)} ${j(15, 3)} ${j(18, 3)} ${j(3, 1)} ${j(52, 4)} ${j(3, 1)}C${j(86, 3)} ${j(3, 1)} ${j(99, 0.8)} ${j(12, 2)} ${j(97, 1)} ${j(21, 2)}C${j(95, 2)} ${j(34, 2)} ${j(70, 4)} ${j(38, 0.8)} ${j(43, 4)} ${j(37, 1)}C${j(17, 3)} ${j(36, 1)} ${j(1, 0.8)} ${j(29, 2)} ${j(4, 1)} ${j(19, 2)}C${j(7, 2)} ${j(10, 1)} ${j(26, 3)} ${j(5, 1)} ${j(44, 4)} ${j(5.5, 1)}` }));
}

export function inkStrike(seed) {
  const r = rng(hashString(String(seed))), y = () => r.range(2.4, 7.6).toFixed(1);
  return s('svg.strike', { viewBox: '0 0 600 10', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { pathLength: 1, d: `M1 ${y()}C70 ${y()} 130 ${y()} 205 ${y()}S330 ${y()} 402 ${y()}S540 ${y()} 599 ${y()}` }));
}

// Yes, in a box.
export const inkTick = () => drawing('0 0 26 26', '.tick', s('path', { pathLength: 1, d: 'M4.5 13.5C7 15 9 18.5 10.4 22 12.8 13.5 17.5 6.5 24.5 1.5' }));

// A drop of ink that landed where it liked.
export function inkBlot(seed, cls = '') {
  const r = rng(hashString(String(seed)));
  const blob = (cx, cy, size, rough) => {
    const n = 11, pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, d = size * r.range(1 - rough, 1 + rough); return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; });
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = (p) => p.map((v) => v.toFixed(1)).join(' ');
    return `M${f(mid(pts[n - 1], pts[0]))}${pts.map((p, i) => `Q${f(p)} ${f(mid(p, pts[(i + 1) % n]))}`).join('')}Z`;
  };
  let d = blob(30, 30, 11, 0.2);
  for (let i = 0; i < 4; i++) { const a = r.range(0, 6.28), k = r.range(17, 27); d += blob(30 + Math.cos(a) * k, 30 + Math.sin(a) * k, r.range(0.8, 2.4), 0.25); }
  return drawing('0 0 60 60', `.blot${cls}`, s('path', { d }));
}
