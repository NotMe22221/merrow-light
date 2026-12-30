// The chart table without the table: what a drawn chart may hold, the text it travels as, and the night it makes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashString, rng } from '../js/core/math.js';
import { createField } from '../js/core/field.js';
import { SHIP_TYPES } from '../js/content/shiptypes.js';
import { endlessLoadout } from '../js/content/tasks.js';
import { NIGHTS } from '../js/content/nights.js';
import { createSim } from '../js/sim/sim.js';
import { createBot } from '../js/sim/bot.js';
import { HAVENS, offshore, printed, roomAt, shoreSites } from '../js/table/place.js';
import { BLANK, FIRST, KINDS, LENGTHS, PACES, STONES_MOST, TITLE_MOST, VESSELS, createHistory, decode, encode, fromNight, problems, tidy, toNight } from '../js/table/model.js';
import { addMark, currentAlong, markOf, moveMark, setTitle, setTraffic, setWeather, sizeMark, stoneCount, stonesAlong, turnCurrent, without } from '../js/table/chart.js';

const draw = (...marks) => marks.reduce((c, m) => addMark(c, m) || c, BLANK);
const same = (a, b, what) => assert.equal(JSON.stringify(a), JSON.stringify(b), what);

// A chart with as much on it as anybody could want, different for every seed.
function richChart(seed, strokes = 9) {
  const r = rng(seed), any = () => [r.range(-90, 90), r.range(-15, 170)];
  let c = BLANK;
  const add = (m) => { c = addMark(c, m) || c; };
  for (let i = 0; i < strokes; i++) {
    let [x, y] = any(), a = r.range(0, 6.3);
    const path = [[x, y]];
    for (let k = 0; k < 12; k++) { a += r.range(-0.5, 0.5); x += Math.sin(a) * 4; y += Math.cos(a) * 4; path.push([x, y]); }
    const kind = r.chance(0.7) ? 'reef' : 'shoal';
    add({ kind, at: stonesAlong(kind, path, i, STONES_MOST - stoneCount(c.marks)) });
  }
  for (const [kind, n] of [['stack', 5], ['wreck', 4], ['whirl', 5], ['fog', 5], ['current', 7], ['fire', 5]]) for (let i = 0; i < n; i++) {
    const [x, y] = any();
    add({ kind, x, y, r: kind === 'fire' ? undefined : r.range(...KINDS[kind].r), dir: r.range(-7, 7), speed: r.range(0, 4), spin: r.sign() });
  }
  c = setWeather(c, { dir: r.int(0, 31), wind: r.int(0, 5), sea: r.int(0, 5), sky: r.int(0, 2), rain: r.chance(0.5), snow: r.chance(0.5), fog: r.chance(0.5), ice: r.chance(0.5), creature: r.chance(0.5) });
  c = setTraffic(c, { pace: r.int(0, 3), length: r.int(0, 2), kinds: VESSELS.filter(() => r.chance(0.6)) });
  return setTitle(c, r.pick(['The narrows', 'Nan’s night, half past nine', 'Où est la mer?', '北の海', 'Twelve “good” reasons – and 1', '🌊 deep']));
}

// ---- the text it travels as --------------------------------------------------------------------

test('a chart survives being written down and read back', () => {
  let longest = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const c = richChart(seed), code = encode(c);
    same(decode(code), c, `seed ${seed}`);
    longest = Math.max(longest, code.length);
  }
  assert.ok(longest < 400, `the longest was ${longest} characters`);
  same(decode(encode(BLANK)), BLANK);
  assert.match(encode(FIRST), /^ML1-[0-9A-Za-z+=]+$/);
});

test('a code is found inside whatever was pasted with it', () => {
  const code = encode(FIRST);
  for (const t of [`  ${code}\n`, `Try this one: ${code}. It is hard`, `“${code}”`, code.replace(/(.{20})/g, '$1\n  '), `ML9-nonsense ${code}`]) same(decode(t), FIRST, t);
});

// Anybody can work out the check, so the check protects nobody. These carry a good one.
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+=';
const forge = (body, version = 1) => { const h = hashString(`merrow chart ${body}`); return `ML${version}-${LETTERS[h & 63]}${LETTERS[(h >>> 6) & 63]}${LETTERS[(h >>> 12) & 63]}${body}`; };

