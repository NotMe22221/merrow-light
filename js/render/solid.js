// The one material for every model: rocks, tower, hulls, sails, cottages, ice.
//
//   import { createLightRig } from './lighting.glsl.js';
//   import { createSolidMaterial } from './solid.js';
//   const rig = createLightRig();
//   const mat = createSolidMaterial(rig, { wetLine: 3 });
//   scene.add(new THREE.Mesh(part.geometry, mat));       // position, normal, color, aux (and win for villages)
//   rig.uniforms.uTime.value = t;                        // seconds, every frame
//   rig.aimLamp(20, 60, 1);                              // sim x, y, burn 0..1
//
// The shader writes LINEAR light. On a page without the game's post pass, set `display: true` to get a finished,
// tone-mapped sRGB colour straight on the canvas. InstancedMesh works too.
//
// Options (all may be changed later through mat.uniforms.<name>.value):
//   uWetLine  height below which the sea keeps things dark and glossy (rocks 3, hulls 0.6, towers 0)
//   uSelf     how deep inside a tall rock its own lamp shadow starts (stacks 14, land 40, everything else 2)
//   uSnowK    multiplies the global snow cover      uSnowTone  how bright that snow is (coasts are kept down)
//   uGrain    strength of the fine surface noise, 0..1
//   uFlutter  how far a free edge (aux.z = 1) moves, in world units
//   uTint     colour multiplied into the albedo (flags are built white and tinted here)
//   uEmit     brightness of emissive parts (aux.x)
//   uLit      share of village windows that are lit, 0..1 (needs windows: true and the win attribute)
//   uRim      0..1, a cool edge of sky light so that a hull stands off dark water
//   uLitUp    0..1, the simulation says the beam is on her: light the whole of her, masthead included
//   uFade     1 solid, 0 gone: only counts while material.transparent is on      uGhost  1 = pale drowned light, for the Annet Grey
// aux: x emissive, y gloss (0 = canvas, which also lets light through), z flutter, w how much snow may lie.
import * as THREE from 'three';
import { LIGHT_GLSL } from './lighting.glsl.js';

const VERT = /* glsl */ `
${LIGHT_GLSL}
attribute vec3 color;
attribute vec4 aux;
#ifdef WINDOWS
attribute float win;
varying float vWin;
#endif
uniform float uFlutter;
varying vec3 vFlat, vWorld, vNorm, vCol, vObj;
varying vec4 vAux;
void main() {
  vCol = color; vAux = aux; vObj = position;
  #ifdef WINDOWS
  vWin = win;
  #endif
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  vObj += instanceMatrix[3].xyz * 0.37;
  #endif
  vec3 n = normalize(mat3(m) * normal);
  vec4 p = m * vec4(position, 1.0);
  if (aux.z > 0.0) {
    float ph = uTime * (3.2 + 5.0 * uWind.z) - dot(position, vec3(1.9, 0.8, 2.3));
    p.xyz += n * (sin(ph) + 0.45 * sin(ph * 2.3 + 1.3)) * aux.z * uFlutter * (0.35 + uWind.z);
  }
  vFlat = p.xyz;
  vWorld = bendWorld(p.xyz);
  vNorm = n;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const FRAG = /* glsl */ `
${LIGHT_GLSL}
uniform float uWetLine, uSelf, uSnowK, uSnowTone, uGrain, uEmit, uLit, uFade, uGhost, uRim, uLitUp;
uniform vec3 uTint;
varying vec3 vFlat, vWorld, vNorm, vCol, vObj;
varying vec4 vAux;
#ifdef WINDOWS
varying float vWin;
#endif
const vec3 SNOW = vec3(0.70, 0.80, 0.77);

