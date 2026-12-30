// The Merrow. It follows the light as everything does, only sooner, from further off, and faster. It means no harm and is very large.
import { clamp, damp, headingOf, wrapAngle } from '../core/math.js';
import { TALL } from '../core/field.js';
import { TUNE } from './tune.js';
import { makeOrder, move, steerTo } from './helm.js';
import { finished, nearestGlow, steerAlong } from './follow.js';
import { steerClear } from './lookout.js';
import { capsules } from './foresee.js';
import { hurt, stopDead } from './trouble.js';
import { isAfloat } from './ships.js';

const B = TUNE.beast;
const STRIDE = 0.5; // spacing of the remembered path
export const LENGTH = (B.segments - 1) * B.link;

export function makeBeastHull(speed, turn, accel) {
  return { len: 8, beam: B.girth * 2, half: 0, sail: 0, draught: 0, cruise: speed, turn, accel, brake: speed / 2.2, lag: 0.6, radius: speed / turn };
}

// Put it in the water. def: { x, y, heading?, home?: {x, y, r}, hornCalls? }
export function wakeBeast(w, def, mode = 'circle') {
  const heading = def.heading ?? headingOf(-def.x, 90 - def.y);
  const hull = makeBeastHull(B.speed, B.turn, B.accel);
  const pub = { x: def.x, y: def.y, heading, speed: B.roam, segs: [], depth: mode === 'pass' ? 0.8 : 0.6, mode, call: 0, hurt: 0 };
  for (let i = 0; i < B.segments; i++) pub.segs.push({ x: def.x, y: def.y });
  const b = w.beast;
  Object.assign(b, {
    live: pub, hull, order: makeOrder(), at: { s: 0, course: heading }, stroke: null, spent: [], timer: 0, look: 0, up: false,
    home: def.home || homeWater(w), way: 1, calls: def.hornCalls ?? w.night.id >= 10,
    callIn: w.rolls.beast.range(...B.callEvery), path: [], goal: null,
    // The body that is steered; the public creature mirrors it. known: what it steers around, rock too tall to pass under.
    body: { x: def.x, y: def.y, heading, speed: B.roam, rate: 0, ai: { hull, side: 0, known: w.field.hazards.filter((h) => TALL[h.kind]) } },
  });
  layPath(b, def.x, def.y, heading);
  w.state.creature = pub;
  placeLinks(w);
}

// A straight body behind the head, ready for the head to lead.
export function layPath(b, x, y, heading) {
  b.path = [];
  for (let d = LENGTH + 4; d >= 0; d -= STRIDE) b.path.push({ x: x - Math.sin(heading) * d, y: y - Math.cos(heading) * d });
}

// Where it circles when nothing leads it. Round the edge of a whirl if there is one: it knows that water. Else the widest open sea.
function homeWater(w) {
  const whirl = w.state.whirls[0];
  if (whirl) return { x: whirl.x, y: whirl.y, r: whirl.r + 9 };
  let best = { x: 0, y: 125, r: B.ring }, room = -1;
  for (let y = 95; y <= 165; y += 10) for (let x = -50; x <= 50; x += 10) {
    const d = Math.min(w.chart.tall(x, y), 45) + 0.25 * Math.min(w.chart.solid(x, y), 30);
    if (d > room) { room = d; best = { x, y, r: B.ring }; }
  }
  return best;
}

// The moods in which it will take a road. True: at once. False: it finishes what it is doing first.
const LED = { circle: true, follow: true, rest: true, north: true, still: false, gate: false };

export function makeBeast(w) {
  w.beast = {
    live: null,
    canLead: () => { const c = w.state.creature; return !!c && c.depth < 0.9 && c.mode in LED; },
    take(K) { // it has been shown a road from its very nose
      const c = w.state.creature;
      this.stroke = K.id;
      this.at.s = 0;
      if (LED[c.mode]) c.mode = 'follow';
    },
  };
  w.state.creature = null;
  if (w.night.creature && !w.night.finale) wakeBeast(w, w.night.creature);
}

