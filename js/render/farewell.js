// After the last night. The Merrow lies outside the north gap under a sea lit from below, and swims away; ahead of it, low
// on the water, goes a small warm light like a hand lamp in a boat. The simulation has stopped by then, so the way they go,
// and the keeper's beam that is held on the gap behind them, are written here.
import { clamp, lerp, smoothstep, wrapAngle } from '../core/math.js';
import { waveHeight } from '../core/waves.js';
import { linear } from './lighting.glsl.js';
import { KIND } from './sprites.js';

const LINKS = 20, LINK = 3.4, HEAD = 66, AHEAD = 27; // along the way: where its nose is at first, and how far on the light is
const FAR = 236;                                      // as far as the beam can follow
const HAND_LAMP = linear('#ffb765');

// The way, measured from the middle of the gap, one point for every unit. First along the outside of the reefs, broadside to
// the tower, so that for once all of it can be seen; then round to the north and off. It never comes back inside.
const WAY = [];
for (let s = 0, x = 42, y = 20; s < 460; s++) {
  WAY.push({ x, y });
  const a = lerp(-1.32, 0.22, smoothstep(30, 190, s));
  x += Math.sin(a); y += Math.cos(a);
}

export function createFarewell() {
  const beast = { x: 0, y: 0, heading: 0, speed: 4, segs: Array.from({ length: LINKS }, () => ({ x: 0, y: 0 })), depth: 1, mode: 'back', call: 0, hurt: 0 };
  const lamp = { aim: { x: 0, y: 0 }, pool: { x: 0, y: 0 }, bearing: 0, range: 1, radius: 9, burn: 1, blocked: false, starved: false };
  const stage = {}, spot = { x: 0, y: 0 }, NORTH = { x: 0, y: 160, r: 10 };
  let t = 0, way = HEAD, gap = NORTH;
  // It rests outside at first. Then it goes, and the farther it is the slower it seems.
  const pace = () => lerp(0.7, 3.3, smoothstep(12, 30, t)) * lerp(1, 0.5, smoothstep(60, 110, t));

  function along(s, out) {
    const i = Math.floor(clamp(s, 0, WAY.length - 2)), k = clamp(s - i, 0, 1), a = WAY[i], b = WAY[i + 1];
    out.x = gap.x + lerp(a.x, b.x, k); out.y = gap.y + lerp(a.y, b.y, k);
    return out;
  }

  return {
    get time() { return t; },
    reset() { t = 0; way = HEAD; },
    // The state to draw instead of the one the simulation left behind.
    step(state, dt) {
      t += dt;
      gap = state.finale?.exit || NORTH;
      way += pace() * dt;
      along(way, beast);
      along(way + 1, spot);
      beast.heading = Math.atan2(spot.x - beast.x, spot.y - beast.y);
      beast.speed = 1 + pace();
      // It was last seen going down out here. It comes up again as the light does, and swims with its fins out of the water.
      beast.mode = t < 1.6 ? 'back' : 'free';
      beast.depth = lerp(1, 0.10, smoothstep(1.6, 14, t)) + 0.05 * Math.sin(t * 0.23) * smoothstep(14, 20, t);
      beast.call = smoothstep(6, 9, t) * smoothstep(24, 17, t);
      beast.segs.forEach((s, i) => along(way - i * LINK, s));

      // The lamp swings round from wherever it was, and is then held steady: through the gap, as nearly after it as the rocks allow.
      const L = state.lamp, take = smoothstep(0, 2.2, t), mid = Math.atan2(gap.x, gap.y), room = (0.6 * gap.r) / Math.hypot(gap.x, gap.y);
      along(way - 22, spot);
      const to = clamp(Math.atan2(spot.x, spot.y), mid - room, mid + room);
      lamp.bearing = L.bearing + wrapAngle(to - L.bearing) * take;
      lamp.range = lerp(L.range, Math.min(FAR, Math.hypot(spot.x, spot.y)), take);
      lamp.aim.x = lamp.pool.x = Math.sin(lamp.bearing) * lamp.range;
      lamp.aim.y = lamp.pool.y = Math.cos(lamp.bearing) * lamp.range;
      Object.assign(stage, state);
      stage.lamp = lamp; stage.creature = beast;
      return stage;
    },
    // Whoever is in the boat holds it steady. It covers a little of the green behind it, or it would only look paler.
    glow(state, ctx) {
      const on = smoothstep(7, 15, t) * (1 - 0.6 * ctx.daylight) * (0.93 + 0.07 * Math.sin(t * 7.3) * Math.sin(t * 3.1)), c = HAND_LAMP, w = state.weather;
      if (on < 0.01) return;
      along(way + AHEAD, spot);
      const h = waveHeight(spot.x, spot.y, ctx.sea, w.sea, w.windDir) + 1.3;
      ctx.sprites.write(KIND.glow, spot.x, h, spot.y, 7, 7, 11 * ctx.pixel, 0, c.r * 0.95 * on, c.g * 0.80 * on, c.b * 0.62 * on, 0.72 * on);
      ctx.sprites.write(KIND.streak, spot.x, 0.2, spot.y - 11, 1.3, 3.4, 0, 0.2, c.r * 0.9 * on, c.g * 0.75 * on, c.b * 0.56 * on, 0.5 * on);
      ctx.sprites.add(KIND.star, spot.x, h, spot.y, 0.9, c.r * 9 * on, c.g * 8 * on, c.b * 7 * on, 3 * ctx.pixel);
    },
  };
}
