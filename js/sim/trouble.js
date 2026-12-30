// What goes wrong: rocks, sand, other ships, and going down.
import { headingOf, wrapAngle } from '../core/math.js';
import { TUNE } from './tune.js';
import { move } from './helm.js';
import { capsules } from './foresee.js';
import { finished } from './follow.js';
import { isAfloat, isUnderWay, resume, settle } from './ships.js';
import { putOff } from './boats.js';

const T = TUNE.trouble;

// ---- rock ----------------------------------------------------------------------------------------

export function checkShores(w) {
  for (const ship of w.state.ships) {
    if (!isAfloat(ship)) continue;
    if (w.chart.solid(ship.x, ship.y) < ship.len / 2 + 2) checkRock(w, ship);
    if (isAfloat(ship) && !ship.ghost) checkSand(w, ship);
  }
}

// Points along the hull, bow first, against the exact shoreline.
function checkRock(w, ship) {
  const a = ship.ai, { half, beam } = a.hull, sx = Math.sin(ship.heading), sy = Math.cos(ship.heading);
  const n = ship.len > 11 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const f = half * (1 - (2 * i) / (n - 1)), x = ship.x + sx * f, y = ship.y + sy * f;
    const hit = w.chart.touching(x, y, beam / 2);
    if (!hit) continue;
    const m = w.field.normal(hit.hazard, x, y), into = -(m.x * (sx * ship.speed + a.px) + m.y * (sy * ship.speed + a.py));
    ship.x += m.x * (beam / 2 - hit.d + 0.02);
    ship.y += m.y * (beam / 2 - hit.d + 0.02);
    if (a.grace > 0 || into < T.graze) continue; // rubbing along it, or still being got clear of the last one
    strike(w, ship, hit.hazard.id, x - m.x * beam / 2, y - m.y * beam / 2, m, hit.hazard);
    return;
  }
}

// She has hit something that does not move. m points the way clear.
export function strike(w, ship, what, x, y, m, hazard = null) {
  const a = ship.ai;
  if (ship.kind === 'lifeboat') { a.fend(w, ship, m); return; }
  if (ship.ghost) return vanish(w, ship);
  a.grace = T.grace;
  if (hazard && !a.struck.includes(hazard.id)) a.struck.push(hazard.id); // they will not forget that one
  finished(a.spent, ship.stroke); // and that road is not to be trusted again
  stopDead(w, ship, m, T.struck, T.knock);
  hurt(w, ship, what, x, y);
}

export function stopDead(w, ship, m, time, knock) {
  const a = ship.ai;
  w.letGo(ship);
  ship.mode = 'struck';
  a.timer = time;
  a.astern = 0;
  ship.speed = 0;
  a.away = m;
  a.px = m.x * knock;
  a.py = m.y * knock;
}

// One point of hull. A ship with none left goes down.
export function hurt(w, ship, what, x, y) {
  if (w.over) return;
  ship.hull = Math.max(0, ship.hull - 1);
  w.emit('ship:strike', { id: ship.id, x, y, damage: 1, hazard: what });
  w.count('strike');
  if (ship.hull === 0) sink(w, ship);
}

function sink(w, ship) {
  const a = ship.ai;
  w.letGo(ship);
  ship.mode = 'sinking';
  ship.sink = 0;
  a.timer = 0;
  settle(w, a.row, 'lost');
  w.state.tally.lost++;
  w.emit('ship:sink', { id: ship.id, x: ship.x, y: ship.y });
}

// The Annet Grey cannot be lost twice. She goes out like a lamp and is seen again in the north.
function vanish(w, ship) {
  w.letGo(ship);
  const a = ship.ai;
  ship.x = a.from.x; ship.y = a.from.y;
  ship.heading = headingOf(a.haven.x - ship.x, a.haven.y - ship.y);
  ship.fade = 0;
  ship.wake.length = 0;
  ship.mode = 'approach';
  a.px = a.py = 0;
  a.struck.length = 0;
  a.spent.length = 0;
  w.emit('ghost:again', { id: ship.id });
}

export function stepStruck(w, ship, dt) {
  const a = ship.ai;
  // Her head falls away from the rock, so that she is not pointing at it when she gets under way.
  let turn = 0;
  if (a.away) {
    const out = Math.atan2(a.away.x, a.away.y), off = wrapAngle(out - ship.heading);
    if (Math.abs(off) > 1.2) turn = Math.sign(off) * T.swing;
  }
  ship.rate += (turn - ship.rate) * (1 - Math.exp(-dt / a.hull.lag));
  ship.heading = wrapAngle(ship.heading + ship.rate * dt);
  ship.speed = Math.max(0, ship.speed - a.hull.brake * dt);
  if ((a.timer -= dt) <= 0) { a.away = null; resume(w, ship); }
}

