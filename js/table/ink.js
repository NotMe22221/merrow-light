// Corrections in the keeper's own hand: what each mark looks like when it has been drawn on the printed sheet. Rock is where the pen
// says it is: the outline is the one that sinks ships.
import { TAU, clamp, hash2, lerp, rng } from '../core/math.js';
import { LAMP_H } from '../core/const.js';
import { createField, hazardDist } from '../core/field.js';
import { hazardOf } from './model.js';
import { linesAt, survey } from './outline.js';
import { lengthFor } from './chart.js';
import { REACH, px, py, shadowOf } from './draw.js';
import { layout } from './lettering.js';
import { LEAD, PEN, dot, hatch, pen, pencil, scrawl, scrawlWidth, smooth, wander } from './pen.js';

export const REDINK = '#a32a18'; // for words: red pencil is a shade too light to read by
const scaleOf = (view) => clamp(view.s / 2.9, 0.74, 1.5);

// The true outline of a mark made of rock or sand, and a line drawn clear of it. Worked out once for each mark.
const known = new WeakMap();
function shapeOf(mark) {
  let S = known.get(mark);
  if (!S) {
    const hz = createField({ hazards: [hazardOf(mark)] }).hazards[1], b = hz.bound + 4;
    const map = survey((x, y) => hazardDist(hz, x, y), [hz.cx - b, hz.cy - b, hz.cx + b, hz.cy + b], 0.75);
    S = { hz, edge: linesAt(map, 0, 0.8), clear: linesAt(map, 1.9, 1.3).filter((l) => l.closed).sort((a, c) => c.length - a.length) };
    known.set(mark, S);
  }
  return S;
}
// A line some way off all round a mark, in units: what is ringed when it has been chosen.
const auras = new WeakMap();
export function aura(mark, off) {
  let found = auras.get(mark);
  if (!found || found.off !== off) {
    const at = mark.at || [[mark.x, mark.y, mark.r || 6]], b = [Infinity, Infinity, -Infinity, -Infinity], far = off + 5;
    for (const [x, y, r] of at) { b[0] = Math.min(b[0], x - r - far); b[1] = Math.min(b[1], y - r - far); b[2] = Math.max(b[2], x + r + far); b[3] = Math.max(b[3], y + r + far); }
    // The stones run together a little, so that the line goes round the whole string of them and not into every gap.
    const map = survey((x, y) => { let sum = 0; for (const [cx, cy, r] of at) sum += Math.exp((r - Math.hypot(x - cx, y - cy)) / 2.2); return -Math.log(sum + 1e-9) * 2.2; }, b, 1);
    auras.set(mark, (found = { off, line: linesAt(map, off, 1.2).filter((l) => l.closed).sort((p, q) => q.length - p.length)[0] || [] }));
  }
  return found.line;
}
const onSheet = (view, pts) => pts.map(([x, y]) => [px(view, x), py(view, y)]);
const outline = (pts) => { const p = new Path2D(); pts.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](q[0], q[1])); p.closePath(); return p; };
const boxOf = (pts) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c - a, d - b]; };

// Round an outline in several strokes, the pen coming off the paper between them.
function sketch(ctx, pts, width, seed, { alpha = 0.95, gaps = 0.12 } = {}) {
  const P = wander(pts, { closed: true, gap: 2.6, off: 0.45, seed }), r = rng(seed * 31 + 5);
  for (let i = 0; i < P.length;) {
    const n = r.int(12, 30);
    pen(ctx, P.slice(i, i + n + 2), width * r.range(0.85, 1.2), { seed: seed + i, taper: 0.2, alpha });
    i += n + (r.chance(gaps * 4) ? r.int(1, 3) : -1);
  }
}
const loop = (ctx, pts, width, seed, alpha = 1) => pencil(ctx, smooth(wander(pts, { closed: true, gap: 4, off: 1.5, seed, over: 0.07 }), 2), width, { seed, alpha });

