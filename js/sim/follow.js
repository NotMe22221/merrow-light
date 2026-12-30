// Steering along painted glow. A stroke is a road with a direction: its points carry d, their distance from where it began.
// Points fade and leave the list, but d stays true, so a follower only has to remember how far along she is.
import { TUNE } from './tune.js';
import { steerAt } from './helm.js';

const F = TUNE.follow, NONE = [];

// Remember a stroke as done with. Strokes do not live long, so a short memory is enough.
export function finished(spent, id) {
  if (!id || spent.includes(id)) return;
  spent.push(id);
  if (spent.length > 8) spent.shift();
}

// The last point at or before distance d.
function locate(pts, d) {
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (pts[m].d <= d) lo = m; else hi = m - 1;
  }
  return lo;
}

// Heading of a stroke at distance d, taken over the next few units of it.
function bearingAt(K, d) {
  const pts = K.pts, n = pts.length;
  if (n < 2) return null;
  const i = Math.min(locate(pts, d), n - 2), j = Math.min(n - 1, i + 3);
  return Math.atan2(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
}

// Heading a stroke leaves off with. Taken over its last units: hands slip as they let go.
export function endBearing(K) {
  const pts = K.pts, n = pts.length;
  if (n < 2) return null;
  const last = pts[n - 1], a = pts[Math.min(locate(pts, last.d - F.endOver), n - 2)];
  return Math.atan2(last.x - a.x, last.y - a.y);
}

// The point d along a stroke. Past the end: straight on, the way it was going.
const mark = { x: 0, y: 0 };
function pointAt(K, d) {
  const pts = K.pts, last = pts[pts.length - 1];
  if (d >= last.d) {
    const h = endBearing(K), over = h === null ? 0 : d - last.d;
    mark.x = last.x + Math.sin(h || 0) * over;
    mark.y = last.y + Math.cos(h || 0) * over;
    return mark;
  }
  const i = locate(pts, d), a = pts[i], b = pts[i + 1] || a, u = b === a ? 0 : Math.max(0, (d - a.d) / (b.d - a.d)); // what is left may begin ahead of d
  mark.x = a.x + (b.x - a.x) * u;
  mark.y = a.y + (b.y - a.y) * u;
  return mark;
}

// The nearest point of a stroke between distances `from` and `to`. Fills in near.d (along) and near.off (away from it).
const near = { d: 0, off: 0 };
function project(K, x, y, from, to) {
  const pts = K.pts, n = pts.length;
  let best = Infinity, at = from;
  for (let i = locate(pts, from); i < n; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a.d > to) break;
    let px = a.x, py = a.y, d = a.d;
    if (b) {
      const ex = b.x - a.x, ey = b.y - a.y, L = ex * ex + ey * ey || 1e-9, span = b.d - a.d || 1e-9;
      let u = ((x - a.x) * ex + (y - a.y) * ey) / L;
      u = Math.max((from - a.d) / span, Math.min((to - a.d) / span, u, 1), 0);
      px += ex * u; py += ey * u; d += span * u;
    }
    const q = (x - px) * (x - px) + (y - py) * (y - py);
    if (q < best) { best = q; at = d; }
  }
  near.d = at;
  near.off = Math.sqrt(best);
  return near;
}

// Steer a body along a stroke, always the way it was painted. at.s is how far along she is (negative until her middle reaches
// the first point) and at.course the way the glow goes there; both are kept up to date.
// Returns 'on', or why she has lost it: 'end' (it has run out) or 'faded' (the sea ahead of her is dark).
export function steerAlong(body, hull, K, at, order) {
  const pts = K.pts, n = pts.length;
  if (!n) return 'faded';
  const first = pts[0], last = pts[n - 1];
  const look = F.lookLen * hull.len + F.lookTime * body.speed;

  // Her place on it: the nearest point a little ahead of where she was, never back.
  const from = Math.max(at.s, first.d);
  project(K, body.x, body.y, from, from + look);
  const began = at.s >= first.d || near.d > first.d + 0.01;
  at.s = Math.max(at.s, began ? near.d : first.d - near.off);

  const next = at.s < first.d ? first.d : pts[Math.min(n - 1, locate(pts, at.s) + 1)].d;
  // A line begun at her bow and carried straight across the shadow of a rock is still a line: she was shown where it goes on.
  const shown = n > 1 && first.d === 0 && at.s < pts[1].d;
  if (next - at.s > look + F.leap && !shown) return 'faded';

  const left = last.d - at.s;
  if (left < 0.5 && (!K.open || near.off > look)) return 'end'; // while the lamp is still painting she keeps on after it

  const m = pointAt(K, at.s + look);
  const tight = steerAt(body, hull, m.x, m.y, order);
  // The last scrap lies inside her turning circle: she would go round and round it. Good enough.
  if (tight > 1 && !K.open && left < hull.radius) return 'end';
  at.course = bearingAt(K, Math.min(at.s + look, last.d)) ?? body.heading;
  return 'on';
}

// Nearest live glow to a point that leads at least `onward` further and (when a heading is given) does not turn her back on
// herself. spent: strokes she has done with. Without that, two old scraps of glow could hand her to and fro for ever.
const found = { stroke: null, s: 0, off: 0 };
export function nearestGlow(strokes, x, y, range, onward, heading = null, spent = NONE) {
  let best = range * range;
  found.stroke = null;
  for (const K of strokes) {
    const pts = K.pts, n = pts.length;
    if (n < 2 || spent.includes(K.id)) continue;
    const limit = pts[n - 1].d - onward;
    let q = best, at = -1;
    for (let i = 0; i < n && pts[i].d <= limit; i++) {
      const dx = pts[i].x - x, dy = pts[i].y - y, c = dx * dx + dy * dy;
      if (c < q) { q = c; at = i; }
    }
    if (at < 0) continue;
    if (heading !== null) {
      const swing = Math.cos(bearingAt(K, pts[at].d) - heading);
      if (swing < Math.cos(F.pickSwing)) continue;
    }
    best = q;
    found.stroke = K;
    found.s = pts[at].d;
    found.off = Math.sqrt(q);
  }
  return found.stroke ? found : null;
}
