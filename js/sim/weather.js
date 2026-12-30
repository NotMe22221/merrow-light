// Wind, fog, running water and ice: everything that moves without wanting to.
import { TAU, clamp, clamp01, lerp, smoothstep } from '../core/math.js';
import { TUNE } from './tune.js';
import { capsules } from './foresee.js';
import { hurt, stopDead } from './trouble.js';
import { isAfloat } from './ships.js';

const W = TUNE.weather, I = TUNE.ice;

export function makeWeather(w) {
  const { night, state } = w;
  state.weather = { sea: 0.2, windDir: 0, windSpeed: 0.2, fog: 0, rain: 0, snow: 0, moon: 0.5, aurora: 0, ...night.weather, gust: 0, gustDir: 0, lightning: 0 };
  state.currents = (night.currents || []).map((c) => ({ ...c }));
  state.whirls = (night.whirls || []).map((c, i) => ({ strength: 1, spin: 1, ...c, id: c.id || `whirl-${i}` }));
  state.banks = (night.banks || []).map((c) => ({ density: 0.7, ...c }));
  state.ice = (night.ice || []).map((c, i) => ({ rot: 0, ...c, id: c.id || `ice-${i}`, melt: c.melt || 0 }));
  w.gust = { dir: 0, power: 0, t: W.gustTime };
  w.changes = [];       // scripted changes of weather still under way
}

export function stepWeather(w, dt) {
  const { weather, banks } = w.state, g = w.gust;
  for (const c of w.changes) {
    c.t = Math.min(c.over, c.t + dt);
    const u = smoothstep(0, 1, c.over > 0 ? c.t / c.over : 1);
    for (const k of Object.keys(c.to)) weather[k] = lerp(c.from[k], c.to[k], u);
  }
  if (w.changes.length && w.changes[0].t >= w.changes[0].over) w.changes.shift();

  g.t = Math.min(W.gustTime, g.t + dt);
  weather.gust = g.power * Math.pow(Math.sin((Math.PI * g.t) / W.gustTime), 0.7);
  if (!(weather.gust > 0)) weather.gust = 0;
  weather.lightning = Math.max(0, weather.lightning - W.flash * dt);

  const v = W.bankDrift * weather.windSpeed;
  for (const b of banks) {
    b.x += (b.vx ?? Math.sin(weather.windDir) * v) * dt;
    b.y += (b.vy ?? Math.cos(weather.windDir) * v) * dt;
    wrap(b, b.r);
  }
  driftIce(w, dt);
}

// What drifts off one side of the chart comes on again at the other.
function wrap(o, r) {
  const x = 105 + r, y0 = -35 - r, y1 = 205 + r;
  if (o.x > x) o.x = -x; else if (o.x < -x) o.x = x;
  if (o.y > y1) o.y = y0; else if (o.y < y0) o.y = y1;
}

export function changeWeather(w, to, over = W.easeOver) {
  const from = {}, known = {};
  for (const [k, v] of Object.entries(to)) if (k in w.state.weather && Number.isFinite(v)) { from[k] = w.state.weather[k]; known[k] = v; }
  w.changes.push({ from, to: known, over, t: 0 });
}

export function blow(w, dir, power) {
  w.gust.dir = dir;
  w.gust.power = clamp01(power);
  w.gust.t = 0;
  w.state.weather.gustDir = dir;
  w.emit('gust', { dir, power });
}

export function flash(w, x, y, power) {
  w.state.weather.lightning = Math.max(w.state.weather.lightning, power);
  for (const hz of w.field.hazards) w.state.seen[hz.id] = Math.max(w.state.seen[hz.id] || 0, W.flashSeen * power);
  w.emit('lightning', { x, y, power });
}

// A following wind helps a sail and a head wind hinders it.
export function windOn(w, ship) {
  const { windDir, windSpeed } = w.state.weather;
  return 1 + W.sail * ship.ai.hull.sail * Math.cos(ship.heading - windDir) * windSpeed;
}

// Speed at which the water and the gusts are carrying something, whatever it does itself.
export function driftAt(w, o, out) {
  const { weather, currents, whirls } = w.state;
  let x = 0, y = 0;
  if (weather.gust > 0) {
    const hull = o.ai ? o.ai.hull : null, share = hull ? lerp(W.gustSteam, 1, clamp01(hull.sail * 1.3)) * clamp(11 / hull.len, 0.5, 1.1) : 1;
    x += Math.sin(w.gust.dir) * W.gustPush * weather.gust * share;
    y += Math.cos(w.gust.dir) * W.gustPush * weather.gust * share;
  }
  for (const c of currents) {
    const dx = o.x - c.x, dy = o.y - c.y, d = Math.sqrt(dx * dx + dy * dy) / c.r;
    if (d >= 1) continue;
    const v = c.speed * (1 - smoothstep(W.currentEdge, 1, d));
    x += Math.sin(c.dir) * v;
    y += Math.cos(c.dir) * v;
  }
  for (const c of whirls) {
    const dx = o.x - c.x, dy = o.y - c.y, far = Math.sqrt(dx * dx + dy * dy) || 1e-6, d = far / c.r;
    if (d >= 1) continue;
    const f = c.strength * (1 - d), round = W.whirlSpin * f * Math.sign(c.spin || 1) * Math.min(1, d * 4), pull = W.whirlPull * f * Math.min(1, d * 4);
    x += (dy / far) * round - (dx / far) * pull;
    y += (-dx / far) * round - (dy / far) * pull;
  }
  out.x = x;
  out.y = y;
  return out;
}

