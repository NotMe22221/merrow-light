// Three sheets lying one on another: the print, which is drawn once for a size of window; the ink, drawn when a correction is made;
// and whatever is moving under the hand at the moment.
import { TAU, clamp } from '../core/math.js';
import { h } from '../ui/dom.js';
import { KEEP_CLEAR, shoreSites } from './place.js';
import { KINDS, lengthFor, shapeAt } from './chart.js';
import { drawSheet, px, py } from './draw.js';
import { REDINK, aura, boxOfLabel, drawFaults, drawInk, drawMark, drawShadow, drawVisitors, offBox, placeLabels, writeLabel } from './ink.js';
import { PEN, dot, hatch, pencil, wander } from './pen.js';

const circle = (x, y, r) => Array.from({ length: 72 }, (_, i) => [x + Math.cos((i / 72) * TAU) * r, y + Math.sin((i / 72) * TAU) * r]);

// The coast where a fire could be lit, as lines to draw along.
let runs = null;
function coasts() {
  if (runs) return runs;
  runs = [];
  for (const p of shoreSites()) { const run = runs[runs.length - 1], last = run?.[run.length - 1]; if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 5) run.push(p); else runs.push([p]); }
  for (const run of runs) if (run.length === 1) run.push([run[0][0], run[0][1] + 1.5]);
  return runs;
}

const plate = (name) => h(`canvas.${name}`, { 'aria-hidden': 'true' });

