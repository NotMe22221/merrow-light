// The sky as a function of azimuth and height above the horizon, so that the dome, the sea's reflection and the haze
// all agree. Because the world is rounded, "horizon" always means the visible edge of the sea, not the level.
// Needs LIGHT_GLSL before it.
import * as THREE from 'three';

export function createSkyUniforms() {
  const c = () => new THREE.Color();
  return {
    uZenith: { value: c() }, uSkyMid: { value: c() }, uCloudDark: { value: c() }, uCloudLit: { value: c() },
    uMoonDisc: { value: c() }, uMoonGlow: { value: c() }, uCoast: { value: c() },
    uMoonAt: { value: new THREE.Vector4(-0.3, 0.95, 0.09, 1) }, // direction (sim x, sim y, up) and how much of it shows
    uSkyAmt: { value: new THREE.Vector4(1, 0.4, 0, 1) },        // stars, cloud, aurora, coast
    uCloudDrift: { value: new THREE.Vector2() },
    uSkyTurn: { value: new THREE.Vector2(0, 0.7) },             // how far the stars have turned; how the moon is lit, 0 full .. 1 new
  };
}

export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith, uSkyMid, uCloudDark, uCloudLit, uMoonDisc, uMoonGlow, uCoast;
uniform vec4 uMoonAt, uSkyAmt;
uniform vec2 uCloudDrift, uSkyTurn;

vec3 skyDir(vec2 az, float e) { float s = sin(e); return vec3(az * sqrt(max(0.0, 1.0 - s * s)), s); }

vec3 skyGradient(vec2 az, float e, out float moonAng) {
  float up = max(e, 0.0);
  vec3 c = mix(horizonCol(az), uSkyMid, 1.0 - exp(-up * 8.5));
  c = mix(c, uZenith, 1.0 - exp(-up * (0.8 + up * 4.5)));
  moonAng = distance(skyDir(az, up), uMoonAt.xyz);
  c += uMoonGlow * uMoonAt.w * (0.30 * exp(-moonAng * 13.0) + 0.17 * exp(-moonAng * 3.6));
  return c;
}

// Clouds are a flat ceiling seen in perspective: thin streaks low down, broad shapes overhead.
vec2 cloudUv(vec2 az, float e) { return az / (max(e, 0.0) * 1.25 + 0.19) * 0.46 + uCloudDrift; }
float cloudCover(float n) { return smoothstep(0.80 - 0.60 * uSkyAmt.y, 1.00 - 0.42 * uSkyAmt.y, n); }

// Three curtains, one behind the other. The hem is where the light is strongest, but it is light, not a cut edge: some of
// it always spills below. Along each curtain some stretches burn and others have nearly gone out.
vec3 auroraLight(vec2 az, float e, float detail) {
  vec3 c = vec3(0.0);
  float a = az.x * 1.15, north = smoothstep(-0.35, 0.25, az.y), blur = (1.0 - detail) * 4.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float fold = texture2D(uNoise, vec2(a * 0.23 + k * 0.31 + uTime * 0.0042, k * 0.37 + uTime * 0.0026)).r - 0.5;
    float h = e - (0.034 + 0.050 * k + fold * 0.17), x = a * 1.9 + fold * 2.6 - uTime * 0.0061 * (1.0 + k);
    float fine = texture2D(uNoise, vec2(x, k * 0.23 + uTime * 0.007), blur).r, broad = texture2D(uNoise, vec2(x * 0.33 + 0.4, k * 0.41 - uTime * 0.004), blur).r;
    float ray = smoothstep(0.28, 0.74, fine * 0.52 + broad * 0.48);
    float alive = smoothstep(0.32, 0.66, texture2D(uNoise, vec2(a * 0.37 - uTime * 0.0035, k * 0.53 + 0.2)).r);
    float v = h > 0.0 ? exp(-h * mix(30.0, 8.5, ray)) : 0.80 * exp(h * 105.0) + 0.20 * exp(h * 34.0);
    vec3 tint = mix(vec3(0.30, 0.98, 0.56), vec3(0.28, 0.60, 0.62), smoothstep(0.0, 0.16, h)) + vec3(0.50, 0.12, 0.18) * exp(-abs(h - 0.004) * 120.0) * ray * alive * detail;
    c += tint * v * (0.05 + 1.25 * ray * ray) * (0.10 + 1.15 * alive) * (1.0 - 0.24 * k);
  }
  return c * north * uSkyAmt.z;
}

