// The sea's mesh, its material, and the numbers it needs each frame.
import * as THREE from 'three';
import { seaAmp } from '../core/waves.js';
import { makeBlankTexture, makeFieldTextures, makeRippleTexture } from './textures.js';
import { MAX_HAZARDS, MAX_RINGS, MAX_STREAMS, MAX_WHIRLS, OCEAN_FRAG, OCEAN_VERT } from './ocean.glsl.js';

function makeGrid(n) {
  const pos = new Float32Array((n + 1) * (n + 1) * 3), idx = new Uint32Array(n * n * 6);
  for (let j = 0, o = 0; j <= n; j++) for (let i = 0; i <= n; i++) { pos[o++] = (i / n) * 2 - 1; pos[o++] = (j / n) * 2 - 1; pos[o++] = 0; }
  // Rows run south to north, nearest first, so that far waves fail the depth test early.
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx[o++] = a; idx[o++] = b; idx[o++] = d; idx[o++] = a; idx[o++] = d; idx[o++] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

export function createOcean(rig, skyUniforms) {
  const ripple = makeRippleTexture(), blank = makeBlankTexture();
  let chart = null;
  const uniforms = {
    ...rig.uniforms, ...skyUniforms,
    uSea: { value: new THREE.Vector4(0, 0.5, 0, 0.2) },
    uGrid: { value: new THREE.Vector4(0, 78, 138, 0) },
    uWhirlN: { value: 0 }, uWhirl: { value: Array.from({ length: MAX_WHIRLS }, () => new THREE.Vector4()) },
    uStreamN: { value: 0 }, uStream: { value: Array.from({ length: MAX_STREAMS }, () => new THREE.Vector4()) }, uStreamV: { value: Array.from({ length: MAX_STREAMS }, () => new THREE.Vector2()) },
    uRipple: { value: ripple }, uField: { value: blank }, uIds: { value: blank },
    uSeen: { value: new Float32Array(MAX_HAZARDS) }, // read as vec4s
    uBeast: { value: blank }, uBeastRect: { value: new THREE.Vector4() }, uBeastLook: { value: new THREE.Vector2() },
    uDeep: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uLift: { value: new THREE.Color() }, uCrest: { value: new THREE.Color() },
    uFoam: { value: new THREE.Color() }, uHeart: { value: new THREE.Color() },
    uLook: { value: new THREE.Vector3(1, 1, 0) }, uLens: { value: new THREE.Vector2() }, uRoad: { value: new THREE.Vector4(0.06, 0.05, 150, 330) },
    uRingN: { value: 0 }, uRing: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4()) }, uRingInk: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4()) },
  };
  const material = new THREE.ShaderMaterial({
    name: 'ocean', uniforms, defines: { QUALITY: 1 }, vertexShader: OCEAN_VERT, fragmentShader: OCEAN_FRAG, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  let detail = 0;

  return {
    mesh, uniforms,
    // cells: grid resolution. rich: waves evaluated per pixel instead of per vertex.
    setQuality(cells, rich) {
      if (cells !== detail) { mesh.geometry.dispose(); mesh.geometry = makeGrid(cells); detail = cells; }
      const q = rich ? 1 : 0;
      if (material.defines.QUALITY !== q) { material.defines.QUALITY = q; material.needsUpdate = true; }
    },
    setChart(field, size) {
      chart?.field.dispose(); chart?.ids.dispose();
      chart = makeFieldTextures(field, size);
      uniforms.uField.value = chart.field; uniforms.uIds.value = chart.ids;
      uniforms.uSeen.value.fill(0);
    },
    // Marks on the water, gathered afresh each frame. Styles: see rings() in the shader.
    clearRings() { uniforms.uRingN.value = 0; },
    ring(x, y, radius, width, r, g, b, style = 0) {
      const i = uniforms.uRingN.value;
      if (i >= MAX_RINGS) return;
      uniforms.uRing.value[i].set(x, y, radius, width);
      uniforms.uRingInk.value[i].set(r, g, b, style);
      uniforms.uRingN.value = i + 1;
    },
    // Copy what the simulation says into the uniforms.
    update(state, pose, sea) {
      const w = state.weather, u = uniforms;
      u.uSea.value.set(sea, seaAmp(w.sea), w.windDir, w.sea);
      u.uGrid.value.set(pose.gx, pose.gy, pose.gs, 0);
      u.uRoad.value.x = pose.road; u.uRoad.value.y = pose.road * 0.8;
      const hz = state.field.hazards, seen = u.uSeen.value;
      for (let i = 0; i < hz.length && i < MAX_HAZARDS; i++) seen[i] = state.seen[hz[i].id] || 0;
      const whirls = state.whirls || [];
      u.uWhirlN.value = Math.min(MAX_WHIRLS, whirls.length);
      for (let i = 0; i < u.uWhirlN.value; i++) { const h = whirls[i]; u.uWhirl.value[i].set(h.x, h.y, h.r, (h.strength ?? 1) * (h.spin < 0 ? -1 : 1)); }
      const streams = state.currents || [];
      u.uStreamN.value = Math.min(MAX_STREAMS, streams.length);
      for (let i = 0; i < u.uStreamN.value; i++) { const c = streams[i]; u.uStream.value[i].set(c.x, c.y, c.r, Math.min(1, 0.55 + 0.16 * c.speed)); u.uStreamV.value[i].set(Math.sin(c.dir) * c.speed, Math.cos(c.dir) * c.speed); }
    },
    get triangles() { return detail * detail * 2; },
    dispose() { mesh.geometry.dispose(); material.dispose(); ripple.dispose(); blank.dispose(); chart?.field.dispose(); chart?.ids.dispose(); },
  };
}
