// A chart as data: what the player has drawn, what weather is expected, who is due. Plain frozen values, small enough to send in
// a line of text. Every change makes a new chart and shares what did not change, so undo is only a list of them.
//
// chart = { title, marks: [mark], weather: { dir, wind, sea, sky, rain, snow, fog, ice, creature }, traffic: { pace, kinds, length } }
// mark  = { kind, n, x, y, r }                        stack, wreck, fog
//         { kind, n, at: [[x, y, r], ...] }           reef, shoal
//         { kind, n, x, y, r, spin }                  whirl
//         { kind, n, x, y, r, dir, speed }            current
//         { kind, n, x, y }                           fire
// n is the mark's own number for as long as it is on the chart: the sea draws its shoreline from it. Positions lie on a grid of
// half units and sizes on coarser steps, so that a chart survives being written down and read back exactly.
import { TAU, clamp, hash2 } from '../core/math.js';
import { SEA, offshore, roomAt, shoreSites } from './place.js';

// r: smallest and largest size. start: the size it is put down at. firm: how much of it must stay out of the water that is kept
// clear. most: how many the sea can show at once.
export const KINDS = {
  stack: { r: [3, 7.5], start: 5, firm: 1 },
  reef: { r: [2, 7], start: 4, firm: 1, line: 6.5 },
  shoal: { r: [3, 9.25], start: 5.5, firm: 1, line: 7.5 },
  wreck: { r: [2, 4], start: 2.75, firm: 1 },
  whirl: { r: [10, 30], start: 19, firm: 1, most: 4 },
  current: { r: [12, 40], start: 20, firm: 0.7, most: 6 },
  fog: { r: [12, 40], start: 24, firm: 0, most: 4 },
  fire: { most: 4 },
};
export const KIND_IDS = Object.keys(KINDS);
export const TITLE_MOST = 30;
export const STONES_MOST = 60;      // stacks, wrecks, and the stones that reefs and banks are made of
export const LINE_MOST = 16;        // stones in one reef or bank
export const NUMBERS = 128;         // marks are numbered 0..127

// --- What the office fills in. The words are the printed ones; the numbers are what the sea makes of them. ---
export const WINDS = [0, 0.15, 0.32, 0.52, 0.72, 0.95];
export const WIND_POINTS = 32;      // wind.dir counts points of the compass the wind blows toward, clockwise from north
export const SEAS = [0.06, 0.2, 0.35, 0.55, 0.75, 0.95];
export const SKIES = ['moon', 'dark', 'aurora'];
export const FLAGS = ['rain', 'snow', 'fog', 'ice', 'creature'];
export const PACES = ['quiet', 'steady', 'busy', 'regatta'];
export const LENGTHS = [120, 190, 260];
export const VESSELS = ['smack', 'cutter', 'brig', 'steamer', 'barge', 'whaler', 'liner', 'lugger'];
const CALM = { dir: 8, wind: 1, sea: 1, sky: 0, rain: false, snow: false, fog: false, ice: false, creature: false };
const USUAL = { pace: 1, kinds: ['smack', 'cutter', 'brig', 'steamer'], length: 1 };

// --- Tidying: anything at all goes in, and a chart that keeps every rule comes out. ---
const { freeze } = Object;
const half = (v) => Math.round(v * 2) / 2;
const quarter = (v) => Math.round(v * 4) / 4;
const int = (v, a, b, d) => (Number.isFinite(v) ? clamp(Math.round(v), a, b) : d);
const list = (v) => (Array.isArray(v) ? v : []);

export function cleanTitle(text) {
  const plain = String(typeof text === 'string' ? text : '').slice(0, 400).normalize('NFC')
    .replace(/\s+/gu, ' ').replace(/[\p{C}]/gu, '')             // no control marks: nothing that turns the line round or hides in it
    .replace(/(\p{M})\p{M}+/gu, '$1').replace(/(^|\s)\p{M}+/gu, '$1');
  return [...plain.trimStart()].slice(0, TITLE_MOST).join('');
}
const sizeOf = (kind, r) => {
  const [a, b] = KINDS[kind].r, v = Number.isFinite(r) ? r : KINDS[kind].start;
  return clamp(b > 10 ? Math.round(v) : quarter(v), a, b);
};

