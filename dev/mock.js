// A living fake of the simulation's state and events, for building the renderer, audio and interface before the real sim lands.
// Same shapes as docs/CONTRACT.md. Ships run on rails; nothing here is a rule of the game.
import { TAU, clamp01, damp, lerp, rng, smoothstep, wrapAngle, headingOf } from '../js/core/math.js';
import { createField } from '../js/core/field.js';
import { SHIP_TYPES } from '../js/content/shiptypes.js';
import { LAMP_H } from '../js/core/const.js';

export const MOCK_NIGHT = {
  id: 4, date: '28 December 1899', title: 'Rain on the glass', duration: 200, seed: 1228, look: 'clear',
  weather: { sea: 0.28, windDir: 0.7, windSpeed: 0.4, fog: 0.1, rain: 0, snow: 0.35, moon: 0.7, aurora: 0 }, sight: 0.2, allow: 2,
  havens: [
    { id: 'caul', x: -80, y: 62, r: 8, face: -1.45 },
    { id: 'stell', x: 82, y: 88, r: 8, face: 1.5 },
    { id: 'sea', x: 10, y: 196, r: 20, face: 0 },
  ],
  hazards: [
    { kind: 'land', at: [[-104, 18, 20, 13], [-108, 40, 17, 17], [-112, 62, 20, 14], [-104, 86, 18, 19], [-110, 112, 20, 15], [-116, 142, 18, 12]] },
    { kind: 'land', at: [[108, 40, 20, 15], [112, 66, 17, 18], [112, 90, 18, 13], [106, 114, 17, 20], [114, 140, 20, 14]] },
    { kind: 'stack', at: [[-34, 66, 5.5, 26], [-28.5, 70, 3.2, 15]] },
    { kind: 'stack', at: [[42, 104, 6.5, 30]] },
    { kind: 'stack', at: [[58, 34, 4.5, 20], [63, 31, 3, 12]] },
    { kind: 'reef', at: [[-8, 98, 5], [-1, 102, 4.5], [6, 101, 3.5]] },
    { kind: 'reef', at: [[-52, 104, 4.5], [-56, 110, 4]] },
    { kind: 'reef', at: [[24, 62, 4], [29, 58, 3.5], [33, 60, 2.6]] },
    { kind: 'reef', at: [[-20, 146, 5.5], [-12, 150, 4]] },
    { kind: 'shoal', at: [[68, 130, 8], [60, 138, 6]] },
    { kind: 'wreck', at: [[-46, 38, 2.6]] },
  ],
  arrivals: [],
};

const NAMES = [['Bonnie Jean', 'smack', 'herring'], ['Quiet Waters', 'smack', 'ling and cod'], ['Annie Laurie', 'cutter', 'mail'], ['Prospero', 'brig', 'Baltic deal'], ['Clyde Maid', 'steamer', 'passengers'], ['Hopeful', 'barge', 'coal'], ['Lady Augusta', 'liner', 'passengers'], ['Erik', 'whaler', 'oil']];

