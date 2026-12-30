// The long dark. One number makes a whole watch: a reef that is new but fair, weather that will not settle, and ships that come a
// little closer together every minute until nobody could bring them all in. The coast, the harbours and the four stacks are the ones
// everybody knows.
import { TAU, clamp, hashString, headingOf, lerp, rng } from '../core/math.js';
import { createField } from '../core/field.js';
import { CAUL, COAST, FIRES, SEA_GATE, STACKS, STELL, ledge } from './nights.js';
import { SHIP_TYPES } from './shiptypes.js';

const tenth = (v) => Math.round(v * 10) / 10;

// ---- the reef --------------------------------------------------------------------------------------------------------

// The same three parts as on the twelve nights, in one of these arrangements. Each takes a bearing to begin from and a distance out.
const SHAPES = [
  // The crescent, with the elders facing it and the sow astern.
  (a, d) => [ledge('crescent', a, a + 118, [d, d, d, d - 1, d - 2, d - 3], [[3, 4.4], [5, 5], [4.2, 3]]), ledge('elders', a + 196, a + 232, d + 7, [[3], [3.6], [3]]), ledge('sow', a + 290, a + 310, d, [[5.8, 3]])],
  // The sickle: longer, and drawn in at one end.
  (a, d) => [ledge('crescent', a, a + 150, [d + 3, d + 2, d + 1, d, d - 2, d - 5, d - 9, d - 14], [[3.2, 4.4], [5, 5.2], [5, 4.4], [4, 3.6]]), ledge('elders', a + 226, a + 260, d + 8, [[3], [3.6], [3]])],
  // The shears: two blades, one either side.
  (a, d) => [ledge('crescent', a, a + 72, d, [[3, 4.4], [5, 5], [4.2, 3]]), ledge('elders', a + 172, a + 236, [d - 1, d + 1, d + 3, d + 5], [[3.4], [4.2], [4], [3.4]])],
  // The anvil: one great lump, and small stuff behind it.
  (a, d) => [ledge('crescent', a, a + 66, [d - 5, d - 10, d - 12, d - 10, d - 5], [[4.6, 7.4], [8.4, 7.2, 3.8]]), ledge('elders', a + 150, a + 184, d + 9, [[3], [3.8], [3.2]]), ledge('sow', a + 246, a + 268, d + 2, [[6.4, 3.6]])],
  // The portcullis: separate stones, with water between them.
  (a, d) => [ledge('crescent', a, a + 120, d + 9, [[3.6], [3.8], [4], [3.8], [3.6]]), ledge('sow', a + 206, a + 228, d + 1, [[5.8, 3]])],
  // The broken ring.
  (a, d) => [ledge('crescent', a, a + 56, d, [[3.2, 4.6, 5], [4.4, 3]]), ledge('elders', a + 128, a + 164, d + 2, [[3.2], [3.8], [3]]), ledge('sow', a + 236, a + 258, d + 2, [[5, 3]])],
];

const stones = (hazards) => hazards.flatMap((h) => h.at.map(([x, y, r]) => ({ x, y, r })));
const TALL = stones(STACKS), FIXED = [...stones(COAST), ...TALL, { x: 0, y: 0, r: 11 }];
const between = (list, others) => { let d = Infinity; for (const a of list) for (const b of others) d = Math.min(d, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r); return d; };

const SHORE = 1.2;                               // a shoreline wanders this far outside its circles
const ROOM = { small: 7, heavy: 10, liner: 13 }; // half the width of the narrowest channel
const sizeOf = (kind) => (kind === 'liner' ? 'liner' : SHIP_TYPES[kind].len > 10 ? 'heavy' : 'small');

// Every rock well clear of the lighthouse, the harbour mouths and the north, where the lamp could not show it in time.
const isClear = (rocks) => rocks.every((s) => Math.hypot(s.x, s.y) - s.r > 28 && s.y < 150 && between([s], [CAUL, STELL]) > 22);

// Gaps that are neither a wall nor a channel, only a trap that looks like a way through. The fewer the better.
function muddle(reef) {
  const each = [...reef.map((h) => stones([h])), ...TALL.map((s) => [s])];
  let n = 0;
  for (let i = 0; i < reef.length; i++) for (let j = i + 1; j < each.length; j++) {
    const gap = between(each[i], each[j]);
    if (gap > 5 && gap < 14.5) n += Math.min(1, (gap - 5) / 2, (14.5 - gap) / 4);
  }
  return n;
}

// ---- ways through ----------------------------------------------------------------------------------------------------

