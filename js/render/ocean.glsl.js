// The sea. One fragment shader decides everything that happens on or under the water: waves, sky and moon in them,
// foam, the lamp, the milk the lamp leaves behind, and what swims below. See ocean.js for the mesh and the uniforms.
import { WAVES_GLSL } from '../core/waves.js';
import { BEND_K, BEND_R0 } from '../core/const.js';
import { LIGHT_GLSL, MAX_POINTS } from './lighting.glsl.js';
import { SKY_GLSL } from './sky.glsl.js';

export const MAX_WHIRLS = 6;
export const MAX_STREAMS = 6;
export const MAX_HAZARDS = 96;  // four to a vec4, to spare small GPUs
export const MAX_RINGS = 14;

const COMMON = /* glsl */ `
uniform vec4 uSea;                      // seconds, wave amplitude, wind heading, sea state 0..1
uniform vec4 uGrid;                     // centre (sim), half size of the dense patch
uniform int uWhirlN;
uniform vec4 uWhirl[${MAX_WHIRLS}];     // sim x, y, radius, strength * spin
varying vec2 vP;
varying vec4 vWave;                     // height, slope, how much of the vertex waves survive this far out
varying vec3 vWorld;
`;

export const OCEAN_VERT = /* glsl */ `
${LIGHT_GLSL}
${COMMON}
${WAVES_GLSL}
// Even spacing in the middle 72% of the grid, then cells that grow until they pass the horizon.
float warp(float u) {
  float a = abs(u);
  float s = a < 0.72 ? a / 0.72 : 1.0 + (exp(16.6 * (a - 0.72)) - 1.0) / (16.6 * 0.72);
  return sign(u) * s;
}
void main() {
  vec2 p = uGrid.xy + vec2(warp(position.x), warp(position.y)) * uGrid.z;
  float far = length(p - uGrid.xy) / uGrid.z;
  #if QUALITY > 0
  float keep = 1.0 - smoothstep(1.25, 3.2, far);
  #else
  float keep = 1.0 - smoothstep(0.85, 1.35, far);   // worked out at the corners only, waves turn into false broad bands where the cells grow
  #endif
  vec3 w = keep > 0.0 ? waveHS(p, uSea.x, uSea.y, uSea.z) * keep : vec3(0.0);
  for (int i = 0; i < ${MAX_WHIRLS}; i++) {
    if (i >= uWhirlN) break;
    vec2 d = (p - uWhirl[i].xy) / uWhirl[i].z;
    float g = exp(-dot(d, d) * 5.0) * abs(uWhirl[i].w) * uWhirl[i].z * 0.17;
    w.x -= g;
    w.yz += d * 10.0 * g / uWhirl[i].z;
  }
  vP = p; vWave = vec4(w, keep);
  vWorld = bendWorld(vec3(p.x, w.x, -p.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

export const OCEAN_FRAG = /* glsl */ `
${LIGHT_GLSL}
${SKY_GLSL}
${COMMON}
uniform sampler2D uRipple, uField, uIds, uBeast;
uniform int uStreamN;
uniform vec4 uStream[${MAX_STREAMS}];       // a current: sim x, y, radius, how strong it looks
uniform vec2 uStreamV[${MAX_STREAMS}];      // the way it runs, units a second
uniform vec4 uSeen[${MAX_HAZARDS / 4}];
uniform int uRingN;
uniform vec4 uRing[${MAX_RINGS}];           // sim x, y, radius, width
uniform vec4 uRingInk[${MAX_RINGS}];        // light, style: 0 soft ring, 1 dashed and turning, 2 jagged warning, 3 ripple only
uniform vec4 uBeastRect;                // sim centre, 1 / (2 half), presence
uniform vec2 uBeastLook;                // depth 0..1, call
uniform vec3 uDeep, uBody, uLift, uCrest, uFoam, uHeart;
uniform vec4 uRoad;                     // moon road: half width, how much it wanders, where it starts to shine, where it is full
uniform vec3 uLook;                     // mirror, milk strength, milk everywhere (the ending)
uniform vec2 uLens;                     // the lens mirrored in the water: strength, and how far it runs toward the eye

#if QUALITY > 0
${WAVES_GLSL}
#endif

vec4 noiseAt(vec2 p) { return texture2D(uNoise, p); }
float sq(float x) { return x * x; }
// How vP changes from one pixel to the next, taken once at the start: inside loops and branches the hardware cannot tell.
vec2 stepX, stepY;
mat2 lying(vec2 u) { return mat2(u.y, u.x, -u.x, u.y); }   // turns p into (across u, along u)

