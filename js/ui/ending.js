// After the last night. The log's last page goes straight on the sky, a paragraph at a time and in the keeper's hand, as slowly as
// whoever is reading likes. Then the brass of the lens frame, where there is room for a name. Then everybody who was brought
// home goes by. The last line of the ledger is the last thing on the screen, and is alone there.
//
// One press does one thing: it finishes what is still being written, or it goes on.
import { h, said, newId, count } from './dom.js';
import { write } from './hand.js';
import { brass } from './brass.js';
import { byNight } from './ledger.js';
import { photograph } from './photograph.js';
import { havenName } from './marks.js';
import { fate } from './register.js';

const WORD = 62; // ms from one word to the next

// One paragraph of the log. The last one is only a few short sentences, and none of them is broken over a line.
function paragraph(ctx, text, last) {
  const p = h(`p.hand.by-keeper.end-words${last ? '.closing-words' : text.length > 200 ? '.long' : ''}`);
  if (last) text.split(/(?<=\.) /).forEach((sentence, i) => p.append(i ? ' ' : '', write(h('span.whole'), sentence))); else write(p, text);
  const words = p.querySelectorAll('.word');
  words.forEach((w, i) => { w.style.animationDelay = `${i * WORD}ms`; });
  let writing = !ctx.still, timer = 0;
  const finish = () => { writing = false; clearTimeout(timer); p.classList.add('written'); };
  if (!writing) finish();
  return {
    el: p,
    begin() { if (writing) timer = setTimeout(finish, words.length * WORD + 700); ctx.sound('pen'); },
    hurry() { if (!writing) return false; finish(); return true; },
    leave: () => clearTimeout(timer),
  };
}

// Everybody brought home, night by night, and after them the twelve plates. It goes by itself; a wheel, a finger or the arrow
// keys take it over for a while.
function roll(ctx, { entries, plates, totals }, over) {
  const kept = byNight(entries.filter((r) => r.outcome !== 'lost'));
  const pictures = plates.map((plate) => photograph(ctx, plate, { plates }));
  const el = h('div.roll', { tabindex: 0, role: 'region', 'aria-label': 'Brought home' },
    h('div.roll-in',
      h('h2.roll-head', 'Brought home'),
      kept.map(([n, rows]) => h('section.roll-night', h('h3', said('Night '), n), h('ul', rows.map((r) => write(h('li.hand.by-keeper'), r.name))))),
      h('p.roll-sum', count(totals.home, 'vessel'), ', ', count(totals.souls, 'soul')),
      pictures.length ? h('div.contact', pictures.map((p) => p.el)) : null));
  let frame = 0, before = 0, rest = 0, own = -1, finished = false;
  const end = () => { if (finished) return; finished = true; cancelAnimationFrame(frame); over(); };
  function move(now) {
    frame = requestAnimationFrame(move);
    const dt = Math.min(0.1, (now - (before || now)) / 1000);
    before = now;
    if (own >= 0 && Math.abs(el.scrollTop - own) > 3) rest = 2.6; // somebody else moved it
    if (rest > 0 || el.closest('[inert]')) { rest -= dt; own = -1; return; }
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { end(); return; }
    // Whole pixels at sixty a second are the only thing a slow roll looks right at.
    const step = Math.max(1, Math.round(ctx.size.u * 0.85)) * dt * 60;
    left += step;
    const px = Math.floor(left);
    left -= px;
    if (px) el.scrollTop += px;
    own = el.scrollTop;
  }
  let left = 0;
  for (const type of ['wheel', 'pointerdown', 'touchmove', 'keydown']) el.addEventListener(type, () => { rest = 2.6; }, { passive: true });
  return {
    el, print: () => pictures.forEach((p, i) => p.start(i ? 420 : 900)),
    begin() { if (!ctx.still) frame = requestAnimationFrame(move); },
    leave: () => { finished = true; cancelAnimationFrame(frame); },
  };
}

