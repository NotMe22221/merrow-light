// Everything that stands still, or nearly: the tower and its rock, coasts, stacks and reefs, the two harbours, buoys,
// ice, and the wreckers' fires. Built once per night, merged so that each kind of ground is one draw.
import * as THREE from 'three';
import { clamp01, damp, hashString, smoothstep } from '../core/math.js';
import { waveHeight, waveSlope } from '../core/waves.js';
import { buildBuoy, buildHazard, buildIce, buildLighthouse, buildPier, buildVillage, buildWrecker, fireStand, mergeGeometries, triangles } from './models.js';
import { createGlassMaterial, createGlowMaterial, createSolidMaterial } from './solid.js';
import { KIND } from './sprites.js';
import { linear } from './lighting.glsl.js';

const MAX_ICE = 60, ICE_KINDS = 4, MAX_BUOYS = 12;
const WARM = linear('#ffdcae'), FIRE = linear('#ff9a4a'), RED = linear('#ff4a36'), PALE = linear('#fff1d2');

// Builders may work in world space or around their own middle; the bounds tell which.
function placement(geometry, x, y) {
  geometry.computeBoundingBox();
  const c = geometry.boundingBox.getCenter(new THREE.Vector3());
  const local = Math.hypot(c.x, c.z) < Math.hypot(c.x - x, c.z + y);
  return local ? new THREE.Matrix4().makeTranslation(x, 0, -y) : null;
}

