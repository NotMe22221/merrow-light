// Above the cliffs: drystone dykes that cut the moor into parks, and a few crofts among them with a lamp in the window.
// parks() decides where they run, so that the ground can be given a vertex under every stone of them; build() lays them.
import { add, bare, cross, sub, unit } from './kit.js';
import { INK } from './palette.js';
import { TOWN, cottage } from './cottages.js';
import { noise2, rng } from '../core/math.js';
import { FIELD } from '../core/const.js';

const STEP = 2.3, NEAR = 5; // length of one stretch of wall; how far back from the cliff the first stone lies
const LINKS = [4, 8]; // stretches in from the cliff at which the walls are joined to one another

export function parks(S, hz) {
  const r = rng(S.seed + 17), out = Math.sign(hz.cx) || 1, walls = [], crofts = [], rows = [];
  // Not in the villages, and not where somebody may have lit a fire: there is no house on that headland.
  const open = (x, y) => S.dist(x, y) < -3 && S.gentle(x, y) < 0.25 && !S.fires.some((f) => Math.hypot(f.x - x, f.y - y) < 10);
  const stones = (pts) => pts.map(([x, y]) => [x, y, S.height(x, y, S.dist(x, y))]);
  for (let y = FIELD.minY + 3; y < 134; y += r.range(12, 18)) {
    let x = out * 30;
    while (Math.abs(x) < 125 && S.dist(x, y) > -NEAR) x += out * 0.7;
    const turn = r.range(-0.3, 0.3), line = [];
    for (let k = 0; k < 10; k++) {
      const px = x + out * Math.cos(turn) * STEP * k, py = y + Math.sin(turn) * STEP * k + noise2(k * 0.4, y, S.seed) * 0.9;
      if (!open(px, py)) break;
      line.push([px, py]);
    }
    rows.push(line.length > 4 ? line : null);
    if (line.length > 4) walls.push(stones(line));
  }
  for (let i = 1; i < rows.length; i++) for (const k of LINKS) {
    const a = rows[i - 1]?.[k], b = rows[i]?.[k];
    if (!a || !b) continue;
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP), bow = r.range(-1.2, 1.2);
    const line = Array.from({ length: n + 1 }, (_, j) => { const t = j / n; return [a[0] + (b[0] - a[0]) * t + bow * Math.sin(Math.PI * t), a[1] + (b[1] - a[1]) * t]; });
    if (!line.every(([x, y]) => open(x, y))) continue;
    const gate = r.int(1, n - 2), all = stones(line);
    walls.push(all.slice(0, gate + 1), all.slice(gate + 1));
    if (k === LINKS[0] && r.chance(0.45)) {
      const t = r.range(0.35, 0.65), x = a[0] + (b[0] - a[0]) * t + bow + out * 3.4, y = a[1] + (b[1] - a[1]) * t;
      if (open(x, y)) crofts.push({ x, y, h: S.height(x, y, S.dist(x, y)), face: -out * (Math.PI / 2) + r.range(-0.35, 0.35), seed: r.int(1, 9999) });
    }
  }
  return { walls: walls.filter((w) => w.length > 1), crofts, spots: walls.flat() };
}

export function build(m, { walls, crofts }) {
  for (const w of walls) dyke(m, w);
  for (const c of crofts) m.at(c.x, c.h + 0.25, -c.y, { ry: -c.face }, () => croft(m, rng(c.seed)));
}

// Loose stone, narrower at the top. Snow lies along the coping but not on the sides, so each draws a thin dark line across a
// white hill.
const HIGH = 0.56, DEEP = 0.8, FOOT = 0.22, HEAD = 0.12; // above and below the ground, and half the width there
function dyke(m, stones) {
  const P = stones.map(([x, y, h]) => [x, h, -y]), n = P.length;
  const side = P.map((_, i) => unit(cross([0, 1, 0], sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]))));
  const foot = (i, s) => add(P[i], [side[i][0] * FOOT * s, -DEEP, side[i][2] * FOOT * s]), head = (i, s) => add(P[i], [side[i][0] * HEAD * s, HIGH, side[i][2] * HEAD * s]);
  const body = { ...bare(INK.graniteDark), vary: 0.22 }, cope = { ...INK.rock, snow: 0.75 };
  for (let i = 0; i < n - 1; i++) {
    m.ink = body; m.quad(foot(i + 1, 1), foot(i, 1), head(i, 1), head(i + 1, 1)); m.quad(foot(i, -1), foot(i + 1, -1), head(i + 1, -1), head(i, -1));
    m.ink = cope; m.quad(head(i + 1, 1), head(i, 1), head(i, -1), head(i + 1, -1));
  }
  m.ink = body;
  for (const [i, s] of [[0, 1], [n - 1, -1]]) m.quad(foot(i, s), foot(i, -s), head(i, -s), head(i, s));
}

// A low house, a byre against its end, and the peats for the winter.
function croft(m, r) {
  const p = { wide: 4.4, d: 2.6, tall: false };
  cottage(m, r, TOWN.caul, p, () => (r.chance(0.45) ? -1 : null), []);
  m.at(p.wide / 2 + 1.25, -0.15, 0.15, () => cottage(m, r, TOWN.stell, { wide: 2.4, d: 2.2, tall: false, byre: true }, () => null, []));
  m.ink = INK.hullBrown; m.box(-p.wide / 2 - 1.4, -0.6, 0.4, 1.2, 1.5, 2, { top: [0.4, 0.8], skip: 'b' });
}