export function createMock(params = {}) {
  const num = (k, d) => (params[k] === undefined || params[k] === null ? d : Number(params[k]));
  const night = { ...MOCK_NIGHT, look: params.look || MOCK_NIGHT.look, weather: { ...MOCK_NIGHT.weather } };
  for (const k of Object.keys(night.weather)) night.weather[k] = num(k, night.weather[k]);
  const field = createField(night);
  const r = rng(night.seed);
  const state = {
    t: num('t', 0), duration: night.duration, clock: 0, phase: params.phase || 'night', night, field,
    lamp: { x: 0, y: 0, h: LAMP_H, aim: { x: 0, y: 80 }, pool: { x: 0, y: 80 }, bearing: 0, range: 80, radius: 6.5, reach: 150, burn: 0, pressure: 0.8, starved: false, blocked: false, sweep: false },
    strokes: [], glowLife: 14, ships: [], seen: {},
    weather: { ...night.weather, gust: 0, lightning: 0 },
    currents: [], whirls: params.whirl ? [{ x: 30, y: 135, r: 22, strength: 1, spin: 1 }] : [],
    banks: params.banks ? [{ x: -30, y: 120, r: 30, density: 0.8 }, { x: 50, y: 70, r: 22, density: 0.6 }] : [],
    ice: params.ice ? Array.from({ length: 14 }, (_, i) => ({ id: `ice-${i}`, x: r.range(-80, 80), y: r.range(40, 180), r: r.range(2, 5.5), rot: r.range(0, TAU), melt: 0 })) : [],
    wreckers: params.wreckers ? [{ id: 'w0', x: 90, y: 60, lit: 1, fear: 0 }] : [],
    creature: null,
    horn: { ready: true, cool: 0, active: 0, level: 1 }, rockets: { left: 2, active: 0, x: 0, y: 90 },
    tally: { due: 11, home: 3, lost: 1, ownPort: 3, soulsHome: 41, soulsLost: 2, allow: 2 },
    ledger: NAMES.map((n, i) => ({ id: `L${i}`, name: n[0], kind: n[1], from: 'Leith', to: i % 2 ? 'stell' : 'caul', souls: 4 + i * 3, cargo: n[2], outcome: ['home', 'home', 'lost', 'diverted', null, null, null, null][i], t: i * 12 })),
    done: null,
  };
  const events = [];

  // Rails: closed loops for ships to run along.
  const loops = [
    [[-60, 160], [-34, 130], [-30, 110], [-22, 84], [-44, 58], [-70, 60], [-78, 90], [-80, 130]],
    [[50, 170], [24, 132], [18, 112], [16, 80], [44, 74], [74, 88], [78, 120], [70, 156]],
    [[0, 180], [-34, 128], [-24, 40], [10, 34], [40, 48], [60, 74], [30, 132]],
  ];
  const at = (loop, u) => { // Catmull-Rom around the loop
    const n = loop.length, f = ((u % n) + n) % n, i = Math.floor(f), k = f - i;
    const p = (j) => loop[(i + j + n) % n];
    const c = (a, b, d, e) => 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k);
    return [c(p(-1)[0], p(0)[0], p(1)[0], p(2)[0]), c(p(-1)[1], p(0)[1], p(1)[1], p(2)[1])];
  };
  const kinds = (params.kinds ? params.kinds.split(',') : ['smack', 'cutter', 'brig', 'steamer', 'barge', 'liner', 'whaler', 'lugger', 'lifeboat']);
  const rails = kinds.map((kind, i) => {
    const T = SHIP_TYPES[kind];
    const ship = {
      id: `s${i}`, kind, name: NAMES[i % NAMES.length][0], cargo: NAMES[i % NAMES.length][2], souls: Math.round((T.souls[0] + T.souls[1]) / 2), to: ['caul', 'stell', 'sea'][i % 3],
      x: 0, y: 0, heading: 0, speed: T.speed, len: T.len, beam: T.beam, mast: T.mast, mode: i % 3 === 0 ? 'approach' : 'follow', stroke: null, s: 0,
      hull: T.hull, hullMax: T.hull, lit: 0, danger: 0, hail: 0, dark: !!T.dark, ghost: !!T.ghost, mail: kind === 'cutter', sink: 0, fade: 1, wake: [], heel: 0, cold: 0,
    };
    state.ships.push(ship);
    return { ship, loop: loops[i % loops.length], u: (i * 2.7) % 8, rate: T.speed / 34 };
  });
  if (params.creature) state.creature = { x: 0, y: 120, heading: 0, speed: 7, segs: Array.from({ length: 20 }, () => ({ x: 0, y: 120 })), depth: 0.35, mode: 'follow', call: 0, hurt: 0 };

  let stroke = null, strokeN = 0, lastLightning = 0;
  const lampPath = (t) => [Math.sin(t * 0.21) * 62 + Math.sin(t * 0.53) * 16, 92 + Math.sin(t * 0.33 + 1) * 48];

  const step = (dt) => {
    state.t += dt;
    const t = state.t;
    state.clock = (t % state.duration) / state.duration;
    const L = state.lamp;
    if (!mock.manualAim) [L.aim.x, L.aim.y] = lampPath(t);
    L.pool.x = damp(L.pool.x, L.aim.x, 9, dt); L.pool.y = damp(L.pool.y, L.aim.y, 9, dt);
    L.bearing = headingOf(L.pool.x, L.pool.y); L.range = Math.hypot(L.pool.x, L.pool.y);
    const hit = field.beamHit(L.bearing, L.range); L.blocked = hit.blocked;
    if (hit.blocked) { L.pool.x = Math.sin(L.bearing) * hit.dist; L.pool.y = Math.cos(L.bearing) * hit.dist; L.range = hit.dist; }
    const wantBurn = mock.manualBurn ?? (t % 11 < 6);
    L.burn = damp(L.burn, wantBurn ? 1 : 0, 10, dt);
    L.pressure = clamp01(L.pressure + (wantBurn ? -0.105 : 0.07) * dt);
    if (wantBurn && !L.blocked) {
      if (!stroke) { stroke = { id: `k${strokeN++}`, pts: [], open: true, claimed: [] }; state.strokes.push(stroke); events.push({ type: 'lamp:open', t }, { type: 'stroke:start', t, id: stroke.id, x: L.pool.x, y: L.pool.y }); }
      const p = stroke.pts[stroke.pts.length - 1];
      if (!p || Math.hypot(p.x - L.pool.x, p.y - L.pool.y) > 1.5) { stroke.pts.push({ x: L.pool.x, y: L.pool.y, t }); events.push({ type: 'stroke:point', t, id: stroke.id, x: L.pool.x, y: L.pool.y, n: stroke.pts.length }); }
    } else if (stroke) { stroke.open = false; events.push({ type: 'stroke:end', t, id: stroke.id }, { type: 'lamp:shut', t }); stroke = null; }
    for (const s of state.strokes) while (s.pts.length && t - s.pts[0].t > state.glowLife) s.pts.shift();
    state.strokes = state.strokes.filter((s) => s.open || s.pts.length);

    for (const hz of field.hazards) {
      const d = Math.hypot(hz.cx - L.pool.x, hz.cy - L.pool.y) - hz.bound;
      const v = state.seen[hz.id] || 0;
      state.seen[hz.id] = clamp01(v + (d < L.radius ? dt / 0.35 : -dt / 7));
    }
    for (const m of rails) {
      const s = m.ship;
      m.u += m.rate * dt * 0.9;
      const [x, y] = at(m.loop, m.u), [x2, y2] = at(m.loop, m.u + 0.05);
      const h = headingOf(x2 - x, y2 - y);
      s.heel = damp(s.heel, clampSigned(wrapAngle(h - s.heading) / dt / 1.2), 3, dt);
      s.x = x; s.y = y; s.heading = h;
      const lit = Math.hypot(x - L.pool.x, y - L.pool.y) < L.radius + 3 ? 1 : 0;
      if (lit && s.lit < 0.1) { s.hail = 1; events.push({ type: 'ship:hail', t, id: s.id }); }
      s.lit = damp(s.lit, lit, 6, dt); s.hail = Math.max(0, s.hail - dt * 0.8);
      s.danger = clamp01(1 - field.nearest(x + Math.sin(h) * 12, y + Math.cos(h) * 12, (z) => z.kind !== 'shoal').d / 8);
      const last = s.wake[s.wake.length - 1];
      const sx = x - Math.sin(h) * s.len * 0.5, sy = y - Math.cos(h) * s.len * 0.5;
      if (!last || t - last.t > 0.3) { s.wake.push({ x: sx, y: sy, t }); if (s.wake.length > 40) s.wake.shift(); }
    }
    if (state.creature) {
      const c = state.creature, [x, y] = [Math.sin(t * 0.17) * 52, 118 + Math.cos(t * 0.23) * 40];
      c.heading = headingOf(x - c.x, y - c.y); c.x = x; c.y = y; c.depth = 0.35 + 0.3 * Math.sin(t * 0.4); c.call = Math.max(0, Math.sin(t * 0.5) - 0.7) * 3;
      c.segs[0] = { x, y };
      for (let i = 1; i < c.segs.length; i++) { const a = c.segs[i - 1], b = c.segs[i], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; if (d > 3.4) { b.x = a.x + ((b.x - a.x) / d) * 3.4; b.y = a.y + ((b.y - a.y) / d) * 3.4; } }
    }
    const storm = night.look === 'storm' || params.lightning;
    state.weather.lightning = Math.max(0, state.weather.lightning - dt * 2.2);
    if (storm && t - lastLightning > 5.5) { lastLightning = t; state.weather.lightning = 1; events.push({ type: 'lightning', t, x: r.range(-90, 90), y: r.range(150, 260), power: 1 }); }
    state.weather.gust = smoothstep(0.8, 1, Math.sin(t * 0.3));
    for (const i of state.ice) { i.x += Math.sin(state.weather.windDir) * dt * 0.6; i.rot += dt * 0.03; if (i.x > 95) i.x = -90; }
    state.horn.active = Math.max(0, state.horn.active - dt * 0.4); state.rockets.active = Math.max(0, state.rockets.active - dt / 6);
  };
  const clampSigned = (v) => Math.max(-1, Math.min(1, v));

  const mock = { night, field, state, events, step, manualAim: false, manualBurn: undefined, lerp };
  for (let i = 0; i < 240; i++) step(1 / 30); // start mid-scene, with wakes and glow already laid
  events.length = 0;
  return mock;
}

export const paramsFromUrl = () => Object.fromEntries(new URLSearchParams(location.search));