// A current is one long arrow and four short ones beside it: [how far to the side, from, to], in parts of its radius and of its length.
const RUNS = [[0, -0.5, 0.5], [0.42, -0.34, 0.27], [-0.42, -0.3, 0.24], [0.76, -0.16, 0.13], [-0.76, -0.18, 0.14]];
const longOf = (m) => clamp(lengthFor(m.speed), 13, m.r * 1.8);

const DRAW = {
  stack(ctx, view, m, u) {
    const S = shapeOf(m), seed = m.n + 1, r = rng(seed * 19);
    for (const l of S.edge) {
      const pts = onSheet(view, l), shape = outline(pts), box = boxOf(pts);
      ctx.fillStyle = 'rgb(224 234 231 / .92)'; ctx.fill(shape);
      ctx.save(); ctx.clip(shape);
      hatch(ctx, shape, box, { gap: 3.4 * u, width: 0.85 * u, seed, alpha: 0.4, angle: -0.8, color: PEN, tool: pen });
      for (const [x, y] of pts) { // scored in from the edge, hard on the side away from the light
        const top = S.hz.blobs[0], dx = px(view, top.x) - x, dy = py(view, top.y) - y, d = Math.hypot(dx, dy) || 1, dark = 0.5 + 0.5 * (-dx * 0.72 - dy * 0.7) / d;
        if (r() > 0.42 + dark * 0.75) continue;
        const deep = 0.12 + dark * r.range(0.32, 0.78), turn = r.range(-0.22, 0.22);
        pen(ctx, wander([[x, y], [x + (dx - dy * turn) * deep, y + (dy + dx * turn) * deep]], { gap: 3, off: 0.7, seed: seed + Math.round(x) }), (0.9 + dark * 1.5) * u, { seed: Math.round(y), taper: 0.6 });
      }
      ctx.restore();
      sketch(ctx, pts, 2.3 * u, seed, { gaps: 0.05 });
      const dark = pts.filter(([x, y], i) => { const q = pts[(i + 1) % pts.length], c = [px(view, S.hz.blobs[0].x), py(view, S.hz.blobs[0].y)]; return (x - c[0]) * 0.72 + (y - c[1]) * 0.7 > 0 && Math.hypot(q[0] - x, q[1] - y) < 20; });
      if (dark.length > 4) pen(ctx, wander(dark, { gap: 3, off: 0.5, seed: seed + 5 }), 2.2 * u, { seed, taper: 0.4 });
    }
  },
  reef(ctx, view, m, u) {
    const S = shapeOf(m), seed = m.n + 1;
    for (const l of S.edge) {
      const pts = onSheet(view, l);
      hatch(ctx, outline(pts), boxOf(pts), { gap: 5.2 * u, width: 2.1 * u, seed, alpha: 0.62 });
      sketch(ctx, pts, 1.45 * u, seed);
    }
    m.at.forEach(([x, y, r], i) => cross(ctx, px(view, x) + (hash2(i, seed, 1) - 0.5) * 3, py(view, y) + (hash2(i, seed, 2) - 0.5) * 3, clamp(r * view.s * 0.42, 3.2, 8), u, seed + i));
    if (S.clear[0]) loop(ctx, onSheet(view, S.clear[0]), 2.7 * u, seed);
  },
  shoal(ctx, view, m, u) {
    const S = shapeOf(m), seed = m.n + 1, r = rng(seed * 17);
    for (const l of S.edge) {
      const pts = onSheet(view, l), [x, y, w, h] = boxOf(pts), shape = outline(pts), step = 4.3 * u;
      ctx.fillStyle = 'rgb(232 236 222 / .5)'; ctx.fill(shape);
      ctx.save(); ctx.clip(shape);
      for (let j = y; j < y + h; j += step) for (let i = x; i < x + w; i += step) {
        const X = i + r.range(-0.5, 0.5) * step, Y = j + r.range(-0.5, 0.5) * step, near = -hazardDist(S.hz, (X - view.ox) / view.s, (view.oy - Y) / view.s);
        if (r() > 1.1 - near * 0.12) continue;
        dot(ctx, X, Y, r.range(0.55, 1.05) * u, { seed: Math.round(i * 7 + j) });
      }
      ctx.restore();
      const edge = wander(pts, { closed: true, gap: 4.4 * u, off: 0.4, seed });
      edge.forEach(([X, Y], i) => dot(ctx, X, Y, 1.15 * u, { seed: i }));
    }
  },
  wreck(ctx, view, m, u) {
    const x = px(view, m.x), y = py(view, m.y), seed = m.n + 1, k = Math.max(7.5 * u, m.r * view.s * 1.15), side = hash2(seed, 4) < 0.5 ? -1 : 1;
    const at = (list) => list.map(([a, b]) => [x + side * a * k, y + b * k]), S = shapeOf(m);
    if (S.clear[0]) { const pts = onSheet(view, S.clear[0]); hatch(ctx, outline(pts), boxOf(pts), { gap: 5.4 * u, width: 1.8 * u, seed, alpha: 0.4 }); loop(ctx, pts, 2.4 * u, seed); }
    const go = (list, w, o = 0.4) => pen(ctx, smooth(wander(at(list), { gap: 2, off: o, seed: seed + w * 9 }), 1), w * u, { seed, taper: 0.15 });
    const hull = new Path2D(); at([[-1.05, 0.05], [-0.8, 0.5], [0.3, 0.62], [0.95, 0.22], [1.12, -0.42], [0.55, -0.12], [-0.4, 0.02]]).forEach((p, i) => hull[i ? 'lineTo' : 'moveTo'](...p)); hull.closePath();
    ctx.fillStyle = 'rgb(222 232 229 / .9)'; ctx.fill(hull);
    hatch(ctx, hull, [x - k * 1.2, y - k * 0.6, k * 2.4, k * 1.4], { gap: 2.5 * u, width: 0.95 * u, seed, alpha: 0.8, angle: 0.5 * side, color: PEN, tool: pen });
    go([[-1.05, 0.05], [-0.8, 0.5], [0.3, 0.62], [0.95, 0.22], [1.12, -0.42]], 1.9); go([[-1.05, 0.05], [-0.4, 0.02], [0.55, -0.12], [1.12, -0.42]], 1.5);
    go([[-0.35, 0.05], [-0.75, -1.35]], 1.7); go([[-0.95, -0.72], [-0.22, -0.92]], 1.2); go([[0.4, -0.05], [0.2, -0.95]], 1.6);
    go([[-1.6, 0.66], [-1.2, 0.56], [-0.8, 0.7], [-0.3, 0.62], [0.2, 0.74], [0.8, 0.62], [1.5, 0.7]], 1.2, 0.6);
  },
  whirl(ctx, view, m, u) {
    const x = px(view, m.x), y = py(view, m.y), R = m.r * view.s, seed = m.n + 1, way = m.spin;
    const spiral = (from, turns, r0, r1) => { const n = Math.ceil(turns * 26); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = from + way * t * turns * TAU, d = lerp(r0, r1, t ** 0.85) * R; return [x + Math.sin(a) * d, y - Math.cos(a) * d]; }); };
    for (const [from, turns, r0, r1, w] of [[0.4, 1.9, 0.97, 0.26, 2.2], [2.6, 0.8, 0.9, 0.55, 1.5], [4.5, 0.75, 0.96, 0.62, 1.6]]) {
      const P = wander(spiral(from + seed, turns, r0, r1), { gap: 3, off: 0.9, seed: seed + from * 10 }), i = Math.round((0.3 / turns) * P.length), q = P[Math.max(0, i - 3)];
      pen(ctx, P, w * u, { seed, taper: 0.3 });
      arrowhead(ctx, ...P[i], Math.atan2(P[i][0] - q[0], q[1] - P[i][1]), 8.5 * u, 1.6 * u, seed);
    }
    pencil(ctx, wander(spiral(seed, 3.2, 0.34, 0.03), { gap: 3, off: 0.8, seed }), 2.7 * u, { seed });
  },
  current(ctx, view, m, u) {
    const x = px(view, m.x), y = py(view, m.y), fx = Math.sin(m.dir), fy = -Math.cos(m.dir), seed = m.n + 1, long = longOf(m) * view.s, R = m.r * view.s;
    const run = (off, a, b, w, head) => {
      const sway = (hash2(seed, Math.round(off * 9), 3) - 0.5) * 0.09 * long, at = (t, k = 0) => [x + fx * t - fy * (off * R + k), y + fy * t + fx * (off * R + k)];
      const P = smooth(wander([at(a), at(lerp(a, b, 0.33), sway), at(lerp(a, b, 0.67), -sway), at(b)], { gap: 3, off: 0.6, seed: seed + off * 7 }), 3);
      pen(ctx, P, w * u, { seed, taper: 0.06 });
      arrowhead(ctx, ...at(b), m.dir, head * u, w * u, seed);
      return at;
    };
    const at = run(0, -long / 2, long / 2, 2.3, 11);
    for (let i = 0; i < 3; i++) { const t = -long / 2 + 2 + i * 5.5 * u; pen(ctx, wander([at(t), at(t - 6 * u, 7 * u)], { gap: 3, off: 0.3, seed: seed + i }), 1.5 * u, { seed: i, taper: 0.3 }); }
    for (const [off, a, b] of RUNS.slice(1)) run(off, a * long - 4, b * long, 1.35, 6.5);
  },
  fog(ctx, view, m, u) {
    const x = px(view, m.x), y = py(view, m.y), R = m.r * view.s, seed = m.n + 1, r = rng(seed * 13);
    const chalk = ctx.createRadialGradient(x, y, R * 0.2, x, y, R * 1.02);
    chalk.addColorStop(0, 'rgb(240 245 243 / .66)'); chalk.addColorStop(0.72, 'rgb(238 244 242 / .46)'); chalk.addColorStop(1, 'rgb(238 244 242 / 0)');
    ctx.fillStyle = chalk; ctx.beginPath(); ctx.arc(x, y, R * 1.02, 0, TAU); ctx.fill();
    // It lies in banks, one in front of another: humped along the top, with a long flat foot.
    for (const [ox, oy, half, tall] of [[-0.12, -0.42, 0.56, 0.3], [0.2, -0.06, 0.72, 0.32], [-0.14, 0.3, 0.76, 0.3], [0.12, 0.62, 0.56, 0.22]]) {
      const cx = x + (ox + r.range(-0.06, 0.06)) * R, foot = y + (oy + 0.12) * R, w = half * R, top = [];
      const humps = Math.max(3, Math.round(w / (12 * u))), share = Array.from({ length: humps }, () => r.range(0.6, 1.4)), all = share.reduce((a, b) => a + b);
      let at = -w;
      for (const part of share) { // each one starts a little inside the last
        const wide = (part / all) * w * 2, mid = at + wide / 2, rise = tall * R * Math.sqrt(Math.max(0.12, 1 - (mid / w) ** 2)) * r.range(0.75, 1.05);
        for (let k = 0; k <= 8; k++) { const b = lerp(-1.75, 1.75, k / 8); top.push([cx + mid + Math.sin(b) * wide * 0.56, foot - rise * 0.45 - Math.cos(b) * rise * 0.62]); }
        at += wide;
      }
      const bank = new Path2D(); top.forEach((p, i) => bank[i ? 'lineTo' : 'moveTo'](...p)); bank.lineTo(cx + w, foot); bank.lineTo(cx - w, foot); bank.closePath();
      ctx.fillStyle = 'rgb(238 244 242 / .55)'; ctx.fill(bank);
      pen(ctx, wander(top, { gap: 2.4, off: 0.45, seed: seed + oy * 50 }), 1.35 * u, { seed, taper: 0.05, alpha: 0.78 });
      for (const [k, l] of [[0, 1.18], [1, 0.8]]) { const shift = r.range(-0.12, 0.12) * w; pen(ctx, smooth(wander([[cx - w * l + shift, foot + k * 4.6 * u], [cx - w * 0.3, foot + k * 4.6 * u - 1.3 * u], [cx + w * 0.3, foot + k * 4.6 * u + 1.3 * u], [cx + w * l + shift, foot + k * 4.6 * u]], { gap: 3, off: 0.8, seed: seed + k + oy * 9 }), 3), (1.25 - k * 0.2) * u, { seed: seed + k, taper: 0.35, alpha: 0.72 }); }
    }
  },
  fire(ctx, view, m, u) {
    const x = px(view, m.x), y = py(view, m.y), seed = m.n + 1, k = 1.15 * u, at = (list) => list.map(([a, b]) => [x + a * k, y + b * k]);
    ctx.fillStyle = 'rgb(222 232 228 / .85)'; ctx.beginPath(); ctx.arc(x, y - 4 * k, 15 * k, 0, TAU); ctx.fill();
    const flame = new Path2D(), F = at([[0, 6], [-6, 1], [-5.5, -6], [-1.5, -10.5], [0.5, -16], [3, -10], [6.4, -4], [5.6, 2], [0, 6]]);
    smooth(wander(F, { gap: 2.4, off: 0.4, seed }), 2).forEach((p, i) => flame[i ? 'lineTo' : 'moveTo'](...p));
    hatch(ctx, flame, [x - 8 * k, y - 17 * k, 16 * k, 25 * k], { gap: 2.7 * k, width: 2.5 * k, seed, alpha: 0.95, angle: -1.25 });
    pencil(ctx, smooth(wander(F, { gap: 2.4, off: 0.5, seed }), 1), 2.2 * k, { seed });
    for (const a of [-1.15, -0.55, 0.05, 0.65, 1.2]) pencil(ctx, wander([[x + Math.sin(a) * 15 * k, y - 4 * k - Math.cos(a) * 15 * k], [x + Math.sin(a) * 21 * k, y - 4 * k - Math.cos(a) * 21 * k]], { gap: 3, off: 0.4, seed: seed + a * 10 }), 1.9 * k, { seed });
    for (const s of [[[-7, 7], [7, 3.4]], [[-6.4, 3], [7.4, 7.4]]]) pen(ctx, wander(at(s), { gap: 3, off: 0.4, seed }), 2.4 * k, { seed, taper: 0.1 });
  },
};

