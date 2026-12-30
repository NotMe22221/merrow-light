// The keeper's hand on the lens: where the light lands, what burning costs, and what it paints and shows.
import { clamp, clamp01, damp } from '../core/math.js';
import { FIELD, LAMP_H } from '../core/const.js';
import { hazardDist } from '../core/field.js';
import { TUNE } from './tune.js';
import { beginStroke, endStroke, paint } from './strokes.js';

const L = TUNE.lamp;

export function makeLamp(w) {
  const reach = reachNow(w), y = reach * 0.6;
  w.state.lamp = {
    x: 0, y: 0, h: LAMP_H, aim: { x: 0, y }, pool: { x: 0, y }, bearing: 0, range: y,
    radius: L.radius * w.load.radius, reach, burn: 0, pressure: 1, starved: false, blocked: false, sweep: false,
  };
  // The line being painted. owner: who is being hailed, until she takes it. last: the stroke before. laid: points so far. leap: it has
  // just crossed a shadow. (x, y): where the light was last. sure: too short a line to have a direction, but it is all there will be.
  w.brush = { stroke: null, owner: null, last: null, laid: 0, leap: false, x: 0, y: 0, sure: false };
  // Private: the pool before any rock gets in its way, and what the hand on the shutter is doing.
  // act: 'dim', 'catch' (hurrying to the point pressed), 'burn', 'finish' (let go, completing the line).
  // trail: the pointer's path since the press. The burning pool runs along it instead of cutting across to the pointer,
  // so what is drawn is what is painted, however fast the hand.
  w.keeper = { x: 0, y, vx: 0, vy: 0, act: 'dim', held: false, letGo: false, pressed: null, trail: [], pull: 0, since: 0, rest: L.pause, dark: 0, phase: 0 };
}

const reachNow = (w) => L.reach * w.load.reach * (1 - L.fogReach * w.state.weather.fog) * (1 - L.rainReach * w.state.weather.rain);

export function stepLamp(w, dt, input) {
  const { state, keeper: k } = w, lamp = state.lamp;
  lamp.reach = damp(lamp.reach, reachNow(w), 1.5, dt);
  const seesHand = Number.isFinite(input.aimX) && Number.isFinite(input.aimY);
  const sweep = !!input.idle || !seesHand;
  if (sweep) sweepAim(w, dt, !lamp.sweep); else aimAt(w, input.aimX, input.aimY);
  lamp.sweep = sweep;

  shutter(w, !!input.burn && !sweep);
  swing(w, dt);
  land(w);
  if (k.act === 'burn' || k.act === 'finish') lay(w, dt);
  breathe(w, dt);
  lamp.burn = damp(lamp.burn, k.act === 'dim' ? 0 : 1, L.shutter, dt);
  show(w, dt);
}

function aimAt(w, x, y) {
  const { lamp } = w.state;
  x = clamp(x, FIELD.minX - 4, FIELD.maxX + 4);
  y = clamp(y, FIELD.minY, FIELD.maxY);
  let r = Math.sqrt(x * x + y * y);
  if (r < 0.5) { x = Math.sin(lamp.bearing); y = Math.cos(lamp.bearing); r = 1; } // pointing at the tower itself
  const to = clamp(r, L.near, lamp.reach);
  lamp.aim.x = (x / r) * to;
  lamp.aim.y = (y / r) * to;
}

// Nobody at the lens: it turns by itself, slowly, across the north, from wherever it was left.
function sweepAim(w, dt, starting) {
  const { lamp } = w.state, k = w.keeper;
  if (starting) k.phase = Math.asin(clamp(lamp.bearing / L.sweepArc, -1, 1));
  k.phase += L.sweepRate * dt;
  const b = L.sweepArc * Math.sin(k.phase), r = lamp.reach * (0.6 + 0.24 * Math.sin(k.phase * 2.7));
  lamp.aim.x = Math.sin(b) * r;
  lamp.aim.y = Math.cos(b) * r;
}

function shutter(w, want) {
  const k = w.keeper, { lamp } = w.state;
  const press = want && !k.held;
  k.held = want;
  if (k.act === 'dim' ? want && !lamp.starved : press) { // a hand still on the lever when a starved lamp recovers counts as a press
    if (k.act === 'dim') w.emit('lamp:open');
    endStroke(w);
    k.act = 'catch';
    k.letGo = false;
    k.since = k.dark = k.pull = 0;
    k.pressed = { x: lamp.aim.x, y: lamp.aim.y };
    k.trail = [k.pressed];
  } else if (!want && k.act !== 'dim') {
    if (k.act === 'burn') { k.act = 'finish'; k.since = 0; }
    k.letGo = true;
  }
}

function shut(w) {
  endStroke(w);
  w.keeper.act = 'dim';
  w.keeper.trail = [];
  w.emit('lamp:shut');
}

// Move the pool. Dim, it chases the pointer with a little weight. Burning, it runs along the line the pointer drew.
function swing(w, dt) {
  const k = w.keeper, { lamp } = w.state, slew = w.load.slew;
  if (k.act === 'dim') return chase(k, lamp.aim.x, lamp.aim.y, lamp.sweep ? L.sweepSlew : L.dimSlew * slew, dt);
  const tip = k.trail[k.trail.length - 1];
  if (!k.letGo && (!tip || Math.abs(tip.x - lamp.aim.x) + Math.abs(tip.y - lamp.aim.y) > 0.3)) k.trail.push({ x: lamp.aim.x, y: lamp.aim.y });
  k.since += dt;
  if (k.act === 'catch') {
    chase(k, k.pressed.x, k.pressed.y, Infinity, dt);
    if (Math.hypot(k.x - k.pressed.x, k.y - k.pressed.y) < L.catch || k.since >= L.catchTime) { k.act = k.letGo ? 'finish' : 'burn'; k.since = 0; }
    return;
  }
  const left = run(k, L.burnSlew * slew, dt);
  if (k.act === 'finish' && (left < 0.2 || k.since > L.finish)) shut(w);
}

