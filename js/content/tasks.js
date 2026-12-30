// Work on the lamp, paid for in hours of winter daylight. Turns a save into the simulation's loadout.
import { PLACES } from './story.js';

// from: first day the task is offered (day n follows night n). step(L) applies one level.
export const TASKS = [
  { id: 'lens', from: 1, max: 3, cost: 1, name: 'Polish the lens', effect: 'The beam reaches further.', step: (L) => { L.reach *= 1.1; } },
  { id: 'wick', from: 1, max: 3, cost: 1, name: 'Trim the wicks', effect: 'Burning costs less pressure.', step: (L) => { L.drain *= 0.88; } },
  { id: 'pump', from: 1, max: 3, cost: 1, name: 'Repack the pump', effect: 'Pressure comes back faster.', step: (L) => { L.regen *= 1.18; } },
  { id: 'hand', from: 2, max: 3, cost: 1, name: 'Practise a slow hand', effect: 'The sea holds the light for longer.', step: (L) => { L.glowLife *= 1.14; } },
  { id: 'bearing', from: 2, max: 2, cost: 1, name: 'Grease the bearings', effect: 'The lamp swings faster.', step: (L) => { L.slew *= 1.25; } },
  { id: 'mirror', from: 3, max: 2, cost: 1, name: 'Silver the reflector', effect: 'A wider pool of light.', step: (L) => { L.radius *= 1.12; } },
  { id: 'horn', from: 3, max: 1, cost: 2, name: 'New reed for the horn', effect: 'It holds ships longer, and is ready sooner.', step: (L) => { L.hornLevel = 2; } },
  { id: 'rockets', from: 4, max: 3, cost: 1, name: 'Dry out more rockets', effect: 'One more rocket every night.', step: (L) => { L.rockets += 1; } },
  { id: 'chart', from: 2, max: 2, cost: 1, name: 'Ink in the chart', effect: 'Crews remember the rocks you show them for longer.', step: (L) => { L.seenLife *= 1.6; } },
  { id: 'caulk', from: 5, max: 1, cost: 2, name: 'Send caulking to the fleet', effect: 'Smacks and cutters survive one strike.', step: (L) => { L.hull = 1; } },
];

export const HORN_FROM = 3; // the night the horn is first usable
export const ROCKETS_FROM = 4;

export const baseLoadout = () => ({ reach: 1, radius: 1, drain: 1, regen: 1, slew: 1, glowLife: 1, seenLife: 1, hornLevel: 0, hornCool: 1, rockets: 0, boatLife: 1, hull: 0 });

// save: { levels: {taskId: n}, placesRead: [ids] }
export function loadoutFor(save, night) {
  const L = baseLoadout();
  if (night >= HORN_FROM) L.hornLevel = 1;
  if (night >= ROCKETS_FROM) L.rockets = 1;
  for (const t of TASKS) for (let i = 0; i < (save.levels?.[t.id] || 0); i++) t.step(L);
  for (const p of PLACES) {
    if (!p.perk || !save.placesRead?.includes(p.id)) continue;
    for (const [k, v] of Object.entries(p.perk)) L[k] *= v;
  }
  return L;
}

// A fair, middling lamp for the endless and daily seas, the same for everyone.
export const endlessLoadout = () => {
  const L = baseLoadout();
  const levels = { lens: 2, wick: 1, pump: 2, hand: 1, bearing: 1, mirror: 1, horn: 1, rockets: 1, chart: 1 };
  L.hornLevel = 1; L.rockets = 1;
  for (const t of TASKS) for (let i = 0; i < (levels[t.id] || 0); i++) t.step(L);
  return L;
};

export const HOURS_BASE = 2;
export const hoursEarned = ({ lost, allHome }) => HOURS_BASE + (lost === 0 ? 1 : 0) + (allHome ? 1 : 0);
