// The small signs on the tools and in the weather box: the same marks the pen makes on the chart, made small, by the same hand.
import { TAU, lerp, rng } from '../core/math.js';
import { drawMark } from './ink.js';
import { FACE } from './lettering.js';
import { REDPENCIL, hatch, pen, smooth, wander } from './pen.js';

const W = 56, H = 42;

// A mark as it would be drawn, with the middle of the sign on `at`. s: pixels to a unit.
const SAMPLE = {
  stack: { s: 3.2, at: [0.4, 99.2], mark: { kind: 'stack', n: 4, x: 0, y: 100, r: 4.75 } },
  reef: { s: 2.12, at: [0.6, 100], mark: { kind: 'reef', n: 1, at: [[-6.5, 97.5, 3.5], [-2, 101, 3.75], [3, 102, 3.75], [7.5, 100, 3]] } },
  shoal: { s: 2.6, at: [0, 100], mark: { kind: 'shoal', n: 1, at: [[-5, 99, 3.5], [1, 101, 4], [6, 99, 3]] } },
  wreck: { s: 3.4, at: [0, 100.2], mark: { kind: 'wreck', n: 2, x: 0, y: 100, r: 3 } },
  whirl: { s: 1.8, at: [0, 100], mark: { kind: 'whirl', n: 1, x: 0, y: 100, r: 10, spin: 1 } },
  current: { s: 1.75, at: [0, 100], mark: { kind: 'current', n: 1, x: 0, y: 100, r: 12, dir: 1.15, speed: 1.3 } },
  fog: { s: 1.62, at: [0, 100], mark: { kind: 'fog', n: 3, x: 0, y: 100, r: 12 } },
  fire: { s: 2.7, at: [0, 101.2], mark: { kind: 'fire', n: 1, x: 0, y: 100 } },
};

const stroke = (ctx, pts, width = 1.6, seed = 1, off = 0.4) => pen(ctx, wander(pts, { gap: 2.4, off, seed }), width, { seed, taper: 0.1 });
const head = (ctx, [x, y], a, size, seed = 1) => { for (const side of [-1, 1]) stroke(ctx, [[x, y], [x + Math.sin(a + Math.PI + side * 0.5) * size, y - Math.cos(a + Math.PI + side * 0.5) * size]], 1.7, seed + side); };
const arc = (cx, cy, r, a0, a1, ry = r) => Array.from({ length: 17 }, (_, i) => { const a = lerp(a0, a1, i / 16); return [cx + Math.sin(a) * r, cy - Math.cos(a) * ry]; });

function turnBack(ctx, way) { // an arrow going back round the way it came
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(way, 1);
  stroke(ctx, arc(1, 3, 12, 2.1, -1.45, 11), 2, 3, 0.6);
  head(ctx, [-10.6, 2.6], -2.75, 9, 5);
  ctx.restore();
}
// From flat calm, through a swell, to seas that curl over and break.
const CURL = [[-25, 11], [-18, 9], [-12.5, 2], [-8.5, -6], [-2.5, -10.5], [3.5, -8.5], [5.5, -3.5], [3, -1], [0.6, -3.4]];
function wave(ctx, k) {
  const at = (pts, x, y, z) => pts.map(([a, b]) => [W / 2 + x + a * z, H / 2 + y + b * z]);
  if (k > 3) {
    const z = k > 4 ? 1.18 : 0.86;
    for (const [x, y, part, n] of [[-5, 1, 1, 1], [16, 3, 0.78, 2]]) pen(ctx, smooth(wander(at(CURL, x, y, z * part), { gap: 1.8, off: 0.25, seed: n + k }), 3), 2.1 * part, { seed: n, taper: 0.14 });
    for (let i = 0; i < k * 2 - 3; i++) stroke(ctx, at([[-1, 0], [1.6, -0.9]], -15 + i * 6.5, -14 * z + ((i * 5) % 4), 1), 1.2, i);
    stroke(ctx, at([[-22, 0], [-8, 1], [6, -0.5], [22, 0.6]], 0, 16, 1), 1.4, k, 0.7);
    return;
  }
  const tall = [0.7, 2.1, 3.8, 5.8][k], long = [16, 12, 14, 17][k];
  for (const [y, shift, part] of [[-5 - tall * 0.4, 0.3, 0.62], [5 + tall * 0.3, 0, 1]]) {
    const pts = [];
    for (let x = -23 * part; x <= 23 * part; x += 1.5) { const p = (((x / long + shift) % 1) + 1) % 1; pts.push([W / 2 + x, H / 2 + y - (k > 1 ? (1 - Math.abs(p * 2 - 1)) ** 1.35 * 2 - 1 : Math.sin(p * TAU)) * tall * part]); }
    pen(ctx, smooth(wander(pts, { gap: 1.8, off: 0.25, seed: k + 2 }), 1), 1.45 + k * 0.14, { seed: k + y, taper: 0.12 });
  }
}

