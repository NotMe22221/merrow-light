// The watch: as little as a keeper needs, in bone type straight on the sea. The moon says how much of the night is left, the
// tally who is home, the brass gauge how much breath the lamp has. The horn, the rockets and the pause are the only things
// here that can be pressed; everything else lets the pointer through.
import { clamp01 } from '../core/math.js';
import { h, s, said, css } from './dom.js';
import { icon, nightArc, gaugeFace, gaugeNeedle, GAUGE_SWEEP, vessel } from './marks.js';
import { createTags } from './labels.js';

const LOW = 0.22; // pressure below which the gauge is in the red
const RING = 2 * Math.PI * 29;

// The night runs from four in the afternoon to eight in the morning, with midnight half way through, or when the bells ring for it.
// clock and bells: 0 to 1. On the last night the clock is not simply the time gone by, so it is asked for and never worked out here.
const bellsIn = ({ script = [], duration }) => (script.find((e) => e.type === 'midnight')?.t ?? duration / 2) / duration;
function hourOf(clock, bells) {
  const H = Math.floor(clock < bells ? 16 + 8 * (clock / bells) : 24 + 8 * ((clock - bells) / (1 - bells))) % 24;
  return H === 0 ? 'midnight' : H < 12 ? `${H} am` : `${H - 12} pm`;
}

// A button for a hand that is busy. Phones often give no click to a second finger, so a press counts as soon as it lands, and the
// click that may follow is ignored; a click with no pointer behind it is the keyboard or a screen reader.
function quick(el, act) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault(); // and so it never takes the keyboard's attention from the lamp
    act();
  });
  el.addEventListener('click', (e) => { if (e.detail === 0) act(); });
  return el;
}