// How many facets of the water, out of all their slopes, face just right to throw light L at the eye.
float glitter(vec3 L, vec3 V, vec2 slope, float var) {
  vec3 H = normalize(L + V);
  if (H.y < 0.08) return 0.0;
  vec2 d = vec2(-H.x, H.z) / H.y - slope;
  return exp(-dot(d, d) / (2.0 * var)) / (var * H.y * H.y * H.y * H.y);
}

// A light mirrored in a moving sea is a ladder of thin level glints, not a patch: long across the line of sight, short along it.
float rungs(vec2 p, vec2 toward, float wide) {
  mat2 m = lying(toward);
  vec2 q = m * p, dx = m * stepX, dy = m * stepY, s = vec2(0.021, 0.115) * wide, s2 = vec2(0.047, 0.27) * wide;
  float t = uTime, a = textureGrad(uRipple, q * s + vec2(t * 0.004, -t * 0.031), dx * s, dy * s).a;
  float b = textureGrad(uRipple, q * s2 - vec2(t * 0.006, t * 0.052), dx * s2, dy * s2).a;
  return a * 0.62 + b * 0.52;
}
float ladder(vec2 p, vec2 toward, float wide) { return smoothstep(0.35, 1.5, rungs(p, toward, wide)); }

// Rings of rain: two offset lattices of cells, each with one drop at its own moment.
vec2 rainRings(vec2 p) {
  vec2 s = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 g = p * (i == 0 ? 0.52 : 0.83) + float(i) * 17.3, id = floor(g);
    vec3 h = fract(sin(vec3(dot(id, vec2(12.71, 31.17)), dot(id, vec2(26.95, 18.33)), dot(id, vec2(7.31, 15.79)))) * 4373.85);
    float t = fract(uTime * (0.9 + 0.5 * h.z) + h.x * 7.0);
    vec2 d = fract(g) - 0.3 - 0.4 * h.xy;
    float l = length(d), r = t * 0.42;
    s += d / (l + 1e-3) * sin((l - r) * 46.0) * exp(-abs(l - r) * 26.0) * (1.0 - t);
  }
  return s;
}

// A whirl drags the foam round in arms that wind inward; the eye is black. Its inner third, which breaks ships, has a white lip.
// x: white water, y: how far into the eye we are.
// 'pixel' is the width of one in world units: the mip level is worked out from it, because the angle jumps by a whole turn along
// one line and the hardware would take that for a very distant texture.
vec2 whirls(vec2 p, inout vec3 w, float pixel) {
  vec2 o = vec2(0.0);
  for (int i = 0; i < ${MAX_WHIRLS}; i++) {
    if (i >= uWhirlN) break;
    vec4 W = uWhirl[i];
    vec2 d = p - W.xy;
    float k = length(d) / W.z, power = min(1.0, abs(W.w)), spin = W.w < 0.0 ? -1.0 : 1.0;
    if (k > 1.3) continue;
    #if QUALITY > 0
    float g = exp(-k * k * 5.0) * abs(W.w) * W.z * 0.17;       // the mesh dips by itself; the pixel needs the slope
    w.x -= g; w.yz += d * 10.0 * g / (W.z * W.z);
    #endif
    float a = atan(d.x, d.y) * 0.159154943 * spin, in1 = log2(k + 0.07);
    float mip = log2(float(textureSize(uNoise, 0).x) * pixel / (W.z * (k + 0.07)));
    vec4 n1 = textureLod(uNoise, vec2(a * 2.0 + in1 * 0.52 - uTime * 0.050, in1 * 0.16 + uTime * 0.018 + 0.3), mip - 0.4);
    vec4 n2 = textureLod(uNoise, vec2(a * 5.0 + in1 * 1.30 - uTime * 0.120, in1 * 0.42 + uTime * 0.050), mip + 0.9);
    float arms = smoothstep(0.50, 0.80, n1.r * 0.72 + n2.r * 0.36) * (1.0 - smoothstep(0.75, 1.1, k)) * smoothstep(0.05, 0.22, k);
    float lip = exp(-sq((k - 0.33 - 0.05 * (n2.r - 0.5)) / 0.045)) * (0.45 + 0.6 * n2.r);
    float edge = exp(-sq((k - 1.0) / 0.03)) * smoothstep(0.45, 0.62, n1.r) * 0.5;
    o.x = max(o.x, power * max(max(arms * 0.92, lip), edge));
    o.y = max(o.y, power * exp(-k * k * 26.0));
  }
  return o;
}

