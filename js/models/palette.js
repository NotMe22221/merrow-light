// Every paint, stone and cloth on the coast. Display colours from docs/ART.md, converted to linear light by ink().
// ink(colour, gloss, snow, glow, vary). Gloss under 0.08 means cloth: the renderer lets lamplight through it.
import { ink } from './kit.js';

export const INK = {
  // The tower and its station
  white: ink('#e4e3d9', 0.22, 0.5, 0, 0.035),
  red: ink('#d8402c', 0.3, 0.5, 0, 0.05),
  granite: ink('#868a84', 0.12, 1, 0, 0.09),
  graniteDark: ink('#5f6663', 0.14, 1, 0, 0.09),
  limewash: ink('#d3d2c5', 0.09, 0.7, 0, 0.05),
  slate: ink('#48555a', 0.34, 1, 0, 0.12),
  lead: ink('#6b7678', 0.4, 0.8, 0, 0.05),
  iron: ink('#2b3436', 0.42, 0.5, 0, 0.06),
  black: ink('#1b2123', 0.45, 0.4, 0, 0.06),
  brass: ink('#a9803a', 0.8, 0.2, 0, 0.06),
  copper: ink('#3f6a5e', 0.35, 0.8, 0, 0.06), // roofs gone green
  doorGreen: ink('#23483f', 0.35, 0.3, 0, 0.05),
  plank: ink('#7d6d55', 0.1, 0.8, 0, 0.12),
  plankDark: ink('#4d4337', 0.1, 0.8, 0, 0.12),
  tar: ink('#23262a', 0.3, 0.7, 0, 0.1),
  turf: ink('#4d5238', 0.09, 1, 0, 0.12),
  brick: ink('#744435', 0.1, 0.8, 0, 0.14),
  rust: ink('#7a452c', 0.12, 0.6, 0, 0.12),
  soot: ink('#1a1a1a', 0.09, 0.2, 0, 0.05),
  linen: ink('#dfe0d8', 0.0, 0.2, 0, 0.04),
  wool: ink('#7d3630', 0.0, 0.2, 0, 0.05),
  snow: ink('#dfe9e4', 0.1, 1, 0, 0.03),

  // Light
  window: ink('#ffcf8f', 0.5, 0, 1, 0.06),
  windowDark: ink('#1c2a2c', 0.85, 0, 0, 0.1),
  lantern: ink('#ffdca6', 0.5, 0, 1, 0),
  ember: ink('#ff8a3c', 0.09, 0, 1, 0.2),
  port: ink('#ff4a36', 0.4, 0, 0.9, 0),
  starboard: ink('#5fe0a0', 0.4, 0, 0.9, 0),

  // Rock
  rockWet: ink('#212c2b', 0.7, 0.15, 0, 0.12),
  rock: ink('#465350', 0.18, 1, 0, 0.13),
  rockPale: ink('#66706a', 0.1, 1, 0, 0.12),
  rockWarm: ink('#5a4e41', 0.12, 1, 0, 0.12),
  weed: ink('#2d3322', 0.65, 0, 0, 0.16),
  barnacle: ink('#77796c', 0.25, 0, 0, 0.12),
  guano: ink('#b9beb2', 0.1, 0.9, 0, 0.08),
  moor: ink('#4a4a33', 0.09, 1, 0, 0.13),
  heather: ink('#463a34', 0.09, 1, 0, 0.13),
  grass: ink('#566042', 0.09, 1, 0, 0.12),
  sand: ink('#9a8b6b', 0.12, 0.2, 0, 0.05),

  // Ships
  hullBlack: ink('#23292b', 0.45, 0.2, 0, 0.05),
  hullGreen: ink('#1f4a40', 0.42, 0.2, 0, 0.05),
  hullGrey: ink('#5b6a6c', 0.4, 0.2, 0, 0.05),
  hullBrown: ink('#4a3527', 0.35, 0.2, 0, 0.07),
  paintWhite: ink('#d9d9ce', 0.35, 0.3, 0, 0.04),
  ochre: ink('#b1893f', 0.35, 0.2, 0, 0.05),
  oxblood: ink('#6d2f26', 0.35, 0.2, 0, 0.06),
  redLead: ink('#8c3d2c', 0.3, 0, 0, 0.07),
  coppered: ink('#6f6a4c', 0.4, 0, 0, 0.1),
  deck: ink('#a2947a', 0.16, 0.22, 0, 0.09),
  deckDark: ink('#7b6d58', 0.16, 0.22, 0, 0.1),
  hatch: ink('#585647', 0.1, 0.45, 0, 0.08),
  varnish: ink('#9a6f3e', 0.45, 0.2, 0, 0.06),
  spar: ink('#b08a57', 0.3, 0.2, 0, 0.05),
  sparDark: ink('#5b4630', 0.25, 0.2, 0, 0.06),
  hemp: ink('#3d372f', 0.1, 0.1, 0, 0.05),
  canvas: ink('#d2cab4', 0, 0.06, 0, 0.03),
  canvasOld: ink('#b3aa93', 0, 0.06, 0, 0.05),
  tan: ink('#7c4630', 0, 0.06, 0, 0.05),
  tanDark: ink('#573529', 0, 0.06, 0, 0.06),
  ghostSail: ink('#a9b8ae', 0, 0, 0, 0.08),
  coal: ink('#1a1c1f', 0.6, 0.06, 0, 0.35),
  buff: ink('#b58a55', 0.3, 0.3, 0, 0.05),

  // People
  coat: ink('#26323a', 0.09, 0.2, 0, 0.08),
  oilskin: ink('#8d7a37', 0.4, 0.1, 0, 0.08),
  shawl: ink('#5c4a50', 0.09, 0.2, 0, 0.12),
  skin: ink('#c79a7c', 0.1, 0, 0, 0.03),
  gull: ink('#d6dad6', 0.09, 0, 0, 0.05),
};
