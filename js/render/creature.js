// The Merrow. One long body, modelled straight and bent along the path its head has swum. It is drawn twice: from above
// into a small picture that the ocean shader looks at through moving water, and again as itself for whatever breaks the
// surface. It has eleven fins on its back, a great many barnacles, and a kind face.
import * as THREE from 'three';
import { clamp01, damp, hash2, lerp, smoothstep } from '../core/math.js';
import { waveHeight } from '../core/waves.js';
import { LIGHT_GLSL } from './lighting.glsl.js';

const SEGS = 20, LINK = 3.4, SPAN = 82;        // SPAN: width in world units of the picture from above
const DEEP = 11;                               // how far down depth 1 is

// --- The model, lying straight: x to its right, y up, z from the nose toward the tail ---------------------------------
// distance from the nose, half width, height of the back, depth of the belly
const BODY = [
  [-0.2, 0.15, 0.05, 0.1], [0.3, 1.25, 0.42, 0.5], [1.2, 2.1, 0.82, 0.9], [2.4, 2.62, 1.12, 1.2], [3.8, 2.82, 1.34, 1.4], [5.6, 2.66, 1.42, 1.6],
  [8, 2.3, 1.3, 1.6], [11, 2.5, 1.45, 1.8], [14, 2.86, 1.66, 2.0], [18, 3.05, 1.76, 2.1], [23, 2.98, 1.7, 2.0], [28, 2.78, 1.56, 1.8],
  [33, 2.5, 1.4, 1.6], [38, 2.18, 1.24, 1.4], [43, 1.84, 1.08, 1.2], [48, 1.5, 0.92, 1.0], [53, 1.16, 0.76, 0.8], [58, 0.82, 0.6, 0.6], [62, 0.55, 0.46, 0.45], [66, 0.32, 0.3, 0.3], [68, 0.05, 0.1, 0.1],
];
const FINS = 11;

function profile(z, k) {
  for (let i = 1; i < BODY.length; i++) if (z <= BODY[i][0]) return lerp(BODY[i - 1][k], BODY[i][k], smoothstep(0, 1, (z - BODY[i - 1][0]) / (BODY[i][0] - BODY[i - 1][0])) * 0.6 + 0.4 * (z - BODY[i - 1][0]) / (BODY[i][0] - BODY[i - 1][0]));
  return 0;
}

