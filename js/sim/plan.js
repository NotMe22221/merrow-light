// A keeper's eye for water: which way is open, what will become of a ship left alone, and the line to draw to help her.
// Everything here is worked out from what can be seen from the gallery: the chart, the ships, the glow. Never from the
// simulation's private notes. The bots play with it.
import { clamp, headingOf, wrapAngle } from '../core/math.js';
import { FIELD, LANDING } from '../core/const.js';
import { hazardDist } from '../core/field.js';
import { SHIP_TYPES } from '../content/shiptypes.js';
import { TUNE } from './tune.js';
import { createChart } from './chart.js';
import { makeHull, makeOrder, move, steerAt, steerTo } from './helm.js';

// ---- the coarse grid -----------------------------------------------------------------------------

const CELL = 4, GX = FIELD.minX - 4, GY = FIELD.minY - 2, NX = 53, NY = 60, CELLS = NX * NY;
const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
const cx = (k) => GX + (k % NX) * CELL, cy = (k) => GY + ((k / NX) | 0) * CELL;

function heap() {
  const keys = [], vals = [];
  return {
    get size() { return keys.length; },
    push(k, v) {
      let i = keys.push(k) - 1;
      vals.push(v);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p] <= k) break;
        keys[i] = keys[p]; vals[i] = vals[p];
        i = p;
      }
      keys[i] = k; vals[i] = v;
    },
    pop() {
      const top = vals[0], k = keys.pop(), v = vals.pop(), n = keys.length;
      if (!n) return top;
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= k) break;
        keys[i] = keys[c]; vals[i] = vals[c];
        i = c;
      }
      keys[i] = k; vals[i] = v;
      return top;
    },
  };
}

// ---- the pilot -----------------------------------------------------------------------------------

const LOOK = 0.4, LOOKS = 60;       // how finely, and how many steps, she is followed into the future: 24 seconds
const RUN = 0.3, RUNS = 56;         // the same for a line about to be drawn
// Ways to begin a line: which way to put the helm over, and for how long, before making for home.
const OPENINGS = [[0, 0], [1, 1.2], [-1, 1.2], [1, 2.6], [-1, 2.6], [1, 4.4], [-1, 4.4], [1, 7], [-1, 7], [0, 2.4], [0, 5]];
const STILL = { x: 0, y: 0 }, NONE = []; // drift, below: how the ice is moving
const breaksIce = (ship) => TUNE.ice.breakers.includes(ship.kind);
const order = makeOrder();

