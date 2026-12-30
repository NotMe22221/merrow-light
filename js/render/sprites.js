// Every soft or shining thing that always faces the eye: lanterns and their reflections, the lens, spray, smoke,
// sparks, falling flares. One instanced draw; colours are premultiplied, so alpha 0 adds light and alpha 1 covers.
//
//   sprites.begin();
//   sprites.add(KIND.glow, x, height, y, size, r, g, b);          // sim x and y, world size
//   sprites.puff(x, height, y, size, r, g, b, alpha, turn);       // smoke and spray
//   sprites.end();
import * as THREE from 'three';
import { LIGHT_GLSL } from './lighting.glsl.js';

export const KIND = { glow: 0, star: 1, streak: 2, puff: 3, spark: 4, fire: 5 };

const VERT = /* glsl */ `
${LIGHT_GLSL}
attribute vec4 aAt;      // flat render position, kind
attribute vec4 aShape;   // half width, half height, least size in pixels, turn
attribute vec4 aColor;   // light added, share of the background covered
uniform vec2 uView;      // height of the picture in pixels, depth nudge
varying vec2 vQ;
varying vec4 vColor;
varying float vKind, vSeed;
varying vec3 vWorld;
void main() {
  vec3 wp = bendWorld(aAt.xyz);
  vec4 v = viewMatrix * vec4(wp, 1.0);
  float px = uView.x * 0.5 * projectionMatrix[1][1] / max(-v.z, 1.0);   // pixels per world unit here
  vec2 size = aShape.xy;
  float grow = max(1.0, aShape.z / max(max(size.x, size.y) * px, 1e-3));
  size *= grow;
  float c = cos(aShape.w), s = sin(aShape.w);
  vec2 q = position.xy;
  vec2 o = mat2(c, s, -s, c) * (q * size);
  v.xyz += vec3(o, 0.0);
  v.xyz *= 1.0 - min(0.02, uView.y * max(size.x, size.y) / max(-v.z, 1.0));  // a little nearer, so models do not cut it
  gl_Position = projectionMatrix * v;
  vQ = q; vColor = aColor; vKind = aAt.w; vSeed = fract(aShape.w * 7.31); vWorld = wp;
  if (grow > 1.0 && aAt.w < 1.5) vColor.rgb /= sqrt(grow);
}`;

const FRAG = /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec4 vColor;
varying float vKind, vSeed;
varying vec3 vWorld;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  float a = 0.0; vec3 col = vColor.rgb; float edge = 1.0 - r;
  if (vKind < 0.5) a = edge * edge * (0.25 + 0.75 * edge * edge);
  else if (vKind < 1.5) a = smoothstep(0.42, 0.12, r) + 0.42 * exp(-r * r * 9.0) * edge;
  else if (vKind < 2.5) {
    // A light's reflection, torn sideways by the waves.
    float tear = texture2D(uNoise, vec2(vSeed * 5.0, vQ.y * 0.55 - uTime * 0.11)).r - 0.5;
    float x = vQ.x + tear * 1.3 * (0.4 - vQ.y);
    float cut = smoothstep(0.30, 0.62, texture2D(uNoise, vec2(vQ.x * 0.05 + vSeed, vQ.y * 0.9 - uTime * 0.17)).r);
    a = exp(-x * x * 7.0) * smoothstep(-1.0, -0.2, vQ.y) * smoothstep(1.0, 0.7, vQ.y) * (0.25 + cut);
  } else if (vKind < 3.5) {
    float n = texture2D(uNoise, vQ * 0.17 + vSeed * 3.7).r;
    a = smoothstep(0.0, 0.75, edge + (n - 0.5) * 0.9 * r);
  } else if (vKind < 4.5) a = smoothstep(1.0, 0.0, r);
  else {
    // A small fire: tongues that climb and pinch.
    float up = vQ.y * 0.5 + 0.5;
    float n = texture2D(uNoise, vec2(vQ.x * 0.22 + vSeed, up * 0.24 - uTime * 0.9)).r;
    float w = (0.62 - 0.55 * up) * (0.6 + 0.9 * n);
    a = smoothstep(w, w * 0.25, abs(vQ.x + (n - 0.5) * 0.5 * up)) * smoothstep(1.0, 0.55, up) * smoothstep(0.0, 0.08, up);
    col = mix(col, col * vec3(1.0, 0.34, 0.12), smoothstep(0.15, 0.85, up));
  }
  vec3 c = col * a;
  float cover = vColor.a * a;
  if (cover > 0.0) c = applyHaze(c / max(cover, 1e-3), vWorld) * cover;
  gl_FragColor = vec4(c, cover);
}`;

export function createSprites(rig, max = 2000) {
  const at = new Float32Array(max * 4), shape = new Float32Array(max * 4), color = new Float32Array(max * 4);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const attrs = [at, shape, color].map((a) => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
  ['aAt', 'aShape', 'aColor'].forEach((name, i) => g.setAttribute(name, attrs[i]));
  const material = new THREE.ShaderMaterial({
    name: 'sprites', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...rig.uniforms, uView: { value: new THREE.Vector2(540, 1.6) } },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  let n = 0;

  const api = {
    mesh,
    begin(pixelHeight) { n = 0; material.uniforms.uView.value.x = pixelHeight; },
    write(kind, x, h, y, w, tall, least, turn, r, gr, b, a) {
      if (n >= max) return;
      const o = n++ * 4;
      at[o] = x; at[o + 1] = h; at[o + 2] = -y; at[o + 3] = kind;
      shape[o] = w; shape[o + 1] = tall; shape[o + 2] = least; shape[o + 3] = turn;
      color[o] = r; color[o + 1] = gr; color[o + 2] = b; color[o + 3] = a;
    },
    add(kind, x, h, y, size, r, gr, b, least = 0) { api.write(kind, x, h, y, size, size, least, 0, r, gr, b, 0); },
    puff(x, h, y, size, r, gr, b, a, turn) { api.write(KIND.puff, x, h, y, size, size, 0, turn, r, gr, b, a); },
    end() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    },
    get count() { return n; },
    dispose() { g.dispose(); material.dispose(); },
  };
  return api;
}
