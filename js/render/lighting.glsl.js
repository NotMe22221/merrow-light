// The light of the whole game: one set of uniforms and one GLSL chunk, shared by every material.
//
//   const rig = createLightRig();                      // a clear moonlit night, lamp dim, until told otherwise
//   material.uniforms = { ...rig.uniforms, mine: {…} } // uniform objects are shared by reference: set once, seen everywhere
//   rig.uniforms.uTime.value = seconds;
//   rig.aimLamp(x, y, burn);                           // demo pages; the game calls rig.setLamp(state.lamp, …)
//
// Two positions travel through every shader. `p` is FLAT render space (x, height, -y): lamp, shadows and glow live
// there, because the sim is flat. `wp` is the same point after bendWorld(): only the eye and the haze use it.
import * as THREE from 'three';
import { BEND_GLSL } from '../core/bend.js';
import { LAMP_H, MAP } from '../core/const.js';
import { OCC_N } from '../core/field.js';
import { headingOf } from '../core/math.js';
import { makeBlankTexture, makeNoiseTexture, makeOccTexture } from './textures.js';

export const MAX_BANKS = 6;   // fog banks
export const MAX_POINTS = 4;  // rocket, fireworks, wreckers' fires

export const linear = (hex) => new THREE.Color(hex); // display colour in, linear light out

export function createLightRig() {
  const noise = makeNoiseTexture(), blank = makeBlankTexture();
  let occ = makeOccTexture(null);
  const vec4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const cols = (n) => Array.from({ length: n }, () => new THREE.Color(0, 0, 0));
  const u = {
    uTime: { value: 0 },
    // Sky and moon (or the low sun, by day and at dawn)
    uMoonDir: { value: new THREE.Vector3(-0.42, 0.42, -0.8).normalize() },
    uMoonCol: { value: new THREE.Color(0.1, 0.135, 0.13) },
    uAmbUp: { value: new THREE.Color(0.022, 0.045, 0.045) },
    uAmbDown: { value: new THREE.Color(0.006, 0.016, 0.016) },
    uFill: { value: new THREE.Vector2(1.7, 1) },         // on solids only: gain of the sky light, strength of the edge light
    uHazeCol: { value: linear('#23403f') },
    uEmberCol: { value: new THREE.Color(0, 0, 0) },       // colour of the horizon toward uEmberAz
    uEmberAz: { value: new THREE.Vector3(-1, 0, 0) },     // unit azimuth in sim axes, z = tightness of the glow
    uHaze: { value: new THREE.Vector4(200, 1 / 620, 0.9, 0) }, // start, 1/scale, most, height falloff
    // The lamp
    uLampCol: { value: linear('#fff6e6') },
    uLampI: { value: new THREE.Vector4(0.55, 0.22, 0.25, 1) }, // pool, wedge, shaft, lens spill
    uPool: { value: new THREE.Vector4(0, 80, 6.5, 80) },  // sim x, y, radius, range
    uBeam: { value: new THREE.Vector4(0, 1, 0, 0) },      // sin and cos of the bearing, burn, daylight that washes the pool out
    uOcc: { value: occ },
    // Passing lights
    uFlash: { value: new THREE.Vector4(0, 0.6, -0.8, 0) },// direction toward the strike, strength
    uPointN: { value: 0 },
    uPoint: { value: vec4s(MAX_POINTS) },                 // flat position, reach
    uPointCol: { value: cols(MAX_POINTS) },
    // Weather
    uBankN: { value: 0 },
    uBank: { value: vec4s(MAX_BANKS) },                   // render x, z, radius, density
    uSnow: { value: 0.75 },
    uRain: { value: 0 },
    uWind: { value: new THREE.Vector4(0.64, 0.77, 0.4, 0) }, // direction in sim axes, speed, gust
    // Textures
    uNoise: { value: noise },
    uSeaMap: { value: blank },                            // R glow shape, G glow life, B foam, A ship shadows
    uMapRect: { value: new THREE.Vector4(MAP.cx, MAP.cy, 1 / (2 * MAP.half), 0) },
    uGlowCol: { value: linear('#a9f5d6') },
  };

  const rig = {
    uniforms: u, blank,
    setLamp(lamp, pool = 0.55, wedge = 0.22, shaft = 0.25) {
      const b = lamp.bearing;
      u.uPool.value.set(lamp.pool.x, lamp.pool.y, lamp.radius, Math.max(1, lamp.range));
      u.uBeam.value.set(Math.sin(b), Math.cos(b), lamp.burn, u.uBeam.value.w);
      u.uLampI.value.set(pool, wedge, shaft, 1);
    },
    aimLamp(x, y, burn = 0) {
      const range = Math.hypot(x, y);
      rig.setLamp({ pool: { x, y }, radius: 6.5, range, bearing: headingOf(x, y), burn }, 0.55 + 2.6 * burn, 0.22 + 0.7 * burn, 0.25 + 1.1 * burn);
    },
    setOcc(table) { occ.dispose(); occ = makeOccTexture(table); u.uOcc.value = occ; },
    dispose() { noise.dispose(); blank.dispose(); occ.dispose(); },
  };
  return rig;
}