// A current: long streaks of foam carried along at the speed it really runs, so that the eye can read which way it pushes.
float streams(vec2 p, inout vec2 slope) {
  float f = 0.0;
  for (int i = 0; i < ${MAX_STREAMS}; i++) {
    if (i >= uStreamN) break;
    vec4 C = uStream[i];
    float k = distance(p, C.xy) / C.z;
    if (k > 1.1) continue;
    vec2 v = uStreamV[i], u = normalize(v + 1e-5);
    mat2 m = lying(u);
    vec2 q = m * p - vec2(0.0, uTime * length(v) * 1.35), dx = m * stepX, dy = m * stepY, s = vec2(0.052, 0.0062), s2 = vec2(0.139, 0.0170);
    float a = textureGrad(uNoise, q * s + float(i) * 0.37, dx * s, dy * s).r, b = textureGrad(uNoise, q * s2 + 0.61, dx * s2, dy * s2).r;
    float inside = 1.0 - smoothstep(0.62, 1.08, k);
    f = max(f, inside * C.w * smoothstep(0.545, 0.68, a * 0.62 + b * 0.40));
    slope += vec2(u.y, -u.x) * (b - 0.5) * 0.24 * inside * C.w;
  }
  return f;
}

// Marks drawn in light on the water. Style 2 is danger: a star of teeth, not a circle, so that it reads without colour.
vec3 rings(vec2 p, inout vec2 slope) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_RINGS}; i++) {
    if (i >= uRingN) break;
    vec4 R = uRing[i], ink = uRingInk[i];
    vec2 d = p - R.xy;
    float l = length(d), reach = R.z * 1.25 + R.w * 4.0;
    if (l > reach) continue;
    float rad = R.z, k = 1.0, fill = 0.0;
    if (ink.a > 0.5 && ink.a < 2.5) {
      float a = atan(d.y, d.x) * 0.159154943;
      if (ink.a < 1.5) k = smoothstep(0.18, 0.30, abs(fract(a * 12.0 + uTime * 0.12) - 0.5));
      else {
        float tooth = abs(fract(a * 9.0 + uTime * 0.16) - 0.5) * 2.0;
        rad *= 0.86 + 0.34 * tooth;
        k = 0.75 + 0.9 * tooth;
        fill = 0.22 * smoothstep(rad, rad * 0.35, l);
      }
    }
    float x = (l - rad) / R.w, g = exp(-x * x);
    if (ink.a > 2.5) { slope -= d / max(l, 0.1) * x * g * ink.r; continue; }
    c += ink.rgb * (g * k + fill);
  }
  return c;
}

// How lately the lamp has shown the rock that is nearest. The map of whose water is whose is coarse, and where a rock that
// has been seen meets one that has not its cells would stand out as steps, so the four around the point are blended.
float seenIn(ivec2 cell, ivec2 last) {
  int id = int(texelFetch(uIds, clamp(cell, ivec2(0), last), 0).r * 255.0 + 0.5);
  return id > 0 && id <= ${MAX_HAZARDS} ? uSeen[(id - 1) / 4][(id - 1) % 4] : 0.0;
}
float seenAt(vec2 uv) {
  ivec2 size = textureSize(uIds, 0), last = size - 1;
  vec2 at = uv * vec2(size) - 0.5, f = smoothstep(0.0, 1.0, fract(at));
  ivec2 c = ivec2(floor(at));
  return mix(mix(seenIn(c, last), seenIn(c + ivec2(1, 0), last), f.x), mix(seenIn(c + ivec2(0, 1), last), seenIn(c + ivec2(1, 1), last), f.x), f.y);
}