// Steps out from a point, nearest first: how the nearest water that will do is found.
let steps = null;
function ripples() {
  if (steps) return steps;
  steps = [];
  for (const [gap, from, to] of [[0.5, 0, 9], [1.5, 9, 30], [3, 30, 96]]) {
    for (let i = -Math.ceil(to / gap); i <= to / gap; i++) for (let j = -Math.ceil(to / gap); j <= to / gap; j++) {
      const d = Math.hypot(i, j) * gap;
      if (d >= from && d < to) steps.push([i * gap, j * gap, d]);
    }
  }
  return steps.sort((a, b) => a[2] - b[2]);
}

function mayLie(kind, x, y, r) {
  if (x < SEA.minX || x > SEA.maxX || y < SEA.minY || y > SEA.maxY) return false;
  return roomAt(x, y) >= r * KINDS[kind].firm && offshore(x, y) >= (KINDS[kind].firm === 1 ? 0.5 : 4);
}
// The smallest shift that puts every one of these stones where it may lie. Null when there is none within `most`.
function shiftFor(kind, stones, most = 96) {
  for (const [dx, dy, d] of ripples()) {
    if (d > most) return null;
    if (stones.every(([x, y, r]) => mayLie(kind, x + dx, y + dy, r))) return [dx, dy];
  }
  return null;
}
function nearestShore(x, y) {
  let best = null, d = Infinity;
  for (const p of shoreSites()) { const c = Math.hypot(p[0] - x, p[1] - y); if (c < d) { d = c; best = p; } }
  return best;
}

const stonesOf = (m) => m.at || (m.r ? [[m.x, m.y, m.r]] : []);
// The circle a mark lies in.
export function shapeAt(m) {
  if (!m.at) return { x: m.x, y: m.y, r: m.r ?? 6 };
  const span = (i) => [Math.min(...m.at.map((s) => s[i] - s[2])), Math.max(...m.at.map((s) => s[i] + s[2]))], [x0, x1] = span(0), [y0, y1] = span(1), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  return { x, y, r: Math.max(...m.at.map((s) => Math.hypot(s[0] - x, s[1] - y) + s[2])) };
}
export const solid = (kind) => kind === 'stack' || kind === 'reef' || kind === 'shoal' || kind === 'wreck';
export const stoneCount = (marks) => marks.reduce((k, m) => k + (solid(m.kind) ? stonesOf(m).length : 0), 0);
// How many more of a kind there is room for: marks, or stones for the solid kinds.
export const roomFor = (marks, kind) => (solid(kind) ? STONES_MOST - stoneCount(marks) : KINDS[kind].most - marks.filter((m) => m.kind === kind).length);

function freeNumber(marks, want) {
  const taken = new Set(marks.map((m) => m.n));
  if (Number.isInteger(want) && want >= 0 && want < NUMBERS && !taken.has(want)) return want;
  let n = 0;
  while (taken.has(n)) n++;
  return n;
}

