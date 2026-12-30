// The lamp is out, in the long dark or on tonight's sea. How it went goes ashore as a telegram, which can be copied out; and for
// tonight's sea there is a slate beside it with everybody's best on it. The names on the slate are other people's words.
import { h, s, said, newId, fill } from './dom.js';
import { write } from './hand.js';

const PATIENCE = 10000; // ms to wait for the slate before doing without

// The office's stamp, with how long the lamp was kept where the hour goes.
function postmark(seconds, dry) {
  const over = newId('arc'), under = newId('arc'), m = Math.floor(seconds / 60), time = `${m}.${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  return s(`svg.postmark${dry ? '.dry' : ''}`, { viewBox: '0 0 120 120', 'aria-hidden': 'true', focusable: 'false' },
    s('defs', s('path', { id: over, d: 'M17 60A43 43 0 0 1 103 60' }), s('path', { id: under, d: 'M10.5 60A49.500 49.500 0 0 0 109.500 60' })),
    s('circle', { cx: 60, cy: 60, r: 56 }), s('circle', { cx: 60, cy: 60, r: 36 }),
    s('text', s('textPath', { href: `#${over}`, startOffset: '50%' }, 'Merrow Rock')), s('text', s('textPath', { href: `#${under}`, startOffset: '50%' }, 'Lamp out')),
    s('text.postmark-time', { x: 60, y: 67.5 }, time));
}

const beats = (a, b) => a.home > b.home || (a.home === b.home && a.lost < b.lost);

// board: a promise of [{ name, home, lost, you }], best first, or of null. without(): there is not going to be one.
function slate(ctx, board, mine, without) {
  const heading = newId('slate'), body = h('div.slate-body'), word = h('p.slate-word', { role: 'status' });
  const el = h('section.slate', { 'aria-labelledby': heading, hidden: true }, h('h2', { id: heading }, 'Tonight’s sea, everyone'), body, word);
  const chalk = h('button.sea-act', { 'aria-describedby': `${heading}-about`, onclick: () => add() }, 'Chalk mine up');
  const about = h('p.slate-about', { id: `${heading}-about` }, 'Your name and this result will be readable by everyone who can open this page.');
  let waiting = true;

  function draw(rows) {
    const own = rows.find((r) => r.you), offered = !own || beats(mine, own), had = document.activeElement === chalk;
    fill(body, rows.length
      ? h('table', h('thead', h('tr', h('th', { scope: 'col' }, 'Keeper'), h('th', { scope: 'col' }, 'Home'), h('th', { scope: 'col' }, 'Lost'))),
        h('tbody', rows.slice(0, 10).map((r) => h(`tr${r.you ? '.you' : ''}`, h('th', { scope: 'row' }, h('span.slate-name', String(r.name ?? '').slice(0, 60)), r.you && said(' (you)')), h('td', r.home), h('td', r.lost)))))
      : h('p.slate-none', 'Nobody has kept this sea yet.'),
    offered && chalk, offered && about);
    el.hidden = false;
    if (had && !offered) { word.tabIndex = -1; word.textContent = 'Chalked up.'; word.focus({ preventScroll: true }); }
  }
  function add() {
    if (chalk.getAttribute('aria-disabled')) return;
    chalk.setAttribute('aria-disabled', 'true');
    word.textContent = '';
    ctx.sound('pen');
    Promise.resolve(ctx.hook('onBoard')).catch(() => null).then((rows) => {
      chalk.removeAttribute('aria-disabled');
      if (rows) draw(rows); else word.textContent = 'The slate is out of reach.';
    });
  }
  const late = setTimeout(() => { waiting = false; }, PATIENCE), asked = performance.now();
  Promise.resolve(board).catch(() => null).then((rows) => {
    clearTimeout(late);
    if (waiting && Array.isArray(rows)) draw(rows);
    else if (performance.now() - asked < 300) without(); // known at once that there is none: its room need not be kept
  });
  return { el, leave: () => { waiting = false; clearTimeout(late); } };
}

export function endlessOver(ctx, data) {
  const { board, survived = 0, home, lost, souls, best, isBest, daily, shareText = '', film, again } = data;
  const heading = newId('over');
  const message = h('div.wire-words', shareText.split('\n').map((line) => write(h('p.hand.by-keeper'), line)));
  const told = h('span', { role: 'status' }, 'Copy it out');
  const copy = h('button.link', { onclick: copyOut }, told);
  const box = (label, value, cls = '') => h(`div.wire-box${cls}`, h('dt', label), h('dd', value));
  const primary = h('button.act', { onclick: () => { ctx.sound('press'); ctx.hook('onRestart'); } }, 'Light the lamp again');
  const other = h('button.link', { onclick: () => { ctx.sound('back'); ctx.hook('onCarryOn'); } }, 'Leave it for tonight');
  const reel = film && h('button.link', { onclick: () => { ctx.sound('press'); ctx.hook('onFilm'); } }, 'See the night again');
  const wire = h('article.wire',
    h('header', h('h1', { id: heading }, said(`${daily ? 'Tonight’s sea' : 'The long dark'}, over. `), 'Post Office Telegraphs'), h('p', { 'aria-hidden': 'true' }, 'Form 6')),
    h('dl.wire-boxes', box('Ships home', home, '.much'), box('Lost', lost), box('Souls', souls), box(isBest ? 'The most yet' : 'Best so far', best, isBest ? '.most' : '')),
    h('div.wire-message', message, postmark(survived, again)),
    h('div.wire-foot', copy, reel),
    h('div.wire-act', other, primary));
  const table = h('div.over-table', wire);
  const S = board ? slate(ctx, board, { home, lost }, () => table.classList.remove('with-slate')) : null;
  if (S) { table.classList.add('with-slate'); table.append(S.el); }
  let timer = 0;

  function copyOut() {
    const say = (text) => { told.textContent = text; clearTimeout(timer); timer = setTimeout(() => { told.textContent = 'Copy it out'; }, 3200); };
    const byHand = () => { getSelection().selectAllChildren(message); say('It is selected. Copy it from here'); };
    try { navigator.clipboard.writeText(shareText).then(() => say('Copied out'), byHand); } catch { byHand(); }
  }

  if (!again) setTimeout(() => ctx.sound('stamp'), ctx.still ? 0 : 520);
  return {
    el: h('section.screen.paged.over', { tabindex: -1, 'aria-labelledby': heading }, table),
    focus: () => (again ? reel : null),
    enter: () => { primary.click(); return true; },
    leave: () => { clearTimeout(timer); S?.leave(); },
  };
}
