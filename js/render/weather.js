
// Rain and snow, and the bolt itself. Falling things live in two places at once: a box of air just in front of the eye,
// for depth, and a thin wedge around the beam, because that is where the light finds them.
import * as THREE from 'three';
import { clamp01, rng } from '../core/math.js';
import { LIGHT_GLSL } from './lighting.glsl.js';

const FALL_VERT = /* glsl */ `
${LIGHT_GLSL}
uniform vec4 uFall;        // 0 rain or 1 snow, share that falls around the beam, amount, height of the picture in pixels
uniform vec3 uEyeAhead;    // middle of the box of air before the eye
varying vec3 vLight;
varying vec2 vQ;
vec4 dice(float n) { return fract(sin(vec4(n * 12.9898, n * 78.233, n * 39.425, n * 93.989) + 4.17) * vec4(43758.5453, 24634.6345, 56445.2345, 37842.1234)); }
void main() {
  float snow = uFall.x;
  vec4 h = dice(float(gl_InstanceID) + 1.0);
  vec2 blow = uWind.xy * (uWind.z + uWind.w * 0.7);
  vec3 v = mix(vec3(blow.x * 17.0, -44.0, -blow.y * 17.0), vec3(blow.x * 7.0, -3.4 - 1.6 * h.y, -blow.y * 7.0), snow);
  float t = uTime + h.w * 60.0;
  vec3 wander = snow * vec3(sin(t * 0.7 + h.x * 40.0), 0.3 * sin(t * 1.3 + h.z * 30.0), cos(t * 0.6 + h.y * 50.0)) * 0.9;
  vec3 wp, p;
  float bright;
  if (h.w < uFall.y) {
    // Around the beam: each falls at a bearing of its own and is only moved on when the beam has left it behind.
    float phi = fract(h.z * 7.31) * 0.17, bearing = atan(uBeam.x, uBeam.y);
    phi += floor((bearing - phi) / 0.17 + 0.5) * 0.17;
    float r = 4.0 + (uPool.w - 2.0) * pow(h.x, 0.72), axis = LAMP_H * (1.0 - r / uPool.w), tall = 9.0 + 13.0 * r / uPool.w;
    float y = axis + (fract(h.y * 3.7 + v.y * uTime / tall * 0.6) - 0.5) * tall;
    p = vec3(sin(phi) * r, y, -cos(phi) * r) + wander;
    wp = p - vec3(0.0, bendDrop(uPool.xy) * r / max(length(uPool.xy), 1.0), 0.0);   // along the beam, which is straight (see beam.js)
    vec2 s = lampShape(p);
    bright = p.y < 0.2 ? 0.0 : (s.y * 1.25 + s.x * 0.5) * uLampI.z * lampClear(p, 1.0) * mix(1.5, 1.15, snow);
  } else {
    vec3 box = vec3(96.0, 62.0, 96.0);
    p = h.xyz * box + v * uTime * (0.86 + 0.28 * h.w) + wander;
    wp = uEyeAhead + (fract((p - uEyeAhead) / box) - 0.5) * box;
    p = wp;
    bright = 0.0;
  }
  vec4 a = viewMatrix * vec4(wp, 1.0);
  float d = max(-a.z, 0.5), unit = uFall.w * 0.5 * projectionMatrix[1][1] / d;   // pixels per world unit there
  float near = smoothstep(3.0, 14.0, d);
  float soft = h.w < uFall.y ? 0.0 : near * mix(0.60, 0.62, snow);
  vec3 sky = uAmbUp * 1.5 + uMoonCol * 0.5 + uHazeCol * 0.35 + vec3(0.7, 0.93, 0.88) * uFlash.w * 0.8;
  if (snow > 0.5) {
    // One right before the eye would be a big soft disc, and a few of those look like dirt on a lens: none grows past a point.
    float size = 0.09 + 0.13 * h.y * h.y, px = size * unit;
    float most = uFall.w * 0.0075, grow = max(1.0 / (1.0 + px / most), 1.05 / px);
    a.xy += position.xy * size * grow;
    vLight = (sky * soft * 1.3 + uLampCol * bright) / max(1.0, grow * grow);
    gl_Position = projectionMatrix * a;
  } else {
    bool lit = h.w < uFall.y;                      // in the beam a drop is a fine bright thread, not a bead
    vec4 b = viewMatrix * vec4(wp - v * (lit ? 0.085 : 0.034), 1.0);
    vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;
    vec2 along = normalize((cb.xy / cb.w - ca.xy / ca.w) * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0) + 1e-6);
    vec4 c = position.y > 0.0 ? cb : ca;
    float wide = max(lit ? 0.62 : 1.0, 0.020 * unit);
    vec2 side = vec2(-along.y * projectionMatrix[0][0] / projectionMatrix[1][1], along.x) * position.x * wide * 2.0 / uFall.w;
    c.xy += side * c.w;
    vLight = sky * soft * 0.34 + uLampCol * bright * 0.24;
    gl_Position = c;
  }
  if (float(gl_InstanceID) >= uFall.z) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vQ = position.xy;
}`;
const FALL_FRAG = /* glsl */ `
uniform vec4 uFall;
varying vec3 vLight;
varying vec2 vQ;
void main() {
  float a = uFall.x > 0.5 ? smoothstep(1.0, 0.25, length(vQ)) : max(0.0, 1.0 - vQ.x * vQ.x) * smoothstep(1.0, -0.6, vQ.y);
  gl_FragColor = vec4(vLight * a, 0.0);
}`;

