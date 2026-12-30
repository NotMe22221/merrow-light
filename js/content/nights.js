// The twelve charts, and everybody who is due on them. Units are world units and seconds; headings are nautical radians.
//
// Three kinds of thing are on every chart. The coast and the four stacks never move: players learn them. The reef does move. It lies
// round a point north of the light, and from night to night it turns slowly clockwise, because something under it keeps turning over.
// Its three parts keep their names: the Crescent (long, awash, always in the way), the Elders (three small rocks in a row, never where
// they were left) and the Sow (one fat rock and her piglet).

// ---- the coast -------------------------------------------------------------------------------------------------------

export const COAST = [
  // West: the Nab, Caul bay, Caul Head, and the long shore north of it.
  { id: 'west-coast', kind: 'land', at: [[-108, -16, 18, 13], [-106, 6, 17, 16], [-97, 26, 13, 14], [-89, 29, 7.5, 9], [-117, 52, 21, 18], [-101, 76, 12, 20], [-92, 78, 6.5, 11], [-110, 95, 15, 15], [-118, 113, 16, 11]] },
  // East: the Ness, Stell bay, and Stell Point, which hooks round to the north of it.
  { id: 'east-coast', kind: 'land', at: [[110, -14, 19, 13], [108, 10, 17, 15], [103, 32, 14, 13], [92, 43, 11, 17], [84, 45.5, 6.5, 10], [113, 60, 16, 12], [117, 84, 21, 16], [100, 104, 13, 19], [89, 107, 7.5, 13], [82, 110, 4.6, 8], [116, 124, 16, 12]] },
];

// Tall enough to throw a shadow from the lamp. Each guards a way home: the Tooth stands off Caul for ships from the north-east, the
// Deacon in the middle of everything, and Long Meg, with the Bairn at her skirts, off Stell for ships from the north-west.
export const STACKS = [
  { id: 'tooth', kind: 'stack', at: [[-56, 80, 5, 27], [-51.8, 83.6, 2.8, 14]] },
  { id: 'deacon', kind: 'stack', at: [[14, 86, 5.6, 29]] },
  { id: 'long-meg', kind: 'stack', at: [[44, 98, 5.4, 32], [48, 94.5, 3.6, 17]] },
  { id: 'bairn', kind: 'stack', at: [[51, 68, 3.4, 14]] },
];

export const CAUL = { id: 'caul', x: -79, y: 52, r: 8, face: -1.45 };
export const STELL = { id: 'stell', x: 82, y: 72, r: 8, face: 1.5 };
export const SEA_GATE = { id: 'sea', x: 2, y: 196, r: 20, face: 0 };

// ---- the reef --------------------------------------------------------------------------------------------------------

export const PIVOT = { x: 0, y: 95 };
const tenth = (v) => Math.round(v * 10) / 10;
const DEG = Math.PI / 180;

// Rocks laid along an arc about the pivot, from one bearing to another, `out` units away (one distance, or one for each stone).
// rocks: the radii of the stones, grouped into rocks. Each rock has to be found by itself: the lamp on one does not show the next.
export function ledge(name, from, to, out, rocks) {
  const n = rocks.flat().length;
  let i = 0;
  const lay = (r) => {
    const a = (from + ((to - from) * i) / Math.max(1, n - 1)) * DEG, d = Array.isArray(out) ? out[i] : out;
    i++;
    return [tenth(PIVOT.x + Math.sin(a) * d), tenth(PIVOT.y + Math.cos(a) * d), r];
  };
  return rocks.map((radii, k) => ({ id: rocks.length > 1 ? `${name}-${k + 1}` : name, kind: 'reef', at: radii.map(lay) }));
}

// Rocks put down one by one: a list of rocks, each a list of stones [x, y, radius].
const wall = (name, rocks) => rocks.map((at, k) => ({ id: `${name}-${k + 1}`, kind: 'reef', at }));

const chart = (...reef) => [...COAST, ...STACKS, ...reef.flat()];

// ---- who is due ------------------------------------------------------------------------------------------------------

