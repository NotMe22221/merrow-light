// A chart made small, for the drawer: the same print and the same hand, with nothing on it that could not be read at that size.
import { TAU } from '../core/math.js';
import { hazardDist } from '../core/field.js';
import { INK, PAPER, px, py } from './draw.js';
import { ORDER, drawMark, drawShadow } from './ink.js';
import { linesAt, survey } from './outline.js';
import { printed } from './place.js';
import { country, hachures, shoreLine } from './relief.js';

const S = 1.42, W = 296, H = 306, view = { s: S, w: W, h: H, ox: W / 2, oy: H - 26 * S, x0: 0, y0: 0, x1: W, y1: H };

let print = null;
function blank() {
  if (print) return print;
  print = document.createElement('canvas'); print.width = W; print.height = H;
  const ctx = print.getContext('2d'), path = (pts, close) => { const p = new Path2D(); pts.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](px(view, x), py(view, y))); if (close) p.closePath(); return p; };
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgb(236 243 240 / .45)'; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [off, w, a] of [[4.5, 9, 0.1], [2, 5, 0.12]]) { ctx.lineWidth = w; ctx.strokeStyle = `rgb(62 122 146 / ${a})`; for (const l of shoreLine(off, 1.4)) ctx.stroke(path(l, false)); }
  for (const [off, a] of [[2.6, 0.4], [5.4, 0.2]]) { ctx.lineWidth = 0.8; ctx.strokeStyle = `rgb(22 35 43 / ${a})`; for (const l of shoreLine(off, 1.4)) ctx.stroke(path(l, false)); }
  for (const land of country()) {
    ctx.save(); ctx.fillStyle = '#dfe8e4'; ctx.fill(path(land, true)); ctx.clip(path(land, true));
    ctx.beginPath(); ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgb(22 35 43 / .55)';
    for (const h of hachures(2.2)) { ctx.moveTo(px(view, h[0]), py(view, h[1])); ctx.lineTo(px(view, h[6]), py(view, h[7])); }
    ctx.stroke(); ctx.restore();
  }
  ctx.lineWidth = 2; ctx.strokeStyle = INK;
  for (const l of shoreLine(0, 0.9)) ctx.stroke(path(l, false));
  for (const hz of printed.hazards) if (hz.kind !== 'land') {
    const map = survey((x, y) => hazardDist(hz, x, y), [hz.cx - 16, hz.cy - 16, hz.cx + 16, hz.cy + 16], 1), shape = path(linesAt(map, 0, 1.2)[0], true);
    ctx.fillStyle = hz.kind === 'rock' ? '#e6eeea' : 'rgb(22 35 43 / .72)'; ctx.fill(shape); ctx.lineWidth = 1.6; ctx.stroke(shape);
  }
  const x = view.ox, y = view.oy;
  ctx.fillStyle = '#c8412c'; ctx.beginPath(); ctx.moveTo(x + 3, y - 3); ctx.quadraticCurveTo(x + 14, y - 22, x + 25, y - 21); ctx.quadraticCurveTo(x + 24, y - 10, x + 3, y - 3); ctx.fill();
  ctx.fillStyle = INK; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 3.4 : 8.4; ctx[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * r, y - Math.cos(a) * r); } ctx.fill();
  return print;
}

export function thumb(canvas, chart) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(blank(), 0, 0);
  for (const m of chart.marks) if (m.kind === 'stack') drawShadow(ctx, view, m);
  for (const kind of ORDER) for (const m of chart.marks) if (m.kind === kind) drawMark(ctx, view, m);
}
