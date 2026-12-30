// buildLighthouse: the tower, its lantern and lens, and the keepers' station on the rock around it.
import { Mesh, part } from './kit.js';
import { bakeOcclusion } from './occlude.js';
import { station } from './station.js';
import { FLOOR, keeper, lantern, lens, tower } from './tower.js';
import { LAMP_H, LANDING } from '../core/const.js';

const KEEPER = 2.62; // the bearing the keeper looks out on

export function buildLighthouse() {
  const m = new Mesh(9), yard = new Mesh(8), glass = new Mesh(2), glow = new Mesh(3), brass = new Mesh(4), man = new Mesh(5);
  const { windows } = tower(m);
  lantern(m, glass);
  bakeOcclusion(m, { cell: 0.3, strength: 0.85 });
  const { lights, smoke } = station(yard);
  bakeOcclusion(yard, { cell: 0.27, strength: 0.85 });
  lens(glow, brass, m);
  const stands = keeper(man, KEEPER);
  const pivot = [0, LAMP_H, 0];
  return {
    parts: [part('tower', m), part('station', yard), part('keeper', man), part('glass', glass, 'glass'), part('lens', glow, 'glow', { pivot }), part('frame', brass, 'solid', { pivot })],
    anchors: { lens: pivot, windows: [...windows, ...lights], chimney: smoke, gallery: [0, FLOOR, 0], landing: [LANDING.x, 0, -LANDING.y], keeper: stands },
    size: { r: 14, h: 44 },
  };
}
