// Ships: how they arrive, how a captain decides where to go, and how they come home.
import { clamp, clamp01, damp, hash2, headingOf, lerp, wrapAngle } from '../core/math.js';
import { SHIP_TYPES } from '../content/shiptypes.js';
import { NAMES, CARGOES, PORTS } from '../content/names.js';
import { TUNE } from './tune.js';
import { makeHull, makeOrder, move, steerAt, steerTo } from './helm.js';
import { endBearing, finished, nearestGlow, steerAlong } from './follow.js';
import { giveWay, notice, seesHarbour, steerClear, traffic } from './lookout.js';
import { foresee } from './foresee.js';
import { driftAt, windOn } from './weather.js';
import { stepStruck, stepAground, stepSinking } from './trouble.js';
import { rowBoat } from './boats.js';

const N = TUNE.night, F = TUNE.follow, C = TUNE.crew;
const order = makeOrder();
const push = { x: 0, y: 0 };

export const isUnderWay = (s) => s.mode === 'approach' || s.mode === 'follow' || s.mode === 'hold';
export const isAfloat = (s) => s.mode !== 'home' && s.mode !== 'gone' && s.mode !== 'sinking';

// ---- arriving ------------------------------------------------------------------------------------

// The night's arrivals in order, each with its place in the ledger.
export function makeRegister(w) {
  const { night, state } = w, r = w.rolls.crew;
  const list = (night.arrivals || []).map((a) => ({ ...a, t: a.t ?? 0 })).sort((p, q) => p.t - q.t);
  w.due = list.map((a, i) => {
    const kind = SHIP_TYPES[a.kind] ? a.kind : 'smack', T = SHIP_TYPES[kind];
    const souls = r.int(T.souls[0], T.souls[1]), name = r.pick(NAMES[kind] || NAMES.brig), cargo = r.pick(CARGOES[kind] || ['ballast']), port = r.pick(PORTS);
    const due = { ...a, kind, no: i, id: `s${i}`, souls: a.souls ?? souls, name: a.name ?? name, cargo: a.cargo ?? cargo, port: a.port ?? port, wait: 0 };
    due.ghost = !!T.ghost;
    due.haven = w.havenFor(a.to, a.from);
    due.to = due.haven.id;
    return due;
  });
  w.nextDue = 0;
  if (!night.endless) for (const a of w.due) enrol(w, a);
}

function enrol(w, a) {
  if (a.ghost) return; // she is not expected
  a.row = { id: a.id, name: a.name, kind: a.kind, from: a.port, to: a.to, souls: a.souls, cargo: a.cargo, outcome: null, t: a.t };
  w.state.ledger.push(a.row);
  w.state.tally.due++;
}

export function admitShips(w, dt) {
  const { state } = w;
  while (w.nextDue < w.due.length && w.due[w.nextDue].t <= state.t) w.waiting.push(w.due[w.nextDue++]);
  for (let i = 0; i < w.waiting.length; i++) {
    const a = w.waiting[i], [x, y] = a.from;
    a.wait += dt;
    const crowded = state.ships.some((s) => isAfloat(s) && Math.hypot(s.x - x, s.y - y) < N.crowd);
    if (crowded && a.wait < N.crowdWait) continue;
    w.waiting.splice(i--, 1);
    if (w.night.endless) enrol(w, a);
    enter(w, a, x, y);
  }
}

function enter(w, a, x, y) {
  const heading = headingOf(a.haven.x - x, a.haven.y - y);
  const ship = makeShip(w, a, x, y, heading);
  w.emit(ship.ghost ? 'ghost:appear' : 'ship:enter', { id: ship.id });
  w.count(ship.ghost ? 'ghost' : 'enter');
}