export function watch(ctx, data) {
  const { title, hasHorn, hasRockets, endless, resumed } = data;
  const touch = data.touch || ctx.touch; // the game only knows once a finger has landed on the sea
  const n = Number.isInteger(data.n) && data.n > 0 ? data.n : 0;

  // --- The night ---
  const hour = h('p.hour'), sky = h('div.sky', { 'aria-hidden': 'true' }), moon = h('i.moon');
  let arc = null, night = null, bells = 0.5;
  function drawArc() {
    const { w, short, u } = ctx.size, narrow = w < 560;
    const dues = !night || endless ? [] : (night.arrivals || []).filter((a) => a.t < night.duration && a.kind !== 'lugger' && a.kind !== 'ghost').map((a) => clamp01(a.t / night.duration));
    arc = nightArc({ width: Math.round(narrow ? Math.min(150, w * 0.36) : short ? 210 : 250 * u), rise: narrow ? 20 : short ? 15 : 30 * u, marks: dues });
    sky.replaceChildren(arc.el, moon);
    sky.style.width = `${arc.w}px`;
    moon.style.left = `${arc.cx}px`;
    moon.style.top = `${arc.cy - arc.r}px`;
    moon.style.transformOrigin = `0 ${arc.r}px`;
  }

  // --- The tally ---
  const home = h('b', '0'), coming = h('b', '0'), spare = h('b'), hulls = h('span.hulls', { 'aria-hidden': 'true' });
  const tally = h('div.tally-box', h('p', h('span', home, ' home'), endless ? null : h('span', coming, ' to come')), h('p.spare', hulls, h('span', spare, ' to spare')));
  let reckoned = '';
  function reckon(T) {
    const key = `${T.due}|${T.home}|${T.lost}|${T.allow}`;
    if (key === reckoned) return;
    reckoned = key;
    const left = Math.max(0, T.allow - T.lost);
    tally.classList.toggle('empty', !endless && !T.due && !T.home && !T.lost);
    home.textContent = T.home;
    coming.textContent = Math.max(0, T.due - T.home - T.lost);
    hulls.replaceChildren(...Array.from({ length: Math.min(7, Math.max(T.allow, T.lost)) }, (_, i) => h(`span.hull${i < T.lost ? '.lost' : ''}`, vessel('smack'))));
    spare.textContent = left || 'none';
    tally.classList.toggle('last', !left);
  }

  // --- The lamp ---
  const needle = gaugeNeedle();
  const gauge = h('div.gauge', { role: 'img', 'aria-label': 'Lamp pressure' }, gaugeFace(LOW), needle, h('span.breath', 'Let it breathe'));
  const cueLeft = s('circle.cue-left', { cx: 32, cy: 32, r: 26, pathLength: 100 });
  const cue = h('div.cue-box', { 'aria-hidden': 'true' }, s('svg.cue', { viewBox: '0 0 64 64' }, s('circle.cue-track', { cx: 32, cy: 32, r: 26 }), cueLeft));
  let starved = null, low = null;

  // --- Horn and rockets ---
  function tool(name, key, label, art, hook) {
    const face = s('circle.ring-face', { cx: 32, cy: 32, r: 29, 'stroke-dasharray': RING.toFixed(1) });
    const el = h(`button.tool.${name}`, { 'aria-label': label, 'aria-keyshortcuts': key },
      s('svg.ring-cool', { viewBox: '0 0 64 64', 'aria-hidden': 'true' }, s('circle.ring-back', { cx: 32, cy: 32, r: 29 }), face), art,
      touch ? null : h('span.tool-key', { 'aria-hidden': 'true' }, key));
    quick(el, () => { if (!el.classList.contains('spent')) ctx.hook(hook); });
    return { el, face, spent: null };
  }
  const horn = hasHorn ? tool('horn', 'H', 'Sound the horn', icon.horn(), 'onHorn') : null;
  const rocket = hasRockets ? tool('rocket', 'R', 'Fire a rocket', icon.rocket(), 'onRocket') : null;
  const stock = h('span.stock', { 'aria-hidden': 'true' });
  rocket?.el.append(stock);
  const tools = h('div.tools', rocket?.el, horn?.el);
  const halt = quick(h('button.tool.halt', { 'aria-label': 'Pause', 'aria-keyshortcuts': 'P Escape' }, icon.pause()), () => ctx.hook('onPause'));
  function cooling(T, cool, spent) {
    css(T.face, 'strokeDashoffset', (RING * clamp01(cool)).toFixed(0));
    if (T.spent !== spent) { T.spent = spent; T.el.classList.toggle('spent', spent); T.el.setAttribute('aria-disabled', String(spent)); }
  }

  // --- Words ---
  const line = h('p.teach', { role: 'status' }), lessons = [];
  let lineTimer = 0;
  function teach(text) { lessons.push(text); if (lessons.length === 1) speak(); }
  function speak() {
    const text = lessons[0];
    line.textContent = text;
    line.classList.add('up');
    lineTimer = setTimeout(() => {
      line.classList.remove('up');
      lineTimer = setTimeout(() => { lessons.shift(); if (lessons.length) speak(); }, 420);
    }, 3400 + text.length * 62);
  }
  // The night's name, large, for as long as it takes the lamp to warm.
  const card = resumed ? null : h('div.card', { 'aria-hidden': 'true' }, n ? h('span.card-n', n) : null, h('span.card-title', title || (endless ? 'The long dark' : '')));
  card?.addEventListener('animationend', () => card.remove());

  const layer = h('div.sea-layer'), top = h('div.top-row', tally, h('div.clock', sky, hour), halt);
  const el = h('section.screen.hud', { tabindex: -1, 'aria-label': n ? `The watch, night ${n}` : 'The watch' },
    layer, cue, top, gauge, tools, line, card, said('Aim with the arrow keys. Hold the space bar to burn.'));
  const tags = createTags(ctx, layer);
  let safe = { top: 0, right: 0, bottom: 0, left: 0 }, tock = '', running = false;

  function fit() {
    drawArc();
    tags.remeasure();
    // Measured once for each size of window: the camera keeps the sea clear of these.
    const all = el.getBoundingClientRect(), box = (q) => q.getBoundingClientRect(), { w, h: ht, short } = ctx.size;
    const g = box(gauge), t = box(tools), bar = box(top);
    if (short) safe = { top: 0, bottom: 0, left: Math.ceil(g.right - all.left + 6), right: Math.ceil(all.right - Math.min(t.width ? t.left : Infinity, box(halt).left) + 6) };
    else if (ht > w) safe = { top: Math.ceil(bar.bottom - all.top + 4), bottom: Math.ceil(all.bottom - Math.min(g.top, t.height ? t.top : Infinity) + 6), left: 0, right: 0 };
    else safe = { top: Math.ceil(bar.bottom - all.top), bottom: 0, left: 0, right: 0 };
  }

  function update(dt, state, view) {
    running = true;
    if (night !== state.night) { night = state.night; bells = bellsIn(night); drawArc(); }
    const { lamp } = state, clock = clamp01(state.clock);

    css(moon, 'transform', `rotate(${((clock * 2 - 1) * arc.spread).toFixed(3)}rad)`);
    const now = endless ? `${Math.floor(state.t / 60)} min` : hourOf(clock, bells);
    if (now !== tock) { tock = now; hour.textContent = now; }
    reckon(state.tally);

    const shiver = lamp.starved && !ctx.still ? Math.sin(state.t * 47) * 2.2 : 0;
    css(needle, 'transform', `rotate(${((clamp01(lamp.pressure) - 0.5) * GAUGE_SWEEP + shiver).toFixed(1)}deg)`);
    if (!!lamp.starved !== starved) { starved = !!lamp.starved; el.classList.toggle('starved', starved); }
    const isLow = starved || lamp.pressure < LOW;
    if (isLow !== low) { low = isLow; el.classList.toggle('low', low); }

    // The same news where the eyes are: a ring round the light, only when its breath is running out.
    const need = starved ? 1 : clamp01((0.42 - lamp.pressure) / 0.14) * clamp01(lamp.burn * 1.5);
    css(cue, 'opacity', need.toFixed(2));
    if (need > 0.01) {
      const p = view.project(lamp.pool.x, lamp.pool.y, 0);
      css(cue, 'transform', `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`);
      css(cueLeft, 'strokeDashoffset', (100 - clamp01(lamp.pressure) * 100).toFixed(0));
    }

    if (horn) cooling(horn, state.horn.cool, !state.horn.ready);
    if (rocket) {
      const { left } = state.rockets;
      cooling(rocket, state.rockets.active, left <= 0);
      if (rocket.left !== left) {
        rocket.left = left;
        stock.textContent = left;
        rocket.el.setAttribute('aria-label', left ? `Fire a rocket, ${left} left` : 'No rockets left');
      }
    }
    tags.update(dt, state, view);
  }

  return {
    el, fit, update, teach,
    event(ev) { if (running) tags.event(ev); },
    safeArea: () => ({ ...safe }),
    leave: () => clearTimeout(lineTimer),
  };
}
