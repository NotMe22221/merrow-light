// The chart table's rules, without the table: a chart in, a night of the game out, and back again. Runs anywhere (no page, no
// clock, no chance that is not seeded from the chart).
import { TAU, hashString, rng } from '../core/math.js';
import { createField } from '../core/field.js';
import { COAST, HAVENS, OPEN_SEA, STACKS } from './place.js';
import { LENGTHS, LINE_MOST, PACES, SEAS, SKIES, VESSELS, WINDS, WIND_POINTS, addMark, tidy } from './chart.js';
import { encode } from './code.js';
import { allowance, arrivalsFor, berthFor, floesFor } from './traffic.js';
import { shutHarbours } from './passage.js';

export { BLANK, KINDS, LENGTHS, PACES, STONES_MOST, TITLE_MOST, VESSELS, tidy } from './chart.js';
export { encode, decode } from './code.js';

export const UNNAMED = 'An ordinary night';

// ---- a chart as a night --------------------------------------------------------------------------------------------------

const HAZARD = { stack: 1, reef: 1, shoal: 1, wreck: 1 };
// A stack is taller the broader it is, and has a lower shoulder on one side, so that no two make quite the same silhouette.
function stackStones({ x, y, r, n }) {
  const a = (n * 2.4) % TAU, d = r * 0.86;
  return [[x, y, r, Math.min(33, 13 + r * 3)], [round(x + Math.sin(a) * d), round(y + Math.cos(a) * d), round(r * 0.56), round(6 + r * 1.6)]];
}
const round = (v) => Math.round(v * 10) / 10;
export const hazardOf = (mark) => ({ id: `${mark.kind}-${mark.n}`, kind: mark.kind, at: mark.kind === 'stack' ? stackStones(mark) : mark.at ? mark.at.map((s) => [...s]) : [[mark.x, mark.y, mark.r]] });
const plain = ({ id, kind, at }) => ({ id, kind, at: at.map((s) => [...s]) });

export const windHeading = (weather) => (weather.dir / WIND_POINTS) * TAU;

// How it will look, how far crews can see, and what the sky does, from the entries in the weather box.
function conditionsOf(w) {
  const sky = SKIES[w.sky], sea = SEAS[w.sea], wind = WINDS[w.wind], wild = w.sea >= 4 && w.wind >= 3;
  const look = w.fog ? 'fog' : wild ? 'storm' : w.rain ? 'rain' : sky === 'aurora' ? 'aurora' : w.ice ? 'ice' : sky === 'dark' ? 'overcast' : 'clear';
  const sight = { moon: 0.24, aurora: 0.36, dark: 0.15 }[sky] * (w.fog ? 0.5 : 1) * (w.rain || w.snow ? 0.75 : 1) * (wild ? 0.75 : 1);
  return {
    look, wild, sight: Math.round(sight * 100) / 100,
    weather: {
      sea, windDir: Math.round(windHeading(w) * 1000) / 1000, windSpeed: wind, fog: w.fog ? 0.6 : 0, rain: w.rain ? 0.65 : 0, snow: w.snow ? 0.6 : 0,
      moon: { moon: 0.75, aurora: 0.25, dark: 0 }[sky], aurora: sky === 'aurora' ? 1 : 0,
    },
  };
}

// What the weather does of its own accord on a wild night.
function squalls(w, windDir, duration, seed) {
  const r = rng(seed ^ 0x9a1e), out = [];
  if (w.rain && w.sea >= 4) for (let t = r.range(12, 24); t < duration - 24; t += r.range(17, 38)) out.push({ t: round(t), type: 'lightning' });
  if (w.wind >= 4) for (let t = r.range(20, 34); t < duration - 24; t += r.range(26, 46)) out.push({ t: round(t), type: 'gust', dir: round(windDir + r.range(-0.5, 0.5)), power: round(r.range(0.6, 1)) });
  return out.sort((a, b) => a.t - b.t);
}

// The night this chart makes, in the shape of docs/CONTRACT.md. Always the same night for the same chart, whatever it is called.
export function toNight(chart) {
  const { marks, traffic, weather: w } = chart, seed = hashString(encode({ ...chart, title: '' })) >>> 1;
  const duration = LENGTHS[traffic.length], pace = PACES[traffic.pace], { look, sight, weather } = conditionsOf(w);
  const mine = marks.filter((m) => HAZARD[m.kind]).map(hazardOf), of = (kind) => marks.filter((m) => m.kind === kind);
  const night = {
    id: 0, custom: true, title: chart.title.trim() || UNNAMED, date: '', duration, seed, look, weather, sight, allow: allowance(pace),
    havens: HAVENS.map((h) => ({ ...h })), hazards: [...COAST.map(plain), ...STACKS.map(plain), ...mine], arrivals: [],
  };
  const field = createField(night), whirls = of('whirl').map(({ x, y, r, spin, n }) => ({ id: `whirl-${n}`, x, y, r, strength: 1, spin }));
  night.arrivals = arrivalsFor({ traffic: { pace, kinds: traffic.kinds }, field, mine: new Set(mine.map((h) => h.id)), whirls, duration, seed });
  if (night.arrivals.some((a) => a.to === 'sea')) night.havens.push({ ...OPEN_SEA });

  if (whirls.length) night.whirls = whirls;
  if (of('current').length) night.currents = of('current').map(({ x, y, r, dir, speed }) => ({ x, y, r, dir, speed }));
  if (of('fog').length) night.banks = of('fog').map(({ x, y, r }) => ({ x, y, r, density: 0.8 }));
  if (of('fire').length) night.wreckers = of('fire').map(({ x, y, n }, i) => ({ id: `fire-${n}`, x, y, t: 8 + i * 13, sites: [[x, y]] })); // lit again where it was drawn
  if (w.ice) night.ice = floesFor({ field, windDir: weather.windDir, seed });
  if (w.creature) night.creature = berthFor({ field, seed });
  const script = squalls(w, weather.windDir, duration, seed);
  if (script.length) night.script = script;
  return night;
}