// The bolt: a few hundred corners of a jagged line, each knowing its neighbour, so that it can face the eye.
const BOLT_VERT = /* glsl */ `
${LIGHT_GLSL}
attribute vec3 aNext;
attribute vec2 aSide;       // which edge, thickness
uniform vec2 uBolt;         // brightness, height of the picture in pixels
varying vec2 vEdge;         // across the ribbon, thickness
void main() {
  vec3 a = position, b = aNext;
  vec4 ca = projectionMatrix * viewMatrix * vec4(bendWorld(a), 1.0), cb = projectionMatrix * viewMatrix * vec4(bendWorld(b), 1.0);
  vec2 d = normalize((cb.xy / cb.w - ca.xy / ca.w) * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0) + 1e-6);
  // Never thinner than a few soft pixels, or the side branches would come out as dashes; a thin one is dimmer instead.
  float wide = aSide.y > 0.0 ? max(3.4 / uBolt.y, aSide.y * 0.0085) : 0.0;
  ca.xy += vec2(-d.y * projectionMatrix[0][0] / projectionMatrix[1][1], d.x) * aSide.x * wide * ca.w;
  vEdge = aSide;
  gl_Position = ca;
}`;
const BOLT_FRAG = /* glsl */ `
#define sat(x) clamp(x, 0.0, 1.0)
uniform vec2 uBolt;
varying vec2 vEdge;
// At the edge of a thin shape the hardware may ask for a point just outside it, where a falling-off has gone below nothing.
void main() {
  float c = max(0.0, 1.0 - vEdge.x * vEdge.x), core = c * c * c;
  gl_FragColor = vec4(mix(vec3(0.45, 0.80, 0.74), vec3(1.0), core) * core * uBolt.x * sat(0.30 + 0.70 * vEdge.y), 0.0);
}`;
const BOLT_POINTS = 120;

