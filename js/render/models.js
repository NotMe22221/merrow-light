// The one door to js/models. If a builder is missing or throws, a plain stand-in is used and the game goes on.
import * as THREE from 'three';
import * as plain from './fallback.js';

const real = await import('../models/index.js').catch((e) => { console.warn('models:', e.message); return {}; });
const complained = new Set();

function builder(name) {
  return (...args) => {
    if (real[name]) {
      try { const r = real[name](...args); if (r?.parts?.length) return r; } catch (e) {
        if (!complained.has(name)) { complained.add(name); console.warn(`models: ${name} failed, using a plain one.`, e); }
      }
    }
    return plain[name] ? plain[name](...args) : null;
  };
}
export const buildShip = builder('buildShip'), buildFlag = builder('buildFlag'), buildHazard = builder('buildHazard');
export const buildLighthouse = builder('buildLighthouse'), buildVillage = builder('buildVillage'), buildPier = builder('buildPier');
export const buildBuoy = builder('buildBuoy'), buildIce = builder('buildIce'), buildWrecker = builder('buildWrecker'), buildCreature = builder('buildCreature');
// Where on the cliffs the wreckers can really stand: { x, y, h, face }, a few units from where the rules put their fire.
export const fireStand = (field, x, y) => (real.fireStand ? real.fireStand(field, x, y) : { x, y, h: 0.6, face: x > 0 ? -1.4 : 1.4 });

const NAMES = [['position', 3], ['normal', 3], ['color', 3], ['aux', 4]];

// Merge parts into one soup so that a whole coast is one draw. items: [{ geometry, matrix? }].
export function mergeGeometries(items, withWindows = false) {
  const names = withWindows ? [...NAMES, ['win', 1]] : NAMES;
  let total = 0;
  for (const it of items) total += (it.geometry.index || it.geometry.attributes.position).count;
  const out = new THREE.BufferGeometry(), arrays = names.map(([, k]) => new Float32Array(total * k));
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let at = 0;
  for (const it of items) {
    const g = it.geometry, index = g.index, n = (index || g.attributes.position).count;
    if (it.matrix) nm.getNormalMatrix(it.matrix);
    names.forEach(([name, k], a) => {
      const src = g.attributes[name], dst = arrays[a];
      for (let i = 0; i < n; i++) {
        const j = index ? index.getX(i) : i, o = (at + i) * k;
        if (!src) { for (let c = 0; c < k; c++) dst[o + c] = name === 'win' ? -1 : 0; continue; }
        for (let c = 0; c < k; c++) dst[o + c] = src.array[j * k + c];
        if (it.matrix && a < 2) {
          v.set(dst[o], dst[o + 1], dst[o + 2]);
          if (a === 0) v.applyMatrix4(it.matrix); else v.applyMatrix3(nm).normalize();
          dst[o] = v.x; dst[o + 1] = v.y; dst[o + 2] = v.z;
        }
      }
    });
    at += n;
  }
  names.forEach(([name, k], a) => out.setAttribute(name, new THREE.BufferAttribute(arrays[a], k)));
  return out;
}

export const triangles = (g) => (g.index || g.attributes.position).count / 3;
