// Balance runs: bots keep the light, night after night, and one table says how it went.
//
//   node tools/bots.mjs --nights all --skills 0,0.5,0.8,1 --seeds 6 [--difficulty gentle|steady|hard] [--json]
//     --nights   all, or a list: 1,2,5-8. Also: endless[:seed], fixtures
//     --seeds    runs per night and skill: n of them, or --seed 7 for that one alone
//     --work     days of work already put into the lamp, spread evenly as a sensible player would: 0 (default) or auto (night - 1)
//     --jobs     worker threads (default 2)
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { STEP } from '../js/core/const.js';
import { createSim } from '../js/sim/sim.js';
import { createBot } from '../js/sim/bot.js';
import { TASKS, endlessLoadout, loadoutFor } from '../js/content/tasks.js';
import { resolveArrivals } from '../js/game/arrivals.js';

const HERE = new URL('..', import.meta.url);
const load = async (path, fallback) => import(existsSync(fileURLToPath(new URL(path, HERE))) ? new URL(path, HERE).href : new URL(fallback, HERE).href);

// ---- one night -------------------------------------------------------------------------------------------------------

// Two hours of daylight a day, spent on whatever has had least so far.
export function worked(nightId, days) {
  const levels = {};
  let hours = days === 'auto' ? 2 * (nightId - 1) : 2 * days;
  while (hours > 0) {
    const t = TASKS.filter((q) => q.from < nightId && (levels[q.id] || 0) < q.max && q.cost <= hours).sort((a, b) => (levels[a.id] || 0) - (levels[b.id] || 0))[0];
    if (!t) break;
    levels[t.id] = (levels[t.id] || 0) + 1;
    hours -= t.cost;
  }
  return { levels, placesRead: [] };
}

export function play(night, { skill, seed, difficulty = 'steady', work = 0, makeBot = createBot }) {
  const loadout = night.endless ? endlessLoadout() : loadoutFor(worked(night.id, work), night.id);
  const sim = createSim({ night: resolveArrivals(night), loadout, seed: (night.seed || 1) + seed * 1009, difficulty }), { state } = sim;
  const bot = makeBot({ skill, seed }), out = { pressure: 0, starved: 0, idle: 0, peak: 0, sum: 0, burn: 0, steps: 0, waits: 0, scrapes: 0, events: {} };
  let quiet = 0, wall = 0;
  while (!state.done && state.t < 3600) {
    // The gentle game lets the sea run slow while the shutter is open (js/game/flow.js does the same).
    const dt = difficulty === 'gentle' && state.lamp.burn > 0.5 ? STEP * 0.6 : STEP;
    sim.step(dt, bot.think(state, STEP));
    wall += STEP;
    out.steps++;
    out.pressure += state.lamp.pressure * STEP;
    if (state.lamp.starved) out.starved += STEP;
    if (state.lamp.burn > 0.5) out.burn += STEP;
    let afloat = 0;
    for (const s of state.ships) if (s.mode !== 'home' && s.mode !== 'gone') afloat++;
    out.peak = Math.max(out.peak, afloat);
    out.sum += afloat * STEP;
    quiet = afloat || state.creature ? 0 : quiet + STEP;
    out.idle = Math.max(out.idle, quiet);
    for (const e of sim.events.splice(0)) out.events[e.type] = (out.events[e.type] || 0) + 1;
  }
  const { tally, done } = state;
  return {
    night: night.id, skill, seed, result: done ? done.result : 'unfinished', length: wall, due: tally.due, home: tally.home, lost: tally.lost, late: tally.late,
    diverted: tally.home - tally.ownPort, souls: tally.soulsLost, pressure: out.pressure / wall, starved: out.starved, burn: out.burn / wall, idle: out.idle, peak: out.peak,
    mean: out.sum / wall, lamps: done ? done.lamps.filter(Boolean).length : 0, scrapes: state.finale ? state.finale.scrapes : 0, events: out.events,
  };
}

// ---- many ------------------------------------------------------------------------------------------------------------

