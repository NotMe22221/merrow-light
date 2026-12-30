// The chart table: the place where a player draws a night of their own on the printed chart, and then keeps it.
//
//   const table = createTable(root, { onPlay(night), onClose(), onSound(name), library });
//   table.open({ kept: [1, 2, 3], chart? });  table.close();  table.current();  table.dispose();
//
// root: an empty element covering the window. The chart stays on the table between visits, and between sittings where the browser
// keeps things. open() returns a promise of the first complete picture.
import { clamp } from '../core/math.js';
import { fill, h, newId } from '../ui/dom.js';
import { flag, inkRing } from '../ui/marks.js';
import { createBoxes } from './boxes.js';
import { KIND_IDS, setTitle, tidy } from './chart.js';
import { createDrawer } from './drawer.js';
import { px, py } from './draw.js';
import { createHands } from './hands.js';
import { BLANK, FIRST, TITLE_MOST, UNNAMED, createHistory, problems, toNight } from './model.js';
import { writeIn, writePlain } from './pen.js';
import { HAVENS } from './place.js';
import { createPlates } from './plates.js';
import { createShelf } from './shelf.js';
import { sign, stamp } from './signs.js';
import { NAMES, leaveOpen, shutWords } from './words.js';

export function createTable(root, { onPlay, onClose, onSound, library = null } = {}) {
  const shelf = createShelf(), sound = (name) => onSound?.(name);
  let history = null, sitting = null;
  const begin = () => (history ??= createHistory(shelf.now || FIRST));

  const table = {
    open({ kept = [], chart = null } = {}) {
      begin();
      const given = chart && tidy(chart);
      if (given) history.push(given, 'Another chart laid down');
      sitting?.leave();
      sitting = sit(root, { history, shelf, sound, library, kept: kept.map(Number), play: (night) => onPlay?.(night), leave: () => onClose?.() });
      return sitting.drawn;
    },
    close() { sitting?.leave(); sitting = null; },
    current: () => begin().chart,
    dispose() { table.close(); history = null; },
  };
  return table;
}

