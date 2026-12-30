// The forecast behind `danger`. A few seconds ahead, steered by the same helm as the ship herself, so a ship about to turn along
// her glow raises no alarm and one about to hit does.
import { TUNE } from './tune.js';
import { makeOrder, move, steerTo } from './helm.js';
import { steerAlong } from './follow.js';
import { driftAt } from './weather.js';
import { paceOf } from './ships.js';

const D = TUNE.danger;
const STEPS = 24; // of D.step seconds: a little beyond the five that matter
const ghost = { x: 0, y: 0, heading: 0, speed: 0, rate: 0 }, at = { s: 0, course: 0 }, order = makeOrder(), push = { x: 0, y: 0 };

// Fills in ai.track (x, y, heading per step), and ai.blow: seconds until she hits something, Infinity if nothing is in the way.
export function foresee(w, ship) {
  const a = ship.ai, hull = a.hull, track = a.track, dt = D.step;
  const under = ship.mode === 'approach' || ship.mode === 'follow' || ship.mode === 'hold', hove = ship.mode === 'hove';
  a.blow = Infinity;
  a.sandy = false;
  a.tracked = 0;
  if (ship.mode === 'home' || ship.mode === 'gone' || ship.mode === 'sinking') return;

  ghost.x = ship.x; ghost.y = ship.y; ghost.heading = ship.heading; ghost.speed = ship.speed; ghost.rate = ship.rate;
  at.s = a.s;
  let K = ship.mode === 'follow' ? w.strokeById.get(ship.stroke) : null, want = a.want;
  driftAt(w, ship, push);
  const cruise = paceOf(w, ship), room = hull.beam / 2 + D.room, tough = ship.kind === 'lifeboat';
  let was = clearance(w, ship.x, ship.y, ship.heading, hull) - room, sandWas = 9;

  for (let i = 0; i < STEPS; i++) {
    let speed = cruise;
    if (under && !a.astern) {
      if (K && steerAlong(ghost, hull, K, at, order) !== 'on') { K = null; want = ghost.heading; }
      if (!K) steerTo(ghost, hull, want, order);
      speed = Math.min(cruise * order.ease, a.limit);
    } else {
      order.rate = 0;
      speed = hove && i * dt > a.timer ? cruise : 0;
    }
    move(ghost, hull, order.rate, speed, dt);
    ghost.x += (push.x + a.px * Math.exp(-i * dt)) * dt;
    ghost.y += (push.y + a.py * Math.exp(-i * dt)) * dt;
    track[i * 3] = ghost.x; track[i * 3 + 1] = ghost.y; track[i * 3 + 2] = ghost.heading;
    a.tracked = i + 1;

    const h = a.haven, dx = h.x - ghost.x, dy = h.y - ghost.y;
    if (dx * dx + dy * dy < h.r * h.r) break; // home before anything can happen
    if (tough || !(under || hove)) continue;
    const now = clearance(w, ghost.x, ghost.y, ghost.heading, hull) - room;
    if (now < 0) { a.blow = (i + (was > now ? Math.max(0, was) / (was - now) : 0)) * dt; break; }
    was = now;
    if (hull.draught >= 1 && a.blow === Infinity) {
      const sand = w.chart.shoal(ghost.x + Math.sin(ghost.heading) * hull.half, ghost.y + Math.cos(ghost.heading) * hull.half);
      if (sand < 0) { a.blow = (i + (sandWas > sand ? Math.max(0, sandWas) / (sandWas - sand) : 0)) * dt; a.sandy = true; break; }
      sandWas = sand;
    }
  }
  if (under || hove) crossings(w, ship);
}

const clearance = (w, x, y, heading, hull) => {
  const sx = Math.sin(heading) * hull.half, sy = Math.cos(heading) * hull.half;
  return Math.min(w.chart.solid(x + sx, y + sy), w.chart.solid(x, y));
};

// Other traffic: two forecasts laid side by side.
function crossings(w, ship) {
  const a = ship.ai, mine = a.track;
  if (ship.ghost || ship.kind === 'lifeboat') return;
  for (const o of w.state.ships) {
    const b = o.ai, n = Math.min(a.tracked, b.tracked);
    if (o === ship || !n || o.ghost || o.kind === 'lifeboat') continue;
    const span = (ship.len + o.len) / 2 + 0.5, reach = span + (ship.speed + o.speed) * 6.5;
    if ((o.x - ship.x) ** 2 + (o.y - ship.y) ** 2 > reach * reach) continue;
    // Going the same way, the one astern keeps her distance (lookout.js), so it is no danger, unless the one ahead shows no light.
    const same = Math.cos(o.heading - ship.heading) > 0.5 && !o.dark && !ship.dark;
    if (same) continue;
    const theirs = b.track;
    for (let i = 0; i < n; i++) {
      if (i * D.step > a.blow) break;
      const j = i * 3, dx = theirs[j] - mine[j], dy = theirs[j + 1] - mine[j + 1];
      if (dx * dx + dy * dy > span * span) continue;
      const c = capsules(mine[j], mine[j + 1], mine[j + 2], a.hull.half, theirs[j], theirs[j + 1], theirs[j + 2], b.hull.half) - (ship.beam + o.beam) / 2 - D.room;
      if (c < 0) { a.blow = Math.min(a.blow, i * D.step); a.sandy = false; break; }
    }
  }
}

// Shortest distance between the centre lines of two hulls.
export function capsules(ax, ay, ah, al, bx, by, bh, bl) {
  const ux = Math.sin(ah), uy = Math.cos(ah), vx = Math.sin(bh), vy = Math.cos(bh), rx = bx - ax, ry = by - ay;
  const c = ux * vx + uy * vy, d = 1 - c * c, ru = rx * ux + ry * uy, rv = rx * vx + ry * vy;
  let s = d > 1e-6 ? (ru - c * rv) / d : 0;
  s = Math.max(-al, Math.min(al, s));
  const t = Math.max(-bl, Math.min(bl, c * s - rv));
  s = Math.max(-al, Math.min(al, c * t + ru));
  const x = rx + vx * t - ux * s, y = ry + vy * t - uy * s;
  return Math.sqrt(x * x + y * y);
}

