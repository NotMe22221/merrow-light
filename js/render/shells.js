// The rocket that lights the whole sea for a few seconds, and the fireworks both harbours let off at midnight.
import { LAMP_H } from '../core/const.js';
import { clamp01, lerp, smoothstep } from '../core/math.js';
import { linear } from './lighting.glsl.js';
import { KIND } from './sprites.js';

const MAX_SHELLS = 14, RISE = 1.1;
const STAR = linear('#eafff2');   // colder than the lamp, so that nobody takes it for the lamp
const COLORS = ['#ff8a6a', '#a9f5d6', '#fff1d2', '#ffc27a', '#dff6ff', '#ff6a4d'].map(linear);

export function createShells({ emit, r, SPARK, SMOKE }) {
  const list = Array.from({ length: MAX_SHELLS }, () => ({ on: false, age: 0, x: 0, y: 0, top: 50, color: COLORS[0], burst: false, rise: RISE }));
  const flare = { age: 99, x: 0, y: 0, trail: 0 };
  let next = 0;

  function trail(x, h, y, c, power) { for (let i = 0; i < 2; i++) emit(SPARK, x, h, y, r.range(-0.7, 0.7), r.range(-3, 0), r.range(-0.7, 0.7), r.range(0.3, 0.8), 0.18, 0, c.r * power, c.g * power, c.b * power); }

  return {
    launch(x, y, color, delay = 0) {
      const s = list[next]; next = (next + 1) % MAX_SHELLS;
      s.on = true; s.age = -delay; s.burst = false; s.x = x; s.y = y; s.top = r.range(40, 60); s.color = color ? linear(color) : r.pick(COLORS);
    },
    rocket(x, y) { flare.age = 0; flare.x = x; flare.y = y; flare.trail = 0; },
    clear() { for (const s of list) s.on = false; flare.age = 99; },

    update(state, dt, ctx) {
      const w = state.weather, wx = Math.sin(w.windDir) * w.windSpeed, wy = Math.cos(w.windDir) * w.windSpeed, sprites = ctx.sprites;
      const left = state.rockets?.active || 0;
      if (flare.age < 30) {
        flare.age += dt;
        const up = flare.age / RISE;
        if (up < 1) {
          // Up from the gallery in a long curve.
          const h = lerp(LAMP_H + 4, 74, Math.sin(up * Math.PI * 0.5)), x = flare.x * up, y = flare.y * up;
          if (dt > 0) trail(x, h, y, STAR, 5);
          sprites.add(KIND.star, x, h, y, 1.1, STAR.r * 6, STAR.g * 6, STAR.b * 6, 2 * ctx.pixel);
          ctx.lights(x, h, y, 26, STAR, 0.8);
        } else if (left <= 0) flare.age = 99;
        else {
          // Then it hangs there and comes down slowly, swinging.
          const t = flare.age - RISE, power = Math.min(1, t * 5) * Math.pow(left, 0.45) * (0.93 + 0.07 * Math.sin(t * 37)), h = 74 - 7.5 * t;
          const x = flare.x + wx * 3.5 * t + Math.sin(t * 1.7) * 1.5, y = flare.y + wy * 3.5 * t + Math.cos(t * 1.3) * 1.5;
          const flash = 1 + 2.2 * Math.exp(-t * 7);
          ctx.lights(x, h, y, 88, STAR, 1.25 * power * flash);
          sprites.add(KIND.star, x, h, y, 2, STAR.r * 9 * power, STAR.g * 9 * power, STAR.b * 9 * power, 4 * ctx.pixel);
          sprites.add(KIND.glow, x, h, y, 17 * flash + 14 * ctx.wet, STAR.r * 0.40 * power, STAR.g * 0.42 * power, STAR.b * 0.41 * power);
          flare.trail -= dt;
          if (dt > 0 && flare.trail <= 0) { flare.trail = 0.13; emit(SMOKE, x, h + 1.2, y, wx, r.range(0.4, 1), wy, 4, 0.7, 1.1, 2.2, 2.2, 2.2); emit(SPARK, x, h, y, r.range(-1.5, 1.5), r.range(-2, 1), r.range(-1.5, 1.5), 0.9, 0.16, 0, STAR.r * 4, STAR.g * 4, STAR.b * 4); }
        }
      }

      for (const s of list) {
        if (!s.on) continue;
        s.age += dt;
        if (s.age < 0) continue;
        const c = s.color;
        if (s.age < s.rise) {
          const h = lerp(6, s.top, Math.sin((s.age / s.rise) * Math.PI * 0.5));
          if (dt > 0) trail(s.x, h, s.y, COLORS[3], 3);
          sprites.add(KIND.star, s.x, h, s.y, 0.5, COLORS[3].r * 4, COLORS[3].g * 4, COLORS[3].b * 4, 1.6 * ctx.pixel);
          continue;
        }
        if (!s.burst) {
          s.burst = true;
          const n = 64, speed = r.range(17, 24);
          for (let i = 0; i < n; i++) {
            // Even over a sphere, so that it reads as a flower from every side.
            const z = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - z * z), a = i * 2.39996 + r.range(-0.1, 0.1), v = speed * r.range(0.86, 1.08), white = i % 5 === 0 ? 1.4 : 0;
            emit(SPARK, s.x, s.top, s.y, Math.cos(a) * q * v, z * v + 2, Math.sin(a) * q * v, r.range(1.4, 2.5), 0.34, 0, (c.r + white) * 7, (c.g + white) * 7, (c.b + white) * 7);
          }
        }
        const t = s.age - s.rise, power = Math.exp(-t * 2.4) * smoothstep(2.6, 1.6, t);
        if (t > 2.6) { s.on = false; continue; }
        ctx.lights(s.x, s.top, s.y, 44, c, 1.6 * power);
        const k = clamp01(1 - t * 3.2);
        if (k > 0) sprites.add(KIND.glow, s.x, s.top, s.y, 13 + 16 * t, c.r * 0.9 * k, c.g * 0.9 * k, c.b * 0.9 * k);
      }
    },
  };
}