// Whatever came in, what comes out is nothing at all or a chart that keeps every rule.
function lawful(c) {
  if (c === null) return true;
  same(tidy(c), c, 'already tidy');
  assert.ok([...c.title].length <= TITLE_MOST);
  assert.doesNotMatch(c.title, /[\p{C}\p{Zl}\p{Zp}]/u);
  assert.ok(stoneCount(c.marks) <= STONES_MOST);
  assert.equal(new Set(c.marks.map((m) => m.n)).size, c.marks.length, 'every mark has its own number');
  const sites = shoreSites();
  for (const m of c.marks) {
    const K = KINDS[m.kind];
    if (K.most) assert.ok(c.marks.filter((o) => o.kind === m.kind).length <= K.most);
    if (m.kind === 'fire') { assert.ok(sites.some(([x, y]) => x === m.x && y === m.y)); continue; }
    for (const [x, y, r] of m.at || [[m.x, m.y, m.r]]) {
      assert.ok(r >= K.r[0] && r <= K.r[1], `${m.kind} of ${r}`);
      assert.ok(roomAt(x, y) >= r * K.firm, `${m.kind} at ${x}, ${y} keeps out of the clear water`);
      assert.ok(offshore(x, y) > 0, `${m.kind} at ${x}, ${y} is in the sea`);
    }
  }
  toNight(c);
  problems(c);
  return true;
}

test('nonsense is nothing', () => {
  for (const t of ['', 'ML1-', 'ML1-abc', 'hello', 'ML1-ABCDEFGHIJ', 'ML2-0000000', null, undefined, 7, {}, [], '\u0000'.repeat(500), 'x'.repeat(5e5)]) assert.equal(decode(t), null, String(t).slice(0, 20));
  const code = encode(FIRST);
  for (let i = 0; i < code.length; i++) assert.equal(decode(code.slice(0, i)), null, `cut off at ${i}`);
  for (let i = 4; i < code.length; i++) assert.equal(decode(code.slice(0, i) + (code[i] === 'q' ? 'r' : 'q') + code.slice(i + 1)), null, `letter ${i} changed`);
  assert.equal(decode(forge(code.slice(7), 2)), null, 'a version from the future');
  const r = rng(4);
  for (let i = 0; i < 400; i++) assert.equal(decode(`ML1-${Array.from({ length: r.int(1, 300) }, () => r.pick([...LETTERS])).join('')}`), null);
});

test('a forged code gives nothing, or a chart that keeps the rules', () => {
  const r = rng(11), body = encode(richChart(3)).slice(7);
  let read = 0;
  for (let i = 0; i < 700; i++) {
    const letters = i % 2 ? Array.from({ length: r.int(6, 420) }, () => r.pick([...LETTERS])) : [...body];
    if (!(i % 2)) for (let k = r.int(1, 6); k > 0; k--) letters[r.int(0, letters.length - 1)] = r.pick([...LETTERS]);
    const c = decode(forge(letters.join('')));
    if (c) read++;
    assert.ok(lawful(c));
  }
  assert.ok(read > 20, `${read} of them could be read at all`);
  for (const body2 of ['='.repeat(1400), '0'.repeat(1400), '0'.repeat(12), '='.repeat(12)]) assert.ok(lawful(decode(forge(body2))));
});

test('anything at all can be tidied', () => {
  const r = rng(5), odd = [NaN, Infinity, -1e9, 1e9, null, undefined, 'x', {}, [], -0, 3.3];
  for (let i = 0; i < 60; i++) {
    const m = () => ({ kind: r.pick([...Object.keys(KINDS), '__proto__', 'constructor', 'toString', 4]), n: r.pick(odd), x: r.pick(odd), y: r.pick(odd), r: r.pick(odd), dir: r.pick(odd), speed: r.pick(odd), at: r.pick([odd, [[1, 90, 3], [r.pick(odd), 4], null, 'no'], null]) });
    assert.ok(lawful(tidy({ title: r.pick(['‮drow\u0000s\u200b', 'a\u0301\u0301\u0301\u0301', 9, 'y'.repeat(900)]), marks: Array.from({ length: 200 }, m), weather: r.pick([null, { dir: -5, wind: 99, rain: 'yes' }]), traffic: { kinds: r.pick([odd, 'smack', ['smack', 'whale']]), pace: NaN } })));
  }
  assert.equal(tidy(null), null);
});

// ---- drawing ---------------------------------------------------------------------------------------

