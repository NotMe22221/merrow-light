// The static hazards of one night: what ships hit, what blocks the lamp, what the renderer draws.
// The visible shoreline and the collision shoreline are the same function, so nothing ever "feels unfair".
import { TAU, clamp, noise2, wrapAngle, hashString } from './math.js';
import { LAMP_H, ROCK } from './const.js';

// kind      tall?  effect
// rock      yes    the lighthouse's own rock (always added, never shadows its own lamp)
// land      yes    coast and headlands: wrecks ships, throws a lamp shadow
// stack     yes    sea stack: wrecks ships, throws a lamp shadow, always visible as a silhouette
// reef      no     awash: wrecks ships, visible as faint breakers, or clearly when lit
// shoal     no     sandbank: grounds a ship for a while, no hull damage
// wreck     no     what is left of an earlier ship: behaves like a small reef
export const KIND_HEIGHT = { rock: 7, land: 15, stack: 24, reef: 0.5, shoal: 0, wreck: 1.2 };
export const TALL = { rock: true, land: true, stack: true };
const WOBBLE = { rock: 0.9, land: 1.6, stack: 0.7, reef: 0.8, shoal: 1.4, wreck: 0.3 };
const SMOOTH = { rock: 3, land: 7, stack: 1.5, reef: 2.5, shoal: 5, wreck: 1 };

const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
};

function makeHazard(src, id) {
  const kind = src.kind;
  const blobs = src.at.map(([x, y, r, h]) => ({ x, y, r, h: h ?? src.h ?? KIND_HEIGHT[kind] }));
  let cx = 0, cy = 0;
  for (const b of blobs) { cx += b.x; cy += b.y; }
  cx /= blobs.length; cy /= blobs.length;
  let bound = 0;
  for (const b of blobs) bound = Math.max(bound, Math.hypot(b.x - cx, b.y - cy) + b.r);
  return { id, kind, blobs, cx, cy, bound: bound + 3, seed: hashString(id) % 9973, top: Math.max(...blobs.map((b) => b.h)) };
}

// Signed distance from (x, y) to a hazard's shoreline: negative inside.
export function hazardDist(hz, x, y) {
  const far = Math.hypot(x - hz.cx, y - hz.cy) - hz.bound;
  if (far > 30) return far; // conservative (never larger than the true distance)
  const k = SMOOTH[hz.kind];
  let d = Infinity;
  for (const b of hz.blobs) {
    const c = Math.hypot(x - b.x, y - b.y) - b.r;
    d = d === Infinity ? c : smin(d, c, k);
  }
  return d + noise2(x * 0.31, y * 0.31, hz.seed) * WOBBLE[hz.kind] + noise2(x * 0.83, y * 0.83, hz.seed + 5) * WOBBLE[hz.kind] * 0.35;
}

export const OCC_N = 1024; // bearings in the lamp-shadow table

