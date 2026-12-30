// The log book and everything made of paper: pages, torn edges, folds.
import { rng, hashString } from '../core/math.js';
import { h, css } from './dom.js';

// --- Page numbers. The log is one book, and somebody has torn a leaf out of it. ---
// Night 1 opens at 212 and 215: leaf 213 is gone, and its stub is still in the binding. It is found on night 10.
export const TORN_FOLIO = 213;
export function folios(n, part) {
  if (n === 1 && part === 'dusk') return [212, 215];
  const first = 212 + (n - 1) * 4 + (part === 'dusk' ? 2 : 4);
  return [first, first + 1];
}

// How a leaf comes away from a binding: [distance down the page 0..1, depth of the tear 0..1]. The stub and the leaf
// use the same list, so the two edges fit.
const TEAR = (() => {
  const r = rng(hashString('leaf 213')), out = [];
  let d = 0.4;
  for (let i = 0; i <= 64; i++) {
    d += r.range(-0.2, 0.2) + (0.42 - d) * 0.22;
    if (r.chance(0.08)) d += r.range(0.2, 0.45);
    out.push([i / 64, Math.min(1, Math.max(0.04, d))]);
  }
  return out;
})();
const edge = (width) => TEAR.map(([y, d]) => `calc(${width} * ${d.toFixed(3)}) ${(y * 100).toFixed(2)}%`);
export const tornLeft = (width) => `polygon(${edge(width).join(',')},100% 100%,100% 0)`;
const stubShape = (base, width) => `polygon(0 0,${TEAR.map(([y, d]) => `calc(${base} + ${width} * ${d.toFixed(3)}) ${(y * 100).toFixed(2)}%`).join(',')},0 100%)`;

export function stub() {
  const el = h('div.stub', { 'aria-hidden': 'true' }, h('div.stub-paper'));
  css(el.firstChild, 'clipPath', stubShape('var(--stub)', 'var(--tear)'));
  return el;
}

// An open book: two pages on a wide screen, one long one on a narrow screen.
export function book({ n, part, cls = '', year = 1899 }) {
  const [a, b] = n ? folios(n, part) : ['', '']; // the endless page has no number
  const head = (side, folio, text) => h(`div.run-head.${side}`, { 'aria-hidden': 'true' }, h('span.folio', folio), h('span', text));
  const left = h('div.page.left', head('verso', a, 'Merrow Light'));
  const right = h('div.page.right', head('recto', b, `Keeper’s log, ${year}`));
  const el = h(`div.book${cls}`, left, right);
  if (n === 1 && part === 'dusk') el.append(stub());
  if (n > 10 || (n === 10 && part !== 'dusk')) el.append(h('div.returned-leaf', { 'aria-hidden': 'true' })); // never quite lies flush again
  return { el, left, right };
}

// --- Fitting a page to the window ---
// How tall the book may be before it is taller than the window, and how tall a page would be with nothing beside it.
export const room = (book) => { const s = getComputedStyle(book.parentElement); return book.parentElement.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) + 2; };
export function needs(page) {
  page.style.alignSelf = 'start';
  const tall = page.offsetHeight;
  page.style.alignSelf = '';
  return tall;
}

// A long entry is written smaller, as anybody would who could see the foot of the page coming.
export function squeeze(el, height, limit, least = 0.85) {
  el.style.removeProperty('--squeeze');
  for (let k = 0.97; k >= least && height() > limit; k -= 0.03) el.style.setProperty('--squeeze', k.toFixed(2));
}
export const fitPage = (book, page) => squeeze(book, () => needs(page), room(book));

// And a long list is set closer: only as close as it has to be, and never closer than can be read (least, px). What is in a row
// may hold it open a little further than it is told, so it is told again until the page fits.
export function closeUp(table, book, page, least) {
  table.style.removeProperty('--row');
  const rows = [...table.tBodies[0].rows, ...(table.tFoot?.rows ?? [])], limit = room(book);
  if (!rows.length) return;
  let row = rows[0].getBoundingClientRect().height;
  for (let i = 0, over; i < 6 && row > least && (over = needs(page) - limit) > 0; i++) {
    row = Math.max(least, Math.floor(2 * (row - Math.max(0.5, over / rows.length))) / 2);
    table.style.setProperty('--row', `${row}px`);
  }
}

export const yearOf = (date) => Number(/\d{4}/.exec(date || '')?.[0]) || 1899;
