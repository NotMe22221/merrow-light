// How a hull answers the helm. Ships, boats, the creature and the forecast that warns of wrecks all steer through these few
// functions, so what is foretold is what happens.
import { clamp, lerp, smoothstep, wrapAngle } from '../core/math.js';
import { TUNE } from './tune.js';

const H = TUNE.helm;

// A body is { x, y, heading, speed, rate }; rate is how fast she is turning, rad/s, positive to starboard.
// A hull is everything about her that does not change.
export function makeHull(type, speedMul = 1) {
  const cruise = type.speed * speedMul;
  return {
    len: type.len, beam: type.beam, sail: type.sail, draught: type.draught,
    half: (type.len - type.beam) / 2, // her sides are a capsule: this far from the middle to the centre of each rounded end
    cruise, turn: type.turn, accel: type.accel, brake: Math.max(type.accel, cruise / H.stopTime),
    lag: H.lag + H.lagPerLen * type.len, radius: cruise / type.turn,
  };
}

// Orders to the helm, filled in by the functions below. ease: share of cruising speed the turn allows.
export const makeOrder = () => ({ rate: 0, ease: 1 });

const easeFor = (off) => lerp(1, H.slowTurn, smoothstep(H.slowFrom, H.slowFull, off));

// A mark nearly dead astern can be reached either way round. Keep to the way she is already turning, or she dithers.
const handed = (body, e) => (Math.abs(e) > H.astern && e * body.rate < 0 && Math.abs(body.rate) > 0.02 ? -e : e);

// Come round to a heading.
export function steerTo(body, hull, want, order) {
  const e = handed(body, wrapAngle(want - body.heading));
  order.rate = clamp(e * H.eager, -hull.turn, hull.turn);
  order.ease = easeFor(Math.abs(e));
}

// Make for a point, along the one arc that leaves by her present heading and passes through it. Returns how tight that arc is
// against the tightest she can turn: above 1 the point is inside her turning circle, and she would only go round and round it.
export function steerAt(body, hull, x, y, order) {
  const dx = x - body.x, dy = y - body.y, far = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  const e = handed(body, wrapAngle(Math.atan2(dx, dy) - body.heading)), off = Math.abs(e);
  const bend = (2 * Math.sin(off)) / far;
  const rate = off < Math.PI / 2 ? bend * Math.max(body.speed, hull.cruise * 0.5) : hull.turn;
  order.rate = Math.sign(e) * Math.min(rate, hull.turn);
  order.ease = easeFor(off);
  return bend * hull.radius;
}

// Carry out the orders for dt seconds. Without way on her a ship hardly turns.
export function move(body, hull, rate, speed, dt) {
  const way = clamp(body.speed / hull.cruise, 0, 1);
  const limit = hull.turn * (H.steerage + (1 - H.steerage) * way);
  body.rate += (clamp(rate, -limit, limit) - body.rate) * (1 - Math.exp(-dt / hull.lag));
  body.heading = wrapAngle(body.heading + body.rate * dt);
  body.speed = speed > body.speed ? Math.min(speed, body.speed + hull.accel * dt) : Math.max(speed, body.speed - hull.brake * dt);
  body.x += Math.sin(body.heading) * body.speed * dt;
  body.y += Math.cos(body.heading) * body.speed * dt;
}

// Distance from a point to her side: 0 on deck.
export function hullDist(ship, x, y) {
  const h = ship.ai.hull, sx = Math.sin(ship.heading), sy = Math.cos(ship.heading);
  const dx = x - ship.x, dy = y - ship.y;
  const f = clamp(dx * sx + dy * sy, -h.half, h.half);
  const ex = dx - sx * f, ey = dy - sy * f;
  return Math.max(0, Math.sqrt(ex * ex + ey * ey) - h.beam / 2);
}
