// A chart as a line of text, to be sent to somebody: ML1-, a check of three letters, then the chart as a run of bits, six to a
// letter. Codes come from strangers. Whatever is in one, reading it gives a chart that keeps every rule, or nothing.
import { TAU, hashString } from '../core/math.js';
import { FLAGS, KIND_IDS, LINE_MOST, NUMBERS, STONES_MOST, TITLE_MOST, TURN_STEPS, VESSELS, KINDS, bearing, rate, tidy } from './chart.js';

const VERSION = 1;
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+='; // none that a chat window would take for formatting
const LONGEST = 1500;
const EXTRA = '’‘“”–—…£áàâäåãæçéèêëíìîïñóòôöøúü'; // common letters outside plain ASCII, one byte each instead of four
const ESCAPE = 127;

const X0 = -110, Y0 = -30;            // the corner that positions are counted from, in half units
const least = (kind) => KINDS[kind].r[0];
const step = (kind) => (KINDS[kind].r[1] > 10 ? 1 : 0.25);

const check = (body) => { const h = hashString(`merrow chart ${body}`); return LETTERS[h & 63] + LETTERS[(h >>> 6) & 63] + LETTERS[(h >>> 12) & 63]; };

function writer() {
  let text = '', held = 0, bits = 0;
  return {
    put(v, n) { for (let i = n - 1; i >= 0; i--) { held = (held << 1) | ((v >>> i) & 1); if (++bits === 6) { text += LETTERS[held]; held = bits = 0; } } },
    end() { if (bits) text += LETTERS[held << (6 - bits)]; return text; },
  };
}
const SPENT = new Error('the code is too short');
function reader(text) {
  let at = 0;
  const left = () => text.length * 6 - at;
  const take = (n) => {
    if (n > left()) throw SPENT;
    let v = 0;
    for (let i = 0; i < n; i++, at++) v = v * 2 + ((LETTERS.indexOf(text[(at / 6) | 0]) >> (5 - (at % 6))) & 1);
    return v;
  };
  return { take, left };
}

export function encode(chart) {
  const c = tidy(chart) || tidy({}), w = writer(), W = c.weather, T = c.traffic;
  const spot = (x, y) => { w.put((x - X0) * 2, 9); w.put((y - Y0) * 2, 9); };
  const size = (kind, r) => w.put((r - least(kind)) / step(kind), 5);

  const title = [...c.title];
  w.put(title.length, 5);
  for (const letter of title) {
    const v = letter.codePointAt(0), e = EXTRA.indexOf(letter);
    if (v >= 32 && v < 127) w.put(v - 32, 7);
    else if (e >= 0) w.put(95 + e, 7);
    else { w.put(ESCAPE, 7); w.put(v, 21); }
  }
  w.put(W.dir, 5); w.put(W.wind, 3); w.put(W.sea, 3); w.put(W.sky, 2);
  for (const f of FLAGS) w.put(W[f] ? 1 : 0, 1);
  w.put(T.pace, 2); w.put(T.length, 2);
  for (const k of VESSELS) w.put(T.kinds.includes(k) ? 1 : 0, 1);

  w.put(c.marks.length, 8);
  for (const m of c.marks) {
    const { kind } = m;
    w.put(KIND_IDS.indexOf(kind), 3); w.put(m.n, 7);
    if (m.at) {
      w.put(m.at.length - 1, 4);
      m.at.forEach(([x, y, r], i) => { // most stones lie close to the one before
        const dx = i && (x - m.at[i - 1][0]) * 2, dy = i && (y - m.at[i - 1][1]) * 2, near = i && Math.max(Math.abs(dx + 0.5), Math.abs(dy + 0.5)) < 32;
        if (i) w.put(near ? 1 : 0, 1);
        if (near) { w.put(dx + 32, 6); w.put(dy + 32, 6); } else spot(x, y);
        size(kind, r);
      });
      continue;
    }
    spot(m.x, m.y);
    if (kind !== 'fire') size(kind, m.r);
    if (kind === 'whirl') w.put(m.spin < 0 ? 1 : 0, 1);
    if (kind === 'current') { w.put(Math.round((m.dir / TAU) * TURN_STEPS), 7); w.put(Math.round((m.speed - 0.4) / 0.15), 4); }
  }
  const body = w.end();
  return `ML${VERSION}-${check(body)}${body}`;
}

function read(body) {
  const { take, left } = reader(body);
  const spot = () => [take(9) / 2 + X0, take(9) / 2 + Y0];
  const size = (kind) => least(kind) + take(5) * step(kind);

  const letters = take(5);
  if (letters > TITLE_MOST) return null;
  let title = '';
  for (let i = 0; i < letters; i++) {
    const v = take(7);
    if (v < 95) title += String.fromCharCode(v + 32);
    else if (v < ESCAPE) title += EXTRA[v - 95] ?? '';
    else { const p = take(21); if (p > 0x10ffff) return null; title += String.fromCodePoint(p); }
  }
  const weather = { dir: take(5), wind: take(3), sea: take(3), sky: take(2) };
  for (const f of FLAGS) weather[f] = take(1) === 1;
  const traffic = { pace: take(2), length: take(2), kinds: [] };
  for (const k of VESSELS) if (take(1)) traffic.kinds.push(k);

  const count = take(8), marks = [];
  if (count > NUMBERS) return null;
  let stones = 0;
  for (let i = 0; i < count; i++) {
    const kind = KIND_IDS[take(3)], m = { kind, n: take(7) };
    if (KINDS[kind].line) {
      m.at = [];
      for (let k = 0, n = take(4) + 1; k < Math.min(n, LINE_MOST); k++) {
        const last = m.at[k - 1];
        const [x, y] = k && take(1) ? [last[0] + (take(6) - 32) / 2, last[1] + (take(6) - 32) / 2] : spot();
        m.at.push([x, y, size(kind)]);
      }
      stones += m.at.length;
    } else {
      [m.x, m.y] = spot();
      if (kind !== 'fire') m.r = size(kind);
      if (kind === 'stack' || kind === 'wreck') stones++;
      if (kind === 'whirl') m.spin = take(1) ? -1 : 1;
      if (kind === 'current') { m.dir = bearing((take(7) / TURN_STEPS) * TAU); m.speed = rate(0.4 + 0.15 * take(4)); }
    }
    if (stones > STONES_MOST) return null;
    marks.push(m);
  }
  if (left() >= 6 || take(left()) !== 0) return null; // something was left over: not a chart
  return tidy({ title, weather, traffic, marks });
}

// Finds a code in whatever was pasted, broken over lines or wrapped in a message, and reads it. A chart, or null.
export function decode(text) {
  if (typeof text !== 'string' || text.length > 20000) return null;
  for (const t of [text, text.replace(/\s+/g, '')]) for (const [, version, code] of t.matchAll(/ML(\d{1,3})-([0-9A-Za-z+=]{4,})/g)) {
    const body = code.slice(3);
    if (Number(version) !== VERSION || code.length > LONGEST || check(body) !== code.slice(0, 3)) continue;
    try { const chart = read(body); if (chart) return chart; } catch (e) { if (e !== SPENT) throw e; }
  }
  return null;
}
