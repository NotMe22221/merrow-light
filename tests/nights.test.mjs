// Is every chart fair? Nobody has to play a night to find out most of it: a ship either has a way home that she can steer, or she
// has not. The last test is the other way about: with nobody at the lamp, every night must be lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHTS, TITLE_NIGHT, COAST, STACKS, CAUL, STELL, PIVOT } from '../js/content/nights.js';
import { makeEndless } from '../js/content/endless.js';
import { NIGHT_TEXT } from '../js/content/story.js';
import { SHIP_TYPES } from '../js/content/shiptypes.js';
import { endlessLoadout, loadoutFor } from '../js/content/tasks.js';
import { createField, hazardDist } from '../js/core/field.js';
import { STEP } from '../js/core/const.js';
import { headingOf, wrapAngle } from '../js/core/math.js';
import { watchDate, windWords } from '../js/game/describe.js';
import { createSim } from '../js/sim/sim.js';
import { deadReckon, doomed, findRoute, otherRoute, roomFor, survey, typicalSave } from '../tools/chart.mjs';

const LOOKS = ['clear', 'overcast', 'fog', 'rain', 'storm', 'aurora', 'ice', 'dead', 'last'];
const SAILING = NIGHTS.filter((n) => n.arrivals.length), SEEDS = 300;
const named = (night, a) => `night ${night.id}, the ${a.kind} at ${a.t} from ${a.from} to ${a.to}`;
const outbound = (a) => a.to === 'sea';

// ---- the shape of a night --------------------------------------------------------------------------------------------

function wellFormed(night, label) {
  assert.ok(LOOKS.includes(night.look), `${label}: look`);
  assert.ok(night.duration > 0 && night.allow >= 0 && night.sight >= 0 && night.sight <= 1, `${label}: duration, allow, sight`);
  for (const k of ['sea', 'windSpeed', 'fog', 'rain', 'snow', 'moon', 'aurora']) assert.ok(night.weather[k] >= 0 && night.weather[k] <= 1, `${label}: weather.${k}`);
  assert.ok(Number.isFinite(night.weather.windDir), `${label}: windDir`);
  const ids = night.hazards.map((h) => h.id);
  assert.equal(new Set(ids).size, ids.length, `${label}: every rock has a name of its own`);
  const havens = new Set(night.havens.map((h) => h.id));
  let last = -1;
  for (const a of night.arrivals) {
    assert.ok(a.t >= last, `${label}: arrivals in order of time`);
    assert.ok(a.kind === 'ghost' || SHIP_TYPES[a.kind], `${label}: ${a.kind}`);
    assert.ok(havens.has(a.to), `${label}: nobody is bound for a harbour that is not there`);
    if (!night.endless) assert.ok(a.t < night.duration - 14, `${label}: in before the dawn`);
    last = a.t;
  }
  for (const e of night.script || []) assert.ok(e.t > 0 && e.t < night.duration, `${label}: ${e.type} at ${e.t}`);
}

test('twelve nights and a title, in the shape the simulation expects', () => {
  assert.equal(NIGHTS.length, 12);
  NIGHTS.forEach((night, i) => {
    assert.equal(night.id, i + 1);
    assert.equal(night.title, NIGHT_TEXT[night.id].title);
    assert.equal(night.date, watchDate(night.id));
    wellFormed(night, `night ${night.id}`);
  });
  wellFormed(TITLE_NIGHT, 'title');
});

test('the look of a night and its weather agree', () => {
  const w = (n) => NIGHTS[n - 1].weather;
  for (const night of NIGHTS) {
    const { fog, rain, sea, windSpeed, aurora } = night.weather;
    if (night.look === 'fog') assert.ok(fog > 0.25 && windSpeed < 0.25, `night ${night.id}: fog lies on a light wind`); else assert.ok(fog <= 0.25, `night ${night.id}`);
    if (night.look === 'rain') assert.ok(rain > 0.1);
    if (night.look === 'storm') assert.ok(sea > 0.8 && windSpeed > 0.8 && rain > 0.1);
    if (night.look === 'aurora') assert.ok(aurora > 0.5 && sea < 0.12);
    if (night.look === 'ice') assert.ok(night.ice.length > 0);
    if (night.look === 'last') assert.ok(sea < 0.12 && windSpeed < 0.1);
  }
  assert.ok(w(10).fog > w(3).fog, 'the second fog is the thick one');
  assert.equal(windWords(w(12)), windWords(w(1)), 'the last entry in the book is the first one again');
});

