// World constants shared by the simulation and the renderer.
// Sim space is flat 2D: x = east (screen right), y = north (away from the camera).
// Render space (three.js) is (x, height, -y). See docs/CONTRACT.md.

// The playfield. Ships enter around the north, west and east edges.
export const FIELD = { minX: -100, maxX: 100, minY: -30, maxY: 200 };

// Square region covered by every top-down texture (glow map, rock distance map).
// uv = ((x - cx) / (2*half) + 0.5, (y - cy) / (2*half) + 0.5)
export const MAP = { cx: 0, cy: 85, half: 125 };

// The lighthouse stands at the origin. The lens is this high above the sea.
export const LAMP_H = 36;
// The rock under the lighthouse: a hazard like any other, always present.
export const ROCK = { x: 0, y: 0, r: 11 };
// Where lifeboats put in: a landing on the north-east side of the rock.
export const LANDING = { x: 13, y: 13, r: 7 };

// The world is gently rounded, with the lighthouse at the top of the curve,
// so that a steep playable view still shows a horizon. Visual only: the sim is flat.
export const BEND_K = 0.0004;
export const BEND_R0 = 20;

// Havens. Colour is never the only signal: each has its own flag shape.
export const HAVENS = {
  caul: { name: 'Port Caul', color: '#ff6a4d', flag: 'pennant' },
  stell: { name: 'Stell', color: '#ffe3a0', flag: 'square' },
  sea: { name: 'open sea', color: '#a5d8ff', flag: 'swallowtail' },
  rock: { name: 'Merrow Rock', color: '#ffffff', flag: 'none' },
};

export const STEP = 1 / 60; // fixed simulation step, seconds