export function createField(night) {
  const hazards = [makeHazard({ kind: 'rock', at: [[ROCK.x, ROCK.y, ROCK.r - 2, 7], [7, 5, 5, 4], [-6, 4, 5, 3], [2, -7, 6, 5]] }, 'rock')];
  (night.hazards || []).forEach((h, i) => hazards.push(makeHazard(h, h.id || `${h.kind}-${i}`)));

  // Lamp shadows. For each bearing, up to two dark intervals [start, end) of distance from the lamp.
  // A sea point at distance r behind a rock of height h at distance d is dark while the ray from the
  // lens (LAMP_H) to that point passes below the rock's top: r < d * LAMP_H / (LAMP_H - h).
  const occ = new Float32Array(OCC_N * 4).fill(1e6);
  for (let i = 0; i < OCC_N; i++) {
    const a = (i / OCC_N) * TAU;
    const sx = Math.sin(a), sy = Math.cos(a);
    const spans = [];
    for (const hz of hazards) {
      if (!TALL[hz.kind] || hz.kind === 'rock') continue;
      for (const b of hz.blobs) {
        const along = b.x * sx + b.y * sy;
        if (along <= 0) continue;
        const off = Math.abs(b.x * sy - b.y * sx);
        const r = b.r * 0.94;
        if (off >= r) continue;
        const half = Math.sqrt(r * r - off * off);
        const d0 = along - half, dm = along;
        // Rocks taper: the grazing edge of a stack is lower than its middle.
        const h = b.h * (0.45 + 0.55 * (half / r));
        const end = h >= LAMP_H - 0.5 ? 1e6 : (dm * LAMP_H) / (LAMP_H - h);
        spans.push([Math.max(0, d0), Math.max(end, along + half)]);
      }
    }
    spans.sort((p, q) => p[0] - q[0]);
    const merged = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s[0] <= last[1] + 1) last[1] = Math.max(last[1], s[1]);
      else merged.push(s.slice());
    }
    if (merged.length > 2) merged[1][1] = merged[merged.length - 1][1];
    merged.slice(0, 2).forEach((m, j) => { occ[i * 4 + j * 2] = m[0]; occ[i * 4 + j * 2 + 1] = m[1]; });
  }

  const occAt = (bearing) => {
    let i = Math.round((bearing / TAU) * OCC_N) % OCC_N;
    if (i < 0) i += OCC_N;
    return i * 4;
  };

  const field = {
    night, hazards, occ,

    // Nearest hazard. filter: optional (hazard) => boolean.
    nearest(x, y, filter) {
      let best = null, d = Infinity;
      for (const hz of hazards) {
        if (filter && !filter(hz)) continue;
        const c = hazardDist(hz, x, y);
        if (c < d) { d = c; best = hz; }
      }
      return { d, hazard: best };
    },

    // Unit vector pointing away from a hazard's shoreline at (x, y).
    normal(hz, x, y) {
      const e = 0.35;
      const gx = hazardDist(hz, x + e, y) - hazardDist(hz, x - e, y);
      const gy = hazardDist(hz, x, y + e) - hazardDist(hz, x, y - e);
      const l = Math.hypot(gx, gy) || 1;
      return { x: gx / l, y: gy / l };
    },

    // Is the sea at (x, y) in the lamp's shadow?
    inShadow(x, y) {
      const r = Math.hypot(x, y);
      const i = occAt(Math.atan2(x, y));
      return (r > occ[i] && r < occ[i + 1]) || (r > occ[i + 2] && r < occ[i + 3]);
    },

    // Where the centre of a beam aimed at distance `range` really lands: on the sea, or on a rock face.
    beamHit(bearing, range) {
      const i = occAt(bearing);
      if (range > occ[i] && range < occ[i + 1]) return { dist: occ[i], blocked: true };
      if (range > occ[i + 2] && range < occ[i + 3]) return { dist: occ[i + 2], blocked: true };
      return { dist: range, blocked: false };
    },

    // Is a straight run from A to B clear of hazards by `margin`? Used by bots, charts and tests.
    clear(ax, ay, bx, by, margin = 3, filter) {
      const L = Math.hypot(bx - ax, by - ay);
      let s = 0;
      while (s <= L) {
        const t = L ? s / L : 0;
        const { d } = field.nearest(ax + (bx - ax) * t, ay + (by - ay) * t, filter);
        if (d < margin) return false;
        s += Math.max(0.8, d - margin);
      }
      return true;
    },
  };
  return field;
}

// Bake signed distances into a square grid for the renderer (covers MAP; row 0 is the south edge).
// Returns Float32Array size*size*4: R solid hazards (rock, land, stack, reef, wreck), G shoals,
// B tall hazards only (land, stack, rock), A 0..1 id-hash of the nearest solid hazard.
export function bakeField(field, map, size = 256) {
  const out = new Float32Array(size * size * 4);
  const solids = field.hazards.filter((h) => h.kind !== 'shoal');
  const shoals = field.hazards.filter((h) => h.kind === 'shoal');
  for (let j = 0; j < size; j++) {
    const y = map.cy + ((j + 0.5) / size - 0.5) * 2 * map.half;
    for (let i = 0; i < size; i++) {
      const x = map.cx + ((i + 0.5) / size - 0.5) * 2 * map.half;
      let ds = 60, dt = 60, dg = 60, id = 0;
      for (const hz of solids) {
        const d = hazardDist(hz, x, y);
        if (d < ds) { ds = d; id = (hz.seed % 251) / 251; }
        if (TALL[hz.kind] && d < dt) dt = d;
      }
      for (const hz of shoals) dg = Math.min(dg, hazardDist(hz, x, y));
      const o = (j * size + i) * 4;
      out[o] = ds; out[o + 1] = dg; out[o + 2] = dt; out[o + 3] = id;
    }
  }
  return out;
}

export { wrapAngle };
