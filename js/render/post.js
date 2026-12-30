// From light to picture: the HDR target the world is drawn into, a restrained bloom, and one last pass that does
// antialiasing, tone curve, grade, vignette and grain together.
import * as THREE from 'three';

export function fullscreenGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// First step down (to a quarter): keeps mostly what is bright, and tames single hot pixels so nothing flickers.
const BRIGHT = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
vec4 tap(vec2 o) {
  vec3 c = texture2D(tMap, vUv + o * uTexel).rgb;
  if (!(c.r + c.g + c.b < 1.0e9)) c = vec3(0.0);   // one broken pixel would be spread over a tenth of the picture
  c = clamp(c, 0.0, 24.0);
  float l = max(c.r, max(c.g, c.b));
  c *= smoothstep(0.12, 1.2, l) * 0.97 + 0.03;
  return vec4(c, 1.0) / (1.0 + l);
}
void main() {
  vec4 s = tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
  gl_FragColor = vec4(s.rgb / s.a, 1.0);
}`;
const DOWN = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += texture2D(tMap, vUv + uTexel * vec2(1.0, 1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;
const UP = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uAmt; varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tMap, vUv + uTexel * vec2(-1.0, 0.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(1.0, 0.0)).rgb;
  c += texture2D(tMap, vUv + uTexel * vec2(0.0, -1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(0.0, 1.0)).rgb;
  c += 2.0 * (texture2D(tMap, vUv + uTexel * vec2(0.5, 0.5)).rgb + texture2D(tMap, vUv + uTexel * vec2(-0.5, 0.5)).rgb);
  c += 2.0 * (texture2D(tMap, vUv + uTexel * vec2(0.5, -0.5)).rgb + texture2D(tMap, vUv + uTexel * vec2(-0.5, -0.5)).rgb);
  gl_FragColor = vec4(c * uAmt / 12.0, 1.0);
}`;

const FINISH = /* glsl */ `
uniform sampler2D tMap, tBloom;
uniform vec2 uTexel;
uniform vec4 uGrade;       // exposure, contrast, saturation, bloom
uniform vec4 uFrame;       // vignette, grain, aspect, frame number
uniform vec3 uShadow, uLight;
uniform float uCurtain;    // 0 black, 1 open
varying vec2 vUv;

// Straight up to 0.38 so that every dark green arrives exactly as painted, then a long soft shoulder.
vec3 curve(vec3 x) {
  const float a = 0.38;
  return mix(x, a + (1.0 - a) * (1.0 - exp(-(x - a) / (1.0 - a))), step(a, x));
}
vec3 tap(vec2 uv) { return curve(max(texture2D(tMap, uv).rgb, 0.0) * uGrade.x); }
float luma(vec3 c) { return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  vec3 c = tap(vUv);
  #if FXAA > 0
  float m = luma(c);
  float nw = luma(tap(vUv + uTexel * vec2(-0.5, 0.5))), ne = luma(tap(vUv + uTexel * vec2(0.5, 0.5)));
  float sw = luma(tap(vUv + uTexel * vec2(-0.5, -0.5))), se = luma(tap(vUv + uTexel * vec2(0.5, -0.5)));
  float lo = min(m, min(min(nw, ne), min(sw, se))), hi = max(m, max(max(nw, ne), max(sw, se)));
  if (hi - lo > max(0.030, hi * 0.10)) {
    vec2 dir = vec2((sw + se) - (nw + ne), (ne + se) - (nw + sw));   // along the edge, across the gradient
    float reduce = max((nw + ne + sw + se) * 0.03125, 0.0078);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -6.0, 6.0) * uTexel;
    vec3 a = 0.5 * (tap(vUv - dir * 0.1667) + tap(vUv + dir * 0.1667));
    vec3 b = a * 0.5 + 0.25 * (tap(vUv - dir * 0.5) + tap(vUv + dir * 0.5));
    float lb = luma(b);
    c = lb < lo || lb > hi ? a : b;
  }
  #endif
  vec3 glow = texture2D(tBloom, vUv).rgb * uGrade.x * uGrade.w;
  c = c + curve(glow) * (1.0 - 0.75 * c);

  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uGrade.z);
  c *= mix(vec3(1.0), uLight, smoothstep(0.05, 0.8, l));

  vec2 d = (vUv - 0.5) * vec2(mix(1.0, uFrame.z, 0.35), 1.0);
  float v = 1.0 - uFrame.x * smoothstep(0.16, 0.95, dot(d, d) * 2.3);
  c *= v;
  c += uShadow * pow(1.0 - clamp(l, 0.0, 1.0), 9.0) * 0.16;

  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c = mix(c, c * c * (3.0 - 2.0 * c), (uGrade.y - 1.0) * 1.6);
  float g = hash(gl_FragCoord.xy + uFrame.w * vec2(7.13, 3.77)) + hash(gl_FragCoord.xy + uFrame.w * vec2(1.7, 9.1) + 61.0) - 1.0;
  c += g * (0.0045 + 0.012 * uFrame.y * (1.0 - 0.6 * l));
  gl_FragColor = vec4(c * uCurtain, 1.0);
}`;

