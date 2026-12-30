// Night 12. One vessel due out. It is led from the rock through three gates and the gap in the north, and nothing here can be lost,
// only taken again: a scrape sends it down and back to the last gate, and the sea waits as long as the keeper needs.
//
// The last stretch is not a road but a promise. Past the third gate it goes on only while the lamp is kept burning toward the gap.
// Outside it stops, looks back, sounds its three notes, and goes down.
import { clamp, clamp01, damp, headingOf, wrapAngle } from '../core/math.js';
import { TUNE } from './tune.js';
import { steerTo } from './helm.js';
import { finished, steerAlong } from './follow.js';
import { steerClear } from './lookout.js';
import { changeWeather, floeSize } from './weather.js';
import { LENGTH, callOut, layPath, makeBeastHull, placeLinks, seekGlow, shoulder, swim, wakeBeast } from './creature.js';

const F = TUNE.finale;

// How near to a rock it can bear to swim, from here: a little closer than it lies, if it lies close.
const berthAt = (w, x, y) => Math.min(F.clear, w.chart.solid(x, y) - 0.5);

export function makeFinale(w) {
  const def = w.night.finale;
  w.finale = null;
  w.strain = 1;
  if (!def) return;
  wakeBeast(w, { ...def.start, heading: def.start.heading ?? 0 }, 'rest');
  const b = w.beast;
  b.hull = b.body.ai.hull = makeBeastHull(F.speed, F.turn, F.accel);
  b.body.speed = w.state.creature.speed = 0;
  b.body.ai.known = w.field.hazards.filter((h) => h.kind !== 'shoal');
  w.state.finale = { gate: 0, gates: def.gates.map((g) => ({ ...g })), exit: { ...def.exit }, scrapes: 0, free: false };
  w.finale = {
    scrapes: 0,           // on this leg
    askIn: 5, timer: 0, clock: 0,
    out: 0,               // how far the head has gone since it passed the gap
    room: 0,              // water between its head and the nearest rock, a moment ago
    berth: berthAt(w, def.start.x, def.start.y), // and how little of that it can bear
    quiet: 0,             // seconds since the keeper last opened the lamp
    side: 1,              // which way it comes round, outside
    mark: { x: b.body.x, y: b.body.y, heading: b.body.heading, path: b.path.map((p) => ({ ...p })) },
  };
}

export function stepFinale(w, dt) {
  const b = w.beast, c = b.live, me = b.body, f = w.finale, pub = w.state.finale;
  if (!c) return;
  b.look -= dt;
  const look = b.look <= 0;
  if (look) b.look += 0.1;
  c.hurt = Math.max(0, c.hurt - F.heal * dt);
  f.timer -= dt;
  f.quiet = w.state.lamp.burn > 0.5 ? 0 : f.quiet + dt;
  let speed = 0, depth = 0.12;
  const last = pub.gate >= pub.gates.length;
  w.strain = last && !pub.free ? F.lastDrain : 1;

  switch (c.mode) {
    case 'rest':
      watchLight(w, dt);
      if (look && seekGlow(w, 3)) break;
      if (last && look && called(w)) { c.mode = 'north'; break; }
      ask(w, dt);
      break;
    case 'follow': {
      const K = w.strokeById.get(b.stroke), how = K ? steerAlong(me, b.hull, K, b.at, b.order) : 'faded';
      if (how !== 'on') { finished(b.spent, b.stroke); b.stroke = null; c.mode = last && called(w) ? 'north' : 'rest'; break; }
      if (f.scrapes >= F.shy) feelForRock(w, b.at.course, dt);
      speed = F.speed * b.order.ease;
      break;
    }
    case 'north': // no road left to paint: it goes for the gap as long as the light is held there
      if (!called(w)) { if (look && !seekGlow(w, 3)) c.mode = 'rest'; break; }
      feelForRock(w, headingOf(pub.exit.x - c.x, pub.exit.y - c.y), dt);
      speed = F.speed * b.order.ease;
      break;
    case 'still':
      steerTo(me, b.hull, me.heading, b.order);
      if (f.timer <= 0) c.mode = b.stroke ? 'follow' : 'rest';
      break;
    case 'gate': // a moment's rest, and it sounds
      steerTo(me, b.hull, me.heading, b.order);
      depth = 0;
      if (f.timer <= 0) c.mode = b.stroke ? 'follow' : 'rest';
      break;
    case 'sound':
      depth = 1;
      if (f.timer <= 0) { c.mode = 'back'; f.timer = F.back; }
      break;
    case 'back':
      depth = 1;
      if (f.timer <= 0) comeUp(w);
      break;
    case 'leave': // it needs the light until its head is through the gap; then it can feel the open sea, and the rest of it follows
      goOut(w);
      depth = 0;
      if (f.out > 0 || called(w)) { speed = F.leave; f.askIn = 3; } else ask(w, dt);
      if (f.out > LENGTH + 2) { c.mode = 'outside'; f.timer = F.stop; }
      break;
    case 'outside': // it has stopped. It has not lost the light. It is only looking
      steerTo(me, b.hull, me.heading, b.order);
      depth = 0;
      if (f.timer <= 0) { c.mode = 'notes'; f.timer = F.notes; callOut(w); }
      break;
    case 'notes':
      steerTo(me, b.hull, me.heading, b.order);
      depth = 0;
      c.call = 1;
      if (f.timer <= 0) { c.mode = 'free'; pub.free = true; w.emit('creature:free'); w.dawnSoon(2.5); }
      break;
    case 'free': // down first, then away under everything
      steerTo(me, b.hull, 0, b.order);
      speed = c.depth > 0.85 ? F.leave : 1;
      depth = 1;
      break;
  }
  const x = c.x, y = c.y;
  if (c.mode === 'back') return; // it is somewhere underneath
  if (!speed) me.speed = Math.min(me.speed, Math.max(0, w.chart.solid(x, y) - F.clear) * 1.5); // stopping, it does not slide on into rock
  swim(w, dt, speed, depth);
  if (c.mode === 'leave' && c.y > pub.exit.y) f.out += Math.hypot(c.x - x, c.y - y);
  if (c.mode === 'follow' || c.mode === 'north' || c.mode === 'rest') { shoulder(w); checkWay(w); }
  progress(w, dt);
}