const due = (t, kind, from, to, more) => ({ t, kind, from, to, ...more });
const BONNIE_JEAN = { name: 'Bonnie Jean' }, ANNIE_LAURIE = { name: 'Annie Laurie', mail: true }, CLYDE_MAID = { name: 'Clyde Maid' }, PATIENCE = { name: 'Patience' };
// Where a fire can be set, low and shaded on one side, to look like a harbour.
export const FIRES = { point: { x: 77, y: 106 }, head: { x: -87, y: 76 }, ness: { x: 80, y: 44 }, nab: { x: -84, y: 28 } };
// Outward bound: they are first seen in the mouth of the harbour they are leaving.
const OUT_OF_CAUL = [-85, 48], OUT_OF_STELL = [84, 72];

// Midnight, over the bells: Caul first, then Stell, then everybody. Nothing goes up after that, so that the silence is a real one.
const FIREWORKS = [
  [161.2, -92, 60, '#ff6a4d'], [162.1, -84, 66, '#ffd27a'], [163.3, -96, 52, '#ff6a4d'], [164.6, 94, 80, '#ffe38a'], [165.4, 88, 70, '#ff9a5c'], [166.6, 98, 74, '#ffe38a'],
  [168.0, -88, 58, '#ffd27a'], [168.5, 92, 78, '#ff6a4d'], [169.3, -80, 64, '#8fd6ff'], [169.9, 86, 72, '#8fd6ff'], [170.8, -94, 62, '#ffd27a'], [171.6, 95, 76, '#ffe38a'],
].map(([t, x, y, color]) => ({ t, type: 'firework', x, y, color }));