export function createPost(renderer) {
  const geometry = fullscreenGeometry(), scene = new THREE.Scene(), camera = new THREE.Camera();
  const quad = new THREE.Mesh(geometry);
  quad.frustumCulled = false;
  scene.add(quad);
  const make = (name, fragmentShader, uniforms, blend) => new THREE.ShaderMaterial({
    name, vertexShader: VERT, fragmentShader, uniforms: { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, ...uniforms },
    depthTest: false, depthWrite: false, transparent: !!blend, blending: blend ? THREE.AdditiveBlending : THREE.NoBlending,
  });
  const bright = make('bright', BRIGHT), down = make('down', DOWN), up = make('up', UP, { uAmt: { value: 1 } }, true);
  const finish = make('finish', FINISH, {
    tBloom: { value: null }, uGrade: { value: new THREE.Vector4(1, 1, 1, 0.5) }, uFrame: { value: new THREE.Vector4(0.4, 1, 1.6, 0) },
    uShadow: { value: new THREE.Color() }, uLight: { value: new THREE.Color(1, 1, 1) }, uCurtain: { value: 1 },
  });
  finish.defines = { FXAA: 1 };
  const LEVELS = 4;
  let world = null, chain = [], frame = 0, passes = 0;

  function pass(material, map, target, clear) {
    material.uniforms.tMap.value = map.texture;
    quad.material = material;
    renderer.setRenderTarget(target);
    if (clear) renderer.clear(true, false, false);
    renderer.render(scene, camera);
    passes++;
  }

  return {
    finish, steps: [bright, down, up],
    get target() { return world; },
    get passes() { return passes; },
    setSize(w, h, samples, fxaa) {
      if (!world || world.width !== w || world.height !== h || world.samples !== samples) {
        world?.dispose();
        for (const t of chain) t.dispose();
        const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
        world = new THREE.WebGLRenderTarget(w, h, { ...opts, samples, depthBuffer: true });
        chain = [];
        for (let i = 0; i < LEVELS; i++) {
          const k = 4 << i;
          chain.push(new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)), { ...opts, depthBuffer: false }));
        }
      }
      if (finish.defines.FXAA !== +fxaa) { finish.defines.FXAA = +fxaa; finish.needsUpdate = true; }
    },
    render(look, calm) {
      passes = 0;
      bright.uniforms.uTexel.value.set(1 / world.width, 1 / world.height);
      pass(bright, world, chain[0], true);
      for (let i = 1; i < LEVELS; i++) {
        down.uniforms.uTexel.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height);
        pass(down, chain[i - 1], chain[i], true);
      }
      for (let i = LEVELS - 1; i > 0; i--) {
        up.uniforms.uTexel.value.set(1.2 / chain[i].width, 1.2 / chain[i].height);
        up.uniforms.uAmt.value = 0.62;
        pass(up, chain[i], chain[i - 1], false);
      }
      const u = finish.uniforms;
      frame = calm ? 0 : (frame + 1) % 512;
      u.uTexel.value.set(1 / world.width, 1 / world.height);
      u.tBloom.value = chain[0].texture;
      u.uGrade.value.set(look.exposure, look.contrast, look.saturation, 0.10 * look.bloom);
      u.uFrame.value.set(look.vignette, look.grain, world.width / world.height, frame);
      u.uShadow.value.copy(look.shadowTint);
      u.uLight.value.copy(look.lightTint);
      pass(finish, world, null, false);
    },
    dispose() {
      world?.dispose();
      for (const t of chain) t.dispose();
      for (const m of [bright, down, up, finish]) m.dispose();
      geometry.dispose();
    },
  };
}
