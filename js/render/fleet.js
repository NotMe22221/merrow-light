// The ships: hulls that ride the same waves the sea is drawn with, their lanterns, flags and moods.
import * as THREE from 'three';
import { HAVENS } from '../core/const.js';
import { clamp, clamp01, damp, hashString, lerp, smoothstep } from '../core/math.js';
import { waveHeight } from '../core/waves.js';
import { SHIP_TYPES } from '../content/shiptypes.js';
import { buildFlag, buildShip } from './models.js';
import { createSolidMaterial } from './solid.js';
import { KIND } from './sprites.js';
import { linear } from './lighting.glsl.js';

const VARIANTS = 3, MAX_FLAGS = 28;
// Ships are drawn larger than the simulation knows them, or the small ones would be lost on a small screen.
const LARGER = { smack: 1.45, cutter: 1.45, lugger: 1.45, lifeboat: 1.6, barge: 1.25, brig: 1.25, ghost: 1.25, whaler: 1.25, steamer: 1.1, liner: 1.1 };
let boost = 1; // more again where a world unit is only a pixel or two
export const setDrawnBoost = (pixelsPerUnit) => { boost = lerp(1.34, 1, smoothstep(1.7, 3.8, pixelsPerUnit)); };
export const drawnScale = (kind) => (LARGER[kind] ?? 1.25) * boost;
const LANTERN = linear('#ffd49c'), WHITE = linear('#fff1d2'), GHOST = linear('#a9d8c8'), HAIL = linear('#ffe2b0');