// What is wrong with it: [{ kind: 'shut', havens: ['caul'], x, y }]. Empty when the night can be kept.
export const problems = (chart) => shutHarbours({ hazards: [...COAST, ...STACKS, ...chart.marks.filter((m) => HAZARD[m.kind]).map(hazardOf)], whirls: chart.marks.filter((m) => m.kind === 'whirl') });

// ---- a night as a chart --------------------------------------------------------------------------------------------------

const nearest = (list, v) => list.reduce((best, c, i) => (Math.abs(c - v) < Math.abs(list[best] - v) ? i : best), 0);

// Traces one of the campaign's nights, as near as the pen will go.
export function fromNight(def) {
  const printed = new Set([...COAST, ...STACKS].map((h) => h.id)), marks = [], w = def.weather || {};
  for (const h of def.hazards || []) {
    if (h.kind === 'land' || printed.has(h.id)) continue;
    if (h.kind === 'reef' || h.kind === 'shoal') for (let i = 0; i < h.at.length; i += LINE_MOST) marks.push({ kind: h.kind, at: h.at.slice(i, i + LINE_MOST) });
    else if (h.kind === 'stack' || h.kind === 'wreck') { const [x, y, r] = h.at.reduce((a, b) => (b[2] > a[2] ? b : a)); marks.push({ kind: h.kind, x, y, r }); }
  }
  for (const c of def.whirls || []) marks.push({ kind: 'whirl', x: c.x, y: c.y, r: c.r, spin: c.spin ?? 1 });
  for (const c of def.currents || []) marks.push({ kind: 'current', x: c.x, y: c.y, r: c.r, dir: c.dir, speed: c.speed });
  for (const c of def.banks || []) marks.push({ kind: 'fog', x: c.x, y: c.y, r: c.r });
  for (const c of def.wreckers || []) marks.push({ kind: 'fire', x: c.x, y: c.y });
  const due = def.arrivals || [], length = nearest(LENGTHS, def.duration), aMinute = (due.length / Math.max(60, def.duration - 50)) * 60;
  return tidy({
    title: def.title, marks,
    weather: {
      dir: Math.round(((w.windDir || 0) / TAU) * WIND_POINTS), wind: nearest(WINDS, w.windSpeed || 0), sea: nearest(SEAS, w.sea || 0),
      sky: w.aurora > 0.4 ? 2 : w.moon > 0.3 ? 0 : 1, rain: w.rain > 0.25, snow: w.snow > 0.3, fog: w.fog > 0.3, ice: !!def.ice?.length,
      creature: !!def.creature || !!def.finale || (def.script || []).some((e) => e.type === 'creature'),
    },
    traffic: { pace: nearest([2.6, 3.8, 5.2, 8], aMinute), kinds: VESSELS.filter((k) => due.some((a) => a.kind === k)), length },
  });
}

// What is on the table the very first time it is opened: enough to show what a correction looks like, and worth keeping as it is.
export const FIRST = [
  { kind: 'reef', at: [[-31, 112, 4], [-26, 118, 4.75], [-20, 122.5, 5], [-13, 125, 4.5], [-6, 125.5, 3.5]] },
  { kind: 'stack', x: -20, y: 62, r: 4.75 },
  { kind: 'reef', at: [[24, 124, 3.5], [30, 121, 4.25], [35.5, 116.5, 3.5]] },
  { kind: 'shoal', at: [[56, 128, 5.5], [62, 123, 6], [66, 116.5, 4.75]] },
  { kind: 'wreck', x: -48, y: 104, r: 2.75 },
  { kind: 'current', x: 4, y: 150, r: 22, dir: 1.9, speed: 1.3 },
].reduce((chart, mark) => addMark(chart, mark) || chart, tidy({ title: 'Where it lay this morning' }));

// ---- undo ----------------------------------------------------------------------------------------------------------------

const DEPTH = 200;
// The chart now, and every chart it has been. what: a word for the change, handed back when it is undone. Changes that carry the
// same `run` one after another (letters of a title, turns of a wheel) are undone together.
export function createHistory(chart) {
  let past = [], future = [], now = chart, lastRun = null;
  return {
    get chart() { return now; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    push(next, what = '', run = null) {
      if (!next || next === now) return now;
      if (!run || run !== lastRun) { past.push({ chart: now, what }); if (past.length > DEPTH) past.shift(); }
      lastRun = run;
      future = [];
      now = next;
      return now;
    },
    undo() {
      const step = past.pop();
      if (!step) return null;
      future.push({ chart: now, what: step.what });
      now = step.chart;
      lastRun = null;
      return step.what;
    },
    redo() {
      const step = future.pop();
      if (!step) return null;
      past.push({ chart: now, what: step.what });
      now = step.chart;
      lastRun = null;
      return step.what;
    },
  };
}
