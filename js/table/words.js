// What the table says: the printed names of things, and what the keeper writes under the chart when something has been done to it.
import { HAVENS as PORTS } from '../core/const.js';
import { TAU } from '../core/math.js';
import { inWords, capital } from '../ui/dom.js';
import { MILE } from './draw.js';

export const NAMES = { stack: 'Stack', reef: 'Reef', shoal: 'Sandbank', wreck: 'Wreck', whirl: 'Whirl', current: 'Current', fog: 'Fog bank', fire: 'Wreckers’ fire', rubber: 'Rub out' };
export const HOW = {
  stack: 'Tap the water, and there it stands.', reef: 'Drag a line, and the rocks follow it.', shoal: 'Drag a line of sand.', wreck: 'Tap where she lies.',
  whirl: 'Tap where it turns.', current: 'Drag the way it runs. Longer is faster.', fog: 'Tap where it hangs.', fire: 'Tap the coast.', rubber: 'Tap anything of yours to rub it out.',
};
const MADE = { stack: 'put in', reef: 'drawn', shoal: 'drawn', wreck: 'marked', whirl: 'marked', current: 'drawn', fog: 'drawn', fire: 'marked' };
export const made = (kind) => `${NAMES[kind]} ${MADE[kind]}`;
export const FULL = {
  rock: 'Sixty stones. The sea will hold no more.', whirl: 'Four whirls is as many as it will carry.', current: 'Six currents, and no water left to run in.',
  fog: 'Four banks of fog are plenty.', fire: 'They never lit more than four.',
};

const names = (list) => list.map((id) => PORTS[id].name);
export const shutWords = (p) => (p.havens.length > 1 ? 'No way in to either harbour' : `No way in to ${names(p.havens)[0]}`);
export const leaveOpen = (list) => { const shut = [...new Set(list.flatMap((p) => p.havens))]; return shut.length > 1 ? 'Leave them a way in.' : `Leave a way in to ${names(shut)[0]}.`; };

// What the harbour office has to say about a night.
export function dueWords(night) {
  const n = night.arrivals.length, out = night.arrivals.filter((a) => a.to === 'sea').length, lost = night.allow;
  return `${capital(inWords(n))} due${out ? `, ${inWords(out)} outward` : ''}. ${capital(inWords(lost))} may be lost.`;
}

// Where a place on the chart is, for somebody who cannot see it.
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export function whereWords(x, y) {
  const miles = Math.round(Math.hypot(x, y) / MILE);
  return miles ? `${miles} ${miles === 1 ? 'mile' : 'miles'} ${POINTS[Math.round((((Math.atan2(x, y) / TAU) * 8) + 8)) % 8]} of the light` : 'At the light';
}
