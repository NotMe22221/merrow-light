// The things that have a story to them and have to happen in the right order: the horn and what comes back, the creature, the brig from
// eleven years ago, and midnight.
import { clamp } from '../core/math.js';
import { hz } from './engine.js';
import { SYNE, midi } from './tunes.js';

export function createOmens({ engine, voices, score, merrow, chimes, effects, later, sea }) {
  const { ctx, rand, to, place, dip } = engine;
  const { strike, puff, tone, bell, line, singers, strings } = voices;
  const { ringShip, whistle, homeChord, spot, tuned } = effects;
  const now = () => ctx.currentTime;
  const nightId = () => sea()?.night?.id || 0;
  const gentle = () => nightId() >= 10 && nightId() <= 12; // the horn has been let down, and it is not afraid of it any more
  let hornAt = -99, gateAt = -99, entireAt = -99, answerDue = false;

  // Room for something large to be heard in.
  const clear = (seconds, music = -9, world = -5) => { dip('music', music, seconds, 0.4, 2.5); dip('ambience', world, seconds, 0.6, 2.5); };

  function horn({ level = 1 }) {
    const t = now() + 0.04;
    hornAt = t;
    clear(merrow.HORN, gentle() ? -8 : -14, gentle() ? -4 : -7);
    merrow.horn(t, level, gentle());
    if (nightId() === 3 && (sea()?.clock || 0) > 0.45) later(merrow.HORN + 2.6, () => merrow.echo(now())); // "after the last blast of the horn there was an echo"
  }

  // --- The creature -----------------------------------------------------------------------------------------------------------------------

  function call(ev) {
    const P = spot(ev), t = now(), id = nightId(), beast = sea()?.creature;
    if (t - gateAt < 1.5) return; // the gate has already sung for it
    if (beast?.mode === 'notes') { entireAt = t; clear(8, -40, -8); return merrow.entire(t, P); }
    if (id === 12) { clear(2.5, -5, -3); return merrow.ask(t, P, sea()?.finale?.gate || 1); }
    if (gentle()) { clear(3, -6, -4); return merrow.ask(t, P); }
    clear(3.5, -9, -5);
    merrow.lost(t, P);
  }
  function answer(ev) {
    const P = spot(ev), wait = now() - hornAt < 0.5 ? merrow.HORN + 1.1 : 0; // the horn that called it has first to finish
    answerDue = false;
    later(wait, () => { clear(6, -12, -8); merrow.answer(now(), P, nightId() === 7 ? { gain: 0.85, flat: 0.7, wait: 0.3 } : {}); });
  }
  function gate(ev) {
    const n = clamp(ev.n || 1, 1, 3), P = spot(ev), t = now();
    gateAt = t;
    score.gate(n);
    clear(3, -8, -4);
    merrow.ask(t, P, n);
    [50, 57, 62, 69, 76].slice(0, n + 2).forEach((m, i) => bell(to('far'), t + 0.25 + i * 0.13, 'harbour', m + 12, { gain: 0.1, pan: P.pan * 0.5, dur: 4 })); // open fifths, one higher at every gate
    strings(to('deep'), t + 0.1, [38, 45, 50], 2.4, { vel: 0.4, attack: 0.9, release: 2.6 });
  }
  function free(ev) {
    const P = spot(ev.x === undefined ? sea()?.creature || { x: 0, y: 160 } : ev), wait = now() - entireAt < 8 ? 0 : 3.6;
    if (wait) { score.hush(12, 1); clear(8, -40, -8); merrow.entire(now(), P); }
    later(wait, () => {
      merrow.freed(now() + 0.02, P);
      score.play('ending', { freed: true }, { fade: 0.4, after: 0.05 });
      chimes.bloom(true);
      // The whole sea lights up from underneath, from the gap outwards.
      const steps = [62, 66, 69, 74, 78, 81, 86, 90, 93];
      for (let i = 0; i < 26; i++) later(0.5 + i * 0.2 + rand.range(0, 0.1), () => {
        const m = steps[clamp(Math.floor(i / 3.2) + rand.int(-1, 1), 0, 8)], f = hz(m + 12), odd = f > 960 ? 1 : 0;
        strike(to(i > 12 ? 'far' : 'mid'), now(), 'chime', { n: 2 * rand.int(0, 3) + odd, rate: f / (odd ? 1176 : 784), gain: 0.13 * (1 - i / 40), pan: rand.range(-0.8, 0.8), kind: 'chime' });
      });
    });
  }

  const CREATURE = {
    'creature:surface': (ev) => merrow.surface(now(), spot(ev)),
    'creature:dive': (ev) => merrow.dive(now(), spot(ev), sea()?.finale?.free),
    'creature:call': call, 'creature:answer': answer, 'creature:gate': gate, 'creature:free': free,
    'creature:shove'(ev) { // it did not see them. It is very sorry
      const P = spot(ev), t = now();
      tone(to(P.strip), t, { f0: 62, f1: 34, rise: 0.02, fall: 0.7, gain: 0.5 * P.gain, pan: P.pan });
      strike(to(P.strip), t + 0.05, 'knock', { gain: 0.35 * P.gain, rate: 0.42, pan: P.pan, kind: 'wood' });
      effects.splash(t + 0.06, P, 0.8);
    },
    'creature:scrape'(ev) {
      const P = spot(ev), t = now();
      for (let i = 0, at = 0; i < 5; i++) { puff(to(P.strip), t + at, { colour: 'brown', f0: rand.range(130, 230), q: 1.8, rise: 0.05, fall: 0.3, gain: 0.8 * P.gain, pan: P.pan }); at += rand.range(0.1, 0.2); }
      clear(2.5, -8, -3);
      merrow.hurt(t + 0.22, P);
    },
  };

  // Behind the title, for whoever has let it out: it comes in of its own accord, breathes, says its name and goes. The music waits for it.
  function visit(ev) {
    const P = spot(ev);
    merrow.surface(now(), P);
    score.hush(15, 2);
    later(2.7, () => merrow.whole(now(), P));
  }

  // --- The Annet Grey ----------------------------------------------------------------------------------------------------------------------

  const GHOST = {
    'ghost:appear'(ev) { // her bell, arriving before it is struck, and somebody aboard with a concertina
      const P = spot(ev), t = now();
      bell(to(P.strip), t, 'ghostbell', tuned(69), { gain: 0.5 * P.gain, pan: P.pan });
      puff(to('far'), t + 0.6, { f0: 900, f1: 420, q: 2.4, rise: 1.6, fall: 2.4, gain: 0.09, pan: P.pan });
      later(2.7, () => line(to('far'), now(), [[0, 64, 0.7], [0.7, 69, 1.4], [2.1, 71, 0.7], [2.8, 72, 1.6]].map(([at, m, dur]) => ({ t: at, midi: m, dur })), { voice: 'squeeze', vel: 0.36, pan: P.pan }));
    },
    'ghost:again'(ev) { // the rock takes her again, as it does every time, and she is back where she began
      const P = spot(ev), t = now();
      strike(to('far'), t, 'crack', { gain: 0.4 * P.gain, rate: 0.6, pan: P.pan, low: 900, kind: 'wood' });
      puff(to('far'), t + 0.1, { f0: 700, f1: 170, q: 0.8, rise: 0.2, fall: 2.2, gain: 0.3 * P.gain, pan: P.pan });
      later(1.1, () => bell(to('far'), now(), 'ghostbell', tuned(62), { gain: 0.42 * P.gain, pan: P.pan }));
    },
    'ghost:home'(ev) { // eight bells, in pairs: the end of the watch. For the first time her bell is the right way round
      const ship = sea()?.ships?.find((s) => s.id === ev.id), P = ship ? place(ship.x, ship.y) : place(-79, 52);
      clear(6, -10, -6);
      for (let i = 0; i < 4; i++) later(i * 1.15, () => { const t = now(); for (const [at, loud] of [[0, 1], [0.27, 0.85]]) ringShip({ kind: 'brig' }, t + at, P, { gain: 1.25 * loud }); });
      later(4.9, () => homeChord(now(), P, { vel: 0.55 }));
    },
  };

  // --- Midnight ------------------------------------------------------------------------------------------------------------------------------

  const CAUL = { pan: -0.75, notes: [67, 65, 60], beat: 0.55 }, STELL = { pan: 0.78, notes: [64, 62, 57], beat: 0.66 };
  // Changes rung on three bells, a little unevenly, by people with cold hands.
  function peal(side, from, until) {
    for (let at = from, i = 0; at < until; at += side.beat * rand.range(0.92, 1.08), i++) {
      const fade = clamp((until - at) / 3, 0.15, 1), m = side.notes[(i + (i % 7 > 3 ? 1 : 0)) % 3];
      later(at, () => bell(to('far'), now(), 'harbour', m, { gain: 0.3 * fade, pan: side.pan, dur: 4.5 }));
    }
  }

  // Caul begins, then Stell, then everybody; then the rock. Then a squeeze-box somewhere, and a lot of people singing it badly. Then
  // nothing, for long enough to notice. The answer itself is the sim's to give; the chart says when, and the song is cut to fit.
  function midnight() {
    const s = sea(), script = s?.night?.script || [], at = script.find((e) => e.type === 'midnight')?.t;
    const reply = script.find((e) => e.type === 'creature' && e.do === 'answer' && e.t > at), gap = reply ? reply.t - at : 34;
    const room = gap - 8.4 - 4.2, verses = room > 16.5 ? 4 : room > 8 ? 2 : 0, bells = verses ? 9 : Math.max(3, gap - 4.2);
    answerDue = true;
    score.hush(Infinity, 2);
    peal(CAUL, 0, bells); peal(STELL, 1.4, bells);

    const ships = (s?.ships || []).filter((v) => !v.dark && !v.ghost && !['home', 'gone', 'sinking'].includes(v.mode)).slice(0, 6);
    while (ships.length < 5) ships.push({ kind: rand.pick(['smack', 'cutter', 'brig', 'whaler']), x: rand.range(-90, 90), y: rand.range(50, 170) }); // and those already alongside
    ships.forEach((v, i) => {
      const P = place(v.x, v.y), every = rand.range(0.4, 0.68);
      for (let k = 0, on = 2.4 + i * 0.35; on < bells - 1.2; on += every * rand.range(0.9, 1.1), k++) later(on, () => ringShip(v, now(), P, { gain: 0.7 }));
      if (v.kind === 'steamer' || v.kind === 'liner') later(3 + i * 0.4, () => whistle(now(), v.kind, P, 1.6, 0.26));
    });
    later(3.4, () => whistle(now(), 'steamer', place(-70, 60), 1.3, 0.2));
    later(Math.min(4.3, bells - 2.4), () => { hornAt = -99; merrow.horn(now(), 2, false); });

    if (verses) {
      const beat = clamp(room / (verses * 8), 0.55, 0.72), first = 32 - verses * 8;
      for (let k = 0; k < verses; k++) later(8.4 + k * 8 * beat, () => {
        const from = first + k * 8, notes = (tune, up = 0) => tune.filter((n) => n.beat >= from && n.beat < from + 8).map((n) => ({ t: (n.beat - from) * beat, midi: n.midi + up, dur: n.beats * beat * 0.97 }));
        line(to('far'), now(), notes(SYNE.tune), { voice: 'squeeze', vel: 0.62, pan: -0.34 });
        line(to('far'), now(), notes(SYNE.drone), { voice: 'squeeze', vel: 0.3, pan: -0.34 });
        if (k || verses < 4) singers(to('far'), now(), notes(SYNE.tune), { count: 7, vel: 0.42 + 0.07 * k, pan: -0.25 }); // it takes them a line to agree on the key
      });
      later(gap - 4.4, () => dip('ambience', -11, 5, 1.6, 6));
    }
    later(gap + 1.5, () => { if (answerDue) answer({ x: 0, y: 14 }); }); // a chart with no answer in it still gets one
    later(gap + 15, () => score.wake());
  }

  const all = { horn, midnight, ...CREATURE, ...GHOST };
  return { visit, event: (ev) => all[ev.type]?.(ev) };
}
