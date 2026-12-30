// The rules of the sea, one at a time, and then all at once.   node --test tests/sim.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hazardDist } from '../js/core/field.js';
import { rng, wrapAngle } from '../js/core/math.js';
import { createMock } from '../dev/mock.js';
import { TUNE } from '../js/sim/tune.js';
import { createSim } from '../js/sim/sim.js';
import { createBot } from '../js/sim/bot.js';
import { ENDLESS, NIGHTS } from './fixtures-nights.mjs';

const STEP = 1 / 60;
const REST = { aimX: 0, aimY: -20, burn: false };                      // the lamp turned to the wall
const CALM = { sea: 0.1, windDir: 0, windSpeed: 0, fog: 0, rain: 0, snow: 0, moon: 0.5, aurora: 0 };
const CAUL = { id: 'caul', x: -84, y: 60, r: 8, face: -1.5 }, STELL = { id: 'stell', x: 84, y: 60, r: 8, face: 1.5 };
const chart = (over = {}) => ({ id: 5, title: 'Test', duration: 400, seed: 11, sight: 0, allow: 9, weather: CALM, havens: [CAUL, STELL], hazards: [], arrivals: [], early: false, ...over });

// A night in hand: steps it, keeps every event, and finds ships.
function watch(night, options = {}) {
  const sim = createSim({ night, seed: 7, ...options }), log = [], { state } = sim;
  const w = {
    sim, state, log,
    step(input = REST, dt = STEP) { sim.step(dt, input); log.push(...sim.events.splice(0)); },
    run(seconds, input = REST, dt = STEP) { const end = state.t + seconds; while (state.t < end - 1e-9) w.step(typeof input === 'function' ? input(state) : input, dt); return w; },
    until(what, most = 300, input = REST) { const end = state.t + most; while (state.t < end) { w.step(typeof input === 'function' ? input(state) : input); if (what(state)) return true; } return false; },
    ship: (id = 's0') => state.ships.find((s) => s.id === id),
    seen: (type, id) => log.filter((e) => e.type === type && (id === undefined || e.id === id)),
    // Draw a line with the lamp burning, at a hand's pace. Points: [[x, y], ...]
    draw(points, pace = 80, dt = STEP) {
      let [x, y] = points[0];
      w.run(0.35, { aimX: x, aimY: y, burn: false }, dt).step({ aimX: x, aimY: y, burn: true }, dt);
      for (const [px, py] of points.slice(1)) {
        const far = Math.hypot(px - x, py - y), n = Math.max(1, Math.ceil(far / (pace * dt))), sx = x, sy = y;
        for (let i = 1; i <= n; i++) { x = sx + ((px - sx) * i) / n; y = sy + ((py - sy) * i) / n; w.step({ aimX: x, aimY: y, burn: true }, dt); }
      }
      w.run(0.75, { aimX: x, aimY: y, burn: false }, dt);
      return w;
    },
    // Bring somebody along a route, a stretch at a time, the way a patient player would. who: finds them, or nothing when it is over.
    lead(who, route, most = 200) {
      const end = state.t + most;
      let next = 0;
      for (let s = who(); s && state.t < end; s = who()) {
        while (next < route.length - 1 && Math.hypot(route[next][0] - s.x, route[next][1] - s.y) < 11) next++;
        const line = [[s.x, s.y]];
        let left = 40;
        for (const [px, py] of route.slice(next)) {
          const [x, y] = line.at(-1), d = Math.hypot(px - x, py - y), u = Math.min(1, left / d);
          line.push([x + (px - x) * u, y + (py - y) * u]);
          if ((left -= d) <= 0) break;
        }
        w.draw(line, 100).run(4.5);
      }
      return w;
    },
  };
  return w;
}
const put = (ship, x, y, heading, speed) => { ship.x = x; ship.y = y; ship.heading = heading; ship.rate = 0; ship.ai.look = 0; if (speed !== undefined) ship.speed = speed; };
const S = Math.PI, E = Math.PI / 2;

// ---- the lamp --------------------------------------------------------------------------------------------------------

test('state and ships have every field the others build against', () => {
  const mock = createMock({ creature: 1 }).state, w = watch(NIGHTS.find((n) => n.id === 8)).run(12);
  const missing = (a, b) => Object.keys(a).filter((k) => !(k in b));
  assert.deepEqual(missing(mock, w.state), []);
  for (const part of ['lamp', 'weather', 'horn', 'rockets', 'tally', 'creature']) assert.deepEqual(missing(mock[part], w.state[part]), [], part);
  assert.deepEqual(missing(mock.ships[0], w.ship()), []);
  assert.deepEqual(missing(mock.ledger[0], w.state.ledger[0]), []);
  assert.deepEqual(w.state.ledger.map((r) => r.id).slice(0, 2), ['s0', 's1']);
  assert.ok(!JSON.stringify(w.ship()).includes('"ai"'), 'private notes stay off the public object');
});

test('the same seed and the same hand give the same night, to the last bit', () => {
  const play = () => {
    const w = watch(NIGHTS.find((n) => n.id === 6), { seed: 3, loadout: { hornLevel: 1, rockets: 1 } }), bot = createBot({ skill: 0.7, seed: 2 });
    w.run(70, (s) => bot.think(s, STEP));
    const { field, night, ...rest } = w.state;
    return JSON.stringify([rest, w.log]);
  };
  assert.equal(play(), play());
});

test('the pool chases the pointer with a little weight, and no further than the lamp can reach', () => {
  const w = watch(chart());
  w.run(0.1, { aimX: 60, aimY: 80 });
  const early = Math.hypot(w.state.lamp.pool.x - 60, w.state.lamp.pool.y - 80);
  w.run(0.9, { aimX: 60, aimY: 80 });
  assert.ok(early > 20 && Math.hypot(w.state.lamp.pool.x - 60, w.state.lamp.pool.y - 80) < 0.5);
  w.run(2, { aimX: 90, aimY: 190 });
  assert.ok(Math.abs(w.state.lamp.range - TUNE.lamp.reach) < 1);
});

test('left alone the lamp sweeps the north by itself, dim, and shows rocks', () => {
  const w = watch(chart({ hazards: [{ kind: 'reef', at: [[0, 80, 5]] }] }));
  const bearings = [];
  w.run(40, () => { bearings.push(w.state.lamp.bearing); return { idle: true, aimX: NaN, aimY: NaN, burn: false }; });
  assert.ok(Math.min(...bearings) < -0.9 && Math.max(...bearings) > 0.9);
  assert.ok(w.state.lamp.sweep && w.state.lamp.burn < 0.01 && w.seen('rock:seen').length > 0);
});

test('a line drawn is the line painted, however fast the hand', () => {
  for (const pace of [40, 90, 400]) {
    const w = watch(chart()).draw([[-20, 80], [20, 80], [20, 110]], pace);
    const [K] = w.state.strokes, pts = K.pts;
    assert.ok(Math.hypot(pts[0].x + 20, pts[0].y - 80) < 3.1, `starts where pressed at ${pace}`);
    assert.ok(Math.hypot(pts.at(-1).x - 20, pts.at(-1).y - 110) < 2.5, `ends where released at ${pace}`);
    for (const p of pts) assert.ok(Math.min(Math.abs(p.y - 80), Math.abs(p.x - 20)) < 1.2, `on the line at ${pace}`);
    for (let i = 1; i < pts.length; i++) assert.ok(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) < 1.6);
  }
});

test('burning costs pressure, an empty lamp goes dark, and it comes back', () => {
  const w = watch(chart());
  w.run(1 / TUNE.lamp.drain + 0.5, { aimX: 0, aimY: 90, burn: true });
  assert.ok(w.state.lamp.starved && w.state.lamp.pressure < 0.1);
  assert.equal(w.seen('lamp:starve').length, 1);
  w.run(0.5, { aimX: 0, aimY: 90, burn: true });
  assert.ok(w.state.lamp.burn < 0.1, 'it will not burn again until it has recovered');
  assert.ok(w.until((s) => !s.lamp.starved, 60));
  assert.equal(w.seen('lamp:recover').length, 1);
  assert.ok(w.state.lamp.pressure >= TUNE.lamp.recover);
});