test('the regulars come back when they should', () => {
  const nights = (name) => NIGHTS.filter((n) => n.arrivals.some((a) => a.name === name)).map((n) => n.id);
  assert.deepEqual(nights('Bonnie Jean'), [1, 2, 4, 6, 7, 9, 11]);
  assert.deepEqual(nights('Annie Laurie'), [2, 4, 5, 7, 9, 10]);
  assert.deepEqual(nights('Clyde Maid'), [3, 6, 7, 10]);
  assert.deepEqual(nights('Patience'), [2, 5, 8]);
  assert.deepEqual(nights('Lady Augusta'), [7]);
  assert.equal(NIGHTS[0].arrivals[0].name, 'Bonnie Jean');
  const is = { 'Bonnie Jean': ['smack', 'caul'], 'Annie Laurie': ['cutter', 'caul'], 'Clyde Maid': ['steamer', 'stell'], Patience: ['barge', 'stell'], 'Lady Augusta': ['liner', 'stell'], 'Annet Grey': ['ghost', 'caul'] };
  for (const night of NIGHTS) for (const a of night.arrivals) {
    if (a.name) assert.deepEqual([a.kind, a.to], is[a.name], named(night, a));
    assert.equal(!!a.mail, a.name === 'Annie Laurie', 'the mail cutter carries the mail');
  }
});

test('midnight at the turn of the century, and then a silence', () => {
  const { script, arrivals } = NIGHTS[6], at = (type) => script.filter((e) => e.type === type).map((e) => e.t);
  assert.deepEqual(at('midnight'), [160]);
  assert.deepEqual(at('creature'), [194]);
  assert.ok(at('firework').every((t) => t > 161 && t < 172));
  assert.ok(!script.some((e) => e.t > 172 && e.t < 194));
  assert.deepEqual(arrivals.filter((a) => a.t > 145).map((a) => a.t), [186], 'one ship, a long way off');
});

// ---- the sea ---------------------------------------------------------------------------------------------------------

test('the coast and the stacks never move, and the reef turns with the clock', () => {
  const fixed = new Set([...COAST, ...STACKS]);
  const bearing = (night) => {
    const all = night.hazards.filter((h) => h.id.startsWith('crescent')).flatMap((h) => h.at);
    return Math.atan2(all.reduce((s, p) => s + p[0] - PIVOT.x, 0), all.reduce((s, p) => s + p[1] - PIVOT.y, 0));
  };
  let before = bearing(NIGHTS[0]);
  for (const night of [...NIGHTS, TITLE_NIGHT]) for (const rock of fixed) assert.ok(night.hazards.includes(rock), `${night.title}: ${rock.id}`);
  for (const night of NIGHTS.slice(1, 11)) {
    const now = bearing(night), turn = wrapAngle(now - before);
    assert.ok(turn > -0.1 && turn < 1.5, `night ${night.id}: the reef has turned ${turn.toFixed(2)}`);
    before = now;
  }
});

function openWater(night, label) {
  const field = createField(night), mouths = night.havens.filter((h) => h.id !== 'sea');
  for (const h of field.hazards.filter((q) => night.hazards.some((own) => own.id === q.id))) { // all but the rock she stands on
    assert.ok(hazardDist(h, 0, 0) >= 24, `${label}: ${h.id} is ${hazardDist(h, 0, 0).toFixed(1)} from the lighthouse`);
    if (h.kind === 'land' || !night.arrivals.length) continue;
    for (const m of mouths) assert.ok(hazardDist(h, m.x, m.y) >= m.r + 18, `${label}: ${h.id} lies in the mouth of ${m.id}`);
  }
  return field;
}

test('the water round the light and before the harbours is open', () => {
  for (const night of [...NIGHTS, TITLE_NIGHT]) openWater(night, night.title);
});

