// Figures with a fire on a headland, set low to look like a harbour. They cannot stand to be looked at.
import { clamp01 } from '../core/math.js';
import { TUNE } from './tune.js';

const W = TUNE.wrecker;

// night.wreckers: [{ x, y, id?, t?, sites? }]. t: when they first light it. sites: other places they may move to, [[x, y], ...].
export function makeWreckers(w) {
  w.gangs = [];
  w.state.wreckers = (w.night.wreckers || []).map((g, i) => {
    const pub = { id: g.id || `w${i}`, x: g.x, y: g.y, lit: g.lit ?? 0, fear: 0 };
    const sites = g.sites && g.sites.length ? g.sites.map(([x, y]) => ({ x, y })) : headlands(w);
    w.gangs.push({ pub, sites, timer: g.t ?? 0, up: false });
    return pub;
  });
}

// Places a fire could be set: on the seaward edge of the land, in sight of the lamp and well away from a real harbour.
function headlands(w) {
  const out = [];
  for (const hz of w.field.hazards) {
    if (hz.kind !== 'land') continue;
    for (const b of hz.blobs) {
      const d = Math.hypot(b.x, b.y), x = b.x - (b.x / d) * b.r * 0.6, y = b.y - (b.y / d) * b.r * 0.6;
      if (Math.abs(x) > 104 || y < 15 || y > 185 || d - b.r * 0.6 > TUNE.lamp.reach) continue;
      if (w.havens.some((h) => Math.hypot(h.x - x, h.y - y) < h.r + 22)) continue;
      out.push({ x, y });
    }
  }
  return out;
}

export function stepWreckers(w, dt) {
  const { lamp } = w.state, k = w.keeper;
  for (const g of w.gangs) {
    const p = g.pub;
    if (!g.up) {
      p.lit = Math.max(0, p.lit - dt / W.out);
      p.fear = Math.max(0, p.fear - dt / W.calm);
      if ((g.timer -= dt) > 0 || w.over) continue;
      g.up = true;
      p.fear = 0;
      w.emit('wrecker:light', { id: p.id, x: p.x, y: p.y });
      continue;
    }
    p.lit = Math.min(1, p.lit + dt / W.kindle);
    // They stand on high ground: what counts is where the lens is pointed, not only the water the light reaches.
    const reach = lamp.radius + W.room;
    const seen = Math.min(Math.hypot(lamp.pool.x - p.x, lamp.pool.y - p.y), Math.hypot(k.x - p.x, k.y - p.y)) < reach;
    p.fear = clamp01(p.fear + (seen ? dt / W.nerve : -dt / W.calm));
    if (p.fear < 1) continue;
    w.emit('wrecker:scare', { id: p.id, x: p.x, y: p.y });
    g.up = false;
    g.timer = W.away;
    g.moving = true;
  }
  for (const g of w.gangs) if (g.moving && g.pub.lit === 0) { g.moving = false; moveOn(w, g); }
}

function moveOn(w, g) {
  const p = g.pub, taken = w.gangs.filter((o) => o !== g).map((o) => o.pub);
  const free = g.sites.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) > W.apart && !taken.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < W.apart));
  if (!free.length) return; // nowhere else to go: they come back to the same fire
  const s = w.rolls.shore.pick(free);
  p.x = s.x;
  p.y = s.y;
}

// The false light a captain finding her own way would steer for, if any.
export function falseLight(w, ship) {
  let best = null, d = W.lure;
  for (const g of w.gangs) {
    if (!g.up || g.pub.lit < 0.5) continue;
    const c = Math.hypot(g.pub.x - ship.x, g.pub.y - ship.y);
    if (c < d) { d = c; best = g.pub; }
  }
  return best;
}