// Is the lamp being held burning toward the way out? Near enough is enough.
function called(w) {
  const { lamp, finale, creature: c } = w.state;
  if (lamp.burn < 0.5) return false;
  const e = finale.exit, swing = (x, y) => Math.cos(lamp.bearing - Math.atan2(x, y));
  return Math.max(swing(e.x, e.y), swing(c.x, c.y)) > Math.cos(F.lead) && lamp.range > Math.min(60, Math.hypot(c.x, c.y) * 0.5);
}

// Lying still, it turns its head to wherever the lamp is looking. So however it has come to rest, the keeper can always point it.
function watchLight(w, dt) {
  const { lamp } = w.state, me = w.beast.body, dx = lamp.pool.x - me.x, dy = lamp.pool.y - me.y;
  w.beast.order.rate = 0;
  if (!lamp.sweep && Math.hypot(dx, dy) > 5) turnHead(me, headingOf(dx, dy), dt);
}

function turnHead(me, want, dt) { me.heading = wrapAngle(me.heading + clamp(wrapAngle(want - me.heading), -1, 1) * F.look * dt); }

// Left in the dark it waits where it is, and now and then it asks.
function ask(w, dt) {
  const f = w.finale;
  if ((f.askIn -= dt) > 0) return;
  f.askIn = F.ask;
  callOut(w);
}

// After a few scrapes on one leg it feels for the rock itself. It keeps off, slows so as to be round in time, and when there is no
// time left it stops and turns its head aside. So however badly it is led, sooner or later it gets through.
function feelForRock(w, want, dt) {
  const b = w.beast, me = b.body, to = steerClear(w, me, want, 40, F.clear + F.shyRoom, false), off = Math.abs(wrapAngle(to - me.heading));
  steerTo(me, b.hull, to, b.order);
  if (off < 0.05) return;
  let free = 0;
  while (free < 30 && w.chart.solid(me.x + Math.sin(me.heading) * free, me.y + Math.cos(me.heading) * free) > F.clear + 0.5) free += 1.5;
  const slow = (free * b.hull.turn) / (off * F.speed * 1.6);
  if (slow > 0.3) { b.order.ease = Math.min(b.order.ease, slow); return; }
  b.order.ease = b.order.rate = 0;
  if (me.speed < 0.6) turnHead(me, to, dt);
}

