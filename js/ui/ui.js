// The interface: one screen at a time over the sea, the HUD while the lamp is burning, and the rules that hold everywhere
// (size, focus, keys, quiet announcements). Screens are built by the modules beside this one.
//
//   const ui = createUI(root, hooks);  ui.setOptions(settings);  ui.show('title', data);
//   every frame: ui.update(dt, state, view);  every sim event: ui.event(ev);
//
// A screen is a function (ctx, data) -> { el, ...any of:
//   refresh(data)  the same screen shown again with new facts     fit()    the window or the type has changed size
//   enter()        Enter, pressed on nothing in particular        escape() Escape; either returns true if it did something
//   key(e)         any other key                                  leave()  tidy up timers
//   focus()        the element to focus first                     update(dt, state, view), event(ev), teach(text), safeArea() }
import { clamp } from '../core/math.js';
import { h } from './dom.js';
import { fetchHands } from './hand.js';
import { title } from './title.js';
import { dusk } from './dusk.js';
import { watch } from './hud.js';
import { pause, settings } from './settings.js';
import { dawn } from './dawn.js';
import { day } from './day.js';
import { ledger } from './ledger.js';
import { ending } from './ending.js';
import { endlessOver } from './slate.js';
import { film } from './film.js';

const SCREENS = { title, dusk, watch, pause, settings, dawn, day, ledger, ending, endlessOver, film };
const DEFAULTS = { plainLog: false, largeText: false, reducedMotion: null, calmFlashes: false, alwaysNames: false };

