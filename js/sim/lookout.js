// What a crew can see for themselves: rocks the lamp has shown them, ships ahead, their own harbour lights.
import { clamp01, hash2, lerp, wrapAngle } from '../core/math.js';
import { hazardDist, TALL } from '../core/field.js';
import { TUNE } from './tune.js';

const C = TUNE.crew;
const ROUGH = { rock: 1, land: 2, stack: 1, reef: 1, shoal: 1.6, wreck: 0.5 }; // how far a shoreline strays outside its circles

const rangeOf = (hull) => C.range + C.rangeTurn * hull.radius;

// Rocks this crew knows about, for as long as they can see them: what glimmers is steered around, and what has gone dark is
// forgotten. Only a rock they have touched is remembered.
export function notice(w, ship) {
  const a = ship.ai, hull = a.hull, range = rangeOf(hull), { seen } = w.state, day = w.daylight, sight = lerp(w.night.sight ?? 0.2, 1, day);
  a.known.length = 0;
  for (let i = 0; i < w.field.hazards.length; i++) {
    const hz = w.field.hazards[i];
    if (hz.kind === 'shoal' && hull.draught < 1) continue;
    const dx = ship.x - hz.cx, dy = ship.y - hz.cy;
    if (Math.sqrt(dx * dx + dy * dy) - hz.bound - hull.len / 2 > range) continue;
    const luck = hash2(a.no, i, w.seed), shown = seen[hz.id] > C.noticed || a.struck.includes(hz.id) || luck < (day - 0.3) * 2, made = TALL[hz.kind] && luck < sight;
    if (!shown && !made) continue;
    const d = hazardDist(hz, ship.x, ship.y) - hull.len / 2;
    if (d < (shown ? range : C.tall)) a.known.push(hz);
  }
  if (!TUNE.ice.breakers.includes(ship.kind)) for (const f of w.state.ice) if (Math.hypot(ship.x - f.x, ship.y - f.y) - f.r - hull.len / 2 < (seen[f.id] > C.noticed || day > 0.4 ? range : C.floe)) a.known.push(f);
}

// Arcs of the horizon that are barred: a middle bearing and a half width each.
const mid = [], wide = [];
let bars = 0;
function bar(ship, x, y, r, far) {
  const dx = x - ship.x, dy = y - ship.y, c = Math.sqrt(dx * dx + dy * dy);
  if (c - r > far) return;
  mid[bars] = Math.atan2(dx, dy);
  wide[bars] = c > r ? Math.asin(r / c) : Math.PI / 2 + 0.6 * (1 - c / r); // already too close: anywhere but toward it
  bars++;
}

// The smallest turn to one side of `want` (1 starboard, -1 port) that clears every barred arc.
function clearTurn(want, side) {
  let off = 0;
  for (let pass = 0; pass <= bars; pass++) {
    let hit = false;
    for (let i = 0; i < bars; i++) {
      const rel = wrapAngle(want + side * off - mid[i]);
      if (Math.abs(rel) < wide[i] - 1e-6) { off += wide[i] - side * rel; hit = true; }
    }
    if (!hit || off > Math.PI) break;
  }
  return off;
}

// The heading nearest to `want` that keeps clear of everything she knows about. far: distance to where she is going.
// room: berth given to it. ships: whether to go round ships lying stopped, and one she has just run into.
export function steerClear(w, ship, want, far, room = ship.ai.hull.beam / 2 + C.clear, ships = true) {
  const a = ship.ai, hull = a.hull, near = Math.min(far, rangeOf(hull) + hull.len / 2);
  bars = 0;
  for (const hz of a.known) {
    if (hz.blobs) for (const b of hz.blobs) bar(ship, b.x, b.y, b.r + ROUGH[hz.kind] + room, near);
    else bar(ship, hz.x, hz.y, hz.r + room, near);
  }
  if (ships) for (const o of w.state.ships) {
    if (o === ship || o.ghost || !afloat(o) || (o !== a.met && (o.speed > 1 || (o.dark && o.lit < 0.3)))) continue;
    bar(ship, o.x, o.y, o.len / 2 + room, near);
  }
  if (!bars) { a.side = 0; return want; }
  const right = clearTurn(want, 1), left = clearTurn(want, -1);
  if (right === 0) { a.side = 0; return want; }
  const cost = (side, off) => off + 0.35 * Math.abs(wrapAngle(want + side * off - ship.heading)) - (a.side === side ? C.keep : 0);
  a.side = cost(1, right) <= cost(-1, left) ? 1 : -1;
  return wrapAngle(want + a.side * (a.side > 0 ? right : left));
}

const afloat = (o) => o.mode !== 'home' && o.mode !== 'gone' && o.mode !== 'sinking';

