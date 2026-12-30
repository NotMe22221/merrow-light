// The moving map: one top-down picture of the chart, redrawn from nothing every frame.
//   R  shape of the glow (1 on the line the lamp drew, 0 at its edge)
//   G  the same times the life left in it
//   B  foam: wakes, and anything else that churns the water
//   A  shadows that lit ships throw away from the lamp
// Every mark is a soft capsule between two points, all in one instanced draw, combined with MAX so that overlapping
// strokes never add up into a glare. The ocean shader turns this map into milk, foam and shadow.
import * as THREE from 'three';
import { LAMP_H, MAP } from '../core/const.js';
import { clamp, clamp01, smoothstep } from '../core/math.js';
import { drawnScale } from './fleet.js';

const MAX_MARKS = 2600;
const GLOW = 0, WAKE = 1, SHADOW = 2, CHURN = 3;

const VERT = /* glsl */ `
attribute vec4 aSeg;    // two ends, sim space
attribute vec4 aInk;    // value at each end, half width at each end
attribute float aKind;
uniform vec3 uMap;      // centre, 1 / half
varying vec2 vQ;
varying float vKind;
varying vec4 vSeg, vInk;
void main() {
  vec2 a = aSeg.xy, b = aSeg.zw, d = b - a;
  float l = length(d), w = max(aInk.z, aInk.w);
  vec2 u = l > 1e-4 ? d / l : vec2(0.0, 1.0), v = vec2(-u.y, u.x);
  vec2 p = mix(a - u * w, b + u * w, position.x) + v * position.y * w;
  vQ = p; vSeg = aSeg; vInk = aInk; vKind = aKind;
  gl_Position = vec4((p - uMap.xy) * uMap.z, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
varying vec2 vQ;
varying float vKind;
varying vec4 vSeg, vInk;
void main() {
  vec2 a = vSeg.xy, d = vSeg.zw - a;
  float k = clamp(dot(vQ - a, d) / max(dot(d, d), 1e-5), 0.0, 1.0);
  float w = mix(vInk.z, vInk.w, k), v = mix(vInk.x, vInk.y, k);
  float s = distance(vQ, a + d * k) / w;
  if (s >= 1.0) discard;
  vec4 c = vec4(0.0);
  if (vKind < 0.5) {
    float shape = 1.0 - s * s * (3.0 - 2.0 * s);
    c.r = shape; c.g = shape * v;
  } else if (vKind < 1.5) {
    // A wake: churned water down the middle, and two crests spreading from the quarters.
    float mid = exp(-s * s * 9.0), arm = exp(-(s - 0.78) * (s - 0.78) * 60.0);
    c.b = v * max(mid * (0.35 + 0.65 * v), arm * 0.62);
  } else if (vKind < 2.5) {
    c.a = v * (1.0 - smoothstep(0.55, 1.0, s));
  } else {
    c.b = v * (1.0 - smoothstep(0.3, 1.0, s));
  }
  gl_FragColor = c;
}`;