// a: { id, no, kind, name, cargo, souls, to, haven, mail, row }
export function makeShip(w, a, x, y, heading) {
  const T = SHIP_TYPES[a.kind], extra = a.kind === 'smack' || a.kind === 'cutter' ? w.load.hull : 0;
  const hull = makeHull(T, w.rules.speed);
  const ship = {
    id: a.id, kind: a.kind, name: a.name, cargo: a.cargo, souls: a.souls, to: a.to,
    x, y, heading, speed: hull.cruise * 0.8, rate: 0, len: T.len, beam: T.beam, mast: T.mast,
    mode: 'approach', stroke: null, s: 0,
    hull: T.hull + extra, hullMax: T.hull + extra, lit: 0, danger: 0, hail: 0,
    dark: !!T.dark, ghost: !!T.ghost, mail: !!a.mail, sink: 0, fade: 0, wake: [], heel: 0, cold: 0,
  };
  // Private to the simulation, and kept off the public list of fields.
  Object.defineProperty(ship, 'ai', {
    value: {
      no: a.no, hull, haven: a.haven, row: a.row || null, from: { x, y },
      s: 0, course: heading,              // place on the stroke she follows, and the way it goes there
      want: heading, holdTo: heading, timer: 0, side: 0, limit: Infinity,
      error: (hash2(a.no, 77, w.seed) * 2 - 1) * C.error,
      known: [], struck: [], spent: [], hers: false, homing: false, cleared: false, // rocks in sight, rocks she has touched, roads not to take again; hers: this road was not drawn for somebody else
      look: hash2(a.no, 5, w.seed) * C.look, wakeAt: 0,
      px: 0, py: 0, grace: 0, met: null, wary: 0, waits: false, yields: null, thrown: 0, hole: 0, slow: 1, astern: 0, away: null, // met: the ship she last ran into; yields: one she is turning aside for
      track: new Float32Array(72), tracked: 0, blow: Infinity, sandy: false, linger: 0, warned: false, // the forecast, see foresee.js
      launched: false,
    },
  });
  w.state.ships.push(ship);
  return ship;
}

// ---- glow ----------------------------------------------------------------------------------------

// She takes a stroke for her road. s: how far along it she joins. same: it only carries on the road she was already on.
export function followStroke(w, ship, K, s, same = false) {
  letGo(w, ship);
  ship.stroke = K.id;
  ship.ai.s = s;
  ship.ai.hers = !K.for || K.for === ship.id; // a line nobody was hailed for is meant for whoever comes along
  ship.s = Math.max(0, s);
  if (!K.claimed.includes(ship.id)) K.claimed.push(ship.id);
  if (!isUnderWay(ship)) return;
  ship.mode = 'follow';
  if (!same) w.emit('ship:follow', { id: ship.id });
}

export function letGo(w, ship) {
  const K = w.strokeById.get(ship.stroke);
  if (K) { const i = K.claimed.indexOf(ship.id); if (i >= 0) K.claimed.splice(i, 1); }
  ship.stroke = null;
  ship.s = 0;
}

// She has lost her road: keep on as she was going for a while, then think again.
function loseGlow(w, ship, heading) {
  const a = ship.ai;
  letGo(w, ship);
  ship.mode = 'hold';
  a.timer = F.hold;
  a.holdTo = heading;
  a.want = heading;
  w.emit('ship:lose', { id: ship.id });
  // Worth a word to a new keeper only when it was her own road, it has run out at sea, and another is not being drawn for her already.
  if (a.hers && w.brush.owner !== ship && Math.hypot(a.haven.x - ship.x, a.haven.y - ship.y) > a.haven.r + C.lights) w.count('lose');
}

// After any stop: back to the glow if it still shines, else find her own way.
export function resume(w, ship) {
  const K = w.strokeById.get(ship.stroke);
  if (K && K.pts.length) { ship.mode = 'follow'; return; }
  letGo(w, ship);
  ship.mode = 'approach';
  ship.ai.look = 0;
}

// ---- every step ----------------------------------------------------------------------------------

const MODES = {
  approach: sail, follow: sail, hold: sail, hove: stepHove, struck: stepStruck, aground: stepAground, sinking: stepSinking, home: stepHome, gone() {},
};

