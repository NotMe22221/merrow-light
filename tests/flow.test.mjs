// The campaign's plumbing, with stand-ins for the renderer, interface, audio and simulation.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
globalThis.matchMedia = () => ({ matches: false });

const { createGame } = await import('../js/game/flow.js');
const { createStore, newSave } = await import('../js/game/save.js');
const { NIGHT_TEXT, LETTERS } = await import('../js/content/story.js');

const nightDef = (id) => ({
  id, date: '', title: NIGHT_TEXT[id]?.title || 'x', duration: 5, seed: id, look: 'clear', allow: 1,
  weather: { sea: 0.2, windDir: 0.5, windSpeed: 0.3, fog: 0, rain: 0, snow: 0, moon: 0.5, aurora: 0 }, havens: [], hazards: [],
  arrivals: [{ t: 1, kind: 'smack', from: [0, 150], to: 'caul', name: 'Bonnie Jean' }, { t: 2, kind: 'cutter', from: [0, 150], to: 'caul', name: 'Annie Laurie', mail: true }],
});

function rig(outcomeFor, extras = {}) {
  mem.clear();
  const shown = [], heard = [];
  const createSim = ({ night }) => {
    const out = outcomeFor(night);
    const rows = night.arrivals.map((a, i) => ({ id: `s${i}`, name: a.name, kind: a.kind, from: a.port, to: a.to, souls: a.souls, cargo: a.cargo, outcome: out.outcomes?.[i] ?? 'home', t: 0 }));
    const lost = rows.filter((r) => r.outcome === 'lost').length;
    const state = { t: 0, night, field: {}, ships: [], creature: null, horn: { level: 0 }, rockets: { left: 0 }, lamp: { aim: { x: 0, y: 90 } }, ledger: rows, done: null,
      tally: { due: 2, home: rows.length - lost, lost, ownPort: 2, soulsHome: 9, soulsLost: lost * 4, allow: 1 } };
    const sim = { state, events: [], step(dt) { state.t += dt; if (state.t > 1 && !state.done) { state.done = { result: out.failed ? 'failed' : 'dawn', t: state.t }; sim.events.push(...(out.events || []), { type: 'night:end' }); } } };
    return sim;
  };
  const store = createStore();
  const nop = () => {};
  const game = createGame({
    view: { setNight: nop, render: nop, event: nop, setHover: nop, setSafeArea: nop, setOptions: nop },
    ui: { show: (name, data) => shown.push({ name, data }), update: nop, event: nop, teach: nop, safeArea: () => ({}) },
    audio: { scene: nop, update: nop, event: nop, ui: nop, setVolumes: nop, suspend: nop, resume: nop, duck: nop, key: (...a) => heard.push(['key', ...a]), answer: (how) => heard.push(['answer', how]) },
    input: { sample: () => ({ aimX: 0, aimY: 0, burn: false }), consume: nop, release: nop, centre: nop, press: nop, starved: nop, isTouch: false },
    store, fade: async (fn) => fn(), createSim, createBot: () => ({ think: () => ({}) }),
    content: { NIGHTS: Array.from({ length: 12 }, (_, i) => nightDef(i + 1)), TITLE_NIGHT: nightDef(99), makeEndless: ({ day }) => ({ ...nightDef(98), endless: true, day }) },
    ...extras,
  });
  const last = () => shown[shown.length - 1];
  const keepNight = async () => { game.hooks.onBeginWatch(); // harmless when a second try has already begun
    for (let i = 0; i < 400; i++) game.frame(1 / 60); };
  return { game, store, shown, heard, last, keepNight };
}