function buildBody() {
  const pos = [], part = [], idx = [];
  const add = (x, y, z, p) => { pos.push(x, y, z); part.push(p); return pos.length / 3 - 1; };
  // The trunk
  const around = 14, rows = 66;
  for (let j = 0; j <= rows; j++) {
    const u = j / rows, z = lerp(BODY[0][0], BODY[BODY.length - 1][0], u < 0.25 ? u * 0.62 : 0.155 + (u - 0.25) * 1.1267);
    const w = profile(z, 1), top = profile(z, 2), low = profile(z, 3);
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      // Broad in the back, with a soft keel down the middle.
      const y = c > 0 ? top * Math.pow(c, 0.8) + 0.16 * Math.exp(-s * s * 30) * Math.min(1, w) : low * c;
      add(w * Math.sign(s) * Math.pow(Math.abs(s), 0.86), y, z, 0);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const a = j * around + i, b = j * around + ((i + 1) % around), c = a + around, d = b + around;
    idx.push(a, b, d, a, d, c);
  }
  // A blade: two faces, given as root and tip lines. part 1 dorsal, 2 swimming fins.
  const blade = (rows2, p) => {
    for (const flip of [0, 1]) {
      const first = pos.length / 3;
      for (const [a, b] of rows2) { add(...a, p); add(...b, p); }
      for (let i = 0; i < rows2.length - 1; i++) {
        const a = first + i * 2, b = a + 1, c = a + 2, d = a + 3;
        if (flip) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
      }
    }
  };
  for (let n = 0; n < FINS; n++) {
    const u = n / (FINS - 1), z = 13 + 46 * u, tall = (1.25 + 1.75 * Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.8))) * (0.88 + 0.24 * hash2(n, 3)), wide = lerp(2.9, 1.5, u), foot = profile(z, 2) - 0.25;
    const line = [];
    for (let i = 0; i <= 5; i++) {
      const k = i / 5, worn = n % 4 === 2 && i === 3 ? 0.72 : 1; // old tears
      line.push([[0, foot, z + (k - 0.5) * wide], [0.05 * Math.sin(n * 2.1), foot + tall * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.86)), 0.75) * worn, z + (k - 0.5) * wide * 0.72 + tall * 0.42 * k + 0.35]]);
    }
    blade(line, 1);
  }
  const wing = (root, z, span, chord, sweep) => {
    for (const side of [-1, 1]) {
      const line = [];
      for (let i = 0; i <= 7; i++) {
        const k = i / 7, x = side * (root + span * k), c = chord * Math.pow(1 - k * k, 0.55) + 0.12, mid = z + sweep * Math.pow(k, 1.35);
        const y = -0.35 - 0.5 * k;
        line.push(side > 0 ? [[x, y, mid - c * 0.42], [x, y, mid + c * 0.58]] : [[x, y, mid + c * 0.58], [x, y, mid - c * 0.42]]);
      }
      blade(line, 2);
    }
  };
  wing(2.2, 13.5, 8.6, 4.4, 7.5);
  wing(1.8, 38, 3.6, 2.4, 3.6);
  wing(0.15, 64.5, 5.4, 2.8, 3.4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// --- Shaders ------------------------------------------------------------------------------------------------------------
const BEND_BODY = /* glsl */ `
uniform vec4 uSpine[${SEGS}];          // sim x and y of each link, height of its middle, unused
uniform vec4 uSwim;                    // seconds, strength of the stroke, call, hurt
attribute float aPart;
varying vec3 vRest, vNorm, vFlat;
varying float vPart;
// A smooth curve through the links; runs on straight past both ends.
void spineAt(float z, out vec3 at, out vec2 dir) {
  float f = z / ${LINK.toFixed(1)} - 0.75, k = clamp(floor(f), 0.0, ${(SEGS - 2).toFixed(1)}), u = f - k;
  int i = int(k);
  vec4 b = uSpine[i], c = uSpine[i + 1];
  vec4 a = i > 0 ? uSpine[i - 1] : b * 2.0 - c, d = i < ${SEGS - 2} ? uSpine[i + 2] : c * 2.0 - b;
  float v = clamp(u, 0.0, 1.0);
  vec4 m1 = (c - a) * 0.5, m2 = (d - b) * 0.5, e = c - b;
  vec4 p = b + v * (m1 + v * (3.0 * e - 2.0 * m1 - m2 + v * (m1 + m2 - 2.0 * e)));
  vec4 t = m1 + v * (2.0 * (3.0 * e - 2.0 * m1 - m2) + 3.0 * v * (m1 + m2 - 2.0 * e));
  p += t * (u - v);
  at = p.xyz;
  dir = normalize(t.xy + 1e-5);        // toward the tail
}
void bendBody() {
  vRest = position; vPart = aPart;
  vec3 at; vec2 dir;
  spineAt(position.z, at, dir);
  vec2 side = vec2(-dir.y, dir.x);     // its right hand, seen from above, swimming away from dir
  float t = uSwim.x, s = position.z;
  // The stroke runs down the body and is only large where there is little body to move.
  float sway = sin(s * 0.135 - t * 1.5) * uSwim.y * 0.95 * smoothstep(14.0, 66.0, s);
  vec3 q = position;
  if (aPart > 1.5) {
    float reach = abs(q.x);
    float beat = s < 30.0 ? sin(t * 0.75 + 0.4) : sin(t * 1.5 - s * 0.135);
    q.y += beat * reach * 0.13; q.z += beat * reach * 0.06;
  }
  if (aPart > 0.5 && aPart < 1.5) q.x += sin(t * 1.5 - s * 0.2) * 0.10 * max(0.0, q.y - 1.0);
  vec2 sim = at.xy + side * (q.x + sway) + dir * (q.z - position.z);
  vFlat = vec3(sim.x, at.z + q.y, -sim.y);
  vNorm = normalize(vec3(side.x * normal.x + dir.x * normal.z, normal.y, -(side.y * normal.x + dir.y * normal.z)));
}`;

const SKIN = /* glsl */ `
varying vec3 vRest, vNorm, vFlat;
varying float vPart;
uniform vec4 uSwim;
float sq(float x) { return x * x; }
float cell(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
// x: how light the skin is. y: light it makes itself. z: wetness of the eye, for a highlight.
vec3 skinAt() {
  float s = vRest.z, x = abs(vRest.x), t = uSwim.x, call = uSwim.z, hurt = uSwim.w;
  float broad = texture2D(uNoise, vRest.xz * 0.028 + 0.13).r, fine = texture2D(uNoise, vRest.xz * 0.115).r;
  float scar = texture2D(uNoise, vec2(s * 0.021 + x * 0.05, vRest.x * 0.075 + s * 0.006) + 0.6).g;
  float skin = 0.26 + 0.42 * smoothstep(0.25, 0.75, broad) + 0.24 * (fine - 0.5) + 0.20 * exp(-x * x * 5.0) * smoothstep(6.0, 12.0, s);
  skin += 0.30 * smoothstep(0.62, 0.92, scar) * smoothstep(5.0, 14.0, s);
  float light = 0.0, wet = 0.0;
  float wave = 0.20 + 0.80 * smoothstep(0.35, 1.0, sin(s * 0.17 - t * (1.0 + 2.2 * hurt)));
  float ring = call * exp(-sq((s - fract(t * 0.42) * 92.0 + 8.0) / 8.0)) * 2.4;
  float power = (wave * (0.80 + 0.40 * call) + ring) * (1.0 - 0.45 * hurt * (0.5 + 0.5 * sin(t * 13.0 + s)));

  if (vPart < 0.5) {
    // Barnacles gather on the head and shoulders, each about the size of a hat.
    vec2 g = vRest.xz * 1.15, id = floor(g);
    float crowd = smoothstep(0.50, 0.70, texture2D(uNoise, vRest.xz * 0.020 + 0.4).r) * (1.0 - smoothstep(24.0, 40.0, s)) + 0.25 * smoothstep(20.0, 4.0, s);
    float shell = step(cell(id), crowd * 0.75) * smoothstep(0.42, 0.24, length(fract(g) - 0.5 - 0.16 * (vec2(cell(id + 7.0), cell(id + 3.0)) - 0.5)));
    skin = mix(skin, 0.98, shell * 0.8 * smoothstep(4.6, 6.2, s + x * 0.3));
    // Lights along the flanks: two rows, the outer one finer.
    float half1 = mix(2.6, 0.5, smoothstep(16.0, 62.0, s));
    for (int i = 0; i < 2; i++) {
      float row = i == 0 ? 0.46 : 0.80, step0 = i == 0 ? 2.3 : 1.15, r = i == 0 ? 0.42 : 0.26;
      vec2 d = vec2(x - half1 * row, (fract(s / step0) - 0.5) * step0);
      light += exp(-dot(d, d) / (r * r)) * smoothstep(7.0, 11.0, s) * (1.0 - smoothstep(58.0, 66.0, s));
    }
    light *= power;
    light += 0.10 * smoothstep(0.55, 0.9, texture2D(uNoise, vRest.xz * 0.05 - vec2(0.0, t * 0.01)).g) * power * smoothstep(8.0, 16.0, s);
    // The face: a soft mouth that turns up a little at the corners, two breathing holes, and the eyes.
    if (s < 7.0) {
      float snout = length(vec2(x * 0.62, max(0.0, 2.9 - s)));
      float mouth = exp(-sq((snout - 1.92 + 0.10 * x) / 0.10)) * smoothstep(3.1, 2.4, s);
      skin *= 1.0 - 0.62 * mouth;
      skin *= 1.0 - 0.7 * smoothstep(0.24, 0.10, length(vec2(x - 0.30, (s - 5.1) * 0.6)));
      float lid = 0.86 - 0.80 * smoothstep(0.965, 0.985, sin(t * 0.53 + 1.0)) - 0.35 * hurt;        // a slow blink
      vec2 e = vec2(x - 1.92, s - 3.15);
      float eye = smoothstep(0.66, 0.56, length(vec2(e.x, e.y / max(lid, 0.05))));
      float pupil = smoothstep(0.33, 0.24, length(e - vec2(0.05, -0.08)));
      skin = mix(skin * (1.0 + 0.35 * smoothstep(1.1, 0.7, length(e))), 0.9, eye * (1.0 - pupil));
      light = mix(light, 0.85 * (1.0 - pupil) + 0.9 * smoothstep(0.15, 0.08, length(e - vec2(-0.14, -0.26))), eye);
      wet = eye;
    }
  } else {
    float vein = texture2D(uNoise, vec2(vRest.z * 0.16 - x * 0.05, x * 0.05 + vRest.y * 0.2)).g;
    skin = 0.34 + 0.4 * vein * smoothstep(0.4, 0.8, vein);
    light = 0.30 * smoothstep(0.55, 0.9, vein) * power * (vPart > 1.5 ? 1.0 : 0.5);
  }
  return vec3(sat(skin), light, wet);
}`;

const ABOVE_VERT = /* glsl */ `
${BEND_BODY}
uniform vec4 uWindow;                  // sim centre, 1 / half, unused
void main() { bendBody(); gl_Position = vec4((vec2(vFlat.x, -vFlat.z) - uWindow.xy) * uWindow.z, 0.0, 1.0); }`;
const ABOVE_FRAG = /* glsl */ `
${LIGHT_GLSL}
${SKIN}
void main() {
  if (vNorm.y < 0.02 && vPart < 0.5) discard;
  if (vPart > 0.5 && vPart < 1.5) { gl_FragColor = vec4(0.9, 0.75, 0.05, 1.0); return; }
  vec3 k = skinAt();
  float round = 0.42 + 0.58 * smoothstep(0.0, 0.85, vNorm.y);
  gl_FragColor = vec4(vPart > 1.5 ? 0.62 : 1.0, k.x * round, min(1.0, k.y), 1.0);
}`;

const SELF_VERT = /* glsl */ `
${LIGHT_GLSL}
${BEND_BODY}
varying vec3 vWorld;
void main() { bendBody(); vWorld = bendWorld(vFlat); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`;
const SELF_FRAG = /* glsl */ `
${LIGHT_GLSL}
${SKIN}
varying vec3 vWorld;
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vNorm);
  if (!gl_FrontFacing) N = -N;
  vec3 k = skinAt();
  // Wet hide: a fine unevenness carries the highlights.
  vec2 bump = vec2(texture2D(uNoise, vRest.xz * 0.21).r, texture2D(uNoise, vRest.zx * 0.21 + 0.4).r) - 0.5;
  N = normalize(N + vec3(bump.x, 0.0, bump.y) * 0.45);
  vec3 alb = mix(vec3(0.020, 0.046, 0.042), vec3(0.30, 0.38, 0.34), k.x * k.x);
  float ndv = sat(dot(N, V)), sky = N.y * 0.5 + 0.5;
  vec3 light = mix(uAmbDown, uAmbUp, sky) * uFill.x + uMoonCol * sat(dot(N, uMoonDir)) + flashLight(N) * 0.6 + pointLights(vFlat, N, 0.3);
  vec3 col = alb * light + (uAmbUp * 1.2 + uMoonCol * 0.5) * pow(1.0 - ndv, 3.0);
  col += uMoonCol * pow(sat(dot(N, normalize(uMoonDir + V))), 46.0) * 2.6;
  vec3 L = normalize(vec3(0.0, LAMP_H, 0.0) - vFlat);
  float e = lampAmount(vFlat, 3.0);
  col += uLampCol * e * ((alb + 0.04) * sat(dot(N, L) * 0.85 + 0.15) + 0.9 * pow(sat(dot(N, normalize(L + V))), 60.0));
  float g = textureLod(uSeaMap, mapUv(vFlat), 3.0).g;
  col += uGlowCol * g * (alb * 1.4 + 0.05) * (0.8 - 0.4 * N.y);
  col += mix(vec3(0.16, 0.62, 0.50), vec3(0.62, 0.95, 0.80), sat(k.y)) * k.y * 0.55 + k.z * uMoonCol * pow(sat(dot(N, V)), 20.0);
  gl_FragColor = vec4(applyHaze(col, vWorld), 1.0);
}`;

export function createCreature(rig, renderer, ocean, scene) {
  const geometry = buildBody();
  const own = { uSpine: { value: Array.from({ length: SEGS }, () => new THREE.Vector4()) }, uSwim: { value: new THREE.Vector4() }, uWindow: { value: new THREE.Vector4() } };
  const above = new THREE.ShaderMaterial({
    name: 'merrow-above', uniforms: { ...rig.uniforms, ...own }, vertexShader: ABOVE_VERT, fragmentShader: ABOVE_FRAG, side: THREE.DoubleSide,
    depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const self = new THREE.ShaderMaterial({ name: 'merrow', uniforms: { ...rig.uniforms, ...own }, vertexShader: SELF_VERT, fragmentShader: SELF_FRAG, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, self), top = new THREE.Mesh(geometry, above), topScene = new THREE.Scene(), camera = new THREE.Camera();
  mesh.frustumCulled = top.frustumCulled = false;
  mesh.renderOrder = 3; mesh.visible = false;
  mesh.matrixAutoUpdate = false;
  topScene.add(top); scene.add(mesh);
  let target = null, presence = 0, stroke = 0, depth = 1, fresh = true;
  const spine = own.uSpine.value;

  return {
    scene: topScene,
    get presence() { return presence; },
    get depth() { return depth; },
    get active() { return presence > 0.004; },
    reset() { presence = 0; fresh = true; mesh.visible = false; ocean.uniforms.uBeastRect.value.w = 0; },
    update(c, w, dt, ctx) {
      const gone = !c || c.mode === 'back';
      presence = fresh && !gone ? 1 : damp(presence, gone ? 0 : 1, 1.6, dt); // there from the start, or arriving out of the dark
      fresh = false;
      if (!c) { if (presence < 0.004) { mesh.visible = false; ocean.uniforms.uBeastRect.value.w = 0; } return; }
      depth = c.depth;
      stroke = damp(stroke, clamp01(0.25 + c.speed / 7), 1.2, dt);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < SEGS; i++) {
        const s = c.segs[Math.min(i, c.segs.length - 1)];
        // It rides the swell, more loosely the deeper it lies, and arches a little as it swims.
        const lift = waveHeight(s.x, s.y, ctx.sea, w.sea, w.windDir) * (1 - 0.8 * clamp01(depth * 2));
        const arch = Math.sin(i * 0.62 - ctx.time * 0.9) * 0.34 * stroke;
        spine[i].set(s.x, s.y, lift + arch - 0.78 - depth * DEEP, 0);
        x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
      }
      own.uSwim.value.set(ctx.time, stroke, c.call || 0, c.hurt || 0);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      own.uWindow.value.set(cx, cy, 2 / SPAN, 0);
      ocean.uniforms.uBeastRect.value.set(cx, cy, 1 / SPAN, presence);
      ocean.uniforms.uBeastLook.value.set(depth, c.call || 0);
      mesh.visible = depth < 0.42 && !gone;
    },
    setSize(size) {
      if (target?.width === size) return;
      target?.dispose();
      target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
      target.texture.name = 'merrow';
      ocean.uniforms.uBeast.value = target.texture;
    },
    draw() {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      renderer.render(topScene, camera);
    },
    // White water where it breaks the surface: a bow wave, and a seam along each flank.
    foam(c, mark) {
      if (!c || c.mode === 'back' || depth > 0.4) return;
      const up = (1 - smoothstep(0.05, 0.4, depth)) * presence, go = clamp01(c.speed / 6);
      const hx = Math.sin(c.heading), hy = Math.cos(c.heading);
      mark(c.x + hx * 2.2, c.y + hy * 2.2, c.x - hx * 3, c.y - hy * 3, up * (0.35 + 0.6 * go), 0.1 * up, 3.3, 3.6);
      for (let i = 1; i < SEGS - 2; i++) {
        const a = c.segs[i], b = c.segs[i + 1];
        if (!b) break;
        const u = i / SEGS, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, out = 2.9 * (1 - u * 0.75) + 0.6 * go;
        const v = up * (0.42 - 0.26 * u) * (0.45 + 0.55 * go);
        for (const side of [-1, 1]) mark(a.x - (dy / l) * out * side, a.y + (dx / l) * out * side, b.x - (dy / l) * out * side, b.y + (dx / l) * out * side, v, v * 0.9, 0.95, 0.95);
      }
    },
    get triangles() { return presence > 0.004 ? (geometry.index.count / 3) * (mesh.visible ? 2 : 1) : 0; },
    dispose() { geometry.dispose(); above.dispose(); self.dispose(); target?.dispose(); },
  };
}