export const NIGHTS = [

  // 1. Put ashore. One harbour, wide water, and a single bar of reef between the Tooth and the Deacon.
  {
    id: 1, date: '25 December 1899', title: 'Put ashore', duration: 150, seed: 1, look: 'clear', allow: 3, sight: 0.15,
    weather: { sea: 0.16, windDir: 1.57, windSpeed: 0.15, fog: 0, rain: 0, snow: 0.12, moon: 0.7, aurora: 0 },
    havens: [CAUL],
    hazards: chart(ledge('crescent', 208, 270, 31, [[3, 4.2], [5, 4.4, 3.4]])),
    arrivals: [
      due(3, 'smack', [6, 157], 'caul', BONNIE_JEAN),   // straight for the Tooth, and nothing else on the sea for half a minute
      due(31, 'smack', [88, 152], 'caul'),              // from the other side: the crescent, and a long time in the light
      due(55, 'smack', [22, 194], 'caul'),
      due(78, 'smack', [93, 157], 'caul'),              // two together
      due(84, 'smack', [42, 194], 'caul'),
      due(108, 'smack', [-38, 190], 'caul'),            // and one who knows the way
    ],
  },

  // 2. The chart is wrong. A broken ring: the crescent has gone round to the west, three rocks have come up in the north-east, and
  // there is one in the south that was never on anybody's chart. Both harbours are open and the courses cross.
  {
    id: 2, date: '26 December 1899', title: 'The chart is wrong', duration: 180, seed: 2, look: 'overcast', allow: 3, sight: 0.15,
    weather: { sea: 0.22, windDir: 0.8, windSpeed: 0.25, fog: 0, rain: 0, snow: 0.2, moon: 0.55, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: chart(ledge('crescent', 230, 302, 33, [[3.2, 4.4, 4.6], [5, 4.4, 3]]), ledge('elders', 28, 64, 27, [[3.2], [3.8], [3]]), ledge('sow', 164, 184, [37, 36], [[4.4, 2.8]])),
    arrivals: [
      due(3, 'smack', [24, 194], 'caul'),
      due(16, 'smack', [-84, 170], 'stell'),            // the first for Stell, onto a rock that is on nobody's chart
      due(31, 'smack', [50, 194], 'caul', BONNIE_JEAN),
      due(47, 'cutter', [76, 180], 'caul', ANNIE_LAURIE),
      due(54, 'barge', [-20, 194], 'stell', PATIENCE),
      due(72, 'smack', [-60, 194], 'stell'),
      due(85, 'smack', [60, 194], 'caul'),
      due(98, 'smack', [-92, 160], 'stell'),            // the two of them cross over the middle of the ring
      due(115, 'smack', [18, 194], 'caul'),
      due(136, 'smack', [-30, 194], 'caul'),
    ],
  },

  // 3. Fog. The shears: two long blades with the pivot between them, and banks of fog drifting through.
  {
    id: 3, date: '27 December 1899', title: 'Fog', duration: 195, seed: 3, look: 'fog', allow: 3, sight: 0.1,
    weather: { sea: 0.15, windDir: 1.1, windSpeed: 0.18, fog: 0.34, rain: 0, snow: 0, moon: 0.4, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: chart(ledge('crescent', 246, 318, [32, 33, 33, 32, 31, 30], [[3, 4.4], [5, 5], [4.2, 3]]), ledge('elders', 57, 118, [33, 34.5, 37.5, 39.5], [[3.4], [4.2], [4], [3.4]]), ledge('sow', 184, 204, [40, 38], [[5, 2.8]])),
    banks: [{ x: -58, y: 128, r: 24, density: 0.8 }, { x: 4, y: 116, r: 20, density: 0.7 }, { x: 58, y: 134, r: 26, density: 0.8 }, { x: -22, y: 62, r: 18, density: 0.6 }],
    arrivals: [
      due(3, 'smack', [18, 194], 'caul'),
      due(16, 'smack', [-30, 194], 'stell'),
      due(28, 'steamer', [-92, 160], 'stell', CLYDE_MAID), // the crossing: these two meet in the gap unless somebody sounds the horn
      due(28, 'smack', [84, 170], 'caul'),
      due(56, 'cutter', [14, 194], 'caul'),
      due(66, 'smack', [-60, 194], 'stell'),
      due(82, 'smack', [90, 162], 'caul'),
      due(90, 'brig', [0, 194], 'stell'),
      due(100, 'smack', [-84, 170], 'stell'),
      due(110, 'smack', [76, 180], 'caul'),
      due(120, 'steamer', [20, 194], 'caul'),
      due(142, 'smack', [-44, 194], 'caul'),
    ],
  },

  // 4. Rain on the glass. The sickle, with its handle toward the Tooth. The stacks do the work tonight: most courses run through the
  // dark water behind the Deacon and Long Meg, and the road has to bend round it.
  {
    id: 4, date: '28 December 1899', title: 'Rain on the glass', duration: 200, seed: 4, look: 'rain', allow: 2, sight: 0.12,
    weather: { sea: 0.38, windDir: 0.9, windSpeed: 0.5, fog: 0.1, rain: 0.6, snow: 0, moon: 0.2, aurora: 0 },
    havens: [CAUL, STELL, SEA_GATE],
    hazards: chart(ledge('crescent', 244, 360, [34, 34, 33, 33, 32, 31, 30, 30], [[2.6, 3.4], [4.2, 4.8], [5, 4.4], [3.6, 2.8]]), ledge('elders', 124, 152, [38, 40, 41], [[3], [3.6], [3]]), ledge('sow', 208, 230, [42, 38], [[5.4, 3]])),
    arrivals: [
      due(3, 'smack', OUT_OF_STELL, 'sea'),
      due(13, 'smack', [14, 194], 'caul', BONNIE_JEAN),
      due(25, 'smack', [92, 158], 'caul'),
      due(52, 'smack', OUT_OF_CAUL, 'sea'),
      due(55, 'brig', [-60, 194], 'stell'),
      due(59, 'cutter', [90, 162], 'caul', ANNIE_LAURIE),
      due(72, 'smack', [20, 194], 'caul'),
      due(75, 'smack', OUT_OF_STELL, 'sea'),
      due(92, 'smack', [84, 170], 'caul'),
      due(96, 'steamer', [-97, 130], 'stell'),
      due(119, 'smack', [-97, 136], 'stell'),
      due(123, 'smack', OUT_OF_CAUL, 'sea'),
      due(127, 'whaler', [10, 194], 'stell'),
      due(146, 'smack', [-24, 194], 'caul'),
    ],
  },

  // 5. False lights. The hook: the crescent has come over the top and curls down toward the Deacon. There is a fire on Stell Point,
  // where a captain coming down from the north would look for a harbour, and when it goes out there will be another somewhere else.
  {
    id: 5, date: '29 December 1899', title: 'False lights', duration: 205, seed: 5, look: 'clear', allow: 3, sight: 0.15,
    weather: { sea: 0.3, windDir: 1.7, windSpeed: 0.35, fog: 0, rain: 0, snow: 0, moon: 0.08, aurora: 0 },
    havens: [CAUL, STELL, SEA_GATE],
    hazards: chart(ledge('crescent', 274, 424, [31, 31, 31, 31, 30, 29, 24, 14], [[3.2, 4.4], [5, 5.2], [5, 4.4], [4, 3.6]]), ledge('elders', 138, 168, 42, [[3], [3.6], [3]]), ledge('sow', 214, 236, [38, 34], [[5.8, 3]])),
    wreckers: [{ id: 'fire', ...FIRES.point, t: 7, sites: [FIRES.point, FIRES.head, FIRES.ness].map((f) => [f.x, f.y]) }],
    arrivals: [
      due(3, 'smack', [-16, 194], 'stell'),
      due(22, 'smack', [84, 170], 'caul'),
      due(30, 'barge', [-36, 194], 'stell', PATIENCE),
      due(46, 'cutter', [24, 194], 'caul', ANNIE_LAURIE),
      due(51, 'lugger', [18, 194], 'caul'),              // no lamp: she comes down close behind the mail, and may use her road
      due(75, 'smack', [-97, 136], 'stell'),
      due(86, 'brig', [-60, 194], 'stell'),
      due(95, 'smack', OUT_OF_STELL, 'sea'),
      due(99, 'steamer', [20, 194], 'caul'),
      due(117, 'smack', [84, 170], 'caul'),
      due(130, 'smack', [-30, 194], 'stell'),
      due(142, 'lugger', [-97, 130], 'stell'),           // and another, right across the light
      due(156, 'smack', [-50, 194], 'caul'),
    ],
  },

  // 6. The glass is falling. The anvil, square across the north, with a storm breaking on it. Fewer ships and heavier ones.
  {
    id: 6, date: '30 December 1899', title: 'The glass is falling', duration: 210, seed: 6, look: 'storm', allow: 3, sight: 0.1,
    weather: { sea: 0.9, windDir: 2.36, windSpeed: 0.9, fog: 0.05, rain: 0.7, snow: 0, moon: 0, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: chart(ledge('crescent', 326, 392, [28, 23, 21, 23, 28], [[4.6, 7.6], [8.6, 7.4, 3.8]]), ledge('elders', 152, 184, 42, [[3], [3.8], [3.2]]), ledge('sow', 236, 260, [35, 31], [[6.6, 3.6]])),
    arrivals: [
      due(3, 'brig', [-30, 194], 'caul'),
      due(14, 'smack', [45, 194], 'caul', BONNIE_JEAN),
      due(29, 'steamer', [-50, 194], 'stell', CLYDE_MAID),
      due(42, 'smack', [84, 170], 'caul'),
      due(52, 'whaler', [-84, 170], 'stell'),
      due(66, 'cutter', [60, 194], 'caul'),
      due(74, 'smack', [-76, 180], 'stell'),
      due(94, 'smack', [45, 194], 'caul'),
      due(103, 'smack', [-84, 170], 'stell'),
      due(107, 'brig', [76, 180], 'caul'),
      due(112, 'liner', [-10, 194], 'stell'),
      due(127, 'smack', [84, 170], 'caul'),
      due(138, 'barge', [44, 194], 'caul'),
      due(144, 'smack', [-76, 180], 'stell'),
      due(158, 'brig', [0, 194], 'stell'),
    ],
    script: [
      { t: 12, type: 'lightning' }, { t: 26, type: 'gust', power: 0.7 }, { t: 41, type: 'lightning' }, { t: 55, type: 'gust', power: 0.9 },
      { t: 70, type: 'lightning' }, { t: 90, type: 'gust', dir: 2.9, power: 0.9 }, { t: 104, type: 'lightning' },
      { t: 137, type: 'creature', do: 'pass' }, { t: 141, type: 'lightning', x: -20, y: 170, power: 1 }, { t: 147, type: 'lightning', x: 30, y: 160, power: 1 },
      { t: 160, type: 'gust', dir: 1.5, power: 0.8 }, { t: 168, type: 'weather', to: { windSpeed: 0.55, rain: 0.4, sea: 0.7 }, over: 25 },
    ],
  },

  // 7. The last night of the century. One small smile of reef and all the open water in the world, full of lanterns.
  {
    id: 7, date: '31 December 1899', title: 'The last night of the century', duration: 230, seed: 7, look: 'aurora', allow: 3, sight: 0.4,
    weather: { sea: 0.05, windDir: 0, windSpeed: 0.02, fog: 0, rain: 0, snow: 0, moon: 0.15, aurora: 1 },
    havens: [CAUL, STELL, SEA_GATE],
    hazards: chart(ledge('crescent', 325, 395, 27, [[3, 4, 4.4], [4.6, 4.2, 3]])),
    arrivals: [
      due(3, 'smack', [20, 194], 'caul'),
      due(14, 'smack', [-84, 170], 'stell'),
      due(26, 'smack', [94, 154], 'caul'),
      due(32, 'smack', [30, 194], 'caul', BONNIE_JEAN),   // the western crossroads: these two
      due(34.3, 'smack', [-92, 160], 'stell'),
      due(46, 'steamer', [-50, 194], 'stell', CLYDE_MAID),
      due(54, 'smack', [-30, 194], 'stell'),
      due(66, 'smack', [76, 180], 'caul'),
      due(73, 'brig', [10, 194], 'caul'),
      due(84, 'smack', [60, 194], 'caul'),
      due(94, 'cutter', [40, 194], 'caul', ANNIE_LAURIE),
      due(96, 'smack', [-84, 170], 'stell'),              // over the top of the smile: these two
      due(101, 'smack', [76, 180], 'caul'),
      due(107, 'smack', [30, 194], 'caul'),
      due(112, 'whaler', [-30, 194], 'stell'),            // the eastern crossroads: and these
      due(119, 'smack', [94, 154], 'caul'),
      due(129, 'liner', [-20, 194], 'stell', { name: 'Lady Augusta' }),
      due(134, 'smack', [76, 180], 'caul'),
      due(138, 'smack', [20, 194], 'caul'),
      due(186, 'smack', [-30, 194], 'caul'),
    ],
    script: [
      { t: 160, type: 'midnight' }, ...FIREWORKS,
      { t: 194, type: 'creature', do: 'answer' }, // after the bells, one verse of a song and four seconds of nothing
    ],
  },

  // 8. Ice. The portcullis: five separate rocks across the north, and the floes coming down through the bars. It is in the water tonight,
  // going round and round in the deep part between the ice and the reef.
  {
    id: 8, date: '1 January 1900', title: 'Ice', duration: 210, seed: 8, look: 'ice', allow: 2, sight: 0.3,
    weather: { sea: 0.14, windDir: 3.14, windSpeed: 0.2, fog: 0, rain: 0, snow: 0.2, moon: 0.5, aurora: 0.1 },
    havens: [CAUL, STELL],
    hazards: chart(ledge('crescent', 300, 416, 42, [[3.8], [3.8], [4], [3.8], [3.6]]), ledge('elders', 186, 216, 42, [[3], [3.6], [3]]), ledge('sow', 246, 266, [33, 30], [[5.8, 3]])),
    ice: [
      [-58, 158, 4.4], [-50, 164, 3.8], [-62, 167, 4], [-53, 173, 4.4],        // one raft off Caul Head
      [6, 150, 3.8], [14, 155, 4.4], [5, 160, 4.2], [15, 165, 3.8], [8, 171, 4.4], // one in the middle, the biggest
      [60, 176, 4.2], [68, 181, 4.4], [58, 185, 3.8], [67, 190, 4],            // and one coming down on Stell
    ].map(([x, y, r], i) => ({ x, y, r, rot: i * 1.7 })),
    arrivals: [
      due(3, 'smack', [16, 194], 'caul'),
      due(16, 'steamer', [-50, 194], 'stell'),
      due(30, 'smack', [45, 194], 'caul'),
      due(44, 'smack', [14, 194], 'caul'),
      due(54, 'barge', [0, 194], 'stell', PATIENCE),
      due(67, 'smack', [-84, 170], 'stell'),
      due(74, 'cutter', [30, 194], 'caul'),
      due(88, 'steamer', [24, 194], 'caul'),
      due(94, 'smack', [-60, 194], 'stell'),
      due(103, 'smack', [45, 194], 'caul'),
      due(113, 'smack', [76, 180], 'caul'),
      due(118, 'brig', [16, 194], 'caul'),
      due(130, 'smack', [-84, 170], 'stell'),
      due(150, 'smack', [-40, 194], 'caul'),
    ],
    script: [{ t: 25, type: 'creature', do: 'enter', x: 0, y: 212, heading: 3.1, home: { x: 34, y: 150, r: 20 } }],
  },

  // 9. The race. The reef has jumped in the night: a horseshoe, open to the south-west, round a hole in the sea. The tide goes round it
  // with the clock, and so does the creature. With it is quick; against it is slow; across it is the end of you.
  {
    id: 9, date: '2 January 1900', title: 'The race', duration: 220, seed: 9, look: 'clear', allow: 2, sight: 0.25,
    weather: { sea: 0.5, windDir: 1.9, windSpeed: 0.45, fog: 0, rain: 0, snow: 0, moon: 0.6, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: chart(ledge('crescent', 4, 122, [47, 47, 48, 47, 47, 44, 46, 48], [[4], [4.8], [5.4], [5.6], [5], [3], [5], [4.4]]), ledge('elders', 214, 246, [42, 39, 36], [[3], [3.6], [3]]), ledge('sow', 284, 304, [44, 46], [[5.4, 3]])),
    whirls: [{ x: -10, y: 101, r: 24, strength: 1, spin: 1 }],
    currents: [{ x: -14, y: 156, r: 22, dir: 1.6, speed: 1.4 }, { x: 62, y: 124, r: 17, dir: 3.0, speed: 1.4 }, { x: -6, y: 48, r: 22, dir: -1.55, speed: 1.4 }, { x: -62, y: 112, r: 18, dir: 0.15, speed: 1.4 }],
    creature: { x: -10, y: 136, heading: 1.57 },
    arrivals: [
      due(3, 'smack', [16, 194], 'caul'),
      due(16, 'smack', [-76, 180], 'stell'),
      due(32, 'smack', [30, 194], 'caul', BONNIE_JEAN),
      due(46, 'brig', [-16, 194], 'stell'),
      due(61, 'cutter', [84, 170], 'caul', ANNIE_LAURIE),
      due(72, 'smack', [76, 180], 'caul'),
      due(82, 'smack', [-92, 160], 'stell'),
      due(90, 'steamer', [24, 194], 'caul'),
      due(103, 'smack', [-10, 194], 'stell'),
      due(104, 'smack', [97, 142], 'caul'),
      due(115, 'smack', [-97, 138], 'stell'),
      due(123, 'whaler', [-50, 194], 'stell'),
      due(136, 'smack', [30, 194], 'caul'),
      due(158, 'smack', [-56, 194], 'caul'),
    ],
  },

  // 10. Thick. The door: the reef has shut the gap between the Deacon and Long Meg. Few ships, and long silences between them.
  {
    id: 10, date: '3 January 1900', title: 'Thick', duration: 220, seed: 10, look: 'fog', allow: 1, sight: 0.05,
    weather: { sea: 0.08, windDir: 0.4, windSpeed: 0.03, fog: 0.6, rain: 0, snow: 0, moon: 0.3, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: chart(wall('crescent', [[[20.5, 92.6, 3.2], [27.4, 97, 3.8]], [[34.4, 101.4, 3.4]], [[51, 81.6, 4.2]]]), ledge('elders', 238, 276, 34, [[3], [3.6], [3]]), ledge('sow', 316, 336, [30, 32], [[5, 3]])),
    creature: { x: -30, y: 168, heading: 1.2, home: { x: -8, y: 152, r: 24 } },
    arrivals: [
      due(3, 'smack', [-36, 194], 'caul'),
      due(20, 'smack', [45, 194], 'caul'),
      due(40, 'cutter', [84, 170], 'caul', ANNIE_LAURIE),
      due(43, 'smack', [-92, 160], 'stell'),
      due(64, 'steamer', [-68, 190], 'stell', CLYDE_MAID),
      due(88, 'whaler', [45, 194], 'caul'),             // after half a minute of nothing at all
      due(94, 'smack', [-92, 160], 'stell'),
      due(107, 'smack', [92, 158], 'caul'),             // these two meet south of the door, where a horn would be such a help
      due(111, 'smack', [-97, 130], 'stell'),
      due(119, 'smack', [76, 180], 'caul'),
      due(136, 'smack', [-84, 170], 'stell'),
      due(148, 'barge', [-10, 194], 'stell'),
      due(172, 'smack', [-50, 194], 'caul'),
    ],
  },

  // 11. Eleven years. The jaws: two rows of teeth in the south-east, half shut. Everything the sea has, all night, and then one more.
  {
    id: 11, date: '4 January 1900', title: 'Eleven years', duration: 240, seed: 11, look: 'dead', allow: 2, sight: 0.1,
    weather: { sea: 0.7, windDir: 0.5, windSpeed: 0.75, fog: 0, rain: 0, snow: 0.3, moon: 0.1, aurora: 0 },
    havens: [CAUL, STELL, SEA_GATE],
    hazards: chart(ledge('crescent', 80, 168, [37, 38, 43, 40, 45, 41], [[4], [4.8], [5.4], [5], [5], [3.6]]), ledge('elders', 262, 300, [32, 36, 32], [[3.2], [4.2], [3.4]]), ledge('sow', 344, 372, [30, 32], [[6, 3.6]])),
    wreckers: [{ id: 'fire', ...FIRES.head, t: 20, sites: [FIRES.point, FIRES.head, FIRES.ness].map((f) => [f.x, f.y]) }],
    arrivals: [
      due(3, 'smack', [16, 194], 'caul'),
      due(13, 'smack', [-56, 194], 'stell'),
      due(24, 'smack', [40, 194], 'caul', BONNIE_JEAN),
      due(33, 'brig', [-84, 170], 'stell'),
      due(46, 'smack', [84, 170], 'caul'),
      due(59, 'steamer', [20, 194], 'caul'),
      due(68, 'smack', [-97, 140], 'stell'),
      due(73, 'cutter', [60, 194], 'caul'),
      due(80, 'smack', [-30, 194], 'caul'),
      due(93, 'smack', [45, 194], 'caul'),
      due(96, 'smack', [-97, 130], 'stell'),
      due(101, 'whaler', [-60, 194], 'stell'),
      due(107, 'smack', [60, 194], 'caul'),
      due(121, 'smack', OUT_OF_CAUL, 'sea'),
      due(136, 'lugger', [30, 194], 'caul'),              // a ship with no lamp, and then one that cannot be seen in ours
      due(144, 'ghost', [22, 194], 'caul', { name: 'Annet Grey' }),
      due(150, 'smack', [-92, 160], 'stell'),
      due(157, 'steamer', [-20, 194], 'stell'),
      due(165, 'smack', [50, 194], 'caul'),
      due(176, 'brig', [94, 154], 'caul'),
      due(192, 'smack', [-40, 194], 'caul'),
    ],
    script: [
      { t: 30, type: 'gust', power: 0.6 }, { t: 62, type: 'gust', power: 0.8 }, { t: 100, type: 'gust', dir: 0.9, power: 0.8 }, { t: 128, type: 'gust', dir: 0.2, power: 0.7 }, { t: 180, type: 'gust', power: 0.7 },
      { t: 200, type: 'creature', do: 'enter', x: -14, y: 212, heading: 3.1, home: { x: 0, y: 42, r: 15 } },
    ],
  },

  // 12. Twelfth Night. No ships. The reef has closed right round, in three rings, and the chart is a lock: one way through each ring,
  // east, west and north, and each turn wider and gentler than the last. The road the keeper draws through it is the key.
  {
    id: 12, date: '5 January 1900', title: 'Twelfth Night', duration: 240, seed: 12, look: 'last', allow: 0, sight: 0.2,
    weather: { sea: 0.05, windDir: 1.57, windSpeed: 0.07, fog: 0, rain: 0, snow: 0.05, moon: 0, aurora: 0 },
    havens: [CAUL, STELL],
    hazards: chart(
      // The first ring, from the Nab to the Ness, open in the east.
      wall('first', [[[-79, 33, 3.6], [-70, 37, 4]], [[-59, 41, 4.4], [-49, 45, 4]], [[-38, 48, 4.6], [-27, 50, 4.2]], [[-16, 52, 4.4], [-5, 52, 4]], [[6, 52, 4.4], [16, 50, 3.6]], [[54, 38, 4], [64, 36, 4.2]], [[74, 36, 3.8]]]),
      // The second, which picks up the Tooth, the Deacon and Long Meg on its way from Caul Head to Stell Point, open in the west.
      wall('second', [[[-79, 78, 3.6], [-69, 79, 4.2]], [[-46, 87, 3.6]], [[-14, 91, 3.8], [-4, 90, 4.2], [5, 88, 3.4]], [[24, 90, 4.2], [33, 95, 4.4]], [[56, 101, 4], [66, 105, 4.2]]]),
      // The third, open in the north.
      wall('third', [[[-90, 100, 4], [-80, 107, 4.4]], [[-69, 113, 4.6], [-58, 118, 4.2]], [[-46, 121, 4.6], [-35, 124, 4]], [[-24, 126, 4.4], [-15, 127, 3.4]], [[13, 127, 3.4], [22, 126, 4.4]], [[33, 125, 4.2], [44, 123, 4.6]], [[55, 121, 4.2], [66, 118, 4.6]], [[76, 116, 4]]]),
      // And the horns of the sound, with the gap between them.
      wall('horn', [[[-102, 124, 6], [-90, 133, 5]], [[-78, 140, 5], [-65, 146, 4.6]], [[-51, 151, 5], [-37, 155, 4.4]], [[-24, 158, 4.6], [-14, 160, 3.4]], [[14, 160, 3.4], [24, 158, 4.6]], [[37, 155, 4.4], [51, 151, 5]], [[65, 146, 4.6], [78, 140, 5]], [[90, 133, 5]]]),
    ),
    arrivals: [],
    finale: {
      start: { x: -12, y: 26, heading: 1.57 },
      gates: [{ x: 35, y: 44, r: 8 }, { x: -30, y: 90, r: 8 }, { x: -1, y: 127, r: 9 }],
      exit: { x: 0, y: 160, r: 10 },
    },
  },
];

// Behind the title page: a quiet evening, seen from low on the water south-east of the rock. The words cover the left of the picture, so
// the ships keep to the right of it: from Caul across to Stell behind the tower, and round the south of the rock right under our noses.
// Somebody who has kept a light for years is bringing them in, for the pleasure of it.
const OFF_CAUL = [-60, 55], ROUND_THE_SOUTH = [76, -34];
export const TITLE_NIGHT = {
  id: 0, date: '', title: 'Merrow Light', duration: 236, seed: 100, look: 'clear', allow: 99, sight: 0.6, early: false,
  weather: { sea: 0.18, windDir: 1.2, windSpeed: 0.2, fog: 0, rain: 0, snow: 0.1, moon: 0.75, aurora: 0 },
  havens: [CAUL, STELL, SEA_GATE],
  hazards: chart(ledge('crescent', 300, 352, 31, [[3, 4.2], [4.6, 3.4]])),
  arrivals: [
    due(0.3, 'brig', [-34, 56], 'stell'),              // already here when the curtain goes up
    due(0.6, 'smack', [52, -26], 'caul'),
    due(12, 'smack', OFF_CAUL, 'stell'),
    due(24, 'cutter', [8, 194], 'stell'),
    due(34, 'steamer', ROUND_THE_SOUTH, 'caul'),
    due(47, 'smack', OFF_CAUL, 'stell'),
    due(60, 'smack', ROUND_THE_SOUTH, 'caul'),
    due(72, 'whaler', OFF_CAUL, 'stell'),
    due(84, 'smack', [20, 194], 'stell'),
    due(94, 'cutter', ROUND_THE_SOUTH, 'caul'),
    due(106, 'smack', OFF_CAUL, 'stell'),
    due(118, 'barge', ROUND_THE_SOUTH, 'caul'),
    due(130, 'steamer', OFF_CAUL, 'stell'),
    due(146, 'smack', [0, 194], 'stell'),
    due(156, 'brig', ROUND_THE_SOUTH, 'caul'),
    due(166, 'smack', OFF_CAUL, 'stell'),
    due(180, 'smack', ROUND_THE_SOUTH, 'caul'),
    due(190, 'cutter', OFF_CAUL, 'stell'),
    due(202, 'smack', ROUND_THE_SOUTH, 'caul'),
  ],
};
