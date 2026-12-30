// The simulation of one night. Pure rules: no page, no clock, no chance that is not seeded. The same night, seed and inputs give
// the same night again, to the last bit. Everything outside reads `state` and drains `events`; nothing outside writes either.
import { clamp01, hashString, rng, smoothstep } from '../core/math.js';
import { createField } from '../core/field.js';
import { NO_LOADOUT, TUNE } from './tune.js';
import { createChart } from './chart.js';
import { fadeStrokes } from './strokes.js';
import { makeLamp, stepLamp } from './lamp.js';
import { checkIce, checkWhirls, makeWeather, stepWeather } from './weather.js';
import { admitShips, checkHome, followStroke, isUnderWay, letGo, makeRegister, settle, stepShips } from './ships.js';
import { checkCollisions, checkShores } from './trouble.js';
import { checkBoats, landBoat, shelters } from './boats.js';
import { falseLight, makeWreckers, stepWreckers } from './wreckers.js';
import { hearHorn, makeBeast, stepBeast } from './creature.js';
import { hornStills, makeFinale, stepFinale } from './finale.js';
import { count, makeScript, makeTools, stepScript, stepTools, storyToCome } from './script.js';

const N = TUNE.night;
const OPEN_SEA = { id: 'sea', x: 0, y: 194, r: 24, face: 0 };

export function createSim({ night, loadout = {}, seed = night.seed ?? 1, difficulty = 'steady' }) {
  const load = { ...NO_LOADOUT, ...loadout }, rules = TUNE.difficulty[difficulty] || TUNE.difficulty.steady;
  const field = createField(night), root = rng(hashString(`merrow ${seed}`));
  const havens = (night.havens || []).map((h) => ({ ...h }));
  if (!havens.some((h) => h.id === 'sea')) havens.push(OPEN_SEA);
  const events = [];
  const state = {
    t: 0, duration: night.duration, clock: 0, phase: '', night, field,
    lamp: null, strokes: [], glowLife: TUNE.glow.life * load.glowLife * rules.glow, ships: [], seen: {},
    weather: null, currents: null, whirls: null, banks: null, ice: null, wreckers: null, creature: null, finale: null,
    horn: null, rockets: null,
    tally: { due: 0, home: 0, lost: 0, ownPort: 0, soulsHome: 0, soulsLost: 0, allow: Math.max(0, (night.allow ?? 2) + rules.allow), late: 0 },
    ledger: [], done: null,
  };

  // The world every module works on: the public state, and what only the rules need to know.
  const w = {
    night, field, state, load, rules, havens, seed: hashString(`${seed}`) & 0xffff,
    chart: createChart(field), shelter: shelters(havens),
    rolls: { crew: root.fork(1), sea: root.fork(2), boats: root.fork(3), shore: root.fork(4), beast: root.fork(5) }, // separate dice, so one part never disturbs another
    strokeById: new Map(), shown: new Set(), waiting: [],
    serial: 0, daylight: 1, strain: 1, over: false, failing: 0, rush: 0,
    emit: (type, data) => { events.push({ type, t: state.t, ...data }); },
    count: (what) => count(w, what),
    letGo: (ship) => letGo(w, ship),
    take: (who, K) => { if (who.ai) followStroke(w, who, K, -who.len / 2); else w.beast.take(K); },
    falseLight: (ship) => falseLight(w, ship),
    havenFor(id, from = [0, 0]) {
      const near = (h) => Math.hypot(h.x - from[0], h.y - from[1]);
      return havens.find((h) => h.id === id) || havens.filter((h) => h.id !== 'sea').sort((a, b) => near(a) - near(b))[0] || OPEN_SEA;
    },
    dawnSoon: (wait = 0) => { if (!w.rush) { w.rush = 1; w.from = state.duration; w.to = state.t + wait + N.rush + N.dawn; } },
  };
  makeWeather(w);
  makeLamp(w);
  makeTools(w);
  makeRegister(w);
  makeWreckers(w);
  makeBeast(w);
  makeFinale(w);
  makeScript(w);

  function step(dt, input = { idle: true }) {
    state.t += dt;
    keepTime(w, dt);
    if (!w.over) stepScript(w);
    stepWeather(w, dt);
    stepLamp(w, dt, input);
    fadeStrokes(w, dt);
    stepTools(w, dt, input, (hold) => soundHorn(w, hold));
    if (!w.over) admitShips(w, dt);
    stepShips(w, dt);
    checkShores(w);
    checkCollisions(w, dt);
    checkWhirls(w, dt);
    checkIce(w);
    if (w.finale) stepFinale(w, dt); else stepBeast(w, dt);
    checkHome(w);
    checkBoats(w, dt);
    stepWreckers(w, dt);
    if (!w.over) judge(w, dt);
  }
  return { state, events, step };
}