export function createUI(root, hooks = {}) {
  const opts = { ...DEFAULTS };
  const prefers = matchMedia('(prefers-reduced-motion: reduce)'), coarse = matchMedia('(pointer: coarse)');
  const live = h('div.sr', { 'aria-live': 'polite', 'aria-atomic': 'true' });
  const slip = h('p.toast', { role: 'status' }); // one passing remark at a time, on any screen
  const size = { w: 0, h: 0 };
  const over = []; // papers held up over the screen, topmost last
  let current = null, shownAt = 0, slipTimer = 0;

  root.classList.add('ui');
  root.append(slip, live);

  const ctx = {
    opts, root, size,
    get still() { return opts.reducedMotion ?? prefers.matches; },
    get wide() { return size.wide; },
    get touch() { return coarse.matches; },
    hook(name, ...args) { return hooks[name]?.(...args); },
    sound(name) { hooks.onSound?.(name); },
    say(text) { live.textContent = ''; requestAnimationFrame(() => { live.textContent = text; }); },

    // Holds something up over the screen. It has the keys until it is put down; focus then goes back where it came from.
    // close(done) may play the putting down, and calls done() when the element can go.
    hold(el, { focus, close, key, fit: refit } = {}) {
      const back = document.activeElement, under = over.at(-1)?.el ?? current?.el;
      if (under) under.inert = true;
      root.insertBefore(el, slip);
      const H = {
        el, key, fit: refit,
        close: () => {
          const i = over.indexOf(H);
          if (i < 0) return;
          over.splice(i, 1);
          if (under) under.inert = false;
          el.inert = true;
          (back?.isConnected && back !== document.body ? back : under)?.focus({ preventScroll: true });
          if (close) close(() => el.remove()); else el.remove();
        },
      };
      over.push(H);
      refit?.();
      (focus ?? el).focus({ preventScroll: true });
      return H;
    },
  };

  // --- Size and style ---
  function measure() {
    const w = root.clientWidth || innerWidth, ht = root.clientHeight || innerHeight;
    const short = ht < 520, wide = w >= 1000 && ht >= 560;
    const u = clamp(0.4 + 0.6 * Math.min(w / 1280, ht / 720), short ? 0.86 : 0.95, 1.9);
    const t = u * (opts.largeText ? 1.2 : 1);
    Object.assign(size, { w, h: ht, u, t, wide, short });
    const set = (name, value) => root.style.setProperty(name, value);
    set('--u', `${u.toFixed(3)}px`);
    set('--t', `${t.toFixed(3)}px`);
    set('--cw', `${w}px`);
    set('--ch', `${ht}px`);
    const on = {
      wide, narrow: !wide, short, slim: w < 560, tall: ht > w,
      still: ctx.still, plain: opts.plainLog, large: opts.largeText, touch: coarse.matches,
    };
    for (const c of Object.keys(on)) root.classList.toggle(c, !!on[c]);
  }
  function fit() {
    measure();
    current?.fit?.();
    for (const H of over) H.fit?.();
  }
  const refit = () => { if (root.clientWidth !== size.w || root.clientHeight !== size.h) fit(); };

  function setOptions(values = {}) {
    for (const k of Object.keys(DEFAULTS)) if (values[k] !== undefined) opts[k] = values[k];
    fit();
  }

  // --- Showing screens ---
  function show(name, data = {}) {
    if (current?.name === name && current.refresh) { current.refresh(data); return; }
    while (over.length) over.pop().el.remove();
    const old = current;
    current = null;
    if (old) {
      old.leave?.();
      old.el.classList.add('leaving');
      old.el.inert = true;
      setTimeout(() => old.el.remove(), ctx.still ? 0 : 220);
    }
    measure();
    current = SCREENS[name](ctx, data);
    current.name = name;
    root.insertBefore(current.el, slip);
    current.fit?.();
    shownAt = performance.now();
    (current.focus?.() ?? current.el).focus({ preventScroll: true });
  }

  function toast(text) {
    clearTimeout(slipTimer);
    slip.textContent = text;
    slip.classList.add('up');
    slipTimer = setTimeout(() => slip.classList.remove('up'), 2600 + text.length * 45);
  }

  // --- Keys. Seen before anything else sees them; whatever a screen uses goes no further. ---
  const onControl = (el) => el instanceof HTMLElement && !!el.closest('button, input, select, textarea, a');
  function onKey(e) {
    // A key that opened this screen must not also act on it; and while something else lies over the whole interface (the chart table),
    // the keys are for that.
    if (!current || root.closest('[inert]') || e.timeStamp <= shownAt || e.metaKey || e.ctrlKey || e.altKey) return;
    const top = over.at(-1);
    let used = false;
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('button') && !top?.key) { e.preventDefault(); return; } // one press, one thing
    if (top) {
      if (top.key?.(e)) used = true;
      else if (e.key === 'Escape' && !e.repeat) { used = true; ctx.sound('back'); top.close(); }
    } else if (current.key?.(e)) used = true;
    else if (e.repeat) return;
    else if (e.key === 'Escape') used = !!current.escape?.();
    else if (e.key === 'Enter' && !onControl(e.target)) used = !!current.enter?.();
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }

  const watcher = new ResizeObserver(refit);
  watcher.observe(root);
  prefers.addEventListener?.('change', fit);
  addEventListener('keydown', onKey, true);
  document.fonts.addEventListener('loadingdone', fit); // a hand that has just arrived does not take up the same room
  const dropHands = fetchHands();
  measure();

  return {
    show, toast, setOptions,
    update(dt, state, view) { current?.update?.(dt, state, view); },
    event(ev) { current?.event?.(ev); },
    teach(text) { if (current?.teach) current.teach(text); else toast(text); },
    // The sides of the window the HUD needs, in CSS pixels. Always right for the window as it is now.
    safeArea() {
      refit();
      return current?.safeArea?.() ?? { top: 0, right: 0, bottom: 0, left: 0 };
    },
    dispose() {
      watcher.disconnect();
      clearTimeout(slipTimer);
      prefers.removeEventListener?.('change', fit);
      removeEventListener('keydown', onKey, true);
      document.fonts.removeEventListener('loadingdone', fit);
      dropHands();
      current?.leave?.();
      root.textContent = '';
      root.classList.remove('ui');
    },
  };
}
