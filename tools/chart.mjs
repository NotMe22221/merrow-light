// Draws any night as a pilot's chart, to be judged as a picture and as a puzzle, and does the pilot's arithmetic for the tests:
// where each ship would strike if left alone, how long the keeper has to stop it, and which ways home are wide enough for her.
//
//   node tools/chart.mjs [1 2 .. 12 | all | title | endless:<seed> | daily:<day>] [--out dir] [--routes] [--table] [--no-png]
//   node tools/chart.mjs --sheet          all twelve on one page, and the twelve reefs laid over each other
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clamp, headingOf, TAU, wrapAngle } from '../js/core/math.js';
import { FIELD, STEP } from '../js/core/const.js';
import { createField, hazardDist, OCC_N } from '../js/core/field.js';
import { SHIP_TYPES } from '../js/content/shiptypes.js';
import { loadoutFor, endlessLoadout } from '../js/content/tasks.js';
import { TUNE } from '../js/sim/tune.js';
import { createSim } from '../js/sim/sim.js';

const OUT = join(tmpdir(), 'merrow-charts');

// ---- soundings -------------------------------------------------------------------------------------------------------

// Half the width of water a vessel must have on either side: channels of 14 for small craft, 20 for the heavy ones, 26 for a liner.
export const roomFor = (kind) => (kind === 'liner' ? 13 : SHIP_TYPES[kind].len > 10 ? 10 : 7);

const GRID = { x0: -120, y0: -40, step: 2, nx: 121, ny: 126 };

// Everything the arithmetic below needs to know about a night's water.
export function survey(night) {
  const field = createField(night);
  const sound = (keep) => {
    const hazards = field.hazards.filter(keep), d = new Float32Array(GRID.nx * GRID.ny).fill(90);
    for (let j = 0, k = 0; j < GRID.ny; j++) for (let i = 0; i < GRID.nx; i++, k++) {
      const x = GRID.x0 + i * GRID.step, y = GRID.y0 + j * GRID.step;
      for (const hz of hazards) d[k] = Math.min(d[k], hazardDist(hz, x, y));
      // The race counts as rock out to where it can still be sailed out of.
      for (const w of night.whirls || []) d[k] = Math.min(d[k], Math.hypot(x - w.x, y - w.y) - w.r * 0.72);
    }
    return d;
  };
  const solid = sound((h) => h.kind !== 'shoal'), sand = sound((h) => h.kind === 'shoal');
  const deep = solid.map((v, k) => Math.min(v, sand[k]));
  return { night, field, solid, deep, havens: Object.fromEntries(night.havens.map((h) => [h.id, h])), floods: new Map() };
}
const cell = (x, y) => {
  const i = Math.round((x - GRID.x0) / GRID.step), j = Math.round((y - GRID.y0) / GRID.step);
  return i < 0 || j < 0 || i >= GRID.nx || j >= GRID.ny ? -1 : j * GRID.nx + i;
};
const inField = (x, y) => x > FIELD.minX - 2 && x < FIELD.maxX + 2 && y > FIELD.minY && y < FIELD.maxY + 4;

// ---- a small heap, for the searches ----------------------------------------------------------------------------------

function heap() {
  const keys = [], vals = [];
  const swap = (a, b) => { [keys[a], keys[b]] = [keys[b], keys[a]]; [vals[a], vals[b]] = [vals[b], vals[a]]; };
  return {
    get size() { return keys.length; },
    push(k, v) {
      let i = keys.push(k) - 1; vals.push(v);
      while (i > 0) { const p = (i - 1) >> 1; if (keys[p] <= keys[i]) break; swap(i, p); i = p; }
    },
    pop() {
      const v = vals[0], k = keys.pop(), last = vals.pop();
      if (keys.length) {
        keys[0] = k; vals[0] = last;
        for (let i = 0; ;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < keys.length && keys[l] < keys[m]) m = l;
          if (r < keys.length && keys[r] < keys[m]) m = r;
          if (m === i) break;
          swap(i, m); i = m;
        }
      }
      return v;
    },
  };
}

// ---- ways home -------------------------------------------------------------------------------------------------------

// Is there water enough at (x, y) for a ship of this kind? Close to a harbour mouth, or to where she came in, the shore may be nearer.
function wet(s, kind, room, a, hv, shut, x, y) {
  const k = cell(x, y);
  if (k < 0 || !inField(x, y)) return false;
  for (const c of shut) if (Math.hypot(x - c.x, y - c.y) < c.r) return false;
  const d = (SHIP_TYPES[kind].draught >= 1 ? s.deep : s.solid)[k];
  if (d >= room) return true;
  const near = Math.min(Math.hypot(x - hv.x, y - hv.y) - hv.r, Math.hypot(x - a.from[0], y - a.from[1]));
  return near < room * 1.6 && d >= SHIP_TYPES[kind].beam / 2 + 1.5;
}