const DRAW = {
  rubber(ctx) { // India rubber, one end of it worn
    const at = (pts) => pts.map(([x, y]) => [W / 2 + x, H / 2 + y]), end = new Path2D();
    at([[2, -9.5], [15, -4], [15, 1.5], [1, 11], [1, 5], [-9, 0]]).forEach((p, i) => end[i ? 'lineTo' : 'moveTo'](...p)); end.closePath();
    hatch(ctx, end, [W / 2 - 10, H / 2 - 10, 26, 22], { gap: 3.1, width: 2.4, seed: 4, alpha: 0.9, angle: 0.5 });
    stroke(ctx, at([[-15, 3], [2, -10], [16, -4], [0, 9], [-15, 3], [-15, 8], [0, 14], [16, 1], [16, -4]]), 1.7, 2);
    stroke(ctx, at([[0, 9], [0, 14]]), 1.5, 3);
    for (const [x, y] of [[-20, 13], [-14, 15.5], [-9, 16], [-22, 9]]) stroke(ctx, at([[x, y], [x + 2.2, y + 0.8]]), 1.4, 7);
  },
  undo: (ctx) => turnBack(ctx, 1),
  redo: (ctx) => turnBack(ctx, -1),
  clean(ctx) { // a sheet with nothing on it
    const at = (pts) => pts.map(([x, y]) => [W / 2 + x, H / 2 + y]);
    ctx.fillStyle = 'rgb(240 246 244 / .8)'; ctx.fillRect(W / 2 - 14, H / 2 - 15, 28, 30);
    stroke(ctx, at([[6, -16], [-14, -15.5], [-14.5, 15], [14, 15.5], [14.5, -8], [6, -16]]), 1.7, 6);
    stroke(ctx, at([[6, -16], [6.5, -7.6], [14.5, -8]]), 1.5, 8);
  },
  drawer(ctx) { // a shallow drawer, not quite shut on what is in it
    const at = (pts) => pts.map(([x, y]) => [W / 2 + x, H / 2 + y]);
    ctx.fillStyle = 'rgb(240 246 244 / .8)'; ctx.fillRect(W / 2 - 15, H / 2 - 13, 30, 12);
    stroke(ctx, at([[-15, -2], [-14.4, -13], [9, -14], [15.4, -9], [15, -2]]), 1.4, 3);
    stroke(ctx, at([[-22, -2], [22, -2], [21.6, 13], [-21.6, 13], [-22, -2]]), 1.8, 4);
    stroke(ctx, at([[-5, 4], [-4, 8], [4, 8], [5, 4], [-5, 4]]), 1.5, 5);
  },
  leave(ctx) { // down the stair
    const at = (pts) => pts.map(([x, y]) => [W / 2 + x, H / 2 + y]);
    stroke(ctx, at([[-20, -9], [-10, -9], [-10, -2], [0, -2], [0, 5], [10, 5], [10, 12], [21, 12]]), 1.9, 4);
    stroke(ctx, at([[2, -14], [17, -1]]), 1.7, 2); head(ctx, [W / 2 + 17, H / 2 - 1], 2.28, 8, 3);
  },
  moon(ctx) {
    const x = W / 2, y = H / 2, dark = new Path2D();
    ctx.fillStyle = 'rgb(246 249 244 / .95)'; ctx.beginPath(); ctx.arc(x, y, 12.5, 0, TAU); ctx.fill();
    dark.arc(x, y, 12.5, 0, TAU); dark.moveTo(x + 7.2, y - 2.6); dark.arc(x - 5.6, y - 2.6, 12.8, 0, TAU, true);
    ctx.save(); const only = new Path2D(); only.arc(x, y, 12.5, 0, TAU); ctx.clip(only); hatch(ctx, dark, [x + 1, y - 13, 13, 27], { gap: 2.6, width: 1, seed: 3, alpha: 0.75, angle: 0.75, color: '#1a2547', tool: pen }); ctx.restore();
    pen(ctx, wander(arc(x, y, 12.6, 0, TAU + 0.35), { gap: 2.6, off: 0.45, seed: 6 }), 1.8, { seed: 2, taper: 0.06 });
  },
  dark(ctx) { // where the moon would have been
    const x = W / 2, y = H / 2, disc = new Path2D(); disc.arc(x, y, 12.5, 0, TAU);
    for (const angle of [0.75, -0.7]) hatch(ctx, disc, [x - 13, y - 13, 26, 26], { gap: 2.5, width: 1.25, seed: 5, alpha: 0.85, angle, color: '#1a2547', tool: pen });
    pen(ctx, wander(arc(x, y, 12.6, 0, TAU + 0.3), { gap: 2.6, off: 0.45, seed: 4 }), 1.8, { seed: 2, taper: 0.06 });
  },
  aurora(ctx) { // a curtain, and what hangs from it
    const hem = (x) => 9 + Math.sin(x * 0.26) * 3.6 + x * 0.08;
    const pts = []; for (let x = -21; x <= 21; x += 2) pts.push([W / 2 + x, H / 2 + hem(x)]);
    stroke(ctx, pts, 1.7, 3);
    for (let x = -20; x <= 20; x += 3.1) { const tall = 13 + ((x * 7.3) % 5 + 5) % 5 + Math.sin(x * 0.2 + 1) * 5; stroke(ctx, [[W / 2 + x, H / 2 + hem(x) - 0.6], [W / 2 + x + 0.6, H / 2 + hem(x) - tall]], 1.25, Math.round(x + 60), 0.5); }
  },
};
for (let k = 0; k < 6; k++) DRAW[`sea${k}`] = (ctx) => wave(ctx, k);