export function stepShips(w, dt) {
  const { ships } = w.state;
  for (let i = 0; i < ships.length; i++) { // boats put off while we go round: they are appended, and wait for the next step
    const ship = ships[i], a = ship.ai;
    a.look -= dt;
    if (a.look <= 0) { a.look += C.look; lookAround(w, ship); }
    a.grace = Math.max(0, a.grace - dt);
    if (a.met && (a.wary -= dt) <= 0) a.met = null;
    a.thrown = Math.max(0, a.thrown - dt);
    MODES[ship.mode](w, ship, dt);
    carry(w, ship, dt);
    appearance(w, ship, dt);
  }
  for (let i = ships.length - 1; i >= 0; i--) if (ships[i].mode === 'gone') ships.splice(i, 1);
}

// Ten times a second: rocks, glow, harbour lights, the ship ahead, and what is about to go wrong.
function lookAround(w, ship) {
  const a = ship.ai;
  if (isUnderWay(ship)) {
    if (ship.kind === 'lifeboat') rowBoat(w, ship);
    else {
      notice(w, ship);
      const home = a.haven, far = Math.hypot(home.x - ship.x, home.y - ship.y);
      const beyond = ship.mode === 'follow' ? F.turnIn : C.lights;
      a.homing = seesHarbour(w, ship, home, beyond) && Math.cos(headingOf(home.x - ship.x, home.y - ship.y) - ship.heading) > (ship.mode === 'follow' ? -0.2 : -2);
      if (a.homing && ship.mode === 'follow') { letGo(w, ship); ship.mode = 'approach'; }
      else if (ship.mode !== 'follow' && !a.homing) pickUp(w, ship, F.pick + ship.beam / 2, F.pickOnward, ship.heading);
      if (ship.mode !== 'follow') a.want = chooseCourse(w, ship, far);
    }
    a.limit = traffic(w, ship);
  }
  foresee(w, ship);
}

export function pickUp(w, ship, range, onward, heading, same = false) {
  const bow = ship.len / 4;
  const g = nearestGlow(w.state.strokes, ship.x + Math.sin(ship.heading) * bow, ship.y + Math.cos(ship.heading) * bow, range, onward, heading, ship.ai.spent);
  if (!g) return false;
  followStroke(w, ship, g.stroke, g.s, same);
  return true;
}

// The stroke that carries this one on: the same line beyond a rock's shadow, or a later one begun close to where it ended.
function onwardFrom(w, K) {
  const next = K.next && w.strokeById.get(K.next);
  if (next && next.pts.length > 1) return next;
  const e = K.pts[K.pts.length - 1];
  return w.state.strokes.find((Q) => Q !== K && Q.pts.length > 1 && Q.pts[0].t > e.t && Math.hypot(Q.pts[0].x - e.x, Q.pts[0].y - e.y) < F.pick);
}

// Dead reckoning: straight for the harbour, a little wrong, round whatever she can see.
function chooseCourse(w, ship, far) {
  const a = ship.ai, home = a.haven;
  let want = a.holdTo, goal = Infinity;
  const fire = a.homing ? null : w.falseLight(ship);
  if (fire) { want = headingOf(fire.x - ship.x, fire.y - ship.y); goal = Math.hypot(fire.x - ship.x, fire.y - ship.y); }
  else if (ship.mode === 'approach') {
    want = headingOf(home.x - ship.x, home.y - ship.y);
    if (a.homing) return want;
    want += a.error * clamp01((far - home.r) / C.errorFade);
    goal = far;
  }
  return steerClear(w, ship, giveWay(w, ship, want), goal);
}

