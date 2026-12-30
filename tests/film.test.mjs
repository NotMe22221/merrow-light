// The film of a night: the reel keeps what the keeper did, the pacing runs from first frame to last, and a night run again is the same night.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReel, filmLength, pacing } from '../js/game/film.js';
import { createSim } from '../js/sim/sim.js';
import { createBot } from '../js/sim/bot.js';
import { resolveArrivals } from '../js/game/arrivals.js';
import { endlessLoadout } from '../js/content/tasks.js';
import { MOCK_NIGHT } from '../dev/mock.js';

test('a reel gives back exactly what was put in, however long the night', () => {
  const reel = createReel(), inp = (i) => ({ aimX: Math.sin(i) * 80, aimY: i / 7, burn: i % 3 === 0, horn: i % 5 === 0, rocket: i % 11 === 0, idle: i % 2 === 0 });
  for (let i = 0; i < 9000; i++) reel.add(1 / (59 + (i % 4)), inp(i));
  assert.equal(reel.length, 9000);
  for (const i of [0, 1, 4095, 4096, 8999]) { assert.deepEqual(reel.input(i), inp(i)); assert.equal(reel.dt(i), 1 / (59 + (i % 4))); }
});

test('the pace runs from the first frame to the last, never backwards, and slows for the moments', () => {
  const reel = createReel();
  for (let i = 0; i < 240 * 60; i++) reel.add(1 / 60, { aimX: 0, aimY: 0 });
  reel.event({ type: 'midnight', t: 160 });
  reel.event({ type: 'splash', t: 20 });
  assert.equal(reel.moments.length, 1);
  const at = pacing(reel), long = filmLength(reel);
  assert.ok(long >= 14 && long <= 22);
  assert.ok(Math.abs(at(0)) < 1e-9);
  assert.ok(Math.abs(at(long) - reel.time) < 1e-6);
  let was = -1, slowest = Infinity, slowAt = 0;
  for (let s = 0; s <= long; s += 0.05) {
    const t = at(s);
    assert.ok(t >= was);
    if (s > 0.1 && t - was < slowest) { slowest = t - was; slowAt = t; }
    was = t;
  }
  assert.ok(Math.abs(slowAt - 161.5) < 4, `slowest at ${slowAt}`);
});

test('a night run again from its reel is the same night', () => {
  const kinds = ['smack', 'brig', 'cutter', 'steamer', 'barge', 'smack'];
  const night = resolveArrivals({ ...MOCK_NIGHT, arrivals: kinds.map((kind, i) => ({ t: 2 + i * 9, kind, from: [-50 + i * 20, 180], to: i % 2 ? 'stell' : 'caul' })) });
  for (const skill of [0.5, 1]) {
    const make = () => createSim({ night, loadout: endlessLoadout(), seed: night.seed, difficulty: 'steady' });
    const first = make(), bot = createBot({ skill, seed: 5 }), reel = createReel();
    let clock = 0;
    while (!first.state.done && clock < 400) {
      const dt = 1 / 60 + (Math.sin(clock * 9) + 1) / 400; // displays are not that regular
      clock += dt;
      const inp = bot.think(first.state, dt);
      reel.add(dt, inp);
      first.step(dt, inp);
      first.events.length = 0;
    }
    const again = make();
    for (let i = 0; i < reel.length; i++) { again.step(reel.dt(i), reel.input(i)); again.events.length = 0; }
    const facts = ({ state: s }) => ({ t: s.t, done: s.done, tally: s.tally, rows: s.ledger, ships: s.ships.map((q) => [q.id, q.x, q.y, q.mode]), pressure: s.lamp.pressure });
    assert.deepEqual(JSON.parse(JSON.stringify(facts(again))), JSON.parse(JSON.stringify(facts(first))));
  }
});
