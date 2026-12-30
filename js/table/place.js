// The place: what is printed on the chart and never changes. It is the same coast, the same two harbours and the same four
// named stacks as on every night of the campaign. Everything else on the table is the player's to draw.
import { clamp } from '../core/math.js';
import { hazardDist, createField } from '../core/field.js';
import { linesAt, survey } from './outline.js';
import { CAUL, COAST, SEA_GATE, STACKS, STELL } from '../content/nights.js';

export { COAST, STACKS };
export const HAVENS = [CAUL, STELL];
export const OPEN_SEA = SEA_GATE;
export const STACK_NAMES = { tooth: 'The Tooth', deacon: 'The Deacon', 'long-meg': 'Long Meg', bairn: 'The Bairn' };

// The printed sea by itself.
export const printed = createField({ hazards: [...COAST, ...STACKS] });
const land = printed.hazards.filter((h) => h.kind === 'land');

// Water that has to stay open: round the lighthouse, and out from each harbour mouth. Each is a rounded bar from (x, y) to (x2, y2).
export const KEEP_CLEAR = [
  { x: 0, y: 0, x2: 0, y2: 0, r: 24 },
  ...HAVENS.map((h) => ({ x: h.x, y: h.y, x2: h.x - Math.sin(h.face) * 10, y2: h.y - Math.cos(h.face) * 10, r: 20 })),
];
// How far (x, y) is outside that water. Negative inside.
export function roomAt(x, y) {
  let room = Infinity;
  for (const c of KEEP_CLEAR) {
    const dx = c.x2 - c.x, dy = c.y2 - c.y, l = dx * dx + dy * dy;
    const t = l ? clamp(((x - c.x) * dx + (y - c.y) * dy) / l, 0, 1) : 0;
    room = Math.min(room, Math.hypot(x - c.x - dx * t, y - c.y - dy * t) - c.r);
  }
  return room;
}

// Where marks may lie. The far north is left alone, so that no ship meets a rock before the lamp can reach her.
export const SEA = { minX: -96, maxX: 96, minY: -22, maxY: 176 };

// Distance from (x, y) to the coast, negative ashore. Asked thousands of times while a mark is dragged, so it is sounded once.
const G = { x0: -110, y0: -40, step: 2, nx: 111, ny: 126 };
let soundings = null;
export function offshore(x, y) {
  if (!soundings) {
    soundings = new Float32Array(G.nx * G.ny);
    for (let j = 0, k = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++, k++) {
      const px = G.x0 + i * G.step, py = G.y0 + j * G.step;
      soundings[k] = Math.min(60, ...land.map((hz) => hazardDist(hz, px, py)));
    }
  }
  const fx = clamp((x - G.x0) / G.step, 0, G.nx - 1.001), fy = clamp((y - G.y0) / G.step, 0, G.ny - 1.001);
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * G.nx + i;
  return (soundings[k] * (1 - u) + soundings[k + 1] * u) * (1 - v) + (soundings[k + G.nx] * (1 - u) + soundings[k + G.nx + 1] * u) * v;
}

// Places on the shore where a fire could be set: a little way up from the water, in reach of the lamp, well clear of a real harbour.
let shore = null;
export function shoreSites() {
  if (shore) return shore;
  shore = [];
  for (const hz of land) {
    const box = [hz.cx - 60, -30, hz.cx + 60, 175];
    for (const line of linesAt(survey((x, y) => hazardDist(hz, x, y), box, 1), -3, 1.5)) for (const p of line) {
      const x = Math.round(p[0] * 2) / 2, y = Math.round(p[1] * 2) / 2;
      if (Math.abs(x) > 104 || y < 15 || Math.hypot(x, y) > 138 || offshore(x * 0.94, y * 0.94) < 0) continue;
      if (HAVENS.some((h) => Math.hypot(h.x - x, h.y - y) < h.r + 18)) continue;
      shore.push([x, y]);
    }
  }
  return shore;
}