export function createSeaMap(rig, renderer) {
  const seg = new Float32Array(MAX_MARKS * 4), ink = new Float32Array(MAX_MARKS * 4), kind = new Float32Array(MAX_MARKS);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const aSeg = new THREE.InstancedBufferAttribute(seg, 4).setUsage(THREE.DynamicDrawUsage);
  const aInk = new THREE.InstancedBufferAttribute(ink, 4).setUsage(THREE.DynamicDrawUsage);
  const aKind = new THREE.InstancedBufferAttribute(kind, 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aSeg', aSeg); g.setAttribute('aInk', aInk); g.setAttribute('aKind', aKind);
  const material = new THREE.ShaderMaterial({
    name: 'seamap', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: new THREE.Vector3(MAP.cx, MAP.cy, 1 / MAP.half) } },
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(g, material), scene = new THREE.Scene(), camera = new THREE.Camera();
  mesh.frustumCulled = false;
  scene.add(mesh);
  let target = null, n = 0;

  function mark(k, x0, y0, x1, y1, v0, v1, w0, w1) {
    if (n >= MAX_MARKS) return;
    const o = n * 4;
    seg[o] = x0; seg[o + 1] = y0; seg[o + 2] = x1; seg[o + 3] = y1;
    ink[o] = v0; ink[o + 1] = v1; ink[o + 2] = w0; ink[o + 3] = w1;
    kind[n++] = k;
  }

  // Fresh light is bright and tight; it spreads and thins as it dies, and the last second goes quickly.
  const lifeOf = (age) => clamp01(1 - age) ** 0.85 * smoothstep(0, 0.07, 1 - age);

  function glow(state, spread) {
    const life = state.glowLife || 14, R = state.lamp.radius * 1.16;
    for (const s of state.strokes) {
      const p = s.pts, m = p.length;
      if (!m) continue;
      const far = m > 300 ? 2 : 1; // very long strokes are drawn at half the density
      let a = p[0], la = lifeOf((state.t - a.t) / life);
      if (m === 1) mark(GLOW, a.x, a.y, a.x, a.y, la, la, R, R);
      for (let i = far; i < m + far - 1; i += far) {
        const b = p[Math.min(i, m - 1)], ab = clamp01((state.t - b.t) / life), lb = lifeOf(ab);
        const w = R * (0.94 + spread * ab);
        if (la > 0.002 || lb > 0.002) mark(GLOW, a.x, a.y, b.x, b.y, la, lb, w, w);
        a = b; la = lb;
      }
    }
  }

  function wakes(state, foamOf) {
    for (const s of state.ships) {
      const p = s.wake;
      if (!p || p.length < 2 || s.ghost) continue;
      const power = foamOf(s), hx = Math.sin(s.heading), hy = Math.cos(s.heading), big = drawnScale(s.kind), len = s.len * big, beam = s.beam * big;
      if (power < 0.01) continue;
      const sx = s.x - hx * len * 0.42, sy = s.y - hy * len * 0.42;
      let bx = sx, by = sy, bt = state.t;
      const run = clamp01(s.speed / 5);
      for (let i = p.length - 1; i >= 0; i--) {
        const a = p[i], age = state.t - a.t, t0 = clamp01(age / 9), t1 = clamp01((state.t - bt) / 9);
        if (t1 >= 1) break;
        mark(WAKE, a.x, a.y, bx, by, power * run * (1 - t0) ** 1.6, power * run * (1 - t1) ** 1.6, beam * (0.5 + 1.7 * t0), beam * (0.5 + 1.7 * t1));
        bx = a.x; by = a.y; bt = a.t;
      }
      // A thin collar of wash that separates every hull from the dark, the bow wave, and white water under the counter.
      mark(CHURN, s.x + hx * len * 0.33, s.y + hy * len * 0.33, s.x - hx * len * 0.36, s.y - hy * len * 0.36, power * 0.42, power * 0.42, beam * 0.86, beam * 0.86);
      mark(CHURN, sx, sy, sx - hx * beam * 0.5, sy - hy * beam * 0.5, power * run * 0.95, power * run * 0.5, beam * 0.5, beam * 0.62);
      mark(CHURN, s.x + hx * len * 0.47, s.y + hy * len * 0.47, s.x + hx * len * 0.18, s.y + hy * len * 0.18, power * run * 0.75, 0, beam * 0.62, beam * 0.86);
    }
  }

  // Ships in the light throw shadows straight away from the tower: a dark hull, and the longer, softer sails.
  function shadows(state) {
    const L = state.lamp;
    for (const s of state.ships) {
      if (s.lit < 0.02 && Math.abs(L.bearing - Math.atan2(s.x, s.y)) > 0.25) continue;
      const r = Math.hypot(s.x, s.y);
      if (r < 6 || s.fade < 0.1 || s.ghost) continue;
      const ux = s.x / r, uy = s.y / r;
      const big = drawnScale(s.kind), rel = s.heading - Math.atan2(s.x, s.y);
      const side = (Math.abs(Math.sin(rel)) * s.len * 0.46 + Math.abs(Math.cos(rel)) * s.beam * 0.5) * big;
      const solid = clamp01(1 - s.sink * 1.4) * s.fade;
      const reach = (h) => clamp((r * h) / (LAMP_H - h), 1, 60);
      const hull = reach(s.beam * 0.62 * big), sail = reach(Math.min(20, s.mast * 0.8 * big));
      mark(SHADOW, s.x + ux * side * 0.2, s.y + uy * side * 0.2, s.x + ux * hull, s.y + uy * hull, solid, solid * 0.75, side, side * 0.92);
      mark(SHADOW, s.x + ux * hull * 0.7, s.y + uy * hull * 0.7, s.x + ux * sail, s.y + uy * sail, solid * 0.72, 0, side * 0.62, side * 0.5);
    }
  }

  return {
    scene,
    get texture() { return target?.texture; },
    setSize(size) {
      if (target?.width === size) return;
      target?.dispose();
      target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
      target.texture.name = 'seamap';
      rig.uniforms.uSeaMap.value = target.texture;
      rig.uniforms.uMapRect.value.w = 1;
    },
    // extra(mark): lets the effects and the creature churn the water too.
    render(state, foamOf, extra) {
      n = 0;
      glow(state, 0.42); wakes(state, foamOf); shadows(state);
      extra?.((x0, y0, x1, y1, v0, v1, w0, w1) => mark(CHURN, x0, y0, x1, y1, v0, v1, w0, w1));
      g.instanceCount = n;
      for (const a of [aSeg, aInk]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
      aKind.clearUpdateRanges(); aKind.addUpdateRange(0, n); aKind.needsUpdate = true;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      if (n) renderer.render(scene, camera);
    },
    get marks() { return n; },
    dispose() { target?.dispose(); g.dispose(); material.dispose(); },
  };
}
