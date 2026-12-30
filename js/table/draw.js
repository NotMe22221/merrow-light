// The printed sheet: azure laid paper and everything that was engraved on it. Drawn once for each size of window and kept.
import { TAU, clamp, fbm2, hash2, lerp, noise2, rng } from '../core/math.js';
import { LAMP_H } from '../core/const.js';
import { hazardDist } from '../core/field.js';
import { printed } from './place.js';
import { linesAt, survey } from './outline.js';
import { country, fathomLine, fathoms, hachures, shore, shoreLine } from './relief.js';
import { layout, words, worn } from './lettering.js';

export const PAPER = '#cfdedd', INK = '#16232b';
const ink = (a) => `rgb(22 35 43 / ${a})`;
export const REACH = 135;         // how far the lamp carries, on the sea and on the chart
export const MILE = REACH / 20;   // "a lamp that can be seen for twenty miles"; also a minute of latitude

// view: { s: pixels to a unit, ox, oy: where the lighthouse is, w, h: the sheet, x0, y0, x1, y1: the neat line, inside which the
// engraving is }. Everything below is in CSS pixels.
export const px = (view, x) => view.ox + x * view.s;
export const py = (view, y) => view.oy - y * view.s;

export function drawSheet(ctx, view) {
  const { w, h } = view;
  paper(ctx, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0); ctx.clip();
  const landPath = new Path2D();
  for (const outline of country()) trace(landPath, view, outline, true);
  const seaPath = new Path2D();
  seaPath.rect(-9, -9, w + 18, h + 18);
  seaPath.addPath(landPath);

  water(ctx, view, seaPath);
  worn(ctx, view);
  ground(ctx, view, landPath);
  rocks(ctx, view);
  towns(ctx, view);
  words(ctx, view);
  ctx.restore();
  frame(ctx, view);
  wear(ctx, w, h);
}

function trace(path, view, pts, closed = pts.closed) {
  pts.forEach(([x, y], i) => path[i ? 'lineTo' : 'moveTo'](px(view, x), py(view, y)));
  if (closed) path.closePath();
  return path;
}
const line = (ctx, view, pts, width, alpha) => { ctx.lineWidth = width; ctx.strokeStyle = ink(alpha); ctx.stroke(trace(new Path2D(), view, pts)); };

// ---- paper ---------------------------------------------------------------------------------------