function soundHorn(w, hold) {
  const { ships, lamp } = w.state;
  for (const ship of ships) {
    if (!isUnderWay(ship) || ship.kind === 'lifeboat' || Math.hypot(ship.x - lamp.x, ship.y - lamp.y) > TUNE.horn.earshot) continue;
    ship.mode = 'hove';
    ship.ai.timer = hold;
    ship.ai.hers = false; // if her road goes dark now, it is the horn that kept her from it
  }
  w.held = w.finale ? TUNE.finale.still : hold;
  if (w.finale) hornStills(w); else hearHorn(w);
}

// ---- the shape of the night ----------------------------------------------------------------------

function keepTime(w, dt) {
  const { state, night } = w;
  if (w.rush) { // the empty hours run out quickly but smoothly, so the sky never jumps
    w.rush = Math.max(1e-6, w.rush - dt / N.rush);
    state.duration = w.to + (w.from - w.to) * smoothstep(0, 1, w.rush);
  }
  const { t, duration } = state;
  const waits = night.endless || (w.finale && !state.finale.free);
  if (night.endless) state.clock = 0.5 * (1 - Math.exp(-t / 50)); // no dawn on this page
  else state.clock = clamp01(waits ? w.finale.clock : w.finale ? Math.max(w.finale.clock, t / duration) : t / duration);
  const phase = w.over ? 'over' : t < N.dusk ? 'dusk' : !waits && t >= duration - N.dawn ? 'dawn' : 'night';
  if (phase !== state.phase) { state.phase = phase; w.emit('phase', { phase }); }
  // How much of the sea a crew can see by the light of the sky.
  w.daylight = w.over ? 1 : phase === 'dusk' ? 1 - t / N.dusk : phase === 'dawn' ? clamp01((t - duration + N.dawn) / N.dawn) : 0;
}

function judge(w, dt) {
  const { state, night } = w, { tally } = state;
  if (tally.lost > tally.allow) {
    w.failing += dt;
    if (w.failing >= N.mourn) finish(w, 'failed');
    return;
  }
  if (w.finale) {
    if (!state.finale.free) { if (w.finale.quiet > TUNE.finale.patience) finish(w, 'failed'); return; }
  } else if (night.endless) return;
  if (state.t >= state.duration) return finish(w, 'dawn');
  // Everyone is accounted for and nothing more is coming: no need to sit out the dark.
  const quiet = night.early !== false && !w.finale && w.nextDue >= w.due.length && !w.waiting.length && !state.ships.length && w.due.length && !storyToCome(w);
  if (quiet && state.duration - state.t > N.rush + N.dawn + 1) w.dawnSoon();
}

function finish(w, result) {
  const { state } = w, { tally, ledger } = state;
  w.over = true;
  if (result === 'dawn') { // first light: whoever is still out there can see for themselves
    for (const ship of state.ships) {
      if (ship.kind === 'lifeboat') { if (ship.mode !== 'home') landBoat(w, ship, ship.ai.haven); continue; }
      if (!ship.ai.row || ship.ai.row.outcome) continue;
      tally.soulsHome += ship.souls;
    }
    for (const row of ledger) if (!row.outcome) { tally.late++; settle(w, row, 'late'); }
  }
  const { lost, home, ownPort, late, soulsHome, soulsLost, due } = tally;
  state.done = {
    result, t: state.t, home, lost, late, diverted: home - ownPort, soulsHome, soulsLost,
    lamps: [result === 'dawn', result === 'dawn' && lost === 0, result === 'dawn' && ownPort === due],
  };
  if (w.night.endless) state.done.survived = state.t;
  state.phase = 'over';
  w.emit('phase', { phase: 'over' });
  w.emit('night:end', { result });
}