export function createWeather(rig, scene) {
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const ahead = { value: new THREE.Vector3() }, most = { rain: 1600, snow: 1200 };
  const falls = ['rain', 'snow'].map((kind, i) => {
    const material = new THREE.ShaderMaterial({
      name: kind, vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, uniforms: { ...rig.uniforms, uEyeAhead: ahead, uFall: { value: new THREE.Vector4(i, 0.4, 0, 540) } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    const mesh = new THREE.Mesh(quad, material);
    mesh.frustumCulled = false; mesh.renderOrder = 45; mesh.visible = false; mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return { kind, mesh, material };
  });

  const at = new Float32Array(BOLT_POINTS * 6), next = new Float32Array(BOLT_POINTS * 6), side = new Float32Array(BOLT_POINTS * 4), index = [];
  const boltGeometry = new THREE.BufferGeometry();
  boltGeometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  boltGeometry.setAttribute('aNext', new THREE.BufferAttribute(next, 3));
  boltGeometry.setAttribute('aSide', new THREE.BufferAttribute(side, 2));
  for (let i = 0; i < BOLT_POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  boltGeometry.setIndex(index);
  const boltMaterial = new THREE.ShaderMaterial({
    name: 'bolt', vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, uniforms: { ...rig.uniforms, uBolt: { value: new THREE.Vector2(0, 540) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const bolt = new THREE.Mesh(boltGeometry, boltMaterial);
  bolt.frustumCulled = false; bolt.renderOrder = 20; bolt.visible = false; bolt.matrixAutoUpdate = false;
  scene.add(bolt);
  let age = 9, power = 0, strikes = 0;

  // One main channel down to the sea and a few that give up on the way.
  function draw(x, y) {
    const r = rng(1899 + ++strikes * 77);
    let n = 0;
    const channel = (px, ph, py, toX, toH, toY, steps, thick, wild) => {
      const first = n;
      for (let i = 0; i <= steps && n < BOLT_POINTS; i++, n++) {
        const k = i / steps, w = wild * Math.sin(Math.PI * Math.min(1, k * 1.1 + 0.05));
        const a = [px + (toX - px) * k + r.range(-w, w), ph + (toH - ph) * k + (i && i < steps ? r.range(-1.5, 1.5) : 0), -(py + (toY - py) * k + r.range(-w, w) * 0.5)];
        for (const e of [0, 1]) {
          at.set(a, n * 6 + e * 3);
          side[n * 4 + e * 2] = e ? 1 : -1;
          side[n * 4 + e * 2 + 1] = i === steps ? 0 : thick * (1 - 0.55 * k) * (i ? 1 : 0); // zero at both ends hides the joins between channels
        }
      }
      for (let i = first; i < n; i++) { const j = Math.min(i + 1, n - 1), s = j === i ? Math.max(first, i - 1) : i, e = j === i ? i : j; for (const k of [0, 1]) for (let c = 0; c < 3; c++) next[i * 6 + k * 3 + c] = at[i * 6 + c] + (at[e * 6 + c] - at[s * 6 + c]); }
    };
    const top = 132, tx = x + r.range(-34, 34), ty = y + r.range(8, 30);
    channel(tx, top, ty, x, 0, y, 34, 1, 5.5);
    for (let b = 0; b < 4 && n < BOLT_POINTS - 20; b++) {
      const k = r.range(0.2, 0.7), i = Math.floor(k * 34) * 6, sx = at[i], sh = at[i + 1], sy = -at[i + 2];
      channel(sx, sh, sy, sx + r.range(-46, 46), sh - r.range(18, 44), sy + r.range(-6, 14), 15, 0.5, 4);
    }
    boltGeometry.setDrawRange(0, Math.max(0, n - 1) * 6);
    for (const name of ['position', 'aNext', 'aSide']) boltGeometry.attributes[name].needsUpdate = true;
  }

  return {
    setQuality(flakes) { most.rain = flakes; most.snow = Math.round(flakes * 0.8); quad.instanceCount = flakes; },
    strike(ev, calm) {
      const u = rig.uniforms.uFlash.value, l = Math.hypot(ev.x, 90, ev.y) || 1;
      u.x = ev.x / l; u.y = 90 / l; u.z = -ev.y / l;
      if (calm) return;
      draw(ev.x, Math.max(ev.y, 120));
      age = 0; power = 0.6 + 0.4 * (ev.power ?? 1);
    },
    update(state, dt, ctx) {
      const w = state.weather, amount = { rain: clamp01(w.rain || 0), snow: clamp01(w.snow || 0) }, cam = ctx.camera;
      ahead.value.set(0, 0, -46).applyMatrix4(cam.matrixWorld);
      for (const f of falls) {
        const k = amount[f.kind] * (1 - 0.35 * ctx.daylight), n = Math.round(most[f.kind] * Math.min(1, 0.12 + k));
        f.mesh.visible = k > 0.02;
        f.material.uniforms.uFall.value.set(f.kind === 'snow' ? 1 : 0, (f.kind === 'snow' ? 0.26 : 0.42) * (1 - ctx.daylight), n, ctx.height);
      }
      age += dt;
      // Two or three strokes down the same channel.
      const glow = age < 0.42 ? power * (Math.exp(-age * 16) + 0.75 * Math.exp(-((age - 0.13) ** 2) * 900) + 0.5 * Math.exp(-((age - 0.24) ** 2) * 700)) : 0;
      bolt.visible = glow > 0.01;
      boltMaterial.uniforms.uBolt.value.set(glow * 9, ctx.height);
    },
    dispose() { quad.dispose(); boltGeometry.dispose(); boltMaterial.dispose(); for (const f of falls) f.material.dispose(); },
  };
}