export function createPlates() {
  const print = plate('ct-print'), ink = plate('ct-ink'), live = plate('ct-live');
  let view = null, k = 1, labels = [], hatched = null;

  const size = (c, w, high) => { c.width = Math.round(w * k); c.height = Math.round(high * k); return c.getContext('2d'); };
  // Drawn on in the coordinates of the whole sheet, though it only covers what is inside the neat line.
  function wipe(c) {
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(k, 0, 0, k, -view.x0 * k, -view.y0 * k);
    return ctx;
  }

  function printed(next) {
    view = next; k = clamp(devicePixelRatio || 1, 1, 2); hatched = null;
    const ctx = size(print, view.w, view.h);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    drawSheet(ctx, view);
    for (const c of [ink, live]) size(c, view.x1 - view.x0, view.y1 - view.y0);
  }

  // Everything that has been put down, but for the one mark that is in the hand.
  function inked({ marks, night, faults = [], but = null }) {
    const ctx = wipe(ink), rest = marks.filter((m) => m.n !== but);
    if (but === null) labels = placeLabels(ctx, view, marks, night, faults);
    drawVisitors(ctx, view, night, labels);
    drawInk(ctx, view, rest, labels);
    drawFaults(ctx, view, faults, labels);
  }

  // Water that has to stay open, shaded so that nobody is surprised.
  function forbidden(ctx) {
    if (!hatched) {
      hatched = document.createElement('canvas');
      hatched.width = live.width; hatched.height = live.height;
      const c = wipe(hatched), shape = new Path2D(), s = view.s;
      for (const { x, y, x2, y2, r } of KEEP_CLEAR) {
        const a = Math.atan2(py(view, y2) - py(view, y), px(view, x2) - px(view, x)), one = new Path2D();
        one.arc(px(view, x), py(view, y), r * s, a + TAU / 4, a - TAU / 4); one.arc(px(view, x2), py(view, y2), r * s, a - TAU / 4, a + TAU / 4); one.closePath();
        shape.addPath(one);
      }
      c.save(); c.clip(shape);
      c.fillStyle = 'rgb(200 65 44 / .05)'; c.fill(shape);
      c.restore();
      hatch(c, shape, [view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0], { gap: 8, width: 1.3, seed: 2, alpha: 0.4, angle: -0.8 });
      c.setLineDash([6, 5]); c.lineWidth = 1.1; c.strokeStyle = 'rgb(163 42 24 / .6)'; c.stroke(shape);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(hatched, 0, 0); ctx.restore();
  }

  // scene: { closed: shade the forbidden water, coast: show where a fire could be, marks: in the hand, with: labels go with them,
  //          ring: a mark to ring, handles: [{ x, y, what }], hint: { x, y, r }, cross: { x, y } }
  function moving(scene) {
    const ctx = wipe(live), u = clamp(view.s / 2.9, 0.74, 1.5);
    if (scene.closed) forbidden(ctx);
    if (scene.coast) for (const run of coasts()) pencil(ctx, wander(run.map(([x, y]) => [px(view, x), py(view, y)]), { gap: 4, off: 0.8, seed: run.length }), 3.4 * u, { seed: 4, alpha: 0.9 });
    for (const m of scene.marks || []) {
      if (m.kind === 'stack') drawShadow(ctx, view, m);
      drawMark(ctx, view, m);
      const label = scene.with && labels.find((l) => l.n === m.n);
      if (label) writeLabel(ctx, view, m, label);
    }
    if (scene.hint) dashes(ctx, circle(px(view, scene.hint.x), py(view, scene.hint.y), Math.max(4, scene.hint.r * view.s)), 0.55);
    if (scene.ring) dashes(ctx, ringOf(scene.ring), 0.9);
    for (const at of scene.handles || []) handle(ctx, at);
    if (scene.cross) crossHair(ctx, px(view, scene.cross.x), py(view, scene.cross.y));
  }
  function dashes(ctx, pts, alpha) {
    ctx.save();
    ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...p)); ctx.closePath();
    ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash([5.5, 5.5]);
    for (const [w, c] of [[3.6, 'rgb(224 234 232 / .7)'], [1.5, `rgb(26 37 71 / ${alpha})`]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
    ctx.restore();
  }
  function handle(ctx, { x, y, what, a }) {
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, TAU); ctx.fillStyle = '#edf3f1'; ctx.shadowColor = 'rgb(10 40 50 / .4)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1; ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.6; ctx.strokeStyle = PEN; ctx.stroke();
    ctx.rotate(a); ctx.beginPath(); // points out along a
    if (what === 'size') { ctx.moveTo(-6, 0); ctx.lineTo(6, 0); for (const s of [-1, 1]) { ctx.moveTo(s * 2.8, -3); ctx.lineTo(s * 6, 0); ctx.lineTo(s * 2.8, 3); } } else { ctx.moveTo(-3.4, -4.6); ctx.lineTo(4.4, 0); ctx.lineTo(-3.4, 4.6); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.restore();
  }
  function crossHair(ctx, x, y) {
    ctx.save();
    for (const [w, c] of [[5, 'rgb(232 240 238 / .85)'], [1.9, REDINK]]) {
      ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineCap = 'round';
      ctx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * 5, y + dy * 5); ctx.lineTo(x + dx * 17, y + dy * 17); }
      ctx.stroke();
    }
    dot(ctx, x, y, 1.6, { color: REDINK });
    ctx.restore();
  }

  // The ring that goes round a mark, as points on the sheet.
  function ringOf(mark) {
    if (mark.at) return aura(mark, 5 / view.s + 1.4).map(([x, y]) => [px(view, x), py(view, y)]);
    const { x, y, r } = shapeAt(mark);
    return circle(px(view, x), py(view, y), Math.max(17, r * view.s + 7));
  }
  // What a chosen mark can be taken hold of by, besides itself.
  function handlesOf(mark) {
    const out = [], ring = ringOf(mark), inside = (p) => p.x > view.west + 14 && p.x < view.east - 14 && p.y > view.y0 + 14 && p.y < view.y1 - 14;
    if (mark.kind === 'current') { const long = (lengthFor(mark.speed) / 2) * view.s + 16; out.push({ what: 'turn', x: px(view, mark.x) + Math.sin(mark.dir) * long, y: py(view, mark.y) - Math.cos(mark.dir) * long, a: mark.dir - TAU / 4 }); }
    if (KINDS[mark.kind].r && ring.length) {
      const far = (p) => (out[0] ? Math.hypot(p.x - out[0].x, p.y - out[0].y) > 46 : true);
      const label = labels.find((l) => l.n === mark.n), box = label && boxOfLabel(view, mark, label), clear = (p) => !box || offBox(box, p.x, p.y) > 12;
      const spots = [0.125, 0.375, -0.125, -0.375, 0, 0.5].map((t) => { // on the ring, as far as it goes that way
        const c = Math.cos(t * TAU), n = Math.sin(t * TAU), [x, y] = ring.reduce((a, b) => (b[0] * c + b[1] * n > a[0] * c + a[1] * n ? b : a));
        return { what: 'size', x, y, a: t * TAU };
      });
      const good = spots.filter((p) => inside(p) && far(p));
      out.push(good.find(clear) || good[0] || spots[0]);
    }
    return out;
  }

  return { print, ink, live, printed, inked, moving, handlesOf, get view() { return view; } };
}
