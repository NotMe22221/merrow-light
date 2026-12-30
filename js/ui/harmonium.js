// The harmonium in the parlour, C to E: ten naturals and the seven blacks between them. It can be played with any number of
// fingers, by sliding, from the computer's own keys, and one key at a time by anyone who gets about with Tab.
//
// A key may be held by more than one thing at once. It sounds from the first of them until the last lets go.
import { rng } from '../core/math.js';
import { h, s, drawing } from './dom.js';
import { write } from './hand.js';

const NAMES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
const isBlack = (note) => NAMES[note % 12].length > 1;
// The row under the fingers and the one above it, by where they are rather than by what is printed on them.
const ROW = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];

// The margin of the hymn book: the end of a printed stave, and three notes in pencil.
function margin() {
  const stave = (y0, x1, gap) => Array.from({ length: 5 }, (_, i) => `M0 ${y0 + i * gap}H${x1}`).join('');
  const note = (x, y, up = true) => [s('ellipse', { cx: x, cy: y, rx: 5.2, ry: 3.9, transform: `rotate(-18 ${x} ${y})` }), s('path', { d: up ? `M${x + 4.8} ${y - 1}V${y - 27}` : `M${x - 4.8} ${y + 1}V${y + 27}` })];
  return drawing('0 0 330 128', '.margin',
    s('path.printed', { d: `${stave(14, 84, 7)}M84 14V42M60 14V42${stave(72, 84, 7)}M84 72V100M32 72V100M2 52H30M36 52H52M58 52H80M2 58H20M26 58H60M66 58H78` }),
    s('g.printed-notes', note(18, 24.5), note(40, 31.5), note(70, 28), note(16, 90, false), note(50, 82.5, false), note(68, 86, false)),
    s('path.pencilled', { d: 'M112 25.4C160 24.2 236 26.6 306 24.6M112 34.2C168 35.6 250 32.8 307 34.4M111 43.6C170 42.2 240 44.8 306 42.8M112 52C170 53.4 236 50.8 307 52.6M111 61C180 60 246 62.4 306 60.4' }),
    s('g.pencilled-notes', note(152, 66), note(209, 47.8), note(266, 29.8, false)),
    s('text', { x: 147, y: 90 }, 'D'), s('text', { x: 204, y: 90 }, 'A'), s('text', { x: 262, y: 90 }, 'E'),
    s('text.innes', { x: 126, y: 118 }, 'It likes this one'));
}

export function harmonium(ctx, { low, high, said: heard }) {
  const r = rng(1874), keys = new Map(), holders = new Map(), fingers = new Map();
  let naturals = 0;
  for (let note = low; note <= high; note++) {
    const black = isBlack(note), chipped = !black && (note === low + 5 || note === high - 2);
    const key = h(`button.key.${black ? 'black' : 'white'}${chipped ? '.chipped' : ''}`, { 'data-note': note, 'aria-label': NAMES[note % 12], 'aria-keyshortcuts': ROW[note - low]?.replace('Key', '').replace('Semicolon', ';') });
    if (black) key.style.setProperty('--at', naturals);
    else { naturals++; key.style.setProperty('--tone', `hsl(${r.range(43, 50).toFixed(0)} ${r.range(30, 46).toFixed(0)}% ${r.range(78, 87).toFixed(0)}%)`); }
    keys.set(note, key);
  }
  const line = h('p.hand.by-keeper.organ-said', { role: 'status' });
  const board = h('div.keyboard', { role: 'group', 'aria-label': 'The harmonium', style: { '--n': naturals } }, [...keys.values()]);
  const el = h('div.organ-case', h('div.stops', { 'aria-hidden': 'true' }, Array.from({ length: 5 }, () => h('i'))), board);

  function press(note, who) {
    if (!keys.has(note)) return;
    if (!holders.has(note)) holders.set(note, new Set());
    const by = holders.get(note);
    by.add(who);
    if (by.size > 1) return;
    keys.get(note).classList.add('down');
    ctx.hook('onKey', note, true);
  }
  function release(note, who) {
    const by = holders.get(note);
    if (!by?.delete(who) || by.size) return;
    keys.get(note).classList.remove('down');
    ctx.hook('onKey', note, false);
  }
  const drop = (who) => { for (const note of holders.keys()) release(note, who); };
  const dropAll = () => { for (const [note, by] of holders) for (const who of [...by]) release(note, who); fingers.clear(); };

  // Fingers. One that slides off a key takes up whichever it is over now.
  const under = (e) => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest('.key'); return k && board.contains(k) ? Number(k.dataset.note) : null; };
  function follow(e) {
    if (!fingers.has(e.pointerId)) return;
    const now = under(e), before = fingers.get(e.pointerId);
    if (now === before) return;
    fingers.set(e.pointerId, now);
    if (now !== null) press(now, e.pointerId);
    if (before !== null) release(before, e.pointerId);
  }
  const lift = (e) => { if (fingers.delete(e.pointerId)) drop(e.pointerId); };
  board.addEventListener('pointerdown', (e) => {
    const note = e.button > 0 ? null : under(e);
    if (note === null) return;
    e.preventDefault();
    fingers.set(e.pointerId, note);
    press(note, e.pointerId);
  });
  // A click with neither a pointer nor a key behind it is a screen reader: a note of its own length.
  board.addEventListener('click', (e) => {
    const note = Number(e.target.closest('.key')?.dataset.note);
    if (e.detail !== 0 || !note) return;
    press(note, 'click');
    setTimeout(() => release(note, 'click'), 600);
  });

  const onKey = (e) => e.target.closest?.('.key');
  const presses = (e) => e.key === ' ' || e.key === 'Enter';
  const up = (e) => {
    if (onKey(e) && presses(e)) e.preventDefault(); // or some browsers would click it as well
    drop(`key ${e.code}`);
  };
  const listeners = [['pointermove', follow], ['pointerup', lift], ['pointercancel', lift], ['keyup', up], ['blur', dropAll]];
  for (const [type, fn] of listeners) addEventListener(type, fn);

  function hear(text) { if (text && text !== line.textContent) { line.textContent = ''; write(line, text); } }
  hear(heard);
  return {
    el, margin: margin(), line, hear,
    // Returns true if it was one of the harmonium's.
    key(e) {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], on = onKey(e);
      if (step && on) { keys.get(Number(on.dataset.note) + step)?.focus({ preventScroll: true }); return true; }
      const i = ROW.indexOf(e.code), note = on && presses(e) ? Number(on.dataset.note) : i >= 0 ? low + i : null;
      if (note === null || note > high) return false;
      if (!e.repeat) press(note, `key ${e.code}`);
      return true;
    },
    stop() { dropAll(); for (const [type, fn] of listeners) removeEventListener(type, fn); },
  };
}
