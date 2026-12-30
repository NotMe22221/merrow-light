// The shape of the whole game: which screen, which night, what is saved, and who is holding the lamp.
import { STEP } from '../core/const.js';
import { clamp } from '../core/math.js';
import { resolveArrivals } from './arrivals.js';
import { createRecord } from './record.js';
import { createPlateRecorder, drawPlate } from './plate.js';
import { createField } from '../core/field.js';
import { conditions, watchDate, todayWords, dayWords, daySeed, shareText, plateCaption, pictureName, filmCaption } from './describe.js';
import { createReel, LEAST } from './film.js';
import { createVisitor } from './visitor.js';
import { NIGHT_TEXT, LETTERS, PLACES, TEACH, TEACH_BOAT, ENDLESS_TEXT, LAST_ENTRY, HARMONIUM, BRASS, dawnText, endingText } from '../content/story.js';
import { TASKS, loadoutFor, endlessLoadout, hoursEarned, HORN_FROM, ROCKETS_FROM } from '../content/tasks.js';

const LAST_NIGHT = 12;
const LAMP_LABELS = ['Kept until dawn', 'No ship lost', 'Every ship to her own port'];

export function createGame({ view, ui, audio, store, input, fade, content, createSim, createBot, host = null, table = null, cinema = null }) {
  const { NIGHTS, TITLE_NIGHT, makeEndless } = content;
  let mode = 'title';        // what the camera and light are doing: title, dusk, watch, dawn, day, ending
  let scene = null;          // { night, sim, record, driver, kind }
  let paused = false;
  let time = 0;
  let closing = 0;           // seconds since the night ended, while the last ships clear the screen
  let reading = null;        // the page open by daylight
  let played = [];           // the last notes on the harmonium
  let reply = null;          // { in: seconds, ... } while something is making up its mind to answer
  let daySpent = 0;
  let busy = false;          // a scene change is under way
  let called = false;        // the keeper was called away while it was
  let stale = false;         // or the title has something new to say
  let lesson = null;         // the last line of teaching, { text, t }
  let result = null;
  let atTable = false;       // the chart table covers the sea completely: nothing under it needs drawing
  let showing = '';          // the page of the interface that is up

  let page = null;           // and what it was given
  let behind = null;         // while the film of a night is on: the page to come back to

  const show = (name, data) => { showing = name; page = data; ui.show(name, data); };

  const save = () => store.save;
  const settings = () => store.settings;
  const lostBefore = (n) => (save()?.ledger || []).filter((r) => r.outcome === 'lost' && r.night < n).map((r) => r.name);

  // ---- scenes ----------------------------------------------------------------------------------
  function load(def, { kind, loadout, driver = null, difficulty = settings().difficulty }) {
    const night = resolveArrivals(def, kind === 'campaign' || kind === 'replay' ? lostBefore(def.id) : []); // who is lost stays lost
    const touch = matchMedia('(pointer: coarse)').matches;
    const lessons = kind !== 'campaign' ? [] : [...(TEACH[def.id] || []), ...(save().boatIn || def.id === LAST_NIGHT ? [] : [TEACH_BOAT])];
    night.teach = lessons.map((t) => ({ when: t.when, text: (touch && t.touch) || t.text }));
    const sim = createSim({ night, loadout, seed: night.seed, difficulty });
    view.setNight(night, sim.state.field);
    view.setHover({ shipId: null, x: 0, y: 0, active: false });
    scene = { def, night, sim, kind, driver, loadout, difficulty, record: createRecord(night), plate: createPlateRecorder(night), reel: driver ? null : createReel() };
    closing = 0;
    result = lesson = null;
  }

  const loadTitle = () => {
    load(TITLE_NIGHT, { kind: 'title', loadout: endlessLoadout(), driver: createBot({ skill: 1, seed: 7, hand: { swing: 130, drag: 24 } }), difficulty: 'steady' }); // in no hurry: somebody is watching
    if (save()?.finished) scene.visitor = createVisitor(); // it is out there somewhere
  };

  async function change(fn) {
    if (busy) return;
    busy = true;
    try { await fade(fn); } finally {
      busy = false;
      if (called) { called = false; pause(); }
      if (stale) refreshTitle();
    }
  }

  const titleMusic = (again) => audio.scene('title', { free: !!save()?.finished, again }); // free: its tune has the one note it lacked
  function toTitle() {
    return change(() => {
      paused = false;
      loadTitle();
      mode = 'title';
      titleMusic();
      showTitle();
    });
  }
  const tallyOf = (ledger = []) => { const kept = ledger.filter((r) => r.outcome !== 'lost'); return { home: kept.length, lost: ledger.length - kept.length, souls: kept.reduce((a, r) => a + r.souls, 0) }; };
  const unread = (s) => !!s && s.finished && !s.closed; // the lamp was kept to the end, and the last page never read to its foot
  // focus: the entry to come back to
  function showTitle({ focus = null } = {}) {
    stale = false;
    store.settle();
    const s = save(), open = !!s && (s.finished || s.night > 3);
    show('title', {
      canContinue: !!s && (!s.finished || unread(s)), night: s?.night || 1, stage: unread(s) ? 'end' : s?.stage, date: watchDate(s?.night || 1),
      endlessOpen: open, tableOpen: !!table && open, finished: !!s?.finished, signed: s?.finished ? s.signed : '', totals: tallyOf(s?.ledger), bests: store.bests, today: todayWords(), focus,
    });
  }
  // The log may have been found further on, on another device, while the title was up. Never while a page is being turned: what was
  // chosen was chosen in the log as it stood.
  function refreshTitle() {
    if (mode !== 'title' || showing !== 'title') stale = false; else if (busy) stale = true; else showTitle();
  }

  function toDusk(n, straight = false) {
    return change(() => {
      paused = false;
      load(NIGHTS[n - 1], { kind: 'campaign', loadout: loadoutFor(save(), n) });
      mode = 'dusk';
      if (straight) return beginWatch(); // the log has been read: do not make a tired keeper read it twice
      audio.scene('dusk', { night: n, look: scene.night.look });
      show('dusk', duskData(n));
    });
  }
  function duskData(n) {
    const T = NIGHT_TEXT[n], s = save();
    const letters = [];
    const post = LETTERS[n - 1];
    if (post && s.letters[n - 1]) letters.push({ ...post, wet: s.letters[n - 1] === 'wet' });
    if (T.page) letters.push({ ...T.page, wet: false });
    const unlocked = [];
    if (n === HORN_FROM) unlocked.push('The horn is clear.');
    if (n === ROCKETS_FROM) unlocked.push('One rocket a night, to begin with.');
    const expected = n === LAST_NIGHT ? [{ name: 'One vessel', kind: 'merrow', to: 'sea' }]
      : scene.night.arrivals.filter((a) => a.kind !== 'lugger' && a.kind !== 'ghost').map((a) => ({ name: a.name, kind: a.kind, to: a.to, mail: !!a.mail }));
    return { n, date: watchDate(n), title: T.title, paragraphs: T.dusk, letters, conditions: conditions(scene.night), expected, unlocked, failedBefore: s.tries[n] || 0 };
  }

  function beginWatch() {
    if (mode !== 'dusk') return;
    mode = 'watch';
    input.release();
    input.centre();
    const { night, sim } = scene;
    audio.scene('watch', { night: night.id, look: night.look, kind: scene.kind });
    show('watch', { n: night.id, title: NIGHT_TEXT[night.id]?.title || night.title, date: night.date, hasHorn: sim.state.horn.level > 0, hasRockets: sim.state.rockets.left > 0, touch: input.isTouch, endless: !!night.endless });
    view.setSafeArea(ui.safeArea());
  }

  // ---- the camera on the rail ------------------------------------------------------------------
  // A plate is handed to the interface as { n, caption, draw(canvas, cssWidth), save }: it is developed only when it is about to be
  // seen. save() is there when the player can keep a print among their own files; it resolves to 'saved', 'declined' or 'failed'.
  function plateOf(def, plate, tally) {
    const caption = plateCaption(plate.n, def, tally);
    const develop = (canvas, width, dpr) => drawPlate(canvas, plate, def, createField(def), { width, dpr, caption });
    return {
      n: plate.n, caption,
      draw: (canvas, cssWidth) => develop(canvas, cssWidth, Math.min(2, window.devicePixelRatio || 1)),
      get save() { return host?.canSave ? () => host.savePicture(develop(document.createElement('canvas'), 1600, 1), pictureName(def, 'png')) : null; },
    };
  }
  const allPlates = () => Object.entries(save()?.nights || {}).filter(([, v]) => v.plate).map(([n, v]) => plateOf(NIGHTS[n - 1], v.plate, v)).sort((a, b) => a.n - b.n);

  // ---- the night is over -----------------------------------------------------------------------
  const ANNET = { id: 'annet-grey', name: 'Annet Grey', kind: 'brig', from: 'Montrose', to: 'caul', souls: 9, cargo: '', outcome: 'home', note: 'Eleven years late' };
  function bringAnnet(s, n) { s.ghostHome = true; s.ledger.push({ ...ANNET, night: n }); }
  const lasted = (sim) => sim.state.done?.t ?? sim.state.t; // the sea goes on for a while after the lamp is out

  function nightOver() {
    const { sim, night, record, kind } = scene;
    if (kind === 'endless' || kind === 'daily') return endlessOver();
    if (kind === 'replay') return replayOver();
    if (kind === 'chart') return chartOver();
    const failed = sim.done?.result === 'failed' || sim.state.done?.result === 'failed';
    const s = save(), n = night.id;
    const homeCounts = {};
    for (const r of s.ledger) if (r.outcome === 'home') homeCounts[r.name] = (homeCounts[r.name] || 0) + 1;
    result = record.close(sim.state, { failed, tries: s.tries[n] || 0, homeCounts });

    if (failed) {
      s.tries[n] = (s.tries[n] || 0) + 1;
      store.commit(s);
    } else {
      s.ledger = s.ledger.filter((r) => r.night !== n).concat(result.rows);
      if (result.text.ghostHome) bringAnnet(s, n);
      if (result.savedCrewIds.size) s.boatIn = true;
      s.nights[n] = { lamps: result.lamps, home: result.home, lost: result.lost, soulsHome: result.soulsHome, soulsLost: result.soulsLost, plate: scene.plate.finish() };
      const mail = result.rows.find((r) => night.arrivals.some((a) => a.mail && a.name === r.name));
      if (LETTERS[n] && mail) {
        if (mail.outcome !== 'lost') s.letters[n] = 'dry';
        else if (result.savedCrewIds.has(mail.id)) s.letters[n] = 'wet';
      }
      s.hours = hoursEarned({ lost: result.lost, allHome: result.lamps[2] });
      if (n === LAST_NIGHT) { s.finished = true; s.stage = 'dusk'; store.setBest('finished', true); } else { s.night = n + 1; s.stage = 'day'; }
      store.commit(s);
    }
    if (n === LAST_NIGHT && !failed) return toEnding();

    mode = 'dawn';
    audio.scene('dawn', { failed, clean: result.lamps[1], night: n });
    show('dawn', {
      film: filmable(), n, date: watchDate(n), title: NIGHT_TEXT[n].title, failed, lamps: result.lamps, lampLabels: LAMP_LABELS,
      entries: failed ? result.rows : s.ledger.filter((r) => r.night === n), soulsHome: result.soulsHome, soulsLost: result.soulsLost,
      paragraphs: dawnText(n, result.text), hoursEarned: failed ? 0 : s.hours,
      plate: failed ? null : plateOf(night, s.nights[n].plate, s.nights[n]),
    });
  }

  // A night of the player's own drawing. Nothing goes in the log.
  function chartOver() {
    const { sim, night, record } = scene;
    const failed = sim.state.done?.result === 'failed';
    result = record.close(sim.state, { failed, tries: 0, homeCounts: {} });
    mode = 'dawn';
    audio.scene('dawn', { failed, clean: result.lamps[1], night: 0 });
    show('dawn', {
      film: filmable(), n: 0, date: '', title: night.title, failed, lamps: result.lamps, lampLabels: LAMP_LABELS, forward: 'Back to the chart table',
      entries: result.rows, soulsHome: result.soulsHome, soulsLost: result.soulsLost, paragraphs: [], hoursEarned: 0,
      plate: failed ? null : plateOf(night, scene.plate.finish(), result),
    });
  }

  // A night kept again from the log: the log keeps the better of the two.
  const lampCount = (l) => (l || []).filter(Boolean).length;
  function replayOver() {
    const { sim, night, record } = scene;
    const failed = sim.state.done?.result === 'failed', s = save(), n = night.id, was = s.nights[n];
    result = record.close(sim.state, { failed, tries: 0, homeCounts: {} });
    const undone = result.rows.some((r) => r.outcome === 'lost' && s.ledger.some((x) => x.night > n && x.name === r.name)); // lost now, and yet she came by again
    const better = !failed && !undone && (!was || lampCount(result.lamps) > lampCount(was.lamps) || (lampCount(result.lamps) === lampCount(was.lamps) && (result.lost < was.lost || (result.lost === was.lost && result.soulsHome > was.soulsHome))));
    const kept = { lamps: result.lamps, home: result.home, lost: result.lost, soulsHome: result.soulsHome, soulsLost: result.soulsLost, plate: scene.plate.finish() };
    if (better) {
      s.ledger = s.ledger.filter((r) => r.night !== n || r.id === ANNET.id).concat(result.rows);
      s.nights[n] = kept;
    }
    const late = !failed && result.text.ghostHome && !s.ghostHome;
    if (late) bringAnnet(s, n);
    if (better || late) store.commit(s);
    if (n === LAST_NIGHT && !failed) return toEnding();
    mode = 'dawn';
    audio.scene('dawn', { failed, clean: result.lamps[1], night: n });
    show('dawn', {
      film: filmable(), n, date: watchDate(n), title: NIGHT_TEXT[n].title, failed, lamps: result.lamps, lampLabels: LAMP_LABELS, replay: true, better,
      entries: result.rows, soulsHome: result.soulsHome, soulsLost: result.soulsLost, paragraphs: [], hoursEarned: 0,
      plate: failed ? null : plateOf(night, kept, kept),
    });
  }

  function endlessOver() {
    const { sim, night, kind } = scene;
    const T = sim.state.tally, survived = lasted(sim), daily = kind === 'daily';
    const before = daily ? store.bests.daily[night.day] || 0 : store.bests.endless;
    store.setBest(daily ? 'daily' : 'endless', T.home, night.day);
    mode = 'dawn';
    audio.scene('dawn', { failed: true });
    show('endlessOver', {
      film: filmable(),
      board: daily && host ? host.board.read(night.day) : null, // a promise of [{ name, home, lost, you }], or of null
      survived, home: T.home, lost: T.lost, souls: T.soulsHome, best: Math.max(before, T.home), isBest: T.home > before, daily, shareText: shareText({ daily, home: T.home, lost: T.lost, survived, date: daily ? dayWords(night.day) : '' }),
    });
  }

  function toEnding() {
    const s = save();
    mode = 'ending';
    audio.scene('ending');
    show('ending', {
      film: filmable(),
      paragraphs: endingText({ ghostHome: s.ghostHome, letters: s.letters }),
      entries: s.ledger, last: LAST_ENTRY, plates: allPlates(), brass: { names: BRASS, year: 1900, signed: s.signed },
      totals: tallyOf(s.ledger),
    });
  }
  // The last page again, for somebody who was called away from it.
  function backToEnding() {
    return change(() => {
      paused = false;
      load(NIGHTS[LAST_NIGHT - 1], { kind: 'campaign', loadout: loadoutFor(save(), LAST_NIGHT) });
      toEnding();
    });
  }

  // ---- the night again, as a film ----------------------------------------------------------------
  const filmable = () => !!cinema && (scene.reel?.time || 0) >= LEAST;
  function showFilm() {
    if (!filmable() || (mode !== 'dawn' && mode !== 'ending')) return;
    return change(() => {
      const { night, loadout, difficulty, reel, kind } = scene, { tally } = scene.sim.state;
      const sim = createSim({ night, loadout, seed: night.seed, difficulty });
      behind = { mode, showing, page };
      const caption = filmCaption(night, { kind, tally, survived: lasted(scene.sim) });
      view.setNight(night, sim.state.field);
      view.setHover({ shipId: null, x: 0, y: 0, active: false });
      view.setSafeArea({ top: 0, right: 0, bottom: 0, left: 0 });
      mode = 'film';
      cinema.open({ night, sim, reel, caption, copy: !!host?.canSave });
      audio.scene('film', { night: night.id, look: night.look, seconds: cinema.seconds });
      show('film', { ...caption, seconds: cinema.seconds, over: false, keep: null });
    });
  }
  function rollFilm(dt) {
    if (cinema.frame(dt) || page.over) return;
    show('film', { ...page, over: true });
    const { night } = scene;
    cinema.file().then((f) => { if (f && showing === 'film') show('film', { ...page, keep: () => host.saveFile(f.data, pictureName(night, f.ext)) }); });
  }
  function closeFilm() {
    if (mode !== 'film') return;
    return change(() => {
      cinema.close();
      view.setNight(scene.night, scene.sim.state.field);
      mode = behind.mode;
      audio.scene(mode, { night: scene.night.id, again: true });
      show(behind.showing, { ...behind.page, again: true }); // it has been read: nothing need write itself out a second time
    });
  }

  // ---- daylight --------------------------------------------------------------------------------
  function toDay() {
    return change(() => {
      paused = false;
      const n = save().night - 1;
      if (!scene || scene.kind !== 'campaign' || scene.night.id !== n) load(NIGHTS[n - 1], { kind: 'campaign', loadout: loadoutFor(save(), n) });
      mode = 'day';
      reading = null;
      daySpent = 0;
      audio.scene('day', { night: n });
      showDay();
    });
  }
  const isOpen = (p, day, s) => day >= p.from && (!p.needs || s.placesRead.includes(p.needs)) && (!p.needsLetter || !!s.letters[p.needsLetter]);
  function showDay() {
    const s = save(), day = s.night - 1;
    show('day', {
      n: day, date: watchDate(s.night), hours: s.hours + daySpent, spent: daySpent, light: dayLight(), reading,
      tasks: TASKS.filter((t) => day >= t.from).map((t) => {
        const level = s.levels[t.id] || 0;
        return { id: t.id, name: t.name, effect: t.effect, level, max: t.max, cost: t.cost, locked: level >= t.max, affordable: level < t.max && s.hours >= t.cost };
      }),
      places: PLACES.filter((p) => isOpen(p, day, s)).map((p) => ({ id: p.id, name: p.name, hint: p.hint, cost: 1, done: s.placesRead.includes(p.id), isNew: p.from === day, affordable: s.hours >= 1 })),
    });
  }
  const dayLight = () => { const s = save(); const all = s.hours + daySpent; return all ? s.hours / all : 0; };
  function doTask(id) {
    const s = save(), t = TASKS.find((x) => x.id === id);
    if (mode !== 'day' || !t || (s.levels[id] || 0) >= t.max || s.hours < t.cost) return;
    s.levels[id] = (s.levels[id] || 0) + 1;
    s.hours -= t.cost;
    daySpent += t.cost;
    store.commit(s);
    audio.ui('stamp');
    showDay();
  }
  function visit(id) {
    const s = save(), p = PLACES.find((x) => x.id === id);
    if (mode !== 'day' || !p || !isOpen(p, s.night - 1, s)) return;
    if (!s.placesRead.includes(id)) {
      if (s.hours < 1) return;
      s.hours -= 1;
      daySpent += 1;
      s.placesRead.push(id);
      store.commit(s);
    }
    reading = { title: p.name, paragraphs: p.text, found: p.found };
    if (id === 'harmonium') reading.keys = { low: HARMONIUM.low, high: HARMONIUM.high, said: '' };
    played = [];
    reply = null;
    audio.ui('page');
    showDay();
  }
  function closeReading() {
    reading = reply = null;
    showDay();
  }
  // A key of the harmonium, pressed or let go.
  function key(note, down) {
    if (!reading?.keys) return;
    const pitch = note % 12, whole = store.bests.finished, dead = pitch === HARMONIUM.dead && !whole;
    audio.key(note, down, dead);
    if (!down) return;
    if (pitch === HARMONIUM.dead) { played = []; return say(dead ? HARMONIUM.deadKey : HARMONIUM.mended); }
    played = [...played, pitch].slice(-3);
    if (played.join() !== HARMONIUM.call.join()) return;
    played = [];
    const day = save().night - 1, answer = HARMONIUM.replies.filter((x) => day >= x.from).pop();
    if (answer) reply = { ...answer, in: answer.how === 'close' ? 0.25 : 1.8 };
  }
  function say(text) {
    if (reading.keys.said === text) return;
    reading.keys.said = text;
    showDay();
  }
  function listen(dt) {
    if (!reply || (reply.in -= dt) > 0) return;
    const { how, text } = reply;
    reply = null;
    audio.answer(how);
    say(text);
  }

  // ---- choices from the interface --------------------------------------------------------------
  function start(what) {
    if (what === 'new') { store.begin(); return toDusk(1); }
    if (what === 'continue') return !save() ? start('new') : unread(save()) ? backToEnding() : save().stage === 'day' ? toDay() : toDusk(save().night);
    const daily = what === 'daily';
    return change(() => {
      paused = false;
      const day = daySeed();
      load(makeEndless({ seed: daily ? day : (Date.now() % 1e9) | 0, daily, day }), { kind: daily ? 'daily' : 'endless', loadout: endlessLoadout(), difficulty: 'steady' });
      mode = 'dusk';
      audio.scene('dusk', { look: scene.night.look });
      show('dusk', { n: 0, date: daily ? todayWords() : '', title: daily ? 'Tonight’s sea' : ENDLESS_TEXT.title, paragraphs: daily ? ENDLESS_TEXT.daily : ENDLESS_TEXT.dusk, letters: [], conditions: conditions(scene.night), expected: [], unlocked: [], failedBefore: 0 });
    });
  }
  function replay(n) {
    if (!save()?.nights[n]) return;
    return change(() => {
      paused = false;
      load(NIGHTS[n - 1], { kind: 'replay', loadout: loadoutFor(save(), n) });
      mode = 'dusk';
      beginWatch();
    });
  }
  async function openTable() {
    if (!table || mode !== 'title') return;
    try { await table.fetch(); } catch { return ui.toast('The chart table would not open. Check the connection and try again.'); }
    if (mode !== 'title' || busy) return; // something else was chosen while it was being fetched
    table.open({ kept: Object.keys(save()?.nights || {}).map(Number), onPlay: playChart, onClose: closeTable });
    atTable = true;
  }
  function closeTable() { atTable = false; table.close(); showTitle({ focus: 'table' }); }
  function playChart(def) {
    return change(() => {
      paused = false;
      load(def, { kind: 'chart', loadout: endlessLoadout() });
      atTable = false;
      table.close();
      mode = 'dusk';
      beginWatch();
    });
  }
  function carryOn() {
    if (mode === 'ending') { const s = save(); if (!s.closed) { s.closed = true; store.commit(s); } return toTitle(); }
    if (scene.kind === 'chart') return toTitle().then(openTable);
    if (scene.kind === 'replay') return toTitle().then(() => openScreen('ledger'));
    if (!result) return scene.kind === 'campaign' ? undefined : toTitle();
    return result.text.failed ? toDusk(scene.night.id, true) : toDay();
  }
  function restart() {
    const kind = scene.kind;
    if (kind === 'endless' || kind === 'daily') return start(kind);
    if (kind === 'replay') return replay(scene.night.id);
    if (kind === 'chart') return playChart(scene.def);
    const s = save(), n = scene.night.id;
    if (mode === 'dawn' && result && !result.text.failed) { // keeping a night again: undo what it wrote
      s.ledger = s.ledger.filter((r) => r.night !== n);
      delete s.nights[n]; delete s.letters[n];
      if (n === 11) s.ghostHome = false;
      s.night = n; s.stage = 'dusk'; s.hours = 0;
      store.commit(s);
    }
    return toDusk(n, true);
  }

  function pause() {
    if (busy) { called = true; return; } // as soon as the curtain is up
    if (mode !== 'watch' || paused) return;
    paused = true;
    input.release();
    audio.duck(true); // the menu keeps its own sounds, and the volume sliders can be heard
    show('pause', { n: scene.night.id, kind: scene.kind });
  }
  function resume() {
    if (!paused) return;
    paused = false;
    audio.duck(false);
    show('watch', { resumed: true, n: scene.night.id, title: scene.night.title, date: scene.night.date, hasHorn: scene.sim.state.horn.level > 0, hasRockets: scene.sim.state.rockets.left > 0, touch: input.isTouch, endless: !!scene.night.endless });
    view.setSafeArea(ui.safeArea()); // the window may have been turned or resized meanwhile
    if (lesson && scene.sim.state.t - lesson.t < 9) ui.teach(lesson.text);
  }

  function endDay() {
    if (mode !== 'day') return;
    const s = save();
    s.stage = 'dusk';
    s.hours = 0;
    store.commit(s);
    return toDusk(s.night);
  }

  // While the curtain is down there is nothing to choose: a choice would be written in the log, and its page would never come.
  const open = (fn) => (...a) => (busy ? undefined : fn(...a));
  const hooks = {
    onStart: open(start), onBeginWatch: open(beginWatch),
    onHorn: () => input.press('horn'), onRocket: () => input.press('rocket'),
    onPause: pause, onResume: resume, onRestart: open(restart),
    onQuit: open(() => { audio.duck(false); return toTitle(); }),
    onCarryOn: open(carryOn), onReplay: open(replay), onFilm: open(showFilm), onFilmClose: open(closeFilm), onTask: open(doTask), onPlace: open(visit),
    onCloseReading: open(closeReading), onEndDay: open(endDay), onOpen: open(openScreen),
    onKey: key,
    onSign: (name) => { const s = save(); s.signed = String(name).trim().slice(0, 24); store.commit(s); }, // in the brass, at the very end
    onSetting: (k, v) => applySetting(k, v),
    onSound: (name) => audio.ui(name),
    onBoard: () => (host && scene?.kind === 'daily' ? host.board.write(scene.night.day, { ...scene.sim.state.tally, survived: lasted(scene.sim) }) : Promise.resolve(null)), // resolves to the new rows
  };
  function openScreen(what) {
    if (what === 'title') {
      if (mode !== 'title') return toTitle();
      if (showing === 'ledger') titleMusic(true);
      return showTitle();
    }
    if (what === 'table') return openTable();
    if (what === 'pause') return show('pause', { n: scene.night.id, kind: scene.kind });
    if (what === 'settings') return show('settings', { values: { ...settings() }, from: paused ? 'pause' : 'title' });
    if (what === 'ledger') {
      const ledger = save()?.ledger || [], nights = save()?.nights || {};
      if (mode === 'title' && showing !== 'ledger') audio.scene('ledger');
      const entries = save()?.finished ? [...ledger, { ...LAST_ENTRY, night: LAST_NIGHT }] : [...ledger]; // she is entered, but was not brought home: she was let out
      return show('ledger', { entries, plates: allPlates(), nights, canReplay: mode === 'title' && Object.keys(nights).length > 0, totals: tallyOf(ledger) });
    }
  }
  function applySetting(key, value) {
    if (key) store.setSetting(key, value);
    const s = settings();
    const calm = s.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx, ambience: s.ambience });
    view.setOptions({ quality: s.quality, reducedMotion: calm, calmFlashes: s.calmFlashes || calm });
    ui.setOptions?.({ ...s, reducedMotion: calm });
  }

  // ---- every frame -----------------------------------------------------------------------------
  const running = () => scene && !paused && !busy && (mode === 'watch' || mode === 'title' || (mode === 'dawn' && closing < 30));
  function advance(dt) {
    const { sim, driver, record } = scene;
    let inp;
    if (driver) inp = driver.think(sim.state, dt);
    else if (mode === 'watch') inp = input.sample(dt);
    else inp = { aimX: sim.state.lamp.aim.x, aimY: sim.state.lamp.aim.y, burn: false, horn: false, rocket: false, idle: true };
    const slow = scene.difficulty === 'gentle' && inp.burn && mode === 'watch' ? 0.6 : 1;
    const total = dt * slow;
    const n = Math.max(1, Math.ceil(total / STEP - 1e-6));
    for (let i = 0; i < n; i++) {
      if (mode === 'watch') scene.reel?.add(total / n, inp);
      sim.step(total / n, inp);
      inp = { ...inp, horn: false, rocket: false };
    }
    if (!driver && mode === 'watch') { input.consume(); hover(inp); }
    for (const ev of sim.events.splice(0)) {
      record.event(ev, sim.state);
      if (mode === 'watch') scene.reel?.event(ev);
      scene.plate.event(ev);
      view.event(ev);
      if (mode !== 'title') { audio.event(ev); ui.event(ev); }
      if (ev.type === 'teach' && mode === 'watch') { lesson = { text: ev.text, t: sim.state.t }; ui.teach(ev.text); }
      if (ev.type === 'lamp:starve' && !driver) input.starved();
    }
    if (!sim.state.done) scene.plate.sample(sim.state);
    if (sim.state.done && mode === 'watch') {
      closing += dt;
      if (closing > (sim.state.done.result === 'failed' ? 2.2 : 3.2)) { closing = 0; nightOver(); }
    } else if (mode === 'dawn') closing += dt;
    if (mode === 'title' && showing === 'title' && sim.state.done && !scene.leaving) { // the same quiet evening over again, without shutting out anybody's click
      scene.leaving = true;
      fade(() => { if (mode === 'title' && !busy) loadTitle(); }, true);
    }
  }
  function hover(inp) {
    let best = null, d = 10;
    for (const s of scene.sim.state.ships) {
      if (s.mode === 'home' || s.mode === 'gone' || s.mode === 'sinking') continue;
      if ((s.dark || s.ghost) && s.lit < 0.3 && s.hail < 0.1) continue;
      const k = Math.hypot(s.x - inp.aimX, s.y - inp.aimY);
      if (k < d) { d = k; best = s; }
    }
    view.setHover({ shipId: best ? best.id : null, x: inp.aimX, y: inp.aimY, active: !inp.idle });
  }

  function frame(dt) {
    dt = clamp(dt, 0, 0.1);
    if (!paused) time += dt; else input.wait?.();
    if (atTable && !busy) return audio.update(dt, scene.sim.state);
    if (mode === 'film') return busy && page.over ? undefined : rollFilm(dt);
    if (running()) advance(dt);
    if (mode === 'day') listen(dt);
    if (!scene) return;
    const state = scene.visitor ? scene.visitor.join(scene.sim.state, (ev) => { view.event(ev); audio.event(ev); }) : scene.sim.state;
    view.render(state, paused ? 0 : dt, { mode, time, light: mode === 'day' ? dayLight() : 1 });
    audio.update(paused ? 0 : dt, state);
    if (mode === 'watch') ui.update(dt, state, view);
  }

  return {
    frame, hooks, pause, resume, toTitle, applySetting,
    refreshTitle,
    isLive: () => mode === 'watch' && !paused && !busy,
    // For a page reload under the player: enough to come back to the same evening.
    snapshot: () => ({ at: mode === 'title' ? 'title' : scene?.kind === 'campaign' ? 'campaign' : 'title' }),
    // Used by the test harness only.
    debug: { get mode() { return mode; }, get scene() { return scene; }, get paused() { return paused; }, get busy() { return busy; }, get page() { return page; }, get showing() { return showing; }, toDusk, toDay, toEnding, beginWatch, nightOver, start, store, advance },
  };
}
