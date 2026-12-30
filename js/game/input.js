// Turns mouse, touch, pen, keyboard and gamepad into the simulation's input: where the lamp points and whether it burns.
import { clamp, smoothstep } from '../core/math.js';

// px. A touch burns exactly where it lands, so that a boat can be touched to take hold of her; as the finger moves off, the light
// slides out from under it to where it can be seen.
const TOUCH_LIFT = 38;
const LIFT_OVER = 80;       // the travel it takes to get there
const KEY_SPEED = 620;      // px per second
const IDLE_MOUSE = 9;       // seconds without movement before the lamp starts to sweep by itself
const IDLE_TOUCH = 2.2;

// latched(): the player asked for a lever that stays where it is put: one press opens the shutter, the next one closes it.
export function createInput(stage, { getView, onPause, onResume = () => {}, isLive, latched = () => false }) {
  const st = { x: 0, y: 0, burn: false, inside: false, touch: false, mouse: true, still: 0, horn: false, rocket: false, keyBurn: false, padBurn: false };
  const keys = new Set();
  const last = { x: 0, y: 90 };

  const finger = { x: 0, y: 0, travel: 0 };
  const place = (e, landing = false) => {
    const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    finger.travel = landing ? 0 : finger.travel + Math.hypot(x - finger.x, y - finger.y);
    finger.x = x;
    finger.y = y;
    st.touch = e.pointerType === 'touch';
    st.mouse = e.pointerType === 'mouse';
    st.x = x;
    st.y = y - (st.touch ? TOUCH_LIFT * smoothstep(0, LIFT_OVER, finger.travel) : 0);
    st.inside = true;
    st.still = 0;
  };
  let hand = null;         // the pointer that is on the lever
  const down = new Set();  // every finger on the glass, in the order they came down, and a mouse with any button pressed
  const grasp = (e) => {
    hand = e.pointerId;
    place(e, true);
    st.burn = latched() && !st.touch ? !st.burn : true;
  };
  const letGo = () => {
    hand = null;
    if (!latched() || st.touch) st.burn = false;
    st.still = 0;
  };
  const onDown = (e) => {
    down.add(e.pointerId);
    try { stage.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capture */ }
    e.preventDefault();
    if (!e.button && hand === null) grasp(e);
  };
  const onMove = (e) => {
    if (hand !== null && e.pointerId !== hand) return;
    place(e);
    if (!st.mouse || !down.has(e.pointerId)) return;
    const left = !!(e.buttons & 1); // while one button of a mouse is down, the others only come as movements
    if (left && hand === null) grasp(e); else if (!left && hand !== null) letGo();
  };
  const onUp = (e) => {
    down.delete(e.pointerId);
    if (e.pointerId !== hand) return;
    const [other] = down;
    if (other === undefined) letGo(); else hand = other; // there is still a finger on the glass, and it has the lamp now
  };
  const onLeave = (e) => { if (hand === null && e.pointerType === 'mouse') st.inside = false; };

  const AIM = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };
  const norm = (k) => (k.length === 1 ? k.toLowerCase() : k);
  const onKey = (e) => {
    if (!isLive() || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = norm(e.key);
    const onControl = e.target instanceof HTMLElement && e.target.closest('button, input, select, textarea, a');
    if (k in AIM) { keys.add(k); st.inside = true; st.still = 0; e.preventDefault(); return; }
    if (k === ' ' && !onControl) {
      if (!latched()) st.keyBurn = true; else if (!e.repeat) st.burn = !st.burn;
      st.still = 0;
      st.inside = true;
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (k === 'h') st.horn = true;
    else if (k === 'r') st.rocket = true;
    else if (k === 'p' || k === 'Escape') onPause();
  };
  const onKeyUp = (e) => { const k = norm(e.key); keys.delete(k); if (k === ' ') st.keyBurn = false; };
  const release = () => { keys.clear(); down.clear(); st.burn = st.keyBurn = st.padBurn = false; hand = null; };

  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('pointerleave', onLeave);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', () => { release(); onPause(); }); // somebody is speaking to the keeper

  let padWas = {};
  const readPad = (dt) => {
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch { return; }
    const p = Array.from(pads).find((g) => g && g.connected && g.mapping === 'standard');
    st.padBurn = false;
    if (!p) return;
    const [ax, ay] = p.axes, m = Math.hypot(ax, ay);
    if (m > 0.16) { const v = KEY_SPEED * 1.25 * Math.min(1, m) * m; st.x += (ax / m) * v * dt; st.y += (ay / m) * v * dt; st.inside = true; st.still = 0; }
    const on = (i) => !!p.buttons[i]?.pressed;
    st.padBurn = on(7) || on(0);
    if (on(2) && !padWas.horn) st.horn = true;
    if (on(1) && !padWas.rocket) st.rocket = true;
    if (on(9) && !padWas.pause) (isLive() ? onPause : onResume)();
    padWas = { horn: on(2), rocket: on(1), pause: on(9) };
  };

  return {
    // One sample per frame. The horn and rocket are edges: true once, then cleared by consume().
    sample(dt) {
      const view = getView();
      const w = stage.clientWidth, h = stage.clientHeight;
      let dx = 0, dy = 0;
      for (const k of keys) { dx += AIM[k][0]; dy += AIM[k][1]; }
      if (dx || dy) { const m = Math.hypot(dx, dy); st.x += (dx / m) * KEY_SPEED * dt; st.y += (dy / m) * KEY_SPEED * dt; st.still = 0; }
      readPad(dt);
      st.x = clamp(st.x, 0, w); st.y = clamp(st.y, 0, h);
      const burn = st.burn || st.keyBurn || st.padBurn;
      st.still = burn ? 0 : st.still + dt;
      const p = st.inside && view ? view.pick(st.x, st.y) : null;
      if (p) { last.x = p.x; last.y = p.y; }
      return {
        aimX: last.x, aimY: last.y, burn, horn: st.horn, rocket: st.rocket,
        idle: !burn && (!st.inside || st.still > (st.mouse ? IDLE_MOUSE : IDLE_TOUCH)),
      };
    },
    wait() { readPad(0); }, // while the game is paused: only the button that takes it up again
    consume() { st.horn = false; st.rocket = false; },
    press(what) { st[what] = true; }, // from on-screen buttons
    starved() { if (latched()) st.burn = false; }, // a latched lever drops when the lamp gives out, or it would relight by itself
    centre() { st.x = stage.clientWidth / 2; st.y = stage.clientHeight * 0.45; },
    release,
    get isTouch() { return st.touch; },
  };
}