function paper(ctx, w, h) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.34, h * 0.2, 0, w * 0.4, h * 0.4, Math.max(w, h) * 0.8);
  glow.addColorStop(0, 'rgb(236 243 240 / .62)'); glow.addColorStop(0.55, 'rgb(223 233 231 / .18)'); glow.addColorStop(1, 'rgb(150 178 180 / .16)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  // Laid lines from the wires of the mould, and the wider chain lines across them.
  ctx.fillStyle = 'rgb(255 255 255 / .11)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  for (let x = 41; x < w; x += 82) { ctx.fillStyle = 'rgb(20 60 72 / .05)'; ctx.fillRect(x, 0, 1, h); ctx.fillStyle = 'rgb(255 255 255 / .07)'; ctx.fillRect(x + 1, 0, 1, h); }
  // Cloudiness: the pulp never lies quite evenly.
  const cell = 9, cw = Math.ceil(w / cell) + 1, ch = Math.ceil(h / cell) + 1, pulp = document.createElement('canvas'), g = pulp.getContext('2d');
  pulp.width = cw; pulp.height = ch;
  const im = g.createImageData(cw, ch);
  for (let y = 0, k = 0; y < ch; y++) for (let x = 0; x < cw; x++, k += 4) {
    const v = fbm2(x * 0.1, y * 0.145, 4, 5), light = v > 0;
    im.data[k] = light ? 255 : 24; im.data[k + 1] = light ? 255 : 66; im.data[k + 2] = light ? 255 : 78;
    im.data[k + 3] = Math.min(60, Math.abs(v) * (light ? 40 : 30));
  }
  g.putImageData(im, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(pulp, 0, 0, cw * cell, ch * cell);
}

// ---- the sea -------------------------------------------------------------------------------------

function water(ctx, view, sea) {
  const { s } = view;
  ctx.save();
  ctx.clip(sea, 'evenodd');
  ctx.lineJoin = ctx.lineCap = 'round';
  // A hand-laid wash along the shore, in three steps.
  for (const [off, a] of [[13, 0.075], [7, 0.085], [2.6, 0.1]]) for (const l of shoreLine(off, 1.4)) {
    const side = new Path2D(); trace(side, view, l, false);
    const [a0, b0] = [l[0], l[l.length - 1]], east = a0[0] > 0, edge = east ? view.w + 60 : -60;
    if (!l.closed) { side.lineTo(edge, py(view, b0[1])); side.lineTo(edge, py(view, a0[1])); }
    side.closePath();
    ctx.fillStyle = `rgb(62 122 146 / ${a})`;
    ctx.fill(side);
  }
  rhumbs(ctx, view);
  // Water lining: the engraver follows the coast out to sea, lighter each time.
  const gap = Math.max(1.05, 2.5 / s);
  for (let i = 1; i <= 5; i++) for (const l of shoreLine(gap * i * (1 + i * 0.09), 1.3)) line(ctx, view, l, 0.75 - i * 0.07, 0.62 - i * 0.095);
  // Fathom lines, each in its own pattern of dots.
  ctx.lineCap = 'round';
  for (const [depth, dash, a] of [[5, [0.1, 3.4], 0.6], [10, [0.1, 3, 0.1, 6.5], 0.55], [20, [0.1, 3, 0.1, 3, 0.1, 7], 0.5]]) {
    ctx.setLineDash(dash);
    for (const l of fathomLine(depth)) if (l.length > 9) line(ctx, view, l, 1.15, a);
  }
  ctx.setLineDash([]);
  limit(ctx, view);
  ctx.restore();
  soundings(ctx, view);
}

// Where the light stops, and where the great stacks keep it from ever reaching.
function limit(ctx, view) {
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 0.7; ctx.strokeStyle = ink(0.42);
  ctx.beginPath(); ctx.arc(view.ox, view.oy, REACH * view.s, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  for (const hz of printed.hazards) if (hz.kind === 'stack') {
    const dark = shadowOf(hz.blobs, REACH);
    const p = trace(new Path2D(), view, dark, true);
    ctx.save(); ctx.clip(p);
    ctx.lineWidth = 0.5; ctx.strokeStyle = ink(0.3);
    ctx.beginPath();
    const step = Math.max(3.2, view.s * 1.25), [cx, cy] = [px(view, hz.cx), py(view, hz.cy)], R = REACH * view.s;
    for (let k = -R; k < R; k += step) { ctx.moveTo(cx + k - R, cy + R * 0.36); ctx.lineTo(cx + k + R, cy - R * 0.36); }
    ctx.stroke(); ctx.restore();
    ctx.setLineDash([0.1, 2.6]); ctx.lineCap = 'round'; ctx.lineWidth = 0.95; ctx.strokeStyle = ink(0.55); ctx.stroke(p); ctx.setLineDash([]);
  }
  ctx.restore();
}

// The outline of the dark behind something tall, as core/field.js works it out: from its lamp side to where the light comes down
// again beyond it.
export function shadowOf(blobs, far) {
  const near = [], away = [];
  const a0 = Math.atan2(blobs[0].x, blobs[0].y);
  let lo = 0, hi = 0;
  for (const b of blobs) { const d = Math.hypot(b.x, b.y), a = Math.atan2(b.x * Math.cos(a0) - b.y * Math.sin(a0), b.x * Math.sin(a0) + b.y * Math.cos(a0)), half = Math.asin(Math.min(0.99, (b.r * 0.94) / d)); lo = Math.min(lo, a - half); hi = Math.max(hi, a + half); }
  for (let i = 0; i <= 40; i++) {
    const a = a0 + lerp(lo, hi, i / 40), sx = Math.sin(a), sy = Math.cos(a);
    let start = Infinity, end = 0;
    for (const b of blobs) {
      const along = b.x * sx + b.y * sy, r = b.r * 0.94, off = Math.abs(b.x * sy - b.y * sx);
      if (off >= r) continue;
      const half = Math.sqrt(r * r - off * off), h = b.h * (0.45 + 0.55 * (half / r));
      start = Math.min(start, along);
      end = Math.max(end, along + half, h >= LAMP_H - 0.5 ? far : (along * LAMP_H) / (LAMP_H - h));
    }
    if (start === Infinity) continue;
    near.push([sx * start, sy * start]); away.push([sx * Math.min(far, end), sy * Math.min(far, end)]);
  }
  return [...near, ...away.reverse()];
}

export const ROSE = { x: 58, y: -1, r: 21 };
function rhumbs(ctx, view) {
  const x = px(view, ROSE.x), y = py(view, ROSE.y), far = view.w + view.h;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU, main = i % 4 === 0;
    ctx.lineWidth = main ? 0.6 : 0.45; ctx.strokeStyle = ink(main ? 0.3 : i % 2 ? 0.13 : 0.2);
    ctx.beginPath(); ctx.moveTo(x + Math.sin(a) * ROSE.r * view.s, y - Math.cos(a) * ROSE.r * view.s); ctx.lineTo(x + Math.sin(a) * far, y - Math.cos(a) * far); ctx.stroke();
  }
}

function soundings(ctx, view) {
  const size = clamp(view.s * 3.3, 7.5, 12.5), gap = Math.max(11.5, 27 / view.s), { full } = layout(view);
  // Not where something else is printed, and not on the rocks.
  const open = (x, y, X, Y) => full.every(([a, b, w, h]) => X < a - size || X > a + w + size || Y < b - size * 0.8 || Y > b + h + size * 0.8) && printed.hazards.every((h) => h.kind === 'land' || hazardDist(h, x, y) > 5);
  ctx.fillStyle = ink(0.78);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const font = `500 ${size.toFixed(1)}px Besley, Georgia, serif`, small = `500 ${(size * 0.62).toFixed(1)}px Besley, Georgia, serif`;
  const cast = []; // [x, y, half as wide, i, j]
  let row = 0;
  for (let gy = -26; gy < 214; gy += gap * 0.86, row++) for (let gx = -132 + (row % 2) * gap * 0.5; gx < 134; gx += gap) {
    const i = Math.round(gx * 3), j = Math.round(gy * 3), x = gx + (hash2(i, j, 1) - 0.5) * gap * 0.55, y = gy + (hash2(i, j, 2) - 0.5) * gap * 0.5;
    const X = px(view, x), Y = py(view, y);
    if (Y < view.y0 + size * 1.2 || Y > view.y1 - size * 1.2 || X < view.x0 + size * 1.4 || X > view.x1 - size * 1.4 || Math.abs(x) > 118 || shore(x, y) < 6 || !open(x, y, X, Y)) continue;
    const f = fathoms(x, y), whole = Math.floor(f), part = f < 11 ? Math.floor((f - whole) * 4) : 0;
    ctx.font = font;
    const word = String(whole || ''), wide = ctx.measureText(word).width;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgb(212 226 224 / .7)'; ctx.lineJoin = 'round'; // the dotted lines stop for a figure
    if (whole) { ctx.strokeText(word, X - wide / 2, Y); ctx.fillText(word, X - wide / 2, Y); }
    if (part) {
      ctx.font = small;
      const at = X + (whole ? wide / 2 + size * 0.12 : 0);
      ctx.fillText(String(part === 2 ? 1 : part), at, Y - size * 0.3); ctx.fillText(part === 2 ? '2' : '4', at, Y + size * 0.36);
      ctx.fillRect(at - 0.3, Y, size * 0.42, 0.6);
    }
    cast.push([X, Y, wide / 2, part ? 1 : hash2(i, j, 5), hash2(i, j, 6)]);
  }
  // What came up on the tallow, wherever there is room to say so.
  ctx.font = `italic 400 ${(size * 0.86).toFixed(1)}px Besley, Georgia, serif`;
  if (view.s > 2.4) for (const [X, Y, half, chance, which] of cast) {
    if (chance > 0.2) continue;
    const word = BOTTOM[Math.floor(which * BOTTOM.length)], at = X + half + size * 0.3, end = at + ctx.measureText(word).width + 3;
    if (cast.every(([a, b, w]) => a <= X || a - w > end || Math.abs(b - Y - size * 0.4) > size)) ctx.fillText(word, at, Y + size * 0.42);
  }
}

const BOTTOM = ['s.', 's. sh.', 'r.', 'm.', 'f. s.', 'st.'];
// ---- the land ------------------------------------------------------------------------------------

// Strokes sorted by weight, so that thousands of them take a handful of calls.
function strokes(ctx, list, alpha, thin, thick) {
  const N = 6, fine = [], heavy = [];
  for (let i = 0; i < N; i++) { fine.push(new Path2D()); heavy.push(new Path2D()); }
  for (const [pts, weight] of list) {
    const k = Math.min(N - 1, (weight * N) | 0), half = pts.length / 4 + 1;
    fine[k].moveTo(pts[0], pts[1]); heavy[k].moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) { fine[k].lineTo(pts[i], pts[i + 1]); if (i < half * 2) heavy[k].lineTo(pts[i], pts[i + 1]); }
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = ink(alpha);
  for (let k = 0; k < N; k++) { // cut like a burin: broad where it goes in, fine where it comes out
    const w = lerp(thin, thick, (k + 0.5) / N);
    ctx.lineWidth = w * 0.62; ctx.stroke(fine[k]);
    ctx.lineWidth = w; ctx.stroke(heavy[k]);
  }
}

function ground(ctx, view, land) {
  const { s } = view, fine = clamp(s / 3, 0.72, 1.35);
  ctx.save();
  ctx.fillStyle = 'rgb(233 238 230 / .34)';
  ctx.fill(land);
  ctx.clip(land);
  strokes(ctx, hachures(Math.max(0.5, 1.75 / s)).map((h) => [h.slice(0, -1).map((v, i) => (i % 2 ? py(view, v) : px(view, v))), h[h.length - 1]]), 0.82, 0.34 * fine, 1.12 * fine);
  // The face of the shore: short cuts inland, deep where it is cliff and hardly any where it is beach.
  const cuts = [];
  for (const l of shoreLine(0, Math.max(0.62, 1.9 / s))) for (let i = 1; i < l.length - 1; i++) {
    const [x, y] = l[i], dx = l[i + 1][0] - l[i - 1][0], dy = l[i + 1][1] - l[i - 1][1], d = Math.hypot(dx, dy) || 1, cliff = clamp(0.5 + noise2(x * 0.1, y * 0.1, 44) * 1.3, 0, 1);
    if (cliff < 0.12) continue;
    const nx = -dy / d, ny = dx / d, long = (0.5 + 1.7 * cliff) * (0.7 + 0.6 * hash2(i, 7, 3)), lit = 0.5 + 0.5 * (-nx * 0.7 + ny * 0.7);
    cuts.push([[px(view, x), py(view, y), px(view, x + nx * long), py(view, y + ny * long)], clamp(cliff * 0.4 + lit * 0.6, 0, 0.99)]);
  }
  strokes(ctx, cuts, 0.85, 0.45 * fine, 1.2 * fine);
  ctx.restore();
  // The shoreline itself, heavier on the side away from the light, so that the land stands up off the paper.
  for (const l of shoreLine(0, 0.9)) {
    line(ctx, view, l, 1.05 * fine, 0.95);
    const shade = new Path2D();
    for (let i = 1; i < l.length; i++) { const dx = l[i][0] - l[i - 1][0], dy = l[i][1] - l[i - 1][1]; if (dy * 0.7 + dx * 0.7 < 0) { shade.moveTo(px(view, l[i - 1][0]), py(view, l[i - 1][1])); shade.lineTo(px(view, l[i][0]), py(view, l[i][1])); } }
    ctx.lineWidth = 1.9 * fine; ctx.strokeStyle = ink(0.95); ctx.lineCap = 'round'; ctx.stroke(shade);
  }
}

// Rock that stands up out of the sea, seen from above: cut from the edge toward the top, darkest on the far side from the light.
function rocks(ctx, view) {
  const fine = clamp(view.s / 3, 0.72, 1.35);
  for (const hz of printed.hazards) {
    if (hz.kind === 'land') continue;
    const map = survey((x, y) => hazardDist(hz, x, y), [hz.cx - 16, hz.cy - 16, hz.cx + 16, hz.cy + 16], 0.5), edge = linesAt(map, 0, Math.max(0.4, 1.5 / view.s))[0];
    const shape = trace(new Path2D(), view, edge, true);
    ctx.fillStyle = PAPER; ctx.fill(shape);
    ctx.fillStyle = 'rgb(240 244 238 / .5)'; ctx.fill(shape);
    for (const l of linesAt(map, 1.1, 0.8)) line(ctx, view, l, 0.5, 0.45);
    if (hz.kind !== 'rock') for (const l of linesAt(map, 2.3, 0.8)) line(ctx, view, l, 0.45, 0.28);
    const tops = hz.blobs, cuts = edge.map(([x, y], i) => {
      let top = tops[0], best = Infinity;
      for (const b of tops) { const d = Math.hypot(b.x - x, b.y - y) - b.r; if (d < best) { best = d; top = b; } }
      const dx = top.x - x, dy = top.y - y, d = Math.hypot(dx, dy) || 1, dark = 0.5 + 0.5 * ((-dx / d) * 0.72 + (dy / d) * 0.7), j = hash2(i, hz.seed, 3);
      const deep = Math.min(0.8, (0.22 + 0.36 * dark + 0.3 * j * j) * (hz.kind === 'rock' ? 0.6 : 1));
      return [[px(view, x), py(view, y), px(view, x + dx * deep), py(view, y + dy * deep)], clamp(dark * 1.15 - 0.12, 0, 0.99)];
    });
    ctx.save(); ctx.clip(shape); strokes(ctx, cuts, 0.92, 0.36 * fine, 1.2 * fine); ctx.restore();
    ctx.lineWidth = 1.15 * fine; ctx.strokeStyle = ink(1); ctx.stroke(shape);
  }
}

// ---- what people built ---------------------------------------------------------------------------

const TOWNS = [
  { seed: 3, x: -98, y: 52, way: -1, pier: [[-96.5, 48], [-90, 46.5], [-87.5, 48]], church: [-103, 60], road: [[-101, 50], [-109, 47], [-118, 51], [-130, 46]] },
  { seed: 8, x: 97, y: 74, way: 1, pier: [[97, 68.5], [91, 67.5], [89, 69]], church: [103, 81], road: [[100, 72], [108, 75], [117, 70], [130, 74]] },
];
function towns(ctx, view) {
  const { s } = view, u = clamp(s / 2.8, 0.75, 1.6);
  for (const T of TOWNS) {
    const r = rng(T.seed);
    ctx.save();
    // A road out of it: two fine lines, with paper between.
    for (const [w, c] of [[3.1 * u, ink(0.8)], [1.9 * u, '#d8e4e2']]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineJoin = 'round'; ctx.stroke(curve(view, T.road)); }
    for (const [w, c] of [[2.9 * u, ink(0.95)], [1.1 * u, PAPER]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineCap = 'butt'; ctx.stroke(trace(new Path2D(), view, T.pier, false)); }
    ctx.fillStyle = ink(0.92);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 7 - row; i++) {
      const y = T.y - 7.5 + i * 2.5 + r.range(-0.4, 0.4) + row * 1.2, x = T.x + T.way * (1.9 + row * 2.5 + r.range(-0.3, 0.3));
      if (shore(x, y) > -0.9 || r.chance(0.13)) continue;
      ctx.save(); ctx.translate(px(view, x), py(view, y)); ctx.rotate(r.range(-0.22, 0.22));
      const w = r.range(1.1, 1.8) * s, d = r.range(0.8, 1.7) * s;
      ctx.fillRect(-w / 2, -d / 2, w, d); ctx.restore();
    }
    const cx = px(view, T.church[0]), cy = py(view, T.church[1]);
    ctx.fillRect(cx - 1.5 * u, cy - 1.5 * u, 3 * u, 3 * u);
    ctx.lineWidth = 1.1 * u; ctx.strokeStyle = ink(0.95);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 6 * u); ctx.moveTo(cx - 1.9 * u, cy - 4.3 * u); ctx.lineTo(cx + 1.9 * u, cy - 4.3 * u); ctx.stroke();
    ctx.restore();
  }
}
function curve(view, pts) {
  const p = new Path2D(), at = pts.map(([x, y]) => [px(view, x), py(view, y)]);
  p.moveTo(...at[0]);
  for (let i = 1; i < at.length - 1; i++) p.quadraticCurveTo(...at[i], (at[i][0] + at[i + 1][0]) / 2, (at[i][1] + at[i + 1][1]) / 2);
  p.lineTo(...at[at.length - 1]);
  return p;
}