// The ledger's last line: the same five columns, ruled above and below, and nothing else.
function lastLine(r) {
  const cell = (cls, label, text, sayAfter = '. ') => h(`div.${cls}`, h('span.last-label', label), said(' '), write(h('span.hand.by-keeper'), text), said(sayAfter));
  return h('div.last-line', { role: 'group', tabindex: -1, 'aria-label': 'The last line of the ledger' },
    cell('last-name', 'Vessel', r.name), cell('last-from', 'From', r.from), cell('last-to', 'Bound for', havenName(r.to)), cell('last-souls', 'Souls', String(r.souls)), cell('last-fate', 'What became of her', fate(r), '.'));
}

export function ending(ctx, data) {
  const { paragraphs = [], entries = [], last, plates = [], brass: names, totals = { home: 0, souls: 0 }, film, again } = data;
  const heading = newId('ending');
  const host = h('div.end-stage'), go = h('button.sea-act.end-go', { onclick: () => advance() }, 'Go on');
  const close = h('button.sea-act', { onclick: () => { ctx.sound('press'); ctx.hook('onCarryOn'); } }, 'Close the log');
  const reel = film && h('button.sea-act.quiet', { onclick: () => { ctx.sound('press'); ctx.hook('onFilm'); } }, 'See the night again');
  const bar = h('div.end-bar', go);
  const el = h(`section.screen.ending${again ? '.came-back' : ''}`, { tabindex: -1, 'aria-labelledby': heading }, h('h1.sr', { id: heading }, 'The last page'), host, bar);

  const R = again ? null : roll(ctx, { entries, plates, totals }, () => to(stages.length - 1));
  const stages = [
    ...paragraphs.map((text, i) => ({ name: 'words', make: () => paragraph(ctx, text, i === paragraphs.length - 1) })),
    names && { name: 'at-brass', make: () => brass(ctx, names, () => { go.focus({ preventScroll: true }); }) },
    { name: 'rolling', make: () => R },
    { name: 'last', make: () => ({ el: lastLine(last) }) },
  ].filter(Boolean);

  let at = -1, now = null, since = 0, timer = 0;
  function to(i) {
    if (i <= at || i >= stages.length) return;
    const old = now, stage = stages[i], moved = stage.name !== stages[at]?.name;
    old?.leave?.();
    if (old) { old.el.classList.add('going'); old.el.inert = true; setTimeout(() => old.el.remove(), ctx.still ? 0 : 900); }
    at = i;
    now = stage.make();
    since = performance.now();
    host.append(now.el);
    now.fit?.();
    el.dataset.stage = stage.name;
    now.begin?.();
    if (stage.name === 'at-brass') { // it is quiet here: a good time to make the prints for what comes next
      R.el.style.visibility = 'hidden';
      R.el.inert = true;
      el.append(R.el);
      R.print();
      timer = setTimeout(() => (now?.focus?.() ?? go).focus({ preventScroll: true }), ctx.still ? 0 : 700);
    } else if (stage.name === 'rolling') { R.el.style.visibility = ''; R.el.inert = false; R.el.scrollTop = 0; R.print(); }
    if (i === stages.length - 1) alone();
    else if (moved && stage.name !== 'at-brass' && document.activeElement?.closest('.going')) go.focus({ preventScroll: true });
    if (stage.name === 'words') ctx.say(paragraphs[i]);
  }
  // The last line has the screen to itself for a while before anything else is offered.
  function alone() {
    go.remove();
    bar.append(...[reel, close].filter(Boolean));
    if (again || ctx.still) return;
    bar.classList.add('late');
    now.el.focus({ preventScroll: true });
  }
  function advance() {
    if (at === stages.length - 1) return;
    if (now?.hurry?.()) return;
    if (performance.now() - since < 350) return; // a double press is one press
    if (stages[at].name !== stages[at + 1]?.name) ctx.sound('page');
    to(at + 1);
  }
  // Anywhere on the sky will do, as long as there is nothing there to press or to write in.
  el.addEventListener('click', (e) => { if (e.detail && stages[at]?.name === 'words' && !e.target.closest('button')) advance(); });

  if (again) { at = stages.length - 2; to(stages.length - 1); } else to(0);
  return {
    el,
    fit: () => now?.fit?.(),
    focus: () => (again ? reel || close : go),
    enter: () => { if (at === stages.length - 1) close.click(); else advance(); return true; },
    leave: () => { clearTimeout(timer); now?.leave?.(); R?.leave(); },
  };
}
