// Whose log is it, and which copy? Several devices, tabs and people around one row in the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, newSave } from '../js/game/save.js';

const rest = () => new Promise((r) => setTimeout(r, 4));

// One row for each person, shared by any number of browsers. Each browser has its own localStorage; asleep() makes it answer from
// its cache, as the host does when it is out of touch.
function world(rows = {}) {
  const writes = [];
  const browser = (who = 'ada') => {
    const mem = new Map();
    let cached = null, person = who, gate = null;
    const step = async (fn) => {
      globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
      const snap = (path) => { const from = cached || rows; return { exists: path in from, data: () => from[path], metadata: { fromCache: !!cached } }; };
      const db = { doc: (path) => ({ get: async () => { await gate; return snap(path); }, set: async (v) => { if (cached) throw { code: 'unavailable' }; writes.push(path); rows[path] = v; } }) };
      globalThis.claude = person ? { use: async (n) => ({ db, user: { id: async () => person } })[n] ?? null } : undefined;
      const r = await fn();
      await rest();
      return r;
    };
    return {
      mem, step,
      signIn: (p) => { person = p; }, asleep: (copy) => { cached = copy; }, awake: () => { cached = null; },
      hold: () => { let open; gate = new Promise((r) => { open = r; }); return () => { gate = null; open(); }; },
      // A page of it: a store at the title, as js/game/flow.js uses one.
      page: (atTitle = true) => step(async () => { const s = createStore(); s.connect(() => { if (atTitle) s.settle(); }); return s; }),
    };
  };
  return { rows, writes, browser, row: (who = 'ada') => JSON.parse(rows[`data/users/${who}/save`].save) };
}
const log = (over = {}) => ({ ...newSave(), startedAt: 1000, savedAt: 2000, ...over });
const entry = (save) => ({ save: JSON.stringify(save), savedAt: save.savedAt, bests: '{}' });
const finished = () => log({ night: 12, finished: true, closed: true, signed: 'Ada', savedAt: 5000 });

test('a short new log on another device never replaces a finished one', async () => {
  const W = world({ 'data/users/ada/save': entry(finished()) }), phone = W.browser();
  const open = phone.hold(); // the database is slow tonight
  let page = await phone.page();
  await phone.step(() => page.begin());
  await phone.step(() => page.commit({ ...page.save, night: 2, stage: 'day' })); // the first night kept, and the tab closed at dawn
  await phone.step(open);
  assert.equal(W.row().finished, true);
  page = await phone.page(); // the next evening
  assert.equal(page.save.signed, 'Ada', 'the finished log is there to be gone on with');
  assert.equal(W.row().finished, true);
});

test('nor does an old log that was carried on with before the answer came', async () => {
  const W = world({ 'data/users/ada/save': entry(finished()) }), old = W.browser();
  old.mem.set('merrow-light.save.v1', JSON.stringify(log({ night: 3, savedAt: 1500 })));
  const open = old.hold();
  const page = await old.page(false);
  await old.step(() => page.commit({ ...page.save, night: 4, stage: 'day' }));
  await old.step(open);
  assert.equal(W.row().finished, true);
  assert.equal(page.save.night, 4);
  await old.step(() => page.settle());
  assert.equal(page.save.finished, true);
});

test('a clock that is an hour fast decides nothing', async () => {
  const W = world({ 'data/users/ada/save': entry(finished()) }), fast = W.browser();
  fast.mem.set('merrow-light.save.v1', JSON.stringify(log({ night: 5, savedAt: Date.now() + 3.6e6 })));
  const page = await fast.page();
  assert.equal(page.save.finished, true);
  assert.equal(W.row().finished, true);
});

test('two devices left open: the one that fell behind looks before it writes', async () => {
  const W = world(), a = W.browser(), b = W.browser();
  const A = await a.page();
  await a.step(() => A.begin());
  await a.step(() => A.commit({ ...A.save, night: 2, stage: 'day', hours: 3 }));
  const B = await b.page(false);
  await b.step(() => B.settle());
  assert.equal(B.save.night, 2);
  await a.step(() => A.commit({ ...A.save, night: 12, finished: true }));
  await b.step(() => B.commit({ ...B.save, hours: 2 })); // an hour of an old day spent on the other one
  assert.equal(W.row().finished, true);
  assert.equal(B.save.finished, false, 'nothing changes under anybody’s hands');
  await b.step(() => B.settle());
  assert.equal(B.save.finished, true);
  await b.step(() => B.commit({ ...B.save, signed: 'Ada' })); // and from there on it is one log again
  assert.equal(W.row().signed, 'Ada');
  await a.step(() => A.look());
  await a.step(() => A.settle());
  assert.equal(A.save.signed, 'Ada');
});

