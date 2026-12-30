// One wave function, written twice from the same table: JS (ships bob on it) and GLSL (the ocean mesh).
// Vertical displacement only, so a point on the sea is always directly above its sim position.
import { TAU, lerp } from './math.js';

// off: direction relative to the wind; len: wavelength; w: weight; sharp: crest sharpness; spd: speed scale
export const WAVES = [
  { off: 0.0, len: 47.0, w: 1.0, sharp: 1.5, spd: 1.0 },
  { off: 0.42, len: 31.0, w: 0.62, sharp: 1.7, spd: 1.0 },
  { off: -0.55, len: 20.5, w: 0.44, sharp: 1.9, spd: 1.05 },
  { off: 1.05, len: 13.2, w: 0.25, sharp: 2.0, spd: 1.1 },
  { off: -1.25, len: 8.3, w: 0.13, sharp: 2.2, spd: 1.15 },
  { off: 0.2, len: 5.3, w: 0.07, sharp: 2.2, spd: 1.2 },
];
const GRAV = 9.0;

// Average of exp(k (sin p - 1)) over a period, subtracted so the sea's mean level is 0.
const meanOf = (k) => {
  let s = 0;
  for (let i = 0; i < 256; i++) s += Math.exp(k * (Math.sin((i / 256) * TAU) - 1));
  return s / 256;
};
const W = WAVES.map((v) => {
  const k = TAU / v.len;
  return { ...v, k, om: Math.sqrt(GRAV * k) * v.spd, mean: meanOf(v.sharp) };
});

// Sea state 0..1 to amplitude in world units.
export const seaAmp = (sea) => lerp(0.16, 3.3, Math.pow(Math.max(0, sea), 1.35));

// windDir: heading the wind blows toward (radians, nautical).
export function waveHeight(x, y, t, sea, windDir) {
  let h = 0;
  for (const v of W) {
    const a = windDir + v.off;
    const p = (x * Math.sin(a) + y * Math.cos(a)) * v.k - t * v.om;
    h += v.w * (Math.exp(v.sharp * (Math.sin(p) - 1)) - v.mean);
  }
  return h * seaAmp(sea);
}

// Slopes dh/dx and dh/dy (sim axes) by the exact derivative.
export function waveSlope(x, y, t, sea, windDir) {
  let sx = 0, sy = 0;
  for (const v of W) {
    const a = windDir + v.off;
    const dx = Math.sin(a), dy = Math.cos(a);
    const p = (x * dx + y * dy) * v.k - t * v.om;
    const e = Math.exp(v.sharp * (Math.sin(p) - 1)) * v.sharp * Math.cos(p) * v.k * v.w;
    sx += e * dx;
    sy += e * dy;
  }
  const A = seaAmp(sea);
  return { sx: sx * A, sy: sy * A };
}

const f = (n) => { const s = n.toFixed(5); return s; };

// vec3 waveHS(vec2 p, float t, float amp, float wind): x = height, yz = dh/dx, dh/dy in SIM axes.
// p is the SIM position (x, y). In render space sim y = -z.
export const WAVES_GLSL = /* glsl */ `
vec3 waveHS(vec2 p, float t, float amp, float wind) {
  float h = 0.0; vec2 s = vec2(0.0);
  float a, ph, e; vec2 d;
${W.map((v) => `  a = wind + ${f(v.off)}; d = vec2(sin(a), cos(a)); ph = dot(p, d) * ${f(v.k)} - t * ${f(v.om)};
  e = exp(${f(v.sharp)} * (sin(ph) - 1.0)); h += ${f(v.w)} * (e - ${f(v.mean)}); s += d * (e * ${f(v.sharp * v.k * v.w)} * cos(ph));`).join('\n')}
  return vec3(h, s) * amp;
}
`;
