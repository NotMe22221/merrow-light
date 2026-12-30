// Whoever has let it out may see it again. Now and then, behind the title, it comes in from the open sea of its own accord, lies for a
// breath under the lamp, and goes. The simulation knows nothing of it: only the picture is handed a sea with one more in it.
import { clamp, lerp, smoothstep } from '../core/math.js';

const LINKS = 20, LINK = 3.4;
const EVENINGS = [2, 122];    // seconds into the title's evening at which it is first on its way
const TURN = [[190, 62], [140, 42], [98, 21], [62, 1], [36, -17], [16, -31], [-1, -43], [-3, -57], [12, -69], [38, -80], [78, -92], [130, -104], [200, -118]];

// Through all of those points in one smooth line, then one point for every unit of the way.
const WAY = [];
{
  const p = (i) => TURN[clamp(i, 0, TURN.length - 1)];
  let last = null, over = 0;
  for (let i = 0; i < TURN.length - 1; i++) for (let k = 0; k < 200; k++) {
    const t = k / 200, [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const q = [0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t));
    over += last ? Math.hypot(q[0] - last[0], q[1] - last[1]) : 1;
    last = q;
    if (over >= 1) { over -= 1; WAY.push(q); }
  }
}
const END = WAY.length - 2;
const NEAR = WAY.reduce((best, [x, y], i) => (Math.hypot(x - 8, y + 37) < Math.hypot(WAY[best][0] - 8, WAY[best][1] + 37) ? i : best), 0); // under the lamp
// It is in no hurry anywhere, and least of all there. How far along it is at every tenth of a second.
const WENT = [LINKS * LINK * 0.4 + 62];
while (WENT.at(-1) < END) { const s = WENT.at(-1); WENT.push(s + 0.1 * (6.2 - 5.1 * Math.exp(-(((s - NEAR) / 17) ** 2)))); }
const at = (s, out) => {
  const k = clamp(s, 0, END), i = Math.floor(k), f = k - i, a = WAY[i], b = WAY[i + 1];
  out.x = lerp(a[0], b[0], f);
  out.y = lerp(a[1], b[1], f);
  return out;
};

export function createVisitor() {
  const beast = { x: 0, y: 0, heading: 0, speed: 2, segs: Array.from({ length: LINKS }, () => ({ x: 0, y: 0 })), depth: 1, mode: 'free', call: 0, hurt: 0 };
  const stage = {}, next = { x: 0, y: 0 };
  let breath = -1;
  return {
    // The sea to draw in place of the simulation's own. say(event) is told when it comes up for air.
    join(state, say) {
      Object.assign(stage, state);
      stage.creature = null;
      const n = EVENINGS.findIndex((from) => state.t >= from && (state.t - from) * 10 < WENT.length - 1);
      if (n < 0) return stage;
      const tick = (state.t - EVENINGS[n]) * 10, s = lerp(WENT[Math.floor(tick)], WENT[Math.floor(tick) + 1], tick % 1);
      at(s, beast); at(s + 1, next);
      beast.heading = Math.atan2(next.x - beast.x, next.y - beast.y);
      beast.segs.forEach((g, i) => at(s - i * LINK, g));
      beast.depth = clamp(lerp(0.42, 0.06, smoothstep(34, 8, Math.abs(s - NEAR))) + 0.6 * smoothstep(WENT[0] + 26, WENT[0], s) + 0.6 * smoothstep(END - 60, END, s), 0, 1);
      beast.call = smoothstep(9, 3, Math.abs(s - NEAR - 6));
      if (s > NEAR - 4 && breath < n) { breath = n; say?.({ type: 'creature:surface', x: beast.x, y: beast.y, t: state.t }); }
      stage.creature = beast;
      return stage;
    },
  };
}