function cross(ctx, x, y, k, u, seed) {
  const a = (hash2(seed, 3) - 0.5) * 0.4, c = Math.cos(a) * k, s = Math.sin(a) * k;
  pen(ctx, wander([[x - c, y - s], [x + c, y + s]], { gap: 3, off: 0.35, seed }), 1.7 * u, { seed, taper: 0.2 });
  pen(ctx, wander([[x + s, y - c], [x - s, y + c]], { gap: 3, off: 0.35, seed: seed + 3 }), 1.8 * u, { seed, taper: 0.2 });
}
function arrowhead(ctx, x, y, heading, size, width, seed) {
  for (const side of [-1, 1]) { const a = heading + Math.PI + side * 0.46; pen(ctx, wander([[x, y], [x + Math.sin(a) * size, y - Math.cos(a) * size]], { gap: 2.5, off: 0.3, seed: seed + side }), width, { seed, taper: 0.35 }); }
}

export const drawMark = (ctx, view, mark) => DRAW[mark.kind](ctx, view, mark, scaleOf(view));

// The dark a drawn stack throws, shaded in with a lead pencil.
export function drawShadow(ctx, view, mark) {
  const { hz } = shapeOf(mark), pts = onSheet(view, shadowOf(hz.blobs, REACH)), u = scaleOf(view);
  if (pts.length > 4) hatch(ctx, outline(pts), boxOf(pts), { gap: 5.6 * u, width: 1.7 * u, seed: mark.n + 1, alpha: 0.5, angle: 0.62, color: LEAD });
}