// She comes in beyond the lamp's first reach, in open water, and not on top of anybody else.
function comesInWell(night, field, label) {
  night.arrivals.forEach((a, i) => {
    const [x, y] = a.from, T = SHIP_TYPES[a.kind];
    if (!outbound(a)) assert.ok(Math.hypot(x, y) >= 150 || (Math.abs(x) >= 88 && y >= 110), `${label}: ${a.from} is inside the reach of the lamp`);
    for (const h of field.hazards) if (!(outbound(a) && h.kind === 'land')) assert.ok(hazardDist(h, x, y) > T.len / 2 + 2, `${label}: she comes in on ${h.id}, at ${a.from}`);
    for (const f of a.t < 5 ? night.ice || [] : []) assert.ok(Math.hypot(f.x - x, f.y - y) > f.r + T.len / 2 + 2, `${label}: she comes in on the ice, at ${a.from}`);
    for (const b of night.arrivals.slice(Math.max(0, i - 6), i)) {
      const gone = (a.t - b.t) * SHIP_TYPES[b.kind].speed * 0.85, apart = Math.hypot(x - b.from[0], y - b.from[1]);
      assert.ok(gone + apart > 16, `${label}: two ships at ${a.from}, at ${b.t} and ${a.t}`);
    }
  });
}

test('ships come in beyond the light, in open water, one at a time', () => {
  for (const night of SAILING) comesInWell(night, createField(night), `night ${night.id}`);
});

test('every ship has two ways home that she can really steer', () => {
  for (const night of SAILING) {
    const s = survey(night);
    for (const a of night.arrivals) {
      const way = findRoute(s, a);
      assert.ok(way, `${named(night, a)}: no way home with ${2 * roomFor(a.kind)} units of water`);
      assert.ok(way.length < 2.1 * Math.hypot(a.from[0] - s.havens[a.to].x, a.from[1] - s.havens[a.to].y), `${named(night, a)}: ${way.length.toFixed(0)} units is a long way round`);
      if (a.kind !== 'liner') assert.ok(otherRoute(s, a, way), `${named(night, a)}: only one way home`); // a liner is lucky to have one
    }
  }
});

test('most who stand straight on come to grief', () => {
  for (const night of SAILING) {
    const s = survey(night), due = night.arrivals.filter((a) => a.kind !== 'ghost' && !outbound(a));
    const blocked = due.filter((a) => deadReckon(s, a).strike || doomed(s, a) >= 0.5).length;
    // On the last night of the century there is hardly a rock in the sea: what is in the way is everybody else.
    assert.ok(blocked / due.length >= (night.id === 7 ? 0.4 : 0.6), `night ${night.id}: ${blocked} of ${due.length}`);
  }
});

test('the last of the reef is a lock with one key: three gates, and the gap in the north', () => {
  const night = NIGHTS[11], { gates, exit, start } = night.finale, s = survey(night);
  assert.equal(gates.length, 3);
  const stops = [start, ...gates, exit];
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]], way = (haven, shut) => findRoute({ ...s, havens: { on: { ...haven, r: 5 } }, floods: new Map() }, { kind: 'smack', from: [a.x, a.y], to: 'on' }, { room: 4.2, shut });
    assert.ok(way(b), `a way through to stop ${i}`);
    if (i < stops.length - 1) assert.equal(way(stops[i + 1], [{ x: b.x, y: b.y, r: 17 }]), null, `no way round gate ${i}`); // the widest gap is 32 across
  }
});

// ---- the long dark ---------------------------------------------------------------------------------------------------

// Every place in the sea from which this harbour can be reached with so much water on both sides: a flood over the true shoreline.
const G = { x: -102, y: -30, step: 4, nx: 52, ny: 59 };
function flood(depth, haven, room) {
  const seen = new Uint8Array(G.nx * G.ny), todo = [], at = (k) => [G.x + (k % G.nx) * G.step, G.y + Math.floor(k / G.nx) * G.step];
  const ok = (k) => { const [x, y] = at(k); return depth[k] >= room || (depth[k] > 2.5 && Math.hypot(x - haven.x, y - haven.y) < haven.r + room * 2); };
  seen.forEach((_, k) => { const [x, y] = at(k); if (Math.hypot(x - haven.x, y - haven.y) < haven.r) { seen[k] = 1; todo.push(k); } });
  while (todo.length) {
    const k = todo.pop(), i = k % G.nx;
    for (const m of [i > 0 ? k - 1 : -1, i < G.nx - 1 ? k + 1 : -1, k - G.nx, k + G.nx]) if (m >= 0 && m < seen.length && !seen[m] && ok(m)) { seen[m] = 1; todo.push(m); }
  }
  return ([x, y]) => seen.some((v, k) => v && Math.hypot(at(k)[0] - x, at(k)[1] - y) < room + 5);
}

