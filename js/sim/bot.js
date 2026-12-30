// Keepers made of rules, to play the title screen and to balance the nights. They have one hand on one lever like everyone else:
// they see what can be seen from the gallery, take time to notice it, move the light no faster than a hand can, and draw the way
// a hand draws. skill 0 has fallen asleep. About 0.5 is somebody's first evening, a little distracted. 1 has kept a light for years.
import { TALL, hazardDist } from '../core/field.js';
import { TAU, clamp, clamp01, headingOf, lerp, noise2, rng, wrapAngle } from '../core/math.js';
import { TUNE } from './tune.js';
import { createPilot, havenOf, sheltersOf } from './plan.js';
import { makeBeastHull } from './creature.js';

const AFLOAT = { approach: true, follow: true, hold: true, hove: true, struck: true, aground: true };
const SELF = { approach: true, hold: true };                  // finding her own way
const DRAIN = TUNE.lamp.drain;

// hand: { swing, drag } for a slower one than its skill would give it, where somebody is watching.
export function createBot({ skill = 1, seed = 1, hand = null } = {}) {
  if (!(skill > 0)) return { think: () => ({ aimX: 0, aimY: 0, burn: false, horn: false, rocket: false, idle: true }) };

  const dull = (1 - skill) / 0.5, mix = (good, poor) => lerp(good, poor, dull), dice = rng(Math.imul(seed + 1, 7919));
  const P = {
    react: mix(0.2, 0.8),                    // time between seeing a thing and doing something about it
    swing: Math.max(40, mix(260, 110)),      // how fast the pointer travels
    drag: Math.max(20, mix(105, 45)),        // and how fast it draws
    shake: mix(0.4, 2.4),                    // how far the drawn line strays
    hands: skill >= 0.95 ? 99 : Math.max(1, Math.round(2 + (skill - 0.5) * 8)), // ships they can keep in mind
    eye: clamp01(1 - 0.35 * dull),           // share of the low rocks they spot before the lamp shows them
    horizon: Math.max(5, mix(24, 9)),        // how many seconds ahead they think
    reach: mix(0.86, 0.6),                   // how much of the glow's life they use in one line
    wits: skill >= 0.7,                      // sees ships about to meet, minds the pressure, draws the creature off
    care: Math.max(0.3, mix(1, 0.55)), turning: Math.max(0.4, mix(1, 0.6)),
    ...hand,
  };

  let mem = null;
  const begin = (state) => {
    mem = {
      field: state.field, pilot: createPilot(state.field, P), notes: new Map(), mine: [],
      hand: { x: 0, y: 70 }, floe: null, drift: { x: 0, y: 0 }, job: null, wait: P.react, look: 0, alarm: 0, decoy: 0, led: 0, turn: false,
      luck: new Map(state.field.hazards.map((h) => [h.id, dice() < P.eye])),
    };
  };

  function think(state, dt) {
    if (!mem || mem.field !== state.field) begin(state);
    const out = { aimX: 0, aimY: 0, burn: false, horn: false, rocket: false, idle: false };
    if (state.done) return { ...out, idle: true };
    mem.wait -= dt;
    if ((mem.look -= dt) <= 0) { mem.look = 0.1; watch(state); signals(state, out); }
    const idle = !mem.job || (mem.job.kind === 'search' && state.t > mem.job.check);
    if (idle && mem.wait <= 0) {
      const next = choose(state);
      if (next) mem.job = next; else if (mem.job) mem.job.check = state.t + 0.25; else mem.wait = 0.15;
    }
    if (mem.job) WORK[mem.job.kind](state, dt, out, mem.job);
    out.aimX = mem.hand.x;
    out.aimY = mem.hand.y;
    return out;
  }

  const finish = (pause = 1) => { mem.job = null; mem.wait = P.react * pause * dice.range(0.7, 1.3) + (dice.chance(0.12 * dull) ? dice.range(0.5, 1.5) : 0); };

  // ---- noticing ----------------------------------------------------------------------------------

  const near = (o, x, y) => Math.hypot(o.x - x, o.y - y);
  const visible = (ship, state) => (ship.ghost ? ship.lit < 0.35 : !ship.dark || ship.lit > 0.25 || state.rockets.active > 0 || state.weather.lightning > 0.25) && ship.fade > 0.3;

  function watch(state) {
    const { pilot, notes } = mem, t = state.t;
    // The ice all goes one way: following one floe with the eye for a second or two tells how fast.
    const f = state.ice[0], was = mem.floe;
    if (f && was && was.id === f.id) { if (t - was.t > 1.5) { mem.drift = { x: (f.x - was.x) / (t - was.t), y: (f.y - was.y) / (t - was.t) }; mem.floe = null; } } else mem.floe = f ? { id: f.id, x: f.x, y: f.y, t } : null;
    pilot.learn(state.field.hazards.filter((h) => TALL[h.kind] || mem.luck.get(h.id) || state.seen[h.id] > 0.5).map((h) => h.id));
    for (const ship of state.ships) {
      if (!visible(ship, state)) continue;
      let n = notes.get(ship.id);
      if (!n) notes.set(ship.id, (n = { first: t, again: 0, view: {} }));
      n.seen = t;
      const v = n.view;
      v.id = ship.id; v.kind = ship.kind; v.to = ship.to; v.len = ship.len; v.mode = ship.mode; v.stroke = ship.stroke; v.s = ship.s;
      v.x = ship.x; v.y = ship.y; v.heading = ship.heading; v.speed = ship.speed; v.rate = ship.rate; v.danger = ship.danger; v.cold = ship.cold;
      v.dark = ship.dark; v.ghost = ship.ghost;
    }
    for (const [id, n] of notes) {
      const v = n.view, gone = t - n.seen;
      if (gone < 0.05) continue;
      if (gone > 6 || !AFLOAT[v.mode]) { notes.delete(id); continue; }
      v.x += Math.sin(v.heading) * v.speed * 0.1; // out of sight: suppose she stands on
      v.y += Math.cos(v.heading) * v.speed * 0.1;
    }
  }

  // The horn and the rockets need no pointer.
  function signals(state, out) {
    const { horn, rockets } = state, { notes, job } = mem;
    let scared = 0, blind = 0;
    for (const n of notes.values()) {
      const v = n.view;
      if (v.danger > 0.62 && (SELF[v.mode] || v.mode === 'follow') && !(job && job.id === v.id && job.kind === 'draw')) scared++;
      if (v.danger > 0.3 && SELF[v.mode]) blind++;
    }
    const beast = state.creature, hunted = P.wits && beast && beast.depth < 0.6 && beast.mode === 'follow' && [...notes.values()].some((n) => !n.view.ghost && near(n.view, beast.x + Math.sin(beast.heading) * 10, beast.y + Math.cos(beast.heading) * 10) < 13);
    mem.alarm = scared || hunted ? mem.alarm + 0.1 : 0;
    if (mem.alarm > P.react && horn.ready) { out.horn = true; mem.alarm = 0; return; }
    if (rockets.left > 0 && !rockets.active && (blind > 1 || (scared && mem.alarm > P.react && horn.cool > 0.2))) out.rocket = true;
  }

  // ---- deciding ----------------------------------------------------------------------------------

  // What most needs doing. Everything is weighed in seconds: how long it can still be left.
  function choose(state) {
    if (state.finale) return lead(state);
    const { pilot, notes } = mem, L = state.lamp, t = state.t;
    const fleet = [];
    for (const [id, n] of notes) {
      const v = n.view;
      if (t - n.first < P.react * 1.4 || !AFLOAT[v.mode]) continue;
      fleet.push({ id, n, ship: v, f: v.kind === 'lifeboat' ? null : pilot.foretell(v, state, P.wits ? mem.drift : undefined), led: v.mode === 'follow', meet: Infinity });
    }
    if (P.wits) meetings(fleet, state);
    const mine = attend(fleet);

    let job = null, least = P.wits ? lerp(3, 15, L.pressure) : 12;
    const offer = (when, make) => { if (when < least) { const j = make(); if (j) { least = when; job = j; } } };
    for (const e of mine) {
      const when = e.ship.kind === 'lifeboat' ? boatNeed(e, state) : shipNeed(e, state);
      const out = beyond(e.ship, L) || state.field.inShadow(e.ship.x, e.ship.y);
      if (!out && t > e.n.again && !L.starved && (L.pressure > 0.2 || (when < 3 && L.pressure > 0.08))) offer(when, () => ({ kind: 'draw', id: e.id, phase: 'go', fleet, urgent: when < 3 }));
      // Failing that, show her crew the rock and let them go round it: that costs nothing.
      else if (e.f && e.f.what && SELF[e.ship.mode] && skill > 0.55) offer(when + 1, () => showRock(e, state));
    }
    for (const g of state.wreckers) {
      if (g.lit < 0.4 || Math.hypot(g.x, g.y) > L.reach + 6) continue;
      const prey = fleet.some((e) => SELF[e.ship.mode] && e.ship.kind !== 'lifeboat' && near(e.ship, g.x, g.y) < 66);
      offer(prey ? 1.5 : 9, () => ({ kind: 'look', x: g.x, y: g.y, hold: 2.4, until: () => g.lit < 0.35 || g.fear >= 0.99 }));
    }
    if (P.wits && state.creature) offer(...drawOff(fleet, state));
    return job || (mem.job ? null : search(fleet, state));
  }

  // A keeper can only hold so many ships in mind. A ship ringing her bell takes the place of one that is doing well.
  function attend(fleet) {
    if (fleet.length <= P.hands) { mem.mine = fleet.map((e) => e.id); return fleet; }
    const kept = mem.mine.map((id) => fleet.find((e) => e.id === id)).filter((e) => e && !(e.f && e.f.home < 6));
    for (const e of fleet) if (kept.length < P.hands && !kept.includes(e)) kept.push(e);
    const loud = fleet.find((e) => e.ship.danger > 0.4 && !kept.includes(e));
    if (loud) {
      const calm = kept.findIndex((e) => e.ship.danger < 0.1);
      if (calm >= 0) kept[calm] = loud;
    }
    mem.mine = kept.map((e) => e.id);
    return kept;
  }

  // A ship a little outside the light can still be hailed from the edge of it. It takes a practised hand to think of it.
  const beyond = (ship, L) => Math.hypot(ship.x, ship.y) > L.reach + (P.wits ? 9 : 4);

  // Ships whose forecasts bring them together, or near enough: the further off it is, the less a forecast is to be trusted.
  function meetings(fleet, state) {
    const lost = (e) => beyond(e.ship, state.lamp) || e.n.again > state.t; // out of the light, or there was no line to be found for her
    for (let i = 0; i < fleet.length; i++) for (let j = i + 1; j < fleet.length; j++) {
      const a = fleet[i], b = fleet[j];
      if (!a.f || !b.f || a.ship.ghost || b.ship.ghost) continue;
      const span = (a.ship.len + b.ship.len) / 2 + 0.5, n = Math.min(a.f.n, b.f.n);
      if (Math.cos(a.ship.heading - b.ship.heading) > 0.6) continue; // one behind the other: they see to that themselves
      for (let k = 0; k < n; k++) {
        const when = (k + 1) * 0.4;
        if (Math.hypot(a.f.track[k * 2] - b.f.track[k * 2], a.f.track[k * 2 + 1] - b.f.track[k * 2 + 1]) > span + Math.min(6, 0.35 * when)) continue;
        const handier = mem.pilot.hullOf(a.ship).radius < mem.pilot.hullOf(b.ship).radius ? a : b, other = handier === a ? b : a;
        const one = lost(handier) && !lost(other) ? other : handier; // move the handier one, if she can be moved
        one.meet = Math.min(one.meet, when);
        break;
      }
    }
  }

  function shipNeed(e, state) {
    const { ship, f } = e, hull = mem.pilot.hullOf(ship);
    if (ship.mode === 'aground') return Infinity;
    const lag = 1 + 0.9 * hull.radius / hull.cruise + 0.6 * near(mem.hand, ship.x, ship.y) / P.swing; // to reach her, and for her to answer
    let when = Infinity;
    if (f.hit < P.horizon + (e.led ? f.road : 0)) when = f.hit - lag + (f.sand ? 3 : 0);
    if (e.meet < P.horizon) when = Math.min(when, e.meet - lag);
    if (when === Infinity && f.home === Infinity) when = e.led ? f.road + 5 : P.wits ? 11 : 7;
    if (ship.mode === 'struck') when = Math.min(when, 3);
    const mouth = havenOf(state, ship.to);
    if (state.wreckers.some((g) => g.lit > 0.4 && near(g, ship.x, ship.y) < 60) && SELF[ship.mode] && near(mouth, ship.x, ship.y) > 25) when = Math.min(when, 3);
    return when;
  }

  function boatNeed(e, state) {
    const { ship } = e, port = nearestShelter(ship, state);
    if (!port || near(port.goal, ship.x, ship.y) < port.goal.r + 16) return Infinity;
    const slack = (1 - ship.cold) * TUNE.boat.life - port.far / mem.pilot.hullOf(ship).cruise;
    if (slack < -4) return Infinity; // too far, and too cold
    const K = e.led && state.strokes.find((k) => k.id === ship.stroke), last = K && K.pts[K.pts.length - 1];
    const road = last ? Math.min(last.d - ship.s, (last.t + state.glowLife - state.t) * ship.speed) / Math.max(1, ship.speed) : 0;
    return Math.max(road - 1.5, Math.min(5, 2 + slack * 0.2));
  }

  function nearestShelter(ship, state) {
    const hull = mem.pilot.hullOf(ship);
    let best = null;
    for (const goal of sheltersOf(state)) {
      const R = mem.pilot.route(goal, hull, state), far = mem.pilot.left(R, ship.x, ship.y);
      if (far < 1e6 && (!best || far < best.far)) best = { goal, R, far };
    }
    return best;
  }

  function showRock(e, state) {
    const { ship, f } = e, hz = f.what, hull = mem.pilot.hullOf(ship);
    if (state.seen[hz.id] > 0.55) return null;
    if (f.hit * hull.cruise > TUNE.crew.range + 0.6 * hull.radius + 20) return null; // too soon: they would have forgotten it
    const k = Math.min(f.n - 1, Math.round(f.hit / 0.4)) * 2, spot = lightOn(hz, f.track[k], f.track[k + 1], state);
    return spot && { kind: 'look', ...spot, hold: 0.5, until: () => state.seen[hz.id] > 0.9 };
  }

  // Where to put the light so that it falls on a rock: on the part she is heading for, or if a stack is in the way, past the side of it.
  function lightOn(hz, x, y, state) {
    const { reach, radius } = state.lamp, wide = radius + TUNE.lamp.show - 1, b0 = Math.atan2(x, y), r0 = Math.hypot(x, y);
    for (let turn = 0; turn < 0.4; turn += 0.03) for (const b of turn ? [b0 - turn, b0 + turn] : [b0]) for (const near of [0, 7, 14]) {
      const r = Math.min(r0 - near, reach);
      if (r < 26) continue;
      const far = state.field.beamHit(b, r).dist;
      if (hazardDist(hz, Math.sin(b) * far, Math.cos(b) * far) < wide) return { x: Math.sin(b) * r, y: Math.cos(b) * r };
    }
    return null;
  }

  // The creature comes to any light, and shoulders aside whatever is in its way. So give it a light of its own.
  function drawOff(fleet, state) {
    const c = state.creature, t = state.t, L = state.lamp;
    if (c.depth > 0.85 || !['circle', 'follow'].includes(c.mode) || t < mem.decoy || L.starved || L.pressure < 0.3) return [Infinity];
    if (Math.hypot(c.x, c.y) > L.reach) return [Infinity];
    let when = Infinity;
    for (const { ship, f } of fleet) {
      if (!f || ship.ghost) continue;
      const d = near(ship, c.x, c.y), toward = Math.cos(headingOf(ship.x - c.x, ship.y - c.y) - c.heading);
      if (c.mode === 'follow' && d < 50 && toward > 0) when = Math.min(when, d / 5 - 1);
      else if (ship.mode === 'follow' && d < 48) when = Math.min(when, d / 6);
      else if (d < 30) when = Math.min(when, 4 + d / 6);
    }
    return [when, () => decoy(fleet, state)];
  }

  function decoy(fleet, state) {
    const c = state.creature, { chart } = mem.pilot;
    let best = null, most = -Infinity;
    for (let i = 0; i < 16; i++) {
      const h = (i / 16) * TAU, long = 82, turn = Math.abs(wrapAngle(h - c.heading));
      let room = 0;
      const pts = [];
      for (let s = 0; s <= long; s += 6) {
        // Leave along its own heading and bend round: it is long, and slow to turn.
        const u = clamp01(s / (14 + 16 * turn)), a = c.heading + wrapAngle(h - c.heading) * u * u * (3 - 2 * u);
        const p = pts.length ? pts[pts.length - 1] : { x: c.x, y: c.y }, q = pts.length ? { x: p.x + Math.sin(a) * 6, y: p.y + Math.cos(a) * 6 } : p;
        pts.push(q);
        if (Math.hypot(q.x, q.y) > state.lamp.reach || Math.hypot(q.x, q.y) < 25 || Math.abs(q.x) > 88 || state.field.inShadow(q.x, q.y) || chart.tall(q.x, q.y) < 7) room -= 12;
        for (const { ship, f } of fleet) {
          const k = f ? Math.min(f.n - 1, Math.round(s / TUNE.beast.speed / 0.4)) * 2 : 0;
          const d = f ? Math.hypot(f.track[k] - q.x, f.track[k + 1] - q.y) : near(ship, q.x, q.y);
          room -= d < 14 ? 30 : d < 45 ? 3 * (1 - d / 45) : 0;
        }
      }
      if (room - 2 * turn > most) { most = room - 2 * turn; best = pts; }
    }
    return most > -60 ? { kind: 'draw', beast: true, phase: 'go', line: best } : null;
  }

  // Nothing pressing: turn the light over the rocks ahead of anyone finding her own way, or over the dark parts of the sea.
  function search(fleet, state) {
    const { lamp } = state;
    if (!P.wits) {
      const e = fleet.find((q) => Math.hypot(q.ship.x, q.ship.y) < lamp.reach + 20);
      return e ? { kind: 'look', x: clamp(e.ship.x, -95, 95), y: e.ship.y - 6, hold: 0.3 } : null;
    }
    for (const e of fleet) {
      if (!e.f || !e.f.what || !SELF[e.ship.mode]) continue;
      const j = showRock(e, state);
      if (j) return j;
    }
    const side = lamp.bearing > 0 ? -1 : 1, pts = [];
    for (let i = 0; i <= 14; i++) {
      const b = side * lerp(-1.15, 1.15, i / 14), r = lamp.reach * (i % 2 ? 0.97 : 0.74);
      pts.push({ x: Math.sin(b) * r, y: Math.cos(b) * r });
    }
    return { kind: 'search', pts, check: state.t + 0.25 };
  }

  // Night 12: one vessel, very long. A gate at a time, wide of the corners, and then hold the light where the sea is.
  const beastHull = makeBeastHull(TUNE.finale.speed, TUNE.finale.turn, TUNE.finale.accel);
  const roadTo = (state) => {
    const { gate, gates } = state.finale, g = gates[gate];
    return mem.pilot.route({ id: `gate-${gate}`, x: g.x, y: g.y, r: 4 }, beastHull, state);
  };
  function lead(state) {
    const c = state.creature, F = state.finale, L = state.lamp, { pilot } = mem;
    if (!c || F.free) return null;
    if (F.gate >= F.gates.length) return { kind: 'beckon', x: F.exit.x, y: Math.min(F.exit.y, L.reach * 0.98) };
    if (!['rest', 'follow'].includes(c.mode) || state.t < mem.led - 2.5 - P.react || L.starved || L.pressure < 0.35) return null;
    if (mem.turn && c.mode === 'rest') { // it turns its head to the light, so show it the open water on the way
      mem.turn = false;
      const to = pilot.ahead(roadTo(state), c.x, c.y), h = headingOf(to.x - c.x, to.y - c.y);
      return { kind: 'look', x: c.x + Math.sin(h) * 14, y: c.y + Math.cos(h) * 14, hold: 3 };
    }
    return { kind: 'draw', beast: true, phase: 'go' };
  }

  // ---- doing -------------------------------------------------------------------------------------

  // Move the hand toward a point, as fast as a hand goes. Returns how far is left.
  function moveHand(x, y, pace, dt) {
    const { hand } = mem, dx = x - hand.x, dy = y - hand.y, d = Math.hypot(dx, dy), go = Math.min(d, pace * dt, 1 + d * (1 - Math.exp(-14 * dt)));
    if (d > 0) { hand.x += (dx / d) * go; hand.y += (dy / d) * go; }
    return d - go;
  }

  const WORK = {
    look(state, dt, out, job) {
      const left = moveHand(job.x, job.y, P.swing, dt);
      if (left < 2) job.hold -= dt;
      if (job.hold <= 0 || (job.until && job.until())) finish(0.6);
    },

    search(state, dt, out, job) {
      const p = job.pts[0];
      if (!p) return finish(0);
      if (moveHand(p.x, p.y, P.swing * 0.3, dt) < 2) job.pts.shift();
    },

    beckon(state, dt, out, job) {
      const L = state.lamp;
      if (moveHand(job.x, job.y, P.swing, dt) > 4) return;
      job.on = job.on ? L.pressure > 0.06 && !L.starved : L.pressure > 0.6;
      out.burn = !!job.on;
      if (state.finale.free) finish();
    },

    draw(state, dt, out, job) {
      const L = state.lamp, who = job.beast ? state.creature : (mem.notes.get(job.id) || {}).view;
      if (!who || L.starved || (!job.beast && !AFLOAT[who.mode])) return finish();
      if (job.phase === 'go') {
        const lead = near(mem.hand, who.x, who.y) / P.swing;
        if (moveHand(who.x + Math.sin(who.heading) * who.speed * lead, who.y + Math.cos(who.heading) * who.speed * lead, P.swing, dt) > 1.5 + P.shake * 0.5) return;
        job.path = plan(state, who, job);
        if (!job.path) {
          if (!job.beast) mem.notes.get(job.id).again = state.t + 1.5; else mem.decoy = state.t + 2;
          mem.turn = !!state.finale; // no way on from how it lies: have it turn its head first
          return finish(0.5);
        }
        job.phase = 'draw';
        job.at = job.leg = 0;
        job.wave = dice.range(0, 999);
      }
      if (P.wits && L.pressure < 0.025) return done(state, job); // never quite to the bottom
      out.burn = true;
      job.at += P.drag * dt;
      const { path } = job;
      while (job.leg < path.length - 2 && path[job.leg + 1].d < job.at) job.leg++;
      const a = path[job.leg], b = path[job.leg + 1], u = clamp01((job.at - a.d) / (b.d - a.d || 1)), firm = Math.min(1, job.at / 10);
      const stray = (row) => P.shake * firm * (1.5 * noise2(job.at * 0.07 + job.wave, row) + 0.35 * noise2(job.at * 0.4, job.wave + row));
      mem.hand.x = lerp(a.x, b.x, u) + stray(1);
      mem.hand.y = lerp(a.y, b.y, u) + stray(9);
      if (job.at >= path[path.length - 1].d) done(state, job);
    },
  };

  function done(state, job) {
    if (!job.beast) mem.notes.get(job.id).again = state.t + 1.2;
    else if (state.finale) mem.led = state.t + job.at / TUNE.finale.speed;
    else mem.decoy = state.t + Math.max(3, job.at / TUNE.beast.speed - 2.5);
    finish();
  }

  // The line itself, cut to what the glow and the pressure allow, with d the distance along it.
  function plan(state, who, job) {
    const { pilot } = mem, L = state.lamp;
    let pts, most;
    if (job.line) { pts = decoyFrom(job.line, who); most = 100; }
    else if (job.beast) {
      if (state.finale.gate >= state.finale.gates.length) return null; // it swam through the last gate while the hand was on its way
      most = beastHull.cruise * state.glowLife * P.reach;
      pts = pilot.plot({ x: who.x, y: who.y, heading: who.heading, speed: who.speed }, beastHull, roadTo(state), state, [], most + 6);
    } else {
      const hull = pilot.hullOf(who), boat = who.kind === 'lifeboat', port = boat && nearestShelter(who, state);
      if (boat && !port) return null;
      const R = boat ? port.R : pilot.route(havenOf(state, who.to), hull, state);
      most = Math.max(hull.cruise * state.glowLife * P.reach, 24);
      pts = pilot.plot(who, hull, R, state, P.wits ? job.fleet.filter((e) => e.f).map((e) => ({ ship: e.ship, track: e.f.track, n: e.f.n, led: e.led })) : [], most + 8, P.wits ? mem.drift : undefined);
    }
    if (!pts) return null;
    if (P.wits) most = Math.min(most, ((L.pressure - (job.urgent ? 0.03 : 0.1)) / DRAIN) * P.drag);
    // She may still be a little beyond the light. Then the line begins at the edge of it, and she comes straight across to it.
    const lit = (p) => Math.hypot(p.x, p.y) < L.reach, from = pts.findIndex(lit);
    if (from < 0 || (from > 0 && (near(who, pts[from].x, pts[from].y) > TUNE.glow.hail || !pilot.chart.clear(who.x, who.y, pts[from].x, pts[from].y, 3.5)))) return null;
    const path = [{ ...pts[from], d: 0 }];
    for (const p of pts.slice(from)) {
      const last = path[path.length - 1], d = Math.hypot(p.x - last.x, p.y - last.y);
      if (d < 0.8) continue;
      if (last.d > most || !lit(p)) break;
      path.push({ x: p.x, y: p.y, d: last.d + d });
    }
    // A road for the creature that is in the dark almost from the start is none: better to have it turn its head first.
    const dark = state.finale && path.find((p) => state.field.inShadow(p.x, p.y));
    if (dark && dark.d < 9) return null;
    return path[path.length - 1].d > (job.beast ? 5 : 9) ? path : null;
  }

  // The creature has swum on while the hand was on its way: start from where it is now.
  const decoyFrom = (line, c) => line.map((p) => ({ x: p.x + c.x - line[0].x, y: p.y + c.y - line[0].y }));

  return { think };
}