test('a clean campaign runs from the first dusk to the ending', async () => {
  const g = rig(() => ({}));
  await g.game.toTitle();
  assert.equal(g.last().name, 'title');
  assert.equal(g.last().data.canContinue, false);
  await g.game.hooks.onStart('new');
  for (let n = 1; n <= 12; n++) {
    assert.equal(g.last().name, 'dusk', `dusk ${n}`);
    assert.equal(g.last().data.n, n);
    const post = LETTERS[n - 1] ? 1 : 0;
    assert.equal(g.last().data.letters.length, post + (n === 10 ? 1 : 0), `letters at dusk ${n}`);
    await g.keepNight();
    if (n === 12) break;
    assert.equal(g.last().name, 'dawn');
    assert.deepEqual(g.last().data.lamps, [true, true, true]);
    assert.ok(g.last().data.paragraphs.length > 0);
    await g.game.hooks.onCarryOn();
    assert.equal(g.last().name, 'day');
    const day = g.last().data;
    assert.equal(day.hours, 4);
    const task = day.tasks.find((t) => t.affordable);
    if (task) { g.game.hooks.onTask(task.id); assert.equal(g.last().data.spent, task.cost); }
    const place = g.last().data.places.find((p) => !p.done && p.affordable);
    if (place) { g.game.hooks.onPlace(place.id); assert.ok(g.last().data.reading.paragraphs.length); g.game.hooks.onCloseReading(); assert.equal(g.last().data.reading, null); }
    await g.game.hooks.onEndDay();
  }
  assert.equal(g.last().name, 'ending');
  assert.equal(g.last().data.entries.length, 24);
  assert.equal(g.last().data.last.name, 'Merrow');
  assert.equal(g.last().data.plates.length, 12);
  assert.match(g.last().data.plates[0].caption, /^25 Dec\. 1899\. .*All in\.$/);
  assert.ok(g.store.save.finished);
  await g.game.hooks.onCarryOn();
  assert.equal(g.last().name, 'title');
  assert.equal(g.last().data.endlessOpen, true);
});

test('failing a night offers it again and writes nothing in the ledger', async () => {
  let fail = true;
  const g = rig((night) => (night.id === 1 && fail ? { failed: true, outcomes: ['lost', 'lost'] } : {}));
  await g.game.hooks.onStart('new');
  await g.keepNight();
  assert.equal(g.last().data.failed, true);
  assert.equal(g.store.save.ledger.length, 0);
  assert.equal(g.store.save.night, 1);
  fail = false;
  await g.game.hooks.onCarryOn();
  assert.equal(g.last().name, 'watch', 'a second try goes straight to the lamp');
  assert.equal(g.store.save.tries[1], 1);
  await g.keepNight();
  assert.equal(g.last().data.failed, false);
  assert.equal(g.store.save.ledger.length, 2);
});

test('a lost regular does not come back, and a drowned mailbag still delivers a wet letter', async () => {
  const g = rig((night) => (night.id === 2 ? { outcomes: ['lost', 'lost'], events: [{ type: 'boat:launch', id: 'b1', of: 's1', souls: 6 }, { type: 'boat:home', id: 'b1', haven: 'rock', souls: 6 }] } : {}));
  await g.game.hooks.onStart('new');
  await g.keepNight(); await g.game.hooks.onCarryOn(); await g.game.hooks.onEndDay();
  await g.keepNight();
  assert.equal(g.store.save.letters[2], 'wet');
  const text = g.last().data.paragraphs.join(' ');
  assert.match(text, /mailbag inside his coat/);
  assert.match(text, /Geordie Rennie/);
  await g.game.hooks.onCarryOn(); await g.game.hooks.onEndDay();
  assert.equal(g.last().data.n, 3);
  assert.equal(g.last().data.letters[0].wet, true);
  const names = g.last().data.expected.map((e) => e.name);
  assert.ok(!names.includes('Bonnie Jean') && !names.includes('Annie Laurie'), names.join());
});

test('keeping a finished night again replaces its page instead of adding to it', async () => {
  const g = rig(() => ({}));
  await g.game.hooks.onStart('new');
  await g.keepNight();
  assert.equal(g.store.save.ledger.length, 2);
  await g.game.hooks.onRestart();
  assert.equal(g.store.save.night, 1);
  assert.equal(g.store.save.ledger.length, 0);
  await g.keepNight();
  assert.equal(g.store.save.ledger.length, 2);
});

test('a save on disk is offered on the title, and a broken one is ignored', async () => {
  const g = rig(() => ({}));
  mem.set('merrow-light.save.v1', JSON.stringify({ ...newSave(), night: 5 }));
  assert.equal(createStore().save.night, 5);
  mem.set('merrow-light.save.v1', '{"v":1,"night":"x"}');
  assert.equal(createStore().save, null);
  mem.set('merrow-light.save.v1', 'not json');
  assert.equal(createStore().save, null);
  assert.ok(g);
});

test('the endless sea records a best and offers a line to share', async () => {
  const g = rig(() => ({ failed: true, outcomes: ['home', 'lost'] }));
  await g.game.hooks.onStart('daily');
  assert.equal(g.last().name, 'dusk');
  await g.keepNight();
  assert.equal(g.last().name, 'endlessOver');
  assert.match(g.last().data.shareText, /1 ship home, 1 lost/);
  assert.equal(g.last().data.isBest, true);
  assert.equal(g.store.save, null);
});