// Any object in, a mark that keeps the rules out, or null. others: the marks already there.
function tidyMark(src, others) {
  if (!src || typeof src !== 'object' || !Object.hasOwn(KINDS, src.kind)) return null;
  const { kind } = src, K = KINDS[kind], room = roomFor(others, kind);
  if (room <= 0 || others.length >= NUMBERS) return null;
  const n = freeNumber(others, src.n);
  const at = (x, y) => [half(clamp(x, SEA.minX, SEA.maxX)), half(clamp(y, SEA.minY, SEA.maxY))];
  if (K.line) {
    const stones = [];
    for (const s of list(src.at).slice(0, Math.min(room, LINE_MOST))) {
      if (!Array.isArray(s) || !Number.isFinite(s[0]) || !Number.isFinite(s[1])) continue;
      const [x, y] = at(s[0], s[1]), r = sizeOf(kind, s[2]), by = shiftFor(kind, [[x, y, r]]);
      if (by) stones.push(freeze([x + by[0], y + by[1], r]));
    }
    return stones.length ? freeze({ kind, n, at: freeze(stones) }) : null;
  }
  if (!Number.isFinite(src.x) || !Number.isFinite(src.y)) return null;
  if (kind === 'fire') { const [x, y] = nearestShore(src.x, src.y); return freeze({ kind, n, x, y }); }
  let [x, y] = at(src.x, src.y);
  const r = sizeOf(kind, src.r), by = shiftFor(kind, [[x, y, r]]);
  if (!by) return null;
  x += by[0]; y += by[1];
  if (kind === 'whirl') return freeze({ kind, n, x, y, r, spin: src.spin < 0 ? -1 : 1 });
  if (kind === 'current') return freeze({ kind, n, x, y, r, dir: bearing(src.dir), speed: rate(src.speed) });
  return freeze({ kind, n, x, y, r });
}
// Directions are kept in 128ths of a turn and speeds in steps of 0.15.
export const TURN_STEPS = 128;
export const bearing = (a) => (Number.isFinite(a) ? ((Math.round((a / TAU) * TURN_STEPS) % TURN_STEPS) + TURN_STEPS) % TURN_STEPS : 32) * (TAU / TURN_STEPS);
export const rate = (v) => Math.round((0.4 + 0.15 * int((v - 0.4) / 0.15, 0, 15, 6)) * 100) / 100;

const tidyWeather = (w) => {
  const s = w && typeof w === 'object' ? w : {}, out = {
    dir: ((int(s.dir, -1e6, 1e6, CALM.dir) % WIND_POINTS) + WIND_POINTS) % WIND_POINTS, wind: int(s.wind, 0, WINDS.length - 1, CALM.wind),
    sea: int(s.sea, 0, SEAS.length - 1, CALM.sea), sky: int(s.sky, 0, SKIES.length - 1, CALM.sky),
  };
  for (const f of FLAGS) out[f] = s[f] === true;
  return freeze(out);
};
const tidyTraffic = (t) => {
  const s = t && typeof t === 'object' ? t : {}, kinds = VESSELS.filter((k) => list(s.kinds).includes(k));
  return freeze({ pace: int(s.pace, 0, PACES.length - 1, USUAL.pace), kinds: freeze(kinds.length ? kinds : USUAL.kinds.slice()), length: int(s.length, 0, LENGTHS.length - 1, USUAL.length) });
};
export function tidy(src) {
  if (!src || typeof src !== 'object') return null;
  const marks = [];
  for (const m of list(src.marks).slice(0, NUMBERS)) { const t = tidyMark(m, marks); if (t) marks.push(t); }
  return freeze({ title: cleanTitle(src.title), marks: freeze(marks), weather: tidyWeather(src.weather), traffic: tidyTraffic(src.traffic) });
}

// --- Changing a chart. Each returns the new chart, or null when the change cannot be made. ---
const change = (chart, patch) => freeze({ ...chart, ...patch });
const withMarks = (chart, marks) => change(chart, { marks: freeze(marks) });
export const setTitle = (chart, title) => change(chart, { title: cleanTitle(title) });
export const setWeather = (chart, patch) => change(chart, { weather: tidyWeather({ ...chart.weather, ...patch }) });
export const setTraffic = (chart, patch) => change(chart, { traffic: tidyTraffic({ ...chart.traffic, ...patch }) });

export function addMark(chart, src) {
  const mark = tidyMark(src, chart.marks);
  return mark && withMarks(chart, [...chart.marks, mark]);
}
export const without = (chart, n) => withMarks(chart, chart.marks.filter((m) => m.n !== n));
export const markOf = (chart, n) => chart.marks.find((m) => m.n === n) || null;
const swap = (chart, mark) => mark && withMarks(chart, chart.marks.map((m) => (m.n === mark.n ? mark : m)));

