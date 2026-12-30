// buildHazard: everything the sea breaks on. The heavy lifting is in rocks.js, land.js and merrow.js.
import { Mesh, part } from './kit.js';
import { reef, shoal, stack, wreck } from './rocks.js';
import { land } from './land.js';
import { merrow } from './merrow.js';

const BUILD = { rock: merrow, stack, reef, shoal, wreck, land };

export function buildHazard(hazard, field) {
  const m = new Mesh(hazard.seed);
  BUILD[hazard.kind](m, hazard, field);
  return { parts: [part(hazard.kind, m)], anchors: {}, size: { r: hazard.bound, h: hazard.top } };
}
