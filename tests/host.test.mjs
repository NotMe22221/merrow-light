// The optional extras offered by the page's host, against a small stand-in for its storage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHost } from '../js/game/host.js';
import { createStore, newSave } from '../js/game/save.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
const settle = () => new Promise((r) => setTimeout(r, 5));

function hostWith({ me = 'u1', docs = {}, fail = false, names = {}, cached = false } = {}) {
  const log = [];
  const snap = (path) => ({ id: path.split('/').pop(), exists: path in docs, data: () => docs[path], metadata: { fromCache: cached } });
  const query = (name, tests = [], sort = null, n = 99) => ({
    where: (f, op, v) => query(name, [...tests, (d) => d[f] === v], sort, n), orderBy: (f, dir) => query(name, tests, [f, dir], n), limit: (k) => query(name, tests, sort, k),
    async get() {
      if (fail) throw { code: 'unavailable' };
      let list = Object.keys(docs).filter((p) => p.startsWith(`${name}/`)).map(snap).filter((d) => tests.every((t) => t(d.data())));
      if (sort) list.sort((a, b) => (sort[1] === 'desc' ? -1 : 1) * (a.data()[sort[0]] - b.data()[sort[0]]));
      return { docs: list.slice(0, n) };
    },
  });
  const db = { doc: (path) => ({ get: async () => snap(path), set: async (v) => { if (fail) throw { code: 'invalid_argument' }; log.push(path); docs[path] = v; } }), collection: (name) => query(name) };
  globalThis.claude = { use: async (name) => ({ db, user: { id: async () => me, profiles: async (ids) => Object.fromEntries(ids.map((i) => [i, { name: names[i] || '' }])) } })[name] ?? null };
  return { docs, log };
}

test('without a host nothing is offered and nothing breaks', async () => {
  delete globalThis.claude;
  const h = createHost();
  assert.equal(h.canSave, false);
  assert.equal(await h.savePicture({}, 'x.png'), 'failed');
  assert.equal(await h.board.read(1), null);
  assert.equal(await h.board.write(1, { home: 3, lost: 1, survived: 60 }), null);
});

test('the board shows one day, best first, and keeps each keeper’s best', async () => {
  const day = 20261225;
  const { docs, log } = hostWith({ names: { a: 'Ada' }, docs: { 'keepers/a': { day, home: 14, lost: 3, survived: 300 }, 'keepers/b': { day: day - 1, home: 50, lost: 0, survived: 900 }, 'keepers/c': { day, home: 'many', lost: 0 } } });
  const h = createHost();
  assert.deepEqual(await h.board.read(day), [{ name: 'Ada', home: 14, lost: 3, you: false }]);
  let rows = await h.board.write(day, { home: 15, lost: 5, survived: 333.4, extra: 'not stored' });
  assert.deepEqual(rows.map((r) => [r.name, r.home, r.you]), [['You', 15, true], ['Ada', 14, false]]);
  assert.deepEqual(docs['keepers/u1'], { day, home: 15, lost: 5, survived: 333 });
  rows = await h.board.write(day, { home: 9, lost: 0, survived: 100 }); // a worse night does not replace a better one
  assert.equal(rows[0].home, 15);
  assert.equal(log.length, 1);
  await h.board.write(day + 1, { home: 2, lost: 0, survived: 50 }); // a new day does
  assert.equal(docs['keepers/u1'].home, 2);
});

test('charts can be left for others, one each, newest first', async () => {
  const { docs } = hostWith({ names: { a: 'Ada' }, docs: { 'charts/a': { title: 'The narrows', code: 'ML1-abc', at: 5 }, 'charts/z': { title: 'Broken', code: 7 } } });
  const h = createHost();
  assert.deepEqual(await h.library.read(), [{ name: 'Ada', title: 'The narrows', code: 'ML1-abc', you: false }]);
  const rows = await h.library.pin('x'.repeat(200), 'ML1-def');
  assert.equal(rows[0].you, true);
  assert.equal(docs['charts/u1'].title.length, 60);
  assert.equal(rows.length, 2);
});

test('a board that cannot be reached is simply absent', async () => {
  hostWith({ fail: true });
  const h = createHost();
  assert.equal(await h.board.read(1), null);
  assert.equal(await h.library.read(), null);
  assert.equal(await h.board.write(1, { home: 1, lost: 0, survived: 1 }), null);
});

test('progress follows the player to another device, and an unconfirmed "nothing there" never overwrites it', async () => {
  mem.clear();
  const theirs = { ...newSave(), night: 7, savedAt: 5000 };
  const { docs, log } = hostWith({ docs: { 'data/users/u1/save': { save: JSON.stringify(theirs), savedAt: 5000, bests: JSON.stringify({ endless: 31, daily: { 20991231: 12 } }) } } });
  const store = createStore();
  let told = 0;
  await store.connect(() => told++);
  assert.equal(told, 1);
  assert.equal(store.save, null, 'nothing changes hands until the game is between nights');
  store.settle();
  assert.equal(store.save.night, 7);
  assert.deepEqual(store.bests, { endless: 31, daily: { 20991231: 12 }, finished: false });
  store.commit({ ...store.save, night: 8 });
  await settle();
  assert.equal(JSON.parse(docs['data/users/u1/save'].save).night, 8);
  assert.ok(log.length > 0);

  mem.clear();
  const cold = hostWith({ cached: true });
  const again = createStore();
  again.save = { ...newSave(), night: 2, savedAt: 1 };
  await again.connect(() => {});
  await settle();
  assert.equal(cold.log.length, 0, 'nothing is written on the strength of a cached miss');
});

test('a log begun before the other device was heard from does not wipe out a longer one', async () => {
  mem.clear();
  const theirs = { ...newSave(), night: 9, savedAt: 5000 };
  const row = () => ({ 'data/users/u1/save': { save: JSON.stringify(theirs), savedAt: 5000 } });
  const { docs } = hostWith({ docs: row() });
  const store = createStore();
  const waiting = store.connect(() => {});
  store.commit({ ...newSave(), startedAt: Date.now() }); // "begin the watch", pressed at once
  await waiting;
  store.commit({ ...store.save, night: 2 });             // and the first night kept
  await settle();
  assert.equal(store.save.night, 2, 'the night being kept is left alone');
  assert.equal(JSON.parse(docs['data/users/u1/save'].save).night, 9, 'and so is the longer log');
  store.settle();
  assert.equal(store.save.night, 9);

  mem.clear(); // but a log started afresh on purpose, once the other was known, stands
  const late = hostWith({ docs: row() });
  const known = createStore();
  await known.connect(() => {});
  known.settle();
  known.commit({ ...newSave(), startedAt: Date.now() });
  await settle();
  assert.equal(JSON.parse(late.docs['data/users/u1/save'].save).night, 1);
});
