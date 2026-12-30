// By daylight: a short winter day to spend. The page is a sundial. An ink horizon runs across the top of the log with the sun on
// its low arc; every hour spent moves it on, and the shadow of the tower swings down across the lists underneath.
//
// Left, work on the lamp. Right, places on the rock to look into; those open as pages of their own (reading.js).
import { rng } from '../core/math.js';
import { PLACES } from '../content/story.js';
import { h, s, said, fill, drawing, walk, newId, shortDate, inWords, capital } from './dom.js';
import { inkTick } from './marks.js';
import { write } from './hand.js';
import { book, needs, room, yearOf } from './paper.js';
import { openReading } from './reading.js';

const hoursOf = (n) => `${n} ${n === 1 ? 'hour' : 'hours'}`;
const lightLeft = (n) => (n > 0 ? `${capital(inWords(n))} ${n === 1 ? 'hour' : 'hours'} of light left` : 'That is the light gone');

// The sketch along the top. Everything is laid out for the width it has; the sun and the shadow are separate, so that they can move.
function horizon() {
  const el = h('div.day-sky', { 'aria-hidden': 'true' });
  const sun = h('i.sun'), ghost = h('i.sun.to-come'), over = h('div.day-over', ghost, sun);
  const shadow = h('div.tower-shadow');
  let spread = 0, past = null, cost = null;
  el.append(over);

  function draw(w, ht, hours, wide) {
    const base = ht - 18, half = w * 0.45, rise = base - 24, r = (half * half + rise * rise) / (2 * rise), cx = w / 2, cy = base - rise + r;
    spread = Math.asin(half / r);
    const at = (f, d = 0) => { const a = (f * 2 - 1) * spread; return `${(cx + Math.sin(a) * (r + d)).toFixed(1)} ${(cy - Math.cos(a) * (r + d)).toFixed(1)}`; };
    const line = `M${at(0)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${at(1)}`;
    let ticks = '', sea = '';
    for (let i = 0; i <= hours; i++) ticks += `M${at(i / Math.max(1, hours), -5)}L${at(i / Math.max(1, hours), 5)}`;
    // Land, low and far off, and a few strokes for the sea.
    const R = rng(1899);
    const hill = (x0, x1, top) => `M${x0} ${base}${Array.from({ length: 8 }, (_, i) => { const t = (i + 1) / 9; return `L${(x0 + (x1 - x0) * t).toFixed(1)} ${(base - top * Math.sin(t * Math.PI) ** 0.7 * R.range(0.75, 1.1)).toFixed(1)}`; }).join('')}L${x1} ${base}`;
    for (let i = 0; i < w / 26; i++) sea += `M${R.range(0, w - 30).toFixed(0)} ${(base + R.range(4, 15)).toFixed(1)}q${R.range(5, 9).toFixed(1)} ${R.range(-2.5, 1.5).toFixed(1)} ${R.range(12, 26).toFixed(1)} 0`;
    const tx = w * (wide ? 0.285 : 0.3), k = Math.min(1, (base - 26) / 92);
    past = s('path.sun-past', { d: line, pathLength: 1 });
    cost = s('path.sun-cost', { d: line, pathLength: 1 });
    el.querySelector('.sketch')?.remove();
    el.prepend(drawing(`0 0 ${w} ${ht}`, '.sketch',
      s('path.far', { d: hill(w * 0.02, w * 0.2, 17) + hill(w * 0.76, w * 0.97, 22) }), s('path.horizon', { d: `M0 ${base}H${w}` }), s('path.swell', { d: sea }),
      s('path.sun-way', { d: line }), past, cost, s('path.sun-hours', { d: ticks }),
      s('g', { transform: `translate(${tx.toFixed(1)} ${base}) scale(${k.toFixed(3)})` },
        s('path.rock', { d: 'M-34 3C-30-9-22-8-17-14-8-12 9-13 15-13 24-10 29-3 36 3Z' }),
        s('path.bands', { d: 'M-8.6-14-7.9-28H7.9L8.6-14ZM-7.2-42-6.5-56H6.5L7.2-42Z' }),
        s('path.tower', { d: 'M-8.6-13-5.9-70H5.9L8.6-13M-8.5-70H8.5M-5-70V-80H5V-70M-6.5-80H6.5L0-87ZM0-87V-91M-1.7-70V-80M1.7-70V-80' }))));
    el.style.height = `${ht}px`;
    over.style.height = `${base + 0.5}px`;
    for (const q of [sun, ghost]) { q.style.left = `${cx}px`; q.style.top = `${cy - r}px`; q.style.transformOrigin = `0 ${r}px`; }
    shadow.style.left = `${tx}px`;
    shadow.style.top = `${el.getBoundingClientRect().top - shadow.parentElement.getBoundingClientRect().top + base}px`;
  }
  const turn = (f) => `rotate(${((f * 2 - 1) * spread).toFixed(4)}rad)`;
  return {
    el, shadow, draw,
    // f: how much of the day has gone, 0..1
    set(f) {
      if (!past) return;
      sun.style.transform = turn(f);
      past.style.strokeDashoffset = 1 - f;
      shadow.style.transform = `skewX(${(58 - 116 * f).toFixed(1)}deg)`;
      shadow.style.opacity = f >= 1 ? 0 : 1 - 0.35 * Math.abs(f * 2 - 1);
    },
    // Where something would put the sun, if it were done.
    promise(f, to) {
      const on = to > f + 1e-6;
      el.classList.toggle('considering', on);
      if (!on) return;
      ghost.style.transform = turn(to);
      cost.style.strokeDasharray = `${(to - f).toFixed(4)} 2`;
      cost.style.strokeDashoffset = (-f).toFixed(4);
    },
  };
}

