// The log, open at tonight's page: what the keeper has written, what is expected, and any paper that came with the day.
//
// Letters are separate things. On a wide screen they lie on top of the right-hand page until they are put by, and can be
// pulled out again; on a narrow one they lie in the log where they came. The page found in the horn (night 10) gets the
// whole screen: it arrives folded, is unfolded, and goes back into the book it was torn from.
import { HAVENS } from '../core/const.js';
import { SHIP_TYPES } from '../content/shiptypes.js';
import { h, said, newId, shortDate, fill } from './dom.js';
import { flag, vessel, havenName, inkBlot, inkStrike } from './marks.js';
import { write, written, washing, tideMark } from './hand.js';
import { book, closeUp, fitPage, needs, room, squeeze, tornLeft, yearOf, TORN_FOLIO } from './paper.js';

const kindName = (kind) => SHIP_TYPES[kind]?.label.replace(/,.*/, '') ?? '';

// Printed labels with dotted lines after them, filled in by hand.
const fields = (conditions, blank = false) => h('dl.fields', (conditions || []).map((c) =>
  h('div.field', h('dt', c.label), write(h('dd.hand.by-keeper'), blank ? '' : c.value))));

// The first of January took three goes.
function dated(n, date) {
  if (n !== 8) return write(h('p.hand.by-keeper.night-date'), date || '');
  const false1 = (text, seed) => h('span.struck', { 'aria-hidden': 'true' }, text, inkStrike(seed));
  return h('p.hand.by-keeper.night-date', false1('1 January 1899', 'a'), ' ', false1('Jan 18', 'b'), ' ', write(h('span'), date || ''));
}

function vesselsExpected(expected) {
  if (!expected?.length) return null;
  return h(`table.expected${expected.length > 11 ? '.many' : ''}`,
    h('caption', h('span', 'Vessels expected'), h('span.tally', { 'aria-hidden': 'true' }, expected.length)),
    h('thead', h('tr', h('th', { scope: 'col' }, 'Vessel'), h('th', { scope: 'col' }, 'Kind'), h('th', { scope: 'col' }, 'Bound for'))),
    h('tbody', expected.map((v) => h('tr',
      h('th', { scope: 'row' }, h('span.cell', vessel(v.kind), write(h('span.hand.by-keeper'), v.name || 'Name not given'))),
      h('td.kind', kindName(v.kind)),
      h('td', h('span.cell', flag(v.to), write(h('span.hand.by-keeper'), HAVENS[v.to] ? havenName(v.to) : 'not known')))))));
}

function letterSheet(L) {
  const hand = L.hand || 'nan', washed = L.wet ? washing(L.paragraphs) : [];
  const last = L.paragraphs.length - 1;
  return h(`article.sheet.from-${hand}${L.wet ? '.wet' : ''}`, { 'aria-label': `Letter from ${L.from}${L.wet ? ', water damaged' : ''}` },
    L.wet && tideMark(L.from + L.paragraphs[0]),
    write(h(`p.hand.by-${hand}.sheet-from`), L.from, hand),
    L.paragraphs.map((p, i) => write(h(`p.hand.by-${hand}${i === last && p.length < 16 ? '.signed' : ''}`), p, hand, washed[i])),
    hand === 'isa' && inkBlot('isa', '.isa-blot'));
}

// Leaf 213, in Crane's hand. The same printed form as the page beside it, with nothing filled in.
function foundPage(L, conditions, id) {
  const last = L.paragraphs.length - 1;
  const page = h('article.found-page',
    h('div.run-head.recto', { 'aria-hidden': 'true' }, h('span.folio', TORN_FOLIO), h('span', 'Keeper’s log, 1899')),
    h('div', { 'aria-hidden': 'true' }, fields(conditions, true)),
    h('div.found-text.ruled.by-crane', { id }, L.paragraphs.map((p, i) => write(h(`p.hand.by-crane${i === last ? '.signed' : ''}`), p, 'crane'))));
  page.style.clipPath = tornLeft('var(--tear)');
  return page;
}

