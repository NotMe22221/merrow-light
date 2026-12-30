// The coast: cliffs, gullies, moor, and a gentler slope behind each harbour. The shape is a function of position, so the
// village, the pier and the wreckers' fire can all ask how high the ground is.
import { INK } from './palette.js';
import { blend, tint } from './kit.js';
import { buildTerrain } from './terrain.js';
import { SKIRT } from './rocks.js';
import { build, parks } from './crofts.js';
import { TAU, clamp, clamp01, fbm2, hash2, lerp, noise2, smoothstep } from '../core/math.js';
import { FIELD } from '../core/const.js';
import { hazardDist } from '../core/field.js';

const EDGE = { x0: FIELD.minX - 2, x1: FIELD.maxX + 2, y0: FIELD.minY - 2, y1: FIELD.maxY + 2 }; // beyond this the coast is ours to invent
const BEYOND = 88, ENDS = 46; // how far the coast goes on past the field: outward, and to north and south
const LEDGES = [-0.5, -1.05, -1.6]; // a shelf half way up every cliff, and the cliff's lip
const ROOM = 1.9, KERB = 0.9; // level ground wanted on every side of a wreckers' fire, and how far that has to be from the water

const shapes = new WeakMap(); // one shape per hazard per field: the village asks thousands of times
function landShape(hz, field) {
  let per = shapes.get(field);
  if (!per) shapes.set(field, (per = new Map()));
  if (!per.has(hz.id)) per.set(hz.id, makeShape(hz, field));
  return per.get(hz.id);
}

function makeShape(hz, field) {
  const seed = hz.seed;
  // Signed distance to the shore. Inside the field it is the rules' own; past the edge the coastline runs on outward.
  const dist = (x, y) => {
    const cx = clamp(x, EDGE.x0, EDGE.x1), cy = clamp(y, EDGE.y0, EDGE.y1);
    if (cx === x && cy === y) return hazardDist(hz, x, y);
    const out = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
    const d = hazardDist(hz, cx, cy) - Math.min(16, out * 0.4) + noise2(x * 0.055, y * 0.055, seed + 3) * 5 * Math.min(1, out / 14);
    return Math.max(d, out - BEYOND, EDGE.y0 - ENDS - y, y - EDGE.y1 - ENDS);
  };
  // Harbours on this land: where the lane from the mouth first meets the shore.
  const harbours = [];
  for (const v of field.night.havens || []) {
    const fx = Math.sin(v.face), fy = Math.cos(v.face);
    let t = 0;
    while (t < 45 && dist(v.x + fx * t, v.y + fy * t) > 0) t += 0.5;
    if (t < 45 && field.nearest(v.x + fx * (t + 2), v.y + fy * (t + 2), (h) => h.kind === 'land').hazard === hz) harbours.push(survey(dist, { haven: v, x: v.x + fx * t, y: v.y + fy * t, fx, fy }));
  }
  // 1 in the middle of a village, 0 out on the cliffs.
  const near = (h, x, y) => {
    const dx = x - h.x, dy = y - h.y;
    if (Math.abs(dx) > 38 || Math.abs(dy) > 38) return 0;
    const in_ = clamp(dx * h.fx + dy * h.fy, 0, 15);
    return 1 - smoothstep(12, 23, Math.sqrt((dx - h.fx * in_) ** 2 + (dy - h.fy * in_) ** 2));
  };
  const gentle = (x, y) => harbours.reduce((w, h) => Math.max(w, near(h, x, y)), 0);
  const summit = (x, y) => { // the height the chart gives, blended between its circles, and hills behind
    const cx = clamp(x, EDGE.x0, EDGE.x1), cy = clamp(y, EDGE.y0, EDGE.y1);
    let sum = 0, w = 0;
    for (const b of hz.blobs) { const k = 1 / (0.15 + ((cx - b.x) ** 2 + (cy - b.y) ** 2) / (b.r * b.r)) ** 2; sum += b.h * k; w += k; }
    return sum / w + Math.min(10, Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) * 0.13);
  };
  const size = hz.blobs.reduce((s, b) => s + b.r, 0) / hz.blobs.length;
  // Height of the ground at e = -d inland. `lip` is the height of the cliff's edge there.
  const lipOf = (x, y, H = summit(x, y)) => {
    const g = 1 - Math.min(1, Math.abs(noise2(x * 0.105, y * 0.105, seed + 21)) * 4.2), gully = g * g;
    return clamp(H * (0.42 + 0.17 * noise2(x * 0.06, y * 0.06, seed + 8)), 2.4, 10.5) * (1 - 0.72 * gully);
  };
  const ground = (x, y, d) => {
    if (d >= 0) return Math.max(SKIRT, -d * 2.4);
    const e = -d, H = summit(x, y), lip = lipOf(x, y, H);
    const rise = smoothstep(0, 1, Math.min(1, e / (size * 0.86))), open = lip + (clamp(H * 0.45, 2.4, 10.5) - lip) * smoothstep(2, 9, e);
    let h = e < 1.6 ? lip * smoothstep(0, 1.6, e) : open + Math.max(0, H - open) * rise + fbm2(x * 0.09, y * 0.09, 3, seed) * 2.6 * Math.min(1, e / 9);
    for (const b of harbours) { // a strand to build on, then a steady slope
      const w = near(b, x, y);
      if (w > 0) { const in_ = Math.min(e * 3, Math.max(e, b.inland(x, y))); h = lerp(h, 1.05 * Math.min(1, e / 0.5) + Math.max(0, in_ - 2.4) * 0.43 + Math.max(0, in_ - 13) * 0.12, w); }
    }
    return h;
  };
  // A fire may be lit at the very lip of a cliff. Its people stand on the nearest ground with room for them, looking out to sea.
  const stand = (x, y) => {
    let best = null, least = Infinity;
    for (let q = 0; q < least && q <= 8; q += 0.5) for (let i = 0; i < (q ? 16 : 1); i++) {
      const px = x + q * Math.sin((i / 16) * TAU), py = y + q * Math.cos((i / 16) * TAU);
      let edge = -Infinity;
      for (let k = 0; k < 8; k++) edge = Math.max(edge, dist(px + ROOM * Math.sin((k / 8) * TAU), py + ROOM * Math.cos((k / 8) * TAU)));
      const cost = q + 5 * Math.max(0, edge + KERB);
      if (cost < least) { least = cost; best = [px, py]; }
    }
    const [px, py] = best, face = Math.atan2(dist(px + 3, py) - dist(px - 3, py), dist(px, py + 3) - dist(px, py - 3));
    return { x: px, y: py, h: Math.max(1.5, ground(px, py, dist(px, py))), face };
  };
  const fires = (field.night.wreckers || []).flatMap((w) => [[w.x, w.y], ...(w.sites || [])]).filter(([x, y]) => dist(x, y) < 6).map(([x, y]) => stand(x, y));
  const level = (x, y, h) => { // trodden flat round every fire
    for (const f of fires) { const q = Math.sqrt((x - f.x) ** 2 + (y - f.y) ** 2); if (q < ROOM + 2.6) h = lerp(f.h, h, smoothstep(ROOM + 0.4, ROOM + 2.6, q)); }
    return h;
  };
  const height = (x, y, d) => (d < 0 ? level(x, y, ground(x, y, d)) : ground(x, y, d));
  return { dist, height, level, gentle, harbours, fires, stand, lipOf, seed };
}