// Distance to the harbour from every cell, keeping `room` clear on both sides. Ignores how ships turn.
function flood(s, a, hv, room, shut) {
  const out = new Float32Array(GRID.nx * GRID.ny).fill(Infinity), q = heap(), W = GRID.nx;
  for (let k = 0; k < out.length; k++) {
    const x = GRID.x0 + (k % W) * GRID.step, y = GRID.y0 + ((k / W) | 0) * GRID.step;
    if (Math.hypot(x - hv.x, y - hv.y) < hv.r) { out[k] = 0; q.push(0, k); }
  }
  const ok = new Int8Array(out.length);
  const free = (k) => { if (!ok[k]) ok[k] = wet(s, a.kind, room, a, hv, shut, GRID.x0 + (k % W) * GRID.step, GRID.y0 + ((k / W) | 0) * GRID.step) ? 1 : -1; return ok[k] > 0; };
  while (q.size) {
    const k = q.pop(), i = k % W, j = (k / W) | 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      if ((!u && !v) || i + u < 0 || i + u >= W || j + v < 0 || j + v >= GRID.ny) continue;
      const m = k + u + v * W, c = out[k] + GRID.step * (u && v ? Math.SQRT2 : 1);
      if (c < out[m] - 1e-3 && free(m)) { out[m] = c; q.push(c, m); }
    }
  }
  return out;
}

const HEADINGS = 24;
// The shortest way home that this ship can really steer: a search over place and heading, made of arcs no tighter than her turning
// circle, through water at least `room` wide on both sides. shut: discs to treat as closed. Null when there is none.
export function findRoute(s, a, { room = roomFor(a.kind), shut = [] } = {}) {
  const T = SHIP_TYPES[a.kind], hv = s.havens[a.to];
  const toGo = flood(s, a, hv, room, shut);
  const slice = TAU / HEADINGS, radius = T.speed / T.turn;
  const len = Math.max(4, radius * slice * 1.05), most = Math.max(1, Math.floor(len / (radius * slice)));
  const h0 = Math.round(headingOf(hv.x - a.from[0], hv.y - a.from[1]) / slice);
  const key = (x, y, h) => cell(x, y) * HEADINGS + (((h % HEADINGS) + HEADINGS) % HEADINGS);
  const start = { x: a.from[0], y: a.from[1], h: h0, g: 0, up: null };
  const best = new Map([[key(start.x, start.y, h0), 0]]), q = heap();
  q.push(toGo[cell(start.x, start.y)], start);
  while (q.size) {
    const n = q.pop();
    if (Math.hypot(n.x - hv.x, n.y - hv.y) < hv.r) {
      const pts = [];
      for (let p = n; p; p = p.up) pts.push([p.x, p.y]);
      return { pts: pts.reverse(), length: n.g };
    }
    if (n.g > best.get(key(n.x, n.y, n.h)) + 1e-6) continue;
    for (let t = -most; t <= most; t++) {
      const mid = (n.h + t / 2) * slice, x = n.x + Math.sin(mid) * len, y = n.y + Math.cos(mid) * len;
      const c = cell(x, y);
      if (c < 0 || toGo[c] === Infinity) continue;
      if (!wet(s, a.kind, room, a, hv, shut, (n.x + x) / 2, (n.y + y) / 2)) continue;
      const g = n.g + len * (1 + 0.04 * Math.abs(t)), id = key(x, y, n.h + t);
      if (g >= (best.get(id) ?? Infinity) - 1e-6) continue;
      best.set(id, g);
      q.push(g + toGo[c], { x, y, h: n.h + t, g, up: n });
    }
  }
  return null;
}

// A second way that is a different way: the first one's narrowest place is closed, and we look again.
export function otherRoute(s, a, first, room = roomFor(a.kind)) {
  const hv = s.havens[a.to], deep = SHIP_TYPES[a.kind].draught >= 1 ? s.deep : s.solid;
  let tight = null;
  for (const [x, y] of first.pts) {
    if (Math.hypot(x - hv.x, y - hv.y) < 30 || Math.hypot(x - a.from[0], y - a.from[1]) < 26) continue;
    const d = deep[cell(x, y)];
    if (!tight || d < tight.d) tight = { x, y, d };
  }
  if (!tight) return null;
  if (tight.d > room * 2.2) return first; // open water all the way: any way will do
  const way = findRoute(s, a, { room, shut: [{ x: tight.x, y: tight.y, r: tight.d + 3 }] });
  return way && { ...way, shut: tight };
}