test('nothing can be painted in the shadow of a rock', () => {
  const w = watch(chart({ hazards: [{ kind: 'stack', at: [[0, 60, 6, 30]] }] }));
  assert.ok(w.state.field.inShadow(0, 90));
  w.run(1.5, { aimX: 0, aimY: 90, burn: true });
  assert.ok(w.state.lamp.blocked && w.state.lamp.range < 60);
  assert.equal(w.state.strokes.reduce((n, K) => n + K.pts.length, 0), 0);
  w.draw([[-30, 90], [30, 90]], 60);
  for (const K of w.state.strokes) for (const p of K.pts) assert.ok(!w.state.field.inShadow(p.x, p.y) || Math.abs(p.x) > 7, `glow in shadow at ${p.x.toFixed(1)}`);
});

test('a line begun at a ship and drawn straight across a wide shadow still catches her', () => {
  const w = watch(chart({ hazards: [{ kind: 'stack', at: [[0, 40, 7, 60]] }], arrivals: [{ t: 0, kind: 'smack', from: [30, 150], to: 'caul' }] })).run(1);
  const s = w.ship();
  put(s, 24, 100, -Math.PI / 2);
  w.draw([[24, 100], [-50, 100]], 110);
  assert.equal(s.mode, 'follow');
  const K = w.state.strokes.find((k) => k.id === s.stroke), dark = K.pts[1].d - K.pts[0].d;
  assert.ok(dark > 25, `the shadow leaves a gap of ${dark.toFixed(0)} next to her bow`);
  assert.equal(w.seen('ship:hail', 's0').length, 1, 'and she was hailed once');
  w.until(() => s.x < -24, 20);
  assert.ok(s.x < -24 && Math.abs(s.y - 100) < 3 && s.mode === 'follow', `she crossed it (${s.x.toFixed(1)}, ${s.y.toFixed(1)}), ${s.mode}`);
});

test('glow painted in a fog bank dies sooner', () => {
  const w = watch(chart({ banks: [{ x: 25, y: 90, r: 14, density: 1, vx: 0, vy: 0 }] })).draw([[-30, 90], [40, 90]], 110);
  const life = TUNE.glow.life, alive = (x) => w.state.strokes.some((K) => K.pts.some((p) => Math.abs(p.x - x) < 1.5));
  w.run(life * 0.6);
  assert.ok(alive(-20) && !alive(25));
});

// ---- following -------------------------------------------------------------------------------------------------------

test('a press near a ship hails her: the line begins at her bow, she rings, and she follows it', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'smack', from: [0, 120], to: 'caul' }] })).run(2);
  const s = w.ship();
  put(s, 0, 110, S);
  w.draw([[6, 113], [10, 92], [50, 88]]);
  assert.equal(w.seen('ship:hail', 's0').length, 1);
  assert.equal(s.mode, 'follow');
  const K = w.state.strokes.find((k) => k.id === s.stroke);
  assert.ok(K.claimed.includes('s0') && Math.hypot(K.pts[0].x, K.pts[0].y - 104) < 3, 'the root is at her bow, not where the finger came down');
  w.run(7);
  assert.ok(s.x > 24 && Math.abs(s.y - 90.5) < 3, `she is well along it (${s.x.toFixed(1)}, ${s.y.toFixed(1)})`);
});

test('of two ships the nearer is taken, and a new line replaces the old one', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'smack', from: [-60, 150], to: 'caul' }, { t: 0, kind: 'smack', from: [60, 150], to: 'stell' }] })).run(1);
  put(w.ship('s0'), -5, 100, S); put(w.ship('s1'), 7, 100, S);
  w.draw([[5, 100], [6, 70]]);
  assert.equal(w.seen('ship:hail', 's1').length, 1);
  assert.equal(w.seen('ship:hail', 's0').length, 0);
  const first = w.ship('s1').stroke;
  w.draw([[w.ship('s1').x, w.ship('s1').y], [40, 80]]);
  assert.notEqual(w.ship('s1').stroke, first);
  assert.ok(!w.state.strokes.find((K) => K.id === first)?.claimed.includes('s1'));
});

test('ships go the way a line was painted, from wherever they meet it', () => {
  for (const [points, sign] of [[[[-50, 90], [50, 90]], 1], [[[50, 90], [-50, 90]], -1]]) {
    const w = watch(chart({ arrivals: [{ t: 0, kind: 'cutter', from: [0, 130], to: 'caul' }] })).run(1);
    put(w.ship(), 0, 128, S);
    w.ship().ai.haven = { id: 'x', x: 0, y: -900, r: 1, face: 0 };
    w.draw(points, 110);
    assert.ok(w.until((s) => s.ships[0].mode === 'follow', 12), 'she picks it up though nobody hailed her');
    const x = w.ship().x;
    w.run(3.5);
    assert.ok((w.ship().x - x) * sign > 10, `she turns the painted way (${sign})`);
  }
});

test('when the glow fades she holds her course for a while, then goes her own way', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'smack', from: [0, 130], to: 'caul' }] })).run(1);
  put(w.ship(), 0, 120, S);
  w.draw([[0, 120], [0, 104], [26, 100]]);
  assert.ok(w.until((s) => s.ships[0].mode === 'hold', 20));
  const lost = w.state.t, h = w.ship().heading;
  assert.equal(w.seen('ship:lose', 's0').length, 1);
  w.run(TUNE.follow.hold - 0.5);
  assert.equal(w.ship().mode, 'hold');
  assert.ok(Math.abs(wrapAngle(w.ship().heading - h)) < 0.35);
  assert.ok(w.until((s) => s.ships[0].mode === 'approach', 2) && w.state.t - lost > TUNE.follow.hold - 0.2);
});

test('a line taken up again where the last one ended is one road', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'smack', from: [0, 130], to: 'caul' }] })).run(1);
  put(w.ship(), 0, 125, S);
  w.draw([[0, 125], [0, 90]], 110).draw([[0, 88], [30, 70], [60, 70]], 110);
  w.run(9);
  assert.equal(w.seen('ship:lose', 's0').length, 0);
  assert.equal(w.ship().mode, 'follow');
  assert.ok(w.ship().y < 86);
});

test('she never spins on the spot or circles the end of a line, and her head never jumps', () => {
  const shapes = [[[0, 0], [0, 40]], [[0, 0], [4, -10], [6, 30]], [[0, 0], [12, 2]], [[0, 0], [2, -14], [20, -14], [20, 4], [2, 4], [0, -12]], [[0, 0], [-3, -20], [-30, -20]]];
  for (const kind of ['smack', 'cutter', 'brig', 'steamer', 'liner', 'barge']) for (const shape of shapes) {
    const w = watch(chart({ arrivals: [{ t: 0, kind, from: [0, 150], to: 'stell' }] })).run(1), s = w.ship();
    put(s, 0, 100, S);
    const T = s.ai.hull, turned = { all: 0, max: 0, jerk: 0 };
    let h = s.heading, r = s.rate;
    const look = () => {
      const d = wrapAngle(s.heading - h);
      turned.all += d; turned.max = Math.max(turned.max, Math.abs(d) / STEP); turned.jerk = Math.max(turned.jerk, Math.abs(s.rate - r) / STEP);
      h = s.heading; r = s.rate;
      return false;
    };
    const step = w.step;
    w.step = (...a) => { step(...a); look(); };
    w.draw(shape.map(([x, y]) => [x, y + 100]), 80);
    w.run(26);
    assert.ok(turned.max < T.turn * 1.02, `${kind}: turn rate`);
    assert.ok(turned.jerk < (2.2 * T.turn) / T.lag, `${kind}: helm`);
    let drawn = 0; // some of these lines go right round themselves
    for (let i = 1, way = S; i < shape.length; i++) { const h = Math.atan2(shape[i][0] - shape[i - 1][0], shape[i][1] - shape[i - 1][1]); drawn += wrapAngle(h - way); way = h; }
    assert.ok(Math.abs(turned.all - drawn) < Math.PI * 1.5, `${kind} went round and round (${turned.all.toFixed(1)} for ${drawn.toFixed(1)}) on ${JSON.stringify(shape)}`);
  }
});