async function nightsFor(pick) {
  const { NIGHTS } = await load('js/content/nights.js', 'tests/fixtures-nights.mjs');
  const list = [];
  for (const p of pick.split(',')) {
    if (p === 'all') list.push(...NIGHTS);
    else if (p === 'fixtures') list.push(...(await import('../tests/fixtures-nights.mjs')).NIGHTS);
    else if (p.startsWith('endless')) {
      const path = new URL('js/content/endless.js', HERE), seed = Number(p.split(':')[1] || 1);
      list.push(existsSync(fileURLToPath(path)) ? (await import(path.href)).makeEndless({ seed }) : (await import('../tests/fixtures-nights.mjs')).ENDLESS);
    } else {
      const [a, b = a] = p.split('-').map(Number);
      list.push(...NIGHTS.filter((n) => n.id >= a && n.id <= b));
    }
  }
  return list;
}

const mean = (rows, f) => rows.reduce((s, r) => s + f(r), 0) / rows.length;
const COLUMNS = [
  ['night', 6, (r) => String(r[0].night || 'endl')], ['skill', 6, (r) => String(r[0].skill)],
  ['pass', 6, (r) => `${Math.round(100 * mean(r, (q) => (q.result === 'dawn' ? 1 : 0)))}%`],
  ['due', 5, (r) => mean(r, (q) => q.due).toFixed(0)], ['home', 6, (r) => mean(r, (q) => q.home).toFixed(1)], ['lost', 6, (r) => mean(r, (q) => q.lost).toFixed(1)],
  ['divert', 7, (r) => mean(r, (q) => q.diverted).toFixed(1)], ['late', 6, (r) => mean(r, (q) => q.late).toFixed(1)], ['souls-', 7, (r) => mean(r, (q) => q.souls).toFixed(0)],
  ['lamps', 6, (r) => mean(r, (q) => q.lamps).toFixed(1)], ['press', 6, (r) => mean(r, (q) => q.pressure).toFixed(2)], ['burn', 6, (r) => `${Math.round(100 * mean(r, (q) => q.burn))}%`],
  ['starv', 6, (r) => mean(r, (q) => q.starved).toFixed(0)], ['idle', 6, (r) => Math.max(...r.map((q) => q.idle)).toFixed(0)], ['peak', 5, (r) => String(Math.max(...r.map((q) => q.peak)))],
  ['mean', 6, (r) => mean(r, (q) => q.mean).toFixed(1)], ['time', 6, (r) => mean(r, (q) => q.length).toFixed(0)],
];

async function main() {
  const opt = { nights: 'all', skills: '0,0.5,0.8,1', seeds: 6, difficulty: 'steady', jobs: 2, work: 0 };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { const k = args[i].slice(2); opt[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; }
  const nights = await nightsFor(String(opt.nights)), skills = String(opt.skills).split(',').map(Number);
  const seeds = opt.seed !== undefined ? [Number(opt.seed)] : Array.from({ length: Number(opt.seeds) }, (_, i) => i + 1);
  const work = opt.work === 'auto' ? 'auto' : Number(opt.work), runs = [];
  nights.forEach((n, i) => skills.forEach((skill) => seeds.forEach((seed) => runs.push({ i, skill, seed, difficulty: opt.difficulty, work }))));

  const rows = [], began = performance.now(), jobs = Math.max(1, Math.min(Number(opt.jobs), runs.length));
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, () => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { nights } });
    const feed = () => { if (next < runs.length) worker.postMessage({ n: next, run: runs[next++] }); else worker.terminate().then(resolve); };
    worker.on('message', ({ n, row }) => { rows[n] = row; feed(); });
    worker.on('error', reject);
    feed();
  })));

  if (opt.json) return console.log(JSON.stringify(rows));
  console.log(COLUMNS.map(([name, w]) => name.padStart(w)).join(''));
  let night = null;
  for (let i = 0; i < runs.length; i += seeds.length) {
    if (night !== null && night !== runs[i].i) console.log('');
    night = runs[i].i;
    console.log(COLUMNS.map(([, w, f]) => f(rows.slice(i, i + seeds.length)).padStart(w)).join(''));
  }
  console.log(`\n${runs.length} nights, ${opt.difficulty}, in ${((performance.now() - began) / 1000).toFixed(1)} s. idle: longest stretch with nothing at sea; peak: most at sea at once.`);
}

if (!isMainThread) parentPort.on('message', ({ n, run }) => parentPort.postMessage({ n, row: play(workerData.nights[run.i], run) }));
else if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
