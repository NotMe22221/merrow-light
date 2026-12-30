// The beam, the one thing everybody sees first: a hard white core that runs from the lens all the way to the water, in a
// wide soft body of lit air. It is a ribbon that always turns its face to the eye; the lamp-shadow table cuts it where a
// stack stands in the way. A second, faint one goes out behind.
//
// It covers a little of what lies behind it as well as adding light. Cream light merely added to green water turns tan.
import * as THREE from 'three';
import { LIGHT_GLSL, MAX_BANKS } from './lighting.glsl.js';

const VERT = /* glsl */ `
${LIGHT_GLSL}
attribute float aBack;             // 0 the beam, 1 its faint counterpart behind the tower
uniform vec4 uEnd;                 // flat render position where the light lands, w = half width there
uniform vec4 uAir;                 // fog, falling water or snow, fatness, height of the picture in pixels
varying vec3 vFlat, vWorld;
varying vec4 vRun;                 // units from the lens, units across, half width of the body, half width of the core
varying float vBack, vLength, vThrough;
void main() {
  float t = position.x;
  vec3 a = vec3(0.0, LAMP_H, 0.0), b = uEnd.xyz;
  if (aBack > 0.5) { vec2 d = -normalize(b.xz); b = vec3(d.x * 78.0, LAMP_H + 1.5, d.y * 78.0); }
  float len = distance(a, b);
  // The sea curves away under the light, but light does not bend: a straight line between the two bent ends. Shadows and
  // banks go by the flat place 'p'.
  vec3 from = bendWorld(a), upon = bendWorld(b), p = mix(a, b, t);
  float body = mix(1.5, aBack > 0.5 ? 5.5 : uEnd.w, pow(t, 0.88)) * uAir.z;
  vec3 wp = mix(from, upon, t), dir = normalize(upon - from), to = cameraPosition - wp, eye = normalize(to);
  // Never thinner than a line the eye can follow, however far away or small the screen.
  float unit = 2.0 * length(to) / (uAir.w * projectionMatrix[1][1]);
  float core = max(mix(0.34, 0.95, t) * mix(0.72, 1.0, uBeam.z), 0.95 * unit);
  body = max(body, core * 2.2);
  vec3 side = cross(dir, eye);
  float s = max(length(side), 0.05);
  side /= s;
  float wide = body * 1.75;
  vec3 off = side * position.y * wide;
  vFlat = p + off; vWorld = wp + off;
  vRun = vec4(t * len, position.y * wide, body, core);
  vBack = aBack; vLength = len; vThrough = 1.0 / s;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const FRAG = /* glsl */ `
${LIGHT_GLSL}
uniform vec4 uAir;
varying vec3 vFlat, vWorld;
varying vec4 vRun;
varying float vBack, vLength, vThrough;
void main() {
  float d = vRun.x, x = vRun.y, burn = uBeam.z, t = d / vLength;
  // It narrows as it lands. Seen from behind, the last units shrink to nothing, so there it starts sooner, or the end would look sawn off.
  float last = clamp(5.0 * vThrough, 11.0, 0.45 * vLength + 1.0);
  float s = x / (vRun.z * (1.0 - 0.62 * smoothstep(vLength - last, vLength, d))), core = exp(-x * x / (vRun.w * vRun.w)), body = exp(-s * s * 2.6);
  // Air is never even: slow vapour, and the faint ribs that the prisms throw.
  vec2 xz = vFlat.xz, blow = uTime * vec2(uWind.x, -uWind.y);
  float vapour = texture2D(uNoise, xz * 0.017 - blow * 0.010).r * 0.6 + texture2D(uNoise, xz * 0.052 + uTime * 0.012).r * 0.4;
  float rib = texture2D(uNoise, vec2(s * 0.13 + 0.5 + uTime * 0.004, t * 0.05 + 0.13)).r;
  float thick = uAir.x;
  for (int i = 0; i < ${MAX_BANKS}; i++) {
    if (i >= uBankN) break;
    vec2 k = (xz - uBank[i].xy) / uBank[i].z;
    thick += uBank[i].w * exp(-dot(k, k) * 2.2 - max(vFlat.y, 0.0) * 0.08);
  }
  float air = (0.78 + 0.44 * rib) * mix(1.0, 0.45 + 1.15 * vapour, min(1.0, 0.25 + thick)) * (1.0 + 1.25 * thick + 0.55 * uAir.y);
  // Brightest leaving the lens. In thick air it spends itself on the way, but some of it always arrives.
  float near = 1.0 + 0.85 * exp(-d * 0.055), spent = mix(1.0, 0.52 + 0.48 * exp(-t * 2.2), min(1.0, thick));
  // It goes right down into the pool, and the pool takes over there: the soft part first, or its end would show as a cut.
  float land = smoothstep(vLength - 0.45 * last, vLength, d) * (1.0 - vBack);
  float I = (core * mix(0.40, 2.35, burn) * (1.0 - vBack) + body * (1.0 - land) * mix(0.120, 0.60, burn) * air * mix(1.0, min(vThrough, 2.2), 0.35)) * near * spent;
  I *= 1.0 - 0.45 * land;
  if (vBack > 0.5) I *= 0.075 * (1.0 - smoothstep(0.05, 1.0, t));
  else I *= lampClear(vec3(vFlat.x, max(vFlat.y, 0.0), vFlat.z), 1.2);
  // Motes: dust, salt, a flake turning over.
  vec2 m = vec2(d * 0.115 - uTime * 0.006, x * 0.115 + uTime * 0.004);
  float mote = texture2D(uNoise, m).a * texture2D(uNoise, m * 1.31 + vec2(uTime * 0.007, 0.4)).a;
  I += smoothstep(0.16, 0.6, mote) * body * mix(0.10, 0.55, burn) * (1.0 - vBack);
  I *= uLampI.z;
  vec3 white = mix(vec3(0.95, 1.0, 0.88), uLampCol, smoothstep(0.30, 1.30, I));      // the thin edge stays cool, or it would go brown on green water
  gl_FragColor = vec4(white * I, 0.72 * (1.0 - exp(-I * 1.5)));
}`;

export function createBeam(rig) {
  const N = 30, pos = [], idx = [], across = [-1, -0.5, -0.2, 0, 0.2, 0.5, 1], M = across.length;
  for (let i = 0; i <= N; i++) for (const s of across) pos.push(i / N, s, 0);
  for (let i = 0; i < N; i++) for (let k = 0; k < M - 1; k++) { const a = i * M + k; idx.push(a, a + 1, a + M + 1, a, a + M + 1, a + M); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aBack', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1));
  g.setIndex(idx);
  g.instanceCount = 2;
  const uniforms = { ...rig.uniforms, uEnd: { value: new THREE.Vector4(0, 0, -80, 6) }, uAir: { value: new THREE.Vector4(0, 0, 1, 540) } };
  const material = new THREE.ShaderMaterial({
    name: 'beam', uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  return {
    mesh,
    update(state, landing, pixelHeight) {
      const w = state.weather, L = state.lamp, fog = w.fog || 0, wet = Math.max(w.rain || 0, (w.snow || 0) * 0.7);
      uniforms.uEnd.value.set(landing.x, landing.h, -landing.y, L.radius * (0.60 + 0.26 * L.burn));
      uniforms.uAir.value.set(fog, wet, 1 + 0.55 * fog + 0.15 * wet, pixelHeight);
      mesh.visible = rig.uniforms.uLampI.value.z > 0.002;
    },
    dispose() { g.dispose(); material.dispose(); },
  };
}
