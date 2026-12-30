// Painting: turning a burning pool of light into glow on the sea, and letting it fade.
import { TUNE } from './tune.js';
import { hullDist } from './helm.js';

const G = TUNE.glow;
const BUSY = { home: true, gone: true, sinking: true };

// Who a press at (x, y) takes hold of: the nearest ship within reach, or the creature by its head.
function whoIsAt(w, x, y) {
  let best = null, d = G.hail;
  for (const ship of w.state.ships) {
    if (BUSY[ship.mode]) continue;
    const c = gapTo(ship, x, y);
    if (c < d) { d = c; best = ship; }
  }
  const beast = w.state.creature;
  if (beast && w.beast.canLead() && gapTo(beast, x, y) < Math.min(G.hailBeast, best ? d : Infinity)) best = beast;
  return best;
}

// From a point to her side; or to the creature, which is held by its head.
const gapTo = (o, x, y) => (o.ai ? hullDist(o, x, y) : Math.hypot(x - o.x, y - o.y) - TUNE.beast.girth);

// Glow painted in fog starts out already part spent: it simply dies sooner.
function laidAt(w, x, y) {
  for (const b of w.state.banks) {
    const dx = x - b.x, dy = y - b.y;
    if (dx * dx + dy * dy < b.r * b.r) return w.state.t - (1 - G.bankLife) * w.state.glowLife;
  }
  return w.state.t;
}

// Begin a stroke at (x, y). pressed: where the keeper pressed, or null when this only carries on a stroke broken by a rock. Whoever
// had been hailed by then, but not yet shown a road, is still the one it is for.
export function beginStroke(w, x, y, pressed) {
  const K = { id: `k${w.serial++}`, pts: [], open: true, claimed: [] };
  const b = w.brush;
  if (pressed) b.owner = whoIsAt(w, pressed.x, pressed.y);
  else if (b.owner && BUSY[b.owner.mode]) b.owner = null;
  if (b.owner) K.for = b.owner.id || 'merrow';
  else if (!pressed && b.last) { b.last.next = K.id; K.for = b.last.for; }
  b.stroke = K;
  b.leap = !pressed && !!b.owner; // from her bow to here lies the shadow
  b.sure = false;
  b.laid = 0;
  b.x = x; b.y = y;
  const from = b.owner ? bowOf(b.owner) : pressed || { x, y };
  K.pts.push({ x: from.x, y: from.y, t: laidAt(w, x, y), d: 0 });
  w.state.strokes.push(K);
  w.strokeById.set(K.id, K);
  w.emit('stroke:start', { id: K.id, x: from.x, y: from.y });
  if (b.owner && b.owner.id) {
    K.claimed.push(b.owner.id);
    if (!pressed) return;
    b.owner.hail = 1;
    w.emit('ship:hail', { id: b.owner.id });
    w.count('hail');
  }
}

const bowOf = (o) => {
  const reach = o.len ? o.len / 2 : 0; // the creature is held by its head
  return { x: o.x + Math.sin(o.heading) * reach, y: o.y + Math.cos(o.heading) * reach };
};

// Is the hand still picking her up? A press only has to fall near her, often a little astern, and she must not be sent back to where
// it fell. So the line has no direction until the light is clear of her, and either ahead of her or further off than a press may be.
function pickingUp(o, x, y) {
  const bow = bowOf(o), gap = gapTo(o, x, y);
  if (gap < G.bowRoom || Math.hypot(x - bow.x, y - bow.y) < G.bowRoom) return true;
  return gap < G.hail + G.bowRoom && Math.cos(Math.atan2(x - bow.x, y - bow.y) - o.heading) < Math.cos(G.ahead);
}

// The pool is burning on open sea at (x, y).
export function paint(w, x, y) {
  const b = w.brush, K = b.stroke, pts = K.pts;
  let last = pts[pts.length - 1];
  b.x = x; b.y = y;
  if (b.owner && !b.laid && !b.sure && pickingUp(b.owner, x, y)) { // the root of the line stays at her bow until then
    Object.assign(last, bowOf(b.owner));
    last.t = laidAt(w, x, y);
    return;
  }
  const dx = x - last.x, dy = y - last.y, gap = Math.sqrt(dx * dx + dy * dy);
  if (gap < G.step) { last.t = laidAt(w, last.x, last.y); return; } // held still, the light keeps the last point fresh
  const steps = b.leap ? 1 : Math.floor(gap / G.step + 1e-9);
  const span = b.leap ? gap : G.step;
  for (let i = 1; i <= steps; i++) {
    const px = last.x + (dx / gap) * span, py = last.y + (dy / gap) * span;
    last = { x: px, y: py, t: laidAt(w, px, py), d: last.d + span };
    pts.push(last);
    b.laid++;
    w.emit('stroke:point', { id: K.id, x: px, y: py, n: b.laid + 1 });
  }
  b.leap = false;
  if (b.owner && b.laid >= G.grip) { // now it is a road, not a slip of the hand: she takes it
    const who = b.owner;
    b.owner = null;
    w.take(who, K);
  }
}

// broken: only the shadow of a rock has come between, and the lamp is still burning.
export function endStroke(w, broken = false) {
  const b = w.brush;
  if (!b.stroke) { if (!broken) b.owner = null; return; }
  if (b.owner && !b.laid && gapTo(b.owner, b.x, b.y) > G.bowRoom) { b.sure = true; paint(w, b.x, b.y); } // a short line, but meant
  b.stroke.open = false;
  w.emit('stroke:end', { id: b.stroke.id });
  b.last = b.stroke;
  b.stroke = null;
  if (!broken) b.owner = null;
}

// dt: the time since the last step. While everyone lies stopped for the horn the glow waits for them: nobody who was being led when
// it sounded comes round again to find her road gone.
export function fadeStrokes(w, dt) {
  const { strokes, t, glowLife } = w.state;
  if (w.held > 0) {
    w.held -= dt;
    for (const K of strokes) for (const p of K.pts) p.t += dt;
  }
  const dead = t - glowLife;
  let gone = false;
  for (const K of strokes) {
    const pts = K.pts;
    let n = 0;
    while (n < pts.length && pts[n].t < dead) n++;
    if (n) pts.splice(0, n);
    // Glow in a fog bank dies out of turn, in the middle of a stroke.
    if (w.state.banks.length) for (let i = pts.length - 1; i > 0; i--) if (pts[i].t < dead) pts.splice(i, 1);
    if (!pts.length && !K.open) gone = true;
  }
  if (!gone) return;
  w.state.strokes = strokes.filter((K) => {
    if (K.pts.length || K.open) return true;
    w.strokeById.delete(K.id);
    return false;
  });
}
