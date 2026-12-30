// The chart drawer: up to twelve charts put by, tracings of the campaign's nights, codes to send to other people, and whatever other
// keepers have left out. Names, titles and codes in here may have been written by anybody: they are decoded with suspicion and only
// ever enter the page as text.
import { NIGHTS } from '../content/nights.js';
import { fill, h, newId } from '../ui/dom.js';
import { cleanTitle } from './chart.js';
import { decode, encode } from './code.js';
import { UNNAMED, fromNight, problems } from './model.js';
import { DRAWER_MOST } from './shelf.js';
import { thumb } from './thumb.js';
import { leaveOpen } from './words.js';

// el: where it goes, under: what it covers, lay(chart, what): puts a chart on the table, focus(): where the focus goes afterwards
export function createDrawer({ el, under, shelf, library, kept, chart, sound, say, lay, focus }) {
  let box = null, shut = null, alive = true;
  const waiting = []; // small charts still to be drawn, one each frame, so that the drawer opens at once
  let frame = 0;
  const later = (canvas, c) => { waiting.push([canvas, c]); frame ||= requestAnimationFrame(next); };
  function next() { frame = 0; const job = waiting.shift(); if (!job || !box) return; if (job[0].isConnected) thumb(...job); if (waiting.length) frame = requestAnimationFrame(next); }

  const titleOf = (c) => c.title.trim() || UNNAMED;
  // A small chart with its name under it. Pressing it lays it on the table.
  function print(c, { by = '', what, extra = null }) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), name = titleOf(c);
    later(canvas, c);
    return h('li.ct-print-of', h('button.ct-thumb', { 'aria-label': `Lay down: ${name}${by && `, by ${by}`}`, onclick: () => take(c, what) }, canvas, h('span.ct-hand', { style: { '--n': Math.max(12, name.length) } }, name)), by && h('span.ct-by', by), extra);
  }
  function take(c, what) { sound('page'); close(); lay(c, what); }

  // ---- your own ----
  function own() {
    const list = h('ul.ct-prints'), put = h('button.ct-act.ct-pale', { onclick: () => {
      if (!shelf.put(chart())) return tell('It is full. Something has to be thrown out first.');
      sound('place'); refresh(); tell(shelf.lasting ? `Put in: ${titleOf(chart())}.` : 'It is in, but this browser will not remember it once the page is closed.');
    } }, 'Put this chart in'), note = h('p.ct-tell', { role: 'status' });
    const tell = (text) => { note.textContent = text; };
    function refresh() {
      const charts = shelf.charts.map((code) => [code, decode(code)]).filter(([, c]) => c);
      fill(list, charts.map(([code, c]) => print(c, { what: 'A chart from the drawer', extra: h('button.ct-link', { 'aria-label': `Throw out: ${titleOf(c)}`, onclick: () => { shelf.throwOut(code); sound('rub'); refresh(); tell(`Thrown out: ${titleOf(c)}.`); put.focus({ preventScroll: true }); } }, 'Throw out') })));
      list.hidden = !charts.length;
      const there = shelf.has(chart());
      put.toggleAttribute('hidden', there);
      if (there && document.activeElement === document.body) rest();
      if (!note.textContent) tell(charts.length ? (there ? 'The one on the table is already in here.' : '') : `Room for ${DRAWER_MOST}. Nothing in it yet.`);
    }
    refresh();
    return part('Your own', '', h('div.ct-line', put, note), list);
  }

  // ---- the log ----
  function traces() {
    const nights = (Array.isArray(NIGHTS) ? NIGHTS : []).filter((n) => n.id > 0 && kept.includes(n.id));
    if (!nights.length) return null;
    return part('Trace a night from the log', '.ct-slip', h('ol.ct-nights', nights.map((n) => h('li', h('button.ct-link', { onclick: () => take(fromNight(n), `Traced from night ${n.id}`) }, h('b', String(n.id)), ' ', n.title)))));
  }

  // ---- codes ----
  function codes() {
    const id = newId('code'), said = h('p.ct-tell', { role: 'status' }), tell = (text) => { said.textContent = text; };
    const out = h('textarea.ct-code', { readonly: true, rows: 3, hidden: true, 'aria-label': 'The code of this chart', spellcheck: 'false' });
    const copy = h('button.ct-act.ct-pale', { onclick: async () => {
      const code = encode(chart());
      try { await navigator.clipboard.writeText(code); sound('tick'); tell('Copied. Whoever has it can lay down this same chart.'); } catch {
        if (!alive || !box) return;
        out.value = code; out.hidden = false; out.focus(); out.select(); out.scrollTop = 0; tell('It could not be copied for you. Here it is, to copy by hand.');
      }
    } }, 'Copy the code');
    const wrong = h('p.ct-tell.ct-wrong', { role: 'alert' }), given = h('textarea.ct-code', { id, rows: 3, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'none', placeholder: 'ML1-', oninput: () => { wrong.textContent = ''; } });
    const down = h('button.ct-act.ct-pale', { onclick: () => {
      const c = decode(given.value.slice(0, 20000));
      if (c) return take(c, 'A chart laid down from a code');
      sound('no'); given.focus();
      wrong.textContent = given.value.trim() ? 'There is no chart in that. A code begins with ML1- and may have lost its end on the way.' : 'Paste a code in here first.';
    } }, 'Lay it down');
    return part('Send this chart, or lay down another', '.ct-slip', h('div.ct-line', copy, said), out, h('label.ct-label', { for: id }, 'A code somebody has sent you'), given, h('div.ct-line', down, wrong));
  }

  // ---- other keepers ----
  function others() {
    if (!library) return null;
    const list = h('ul.ct-prints'), note = h('p.ct-tell', { role: 'status' });
    const leave = h('button.ct-act.ct-pale', { onclick: async () => {
      const shut = problems(chart());
      if (shut.length) { sound('no'); note.textContent = leaveOpen(shut); return; }
      if (leave.getAttribute('aria-busy')) return;
      leave.setAttribute('aria-busy', 'true');
      const rows = await Promise.resolve().then(() => library.pin(titleOf(chart()), encode(chart()))).catch(() => null);
      leave.removeAttribute('aria-busy');
      if (!box) return;
      if (Array.isArray(rows)) { sound('place'); show(rows); note.textContent = 'Left where the others will find it. One from each keeper: a new one takes the place of the last.'; } else { sound('no'); note.textContent = 'It could not be left there just now.'; }
    } }, 'Leave this one there too');
    const section = part('Charts left by other keepers', '', list, h('div.ct-line', leave, h('p.ct-tell', 'Your name and this chart will be readable by everyone who can open this page.')), note);
    section.hidden = true;
    function show(rows) {
      const found = rows.slice(0, 60).map((row) => ({ row, c: typeof row?.code === 'string' ? decode(row.code) : null })).filter(({ c }) => c);
      fill(list, found.map(({ row, c }) => print(c, { by: row.you ? 'Yours' : cleanTitle(row.name) || 'Another keeper', what: 'Another keeper’s chart' })));
      list.hidden = !found.length;
      if (!found.length) note.textContent = 'Nobody has left one yet.';
      section.hidden = false;
    }
    Promise.resolve().then(() => library.read()).then((rows) => { if (box && Array.isArray(rows)) show(rows); }).catch(() => {});
    return section;
  }

  const part = (title, cls, ...kids) => h(`section.ct-part${cls}`, h('h3', title), kids);

  function open() {
    if (box) return;
    sound('page');
    const id = newId('drawer');
    shut = h('button.ct-act.ct-pale', { onclick: close, 'aria-label': 'Shut the drawer' }, 'Shut');
    box = h('div.ct-drawer', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id },
      h('div.ct-tray', h('header.ct-tray-head', h('h2', { id }, 'The chart drawer'), shut),
        h('div.ct-tray-cols', h('div', own(), others()), h('div', codes(), traces()))));
    box.addEventListener('pointerdown', (e) => { if (e.target === box) { e.preventDefault(); close(); } });
    under.inert = true;
    el.append(box);
    rest();
  }
  const rest = () => shut?.focus({ preventScroll: true }); // where the focus is when it has nowhere better to be
  function close() {
    if (!box) return;
    waiting.length = 0;
    under.inert = false;
    box.remove(); box = null;
    sound('back');
    focus();
  }
  return {
    open, close, rest,
    get isOpen() { return !!box; },
    key(e) {
      if (e.key === 'Escape') { if (!e.repeat) close(); return true; }
      if (e.key !== 'Tab') return false;
      const all = [...box.querySelectorAll('button, textarea')].filter((b) => b.offsetParent), first = all[0], last = all[all.length - 1], now = document.activeElement;
      if (now === (e.shiftKey ? first : last)) { (e.shiftKey ? last : first).focus(); return true; }
      return false;
    },
    stop() { alive = false; waiting.length = 0; cancelAnimationFrame(frame); box?.remove(); box = null; },
  };
}