// Gates, rock and ice, all taken at the head: the rest of it goes exactly where the head has been.
function checkWay(w) {
  const { finale: pub, creature: c, ice } = w.state, f = w.finale, room = w.chart.solid(c.x, c.y), closer = room < f.room;
  f.room = room;
  if (room > F.clear + 0.5) f.berth = F.clear;
  const gate = pub.gates[pub.gate];
  if (gate && Math.hypot(gate.x - c.x, gate.y - c.y) < gate.r) return passGate(w);
  if (!gate) {
    const e = pub.exit, far = Math.hypot(e.x - c.x, e.y - c.y);
    if (far < F.gather && w.chart.clear(c.x, c.y, e.x, e.y, F.clear)) {
      c.mode = 'leave';
      w.beast.stroke = null;
      w.beast.hull = makeBeastHull(F.leave, F.leave / F.curl, F.accel);
      const open = (side) => Math.min(w.chart.solid(e.x + side * F.curl, e.y + F.beyond + F.curl), w.chart.solid(e.x + side * F.curl * 2, e.y + F.beyond - 6));
      f.side = open(1) >= open(-1) ? 1 : -1;
      return;
    }
  }
  const floe = ice.find((i) => !i.broken && i.r > 2 && Math.hypot(i.x - c.x, i.y - c.y) < floeSize(i) + F.clear);
  if (floe) floe.broken = true;
  if (!floe && (!closer || room > f.berth || !w.chart.touching(c.x, c.y, F.clear))) return; // it may always swim away from a rock it lies close to
  c.hurt = clamp01(c.hurt + F.sting);
  c.mode = 'sound';
  c.call = 1;
  f.timer = F.sound;
  f.scrapes++;
  pub.scrapes++;
  finished(w.beast.spent, w.beast.stroke); // it will not take that road twice
  w.beast.stroke = null;
  w.emit('creature:scrape', { x: c.x, y: c.y });
  w.count('scrape');
}

function passGate(w) {
  const { finale: pub, creature: c } = w.state, f = w.finale, b = w.beast;
  pub.gate++;
  f.scrapes = 0;
  f.askIn = 5;
  f.mark = { x: c.x, y: c.y, heading: c.heading, path: b.path.map((p) => ({ ...p })) };
  c.mode = 'gate';
  f.timer = F.rest;
  w.emit('creature:gate', { n: pub.gate, x: c.x, y: c.y });
  callOut(w);
  w.count('gate');
  // The night eases as it goes.
  const { sea, windSpeed, snow } = w.state.weather, ease = 1 - F.calm / pub.gates.length;
  changeWeather(w, { sea: sea * ease, windSpeed: windSpeed * ease, snow: snow * ease }, 9);
}

// Up again at the last gate, lying just as it lay when it passed it, but with its head turned to open water.
function comeUp(w) {
  const b = w.beast, c = b.live, f = w.finale, m = f.mark;
  Object.assign(b.body, { x: m.x, y: m.y, heading: m.heading, speed: 0, rate: 0 });
  b.body.heading = steerClear(w, b.body, m.heading, 40, F.clear + F.shyRoom, false);
  b.path = m.path.map((p) => ({ ...p }));
  if (!b.path.length) layPath(b, m.x, m.y, m.heading);
  Object.assign(c, { x: m.x, y: m.y, heading: b.body.heading, speed: 0, mode: 'rest', depth: 1 });
  f.askIn = 2.5;
  f.berth = berthAt(w, m.x, m.y);
  placeLinks(w);
}

// Out through the gap, north a little way, then round, until the whole of it lies outside with its head turned back to the lamp.
function goOut(w) {
  const b = w.beast, c = b.live, e = w.state.finale.exit, f = w.finale, round = f.out - F.beyond;
  if (round >= 0 && round < Math.PI * F.curl) { b.order.rate = (f.side * c.speed) / F.curl; return; }
  if (round >= 0) return steerTo(b.body, b.hull, headingOf(-c.x, -c.y), b.order);
  const want = f.out === 0 ? headingOf(e.x - c.x, e.y + e.r * 0.5 - c.y) : 0;
  steerTo(b.body, b.hull, steerClear(w, b.body, want, 30, F.clear, false), b.order);
}

export function hornStills(w) {
  const c = w.state.creature, f = w.finale;
  if (!c || !['follow', 'rest', 'north', 'still'].includes(c.mode)) return;
  c.mode = 'still';
  f.timer = F.still;
}

// The hands of the clock go with it: dawn does not come until it is out.
function progress(w, dt) {
  const { finale: pub, creature: c } = w.state, f = w.finale, n = pub.gates.length + 1;
  const from = pub.gate ? pub.gates[pub.gate - 1] : w.night.finale.start, to = pub.gates[pub.gate] || pub.exit;
  const span = Math.hypot(to.x - from.x, to.y - from.y) || 1, left = Math.hypot(to.x - c.x, to.y - c.y);
  const at = pub.free ? 1 : (pub.gate + clamp01(1 - left / span)) / n;
  f.clock = Math.max(f.clock, damp(f.clock, 0.05 + 0.84 * at, 0.35, dt));
}