// Walk the shore of a harbour: how far inland of the first point the water ends, `side` units to the right as you look in.
// (The distance function will not do for this: between two headlands it hardly grows.)
const WIDE = 24, PACE = 1.5;
function survey(dist, h) {
  const edge = [];
  for (let side = -WIDE; side <= WIDE; side += PACE) {
    let t = -14;
    while (t < 14 && dist(h.x + h.fx * t + h.fy * side, h.y + h.fy * t - h.fx * side) > 0) t += 0.4;
    edge.push(t);
  }
  h.shore = (side) => { const f = clamp((side + WIDE) / PACE, 0, edge.length - 1.001), i = Math.floor(f); return lerp(edge[i], edge[i + 1], f - i); };
  h.inland = (x, y) => { const dx = x - h.x, dy = y - h.y; return dx * h.fx + dy * h.fy - h.shore(dx * h.fy - dy * h.fx); };
  return h;
}

// The land hazard a haven stands on, with the harbour's place on its shore, or null.
export function harbourOf(haven, field) {
  for (const hz of field.hazards) {
    if (hz.kind !== 'land') continue;
    const shape = landShape(hz, field), harbour = shape.harbours.find((h) => h.haven.id === haven.id && h.haven.x === haven.x && h.haven.y === haven.y);
    if (harbour) return { shape, harbour, hazard: hz };
  }
  return null;
}

// Where the wreckers stand whose fire the rules put at (x, y): { x, y, h, face }, up to a few units inland of it. `face` is the
// heading they look out to sea on. With no land in the field it is the place itself.
export function fireStand(field, x, y) {
  const shapes = field.hazards.filter((hz) => hz.kind === 'land').map((hz) => landShape(hz, field));
  if (!shapes.length) return { x, y, h: 0.6, face: 0 };
  return shapes.reduce((a, b) => (b.dist(x, y) < a.dist(x, y) ? b : a)).stand(x, y);
}

