// Everything the game hears. createAudio() is the interface in docs/CONTRACT.md. All of it may be called at any time and in any order:
// before the first touch it only remembers what was asked for, and starts there when it is allowed to make a sound.
//
// engine.js    the mixing desk: buses, limiter, reverbs, voice counting
// bank.js      whatever is worked out once             voices.js  instruments, and the pieces effects are made of
// tunes.js     the written music                       scenes.js, film.js  how it is performed      score.js  who keeps time
// ambience.js  sea, wind, rain, lamp, ice              chimes.js  the painted glow
// effects.js   ships, lamp and weather                 merrow.js, omens.js  the horn, the creature, the ghost, midnight
// desk.js      interface sounds                        parlour.js  the harmonium
import { createEngine } from './engine.js';
import { createBank } from './bank.js';
import { createVoices } from './voices.js';
import { createScore } from './score.js';
import { createAmbience } from './ambience.js';
import { createChimes } from './chimes.js';
import { createEffects } from './effects.js';
import { createMerrow } from './merrow.js';
import { createOmens } from './omens.js';
import { createDesk } from './desk.js';
import { createParlour } from './parlour.js';

// A phone, or something no stronger: shorter echoes and a longer buffer.
const isSmall = () => (globalThis.navigator?.hardwareConcurrency || 8) <= 4 || !!globalThis.matchMedia?.('(pointer: coarse)').matches;