// Critically damped, solved exactly, so it is the same at any frame rate.
function chase(k, x, y, cap, dt) {
  const om = 2 / L.chase, fade = Math.exp(-om * dt);
  let cx = k.x - x, cy = k.y - y;
  const far = Math.sqrt(cx * cx + cy * cy), most = cap * L.chase;
  if (far > most) { cx *= most / far; cy *= most / far; }
  const gx = k.x - cx, gy = k.y - cy, ax = (k.vx + om * cx) * dt, ay = (k.vy + om * cy) * dt;
  k.vx = (k.vx - om * ax) * fade;
  k.vy = (k.vy - om * ay) * fade;
  k.x = gx + (cx + ax) * fade;
  k.y = gy + (cy + ay) * fade;
}

// Along the trail, easing in and out. Returns the length still to go.
function run(k, cap, dt) {
  const { trail } = k;
  let left = 0, px = k.x, py = k.y;
  for (const p of trail) { left += Math.hypot(p.x - px, p.y - py); px = p.x; py = p.y; }
  const want = Math.min(cap, left / (L.chase * 0.6));
  k.pull = want < k.pull ? want : Math.min(want, k.pull + (cap / 0.08) * dt);
  let go = Math.min(left, k.pull * dt);
  const x0 = k.x, y0 = k.y;
  left -= go;
  while (trail.length) {
    const p = trail[0], d = Math.hypot(p.x - k.x, p.y - k.y);
    if (d > go) { k.x += ((p.x - k.x) / d) * go; k.y += ((p.y - k.y) / d) * go; break; }
    go -= d;
    k.x = p.x; k.y = p.y;
    trail.shift();
  }
  if (dt > 0) { k.vx = (k.x - x0) / dt; k.vy = (k.y - y0) / dt; }
  return left;
}

// Where the light really falls: on the sea, or on the face of a rock.
function land(w) {
  const k = w.keeper, { lamp } = w.state;
  const r = Math.sqrt(k.x * k.x + k.y * k.y);
  if (r > 0.01) lamp.bearing = Math.atan2(k.x, k.y);
  const hit = w.field.beamHit(lamp.bearing, Math.max(r, L.near));
  lamp.range = hit.dist;
  lamp.blocked = hit.blocked || r < L.near - 0.5; // the tower's own rock cannot be painted either
  lamp.pool.x = Math.sin(lamp.bearing) * hit.dist;
  lamp.pool.y = Math.cos(lamp.bearing) * hit.dist;
}

function lay(w, dt) {
  const k = w.keeper, { lamp } = w.state, b = w.brush;
  if (lamp.blocked) {
    k.dark += dt;
    b.leap = true;
    if (k.dark > L.dark) endStroke(w, true);
    return;
  }
  k.dark = 0;
  if (!b.stroke) {
    const p = k.pressed;
    if (p && k.trail[0] === p && Math.hypot(k.x - p.x, k.y - p.y) > 0.5) return; // the lens has not quite arrived
    const fresh = p && Math.hypot(lamp.pool.x - p.x, lamp.pool.y - p.y) < TUNE.glow.hail;
    beginStroke(w, lamp.pool.x, lamp.pool.y, fresh ? p : null);
    k.pressed = null;
  } else paint(w, lamp.pool.x, lamp.pool.y);
}

function breathe(w, dt) {
  const k = w.keeper, { lamp } = w.state;
  if (k.act !== 'dim') {
    k.rest = 0;
    lamp.pressure -= L.drain * w.load.drain * w.strain * dt;
    if (lamp.pressure > 0) return;
    lamp.pressure = 0;
    lamp.starved = true;
    shut(w);
    w.emit('lamp:starve');
    w.count('starve');
    return;
  }
  k.rest += dt;
  if (k.rest > L.pause) lamp.pressure = clamp01(lamp.pressure + L.regen * w.load.regen * w.rules.regen * dt);
  if (lamp.starved && lamp.pressure >= L.recover) { lamp.starved = false; w.emit('lamp:recover'); }
}

// The dim beam costs nothing and shows the rocks it passes over.
function show(w, dt) {
  const { lamp, seen, ice } = w.state, wide = lamp.radius + L.show, all = w.state.rockets.active > 0;
  const up = dt / L.showTime, down = dt / (L.seenLife * w.load.seenLife);
  const mark = (id, lit) => {
    const was = seen[id] || 0, now = clamp01(lit ? was + up : was - down);
    seen[id] = now;
    if (now > 0.5 && !w.shown.has(id)) { w.shown.add(id); if (!all) w.emit('rock:seen', { id, x: lamp.pool.x, y: lamp.pool.y }); }
    else if (now < 0.1) w.shown.delete(id);
  };
  for (const hz of w.field.hazards) {
    if (hz.kind === 'rock') { seen[hz.id] = 1; continue; } // nobody misses the rock the lighthouse stands on
    const dx = lamp.pool.x - hz.cx, dy = lamp.pool.y - hz.cy, r = hz.bound + wide;
    mark(hz.id, all || (dx * dx + dy * dy < r * r && hazardDist(hz, lamp.pool.x, lamp.pool.y) < wide));
  }
  for (const f of ice) mark(f.id, all || Math.hypot(lamp.pool.x - f.x, lamp.pool.y - f.y) < f.r + wide);
}