// One sitting: everything that is on the screen between open() and close().
function sit(root, { history, shelf, sound, library, kept, play, leave }) {
  const stop = new AbortController(), on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: stop.signal, ...more });
  const chart = () => history.chart;
  let night = null, faults = [], seen = null, gone = false;

  // ---- what is on the table ----
  const plates = createPlates(), tools = {};
  const status = h('span.ct-hand.ct-last'), live = h('p.ct-sr', { 'aria-live': 'polite' });
  // A plain anchor: it can be focused, and whatever else listens for keys on this page leaves Enter alone on one.
  const how = newId('how'), sea = h('a.ct-sea', { tabindex: 0, role: 'application', 'aria-label': 'The chart', 'aria-describedby': how }, plates.ink, plates.live);
  const cell = (cls, name, face, onclick) => h(`button.ct-cell${cls}`, { onclick }, sign(face), h('span', name));

  const pick = (kind, viaKeys) => { sound('lift'); hands.take(kind); if (hands.tool && viaKeys) sea.focus({ preventScroll: true }); };
  for (const kind of [...KIND_IDS, 'rubber']) { tools[kind] = cell(kind === 'rubber' ? '.ct-rub' : '', NAMES[kind], kind, (e) => pick(kind, e.detail === 0)); tools[kind].setAttribute('aria-pressed', 'false'); tools[kind].prepend(inkRing(`tool-${kind}`)); }
  const undo = cell('.ct-undo', 'Undo', 'undo', () => step('undo')), redo = cell('.ct-redo', 'Redo', 'redo', () => step('redo'));
  const clean = cell('.ct-clean', 'Clean sheet', 'clean', () => { if (clean.getAttribute('aria-disabled')) return; hands.forget(); sound('page'); commit(Object.freeze({ ...BLANK, weather: chart().weather, traffic: chart().traffic }), 'A clean sheet'); });
  const drawerButton = cell('.ct-open', 'Drawer', 'drawer', () => drawer.open());
  const away = cell('.ct-leave', 'Leave', 'leave', () => goAway());

  const nameId = newId('name'), name = h('input.ct-hand', { id: nameId, type: 'text', maxlength: TITLE_MOST * 2, placeholder: UNNAMED, autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', enterkeyhint: 'done' });
  const cartouche = h('header.ct-title', h('h1', h('span', 'Approaches to '), h('b', 'Merrow Rock')), h('i.ct-swell', { 'aria-hidden': 'true' }),
    h('p.ct-survey', 'From a survey of 1861.', h('br'), 'Soundings in fathoms.'), h('div.ct-name', h('label', { for: nameId }, 'The night called'), name));

  const say = (text) => { fill(status); if (text) writeIn(status, text); live.textContent = ''; requestAnimationFrame(() => { live.textContent = text; }); };
  const desk = {
    chart, sound, say, commit,
    ink: (but) => { but = but ?? null; if (holding !== but) holding = but; draw('ink'); },
    live: () => draw('live'),
    chose: (tool) => { for (const k in tools) tools[k].setAttribute('aria-pressed', String(k === tool)); },
  };
  let holding = null; // the number of the mark that is in the hand, and so not on the inked sheet
  const hands = createHands(sea, plates, desk, () => el.classList.contains('ct-keys'));
  const boxes = createBoxes(desk);

  const why = h('span.ct-why'), keep = h('button.ct-act.ct-stamp', { onclick: keepIt }, h('span', 'Keep this night'), why); // why not, if not
  const turn = h('button.ct-act.ct-quiet.ct-turn', { 'aria-expanded': 'false', onclick: () => page(true) }, 'Weather and ships');
  const back = h('button.ct-act.ct-back', { onclick: () => page(false) }, 'Back to the chart');
  const forms = h('div.ct-forms', boxes.el, back);
  const flags = HAVENS.map((haven) => ({ haven, el: h('span.ct-flag', { 'aria-hidden': 'true' }, flag(haven.id)) }));

  const sheet = h('div.ct-sheet', plates.print, flags.map((f) => f.el), cartouche,
    h('div.ct-tools', { role: 'group', 'aria-label': 'Corrections' }, KIND_IDS.map((k) => tools[k])),
    h('div.ct-more', { role: 'group', 'aria-label': 'The sheet' }, tools.rubber, undo, redo, clean, drawerButton, away),
    h('div.ct-map', sea), h('p.ct-status', { 'aria-hidden': 'true' }, h('span.ct-small', 'Small corrections'), status), turn, forms, keep,
    h('p.ct-sr', { id: how }, 'Choose a sign, then use the arrow keys to move over the chart, with Shift for small steps, and Enter to put it down. With no sign in hand, Enter picks up what is under the cross and puts it down again. Delete rubs it out. Plus and minus change its size. The keys 1 to 8 choose a sign, 0 the rubber.'));
  const el = h('section.chart-table', { 'aria-label': 'The chart table' }, sheet, live);
  const drawer = createDrawer({ el, under: sheet, shelf, library, kept, chart, sound, say, lay: (next, what) => { hands.forget(); commit(next, what); }, focus: () => drawerButton.focus({ preventScroll: true }) });

  // ---- changing the chart ----
  function commit(next, what, run) {
    if (!next || next === chart()) return;
    history.push(next, what, run);
    if (what) say(`${what}.`);
    changed();
  }
  function step(way) {
    hands.cancel();
    const what = history[way]();
    if (what === null) return;
    hands.forget();
    sound(way === 'undo' ? 'rub' : 'pen');
    say(`${way === 'undo' ? 'Undone' : 'Done again'}: ${what.charAt(0).toLowerCase()}${what.slice(1)}.`);
    changed();
  }
  function changed() {
    const c = chart(), was = seen;
    seen = c; holding = null;
    shelf.lay(c);
    night = toNight(c);
    if (c.marks !== was?.marks) faults = problems(c).map((p) => ({ ...p, text: shutWords(p) }));
    if (c.marks !== was?.marks || c.weather !== was?.weather) draw('ink');
    boxes.update(c, night);
    if (document.activeElement !== name || name.value.trim() !== c.title.trim()) name.value = c.title;
    able(undo, history.canUndo); able(redo, history.canRedo); able(clean, c.marks.length || c.title); able(keep, !faults.length);
    why.textContent = faults.length ? leaveOpen(faults) : '';
    writeName();
    draw('live');
  }
  // Greyed, not disabled: the focus would fall off it.
  const able = (button, can) => (can ? button.removeAttribute('aria-disabled') : button.setAttribute('aria-disabled', 'true'));
  on(name, 'input', () => {
    const at = setTitle(chart(), name.value);
    if ([...name.value].length > TITLE_MOST) name.value = at.title;
    if (at.title !== chart().title) { history.push(at, 'The name', 'name'); changed(); }
  });
  on(name, 'change', () => { name.value = chart().title; });
  // A long name is written smaller, but not while it is being written: some phones zoom in on small type.
  const ruler = document.createElement('canvas').getContext('2d');
  function writeName() {
    name.style.fontSize = '';
    const css = getComputedStyle(name), size = Number.parseFloat(css.fontSize), room = name.clientWidth - 8;
    ruler.font = `${css.fontStyle} ${size}px ${css.fontFamily}`;
    name.style.fontSize = `${clamp((size * room) / Math.max(1, ruler.measureText(name.value).width * 1.02), document.activeElement === name ? 16 : 12.5, size).toFixed(1)}px`;
  }
  for (const type of ['focus', 'blur']) on(name, type, writeName);

  let struck = null; // the stamp, while it is wet: long enough for the game to take the chart away
  function keepIt() {
    if (struck) return;
    if (faults.length) { sound('no'); say(leaveOpen(faults)); return; }
    while (hands.drop()); // tool and all: what is stamped is the chart, with nothing hatched over it
    sound('stamp');
    sea.append((struck = stamp()));
    setTimeout(() => { struck.remove(); struck = null; }, 1200);
    draw('live');
    play(night);
  }
  // On a small sheet the weather and the ships are on the back.
  function page(over) {
    hands.cancel();
    el.classList.toggle('ct-over', over);
    turn.setAttribute('aria-expanded', String(over));
    sound('page');
    (over ? back : turn).focus({ preventScroll: true });
  }

  // ---- drawing, at most once a frame ----
  const stale = new Set();
  let frame = 0;
  function draw(...what) { for (const w of what) stale.add(w); if (!frame && !gone) frame = requestAnimationFrame(paint); }
  function paint() {
    frame = 0;
    if (!plates.view) return;
    if (stale.has('ink')) plates.inked({ marks: chart().marks, night, faults: holding === null ? faults : [], but: holding });
    plates.moving(hands.scene());
    stale.clear();
  }

  // ---- the size of the window ----
  let printed = null, soon = 0;
  function fit() {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    // A wide window has the whole sheet: the coast runs out on either side into empty country, and that is where the boxes go. Their
    // entries are ruled close, for a mouse and good eyes. Everybody else gets the chart alone, and a page to turn to.
    const grown = Math.min(W / 1280, H / 720), full = clamp(grown, 0.95, 1.9);
    const roomy = !large && !matchMedia('(pointer: coarse)').matches && H >= 710 * full && ((W - 64) / 2 - 234 * full) / 126 > ((H - 83) / 231) * 0.88;
    const u = roomy ? full : clamp(0.4 + 0.6 * grown, H < 520 ? 0.86 : 0.95, 1.9);
    el.dataset.lie = roomy ? 'wide' : W / H > 1.12 ? 'flank' : 'tall';
    el.style.setProperty('--u', `${u.toFixed(3)}px`);
    el.style.setProperty('--h', `${H}px`);
    el.style.setProperty('--w', `${W}px`);
    if (roomy) { el.classList.remove('ct-over'); turn.setAttribute('aria-expanded', 'false'); }
    const paper = sheet.getBoundingClientRect(), map = sea.getBoundingClientRect(), wide = map.width, high = map.height;
    const s = roomy ? Math.min(high / 231, (wide / 2 - 222 * u) / 126) : Math.min(wide / 207, high / 214), spare = high / s - (roomy ? 231 : 214);
    const x0 = map.left - paper.left, y0 = map.top - paper.top, south = 27 + clamp(spare * 0.3, 0, 8);
    const view = { s, w: paper.width, h: paper.height, x0, y0, x1: x0 + wide, y1: y0 + high, ox: x0 + wide / 2, oy: y0 + high - south * s, border: Math.min(x0, y0) };
    // What the notes and the boxes leave to be seen of it.
    view.west = roomy ? cartouche.getBoundingClientRect().right - paper.left : view.x0;
    view.east = roomy ? forms.getBoundingClientRect().left - paper.left : view.x1;
    for (const { haven, el: f } of flags) { f.style.left = `${px(view, haven.x)}px`; f.style.top = `${py(view, haven.y)}px`; f.style.setProperty('--f', clamp(s / 2.9, 0.86, 1.5).toFixed(3)); }
    writeName();
    const same = printed && Object.keys(view).every((k) => Math.abs(view[k] - printed[k]) < 0.01) && printed.ratio === devicePixelRatio;
    if (same) return;
    clearTimeout(soon);
    const print = () => { plates.printed(view); boxes.print(); printed = { ...view, ratio: devicePixelRatio }; draw('ink'); };
    if (!printed) print(); else soon = setTimeout(print, 90); // while the window is being pulled about the old print is stretched to fit
  }

  // ---- keys: seen by the whole page, because the hand may be resting anywhere on the table ----
  function key(e) {
    if (gone || e.isComposing) return;
    const { target } = e, typing = target instanceof HTMLElement && target.matches('input[type="text"], textarea'), mod = e.ctrlKey || e.metaKey;
    let used = false;
    if (struck || (!plates.view && e.key !== 'Escape')) used = true;
    else if (drawer.isOpen) used = drawer.key(e);
    else if (e.key === 'Escape') { used = true; if (!e.repeat) escape(); }
    else if (mod && !e.altKey && !typing && 'zZyY'.includes(e.key)) { used = true; step(e.shiftKey || e.key.toLowerCase() === 'y' ? 'redo' : 'undo'); }
    else if (mod || e.altKey) return;
    else if (typing) { if (e.key === 'Enter') { used = true; sea.focus({ preventScroll: true }); } }
    else if (target.closest?.('.ct-dial')) used = target.closest('.ct-dial').turnBy(e);
    else if (target.closest?.('.ct-sea')) used = hands.key(e);
    else used = boxes.key(e);
    if (!used && !typing && !drawer.isOpen && !mod && /^[0-8]$/.test(e.key) && !target.matches?.('input')) { used = true; pick(e.key === '0' ? 'rubber' : KIND_IDS[e.key - 1], true); }
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  function escape() {
    if (el.classList.contains('ct-over')) return page(false);
    if (!hands.drop()) goAway();
  }
  function goAway() {
    if (struck) return; // the chart is already on its way to the harbour office
    sound('back');
    leave();
  }
  let tabbed = false; // the focus is on its way somewhere, and not lost
  on(window, 'keydown', (e) => { el.classList.add('ct-keys'); tabbed = e.key === 'Tab'; }, { capture: true });
  on(window, 'keydown', key, { capture: true });
  on(el, 'pointerdown', () => { el.classList.remove('ct-keys'); tabbed = false; }, { capture: true });
  // Pressing on bare paper must not take the focus off the table.
  on(el, 'mousedown', (e) => { if (!e.target.closest('button, input, textarea, label, a')) e.preventDefault(); });
  // When what had the focus goes away, the chart has it.
  on(el, 'focusout', () => requestAnimationFrame(() => {
    if (gone || tabbed || (document.activeElement ?? document.body) !== document.body) return;
    if (drawer.isOpen) drawer.rest(); else sea.focus({ preventScroll: true });
  }));

  // ---- sitting down ----
  // Nothing under the table can be reached while it is open. What is empty is left alone: the curtain has to catch what is pressed while it falls.
  const aside = [...(root.parentElement?.children || [])].filter((other) => other !== root && other.childElementCount && !other.inert);
  for (const other of aside) other.inert = true;
  // The keeper's settings, as the log book wears them.
  const wears = (name) => !!document.querySelector('.ui')?.classList.contains(name), plain = wears('plain'), large = wears('large');
  writePlain(plain);
  el.classList.toggle('ct-plain', plain);
  el.classList.toggle('ct-large', large);
  el.classList.toggle('ct-still', wears('still') || matchMedia('(prefers-reduced-motion: reduce)').matches);
  el.classList.toggle('ct-keys', !!document.activeElement?.matches(':focus-visible'));
  root.append(el);
  sea.focus({ preventScroll: true });
  changed();
  fill(status);
  const watcher = new ResizeObserver(fit);
  const faces = ['500 14px Besley', '700 14px Besley', 'italic 500 14px Besley', '20px "La Belle Aurore"'];
  const lettered = Promise.all(faces.map((f) => document.fonts.load(f).catch(() => null)));
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const drawn = Promise.race([lettered.then(() => true), wait(700)]).then((ready) => {
    if (gone) return;
    watcher.observe(el);
    fit();
    if (!ready) lettered.then(() => { if (!gone) { printed = null; fit(); } });
    return new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('ct-lit'); done(); })); });
  });

  return {
    drawn,
    leave() {
      if (gone) return;
      gone = true;
      hands.stop(); drawer.stop(); stop.abort(); watcher.disconnect();
      cancelAnimationFrame(frame); clearTimeout(soon);
      for (const other of aside) other.inert = false;
      el.remove();
    },
  };
}