export function createLandmarks(rig, scene) {
  const stone = createSolidMaterial(rig, { wetLine: 3.4, uSelf: 14, uEmit: 2 });
  const land = createSolidMaterial(rig, { wetLine: 2.6, uSelf: 40, uEmit: 2, uSnowTone: 0.52 });
  const awash = createSolidMaterial(rig, { wetLine: 2.4, uSelf: 1.5, uSnowK: 0.25 });
  const tower = createSolidMaterial(rig, { uSelf: 60, uGrain: 0.55, uEmit: 2.6 });
  const works = createSolidMaterial(rig, { wetLine: 1.3, uSelf: 2, uEmit: 3 });
  const floats = createSolidMaterial(rig, { wetLine: 1.3, uSelf: 2, uEmit: 3 }), floes = createSolidMaterial(rig, { uSelf: 1, uGrain: 0.45, uSnowK: 1.3 });
  const glass = createGlassMaterial(rig), glow = createGlowMaterial(rig, { uEmit: 5 });
  const homes = ['caul', 'stell'].map(() => createSolidMaterial(rig, { windows: true, uSelf: 40, uEmit: 3.6 }));
  const materials = [stone, land, awash, tower, works, floats, floes, glass, glow, ...homes];
  const m4 = new THREE.Matrix4(), spin = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), sc = new THREE.Vector3();
  let night = null, own = [], villages = [], tris = 0, turning = [], lamps = [], buoys = null, crews = [];

  function add(geometry, material, order = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false;
    scene.add(mesh); own.push(mesh);
    tris += triangles(geometry);
    return mesh;
  }

  // Things that do not change from night to night.
  const ice = [];
  for (let i = 0; i < ICE_KINDS; i++) {
    const g = mergeGeometries(buildIce(i + 1).parts.map((p) => ({ geometry: p.geometry })));
    const mesh = new THREE.InstancedMesh(g, floes, MAX_ICE);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 1;
    scene.add(mesh); ice.push(mesh);
  }
  const buoyModel = buildBuoy();
  buoys = new THREE.InstancedMesh(mergeGeometries(buoyModel.parts.map((p) => ({ geometry: p.geometry }))), floats, MAX_BUOYS);
  buoys.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  buoys.count = 0; buoys.frustumCulled = false; buoys.renderOrder = 1;
  scene.add(buoys);
  const buoyLight = buoyModel.anchors.light || buoyModel.anchors.lamp || [0, 3, 0];

  const house = buildLighthouse(), windows = house.anchors.windows || [];
  const houseParts = [];
  const fixed = house.parts.filter((p) => p.material === 'solid' && !p.pivot);
  if (fixed.length) houseParts.push([mergeGeometries(fixed.map((p) => ({ geometry: p.geometry }))), tower, 0, null]);
  for (const p of house.parts) if (!fixed.includes(p)) houseParts.push([p.geometry, p.material === 'glass' ? glass : p.material === 'glow' ? glow : tower, p.material === 'glass' ? 35 : 0, p.pivot || null]);
  for (const [g, mat, order, pivot] of houseParts) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false;
    if (pivot) turning.push({ mesh, pivot });
    scene.add(mesh);
  }

  const crewModel = buildWrecker(1), crewGeometry = mergeGeometries(crewModel.parts.map((p) => ({ geometry: p.geometry })));
  const fireAt = crewModel.anchors.fire || [0, 0.8, 0];

  function clear() {
    for (const mesh of own) { scene.remove(mesh); mesh.geometry.dispose(); }
    for (const c of crews) scene.remove(c.mesh);
    own = []; villages = []; lamps = []; crews = []; tris = 0;
  }

  return {
    home: homes[0], chimney: house.anchors.chimney || null,
    setNight(next, field) {
      clear();
      night = next;
      const groups = { stone: [], land: [], awash: [] };
      for (const hz of field.hazards) {
        if (hz.kind === 'shoal') continue;
        const built = buildHazard(hz, field, { seed: hz.seed });
        const to = hz.kind === 'land' ? groups.land : hz.kind === 'reef' || hz.kind === 'wreck' ? groups.awash : groups.stone;
        for (const p of built?.parts || []) to.push({ geometry: p.geometry, matrix: placement(p.geometry, hz.cx, hz.cy) });
      }
      for (const [name, mat] of [['stone', stone], ['land', land], ['awash', awash]]) {
        if (groups[name].length) add(mergeGeometries(groups[name]), mat);
        for (const it of groups[name]) it.geometry.dispose();
      }
      const quay = [];
      for (const h of night.havens || []) {
        if (h.id === 'sea' || h.id === 'rock') continue;
        const built = buildVillage(h, field, hashString(h.id)), items = built.parts.filter((p) => p.material !== 'glass').map((p) => ({ geometry: p.geometry, matrix: placement(p.geometry, h.x, h.y) }));
        const mat = homes[villages.length];
        if (!mat) continue;
        add(mergeGeometries(items, true), mat);
        for (const p of built.parts) p.geometry.dispose();
        villages.push({ id: h.id, material: mat, lit: 0.12 });
        for (const p of buildPier(h)?.parts || []) quay.push({ geometry: p.geometry, matrix: placement(p.geometry, h.x, h.y) });
      }
      if (quay.length) add(mergeGeometries(quay), works);

      // A pair of buoys marks every way in; a light on each, red to port as you enter.
      buoys.count = 0;
      for (const h of night.havens || []) {
        if (buoys.count >= MAX_BUOYS - 1) break;
        const sx = Math.sin(h.face ?? 0), sy = Math.cos(h.face ?? 0), wide = h.id === 'sea' ? h.r * 0.9 : h.r * 0.82, out = h.id === 'sea' ? 0 : h.r * 0.75;
        for (const k of [-1, 1]) lamps.push({ i: buoys.count++, x: h.x - sx * out + sy * wide * k, y: h.y - sy * out - sx * wide * k, side: k, sea: h.id === 'sea', phase: lamps.length * 0.7 });
      }
    },

    update(state, dt, ctx) {
      const w = state.weather, t = ctx.time, sprites = ctx.sprites, dark = 1 - ctx.daylight;
      // By day the lens is only cut glass, and the windows hardly show.
      glow.uniforms.uEmit.value = 5 * Math.min(1, rig.uniforms.uLampI.value.w / 0.8) + 0.55 * ctx.daylight;
      tower.uniforms.uEmit.value = 2.6 - 1.5 * ctx.daylight;
      for (const { mesh, pivot } of turning) {
        // Turn with the lamp, about the lens's own axis.
        mesh.matrix.makeTranslation(pivot[0], pivot[1], pivot[2]).multiply(m4.makeRotationY(-state.lamp.bearing)).multiply(spin.makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
      }

      // Windows: a few at first, one more for every ship that comes in.
      for (const V of villages) {
        let home = 0, due = 0;
        for (const r of state.ledger) if (r.to === V.id) { due++; if (r.outcome === 'home' || r.outcome === 'diverted') home++; }
        const goal = (0.14 + 0.86 * clamp01(home / Math.max(3, due))) * (0.15 + 0.85 * dark);
        V.lit = damp(V.lit, goal, 0.9, dt);
        V.material.uniforms.uLit.value = V.lit;
      }

      for (const L of lamps) {
        const h = waveHeight(L.x, L.y, ctx.sea, w.sea, w.windDir), s = waveSlope(L.x, L.y, ctx.sea, w.sea, w.windDir);
        e.set(s.sy * 0.8 + Math.sin(t * 1.3 + L.phase) * 0.05, L.phase, -s.sx * 0.8 + Math.sin(t * 1.1 + L.phase * 2) * 0.05);
        q.setFromEuler(e); v.set(L.x, h, -L.y); sc.set(1, 1, 1);
        m4.compose(v, q, sc);
        buoys.setMatrixAt(L.i, m4);
        const c = L.side < 0 ? RED : PALE, blink = smoothstep(0.55, 0.7, Math.sin(t * 1.9 + L.phase * 3)) * dark;
        v.set(buoyLight[0], buoyLight[1], buoyLight[2]).applyMatrix4(m4);
        if (blink > 0.01) {
          sprites.add(KIND.star, v.x, v.y, -v.z, 0.32, c.r * 4 * blink, c.g * 4 * blink, c.b * 4 * blink, 1.9 * ctx.pixel);
          sprites.add(KIND.glow, v.x, v.y, -v.z, 2.2 + ctx.wet * 2, c.r * 0.3 * blink, c.g * 0.3 * blink, c.b * 0.3 * blink, 5 * ctx.pixel);
        }
      }
      buoys.instanceMatrix.needsUpdate = true;

      // Ice, turning slowly on the swell.
      for (const mesh of ice) mesh.count = 0;
      for (const f of state.ice || []) {
        const mesh = ice[hashString(f.id) % ICE_KINDS];
        if (mesh.count >= MAX_ICE) continue;
        const k = f.r * (1 - 0.8 * (f.melt || 0));
        if (k < 0.1) continue;
        const s = waveSlope(f.x, f.y, ctx.sea, w.sea, w.windDir);
        e.set(s.sy * 0.6, -f.rot, -s.sx * 0.6); q.setFromEuler(e);
        v.set(f.x, waveHeight(f.x, f.y, ctx.sea, w.sea, w.windDir) * 0.9, -f.y);
        m4.compose(v, q, sc.set(k, Math.min(1.6, 0.6 + k * 0.2), k));
        mesh.setMatrixAt(mesh.count++, m4);
      }
      for (const mesh of ice) { mesh.visible = mesh.count > 0; if (mesh.count) mesh.instanceMatrix.needsUpdate = true; }

      // Wreckers: a fire that wants to be taken for a harbour.
      const list = state.wreckers || [];
      while (crews.length < list.length) {
        const mesh = new THREE.Mesh(crewGeometry, works);
        mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh); crews.push({ mesh, x: 0, y: 0, at: null });
      }
      crews.forEach((c, i) => {
        const f = list[i];
        c.mesh.visible = !!f && f.lit > 0.02;
        if (!c.mesh.visible) return;
        if (!c.at || c.x !== f.x || c.y !== f.y) { c.x = f.x; c.y = f.y; c.at = fireStand(state.field, f.x, f.y); }
        const { x, y, h, face } = c.at;
        const shake = f.fear > 0.05 ? Math.sin(t * 31) * 0.12 * f.fear : 0;
        c.mesh.position.set(x + shake, h, -y);
        c.mesh.scale.setScalar(1.5);
        c.mesh.rotation.y = -face;
        const flick = (0.82 + 0.18 * Math.sin(t * 11 + i) * Math.sin(t * 6.3)) * f.lit * (1 - 0.65 * f.fear);
        const fh = h + fireAt[1] * 1.5;
        sprites.write(KIND.fire, x, fh + 1.6, y, 1.5, 2.4, 0, i * 0.37, FIRE.r * 4.2 * flick, FIRE.g * 4.2 * flick, FIRE.b * 4.2 * flick, 0);
        sprites.add(KIND.glow, x, fh + 1, y, 11, FIRE.r * 0.42 * flick, FIRE.g * 0.34 * flick, FIRE.b * 0.28 * flick);
        ctx.lights(x, fh + 2.5, y, 13, FIRE, 1.5 * flick);
      });

      // The tower's own small lights.
      for (const p of windows) sprites.add(KIND.glow, p[0], p[1], -p[2], 1.3, WARM.r * 0.5 * dark, WARM.g * 0.42 * dark, WARM.b * 0.34 * dark);
    },

    get triangles() { return tris; },
    dispose() {
      clear();
      for (const mesh of [...ice, buoys]) { mesh.geometry.dispose(); mesh.dispose(); }
      for (const [g] of houseParts) g.dispose();
      crewGeometry.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