// She can see her harbour lights and nothing lies between: she goes straight in, whatever the lamp is doing.
export function seesHarbour(w, ship, haven, beyond) {
  const dx = haven.x - ship.x, dy = haven.y - ship.y, far = Math.sqrt(dx * dx + dy * dy);
  return far < haven.r + beyond && w.chart.clear(ship.x, ship.y, haven.x - (dx / far) * haven.r * 0.8, haven.y - (dy / far) * haven.r * 0.8, ship.beam / 2 + 0.6);
}

// Out where the lamp does not reach, nobody else will see to it if two ships are going to meet. So there they keep a lookout as
// ships do at sea: whoever has the other on her starboard hand, or both if they are meeting end on, turns to starboard, just as far
// as it takes to pass clear. In the light they trust the keeper, and do not look. Returns the course to steer instead of `want`.
export function giveWay(w, ship, want) {
  const a = ship.ai, held = a.yields, edge = w.state.lamp.reach - C.trust;
  a.yields = null;
  let turn = 0;
  if (Math.hypot(ship.x, ship.y) < edge) return want;
  for (const o of w.state.ships) {
    if (o === ship || o.ghost || o.kind === 'lifeboat' || !afloat(o) || o.speed < 0.5 || (o.dark && o.lit < 0.3)) continue;
    const dx = o.x - ship.x, dy = o.y - ship.y;
    if (dx * dx + dy * dy > C.sees * C.sees || meeting(ship, o, dx, dy, want, edge) > C.berth) continue;
    const mine = starboard(dx, dy, want), theirs = starboard(-dx, -dy, o.heading);
    if (held !== o && !mine && (theirs || o.ai.yields === ship)) continue; // she is the one to turn
    a.yields = o;
    while (turn < 1.6 && meeting(ship, o, dx, dy, want + turn, 0) < C.berth) turn += 0.08;
  }
  return want + turn;
}

const starboard = (dx, dy, heading) => dx * Math.cos(heading) - dy * Math.sin(heading) > 0;

// How much water there will be between them when they are closest, if she steers this course. Infinity when that is behind them,
// too far ahead to think about, or nearer the lamp than `edge`.
function meeting(ship, o, dx, dy, course, edge) {
  const v = ship.speed, sx = Math.sin(course) * v, sy = Math.cos(course) * v;
  const rx = Math.sin(o.heading) * o.speed - sx, ry = Math.cos(o.heading) * o.speed - sy, when = -(dx * rx + dy * ry) / (rx * rx + ry * ry || 1);
  if (when < 0 || when > C.watch || Math.hypot(ship.x + sx * when, ship.y + sy * when) < edge) return Infinity;
  return Math.hypot(dx + rx * when, dy + ry * when) - (ship.len + o.len) / 2;
}

// The most speed she can carry without running up on the ship ahead, or jostling at a harbour mouth.
export function traffic(w, ship) {
  const a = ship.ai, hull = a.hull, sx = Math.sin(ship.heading), sy = Math.cos(ship.heading);
  const home = a.haven, mine = home ? Math.hypot(home.x - ship.x, home.y - ship.y) : Infinity;
  let limit = Infinity;
  for (const o of w.state.ships) {
    if (o === ship || o.ghost || !afloat(o) || (o.dark && o.lit < 0.3)) continue;
    const dx = o.x - ship.x, dy = o.y - ship.y, apart = Math.sqrt(dx * dx + dy * dy);
    if (apart > 60) continue;
    const need = (ship.len + o.len) / 2 + C.gap;
    if (o === a.met && a.waits && apart < need + C.pardon) return 0; // they have just run into each other: one waits until the other is past
    const ahead = dx * sx + dy * sy, aside = Math.abs(dx * sy - dy * sx), same = Math.cos(o.heading - ship.heading);
    if (ahead > 0 && same > 0.5 && aside < (ship.beam + o.beam) / 2 + 1.6 + 0.2 * ahead) {
      const spare = ahead - need - C.gapTime * ship.speed;
      let v = o.speed * same + spare * 0.7;
      if (ship.mode !== 'follow' && ahead > need + 3) v = Math.max(v, hull.cruise * 0.4); // free to go round her: keep steerage way
      limit = Math.min(limit, Math.max(0, v));
    }
    if (home && o.ai.haven === home && mine < home.r + C.queue && apart < need + 12) {
      const theirs = Math.hypot(home.x - o.x, home.y - o.y);
      const first = theirs < mine || (theirs === mine && o.id < ship.id);
      if (first && o.speed > 0.5) limit = Math.min(limit, hull.cruise * lerp(C.creep, 1, clamp01((mine - theirs) / need)));
    }
  }
  return limit;
}