test('a mark put down where it may not be goes to the nearest place where it may', () => {
  for (const [kind, x, y] of [['stack', 0, 0], ['reef', 4, 9], ['whirl', -10, 5], ['stack', HAVENS[0].x, HAVENS[0].y], ['wreck', HAVENS[1].x - 6, HAVENS[1].y], ['whirl', 100, 70], ['stack', 0, 400], ['current', 0, 0]]) {
    const c = draw(kind === 'reef' ? { kind, at: [[x, y, 4]] } : { kind, x, y });
    assert.equal(c.marks.length, 1, kind);
    assert.ok(lawful(c));
  }
  const near = draw({ kind: 'stack', x: 0, y: 26, r: 5 }).marks[0];
  assert.ok(Math.hypot(near.x, near.y - 26) < 5, 'and no further than it has to');
  const fire = draw({ kind: 'fire', x: 0, y: 100 }).marks[0];
  assert.ok(Math.abs(fire.x) > 70, 'a fire is lit on the shore');
});

test('a reef follows the line it was drawn along, and stops at water that must stay open', () => {
  const line = Array.from({ length: 41 }, (_, i) => [-40 + i * 2, 120]);
  const c = draw({ kind: 'reef', at: stonesAlong('reef', line, 0, 60) }), { at } = c.marks[0];
  assert.ok(at.length >= 12 && at.every(([, y]) => Math.abs(y - 120) < 2));
  const field = createField(toNight(c)), hz = field.hazards.find((h) => h.kind === 'reef' && h.blobs.length === at.length);
  for (let i = 1; i < at.length; i++) assert.ok(field.nearest((at[i][0] + at[i - 1][0]) / 2, (at[i][1] + at[i - 1][1]) / 2, (h) => h === hz).d < 1, 'no gaps in it');
  const over = stonesAlong('reef', Array.from({ length: 41 }, (_, i) => [-40 + i * 2, 4]), 0, 60);
  assert.ok(over.length > 1 && over.every(([x, y, r]) => roomAt(x, y) >= r));
});

test('marks can be moved, sized, turned and taken away, and nothing else changes', () => {
  const c = richChart(8), reef = c.marks.find((m) => m.kind === 'reef'), whirl = c.marks.find((m) => m.kind === 'whirl'), stream = c.marks.find((m) => m.kind === 'current');
  for (const next of [moveMark(c, reef, 7, -4), moveMark(c, whirl, -30, 12), sizeMark(c, reef, 1.4), sizeMark(c, whirl, 0.7), turnCurrent(c, stream, 2, 1.8), without(c, reef.n)]) {
    assert.ok(lawful(next));
    same(decode(encode(next)), next);
    assert.ok(next.marks.filter((m) => !c.marks.includes(m)).length <= 1);
  }
  assert.equal(markOf(without(c, reef.n), reef.n), null);
  const drawn = currentAlong(0, 100, 30, 100);
  assert.ok(Math.abs(drawn.dir - Math.PI / 2) < 1e-9 && drawn.speed > currentAlong(0, 100, 12, 100).speed, 'a longer arrow is a stronger current');
});

test('undo and redo walk back and forth through every change', () => {
  const h = createHistory(BLANK), one = draw({ kind: 'stack', x: 0, y: 120 }), two = addMark(one, { kind: 'wreck', x: 30, y: 120 });
  h.push(one, 'stack'); h.push(two, 'wreck');
  h.push(setTitle(two, 'A'), 'title', 'title'); h.push(setTitle(two, 'Ab'), 'title', 'title');
  assert.equal(h.undo(), 'title'); same(h.chart, two, 'letters are undone together');
  assert.equal(h.undo(), 'wreck'); assert.equal(h.undo(), 'stack'); assert.equal(h.undo(), null);
  assert.equal(h.chart, BLANK);
  assert.equal(h.redo(), 'stack'); assert.equal(h.redo(), 'wreck'); assert.equal(h.chart, two);
  h.undo(); h.push(BLANK, 'clean');
  assert.equal(h.canRedo, false);
});

// ---- the way in ------------------------------------------------------------------------------------