export function createFleet(rig, scene) {
  const cache = new Map(), entries = new Map(), flags = {};
  const euler = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4();
  // Kept for good: a ship that can be seen through needs a shader of her own, and it would be thrown away with her.
  const faint = createSolidMaterial(rig);
  faint.transparent = true;
  let stamp = 0;

  for (const [to, h] of Object.entries(HAVENS)) {
    if (h.flag === 'none') continue;
    const built = buildFlag(h.flag);
    const mat = createSolidMaterial(rig, { uFlutter: 0.5, uTint: new THREE.Color(h.color), uGrain: 0.3, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(built.parts[0].geometry, mat, MAX_FLAGS);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1;
    scene.add(mesh);
    flags[to] = mesh;
  }

  // The same name always gets the same boat.
  const variant = (s) => (hashString(s.name || s.id) % VARIANTS) + 1;
  function model(kind, seed) {
    const key = `${kind}:${seed}`;
    let m = cache.get(key);
    if (!m) {
      const b = buildShip(kind, seed), solid = b.parts.find((p) => p.material === 'solid') || b.parts[0];
      m = { geometry: solid.geometry, extra: b.parts.filter((p) => p !== solid), anchors: b.anchors };
      cache.set(key, m);
    }
    return m;
  }

  function enter(s) {
    const T = SHIP_TYPES[s.kind] || SHIP_TYPES.smack, m = model(s.kind, variant(s));
    const material = createSolidMaterial(rig, { wetLine: 0.7, uSelf: 1.5, uFlutter: 0.14, uEmit: 3.4, uGrain: 0.7, uGhost: s.ghost ? 1 : 0, uSnowK: s.kind === 'lifeboat' ? 0 : 0.8, uRim: 1 });
    const mesh = new THREE.Mesh(m.geometry, material);
    mesh.frustumCulled = false; mesh.renderOrder = 2;
    scene.add(mesh);
    const e = { mesh, material, m, T, h: null, pitch: 0, roll: 0, show: s.dark || s.ghost ? 0 : 1, known: 0, phase: (hashString(s.id) % 628) / 100, smoke: 0, spray: 0, stamp };
    entries.set(s.id, e);
    return e;
  }
  function drop(id, e) { scene.remove(e.mesh); e.material.dispose(); entries.delete(id); }

  // Where a point of the model is in flat space, as sim x, height, sim y.
  function anchorAt(e, a, out) { out.set(a[0], a[1], a[2]).applyMatrix4(e.mesh.matrixWorld); out.z = -out.z; return out; }

  return {
    entries, anchorAt, faint,
    prepare(night) { for (const a of night.arrivals || []) if (SHIP_TYPES[a.kind]) model(a.kind, variant({ name: a.name, id: '' })); model('lifeboat', 1); },
    clear() { for (const [id, e] of entries) drop(id, e); },

    update(state, dt, ctx) {
      stamp++;
      for (const f in flags) flags[f].count = 0;
      const w = state.weather, night = 1 - ctx.daylight, sprites = ctx.sprites;
      for (const s of state.ships) {
        if (s.mode === 'gone') continue;
        const e = entries.get(s.id) || enter(s), mesh = e.mesh;
        e.stamp = stamp;

        // Ride: the hull spans the wave, so short seas pass under a long ship.
        const big = drawnScale(s.kind);
        mesh.scale.setScalar(big);
        const sx = Math.sin(s.heading), sy = Math.cos(s.heading), l = s.len * 0.36, b = s.beam * 0.42, t = ctx.sea;
        const hb = waveHeight(s.x + sx * l, s.y + sy * l, t, w.sea, w.windDir), hs = waveHeight(s.x - sx * l, s.y - sy * l, t, w.sea, w.windDir);
        const hp = waveHeight(s.x - sy * b, s.y + sx * b, t, w.sea, w.windDir), hr = waveHeight(s.x + sy * b, s.y - sx * b, t, w.sea, w.windDir);
        const small = clamp(9 / s.len, 0.5, 1.3), rate = e.h === null ? 1e6 : 5 * small;
        e.h = damp(e.h ?? 0, (hb + hs + hp + hr) / 4, rate, dt);
        const lean = e.T.sail * Math.sin(w.windDir - s.heading) * (0.05 + 0.15 * w.windSpeed + 0.1 * (w.gust || 0));
        e.pitch = damp(e.pitch, Math.atan((hb - hs) / (2 * l)) * 0.95, rate, dt);
        e.roll = damp(e.roll, Math.atan((hr - hp) / (2 * b)) * 0.62 + (s.heel || 0) * 0.13 - lean, rate, dt);
        const breath = Math.sin(t * 1.1 + e.phase) * 0.012;

        // Going down: she fills, stands on her stern and slides.
        const k = s.sink || 0, down = k * k * (s.mast * big * 1.05 + 1.5);
        const ground = s.mode === 'aground' ? 0.12 : 0;
        euler.set(e.pitch + k * (0.25 + 0.75 * k) + ground * 0.5, -s.heading, e.roll + breath + k * 0.5 * Math.sin(e.phase) + ground);
        mesh.position.set(s.x, e.h - down + ground, -s.y);
        mesh.quaternion.setFromEuler(euler);
        mesh.updateMatrix(); mesh.matrixWorld.copy(mesh.matrix);

        // Who can be seen. A boat with no lamp is a shape a shade off the water until some light finds her; the drowned
        // brig is there only while the lamp looks elsewhere.
        e.known = Math.max(e.known - dt / 3.5, s.lit, s.hail);
        let show = 1;
        if (s.dark) show = clamp01(smoothstep(0.02, 0.35, e.known) + (s.stroke != null ? 0.85 : 0) + ctx.flash + ctx.rocket + ctx.daylight);
        if (s.ghost) show = (1 - smoothstep(0.02, 0.3, s.lit)) * (0.72 + 0.16 * Math.sin(t * 0.7 + e.phase));
        e.show = damp(e.show, show, 7, dt);
        if (s.dark) e.material.uniforms.uRim.value = lerp(0.30, 1, e.show);
        const seen = (s.dark ? 1 : e.show) * (s.fade ?? 1) * (1 - smoothstep(0.86, 1, k));
        e.material.uniforms.uFade.value = seen;
        e.material.transparent = seen < 0.995;
        e.material.uniforms.uEmit.value = 3.4 * (1 - smoothstep(0.1, 0.5, k)) * lerp(0.4, 1, night);
        e.material.uniforms.uLitUp.value = s.ghost ? 0 : s.lit;
        mesh.visible = seen > 0.01;
        if (!mesh.visible) continue;

        // Flag, streaming downwind from the masthead.
        const flag = flags[s.to];
        if (flag && e.m.anchors.flag && flag.count < MAX_FLAGS && seen > 0.6 && !s.dark && !s.ghost && s.kind !== 'lifeboat') {
          anchorAt(e, e.m.anchors.flag, v); v.z = -v.z;
          quat.setFromEuler(euler.set(0, -(w.windDir + Math.PI + Math.sin(t * 0.9 + e.phase) * 0.12), 0));
          const cloth = (1.05 + 0.02 * s.len) * big;
          m4.compose(v, quat, one.set(cloth, cloth, cloth));
          flag.setMatrixAt(flag.count++, m4);
        }

        // Lanterns. A hailed ship turns hers up to answer.
        if (s.dark || !e.m.anchors.mast) continue;
        const c = s.ghost ? GHOST : LANTERN, hail = s.hail || 0, swing = 0.9 + 0.1 * Math.sin(t * 5.1 + e.phase) * Math.sin(t * 2.3 + e.phase * 2);
        const on = seen * swing * (1 - smoothstep(0.12, 0.4, k)) * lerp(0.18, 1, night), size = lerp(0.42, 0.66, clamp01(s.len / 18));
        if (on < 0.02) continue;
        anchorAt(e, e.m.anchors.mast, v);
        const lx = v.x, lh = v.y, ly = v.z, up = 1 + 1.6 * hail + 1.3 * ctx.cheer;
        sprites.add(KIND.star, lx, lh, ly, size * (1 + 0.5 * hail), c.r * 5.2 * on * up, c.g * 5.2 * on * up, c.b * 5.2 * on * up, 2.7 * ctx.pixel);
        const halo = (2.5 + 3.2 * ctx.wet + 5 * hail) * (0.8 + size);
        sprites.add(KIND.glow, lx, lh, ly, halo, c.r * 0.34 * on * up, c.g * 0.30 * on * up, c.b * 0.26 * on * up, 7 * ctx.pixel);
        if (hail > 0.02) sprites.add(KIND.glow, lx, lh, ly, 4 + 9 * hail, HAIL.r * 0.5 * hail, HAIL.g * 0.5 * hail, HAIL.b * 0.5 * hail);
        // Her light on the water, between her and the eye.
        const dx = ctx.eye.x - s.x, dy = -ctx.eye.z - s.y, d = Math.hypot(dx, dy) || 1, r = 2.4 + s.beam * 0.5 * big;
        const len = 1.8 + lh * 0.16, rough = 0.5 + 0.6 * (1 - w.sea);
        sprites.write(KIND.streak, s.x + (dx / d) * r, 0.2, s.y + (dy / d) * r, 0.55 + 0.4 * w.sea, len, 0, 0, c.r * 0.2 * on * rough * up, c.g * 0.18 * on * rough * up, c.b * 0.15 * on * rough * up, 0);
        for (const p of e.m.anchors.ports || []) {
          anchorAt(e, p, v);
          sprites.add(KIND.glow, v.x, v.y, v.z, 1.3, LANTERN.r * 0.30 * on, LANTERN.g * 0.25 * on, LANTERN.b * 0.2 * on);
        }
        if (s.lit > 0.3) sprites.add(KIND.glow, s.x, 2.5, s.y, s.len * 0.8, WHITE.r * 0.06 * s.lit * ctx.burn, WHITE.g * 0.06 * s.lit * ctx.burn, WHITE.b * 0.06 * s.lit * ctx.burn);
      }
      for (const [id, e] of entries) if (e.stamp !== stamp) drop(id, e);
      for (const f in flags) { const m = flags[f]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; }
    },

    // How much white water a ship makes.
    foam: (s) => (SHIP_TYPES[s.kind]?.wake ?? 0.6) * 0.82 * (s.fade ?? 1) * (1 - clamp01((s.sink || 0) * 2)),
    get triangles() { let n = 0; for (const e of entries.values()) if (e.mesh.visible) n += e.m.geometry.attributes.position.count / 3; return n; },
    dispose() {
      this.clear();
      faint.dispose();
      for (const m of cache.values()) m.geometry.dispose();
      for (const f in flags) { flags[f].geometry.dispose(); flags[f].material.dispose(); flags[f].dispose(); }
    },
  };
}
