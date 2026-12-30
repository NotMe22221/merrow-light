// The title: the name of the light over the real one, the whole game in two sentences, and a plain list set like the contents
// page of a book. The letters behave as the sea does: a beam passes over them, and they go on shining for a while after it.
//
// ui.update is never called here, so whatever moves is moved by the stylesheet.
import { daySeed } from '../game/describe.js';
import { h, fill, entry, walk, count, inWords, shortDate, newId } from './dom.js';

export function title(ctx, first) {
  const heading = newId('title');
  const list = h('nav.title-list', { 'aria-label': 'Merrow Light' });
  const signature = h('p.signed-by');
  let data = first, asking = false, table = null;

  const start = (mode) => () => { ctx.sound('press'); ctx.hook('onStart', mode); };
  const open = (what) => () => { ctx.sound('page'); ctx.hook('onOpen', what); };

  function choices() {
    const { canContinue, finished, night, stage, date, endlessOpen, tableOpen, bests = {}, totals = {}, today } = data;
    const kept = (totals.home || 0) + (totals.lost || 0) > 0, tonight = bests.daily?.[daySeed()] || 0;
    const unread = canContinue && finished; // the last night is kept, but its last page was not read to the foot
    const main = unread ? entry('The last page', ['Not read to the end yet', 'Not read yet'], start('continue'), '.first') : canContinue
      ? entry('Carry on with the log', stage === 'day' ? [`The day after night ${night - 1}`, `After night ${night - 1}`] : [`Night ${night}, ${shortDate(date)}`, `Night ${night}`], start('continue'), '.first')
      : finished ? entry('Open the ledger', [`${count(totals.home, 'ship')} home, ${totals.lost ? `${totals.lost} lost` : 'none lost'}`, `${totals.home} home`], open('ledger'), '.first')
        : entry('Begin the watch', ['Twelve nights, from 25 December 1899', 'Twelve nights'], start('new'), '.first');
    table = tableOpen ? entry('The chart table', ['Draw a night of your own', 'Draw your own'], open('table')) : null;
    fill(list,
      h('div.title-main', main,
        entry('Tonight’s sea', tonight ? [`${today}. ${tonight} home so far`, `${tonight} home so far`] : [`${today}, the same for everybody`, today], start('daily')),
        endlessOpen && entry('The long dark', bests.endless ? [`${count(bests.endless, 'ship')} home at best`, `Best, ${bests.endless} home`] : ['There is no morning', 'No morning'], start('endless')),
        table),
      !endlessOpen && !tableOpen && h('p.small-print', 'From the fourth night on: the long dark, which has no morning, and the chart table, where you draw the night yourself.'),
      h('div.title-more',
        (canContinue || finished) && kept && h('button.quiet-act', { onclick: ask }, 'Begin a new log'),
        kept && (!finished || unread) && h('button.quiet-act', { onclick: open('ledger') }, 'The ledger'),
        h('button.quiet-act', { onclick: open('settings') }, 'Settings'),
        h('claude-share', { hidden: true }, h('button.quiet-act', 'Share'))));
  }

  // Beginning again throws a log away, so it is asked once, on the page, with the safe answer under the hand.
  function ask() {
    const { finished, night, totals, signed } = data, nights = finished ? 12 : night - 1;
    asking = true;
    ctx.sound('page');
    const id = newId('ask');
    const no = h('button.sea-act', { onclick: leave }, 'Keep this log');
    fill(list, h('div.title-ask', { role: 'group', 'aria-describedby': id },
      h('p', { id }, `The log you have now would be torn up: ${count(nights, 'night').replace(/^\d+/, inWords)} kept, ${count(totals.home, 'ship')} home${finished && signed ? ', and your name in the brass' : ''}. What you have done in the long dark is kept.`),
      h('div.title-answers', no, h('button.sea-act', { onclick: start('new') }, 'Tear it up and begin again'))));
    no.focus({ preventScroll: true });
  }
  function leave() {
    asking = false;
    ctx.sound('back');
    choices();
    [...list.querySelectorAll('.title-more button')][0]?.focus({ preventScroll: true });
  }

  const word = () => ['Merrow', ' ', 'Light'].map((w) => (w === ' ' ? w : h('span', w)));
  const el = h('section.screen.title', { tabindex: -1, 'aria-labelledby': heading },
    h('header.title-head',
      h('h1.wordmark', { id: heading, 'aria-label': 'Merrow Light' }, h('span.word-ink', { 'aria-hidden': 'true' }, word()), h('span.word-light', { 'aria-hidden': 'true' }, word())),
      h('p.premise', 'The light goes where you point it. ', h('span', 'The ships go where the light has been.')),
      signature),
    list);

  // What the question is about. A longer log can come in from another device while it is up: it was not asked about that one, so
  // the question is withdrawn.
  const facts = () => { const { finished, night, totals = {}, signed } = data; return [finished, night, totals.home, totals.lost, signed].join('|'); };

  function refresh(next) {
    const before = facts(), buttons = () => [...list.querySelectorAll('button')], old = buttons(), at = old.indexOf(document.activeElement);
    data = next;
    const by = String(data.signed || '').trim();
    signature.textContent = by && `Last kept by ${by}.`;
    signature.hidden = !by;
    if (asking && facts() === before) return;
    asking = false;
    choices();
    // The list is drawn afresh, so the keyboard is given its place back: where the game says, or where it was.
    const now = buttons(), place = data.focus === 'table' ? table : at < 0 ? null : now[now.length === old.length ? at : 0];
    place?.focus({ preventScroll: true });
  }
  refresh(first);

  return {
    el, refresh,
    focus: () => (data.focus === 'table' ? table : null),
    enter: () => { (asking ? list.querySelector('.sea-act') : list.querySelector('.toc')).click(); return true; },
    escape: () => { if (asking) leave(); return true; },
    key: (e) => walk(list, e),
  };
}
