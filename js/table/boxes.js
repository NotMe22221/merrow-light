// The two ruled boxes in the corner of the chart: the weather expected, and what the harbour office is sending. Printed questions,
// answered in ink.
import { TAU, clamp, clamp01 } from '../core/math.js';
import { seaWords, windWords } from '../game/describe.js';
import { SHIP_TYPES } from '../content/shiptypes.js';
import { capital, h, newId, s } from '../ui/dom.js';
import { inkRing, vessel } from '../ui/marks.js';
import { FLAGS, PACES, SEAS, SKIES, VESSELS, WINDS, WIND_POINTS, setTraffic, setWeather } from './chart.js';
import { windHeading } from './model.js';
import { FACE } from './lettering.js';
import { PEN, REDPENCIL, pen, pencil, wander } from './pen.js';
import { sign } from './signs.js';
import { dueWords } from './words.js';

const ENTRIES = { rain: 'Rain', snow: 'Snow', fog: 'Thick fog', ice: 'Ice coming down', creature: 'Something in the water' };
const SKY = { moon: 'Good moon', dark: 'No moon', aurora: 'Northern lights' };
const LONG = ['Short', 'Usual', 'Long'];

// desk: { chart(), commit(next, what, run), sound(name) }
export function createBoxes(desk) {
  const weather = (patch, what, run) => desk.commit(setWeather(desk.chart(), patch), what, run);
  const traffic = (patch, what) => desk.commit(setTraffic(desk.chart(), patch), what);

  // One of several, ringed in pencil. The pictures say it at a glance, the words beside the question say it plainly.
  const oneOf = (cls, legend, options, choose) => {
    const name = newId(cls), says = h('span.ct-hand.ct-says', { 'aria-hidden': 'true' }), inputs = options.map((_, i) => h('input', { type: 'radio', name, value: i, onchange: () => { choose(i); desk.sound('pen'); } }));
    const el = h(`div.ct-row.ct-${cls}`, { role: 'radiogroup', 'aria-label': legend }, h('div.ct-ask', { 'aria-hidden': 'true' }, h('span.ct-legend', legend), says),
      h('div.ct-picks', options.map(([word, face], i) => h('label.ct-pick', inputs[i], h('span.ct-face', face ?? word, face && h('span.ct-sr', word), inkRing(cls + i))))));
    return { el, set(i, text = '') { inputs.forEach((input, k) => { input.checked = k === i; }); says.textContent = text; } };
  };

  // ---- weather ----
  const dial = createDial((dir, wind) => weather({ dir, wind }, 'Wind changed', 'wind'), desk.sound);
  const windSays = h('p.ct-hand.ct-wind-says', { 'aria-hidden': 'true' });
  const sea = oneOf('seas', 'Sea', SEAS.map((v, i) => [seaWords({ sea: v }), sign(`sea${i}`)]), (i) => weather({ sea: i }, 'Sea changed'));
  const sky = oneOf('skies', 'Sky', SKIES.map((k) => [SKY[k], sign(k)]), (i) => weather({ sky: i }, 'Sky changed'));
  const answers = {};
  const entries = h('div.ct-entries', FLAGS.map((f) => {
    const says = h('span.ct-hand', { 'aria-hidden': 'true' });
    answers[f] = { says, el: h(`button.ct-entry.ct-${f}`, { role: 'switch', onclick: () => { const yes = !desk.chart().weather[f]; weather({ [f]: yes }, `${ENTRIES[f]}: ${yes ? 'yes' : 'no'}`); desk.sound('pen'); } }, h('span', ENTRIES[f]), h('i.ct-dots', { 'aria-hidden': 'true' }), says) };
    return answers[f].el;
  }));
  const id = newId('box'), id2 = newId('box');
  const weatherBox = h('section.ct-box.ct-weather', { 'aria-labelledby': id }, h('h2', { id }, 'Weather expected'),
    h('div.ct-wind', h('span.ct-legend', 'Wind'), dial.el, windSays), sea.el, sky.el, entries);

  // ---- ships ----
  const pace = oneOf('paces', 'How busy', PACES.map((p) => [capital(p)]), (i) => traffic({ pace: i }, `${capital(PACES[i])} traffic`));
  const long = oneOf('longs', 'How long', LONG.map((w) => [w]), (i) => traffic({ length: i }, `A ${LONG[i].toLowerCase()} night`));
  const ticks = VESSELS.map((k) => h('input', { type: 'checkbox', value: k, onchange: (e) => {
    const now = desk.chart().traffic.kinds, kinds = e.target.checked ? [...now, k] : now.filter((v) => v !== k);
    if (!kinds.length) { e.target.checked = true; desk.say('Somebody has to come.'); return desk.sound('no'); }
    traffic({ kinds }, `${SHIP_TYPES[k].label}: ${e.target.checked ? 'expected' : 'not expected'}`); desk.sound('pen');
  } }));
  const ships = h('div.ct-row.ct-ships', { role: 'group', 'aria-label': 'Vessels to expect' }, h('div.ct-fleet', VESSELS.map((k, i) => h('label.ct-ship', ticks[i], h('span.ct-hull', vessel(k), tickMark()), h('span', capital(k))))));
  const due = h('p.ct-hand.ct-due');
  const office = h('section.ct-box.ct-office', { 'aria-labelledby': id2 }, h('h2', { id: id2 }, 'Harbour office'), pace.el, ships, long.el, due);

  return {
    el: h('div.ct-boxes', weatherBox, office),
    print: dial.draw, // again, when the type has come
    // Along a row with the arrow keys. A browser would do it, but the page under the table has a use of its own for up and down.
    key(e) {
      const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], row = e.target.type === 'radio' && e.target.closest('.ct-picks');
      if (!by || !row) return false;
      const all = [...row.querySelectorAll('input')], next = all[(all.indexOf(e.target) + by + all.length) % all.length];
      next.focus(); next.click();
      return true;
    },
    update(chart, night) {
      const w = chart.weather, t = chart.traffic;
      dial.set(w.dir, w.wind);
      const blows = w.wind ? windWords({ windDir: windHeading(w), windSpeed: WINDS[w.wind] }) : 'None';
      windSays.textContent = blows.length > 13 ? blows.replace(', ', ',\n') : blows;
      sea.set(w.sea, seaWords({ sea: SEAS[w.sea] }));
      sky.set(w.sky, SKY[SKIES[w.sky]]);
      for (const f of FLAGS) { answers[f].el.setAttribute('aria-checked', w[f]); answers[f].says.textContent = w[f] ? 'yes' : 'no'; }
      pace.set(t.pace); long.set(t.length);
      VESSELS.forEach((k, i) => { ticks[i].checked = t.kinds.includes(k); });
      due.textContent = dueWords(night);
    },
  };
}

