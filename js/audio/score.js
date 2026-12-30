// Plays the written music (tunes.js) as a performance (scenes.js, film.js): keeps time, fades one scene into the next, and turns the
// state of the sea into the few numbers a musician would notice.
//
// A scene is one or more parts. A part is a generator that schedules a bar's worth of notes and yields how many beats to wait, so
// a scene reads from top to bottom like a score, and can look up at the sea at every bar line and change its mind.
import { clamp01, damp } from '../core/math.js';
import { lookOf } from './tunes.js';
import { SCENES } from './scenes.js';

const LEVEL = 0.47, LEVELS = { ending: 0.7, film: 0.85 }; // sets the score against the sea: about -28 LUFS over a watch, more where it has the stage to itself
const AHEAD = 1; // seconds of music scheduled in advance: enough to ride out a chart being built

export function createScore(engine, voices) {
  const { ctx, rand, gainNode, to } = engine;
  const mood = { out: 0, boats: 0, danger: 0, strain: 0, clock: 0, phase: 'night', gates: 0 };
  // What the film has heard of the night so far: who is waiting to ring in, how many voices have been lost, seconds of film shown.
  const reel = { at: 0, home: [], lost: 0, signs: [], free: false };
  let run = null, state = null, lastTick = 0, silentSince = 0, silentUntil = 0;
  const leaving = [];

  // The strips a scene plays into, each behind a fader of its own that belongs to this performance only.
  function faders(level) {
    const made = {};
    return {
      get: (strip) => (made[strip] ??= (() => { const g = gainNode(level); g.connect(to(strip)); return g; })()),
      fade: (v, at, seconds) => { for (const g of Object.values(made)) { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(v * level, at, seconds / 4); } },
      drop: () => { for (const g of Object.values(made)) g.disconnect(); },
    };
  }

  // What a part of the score can do. `t` is the time of the bar being written; beats are counted from there.
  function player(R, at) {
    const hum = (x) => rand.range(-x, x); // nobody is exactly in time
    const notesOf = (tune, from, upto, up = 0) => tune.filter((n) => n.beat >= from && n.beat < upto).map((n) => ({ t: (n.beat - from) * R.beat, midi: n.midi + up, dur: n.beats * R.beat, vel: n.beats >= 2 ? 1 : 0.88 }));
    return {
      t: at, rand, mood, reel, data: R.data, look: R.look, ahead: AHEAD,
      get now() { return ctx.currentTime; },
      get beat() { return R.beat; }, set beat(seconds) { R.beat = seconds; }, set tempo(bpm) { R.beat = 60 / bpm; }, get tempo() { return 60 / R.beat; },
      set harmony(chord) { R.harmony.push({ at: this.t, chord }); if (R.harmony.length > 4) R.harmony.shift(); },
      get harmony() { return chordAt(R, this.t); },
      // Sustained chords. kind: harmonium, strings or glass.
      pad(kind, midis, beats, vel, opts = {}) { voices[kind](R.out.get(opts.strip || 'hall'), this.t + (opts.beat || 0) * R.beat, midis, beats * R.beat, { vel, ...opts }); },
      key(midi, beat, vel, opts) { voices.piano(R.out.get('music'), this.t + beat * R.beat + Math.max(0, hum(0.018)), midi, vel * rand.range(0.88, 1.08), opts); },
      tine(midi, beat, vel, opts) { voices.box(R.out.get('music'), this.t + beat * R.beat, midi, vel * rand.range(0.9, 1.05), opts); },
      bell(name, midi, beat, vel, opts) { voices.bell(R.out.get('music'), this.t + beat * R.beat, name, midi, { gain: vel, ...opts }); },
      // A tune on one sustained voice: squeeze, reed, bow or glass. from/upto pick out a stretch of it, in beats.
      sing(voice, tune, vel, { from = 0, upto = Infinity, up = 0, strip = 'hall', ...opts } = {}) {
        voices.line(R.out.get(strip), this.t, notesOf(tune, from, upto, up), { voice, vel, ...opts });
      },
      // A roomful of people on the same tune.
      choir(tune, vel, { from = 0, upto = Infinity } = {}) { voices.singers(R.out.get('hall'), this.t, notesOf(tune, from, upto), { count: 7, vel, loose: 0.5 }); },
      thud(f0, vel, fall = 0.4) { voices.tone(R.out.get('hall'), this.t, { wave: 'bow', f0, rise: 0.018, hold: 0.03, fall, low: 520, gain: vel * 0.32, kind: 'note' }); },
      drum(vel) { voices.tone(R.out.get('hall'), this.t, { f0: 74, f1: 43, slide: 0.14, rise: 0.006, fall: 0.7, gain: vel * 0.5, kind: 'note' }); voices.puff(R.out.get('hall'), this.t, { colour: 'brown', filter: 'lowpass', f0: 260, rise: 0.004, fall: 0.35, gain: vel * 0.7 }); },
      // True once dawn has broken on the watch: verses stop at the next bar line.
      get over() { return R.name === 'watch' && mood.phase === 'dawn'; },
    };
  }

  const chordAt = (R, t) => { let c = null; for (const h of R.harmony) if (h.at <= t + 0.02) c = h.chord; return c; };

  // fade: seconds for what was playing to leave. after: seconds until the new music starts.
  function play(name, data = {}, { fade = 2.2, after = 0.05 } = {}) {
    stop(fade);
    silentUntil = 0;
    if (!SCENES[name]) return;
    const at = ctx.currentTime + after;
    const R = { name, data, look: lookOf(data.look), beat: 1, out: faders(LEVELS[name] || LEVEL), harmony: [], parts: [] };
    for (const part of SCENES[name]) { const p = player(R, at); R.parts.push({ p, steps: part(p) }); }
    run = R;
  }
  function stop(fade) {
    if (!run) return;
    run.out.fade(0, ctx.currentTime, fade);
    leaving.push({ run, at: ctx.currentTime + fade * 2 });
    run = null;
  }
  // A page left a moment ago and opened again: its music has not quite gone, and comes back up where it was. However fast somebody
  // flips between the title and the ledger, there are never more than the two of them.
  function regain(name, free) {
    const i = leaving.findIndex((l) => l.run.name === name && !!l.run.data.free === !!free);
    if (i < 0) return false;
    const [back] = leaving.splice(i, 1);
    stop(1.4);
    silentUntil = 0;
    run = back.run;
    run.out.fade(1, ctx.currentTime, 1.2);
    return true;
  }

  let playing = '';
  function scene(name, data = {}) {
    const key = [name, data.night, data.look, data.failed, data.again, data.free].join();
    // Called twice for the same page: carry on. The ending may already have begun, at the moment when the creature went free.
    if (run && name !== 'watch' && name !== 'film' && key === playing) return;
    if (run?.name === 'ending' && name === 'ending') return;
    playing = key;
    if ((name === 'title' || name === 'ledger') && regain(name, data.free)) return;
    if (name === 'watch') Object.assign(mood, { out: 0, boats: 0, danger: 0, strain: 0, gates: 0 });
    if (name === 'film') Object.assign(reel, { at: 0, home: [], lost: 0, signs: [], free: false, grid: null, landed: null });
    play(name, data, name === 'film' ? { fade: 0.5, after: 0.06 } : { fade: run?.name === 'film' ? 0.5 : 2.2, after: name === 'title' ? 0.3 : 1.2 });
  }

  // Silence, for at least so many seconds or until wake(). May be called every frame. Whoever comes back to an instrument after
  // more than a few bars starts again from the top.
  function hush(seconds = Infinity, fade = 1.5) {
    if (!run) return;
    const t = ctx.currentTime;
    if (!silentUntil) { silentSince = t; run.out.fade(0, t, fade); }
    silentUntil = Math.max(silentUntil, t + seconds);
  }
  function wake() { if (silentUntil) silentUntil = ctx.currentTime; }

  function feel(s, dt, calm) {
    let out = 0, boats = 0, danger = 0;
    for (const v of s.ships) {
      if (v.mode === 'home' || v.mode === 'gone' || v.mode === 'sinking') continue;
      if (v.kind === 'lifeboat') boats++; else out++;
      if (!calm) danger = Math.max(danger, v.danger * (v.fade ?? 1));
    }
    mood.out = damp(mood.out, out, 0.8, dt);
    mood.boats = boats;
    mood.danger = damp(mood.danger, danger, danger > mood.danger ? 3 : 0.8, dt);
    // The ear stops believing an alarm that never stops, so long danger wears its own music down.
    mood.strain = clamp01(mood.strain + (mood.danger > 0.3 ? dt / 14 : -dt / 9));
    mood.clock = s.clock;
    mood.phase = s.phase;
  }

  // dt is game time: 0 while the game is paused. The music goes on through a pause, but nothing is in danger there.
  function tick(s, dt) {
    const now = ctx.currentTime, real = Math.min(0.25, now - lastTick);
    lastTick = now;
    if (s) state = s;
    if (state?.ships) feel(state, real, dt === 0);
    if (run?.name === 'film') reel.at += dt;
    for (let i = leaving.length - 1; i >= 0; i--) if (now > leaving[i].at) { leaving[i].run.out.drop(); leaving.splice(i, 1); }
    if (!run) return;
    if (silentUntil) {
      if (now < silentUntil) return;
      const long = now - silentSince > 4;
      silentUntil = 0;
      if (long) play(run.name, run.data, { fade: 0.1, after: 0.4 }); else run.out.fade(1, now, 0.1);
    }
    for (const part of run.parts) {
      if (now > part.p.t + 0.3) part.p.t = now + 0.08; // the page slept: go on from here rather than play everything that was missed
      while (!part.done && part.p.t < now + part.p.ahead) {
        const step = part.steps.next();
        if (step.done) part.done = true; else part.p.t += step.value * run.beat;
      }
    }
  }

  // What the film takes from the night it is showing. Everything else in it is too fast to be anything but noise.
  function filmed(ev) {
    if (ev.type === 'ship:home') reel.home.push(state?.ships?.find((v) => v.id === ev.id)?.kind || 'smack');
    else if (ev.type === 'ship:sink') { reel.lost++; reel.signs.push('sink'); }
    else if (ev.type === 'midnight' || ev.type === 'creature:surface') reel.signs.push(ev.type);
    else if (ev.type === 'creature:free') { reel.free = true; reel.signs.push(ev.type); }
  }

  return {
    scene, play, stop, hush, wake, tick, filmed, mood,
    gate: (n) => { mood.gates = Math.max(mood.gates, n); },
    // The chord sounding now, so that bells and arrivals can stay in tune with it.
    harmony: () => (run && !silentUntil ? chordAt(run, ctx.currentTime) : null),
    look: () => run?.look || lookOf(state?.night?.look),
    playing: () => run?.name || null,
    get silent() { return !run || silentUntil > 0; },
  };
}