test('an old night can be kept again from the log, which keeps the better of the two', async () => {
  let out = { outcomes: ['home', 'lost'] };
  const g = rig((night) => (night.id === 1 ? out : {}));
  await g.game.hooks.onStart('new');
  await g.keepNight(); await g.game.hooks.onCarryOn(); await g.game.hooks.onEndDay();
  await g.game.hooks.onQuit();
  const at = { night: g.store.save.night, stage: g.store.save.stage, hours: g.store.save.hours };
  g.game.hooks.onOpen('ledger');
  assert.equal(g.last().data.canReplay, true);
  assert.deepEqual(g.last().data.nights[1].lamps, [true, false, false]);

  out = { failed: true, outcomes: ['lost', 'lost'] }; // worse: nothing changes
  await g.game.hooks.onReplay(1); await g.keepNight();
  assert.equal(g.last().name, 'dawn');
  assert.equal(g.last().data.replay, true);
  assert.equal(g.last().data.better, false);
  assert.equal(g.store.save.nights[1].lost, 1);
  assert.equal(g.store.save.ledger.length, 2);

  out = {}; // clean, by way of "keep it again"
  await g.game.hooks.onRestart(); await g.keepNight();
  assert.equal(g.last().data.better, true);
  assert.deepEqual(g.store.save.nights[1].lamps, [true, true, true]);
  assert.equal(g.store.save.ledger.filter((r) => r.outcome === 'lost').length, 0);
  assert.equal(g.store.save.ledger.length, 2);
  assert.deepEqual({ night: g.store.save.night, stage: g.store.save.stage, hours: g.store.save.hours }, at, 'the campaign has not moved');
  await g.game.hooks.onCarryOn();
  assert.equal(g.last().name, 'ledger');
  await g.game.hooks.onReplay(9); // never kept: ignored
  assert.equal(g.last().name, 'ledger');
});

test('a night drawn at the chart table is kept, and leads back to the table', async () => {
  let seat = null, open = false;
  const table = { fetch: async () => {}, open: (s) => { seat = s; open = true; }, close: () => { open = false; } };
  const g = rig(() => ({ outcomes: ['home', 'diverted'] }), { table });
  await g.game.toTitle();
  assert.equal(g.last().data.tableOpen, false, 'not before the fourth night');
  const s = { ...newSave(), night: 5 };
  for (let n = 1; n < 5; n++) s.nights[n] = { lamps: [true, false, false], home: 1, lost: 1, soulsHome: 1, soulsLost: 1 };
  g.store.commit(s);
  g.game.hooks.onOpen('title');
  assert.equal(g.last().data.tableOpen, true);
  await g.game.hooks.onOpen('table');
  assert.ok(open);
  assert.deepEqual(seat.kept, [1, 2, 3, 4]);
  await seat.onPlay({ ...nightDef(0), custom: true, title: 'A bad idea' });
  assert.equal(open, false);
  assert.equal(g.last().name, 'watch');
  await g.keepNight();
  assert.equal(g.last().name, 'dawn');
  assert.equal(g.last().data.title, 'A bad idea');
  assert.equal(g.last().data.forward, 'Back to the chart table');
  assert.match(g.last().data.plate.caption, /^A bad idea\. /);
  assert.equal(g.store.save.ledger.length, 0, 'nothing goes in the log');
  assert.equal(g.store.save.night, 5);
  await g.game.hooks.onRestart();
  await g.keepNight();
  assert.equal(g.last().data.title, 'A bad idea');
  await g.game.hooks.onCarryOn();
  assert.ok(open);
  seat.onClose();
  assert.equal(open, false);
  assert.equal(g.last().name, 'title');
});

test('pausing twice is still paused, and a hidden page never lets the night run on', async () => {
  const g = rig(() => ({}));
  await g.game.hooks.onStart('new');
  g.game.hooks.onBeginWatch();
  g.game.pause();
  g.game.pause();
  assert.equal(g.game.debug.paused, true);
  const t = g.game.debug.scene.sim.state.t;
  for (let i = 0; i < 30; i++) g.game.frame(1 / 60);
  assert.equal(g.game.debug.scene.sim.state.t, t);
  g.game.hooks.onResume();
  assert.equal(g.game.debug.paused, false);
  assert.equal(g.last().name, 'watch');
});

