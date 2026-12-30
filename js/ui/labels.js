// Everything the HUD writes on the sea itself: a flag and a name over each ship, a red mark on what she is about to hit, a sign
// where the next one will come in, and a few words where something has just happened.
//
// Every element is moved with a transform only. Nothing is measured after a tag has been made, except when the type changes size.
import { SHIP_TYPES } from '../content/shiptypes.js';
import { clamp01, damp, wrapAngle } from '../core/math.js';
import { h, css, inWords, capital } from './dom.js';
import { flag, dangerMark, inwardMark, havenName } from './marks.js';

const NEAR = 15;         // this close to where the lamp points, a ship gives her name (sim units)
const GREETING = 5.5;    // seconds a new arrival's name stays up
const SOON = 8;          // seconds of warning before a ship comes in
const ALARM = 0.28;      // danger at which the red mark appears
const STAFF = 100;       // px, the drawn length of a flagstaff before it is scaled

const afloat = (s) => s.mode !== 'home' && s.mode !== 'gone' && s.mode !== 'sinking';
const at = (x, y) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;

export function createTags(ctx, layer) {
  const sea = h('div.sea-marks', { 'aria-hidden': 'true' });
  layer.append(sea);
  const tags = new Map(), standing = [], notes = [], signs = [];
  let due = null, next = 0, frame = 0, last = null;

  // --- One tag to a ship ---
  function makeTag(ship) {
    const boat = ship.kind === 'lifeboat';
    const staff = h('i.tag-staff'), name = h('span.tag-name', boat ? `${ship.souls} aboard` : ship.name);
    const pips = !boat && ship.hullMax > 1 ? h('span.tag-pips', Array.from({ length: ship.hullMax }, () => h('i'))) : null;
    const cold = boat ? h('span.tag-cold', h('i')) : null;
    const head = h('div.tag-head', flag(ship.to), h('span.tag-words', name, cold, pips));
    const el = h('div.tag', staff, head);
    sea.append(el);
    const T = {
      el, staff, head, pips, cold: cold?.firstChild, words: head.lastChild, seen: 0, width: 0, lift: 0, until: 0, named: false, flip: false,
      hull: ship.hullMax, heading: ship.heading, rate: 0, warn: null, hit: null, trace: 0, x: 0, y: 0,
    };
    tags.set(ship.id, T);
    return T;
  }
  const drop = (id, T) => { T.el.remove(); T.warn?.el.remove(); tags.delete(id); };

  // --- What is she going to hit? Her present course and turn, carried on for a few seconds. ---
  function lookAhead(state, ship, T) {
    const step = 0.25, v = Math.max(ship.speed, 1.5), half = ship.len / 2;
    const solid = SHIP_TYPES[ship.kind].draught >= 1 ? undefined : (hz) => hz.kind !== 'shoal';
    let { x, y, heading } = ship;
    for (let t = 0; t < 7; t += step) {
      heading += T.rate * step * Math.exp(-t * 0.5);
      x += Math.sin(heading) * v * step; y += Math.cos(heading) * v * step;
      const bx = x + Math.sin(heading) * half, by = y + Math.cos(heading) * half;
      if (state.field.nearest(bx, by, solid).d < ship.beam / 2 + 0.8) return { x: bx, y: by };
      for (const i of state.ice || []) if (Math.hypot(i.x - bx, i.y - by) < i.r + ship.beam / 2) return { x: bx, y: by };
      for (const o of state.ships) {
        if (o === ship || !afloat(o) || o.ghost || o.kind === 'lifeboat') continue;
        const ox = o.x + Math.sin(o.heading) * o.speed * t, oy = o.y + Math.cos(o.heading) * o.speed * t;
        if (Math.hypot(ox - x, oy - y) < (o.len + ship.len) * 0.42) return { x: (ox + x) / 2, y: (oy + y) / 2 };
      }
    }
    return null;
  }

  function warn(dt, state, view, ship, T) {
    const alarm = afloat(ship) ? ship.danger : 0;
    if (alarm < ALARM) { if (T.warn) css(T.warn.el, 'opacity', '0'); T.hit = null; return; }
    if ((T.trace -= dt) <= 0) {
      T.trace = 0.12;
      const hit = lookAhead(state, ship, T);
      if (hit && T.hit) { T.hit.tx = hit.x; T.hit.ty = hit.y; } else if (hit) T.hit = { ...hit, tx: hit.x, ty: hit.y };
    }
    if (!T.hit) return;
    if (!T.warn) {
      const line = h('i.warn-line'), box = h('div.warn-mark', dangerMark());
      T.warn = { el: h('div.warn', line, box), line, box };
      sea.prepend(T.warn.el);
    }
    const k = clamp01((alarm - ALARM) / (1 - ALARM)), H = T.hit;
    H.x = damp(H.x, H.tx, 9, dt); H.y = damp(H.y, H.ty, 9, dt);
    const a = view.project(ship.x + Math.sin(ship.heading) * ship.len * 0.5, ship.y + Math.cos(ship.heading) * ship.len * 0.5, 0.8), b = view.project(H.x, H.y, 0.8);
    const dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy), size = 0.62 + 0.5 * k, gap = 20 * size * ctx.size.u;
    css(T.warn.el, 'opacity', Math.min(1, 0.35 + k * 1.1).toFixed(2));
    css(T.warn.line, 'transform', `${at(a.x, a.y)} rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scale(${(Math.max(0, far - gap) / STAFF).toFixed(3)},${(0.5 + k).toFixed(2)})`);
    css(T.warn.box, 'transform', `${at(b.x, b.y)} scale(${size.toFixed(2)})`);
    // Two ships about to strike each other share one mark.
    let shared = false;
    for (const o of tags.values()) { if (o === T) break; if (o.hit && Math.hypot(o.hit.x - H.x, o.hit.y - H.y) < 7) { shared = true; break; } }
    css(T.warn.box, 'opacity', shared ? '0' : '1');
    if (T.warn.now !== k > 0.72) { T.warn.now = k > 0.72; T.warn.box.classList.toggle('now', T.warn.now); }
  }

  // --- Every frame ---
  function update(dt, state, view) {
    last = { state, view };
    frame++;
    const { t } = state, { aim } = state.lamp, { u, w: wide } = ctx.size;
    standing.length = 0;
    for (const ship of state.ships) {
      let T = tags.get(ship.id);
      if (!T) { T = makeTag(ship); T.until = t + GREETING; }
      T.seen = frame;
      const turn = dt > 0 ? wrapAngle(ship.heading - T.heading) / dt : 0;
      T.heading = ship.heading;
      T.rate = damp(T.rate, Math.max(-1.6, Math.min(1.6, turn)), 5, dt);

      const unseen = ship.ghost || (ship.dark && ship.lit < 0.3 && ship.hail < 0.1) || !afloat(ship) || ship.fade < 0.25;
      css(T.el, 'opacity', unseen ? '0' : '1');
      warn(dt, state, view, ship, T);
      if (unseen) continue;

      if (ship.hull < T.hull) { T.hull = ship.hull; T.until = t + 5; }
      if (Math.hypot(ship.x - aim.x, ship.y - aim.y) < NEAR || ship.hail > 0.4) T.until = Math.max(T.until, t + 0.9);
      if (ship.danger > 0.45) T.until = Math.max(T.until, t + 1.2);
      const named = ctx.opts.alwaysNames || t < T.until || ship.kind === 'lifeboat';
      if (named !== T.named) { T.named = named; T.el.classList.toggle('named', named); }
      if (T.pips && T.shownHull !== ship.hull) {
        T.shownHull = ship.hull;
        T.pips.classList.toggle('hurt', ship.hull < ship.hullMax);
        [...T.pips.children].forEach((pip, i) => pip.classList.toggle('gone', i >= ship.hull));
        T.width = 0;
      }
      if (T.cold) css(T.cold, 'transform', `scaleX(${(1 - clamp01(ship.cold)).toFixed(2)})`);

      const p = view.project(ship.x, ship.y, ship.mast + 0.6);
      T.x = p.x; T.y = p.y;
      standing.push(T);
    }
    for (const [id, T] of tags) if (T.seen !== frame) drop(id, T);
    for (const T of standing) if (!T.width) T.width = T.words.offsetWidth || 60; // new tags are measured together, once

    arrange(dt, u, wide);
    signals(state, view);
    for (const N of notes) if (t < N.until) { const p = view.project(N.x, N.y, 4); css(N.el, 'transform', at(p.x, p.y - N.up)); }
  }

  // Lowest on the screen first. A tag that would lie over one already placed is raised on a longer staff until it is clear.
  function arrange(dt, u, wide) {
    standing.sort((a, b) => b.y - a.y);
    const tall = 19 * u, bare = 19 * u;
    for (let i = 0; i < standing.length; i++) {
      const T = standing[i], w = bare + (T.named ? T.width + 6 * u : 0);
      if (T.flip ? T.x + w < wide - 60 : T.x + w > wide - 8) { T.flip = !T.flip; T.el.classList.toggle('flip', T.flip); }
      T.x0 = T.flip ? T.x - w : T.x - 2;
      T.x1 = T.x0 + w;
      let lift = (T.named ? 20 : 5) * u;
      for (let pass = 0, clear = false; pass < 6 && !clear; pass++) {
        clear = true;
        for (let j = 0; j < i; j++) {
          const o = standing[j];
          if (T.x1 < o.x0 - 3 || T.x0 > o.x1 + 3) continue;
          if (T.y - lift - tall < o.y1 + 1 && T.y - lift > o.y0 - 1) { lift = T.y - o.y0 + 3; clear = false; }
        }
      }
      lift = Math.min(lift, 130 * u);
      T.y1 = T.y - lift;
      T.y0 = T.y1 - tall;
      T.lift = T.lift ? damp(T.lift, lift, 7, dt) : lift;
      css(T.el, 'transform', at(T.x, T.y));
      css(T.staff, 'transform', `scaleY(${((T.lift + 2) / STAFF).toFixed(3)})`);
      css(T.head, 'transform', `translateY(${(-T.lift).toFixed(1)}px)`);
    }
  }

  // --- Ships about to come in: which way to look, and where they are bound ---
  function signals(state, view) {
    if (!due) due = (state.night.arrivals || []).filter((a) => a.from && !SHIP_TYPES[a.kind]?.dark && !SHIP_TYPES[a.kind]?.ghost).sort((a, b) => a.t - b.t);
    while (next < due.length && due[next].t <= state.t) next++;
    const { w, h: ht, u } = ctx.size;
    let n = 0;
    for (let i = next; i < due.length && due[i].t - state.t < SOON && n < 4; i++, n++) {
      const a = due[i];
      let S = signs[n];
      if (!S) { const arrow = inwardMark(), cloth = h('span.sign-flag'); S = signs[n] = { el: h('div.sign', arrow, cloth), arrow, cloth, of: null }; sea.append(S.el); }
      if (S.of !== a) { S.of = a; S.cloth.replaceChildren(flag(a.to)); }
      const p = view.project(a.from[0], a.from[1], 0), c = view.project(0, 90, 0), m = 26 * u;
      const x = Math.max(m, Math.min(w - m, p.x)), y = Math.max(m, Math.min(ht - m, p.y)), turn = Math.atan2(c.y - y, c.x - x);
      css(S.el, 'opacity', clamp01((SOON - (a.t - state.t)) / 1.5).toFixed(2));
      css(S.el, 'transform', at(x, y));
      css(S.arrow, 'transform', `rotate(${turn.toFixed(2)}rad)`);
      css(S.cloth, 'transform', at(Math.cos(turn) * 24 * u, Math.sin(turn) * 20 * u));
    }
    for (; n < signs.length; n++) css(signs[n].el, 'opacity', '0');
  }

  // --- A few words where something happened ---
  function note(x, y, text, cls = '') {
    const { state } = last;
    let N = notes.find((q) => q.until <= state.t);
    if (!N) { if (notes.length > 5) return; N = { el: h('p'), until: 0 }; notes.push(N); sea.append(N.el); }
    const crowd = notes.filter((q) => q !== N && q.until > state.t && Math.hypot(q.x - x, q.y - y) < 22).length;
    Object.assign(N, { x, y, up: crowd * 24 * ctx.size.u, until: state.t + 4 });
    N.el.textContent = text;
    N.el.className = '';
    void N.el.offsetWidth; // so that its fade starts again
    N.el.className = `sea-note ${cls}`;
    ctx.say(text);
  }

  const shipOf = (id) => last.state.ships.find((s) => s.id === id);
  const nameOf = (id) => { const name = (shipOf(id) ?? last.state.ledger.find((r) => r.id === id))?.name; return !name ? 'She' : name === 'No name shown' ? 'The lugger' : name; };
  const mourned = new Set();
  function event(ev) {
    if (!last) return;
    const { state } = last, s = shipOf(ev.id), x = ev.x ?? s?.x, y = ev.y ?? s?.y;
    const here = (text, cls) => { if (x !== undefined) note(x, y, text, cls); };
    switch (ev.type) {
      case 'ship:home': {
        const port = state.night.havens?.find((q) => q.id === ev.haven) ?? { x: s?.x ?? 0, y: s?.y ?? 194 };
        note(port.x, port.y, ev.haven === 'sea' ? `${nameOf(ev.id)} is away` : ev.own === false ? `${nameOf(ev.id)} put in at ${havenName(ev.haven)}` : `${nameOf(ev.id)} is home`);
        break;
      }
      case 'ship:sink': case 'ship:lost':
        if (!mourned.has(ev.id)) { mourned.add(ev.id); here(`${nameOf(ev.id)} is lost`, 'red'); }
        break;
      case 'ship:aground': here(`${nameOf(ev.id)} is aground`); break;
      case 'boat:launch': here(`A boat away, ${inWords(ev.souls)} aboard`); break;
      case 'boat:home': here(`${capital(inWords(ev.souls))} saved`); break;
      case 'boat:lost': here('The boat is lost', 'red'); break;
      case 'ghost:home': here('Annet Grey is home'); break;
      default:
    }
  }

  return { update, event, remeasure() { for (const T of tags.values()) T.width = 0; } };
}