test('unguided crews feel their way; on a lit road they go full ahead', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'cutter', from: [0, 180], to: 'caul' }] })).run(12), slow = w.ship().speed;
  w.draw([[w.ship().x, w.ship().y], [w.ship().x - 20, w.ship().y - 25], [-40, 70]], 110).run(3);
  assert.ok(w.ship().speed > slow * 1.1);
});

// ---- what a crew can see ---------------------------------------------------------------------------------------------

const REEF = { kind: 'reef', at: [[0, 80, 5], [4, 82, 4]] };
const southward = (over) => watch(chart({ hazards: [REEF], havens: [{ id: 'caul', x: 0, y: 24, r: 6, face: S }], arrivals: [{ t: 0, kind: 'smack', from: [0, 170], to: 'caul' }], ...over }));

test('in the dark a captain sails straight onto a reef; with the dim beam on it she goes round', () => {
  const dark = southward();
  dark.run(60);
  assert.equal(dark.seen('ship:strike').length, 1);
  const lit = southward();
  lit.run(60, { aimX: 1, aimY: 80, burn: false });
  assert.equal(lit.seen('ship:strike').length, 0);
  assert.equal(lit.seen('ship:home').length, 1);
  assert.equal(lit.state.lamp.pressure, 1, 'and it costs nothing');
});

test('a rock shown and let go dark again is forgotten', () => {
  const w = southward();
  assert.ok(w.until((s) => s.ships[0].y < 116));
  w.run(0.6, { aimX: 1, aimY: 80 });
  w.run(0.4);
  assert.equal(w.ship().ai.known.length, 1);
  w.run(7);
  assert.ok(w.state.seen['reef-0'] < TUNE.crew.noticed);
  assert.ok(!w.ship() || w.ship().ai.known.length === 0);
});

test('a ship on a lit road trusts it completely, onto the rocks', () => {
  const w = southward();
  w.until((s) => s.ships[0].y < 118);
  w.draw([[w.ship().x, w.ship().y], [0, 60]], 100);
  w.run(9, { aimX: 1, aimY: 80 });
  assert.equal(w.seen('ship:strike').length, 1);
});

test('danger rises some five seconds before the blow and never flickers', () => {
  for (const [kind, x] of [['smack', 0], ['steamer', 1.5], ['cutter', -3], ['liner', 0]]) {
    const w = southward({ arrivals: [{ t: 0, kind, from: [x, 170], to: 'caul' }] }), line = [];
    w.until((s) => { line.push([s.t, s.ships[0].danger]); return w.seen('ship:strike').length > 0; }, 60);
    const hit = w.seen('ship:strike')[0].t, first = line.find(([, d]) => d > 0.05)[0], called = w.seen('ship:danger');
    assert.ok(hit - first > 3.6 && hit - first < 6.2, `${kind}: warned ${(hit - first).toFixed(1)} s ahead`);
    assert.equal(called.length, 1);
    let top = 0;
    for (const [t, d] of line) { assert.ok(d > top - 0.06, `${kind} flickers at ${(hit - t).toFixed(2)} s`); top = Math.max(top, d); }
    assert.ok(top > 0.8);
  }
});

// ---- trouble ---------------------------------------------------------------------------------------------------------

test('a smack holed by rock sinks in seven seconds, and her boat puts off at two', () => {
  const w = southward();
  w.until(() => w.seen('ship:strike').length);
  const t = w.state.t, [strike] = w.seen('ship:strike');
  assert.equal(strike.hazard, 'reef-0');
  assert.ok(Math.abs(hazardDist(w.state.field.hazards[1], strike.x, strike.y)) < 0.6, 'the blow is on the shoreline');
  assert.equal(w.ship().mode, 'sinking');
  assert.equal(w.state.ledger[0].outcome, 'lost');
  w.run(2.1);
  const [launch] = w.seen('boat:launch');
  assert.ok(Math.abs(launch.t - t - 2) < 0.1 && launch.of === 's0');
  assert.ok(launch.souls >= 1 && launch.souls <= w.state.ledger[0].souls);
  assert.equal(launch.souls + w.state.tally.soulsLost, w.state.ledger[0].souls);
  w.run(5.1);
  assert.equal(w.seen('ship:lost', 's0').length, 1);
  assert.ok(!w.ship());
  assert.equal(w.state.ledger.length, 1, 'boats have no row of their own');
});

test('a boat nobody lights is lost to the cold; a boat shown the way is saved', () => {
  const cold = southward().run(110);
  assert.equal(cold.seen('boat:lost').length, 1);
  assert.equal(cold.state.tally.soulsLost, cold.state.ledger[0].souls);
  const [launch] = cold.seen('boat:launch'), [lost] = cold.seen('boat:lost');
  assert.ok(Math.abs(lost.t - launch.t - TUNE.boat.life) < 0.5);

  const w = southward();
  w.until(() => w.seen('boat:launch').length);
  const boat = () => w.state.ships.find((s) => s.kind === 'lifeboat');
  w.lead(() => boat()?.mode !== 'home' && boat(), [[-14, 90], [-16, 74], [-8, 52], [0, 26]], 60);
  const [home] = w.seen('boat:home');
  assert.ok(home && ['rock', 'caul'].includes(home.haven), 'any harbour will do, or the landing on the rock');
  assert.equal(home.souls, w.seen('boat:launch')[0].souls);
  assert.equal(w.state.tally.soulsHome, home.souls);
  assert.equal(w.state.tally.home, 0, 'the ship is still lost');
});

test('a brig survives a strike: she stops dead, is thrown clear, drifts three seconds, and is not holed again at once', () => {
  const w = southward({ arrivals: [{ t: 0, kind: 'brig', from: [0, 170], to: 'caul' }] });
  w.until(() => w.seen('ship:strike').length);
  const s = w.ship();
  assert.equal(s.mode, 'struck');
  assert.ok(s.hull === 1 && s.hullMax === 2 && s.speed < 0.01);
  w.run(2.8);
  assert.equal(s.mode, 'struck');
  w.run(0.4);
  assert.notEqual(s.mode, 'struck');
  w.run(4);
  assert.equal(w.seen('ship:strike').length, 1);
});

test('two ships that meet both suffer, once; a slow kiss does no harm', () => {
  const pair = (speed) => {
    const w = watch(chart({ arrivals: [{ t: 0, kind: 'brig', from: [-40, 150], to: 'stell' }, { t: 0, kind: 'brig', from: [40, 150], to: 'caul' }] })).run(1);
    const [a, b] = w.state.ships;
    put(a, -8.5, 100, E, speed); put(b, 8.5, 100, -E, speed);
    for (const s of [a, b]) { s.mode = 'hove'; s.ai.timer = 99; }
    return { w, a, b };
  };
  const hard = pair(4);
  hard.w.run(1.5);
  assert.equal(hard.w.seen('ship:collide').length, 1);
  assert.deepEqual([hard.a.hull, hard.b.hull, hard.a.mode, hard.b.mode], [1, 1, 'struck', 'struck']);
  hard.w.run(2);
  assert.ok(Math.hypot(hard.a.x - hard.b.x, hard.a.y - hard.b.y) > 14, 'nudged apart');
  hard.w.run(60);
  assert.equal(hard.w.seen('ship:collide').length, 1, 'and then they give each other room, though each lies across the other’s way home');
  assert.equal(hard.w.seen('ship:home').length, 2);

  const soft = pair(0.4);
  soft.a.x = -6.5; soft.b.x = 6.5;
  soft.w.run(3);
  assert.equal(soft.w.seen('ship:collide').length, 0);
  assert.deepEqual([soft.a.hull, soft.b.hull], [2, 2]);
});

test('three ships at one harbour mouth together take turns', () => {
  for (const kinds of [['smack', 'smack', 'smack'], ['brig', 'cutter', 'steamer'], ['liner', 'smack', 'barge']]) {
    const w = watch(chart({ arrivals: kinds.map((kind, i) => ({ t: 0, kind, from: [-20 + i * 30, 150], to: 'caul' })) })).run(1);
    w.state.ships.forEach((s, i) => { const a = -0.8 + i * 0.95; put(s, -84 + Math.cos(a) * 46, 60 + Math.sin(a) * 46, Math.atan2(-Math.cos(a), -Math.sin(a))); });
    w.run(45);
    assert.equal(w.seen('ship:collide').length, 0, kinds.join());
    assert.equal(w.seen('ship:home').length, 3, kinds.join());
  }
});