export const LIGHT_GLSL = /* glsl */ `
#define LAMP_H ${LAMP_H.toFixed(1)}
#define OCC_N ${OCC_N.toFixed(1)}
uniform float uTime;
uniform vec3 uMoonDir, uMoonCol, uAmbUp, uAmbDown, uHazeCol, uEmberCol, uEmberAz, uLampCol, uGlowCol;
uniform vec4 uHaze, uLampI, uPool, uBeam, uFlash, uWind, uMapRect;
uniform sampler2D uOcc, uNoise, uSeaMap;
uniform int uPointN, uBankN;
uniform vec4 uPoint[${MAX_POINTS}];
uniform vec3 uPointCol[${MAX_POINTS}];
uniform vec4 uBank[${MAX_BANKS}];
uniform float uSnow, uRain;
uniform vec2 uFill;
${BEND_GLSL}
float sat(float x) { return clamp(x, 0.0, 1.0); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec2 mapUv(vec3 p) { return (vec2(p.x, -p.z) - uMapRect.xy) * uMapRect.z + 0.5; }

// --- Lamp ---
// How dark one bearing of the shadow table makes a point r from the tower whose ray would land on the sea at 'land'.
// 'self' is how far into a rock its own shadow starts, so that rocks never black out their own lit face.
float occHit(vec4 o, float r, float land, float self) {
  vec2 a = smoothstep(o.xz + self, o.xz + self + 1.6, vec2(r));
  vec2 b = 1.0 - smoothstep(o.yw - 2.0, o.yw + 2.0, vec2(land));
  return max(a.x * b.x, a.y * b.y);
}
// 1 where the lens can see a point, 0 behind a stack.
float lampClear(vec3 p, float self) {
  float r = length(p.xz);
  float land = p.y > LAMP_H - 1.0 ? 5.5e4 : r * LAMP_H / (LAMP_H - max(p.y, 0.0));
  float f = fract(atan(p.x, -p.z) * 0.159154943 + 1.0) * OCC_N, i = floor(f);
  vec4 o0 = texelFetch(uOcc, ivec2(int(i), 0), 0);
  vec4 o1 = texelFetch(uOcc, ivec2(int(mod(i + 1.0, OCC_N)), 0), 0);
  return 1.0 - mix(occHit(o0, r, land, self), occHit(o1, r, land, self), f - i);
}
// x: inside the pool. y: inside the shaft, or in the thin spill of light on the sea beneath it.
vec2 lampShape(vec3 p) {
  vec2 s = vec2(p.x, -p.z);
  float along = dot(s, uBeam.xy), across = dot(s, vec2(uBeam.y, -uBeam.x));
  float k = clamp(along / uPool.w, 0.0, 1.0);
  float pool = 1.0 - smoothstep(0.84, 1.10, distance(s, uPool.xy) / uPool.z);
  float w = mix(1.1, uPool.z * 0.8, k), over = p.y - LAMP_H * (1.0 - k);
  float wedge = exp(-1.7 * across * across / (w * w)) * smoothstep(2.0, 12.0, along) * (1.0 - smoothstep(uPool.w, uPool.w + uPool.z * 1.4, along));
  wedge *= (0.28 + 0.72 * exp(-over * over / (w * w + 9.0))) * (1.0 - smoothstep(w * 0.6 + 2.0, w + 11.0, over));
  return vec2(pool * (1.0 - smoothstep(19.0, 34.0, p.y)), wedge);
}
float lampAmount(vec3 p, float self) {
  vec2 s = lampShape(p);
  float e = s.x * uLampI.x + s.y * uLampI.y;
  return e < 0.002 ? 0.0 : e * lampClear(p, self);
}

// --- Passing lights: rocket, fireworks, fires ---
vec3 pointLights(vec3 p, vec3 n, float wrap) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    if (i >= uPointN) break;
    vec3 d = uPoint[i].xyz - p;
    float l2 = dot(d, d), w2 = uPoint[i].w * uPoint[i].w;
    c += uPointCol[i] * sat((dot(n, d) * inversesqrt(l2) + wrap) / (1.0 + wrap)) * w2 / (w2 + l2);
  }
  return c;
}
vec3 flashLight(vec3 n) { return vec3(0.70, 0.93, 0.88) * uFlash.w * (0.25 + 0.75 * sat(dot(n, uFlash.xyz))); }

// --- Air ---
// Horizon colour toward an azimuth (unit vector in sim axes).
vec3 horizonCol(vec2 az) {
  float g = pow(sat(dot(az, uEmberAz.xy) * 0.5 + 0.5), uEmberAz.z);
  return mix(uHazeCol, uEmberCol, g) + vec3(0.10, 0.15, 0.145) * uFlash.w;
}
vec3 applyBanks(vec3 col, vec3 wp, vec3 eye) {
  for (int i = 0; i < ${MAX_BANKS}; i++) {
    if (i >= uBankN) break;
    vec4 b = uBank[i];
    // Closest approach of the line of sight to a flat ellipsoid of fog lying on the sea.
    vec3 c = vec3(b.x, 1.5 - bendDrop(b.xy), b.y), k = vec3(1.0 / b.z, 1.0 / 10.0, 1.0 / b.z);
    vec3 o = (eye - c) * k, d = (wp - eye) * k;
    float s = clamp(-dot(o, d) / dot(d, d), 0.0, 1.0);
    vec3 q = o + d * s, at = eye + (wp - eye) * s;
    float m = exp(-dot(q, q) * 1.5);
    if (m < 0.012) continue;
    vec2 drift = uTime * uWind.xy * vec2(1.0, -1.0) * 0.006;
    // Inside a loop that may be left early the mip level has to be given by hand.
    float n = textureLod(uNoise, at.xz * 0.011 - drift, 0.5).r * 0.65 + textureLod(uNoise, at.xz * 0.031 + drift.yx + 0.37, 1.5).r * 0.35;
    float tau = m * b.w * (0.35 + 2.3 * smoothstep(0.24, 0.74, n));
    vec3 lit = horizonCol(vec2(0.0, 1.0)) * 1.15 + uMoonCol * 0.42 + uAmbUp * 0.8;
    col = mix(col, lit, 1.0 - exp(-tau * 1.6));
  }
  return col;
}
// Distance haze, then banks. Call last, on the finished colour of a surface.
vec3 applyHaze(vec3 col, vec3 wp) {
  vec3 d = wp - cameraPosition;
  float l = length(d);
  float a = uHaze.z * (1.0 - exp(-pow(max(0.0, (l - uHaze.x) * uHaze.y), 1.5)));
  col = mix(col, horizonCol(normalize(vec2(d.x, -d.z))), a);
  return uBankN > 0 ? applyBanks(col, wp, cameraPosition) : col;
}
`;