// What the sea reflects: the same sky, without stars or fine detail.
vec3 skyReflect(vec2 az, float e) {
  float m;
  vec3 c = skyGradient(az, e, m);
  float n = texture2D(uNoise, cloudUv(az, e), 1.5).r;
  float cover = cloudCover(n * 0.9 + 0.06);
  c = mix(c, mix(uCloudDark, uCloudLit, 0.22 + 0.55 * exp(-m * 3.0)), cover * 0.75);
  if (uSkyAmt.z > 0.01) c += auroraLight(az, e, 0.0) * 0.42;
  c += vec3(0.42, 0.62, 0.58) * uFlash.w * (0.25 + 0.75 * cover) * exp(-2.2 * distance(az, normalize(vec2(uFlash.x, -uFlash.z) + 1e-4)));
  return c;
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = transpose(mat3(viewMatrix)) * vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

export const SKY_FRAG = /* glsl */ `
uniform vec3 uLimb;     // the horizon's elevation as a + b x + c x^2, x = azimuth from the camera's heading
uniform vec2 uYaw;      // sin and cos of that heading
uniform float uFar;     // the other light, blinking on the far coast
varying vec3 vDir;

uvec2 pcg(uvec2 v) {
  v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; return v ^ (v >> 16u);
}
vec2 hash2(vec2 p) { return vec2(pcg(uvec2(ivec2(p) + 32768))) * (1.0 / 4294967295.0); }

float starLayer(vec2 a, float scale, float px, float keep, float seed) {
  vec2 g = a * scale, id = floor(g), h = hash2(id + seed), h2 = hash2(id + seed + 77.0);
  if (h2.x > keep) return 0.0;
  float d = length((fract(g) - 0.15 - 0.7 * h) / scale);
  float rare = pow(h2.y, 14.0), mag = 0.10 + 0.46 * pow(h2.y, 5.0) + 3.2 * rare;   // a handful bright, most barely there
  float tw = 0.72 + 0.28 * sin(uTime * (1.3 + 3.0 * h.x) + h.y * 40.0);
  return mag * tw * smoothstep(px * (1.05 + 1.15 * rare), 0.0, d);
}

void main() {
  vec3 d = normalize(vDir);
  vec2 az = normalize(vec2(d.x, -d.z));
  float rel = atan(az.x * uYaw.y - az.y * uYaw.x, dot(az, uYaw));
  float el = asin(clamp(d.y, -1.0, 1.0));
  float e = el - (uLimb.x + uLimb.y * rel + uLimb.z * rel * rel);
  float up = max(e, 0.0), m;
  vec3 c = skyGradient(az, up, m);

  // Clouds first, so that stars and moon know what hides them.
  vec2 q = cloudUv(az, up);
  float n1 = texture2D(uNoise, q).r, n2 = texture2D(uNoise, q * 2.63 + 0.31).r, n3 = texture2D(uNoise, q * 6.7 - uCloudDrift).r;
  float n = n1 * 0.60 + n2 * 0.27 + n3 * 0.13;
  float cover = cloudCover(n) * smoothstep(-0.004, 0.02, e);
  vec2 toMoon = uMoonAt.xy - az;                      // shrinks to nothing at the moon's own bearing, or a seam would run down the sky there
  float shade = texture2D(uNoise, q + toMoon * (0.042 / (length(toMoon) + 0.22))).r;
  float clear = 1.0 - cover;

  if (uSkyAmt.x > 0.01) {
    vec2 a = vec2(atan(az.x, az.y) * cos(up) + uSkyTurn.x, up + uSkyTurn.x * 0.37);
    float px = length(fwidth(el)) + 1e-5;
    float s = starLayer(a, 47.0, px, 0.22, 0.0) + 0.5 * starLayer(a, 104.0, px * 0.85, 0.15, 311.0);
    c += vec3(0.80, 0.95, 0.92) * s * uSkyAmt.x * clear * clear * (1.0 - exp(-up * 22.0)) * 0.75;
  }
  if (uSkyAmt.z > 0.01) c += auroraLight(az, e, 1.0) * (0.35 + 0.65 * clear) * 0.62;

  // The moon, wider than life. On a dim night there is only a sliver of it.
  if (uMoonAt.w > 0.01) {
    vec3 sd = skyDir(az, up);
    vec3 mx = normalize(vec3(uMoonAt.y, -uMoonAt.x, 0.0)), my = cross(mx, uMoonAt.xyz);
    vec2 mq = vec2(dot(sd, mx), dot(sd, my)) / 0.0165;
    float mr = length(mq), aa = fwidth(mr) * 1.2;
    float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, mr);
    if (disc > 0.0) {
      float maria = texture2D(uNoise, mq * 0.16 + 0.63).r;
      float limb = sqrt(max(0.0, 1.0 - mr * mr));
      float phase = smoothstep(-0.10, 0.30, dot(vec3(mq, limb), vec3(-sin(uSkyTurn.y) * 0.97, sin(uSkyTurn.y) * 0.24, cos(uSkyTurn.y))));
      c = mix(c, uMoonDisc * (0.55 + 0.9 * smoothstep(0.30, 0.62, maria)) * (0.10 + phase) * 1.25, disc * uMoonAt.w * (1.0 - cover * 0.86));
    }
    c += uMoonGlow * uMoonAt.w * 0.8 * exp(-max(mr - 1.0, 0.0) * 1.15) * (1.0 - cover * 0.5);
  }

  // Cloud colour: silver toward the moon, dark in the belly.
  float lit = sat(0.32 + (n1 - shade) * 3.2) * (0.35 + 0.65 * exp(-m * 2.6)) + 0.75 * exp(-m * 8.0) * (1.0 - cover * 0.7);
  vec3 cc = mix(uCloudDark, uCloudLit, lit) + uMoonGlow * uMoonAt.w * 0.35 * exp(-m * 9.0) * n2;
  float strike = distance(az, normalize(vec2(uFlash.x, -uFlash.z) + 1e-4));
  cc += vec3(0.62, 0.86, 0.80) * uFlash.w * (0.10 + 1.5 * exp(-strike * 3.4) * smoothstep(0.28, 0.72, n2 * 0.5 + n3 * 0.5));
  cc = mix(cc, horizonCol(az), 0.75 * exp(-up * 26.0));
  c = mix(c, cc, cover * 0.94);
  c += vec3(0.20, 0.30, 0.28) * uFlash.w * exp(-strike * 3.0);

  // Far coast on either side of the open north.
  float side = smoothstep(0.20, 0.52, abs(az.x + 0.03)) * smoothstep(-0.5, 0.1, az.y + 0.4);
  float ridge = texture2D(uNoise, vec2(az.x * 0.62 + 0.2, 0.41)).r * 0.7 + texture2D(uNoise, vec2(az.x * 2.4, 0.77)).r * 0.3;
  float top = side * (0.004 + 0.026 * ridge * ridge) * uSkyAmt.w;
  float px2 = fwidth(e) * 1.3, land = 1.0 - smoothstep(top - px2, top + px2, e);
  if (land > 0.0 && side > 0.0) {
    vec3 lc = mix(uCoast, horizonCol(az), 0.30 + 0.45 * smoothstep(0.012, 0.0, e));
    lc += uCloudLit * 0.16 * smoothstep(top - 0.006, top, e) * smoothstep(0.4, 0.7, n3 + 0.1);
    c = mix(c, lc, land * smoothstep(0.0, 0.004, top));
  }
  // Another keeper's light, a long way off.
  vec2 fa = vec2(rel + atan(uYaw.x, uYaw.y) + 0.47, e - 0.0075);
  c += vec3(1.0, 0.86, 0.62) * uFar * uSkyAmt.w * exp(-dot(fa, fa) * 9.0e4);

  gl_FragColor = vec4(c, 1.0);
}`;
