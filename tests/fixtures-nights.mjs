// Small, varied nights that between them use every rule of the sea. The tests run on them, and so does tools/bots.mjs until the
// real charts exist. Ids matter only where the rules look at them (the creature answers the horn from night 10).

const WEST = { kind: 'land', at: [[-106, 14, 18, 13], [-110, 38, 18, 17], [-114, 60, 20, 14], [-107, 88, 18, 19], [-112, 116, 20, 15], [-118, 146, 18, 12]] };
const EAST = { kind: 'land', at: [[108, 34, 20, 15], [113, 62, 18, 18], [114, 88, 19, 13], [108, 116, 17, 20], [115, 142, 20, 14]] };
const CAUL = { id: 'caul', x: -82, y: 60, r: 8, face: -1.5 };
const STELL = { id: 'stell', x: 84, y: 88, r: 8, face: 1.5 };
const SEA = { id: 'sea', x: 8, y: 196, r: 20, face: 0 };

export const NIGHTS = [
  {
    id: 1, title: 'Fixture: one harbour', duration: 170, seed: 101, look: 'clear', sight: 0.35, allow: 2,
    weather: { sea: 0.15, windDir: 0.6, windSpeed: 0.2, fog: 0, rain: 0, snow: 0.1, moon: 0.7, aurora: 0 },
    havens: [CAUL],
    hazards: [
      WEST,
      { kind: 'stack', at: [[-44, 82, 5, 24], [-39, 86, 3, 14]] },
      { kind: 'reef', at: [[-52, 112, 4.5], [-46, 116, 3.5]] },
      { kind: 'reef', at: [[-18, 104, 5], [-11, 107, 4]] },
      { kind: 'reef', at: [[-58, 40, 4]] },
      { kind: 'stack', at: [[30, 92, 5, 22]] },
    ],
    arrivals: [
      { t: 4, kind: 'smack', from: [-20, 200], to: 'caul', name: 'Bonnie Jean' }, { t: 24, kind: 'smack', from: [48, 200], to: 'caul' },
      { t: 46, kind: 'cutter', from: [-64, 200], to: 'caul', mail: true }, { t: 62, kind: 'smack', from: [100, 150], to: 'caul' },
      { t: 80, kind: 'brig', from: [6, 200], to: 'caul' }, { t: 96, kind: 'smack', from: [-46, 200], to: 'caul' }, { t: 108, kind: 'smack', from: [70, 200], to: 'caul' },
    ],
    teach: [{ when: 't:2', text: 'Aim.' }, { when: 'enter:1', text: 'A boat.' }, { when: 'hail:1', text: 'She follows.' }, { when: 'home:1', text: 'Home.' }, { when: 'starve', text: 'Out of breath.' }],
  },
  {
    id: 3, title: 'Fixture: two harbours, fog', duration: 200, seed: 103, look: 'fog', sight: 0.15, allow: 2,
    weather: { sea: 0.2, windDir: 1.2, windSpeed: 0.25, fog: 0.25, rain: 0, snow: 0, moon: 0.3, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: [
      WEST, EAST,
      { kind: 'reef', at: [[-30, 106, 5], [-22, 109, 5], [-13, 108, 4.5]] },
      { kind: 'reef', at: [[26, 106, 5], [34, 109, 4.5]] },
      { kind: 'stack', at: [[-46, 84, 5.5, 26]] },
      { kind: 'stack', at: [[50, 76, 5.5, 24], [55, 72, 3, 12]] },
      { kind: 'reef', at: [[-6, 78, 4.5], [1, 76, 4.5]] },
      { kind: 'shoal', at: [[-66, 92, 7], [-71, 86, 5]] },
      { kind: 'wreck', at: [[64, 98, 2.8]] },
    ],
    banks: [{ x: -20, y: 112, r: 26, density: 0.8 }],
    arrivals: [
      { t: 4, kind: 'smack', from: [-60, 200], to: 'caul' }, { t: 14, kind: 'smack', from: [44, 200], to: 'stell' }, { t: 34, kind: 'cutter', from: [-10, 200], to: 'stell' },
      { t: 48, kind: 'brig', from: [70, 200], to: 'caul' }, { t: 66, kind: 'steamer', from: [-34, 200], to: 'stell' }, { t: 84, kind: 'smack', from: [22, 200], to: 'caul' },
      { t: 98, kind: 'smack', from: [76, 200], to: 'stell' }, { t: 112, kind: 'barge', from: [-80, 200], to: 'caul' }, { t: 126, kind: 'smack', from: [0, 200], to: 'stell' }, { t: 134, kind: 'cutter', from: [-50, 200], to: 'caul' },
    ],
    teach: [{ when: 'horn', text: 'It carries.' }],
  },
  {
    id: 5, title: 'Fixture: false lights', duration: 205, seed: 105, look: 'overcast', sight: 0.2, allow: 2,
    weather: { sea: 0.25, windDir: 2.4, windSpeed: 0.35, fog: 0.05, rain: 0.3, snow: 0, moon: 0.2, aurora: 0 },
    havens: [CAUL, STELL, SEA],
    hazards: [
      WEST, EAST,
      { kind: 'stack', at: [[-34, 108, 6, 27], [-29, 113, 3.5, 15]] },
      { kind: 'reef', at: [[-58, 100, 4.5], [-52, 104, 4]] },
      { kind: 'reef', at: [[10, 120, 5], [18, 122, 4.5]] },
      { kind: 'stack', at: [[56, 112, 5, 22]] },
      { kind: 'reef', at: [[38, 60, 4.5], [45, 57, 4]] },
      { kind: 'reef', at: [[-24, 62, 4.5]] },
    ],
    wreckers: [{ x: -98, y: 112, t: 14 }],
    arrivals: [
      { t: 4, kind: 'smack', from: [-46, 200], to: 'caul' }, { t: 16, kind: 'lugger', from: [100, 168], to: 'caul' }, { t: 30, kind: 'smack', from: [-70, 56], to: 'sea' },
      { t: 42, kind: 'steamer', from: [30, 200], to: 'caul' }, { t: 58, kind: 'cutter', from: [-72, 200], to: 'stell' }, { t: 72, kind: 'smack', from: [74, 84], to: 'sea' },
      { t: 88, kind: 'brig', from: [60, 200], to: 'stell' }, { t: 104, kind: 'smack', from: [-30, 200], to: 'caul' }, { t: 118, kind: 'lugger', from: [-100, 172], to: 'stell' }, { t: 136, kind: 'smack', from: [12, 200], to: 'caul' },
    ],
  },
  {
    id: 6, title: 'Fixture: storm', duration: 210, seed: 106, look: 'storm', sight: 0.15, allow: 3,
    weather: { sea: 0.85, windDir: 1.9, windSpeed: 0.9, fog: 0.05, rain: 0.7, snow: 0, moon: 0, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: [
      WEST, EAST,
      { kind: 'reef', at: [[-16, 108, 5], [-8, 111, 5], [0, 109, 4.5]] },
      { kind: 'stack', at: [[-52, 96, 5.5, 25]] },
      { kind: 'reef', at: [[36, 106, 5], [43, 102, 4.5]] },
      { kind: 'reef', at: [[-34, 52, 4.5]] },
      { kind: 'stack', at: [[26, 66, 5, 21]] },
    ],
    script: [
      { t: 20, type: 'lightning' }, { t: 36, type: 'gust', power: 0.8 }, { t: 58, type: 'lightning' }, { t: 74, type: 'gust', dir: 2.6, power: 1 }, { t: 92, type: 'lightning' },
      { t: 95, type: 'creature', do: 'pass' }, { t: 99, type: 'lightning', x: 10, y: 170 }, { t: 118, type: 'gust', power: 0.9 }, { t: 140, type: 'lightning' }, { t: 150, type: 'weather', to: { sea: 0.5, windSpeed: 0.5, rain: 0.3 }, over: 20 },
    ],
    arrivals: [
      { t: 4, kind: 'steamer', from: [-30, 200], to: 'caul' }, { t: 20, kind: 'smack', from: [40, 200], to: 'stell' }, { t: 34, kind: 'brig', from: [-74, 200], to: 'caul' }, { t: 50, kind: 'smack', from: [6, 200], to: 'caul' },
      { t: 66, kind: 'liner', from: [70, 200], to: 'stell', souls: 240 }, { t: 88, kind: 'whaler', from: [-10, 200], to: 'caul' }, { t: 104, kind: 'smack', from: [90, 190], to: 'stell' }, { t: 120, kind: 'barge', from: [-50, 200], to: 'caul' }, { t: 134, kind: 'smack', from: [24, 200], to: 'stell' },
    ],
    teach: [{ when: 'lost:1', text: 'There will be a boat.' }, { when: 'strike:1', text: 'She has struck.' }],
  },
  {
    id: 7, title: 'Fixture: midnight', duration: 180, seed: 107, look: 'aurora', sight: 0.4, allow: 2,
    weather: { sea: 0.05, windDir: 0, windSpeed: 0.05, fog: 0, rain: 0, snow: 0, moon: 0.6, aurora: 1 },
    havens: [CAUL, STELL, SEA],
    hazards: [WEST, EAST, { kind: 'reef', at: [[-6, 120, 5], [2, 122, 5]] }, { kind: 'stack', at: [[-40, 74, 5, 24]] }, { kind: 'reef', at: [[46, 118, 4.5]] }],
    script: [{ t: 92, type: 'midnight' }, { t: 93, type: 'firework', x: -84, y: 62, color: '#ff6a4d' }, { t: 96, type: 'firework', x: 88, y: 90, color: '#ffe3a0' }, { t: 104, type: 'creature', do: 'answer' }],
    arrivals: [
      { t: 3, kind: 'smack', from: [-50, 200], to: 'caul' }, { t: 9, kind: 'smack', from: [-30, 200], to: 'caul' }, { t: 16, kind: 'smack', from: [50, 200], to: 'stell' }, { t: 24, kind: 'cutter', from: [0, 200], to: 'caul' },
      { t: 34, kind: 'smack', from: [20, 200], to: 'stell' }, { t: 42, kind: 'steamer', from: [80, 200], to: 'stell' }, { t: 50, kind: 'smack', from: [-70, 200], to: 'caul' }, { t: 58, kind: 'smack', from: [-72, 56], to: 'sea' }, { t: 66, kind: 'smack', from: [60, 200], to: 'caul' }, { t: 74, kind: 'barge', from: [36, 200], to: 'stell' },
    ],
  },
  {
    id: 8, title: 'Fixture: ice, and it is awake', duration: 205, seed: 108, look: 'ice', sight: 0.3, allow: 2,
    weather: { sea: 0.12, windDir: 3.0, windSpeed: 0.3, fog: 0, rain: 0, snow: 0.3, moon: 0.5, aurora: 0.2 },
    havens: [CAUL, STELL],
    hazards: [
      WEST, EAST,
      { kind: 'reef', at: [[-26, 118, 5], [-19, 122, 4.5]] }, { kind: 'reef', at: [[30, 116, 5]] }, { kind: 'stack', at: [[-50, 74, 5, 23]] }, { kind: 'reef', at: [[20, 72, 4.5], [27, 70, 4]] },
    ],
    ice: [[-40, 160, 4], [-12, 150, 3.2], [14, 168, 4.6], [44, 152, 3.6], [66, 140, 4.2], [-66, 146, 3], [0, 98, 3.4], [52, 100, 3], [-34, 96, 2.8], [78, 176, 4]].map(([x, y, r]) => ({ x, y, r })),
    creature: { x: 6, y: 150, heading: 1.6 },
    arrivals: [
      { t: 4, kind: 'smack', from: [-60, 200], to: 'caul' }, { t: 18, kind: 'steamer', from: [30, 200], to: 'stell' }, { t: 36, kind: 'cutter', from: [-20, 200], to: 'stell' }, { t: 54, kind: 'brig', from: [70, 200], to: 'caul' },
      { t: 72, kind: 'smack', from: [96, 170], to: 'stell' }, { t: 90, kind: 'smack', from: [-84, 200], to: 'caul' }, { t: 108, kind: 'liner', from: [0, 200], to: 'caul', souls: 210 }, { t: 128, kind: 'smack', from: [50, 200], to: 'stell' },
    ],
  },
  {
    id: 9, title: 'Fixture: the race', duration: 200, seed: 109, look: 'overcast', sight: 0.25, allow: 2,
    weather: { sea: 0.35, windDir: 0.3, windSpeed: 0.4, fog: 0, rain: 0.1, snow: 0, moon: 0.3, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: [WEST, EAST, { kind: 'stack', at: [[-44, 98, 5, 24]] }, { kind: 'reef', at: [[52, 116, 4.5], [58, 112, 4]] }, { kind: 'reef', at: [[-20, 66, 4.5]] }, { kind: 'reef', at: [[30, 64, 4]] }],
    whirls: [{ x: 6, y: 124, r: 24, strength: 1, spin: 1 }],
    currents: [{ x: -46, y: 134, r: 22, dir: 1.6, speed: 1.6 }, { x: 56, y: 146, r: 22, dir: -1.8, speed: 1.6 }],
    creature: { x: 6, y: 92, heading: 1.5 },
    arrivals: [
      { t: 4, kind: 'smack', from: [-60, 200], to: 'caul' }, { t: 16, kind: 'brig', from: [20, 200], to: 'caul' }, { t: 34, kind: 'cutter', from: [-10, 200], to: 'stell' }, { t: 50, kind: 'steamer', from: [80, 200], to: 'stell' },
      { t: 66, kind: 'smack', from: [0, 200], to: 'stell' }, { t: 84, kind: 'whaler', from: [-40, 200], to: 'caul' }, { t: 102, kind: 'smack', from: [60, 200], to: 'caul' }, { t: 120, kind: 'smack', from: [-80, 200], to: 'caul' },
    ],
  },
  {
    id: 11, title: 'Fixture: eleven years late', duration: 210, seed: 111, look: 'dead', sight: 0.15, allow: 2,
    weather: { sea: 0.6, windDir: 0.1, windSpeed: 0.7, fog: 0.1, rain: 0, snow: 0.4, moon: 0.2, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: [
      WEST, EAST,
      { kind: 'reef', at: [[-34, 110, 5], [-26, 113, 5], [-18, 111, 4.5]] }, { kind: 'reef', at: [[22, 114, 5], [29, 111, 4.5]] }, { kind: 'stack', at: [[-54, 88, 5, 24]] }, { kind: 'stack', at: [[48, 92, 5, 24]] }, { kind: 'reef', at: [[-10, 74, 4.5], [-3, 72, 4]] },
    ],
    creature: { x: 0, y: 150, heading: 2 },
    script: [{ t: 60, type: 'gust', power: 0.7 }, { t: 120, type: 'gust', dir: 5, power: 0.8 }],
    arrivals: [
      { t: 4, kind: 'smack', from: [-50, 200], to: 'caul' }, { t: 20, kind: 'steamer', from: [50, 200], to: 'stell' }, { t: 34, kind: 'ghost', from: [-20, 200], to: 'caul', name: 'Annet Grey', souls: 9 }, { t: 42, kind: 'brig', from: [84, 200], to: 'caul' },
      { t: 62, kind: 'cutter', from: [10, 200], to: 'caul' }, { t: 80, kind: 'smack', from: [70, 200], to: 'stell' }, { t: 98, kind: 'whaler', from: [-70, 200], to: 'caul' }, { t: 116, kind: 'smack', from: [30, 200], to: 'stell' }, { t: 130, kind: 'smack', from: [-34, 200], to: 'caul' },
    ],
    teach: [{ when: 'ghost', text: 'Some things you only see where the light is not.' }],
  },
  {
    id: 12, title: 'Fixture: one vessel due out', duration: 240, seed: 112, look: 'last', sight: 0.2, allow: 0,
    weather: { sea: 0.3, windDir: 0, windSpeed: 0.3, fog: 0, rain: 0, snow: 0.3, moon: 0.6, aurora: 0.2 },
    havens: [{ ...CAUL, y: 70 }, { ...STELL, y: 106 }, SEA],
    hazards: [
      WEST, EAST,
      { kind: 'reef', at: [[-86, 50, 7], [-74, 53, 7], [-62, 51, 6.5]] }, { kind: 'reef', at: [[-26, 50, 6], [-14, 52, 7], [-2, 50, 6.5], [10, 52, 7], [22, 50, 7], [34, 52, 7], [46, 50, 7], [58, 51, 7], [70, 52, 7], [82, 50, 7]] },
      { kind: 'stack', at: [[-46, 80, 5, 22]] },
      { kind: 'reef', at: [[-84, 89, 7], [-72, 87, 7], [-60, 89, 6.5], [-48, 87, 7], [-36, 89, 7], [-24, 87, 7], [-12, 89, 7], [0, 87, 6.5], [11, 89, 6]] }, { kind: 'reef', at: [[48, 88, 6], [60, 89, 7], [72, 87, 7], [84, 89, 7]] },
      { kind: 'reef', at: [[-84, 124, 7], [-72, 122, 7], [-60, 124, 7], [-50, 122, 5.5]] }, { kind: 'reef', at: [[-14, 123, 6], [-2, 122, 7], [10, 124, 7], [22, 122, 7], [34, 124, 7], [46, 122, 7], [58, 124, 7], [70, 122, 7], [82, 124, 7]] },
      { kind: 'land', at: [[-70, 158, 13, 12], [-52, 160, 11, 12], [-36, 162, 9, 10], [-24, 161, 7, 9]] }, { kind: 'land', at: [[24, 161, 8, 9], [38, 162, 10, 11], [56, 160, 12, 12], [74, 158, 13, 12]] },
    ],
    finale: { start: { x: 4, y: 24, heading: -1.2 }, gates: [{ x: -44, y: 51, r: 10 }, { x: 30, y: 88, r: 11 }, { x: -32, y: 122, r: 11 }], exit: { x: 0, y: 159, r: 11 } },
    arrivals: [],
    teach: [{ when: 'scrape', text: 'Wide of the corners.' }, { when: 'gate:1', text: 'That is the first.' }, { when: 'gate:3', text: 'North.' }],
  },
];

// The same sea without end: a ship every few seconds, faster as the night goes on.
export const ENDLESS = {
  ...NIGHTS[1], id: 0, title: 'Fixture: endless', endless: true, duration: 36000, seed: 120, allow: 2, teach: [],
  arrivals: Array.from({ length: 400 }, (_, i) => {
    const kinds = ['smack', 'smack', 'cutter', 'brig', 'smack', 'steamer', 'barge'], x = ((i * 73) % 170) - 85;
    return { t: 3 + 16 * i * (1 - Math.min(0.55, i * 0.006)), kind: kinds[(i * 5) % kinds.length], from: [x, 200], to: i % 2 ? 'stell' : 'caul' };
  }).sort((a, b) => a.t - b.t),
};