test('sand holds a brig for nine seconds and lets her go unhurt; a smack crosses it slowly', () => {
  const sand = { kind: 'shoal', at: [[0, 90, 9], [3, 96, 7]] };
  const w = southward({ hazards: [sand], arrivals: [{ t: 0, kind: 'brig', from: [0, 170], to: 'caul' }] });
  assert.ok(w.until((s) => s.ships[0].mode === 'aground', 40));
  const t = w.state.t;
  assert.equal(w.seen('ship:aground').length, 1);
  assert.ok(w.until(() => w.seen('ship:refloat').length, 12));
  assert.ok(Math.abs(w.state.t - t - TUNE.trouble.aground) < 0.1);
  assert.equal(w.ship().hull, 2);
  w.run(60);
  assert.equal(w.seen('ship:aground').length, 1, 'she goes round it the second time');
  assert.equal(w.seen('ship:home').length, 1);

  const smack = southward({ hazards: [sand] });
  smack.until((s) => s.ships[0].y < 92);
  smack.run(1);
  assert.ok(smack.ship().speed < 3);
  smack.run(30);
  assert.equal(smack.seen('ship:aground').length, 0);
  assert.equal(smack.seen('ship:home').length, 1);
});

// ---- coming home -----------------------------------------------------------------------------------------------------

test('home is her own harbour; another one still saves everyone', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'smack', from: [-20, 150], to: 'caul', souls: 5 }, { t: 0, kind: 'smack', from: [40, 150], to: 'caul', souls: 4 }] })).run(1);
  put(w.ship('s1'), 56, 80, 2.2);
  w.draw([[56, 80], [84, 60]], 60);
  w.run(60);
  const at = Object.fromEntries(w.seen('ship:home').map((e) => [e.id, e]));
  assert.deepEqual([at.s0.haven, at.s0.own, at.s1.haven, at.s1.own], ['caul', true, 'stell', false]);
  assert.deepEqual(w.state.ledger.map((r) => r.outcome), ['home', 'diverted']);
  assert.deepEqual([w.state.tally.home, w.state.tally.ownPort, w.state.tally.soulsHome], [2, 1, 9]);
});

test('ships bound out are home when they pass the sea gate, and do not turn back into the port they left', () => {
  const w = watch(chart({ havens: [CAUL, STELL, { id: 'sea', x: 5, y: 194, r: 20, face: 0 }], arrivals: [{ t: 0, kind: 'cutter', from: [-74, 62], to: 'sea' }] }));
  w.run(60);
  assert.deepEqual(w.seen('ship:home').map((e) => [e.haven, e.own]), [['sea', true]]);
});

test('at first light whoever is still out there can see for themselves', () => {
  const w = watch(chart({ duration: 40, arrivals: [{ t: 0, kind: 'smack', from: [0, 190], to: 'caul', souls: 6 }, { t: 20, kind: 'barge', from: [0, 190], to: 'stell', souls: 3 }] }));
  w.run(45);
  const { done, tally, ledger } = w.state;
  assert.equal(done.result, 'dawn');
  assert.deepEqual([done.late, ledger[1].outcome, tally.soulsHome, tally.home], [1, 'late', 9, 1]);
  assert.deepEqual(done.lamps, [true, true, false]);
  assert.equal(w.seen('night:end').length, 1);
  const before = JSON.stringify([w.state.tally, w.state.ledger]);
  w.run(40);
  assert.equal(JSON.stringify([w.state.tally, w.state.ledger]), before, 'nothing is counted after the end');
});

test('the night fails when more are lost than it allows', () => {
  const doomed = (allow) => southward({ allow, arrivals: [0, 14, 28].map((t, i) => ({ t, kind: 'smack', from: [i * 2 - 2, 170], to: 'caul' })) }).run(120);
  const w = doomed(1), second = w.seen('ship:sink')[1].t;
  assert.equal(w.state.done.result, 'failed');
  assert.ok(Math.abs(w.state.done.t - second - TUNE.night.mourn) < 0.1);
  assert.deepEqual(w.state.done.lamps, [false, false, false]);
  assert.equal(doomed(3).state.done, null);
  assert.equal(createSim({ night: chart({ allow: 2 }), difficulty: 'gentle' }).state.tally.allow, 4);
  assert.equal(createSim({ night: chart({ allow: 0 }), difficulty: 'hard' }).state.tally.allow, 0);
});

test('when everyone is accounted for, dawn does not dawdle', () => {
  const arrivals = [{ t: 0, kind: 'smack', from: [-30, 160], to: 'caul' }];
  const quick = watch(chart({ early: undefined, duration: 200, arrivals })), story = watch(chart({ early: undefined, duration: 200, arrivals, script: [{ t: 150, type: 'midnight' }] }));
  let clock = 0;
  assert.ok(quick.until((s) => { assert.ok(s.clock >= clock - 1e-9 && s.clock - clock < 0.02, 'the sky never jumps'); clock = s.clock; return s.done; }, 90));
  assert.equal(quick.state.done.result, 'dawn');
  assert.ok(!story.until((s) => s.done, 120), 'but it waits for the bells');
});

test('an endless watch has no dawn, and says how long it lasted', () => {
  const w = watch(ENDLESS);
  w.until((s) => s.done, 900);
  assert.equal(w.state.done.result, 'failed');
  assert.ok(Math.abs(w.state.done.survived - w.state.t) < 0.1);
  assert.equal(w.state.ledger.length, w.state.tally.due);
  assert.ok(w.seen('phase').every((e) => e.phase !== 'dawn'));
});

// ---- the keeper's other tools ----------------------------------------------------------------------------------------

test('the horn stops every ship within earshot, for a while, and then needs its breath', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'cutter', from: [0, 140], to: 'caul' }, { t: 0, kind: 'smack', from: [60, 190], to: 'caul' }] }), { loadout: { hornLevel: 1 } }).run(3);
  const before = w.ship('s0').heading;
  w.step({ ...REST, horn: true });
  assert.equal(w.ship('s0').mode, 'hove');
  assert.notEqual(w.ship('s1').mode, 'hove', 'too far off to hear');
  w.run(2.5);
  assert.ok(w.ship('s0').speed < 0.1 && Math.abs(wrapAngle(w.ship('s0').heading - before)) < 0.05);
  w.step({ ...REST, horn: true });
  assert.equal(w.seen('horn').length, 1);
  w.run(2.2);
  assert.notEqual(w.ship('s0').mode, 'hove');
  assert.ok(w.until((s) => s.horn.ready, 30));
  assert.ok(Math.abs(w.state.t - w.seen('horn')[0].t - TUNE.horn.cool[1]) < 0.1);
  const none = watch(chart()).run(1);
  none.step({ ...REST, horn: true });
  assert.equal(none.seen('horn').length, 0, 'not mended yet');
});

test('a ship held by the horn goes on along her road', () => {
  const w = watch(chart({ arrivals: [{ t: 0, kind: 'smack', from: [0, 140], to: 'caul' }] }), { loadout: { hornLevel: 1 } }).run(1);
  put(w.ship(), 0, 120, S);
  w.draw([[0, 120], [0, 70]], 110);
  w.step({ ...REST, horn: true });
  w.run(4.7);
  assert.equal(w.ship().mode, 'follow');
});

test('a rocket lights the whole sea for six seconds, and there are only so many', () => {
  const night = chart({ hazards: [REEF, { kind: 'reef', at: [[60, 120, 5]] }] });
  const w = watch(night, { loadout: { rockets: 1 } }).run(1);
  w.step({ ...REST, rocket: true });
  w.run(1);
  assert.ok(w.state.seen['reef-0'] > 0.9 && w.state.seen['reef-1'] > 0.9 && w.state.rockets.left === 0);
  w.run(4.9);
  assert.ok(w.state.rockets.active > 0);
  w.run(0.3);
  assert.equal(w.state.rockets.active, 0);
  w.step({ ...REST, rocket: true });
  assert.equal(w.seen('rocket').length, 1);
});