// ---- what is written beside them -----------------------------------------------------------------

const feet = (mark) => Math.round(((Math.min(33, 13 + mark.r * 3) / LAMP_H) * 118) / 5) * 5; // measured against the tower, which is known
const halves = (v) => { const whole = Math.floor(v), part = v - whole; return `${whole || ''}${part >= 0.25 && part < 0.75 ? '½' : ''}` || '½'; };
const SAY = {
  stack: (m, small) => `${small ? '' : 'stack, '}${feet(m)} ft`, reef: (m) => ['reef', 'rocks awash', 'reef', 'reef, new'][m.n % 4], shoal: (m) => ['sand', 'sand, soft', 'sandbank'][m.n % 3],
  wreck: (m) => ['wreck', 'old wreck'][m.n % 2], whirl: () => 'whirl', fog: () => 'fog', fire: () => 'false light',
  current: (m) => { const k = halves(Math.round(m.speed * 1.5 * 2) / 2); return `${k} knot${k === '1' || k === '½' ? '' : 's'}`; },
};
const nameOf = (view, mark) => SAY[mark.kind](mark, view.s < 2.2); // on a small chart, only what the sign does not say itself

// ---- the whole of it -----------------------------------------------------------------------------

export const ORDER = ['fog', 'current', 'whirl', 'shoal', 'reef', 'wreck', 'stack', 'fire'];
const labelSize = (view) => clamp(18.5 * scaleOf(view), 16, 25);

