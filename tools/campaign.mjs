// The whole story in a real browser, turned over by the Enter key alone, with a bot at the lamp: every page of every night is opened,
// checked for words that do not fit, and photographed.
//   node tools/campaign.mjs [--from 1 --to 12] [--skill 1] [--w 1280 --h 720] [--mobile] [--large] [--out dir] [--shots dusk,watch,dawn,day,read,ending,ledger|none] [--page dist/index.html]
// The page's clock is turned by hand and nights are stepped without drawing, so the cost is in the pictures. Run stretches of nights side by
// side to go faster.
import { mkdir } from 'node:fs/promises';
import { openPage } from './browser.mjs';

const opt = { from: 1, to: 12, skill: 1, w: 1280, h: 720, dpr: 1, shots: 'dusk,watch,dawn,day,read,ending,ledger', out: 'shots/campaign' };
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
const wanted = new Set(String(opt.shots).split(',')), from = +opt.from, to = +opt.to, faults = new Set();
await mkdir(opt.out, { recursive: true });
const s = await openPage('dev/blank.html', { width: opt.mobile ? 390 : +opt.w, height: opt.mobile ? 844 : +opt.h, dpr: +opt.dpr, mobile: !!opt.mobile, quiet: true });
const P = s.page;

// Lets the game run with a picture no larger than a stamp, and draws only the last moment at full size.
const step = (sec, dt = 1 / 10) => P.evaluate(([t, d]) => {
  const m = window.__merrow, st = document.getElementById('stage');
  m.view.resize(160, 90, 1);
  m.step(t, d);
  m.view.resize(st.clientWidth, st.clientHeight, devicePixelRatio);
  m.view.setSafeArea(m.ui.safeArea());
  m.game.frame(1 / 60);
}, [sec, dt]);
const pass = (ms) => P.clock.runFor(ms);
const now = () => P.evaluate(() => { const { mode, busy, showing } = window.__merrow.game.debug; return { mode, busy, showing: document.querySelector('#ui > .screen:not(.leaving)') ? showing : null }; });
async function calm() { for (let i = 0; i < 60 && (await now()).busy; i++) await pass(100); }

// Words that are cut off, run out of their box, or are too small to read.
const misfits = () => P.evaluate(() => {
  const root = document.querySelector('#ui > .screen:not(.leaving)'), out = [], W = innerWidth;
  if (!root) return ['no page on the screen'];
  if (document.documentElement.scrollWidth > W + 1) out.push(`page is ${document.documentElement.scrollWidth} px wide in a window of ${W}`);
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  for (const el of root.querySelectorAll('*')) {
    if (!shown(el) || el.closest('svg, .sr, [aria-hidden=true]')) continue;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => n.data.trim()).join(' ');
    if (!text) continue;
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el), size = parseFloat(cs.fontSize);
    if (b.width < 3 || b.height < 3) continue; // there for those who listen to the page
    const label = `"${text.slice(0, 40)}"`;
    if (size < 12.5) out.push(`${label} is set at ${size.toFixed(1)} px`);
    if (b.right > W + 2 || b.left < -2) out.push(`${label} runs off the side`);
    if (cs.overflow !== 'visible' && (el.scrollWidth > el.clientWidth + 2 || (el.scrollHeight > el.clientHeight + 3 && !/auto|scroll/.test(cs.overflowY)))) out.push(`${label} is cut off`);
  }
  // Every button has to be reachable, by scrolling if need be, and big enough for a finger.
  for (const el of root.querySelectorAll('button')) {
    if (!shown(el)) continue;
    el.scrollIntoView({ block: 'nearest' });
    const b = el.getBoundingClientRect(), label = `[${(el.getAttribute('aria-label') || el.innerText).trim().replace(/\s+/g, ' ').slice(0, 40)}]`;
    if (b.top < -1 || b.bottom > innerHeight + 1) out.push(`${label} cannot be scrolled into sight`);
    if (matchMedia('(pointer: coarse)').matches && b.height < 40) out.push(`${label} is only ${Math.round(b.height)} px high for a finger`);
  }
  root.querySelectorAll('*').forEach((el) => { if (el.scrollTop) el.scrollTop = 0; });
  root.scrollTop = 0;
  return out;
});
async function page(name, tag) {
  await pass(300);
  if (name === 'dawn' || name === 'ending') { await P.mouse.click(5, 5); await pass(1200); } // the pen is put down, and the page stays
  const at = await now();
  if (at.showing !== name) throw new Error(`expected the page "${name}" and found "${at.showing}"`);
  await P.evaluate(() => { for (const an of document.getAnimations()) try { an.finish(); } catch { /* some go on for ever */ } window.__merrow.game.frame(1 / 60); });
  for (const m of await misfits()) faults.add(`${tag}: ${m}`);
  if (wanted.has(tag.includes('-read-') ? 'read' : name)) await P.screenshot({ path: `${opt.out}/${tag}.png`, timeout: 60000 });
}
// Enter, until the game has moved on.
async function enterUntil(mode, limit = 14) {
  for (let i = 0; i < limit; i++) {
    await calm();
    if ((await now()).mode === mode) return i;
    await P.keyboard.press('Enter');
    await pass(700);
  }
  await calm();
  const at = await now();
  if (at.mode === mode) return limit;
  throw new Error(`Enter was pressed ${limit} times and the game is still not at "${mode}" but at "${at.mode}", page "${at.showing}"`);
}

