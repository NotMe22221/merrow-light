// The world when nobody is doing anything: sea, wind, rain, ice, the lamp's own machinery, a village waking up, and something large.
//
// Loops run on the audio clock. Anything that happens once (a splash, an ice crack, an oar) waits on `dt`, so that when the game is
// paused and dt is 0, the night does not go on without the player.
import { clamp01, damp, lerp, smoothstep, wrapAngle } from '../core/math.js';
import { dial } from './engine.js';

// How a scene sounds from where the keeper is. indoors: 0 on the gallery, 1 in the kitchen with the door shut.
// tonight: how much of the chart's own weather is heard (the rest is a quiet sea). So the log is read to the rain it was written in.
const PLACES = {
  title: { sea: 0.24, windSpeed: 0.2, tonight: 0 },
  dusk: { sea: 0.26, windSpeed: 0.3, tonight: 1, indoors: 0.75, clock: true, stove: 0.6 },
  watch: { sea: 0.25, windSpeed: 0.2, tonight: 1, onWatch: true },
  film: { sea: 0.1, windSpeed: 0, tonight: 0, indoors: 0.6 },
  dawn: { sea: 0.2, windSpeed: 0.12, tonight: 0.7, gulls: 0.5 },
  day: { sea: 0.2, windSpeed: 0.2, tonight: 0.3, indoors: 0.3, gulls: 1 },
  ledger: { sea: 0.24, windSpeed: 0.2, tonight: 0, indoors: 0.8, clock: true, stove: 1 },
  ending: { sea: 0.14, windSpeed: 0.04, tonight: 0 },
};