export function land(m, hz, field) {
  const S = landShape(hz, field), { dist, height, level, gentle, seed } = S, pad = 6;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of hz.blobs) { x0 = Math.min(x0, b.x - b.r); x1 = Math.max(x1, b.x + b.r); y0 = Math.min(y0, b.y - b.r); y1 = Math.max(y1, b.y + b.r); }
  x0 = x0 < EDGE.x0 ? EDGE.x0 - BEYOND : x0 - 18; x1 = x1 > EDGE.x1 ? EDGE.x1 + BEYOND : x1 + 18;
  y0 = y0 < EDGE.y0 ? EDGE.y0 - ENDS : y0 - 18; y1 = y1 > EDGE.y1 ? EDGE.y1 + ENDS : y1 + 18;
  // How far a point lies outside what is looked at closely: the field and the harbours at its edge. 0 there, 1 far away.
  const far = (x, y) => { const out = Math.sqrt((x - clamp(x, EDGE.x0, EDGE.x1)) ** 2 + (y - clamp(y, EDGE.y0, EDGE.y1)) ** 2); return out > 4 ? clamp01((out - 4) / 22) * (1 - gentle(x, y)) : 0; };
  const above = parks(S, hz);
  const trodden = S.fires.flatMap((f) => [[f.x, f.y, f.h], ...Array.from({ length: 8 }, (_, i) => [f.x + (ROOM + 0.3) * Math.sin((i / 8) * TAU), f.y + (ROOM + 0.3) * Math.cos((i / 8) * TAU), f.h])]);
  const bed = (x, y, h) => { const v = h * 0.62 + noise2(x * 0.07, y * 0.07, seed + 5) * 1.6; return hash2(Math.floor(v), 3, seed); };
  buildTerrain(m, {
    dist, box: [x0 - pad, y0 - pad, x1 + pad, y1 + pad], step: 1.05, seed, hollow: 0.55, spots: [...trodden, ...above.spots],
    // Out past the field the cliffs are only a silhouette: fewer points.
    lines: [{ at: 1.3, gap: 2.4 }, { at: 0, gap: 1.35 }, ...LEDGES.map((at) => ({ at, gap: 1.6 }))],
    thin: (x, y) => 1 + 3.5 * far(x, y),
    space: (x, y, d) => lerp(lerp(2.2, 3.7, clamp01((-d - 2) / 8)), 8.5, far(x, y)),
    height: (x, y, d, line) => {
      if (line === 0) return SKIRT;
      if (line === 1) return 0;
      const w = gentle(x, y), lip = S.lipOf(x, y), j = hash2(Math.round(x * 5), Math.round(y * 5), seed);
      if (line === 2) return lerp(lip * (0.4 + 0.12 * j), 1.02, w);
      if (line === 3) return level(x, y, lerp(lip * (0.5 + 0.12 * j), 1.05, w));
      if (line === 4) return level(x, y, lerp(lip * (0.93 + 0.12 * j), 1.08, w));
      return height(x, y, d);
    },
    paint: (t) => {
      const w = gentle(t.x, t.y), high = clamp01((t.h - 2.5) / 7), white = clamp01(0.12 + high * 0.95 + (t.r - 0.5) * 0.35);
      if (t.d > -1.5 && w > 0.5 && t.h > 0) return { ...INK.granite, snow: 0.4 }; // the quay
      if (t.slope > 0.3 || t.h < 0.6) {
        if (t.h < 0.4) return INK.weed;
        const v = bed(t.x, t.y, t.h), c = v < 0.25 ? blend(INK.rock, INK.rockWarm, 0.6) : v < 0.42 ? blend(INK.rock, INK.rockPale, 0.6) : tint(INK.rock, 0.8 + v * 0.35);
        return t.high > 5 && t.r > 0.9 ? blend(c, INK.guano, 0.4) : { ...c, snow: 0.35 + white * 0.65 };
      }
      const n = noise2(t.x * 0.13, t.y * 0.13, seed + 40), turf = n > 0.25 ? INK.heather : n > -0.25 ? INK.moor : INK.grass;
      // The wind scours the moor in patches, down to the heather.
      const bare = smoothstep(0.05, 0.6, noise2(t.x * 0.05, t.y * 0.05, seed + 60) + 0.5 * noise2(t.x * 0.16, t.y * 0.16, seed + 61));
      return { ...(t.slope > 0.17 ? blend(turf, INK.rock, 0.5) : turf), snow: w > 0.4 ? 0.3 + white * 0.4 : white * (1 - 0.82 * bare) };
    },
  });
  build(m, above);
}
