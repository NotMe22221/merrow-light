// What the hand does on the chart. Pointer, touch, wheel and keys are all turned into the same few acts: put, draw, move, size, turn,
// rub. An act tries its change out on the chart as it goes (act.next) and only signs it when it is let go.
import { clamp } from '../core/math.js';
import { KINDS, addMark, currentAlong, markOf, moveMark, numberFor, roomFor, shapeAt, sizeMark, solid, speedFor, stonesAlong, turnCurrent, without } from './chart.js';
import { offshore, roomAt } from './place.js';
import { px, py } from './draw.js';
import { FULL, HOW, NAMES, made, whereWords } from './words.js';

const LINES = new Set(['reef', 'shoal', 'current']); // drawn with a stroke; the rest are put down with a tap
const WIDE = new Set(['whirl', 'current', 'fog']);   // so broad that they would always be in the way of what is drawn on them

// desk: { chart(), commit(next, what, run), say(text), sound(name), ink(but), live(), chose(tool) }
// byKeys(): whether the table is being worked from the keyboard
export function createHands(sea, plates, desk, byKeys) {
  const fingers = new Map();
  let tool = null, picked = null, act = null, over = null, at = null, runs = 0;
  let left = null; // where the pen was last lifted
  let cross = { x: -40, y: 80 }, crossed = false; // where the keys have got to, and whether it shows
  let rolling = 0;

  const view = () => plates.view;
  const point = (e) => {
    const b = sea.getBoundingClientRect(), v = view(), X = e.clientX - b.left + v.x0, Y = e.clientY - b.top + v.y0;
    return { X, Y, x: (X - v.ox) / v.s, y: (v.oy - Y) / v.s, coarse: e.pointerType !== 'mouse' };
  };
  const crossing = () => ({ ...cross, X: px(view(), cross.x), Y: py(view(), cross.y), coarse: true });

  // ---- what is under it ----
  function markAt(p) {
    const s = view().s, slop = p.coarse ? 19 : 8, armed = tool && tool !== 'rubber';
    let best = null, least = Infinity;
    for (const m of desk.chart().marks) {
      let d;
      if (WIDE.has(m.kind)) {
        const core = Math.max(armed ? 15 : 22, m.r * s * (armed ? 0.24 : m.kind === 'fog' ? 0.92 : 0.8));
        d = Math.hypot(p.x - m.x, p.y - m.y) * s < core ? slop + m.r : Infinity; // after anything smaller
        if (d > slop + m.r) continue;
      } else {
        d = m.kind === 'fire' ? Math.hypot((p.x - m.x) * s, (p.y - m.y) * s - 4) - 13 : Math.min(...m.at?.map(([x, y, r]) => (Math.hypot(p.x - x, p.y - y) - r) * s) ?? [(Math.hypot(p.x - m.x, p.y - m.y) - m.r) * s]);
        if (d > slop) continue;
      }
      if (d < least) { least = d; best = m; }
    }
    return best;
  }
  const gripAt = (p) => {
    const m = picked !== null && markOf(desk.chart(), picked);
    return m && plates.handlesOf(m).find((g) => Math.hypot(g.x - p.X, g.y - p.Y) < (p.coarse ? 24 : 15));
  };

  // ---- acts ----
  function begin(p, keyed = false) {
    const c = desk.chart(), grip = !keyed && tool !== 'rubber' && gripAt(p);
    if (grip) { act = { is: grip.what, mark: markOf(c, picked), from: p }; act.middle = shapeAt(act.mark); return desk.ink(picked); }
    if (tool === 'rubber') { act = { is: 'rub', run: `rub-${++runs}` }; return rub(p); }
    const m = markAt(p);
    if (m) { picked = m.n; act = { is: 'move', mark: m, from: p }; if (keyed) { act.moved = true; desk.ink(m.n); } return desk.live(); }
    picked = null;
    if (!tool) { act = { is: 'nothing' }; return desk.live(); }
    if (roomFor(c.marks, tool) <= 0) { act = { is: 'nothing' }; desk.say(FULL[solid(tool) ? 'rock' : tool]); desk.sound('no'); return desk.live(); }
    act = { is: LINES.has(tool) ? 'draw' : 'put', kind: tool, n: numberFor(c), from: p, path: [[p.x, p.y]] };
    drag(p);
  }

  function drag(p) {
    if (!act) return;
    const c = desk.chart(), { mark, from, kind, n } = act;
    let next = null;
    if (act.is === 'rub') return rub(p);
    if (act.is === 'put') next = addMark(c, { kind, n, x: p.x, y: p.y, spin: n % 2 ? -1 : 1 });
    else if (act.is === 'draw' && kind === 'current') next = addMark(c, { ...currentAlong(from.x, from.y, p.x, p.y), n });
    else if (act.is === 'draw') {
      const [lx, ly] = act.path[act.path.length - 1];
      if (Math.hypot(p.x - lx, p.y - ly) > 1.2) act.path.push([p.x, p.y]);
      const at = stonesAlong(kind, act.path, n, roomFor(c.marks, kind));
      next = at.length ? addMark(c, { kind, n, at }) : null;
    } else if (act.is === 'move') {
      if (!act.moved) {
        if (Math.hypot(p.X - from.X, p.Y - from.Y) < (p.coarse ? 7 : 3)) return;
        act.moved = true;
        desk.ink(mark.n); desk.sound('lift');
      }
      next = moveMark(c, mark, p.x - from.x, p.y - from.y);
    } else if (act.is === 'size') next = sizeMark(c, mark, Math.hypot(p.x - act.middle.x, p.y - act.middle.y) / Math.max(1, Math.hypot(from.x - act.middle.x, from.y - act.middle.y)));
    else if (act.is === 'turn') next = turnCurrent(c, mark, Math.atan2(p.x - mark.x, p.y - mark.y), speedFor(2 * Math.max(0, Math.hypot(p.x - mark.x, p.y - mark.y) - 16 / view().s)));
    if (next) act.next = next;
    desk.live();
  }

  function finish() {
    const a = act;
    act = null;
    if (!a) return;
    const n = a.mark?.n ?? a.n, kind = a.mark?.kind ?? a.kind, was = a.mark, now = a.next && markOf(a.next, n);
    if (a.is === 'put' || a.is === 'draw') {
      if (now) { picked = n; desk.sound('pen'); desk.commit(a.next, made(kind)); } else { desk.say('There is no room for it there.'); desk.sound('no'); }
    } else if (now && was) {
      const what = a.is === 'move' ? 'moved' : a.is === 'turn' ? 'turned' : bulk(now) > bulk(was) ? 'made larger' : 'made smaller';
      if (JSON.stringify(now) !== JSON.stringify(was)) { desk.sound('place'); desk.commit(a.next, `${NAMES[kind]} ${what}`); } else desk.ink(null);
    } else if (was) desk.ink(null);
    desk.live();
  }
  const bulk = (m) => (m.at ? m.at.reduce((sum, s) => sum + s[2], 0) : m.r);
  // Thinks better of it. Something that has been made larger or smaller stays as it is.
  function cancel(aloud = false) {
    if (!act) return false;
    const { is, mark } = act;
    clearTimeout(rolling);
    if (is === 'swell') { finish(); return false; }
    act = null;
    if (mark) desk.ink(null);
    if (aloud && is !== 'nothing') desk.say(mark ? `${NAMES[mark.kind]} put back.` : 'The pen is lifted. Nothing drawn.');
    desk.live();
    return is !== 'nothing';
  }

  function remove(m, run) {
    if (!m) return false;
    if (picked === m.n) picked = null;
    over = null;
    desk.sound('rub');
    desk.commit(without(desk.chart(), m.n), `${NAMES[m.kind]} rubbed out`, run);
    return true;
  }
  const rub = (p) => { remove(markAt(p), act.run); desk.live(); };

  // Makes the mark so many times the size, in one act for as long as the wheel or the key goes on turning.
  function swell(m, k) {
    if (!m || !KINDS[m.kind].r) return false;
    if (act && act.is !== 'swell') return true;
    if (!act || act.mark.n !== m.n) { finish(); picked = m.n; act = { is: 'swell', mark: m, k: 1 }; desk.ink(m.n); }
    act.k = clamp(act.k * k, 0.1, 10);
    const next = sizeMark(desk.chart(), act.mark, act.k);
    if (next) act.next = next;
    clearTimeout(rolling);
    rolling = setTimeout(finish, 320);
    desk.live();
    return true;
  }

  // ---- pointers ----
  function down(e) {
    if (e.button > 0) return;
    const p = point(e);
    e.preventDefault();
    sea.focus({ preventScroll: true });
    crossed = false; at = null; over = null;
    fingers.set(e.pointerId, p);
    try { sea.setPointerCapture(e.pointerId); } catch { /* it has already gone */ }
    if (fingers.size === 1) { if (act) finish(); return begin(p); }
    if (fingers.size > 2) return;
    // A second finger: whatever the first was doing, this is a pinch.
    const [a, b] = [...fingers.values()], had = act?.mark?.n ?? picked;
    cancel();
    const m = markOf(desk.chart(), had) || markAt({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, coarse: true });
    if (m && KINDS[m.kind].r) { picked = m.n; act = { is: 'pinch', mark: m, apart: Math.max(20, Math.hypot(a.X - b.X, a.Y - b.Y)) }; desk.ink(m.n); } else act = { is: 'nothing' };
    desk.live();
  }
  function move(e) {
    const p = point(e);
    if (!fingers.has(e.pointerId)) return e.pointerType === 'mouse' && hover(p);
    fingers.set(e.pointerId, p);
    if (act?.is === 'pinch') {
      const [a, b] = [...fingers.values()], next = sizeMark(desk.chart(), act.mark, Math.hypot(a.X - b.X, a.Y - b.Y) / act.apart);
      if (next) act.next = next;
      return desk.live();
    }
    if (fingers.size === 1) drag(p);
  }
  function up(e) {
    if (!fingers.delete(e.pointerId)) return;
    if (e.type === 'pointercancel') cancel(); else finish();
    if (fingers.size) act = { is: 'nothing' }; // the finger that is left does nothing more until it is lifted
    if (e.type === 'pointerup' && e.pointerType === 'mouse') hover((left = point(e)));
  }
  function hover(p) {
    const m = markAt(p), g = gripAt(p), was = over;
    over = m?.n ?? null; at = p;
    sea.dataset.hand = tool === 'rubber' ? 'rub' : g ? 'pull' : m ? 'grab' : tool ? 'draw' : '';
    if (over !== was || (tool && tool !== 'rubber')) desk.live();
  }
  const leave = () => { at = null; if (over !== null || tool) { over = null; desk.live(); } };
  function wheel(e) {
    const p = point(e), m = act?.is === 'swell' ? act.mark : markAt(p);
    if (!m || !swell(m, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? 0.009 : 0.0016)))) return;
    e.preventDefault();
  }

  const stop = new AbortController(), on = (type, fn, more) => sea.addEventListener(type, fn, { signal: stop.signal, ...more });
  on('pointerdown', down); on('pointermove', move); on('pointerup', up); on('pointercancel', up); on('pointerleave', leave);
  // Claimed at once, or the browser takes a quick stroke for a fling and swallows the next tap on a button.
  on('touchstart', (e) => e.preventDefault(), { passive: false });
  on('wheel', wheel, { passive: false });
  on('contextmenu', (e) => e.preventDefault());
  on('dragstart', (e) => e.preventDefault());
  on('focus', () => { if (byKeys() && !fingers.size) { crossed = true; desk.live(); } });
  on('blur', () => { if (act && !fingers.size) cancel(); crossed = false; desk.live(); });

  // ---- keys ----
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  function key(e) {
    const step = ARROWS[e.key];
    if (step) {
      const by = e.shiftKey ? 1 : 4;
      crossed = true;
      cross = { x: clamp(cross.x + step[0] * by, -104, 104), y: clamp(cross.y + step[1] * by, -24, 178) };
      if (act) drag(crossing()); else { desk.say(whatIsHere()); desk.live(); }
      return true;
    }
    if (e.key === 'Enter' || e.key === ' ') { if (!e.repeat) press(); return true; }
    if (e.key === 'Delete' || e.key === 'Backspace') { cancel(); remove(crossed && markAt(crossing()) || markOf(desk.chart(), picked)); return true; }
    if ('+=-_'.includes(e.key)) { swell((crossed && markAt(crossing())) || markOf(desk.chart(), picked), '+='.includes(e.key) ? 1.12 : 1 / 1.12); return true; }
    return false;
  }
  // Enter: takes up what is under the cross, or sets the pen down; and the second time, lets go.
  function press() {
    crossed = true;
    if (act?.is === 'swell') finish();
    if (act) return finish();
    begin(crossing(), true);
    if (!act || act.is === 'rub' || act.is === 'nothing') { const missed = act?.is === 'nothing' && !tool; act = null; if (missed) desk.say('Nothing of yours there. Choose a sign first.'); return desk.live(); }
    if (act.is === 'put') return finish();
    desk.say(act.is === 'move' ? `${NAMES[act.mark.kind]} picked up. Enter puts it down.` : 'The pen is down. Enter lifts it.');
  }
  function whatIsHere() {
    const m = markAt(crossing()), where = whereWords(cross.x, cross.y);
    return `${where}. ${m ? `${NAMES[m.kind]}.` : offshore(cross.x, cross.y) < 0 ? 'Land.' : roomAt(cross.x, cross.y) < 0 ? 'Kept clear.' : ''}`.trim();
  }

  // ---- what to show of it ----
  function scene() {
    const c = desk.chart(), hand = act && act.is !== 'nothing' && act.is !== 'rub' ? act : null, busy = hand && (hand.next || hand.mark);
    const held = hand && ((hand.next && markOf(hand.next, hand.mark?.n ?? hand.n)) || hand.mark), chosen = held || markOf(c, picked);
    const kind = hand?.moved || (hand && !hand.mark) ? held?.kind ?? hand.kind : tool, drawn = held && !(hand.is === 'move' && !hand.moved);
    let hint = null;
    if (!act && at && tool && tool !== 'rubber' && !LINES.has(tool) && over === null && !(left && Math.hypot(at.X - left.X, at.Y - left.Y) < 26)) {
      const next = roomFor(c.marks, tool) > 0 && addMark(c, { kind: tool, x: at.x, y: at.y });
      if (next) hint = shapeAt(next.marks[next.marks.length - 1]);
    }
    return {
      closed: !!KINDS[kind]?.firm && !!(tool || busy), coast: kind === 'fire', marks: drawn ? [held] : [], with: !!hand?.mark, hint,
      ring: (hand && !hand.mark ? null : chosen) || (over !== null && tool !== 'rubber' && markOf(c, over)) || null, handles: chosen && !(hand && drawn && hand.is === 'move') && !(hand && !hand.mark) ? plates.handlesOf(chosen) : [],
      cross: crossed ? cross : null,
    };
  }

  return {
    key, cancel, scene, stop: () => { clearTimeout(rolling); stop.abort(); },
    get tool() { return tool; },
    take(kind) {
      cancel();
      tool = kind === tool ? null : kind;
      over = null; at = null;
      if (tool) picked = null;
      sea.dataset.hand = tool === 'rubber' ? 'rub' : tool ? 'draw' : '';
      desk.say(tool ? HOW[tool] : '');
      desk.chose(tool);
      desk.live();
    },
    // Puts down whatever is in the hand, a step at a time. False when it was empty already.
    drop() {
      if (cancel(true)) return true;
      if (tool) { this.take(tool); return true; }
      if (picked !== null) { picked = null; desk.live(); return true; }
      return false;
    },
    forget() { picked = null; over = null; },
  };
}