// In the hole of a whirl a ship is pulled to pieces, a little at a time.
export function checkWhirls(w, dt) {
  const { whirls, ships } = w.state;
  if (!whirls.length) return;
  for (const ship of ships) {
    if (!isAfloat(ship) || ship.kind === 'lifeboat' || ship.ghost) continue;
    const c = whirls.find((v) => Math.hypot(ship.x - v.x, ship.y - v.y) < v.r * W.whirlHole);
    ship.ai.hole = c ? ship.ai.hole + dt : Math.max(0, ship.ai.hole - dt);
    if (c && ship.ai.hole >= W.whirlBite) { ship.ai.hole = 0; hurt(w, ship, c.id, ship.x, ship.y); }
  }
}

// ---- ice -----------------------------------------------------------------------------------------

const push = { x: 0, y: 0 };
function driftIce(w, dt) {
  const { ice, weather, lamp } = w.state;
  let gone = false;
  for (const f of ice) {
    f.px = (f.px || 0) * Math.exp(-0.8 * dt);
    f.py = (f.py || 0) * Math.exp(-0.8 * dt);
    const v = I.driftLeast + I.drift * weather.windSpeed * clamp(4 / f.r, 0.6, 1.4);
    driftAt(w, f, push);
    f.x += (Math.sin(weather.windDir) * v + push.x + f.px) * dt;
    f.y += (Math.cos(weather.windDir) * v + push.y + f.py) * dt;
    f.rot = (f.rot + I.spin * (f.r > 3.5 ? 0.6 : 1) * dt) % TAU;
    wrap(f, f.r);
    // Floes ground on the rocks and slide off along them.
    if (w.chart.solid(f.x, f.y) < f.r * 0.7) {
      const hit = w.chart.touching(f.x, f.y, f.r * 0.7);
      if (hit) { const m = w.field.normal(hit.hazard, f.x, f.y), d = f.r * 0.7 - hit.d; f.x += m.x * d; f.y += m.y * d; }
    }
    if (f.broken) f.melt = Math.min(1, f.melt + dt / I.breakTime);
    else if (lamp.burn > 0.5 && !lamp.blocked && Math.hypot(f.x - lamp.pool.x, f.y - lamp.pool.y) < lamp.radius) f.melt = Math.min(1, f.melt + I.melt * dt);
    if (f.melt >= 1) { f.gone = true; gone = true; }
  }
  if (gone) for (let i = ice.length - 1; i >= 0; i--) if (ice[i].gone) { delete w.state.seen[ice[i].id]; ice.splice(i, 1); }
}

export const floeSize = (f) => f.r * I.soft * (1 - f.melt * 0.6);

export function checkIce(w) {
  const { ice, ships } = w.state;
  for (const f of ice) {
    if (f.broken || f.melt > 0.85) continue;
    const r = floeSize(f);
    for (const ship of ships) {
      if (!isAfloat(ship) || ship.ghost) continue;
      const dx = ship.x - f.x, dy = ship.y - f.y, reach = ship.len / 2 + r;
      if (dx * dx + dy * dy > reach * reach) continue;
      const gap = capsules(ship.x, ship.y, ship.heading, ship.ai.hull.half, f.x, f.y, 0, 0) - ship.beam / 2 - r;
      if (gap < 0) nudgeFloe(w, ship, f, dx, dy, gap);
    }
  }
}

function nudgeFloe(w, ship, f, dx, dy, gap) {
  const far = Math.hypot(dx, dy) || 1, m = { x: dx / far, y: dy / far };
  const into = -(m.x * Math.sin(ship.heading) + m.y * Math.cos(ship.heading)) * ship.speed;
  f.x += m.x * gap; f.y += m.y * gap; // gap is negative: the floe gives way, not the ship
  if (I.breakers.includes(ship.kind)) {
    f.broken = true;
    w.emit('ice:hit', { id: f.id, ship: ship.id, x: f.x, y: f.y, broken: true });
    return;
  }
  f.px = -m.x * I.shove; f.py = -m.y * I.shove;
  if (into < TUNE.trouble.graze || ship.ai.grace > 0 || ship.kind === 'lifeboat' || w.over) return;
  w.emit('ice:hit', { id: f.id, ship: ship.id, x: f.x, y: f.y, broken: false });
  ship.ai.grace = TUNE.trouble.grace;
  stopDead(w, ship, m, TUNE.trouble.struck, TUNE.trouble.knock * 0.6);
  hurt(w, ship, f.id, f.x + m.x * f.r, f.y + m.y * f.r);
}