test('a harbour that has been shut in is noticed, and where', () => {
  assert.deepEqual(problems(BLANK), []);
  assert.deepEqual(problems(FIRST), []);
  const row = (kind, y, from = -92, to = 92, gap = 7) => Array.from({ length: Math.floor((to - from) / gap) + 1 }, (_, i) => [from + i * gap, y, 5]);
  const bar = (stones) => { let c = BLANK; for (let i = 0; i < stones.length; i += 12) c = addMark(c, { kind: 'reef', at: stones.slice(i, i + 12) }); return c; };
  const shut = problems(bar(row('reef', 132)));
  assert.equal(shut.length, 1);
  assert.deepEqual(shut[0].havens, ['caul', 'stell']);
  assert.ok(Math.abs(shut[0].y - 132) < 14, `the note goes by the reef: ${shut[0].y}`);
  const open = row('reef', 132).filter(([x]) => x < -12 || x > 16); // about twenty clear units
  assert.deepEqual(problems(bar(open)), []);
  const crack = row('reef', 132).filter(([x]) => Math.abs(x - 6) > 5); // room for a smack, but not for a mistake
  assert.equal(problems(bar(crack)).length, 1);
  const west = problems(bar([[-90, 96, 5], [-82, 92, 5], [-74, 87, 5], [-66, 83, 5], [-46, 78, 5], [-42, 71, 5], [-40, 64, 5], [-38, 57, 5], [-37, 50, 5], [-37, 43, 5], [-38, 36, 5], [-42, 29, 5], [-49, 24, 5], [-56, 21, 5], [-63, 19, 5], [-70, 18, 5], [-78, 16, 5], [-86, 15, 5]]));
  assert.deepEqual(west.map((p) => p.havens), [['caul']], 'one harbour can be shut in without the other');
});

test('a whirl across the only way in shuts it', () => {
  let c = BLANK;
  for (const at of [Array.from({ length: 11 }, (_, i) => [-92 + i * 7.5, 140, 5]), Array.from({ length: 11 }, (_, i) => [17 + i * 7.5, 140, 5])]) c = addMark(c, { kind: 'reef', at });
  assert.deepEqual(problems(c), []);
  assert.equal(problems(addMark(c, { kind: 'whirl', x: 0, y: 140, r: 24 })).length, 1);
});

// ---- the night it makes ----------------------------------------------------------------------------

const settings = [];
for (let pace = 0; pace < PACES.length; pace++) for (let length = 0; length < LENGTHS.length; length++) for (const kinds of [VESSELS, ['smack'], ['barge', 'liner'], ['smack', 'cutter', 'brig', 'steamer']]) settings.push({ pace, length, kinds });

test('the harbour office sends what was asked for', () => {
  const seen = { leaving: 0 };
  for (const traffic of settings) for (const seed of [2, 5, 9]) {
    const c = setTraffic(richChart(seed, 4), traffic), night = toNight(c), list = night.arrivals, what = `${PACES[traffic.pace]}, ${night.duration} s, ${traffic.kinds.join(' ')}, chart ${seed}`;
    assert.ok(list.length >= 4 && list[0].t >= 2 && list[0].t <= 5, `the first comes at once: ${what}`);
    assert.ok(list[0].to !== 'sea' && list.every((a, i) => !i || a.t >= list[i - 1].t), what);
    assert.ok(list.every((a) => traffic.kinds.includes(a.kind)), what);
    const inward = list.filter((a) => a.to !== 'sea'), leaving = list.length - inward.length;
    for (const a of inward) {
      assert.ok(Math.hypot(...a.from) >= 150 && a.from[1] >= 140, `${what}: from ${a.from}`);
      const h = HAVENS.find((v) => v.id === a.to), way = Math.hypot(a.from[0] - h.x, a.from[1] - h.y) / SHIP_TYPES[a.kind].speed;
      if (traffic.kinds.length > 2) assert.ok(a.t + way < night.duration, `${what}: she can be in before dawn`);
    }
    for (let i = 1; i < inward.length; i++) if (inward[i].t - inward[i - 1].t < 6) assert.ok(Math.hypot(inward[i].from[0] - inward[i - 1].from[0], inward[i].from[1] - inward[i - 1].from[1]) > 14, `${what}: not on top of one another`);
    const caul = inward.filter((a) => a.to === 'caul').length;
    assert.ok(Math.abs(caul - (inward.length - caul)) <= Math.max(2, inward.length * 0.45), `${what}: ${caul} of ${inward.length} for Port Caul`);
    if (traffic.pace === 0) assert.equal(leaving, 0, what);
    if (traffic.pace >= 2 && !traffic.kinds.includes('liner')) assert.ok(leaving > 0, what);
    seen.leaving += leaving;
    assert.equal(night.havens.some((h) => h.id === 'sea'), leaving > 0);
    same(toNight(c), night, 'the same chart brings the same ships');
  }
  for (const length of [0, 1, 2]) {
    const counts = [0, 1, 2, 3].map((pace) => toNight(setTraffic(FIRST, { pace, length })).arrivals.length);
    assert.ok(counts.every((n, i) => !i || n > counts[i - 1]), `busier is more: ${counts}`);
  }
});