const pad = (n) => String(n).padStart(2, '0');
let n = from, tries = 0;
try {
  await P.clock.install();
  await P.goto(`${s.url}/${opt.page || 'index.html'}#test`);
  for (let i = 0; i < 300 && !(await P.evaluate(() => window.__ready)); i++) await P.waitForTimeout(100);
  if ((await P.evaluate(() => window.__ready)) !== true) throw new Error('the page did not start');
  await P.clock.pauseAt(new Date(Date.now() + 1000));
  await P.evaluate(async ([night, large]) => {
    const { newSave } = await import('/js/game/save.js'), { store, game } = window.__merrow, v = { ...newSave(), night };
    if (large) game.hooks.onSetting('largeText', true);
    if (night === 1) return;
    for (let i = 1; i < night; i++) v.nights[i] = { lamps: [true, true, false], home: 9, lost: 1, soulsHome: 40, soulsLost: 3 };
    store.commit(v);
    game.toTitle(); // not awaited: its curtain waits for the clock
  }, [from, !!opt.large]);
  await pass(900);
  await enterUntil('dusk');
  for (; n <= to; n++) {
    let turns = 0;
    if (!tries) { // a night that failed is kept again at once, without its page
      await step(1);
      await page('dusk', `${pad(n)}-dusk`);
      turns = await enterUntil('watch');
    }
    const mid = await P.evaluate(async ([skill, seed]) => {
      const { createBot } = await import('/js/sim/bot.js'), { game, view, ui } = window.__merrow, d = game.debug, st = d.scene.sim.state;
      d.scene.driver = createBot({ skill, seed });
      while (st.t < d.scene.night.duration * 0.55 && !st.done) d.advance(1 / 60);
      view.resize(160, 90, 1);
      for (let i = 0; i < 40; i++) view.render(st, 0.1, { mode: 'watch', time: i / 10, light: 1 });
      const box = document.getElementById('stage');
      view.resize(box.clientWidth, box.clientHeight, devicePixelRatio);
      view.setSafeArea(ui.safeArea());
      ui.update(0.1, st, view);
      return !st.done;
    }, [+opt.skill, 5 + tries]);
    if (mid) await page('watch', `${pad(n)}-watch`);
    const end = await P.evaluate(() => {
      const d = window.__merrow.game.debug, st = d.scene.sim.state;
      while (!st.done && st.t < 900) d.advance(1 / 60);
      const { view } = window.__merrow, box = document.getElementById('stage');
      view.resize(160, 90, 1); // seen to the end, so that nothing in the picture is left behind
      for (let i = 0; i < 25; i++) view.render(st, 0.1, { mode: 'watch', time: 100 + i / 10, light: 1 });
      while (d.mode === 'watch') { d.advance(1 / 10); view.render(st, 0.1, { mode: d.mode, time: 103 + st.t % 10, light: 1 }); }
      view.resize(box.clientWidth, box.clientHeight, devicePixelRatio);
      return { t: +st.t.toFixed(0), result: st.done?.result, home: st.tally.home, due: st.tally.due, lost: st.tally.lost };
    });
    await calm();
    await step(2);
    const after = (await now()).showing;
    console.log(`night ${n}: ${turns} times Enter at dusk; ${end.result} at ${end.t} s, ${end.home} of ${end.due} home, ${end.lost} lost`);
    if (after === 'ending') { await page('ending', `${pad(n)}-ending`); break; }
    await page('dawn', `${pad(n)}-dawn${tries ? `-again${tries}` : ''}`);
    if (end.result === 'failed') { if (++tries > 3) throw new Error(`night ${n} is never kept`); await enterUntil('watch'); n--; continue; }
    tries = 0;
    await enterUntil('day');
    await step(1);
    await page('day', `${pad(n)}-day`);
    // An hour in every new place, the rest on the lamp.
    for (;;) {
      const id = await P.evaluate(() => { const { debug, hooks } = window.__merrow.game, p = debug.page.places.find((q) => !q.done && q.affordable); if (p) hooks.onPlace(p.id); return p?.id; });
      if (!id) break;
      await step(0.3);
      await page('day', `${pad(n)}-read-${id}`);
      await P.keyboard.press('Escape');
      await pass(600);
      if (await P.evaluate(() => !!window.__merrow.game.debug.page.reading)) { faults.add(`${pad(n)}-read-${id}: Escape does not close it`); await P.evaluate(() => window.__merrow.game.hooks.onCloseReading()); }
    }
    await P.evaluate(() => { const { debug, hooks } = window.__merrow.game; for (let t; (t = debug.page.tasks.find((q) => q.affordable && !q.locked));) hooks.onTask(t.id); });
    await P.evaluate(() => { window.__merrow.game.hooks.onEndDay(); });
    await pass(700);
    await calm();
  }
  if (to >= 12) {
    await P.evaluate(() => { window.__merrow.game.toTitle(); });
    await pass(900);
    await calm();
    await P.evaluate(() => { window.__merrow.game.hooks.onOpen('ledger'); });
    await page('ledger', '13-ledger');
  }
} catch (e) { faults.add(`stopped at night ${n}: ${e.message.split('\n')[0]}`); } finally { await s.close(); }
for (const p of new Set(s.problems)) faults.add(p.slice(0, 300));
console.log(faults.size ? `${faults.size} faults\n  ${[...faults].slice(0, 60).join('\n  ')}` : 'every page opened and every word fits');
process.exitCode = faults.size ? 1 : 0;
