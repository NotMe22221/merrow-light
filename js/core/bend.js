// The rounded world. JS and GLSL versions of the same function, plus picking.
import { BEND_K, BEND_R0 } from './const.js';

// How far the sea surface sinks at sim position (x, y).
export function bendDrop(x, y) {
  const r = Math.max(0, Math.hypot(x, y) - BEND_R0);
  return BEND_K * r * r;
}

// Include in any vertex shader; p is render-space xz (sim x, -sim y).
export const BEND_GLSL = /* glsl */ `
float bendDrop(vec2 p) {
  float r = max(0.0, length(p) - ${BEND_R0.toFixed(1)});
  return ${BEND_K.toFixed(6)} * r * r;
}
vec3 bendWorld(vec3 wp) { wp.y -= bendDrop(wp.xz); return wp; }
`;

// Ray (render space, origin + unit direction) against the calm rounded sea.
// Returns sim coordinates { x, y } or null when the ray misses (points at the sky).
export function pickSea(ox, oy, oz, dx, dy, dz, maxDist = 1400) {
  const f = (t) => {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    return y + bendDrop(x, z);
  };
  let t0 = 0, f0 = f(0);
  if (f0 <= 0) return null;
  const step = 6;
  for (let t = step; t <= maxDist; t += step) {
    const ft = f(t);
    if (ft <= 0) {
      let a = t0, b = t;
      for (let i = 0; i < 24; i++) {
        const m = (a + b) / 2;
        if (f(m) > 0) a = m; else b = m;
      }
      const t1 = (a + b) / 2;
      return { x: ox + dx * t1, y: -(oz + dz * t1) };
    }
    t0 = t;
    f0 = ft;
  }
  return null;
}
