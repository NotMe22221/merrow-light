// Every light and colour of the game as data. Display colours (what the eye should see), converted once to linear light.
// Numbers and colours all blend, so dusk, night and dawn are just mixes of these.
import * as THREE from 'three';

// One full set of values. Every look below lists only what differs from its base.
const NIGHT = {
  // Sky
  zenith: '#091314', sky: '#152b2c', horizon: '#2a4a48',
  ember: '#2a4a48', emberAz: -1.4, emberTight: 3,         // colour of the horizon toward a heading, and how narrow it is
  stars: 0.9, cloud: 0.42, cloudDark: '#0f1d1f', cloudLit: '#46645f',
  moon: '#dfe9e0', moonPower: 1, moonGlow: '#4f7f79',     // disc, light, and the halo around it
  coast: '#101d1f', coastAmt: 1,
  // Fill light on solids
  ambUp: '#2b4745', ambDown: '#10211f', moonLight: '#6f938c',
  fill: 1.35, rim: 1.35,                                    // sky light and edge light on solids alone: shapes must part from the sea
  // Water
  deep: '#031415', body: '#092726', lift: '#17433f', crest: '#3a8476', foam: '#dfe9e4', mirror: 1,
  // Air
  haze: 1, hazeMost: 0.72, shaft: 1,
  // The lamp and the milk
  lamp: '#fff6e6', milk: '#a9f5d6', heart: '#e6fff3', glow: 1,
  // Finish
  exposure: 1, contrast: 1.04, saturation: 1.04, shadowTint: '#0a2420', lightTint: '#fff8ea', bloom: 1, vignette: 0.42, grain: 1,
};

const LOOK_TEXT = {
  clear: {},
  overcast: {
    zenith: '#0b1415', sky: '#16272a', horizon: '#2a4142', stars: 0.12, cloud: 0.82, cloudDark: '#111d1f', cloudLit: '#3a5150',
    moonPower: 0.55, moonLight: '#566f6b', ambUp: '#2f4746', fill: 1.9, rim: 2.4, body: '#092324', lift: '#173c3a', haze: 1.15,
  },
  fog: {
    zenith: '#17282a', sky: '#253b3b', horizon: '#3a5452', stars: 0.05, cloud: 0.3, cloudDark: '#20312f', cloudLit: '#48605c', coastAmt: 0.25,
    moonPower: 0.45, moonGlow: '#5f7f79', moonLight: '#50706b', ambUp: '#3a5452', ambDown: '#172a29', fill: 1.9, rim: 1.4,
    deep: '#06191a', body: '#0e2b2b', lift: '#1e4643', mirror: 0.75, haze: 1.9, hazeMost: 0.97, shaft: 1.9,
    contrast: 0.98, saturation: 0.92, bloom: 1.35,
  },
  rain: {
    zenith: '#0a1415', sky: '#152629', horizon: '#2b4445', stars: 0, cloud: 0.92, cloudDark: '#101b1d', cloudLit: '#344a4a',
    moonPower: 0.3, moonLight: '#4a625f', ambUp: '#2d4443', fill: 1.9, rim: 2.4, body: '#092122', lift: '#163836', mirror: 1.1, haze: 1.45, hazeMost: 0.86, shaft: 1.5, saturation: 0.98,
  },
  storm: {
    zenith: '#070d0f', sky: '#111f22', horizon: '#263b3b', stars: 0, cloud: 1, cloudDark: '#0c1618', cloudLit: '#30443f',
    moonPower: 0.24, moonLight: '#4a625c', ambUp: '#293f3e', ambDown: '#0c1a1a', fill: 2.0, rim: 2.6, deep: '#031011', body: '#081f20', lift: '#183c39', crest: '#4a9886', haze: 1.35, hazeMost: 0.86, shaft: 1.6,
    contrast: 1.09, saturation: 0.96, vignette: 0.5,
  },
  aurora: {
    zenith: '#061112', sky: '#0f2626', horizon: '#254744', stars: 1.1, cloud: 0.16, cloudLit: '#3d6a5f',
    moonPower: 0.5, moonGlow: '#3c6a62', moonLight: '#5a857b', ambUp: '#24493f', ambDown: '#0e2420', fill: 2.1, rim: 1.4, body: '#092824', lift: '#184d42', mirror: 1.25, bloom: 1.1,
  },
  ice: {
    zenith: '#0d191c', sky: '#1f3638', horizon: '#46605f', stars: 0.8, cloud: 0.25, cloudDark: '#1a2a2c', cloudLit: '#6d8a86',
    moonPower: 1.35, moonGlow: '#6d9994', moonLight: '#8fb0ab', ambUp: '#3d5a59', ambDown: '#162b2c', deep: '#061d20', body: '#12383a', lift: '#2c5d5c', crest: '#5fa79d', saturation: 0.94, haze: 1.05,
  },
  dead: {
    zenith: '#0a1312', sky: '#172524', horizon: '#33433e', stars: 0.5, cloud: 0.2, cloudDark: '#141f1d', cloudLit: '#4d5e57',
    moonPower: 0.8, moonGlow: '#5c7268', moonLight: '#6f857b', ambUp: '#2f413c', ambDown: '#111d1a', fill: 2.3, rim: 1.7, deep: '#050f0f', body: '#0c2220', lift: '#1d3a35', crest: '#4f7a6c',
    mirror: 1.5, haze: 1.5, hazeMost: 0.9, shaft: 1.25, saturation: 0.8, contrast: 1.0, vignette: 0.52,
  },
  last: {
    zenith: '#0c1a1f', sky: '#1c3a3c', horizon: '#3f6460', ember: '#7d7a68', emberAz: 1.25, emberTight: 7, stars: 1.15, cloud: 0.22, cloudLit: '#5f807a',
    moonPower: 1.1, moonGlow: '#5b8f88', moonLight: '#7aa39c', ambUp: '#305250', body: '#0f3837', lift: '#22605b', mirror: 1.15, glow: 1.12, saturation: 1.07,
  },
};

