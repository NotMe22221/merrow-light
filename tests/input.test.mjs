// The keeper's hand: what a finger, a mouse and the keys ask of the lamp.
import test from 'node:test';
import assert from 'node:assert/strict';

const win = new EventTarget();
globalThis.addEventListener = win.addEventListener.bind(win);
globalThis.HTMLElement = class {};
const { createInput } = await import('../js/game/input.js');

function rig({ live = true, latched = false } = {}) {
  const stage = Object.assign(new EventTarget(), { clientWidth: 400, clientHeight: 800, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {} });
  let paused = 0, resumed = 0;
  const input = createInput(stage, { getView: () => ({ pick: (x, y) => ({ x, y }) }), onPause: () => paused++, onResume: () => resumed++, isLive: () => live, latched: () => latched });
  const send = (type, props) => stage.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, button: 0, pointerType: 'touch', ...props }));
  const key = (type, k) => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { key: k }));
  return { input, send, key, sleep: () => { live = false; }, get paused() { return paused; }, get resumed() { return resumed; } };
}

test('a touch burns where it lands, and the light slides out from under a moving finger', () => {
  const { input, send } = rig();
  send('pointerdown', { clientX: 100, clientY: 400 });
  let s = input.sample(1 / 60);
  assert.deepEqual([s.aimX, s.aimY, s.burn, s.idle], [100, 400, true, false]);
  for (let i = 1; i <= 20; i++) send('pointermove', { clientX: 100 + i * 5, clientY: 400 });
  s = input.sample(1 / 60);
  assert.equal(s.aimX, 200);
  assert.ok(s.aimY < 365 && s.aimY > 355, `the light is ahead of the finger: ${s.aimY}`);
  send('pointerup', { clientX: 200, clientY: 400 });
  s = input.sample(1 / 60);
  assert.equal(s.burn, false);
  assert.equal(s.idle, false, 'it rests where it was left');
  for (let t = 0; t < 3; t += 0.1) s = input.sample(0.1);
  assert.equal(s.idle, true, 'and then sweeps by itself');
  send('pointerdown', { clientX: 300, clientY: 300 });
  assert.equal(input.sample(1 / 60).aimY, 300, 'the next touch lands true again');
});

test('a second finger does not take the lamp away from the first', () => {
  const { input, send } = rig();
  send('pointerdown', { clientX: 100, clientY: 400 });
  send('pointerdown', { clientX: 300, clientY: 100, pointerId: 2 });
  send('pointermove', { clientX: 300, clientY: 100, pointerId: 2 });
  send('pointerup', { clientX: 300, clientY: 100, pointerId: 2 });
  const s = input.sample(1 / 60);
  assert.deepEqual([s.aimX, s.aimY, s.burn], [100, 400, true]);
});

test('a mouse aims without burning, exactly where it points', () => {
  const { input, send } = rig();
  send('pointermove', { clientX: 50, clientY: 60, pointerType: 'mouse' });
  let s = input.sample(1 / 60);
  assert.deepEqual([s.aimX, s.aimY, s.burn, s.idle], [50, 60, false, false]);
  send('pointerdown', { clientX: 50, clientY: 60, pointerType: 'mouse' });
  send('pointermove', { clientX: 250, clientY: 60, pointerType: 'mouse', buttons: 1 });
  s = input.sample(1 / 60);
  assert.deepEqual([s.aimX, s.aimY, s.burn], [250, 60, true]);
  send('pointerdown', { clientX: 1, clientY: 1, pointerType: 'mouse', button: 2, pointerId: 3 });
  assert.equal(input.sample(1 / 60).aimX, 250, 'other buttons do nothing');
});

test('the left button is the lever, whatever the right one is doing', () => {
  const { input, send } = rig(), mouse = (type, x, button, buttons) => send(type, { clientX: x, clientY: 60, pointerType: 'mouse', button, buttons });
  mouse('pointerdown', 50, 0, 1);
  mouse('pointermove', 50, 2, 3);   // right pressed as well
  mouse('pointermove', 60, 0, 2);   // left let go
  assert.equal(input.sample(1 / 60).burn, false);
  mouse('pointermove', 70, 0, 3);   // and pressed again
  let s = input.sample(1 / 60);
  assert.deepEqual([s.aimX, s.burn], [70, true]);
  mouse('pointerup', 70, 0, 0);
  assert.equal(input.sample(1 / 60).burn, false);
  mouse('pointerdown', 80, 2, 2);
  mouse('pointermove', 90, -1, 2);
  s = input.sample(1 / 60);
  assert.deepEqual([s.aimX, s.burn], [90, false], 'the right one alone does nothing');
  mouse('pointerup', 90, 2, 0);
  mouse('pointermove', 95, -1, 1);  // dragged in from a button of the page
  assert.equal(input.sample(1 / 60).burn, false);
});

