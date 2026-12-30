// Merrow Rock: jointed granite, levelled in a few places by the people who had to live on it. The station asks this module
// how high the ground is, so everything on the rock stands on it.
import { ink, tint } from './kit.js';
import { INK } from './palette.js';
import { bakeOcclusion } from './occlude.js';
import { blockSpots, jointed } from './blocks.js';
import { buildTerrain } from './terrain.js';
import { SKIRT, boxOf } from './rocks.js';
import { clamp01, hash2, wrapAngle } from '../core/math.js';
import { createField, hazardDist } from '../core/field.js';

const ROCK = createField({ hazards: [] }).hazards[0]; // the same on every chart
const shore = (x, y) => hazardDist(ROCK, x, y);

// Levelled ground: capsules from a to b (sim), r wide each side, at height h.
export const PADS = {
  landing: { a: [9.8, 8.4], b: [10.4, 9.2], r: 1.1, h: 0.95 }, // cut away to come ashore; comes first, so it wins
  tower: { a: [0, 0], b: [0, 0], r: 5.5, h: 6.6 },
  yard: { a: [0.0, -9.0], b: [4.7, -7.6], r: 2.4, h: 5.0 },
  front: { a: [-1.2, -10.5], b: [4.3, -10.3], r: 1.6, h: 5.0 }, // carries the yard's outer wall
  lee: { a: [6.0, -4.1], b: [7.1, 1.4], r: 1.35, h: 5.6 },
  boats: { a: [6.2, 6.0], b: [9.3, 5.2], r: 2.0, h: 4.0 },
  store: { a: [-5.4, 4.0], b: [-7.4, 4.7], r: 1.85, h: 4.3 },
  staff: { a: [-6.3, -0.9], b: [-6.3, -0.9], r: 0.8, h: 5.3 },
};
const reach = ({ a, b }, x, y) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? clamp01(((x - a[0]) * dx + (y - a[1]) * dy) / l) : 0;
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
};

// The stone has been leaned on, here, for a very long time.
const lean = (x, y) => Math.abs(wrapAngle(Math.atan2(x, y) + 0.02));
const worn = (x, y, d) => d > -2.3 && y > 0 && lean(x, y) < 0.27;

const crown = (x, y) => {
  let sum = 0, w = 0;
  for (const b of ROCK.blobs) { const k = 1 / (0.12 + ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.r * b.r)) ** 2; sum += b.h * k; w += k; }
  return sum / w;
};

// Every block is a step on the way up to the crown, except where the ground was levelled. All the beds dip the same way.
const BED = 0.95, DIP = [0.1, -0.07];
const blocks = jointed(boxOf(ROCK, 0), { size: [2.7, 1.75], strike: 0.62, seed: 40, keep: (x, y) => shore(x, y) < 0.6 });
for (const b of blocks.list) {
  const e = -shore(b.x, b.y);
  let pad = null, deep = 0.35;
  for (const p of Object.values(PADS)) { const k = p.r - Math.min(reach(p, b.x, b.y) - 0.45, ...b.poly.map(([x, y]) => reach(p, x, y))); if (k > deep && e > 0.3) { deep = k; pad = p; if (p === PADS.landing) break; } }
  b.pad = !!pad;
  const free = crown(b.x, b.y) * clamp01(0.12 + e / 2.7) + (b.id - 0.5) * 2.1 * clamp01(e);
  b.h = pad ? pad.h : Math.max(0.35, Math.round(Math.min(free, 6.4) / BED) * BED + (b.id * 7 % 1 - 0.5) * 0.3);
}
const top = (x, y, b) => (b.pad ? b.h : Math.max(0.22, b.h + (x - b.x) * DIP[0] + (y - b.y) * DIP[1]));

// Height of the rock at a sim position.
export function ground(x, y) {
  const d = shore(x, y), b = d < 0 ? blocks.at(x, y) : null;
  return b ? Math.min(top(x, y, b), -d * 9) : Math.max(SKIRT, -d * 2.3);
}

const WORN = ink('#7d857d', 0.5, 0, 0, 0.02), LICHEN = ink('#7f7a4e', 0.12, 1, 0, 0.1);

export function merrow(m) {
  buildTerrain(m, {
    dist: shore, box: boxOf(ROCK, 1), step: 0.55, seed: 11, hollow: 0.5, shy: 0.34,
    lines: [{ at: 1.3, gap: 1.6 }, { at: 0, gap: 0.85 }],
    spots: [
      ...blockSpots(blocks, top).filter(([x, y]) => !worn(x, y, shore(x, y))),
      ...Array.from({ length: 35 }, (_, i) => { const a = ((i % 7) / 6 - 0.5) * 0.5 - 0.02, k = Math.floor(i / 7) / 4, q = 6.4 + 2.1 * (1 - k); return [Math.sin(a) * q, Math.cos(a) * q, 0.35 + 4.6 * k ** 0.75]; }),
    ],
    height: (x, y, d, line) => (line === 0 ? SKIRT : 0),
    smooth: worn,
    paint: (t) => {
      if (worn(t.x, t.y, t.d)) return WORN;
      if (t.h < 0.3) return INK.weed;
      if (t.slope < 0.2) {
        if (t.h < 1.6) return t.r < 0.5 ? INK.barnacle : tint(INK.rockWet, 1.5);
        const b = blocks.at(t.x, t.y);
        if (b?.pad) return t.r < 0.4 ? INK.granite : tint(INK.granite, 0.88);
        return t.r < 0.3 ? LICHEN : t.r < 0.6 ? INK.grass : INK.rockPale;
      }
      const v = hash2(Math.floor(t.h / BED + 0.3), 5, 3);
      return tint(v < 0.3 ? INK.rockWarm : v < 0.55 ? INK.rockPale : INK.rock, 0.82 + 0.3 * t.r);
    },
  });
  bakeOcclusion(m, { cell: 0.42, floor: -0.4, strength: 0.75 });
}