// Moves a mark, as given, by (dx, dy), and from there to the nearest water where all of it may lie.
export function moveMark(chart, mark, dx, dy) {
  dx = half(dx); dy = half(dy);
  if (mark.kind === 'fire') { const [x, y] = nearestShore(mark.x + dx, mark.y + dy); return swap(chart, freeze({ ...mark, x, y })); }
  const by = shiftFor(mark.kind, stonesOf(mark).map(([x, y, r]) => [x + dx, y + dy, r]));
  if (!by) return null;
  dx += by[0]; dy += by[1];
  if (mark.at) return swap(chart, freeze({ ...mark, at: freeze(mark.at.map(([x, y, r]) => freeze([x + dx, y + dy, r]))) }));
  return swap(chart, freeze({ ...mark, x: mark.x + dx, y: mark.y + dy }));
}
// Makes a mark, as given, k times the size. Reefs and banks grow thicker, not longer.
export function sizeMark(chart, mark, k) {
  if (mark.kind === 'fire') return null;
  if (mark.at) {
    const at = mark.at.map(([x, y, r]) => [x, y, sizeOf(mark.kind, r * k)]), by = shiftFor(mark.kind, at, 12);
    return by && swap(chart, freeze({ ...mark, at: freeze(at.map(([x, y, r]) => freeze([x + by[0], y + by[1], r]))) }));
  }
  const r = sizeOf(mark.kind, mark.r * k), by = shiftFor(mark.kind, [[mark.x, mark.y, r]], 20);
  return by && swap(chart, freeze({ ...mark, r, x: mark.x + by[0], y: mark.y + by[1] }));
}
export function turnCurrent(chart, mark, dir, speed) {
  return swap(chart, freeze({ ...mark, dir: bearing(dir), speed: rate(speed) }));
}

// The stones of a reef or bank laid along a line drawn by hand. Those that would close a harbour, or the rock, are left out.
export function stonesAlong(kind, path, n, room) {
  const K = KINDS[kind], out = [], most = Math.min(room, LINE_MOST);
  const lay = (x, y, i) => {
    const a = hash2(i, n, 41), b = hash2(i, n, 42), c = hash2(i, n, 43), wander = kind === 'reef' ? 1.6 : 2.4;
    const stone = [half(x + (b - 0.5) * wander), half(y + (c - 0.5) * wander), sizeOf(kind, K.start * (0.72 + 0.56 * a))];
    const by = shiftFor(kind, [stone], 3);
    if (by) out.push([stone[0] + by[0], stone[1] + by[1], stone[2]]);
  };
  let [px, py] = path[0], due = 0, i = 0;
  for (const [x, y] of path) {
    const far = Math.hypot(x - px, y - py);
    let s = due;
    for (; s <= far && out.length < most; s += K.line) { const t = far ? s / far : 0; lay(px + (x - px) * t, py + (y - py) * t, i++); }
    due = s - far;
    px = x; py = y;
  }
  return out;
}
export const numberFor = (chart) => freeNumber(chart.marks);

// A current from the arrow that was drawn for it: the longer the stroke, the harder it runs.
export function currentAlong(x0, y0, x1, y1) {
  const long = Math.hypot(x1 - x0, y1 - y0);
  if (long < 6) return { kind: 'current', x: x0, y: y0, r: KINDS.current.start, dir: TAU / 4, speed: 1.3 };
  return { kind: 'current', x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.max(16, long * 0.6), dir: Math.atan2(x1 - x0, y1 - y0), speed: speedFor(long) };
}
export const speedFor = (long) => 0.4 + long * 0.034;
export const lengthFor = (speed) => (speed - 0.4) / 0.034;

export const BLANK = tidy({ title: '', marks: [], weather: CALM, traffic: USUAL });
