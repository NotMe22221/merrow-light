// Dawn: the night is written into the log. Each vessel goes in on her own line, then the three lamps, then what the keeper
// has to say about it, and the photograph develops on the facing page. Any key or a press anywhere hurries it to the end, and
// the buttons work from the start.
//
// The same page serves for a night kept again from the log (replay, better) and for a night of the player's own drawing
// (forward: where its first button goes); those are not entries in the log, so they carry no page numbers.
//
// film: the night can be watched over again. again: the player is back from doing so, and has read all this before.
import { h, said, newId, shortDate, inWords, capital } from './dom.js';
import { lamp } from './marks.js';
import { write, written, sequence } from './hand.js';
import { book, closeUp, needs, room, squeeze, yearOf } from './paper.js';
import { row, heads } from './register.js';
import { photograph } from './photograph.js';

const COLS = ['vessel', 'to', 'souls', 'fate'];

export function dawn(ctx, data) {
  const { n, date, title, failed, lamps = [], lampLabels = [], entries = [], soulsHome = 0, soulsLost = 0, paragraphs = [], hoursEarned = 0, plate, replay, better, forward, film, again: back } = data;
  const inLog = !!n && !replay;
  const heading = newId('dawn');
  const B = book({ n: inLog ? n : 0, part: 'dawn', year: yearOf(date) });

  // --- What goes on the pages ---
  const head = h('header.dawn-head',
    h(`h1.hand.by-keeper.dawn-title${title.length > 21 ? '.long' : ''}`, { id: heading }, said(n ? `Dawn after night ${n}. ` : 'Dawn. '), write(h('span'), title)),
    date && write(h('p.hand.by-keeper.dawn-date'), shortDate(date)));
  const rows = entries.map((r) => row(r, COLS));
  const register = h('table.register.writing',
    h('caption.sr', 'Vessels in the night'), heads(COLS),
    h('tbody', rows),
    h('tfoot', h('tr',
      h('th', { scope: 'row', colspan: 2 }, 'Souls brought home'),
      h('td.c-souls', write(h('span.hand.by-keeper'), String(soulsHome))),
      h('td.c-fate', soulsLost ? write(h('span.hand.by-keeper.red'), `${soulsLost} lost`) : null))));
  const lights = lampLabels.map((label, i) => h('li.lamp-for', lamp(lamps[i]), h('span', label), said(lamps[i] ? ': yes' : ': no')));
  const lampRow = h('ul.lamps', { 'aria-label': 'The night’s three lamps' }, lights);
  const words = paragraphs.length ? h('div.words.ruled.by-keeper', written(paragraphs)) : null, lines = words ? [...words.children] : [];
  const more = h('div.words.more.ruled.by-keeper'); // what is carried over to the facing page
  const picture = plate ? photograph(ctx, plate, { slow: !back }) : null;
  const remark = h('p.remark',
    replay ? (better ? 'Entered in the log in place of the old one.' : 'The log keeps the better night.')
      : hoursEarned ? `${capital(inWords(hoursEarned))} ${hoursEarned === 1 ? 'hour' : 'hours'} of daylight to come.` : '');

  // A bad night is kept again at once. Leaving is always possible, and is never the first button.
  const again = !failed || replay || forward;
  const main = h('button.act', { onclick: () => { ctx.sound('press'); ctx.hook('onCarryOn'); } },
    forward ?? (replay ? 'Back to the log' : failed ? 'Keep the watch again' : 'Start the day'));
  const other = again
    ? h('button.link', { onclick: () => { ctx.sound('press'); ctx.hook('onRestart'); } }, inLog ? 'Keep the watch again' : 'Keep it again')
    : h('button.link', { onclick: () => { ctx.sound('back'); ctx.hook('onQuit'); } }, 'Leave it for tonight');
  const foot = h('div.page-foot', other, main);
  // Under the photograph; on a night with no photograph, under what the keeper wrote.
  const reel = film && h('button.link.see-again', { onclick: () => { ctx.sound('press'); ctx.hook('onFilm'); } }, 'See the night again');
  const side = h('div.photo-side', reel), photoBox = picture && h('div.photo-box', h('div.photo-fit', picture.el, side)), loose = !picture && reel;

  // The keeper's words belong under the register, with the photograph and the lamps facing them (roomy). If they do not go there,
  // the photograph changes places with them (swapped), or they begin there and are carried over (carried). On a crowded night they
  // go under a smaller photograph and the lamps under the register (crowded); on a very crowded one the register is set close as well, the lamps are small and in one line, and
  // the hours that were earned are told beside the photograph.
  const L = h('div.dawn-left'), R = h('div.dawn-right');
  B.left.append(L);
  B.right.append(R, foot);
  const WAYS = {
    roomy: () => [[head, register, words], [photoBox, lampRow, loose]],
    swapped: () => [[head, register, photoBox], [words, lampRow]],
    carried: () => [[head, register, lampRow, words], [more, photoBox, loose]],
    crowded: () => [[head, register, lampRow], [photoBox, words, loose]],
    narrow: () => [[head, register, lampRow, words], [photoBox, loose]],
  };
  WAYS['very crowded'] = WAYS.crowded;
  function arrange(way) {
    const [a, b] = WAYS[way](), aside = picture && way === 'very crowded';
    words?.replaceChildren(...lines);
    L.replaceChildren(...a.filter(Boolean));
    R.replaceChildren(...[...b, !aside && remark.textContent && remark].filter(Boolean));
    if (aside && remark.textContent) side.prepend(remark);
    B.el.className = `book ${way === 'narrow' ? '' : way}`;
  }
  // As many paragraphs under the register as go there, and the rest on the facing page.
  function carry(limit) {
    more.replaceChildren(...lines);
    for (const p of lines.slice(0, -1)) {
      words.append(p);
      if (needs(B.left) > limit) { more.prepend(p); break; }
    }
  }
  // Moving things about takes the keyboard's place from under it, so that is put back afterwards.
  function fit() {
    const at = document.activeElement;
    layOut();
    if (at !== document.activeElement && B.el.contains(at)) at.focus({ preventScroll: true });
  }
  function layOut() {
    register.style.removeProperty('--row');
    B.el.style.removeProperty('--squeeze');
    if (!ctx.wide) { arrange('narrow'); return; }
    const left = () => needs(B.left), right = () => needs(B.right), limit = room(B.el);
    // Each way, and how small the writing may be for it.
    const ways = !words ? [['roomy', 1], ['very crowded', 1]] : !picture ? [['carried', 0.93], ['crowded', 0.85], ['very crowded', 0.85]]
      : [['roomy', 0.93], ['swapped', 0.93], ['carried', 0.93], ['crowded', 0.85], ['carried', 0.85], ['very crowded', 0.85]];
    for (const [way, least] of ways) {
      arrange(way);
      const tall = { carried: () => { carry(limit); return right(); }, 'very crowded': right }[way] ?? (() => Math.max(left(), right()));
      squeeze(B.el, tall, limit, least);
      if (way === 'carried' && !words.childElementCount) continue;
      if (way === 'very crowded') closeUp(register, B.el, B.left, 20 * ctx.size.t);
      if (Math.max(left(), right()) <= limit) return;
    }
    // As a last resort a smaller print; and if that will not do it either, the page runs on below the window.
    B.el.classList.add('small-photo');
    if (Math.max(left(), right()) > limit) B.el.classList.replace('small-photo', 'runs-on');
  }

  // --- Writing it in ---
  const beat = Math.min(170, 2000 / Math.max(1, rows.length));
  const on = (el) => () => el.classList.add('on');
  const steps = [
    ...rows.map((tr, i) => ({ wait: i ? beat : 420, run: (hurried) => { tr.classList.add('on'); if (!hurried) ctx.sound('pen'); } })),
    { wait: 260, run: on(register.tFoot) },
    ...lights.map((el, i) => ({ wait: 230, run: (hurried) => { el.classList.add('on'); if (!hurried && lamps[i]) ctx.sound('tick'); } })),
    ...(words ? [...words.children].map((p) => ({ wait: 170, run: on(p) })) : []),
    { wait: 100, run: () => { remark.classList.add('on'); picture?.start(380); } },
  ];
  const screen = h('section.screen.paged.dawn', { tabindex: -1, 'aria-labelledby': heading }, B.el);
  // Hurried before the pen has so much as touched the page counts as well.
  let play = null, rush = !!back;
  const hurry = () => {
    if (play?.over) return false;
    rush = true;
    screen.classList.add('hurried');
    play?.finish();
    return true;
  };
  if (rush) screen.classList.add('hurried');
  screen.addEventListener('pointerdown', hurry);
  requestAnimationFrame(() => { play = sequence(steps, { still: ctx.still || rush }); });

  return {
    el: screen, fit,
    focus: () => (back ? reel : null),
    // Enter is one press for one thing: it finishes the writing, or it goes on. Any other key only finishes the writing.
    enter: () => { if (!hurry()) main.click(); return true; },
    key: (e) => { if (e.key === 'Enter' || e.repeat) return false; const did = hurry(); return did && e.key === ' ' && e.target === screen; },
    leave: () => play?.stop(),
  };
}