// How far a point is from a box.
export const offBox = ([x, y, w, h], X, Y) => Math.hypot(Math.max(x - X, 0, X - x - w), Math.max(y - Y, 0, Y - y - h));

// Finds each mark a place for its label: close by, and as clear as can be of everything else, print and ink. Returns [{ n, text, x, y, wide }]
// with x, y from the mark's own position, so that a label can travel with it. The ice, the thing in the water and whatever is wrong with
// the chart (faults: [{ x, y, text }]) are written in among them.
export function placeLabels(ctx, view, marks, { ice = [], creature = null } = {}, faults = []) {
  const u = scaleOf(view), out = [], full = layout(view).full.map(([x, y, w, h]) => [x - 4, y - 1, w + 8, h + 2, 1]);
  const block = (x, y, r, by, k) => full.push([px(view, x) - r * view.s - by, py(view, y) - r * view.s - by, (r * view.s + by) * 2, (r * view.s + by) * 2, k]);
  for (const m of marks) for (const [x, y, r] of m.at || [[m.x, m.y, { fire: 7, current: 0, whirl: m.r, fog: 0 }[m.kind] ?? m.r]]) if (r) block(x, y, r, 4, m.kind === 'whirl' ? 0.6 : 1.6);
  for (const m of marks) if (m.kind === 'current') for (const [off, a, b] of RUNS) for (let t = 0; t <= 8; t++) { const l = lerp(a, b, t / 8) * longOf(m); block(m.x + Math.sin(m.dir) * l + Math.cos(m.dir) * off * m.r, m.y + Math.cos(m.dir) * l - Math.sin(m.dir) * off * m.r, 1.6, 2, 1.1); }
  for (const f of ice) block(f.x, f.y, f.r, 2, 0.8);
  if (creature) full.push([px(view, creature.x) - 44 * u, py(view, creature.y) - 18 * u, 88 * u, 24 * u, 1.6]);

  // How far a label would be from a mark, in pixels.
  const apart = (box, m) => Math.min(...(m.at || [[m.x, m.y, m.r || 0]]).map(([x, y, r]) => offBox(box, px(view, x), py(view, y)) - r * view.s));

  ctx.save();
  const write = (n, text, ax, ay, find, size = labelSize(view)) => {
    const own = marks.find((m) => m.n === n), others = own ? marks.filter((m) => m !== own && m.kind === own.kind) : [];
    const wide = scrawlWidth(ctx, text, size), places = [];
    // All round something d across, close to it and then a little further off.
    const round = (x, y, d, bias = 0) => { for (const far of [0, 15 * u]) [[1, 0.35], [0.7, 1], [0, 1.15], [-0.7, 1], [-1, 0.35], [-0.8, -0.8], [0, -1], [0.8, -0.8]].forEach(([dx, dy], i) => places.push([x + dx * (d + far + wide / 2 + 2 * u) * (dx && Math.abs(dy) > 0.9 ? 0.75 : 1), y + dy * (d + far + size * 0.45) + size * 0.3, i * 1.5 + bias + far])); };
    find(round, places, wide);
    let best = null, least = Infinity;
    for (const [x, y, bias] of places) {
      const box = [x - wide / 2, y - size * 0.72, wide, size];
      let cost = bias + (box[0] < view.west + 5 || box[1] < view.y0 + 4 || box[0] + wide > view.east - 5 || y > view.y1 - 6 ? 900 : 0);
      for (const [fx, fy, fw, fh, k] of full) { const w = Math.min(box[0] + wide, fx + fw) - Math.max(box[0], fx), h = Math.min(box[1] + size, fy + fh) - Math.max(box[1], fy); if (w > 0 && h > 0) cost += (w * h * k) / 6; }
      for (const m of others) cost += Math.max(0, apart(box, own) + 10 * u - apart(box, m)) * 1.6; // or it would seem to be the name of that one
      if (cost < least) { least = cost; best = [x, y, box]; }
    }
    full.push([...best[2], 2.5]);
    out.push({ n, text, x: best[0] - ax, y: best[1] - ay, wide });
  };
  faults.forEach((f, i) => { const x = px(view, f.x), y = py(view, f.y); write(`fault${i}`, f.text, x, y, (round) => round(x, y, 13), labelSize(view) * FAULT); });
  for (const m of [...marks].sort((a, b) => ORDER.indexOf(b.kind) - ORDER.indexOf(a.kind))) {
    const [ax, ay] = anchor(view, m), R = (m.r || 0) * view.s;
    write(m.n, nameOf(view, m), ax, ay, (round, places, wide) => {
      if (m.at) m.at.forEach(([x, y, r], i) => round(px(view, x), py(view, y), r * view.s + 7 * u, Math.abs(i - (m.at.length - 1) * 0.7) * 2));
      else if (m.kind === 'fog') for (const t of [0.86, 0.5, 0.1, -0.35]) places.push([ax, ay + t * R, (0.86 - t) * 20]);
      else if (m.kind === 'current') for (const k of [0.3, 0.62, 0.95]) round(ax, ay, k * R, k * 8);
      else round(ax, ay, m.kind === 'fire' ? 23 * u : R * (m.kind === 'whirl' ? 1 : 1.35) + 3 * u);
    });
  }
  if (creature) { const x = px(view, creature.x), y = py(view, creature.y); write('creature', 'something ?', x, y, (_, places, wide) => { for (const [dx, dy] of [[0, 1], [0.5, 1], [-0.5, 1], [0, -1.6], [0.5, -1.6], [-0.5, -1.6]]) places.push([x + dx * wide, y + dy * (labelSize(view) + 5 * u), Math.abs(dx) * 6]); }); }
  if (ice.length) write('ice', 'ice', 0, 0, (round) => ice.slice(0, 8).forEach((f, i) => round(px(view, f.x), py(view, f.y), f.r * view.s + 2 * u, i * 2)));
  ctx.restore();
  return out;
}
const anchor = (view, m) => { const [x, y] = m.at ? m.at[0] : [m.x, m.y]; return [px(view, x), py(view, y)]; };
export function boxOfLabel(view, mark, { x, y, wide }) {
  const [ax, ay] = anchor(view, mark), size = labelSize(view);
  return [ax + x - wide / 2, ay + y - size * 0.72, wide, size];
}
export function writeLabel(ctx, view, mark, label) {
  const [x, y] = anchor(view, mark);
  scrawl(ctx, label.text, x + label.x, y + label.y, labelSize(view), { seed: mark.n + 3 });
}

