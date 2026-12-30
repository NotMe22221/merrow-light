// Every vessel in the game. Units are world units and seconds; the field is about 200 x 230 units.
// len/beam: hull size. speed: cruising. turn: radians/s at cruising speed. hull: strikes she survives + 1.
// sail 0..1: how much the wind helps or hinders. draught: shoals ground anything with draught >= 1.
// mast: height of the masthead (labels and lanterns sit there). wake: foam strength.
export const SHIP_TYPES = {
  smack:    { label: 'Fishing smack', len: 7.5, beam: 2.6, speed: 5.0, turn: 0.95, accel: 1.6, hull: 1, souls: [3, 6],     sail: 0.5, draught: 0, mast: 8.0,  wake: 0.5 },
  cutter:   { label: 'Mail cutter',   len: 9.0, beam: 2.7, speed: 7.4, turn: 1.00, accel: 2.2, hull: 1, souls: [8, 14],    sail: 0.7, draught: 0, mast: 11.0, wake: 0.8 },
  brig:     { label: 'Brig',          len: 12.5, beam: 3.6, speed: 4.7, turn: 0.58, accel: 1.0, hull: 2, souls: [11, 18],  sail: 0.8, draught: 1, mast: 13.5, wake: 0.7 },
  steamer:  { label: 'Steamer',       len: 15.0, beam: 4.0, speed: 5.6, turn: 0.38, accel: 0.8, hull: 3, souls: [22, 60],  sail: 0.0, draught: 1, mast: 10.5, wake: 1.0 },
  barge:    { label: 'Coal barge',    len: 13.0, beam: 4.4, speed: 3.3, turn: 0.36, accel: 0.6, hull: 2, souls: [2, 4],    sail: 0.4, draught: 0, mast: 10.0, wake: 0.6 },
  whaler:   { label: 'Whaler',        len: 13.0, beam: 4.0, speed: 5.1, turn: 0.52, accel: 0.9, hull: 2, souls: [24, 34],  sail: 0.6, draught: 1, mast: 13.0, wake: 0.8 },
  liner:    { label: 'Liner',         len: 23.0, beam: 5.4, speed: 4.6, turn: 0.26, accel: 0.5, hull: 4, souls: [180, 420], sail: 0.0, draught: 1, mast: 15.0, wake: 1.2 },
  lugger:   { label: 'Lugger, no lamp', len: 8.0, beam: 2.7, speed: 6.2, turn: 0.92, accel: 1.8, hull: 1, souls: [4, 7],   sail: 0.6, draught: 0, mast: 9.0,  wake: 0.5, dark: true },
  lifeboat: { label: 'Lifeboat',      len: 3.6, beam: 1.5, speed: 2.7, turn: 1.40, accel: 1.4, hull: 1, souls: [1, 60],    sail: 0.0, draught: 0, mast: 2.4,  wake: 0.25 },
  ghost:    { label: 'Brig',          len: 12.5, beam: 3.6, speed: 4.2, turn: 0.60, accel: 1.0, hull: 1, souls: [9, 9],    sail: 0.0, draught: 1, mast: 13.5, wake: 0.0, ghost: true },
};
export const KINDS = Object.keys(SHIP_TYPES);
