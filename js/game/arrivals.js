// Gives every arrival of a night its name, cargo, port and crew, once and for all, from the night's seed.
// A named regular who was lost on an earlier night does not come back: a stranger takes her place.
import { rng, hashString } from '../core/math.js';
import { NAMES, CARGOES, PORTS } from '../content/names.js';
import { SHIP_TYPES } from '../content/shiptypes.js';

export function resolveArrivals(night, lostNames = []) {
  const r = rng((night.seed || 1) ^ hashString('arrivals'));
  const used = new Set([...lostNames, ...night.arrivals.map((a) => a.name).filter(Boolean)]);
  const nameFor = (kind) => {
    const pool = NAMES[kind] || NAMES.smack;
    if (kind === 'lugger') return pool[0];
    const free = r.shuffle(pool).find((n) => !used.has(n));
    if (free) { used.add(free); return free; }
    const base = r.pick(pool); // a long endless watch can run through the register: later ships are the second of the name
    for (let i = 2; ; i++) { const n = `${base} ${roman(i)}`; if (!used.has(n)) { used.add(n); return n; } }
  };
  const arrivals = night.arrivals.map((a) => {
    const T = SHIP_TYPES[a.kind];
    const lostRegular = a.name && lostNames.includes(a.name);
    const name = a.name && !lostRegular ? a.name : nameFor(a.kind);
    return {
      ...a, name,
      souls: a.souls ?? r.int(T.souls[0], T.souls[1]),
      cargo: a.cargo ?? r.pick(CARGOES[a.kind] || ['ballast']),
      port: a.port ?? r.pick(PORTS),
    };
  });
  return { ...night, arrivals };
}

function roman(n) {
  const t = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, c] of t) while (n >= v) { s += c; n -= v; }
  return s;
}
