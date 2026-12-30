// Films the real game with a bot at the lamp, frame by frame, so that motion can be checked (or shown) however slow the GPU is.
//   node tools/film.mjs --night 5 --from 20 --to 32 --out film.mp4 [--fps 30 --w 1280 --h 720 --skill 1 --hud] [--drag 26 --swing 130: a slower hand] [--parts 3] [--sheet out.png]
// --cam '[{"t":0,"from":[-60,9,40],"at":[0,4,60],"fov":40},{"t":5,…}]' puts the camera there (east, height, north; t in seconds from the start of
// the clip) and moves it smoothly from one to the next. "with": "Bonnie Jean" (or "creature") makes both points relative to that ship.
// The night is stepped without drawing up to --from. --parts films stretches of the clip in that many browsers at once.
// --sheet also writes a contact sheet of 24 frames, for looking at motion as one picture.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { openPage } from './browser.mjs';

const opt = { night: 1, from: 10, to: 20, fps: 30, w: 1280, h: 720, dpr: 1, skill: 1, seed: 5, parts: 1, warm: 1.5, out: 'film.mp4' };
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
const N = Math.round((opt.to - opt.from) * opt.fps), parts = Math.max(1, +opt.parts);
const dir = `${opt.out}.frames`;
await mkdir(dir, { recursive: true });

async function film(first, last) {
  const s = await openPage(`${opt.page || 'index.html'}#test`, { width: +opt.w, height: +opt.h, dpr: +opt.dpr, quiet: true });
  try {
    await s.page.waitForFunction('window.__ready', null, { timeout: 90000 });
    await s.page.evaluate(async ({ night, skill, seed, hand, hud, start, warm, cam, from }) => {
      const m = window.__merrow, d = m.game.debug;
      const { newSave } = await import('/js/game/save.js');
      const { createBot } = await import('/js/sim/bot.js');
      if (night === 'title') await m.game.toTitle();
      else {
        m.store.commit({ ...newSave(), night: +night });
        await d.toDusk(+night);
        d.beginWatch();
        d.scene.driver = createBot({ skill, seed, hand });
      }
      if (!hud) document.getElementById('ui').style.visibility = 'hidden';
      const st = d.scene.sim.state;
      if (cam) window.__shoot = shooter(m.view.debug.cam, cam, from);
      while (st.t < start - warm && !st.done) d.advance(1 / 60);
      window.__shoot?.(st);
      while (st.t < start - 1e-6 && !st.done) { const dt = Math.min(1 / 15, start - st.t); window.__shoot?.(st, dt); m.game.frame(dt); } // let spray, wakes and the camera settle

      // A camera on rails: monotone in time, soft at every stop, and never tied to the swell of the ship it goes with.
      function shooter(rig, keys, zero) {
        const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
        let known = null;
        const base = (st, name) => {
          if (!name) return [0, 0, 0];
          const it = name === 'creature' ? st.creature : st.ships.find((s) => s.name === name);
          if (it) known = [it.x ?? it.segs?.[0]?.x ?? 0, 0, it.y ?? it.segs?.[0]?.y ?? 0];
          return known || [0, 0, 0];
        };
        return (st, dt = 0) => {
          const t = st.t + dt - zero; let i = 0;
          while (i < keys.length - 2 && t > keys[i + 1].t) i++;
          const a = keys[i], b = keys[i + 1] || a, k = ease(Math.min(1, Math.max(0, (t - a.t) / ((b.t - a.t) || 1))));
          const oa = base(st, a.with), ob = b.with === a.with ? oa : base(st, b.with), add = (p, o) => p.map((v, j) => v + o[j]);
          rig.hold({ from: mix(add(a.from, oa), add(b.from, ob), k), at: mix(add(a.at, oa), add(b.at, ob), k), fov: (a.fov ?? 40) + ((b.fov ?? a.fov ?? 40) - (a.fov ?? 40)) * k, haze: a.haze });
        };
      }
    }, { night: opt.night, skill: +opt.skill, seed: +opt.seed, hand: opt.drag ? { drag: +opt.drag, swing: +(opt.swing || 130) } : null, hud: !!opt.hud, start: +opt.from + first / opt.fps, warm: +opt.warm, cam: opt.cam ? JSON.parse(opt.cam) : null, from: +opt.from });
    for (let f = first; f < last; f++) {
      await s.page.evaluate((dt) => { const g = window.__merrow.game; window.__shoot?.(g.debug.scene.sim.state, dt); g.frame(dt); }, 1 / opt.fps);
      await writeFile(join(dir, `${String(f).padStart(5, '0')}.jpg`), await s.page.screenshot({ type: 'jpeg', quality: 93, timeout: 120000 }));
    }
    return s.problems;
  } finally { await s.close(); }
}
const cut = (i) => Math.round((N * i) / parts);
const problems = (await Promise.all(Array.from({ length: parts }, (_, i) => film(cut(i), cut(i + 1))))).flat();
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
ff('-framerate', String(opt.fps), '-i', join(dir, '%05d.jpg'), '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', opt.out);
if (opt.sheet) ff('-framerate', String(opt.fps), '-i', join(dir, '%05d.jpg'), '-vf', `select='not(mod(n,${Math.max(1, Math.floor(N / 24))}))',scale=480:-1,tile=4x6`, '-frames:v', '1', '-vsync', '0', String(opt.sheet));
if (!opt.keep) await rm(dir, { recursive: true });
console.log('wrote', opt.out, `${N} frames`, problems.length ? [...new Set(problems)].slice(0, 6) : 'no page problems');