test('when the first finger is lifted, the one still on the glass has the lamp', () => {
  const { input, send } = rig();
  send('pointerdown', { clientX: 100, clientY: 400 });
  send('pointerdown', { clientX: 300, clientY: 100, pointerId: 2 });
  send('pointerup', { clientX: 100, clientY: 400 });
  assert.equal(input.sample(1 / 60).burn, true);
  send('pointermove', { clientX: 310, clientY: 100, pointerId: 2 });
  const s = input.sample(1 / 60);
  assert.deepEqual([s.aimX, s.burn], [310, true]);
  send('pointerup', { clientX: 310, clientY: 100, pointerId: 2 });
  assert.equal(input.sample(1 / 60).burn, false);
});

test('a pen lifted off the glass leaves the lamp where it was for a moment', () => {
  const { input, send } = rig();
  const pen = (type) => send(type, { clientX: 100, clientY: 200, pointerType: 'pen' });
  pen('pointerdown'); pen('pointerup'); pen('pointerleave');
  assert.equal(input.sample(1 / 60).idle, false);
  let s;
  for (let t = 0; t < 3; t += 0.1) s = input.sample(0.1);
  assert.equal(s.idle, true);
});

test('the same button of a gamepad pauses and takes up again', () => {
  const r = rig(), start = { pressed: false };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [{ connected: true, mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => (i === 9 ? start : { pressed: false })) }] } });
  start.pressed = true;
  r.input.sample(1 / 60);
  assert.deepEqual([r.paused, r.resumed], [1, 0]);
  r.sleep();
  r.input.wait();
  assert.equal(r.resumed, 0, 'still the same press');
  start.pressed = false;
  r.input.wait();
  start.pressed = true;
  r.input.wait();
  assert.equal(r.resumed, 1);
  delete globalThis.navigator;
});

test('keys aim, burn, sound the horn once, and pause', () => {
  const r = rig();
  r.input.centre();
  r.key('keydown', 'ArrowRight');
  r.key('keydown', ' ');
  let s = r.input.sample(0.1);
  assert.ok(s.aimX > 250);
  assert.equal(s.burn, true);
  r.key('keyup', ' ');
  r.key('keyup', 'ArrowRight');
  r.key('keydown', 'h');
  assert.equal(r.input.sample(0.1).horn, true);
  r.input.consume();
  assert.equal(r.input.sample(0.1).horn, false);
  r.key('keydown', 'Escape');
  assert.equal(r.paused, 1);
  win.dispatchEvent(new Event('blur'));
  assert.equal(r.paused, 2, 'looking away pauses');
});

test('a latched lever stays where it is put, until the lamp gives out', () => {
  const { input, send, key } = rig({ latched: true });
  const click = (x) => { send('pointerdown', { clientX: x, clientY: 9, pointerType: 'mouse' }); send('pointerup', { clientX: x, clientY: 9, pointerType: 'mouse' }); };
  click(10);
  send('pointermove', { clientX: 90, clientY: 9, pointerType: 'mouse' });
  let s = input.sample(1 / 60);
  assert.deepEqual([s.burn, s.aimX], [true, 90], 'one press opens it, and the light follows the pointer');
  click(95);
  assert.equal(input.sample(1 / 60).burn, false, 'the next closes it');
  key('keydown', ' ');
  key('keyup', ' ');
  assert.equal(input.sample(1 / 60).burn, true, 'and so does the space bar');
  input.starved();
  assert.equal(input.sample(1 / 60).burn, false);
  send('pointerdown', { clientX: 10, clientY: 9 });
  send('pointerup', { clientX: 10, clientY: 9 });
  assert.equal(input.sample(1 / 60).burn, false, 'a finger is not a lever');
});
