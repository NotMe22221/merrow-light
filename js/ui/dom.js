// Small DOM helpers shared by every screen.
// Data only ever enters the page as text nodes and attributes, never as HTML.

const SVG_NS = 'http://www.w3.org/2000/svg';

function append(el, kids) {
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k);
}

const isProps = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Node);

function make(el, spec, args) {
  const classes = spec.split('.').slice(1);
  if (classes.length) el.setAttribute('class', classes.join(' '));
  const props = isProps(args[0]) ? args.shift() : null;
  for (const [key, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), v);
    else if (key === 'style') for (const p of Object.keys(v)) el.style.setProperty(p, v[p]);
    else el.setAttribute(key, v === true ? '' : v);
  }
  append(el, args);
  return el;
}

// h('button.act.big', { onclick }, 'Light the lamp'): an element, with its classes, properties and children.
export function h(spec, ...args) {
  const el = document.createElement(spec.split('.')[0] || 'div');
  if (el.tagName === 'BUTTON') el.type = 'button';
  return make(el, spec, args);
}

// The same for SVG.
export const s = (spec, ...args) => make(document.createElementNS(SVG_NS, spec.split('.')[0]), spec, args);

// A drawing: decorative unless it is given a label.
export function drawing(viewBox, spec, ...kids) {
  return s(`svg${spec}`, { viewBox, 'aria-hidden': 'true', focusable: 'false' }, kids);
}

// Text for screen readers only.
export const said = (text) => h('span.sr', text);

export const fill = (el, ...kids) => { el.textContent = ''; append(el, kids); return el; };

// Write a style only when it changes: the HUD touches hundreds of these a second.
export function css(el, name, value) {
  const memo = el._css || (el._css = {});
  if (memo[name] === value) return;
  memo[name] = value;
  el.style[name] = value;
}

// One line of a contents page, on the sea: what it is, a row of dots, and a few words about it.
// note: a string, or [in full, for a narrow page].
export function entry(label, note, onclick, cls = '') {
  const [full, brief] = Array.isArray(note) ? note : [note, note];
  return h(`button.toc${cls}`, { onclick }, h('span.toc-name', label), h('i.toc-dots', { 'aria-hidden': 'true' }), full && said(', '),
    full && h('span.toc-note', h('span.in-full', full), h('span.in-short', { 'aria-hidden': 'true' }, brief)));
}

// Up and down such a list with the arrow keys. Returns true if the key was one of them.
export function walk(list, e) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return false;
  const all = [...list.querySelectorAll('button')].filter((b) => b.offsetParent), i = all.indexOf(document.activeElement);
  all[i < 0 ? (step > 0 ? 0 : all.length - 1) : (i + step + all.length) % all.length]?.focus({ preventScroll: true });
  return true;
}

let ids = 0;
export const newId = (stem) => `ml-${stem}-${++ids}`;

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = (n) => NUMBERS[n] ?? String(n);
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// 28 December 1899 -> 28 December, for places where the year goes without saying.
export const shortDate = (date) => String(date || '').replace(/\s+\d{4}$/, '');