test(`the long dark: ${SEEDS} seas, and a way home on every one of them`, () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const night = makeEndless({ seed }), label = `sea ${seed}`, field = openWater(night, label);
    wellFormed(night, label);
    comesInWell({ ...night, arrivals: night.arrivals.slice(0, 60) }, field, label); // later on they jostle, and wait their turn outside
    assert.ok(night.endless && night.allow === 2 && night.arrivals.length > 300, label);
    const depth = Float32Array.from({ length: G.nx * G.ny }, (_, k) => {
      const x = G.x + (k % G.nx) * G.step, y = G.y + Math.floor(k / G.nx) * G.step;
      let d = 30;
      for (const h of field.hazards) if (Math.hypot(x - h.cx, y - h.cy) - h.bound < d) d = Math.min(d, hazardDist(h, x, y));
      for (const w of night.whirls) d = Math.min(d, Math.hypot(x - w.x, y - w.y) - w.r * 0.72);
      return d;
    });
    const floods = new Map(), lanes = new Map(night.arrivals.map((a) => [`${a.from}>${a.to}>${roomFor(a.kind)}`, a]));
    for (const a of lanes.values()) {
      const key = `${a.to}>${roomFor(a.kind)}`;
      if (!floods.has(key)) floods.set(key, flood(depth, night.havens.find((h) => h.id === a.to), roomFor(a.kind) - 1));
      assert.ok(floods.get(key)(a.from), `${label}: no way home for a ${a.kind} from ${a.from} to ${a.to}`);
    }
    if (seed % 10) continue;
    const reckon = { field, havens: Object.fromEntries(night.havens.map((h) => [h.id, h])), night }, some = night.arrivals.slice(40, 100);
    const blocked = some.filter((a) => deadReckon(reckon, a).strike || doomed(reckon, a) >= 0.5).length;
    assert.ok(blocked / some.length >= 0.4, `${label}: ${blocked} of ${some.length} in danger`);
  }
});

test('and on some of them a second way that she can steer', () => {
  for (let seed = 1001; seed <= 1008; seed++) {
    const night = makeEndless({ seed }), s = survey(night);
    for (const a of night.arrivals.slice(0, 60).filter((_, i) => i % 6 === 0)) {
      const way = findRoute(s, a);
      assert.ok(way, `sea ${seed}: ${a.kind} from ${a.from} to ${a.to}`);
      if (a.kind !== 'liner') assert.ok(otherRoute(s, a, way), `sea ${seed}: only one way for a ${a.kind} from ${a.from} to ${a.to}`);
    }
  }
});

test('one number, one sea', () => {
  assert.deepEqual(makeEndless({ seed: 20260114, daily: true, day: 9 }), makeEndless({ seed: 20260114, daily: true, day: 9 }));
  assert.notDeepEqual(makeEndless({ seed: 20260114 }).hazards, makeEndless({ seed: 20260115 }).hazards);
});

// ---- nobody at the lamp ----------------------------------------------------------------------------------------------

test('no night can be got through asleep', () => {
  const asleep = { aimX: 0, aimY: 0, burn: false, horn: false, rocket: false, idle: true };
  for (const night of [...SAILING, makeEndless({ seed: 5 })]) {
    const sim = createSim({ night, loadout: night.endless ? endlessLoadout() : loadoutFor(typicalSave(night.id), night.id), seed: night.seed });
    while (!sim.state.done && sim.state.t < 600) { sim.step(STEP, asleep); sim.events.length = 0; }
    assert.equal(sim.state.done?.result, 'failed', `night ${night.id}: ${sim.state.tally.lost} lost, and ${night.allow} allowed`);
  }
});