void main() {
  // At the edge of a thin rope or fin these may be asked for just outside the shape, and overshoot.
  vec3 ink = max(vCol, 0.0); vec4 aux = clamp(vAux, 0.0, 1.0);
  vec3 eye = cameraPosition - vWorld, V = normalize(eye), N = normalize(vNorm + vec3(0.0, 1e-5, 0.0));
  if (!gl_FrontFacing) N = -N;

  // Surface: a broad mottling and a fine tooth, so that no plane is ever perfectly flat in tone.
  vec2 uvA = N.y * N.y > 0.4 ? vObj.xz : vec2(vObj.x * 0.8 + vObj.z * 0.9, vObj.y);
  float broad = texture2D(uNoise, uvA * 0.045).r, fine = texture2D(uNoise, uvA * 0.31 + 0.2).r;
  vec3 alb = ink * uTint * mix(1.0, (0.62 + 0.76 * broad) * (0.70 + 0.6 * fine), uGrain);
  float gloss = aux.y, cloth = 1.0 - smoothstep(0.0, 0.08, gloss);

  // Snow lies on what faces up, never where the sea reaches.
  float dry = uWetLine > 0.0 ? smoothstep(uWetLine * 0.45, uWetLine * 1.15, vFlat.y + (broad - 0.5) * uWetLine) : 1.0;
  float cover = aux.w * uSnow * uSnowK;
  float snow = cover > 0.01 ? smoothstep(0.50, 0.74, N.y + (broad - 0.5) * 0.55 + (fine - 0.5) * 0.2 + cover * 0.34 - 0.2) * min(1.0, cover * 1.6) * dry : 0.0;
  alb *= mix(0.46, 1.0, dry);
  gloss = mix(max(gloss, 0.75), max(gloss, uRain * 0.6 * (1.0 - cloth)), dry);
  alb = mix(alb, SNOW * (0.86 + 0.22 * fine) * uSnowTone, snow);
  gloss = mix(gloss, 0.12, snow);

  // Sky and moon. The rim keeps silhouettes legible against dark water.
  float ndv = sat(dot(N, V)), sky = N.y * 0.5 + 0.5;
  float low = 0.55 + 0.45 * smoothstep(-0.5, 5.0, vFlat.y);
  vec3 amb = mix(uAmbDown, uAmbUp, sky) * low * uFill.x;
  float nm = dot(N, uMoonDir);
  float rim = pow(1.0 - ndv, 3.0) * (0.35 + 0.65 * sat(nm + 0.55));
  vec3 light = amb + uMoonCol * (sat(nm) + cloth * 0.45 * sat(-nm)) + flashLight(N) * 0.55 + pointLights(vFlat, N, 0.25);
  vec3 col = alb * light + uMoonCol * rim * (0.16 + 0.3 * gloss) + uAmbUp * uFill.y * 0.62 * pow(1.0 - ndv, 2.4) * (0.4 + 0.6 * sky) * low;
  if (uRim > 0.0) {
    // Seen from above a hull is mostly deck and canvas: give those the sky, and the turning edges a line of it.
    vec3 cool = (uAmbUp * 1.5 + uMoonCol * 0.45 + vec3(0.012, 0.022, 0.021)) * vec3(1.30, 1.0, 0.95);
    col += cool * uRim * (0.95 * pow(1.0 - ndv, 1.8) + 0.34 * sat(N.y) + 0.70 * cloth) * (0.30 + 0.70 * lum(alb) / (lum(alb) + 0.08));
  }
  vec3 Hm = normalize(uMoonDir + V);
  float power = mix(10.0, 120.0, gloss * gloss);
  col += uMoonCol * gloss * gloss * pow(sat(dot(N, Hm)), power) * (0.4 + power * 0.045) * (1.0 - 0.86 * uBeam.w);   // the sun is no small bright moon

  // The lamp: bone white, hard, from the lens. Dark stone is lifted toward white so that "lit" always reads.
  vec3 toLens = vec3(0.0, LAMP_H, 0.0) - vFlat, L = normalize(toLens);
  float e = max(lampAmount(vFlat, uSelf), uLitUp * uLampI.x * 0.85);
  if (e > 0.0) {
    float nl = dot(N, L), d = sat(nl * 0.97 + 0.03) + cloth * 0.42 * sat(-nl);
    vec3 a = mix(alb, vec3(0.70, 0.67, 0.60), 0.34) + alb * 0.25;
    col += uLampCol * e * (a * d + gloss * gloss * 0.8 * pow(sat(dot(N, normalize(L + V))), power * 0.6) + 0.05 * pow(1.0 - ndv, 2.0) * sat(nl + 0.6));
  }

  // Glowing water lights a hull from below.
  if (uMapRect.w > 0.5 && vFlat.y < 22.0) {
    float g = textureLod(uSeaMap, mapUv(vFlat), 3.0).g;
    float h = max(vFlat.y, 0.0);
    col += alb * uGlowCol * g * (exp(-h * 0.17) * (0.62 - 0.38 * N.y) * 1.1 + cloth * 0.85 * exp(-h * 0.08));
  }

  // Lights of its own.
  float emit = aux.x;
  #ifdef WINDOWS
  if (vWin >= 0.0) emit = vWin < uLit ? 1.0 : 0.0;
  #endif
  float flick = 0.88 + 0.12 * sin(uTime * 7.3 + vObj.x * 3.1 + vObj.z * 5.7) * sin(uTime * 3.1 + vObj.y);
  col = mix(col, ink * uTint * uEmit * flick, emit);

  if (uGhost > 0.0) {
    float mist = texture2D(uNoise, vObj.xy * 0.06 + vec2(uTime * 0.02, -uTime * 0.05)).r;
    vec3 pale = vec3(0.34, 0.47, 0.44) * (0.10 + 0.5 * pow(1.0 - ndv, 1.5) + 0.22 * sky) * (0.5 + mist);
    col = mix(col, pale, uGhost);
  }
  col = applyHaze(col, vWorld);
  #ifdef DISPLAY
  col = pow(1.0 - exp(-col * 1.15), vec3(1.0 / 2.2));
  #endif
  gl_FragColor = vec4(col, uFade);
}`;

export function createSolidMaterial(rig, options = {}) {
  const { windows = false, display = false, side = THREE.FrontSide, uTint, ...own } = options;
  const names = { uWetLine: own.wetLine ?? 0, uSelf: 2, uSnowK: 1, uSnowTone: 1, uGrain: 1, uFlutter: 0.3, uEmit: 3, uLit: 0, uFade: 1, uGhost: 0, uRim: 0, uLitUp: 0 };
  const uniforms = { ...rig.uniforms, uTint: { value: new THREE.Color(uTint ?? 0xffffff) } };
  for (const k of Object.keys(names)) uniforms[k] = { value: own[k] ?? names[k] };
  const defines = {};
  if (windows) defines.WINDOWS = 1;
  if (display) defines.DISPLAY = 1;
  return new THREE.ShaderMaterial({ name: 'solid', uniforms, defines, vertexShader: VERT, fragmentShader: FRAG, side });
}

// Lantern-room glass: a cold edge, and the warmth of whatever burns behind it.
export function createGlassMaterial(rig, { uTint = '#fff1d2', uEmit = 0.5 } = {}) {
  return new THREE.ShaderMaterial({
    name: 'glass', uniforms: { ...rig.uniforms, uTint: { value: new THREE.Color(uTint) }, uEmit: { value: uEmit } },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `${LIGHT_GLSL}
      varying vec3 vWorld, vNorm;
      void main() { vec4 p = modelMatrix * vec4(position, 1.0); vWorld = bendWorld(p.xyz); vNorm = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`,
    fragmentShader: /* glsl */ `${LIGHT_GLSL}
      uniform vec3 uTint; uniform float uEmit; varying vec3 vWorld, vNorm;
      void main() {
        vec3 V = normalize(cameraPosition - vWorld), N = normalize(vNorm);
        float edge = pow(1.0 - sat(abs(dot(N, V))), 2.5), spec = pow(sat(dot(reflect(-V, N * sign(dot(N, V))), uMoonDir)), 40.0);
        vec3 c = uTint * uEmit * uLampI.w * (0.35 + 0.65 * edge) + (uAmbUp * 2.0 + uMoonCol * 0.5) * edge + uMoonCol * spec * 3.0;
        gl_FragColor = vec4(c, 0.12 + 0.35 * edge);
      }`,
  });
}

// Things that only shine: flames, lamp wicks, the heart of the lens.
export function createGlowMaterial(rig, { uTint = '#ffffff', uEmit = 4 } = {}) {
  return new THREE.ShaderMaterial({
    name: 'glow', uniforms: { ...rig.uniforms, uTint: { value: new THREE.Color(uTint) }, uEmit: { value: uEmit } },
    vertexShader: /* glsl */ `${LIGHT_GLSL}
      attribute vec3 color; varying vec3 vCol;
      void main() { vCol = color; vec4 p = modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(bendWorld(p.xyz), 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uTint; uniform float uEmit; varying vec3 vCol; void main() { gl_FragColor = vec4(vCol * uTint * uEmit, 1.0); }`,
  });
}
