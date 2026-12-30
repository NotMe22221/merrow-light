// The night again. The sea does the showing, and nothing may cover it: only the words that go on the film itself, at the places
// where letter() in js/game/film.js writes them, and the way out. The controls go when nobody has moved for a while.
import { h, css, newId } from './dom.js';
import { keepButton } from './keep.js';

const IDLE = 3000; // ms

export function film(ctx, first) {
  const heading = newId('film');
  const title = h('h1.film-title', { id: heading }, first.title), line = h('p.film-line', first.line), name = h('p.film-name', 'Merrow Light');
  const back = h('button.sea-act', { onclick: () => leave() }, 'Back');
  const bar = h('div.film-bar', back);
  const el = h('section.screen.film', { tabindex: -1, 'aria-labelledby': heading }, title, line, name, bar);
  let over = false, kept = null, timer = 0;

  const leave = () => { ctx.sound('back'); ctx.hook('onFilmClose'); };
  function wake() {
    clearTimeout(timer);
    bar.classList.remove('idle');
    if (!over) timer = setTimeout(() => bar.classList.add('idle'), IDLE);
  }
  const events = ['pointermove', 'pointerdown', 'keydown'];
  for (const type of events) addEventListener(type, wake, { passive: true, capture: true });

  function refresh(data) {
    if (data.over && !over) { over = true; wake(); }
    if (over && !kept && typeof data.keep === 'function') bar.append(kept = keepButton('Keep the film', data.keep));
  }

  // The same sizes and places as on the film, but never too small to read.
  function fit() {
    const { w, h: tall } = ctx.size, u = Math.min(w / 1280, tall / 720) * 1.05, side = Math.max(18, 44 * u), foot = tall - Math.max(20, 44 * u);
    const small = Math.max(14, 17 * u), big = Math.max(28, 44 * u), sign = Math.max(15, 21 * u), room = w * 0.62;
    css(title, 'fontSize', `${big}px`); css(line, 'fontSize', `${small}px`); css(name, 'fontSize', `${sign}px`);
    css(line, 'maxWidth', `${Math.min(room, w - side * 2 - sign * 6.6)}px`);
    for (const p of [title, line, name]) p.style.transform = '';
    const put = (p, x, y, right) => {
      const strut = h('i.strut');
      p.append(strut);
      const base = strut.getBoundingClientRect().bottom - p.getBoundingClientRect().top, wide = p.offsetWidth;
      strut.remove();
      p.style.transform = `translate(${right ? x - wide : x}px, ${y - base}px) scaleX(${p === title ? Math.min(1, room / wide) : 1})`;
      return y - base;
    };
    const top = put(line, side, foot);
    put(title, side, Math.min(foot - Math.max(18, 28 * u), top - big * 0.1));
    put(name, w - side, foot, true);
  }

  refresh(first);
  wake();
  return {
    el, refresh, fit,
    escape: () => { leave(); return true; },
    enter: () => { back.focus({ preventScroll: true }); return true; }, // the first press only finds the way out
    leave: () => { clearTimeout(timer); for (const type of events) removeEventListener(type, wake, { capture: true }); },
  };
}