test('the harmonium: a call, an answer, and one key that does not speak', async () => {
  const g = rig(() => ({}));
  await g.game.hooks.onStart('new');
  const toDay = async (n) => { g.store.commit({ ...newSave(), night: n + 1, stage: 'day', hours: 4 }); await g.game.hooks.onStart('continue'); };
  const keys = () => g.last().data.reading.keys;
  const play = (...notes) => { for (const n of notes) { g.game.hooks.onKey(n, true); g.game.hooks.onKey(n, false); } };
  const wait = (s) => { for (let t = 0; t < s; t += 0.05) g.game.frame(0.05); };
  const answers = () => g.heard.filter(([what]) => what === 'answer').map(([, how]) => how);

  await toDay(3);
  g.game.hooks.onPlace('harmonium');
  assert.equal(keys().said, '');
  play(62, 69, 65);
  wait(3);
  assert.deepEqual(answers(), [], 'near is not enough');
  play(66);
  assert.match(keys().said, /does not speak/);
  assert.deepEqual(g.heard.filter(([, n]) => n === 66)[0], ['key', 66, true, true], 'the key goes down and nothing sounds');
  play(62, 69, 64);
  wait(3);
  assert.deepEqual(answers(), ['glass']);

  await toDay(8);
  g.game.hooks.onPlace('harmonium');
  play(74, 69, 64); // any octave will do
  wait(0.5);
  assert.equal(answers().length, 1, 'it takes its time');
  wait(2);
  assert.deepEqual(answers(), ['glass', 'under']);
  g.game.hooks.onCloseReading();
  assert.equal(g.last().data.reading, null);
  g.game.hooks.onKey(62, true); // no keys under the hand any more
  assert.equal(g.heard.filter(([what, n]) => what === 'key' && n === 62).length, 4);

  g.store.setBest('finished', true);
  g.game.hooks.onPlace('harmonium');
  play(66);
  assert.match(keys().said, /speaks/);
});

test('the keeper leaves a name in the brass', async () => {
  const g = rig(() => ({}));
  await g.game.hooks.onStart('new');
  g.store.commit({ ...newSave(), night: 12 });
  await g.game.hooks.onStart('continue');
  await g.keepNight();
  assert.equal(g.last().name, 'ending');
  assert.equal(g.last().data.brass.names.length, 6);
  assert.equal(g.last().data.brass.signed, '');
  g.game.hooks.onSign('  M. Muir, and a great deal more than will fit  ');
  assert.equal(g.store.save.signed, 'M. Muir, and a great dea');
  assert.equal(g.store.bests.finished, true);
  await g.game.hooks.onCarryOn();
  assert.equal(g.last().name, 'title');
  assert.equal(g.last().data.signed, 'M. Muir, and a great dea');
});

test('a night long enough can be seen again, and the page comes back as it was left', async () => {
  const seen = [];
  let frames = 0;
  const cinema = { seconds: 20, open: (o) => seen.push(['open', o.reel.length, o.caption.title, o.copy]), frame: () => ++frames < 5, close: () => seen.push(['close']), file: async () => ({ data: 'film', ext: 'mp4' }) };
  const files = [];
  const host = { canSave: true, savePicture: async () => 'saved', saveFile: async (data, name) => { files.push([data, name]); return 'saved'; }, board: {}, library: {} };
  const g = rig(() => ({}), { cinema, host });
  await g.game.toTitle();
  await g.game.hooks.onStart('new');
  await g.keepNight();
  assert.equal(g.last().name, 'dawn');
  assert.equal(g.last().data.film, false, 'a few seconds are not worth a film');
  await g.game.hooks.onFilm();
  assert.equal(g.last().name, 'dawn');

  g.game.debug.scene.reel = Object.assign(Object.create(null), { time: 100, length: 6000, moments: [] });
  await g.game.hooks.onFilm();
  assert.equal(g.last().name, 'film');
  assert.equal(g.last().data.line, '25 December 1899. 2 ships home, none lost.');
  assert.deepEqual(seen[0], ['open', 6000, NIGHT_TEXT[1].title, true]);
  for (let i = 0; i < 8; i++) g.game.frame(1 / 60);
  await new Promise((r) => setTimeout(r));
  assert.equal(g.last().data.over, true);
  assert.equal(await g.last().data.keep(), 'saved');
  assert.deepEqual(files, [['film', 'Merrow Light, night 1.mp4']]);
  await g.game.hooks.onFilmClose();
  assert.equal(g.last().name, 'dawn');
  assert.equal(g.last().data.again, true);
  assert.equal(g.last().data.n, 1);
  assert.equal(seen.at(-1)[0], 'close');
  await g.game.hooks.onCarryOn();
  assert.equal(g.last().name, 'day');
});