export function stepSinking(w, ship, dt) {
  const a = ship.ai;
  a.timer += dt;
  move(ship, a.hull, 0, 0, dt);
  ship.sink = Math.min(1, a.timer / T.sinking);
  if (!a.launched && a.timer >= T.putOff) { a.launched = true; putOff(w, ship); }
  if (ship.sink < 1) return;
  ship.mode = 'gone';
  w.emit('ship:lost', { id: ship.id });
  w.count('lost');
}

// ---- sand ----------------------------------------------------------------------------------------

function checkSand(w, ship) {
  const a = ship.ai, { half, draught } = a.hull;
  const under = Math.min(w.chart.shoal(ship.x, ship.y), w.chart.shoal(ship.x + Math.sin(ship.heading) * half, ship.y + Math.cos(ship.heading) * half));
  if (draught < 1) { a.slow = under < 0 ? T.shoalSlow : 1; return; }
  if (under > -0.4 || !isUnderWay(ship) || a.astern > 0 || w.over) return;
  finished(a.spent, ship.stroke);
  w.letGo(ship);
  ship.mode = 'aground';
  a.timer = T.aground;
  for (const hz of w.field.hazards) if (hz.kind === 'shoal' && !a.struck.includes(hz.id)) a.struck.push(hz.id);
  w.emit('ship:aground', { id: ship.id });
}

export function stepAground(w, ship, dt) {
  const a = ship.ai;
  move(ship, a.hull, 0, 0, dt);
  ship.speed = Math.max(0, ship.speed - 4 * dt);
  a.px = a.py = 0;
  if ((a.timer -= dt) > 0) return;
  w.emit('ship:refloat', { id: ship.id });
  resume(w, ship);
  a.astern = T.refloatTime;
}

// ---- each other ----------------------------------------------------------------------------------

export function checkCollisions(w, dt) {
  const { ships } = w.state;
  for (let i = 0; i < ships.length; i++) {
    const p = ships[i];
    if (!isAfloat(p) || p.ghost) continue;
    for (let j = i + 1; j < ships.length; j++) {
      const q = ships[j];
      if (!isAfloat(q) || q.ghost) continue;
      const dx = q.x - p.x, dy = q.y - p.y, reach = (p.len + q.len) / 2;
      if (dx * dx + dy * dy > reach * reach) continue;
      const gap = capsules(p.x, p.y, p.heading, p.ai.hull.half, q.x, q.y, q.heading, q.ai.hull.half) - (p.beam + q.beam) / 2;
      if (gap < 0) meet(w, p, q, dx, dy, gap, dt);
    }
  }
}

function meet(w, p, q, dx, dy, gap, dt) {
  const far = Math.sqrt(dx * dx + dy * dy) || 1, nx = dx / far, ny = dy / far;
  // Ease them apart; the heavier one hardly notices.
  const share = (q.len * q.len) / (p.len * p.len + q.len * q.len), ease = Math.min(-gap, 6 * dt);
  p.x -= nx * ease * share; p.y -= ny * ease * share;
  q.x += nx * ease * (1 - share); q.y += ny * ease * (1 - share);
  if (p.kind === 'lifeboat' || q.kind === 'lifeboat') return; // a rowing boat is brushed aside, not run down
  const vx = Math.sin(p.heading) * p.speed - Math.sin(q.heading) * q.speed, vy = Math.cos(p.heading) * p.speed - Math.cos(q.heading) * q.speed;
  if (Math.sqrt(vx * vx + vy * vy) < T.kiss || (p.ai.met === q && q.ai.met === p) || w.over) return;
  const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
  p.ai.met = q; q.ai.met = p;
  p.ai.wary = q.ai.wary = T.wary;
  p.ai.waits = false; q.ai.waits = true;
  w.emit('ship:collide', { a: p.id, b: q.id, x, y });
  stopDead(w, p, { x: -nx, y: -ny }, T.bump, T.nudge * share * 2);
  stopDead(w, q, { x: nx, y: ny }, T.bump, T.nudge * (1 - share) * 2);
  hurt(w, p, q.id, x, y);
  hurt(w, q, p.id, x, y);
}