// ---- the edge of the sheet -----------------------------------------------------------------------

function frame(ctx, view) {
  const { x0: x, y0: y } = view, w = view.x1 - x, h = view.y1 - y, wide = view.border > 9, band = wide ? 6 : 3.5, out = wide ? band + 5 : band + 3;
  ctx.save();
  ctx.strokeStyle = ink(0.95); ctx.fillStyle = ink(0.95);
  const box = (d, lw) => { ctx.lineWidth = lw; ctx.strokeRect(x - d, y - d, w + d * 2, h + d * 2); };
  box(0, 0.8); box(band, 0.8); box(out, wide ? 2.2 : 1.5);
  // Minutes along every side, every other one black, and quarter minutes as ticks.
  const m = MILE * view.s, first = (o, from) => Math.floor((from - o) / m);
  for (let i = first(view.ox, x); view.ox + i * m < x + w; i++) {
    const a = Math.max(x, view.ox + i * m), b = Math.min(x + w, view.ox + (i + 1) * m);
    if (i % 2 === 0 && b > a) { ctx.fillRect(a, y - band * 0.72, b - a, band * 0.44); ctx.fillRect(a, y + h + band * 0.28, b - a, band * 0.44); }
    for (let q = 0; q < 4; q++) { const t = view.ox + (i + q / 4) * m; if (t > x && t < x + w) { const d = q ? band * 0.3 : band; ctx.fillRect(t - 0.3, y - d, 0.6, d); ctx.fillRect(t - 0.3, y + h, 0.6, d); } }
  }
  for (let i = first(view.oy, y); view.oy + i * m < y + h; i++) {
    const a = Math.max(y, view.oy + i * m), b = Math.min(y + h, view.oy + (i + 1) * m);
    if (i % 2 === 0 && b > a) { ctx.fillRect(x - band * 0.72, a, band * 0.44, b - a); ctx.fillRect(x + w + band * 0.28, a, band * 0.44, b - a); }
    for (let q = 0; q < 4; q++) { const t = view.oy + (i + q / 4) * m; if (t > y && t < y + h) { const d = q ? band * 0.3 : band; ctx.fillRect(x - d, t - 0.3, d, 0.6); ctx.fillRect(x + w, t - 0.3, d, 0.6); } }
  }
  ctx.restore();
}

// What forty years in a drawer do to it: folds, and a place in the middle where it has been rubbed out too often.
function wear(ctx, w, h) {
  const fold = (x0, y0, x1, y1) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgb(16 50 60 / 0)'); g.addColorStop(0.42, 'rgb(16 50 60 / .05)'); g.addColorStop(0.49, 'rgb(16 50 60 / .13)'); g.addColorStop(0.52, 'rgb(255 255 255 / .26)'); g.addColorStop(0.62, 'rgb(255 255 255 / .07)'); g.addColorStop(1, 'rgb(255 255 255 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, 0) || x0, y0, x1 === x0 ? w : x1 - x0, y1 === y0 ? h : y1 - y0);
  };
  fold(w * 0.5 - 11, 0, w * 0.5 + 11, 0);
  fold(0, h * 0.5 - 9, 0, h * 0.5 + 9);
}