// care: share of a proper berth this keeper gives to rocks. turning: how well they judge how slowly a ship comes round.
export function createPilot(field, { care = 1, turning = 1 } = {}) {
  const known = new Set(), hulls = new Map(), routes = new Map(), depth = new Map();
  let chart = null, shadow = null;

  // Distance from every cell to one hazard, worked out once.
  const cellsTo = (hz) => {
    let d = depth.get(hz.id);
    if (!d) {
      d = new Float32Array(CELLS);
      for (let k = 0; k < CELLS; k++) d[k] = hazardDist(hz, cx(k), cy(k));
      depth.set(hz.id, d);
    }
    return d;
  };

  const pilot = {
    get chart() { return chart; },
    knows: (id) => known.has(id),
    // Mark hazards as known. The chart is only drawn again when something is new.
    learn(ids) {
      let fresh = !chart;
      for (const id of ids) if (!known.has(id)) { known.add(id); fresh = true; }
      if (!fresh) return;
      chart = createChart(field, (hz) => known.has(hz.id));
      routes.clear();
    },
    hullOf(who) {
      let h = hulls.get(who.kind);
      if (!h) hulls.set(who.kind, (h = makeHull(SHIP_TYPES[who.kind])));
      return h;
    },
    foretell, plot, route, left, ahead,
  };

  // Length of the way home from every cell, over open water, preferring plenty of room and staying where the lamp can reach.
  function route(goal, hull, state) {
    const tight = hull.beam / 2 + 1, room = tight + care * (2.5 + 0.28 * hull.radius), key = `${goal.id}|${room.toFixed(1)}`;
    let R = routes.get(key);
    if (R) return R;
    const cost = new Float32Array(CELLS), way = new Float32Array(CELLS).fill(Infinity), next = new Int32Array(CELLS).fill(-1);
    if (!shadow) shadow = Uint8Array.from({ length: CELLS }, (_, k) => (field.inShadow(cx(k), cy(k)) ? 1 : 0));
    const clearance = new Float32Array(CELLS).fill(60), sand = new Float32Array(CELLS).fill(60);
    for (const hz of field.hazards) {
      if (!known.has(hz.id)) continue;
      const d = cellsTo(hz), into = hz.kind === 'shoal' ? sand : clearance;
      for (let k = 0; k < CELLS; k++) if (d[k] < into[k]) into[k] = d[k];
    }
    for (let k = 0; k < CELLS; k++) {
      const x = cx(k), y = cy(k), c = clearance[k];
      let v = c < tight ? Infinity : 1;
      if (c < room) v += 3 * ((room - c) / (room - tight)) ** 2;
      if (hull.draught >= 1 && sand[k] < 2) v += 6;
      if (shadow[k]) v += 0.7;
      if (Math.hypot(x, y) > state.lamp.reach) v += 0.25;
      for (const c2 of state.whirls) { const d = Math.hypot(x - c2.x, y - c2.y) / c2.r; if (d < 0.6) v = Infinity; else if (d < 1.15) v += 3 * (1.15 - d); }
      cost[k] = v;
    }
    const open = heap();
    let near = -1, best = Infinity;
    for (let k = 0; k < CELLS; k++) {
      const d = Math.hypot(cx(k) - goal.x, cy(k) - goal.y);
      if (cost[k] === Infinity) continue;
      if (d < best) { best = d; near = k; }
      if (d < goal.r) { way[k] = d; open.push(d, k); }
    }
    if (!open.size && near >= 0) { way[near] = best; open.push(best, near); }
    while (open.size) {
      const k = open.pop(), i = k % NX, j = (k / NX) | 0, here = way[k];
      for (const [di, dj, l] of AROUND) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= NX || nj >= NY) continue;
        const n = nj * NX + ni, c = here + CELL * l * 0.5 * (cost[k] + cost[n]);
        if (c < way[n]) { way[n] = c; next[n] = k; open.push(c, n); }
      }
    }
    R = { goal, way, next, tight };
    routes.set(key, R);
    return R;
  }

  // The best cell to join a route from (x, y).
  function join(R, x, y) {
    const i = Math.floor((x - GX) / CELL), j = Math.floor((y - GY) / CELL);
    let best = -1, d = Infinity;
    for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) {
      const p = i + a, q = j + b;
      if (p < 0 || q < 0 || p >= NX || q >= NY) continue;
      const k = q * NX + p, c = R.way[k] + 1.3 * Math.hypot(cx(k) - x, cy(k) - y);
      if (c < d) { d = c; best = k; }
    }
    join.far = d;
    return best;
  }
  function left(R, x, y) { join(R, x, y); return join.far; }

  // The furthest point of the way home that can be seen from here in a straight line.
  const sight = { x: 0, y: 0 };
  function ahead(R, x, y) {
    const { goal } = R;
    sight.x = goal.x; sight.y = goal.y;
    if (Math.hypot(goal.x - x, goal.y - y) < 34 && chart.clear(x, y, goal.x, goal.y, R.tight)) return sight;
    let k = join(R, x, y);
    if (k < 0 || R.way[k] === Infinity) return sight;
    sight.x = cx(k); sight.y = cy(k);
    for (let hop = 1; hop <= 8 && R.next[k] >= 0; hop++) {
      k = R.next[k];
      if (hop % 2 && hop > 1) continue;
      if (!chart.clear(x, y, cx(k), cy(k), R.tight + 0.4)) break;
      sight.x = cx(k); sight.y = cy(k);
    }
    return sight;
  }

  // What will become of her if she is left alone, as far as anyone can tell by looking:
  // hit: seconds until she strikes something, and what. home: seconds until she is in sight of her harbour with a clear run in.
  // road: seconds until the glow she follows runs out or goes dark. track: where she will be, every LOOK seconds.
  function foretell(ship, state, drift = STILL) {
    const hull = pilot.hullOf(ship), v = Math.max(ship.speed, hull.cruise * 0.6), home = havenOf(state, ship.to), dead = state.t - state.glowLife;
    const K = ship.stroke ? state.strokes.find((k) => k.id === ship.stroke) : null, pts = K ? K.pts : null;
    const out = { hit: Infinity, what: null, sand: false, home: Infinity, road: 0, track: new Float32Array(LOOKS * 2), n: 0 };
    let { x, y, heading: h } = ship, on = !!K && pts.length > 1, s = ship.s, j = 0, hold = on ? 5 : ship.mode === 'hold' ? 2.5 : 0;
    const err = wrapAngle(h - headingOf(home.x - x, home.y - y)), lean = !on && ship.mode === 'approach' && Math.abs(err) < 0.2 ? err : 0;
    const tough = ship.kind === 'lifeboat', floes = on && !breaksIce(ship) ? state.ice : NONE; // finding her own way, she minds the ice herself
    for (let i = 0; i < LOOKS; i++) {
      const when = (i + 1) * LOOK;
      if (on) {
        s += v * LOOK;
        while (j < pts.length - 1 && pts[j + 1].d <= s) j++;
        const p = pts[j];
        if (s > pts[pts.length - 1].d || p.t < dead + when) on = false;
        else {
          if (Math.hypot(p.x - x, p.y - y) > 0.5) h = headingOf(p.x - x, p.y - y);
          x = p.x; y = p.y;
          out.road = when;
        }
      }
      if (!on) {
        if (hold > 0) hold -= LOOK;
        else h = wrapAngle(h + clamp(wrapAngle(headingOf(home.x - x, home.y - y) + lean - h), -hull.turn * LOOK, hull.turn * LOOK));
        x += Math.sin(h) * v * LOOK;
        y += Math.cos(h) * v * LOOK;
      }
      out.track[i * 2] = x; out.track[i * 2 + 1] = y;
      out.n = i + 1;
      if (home.id === 'sea' ? y > home.y - 6 : Math.hypot(home.x - x, home.y - y) < home.r + 10 && chart.clear(x, y, home.x, home.y, 1)) { out.home = when; break; }
      if (on && floes.some((f) => !f.broken && Math.hypot(f.x + drift.x * when - x, f.y + drift.y * when - y) < f.r + hull.beam / 2 + 1)) { out.hit = when; break; }
      if (tough) continue;
      const bx = x + Math.sin(h) * hull.half, by = y + Math.cos(h) * hull.half;
      if (chart.solid(bx, by) < hull.beam / 2 + 0.5) {
        const t = chart.touching(bx, by, hull.beam / 2 + 2);
        out.hit = when; out.what = t && t.hazard;
        break;
      }
      if (hull.draught >= 1 && chart.shoal(bx, by) < 0) { out.hit = when; out.sand = true; break; }
    }
    return out;
  }

  // A line for her to follow: she is steered home by the same helm as the real ship, once for every way of beginning, and the
  // best of those runs is the line. others: [{ ship, track, n, led }], from foretell. Returns [{x, y}], or null.
  function plot(who, hull, R, state, others = [], length = 90, drift = STILL) {
    const eager = turning < 1 ? { ...hull, turn: hull.turn / turning, radius: hull.radius * turning } : hull;
    let best = null, least = Infinity;
    for (const [put, time] of OPENINGS) {
      const run = sail(who, eager, R, state, others, length, put, time, drift);
      if (run.cost < least) { least = run.cost; best = run; }
    }
    return best && best.pts.length > 3 ? best.pts : null;
  }

  const body = { x: 0, y: 0, heading: 0, speed: 0, rate: 0 };
  function sail(who, hull, R, state, others, length, put, time, drift) {
    body.x = who.x; body.y = who.y; body.heading = who.heading; body.speed = who.speed; body.rate = who.rate || 0;
    const berth = () => Math.min(chart.solid(body.x, body.y), chart.solid(body.x + Math.sin(body.heading) * hull.half, body.y + Math.cos(body.heading) * hull.half));
    const pts = [{ x: body.x, y: body.y }], room = R.tight + care * (1.5 + 0.2 * hull.radius);
    // How near to rock the line may go: a little more than would touch, but she may be lying closer than that already.
    const lies = berth(), touch = who.kind ? hull.beam / 2 : TUNE.finale.clear, hard = Math.min(clamp(lies - 0.4, touch, touch + 0.6), lies - 0.1);
    const breaks = breaksIce(who), beast = who.kind ? state.creature : null; // the creature itself has no kind
    let cost = 0, gone = 0, mark = null;
    for (let i = 0; i < RUNS && gone < length; i++) {
      const when = i * RUN;
      if (when < time) { order.rate = put * hull.turn; order.ease = put ? 0.7 : 1; }
      else {
        if (!mark || i % 2 === 0) mark = ahead(R, body.x, body.y);
        if (steerAt(body, hull, mark.x, mark.y, order) > 1.6) steerTo(body, hull, headingOf(mark.x - body.x, mark.y - body.y), order);
      }
      move(body, hull, order.rate, hull.cruise * order.ease, RUN);
      const { x, y } = body, step = body.speed * RUN;
      gone += step;
      cost += step;
      pts.push({ x, y });
      const bx = x + Math.sin(body.heading) * hull.half, by = y + Math.cos(body.heading) * hull.half, c = berth();
      if (c < hard) { cost += 4000 - 60 * i; pts.length = Math.max(1, pts.length - 5); break; } // wrecked: better late than soon
      if (c < room) cost += 3.5 * ((room - c) / room) ** 2 * step;
      if (hull.draught >= 1 && chart.shoal(bx, by) < 1) cost += 12;
      if (field.inShadow(x, y)) cost += (gone < 12 ? 12 : 1.2) * step; // a line may cross a shadow, but it has to begin in the light
      if (Math.hypot(x, y) > state.lamp.reach) cost += 4 * step; // no glow can be laid out there, so come in to the light first
      for (const o of others) {
        if (o.ship === who) continue;
        const q = Math.min(o.n - 1, Math.round(when / LOOK)), safe = (hull.len + o.ship.len) / 2 + 5;
        if (q < 0) continue;
        const d = Math.hypot(o.track[q * 2] - x, o.track[q * 2 + 1] - y);
        if (d < safe) cost += 22 * (1 - d / safe) * step;
        else if (!o.led && o.ship.to !== who.to && d < 13) cost += 1.5 * step; // glow this close would lead her astray
      }
      if (beast && beast.depth < 0.9) { const d = Math.hypot(beast.x - x, beast.y - y); if (d < 42) cost += 0.9 * (1 - d / 42) * step; }
      for (const f of state.ice) if (!breaks && !f.broken && Math.hypot(f.x + drift.x * when - x, f.y + drift.y * when - y) < f.r + hull.beam / 2 + 2.5) cost += 9 * step;
      for (const f of state.whirls) { const d = Math.hypot(f.x - x, f.y - y) / f.r; if (d < 1) cost += 6 * (1 - d) * step; }
      if (Math.hypot(R.goal.x - x, R.goal.y - y) < Math.max(2.5, R.goal.r * 0.6)) return { pts, cost };
    }
    const more = left(R, body.x, body.y);
    return { pts, cost: cost + (more < 1e6 ? more : 900) };
  }

  return pilot;
}

// ---- where they want to go -------------------------------------------------------------------------

const ROCK = { id: 'rock', x: LANDING.x, y: LANDING.y, r: LANDING.r };
const SEA = { id: 'sea', x: 0, y: 194, r: 24 };

export function havenOf(state, id) {
  if (id === 'rock') return ROCK;
  return (state.night.havens || []).find((h) => h.id === id) || (id === 'sea' ? SEA : ROCK);
}

// Every place a lifeboat may put in.
export const sheltersOf = (state) => [ROCK, ...(state.night.havens || []).filter((h) => h.id !== 'sea')];
