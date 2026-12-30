// A careless player: hundreds of random clicks, drags, keys and window sizes on the real page, looking for anything that breaks.
//   node tools/monkey.mjs [--seed 1] [--actions 250] [--seconds 50] [--draw 20] [--w 1280 --h 720] [--mobile] [--from new|N|title] [--page dist/index.html]
// Game time is driven by hand and only one frame in --draw is drawn, so an evening passes in seconds. The same seed presses the same
// things again. It stops after --actions or --seconds, whichever comes first.
import { openPage } from './browser.mjs';
import { rng } from '../js/core/math.js';

const opt = { seed: 1, actions: 250, seconds: 50, draw: 20, w: 1280, h: 720, from: 'new' };
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
const r = rng(Number(opt.seed) * 7919), log = [], faults = [];
const SIZES = opt.mobile ? [[390, 844], [844, 390], [360, 640]] : [[1280, 720], [700, 800], [1720, 1000], [1024, 600], [420, 760]];

const s = await openPage(`${opt.page || 'index.html'}#test`, { width: opt.mobile ? 390 : +opt.w, height: opt.mobile ? 844 : +opt.h, mobile: !!opt.mobile, quiet: true });
const P = s.page;
const step = (sec, dt = 1 / 30) => P.evaluate(([t, d]) => window.__merrow.step(t, d), [sec, dt]);
// What could be pressed at this moment, and anything already wrong with the page.
const look = () => P.evaluate(() => {
  const W = innerWidth, H = innerHeight, controls = [], bad = [], drawn = document.querySelector('#curtain')?.classList.contains('on');
  let below = 0;
  for (const el of document.querySelectorAll('#ui button, #ui input, #ui select, #ui a, #ui summary, #table button, #table input, #table textarea, #table canvas')) {
    if (el.disabled || el.closest('[inert], .leaving') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const name = (el.getAttribute('aria-label') || el.innerText || el.labels?.[0]?.innerText || el.title || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    if (!name && el.tagName !== 'CANVAS') bad.push(`no name: ${el.outerHTML.slice(0, 120)}`);
    if (drawn) continue; // the curtain is down: nothing can be pressed, and nothing should be
    if (x < 0 || y < 0 || x > W || y > H) { below++; continue; } // a player would scroll to it
    const top = document.elementFromPoint(x, y);
    if (top && !el.contains(top) && !top.contains(el) && !el.labels?.[0]?.contains(top)) { bad.push(`covered: "${name}" by <${top.tagName.toLowerCase()} class="${top.getAttribute('class') || ''}">`); continue; }
    controls.push({ x, y, name, tag: el.tagName });
  }
  if (document.documentElement.scrollWidth > W + 1) bad.push(`page wider than the window: ${document.documentElement.scrollWidth} > ${W}`);
  const m = window.__merrow, st = m.game.debug.scene?.sim.state;
  for (const q of st?.ships || []) if (![q.x, q.y, q.heading, q.speed].every(Number.isFinite)) bad.push(`ship ${q.name} is nowhere: ${q.x},${q.y}`);
  if (st && !(st.lamp.pressure >= 0 && st.lamp.pressure <= 1)) bad.push(`pressure ${st.lamp.pressure}`);
  return { controls, below, bad, mode: m.game.debug.mode, paused: m.game.debug.paused, busy: m.game.debug.busy || drawn, t: st?.t };
});
const fault = (text) => { if (!faults.some((f) => f.text === text)) faults.push({ text, after: log.slice(-6).join(' > ') }); };

try {
  await P.waitForFunction('window.__ready', null, { timeout: 90000 });
  if (/^\d+$/.test(opt.from)) await P.evaluate(async (n) => { const { newSave } = await import('/js/game/save.js'); const { store, game } = window.__merrow; const v = { ...newSave(), night: n }; for (let i = 1; i < n; i++) v.nights[i] = { lamps: [true, false, false], home: 5, lost: 1, soulsHome: 20, soulsLost: 3 }; store.commit(v); await game.toTitle(); }, Number(opt.from));
  await P.evaluate((each) => { const v = window.__merrow.view, real = v.render; let n = 0; v.render = (...a) => { if (n++ % each === 0) real.apply(v, a); }; }, +opt.draw);
  let still = 0;
  const until = Date.now() + 1000 * opt.seconds;
  for (let i = 0; i < +opt.actions && Date.now() < until; i++) {
    const before = s.problems.length, now = await look();
    for (const b of now.bad) fault(`${now.mode}: ${b}`);
    const W = P.viewportSize().width, H = P.viewportSize().height;
    if (now.below && (!now.controls.length || r.chance(0.2))) { await P.mouse.move(W / 2, H / 2); await P.mouse.wheel(0, r.pick([400, 900, -300])); }
    if (!now.controls.length && !now.below && now.mode !== 'watch' && !now.busy) { if (++still > 6) { fault(`${now.mode}: nothing to press`); await step(5); still = 0; } } else still = 0;
    let what;
    if (now.mode === 'watch' && !now.paused && r.chance(0.72)) {
      what = r.pick(['drag', 'drag', 'drag', 'wait', 'key', 'long']);
      if (what === 'drag') {
        const x = r.range(0, W), y = r.range(0, H * 0.8);
        await P.mouse.move(x, y); await P.mouse.down(); await step(0.2);
        for (let k = 0; k < 4; k++) { await P.mouse.move(x + r.range(-160, 160), y + r.range(-120, 120)); await step(0.25); }
        await P.mouse.up(); await step(0.5);
      } else if (what === 'wait') await step(r.range(1, 6));
      else if (what === 'key') { what = r.pick(['h', 'r', ' ', 'ArrowLeft', 'ArrowUp', 'Escape', 'Tab', 'p']); await P.keyboard.press(what); await step(0.3); } else await P.evaluate(() => { const d = window.__merrow.game.debug, end = d.scene.sim.state.t + 40; while (d.scene.sim.state.t < end && !d.scene.sim.state.done) d.advance(1 / 60); });
    } else if (r.chance(0.06)) {
      const [w, h] = r.pick(SIZES);
      what = `size ${w}x${h}`;
      await P.setViewportSize({ width: w, height: h });
    } else if (r.chance(0.08)) { what = r.pick(['Escape', 'Enter', 'Tab', 'ArrowDown']); await P.keyboard.press(what); } else if (now.controls.length) {
      const c = r.pick(now.controls);
      what = `"${c.name || c.tag}"`;
      await P.mouse.click(c.x, c.y);
    } else what = 'wait';
    log.push(`${now.mode}:${what}`);
    await step(0.4);
    await P.waitForTimeout(now.busy ? 120 : 15);
    for (const p of s.problems.slice(before)) fault(p.slice(0, 400));
    if (await P.evaluate(() => window.__ready) === 'failed') { fault('the page gave up'); break; }
  }
} catch (e) { fault(`stopped: ${e.message.split('\n')[0]}`); } finally { await s.close(); }
const seen = [...new Set(log.map((l) => l.split(':')[0]))];
console.log(`seed ${opt.seed}: ${log.length} actions in ${seen.join(', ')}; ${faults.length ? `${faults.length} faults` : 'nothing broke'}`);
for (const f of faults.slice(0, 20)) console.log(`  ${f.text}\n     after ${f.after}`);
process.exitCode = faults.length ? 1 : 0;