export function dusk(ctx, data) {
  const { n, date, title, paragraphs, conditions = [], expected = [], unlocked = [], failedBefore } = data;
  const letters = data.letters || (data.letter ? [data.letter] : []);
  const heading = newId('night');
  const B = book({ n, part: 'dusk', year: yearOf(date), cls: '.log' });

  B.left.append(h('div.leaf',
    // The entry above ours, on the first night, in the hand that kept this book until then.
    n === 1 && write(h('p.hand.by-crane.last-entry', { 'aria-hidden': 'true' }), '14 December. Wind west, light. Lamp sound. All well.', 'crane'),
    h('header.night-head',
      n ? h('span.numeral', { 'aria-hidden': 'true' }, n) : null,
      h('div', h('h1.hand.by-keeper.night-title', { id: heading }, n ? said(`Night ${n}. `) : null, write(h('span'), title)), dated(n, date))),
    h('div.entry.ruled.by-keeper', failedBefore ? write(h('p.hand.by-keeper.again'), 'Once more.') : null, written(paragraphs))));

  const primary = h('button.act', { onclick: () => advance() });
  const foot = h('div.page-foot', primary), vessels = vesselsExpected(expected);
  const sky = conditions.length ? fields(conditions) : null;
  const list = h('div.right-body', sky, vessels,
    unlocked.length ? h('aside.notice', { 'aria-label': 'New tonight' }, h('h2', 'New tonight'), unlocked.map((t) => h('p', t))) : null);
  B.right.append(list, foot);

  // --- Papers lying on the log ---
  const papers = letters.map((L, i) => {
    const found = L.hand === 'crane';
    const P = { L, found, by: !!failedBefore, el: null };
    if (found) {
      P.el = h('div.letter.packet', h('button.packet-paper', { onclick: () => unfold(P), 'aria-label': 'Unfold the page found in the horn' }), h('p.hand.by-keeper.packet-slip', { 'aria-hidden': 'true' }, L.from));
    } else {
      const who = L.from.split(/[ ,]/)[0];
      P.tab = h('button.letter-tab', { onclick: () => pullOut(P), 'aria-label': `Read ${who}’s letter again` });
      P.el = h(`div.letter.lies-${i % 2}`, letterSheet(L), P.tab);
    }
    return P;
  });
  const pile = h('div.letters', papers.map((P) => P.el));
  if (papers.length) B.left.after(pile);

  // What the one button does now. Letters only have to be moved when they are covering something.
  const waiting = () => papers.find((P) => !P.by && (P.found || ctx.wide));
  function settle() {
    const top = waiting();
    fill(primary, top ? (top.found ? 'Unfold the page' : 'Put the letter by') : 'Light the lamp');
    const covered = !!top && ctx.wide;
    list.inert = covered;
    papers.forEach((P) => {
      P.el.classList.toggle('by', P.by && ctx.wide);
      P.el.classList.toggle('under', !P.by && ctx.wide && P !== top);
      P.el.hidden = P.found && P.by;
      if (P.tab) P.tab.hidden = !(P.by && ctx.wide);
    });
  }
  function advance() {
    const top = waiting();
    if (!top) { ctx.sound('press'); return ctx.hook('onBeginWatch'); }
    if (top.found) return unfold(top);
    top.by = true;
    top.el.classList.add('moved');
    ctx.sound('page');
    settle();
  }
  function pullOut(P) {
    P.by = false;
    P.el.classList.add('moved');
    ctx.sound('page');
    settle();
    primary.focus({ preventScroll: true });
  }

  // --- The page from the horn ---
  let held = null;
  function unfold(P) {
    if (held) return;
    ctx.sound('page');
    const id = newId('found');
    const page = foundPage(P.L, conditions, id), stage = h('div.found-stage', page);
    const done = h('button.sea-act', { onclick: () => putBack(P) }, 'Put it back in the log');
    const el = h('div.held.found', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'A page found in the horn', 'aria-describedby': id }, h('div.found-scroll', stage, done));
    const from = P.el.firstChild.getBoundingClientRect();
    held = ctx.hold(el, {
      focus: done,
      fit: () => { if (ctx.wide) squeeze(page, () => page.offsetHeight, el.clientHeight - 40); },
      close: (gone) => { held = null; closing(el, page, gone); },
    });
    if (!ctx.still) opening(stage, page, from);
  }
  function putBack(P) {
    ctx.sound('page');
    P.by = true;
    held.close();
    settle();
    primary.focus({ preventScroll: true });
  }
  // Escape only lays it down again. Putting it back takes it down to the size of the book, torn edge to the binding, and over.
  function closing(el, page, gone) {
    if (!papers.find((P) => P.found).by) { el.classList.add('leaving'); setTimeout(gone, ctx.still ? 0 : 200); return; }
    const end = () => { gone(); if (!B.el.querySelector('.returned-leaf')) B.el.append(h('div.returned-leaf', { 'aria-hidden': 'true' })); };
    if (ctx.still) { end(); return; }
    el.classList.add('closing');
    const a = page.getBoundingClientRect(), b = B.right.getBoundingClientRect(), wide = ctx.wide;
    const k = wide ? b.height / a.height : 0.6;
    const x = wide ? b.left - a.left : -a.width * 0.7, y = wide ? b.top - a.top : 0;
    const to = (turn) => `perspective(2400px) translate(${x}px,${y}px) scale(${k}) rotateY(${turn}deg)`;
    page.style.transformOrigin = '0 0';
    page.animate([
      { transform: 'perspective(2400px) translate(0,0) scale(1) rotateY(0deg)', opacity: 1, easing: 'cubic-bezier(.45,.05,.3,1)' },
      { transform: to(0), opacity: 1, offset: 0.5, easing: 'cubic-bezier(.5,0,.6,1)' },
      { transform: to(-110), opacity: 1, offset: 0.92 },
      { transform: to(-130), opacity: 0 },
    ], { duration: 1150, fill: 'forwards' }).finished.then(end, end);
  }

  const screen = h('section.screen.paged.dusk', { tabindex: -1, 'aria-labelledby': heading }, B.el);
  settle();
  ctx.sound('page');
  return {
    el: screen,
    enter: () => { advance(); return true; },
    fit() {
      settle();
      if (vessels) vessels.style.removeProperty('--row');
      B.el.classList.remove('full', 'runs-on');
      if (sky && sky.parentElement !== list) list.prepend(sky);
      fitPage(B.el, B.left);
      if (!ctx.wide) return;
      const over = () => needs(B.right) > room(B.el), close = () => closeUp(vessels, B.el, B.right, 21.5 * ctx.size.t);
      // A great many vessels: what is around them closes up first, then they do; and then the weather goes over to the other page.
      if (vessels && over()) {
        B.el.classList.add('full');
        close();
        if (sky && over()) { B.left.querySelector('.night-head').after(sky); fitPage(B.el, B.left); close(); }
      }
      B.el.classList.toggle('runs-on', over() || needs(B.left) > room(B.el));
    },
  };
}