// ---- the sea itself --------------------------------------------------------------------------------------------------

test('wind helps a sail one way and hinders it the other; steam does not care', () => {
  const pace = (kind, windDir) => watch(chart({ weather: { ...CALM, windDir, windSpeed: 1 }, arrivals: [{ t: 0, kind, from: [0, 190], to: 'caul' }], havens: [{ id: 'caul', x: 0, y: 20, r: 5, face: S }] })).run(10).ship().speed;
  assert.ok(pace('brig', S) > pace('brig', 0) * 1.3);
  assert.ok(Math.abs(pace('steamer', S) - pace('steamer', 0)) < 1e-6);
});

test('a gust shoves everyone sideways; a current carries whatever is in it', () => {
  const base = { arrivals: [{ t: 0, kind: 'smack', from: [0, 190], to: 'caul' }], havens: [{ id: 'caul', x: 0, y: 20, r: 5, face: S }] };
  const still = watch(chart(base)).run(9), gust = watch(chart({ ...base, script: [{ t: 5, type: 'gust', dir: E, power: 1 }] })).run(9);
  assert.ok(gust.ship().x - still.ship().x > 4);
  assert.equal(gust.seen('gust').length, 1);
  const run = watch(chart({ ...base, currents: [{ x: 0, y: 160, r: 25, dir: E, speed: 2 }] })).run(13);
  assert.ok(run.ship().x > 5);
});

test('a whirl draws ships in and breaks them', () => {
  const w = watch(chart({ whirls: [{ x: 0, y: 110, r: 26, strength: 1, spin: 1 }], arrivals: [{ t: 0, kind: 'brig', from: [0, 160], to: 'caul' }] })).run(1);
  put(w.ship(), 2, 112, 0, 0);
  w.ship().mode = 'hove'; w.ship().ai.timer = 99;
  w.run(TUNE.weather.whirlBite + 0.5);
  assert.deepEqual(w.seen('ship:strike').map((e) => e.hazard), ['whirl-0']);
});

test('ice holes a small ship led into it; a steamer goes through; and crews finding their own way can see it, for it is white', () => {
  const meet = (kind) => {
    const w = southward({ hazards: [], ice: [{ x: 0, y: 116, r: 4 }], arrivals: [{ t: 0, kind, from: [0, 170], to: 'caul' }] });
    w.until((s) => s.ships[0].y < 132);
    return w.draw([[w.ship().x, w.ship().y], [0, 90]], 100).run(9);
  };
  const smack = meet('smack'), steamer = meet('steamer');
  assert.equal(smack.seen('ice:hit')[0].broken, false);
  assert.equal(smack.seen('ship:sink').length, 1);
  assert.equal(steamer.seen('ice:hit')[0].broken, true);
  assert.equal(steamer.seen('ship:strike').length, 0);
  assert.equal(steamer.state.ice.length, 0);
  const alone = southward({ hazards: [], ice: [{ x: 0, y: 120, r: 4 }] }).run(45);
  assert.ok(!alone.seen('ice:hit').length && alone.seen('ship:home').length === 1);
});

test('lightning shows every rock for a moment', () => {
  const w = southward({ script: [{ t: 3, type: 'lightning', x: 0, y: 200, power: 1 }] }).run(3.1);
  assert.ok(w.state.seen['reef-0'] > 0.5 && w.state.weather.lightning > 0.5);
  w.run(5);
  assert.ok(w.state.seen['reef-0'] < 0.05 && w.state.weather.lightning === 0);
});

// ---- wreckers, the ghost, and the Merrow -----------------------------------------------------------------------------

test('a false light draws in ships that find their own way, and cannot stand to be looked at', () => {
  const night = chart({ wreckers: [{ x: 60, y: 110, t: 1, sites: [[60, 110], [-60, 120]] }], arrivals: [{ t: 0, kind: 'smack', from: [24, 140], to: 'caul' }] });
  const w = watch(night).run(11);
  assert.ok(Math.hypot(w.ship().x - 60, w.ship().y - 110) < 28, 'she makes for the fire');
  const [g] = w.state.wreckers;
  assert.ok(g.lit > 0.99);
  w.run(1.2, { aimX: 60, aimY: 110 });
  assert.ok(g.fear > 0.4 && g.fear < 1);
  w.run(1.2, { aimX: 60, aimY: 110 });
  assert.equal(w.seen('wrecker:scare').length, 1);
  w.run(1);
  assert.ok(g.lit === 0 && g.x === -60, 'they have gone somewhere else');
  w.run(TUNE.wrecker.away);
  assert.equal(w.seen('wrecker:light').length, 2);
});

test('the Annet Grey is not lost twice: she fades and comes again from the north', () => {
  const w = southward({ arrivals: [{ t: 0, kind: 'ghost', from: [0, 170], to: 'caul', souls: 9 }] });
  assert.equal(w.state.tally.due, 0);
  assert.equal(w.state.ledger.length, 0);
  w.until(() => w.seen('ghost:again').length, 60);
  assert.equal(w.seen('ghost:appear').length, 1);
  assert.equal(w.seen('ship:strike').length + w.state.tally.lost, 0);
  assert.ok(w.ship().y > 165 && w.ship().fade < 0.1);
  w.until((s) => s.ships[0].y < 126, 30);
  w.lead(() => !w.seen('ghost:home').length && w.ship(), [[14, 108], [21, 92], [20, 72], [8, 46], [0, 26]], 60);
  assert.equal(w.seen('ghost:home').length, 1);
  assert.equal(w.state.tally.home, 0);
});

const beastNight = (over) => chart({ id: 8, creature: { x: 0, y: 120, heading: E, home: { x: 0, y: 120, r: 20 } }, ...over });

test('the Merrow follows light from further off and faster than any ship', () => {
  const w = watch(beastNight()).run(4), c = w.state.creature;
  assert.equal(c.mode, 'circle');
  w.draw([[c.x + 26, c.y - 10], [c.x + 80, c.y - 40]], 110);
  w.run(1);
  assert.equal(c.mode, 'follow');
  w.run(5);
  assert.ok(c.speed > 7.5 && c.depth < 0.35 && w.seen('creature:surface').length === 1);
  for (let i = 1; i < c.segs.length; i++) assert.ok(Math.hypot(c.segs[i].x - c.segs[i - 1].x, c.segs[i].y - c.segs[i - 1].y) <= TUNE.beast.link + 0.01);
});

test('it shoulders ships aside, and holes the small ones', () => {
  const w = watch(beastNight({ arrivals: [{ t: 0, kind: 'smack', from: [70, 160], to: 'caul' }, { t: 0, kind: 'steamer', from: [-70, 160], to: 'stell' }] })).run(4), c = w.state.creature;
  for (const [id, hull] of [['s0', 0], ['s1', 3]]) {
    const s = w.ship(id);
    w.draw([[c.x, c.y], [c.x + Math.sin(c.heading) * 60, c.y + Math.cos(c.heading) * 60]], 110);
    s.mode = 'hove'; s.ai.timer = 99; s.speed = 0;
    put(s, c.x + Math.sin(c.heading) * 16, c.y + Math.cos(c.heading) * 16, c.heading + E);
    const { x, y } = s;
    assert.ok(w.until(() => w.seen('creature:shove', id).length, 6), id);
    w.run(1.5);
    assert.equal(s.hull, hull, id);
    assert.ok(Math.hypot(s.x - x, s.y - y) > 4, `${id} is thrown clear`);
    w.run(14);
  }
});