// Red pencil across the place where the last way in has gone.
const FAULT = 1.12;
export function drawFaults(ctx, view, faults, labels) {
  faults.forEach(({ x, y, text }, i) => {
    const X = px(view, x), Y = py(view, y), at = labels.find((l) => l.n === `fault${i}`), d = 9;
    for (const s of [-1, 1]) pencil(ctx, wander([[X - d, Y - d * s], [X + d, Y + d * s]], { gap: 3, off: 0.6, seed: 5 + s }), 3.4, { seed: 3 });
    if (at) scrawl(ctx, text, X + at.x, Y + at.y, labelSize(view) * FAULT, { color: REDINK, seed: 9 });
  });
}

// Every correction on the chart, darkest last.
export function drawInk(ctx, view, marks, labels) {
  for (const m of marks) if (m.kind === 'stack') drawShadow(ctx, view, m);
  for (const kind of ORDER) for (const m of marks) if (m.kind === kind) drawMark(ctx, view, m);
  for (const m of marks) { const label = labels.find((l) => l.n === m.n); if (label) writeLabel(ctx, view, m, label); }
}

// What will be coming down with the wind, and what was seen going round out there.
export function drawVisitors(ctx, view, { ice = [], creature = null }, labels) {
  const u = scaleOf(view), size = labelSize(view), wrote = (n) => labels.find((l) => l.n === n);
  ice.forEach((f, k) => {
    const n = 5 + (k % 3), R = Math.max(5 * u, f.r * view.s * 1.05), x = px(view, f.x), y = py(view, f.y);
    const P = Array.from({ length: n }, (_, i) => { const a = f.rot + ((i + hash2(k, i, 4) * 0.5) / n) * TAU, d = R * (0.78 + 0.4 * hash2(k, i, 5)); return [x + Math.sin(a) * d, y - Math.cos(a) * d * 0.86]; });
    ctx.fillStyle = 'rgb(240 246 245 / .75)'; ctx.fill(outline(P));
    pen(ctx, wander(P, { closed: true, gap: 3, off: 0.35, seed: k + 2 }), 1.35 * u, { seed: k, taper: 0.06, alpha: 0.85 });
    pen(ctx, wander([P[0], [x + R * 0.1, y + R * 0.1], P[Math.floor(n / 2)]], { gap: 3, off: 0.4, seed: k }), 0.9 * u, { seed: k, alpha: 0.6 });
  });
  const cold = wrote('ice');
  if (cold) scrawl(ctx, cold.text, cold.x, cold.y, size, { seed: 4 });
  if (!creature) return;
  const x = px(view, creature.x), y = py(view, creature.y), k = 9.5 * u, said = wrote('creature');
  [[-2.5, 1.25], [0, 1.6], [2.6, 1.1]].forEach(([ox, tall], i) => pen(ctx, smooth(wander([[x + (ox - 1.15) * k, y + k * 0.35], [x + (ox - 0.8) * k, y - tall * k * 0.62], [x + ox * k, y - tall * k], [x + (ox + 0.8) * k, y - tall * k * 0.62], [x + (ox + 1.15) * k, y + k * 0.35]], { gap: 2.4, off: 0.4, seed: i + 7 }), 4), 2.2 * u, { seed: i, taper: 0.25 }));
  pen(ctx, smooth(wander([[x - 4.6 * k, y + 0.5 * k], [x - 2 * k, y + 0.35 * k], [x + 1 * k, y + 0.6 * k], [x + 4.6 * k, y + 0.42 * k]], { gap: 3, off: 0.8, seed: 3 }), 2), 1.2 * u, { seed: 5, taper: 0.3, alpha: 0.75 });
  if (!said) return;
  const right = x + said.x + scrawlWidth(ctx, said.text, size) / 2, mark = scrawlWidth(ctx, '?', size);
  scrawl(ctx, 'something', right - mark * 1.5, y + said.y, size, { align: 'right', seed: 12 });
  scrawl(ctx, '?', right, y + said.y, size * 1.3, { align: 'right', seed: 5, color: REDINK });
}