// ---- with a curtain that takes its time -------------------------------------------------------------
const slowly = () => { let lift = null; return { fade: (fn) => new Promise((ok) => { lift = () => { fn(); ok(); }; }), lift: async () => { lift?.(); await null; await null; await new Promise((r) => setTimeout(r, 0)); } }; };
const kept = (n, over = {}) => ({ lamps: [true, true, true], home: 2, lost: 0, soulsHome: 9, soulsLost: 0, ...over });

test('nothing can be chosen while the curtain is down, so nothing is written that is not then shown', async () => {
  const c = slowly(), g = rig(() => ({}), { fade: c.fade });
  g.store.commit({ ...newSave(), night: 3, stage: 'dusk' });
  g.game.hooks.onStart('continue'); await c.lift();
  await g.keepNight();
  g.game.hooks.onCarryOn();                     // towards the day
  g.game.hooks.onEndDay();                      // Enter, while it is still dark
  g.game.hooks.onRestart();                     // and "Keep the watch again"
  assert.equal(g.store.save.hours, 4);
  assert.equal(g.store.save.night, 4);
  await c.lift();
  assert.equal(g.last().name, 'day');
  assert.equal(g.last().data.hours, 4);
  g.game.hooks.onEndDay(); g.game.hooks.onEndDay();
  await c.lift();
  assert.equal(g.last().name, 'dusk');
  assert.equal(g.last().data.n, 4);
  assert.equal(g.game.debug.busy, false);
});

test('somebody called away while the curtain is moving finds the game paused', async () => {
  const c = slowly(), g = rig(() => ({ failed: true }), { fade: c.fade });
  g.game.hooks.onStart('new'); await c.lift();
  await g.keepNight();
  g.game.hooks.onCarryOn();                     // straight at the lamp again
  g.game.pause();                               // the window loses its focus
  await c.lift();
  assert.equal(g.game.debug.paused, true);
  assert.equal(g.last().name, 'pause');
});

test('a longer log that turns up after a choice waits for the next time at the title', async () => {
  const c = slowly(), g = rig(() => ({}), { fade: c.fade });
  const row = { save: JSON.stringify({ ...newSave(), startedAt: 1, savedAt: 5, night: 9 }), savedAt: 5 };
  g.store.commit({ ...newSave(), night: 3 });
  g.game.toTitle(); await c.lift();
  g.game.hooks.onStart('continue');
  globalThis.claude = { use: async (n) => ({ db: { doc: () => ({ get: async () => ({ exists: true, data: () => row, metadata: {} }), set: async () => {} }) }, user: { id: async () => 'me' } })[n] ?? null };
  await g.store.connect(() => g.game.refreshTitle());
  delete globalThis.claude;
  await c.lift();
  assert.equal(g.last().name, 'dusk');
  assert.equal(g.last().data.n, 3);
  assert.equal(g.store.save.night, 3);
  g.game.hooks.onQuit(); await c.lift();
  assert.equal(g.last().data.night, 9);
});

test('the last page can be gone back to until it has been read', async () => {
  const g = rig(() => ({}));
  g.store.commit({ ...newSave(), night: 12, ghostHome: true });
  await g.game.hooks.onStart('continue');
  await g.keepNight();
  assert.equal(g.last().name, 'ending');
  const page = g.last().data.paragraphs;
  const again = createStore();                  // the page is reloaded in the middle of it
  assert.equal(again.save.finished, true);
  await g.game.toTitle();
  assert.deepEqual([g.last().data.canContinue, g.last().data.finished, g.last().data.stage], [true, true, 'end']);
  await g.game.hooks.onStart('continue');
  assert.equal(g.last().name, 'ending');
  assert.deepEqual(g.last().data.paragraphs, page);
  await g.game.hooks.onCarryOn();
  assert.equal(g.last().name, 'title');
  assert.equal(g.last().data.canContinue, false);
  await g.game.hooks.onReplay(12);              // and the twelfth night ends as it ended, however often it is kept
  await g.keepNight();
  assert.equal(g.last().name, 'ending');
});