test('the horn startles it, until the night it comes instead', () => {
  const w = watch(beastNight(), { loadout: { hornLevel: 1 } }).run(3);
  w.step({ ...REST, horn: true });
  assert.equal(w.state.creature.mode, 'startled');
  const r = Math.hypot(w.state.creature.x, w.state.creature.y);
  w.run(2);
  assert.ok(w.state.creature.depth > 0.85, 'it goes down first');
  w.run(TUNE.beast.startle - 1.9);
  assert.ok(Math.hypot(w.state.creature.x, w.state.creature.y) > r + 25, 'and is a good way off by the end of it');
  assert.equal(w.state.creature.mode, 'circle');

  const late = watch(beastNight({ id: 10 }), { loadout: { hornLevel: 1 } }).run(3);
  late.step({ ...REST, horn: true });
  assert.equal(late.state.creature.mode, 'called');
  assert.equal(late.seen('creature:answer').length, 1);
  late.run(18);
  assert.ok(Math.hypot(late.state.creature.x, late.state.creature.y) < 30 && late.state.creature.speed < 1, 'it lies with its head against the rock');
  assert.ok(late.until((s) => s.creature.mode === 'circle', 30));
});

test('one pass under the storm touches nothing', () => {
  const w = watch(chart({ id: 6, script: [{ t: 2, type: 'creature', do: 'pass' }], arrivals: [{ t: 0, kind: 'smack', from: [0, 180], to: 'caul' }] })).run(20);
  assert.ok(w.state.creature && w.state.creature.depth > 0.7);
  w.run(45);
  assert.equal(w.state.creature, null);
  assert.equal(w.seen('creature:shove').length, 0);
});

// ---- night 12 --------------------------------------------------------------------------------------------------------

const LAST = NIGHTS.find((n) => n.id === 12);

test('the last night: led through three gates and the gap, and set free', () => {
  const w = watch(LAST, { loadout: { hornLevel: 1 } }), { state } = w, { exit } = state.finale;
  let clock = 0;
  const { step } = w;
  w.step = (...a) => { step(...a); assert.ok(state.clock >= clock - 1e-9, 'the clock never runs back'); clock = state.clock; };
  w.lead(() => state.finale.gate < 3 && state.creature, [[-10, 29], [-28, 36], [-40, 44], [-44, 62], [-32, 69], [0, 72], [20, 78], [30, 90], [18, 104], [-5, 107], [-24, 113], [-32, 126]], 300);
  // No road is needed for the last of it. The light is held where the sea is, as the keeper's line says, and it goes.
  while (!state.done && state.t < 600) w.step({ aimX: exit.x, aimY: exit.y, burn: !state.finale.free });
  assert.equal(state.done?.result, 'dawn');
  assert.deepEqual(w.seen('creature:gate').map((e) => e.n), [1, 2, 3]);
  assert.equal(w.seen('creature:free').length, 1);
  assert.deepEqual(state.done.lamps, [true, true, true]);
  assert.equal(w.seen('lamp:starve').length, 0);
  assert.ok(state.done.t > 90 && state.done.t < 420, `took ${state.done.t.toFixed(0)} s`);
  assert.ok(w.seen('night:end')[0].t - w.seen('creature:free')[0].t > 5, 'and there is time to watch it go');
});

test('a scrape sends it down and back to the last gate, never further', () => {
  const w = watch(LAST), c = () => w.state.creature;
  w.run(1).draw([[c().x, c().y], [12, 40], [14, 52]], 60);
  assert.ok(w.until(() => w.seen('creature:scrape').length, 40));
  assert.ok(c().hurt > 0.2 && w.state.finale.scrapes === 1);
  assert.ok(w.until((s) => s.creature.mode === 'rest', 12));
  assert.ok(Math.hypot(c().x - LAST.finale.start.x, c().y - LAST.finale.start.y) < 1);
  assert.equal(w.state.done, null);
});

test('the horn holds it still, and it goes on afterwards', () => {
  const w = watch(LAST, { loadout: { hornLevel: 1 } }), c = () => w.state.creature;
  w.run(1).draw([[c().x, c().y], [20, 26], [34, 30]], 90).run(2);
  assert.equal(c().mode, 'follow');
  w.step({ ...REST, horn: true });
  w.run(4);
  assert.ok(c().mode === 'still' && c().speed < 0.4);
  w.run(TUNE.finale.still - 3.5);
  assert.notEqual(c().mode, 'still');
});

test('the glow waits while the horn holds the ships, so nobody loses her road to it', () => {
  const night = chart({ arrivals: [{ t: 0, kind: 'smack', from: [0, 130], to: 'caul' }] });
  const led = (horn) => {
    const w = watch(night, { loadout: { hornLevel: 2 } }).run(1);
    put(w.ship(), 0, 122, S);
    w.draw([[0, 122], [0, 70], [-20, 60]], 110).run(2);
    if (horn) w.step({ ...REST, horn: true });
    w.run(horn ? TUNE.horn.hold[2] : 0.1);
    const { t } = w.state;
    w.until(() => w.ship().mode === 'hold', 40);
    return { after: w.state.t - t, y: w.ship().y };
  };
  const free = led(false), held = led(true);
  assert.ok(Math.abs(free.y - held.y) < 2.5, `the road takes her as far either way: ${free.y.toFixed(1)} and ${held.y.toFixed(1)}`);
});

test('beyond the light ships give way to each other; inside it they trust the keeper', () => {
  const meet = (x, y, a, b) => {
    const w = watch(chart({ hazards: [], arrivals: [{ t: 0, kind: 'smack', from: [-60, 190], to: 'caul' }, { t: 0, kind: 'smack', from: [60, 190], to: 'caul' }] })).run(0.5);
    const [p, q] = ['s0', 's1'].map((id) => w.ship(id));
    for (const [s, h] of [[p, a], [q, b]]) { put(s, x - Math.sin(h) * 34, y - Math.cos(h) * 34, h); s.ai.haven = { id: 'far', x: x + Math.sin(h) * 400, y: y + Math.cos(h) * 400, r: 8 }; s.ai.error = 0; }
    let least = Infinity;
    for (let i = 0; i < 60 * 16; i++) { w.step(); least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y)); }
    return { least, hits: w.seen('ship:collide').length, bells: w.seen('ship:danger').length };
  };
  for (const [a, b] of [[2.2, -2.2], [1.6, -2.6], [2.9, -1.9], [1.7, -1.5]]) {
    const out = meet(0, 158, a, b), lit = meet(0, 90, a, b);
    assert.ok(out.hits === 0 && out.least > 5, `outside, headings ${a} and ${b}: came within ${out.least.toFixed(1)}`);
    assert.equal(lit.hits, 1, `inside, headings ${a} and ${b}`);
  }
});

test('nobody at the lamp: it waits, and asks, and is not lost', () => {
  const w = watch(LAST).run(60, { idle: true, aimX: NaN, aimY: NaN });
  assert.equal(w.state.done, null);
  assert.ok(w.seen('creature:call').length >= 4 && w.state.clock < 0.2);
});

// The last night in open water beside one reef, begun wherever a test wants it.
const lastFrom = (start, over = {}) => chart({
  id: 12, early: undefined, hazards: [{ kind: 'reef', at: [[0, 70, 6]] }], havens: [],
  finale: { start, gates: [{ x: 40, y: 70, r: 8 }, { x: -40, y: 110, r: 8 }], exit: { x: 0, y: 160, r: 10 } }, ...over,
});

test('at rest it turns its head to the light, so it can always be pointed the right way', () => {
  const w = watch(lastFrom({ x: 40, y: 40, heading: S })), c = w.state.creature;
  w.run(8.5, { aimX: 40, aimY: 62, burn: false });
  assert.ok(Math.abs(c.heading) < 0.3 && Math.hypot(c.x - 40, c.y - 40) < 0.5, `heading ${c.heading.toFixed(2)}`);
  w.draw([[c.x, c.y], [40, 64]], 60).run(10);
  assert.equal(w.state.finale.gate, 1, 'and one short line is then enough');
});

test('a gate counts however it is reached, even drifting to a stop inside', () => {
  const w = watch(lastFrom({ x: 40, y: 50, heading: 0 }));
  w.draw([[40, 50], [40, 62]], 60);
  assert.ok(w.until((s) => s.creature.mode === 'rest', 12) && w.state.finale.gate === 0, 'the line has run out just short of it');
  w.run(4);
  assert.equal(w.state.finale.gate, 1);
});

