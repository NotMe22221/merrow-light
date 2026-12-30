// Photographs from the camera on the rail. The game hands over { n, caption, draw(canvas, cssWidth), save }. This module prints
// them one at a time and never in the middle of an animation, mounts them on the page with corners, and holds them up larger.
import { h, fill } from './dom.js';
import { keepButton } from './keep.js';

export const SHAPE = 1.42; // width over height

const seen = new Set();       // plates that have been looked at: a print only develops once
let line = Promise.resolve(); // one at a time: each takes a tenth of a second or two

// The caption is scratched into the plate by the drawing itself, so the keeper's hand has to have loaded first.
const penReady = () => document.fonts.load('24px "La Belle Aurore"').catch(() => {});
const pause = (ms) => new Promise((done) => { setTimeout(() => requestAnimationFrame(() => setTimeout(done)), ms); });

function print(plate, canvas, width, ms = 30) {
  line = line.then(penReady).then(() => pause(ms)).then(() => {
    if (!canvas.isConnected) return false;
    plate.draw(canvas, width);
    return true;
  });
  return line;
}

// A print, fixed to the page. plates: the set it belongs to, to leaf through when it is held up.
// slow: let it develop, the first time it is seen. Call start() when the page around it has settled.
export function photograph(ctx, plate, { plates = [plate], slow = false } = {}) {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const corners = ['tl', 'tr', 'br', 'bl'].map((c) => h(`i.corner.${c}`));
  const el = h('button.photo', { 'aria-label': `Photograph. ${plate.caption} Hold it up`, onclick: () => holdUp(ctx, plates, plates.indexOf(plate), canvas) },
    h('span.photo-print', canvas), corners);
  let begun = false;
  return {
    el,
    start(ms) {
      if (begun) return;
      begun = true;
      const first = slow && !seen.has(plate.caption) && !ctx.still;
      print(plate, canvas, Math.max(80, canvas.clientWidth), ms).then((done) => {
        if (!done) return;
        seen.add(plate.caption);
        el.classList.add(first ? 'developing' : 'developed');
      });
    },
  };
}

// Held up to the light. Arrow keys go through the set; Escape, or a click on the plate, puts it down.
export function holdUp(ctx, plates, index, small = null) {
  let at = index, timer = 0, tries = 0;
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const frame = h('div.plate-frame', { onclick: () => H.close() }, canvas), pan = h('div.plate-pan', frame);
  const keep = h('div.plate-keep');
  const down = h('button.sea-act', { onclick: () => { ctx.sound('back'); H.close(); } }, 'Put it down');
  const before = h('button.sea-act', { onclick: () => turn(-1) }), after = h('button.sea-act', { onclick: () => turn(1) });
  const el = h('div.held.viewer', { role: 'dialog', 'aria-modal': 'true', tabindex: -1 }, pan,
    h('div.plate-bar', plates.length > 1 && before, down, keep, plates.length > 1 && after));

  // Whole, if the window can show it any larger than the page did. On an upright phone it cannot, so there it is twice as wide as the
  // window, and is moved about with a finger.
  function width() {
    const { w, h: tall, short } = ctx.size, upright = w < 700 && tall > w * 1.2;
    return Math.floor(upright ? Math.min(w * 2.1, (tall - 170) * SHAPE) : Math.min(w - 24, (tall - (short ? 60 : 96)) * SHAPE, 1500));
  }
  let from = small;
  function lay(ms) {
    const plate = plates[at], w = width();
    frame.style.width = `${w}px`;
    pan.scrollLeft = (w - ctx.size.w) / 2;
    el.setAttribute('aria-label', `Photograph. ${plate.caption}`);
    if (from?.width) { // something to look at while the large one is made
      canvas.width = from.width; canvas.height = from.height;
      canvas.getContext('2d').drawImage(from, 0, 0);
    }
    from = null;
    print(plate, canvas, w, ms).then((done) => { if (done) seen.add(plate.caption); });
    if (plates.length > 1) {
      for (const [button, step] of [[before, -1], [after, 1]]) {
        const p = plates[at + step];
        fill(button, p ? `Night ${p.n}` : '');
        button.style.visibility = p ? '' : 'hidden';
        if (p) button.setAttribute('aria-label', `The photograph from night ${p.n}`);
      }
    }
    offer();
  }
  function turn(step) {
    if (!plates[at + step]) return;
    at += step;
    ctx.sound('page');
    lay(20);
    ctx.say(plates[at].caption);
  }

  // Keeping a copy is only possible in some places, and the page may take a moment to find out.
  function offer() {
    clearTimeout(timer);
    fill(keep);
    tries = 0;
    look();
  }
  function look() {
    const plate = plates[at];
    if (typeof plate.save !== 'function') { if (tries++ < 20) timer = setTimeout(look, 500); return; }
    fill(keep, keepButton('Save this plate', () => plate.save()));
  }

  ctx.sound('page');
  const H = ctx.hold(el, {
    focus: down,
    fit: () => { if (Math.abs(width() - parseFloat(frame.style.width || 0)) > 40) lay(200); },
    key: (e) => { const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (step) turn(step); return !!step; },
    close: (done) => { clearTimeout(timer); el.classList.add('leaving'); setTimeout(done, ctx.still ? 0 : 200); },
  });
  return H;
}