function sail(w, ship, dt) {
  const a = ship.ai, hull = a.hull;
  if (a.astern > 0) return backOff(w, ship, dt);
  if (ship.mode === 'follow') {
    const K = w.strokeById.get(ship.stroke);
    const how = K ? steerAlong(ship, hull, K, a, order) : 'faded';
    if (how === 'on') ship.s = Math.max(0, a.s);
    else {
      const on = how === 'end' ? onwardFrom(w, K) : null;
      if (on) followStroke(w, ship, on, on.pts[0].d - Math.hypot(on.pts[0].x - ship.x, on.pts[0].y - ship.y), true);
      else if (how === 'faded' && pickUp(w, ship, F.pick + ship.beam / 2, F.pickOnward, ship.heading, true)) { /* another road was close by */ }
      else {
        // Glow that has run out leaves her on the course it was taking her; so does glow that has faded, unless she had yet to turn to it.
        const last = how === 'end' ? endBearing(K) : Math.abs(wrapAngle(a.course - ship.heading)) < 1.2 ? a.course : null;
        if (how === 'end' && !K.open) finished(a.spent, K.id);
        loseGlow(w, ship, last ?? ship.heading);
      }
      steerTo(ship, hull, a.want, order);
    }
  } else {
    if (ship.mode === 'hold' && (a.timer -= dt) <= 0) ship.mode = 'approach';
    const home = a.haven;
    if (a.homing && ship.mode === 'approach' && steerAt(ship, hull, home.x, home.y, order) > 1 + home.r / hull.radius) order.rate = 0; // the mouth is inside her turning circle: stand on, then come round
    else if (!a.homing || ship.mode === 'hold') steerTo(ship, hull, a.want, order);
  }
  move(ship, hull, order.rate, Math.min(paceOf(w, ship) * order.ease, a.limit), dt);
}

// The speed she would make on a straight course. On a lit road, or in sight of her harbour, she trusts it and goes full ahead.
export function paceOf(w, ship) {
  const a = ship.ai, sure = ship.mode === 'follow' || a.homing || ship.kind === 'lifeboat';
  return a.hull.cruise * windOn(w, ship) * a.slow * (sure ? 1 : lerp(C.wary, 1, w.daylight));
}

// Off a shoal the way she came.
function backOff(w, ship, dt) {
  const a = ship.ai;
  a.astern -= dt;
  move(ship, a.hull, 0, 0, dt);
  a.px = -Math.sin(ship.heading) * TUNE.trouble.refloat;
  a.py = -Math.cos(ship.heading) * TUNE.trouble.refloat;
  if (w.chart.shoal(ship.x + Math.sin(ship.heading) * a.hull.half, ship.y + Math.cos(ship.heading) * a.hull.half) > ship.beam / 2 + 2.5) a.astern = 0;
}

function stepHove(w, ship, dt) {
  const a = ship.ai;
  move(ship, a.hull, 0, 0, dt);
  if ((a.timer -= dt) <= 0) resume(w, ship);
}

// Everything that moves her whether she likes it or not: knocks, gusts, currents.
function carry(w, ship, dt) {
  const a = ship.ai;
  if (ship.mode === 'home') return;
  driftAt(w, ship, push);
  ship.x += (a.px + push.x) * dt;
  ship.y += (a.py + push.y) * dt;
  const f = Math.exp(-TUNE.trouble.knockFade * dt);
  a.px *= f; a.py *= f;
  ship.x = clamp(ship.x, -130, 130); // the open sea has no edge, but the chart does
  ship.y = clamp(ship.y, -50, 230);
}