test('the same sums on the title, on the last page and in the ledger', async () => {
  const g = rig((night) => (night.id === 2 ? { outcomes: ['home', 'lost'] } : {}));
  await g.game.hooks.onStart('new');
  for (let n = 1; n <= 12; n++) { await g.keepNight(); if (n < 12) { await g.game.hooks.onCarryOn(); await g.game.hooks.onEndDay(); } }
  const ending = g.last().data.totals;
  await g.game.hooks.onCarryOn();
  const title = g.last().data.totals;
  g.game.hooks.onOpen('ledger');
  assert.deepEqual(title, ending);
  assert.deepEqual(g.last().data.totals, ending);
  assert.equal(g.last().data.entries.at(-1).name, 'Merrow');
});

test('who was lost on an earlier night does not sail when a later one is kept again', async () => {
  const g = rig((night) => (night.id === 1 ? { outcomes: ['lost', 'home'] } : {}));
  await g.game.hooks.onStart('new');
  for (let n = 1; n <= 2; n++) { await g.keepNight(); await g.game.hooks.onCarryOn(); await g.game.hooks.onEndDay(); }
  await g.game.hooks.onReplay(2);
  assert.ok(!g.game.debug.scene.night.arrivals.some((a) => a.name === 'Bonnie Jean'));
});

test('a night kept again does not drown somebody who came by later', async () => {
  let out = { outcomes: ['lost', 'lost'] };
  const g = rig((night) => (night.id === 2 ? out : {}));
  const s = { ...newSave(), night: 6, stage: 'dusk' };
  s.nights[2] = kept(2, { lamps: [true, false, false], lost: 2, home: 0, soulsHome: 0 });
  s.ledger = [{ night: 2, name: 'Provider', outcome: 'lost', souls: 3 }, { night: 2, name: 'Annie Laurie', outcome: 'lost', souls: 3 }, { night: 5, name: 'Bonnie Jean', outcome: 'home', souls: 4 }];
  g.store.commit(s);
  await g.game.toTitle();
  out = { outcomes: ['lost', 'home'] };         // fewer lost than before, but one of them is the Bonnie Jean, who is home on night 5
  await g.game.hooks.onReplay(2); await g.keepNight();
  assert.equal(g.last().data.better, false);
  assert.equal(g.store.save.ledger.filter((r) => r.night === 2).length, 2);
});

test('the slate says how long the lamp was kept, not how long the sea was looked at, and for which day', async () => {
  const g = rig(() => ({ failed: true }));
  await g.game.hooks.onStart('daily');
  g.game.debug.scene.night.day = 20261224;      // begun before midnight
  await g.keepNight();
  assert.ok(g.game.debug.scene.sim.state.t > 2);
  assert.ok(g.last().data.survived < 1.1);
  assert.match(g.last().data.shareText, /the sea of 24 December/);
});

test('whoever has finished the log may see it again behind the title, and the simulation knows nothing of it', async () => {
  const g = rig(() => ({}));
  await g.game.toTitle();
  assert.equal(g.game.debug.scene.visitor, undefined);
  g.store.commit({ ...newSave(), night: 12, finished: true, closed: true });
  await g.game.toTitle();
  const sim = g.game.debug.scene.sim;
  let near = 0, breaths = 0;
  for (let t = 0; t < 240; t += 0.5) {
    sim.state.t = t;
    const s = g.game.debug.scene.visitor.join(sim.state, () => breaths++), c = s.creature;
    if (c) { assert.ok([c.x, c.y, c.heading, c.depth, ...c.segs.flatMap((q) => [q.x, q.y])].every(Number.isFinite)); near = Math.max(near, c.depth < 0.1 ? 1 : 0); for (const q of c.segs) assert.ok(Math.hypot(q.x, q.y) > 22, 'it swims through the rock'); }
  }
  assert.equal(breaths, 2);
  assert.equal(near, 1);
  assert.equal(sim.state.creature ?? null, null);
});

test('the ledger has its own music, and the title takes up again where it was', async () => {
  const heard = [], nop = () => {};
  const g = rig(() => ({}), { audio: { scene: (name, d) => heard.push(name + (d?.again ? ' again' : '') + (d?.free ? ' free' : '')), update: nop, event: nop, ui: nop, setVolumes: nop, duck: nop } });
  g.store.commit({ ...newSave(), night: 12, finished: true, closed: true });
  await g.game.toTitle();
  g.game.hooks.onOpen('ledger'); g.game.hooks.onOpen('ledger'); g.game.hooks.onOpen('title'); g.game.hooks.onOpen('settings'); g.game.hooks.onOpen('title');
  assert.deepEqual(heard, ['title free', 'ledger', 'title again free']);
});