// ---- left alone ------------------------------------------------------------------------------------------------------

const windOn = (night, T, h) => 1 + TUNE.weather.sail * T.sail * Math.cos(wrapAngle(h - night.weather.windDir)) * night.weather.windSpeed;

// The captain's own course: straight for the harbour, off by a small error that closes as she nears it.
export function deadReckon(s, a, error = 0) {
  const T = SHIP_TYPES[a.kind], hv = s.havens[a.to], half = (T.len - T.beam) / 2, dt = 0.2;
  let [x, y] = a.from, t = 0;
  const pts = [[x, y, a.t]];
  while (t < 140) {
    const far = Math.hypot(hv.x - x, hv.y - y);
    if (far < hv.r) return { pts, strike: null, home: a.t + t };
    const h = headingOf(hv.x - x, hv.y - y) + error * Math.min(1, far / TUNE.crew.errorFade);
    const v = T.speed * TUNE.crew.wary * windOn(s.night, T, h);
    x += Math.sin(h) * v * dt; y += Math.cos(h) * v * dt; t += dt;
    pts.push([x, y, a.t + t]);
    const bx = x + Math.sin(h) * half, by = y + Math.cos(h) * half, hit = s.field.nearest(bx, by, (z) => z.kind !== 'shoal' || T.draught >= 1);
    if (hit.d < T.beam / 2) return { pts, strike: { x: bx, y: by, t: a.t + t, hazard: hit.hazard }, home: null };
  }
  return { pts, strike: null, home: null };
}

// Of eleven captains with every size of error, how many would strike rock (sand does not count)?
export function doomed(s, a) {
  let n = 0;
  for (let i = -5; i <= 5; i++) { const k = deadReckon(s, a, (i / 5) * TUNE.crew.error).strike; if (k && k.hazard.kind !== 'shoal') n++; }
  return n / 11;
}

// The whole night by the real rules, with the lamp turned to the wall: what becomes of each ship when nobody helps her.
// Returns, for every arrival in order, { pts: [[x, y, t]..], strike: null | { x, y, t, what }, home: null | t, port }.
export function leftAlone(night, seed = night.seed) {
  const sim = createSim({ night: { ...night, allow: 999, early: false, teach: [] }, seed }), { state, events } = sim;
  const fates = night.arrivals.map((a) => ({ pts: [[...a.from, a.t]], strike: null, home: null, port: null }));
  const of = (id) => fates[Number(id.slice(1))], dark = { aimX: 0, aimY: 0, burn: false, horn: false, rocket: false };
  for (let n = 0; !state.done; n++) {
    sim.step(STEP, dark);
    for (const e of events.splice(0)) {
      if (e.type === 'ship:strike') of(e.id).strike ??= { x: e.x, y: e.y, t: e.t, what: String(e.hazard) };
      else if (e.type === 'ship:home') Object.assign(of(e.id), { home: e.t, port: e.haven });
    }
    if (n % 12 === 0) for (const v of state.ships) if (v.ai.row || v.ghost) { const f = of(v.id); if (!f.strike && f.home === null) f.pts.push([v.x, v.y, state.t]); }
  }
  return fates;
}

export const reachOf = (night, L) => TUNE.lamp.reach * L.reach * (1 - TUNE.lamp.fogReach * night.weather.fog) * (1 - TUNE.lamp.rainReach * night.weather.rain);

// When the lamp can first take hold of her on that course: within reach, and out of the shadow of the stacks.
export function firstLight(s, a, course, reach) {
  for (const [x, y, t] of course.pts) if (Math.hypot(x, y) < reach + 5 && !s.field.inShadow(x, y)) return t;
  return Infinity;
}

// A plausible save for somebody who spends about two hours a day, spread around: what the lamp is like by night n.
const HABIT = [['lens', 'kitchen'], ['hand', 'wick'], ['horn'], ['pump', 'lens'], ['mirror', 'graves'], ['bearing', 'charts'], ['wick', 'hand'], ['chart', 'log1889'], ['lens', 'noon'], ['pump', 'rockets'], ['mirror', 'wick']];
export function typicalSave(n) {
  const save = { levels: {}, placesRead: [] };
  for (const what of HABIT.slice(0, n - 1).flat()) {
    if (TASK_IDS.has(what)) save.levels[what] = (save.levels[what] || 0) + 1; else save.placesRead.push(what);
  }
  return save;
}
const TASK_IDS = new Set(['lens', 'wick', 'pump', 'hand', 'bearing', 'mirror', 'horn', 'rockets', 'chart', 'caulk']);
export const typicalLoadout = (night) => (night.endless || night.id > 12 || night.id < 1 ? endlessLoadout() : loadoutFor(typicalSave(night.id), night.id));