// The sea as a grid of soundings, and each harbour's distance from every one of them.
const GRID = { x: -108, y: -30, step: 3, nx: 73, ny: 78 }, CELLS = GRID.nx * GRID.ny;
const EAST = Float32Array.from({ length: CELLS }, (_, k) => GRID.x + (k % GRID.nx) * GRID.step);
const NORTH = Float32Array.from({ length: CELLS }, (_, k) => GRID.y + ((k / GRID.nx) | 0) * GRID.step);
const farFrom = (p) => EAST.map((x, k) => Math.sqrt((x - p.x) ** 2 + (NORTH[k] - p.y) ** 2));
const FAR = { caul: farFrom(CAUL), stell: farFrom(STELL), sea: farFrom(SEA_GATE) };

// How much water there is on every side of each point: what was known already, and these rocks.
function sound(rocks, known) {
  const depth = Float32Array.from(known);
  for (const { x, y, r } of rocks) for (let k = 0; k < CELLS; k++) {
    const dx = EAST[k] - x, dy = NORTH[k] - y, d = Math.sqrt(dx * dx + dy * dy) - r - SHORE;
    if (d < depth[k]) depth[k] = d;
  }
  return depth;
}
const BARE = sound(FIXED, new Float32Array(CELLS).fill(60)); // the sea with nothing on it but what is always there

