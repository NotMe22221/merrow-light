// The brass of the lens frame, close up, between two panels of the lens. Everybody who has kept this light has scratched his
// name in it, and there is room for one more. What the player writes only ever becomes a text node.
import { h, s, newId } from './dom.js';
import { sequence } from './hand.js';

export const LONGEST = 24;

const cut = (name, year, by) => h(`li.cut.${by}`, h('span.cut-name', name), ' ', h('span.cut-year', year));

// The edges of a scratch are not clean.
const rough = (id) => s('svg.rough', { 'aria-hidden': 'true', focusable: 'false', width: 0, height: 0 }, s('filter', { id, x: '-2%', y: '-10%', width: '104%', height: '120%' },
  s('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.09 0.32', numOctaves: 2, seed: 3, result: 'n' }), s('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 1.7 })));

// Where each letter ends, in px from the start of the text, whatever the script: the text itself is never taken apart.
function ends(el) {
  const node = el.firstChild, range = document.createRange(), left = el.getBoundingClientRect().left;
  const marks = globalThis.Intl?.Segmenter ? [...new Intl.Segmenter().segment(node.data)].map((g) => g.index + g.segment.length) : [...node.data].reduce((at, c) => [...at, (at.at(-1) ?? 0) + c.length], []);
  range.setStart(node, 0);
  return marks.map((to) => { range.setEnd(node, to); return range.getBoundingClientRect().right - left; });
}

// A long name is scratched smaller.
function fitName(line) {
  const [name, year] = line.children, room = line.clientWidth - year.offsetWidth - parseFloat(getComputedStyle(line).columnGap);
  name.style.fontSize = '';
  if (name.offsetWidth > room) name.style.fontSize = `${(room / name.offsetWidth).toFixed(3)}em`;
}

// done(): the name is in the brass.
export function brass(ctx, { names = [], year = 1900, signed = '' }, done) {
  const heading = newId('brass'), field = newId('own'), filter = newId('scratch');
  const input = h('input.own-name', { id: field, type: 'text', maxlength: LONGEST, autocomplete: 'off', autocapitalize: 'words', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  const button = h('button.act', { type: 'submit' }, 'Scratch it in');
  const form = h('form.own', { onsubmit: (e) => { e.preventDefault(); sign(); } },
    h('label', { for: field }, 'Your name, in the brass'), h('div.own-line', input, h('span.cut-year', { 'aria-hidden': 'true' }, year)), button);
  const list = h('ol.cuts', { style: { '--rough': `url(#${filter})` } }, names.map(([name, y], i) => cut(name, y, `by-${i % 6}`)));
  const screws = [18, -34, 71, -8].map((turn, i) => h(`i.screw.screw-${i}`, { 'aria-hidden': 'true', style: { '--turn': `${turn}deg` } }));
  const bar = h('div.brass-bar', rough(filter), screws, h('h2.sr', { id: heading }, 'The brass of the lens frame, close up. There are names scratched in it.'), list);
  const el = h('div.brass', { role: 'group', 'aria-labelledby': heading }, h('i.lens.lens-left', { 'aria-hidden': 'true' }), h('i.lens.lens-right', { 'aria-hidden': 'true' }), bar);
  let play = null, own = null;
  if (signed) list.append(own = cut(signed, year, 'mine')); else bar.append(form);

  function sign() {
    const name = input.value.trim().replace(/\s+/g, ' ').slice(0, LONGEST);
    if (!name) { input.focus(); return; }
    ctx.hook('onSign', name);
    const line = own = cut(name, year, 'mine'), text = line.firstChild, spark = h('i.spark', { 'aria-hidden': 'true' });
    form.remove();
    line.tabIndex = -1;
    list.append(line);
    fitName(line);
    line.focus({ preventScroll: true });
    ctx.say(`Scratched in the brass: ${name}, ${year}.`);
    if (ctx.still) { done(); return; }
    // Letter by letter, and then the year.
    const at = ends(text);
    line.append(spark);
    line.classList.add('cutting');
    const show = (el2, to) => { el2.style.clipPath = `inset(-40% calc(100% - ${to}px) -40% -10%)`; };
    show(text, 0);
    const clear = () => { text.style.clipPath = ''; line.classList.remove('cutting'); spark.remove(); };
    play = sequence([
      ...at.map((to, i) => ({ wait: i ? 115 : 350, run: (hurried) => { show(text, to + 1); spark.style.transform = `translateX(${to}px)`; if (!hurried) ctx.sound('pen'); } })),
      { wait: 380, run: clear },
    ], { onEnd: done });
  }

  return {
    el,
    fit() { if (own) fitName(own); },
    // The field only asks for the keyboard where there is a real one: a phone would cover half the brass with it.
    focus: () => (signed || ctx.touch ? null : input),
    hurry() { if (!play || play.over) return false; play.finish(); return true; },
    leave() { play?.stop(); },
  };
}