// context: something to play into other than the speakers, for tests. The rest is for tests too.
export function createAudio({ context = null, seed = 1, lite = isSmall() } = {}) {
  const wish = { volumes: {}, scene: ['title', {}], paused: false }, told = {};
  const cues = []; // things that will happen after so much game time: [{ left, fn }]
  const bank = createBank({ seed, lite }); // fills up while the title is showing, before there is any sound to make
  let rig = null, state = null, asleep = false, broken = false, scene = '', tap = null;

  function build(ctx) {
    const engine = createEngine(ctx, bank, { seed }), voices = createVoices(engine, bank);
    const parts = { engine, bank, voices, later: (left, fn) => { cues.push({ left, fn }); }, sea: () => state };
    parts.score = createScore(engine, voices);
    parts.ambience = createAmbience(parts);
    parts.chimes = createChimes(parts);
    parts.merrow = createMerrow(parts);
    parts.effects = createEffects(parts);
    parts.omens = createOmens(parts);
    parts.desk = createDesk(parts);
    parts.parlour = createParlour(parts);
    return { ctx, ...parts };
  }

  function unlock() {
    if (broken) return;
    if (!rig) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!context && !Context) { broken = true; return; }
      try { rig = build(context || new Context({ latencyHint: lite ? 'balanced' : 'interactive' })); } catch { broken = true; return; } // no sound card: a silent game is still a game
      rig.engine.setVolumes(wish.volumes, 0);
      rig.engine.setPaused(wish.paused);
      start(...wish.scene);
      rig.engine.open();
    }
    if (!asleep && !context && rig.ctx.state !== 'running') rig.ctx.resume().catch(() => {}); // refused until there has been a gesture; the next one asks again
  }

  // data: { night: 1..12 or 0, look, kind, failed, clean, free, again, seconds, clock }. A whole night may be given in place of its number.
  function setScene(name, data = {}) {
    let d = data.night && typeof data.night === 'object' ? { ...data, night: data.night.id, look: data.look ?? data.night.look } : { ...data };
    if (name === 'storm') { name = 'watch'; d.look = 'storm'; }
    if (d.again) d = { ...told[name], ...d }; else told[name] = d; // coming back to a page: in the mood in which it was left
    if (name === 'ledger') d.free ??= told.title?.free; // and the ledger is read in the mood of the title it was opened from
    wish.scene = [name, d];
    duck(false);
    if (rig) start(name, d);
  }
  function start(name, data) {
    cues.length = 0;
    scene = name;
    rig.parlour.letGo();
    if (name === 'watch') rig.chimes.bloom(false);
    rig.score.scene(name, data);
    rig.ambience.scene(name, data);
  }

  // Once a frame. dt is game time, and 0 while the game is paused: nothing that waits on it goes on.
  function update(dt, s) {
    if (s) state = s;
    if (asleep) return;
    bank.work(rig ? 2 : 4);
    if (!rig) return;
    const { engine, score, ambience, parlour } = rig;
    engine.sweep();
    engine.furnish();
    for (let i = 0; i < cues.length; i++) cues[i].left -= dt;
    for (let i = 0; i < cues.length;) { if (cues[i].left > 0) i++; else { const [c] = cues.splice(i, 1); c.fn(); } }
    const hush = parlour.listening();
    if (hush) score.hush(0.4, 0.6);
    if (scene === 'watch' && state?.creature?.mode === 'outside') score.hush(Infinity, 2.6); // it has stopped, and looked back. Hold your breath
    score.tick(state, dt);
    ambience.update(dt, state, hush);
  }

  // Only a watch makes noises of its own. A film of one takes three or four things from it and makes a tune of them. The sea behind the
  // title is only a picture, except for one visitor (js/game/visitor.js).
  function event(ev) {
    if (!rig || asleep) return;
    if (scene === 'film') rig.score.filmed(ev);
    else if (scene === 'watch') { rig.effects.event(ev); rig.omens.event(ev); }
    else if (scene === 'title' && ev.type === 'creature:surface') rig.omens.visit(ev);
  }

  function setVolumes(v = {}) {
    const music = wish.volumes.music;
    Object.assign(wish.volumes, v);
    if (!rig) return;
    rig.engine.setVolumes(wish.volumes);
    // Whoever moves the music slider during a silence should still hear what they are doing.
    if (music !== undefined && music !== wish.volumes.music && !rig.engine.stats().kinds.note) rig.voices.harmonium(rig.engine.to('hall'), rig.ctx.currentTime, [50, 57, 62, 64], 0.9, { vel: 0.4, attack: 0.12, release: 0.9 });
  }
  function duck(on) {
    wish.paused = !!on;
    rig?.engine.setPaused(wish.paused);
  }

  // The tab is hidden. The gate shuts first, so that neither end of it is a click.
  function suspend() {
    if (asleep) return;
    asleep = true;
    if (!rig || context) return;
    rig.parlour.letGo();
    rig.engine.shut();
    setTimeout(() => { if (asleep) rig.ctx.suspend().catch(() => {}); }, 90);
  }
  function resume() {
    if (!asleep) return;
    asleep = false;
    if (!rig || context) return;
    rig.ctx.resume().catch(() => {});
    rig.engine.open();
  }

  return {
    unlock, setVolumes, scene: setScene, update, event, suspend, resume, duck,
    ui(name) { if (rig && !asleep) rig.desk(name); },
    key(midi, down, dead = false) { if (rig && (!asleep || !down)) rig.parlour.key(midi, !!down, !!dead); },
    answer(how) { if (rig && !asleep) rig.parlour.answer(how); },
    // What is heard, for a recorder. Null while nothing can be: a recorder given a track that carries no samples writes an empty file.
    stream() {
      if (rig?.ctx.state !== 'running' || !rig.ctx.createMediaStreamDestination) return null;
      if (!tap) {
        tap = rig.ctx.createMediaStreamDestination();
        rig.engine.tap(tap);
        const nothing = new ConstantSourceNode(rig.ctx, { offset: 0 }); // for the same reason: with every slider down there is still silence to write
        nothing.connect(tap);
        nothing.start();
      }
      return tap.stream;
    },
    // For the sound board and the tests.
    stats: () => (rig ? { ...rig.engine.stats(), cues: cues.length, scene, playing: rig.score.playing(), silent: rig.score.silent, bank: bank.stats(), context: rig.ctx.state } : null),
  };
}
