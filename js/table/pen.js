// The keeper's pen, red pencil and handwriting, as marks on a canvas. Nothing here is ever quite straight, and nothing is ever the
// same twice; but each mark is made from a seed, so it does not shiver when it is drawn again.
import { TAU, clamp01, hash2, noise2, rng } from '../core/math.js';
import { FACE } from './lettering.js';

export const PEN = '#1a2547', REDPENCIL = '#c5341f', LEAD = '#4a5560';

const HAND = '"La Belle Aurore", "Segoe Script", "Bradley Hand", cursive';
let plain = false;
// For those who would rather not read a hand like that, the same words in print.
export const writePlain = (yes) => { plain = yes; };
const faceAt = (size) => (plain ? `italic 500 ${(size * 0.76).toFixed(1)}px ${FACE}` : `${size}px ${HAND}`);

// Points about `gap` pixels apart along a path, rounded off at its corners, each drifting a little from where it should be.
export function wander(path, { gap = 3, off = 0.9, seed = 1, closed = false, over = 0 } = {}) {
  let P = closed ? [...path, path[0]] : path;
  if (over && closed) P = [...P, ...path.slice(1, Math.max(2, Math.round(path.length * over)))]; // a loop that runs on past its beginning
  const out = [];
  let due = 0, run = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], d = Math.hypot(bx - ax, by - ay);
    for (; due <= d; due += gap) {
      const t = d ? due / d : 0, s = (run + due) * 0.028;
      out.push([ax + (bx - ax) * t + noise2(s, 0.5, seed) * off * 1.6 + noise2(s * 4.3, 9.5, seed) * off * 0.35, ay + (by - ay) * t + noise2(s, 4.5, seed + 9) * off * 1.6 + noise2(s * 4.3, 2.5, seed) * off * 0.35]);
    }
    due -= d; run += d;
  }
  const last = P[P.length - 1];
  if (!closed && out.length) out.push([last[0], last[1]]);
  return out;
}
export const smooth = (P, times = 1) => {
  for (let k = 0; k < times; k++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4] : p));
  return P;
};

// A stroke as an outline: its width at each point is `width` times how hard the hand is pressing there.
function ribbon(P, press) {
  const n = P.length, left = [], right = [], path = new Path2D();
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, w = press(i / Math.max(1, n - 1), i, dx / d, dy / d) / 2;
    left.push([P[i][0] - (dy / d) * w, P[i][1] + (dx / d) * w]);
    right.push([P[i][0] + (dy / d) * w, P[i][1] - (dx / d) * w]);
  }
  [...left, ...right.reverse()].forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
  path.closePath();
  return path;
}

// A steel nib: it opens on the way down the page and closes on the way up, and comes off the paper to a point.
export function pen(ctx, P, width = 1.6, { seed = 1, taper = 0.12, color = PEN, alpha = 0.94 } = {}) {
  if (P.length < 2) return;
  ctx.fillStyle = color; ctx.globalAlpha = alpha;
  ctx.fill(ribbon(P, (t, i, dx, dy) => {
    const ends = taper ? Math.min(1, 0.35 + 0.65 * Math.min(t, 1 - t) / taper) : 1;
    return width * ends * (0.78 + 0.42 * clamp01(dy * 0.8 + dx * 0.35) + 0.2 * noise2(i * 0.17, 1.5, seed));
  }));
  ctx.globalAlpha = 1;
}

// The tooth of the paper: what a pencil catches on. One tile of it for each colour.
const tiles = new Map();
function tooth(ctx, color) {
  if (!tiles.has(color)) {
    const N = 192, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = N;
    const im = g.createImageData(N, N), rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) {
      const v = 0.5 * hash2(x, y, 7) + 0.3 * hash2(x >> 1, y >> 1, 8) + 0.2 * (y % 6 < 3 ? 0.8 : 0.25); // laid lines, too
      im.data[k] = rgb[0]; im.data[k + 1] = rgb[1]; im.data[k + 2] = rgb[2];
      im.data[k + 3] = 255 * clamp01((v - 0.27) * 2.7);
    }
    g.putImageData(im, 0, 0);
    tiles.set(color, c);
  }
  const p = ctx.createPattern(tiles.get(color), 'repeat'), m = ctx.getTransform();
  p.setTransform(new DOMMatrix([1 / m.a, 0, 0, 1 / m.d, 0, 0])); // grain is as fine as the screen can show
  return p;
}