test('two old scraps of glow do not hand it to and fro', () => {
  const w = watch(lastFrom({ x: 60, y: 40, heading: 0 })), modes = [];
  w.draw([[60, 40], [60, 52]], 60).run(1).draw([[66, 50], [66, 60]], 60);
  for (let i = 0; i < 60 * 9; i++) { w.step(); const { mode } = w.state.creature; if (mode !== modes.at(-1)) modes.push(mode); }
  assert.ok(modes.length <= 5, modes.join(' '));
});

test('led straight at a rock again and again, it scrapes twice and then learns to feel its way round', () => {
  const w = watch(lastFrom({ x: 0, y: 40, heading: 0 }, { finale: { start: { x: 0, y: 40, heading: 0 }, gates: [{ x: 0, y: 100, r: 9 }], exit: { x: 0, y: 160, r: 10 } } }));
  const { state } = w, c = () => state.creature;
  while (state.finale.gate < 1 && state.t < 240) { // the worst of players: always the straight line, through the rock
    if (!['rest', 'follow'].includes(c().mode)) { w.step(); continue; }
    w.draw([[c().x, c().y], [0, Math.min(104, c().y + 36)]], 90).run(5);
  }
  assert.equal(state.finale.gate, 1, `still there after ${state.t.toFixed(0)} s, ${state.finale.scrapes} scrapes`);
  assert.equal(state.finale.scrapes, TUNE.finale.shy);
});

test('it comes up beside a rock without scraping it again before it has moved off', () => {
  const near = 9.05, w = watch(lastFrom({ x: near, y: 70, heading: -0.4 }));
  const { state } = w, c = state.creature, room = Math.min(...state.field.hazards.map((h) => hazardDist(h, c.x, c.y)));
  assert.ok(room > TUNE.finale.clear && room < TUNE.finale.clear + 0.3, `it lies ${room.toFixed(2)} off`);
  w.draw([[near, 70], [near - 4.6, 79], [near - 6, 86]], 60);
  assert.ok(w.until(() => c.mode === 'back', 20), 'led on to the rock');
  assert.ok(w.until(() => c.mode === 'rest', 12));
  w.run(2.5);
  assert.ok(c.mode === 'rest' && Math.hypot(c.x - near, c.y - 70) < 0.5, 'it does not take the same road twice, though it still glows');
  w.draw([[c.x, c.y], [near + 1, 82], [near + 10, 90], [near + 22, 92]], 60).run(12);
  assert.ok(state.finale.scrapes === 1 && c.x > 18, `${state.finale.scrapes} scrapes, now at ${c.x.toFixed(0)}, ${c.y.toFixed(0)}`);
});

test('the last night ends by itself only when nobody has touched the lamp for a long time', () => {
  const night = lastFrom({ x: 60, y: 40, heading: 0 }), often = watch(night), never = watch(night), { patience } = TUNE.finale;
  never.run(patience + 5);
  assert.equal(never.state.done?.result, 'failed');
  often.run(patience - 60).step({ aimX: 80, aimY: 40, burn: true });
  often.run(patience - 60);
  assert.equal(often.state.done, null, 'a slow player is left in peace');
});

// ---- telling the player ----------------------------------------------------------------------------------------------

test('every teaching line is said once, when its moment comes', () => {
  const says = (night, lines, options, act) => {
    const w = watch({ ...night, teach: lines.map((when) => ({ when, text: when })) }, options);
    act(w);
    return w.seen('teach').map((e) => e.text);
  };
  const smacks = [0, 3].map((t, i) => ({ t, kind: 'smack', from: [i * 40 - 20, 160], to: 'caul' }));
  const lit = says(chart({ arrivals: smacks }), ['t:2', 'enter:1', 'enter:2', 'hail:1', 'home:1', 'home:2', 'horn', 'starve'], { loadout: { hornLevel: 1 } }, (w) => {
    w.run(5).draw([[w.ship().x, w.ship().y], [-40, 90], [-84, 60]], 110).step({ ...REST, horn: true });
    w.run(6, { aimX: 0, aimY: 40, burn: true }).run(60).step({ ...REST, horn: true });
  });
  assert.deepEqual([...lit].sort(), ['enter:1', 'enter:2', 'hail:1', 'home:1', 'home:2', 'horn', 'starve', 't:2']);
  assert.deepEqual(says(southwardNight(), ['strike:1', 'lost:1', 'lost:2'], {}, (w) => w.run(70)), ['strike:1', 'lost:1']);
  assert.deepEqual(says(chart({ arrivals: [{ t: 1, kind: 'ghost', from: [0, 160], to: 'caul' }] }), ['ghost', 'enter:1'], {}, (w) => w.run(3)), ['ghost']);
  assert.deepEqual(says(LAST, ['scrape', 'gate:1'], {}, (w) => { w.run(1).draw([[4, 24], [12, 40], [14, 52]], 60).run(14); }), ['scrape']);
  const silent = watch(chart({ teach: [{ when: 't:1' }] })).run(2);
  assert.equal(silent.seen('teach').length, 0, 'a line without words is not said');
});

test('a road drawn for a ship that runs out at sea is worth a word, and nothing else is', () => {
  const night = chart({ arrivals: [{ t: 0, kind: 'smack', from: [0, 130], to: 'caul' }], teach: [{ when: 'lose:1', text: 'a little at a time' }] });
  const begin = (x, y, heading, options) => { const w = watch(night, options).run(1); put(w.ship(), x, y, heading); return w; };
  const told = (w) => [w.seen('ship:lose').length, w.seen('teach').length];

  const out = begin(0, 122, S).draw([[0, 122], [0, 90]], 110);
  out.run(3).draw([[out.ship().x, out.ship().y], [4, 96], [30, 84]], 110);
  assert.deepEqual(told(out), [0, 0], 'being given another road is not losing one');
  out.run(16);
  assert.deepEqual(told(out), [1, 1]);
  assert.equal(out.seen('teach')[0].t, out.seen('ship:lose')[0].t);

  const nearly = begin(-46, 68, -E).draw([[-46, 68], [-64, 63]], 110).run(14);
  assert.deepEqual([...told(nearly), nearly.seen('ship:home').length], [1, 0, 1], 'she has seen her harbour lights by then');

  const held = begin(0, 122, S, { loadout: { hornLevel: 2 } }).draw([[0, 122], [0, 60]], 110).run(7);
  held.step({ ...REST, horn: true });
  held.run(14);
  assert.deepEqual(told(held), [1, 0], 'the horn kept her from it');

  const early = watch({ ...night, havens: [{ id: 'caul', x: 0, y: 24, r: 6, face: S }] }).run(1);
  put(early.ship(), 0, 164, S);
  early.draw([[0, 162], [0, 128], [24, 108]], 110).run(20);
  assert.deepEqual([...told(early), early.seen('ship:hail').length], [1, 1, 0], 'pressed on while she was out of reach: the line was still for her');

  const two = watch({ ...night, arrivals: [...night.arrivals, { t: 0, kind: 'smack', from: [60, 130], to: 'caul' }] }).run(1);
  put(two.ship('s0'), 0, 112, S); put(two.ship('s1'), 44, 96, -E);
  two.draw([[44, 96], [-44, 96]], 110).run(24);
  const [stray, own] = ['s0', 's1'].map((id) => two.seen('ship:lose', id)[0].t);
  assert.ok(stray < own && two.seen('teach')[0].t === own, 'she had only strayed onto it, and that teaches nobody anything');
});

const southwardNight = () => chart({ hazards: [REEF], havens: [{ id: 'caul', x: 0, y: 24, r: 6, face: S }], arrivals: [{ t: 0, kind: 'smack', from: [0, 170], to: 'caul' }] });

// ---- the bots --------------------------------------------------------------------------------------------------------