// Dusk and dawn are laid over the night's own look; how much of the look survives is `keep` in the atmosphere.
const DUSK = {
  zenith: '#141d24', sky: '#3c414b', horizon: '#6a6260', ember: '#d2906c', emberAz: -1.05, emberTight: 3.2, stars: 0.18,
  cloudDark: '#2a3036', cloudLit: '#c0836a', coast: '#1a2226', moonPower: 0.35, moonGlow: '#5d6a6e', moonLight: '#a3806f',
  ambUp: '#4b5558', ambDown: '#1b2628', fill: 1.35, rim: 0.8, deep: '#0a2225', body: '#1c3f40', lift: '#3f6361', crest: '#6f9a8b', mirror: 1.15, haze: 1, exposure: 1, saturation: 1.02, shadowTint: '#0e2226', vignette: 0.36,
};
const DAWN = {
  zenith: '#54757a', sky: '#8fb0ae', horizon: '#d3cdbd', ember: '#f6c9aa', emberAz: 1.0, emberTight: 2.2, stars: 0, cloud: 0.4,
  cloudDark: '#7f979a', cloudLit: '#fbdcc4', coast: '#5a7376', moon: '#eef0ea', moonPower: 0.9, moonGlow: '#b9c9c4', moonLight: '#ffd9bd',
  ambUp: '#90a9a8', ambDown: '#4b6361', fill: 1, rim: 0.3, deep: '#1f4145', body: '#3b5e60', lift: '#8ba7a3', crest: '#b6d2c6', foam: '#f3f1ea', mirror: 1.1, haze: 1.15, hazeMost: 0.85, shaft: 0.4,
  exposure: 1.02, contrast: 1, saturation: 1.02, shadowTint: '#1c3a3c', lightTint: '#fff2e4', bloom: 0.75, vignette: 0.2, grain: 0.7,
};
const DAY = {
  zenith: '#8ba5a8', sky: '#b4c6c4', horizon: '#dfe4db', ember: '#efe3cf', emberAz: 2.7, emberTight: 1.6, stars: 0, cloud: 0.6,
  cloudDark: '#a3b5b6', cloudLit: '#eef0e8', coast: '#8a9c9d', moon: '#ffffff', moonPower: 1, moonGlow: '#e6e8df', moonLight: '#fff0d8',
  ambUp: '#b3c3c3', ambDown: '#6b7f7d', fill: 1, rim: 0.2, deep: '#2b4c50', body: '#48696b', lift: '#8fa9a6', crest: '#b0cbc2', foam: '#f4f6f1', mirror: 1, haze: 1.2, hazeMost: 0.9, shaft: 0.2,
  exposure: 1, contrast: 1, saturation: 0.95, shadowTint: '#26393b', lightTint: '#fffaf0', bloom: 0.5, vignette: 0.16, grain: 0.6,
};
// The day runs out as the keeper spends his hours.
const DAY_LATE = {
  ...DAY, zenith: '#5d747c', sky: '#93a3a4', horizon: '#d8c4ae', ember: '#eeb48c', emberAz: 2.3, emberTight: 2, cloudDark: '#75868b', cloudLit: '#ecc6a8',
  moonLight: '#f2b48a', moonPower: 0.95, ambUp: '#7f9296', ambDown: '#4a5b5d', deep: '#1f3d42', body: '#385a5d', lift: '#728c8a', coast: '#66777b', vignette: 0.26,
};

const COLOR = /^#/;
const bake = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' && COLOR.test(v) ? new THREE.Color(v) : v]));
export const LOOKS = Object.fromEntries(Object.entries(LOOK_TEXT).map(([k, v]) => [k, bake({ ...NIGHT, ...v })]));
export const DUSK_LOOK = bake({ ...NIGHT, ...DUSK });
export const DAWN_LOOK = bake({ ...NIGHT, ...DAWN });
export const DAY_LOOK = bake({ ...NIGHT, ...DAY });
export const DAY_LATE_LOOK = bake({ ...NIGHT, ...DAY_LATE });

const LOOK_KEYS = Object.keys(LOOKS.clear);
export const cloneLook = (l) => Object.fromEntries(LOOK_KEYS.map((k) => [k, l[k].isColor ? l[k].clone() : l[k]]));
// Move `into` toward `look` by t, in place. Colours blend in linear light.
export function blendLook(into, look, t) {
  if (t <= 0) return into;
  for (const k of LOOK_KEYS) {
    const v = look[k];
    if (v.isColor) into[k].lerp(v, t); else into[k] += (v - into[k]) * t;
  }
  return into;
}
export const copyLook = (into, look) => blendLook(into, look, 1);