// Red pencil, pressed hard: waxy, broad, and broken where the paper dips.
export function pencil(ctx, P, width = 3.2, { seed = 1, color = REDPENCIL, alpha = 1 } = {}) {
  if (P.length < 2) return;
  const press = (k) => (t, i) => width * k * (0.55 + 0.45 * Math.min(1, Math.min(t, 1 - t) * 14 + 0.3)) * (0.86 + 0.34 * noise2(i * 0.09, 3.5, seed));
  ctx.fillStyle = color; ctx.globalAlpha = 0.16 * alpha;
  ctx.fill(ribbon(P, press(1.25)));
  ctx.fillStyle = tooth(ctx, color); ctx.globalAlpha = 0.96 * alpha;
  ctx.fill(ribbon(P, press(1)));
  ctx.fill(ribbon(P, press(0.5)));
  ctx.globalAlpha = 1;
}

// Quick parallel strokes across a shape, as a hand fills something in: joined at alternate ends when it is in a hurry.
export function hatch(ctx, shape, [x, y, w, h], { gap = 5, angle = -0.9, width = 1.6, seed = 1, alpha = 0.7, color = REDPENCIL, tool = pencil } = {}) {
  const r = rng(seed * 7 + 3), c = Math.cos(angle), s = Math.sin(angle), R = Math.hypot(w, h) / 2, cx = x + w / 2, cy = y + h / 2;
  ctx.save();
  ctx.clip(shape);
  for (let k = -R; k < R; k += gap * r.range(0.8, 1.2)) {
    const at = (t, j) => [cx + c * t - s * (k + j), cy + s * t + c * (k + j)], tilt = r.range(-1, 1);
    tool(ctx, wander([at(-R, -tilt), at(0, r.range(-0.6, 0.6)), at(R, tilt)], { gap: 5, off: 0.5, seed: seed + Math.round(k) }), width * r.range(0.8, 1.15), { seed, alpha: alpha * r.range(0.75, 1), color, taper: 0 });
  }
  ctx.restore();
}

export function dot(ctx, x, y, r, { color = PEN, alpha = 0.92, seed = 1 } = {}) {
  ctx.fillStyle = color; ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.ellipse(x, y, r * (0.8 + 0.4 * hash2(seed, 1)), r * (0.8 + 0.4 * hash2(seed, 2)), hash2(seed, 3) * TAU, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}

export function scrawlWidth(ctx, text, size) {
  ctx.font = faceAt(size);
  const words = text.split(' ');
  return words.reduce((sum, w) => sum + ctx.measureText(w).width, 0) + size * 0.2 * (words.length - 1);
}
// Handwriting: each word a hair off the line.
export function scrawl(ctx, text, x, y, size, { color = PEN, align = 'center', seed = 1, tilt = 0, clear = true } = {}) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(tilt + (hash2(seed, 21) - 0.5) * 0.06);
  ctx.font = faceAt(size); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const words = text.split(' '), gap = size * 0.2, wide = words.map((w) => ctx.measureText(w).width), total = wide.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  let at = align === 'center' ? -total / 2 : align === 'right' ? -total : 0;
  words.forEach((w, i) => {
    const dy = (hash2(seed, i, 22) - 0.5) * size * 0.09;
    if (clear) { ctx.strokeStyle = 'rgb(214 227 225 / .72)'; ctx.lineWidth = size * 0.3; ctx.lineJoin = 'round'; ctx.strokeText(w, at, dy); }
    ctx.fillStyle = color; ctx.fillText(w, at, dy);
    at += wide[i] + gap;
  });
  ctx.restore();
}

// The same hand in the page itself: each word a hair off the line, as on the chart.
export function writeIn(el, text) {
  text.split(' ').forEach((word, i) => {
    if (i) el.append(' ');
    const span = document.createElement('span');
    span.textContent = word; span.className = 'ct-word'; span.style.top = `${((hash2(i, text.length, 22) - 0.5) * 0.09).toFixed(3)}em`;
    el.append(span);
  });
}
