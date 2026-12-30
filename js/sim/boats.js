// Lifeboats. They row for any light they can see, and they have not got long.
import { headingOf } from '../core/math.js';
import { LANDING } from '../core/const.js';
import { TUNE } from './tune.js';
import { hazardDist } from '../core/field.js';
import { makeShip, pickUp } from './ships.js';
import { steerClear } from './lookout.js';
import { nearestGlow } from './follow.js';

const B = TUNE.boat;
const LAND = { id: 'rock', x: LANDING.x, y: LANDING.y, r: LANDING.r, face: headingOf(-LANDING.x, -LANDING.y) };

export function putOff(w, ship) {
  const { tally } = w.state, r = w.rolls.boats;
  const aboard = Math.min(ship.souls, Math.max(1, Math.round(ship.souls * r.range(TUNE.trouble.boatSouls[0], TUNE.trouble.boatSouls[1]))));
  if (!w.over) tally.soulsLost += ship.souls - aboard;
  // Away from the rock that sank her, clear of her side.
  const m = ship.ai.away || { x: Math.cos(ship.heading), y: -Math.sin(ship.heading) }, off = ship.beam / 2 + 2.2;
  const no = w.serial++;
  const boat = makeShip(w, { id: `b${no}`, no, kind: 'lifeboat', name: `${ship.name}’s boat`, cargo: '', souls: aboard, to: 'rock', haven: LAND }, ship.x + m.x * off, ship.y + m.y * off, Math.atan2(m.x, m.y));
  boat.speed = 1;
  boat.fade = 1;
  boat.ai.fend = fend;
  w.emit('boat:launch', { id: boat.id, of: ship.id, souls: aboard, x: boat.x, y: boat.y });
}

// Oars against rock: she comes to no harm, but it costs time and warmth.
function fend(w, boat, m) {
  const a = boat.ai;
  a.grace = 2;
  boat.mode = 'struck';
  a.timer = B.fend;
  a.away = m;
  a.px = m.x * 1.6; a.py = m.y * 1.6;
  boat.speed = 0;
  boat.cold = Math.min(1, boat.cold + B.chill);
}

// Where the rowers make for. Runs when she looks around, ten times a second.
export function rowBoat(w, boat) {
  const a = boat.ai;
  let best = null, d = Infinity;
  for (const h of w.shelter) {
    const c = Math.hypot(h.x - boat.x, h.y - boat.y) - h.r;
    if (c < d) { d = c; best = h; }
  }
  a.haven = best;
  a.homing = d < B.lights && w.chart.clear(boat.x, boat.y, best.x, best.y, boat.beam / 2 + 0.3);
  a.known.length = 0; // at this pace, and this close to the water, they see the breakers for themselves
  for (const hz of w.field.hazards) if (hz.kind !== 'shoal' && Math.hypot(boat.x - hz.cx, boat.y - hz.cy) < hz.bound + 12 && hazardDist(hz, boat.x, boat.y) < 9) a.known.push(hz);
  a.slow = 1;
  if (a.homing) {
    if (boat.mode === 'follow') { w.letGo(boat); boat.mode = 'approach'; }
    a.want = headingOf(best.x - boat.x, best.y - boat.y);
    return;
  }
  if (boat.mode === 'follow') return;
  if (pickUp(w, boat, TUNE.follow.pick, B.onward, null)) return;
  const g = nearestGlow(w.state.strokes, boat.x, boat.y, B.see, 0);
  if (g) {
    const p = g.stroke.pts.find((q) => q.d >= g.s) || g.stroke.pts[0];
    a.want = steerClear(w, boat, headingOf(p.x - boat.x, p.y - boat.y), g.off);
    if (g.off < 2.5) a.slow = 0.1; // on the last of the light: wait there for more
  } else {
    a.want = steerClear(w, boat, boat.heading, 9);
    a.slow = B.drift / a.hull.cruise;
  }
  boat.mode = 'approach';
}

export function checkBoats(w, dt) {
  for (const boat of w.state.ships) {
    if (boat.kind !== 'lifeboat' || boat.mode === 'home' || boat.mode === 'gone') continue;
    if (w.over) continue;
    boat.cold = Math.min(1, boat.cold + dt / (B.life * w.load.boatLife));
    const port = w.shelter.find((h) => Math.hypot(h.x - boat.x, h.y - boat.y) < h.r);
    if (port) landBoat(w, boat, port);
    else if (boat.cold >= 1) {
      w.letGo(boat);
      boat.mode = 'gone';
      w.state.tally.soulsLost += boat.souls;
      w.emit('boat:lost', { id: boat.id, souls: boat.souls });
    }
  }
}

export function landBoat(w, boat, port) {
  w.letGo(boat);
  boat.mode = 'home';
  boat.ai.haven = port;
  w.state.tally.soulsHome += boat.souls;
  w.emit('boat:home', { id: boat.id, souls: boat.souls, haven: port.id });
}

export const shelters = (havens) => [LAND, ...havens.filter((h) => h.id !== 'sea')];