const tickMark = () => s('svg.ct-tick', { viewBox: '0 0 26 26', 'aria-hidden': 'true', focusable: 'false' }, s('path', { d: 'M4 14C7 15.4 9 18.5 10.4 22 12.8 13.5 17.5 6.5 24.5 1.5' }));

// The wind, as an arrow that flies with it. It is dragged round by the head, and the further out the harder it blows: one feather
// for each step, the way they are drawn on weather charts.
function createDial(turned, sound) {
  const SIZE = 104, R = 41, c = document.createElement('canvas'), k = Math.max(2, Math.min(3, Math.ceil(devicePixelRatio || 1))), ctx = c.getContext('2d');
  c.width = c.height = SIZE * k;
  let dir = 0, wind = 0, held = false;
  const el = h('a.ct-dial', { tabindex: 0, role: 'slider', 'aria-label': 'Wind. Left and right turn it, up and down make it stronger or weaker', 'aria-valuemin': 0, 'aria-valuemax': WIND_POINTS - 1 }, c);

  function draw() {
    ctx.setTransform(k, 0, 0, k, (SIZE * k) / 2, (SIZE * k) / 2);
    ctx.clearRect(-SIZE, -SIZE, SIZE * 2, SIZE * 2);
    ctx.fillStyle = 'rgb(240 246 244 / .55)'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgb(22 35 43 / .9)';
    for (const [r, w] of [[R, 1], [R - 2.4, 0.5], [R * 0.24, 0.5]]) { ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
    ctx.lineWidth = 0.7; ctx.beginPath();
    for (let i = 0; i < WIND_POINTS; i++) { const a = (i / WIND_POINTS) * TAU, d = i % 8 ? (i % 4 ? 3.4 : 5.5) : 7.5; ctx.moveTo(Math.sin(a) * (R - 2.4), -Math.cos(a) * (R - 2.4)); ctx.lineTo(Math.sin(a) * (R - 2.4 - d), -Math.cos(a) * (R - 2.4 - d)); }
    ctx.stroke();
    ctx.fillStyle = 'rgb(22 35 43 / .95)'; ctx.font = `600 9.5px ${FACE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ['N', 'E', 'S', 'W'].forEach((l, i) => ctx.fillText(l, Math.sin((i / 4) * TAU) * (R + 6.4), -Math.cos((i / 4) * TAU) * (R + 6.4) + 0.5));
    if (!wind) { pencil(ctx, wander(Array.from({ length: 16 }, (_, i) => [Math.sin((i / 14) * TAU) * 6, -Math.cos((i / 14) * TAU) * 6]), { gap: 2, off: 0.4, seed: 3 }), 2.2, { seed: 2 }); return; }
    const a = (dir / WIND_POINTS) * TAU, f = [Math.sin(a), -Math.cos(a)], on = (t, side = 0) => [f[0] * t - f[1] * side, f[1] * t + f[0] * side], tip = 31, tail = -30;
    pen(ctx, wander([on(tail), on(-8, 0.7), on(tip)], { gap: 3, off: 0.5, seed: 4 }), 2.6, { seed: 4, taper: 0.05, color: REDPENCIL, alpha: 0.22 });
    pencil(ctx, wander([on(tail), on(-8, 0.7), on(tip)], { gap: 3, off: 0.5, seed: 4 }), 2.7, { seed: 4 });
    for (const side of [-1, 1]) pencil(ctx, wander([on(tip), on(tip - 10, side * 5.6)], { gap: 3, off: 0.3, seed: 6 + side }), 2.7, { seed: 5 });
    for (let i = 0; i < wind; i++) pen(ctx, wander([on(tail + 1 + i * 5), on(tail - 5 + i * 5, 9.5)], { gap: 2.5, off: 0.3, seed: i + 2 }), 1.9, { seed: i, taper: 0.2, color: PEN });
  }
  function set(d, w) {
    if (d === dir && w === wind && el.hasAttribute('aria-valuenow')) return;
    dir = d; wind = w;
    el.setAttribute('aria-valuenow', dir);
    el.setAttribute('aria-valuetext', wind ? windWords({ windDir: (dir / WIND_POINTS) * TAU, windSpeed: WINDS[wind] }) : 'None');
    draw();
  }
  const turn = (d, w) => { d = ((d % WIND_POINTS) + WIND_POINTS) % WIND_POINTS; w = clamp(w, 0, WINDS.length - 1); if (d === dir && w === wind) return; sound('tick'); turned(d, w); };
  function aim(e) {
    const b = el.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, far = Math.hypot(x, y) / (b.width * (R / SIZE));
    turn(far < 0.16 ? dir : Math.round((Math.atan2(x, -y) / TAU) * WIND_POINTS), far < 0.16 ? 0 : 1 + Math.round(clamp01((far - 0.28) / 0.66) * (WINDS.length - 2)));
  }
  el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; held = true; try { el.setPointerCapture(e.pointerId); } catch { /* let go already */ } el.focus({ preventScroll: true }); e.preventDefault(); aim(e); });
  el.addEventListener('pointermove', (e) => { if (held) aim(e); });
  el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); // or it scrolls the page it is on
  for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, () => { held = false; });
  el.turnBy = (e) => { const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (by) turn(dir + by[0], wind + by[1]); return !!by; };
  return { el, set, draw };
}