// One line per arrival: everything worth knowing about her before the night is played.
export function muster(s, { loadout = typicalLoadout(s.night), routes = true, most = Infinity } = {}) {
  const reach = reachOf(s.night, loadout), night = most < s.night.arrivals.length ? { ...s.night, arrivals: s.night.arrivals.slice(0, most), endless: false, duration: s.night.arrivals[most - 1].t + 60 } : s.night;
  const fates = leftAlone(night);
  return night.arrivals.map((a, i) => {
    const fate = fates[i], seen = firstLight(s, a, fate, reach), T = SHIP_TYPES[a.kind];
    const way = routes ? findRoute(s, a) : null, other = way && otherRoute(s, a, way);
    return { n: i + 1, a, fate, doomed: doomed(s, a), seen, window: fate.strike ? fate.strike.t - seen : null, way, other, eta: way ? a.t + way.length / T.speed : null };
  });
}

// ---- drawing ---------------------------------------------------------------------------------------------------------

const INK = { paper: '#dbe6e1', panel: '#e6eeea', ink: '#16232b', soft: '#51626a', faint: '#b9c8c4', land: '#8d9a88', stack: '#26312f', reef: '#4d6f6c', shoal: '#dcc88f', wreck: '#7a5a44', shadow: '#1b2a33', caul: '#a81e12', stell: '#9a8200', sea: '#1f6fc0', rock: '#26312f', ice: '#f7fbfb', way: '#2d7a55' };
const PX = 4.6, PAD = 26;
const X = (x) => PAD + (x - FIELD.minX) * PX, Y = (y) => PAD + (FIELD.maxY - y) * PX;
const f1 = (v) => (Math.round(v * 10) / 10).toString();
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (x, y, t, o = {}) => `<text x="${f1(x)}" y="${f1(y)}" font-size="${o.size || 12}" fill="${o.fill || INK.ink}" text-anchor="${o.at || 'start'}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.halo ? ` paint-order="stroke" stroke="${INK.paper}" stroke-width="3.5" stroke-linejoin="round"` : ''}${o.style ? ` font-style="${o.style}"` : ''}>${esc(t)}</text>`;
const line = (pts, stroke, w, extra = '') => `<polyline points="${pts.map((p) => `${f1(X(p[0]))},${f1(Y(p[1]))}`).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;

// The shoreline itself, walked by marching squares over the same function ships collide with.
export function contour(hz, step = 1) {
  const x0 = hz.cx - hz.bound - 2, y0 = hz.cy - hz.bound - 2, n = Math.ceil((2 * hz.bound + 4) / step);
  const v = Array.from({ length: n + 1 }, (_, j) => Float64Array.from({ length: n + 1 }, (_, i) => hazardDist(hz, x0 + i * step, y0 + j * step)));
  const ends = new Map(), id = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  const cut = (i, j, u, w) => { const a = v[j][i], b = v[w][u], k = a / (a - b); return [x0 + (i + (u - i) * k) * step, y0 + (j + (w - j) * k) * step]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], hits = [];
    for (let e = 0; e < 4; e++) { // inside is kept on the left, so every segment runs the same way round
      const [p, q] = [c[e], c[(e + 1) % 4]], a = v[p[1]][p[0]] < 0, b = v[q[1]][q[0]] < 0;
      if (a !== b) hits.push({ at: cut(p[0], p[1], q[0], q[1]), out: a });
    }
    for (let e = 0; e < hits.length; e++) if (hits[e].out) { const to = hits[(e + 1) % hits.length]; ends.set(id(hits[e].at), { from: hits[e].at, to: to.at }); }
  }
  const loops = [];
  while (ends.size) {
    const [k] = ends.keys(), loop = [];
    for (let at = k; ends.has(at);) { const s = ends.get(at); ends.delete(at); loop.push(s.from); at = id(s.to); }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}
const outline = (hz) => contour(hz).map((l) => `M${l.map((p) => `${f1(X(p[0]))} ${f1(Y(p[1]))}`).join('L')}Z`).join('');

function shadows(field) {
  const out = [];
  for (const j of [0, 2]) {
    let run = [];
    const flush = () => {
      if (run.length > 1) out.push(`M${[...run.map((r) => r[0]), ...run.map((r) => r[1]).reverse()].map((p) => `${f1(X(p[0]))} ${f1(Y(p[1]))}`).join('L')}Z`);
      run = [];
    };
    for (let i = -OCC_N / 2; i < OCC_N / 2; i++) {
      const k = ((i + OCC_N) % OCC_N) * 4 + j, a = (i / OCC_N) * TAU, near = field.occ[k], far = Math.min(330, field.occ[k + 1]);
      if (near > 320) { flush(); continue; }
      const last = run[run.length - 1];
      if (last && Math.abs(last[2] - near) > 14) flush();
      run.push([[Math.sin(a) * near, Math.cos(a) * near], [Math.sin(a) * far, Math.cos(a) * far], near]);
    }
    flush();
  }
  return out.join('');
}

function flagAt(id, x, y) { // the same three flags the ships fly, so colour is never the only sign
  const c = INK[id];
  if (id === 'caul') return `<path d="M${x} ${y}v-18l17 5.5l-17 5.5" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>`;
  if (id === 'stell') return `<path d="M${x} ${y}v-18h14v11h-14" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>`;
  return `<path d="M${x} ${y}v-18h17l-5 5.5l5 5.5h-17" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>`;
}

// Rocks called sow-1, sow-2.. are one feature and get one name between them.
function features(field) {
  const out = new Map();
  for (const hz of field.hazards) {
    const id = hz.id.replace(/-\d+$/, '');
    if (/^(rock|land|stack|reef|shoal|wreck)$/.test(id)) continue;
    const f = out.get(id) || out.set(id, { name: id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), blobs: [], kind: hz.kind }).get(id);
    f.blobs.push(...hz.blobs);
  }
  return [...out.values()].map((f) => ({ ...f, x: f.blobs.reduce((n, b) => n + b.x, 0) / f.blobs.length, top: Math.max(...f.blobs.map((b) => b.y + b.r)), y: f.blobs.reduce((n, b) => n + b.y, 0) / f.blobs.length }));
}

export function drawChart(night, { routes = false } = {}) {
  const s = survey(night), { field } = s, loadout = typicalLoadout(night), all = night.arrivals.length > 40;
  const list = muster(s, { loadout, routes, most: all ? 40 : Infinity });
  const W = 2 * PAD + (FIELD.maxX - FIELD.minX) * PX, H = 2 * PAD + (FIELD.maxY - FIELD.minY) * PX;
  const row = 15, strip = H + 34, rows = list.length, foot = strip + rows * row + 74;
  const span = all ? list[rows - 1].a.t + 40 : night.duration, T0 = 176, TX = (t) => T0 + (t / span) * (W - T0 - 24);
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${foot}" viewBox="0 0 ${W} ${foot}" font-family="'DejaVu Sans', sans-serif">`);
  o.push(`<rect width="${W}" height="${foot}" fill="${INK.panel}"/><defs><clipPath id="f"><rect x="${PAD}" y="${PAD}" width="${W - 2 * PAD}" height="${H - 2 * PAD}"/></clipPath></defs>`);
  o.push(`<rect x="${PAD}" y="${PAD}" width="${W - 2 * PAD}" height="${H - 2 * PAD}" fill="${INK.paper}"/><g clip-path="url(#f)">`);
  for (let v = -100; v <= 200; v += 50) o.push(`<path d="M${X(v)} ${Y(200)}V${Y(-30)}M${X(-100)} ${Y(v)}H${X(100)}" stroke="${INK.faint}" stroke-width="1"/>`);
  for (const b of night.banks || []) o.push(`<circle cx="${X(b.x)}" cy="${Y(b.y)}" r="${b.r * PX}" fill="#fff" opacity="${0.25 + 0.4 * b.density}"/>`);
  o.push(`<path d="${shadows(field)}" fill="${INK.shadow}" opacity="0.17"/>`);
  const reach = reachOf(night, loadout);
  o.push(`<circle cx="${X(0)}" cy="${Y(0)}" r="${reach * PX}" fill="none" stroke="${INK.soft}" stroke-width="1.5" stroke-dasharray="7 5"/>`);
  for (const c of night.currents || []) o.push(`<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="${c.r * PX}" fill="none" stroke="${INK.sea}" stroke-width="1.2" stroke-dasharray="3 5"/><path d="M${X(c.x)} ${Y(c.y)}l${f1(Math.sin(c.dir) * 34)} ${f1(-Math.cos(c.dir) * 34)}" stroke="${INK.sea}" stroke-width="2.5"/>`);
  for (const w of night.whirls || []) for (const k of [1, 0.72, 0.34]) o.push(`<circle cx="${X(w.x)}" cy="${Y(w.y)}" r="${w.r * k * PX}" fill="${INK.sea}" fill-opacity="0.09" stroke="${INK.sea}" stroke-width="1.2"/>`);
  for (const hz of field.hazards) o.push(`<path d="${outline(hz)}" fill="${INK[hz.kind]}" ${hz.kind === 'reef' ? `fill-opacity="0.8" stroke="${INK.reef}" stroke-width="1.5" stroke-dasharray="2 2.5"` : hz.kind === 'shoal' ? 'fill-opacity="0.75"' : `stroke="${INK.ink}" stroke-width="1"`}/>`);
  for (const i of night.ice || []) o.push(`<circle cx="${X(i.x)}" cy="${Y(i.y)}" r="${i.r * PX}" fill="${INK.ice}" stroke="${INK.soft}" stroke-width="1"/>`);
  if (night.creature) o.push(`<circle cx="${X(night.creature.x)}" cy="${Y(night.creature.y)}" r="9" fill="none" stroke="${INK.ink}" stroke-width="2.5"/>${text(X(night.creature.x) + 13, Y(night.creature.y) + 4, 'creature', { halo: true, style: 'italic' })}`);
  for (const w of night.wreckers || []) o.push(`<circle cx="${X(w.x)}" cy="${Y(w.y)}" r="${TUNE.wrecker.lure * PX}" fill="none" stroke="#c2571a" stroke-width="1.2" stroke-dasharray="2 5"/><path d="M${X(w.x)} ${Y(w.y) - 8}l6 12h-12z" fill="#c2571a"/>`);
  if (night.finale) {
    const F = night.finale;
    for (const g of F.gates) o.push(gateMark(g));
    o.push(gateMark(F.exit), `<circle cx="${X(F.start.x)}" cy="${Y(F.start.y)}" r="7" fill="${INK.way}"/>`);
  }
  for (const m of list) {
    const c = INK[m.a.to], end = m.fate.strike, hv = s.havens[m.a.to];
    o.push(line(m.fate.pts, c, 1.7, 'opacity="0.75"'));
    if (end) {
      o.push(line([[end.x, end.y], [hv.x, hv.y]], c, 1, 'opacity="0.35" stroke-dasharray="2 5"'));
      o.push(`<path d="M${f1(X(end.x) - 5)} ${f1(Y(end.y) - 5)}l10 10m0 -10l-10 10" stroke="${INK.paper}" stroke-width="5"/><path d="M${f1(X(end.x) - 5)} ${f1(Y(end.y) - 5)}l10 10m0 -10l-10 10" stroke="${INK.ink}" stroke-width="2.4"/>`);
    }
    if (m.way) o.push(line(m.way.pts, INK.way, 1.4, 'stroke-dasharray="5 3" opacity="0.8"'));
    if (m.other && m.other !== m.way) o.push(line(m.other.pts, INK.way, 1, 'stroke-dasharray="1.5 3.5" opacity="0.8"'));
  }
  for (const h of night.havens) o.push(`<circle cx="${X(h.x)}" cy="${Y(h.y)}" r="${h.r * PX}" fill="${INK[h.id]}" fill-opacity="0.12" stroke="${INK[h.id]}" stroke-width="2"/>`, flagAt(h.id, X(h.x), Math.max(Y(h.y) + 6, PAD + 24)));
  for (const f of features(field)) o.push(text(clamp(X(f.x), PAD + 34, W - PAD - 34), f.kind === 'land' ? Y(f.y) + 4 : Y(f.top) - 5, f.name, { size: 11, at: 'middle', style: 'italic', halo: true, fill: INK.soft }));
  o.push('</g>');
  o.push(`<circle cx="${X(0)}" cy="${Y(0)}" r="7" fill="${INK.paper}" stroke="${INK.ink}" stroke-width="2.5"/>`);
  const placed = [];
  for (const m of list) { // numbers where they come in, nudged apart
    let x = clamp(X(m.a.from[0]), PAD + 9, W - PAD - 9), y = clamp(Y(m.a.from[1]), PAD + 9, H - PAD - 9);
    while (placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < 17)) y += y < H / 2 ? 17 : -17;
    placed.push([x, y]);
    o.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="8.5" fill="${INK[m.a.to]}" stroke="${INK.paper}" stroke-width="1.5"/>${text(x, y + 3.8, m.n, { at: 'middle', size: 10.5, fill: '#fff', weight: 700 })}`);
  }
  o.push(text(PAD, 18, `${night.id > 12 || night.id < 1 ? '' : `Night ${night.id}. `}${night.title}`, { size: 15, weight: 700 }));
  o.push(text(W - PAD, 18, `${night.date || ''}   ${night.duration} s, allow ${night.allow}, ${night.arrivals.length} ships, reach ${Math.round(reach)}`, { size: 12, at: 'end', fill: INK.soft }));

  // The strip: one row a ship, from coming in to striking (cross) or getting home (ring), with a tick where the lamp first reaches her.
  const base = strip + rows * row + 8;
  for (let t = 0; t <= span; t += 30) o.push(`<path d="M${f1(TX(t))} ${strip - 10}V${base}" stroke="${INK.faint}" stroke-width="1"/>`, text(TX(t), strip - 14, `${t} s`, { at: 'middle', size: 11, fill: INK.soft }));
  const cues = [];
  for (const e of night.script || []) { // a run of the same thing, fireworks say, is one cue with a count
    const name = `${e.type}${e.do ? ` ${e.do}` : ''}`, same = cues.find((c) => c.name === name && e.t - c.last < 5);
    if (e.type === 'lightning') continue;
    if (same) { same.last = e.t; same.many++; } else cues.push({ t: e.t, last: e.t, name, many: 1 });
  }
  cues.forEach((c, i) => o.push(`<path d="M${f1(TX(c.t))} ${strip - 4}V${base}" stroke="${INK.ink}" stroke-width="1.2" stroke-dasharray="4 3"/>`, text(TX(c.t) + 3, base + 14 + (i % 3) * 13, c.many > 1 ? `${c.name} × ${c.many}` : c.name, { size: 11, fill: INK.soft })));
  list.forEach((m, i) => {
    const y = strip + i * row + 6, c = INK[m.a.to], k = m.fate.strike, end = k ? k.t : m.fate.home ?? span;
    o.push(text(18, y + 4, m.n, { size: 11, at: 'middle', weight: 700 }), text(32, y + 4, `${m.a.kind}${m.a.name ? `, ${m.a.name}` : ''}`, { size: 11 }));
    o.push(`<path d="M${f1(TX(m.a.t))} ${y}H${f1(TX(Math.min(end, m.seen)))}" stroke="${c}" stroke-width="2"/>`);
    if (m.seen < end) o.push(`<path d="M${f1(TX(m.seen))} ${y}H${f1(TX(end))}" stroke="${c}" stroke-width="7"/>`);
    if (k) o.push(`<path d="M${f1(TX(end) - 4)} ${y - 4}l8 8m0 -8l-8 8" stroke="${INK.ink}" stroke-width="2.2"/>`);
    else o.push(`<circle cx="${f1(TX(end))}" cy="${y}" r="4" fill="${INK.panel}" stroke="${c}" stroke-width="2"/>`);
    if (k && m.doomed < 0.95) o.push(text(TX(end) + 8, y + 4, `${Math.round(m.doomed * 100)}%`, { size: 10.5, fill: INK.soft }));
  });
  o.push('</svg>');
  return { svg: o.join('\n'), width: W, height: foot, list, survey: s };
}
const gateMark = (g) => (g.a ? `<path d="M${X(g.a[0])} ${Y(g.a[1])}L${X(g.b[0])} ${Y(g.b[1])}" stroke="${INK.way}" stroke-width="3" stroke-dasharray="6 4"/>`
  : `<circle cx="${X(g.x)}" cy="${Y(g.y)}" r="${(g.r || 8) * PX}" fill="none" stroke="${INK.way}" stroke-width="3" stroke-dasharray="6 4"/>`);

// All twelve side by side, small and dark, to see whether each can be told from its silhouette; and the reefs laid over each other.
export function drawSheet(nights) {
  const k = 0.33, w = (2 * PAD + 200 * PX) * k, h = (2 * PAD + 230 * PX) * k, W = w * 4 + 50, H = h * 3 + 90, o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + h * 2.1}" font-family="'DejaVu Sans', sans-serif"><rect width="${W}" height="${H + h * 2.1}" fill="${INK.panel}"/>`);
  const body = (night, fill) => createField(night).hazards.map((z) => `<path d="${outline(z)}" fill="${fill ? fill(z) : INK[z.kind]}"${z.kind === 'shoal' ? ' fill-opacity="0.6"' : ''}/>`).join('');
  nights.forEach((n, i) => {
    const x = 10 + (i % 4) * (w + 10), y = 24 + ((i / 4) | 0) * (h + 24);
    o.push(text(x + 8, y + 2, `${n.id}. ${n.title}`, { size: 13, weight: 700 }), `<g transform="translate(${x} ${y}) scale(${k})"><rect x="${PAD}" y="${PAD}" width="${200 * PX}" height="${230 * PX}" fill="${INK.paper}"/>${(n.whirls || []).map((q) => `<circle cx="${X(q.x)}" cy="${Y(q.y)}" r="${q.r * PX}" fill="${INK.sea}" opacity="0.3"/>`).join('')}${body(n)}</g>`);
  });
  const hue = (i) => `hsl(${200 - i * 19} 62% ${34 + i * 2}%)`;
  o.push(`<g transform="translate(${W / 2 - w * 1.05} ${H - 14}) scale(${k * 2.05})"><rect x="${PAD}" y="${PAD}" width="${200 * PX}" height="${230 * PX}" fill="${INK.paper}"/>`);
  nights.forEach((n, i) => { for (const z of createField(n).hazards) { if (z.kind === 'reef') o.push(`<path d="${outline(z)}" fill="${hue(i)}" fill-opacity="0.5"/>`, text(X(z.cx), Y(z.cy) + 5, n.id, { size: 17, at: 'middle' })); else if (i === 0 && z.kind !== 'shoal') o.push(`<path d="${outline(z)}" fill="${INK[z.kind]}"/>`); } });
  o.push(`<path d="M${X(0) - 8} ${Y(95)}h16m-8 -8v16" stroke="${INK.ink}" stroke-width="2.5"/></g></svg>`);
  return { svg: o.join('\n'), width: W, height: H + h * 2.1 };
}