export function createAmbience({ engine, voices, bank }) {
  const { ctx, rand, noise, gainNode, filterNode, steady, to, place } = engine;
  const { strike, puff, tone, line } = voices;

  // --- Loops --------------------------------------------------------------------------------------------------------------

  const start = (buffer, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer; s.loop = true; s.playbackRate.value = rate;
    s.start(ctx.currentTime, rand() * buffer.duration * 0.95);
    return s;
  };
  const hum = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  const panner = (p = 0) => { const n = ctx.createStereoPanner(); n.pan.value = p; return n; };
  // A loop exists only while it can be heard: built when its level leaves zero, taken down a few seconds after it returns there.
  // build() returns { out: its last gain node, sources: [...], and any dials the caller wants }.
  const layer = (build, tau = 0.5) => {
    let on = null, quiet = 0;
    return (level, t, tc = tau) => {
      if (level < 0.0004) {
        if (!on) return null;
        on.level(0, t, tc);
        quiet ||= t;
        if (t - quiet > 5) { for (const s of on.sources) s.stop(); on.out.disconnect(); on = null; quiet = 0; }
        return null;
      }
      quiet = 0;
      if (!on) { on = build(); on.level = dial(on.out.gain, tau); }
      on.level(level, t, tc);
      return on;
    };
  };

  // The sea: a deep surge, two washes that break to left and right by turns, and the hiss of the foam draining off each.
  const sea = layer(() => {
    const out = gainNode(0), body = start(noise.pink, 0.8), deep = start(noise.brown), air = start(noise.white, 0.9);
    const surge = gainNode(0.12), under = gainNode(0);
    deep.connect(filterNode('bandpass', 88, 0.6)).connect(surge).connect(out); // no lower: small speakers would only choke on it
    body.connect(filterNode('bandpass', 190, 0.5)).connect(under).connect(out);
    const wash = [-0.45, 0.45].map((p, i) => {
      const f = filterNode('bandpass', 420, 0.5), g = gainNode(0.08);
      body.connect(f).connect(g).connect(panner(p)).connect(out);
      const h = filterNode('highpass', 2600, 0.6), fizz = gainNode(0.01);
      air.connect(h).connect(filterNode('lowpass', 9500 - i * 1200, 0.3)).connect(fizz).connect(panner(p * 1.3)).connect(out);
      return { f: f.frequency, g: g.gain, h: h.frequency, fizz: fizz.gain };
    });
    out.connect(to('sea'));
    return { out, sources: [body, deep, air], surge: surge.gain, under: under.gain, wash, next: ctx.currentTime + 0.1, side: 0 };
  }, 1.5);

  // One wave arrives. Every value is approached, never jumped to, so waves may overlap as they please.
  function wave(S, t, rough) {
    const size = rand.range(0.45, 1) ** 1.2, w = S.wash[S.side], slow = lerp(1.25, 0.8, rough);
    S.side = 1 - S.side;
    S.surge.setTargetAtTime(0.12 + 0.24 * size, t, 0.75 * slow); S.surge.setTargetAtTime(0.09, t + 1.7 * slow, 1.5 * slow);
    S.under.setTargetAtTime(0.5 * size * rough, t + 0.3, 0.5 * slow); S.under.setTargetAtTime(0.08 * rough, t + 1.6 * slow, 1.2 * slow);
    w.g.setTargetAtTime(0.14 + 0.5 * size, t + 0.8 * slow, 0.42 * slow); w.g.setTargetAtTime(0.05, t + 1.9 * slow, 1.4 * slow);
    w.f.setTargetAtTime(520 + 620 * size, t + 0.8 * slow, 0.35 * slow); w.f.setTargetAtTime(300, t + 1.7 * slow, 1.2 * slow);
    w.fizz.setTargetAtTime(0.022 + 0.11 * size * size * (0.5 + rough), t + 1.3 * slow, 0.28 * slow); w.fizz.setTargetAtTime(0.006, t + 2.2 * slow, 1.5 * slow);
    w.h.setTargetAtTime(1700, t + 1.2 * slow, 0.2); w.h.setTargetAtTime(4300, t + 1.9 * slow, 1.7 * slow); // big bubbles go first, so foam thins as it dies
    return size;
  }

  // Wind: a body of moving air, a howl in the tower, and past a certain strength the gallery rail begins to sing.
  const wind = layer(() => {
    const out = gainNode(0), a = start(noise.pink, 1.05), b = start(noise.white);
    const low = filterNode('bandpass', 260, 0.7), howl = filterNode('bandpass', 480, 6), rail = [filterNode('bandpass', 760, 34), filterNode('bandpass', 1015, 30)];
    const gl = gainNode(0.5), gh = gainNode(0), gr = [gainNode(0), gainNode(0)];
    a.connect(low).connect(gl).connect(out); a.connect(howl).connect(gh).connect(out);
    rail.forEach((f, i) => b.connect(f).connect(gr[i]).connect(panner(i ? 0.5 : -0.4)).connect(out));
    out.connect(to('sea'));
    return { out, sources: [a, b], next: 0, low: low.frequency, howl: howl.frequency, gl: gl.gain, gh: gh.gain, rail: rail.map((f) => f.frequency), gr: gr.map((g) => g.gain) };
  }, 0.8);
  // Air is never steady: every half second or so it leans somewhere else.
  function breeze(W, t, v) {
    const lean = rand.range(0.7, 1.2), x = v * lean, tau = rand.range(0.25, 0.8);
    W.low.setTargetAtTime(180 + 330 * x, t, tau); W.gl.setTargetAtTime(0.4 + 0.5 * x, t, tau);
    W.howl.setTargetAtTime(330 + 520 * x, t, tau); W.gh.setTargetAtTime(1.6 * x * x, t, tau);
    W.rail.forEach((f, i) => f.setTargetAtTime((430 + 760 * x) * (i ? 1.337 : 1), t, tau * 0.8)); // the note of a rail rises with the wind across it
    W.gr.forEach((g, i) => g.setTargetAtTime(3.4 * Math.max(0, x - 0.32 - i * 0.12) ** 1.7 * rand.range(0.4, 1), t, tau));
    return rand.range(0.35, 1.1);
  }

  const rain = layer(() => {
    const out = gainNode(0), panes = start(bank.get('rain')), sheet = start(noise.white, 0.95), g = gainNode(0);
    panes.connect(out); sheet.connect(filterNode('bandpass', 5200, 0.5)).connect(g).connect(out);
    out.connect(to('bed'));
    return { out, sources: [panes, sheet], sheet: dial(g.gain, 1) };
  }, 1.2);

  // The burner: paraffin vapour roaring softly under a mantle, and the lens humming in sympathy, in the key of the score.
  const burner = layer(() => {
    const out = gainNode(0), roar = start(noise.pink, 1.1), f = filterNode('bandpass', 460, 0.6), flicker = gainNode(1), glass = gainNode(0.05), ring = [hum('triangle', 146.83), hum('triangle', 220)];
    for (const o of ring) o.connect(glass);
    roar.connect(f).connect(flicker).connect(out); glass.connect(out); out.connect(to('bed'));
    return { out, sources: [roar, ...ring], flicker: dial(flicker.gain, 0.05), tone: dial(f.frequency, 0.2), glass: dial(glass.gain, 0.3) };
  }, 0.09);

  const rollers = layer(() => { // the lens turning on its carriage
    const out = gainNode(0), s = start(noise.brown, 1.3), f = filterNode('lowpass', 210, 1.4);
    s.connect(f).connect(out); out.connect(to('bed'));
    return { out, sources: [s], tone: dial(f.frequency, 0.15) };
  }, 0.12);

  const fire = (bright) => layer(() => { // the kitchen stove, or a lantern hung where no harbour is
    const out = gainNode(0), s = start(bank.get('crackle'), 0.8), p = panner(0);
    s.connect(filterNode('lowpass', bright, 0.4)).connect(p).connect(out); out.connect(to('bed'));
    return { out, sources: [s], pan: dial(p.pan, 0.3) };
  }, 0.6);
  const stove = fire(2600), falseLight = fire(3200);

  // A race in the sea: water going round, low, from ear to ear.
  const whirl = layer(() => {
    const out = gainNode(0), s = start(noise.pink, 0.7), f = filterNode('bandpass', 240, 1.6), p = panner(0), turn = hum('sine', 0.31);
    turn.connect(gainNode(0.35)).connect(p.pan); turn.connect(gainNode(120)).connect(f.frequency);
    s.connect(f).connect(p).connect(out); out.connect(to('sea'));
    return { out, sources: [s, turn], pan: dial(p.pan, 0.5) };
  }, 1.5);

  // Something under the reef. Mostly felt.
  const merrow = layer(() => {
    const out = gainNode(0), breath = start(noise.brown, 0.6), f = filterNode('lowpass', 130, 2), p = panner(0), swell = gainNode(0.6), chest = gainNode(0.16);
    const slow = hum('sine', 0.13), body = [hum('triangle', 55), hum('triangle', 82.4)];
    slow.connect(gainNode(0.4)).connect(swell.gain);
    for (const o of body) o.connect(chest);
    chest.connect(swell); breath.connect(f).connect(swell); swell.connect(p).connect(out); out.connect(to('sea'));
    return { out, sources: [breath, slow, ...body], pan: dial(p.pan, 0.6), tone: dial(f.frequency, 0.8) };
  }, 1);

  // People a long way off, not saying anything you can make out: noise shaped by two vowels and let through a syllable at a time.
  const murmur = layer(() => {
    const out = gainNode(0), far = steady(filterNode('lowpass', 1700, 0.4)), sources = [];
    const talkers = [-0.6, 0.55, -0.45].map((x, i) => {
      const s = start(noise.pink, 0.9 + i * 0.1), g = gainNode(0), p = panner(x), vowel = [filterNode('bandpass', 420 + i * 60, 5), filterNode('bandpass', 1150 + i * 140, 7)];
      vowel.forEach((v) => s.connect(v).connect(g)); g.connect(p).connect(far); sources.push(s);
      return { g: g.gain, v: vowel.map((v) => v.frequency), pan: dial(p.pan, 1), next: 0 };
    });
    far.connect(out); out.connect(to('bed'));
    return { out, sources, talkers };
  }, 2.5);

  // --- Things that happen once in a while -------------------------------------------------------------------------------------------

  // Waits a random time between a and b seconds of game time, then does `fn`.
  const every = (a, b, fn) => { let left = rand.range(0, b); return (dt, ...args) => { left -= dt; if (left <= 0) { left = rand.range(a, b); fn(...args); } }; };

  // A wave slapping the rock below the gallery.
  function slap(t, force) {
    const pan = rand.range(-0.6, 0.6), dest = to('air');
    tone(dest, t, { f0: 92, f1: 48, rise: 0.012, fall: 0.35, gain: 0.16 * force, pan, kind: 'splash' });
    puff(dest, t + 0.02, { f0: 1500, f1: 620, q: 0.6, rise: 0.03, fall: 0.55, gain: 0.13 * force, pan, kind: 'splash' });
    puff(dest, t + 0.2, { colour: 'white', filter: 'highpass', f0: 2600, f1: 4200, rise: 0.16, fall: 0.9, gain: 0.018 * force, pan, kind: 'splash' });
  }
  const iceTalk = every(3.5, 10, (t, floes) => {
    const f = floes.length ? rand.pick(floes) : { x: rand.range(-80, 80), y: rand.range(40, 160) }, P = place(f.x, f.y);
    if (rand.chance(0.55)) strike(to(P.strip), t, 'floe', { gain: 0.12 * P.gain, rate: rand.range(0.45, 0.9), pan: P.pan, kind: 'wood' });
    else for (let i = 0, at = 0; i < 9; i++) { // two plates leaning on each other: it sticks, and slips, and sticks
      at += rand.range(0.03, 0.13);
      strike(to(P.strip), t + at, 'knock', { gain: 0.07 * P.gain * (1 - i / 12), rate: rand.range(0.5, 0.62) + i * 0.02, pan: P.pan, low: 1500, kind: 'wood' });
    }
  });
  // A gull: a cracked, falling cry, three or four together, some way along the cliff.
  const gulls = every(4, 13, (t, loud) => {
    const pan = rand.range(-0.8, 0.8), top = rand.range(1050, 1350), n = rand.int(2, 5);
    for (let i = 0, at = 0; i < n; i++) {
      const long = rand.range(0.18, 0.34), f = top * (1 - i * 0.03);
      tone(to('far'), t + at, { wave: 'squeeze', f0: f * 0.8, f1: f * 1.12, slide: 0.05, rise: 0.03, hold: 0.02, fall: 0.08, gain: 0.011 * loud, pan, low: 3400, kind: 'drop' });
      tone(to('far'), t + at + 0.06, { wave: 'squeeze', f0: f * 1.12, f1: f * 0.72, rise: 0.03, hold: long * 0.4, fall: long * 0.6, gain: 0.02 * loud, pan, low: 3400, vibrato: 30, kind: 'drop' });
      at += long + rand.range(0.1, 0.22);
    }
  });
  const drip = every(5, 14, (t) => strike(to('air'), t, 'drip', { gain: 0.05, rate: rand.range(0.8, 1.2), pan: rand.range(-0.5, 0.5), kind: 'drop' }));
  // The creature with its head against the rock, on the nights when the horn has called it and it is not afraid. It hums the first two notes
  // and leaves the third in the air. More in the stair rail than in the ear.
  const humming = every(4, 8, (t, pan) => line(to('deep'), t, [{ t: 0, midi: 38, dur: 1.5 }, { t: 1.5, midi: 45, dur: 2.8 }], { voice: 'bow', vel: 0.55, bright: 0.5, pan, attack: 0.6 }));
  // Under the race the reef is on the move: stone on stone, a very long way down, and then a sigh.
  const grinding = every(13, 27, (t, pan) => {
    for (let i = 0, at = 0; i < 6; i++) { puff(to('deep'), t + at, { colour: 'brown', f0: rand.range(90, 150), q: 2.5, rise: 0.09, fall: rand.range(0.2, 0.45), gain: 0.5, pan }); at += rand.range(0.12, 0.34); }
    puff(to('deep'), t + 1.7, { f0: 420, f1: 170, q: 1.4, rise: 0.7, fall: 1.9, gain: 0.16, pan });
  });

  // --- Every frame ----------------------------------------------------------------------------------------------------------------

  const oars = new Map(); // lifeboat id -> seconds to the next stroke
  let here = PLACES.title, data = {}, bearing = null, spin = 0, turned = 0, sinceTooth = 1, tock = 0, tick = false;

  function lamp(L, t, dt) {
    if (dt > 0) {
      const d = bearing === null || L.range < 12 ? 0 : Math.abs(wrapAngle(L.bearing - bearing));
      spin = damp(spin, d / dt, 9, dt);
      turned += d; sinceTooth += dt;
      if (turned > 0.075 && sinceTooth > 0.07) { // a tooth of the gear for every few degrees
        strike(to('air'), t, 'gear', { gain: 0.012 + 0.05 * clamp01(spin / 1.6), rate: rand.range(0.9, 1.1), pan: 0.12, kind: 'tick' });
        turned = 0; sinceTooth = 0;
      }
    } else spin = 0;
    bearing = L.bearing;
    rollers(0.5 * clamp01((spin - 0.2) / 1.8), t)?.tone(150 + 160 * clamp01(spin / 2), t);
    const short = 1 - smoothstep(0, 0.35, L.pressure); // running out of breath: the flame thins and begins to shake
    const B = burner(0.055 * smoothstep(0.02, 1, L.burn), t);
    if (B) { B.flicker(1 + rand.range(-0.08, 0.08) - short * rand.range(0, 0.75), t); B.tone(460 + 260 * short, t); B.glass(0.5 * (1 - 0.6 * short), t); }
  }

  function boats(ships, t, dt) {
    for (const s of ships) {
      if (s.kind !== 'lifeboat' || s.mode === 'home' || s.mode === 'gone' || s.mode === 'sinking') continue;
      const left = (oars.get(s.id) ?? rand.range(0, 1.6)) - dt;
      if (left > 0) { oars.set(s.id, left); continue; }
      oars.set(s.id, 1.65 + 0.9 * (s.cold || 0) + rand.range(-0.08, 0.08)); // cold hands row slowly
      const P = place(s.x, s.y), tired = 1 - 0.5 * (s.cold || 0);
      strike(to(P.strip), t, 'knock', { gain: 0.09 * P.gain * tired, rate: rand.range(0.85, 1), pan: P.pan, kind: 'wood' });
      puff(to(P.strip), t + 0.1, { f0: 700, f1: 1500, q: 0.9, rise: 0.12, fall: 0.35, gain: 0.05 * P.gain * tired, pan: P.pan, kind: 'splash' });
    }
    if (oars.size > 12) oars.clear();
  }

  // hush: somebody is listening for something, so nothing small may happen just now.
  function update(dt, s, hush = false) {
    const t = ctx.currentTime, W0 = s?.weather, share = W0 ? here.tonight : 0, live = here.onWatch && W0, inside = here.indoors || 0;
    const mix = (k, rest = 0) => lerp(here[k] ?? rest, W0?.[k] ?? rest, share);
    const rough = clamp01(mix('sea')), air = mix('windSpeed') + (live ? 0.55 * (W0.gust || 0) : 0), wet = mix('rain'), thick = Math.max(mix('fog'), mix('snow') * 0.8);
    if (hush) dt = 0;

    engine.setHaze(lerp(lerp(16000, 2300, Math.sqrt(clamp01(thick))), 620, inside * 0.85));

    const S = sea((0.3 + 0.52 * rough ** 1.2) * lerp(1, 0.55, inside), t);
    while (S.next < t + 0.3) {
      const size = wave(S, S.next, rough);
      if (dt > 0 && !inside && rand.chance(0.25 + 0.5 * rough)) slap(S.next + 1.1, size * (0.25 + 0.9 * rough));
      S.next += lerp(5.4, 3.1, rough) * rand.range(0.72, 1.3);
    }
    const W = wind(0.27 * clamp01(air * 1.6) ** 1.6 * lerp(1, 0.55, inside), t);
    if (W && t > W.next) W.next = t + breeze(W, t, air);
    rain(0.13 * wet ** 0.8 * lerp(1, 0.6, inside), t)?.sheet(0.5 * wet, t);

    if (here.clock && (data.clock ?? data.night !== 1)) { tock -= dt || 0; if (tock <= 0) { tock = 0.6; strike(to('air'), t, 'gear', { n: 0, gain: 0.035, rate: (tick = !tick) ? 0.62 : 0.52, pan: -0.3, low: 2400, kind: 'tick' }); } }
    stove(0.05 * (here.stove || 0), t);
    if (here.gulls && !gone) gulls(dt, t, here.gulls);
    if (thick > 0.4 && !inside) drip(dt, t);

    if (!live) { rollers(0, t); burner(0, t); murmur(0, t); merrow(0, t); whirl(0, t); falseLight(0, t); bearing = null; return; }

    lamp(s.lamp, t, dt);
    boats(s.ships, t, dt);
    if (s.ice?.length) iceTalk(dt, t, s.ice);

    const lit = (s.wreckers || []).reduce((a, b) => (b.lit > (a?.lit || 0.2) ? b : a), null);
    if (lit) { const P = place(lit.x, lit.y); falseLight(0.12 * lit.lit * P.gain, t)?.pan(P.pan, t); } else falseLight(0, t);
    const race = s.whirls?.[0];
    if (race) { const P = place(race.x, race.y); whirl(0.5 * (race.strength ?? 1) * P.gain, t)?.pan(P.pan * 0.5, t); grinding(dt, t, P.pan); } else whirl(0, t);

    const c = s.creature;
    if (c) {
      const P = place(c.x, c.y), up = 1 - clamp01(c.depth), M = merrow((0.1 + 0.34 * up) * P.gain * (0.6 + 0.5 * clamp01((c.speed || 0) / 8)), t);
      M?.pan(P.pan, t); M?.tone(90 + 160 * up, t);
      if (c.mode === 'called' && c.speed < 1.5) humming(dt, t, P.pan);
    } else merrow(0, t);

    // Towards morning there are people about on the quays, more of them for every ship that is in.
    const morning = smoothstep(0.86, 0.98, s.clock) * clamp01(0.25 + 0.12 * (s.tally?.home || 0)), V = murmur(0.5 * morning, t);
    if (V) for (const [i, k] of V.talkers.entries()) {
      if (t < k.next) continue;
      const h = (s.night.havens || []).filter((q) => q.id !== 'sea')[i % 2];
      if (h) k.pan(place(h.x, h.y).pan, t);
      const speaks = rand.chance(0.72);
      k.g.setTargetAtTime(speaks ? rand.range(0.3, 1) : 0, t, 0.035); k.v[0].setTargetAtTime(rand.range(330, 620), t, 0.04); k.v[1].setTargetAtTime(rand.range(850, 1700), t, 0.04);
      k.next = t + (speaks ? rand.range(0.09, 0.2) : rand.range(0.1, 0.7));
    }
  }

  // data.night: which night it is (or, by daylight, which night it was). data.clock: whether the kitchen clock is going; on the first night
  // it had stopped, and nobody had wound it.
  let gone = false;
  function scene(name, d = {}) {
    here = PLACES[name] || PLACES.watch;
    data = d;
    gone = (name === 'day' && d.night === 5) || (name === 'dawn' && d.night === 6); // the gulls left before the storm, all of them, without any fuss
  }

  return { update, scene };
}
