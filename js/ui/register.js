// Rows of the ledger: one vessel to a line. The dawn page writes one night of them in as you watch, the ledger holds them all.
import { SHIP_TYPES } from '../content/shiptypes.js';
import { h, said } from './dom.js';
import { flag, vessel, havenName, inkStrike } from './marks.js';
import { write } from './hand.js';

export const kindName = (kind) => (kind === 'merrow' ? '' : SHIP_TYPES[kind]?.label.replace(/,.*/, '') ?? '');

// What became of her.
const FATES = { home: 'Home', diverted: 'The other port', late: 'By daylight', lost: 'Lost' };
export const fate = (r) => r.note || FATES[r.outcome] || '';

const hand = (text, cls = '') => write(h(`span.hand.by-keeper${cls}`), text || '');

// One vessel. cols: which columns, in order. A lost ship is ruled through in red, from her name to the end of the line.
// whence: on a phone, where those columns do not fit, say under her name what she carried and where from.
export function row(r, cols, { whence = false } = {}) {
  const lost = r.outcome === 'lost';
  const cells = {
    vessel: () => h('th.c-vessel', { scope: 'row' }, h('span.cell', vessel(r.kind), hand(r.name)), kindName(r.kind) && said(`, ${kindName(r.kind)}`),
      whence && h('span.whence', [r.cargo, r.from && (r.kind === 'merrow' ? r.from : `from ${r.from}`)].filter(Boolean).join(', '))),
    from: () => h('td.c-from', r.from || ''),
    to: () => h('td.c-to', h('span.cell', flag(r.to), h('span', havenName(r.to)))),
    cargo: () => h('td.c-cargo', r.cargo || ''),
    souls: () => h('td.c-souls', hand(String(r.souls ?? ''))),
    fate: () => h('td.c-fate', hand(fate(r), lost ? '.red' : '')),
  };
  const tr = h(`tr${lost ? '.lost' : ''}`, cols.map((c) => cells[c]()));
  if (lost) tr.firstChild.append(h('span.strike-box', { 'aria-hidden': 'true' }, inkStrike(r.id + r.name)));
  return tr;
}

const HEADS = { vessel: 'Vessel', from: 'From', to: 'Bound for', cargo: 'Cargo', souls: 'Souls', fate: 'What became of her' };
export const heads = (cols, words = {}) => h('thead', h('tr', cols.map((c) => h(`th.c-${c}`, { scope: 'col' }, h('span', words[c] ?? HEADS[c])))));
