// The ledger: every vessel of the whole watch on one long ruled sheet, night by night, the sum carried forward at the foot of
// each, with that night's photograph mounted in the margin. A thumb index down the side turns to any night at once.
//
// Opened from the title it also offers any night to be kept again (canReplay).
import { NIGHT_TEXT } from '../content/story.js';
import { watchDate } from '../game/describe.js';
import { h, said, newId, count, inWords, capital, shortDate } from './dom.js';
import { lamp } from './marks.js';
import { write } from './hand.js';
import { row, heads } from './register.js';
import { photograph } from './photograph.js';

const COLS = ['vessel', 'from', 'to', 'cargo', 'souls', 'fate'];

// entries: rows of the ledger, in any order. Returns [night, its rows] in the order they were kept.
export function byNight(entries) {
  const nights = new Map();
  for (const r of entries) nights.set(r.night, [...(nights.get(r.night) ?? []), r]);
  return [...nights].sort((a, b) => a[0] - b[0]);
}

const lampWords = (lamps) => { const lit = lamps.filter(Boolean).length; return `${lit ? capital(inWords(lit)) : 'None'} of three lamps lit`; };

export function ledger(ctx, data) {
  const { entries = [], plates = [], nights = {}, canReplay, totals = { home: 0, lost: 0, souls: 0 } } = data;
  const heading = newId('ledger');
  const groups = byNight(entries), pictures = new Map(), tabs = new Map(), sections = [];
  let forward = 0;

  for (const [n, rows] of groups) {
    const id = newId('night'), T = NIGHT_TEXT[n], plate = plates.find((p) => p.n === n), kept = nights[n];
    forward += rows.reduce((sum, r) => sum + (r.outcome === 'lost' ? 0 : r.souls || 0), 0);
    const last = n === groups.at(-1)[0];
    const picture = plate && photograph(ctx, plate, { plates });
    const title = h('h2', { id, tabindex: -1 }, h('span.ledger-n', said('Night '), n), said('. '), write(h('span.hand.by-keeper.ledger-title'), T?.title ?? ''));
    const section = h('section.ledger-night', { 'aria-labelledby': id },
      h('div.ledger-side',
        h('div.ledger-words', title,
          write(h('p.hand.by-keeper.ledger-date'), shortDate(watchDate(n))),
          kept?.lamps && h('div.ledger-lamps', { role: 'img', 'aria-label': lampWords(kept.lamps) }, kept.lamps.map((lit) => lamp(lit))),
          canReplay && kept && h('button.link.keep-again', { 'aria-describedby': id, onclick: () => { ctx.sound('press'); ctx.hook('onReplay', n); } }, 'Keep this night again')),
        picture && h('div.ledger-photo', picture.el)),
      h('table.register', h('caption.sr', `Vessels of night ${n}`), heads(COLS), h('tbody', rows.map((r) => row(r, COLS, { whence: true }))),
        h('tfoot', h('tr', h('td.c-from'), h('td.c-cargo'), h('th', { scope: 'row', colspan: 2 }, last ? 'Souls brought home, in all' : 'Carried forward'), h('td.c-souls', write(h('span.hand.by-keeper'), String(forward))), h('td.c-fate')))));
    if (picture) pictures.set(section, picture);
    sections.push(section);
    tabs.set(section, h('button.thumb-tab', { 'aria-label': `Night ${n}${T ? `, ${T.title}` : ''}`, onclick: () => turnTo(section, title) }, n));
  }

  function turnTo(section, title) {
    ctx.sound('page');
    section.scrollIntoView({ block: 'start', behavior: ctx.still ? 'auto' : 'smooth' });
    title.focus({ preventScroll: true });
  }
  const shut = () => { ctx.sound('back'); ctx.hook('onOpen', 'title'); };
  const close = h('button.act', { onclick: shut }, 'Close the ledger');
  const index = groups.length > 1 && h('nav.thumb', { 'aria-label': 'Nights' }, [...tabs.values()]);
  const sheet = h('div.ledger-sheet',
    h('header.ledger-head', h('h1', { id: heading }, 'The ledger'), h('p', 'Every vessel that came to Merrow Rock')),
    ctx.wide ? null : index,
    sections.length ? sections : h('p.hand.by-keeper.ledger-empty', 'Nothing entered yet.'),
    h('div.ledger-foot', sections.length ? h('p', h('b', totals.home), ' brought home', h('span', ', ', h('b', totals.lost), ' lost'), h('span.in-all', ', ', count(totals.souls, 'soul'))) : h('p'), close));
  const book = h('div.ledger-book', sheet, ctx.wide ? index : null);
  const el = h('section.screen.paged.ledger', { tabindex: -1, 'aria-labelledby': heading }, book);

  // Photographs are only printed when their page comes round, and the index keeps up with where we are.
  const near = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting) { pictures.get(e.target)?.start(60); near.unobserve(e.target); } }, { root: el, rootMargin: '30% 0px' });
  const here = new IntersectionObserver((seen) => { for (const e of seen) { const tab = tabs.get(e.target); if (e.isIntersecting) tab.setAttribute('aria-current', 'true'); else tab.removeAttribute('aria-current'); } }, { root: el, rootMargin: '-24% 0px -75% 0px' });
  for (const s of sections) { near.observe(s); here.observe(s); }

  return {
    el,
    fit() { // the index stands beside a wide sheet and lies across the top of a narrow one
      if (!index) return;
      if (ctx.wide && index.parentElement !== book) book.append(index);
      else if (!ctx.wide && index.parentElement !== sheet) sheet.firstChild.after(index);
    },
    escape: () => { shut(); return true; },
    enter: () => { shut(); return true; },
    leave: () => { near.disconnect(); here.disconnect(); },
  };
}
