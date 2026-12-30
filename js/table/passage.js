// Can a ship get home at all? A coarse flood from the open north to each harbour, always by the widest water first, so that it
// finds not only whether the way is shut but where: the tightest place on the best way there is.
import { createField, hazardDist } from '../core/field.js';
import { HAVENS, SEA, printed } from './place.js';

const NEED = 7;        // half the width of a channel: fourteen units from rock to rock
const SLACK = 0.8;     // what a two-unit grid can miss of a channel that is just wide enough
const STEP = 2, X0 = -96, Y0 = -28, NX = 97, NY = 115;
const LEVELS = 96, FINE = 0.25, DEEPEST = 14; // widths are sorted into bands of a quarter unit, from -10 up to 14
const HOLE = 0.4;      // inside this share of a whirl nothing floats for long

const spot = (k) => [X0 + (k % NX) * STEP, Y0 + ((k / NX) | 0) * STEP];

// Room on either side at every point of the grid, for the things in `list`.
const known = new Map(); // by the shape of each thing: most of a chart is unchanged from one stroke to the next
function soundRound(key, reach, cx, cy, dist) {
  let near = known.get(key);
  if (near) { known.delete(key); known.set(key, near); return near; }
  near = [];
  const i0 = Math.max(0, Math.floor((cx - reach - X0) / STEP)), i1 = Math.min(NX - 1, Math.ceil((cx + reach - X0) / STEP));
  const j0 = Math.max(0, Math.floor((cy - reach - Y0) / STEP)), j1 = Math.min(NY - 1, Math.ceil((cy + reach - Y0) / STEP));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const d = dist(X0 + i * STEP, Y0 + j * STEP);
    if (d < DEEPEST) near.push(j * NX + i, d);
  }
  known.set(key, near);
  if (known.size > 160) known.delete(known.keys().next().value);
  return near;
}

function roomOn(night) {
  const room = new Float32Array(NX * NY).fill(DEEPEST);
  const lay = (near) => { for (let i = 0; i < near.length; i += 2) if (near[i + 1] < room[near[i]]) room[near[i]] = near[i + 1]; };
  const field = createField(night), fixed = new Set(printed.hazards.map((h) => h.id));
  for (const hz of field.hazards) {
    const key = fixed.has(hz.id) ? hz.id : `${hz.id} ${hz.blobs.map((b) => `${b.x},${b.y},${b.r}`).join(' ')}`;
    lay(soundRound(key, hz.bound + DEEPEST, hz.cx, hz.cy, (x, y) => hazardDist(hz, x, y)));
  }
  for (const w of night.whirls || []) lay(soundRound(`whirl ${w.x},${w.y},${w.r}`, w.r + DEEPEST, w.x, w.y, (x, y) => Math.hypot(x - w.x, y - w.y) - w.r * HOLE));
  return room;
}

// The widest way from the north to one harbour: { width, x, y }, and the place where it is that narrow.
function widestWay(room, haven) {
  const band = (d) => Math.max(0, Math.min(LEVELS - 1, Math.floor((d + 10) / FINE)));
  const queue = Array.from({ length: LEVELS }, () => []), from = new Int32Array(room.length).fill(-2);
  for (let i = 0; i < NX; i++) { const k = (NY - 1) * NX + i; from[k] = -1; queue[band(room[k])].push(k); }
  for (let b = LEVELS - 1; b >= 0; b--) while (queue[b].length) {
    const k = queue[b].pop(), i = k % NX, j = (k / NX) | 0, [x, y] = spot(k);
    if (Math.hypot(x - haven.x, y - haven.y) < haven.r) {
      let tight = k; // the first such place on the way in: past it, the search no longer cares to keep to the middle
      for (let p = k; p >= 0; p = from[p]) if (band(room[p]) <= band(room[tight])) tight = p;
      return { width: room[tight] * 2, x: spot(tight)[0], y: spot(tight)[1] };
    }
    for (const [u, v] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const p = i + u, q = j + v, m = q * NX + p;
      if (p < 0 || q < 0 || p >= NX || q >= NY || from[m] !== -2) continue;
      from[m] = k;
      queue[Math.min(b, band(room[m]))].push(m);
    }
  }
  return { width: -20, x: haven.x, y: haven.y };
}

// What is wrong with a night's chart: [{ kind: 'shut', havens: ['caul', 'stell'], x, y }], empty when every harbour can be reached.
export function shutHarbours(night) {
  const room = roomOn(night), out = [];
  for (const haven of HAVENS) {
    const way = widestWay(room, haven);
    if (way.width >= (NEED - SLACK) * 2) continue;
    const same = out.find((p) => Math.hypot(p.x - way.x, p.y - way.y) < 40); // one thing in the way of both
    if (same) same.havens.push(haven.id);
    else out.push({ kind: 'shut', havens: [haven.id], x: Math.max(SEA.minX, Math.min(SEA.maxX, way.x)), y: way.y });
  }
  return out;
}