export function day(ctx, first) {
  const heading = newId('day');
  const B = book({ n: first.n, part: 'day', year: yearOf(first.date), cls: '.daylight' });
  const H = horizon();
  const status = h('p.day-left', { role: 'status' }), work = h('div.jobs'), rock = h('div.places'), evening = h('div.day-evening', { 'aria-hidden': 'true' });
  const lamp = h('button.act', { onclick: () => { ctx.sound('press'); ctx.hook('onEndDay'); } }, 'Light the lamp again tonight');
  const top = h('div.day-top', h('h1.hand.by-keeper.day-title', { id: heading }, write(h('span'), shortDate(first.date)), said(', '), write(h('span.by-day'), 'by daylight')), H.el, status);
  const jobs = [h('h2.day-head', 'Work on the lamp'), work], visits = [h('h2.day-head', 'The rock'), rock], foot = h('div.page-foot', lamp), gap = h('div.day-gap');
  B.el.append(h('div.shadow-box', { 'aria-hidden': 'true' }, H.shadow), evening);
  // Facing pages; or on one long page the rock first, because it is short and there is usually something new on it.
  let facing = null;
  function arrange(wide) {
    if (facing === wide) return;
    facing = wide;
    if (wide) { B.left.append(top, ...jobs); B.right.append(gap, ...visits, foot); } else { gap.remove(); B.left.append(top, ...visits, ...jobs); B.right.append(foot); }
  }

  let data = first, listed = '', was = {}, laid = '', page = null;
  const left = () => Math.max(0, data.hours - data.spent), gone = () => (data.hours ? data.spent / data.hours : 1);

  function item(cls, x, words, extra, act) {
    const el = h(`button.${cls}`, { 'data-id': x.id, 'aria-disabled': x.affordable ? null : 'true', onclick: x.affordable ? act : () => refuse(x) }, words, extra, h('span.price', hoursOf(x.cost)));
    if (x.affordable) { // pointing at it shows how far on it would put the sun
      const show = () => H.promise(gone(), gone() + x.cost / data.hours), hide = () => H.promise(0, 0);
      for (const type of ['pointerenter', 'focus']) el.addEventListener(type, show);
      for (const type of ['pointerleave', 'blur']) el.addEventListener(type, hide);
    }
    return h('li', el);
  }
  const possible = () => B.el.querySelector(':is(.job, .place):not([aria-disabled])'); // the first thing there is still light for
  const refuse = (x) => { status.textContent = left() ? `That wants ${inWords(x.cost)} hours, and there is ${inWords(left())}` : 'There is no light left to do it by'; };

  function lists() {
    const jobs = data.tasks.filter((t) => !t.locked), finished = data.tasks.filter((t) => t.locked);
    fill(work,
      jobs.length ? h('ul', jobs.map((t) => item('job', t,
        h('span.what', h('b', t.name), said('. '), h('span', t.effect)),
        [h('span.boxes', { 'aria-hidden': 'true' }, Array.from({ length: t.max }, (_, i) => h(`i.box${i < t.level ? '.done' : ''}${i < t.level && i >= (was[t.id] ?? t.level) ? '.fresh' : ''}`, inkTick()))), said(` ${t.level} of ${t.max} done. `)],
        () => ctx.hook('onTask', t.id)))) : null,
      finished.length ? h('p.finished', h('i.box.done', { 'aria-hidden': 'true' }, inkTick()), h('span', said('Finished: '), `${finished.map((t) => t.name).join('. ')}.`)) : null);
    was = Object.fromEntries(data.tasks.map((t) => [t.id, t.level]));

    const unseen = data.places.filter((p) => !p.done).sort((a, b) => b.isNew - a.isNew), seen = data.places.filter((p) => p.done);
    fill(rock,
      unseen.length ? h('ul', unseen.map((p) => item('place', p,
        h('span.what', h('b', p.name), p.isNew ? h('span.is-new', said(', '), 'new') : null, said('. '), h('span', p.hint)), said(' '),
        () => ctx.hook('onPlace', p.id)))) : h('p.nothing-new', 'Nowhere on it that I have not been.'),
      seen.length ? h('div.been', h('h3', 'Been already'), h('ul', seen.map((p) => h('li', h('button.link', { 'data-id': p.id, onclick: () => ctx.hook('onPlace', p.id) }, p.name))))) : null);
  }

  function refresh(next) {
    data = next;
    const facts = JSON.stringify([data.tasks, data.places]), at = document.activeElement?.closest?.('.daylight [data-id]')?.dataset.id;
    if (facts !== listed) {
      listed = facts;
      lists();
      if (at) ([...B.el.querySelectorAll('[data-id]')].find((b) => b.dataset.id === at && !b.ariaDisabled) ?? possible() ?? lamp).focus({ preventScroll: true });
    }
    const words = lightLeft(left());
    if (status.textContent !== words) status.textContent = words;
    H.promise(0, 0);
    H.set(gone());
    evening.style.opacity = gone();
    read(data.reading);
  }

  function read(R) {
    if (!R) { const P = page; page = null; P?.close(); return; }
    if (page?.title === R.title) { page.hear(R.keys?.said); return; }
    page = openReading(ctx, { ...R, id: PLACES.find((p) => p.name === R.title)?.id }, () => { if (page) { page = null; ctx.hook('onCloseReading'); } });
    page.title = R.title;
  }

  let begun = false;
  const sky = (tall) => {
    const { wide, short, u } = ctx.size, width = wide ? B.el.clientWidth : H.el.clientWidth, key = [width, tall, data.hours, u].join();
    if (width && key !== laid) { laid = key; H.draw(width, Math.round((wide ? tall : short ? 92 : 118) * u), data.hours, wide); }
    H.set(gone());
  };
  function fit() {
    const { wide } = ctx.size;
    arrange(wide);
    if (!begun) { begun = true; refresh(first); }
    B.el.classList.remove('close');
    const spills = () => wide && Math.max(needs(B.left), needs(B.right)) > room(B.el), crowded = spills();
    B.el.classList.toggle('close', crowded);
    B.el.classList.toggle('runs-on', spills());
    sky(crowded ? 126 : 150);
  }

  return {
    el: h('section.screen.paged.day', { tabindex: -1, 'aria-labelledby': heading }, B.el), refresh, fit,
    // While there is light left Enter only goes to the first thing that could be done with it: nobody loses an afternoon by accident.
    enter: () => {
      const todo = possible();
      if (todo) todo.focus(); else lamp.click();
      return true;
    },
    key: (e) => walk(B.el, e),
  };
}