// Its body follows the path of its head exactly, link by link.
export function placeLinks(w) {
  const c = w.state.creature, { path } = w.beast, last = path[path.length - 1];
  if (Math.hypot(c.x - last.x, c.y - last.y) >= STRIDE) {
    path.push({ x: c.x, y: c.y });
    if (path.length > (LENGTH + 6) / STRIDE) path.shift();
  }
  let i = path.length - 1, ax = c.x, ay = c.y, walked = 0;
  c.segs[0].x = c.x; c.segs[0].y = c.y;
  for (let k = 1; k < c.segs.length; k++) {
    const want = k * B.link;
    for (; i >= 0; i--) {
      const p = path[i], d = Math.hypot(p.x - ax, p.y - ay);
      if (walked + d >= want) {
        const u = (want - walked) / d;
        ax += (p.x - ax) * u; ay += (p.y - ay) * u;
        walked = want;
        break;
      }
      walked += d; ax = p.x; ay = p.y;
    }
    c.segs[k].x = ax; c.segs[k].y = ay;
  }
}

// Swim: carry out b.order, then bring the body after the head and settle its depth.
export function swim(w, dt, speed, depth) {
  const b = w.beast, c = b.live, me = b.body;
  move(me, b.hull, b.order.rate, speed, dt);
  c.x = me.x; c.y = me.y; c.heading = me.heading; c.speed = me.speed;
  c.depth = damp(c.depth, depth, depth > c.depth && depth > 0.9 ? 2.4 : 0.9, dt);
  c.call = Math.max(0, c.call - dt / B.callTime);
  if (b.up && c.depth > 0.75) { b.up = false; w.emit('creature:dive', { x: c.x, y: c.y }); }
  else if (!b.up && c.depth < 0.3) { b.up = true; w.emit('creature:surface', { x: c.x, y: c.y }); }
  placeLinks(w);
}

export function callOut(w, what = 'creature:call') {
  const c = w.state.creature;
  c.call = 1;
  w.emit(what, { x: c.x, y: c.y });
}

// ---- nights 6 to 11 ------------------------------------------------------------------------------

export function stepBeast(w, dt) {
  const b = w.beast, c = b.live, me = b.body;
  if (!c) return;
  b.look -= dt;
  const look = b.look <= 0;
  if (look) b.look += 0.1;
  let speed = B.roam, depth = 0.55;

  if (c.mode === 'circle') {
    if (look && !w.over) seekGlow(w);
    if ((b.timer -= dt) <= 0) ring(w); else steerTo(me, b.hull, me.heading, b.order); // for a moment it goes on, looking for the light it has lost
    if ((b.callIn -= dt) <= 0) { b.callIn = w.rolls.beast.range(...B.callEvery); callOut(w); }
  }
  if (c.mode === 'follow') {
    const K = w.strokeById.get(b.stroke), how = K ? steerAlong(me, b.hull, K, b.at, b.order) : 'faded';
    speed = B.speed * b.order.ease;
    depth = 0.18;
    if (how !== 'on') { finished(b.spent, b.stroke); b.stroke = null; b.timer = B.linger; c.mode = 'circle'; }
    else if (w.chart.tall(c.x + Math.sin(c.heading) * 9, c.y + Math.cos(c.heading) * 9) < B.room) steerTo(me, b.hull, clearOf(w, b.at.course, 30), b.order);
  } else if (c.mode === 'startled') {
    let away = headingOf(c.x, c.y);
    if (c.y > 185) away = c.x > 0 ? 1.9 : -1.9; else if (Math.abs(c.x) > 92) away = 0;
    steerTo(me, b.hull, clearOf(w, away, 40), b.order);
    speed = B.flee;
    depth = 1;
    if ((b.timer -= dt) <= 0) { c.mode = 'circle'; b.timer = 0; }
  } else if (c.mode === 'called') {
    const r = Math.hypot(c.x, c.y), far = Math.max(0, r - B.berth);
    steerTo(me, b.hull, far > 25 ? clearOf(w, headingOf(-c.x, -c.y), far) : headingOf(-c.x, -c.y), b.order);
    speed = Math.min(B.speed, far * 0.5);
    depth = 0.1;
    if (far < 4) { c.call = Math.max(c.call, 0.35); b.timer -= dt; } // lying with its head against the rock, humming
    if (b.timer <= 0) { c.mode = 'circle'; b.timer = 0; }
  } else if (c.mode === 'pass' || c.mode === 'leave') {
    steerTo(me, b.hull, headingOf(b.goal.x - c.x, b.goal.y - c.y), b.order);
    speed = c.mode === 'pass' ? B.passSpeed : B.speed;
    depth = c.mode === 'pass' ? 0.8 : 0.5;
    if (Math.hypot(b.goal.x - c.x, b.goal.y - c.y) < 12) { w.state.creature = b.live = null; return; }
  }
  // It goes deeper to pass under a reef.
  if (depth < 0.9 && c.mode !== 'called' && w.chart.solid(c.x, c.y) < 5) depth = Math.max(depth, 0.72);
  swim(w, dt, speed, depth);
  if (c.mode === 'follow' || c.mode === 'circle' || c.mode === 'leave') shoulder(w, dt);
}

