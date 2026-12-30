// What a stretch of a night sounds like: the real game with a bot at the lamp, nothing drawn, its sound played into a file as fast as the
// machine can. The same night, bot and seed as in tools/film.mjs, so that the two fit together to the frame.
//   node tools/sound.mjs --night 5 --from 20 --to 32 --out clip.wav [--skill 1 --seed 5] [--drag 26 --swing 130] [--lead 5] [--tail 0]
//   node tools/sound.mjs --night title --from 4 --to 16 --out title.wav        --night ending: the last page
import { writeFile } from 'node:fs/promises';
import { openPage } from './browser.mjs';

const opt = { night: 1, from: 10, to: 20, skill: 1, seed: 5, lead: 5, tail: 0, out: 'clip.wav' };
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
const RATE = 48000, STEP = 1280; // frames of sound for one step of the game: a whole number of the engine's own blocks of 128
const lead = Math.min(+opt.lead, +opt.from), long = lead + (opt.to - opt.from) + +opt.tail;

const s = await openPage('dev/blank.html', { width: 640, height: 360, quiet: true });
await s.page.addInitScript(({ rate, seconds }) => {
  const Off = window.OfflineAudioContext;
  window.AudioContext = class extends Off { constructor() { super(2, Math.ceil(rate * seconds), rate); window.__off = this; } close() { return Promise.resolve(); } };
}, { rate: RATE, seconds: long });
await s.page.goto(`${s.url}/${opt.page || 'index.html'}#test`);
await s.page.waitForFunction('window.__ready', null, { timeout: 90000 });
const b64 = await s.page.evaluate(async ({ night, skill, seed, hand, start, RATE, STEP, skip }) => {
  const m = window.__merrow, d = m.game.debug, dt = STEP / RATE;
  m.view.render = () => {};
  const { newSave } = await import('/js/game/save.js'), { createBot } = await import('/js/sim/bot.js');
  if (night === 'title') await m.game.toTitle();
  else if (night === 'ending') { m.store.commit({ ...newSave(), night: 12, finished: true, ghostHome: true, letters: { 7: 'dry' } }); await m.game.debug.start('continue'); }
  else {
    m.store.commit({ ...newSave(), night: +night });
    await d.toDusk(+night);
    d.beginWatch();
    d.scene.driver = createBot({ skill, seed, hand });
  }
  const st = d.scene.sim.state;
  if (night !== 'ending') while (st.t < start - 1e-6 && !st.done) d.advance(Math.min(1 / 60, start - st.t));
  m.audio.unlock();
  const off = window.__off, blocks = Math.floor(off.length / STEP);
  for (let k = 0; k < blocks; k++) off.suspend((k * STEP) / RATE).then(() => { m.game.frame(dt); off.resume(); });
  const heard = await off.startRendering();
  // Sixteen bits, two channels, without the lead-in.
  const from = Math.round(skip * RATE), n = heard.length - from, out = new DataView(new ArrayBuffer(44 + n * 4)), ch = [heard.getChannelData(0), heard.getChannelData(1)];
  const text = (at, w) => { for (let i = 0; i < w.length; i++) out.setUint8(at + i, w.charCodeAt(i)); };
  text(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
  out.setUint32(24, RATE, true); out.setUint32(28, RATE * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (const c of [0, 1]) out.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][from + i])) * 32767, true);
  const bytes = new Uint8Array(out.buffer);
  let str = '';
  for (let i = 0; i < bytes.length; i += 32768) str += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(str);
}, { night: opt.night, skill: +opt.skill, seed: +opt.seed, hand: opt.drag ? { drag: +opt.drag, swing: +(opt.swing || 130) } : null, start: opt.from - lead, RATE, STEP, skip: lead });
await writeFile(opt.out, Buffer.from(b64, 'base64'));
console.log('wrote', opt.out, `${(long - lead).toFixed(1)} s`, s.problems.length ? [...new Set(s.problems)].slice(0, 6) : 'no page problems');
await s.close();