// Folded in four with the writing inside. It opens to the right, still blank, and then down.
function opening(stage, page, from) {
  const blank = (cls) => h(`div.fold.${cls}`, { 'aria-hidden': 'true' });
  const still = blank('fold-still'), wing = blank('fold-wing');
  const copy = page.cloneNode(true);
  copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  const flap = h('div.flap', { 'aria-hidden': 'true' }, h('div.flap-face', copy), blank('flap-back'));
  stage.append(flap, still, wing);
  stage.classList.add('opening');
  flap.hidden = true;
  page.style.visibility = 'hidden';

  const at = still.getBoundingClientRect(), k = from.width / at.width;
  const swing = 'cubic-bezier(.5,.05,.25,1)';
  stage.animate([
    { transform: `translate(${from.left - at.left}px,${from.top - at.top}px) scale(${k})` }, { transform: 'none' },
  ], { duration: 520, easing: 'cubic-bezier(.3,.1,.2,1)' });
  const right = wing.animate([{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], { duration: 560, delay: 380, easing: swing, fill: 'both' });
  const settle = () => { flap.remove(); still.remove(); wing.remove(); page.style.visibility = ''; page.classList.remove('top-half'); stage.classList.remove('opening'); };
  right.finished.then(() => {
    page.style.visibility = ''; page.classList.add('top-half');
    still.remove(); wing.remove(); flap.hidden = false;
    return flap.animate([{ transform: 'rotateX(180deg)' }, { transform: 'rotateX(0deg)' }], { duration: 720, delay: 60, easing: swing, fill: 'both' }).finished;
  }).then(settle, settle);
}