test('ships come in waves, with room to breathe between them', () => {
  for (const pace of [1, 2, 3]) for (const seed of [1, 2, 3, 4]) {
    const list = toNight(setTraffic(richChart(seed, 4), { pace, length: 2 })).arrivals, gaps = list.slice(1).map((a, i) => a.t - list[i].t).sort((a, b) => b - a), usual = gaps[Math.floor(gaps.length / 2)];
    assert.ok(gaps[1] > usual * 1.35, `${PACES[pace]}: two gaps of at least ${gaps[1]} s where the usual is ${usual}`);
  }
});

test('most of them are heading for trouble', () => {
  let into = 0, all = 0;
  for (let dir = 0; dir < 16; dir++) {
    const night = toNight(setTraffic(setWeather(FIRST, { dir }), { pace: 2 })), field = createField(night), mine = new Set(night.hazards.filter((h) => !printed.hazards.some((p) => p.id === h.id)).map((h) => h.id));
    for (const a of night.arrivals) if (a.to !== 'sea') { const h = HAVENS.find((v) => v.id === a.to); all++; if (!field.clear(...a.from, h.x, h.y, 2.4, (z) => mine.has(z.id))) into++; }
  }
  assert.ok(into / all > 0.5, `${into} of ${all} would run over something drawn`);
});

test('a drawn night is a night like any other', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const night = toNight(richChart(seed));
    assert.equal(night.id, 0);
    assert.equal(night.custom, true);
    assert.equal(night.date, '');
    assert.ok(night.title && Number.isInteger(night.seed) && LENGTHS.includes(night.duration) && night.allow >= 2);
    assert.ok(['clear', 'overcast', 'fog', 'rain', 'storm', 'aurora', 'ice'].includes(night.look));
    for (const [k, v] of Object.entries(night.weather)) assert.ok(v >= 0 && v <= (k === 'windDir' ? 6.3 : 1), `${k} ${v}`);
    assert.ok(night.sight >= 0 && night.sight <= 1);
    const field = createField(night), ids = field.hazards.map((h) => h.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const h of printed.hazards) assert.equal(field.hazards.filter((o) => o.id === h.id).length, 1, `${h.id} is where it always is`);
    for (const f of night.ice || []) assert.ok(field.nearest(f.x, f.y).d > f.r);
    if (night.creature) assert.ok(field.nearest(night.creature.x, night.creature.y).d > 4);
  }
  const renamed = toNight(setTitle(FIRST, 'Something else'));
  same({ ...renamed, title: '' }, { ...toNight(FIRST), title: '' }, 'a new name is not a new night');
  assert.equal(toNight(BLANK).title, 'An ordinary night');
});

test('every night of the campaign can be traced', () => {
  for (const def of NIGHTS) {
    const c = fromNight(def);
    assert.ok(lawful(c));
    same(decode(encode(c)), c);
    assert.equal(c.title, def.title);
    assert.deepEqual(problems(c), [], def.title);
    const drawn = def.hazards.filter((h) => !printed.hazards.some((p) => p.id === h.id)), stones = drawn.reduce((n, h) => n + (h.kind === 'stack' || h.kind === 'wreck' ? 1 : h.at.length), 0);
    assert.equal(stoneCount(c.marks), Math.min(stones, STONES_MOST), `${def.title}: every rock`);
  }
});

test('a drawn night runs to its end', () => {
  const idle = { idle: true };
  for (const [seed, pace] of [[1, 0], [2, 1], [3, 2], [4, 3]]) {
    const night = toNight(setTraffic(richChart(seed, 5), { pace, length: 0, kinds: VESSELS })), sim = createSim({ night, loadout: endlessLoadout(), seed: night.seed }), bot = pace % 2 ? createBot({ skill: 0.7, seed }) : null;
    let steps = 0;
    for (; !sim.state.done && steps < 60 * 300; steps++) { sim.step(1 / 60, bot ? bot.think(sim.state, 1 / 60) : idle); sim.events.length = 0; }
    assert.ok(sim.state.done, `night ${seed} ended`);
    assert.ok(sim.state.tally.due >= night.arrivals.length);
  }
});