// Can a ship needing `room` on both sides come to this harbour? Answers for any point. Near the mouth the shore may be closer.
const queue = new Int32Array(CELLS), ROUND = [1, -1, GRID.nx, -GRID.nx];
function waters(depth, haven, room) {
  const { nx, ny, step } = GRID, far = FAR[haven.id], reached = new Uint8Array(CELLS);
  let head = 0, tail = 0;
  for (let k = 0; k < CELLS; k++) if (far[k] < haven.r) { reached[k] = 1; queue[tail++] = k; }
  while (head < tail) {
    const k = queue[head++], i = k % nx;
    for (const by of ROUND) {
      const m = k + by;
      if (m < 0 || m >= CELLS || reached[m] || (by === 1 && i === nx - 1) || (by === -1 && i === 0)) continue;
      if (depth[m] < room && !(depth[m] > 3 && far[m] < haven.r + room * 1.6)) continue;
      reached[m] = 1;
      queue[tail++] = m;
    }
  }
  return ([x, y]) => { // the shore may be close where she comes in, too
    const n = Math.ceil((room + 4) / step), ci = Math.round((x - GRID.x) / step), cj = Math.round((y - GRID.y) / step);
    for (let j = Math.max(0, cj - n); j <= Math.min(ny - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(nx - 1, ci + n); i++) {
      if (reached[j * nx + i] && Math.hypot(GRID.x + i * step - x, GRID.y + j * step - y) < room + 4) return true;
    }
    return false;
  };
}

// Where they come in from: round the north, and at the two sides beyond the reach of the lamp.
const GATES = [[-97, 135], [-97, 147], [-92, 160], [-84, 170], [-76, 180], [-62, 192], [-44, 194], [-26, 194], [-8, 194], [10, 194], [28, 194], [46, 194], [62, 192], [76, 180], [84, 170], [90, 162], [94, 154], [97, 142]];
const OUTWARD = { caul: [-85, 48], stell: [84, 72] };

// The first rock on the straight course from one place to another: how far along it, or Infinity.
function strikeOn(from, haven, turn, rocks) {
  const h = headingOf(haven.x - from[0], haven.y - from[1]) + turn, sx = Math.sin(h), sy = Math.cos(h);
  const whole = Math.hypot(haven.x - from[0], haven.y - from[1]) - haven.r;
  let first = Infinity;
  for (const s of rocks) {
    const along = (s.x - from[0]) * sx + (s.y - from[1]) * sy, off = Math.abs((s.x - from[0]) * sy - (s.y - from[1]) * sx), r = s.r + 1.6;
    if (along > 0 && off < r && along - Math.sqrt(r * r - off * off) < whole) first = Math.min(first, Math.max(0, along - Math.sqrt(r * r - off * off)));
  }
  return first;
}

// How far along it the lamp can first take hold of her: within reach, and out from behind the stacks.
const SKERRIES = createField({ hazards: [...COAST, ...STACKS] }), REACH = 150;
function litOn(from, haven, long) {
  for (let d = 0; d < long; d += 3) {
    const x = from[0] + ((haven.x - from[0]) * d) / long, y = from[1] + ((haven.y - from[1]) * d) / long;
    if (Math.hypot(x, y) < REACH && !SKERRIES.inShadow(x, y)) return d;
  }
  return long;
}

// Every voyage anybody makes, whatever the reef.
const voyage = (from, haven) => {
  const long = Math.hypot(haven.x - from[0], haven.y - from[1]);
  const berth = Math.min(...FIXED.map((s) => Math.hypot(s.x - from[0], s.y - from[1]) - s.r - SHORE)); // to come in, clear of the land
  return { from, haven, to: haven.id, x: haven.x, y: haven.y, long, berth, lit: litOn(from, haven, long) };
};
const VOYAGES = [...[CAUL, STELL].flatMap((haven) => GATES.map((gate) => voyage(gate, haven))), ...Object.values(OUTWARD).map((from) => voyage(from, SEA_GATE))];

// What stands in the way of each on this chart (most captains would have to strike it), and how long the lamp has hold of her first.
function reckon(rocks) {
  const all = [...FIXED, ...rocks];
  return VOYAGES.map((v) => {
    const hits = [-0.06, 0, 0.06].map((turn) => strikeOn(v.from, v.haven, turn, all)).filter((d) => d < Infinity), strike = hits.length > 1 ? Math.min(...hits) : Infinity;
    return { ...v, strike, grace: strike - v.lit };
  });
}

// A course worth sending somebody on: if there is a rock in the way, the lamp has had hold of her for five or six seconds before it.
const inTime = (lane) => lane.grace > 26;

// Fair: plenty who stand straight on come to grief, in the light; small craft can get home from anywhere, and heavy ones from most of
// the north. Returns the voyages, with who fits, or null.
function fairLanes(rocks) {
  const lanes = reckon(rocks);
  if (![CAUL, STELL].every((h) => lanes.filter((l) => l.to === h.id && l.strike < Infinity && inTime(l)).length >= 6)) return null;
  const depth = sound(rocks, BARE), ways = (haven, size) => waters(depth, haven, ROOM[size]), north = ways(SEA_GATE, 'small');
  for (const l of lanes) if (l.to === 'sea') l.open = { small: north(l.from) };
  for (const haven of [CAUL, STELL]) {
    const mine = lanes.filter((l) => l.to === haven.id), heavy = ways(haven, 'heavy'), small = ways(haven, 'small');
    for (const l of mine) l.open = { small: small(l.from), heavy: l.berth > 11 && heavy(l.from), liner: false };
    if (mine.filter((l) => l.open.heavy).length < 9 || !mine.every((l) => l.open.small)) return null;
    const liner = ways(haven, 'liner');
    for (const l of mine) l.open.liner = l.berth > 15 && liner(l.from);
  }
  return lanes.every((l) => l.open.small) ? lanes : null;
}

// Lay reefs until three are fair, and keep the one that is easiest to read. A whirl counts as rock as far out as it can hold a ship.
function drawReef(r, withWhirl) {
  let best = null, found = 0;
  for (let tries = 0; tries < 900 && found < 3; tries++) {
    const whirls = withWhirl ? [{ x: tenth(r.range(-16, 10)), y: tenth(r.range(92, 112)), r: tenth(r.range(17, 21)) }] : [];
    const reef = r.pick(SHAPES)(r.range(0, 360), r.range(29, 36)).flat(), rocks = stones(reef), hole = whirls.map((w) => ({ ...w, r: w.r * 0.72 }));
    if (!isClear(rocks) || (withWhirl && between(rocks, hole) < 2)) continue;
    const mud = muddle(reef);
    if (best && mud >= best.mud) continue;
    const lanes = fairLanes([...rocks, ...hole]);
    if (!lanes) continue;
    found++;
    best = { reef, whirls, lanes, mud };
  }
  return best || drawReef(r, false);
}

// ---- weather ---------------------------------------------------------------------------------------------------------

const CALM = { sea: 0.12, windSpeed: 0.1, fog: 0, rain: 0, snow: 0 };
// look: how the night is lit, all through. sky: how it begins. then: what may blow over, in any order, again and again.
const SKIES = [
  { look: 'clear', sky: { sea: 0.2, windSpeed: 0.25, snow: 0.1, moon: 0.75 }, then: ['fog', 'blow', 'snow', 'still'] },
  { look: 'overcast', sky: { sea: 0.26, windSpeed: 0.35, snow: 0.2, moon: 0.45 }, then: ['fog', 'rain', 'snow', 'squall'] },
  { look: 'rain', sky: { sea: 0.36, windSpeed: 0.45, rain: 0.55, moon: 0.2 }, then: ['squall', 'fog', 'blow', 'rain'] },
  { look: 'fog', sky: { sea: 0.12, windSpeed: 0.12, fog: 0.3, moon: 0.35 }, then: ['still', 'fog', 'snow', 'rain'] },
  { look: 'aurora', sky: { sea: 0.08, windSpeed: 0.04, moon: 0.2, aurora: 0.9 }, then: ['blow', 'fog', 'still', 'snow'] },
  { look: 'dead', sky: { sea: 0.45, windSpeed: 0.5, snow: 0.25, moon: 0.2 }, then: ['squall', 'blow', 'fog', 'snow'] },
];
const ICE_SKY = { look: 'ice', sky: { sea: 0.14, windSpeed: 0.18, snow: 0.2, moon: 0.55, aurora: 0.1 }, then: ['snow', 'still', 'fog', 'blow'] };
const SPELLS = {
  fog: { fog: 0.45, windSpeed: 0.1, sea: 0.12 },
  rain: { rain: 0.6, windSpeed: 0.5, sea: 0.4 },
  snow: { snow: 0.75, windSpeed: 0.3, fog: 0.12 },
  blow: { windSpeed: 0.7, sea: 0.6 },
  squall: { windSpeed: 0.85, sea: 0.8, rain: 0.7 },
  still: { ...CALM, windSpeed: 0.02, sea: 0.05, aurora: 0.8 },
};

function forecast(r, { sky, then }, until) {
  const script = [], base = { fog: 0, rain: 0, snow: 0, aurora: 0, ...sky };
  let order = r.shuffle(then), t = r.range(62, 80);
  while (t < until) {
    if (!order.length) order = r.shuffle(then);
    const spell = order.pop(), last = r.range(50, 75), windDir = tenth(r.range(0, TAU));
    script.push({ t: Math.round(t), type: 'weather', to: { ...base, ...SPELLS[spell] }, over: 14 });
    if (spell === 'blow' || spell === 'squall') for (let g = t + 16; g < t + last; g += r.range(15, 24)) script.push({ t: Math.round(g), type: 'gust', dir: windDir, power: tenth(r.range(0.5, 0.8)) });
    if (spell === 'squall') for (let g = t + 10; g < t + last; g += r.range(9, 20)) script.push({ t: Math.round(g), type: 'lightning' });
    script.push({ t: Math.round(t + last), type: 'weather', to: base, over: 14 });
    t += last + r.range(26, 40);
  }
  return script;
}

// ---- who comes -------------------------------------------------------------------------------------------------------

const WATCH = 1800; // nobody has yet lasted this long
// from: how far into the watch such ships begin to come. share: how common they are after that.
const CREWS = [
  { kind: 'smack', from: 0, share: 10 }, { kind: 'cutter', from: 40, share: 2.6 }, { kind: 'steamer', from: 75, share: 2.4 }, { kind: 'brig', from: 100, share: 2.8 },
  { kind: 'barge', from: 135, share: 1.4 }, { kind: 'whaler', from: 170, share: 1.8 }, { kind: 'lugger', from: 215, share: 1.5 }, { kind: 'liner', from: 290, share: 0.7 },
];
// Seconds from one ship to the next. It comes in waves, with a breath between them, and each wave is closer than the last: quickly at
// first, then hardly at all for some minutes, and after that there is no end to it.
const spacing = (t) => (9.3 + 6.1 * Math.exp(-t / 200)) * Math.exp(-Math.max(0, t - 690) / 450) * (1 + 0.32 * Math.sin((t / 78) * TAU));

function pickCrew(r, t) {
  const about = CREWS.filter((c) => t >= c.from);
  let n = r.range(0, about.reduce((sum, c) => sum + c.share, 0));
  return about.find((c) => (n -= c.share) <= 0)?.kind ?? 'smack';
}

// A ship on her straight course: where she comes in, how fast she goes east and north, and when she would strike.
const setOut = (t, kind, lane) => {
  const v = SHIP_TYPES[kind].speed * 0.87, along = v / lane.long;
  return { t, kind, lane, x: lane.from[0], y: lane.from[1], vx: (lane.x - lane.from[0]) * along, vy: (lane.y - lane.from[1]) * along, end: t + lane.strike / v, notice: lane.grace / v };
};

// Will b, who comes in last, meet a where the lamp cannot reach them, or so soon that nobody could have seen it coming (2)? Or in
// plain sight (1)? Or not at all (0)?
function meeting(a, b) {
  const dx = b.x - a.x - a.vx * (b.t - a.t), dy = b.y - a.y - a.vy * (b.t - a.t), ux = b.vx - a.vx, uy = b.vy - a.vy, uu = ux * ux + uy * uy;
  const when = uu > 1e-6 ? clamp(-(dx * ux + dy * uy) / uu, 0, 40) : 0, ex = dx + ux * when, ey = dy + uy * when;
  if (ex * ex + ey * ey > 169) return 0;
  const mx = b.x + b.vx * when, my = b.y + b.vy * when;
  return when < 7 || mx * mx + my * my > REACH * REACH * 0.8 ? 2 : 1;
}

function traffic(r, every) {
  const due = [], lanes = every.filter(inTime);
  let t = 2.5, straight = 0;
  while (t < WATCH) {
    const at = tenth(t), kind = pickCrew(r, t), size = sizeOf(kind), calm = clamp(1 - t / 420, 0, 1);
    const doomed = straight > due.length * lerp(0.34, 0.5, calm); // half of them must need help at first, and two in three before long
    let best = null, most = -Infinity;
    for (let i = 0; i < 14; i++) {
      const lane = r.pick(lanes);
      if (!lane.open[size] || (lane.to === 'sea' && (t < 60 || r.chance(0.5)))) continue;
      const she = setOut(at, kind, lane);
      let score = r.range(0, 1) - (doomed && lane.strike === Infinity ? 9 : 0) - (kind === 'lugger' && lane.strike < 70 ? 6 : 0);
      if (she.notice < lerp(6, 10, calm)) score -= 14; // nobody could have done much about that
      for (let k = due.length - 1; k >= 0 && due[k].t > t - 48; k--) {
        const o = due[k];
        if (t - o.t < 15 && Math.abs(o.x - she.x) + Math.abs(o.y - she.y) < 30) score -= 40;
        const how = meeting(o, she);
        if (how) score -= how === 2 ? 30 : lerp(0.3, 3, calm);
        // Two who must be saved in the same breath, on opposite sides of the sea.
        if (Math.abs(o.end - she.end) < 3 && Math.max(Math.abs(o.lane.x - lane.x), Math.abs(o.x - she.x)) > 80) score -= lerp(1, 5, calm);
      }
      if (score > most) { most = score; best = she; }
    }
    if (best) { due.push(best); if (best.lane.strike === Infinity) straight++; }
    t += spacing(t) * r.range(0.8, 1.2);
  }
  return due.map(({ t: when, kind, lane }) => ({ t: when, kind, from: lane.from, to: lane.to }));
}

// ---- the watch -------------------------------------------------------------------------------------------------------

// Three rafts of ice, strung out down the wind so that there is always water between them.
const rafts = (r) => [[-58, 164], [4, 160], [62, 156]].flatMap(([x, y]) => Array.from({ length: 4 }, (_, i) => ({ x: tenth(x + r.range(-3, 3) + (i % 2) * 9), y: tenth(y + r.range(-2, 2) + (i >> 1) * 9), r: tenth(r.range(3.4, 4.6)), rot: tenth(r.range(0, TAU)) })));

export function makeEndless({ seed = 1, daily = false, day = 0 } = {}) {
  const root = rng(hashString(`the long dark ${seed}`)), water = root.fork(1).pick(['ice', 'whirl', 'open', 'open']);
  const { reef, whirls, lanes } = drawReef(root.fork(2), water === 'whirl');
  const sky = water === 'ice' ? ICE_SKY : root.fork(3).pick(SKIES), air = root.fork(4), shore = root.fork(5), deep = root.fork(6);
  const windDir = water === 'ice' ? 3.1 : tenth(air.range(0, TAU)), fire = shore.pick([FIRES.point, FIRES.head]);
  const enter = Math.round(deep.range(225, 270)), whirl = whirls[0];
  return {
    id: 0, date: '', title: daily ? 'Tonight’s sea' : 'The long dark', endless: true, day, allow: 2, sight: 0.15,
    duration: WATCH, seed: hashString(`crews ${seed}`) % 1e9, look: sky.look,
    weather: { fog: 0, rain: 0, snow: 0, aurora: 0, ...sky.sky, windDir },
    havens: [CAUL, STELL, SEA_GATE],
    hazards: [...COAST, ...STACKS, ...reef],
    whirls: whirls.map((w) => ({ ...w, strength: 1, spin: deep.sign() })),
    ice: water === 'ice' ? rafts(deep) : [],
    wreckers: [{ id: 'fire', x: fire.x, y: fire.y, t: Math.round(shore.range(115, 160)), sites: Object.values(FIRES).map((f) => [f.x, f.y]) }],
    arrivals: traffic(root.fork(7), lanes),
    script: [
      ...forecast(air, sky, WATCH),
      { t: enter, type: 'creature', do: 'enter', x: 0, y: 212, heading: Math.PI, ...(whirl && { home: { x: whirl.x, y: whirl.y, r: whirl.r + 9 } }) },
    ].filter((e) => e.t < WATCH).sort((a, b) => a.t - b.t),
  };
}