function small(cls, w, high) {
  const c = document.createElement('canvas'), k = Math.max(2, Math.min(3, Math.ceil(devicePixelRatio || 1))), ctx = c.getContext('2d');
  c.width = w * k; c.height = high * k; c.className = cls; c.setAttribute('aria-hidden', 'true');
  ctx.scale(k, k);
  return [c, ctx];
}
export function sign(name) {
  const [c, ctx] = small('ct-sign', W, H), S = SAMPLE[name];
  if (S) drawMark(ctx, { s: S.s, ox: W / 2 - S.at[0] * S.s, oy: H / 2 + S.at[1] * S.s }, S.mark); else DRAW[name](ctx);
  return c;
}

// The rubber stamp that goes across a chart when it is kept. The ink never takes everywhere.
export function stamp() {
  const w = 250, high = 132, [c, ctx] = small('ct-struck', w, high), r = rng(77);
  ctx.translate(w / 2, high / 2);
  ctx.strokeStyle = ctx.fillStyle = REDPENCIL;
  for (const [inside, width] of [[6, 5], [14, 1.6]]) { ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(0, 0, w / 2 - inside, high / 2 - inside, 0, 0, TAU); ctx.stroke(); }
  ctx.textAlign = 'center';
  ctx.font = `900 47px ${FACE}`; ctx.fillText('Kept', 0, 9);
  ctx.font = `600 15.5px ${FACE}`; ctx.fillText('at Merrow Light', 0, 32);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 520; i++) { ctx.globalAlpha = r.range(0.15, 0.85); ctx.beginPath(); ctx.arc(r.range(-w, w) / 2, r.range(-high, high) / 2, r.range(0.3, 1.8), 0, TAU); ctx.fill(); }
  return c;
}