void main() {
  vec2 p = vP;
  stepX = dFdx(p); stepY = dFdy(p);
  float pixel = length(abs(stepX) + abs(stepY)) * 0.7;
  vec3 eye = cameraPosition - vWorld;
  float dist = length(eye);
  vec3 V = eye / dist;
  float r = length(p);
  vec2 outward = p / max(r, 1.0);
  float tilt = ${(2 * BEND_K).toFixed(6)} * max(0.0, r - ${BEND_R0.toFixed(1)});
  vec2 wind = uWind.xy, side = vec2(wind.y, -wind.x);

  // --- Where are we: shorelines, and what the moving map says about light, foam and shadow ---
  vec2 uv = (p - uMapRect.xy) * uMapRect.z + 0.5;
  float off = max(max(abs(uv.x - 0.5), abs(uv.y - 0.5)) - 0.5, 0.0) / uMapRect.z;
  vec4 fld = texture2D(uField, uv);
  float dSolid = fld.r + off, dShoal = fld.g + off, dTall = fld.b + off;
  float inMap = 1.0 - smoothstep(0.0, 6.0, off);

  // --- Waves ---
  // Toward the horizon a pixel holds more than one wave and could only crackle: there the ripples, which blur as they should, stand in.
  float near = vWave.w * (1.0 - smoothstep(0.8, 4.2, pixel));
  #if QUALITY > 0
  vec3 w = near > 0.0 ? waveHS(p, uSea.x, uSea.y, uSea.z) * near : vec3(0.0);
  #else
  vec3 w = vWave.xyz;
  #endif
  vec2 whirl = uWhirlN > 0 ? whirls(p, w, pixel) : vec2(0.0);
  float amp = max(uSea.y, 0.3), crest = clamp(w.x / amp, -1.5, 2.5);
  vec2 q = vec2(dot(p, side), dot(p, wind));
  float t = uTime, blow = uWind.z + uWind.w * 0.6;
  // Cat's-paws: the wind touches the sea in patches.
  float patches = noiseAt(p * 0.0062 - wind * t * 0.009).r;
  float tooth = mix(0.16, 1.0, pow(sat(blow), 0.7)) * mix(0.55, 1.5, smoothstep(0.25, 0.75, patches));
  vec4 r1 = texture2D(uRipple, q * 0.088 - vec2(0.0, t * 0.10));
  vec4 r2 = texture2D(uRipple, vec2(q.x * 0.97 - q.y * 0.26, q.y * 0.97 + q.x * 0.26) * 0.036 - vec2(t * 0.006, t * 0.050) + 0.41);
  vec4 r3 = texture2D(uRipple, vec2(q.x * 0.93 + q.y * 0.36, q.y * 0.93 - q.x * 0.36) * 0.0127 - vec2(0.0, t * 0.022) + 0.17);
  vec3 k = vec3(0.10, 0.095, 0.07) * tooth + vec3(0.0, 0.030, 0.045) * (1.0 - near) * uSea.y;
  vec2 ds = r1.xy * k.x + r2.xy * k.y + r3.xy * k.z;
  float var = dot(k * k, max(vec3(0.0), vec3(r1.z - dot(r1.xy, r1.xy), r2.z - dot(r2.xy, r2.xy), r3.z - dot(r3.xy, r3.xy))));
  var = var * 0.5 + 0.0007 + (1.0 - near) * 0.004 * uSea.y;
  if (uRain > 0.01 && dist < 420.0) { ds += rainRings(p) * uRain * 0.34; var += uRain * 0.004; }
  vec2 fine = side * ds.x + wind * ds.y;
  vec3 marks = uRingN > 0 ? rings(p, fine) : vec3(0.0);
  float stream = uStreamN > 0 ? streams(p, fine) : 0.0;
  vec2 S = w.yz + fine;                              // slope of the water over the calm rounded sea
  vec3 calm = normalize(vec3(tilt * outward.x, 1.0, -tilt * outward.y));
  vec2 S2 = S - tilt * outward;                      // the same in world axes
  vec3 N = normalize(vec3(-S2.x, 1.0, S2.y));
  vec3 P = vec3(p.x, w.x, -p.y);                     // flat space, for the lamp

  // --- Water body ---
  float ndv = clamp(dot(N, V), 0.02, 1.0);
  float F = 0.028 + 0.972 * pow(1.0 - ndv, 5.0);
  F *= 1.0 - 0.45 * sat(var * 22.0);
  vec3 R = reflect(-V, N);
  float se = max(dot(R, calm), 0.012);
  vec3 rh = R - calm * se;
  vec3 mirror = skyReflect(normalize(vec2(rh.x, -rh.z) + 1e-5), se * (1.0 + 0.2 * se * se)) * uLook.x;
  float rise = sat(0.42 + 0.34 * crest + 0.10 * (patches - 0.5));
  vec3 body = mix(uDeep, uBody, rise);
  float toSky = sat(0.5 - 1.9 * dot(S, vec2(0.0, 1.0)) + 0.9 * dot(S, uMoonDir.xz * vec2(1.0, -1.0)));
  body = mix(body, uLift, toSky * toSky * (0.16 + 0.40 * sat(crest * 0.7 + 0.2)));
  // Light from behind comes through the thin tops of the waves.
  float thin = smoothstep(0.75, 1.9, crest + 0.34 * r2.w + 0.22 * r3.w) * sat(uSea.w * 1.3);
  body += uCrest * thin * (0.16 + 1.5 * lum(uMoonCol)) * (0.35 + 0.65 * sat(dot(-V.xz, normalize(uMoonDir.xz)) * 0.5 + 0.5));

  // --- Shoals: sand close under the surface ---
  float sand = (1.0 - smoothstep(-6.5, 2.5, dShoal)) * inMap;
  float seen = inMap > 0.0 && min(dSolid, dShoal) < 18.0 ? seenAt(uv) : 0.0;
  float low = smoothstep(0.6, 2.2, dTall - dSolid);   // nearest rock is awash: a reef or a wreck
  if (sand > 0.0) {
    float bars = noiseAt(p * 0.05 + S * 0.05).r;
    body = mix(body, vec3(0.050, 0.150, 0.120) * (0.75 + 0.9 * bars) * (0.55 + 6.0 * lum(uAmbUp) + 1.1 * seen), sand * 0.62);
  }
  float shelf = low * (1.0 - smoothstep(-2.0, 6.0, dSolid)) * inMap;
  body = mix(body, vec3(0.060, 0.165, 0.140) * (0.6 + 1.3 * seen), shelf * (0.34 + 0.4 * seen));

  // --- Foam: how much, then what shape ---
  float n = noiseAt(p * 0.021 + vec2(0.0, t * 0.006)).r, sea = uSea.w;
  float fo = smoothstep(0.80, 1.75, crest + (n - 0.5) * 1.5) * sat(sea * 1.75 - 0.42) * 0.85;
  if (dSolid < 24.0) {
    float reach = 0.75 + 1.25 * sea;
    float wash = 0.5 + 0.5 * sin(t * 0.95 + n * 13.0);
    float awash = mix(1.0, smoothstep(-2.6, -0.4, dSolid), low);   // over a drowned reef the wash is a rim, not a lid
    fo = max(fo, mix(0.95, 0.55 + 0.4 * sea, uBeam.w) * awash * (1.0 - smoothstep(0.2, 1.5 + reach * (0.9 + 1.1 * wash), dSolid)));
    for (int i = 0; i < 2; i++) {                     // breakers walking in to the shore
      float u = fract(t * 0.082 + n * 0.9 + float(i) * 0.5);
      float at = mix(9.5, 0.6, u) * reach, thick = mix(1.3, 0.55, u) * reach;
      fo = max(fo, sin(u * 3.1416) * (0.52 + 0.3 * sea) * (0.55 + 0.45 * low) * exp(-sq((dSolid - at) / thick)));
    }
    float boil = noiseAt(p * 0.043 + vec2(t * 0.021, -t * 0.017)).r;
    float inside = low * (1.0 - smoothstep(-1.5, 2.2, dSolid));
    fo = max(fo, inside * (0.26 + 0.46 * smoothstep(0.30, 0.72, boil) + 0.12 * seen));   // threads of white over dark rock, never a white plate
    fo = max(fo, seen * low * (1.0 - smoothstep(0.5, 1.8, abs(dSolid - 0.9 - 1.8 * (boil - 0.5)))) * (0.70 + 0.55 * smoothstep(0.35, 0.65, n)));
  }
  if (sand > 0.0) {
    float u = sin(dShoal * 0.85 + t * 0.55 + n * 8.0);
    fo = max(fo, sand * smoothstep(0.55, 1.0, u) * (0.36 + 0.22 * sea + 0.25 * seen));
    fo = max(fo, seen * (1.0 - smoothstep(0.4, 1.5, abs(dShoal - 0.4))) * inMap * 0.7);
  }

  // --- The moving map: what the lamp left, wakes, ship shadows. Looked at through the moving surface. ---
  vec4 sm = vec4(0.0);
  float halo = 0.0;
  vec2 bend = -S * 2.3 * uMapRect.z;
  if (inMap > 0.0 && uMapRect.w > 0.5) {
    sm = texture2D(uSeaMap, uv + bend) * inMap;
    halo = (0.55 * textureLod(uSeaMap, uv + bend * 1.6, 4.3).g + 0.45 * textureLod(uSeaMap, uv, 5.4).g) * inMap;
  }
  fo = max(fo, sm.b);

  fo = max(fo, max(whirl.x, stream * 0.50));
  body = mix(body, uDeep * 0.35, whirl.y);

  vec4 f1 = noiseAt(p * 0.071 + fine * 0.05 + wind * t * 0.004), f2 = noiseAt(p * 0.19 - wind * t * 0.007 + 0.37);
  float web = f1.b * 0.62 + f2.b * 0.38;
  float foam = smoothstep(1.02 - fo * 0.98, 1.36 - fo * 0.86, web + fo * 0.22) * sat(fo * 3.0);
  float froth = sat(fo * 1.15 - 0.1) * 0.20;         // the milky bubbles between the threads

  // --- The Merrow, far down ---
  // Black on black water would be nothing at all. What shows it is light: the glimmer it stirs up all along its outline,
  // the slow lamps down its flanks, and its pale hide when it comes near or when the beam finds it.
  float shade = 0.0, hide = 0.0;
  if (uBeastRect.w > 0.0) {
    float deep = uBeastLook.x;
    vec2 bu = (p - S * (2.0 + 3.5 * deep) - uBeastRect.xy) * uBeastRect.z + 0.5;
    if (all(greaterThan(bu, vec2(0.0))) && all(lessThan(bu, vec2(1.0)))) {
      vec4 b = textureLod(uBeast, bu, 0.4 + 2.2 * deep);
      vec2 lamps = vec2(textureLod(uBeast, bu, 0.2 + 1.3 * deep).b, textureLod(uBeast, bu, 3.0 + deep).b);
      float around = textureLod(uBeast, bu + S * 0.02, 3.4 + 0.8 * deep).r;
      shade = b.r * uBeastRect.w;
      float clear = exp(-2.4 * deep);
      hide = shade * clear * (0.25 + 1.1 * b.g);
      vec3 skin = vec3(0.034, 0.088, 0.078) * (0.25 + 1.9 * b.g) * (0.6 + 10.0 * lum(uAmbUp));
      body = mix(body, mix(uDeep * 0.30, skin * (1.0 - 0.7 * uLook.z), clear), shade * (0.72 + 0.25 * clear));   // dark against a lit sea, pale in a dark one
      float glimmer = smoothstep(0.03, 0.62, around) * (1.0 - 0.94 * smoothstep(0.25, 0.9, b.r));
      glimmer *= 0.35 + 1.1 * noiseAt(p * 0.045 - wind * t * 0.01).g + 0.8 * smoothstep(0.35, 0.8, noiseAt(p * 0.21 + t * 0.013).a);
      body += uGlowCol * vec3(0.34, 0.72, 0.70) * glimmer * uBeastRect.w * (0.125 + 0.10 * uBeastLook.y) * (1.0 - 0.45 * deep);
      body += (mix(vec3(0.10, 0.50, 0.40), vec3(0.66, 1.0, 0.84), lamps.x) * lamps.x * 1.5 + vec3(0.16, 0.62, 0.50) * lamps.y * 0.55) * uBeastRect.w * (0.42 + 0.58 * clear);
    }
  }

  // --- The milk. Light held in the water: a soft body, a brighter heart, slow filaments, wandering sparks. ---
  vec3 milk = vec3(0.0);
  float milky = 0.0;
  if (sm.g > 0.003 || halo > 0.004 || uLook.z > 0.0) {
    float shape = sm.r, life = sat(sm.g / max(sm.r, 0.04));
    float stir = sm.b;
    vec2 flow = p * 0.021 + vec2(t * 0.0045, -t * 0.0035);
    vec2 curl = vec2(noiseAt(flow).r, noiseAt(flow.yx + 0.47).r) - 0.5;
    vec4 a = noiseAt(p * 0.031 + curl * (0.42 + 0.3 * stir) + vec2(-t * 0.004, t * 0.002));
    vec4 b = noiseAt(p * 0.083 - curl * 0.55 + vec2(t * 0.006, t * 0.003));
    float cloud = a.r * 0.62 + b.r * 0.38, thread = a.g * 0.62 + b.g * 0.38;
    float all = smoothstep(0.0, 0.35, uLook.z);        // the whole sea alight: it catches in patches, and dies away evenly
    shape = max(shape, all); life = max(life, all);
    // The edge frays as the light ages: poured milk, not paint.
    float fray = mix(0.20, 0.62, 1.0 - life);
    float dens = smoothstep(fray * 0.42, 0.62 + fray * 0.55, shape + (cloud - 0.5) * (0.62 + 0.75 * (1.0 - life)) * smoothstep(0.0, 0.28, shape));
    float level = max(sm.g, uLook.z * 0.85);
    float glow = dens * pow(level, 0.72) * (0.46 + 0.62 * cloud + 0.50 * thread * dens);
    float heart = pow(sat(shape), 2.6) * life * dens;
    glow *= 1.0 + 0.32 * clamp(crest, -0.8, 1.6) * sat(0.25 + sea) + 0.9 * dot(S, wind) * 0.5;
    glow *= 1.0 + 1.1 * stir;
    float sparks = noiseAt(p * 0.16 + curl * 0.3 + vec2(t * 0.012, 0.0)).a * noiseAt(p * 0.139 - vec2(t * 0.010, t * 0.014) + 0.6).a;
    sparks = smoothstep(0.10, 0.42, sparks) * dens * (0.35 + 0.65 * level);
    milky = sat(glow);
    vec3 tint = mix(uGlowCol * vec3(0.52, 0.82, 0.80), uGlowCol, smoothstep(0.05, 0.62, glow));
    milk = tint * glow * 0.80 + uHeart * heart * (0.16 + 0.34 * cloud) + uHeart * sparks * 0.85;
    milk += uGlowCol * vec3(0.30, 0.62, 0.62) * halo * 0.42;   // light spreading out through clear water
    milk *= uLook.y * (1.0 - 0.86 * shade) * (1.0 - 0.88 * low * (1.0 - smoothstep(-1.8, 0.8, dSolid)));   // none under it, and little in the pools of a reef
  }

  // --- Put the water together ---
  vec3 light = uAmbUp * 1.25 + uMoonCol * (0.18 + 0.6 * sat(dot(N, uMoonDir))) + flashLight(N) * 0.5;
  if (uPointN > 0) light += pointLights(P, N, 0.12);
  float bright = 1.0 + 7.0 * (uFlash.w * 0.35 + (uPointN > 0 ? lum(pointLights(P, calm, 0.0)) : 0.0));
  vec3 col = (body * bright + milk * (1.0 - F)) * (1.0 - 0.6 * foam) + mirror * F;

  // The moon's road: a narrow column under the moon. Splendid out at the horizon, only a hint among the ships. Its height
  // is taken from the local horizon, so it always lies below the moon the eye sees.
  vec2 ahead = p + vec2(-cameraPosition.x, cameraPosition.z);
  float gone = length(ahead);
  ahead /= max(gone, 1.0);
  vec2 maz = normalize(uMoonAt.xy);
  float aside = dot(ahead, vec2(maz.y, -maz.x)) / max(dot(ahead, maz), 0.05);
  float road = exp(-sq(aside / (uRoad.x + uRoad.y * n * n))) * uMoonAt.w;
  vec3 silver = vec3(0.0);
  if (road > 0.01) {
    vec3 moon = normalize(vec3(uMoonAt.x, 0.0, -uMoonAt.y) + calm * (uMoonAt.z + 0.10));
    float gm = glitter(moon, V, S2 * 0.55, var + 0.012) * (0.03 + 0.97 * pow(1.0 - sat(dot(normalize(moon + V), V)), 5.0));
    float far = smoothstep(uRoad.z, uRoad.w, r);          // beyond the field it may shine
    float glints = mix(ladder(p, maz, 1.0), 0.15 + 1.5 * ladder(p, maz, 0.30), smoothstep(230.0, 420.0, gone));
    silver = uMoonCol * road * glints * (gm / (1.0 + 0.30 * gm)) * mix(0.22, 4.2, far) * smoothstep(-10.0, 170.0, p.y) * (1.0 - foam);
  }

  // The lens itself, mirrored at the foot of the tower: a few short warm glints that the waves break up and pass along.
  vec3 lens = vec3(0.0, LAMP_H, 0.0) - P;
  float ll = length(lens);
  if (uLens.x * uLampI.w > 0.01) {
    vec2 toEye = normalize(vec2(cameraPosition.x, -cameraPosition.z));
    float down = dot(p, toEye) - 12.0;
    if (down > 0.0 && down < uLens.y * 5.0) {
      float column = exp(-sq(dot(p, vec2(toEye.y, -toEye.x)) / (2.6 + 0.05 * down))) * exp(-down / uLens.y);
      float tilted = ladder(p, toEye, 1.7) + 2.6 * dot(S, toEye);
      col += uLampCol * vec3(1.0, 0.68, 0.38) * uLens.x * uLampI.w * column * smoothstep(0.42, 1.05, tilted);
    }
  }
  // Rocket, fireworks, fires: each lays its own broken path toward the eye. Away from its middle only the tallest glints are
  // left, so that the path frays out instead of stopping.
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    if (i >= uPointN) break;
    vec3 d = uPoint[i].xyz - P;
    float l = length(d);
    vec3 H = normalize(d / l + V);
    if (H.y < 0.08) continue;
    vec2 miss = vec2(-H.x, H.z) / H.y - S * 0.8;
    float lobe = exp(-dot(miss, miss) / (2.6 * var + 0.012));
    if (lobe < 0.02) continue;
    float at = 1.55 - 1.25 * lobe;
    float broken = smoothstep(at, at + 0.95, rungs(p, normalize(vec2(uPoint[i].x - cameraPosition.x, cameraPosition.z - uPoint[i].z) + 1e-3), 0.9));
    col += uPointCol[i] * lobe * (0.04 + 1.25 * broken * (0.35 + 1.1 * patches)) * uPoint[i].w / (uPoint[i].w + l);
  }

  // --- The lamp on the water ---
  // The pool is the keeper's hand: a disc of lit sea with an edge you can see, on black water, milk or snow alike.
  float lampOnFoam = 0.0;
  float q0 = distance(p, uPool.xy) / uPool.z, reach = max(1.0 - q0, 0.0);
  vec2 ls = lampShape(vec3(p.x, 0.0, -p.y));
  // One pixel spans hundreds of units at the edge of the sea, so its width is capped there. By daylight the rim melts away.
  float px = min(fwidth(q0), 0.3), rimW = max(0.050, 1.25 * px), pale = uBeam.w, here = step(q0, 2.2);
  float disc = here * (1.0 - smoothstep(0.97 - rimW - 0.75 * pale, 0.99 + rimW + 0.20 * pale, q0));
  float rim = here * exp(-sq((q0 - 0.95) / rimW)) * (1.0 - pale);
  float spill = here * 0.10 * exp(-max(q0 - 1.0, 0.0) * 4.5);
  float e = (disc + spill) * uLampI.x + ls.y * uLampI.y;
  if (e > 0.003) {
    float open = lampClear(vec3(p.x, 0.0, -p.y), 0.4) * (1.0 - 0.93 * sm.a);
    e *= open;
    lampOnFoam = e;
    vec3 L = lens / ll;
    float slope = dot(normalize(vec3(-S.x * 1.9, 1.0, S.y * 1.9)), L) - L.y;   // facets that look at the lamp
    float face = sat(0.40 + slope * 2.3);
    float glint = noiseAt(p * 0.29 + vec2(t * 0.055, -t * 0.043)).a * noiseAt(p * 0.241 - vec2(t * 0.049, t * 0.031)).a;
    glint = smoothstep(0.08, 0.40, glint) * (0.25 + face);
    vec3 water = vec3(0.93, 1.0, 0.95) * (0.070 + 0.62 * face * face) + vec3(1.0) * glint * 1.5;
    water = mix(water, water * 0.7 + vec3(0.060, 0.120, 0.095), max(sand, shelf) * 0.8);
    water += vec3(0.40, 0.56, 0.48) * hide;
    water *= mix(vec3(0.62, 1.0, 0.90), vec3(1.0), sat(e * 0.9));               // thin light goes into the water, strong light comes back off it
    vec3 lit = uLampCol * (e * water + open * uLampI.x * (rim * (0.10 + 0.52 * face + 0.35 * glint) + disc * 0.15 * reach));
    // Over milk or foam the light must still win: it takes the colour out of what it falls on, but never any of the brightness.
    col = mix(col, uLampCol * (lum(col) / lum(uLampCol)), 0.55 * disc * open * sat(uLampI.x));
    col += lit + uLampCol * (0.55 * uLook.z * disc * open * sat(uLampI.x));
  }

  // --- Foam on top of everything ---
  vec3 fl = light * 1.55 + uLampCol * lampOnFoam * 0.62 + uGlowCol * (milky * 1.15 + halo * 0.30) * uLook.y;
  fl += vec3(0.020, 0.032, 0.030) * low * (1.0 + 3.2 * seen);                    // reefs are never quite lost
  fl = mix(fl, vec3(lum(fl)), 0.35);                                              // foam is grey, whatever lights it
  col += uFoam * fl * (foam * 0.92 + froth * (1.0 - foam));

  // Marks are light on water, not lines on glass: the ripples break them, and like the beam they take the green out from under
  // themselves, or their warm colours would turn to rope as they fade.
  if (uRingN > 0) {
    marks *= 0.58 + 0.72 * sat(0.5 + r1.w * 0.20 + r2.w * 0.32);
    col = mix(col, vec3(lum(col)), 0.8 * sat(lum(marks) * 3.0)) + marks;
  }

  col = applyHaze(col, vWorld);
  gl_FragColor = vec4(col + silver * (1.0 - 0.6 * smoothstep(0.3, 1.0, uHaze.z)), 1.0);
}`;
