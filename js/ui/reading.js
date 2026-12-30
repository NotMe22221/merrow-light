// A place on the rock, looked into: a leaf from the keeper's pocket book, with whatever was found there tied on to it.
import { h, said, newId } from './dom.js';
import { write, written } from './hand.js';
import { squeeze } from './paper.js';
import { isaDrawing } from './crayon.js';
import { harmonium } from './harmonium.js';

// done() is called once, when the page is put down by whoever is reading it.
export function openReading(ctx, { id, title, paragraphs, found, keys }, done) {
  const heading = newId('place'), body = newId('body');
  const organ = keys ? harmonium(ctx, keys) : null;
  const back = h('button.sea-act', { onclick: () => { ctx.sound('back'); H.close(); } }, 'Back to the day’s work');
  const text = h('div.leaflet-text.ruled.by-keeper', h('h2.hand.by-keeper', { id: heading }, write(h('span'), title)), h('div', { id: body }, written(paragraphs)));
  const tag = found ? h('aside.parcel-tag', h('span', said('Found. '), found)) : null;
  // The harmonium wants a wide leaf: the page and the hymn book side by side, the keys under both.
  const leaf = organ ? h('article.leaflet.with-organ', text, h('div.beside', organ.margin, tag), organ.el, organ.line) : h('article.leaflet', text, id === 'drawing' ? isaDrawing() : null, tag);
  const el = h(`div.held.reading${organ ? '.at-organ' : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': heading, 'aria-describedby': body, tabindex: -1 }, h('div.reading-scroll', leaf, back));
  const H = ctx.hold(el, {
    focus: back,
    key: (e) => organ?.key(e) ?? false,
    fit: () => { if (ctx.wide) squeeze(leaf, () => leaf.offsetHeight, el.clientHeight - (organ ? 76 : 48)); },
    close: (gone) => { organ?.stop(); el.classList.add('leaving'); setTimeout(gone, ctx.still ? 0 : 200); done(); },
  });
  return { close: () => H.close(), hear: (text) => organ?.hear(text) };
}