test('two tabs of one browser, with nobody signed in', async () => {
  const W = world(), one = W.browser(null);
  one.mem.set('merrow-light.save.v1', JSON.stringify(log({ night: 11 })));
  const A = await one.page(), B = await one.page();
  await one.step(() => A.commit({ ...A.save, night: 12, finished: true, signed: 'Ada' }));
  await one.step(() => B.commit({ ...B.save, night: 12 })); // the forgotten tab keeps its night
  assert.equal(JSON.parse(one.mem.get('merrow-light.save.v1')).signed, 'Ada');
  await one.step(() => B.settle());
  assert.equal(B.save.signed, 'Ada');
});

test('a night kept again on purpose goes back, there and here', async () => {
  const W = world(), a = W.browser();
  const A = await a.page();
  await a.step(() => A.begin());
  await a.step(() => A.commit({ ...A.save, night: 5, stage: 'day' }));
  await a.step(() => A.commit({ ...A.save, night: 4, stage: 'dusk' }));
  assert.equal(W.row().night, 4);
  const again = await a.page();
  assert.equal(again.save.night, 4);
});

test('a log torn up stays torn up, on every device', async () => {
  const W = world({ 'data/users/ada/save': entry(finished()) }), a = W.browser(), b = W.browser();
  const A = await a.page(), B = await b.page();
  await a.step(() => A.begin());
  assert.equal(W.row().finished, false);
  await b.step(() => B.look());
  await b.step(() => B.settle());
  assert.equal(B.save.night, 1, 'the new log, though it is shorter');
  await b.step(() => B.commit({ ...B.save, night: 2, stage: 'day' }));
  assert.equal(W.row().night, 2);
  // But a copy of it that had got further than the one that was torn up is not what anybody meant to throw away.
  const c = W.browser();
  c.mem.set('merrow-light.save.v1', JSON.stringify(log({ night: 3, savedAt: 1200 })));
  const open = c.hold();
  const C = await c.page();
  await c.step(() => C.begin());
  W.rows['data/users/ada/save'] = entry(finished());
  await c.step(open);
  assert.equal(W.row().finished, true);
});

test('a cached answer is not believed', async () => {
  const row = 'data/users/ada/save';
  const W = world({ [row]: entry(finished()) }), a = W.browser();
  a.mem.set('merrow-light.save.v1', JSON.stringify(log({ night: 3 })));
  a.asleep({ [row]: entry(log({ night: 2, savedAt: 1100 })) }); // what this browser remembers of the row
  const A = await a.page();
  assert.equal(A.save.night, 3);
  assert.equal(W.writes.length, 0);
  await a.step(() => A.commit({ ...A.save, night: 4 }));
  assert.equal(W.writes.length, 0);
  a.awake();
  await a.step(() => A.commit({ ...A.save, stage: 'day' }));
  assert.equal(W.row().finished, true);
  await a.step(() => A.settle());
  assert.equal(A.save.finished, true);
});

test('two people in one browser keep a log each', async () => {
  const W = world({ 'data/users/ada/save': entry(finished()) }), one = W.browser('ben');
  const ben = await one.page();
  await one.step(() => ben.begin());
  await one.step(() => ben.commit({ ...ben.save, night: 2, stage: 'day' }));
  await one.step(() => ben.setBest('endless', 40));
  one.signIn('ada');
  const ada = await one.page();
  assert.equal(ada.save.signed, 'Ada');
  assert.equal(ada.bests.endless, 0);
  assert.equal(W.row('ada').finished, true);
  assert.equal(W.row('ben').night, 2);
  one.signIn('ben');
  const back = await one.page();
  assert.equal(back.save.night, 2);
  assert.equal(back.bests.endless, 40);
  assert.equal(W.row('ada').signed, 'Ada');
});

test('bests are kept without a log, and the best of both devices is kept', async () => {
  const W = world(), a = W.browser(), b = W.browser();
  const A = await a.page(), B = await b.page();
  await a.step(() => A.setBest('daily', 12, 20261225));
  await b.step(() => B.setBest('daily', 9, 20261225));
  await b.step(() => B.setBest('endless', 30));
  await b.step(() => B.setBest('daily', 50, 20261224)); // yesterday's sea, finished after midnight
  assert.deepEqual(JSON.parse(W.rows['data/users/ada/save'].bests), { endless: 30, daily: { 20261225: 12 }, finished: false });
  assert.equal(W.rows['data/users/ada/save'].save, null);
});

test('a store that is broken or full of rubbish starts clean', async () => {
  for (const bad of ['{', 'null', '7', '{"v":1,"night":99,"ledger":[]}', '{"v":2}']) {
    const W = world({ 'data/users/ada/save': { save: bad, savedAt: 9, bests: bad } }), a = W.browser();
    a.mem.set('merrow-light.save.v1', bad);
    a.mem.set('merrow-light.bests.v1', bad);
    const A = await a.page();
    assert.equal(A.save, null, bad);
    await a.step(() => A.begin());
    assert.equal(W.row().night, 1);
  }
});
