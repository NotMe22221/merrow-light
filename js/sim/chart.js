// Quick soundings. The exact shoreline (core/field.js) carries noise and costs close to a microsecond to ask, and lookouts,
// the creature and the danger forecast ask thousands of times a second. This keeps exact values on a one-unit grid, filled in
// the first time each is wanted, and blends between them. Strikes still use the exact function: what you see is what you hit.
import { clamp } from '../core/math.js';
import { hazardDist, TALL } from '../core/field.js';

const X0 = -150, Y0 = -80, NX = 301, NY = 341; // the field with room to spare
const FAR = 60;

function soundings(list) {
  const grid = new Float32Array(NX * NY).fill(NaN);
  const sound = (k, i, j) => {
    let best = FAR;
    for (const hz of list) { const d = hazardDist(hz, X0 + i, Y0 + j); if (d < best) best = d; }
    grid[k] = best;
    return best;
  };
  return (x, y) => {
    const fx = clamp(x - X0, 0, NX - 1.001), fy = clamp(y - Y0, 0, NY - 1.001);
    const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * NX + i;
    let a = grid[k], b = grid[k + 1], c = grid[k + NX], d = grid[k + NX + 1];
    if (a !== a) a = sound(k, i, j);
    if (b !== b) b = sound(k + 1, i + 1, j);
    if (c !== c) c = sound(k + NX, i, j + 1);
    if (d !== d) d = sound(k + NX + 1, i + 1, j + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
}

// field: from createField. known: optional (hazard) => boolean, for a keeper who has not found every rock yet.
export function createChart(field, known = () => true) {
  const hazards = field.hazards.filter(known);
  const solids = hazards.filter((h) => h.kind !== 'shoal');
  const chart = {
    solid: soundings(solids),                                   // distance to anything that breaks a ship
    shoal: soundings(hazards.filter((h) => h.kind === 'shoal')), // distance to sand
    tall: soundings(solids.filter((h) => TALL[h.kind])),        // distance to rock too high to pass under

    // The solid hazard whose shoreline is within `reach` of a point, exactly. Null when there is none.
    touching(x, y, reach) {
      let best = null, d = reach;
      for (const hz of solids) {
        const dx = x - hz.cx, dy = y - hz.cy, r = hz.bound + reach;
        if (dx * dx + dy * dy > r * r) continue;
        const c = hazardDist(hz, x, y);
        if (c < d) { d = c; best = hz; }
      }
      return best ? { hazard: best, d } : null;
    },

    // Is a straight run from A to B clear of rock by `margin`?
    clear(ax, ay, bx, by, margin) {
      const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
      for (let s = 0; s <= L;) {
        const u = L ? s / L : 0, d = chart.solid(ax + dx * u, ay + dy * u);
        if (d < margin) return false;
        s += Math.max(0.8, d - margin);
      }
      return true;
    },
  };
  return chart;
}