// ---- command line ----------------------------------------------------------------------------------------------------

export async function toPng(jobs) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const j of jobs) {
      await page.setViewportSize({ width: Math.ceil(j.width), height: Math.ceil(j.height) });
      await page.setContent(`<body style="margin:0">${j.svg}</body>`);
      await page.screenshot({ path: j.file });
    }
  } finally { await browser.close(); }
}

function printTable(night, list) {
  console.log(`\nNight ${night.id}: ${night.title}, ${list.length} ships, ${night.duration} s, allow ${night.allow}`);
  for (const m of list) {
    const k = m.fate.strike, slack = m.eta === null ? '' : `route ${m.way.length.toFixed(0)}${m.other ? `, other ${m.other === m.way ? 'any' : m.other.length.toFixed(0)}` : ', NO OTHER'}, home by ${m.eta.toFixed(0)}${m.eta > night.duration - 2 ? ' LATE' : ''}`;
    console.log(`${String(m.n).padStart(3)} ${String(m.a.t).padStart(5)}s ${m.a.kind.padEnd(8)} ${(m.a.name || '').padEnd(13)} ${m.a.to.padEnd(5)} ${(k ? `${k.what} at ${k.t.toFixed(0)}, ${m.window.toFixed(0)} s of light` : m.fate.home ? `home at ${m.fate.home.toFixed(0)}` : 'still out at dawn').padEnd(34)} ${`${(m.doomed * 100).toFixed(0)}%`.padStart(4)} | ${m.way ? slack : 'NO ROUTE'}`);
  }
  console.log(`left alone ${list.filter((m) => m.fate.strike).length}/${list.length} strike; on a true course ${list.filter((m) => m.doomed >= 0.5).length}/${list.length}; last home by ${Math.max(0, ...list.map((m) => m.eta || 0)).toFixed(0)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), has = (k) => args.includes(`--${k}`), at = args.indexOf('--out');
  const dir = at >= 0 ? args[at + 1] : OUT;
  const { NIGHTS, TITLE_NIGHT } = await import('../js/content/nights.js');
  await mkdir(dir, { recursive: true });
  const jobs = [];
  if (has('sheet')) jobs.push({ ...drawSheet(NIGHTS), file: join(dir, 'sheet.png') });
  else {
    const wanted = args.filter((v, i) => !v.startsWith('--') && (at < 0 || i !== at + 1));
    const nights = [];
    for (const w of wanted.length ? wanted : ['all']) {
      if (w === 'all') nights.push(...NIGHTS); else if (w === 'title') nights.push(TITLE_NIGHT);
      else if (/^(endless|daily):/.test(w)) { const { makeEndless } = await import('../js/content/endless.js'); const n = Number(w.split(':')[1]); nights.push({ ...makeEndless({ seed: n, daily: w[0] === 'd', day: n }), label: w.replace(':', '-') }); } else nights.push(NIGHTS[Number(w) - 1]);
    }
    for (const n of nights) {
      const c = drawChart(n, { routes: has('routes') || has('table') }), name = n.label || (n === TITLE_NIGHT ? 'title' : `night-${String(n.id).padStart(2, '0')}`);
      if (has('table')) printTable(n, c.list);
      await writeFile(join(dir, `${name}.svg`), c.svg);
      jobs.push({ ...c, file: join(dir, `${name}.png`) });
    }
  }
  if (!has('no-png')) { await toPng(jobs); for (const j of jobs) console.log('wrote', j.file); }
}