test('bots play by looking: nothing private is ever read', () => {
  const secret = new Set(['ai', 'arrivals', 'script', 'teach']);
  const veil = (o) => (o === null || typeof o !== 'object' || ArrayBuffer.isView(o) || o instanceof Set || o instanceof Map ? o : new Proxy(o, {
    get(target, k) { if (secret.has(k)) throw new Error(`the bot looked at ${String(k)}`); const v = Reflect.get(target, k); return typeof v === 'function' ? v.bind(target) : v !== null && typeof v === 'object' && !ArrayBuffer.isView(v) ? veil(v) : v; },
  }));
  for (const id of [5, 9, 12]) {
    const w = watch(NIGHTS.find((n) => n.id === id), { loadout: { hornLevel: 1, rockets: 1 } }), bot = createBot({ skill: 0.9, seed: 1 });
    // Its map of notes is keyed by the field, so give it one veil for the whole night.
    const seenField = veil(w.state.field), face = new Proxy(w.state, { get: (s, k) => (k === 'field' ? seenField : veil(s[k])) });
    w.run(45, () => bot.think(face, STEP));
    assert.ok(w.seen('stroke:start').length > 0);
  }
});

test('bots cope with a slow machine, and with none of the tools', () => {
  for (const skill of [0, 0.3, 0.5, 1]) {
    const w = watch(NIGHTS[0]), bot = createBot({ skill, seed: 4 });
    while (w.state.t < 60) {
      const input = bot.think(w.state, 0.1);
      assert.ok(Number.isFinite(input.aimX) && Number.isFinite(input.aimY));
      for (let i = 0; i < 6; i++) w.step(input, STEP);
    }
  }
});

// ---- any frame rate, any hand ----------------------------------------------------------------------------------------

test('a scripted night ends the same at 60 and at 144 frames a second', () => {
  const night = {
    ...NIGHTS[0], early: false, duration: 130, script: [{ t: 40, type: 'gust', dir: 1, power: 0.6 }],
    currents: [{ x: 40, y: 130, r: 20, dir: -1.5, speed: 1.5 }], creature: { x: 60, y: 130, heading: 0, home: { x: 62, y: 128, r: 14 } },
  };
  const keep = (dt) => {
    const w = watch(night, { loadout: { hornLevel: 1 } });
    // Lines drawn by the clock, from where each ship is: what a player's hand would do, at any frame rate.
    for (const [t, id, ...line] of [[18, 's0', [-16, 96], [-60, 72], [-82, 60]], [40, 's1', [18, 116], [-30, 74], [-76, 58]], [62, 's2', [-66, 96], [-80, 64]], [78, 's3', [20, 74], [-40, 66]], [92, 's3', [-36, 66], [-82, 60]], [104, 's4', [4, 84], [-60, 64]]]) {
      w.run(t - w.state.t, REST, dt);
      const s = w.ship(id);
      if (s) w.draw([[s.x, s.y], ...line], 90, dt);
    }
    w.step({ ...REST, horn: true }, dt);
    w.run(131 - w.state.t, REST, dt);
    return { outcomes: w.state.ledger.map((r) => r.outcome), lost: w.state.tally.lost, times: w.state.ledger.map((r) => r.t), at: w.log.filter((e) => e.type === 'ship:home' || e.type === 'ship:strike').map((e) => `${e.type}:${e.id}`) };
  };
  const a = keep(1 / 60), b = keep(1 / 144), c = keep(1 / 97);
  for (const other of [b, c]) {
    assert.deepEqual(other.outcomes, a.outcomes);
    assert.deepEqual(other.at, a.at);
    a.times.forEach((t, i) => assert.ok(Math.abs(t - other.times[i]) < 1.2, `ship ${i}: ${t.toFixed(2)} against ${other.times[i].toFixed(2)}`));
  }
  assert.ok(a.outcomes.includes('home') && new Set(a.outcomes).size > 0);
});

test('any hand on any night: no nonsense, no exceptions, nobody left inside a rock', () => {
  const sound = (o, path = '') => {
    for (const [k, v] of Object.entries(o)) {
      if (k === 'field' || k === 'night') continue;
      if (typeof v === 'number') assert.ok(Number.isFinite(v), `${path}${k} is ${v}`);
      else if (v && typeof v === 'object') sound(v, `${path}${k}.`);
    }
  };
  const nights = [...NIGHTS, ENDLESS];
  for (let run = 0; run < 33; run++) {
    const r = rng(900 + run), base = nights[run % nights.length], tight = run >= nights.length;
    // The second and third time round, everything at once.
    const night = !tight ? base : {
      ...base, whirls: [{ x: r.range(-40, 40), y: r.range(100, 150), r: 22, strength: 1, spin: r.sign() }], currents: [{ x: r.range(-60, 60), y: r.range(60, 160), r: 24, dir: r.range(0, 6), speed: 2 }],
      ice: Array.from({ length: 6 }, () => ({ x: r.range(-80, 80), y: r.range(60, 180), r: r.range(2, 5) })), wreckers: [{ x: 90, y: 60 }], creature: base.finale ? undefined : { x: 0, y: 130 },
      banks: [{ x: 0, y: 100, r: 25, density: 0.6 }], arrivals: (base.arrivals || []).map((a) => ({ ...a, t: a.t * 0.6 })), script: [...(base.script || []), { t: 12, type: 'gust', power: 1 }, { t: 20, type: 'weather', to: { fog: 0.6, sea: 1 }, over: 4 }, { t: 30, type: 'creature', do: 'leave' }],
    };
    const w = watch(night, { seed: run, loadout: { hornLevel: 2, rockets: 3, reach: r.range(1, 1.5) }, difficulty: r.pick(['gentle', 'steady', 'hard']) });
    let x = 0, y = 90, tx = 0, ty = 90, burn = false, last = new Map();
    const stuck = new Map();
    for (let i = 0; i < 6600; i++) {
      if (r.chance(0.02)) { const s = r.chance(0.6) && w.state.ships.length ? r.pick(w.state.ships) : null; tx = s ? s.x : r.range(-130, 130); ty = s ? s.y : r.range(-60, 230); }
      if (r.chance(0.015)) burn = !burn;
      const pace = r.range(0, 6);
      x += Math.max(-pace, Math.min(pace, tx - x)); y += Math.max(-pace, Math.min(pace, ty - y));
      w.step({ aimX: r.chance(0.001) ? NaN : x, aimY: y, burn, horn: r.chance(0.004), rocket: r.chance(0.002), idle: r.chance(0.002) }, r.chance(0.3) ? r.range(0, STEP) : STEP);
      for (const s of w.state.ships) {
        const was = last.get(s.id);
        if (was && was.mode === s.mode && s.mode !== 'gone' && !s.ghost) assert.ok(Math.abs(wrapAngle(s.heading - was.heading)) < 0.03, `run ${run}: ${s.id} ${s.mode} snaps round`);
        last.set(s.id, { heading: s.heading, mode: s.mode });
        if (s.mode === 'home' || s.mode === 'gone' || s.mode === 'sinking') { stuck.delete(s.id); continue; }
        const inside = Math.min(...w.state.field.hazards.filter((h) => h.kind !== 'shoal').map((h) => hazardDist(h, s.x, s.y))) < -0.3;
        stuck.set(s.id, inside ? (stuck.get(s.id) || 0) + 1 : 0);
        assert.ok(stuck.get(s.id) < 60, `run ${run}: ${s.id} (${s.kind}, ${s.mode}) is inside a rock at ${s.x.toFixed(1)}, ${s.y.toFixed(1)}`);
      }
      if (i % 200 === 0) sound(w.state);
    }
    sound(w.state);
    const { tally, ledger } = w.state, count = (o) => ledger.filter((q) => q.outcome === o).length;
    assert.equal(count('home') + count('diverted'), tally.home);
    assert.equal(count('lost'), tally.lost);
    assert.equal(count('home'), tally.ownPort);
  }
});

test('ten ships cost very little', () => {
  const kinds = ['smack', 'cutter', 'brig', 'steamer', 'barge', 'liner', 'whaler', 'smack', 'cutter', 'brig'];
  const w = watch({ ...NIGHTS[2], duration: 900, allow: 99, arrivals: kinds.map((kind, i) => ({ t: 0, kind, from: [-90 + i * 20, 180], to: i % 2 ? 'caul' : 'stell' })) }).run(2);
  const began = performance.now();
  w.run(8, { aimX: 0, aimY: 100, burn: true });
  const each = (performance.now() - began) / 480;
  assert.ok(each < 0.6, `${each.toFixed(3)} ms a step`); // it is about 0.05 on a quiet machine; the rest is room for a busy one
});