function appearance(w, ship, dt) {
  const a = ship.ai, { lamp, t } = w.state, G = TUNE.danger;
  const dx = lamp.pool.x - ship.x, dy = lamp.pool.y - ship.y;
  const along = clamp(dx * Math.sin(ship.heading) + dy * Math.cos(ship.heading), -a.hull.half, a.hull.half);
  const ex = dx - Math.sin(ship.heading) * along, ey = dy - Math.cos(ship.heading) * along, reach = lamp.radius * TUNE.lamp.litShare + ship.beam / 2;
  ship.lit = damp(ship.lit, ex * ex + ey * ey < reach * reach && !lamp.blocked ? 1 : 0, 7, dt);
  ship.hail = Math.max(0, ship.hail - 0.8 * dt);
  ship.heel = damp(ship.heel, clamp(ship.rate / TUNE.helm.heel, -1, 1), 3, dt);
  if (ship.mode !== 'home' && ship.mode !== 'gone') ship.fade = Math.min(1, ship.fade + dt / N.fadeIn);

  // Danger rises quickly, falls slowly, and outlasts its cause a little, so it never flickers.
  const now = isUnderWay(ship) || ship.mode === 'hove' ? clamp01((G.from - a.blow) / (G.from - G.full)) : 0;
  a.linger = now > 0 ? G.linger : Math.max(0, a.linger - dt);
  const level = now > 0 ? now * (a.sandy ? G.shoal : 1) : a.linger > 0 && isUnderWay(ship) ? ship.danger : 0;
  ship.danger = damp(ship.danger, level, level > ship.danger ? G.rise : G.fall, dt);
  if (ship.danger > G.call && !a.warned) { a.warned = true; w.emit('ship:danger', { id: ship.id }); }
  else if (ship.danger < G.call / 3) a.warned = false;

  if (t >= a.wakeAt && ship.mode !== 'gone') {
    a.wakeAt = t + 0.3;
    const p = ship.wake.length >= 40 ? ship.wake.shift() : {};
    p.x = ship.x - Math.sin(ship.heading) * ship.len * 0.5;
    p.y = ship.y - Math.cos(ship.heading) * ship.len * 0.5;
    p.t = t;
    ship.wake.push(p);
  }
}

// ---- coming home ---------------------------------------------------------------------------------

export function checkHome(w) {
  for (const ship of w.state.ships) {
    if (!isUnderWay(ship) && ship.mode !== 'hove') continue;
    if (ship.kind === 'lifeboat') continue;
    const a = ship.ai, bx = ship.x + Math.sin(ship.heading) * a.hull.half, by = ship.y + Math.cos(ship.heading) * a.hull.half;
    const inside = (h) => Math.min(Math.hypot(h.x - ship.x, h.y - ship.y), Math.hypot(h.x - bx, h.y - by)) < h.r;
    let port = null, near = false;
    for (const h of w.havens) {
      if (h === a.haven) { if (inside(h) || (h.id === 'sea' && ship.y > h.y)) port = h; continue; }
      if (h.id === 'sea') continue;
      if (Math.hypot(h.x - ship.x, h.y - ship.y) < h.r + 10) near = true;
      // Another harbour takes her in only if the glow leads her there. An outbound ship must first have left the one she sailed from.
      if (inside(h) && ship.mode !== 'approach' && (a.haven.id !== 'sea' || a.cleared)) port = h;
    }
    if (!near) a.cleared = true;
    if (port) bringIn(w, ship, port);
  }
}

function bringIn(w, ship, haven) {
  const { tally } = w.state, a = ship.ai, own = haven === a.haven;
  letGo(w, ship);
  ship.mode = 'home';
  a.haven = haven;
  a.away = null;
  if (w.over) return;
  if (ship.ghost) { w.emit('ghost:home', { id: ship.id }); return; }
  tally.home++;
  if (own) tally.ownPort++;
  tally.soulsHome += ship.souls;
  settle(w, a.row, own ? 'home' : 'diverted');
  w.emit('ship:home', { id: ship.id, haven: haven.id, own, souls: ship.souls });
  w.count('home');
}

export function settle(w, row, outcome) {
  if (!row || row.outcome) return;
  row.outcome = outcome;
  row.t = w.state.t;
}

function stepHome(w, ship, dt) {
  const { haven, hull } = ship.ai;
  steerTo(ship, hull, haven.face ?? 0, order);
  move(ship, hull, order.rate, hull.cruise * 0.6, dt);
  ship.fade = Math.max(0, ship.fade - dt / N.fadeOut);
  if (ship.fade === 0) ship.mode = 'gone';
}
