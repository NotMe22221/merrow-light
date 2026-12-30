// Plays the real page in a real browser with a bot at the lamp, and takes pictures.
//   node tools/play.mjs --night 3 --at 20,60,120 --skill 0.8 --out <dir> [--w 1280 --h 720 --dpr 1 --mobile --hud] [--finish] [--page dist/index.html]
// The simulation is stepped without drawing between pictures, so a whole night takes seconds even on a software GPU.
import { mkdir } from 'node:fs/promises';
import { openPage } from './browser.mjs';
const opt = { night: 1, at: '10,40,80', skill: 0.8, w: 1280, h: 720, dpr: 1, out: 'shots/play' };
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
await mkdir(opt.out, { recursive: true });
const s = await openPage(`${opt.page || 'index.html'}#test`, { width: +opt.w, height: +opt.h, dpr: +opt.dpr, mobile: !!opt.mobile });
const shot = async (name) => { const f = `${opt.out}/n${opt.night}-${name}.png`; await s.page.screenshot({ path: f, timeout: 120000 }); console.log('wrote', f); };
const say = (label, v) => console.log(label, JSON.stringify(v));
try {
  await s.page.waitForFunction('window.__ready', null, { timeout: 90000 });
  if (await s.page.evaluate(() => window.__ready) === 'failed') throw new Error('the page reported a failed start');
  await s.page.evaluate(async ({ night, skill }) => {
    const m = window.__merrow;
    const { newSave } = await import('/js/game/save.js');
    const { createBot } = await import('/js/sim/bot.js');
    m.store.commit({ ...newSave(), night });
    await m.game.debug.toDusk(night);
    m.makeDriver = () => createBot({ skill, seed: 5 });
  }, { night: +opt.night, skill: +opt.skill });
  await s.page.evaluate(() => window.__merrow.step(0.05));
  if (opt.pages) await shot('dusk');
  await s.page.evaluate(() => { const m = window.__merrow; m.game.debug.beginWatch(); m.game.debug.scene.driver = m.makeDriver(); });
  let t = 0;
  const run = (to) => s.page.evaluate((target) => {
    const d = window.__merrow.game.debug; const st = d.scene.sim.state;
    while (st.t < target && !st.done) d.advance(1 / 60);
    window.__merrow.step(1 / 15, 1 / 30);
    return { t: +st.t.toFixed(1), ships: st.ships.map((x) => `${x.kind}:${x.mode}`), tally: st.tally, pressure: +st.lamp.pressure.toFixed(2), done: st.done };
  }, to);
  for (const at of String(opt.at).split(',').map(Number)) { say('state', await run(at)); await shot(`t${at}`); t = at; }
  if (opt.finish) {
    say('end', await run(1e6));
    await s.page.evaluate(() => window.__merrow.step(4, 1 / 10));
    await shot('dawn');
  }
  console.log(s.problems.length ? `PROBLEMS:\n${[...new Set(s.problems)].slice(0, 12).join('\n')}` : 'no page problems');
} catch (e) { console.log('PLAY FAILED:', e.message.split('\n').slice(0, 3).join(' ')); console.log([...new Set(s.problems)].slice(0, 12).join('\n')); process.exitCode = 1; } finally { await s.close(); }