const clearOf = (w, want, far) => steerClear(w, w.beast.body, want, far, B.room, false);

function ring(w) {
  const b = w.beast, c = b.live, me = b.body, h = b.home, out = headingOf(c.x - h.x, c.y - h.y), off = Math.hypot(c.x - h.x, c.y - h.y) - h.r;
  if (Math.abs(off) > 12) b.way = Math.sin(c.heading - out) >= 0 ? 1 : -1; // join the ring whichever way is easier
  const want = out + b.way * (Math.PI / 2 + clamp(off / h.r, -0.7, 1.3));
  steerTo(me, b.hull, clearOf(w, want, 40), b.order);
}

export function seekGlow(w, onward = B.onward) {
  const b = w.beast, c = b.live;
  const g = nearestGlow(w.state.strokes, c.x, c.y, B.see, onward, null, b.spent);
  if (!g) return false;
  b.stroke = g.stroke.id;
  b.at.s = g.s;
  c.mode = 'follow';
  return true;
}

// Whatever its head and shoulders pass under is thrown aside.
export function shoulder(w) {
  const c = w.state.creature;
  if (c.depth > B.deep || c.speed < 1 || w.over) return;
  for (const ship of w.state.ships) {
    const a = ship.ai;
    if (!isAfloat(ship) || ship.ghost || a.thrown > 0) continue;
    if ((ship.x - c.x) ** 2 + (ship.y - c.y) ** 2 > 40 * 40) continue;
    for (let i = 0; i < B.shoulders; i++) {
      const s = c.segs[i], girth = B.girth * (i ? 1 : 0.85);
      if (capsules(ship.x, ship.y, ship.heading, a.hull.half, s.x, s.y, 0, 0) - ship.beam / 2 > girth) continue;
      a.thrown = B.again;
      // Aside, and a little forward with it.
      const side = Math.sign(wrapAngle(headingOf(ship.x - c.x, ship.y - c.y) - c.heading)) || 1, h = c.heading + side * 1.15;
      const m = { x: Math.sin(h), y: Math.cos(h) }, x = (ship.x + s.x) / 2, y = (ship.y + s.y) / 2;
      w.emit('creature:shove', { id: ship.id, x, y });
      if (ship.kind === 'lifeboat') { a.px = m.x * B.shove * 0.6; a.py = m.y * B.shove * 0.6; break; }
      stopDead(w, ship, m, 2.5, B.shove);
      if (ship.hullMax <= B.frail) hurt(w, ship, 'creature', x, y);
      break;
    }
  }
}

// The horn. It frightens it, until the night the keeper lets the pressure down and it comes.
export function hearHorn(w) {
  const b = w.beast, c = b.live;
  if (!c || c.mode === 'pass' || c.mode === 'leave') return;
  b.stroke = null;
  if (b.calls) { c.mode = 'called'; b.timer = B.wait; callOut(w, 'creature:answer'); } else { c.mode = 'startled'; b.timer = B.startle; }
}

// Scripted moments: { type: 'creature', do: 'enter' | 'pass' | 'leave' | 'call' | 'answer', x?, y?, to? }
export function cueBeast(w, e) {
  const b = w.beast, c = w.state.creature;
  if (e.do === 'pass') {
    const side = w.rolls.beast.sign();
    const from = e.from || [-118 * side, 96], to = e.to || [150 * side, 150];
    wakeBeast(w, { x: from[0], y: from[1], heading: headingOf(to[0] - from[0], to[1] - from[1]) }, 'pass');
    b.goal = { x: to[0], y: to[1] };
  } else if (e.do === 'enter') {
    if (!c) wakeBeast(w, { x: e.x ?? 0, y: e.y ?? 215, heading: e.heading ?? Math.PI, home: e.home });
  } else if (e.do === 'leave') {
    if (c) { c.mode = 'leave'; b.goal = { x: e.x ?? c.x * 0.5, y: 260 }; }
  } else if (e.do === 'answer') w.emit('creature:answer', { x: e.x ?? (c ? c.x : 0), y: e.y ?? (c ? c.y : 14) });
  else if (e.do === 'call' && c) callOut(w);
}
