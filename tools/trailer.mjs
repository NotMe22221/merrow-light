// A trailer cut from the real game: every shot is a stretch of a night with a bot at the lamp, its picture from tools/film.mjs and its sound
// from tools/sound.mjs, so nothing in it is anything but what a player sees and hears.
//   node tools/trailer.mjs --out trailer.mp4 [--w 1280 --h 720 --fps 30] [--work DIR] [--only 2,3] [--parts 4] [--draft]
// Shots that are already in the work directory are not filmed again. --draft films at a third of the size and ten frames a second.
import { mkdir, writeFile, access, readFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { openPage } from './browser.mjs';
import { SHOTS, CLOSE } from './shots.mjs';

const opt = { out: 'trailer.mp4', w: 1280, h: 720, fps: 30, work: 'trailer.work', parts: 4 };
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
if (opt.draft) { opt.w = 640; opt.h = 360; opt.fps = 10; }
const only = opt.only ? String(opt.only).split(',').map(Number) : null;
const BLEND = 0.5; // seconds two shots lie over each other
await mkdir(opt.work, { recursive: true });
const there = (f) => access(f).then(() => true, () => false);
const run = (args) => new Promise((ok, no) => { const p = spawn('node', args, { stdio: ['ignore', 'pipe', 'pipe'] }); let t = ''; p.stdout.on('data', (d) => { t += d; }); p.stderr.on('data', (d) => { t += d; }); p.on('close', (c) => (c ? no(new Error(t)) : ok(t.trim()))); });
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status) throw new Error(r.stderr); };

const tag = (s, i) => join(opt.work, `${String(i).padStart(2, '0')}-${s.night}-${s.from}-${s.to}-${opt.w}`);
for (const [i, s] of SHOTS.entries()) {
  if (only && !only.includes(i)) continue;
  const base = tag(s, i), night = ['--night', s.night, '--from', s.from, '--to', s.to, '--skill', s.skill ?? 1, '--seed', s.seed ?? 5, '--drag', s.drag ?? 26, '--swing', s.swing ?? 130].map(String);
  if (!await there(`${base}.wav`)) console.log(await run(['tools/sound.mjs', ...night, '--out', `${base}.wav`]));
  if (!await there(`${base}.mp4`)) console.log(await run(['tools/film.mjs', ...night, '--fps', String(opt.fps), '--w', String(opt.w), '--h', String(opt.h), '--parts', String(opt.parts), ...(s.hud ? ['--hud'] : []), ...(s.cam ? ['--cam', JSON.stringify(s.cam)] : []), '--out', `${base}.mp4`]));
}

// The words, set by a browser in the game's own type, on nothing.
const words = await openPage('dev/blank.html', { width: +opt.w, height: +opt.h, quiet: true });
await words.page.setContent(`<!doctype html><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Besley:wght@500;700;900&family=La+Belle+Aurore&display=swap">
<style>html,body{margin:0;background:transparent;color:#ece9dd}body{width:${opt.w}px;height:${opt.h}px;position:relative;overflow:hidden;font-family:Besley,Georgia,serif}
p{position:absolute;margin:0;left:5%;bottom:7%;max-width:70%;font-weight:500;font-size:${opt.h / 21}px;line-height:1.3;text-shadow:0 0 ${opt.h / 50}px rgba(2,14,15,.95),0 0 ${opt.h / 120}px rgba(2,14,15,.8)}
h1{position:absolute;margin:0;left:0;right:0;top:32%;text-align:center;font-weight:900;font-size:${opt.h / 5}px;letter-spacing:-.02em;line-height:1;text-shadow:0 0 ${opt.h / 18}px rgba(2,14,15,.9)}
h2{position:absolute;margin:0;left:0;right:0;top:57%;text-align:center;font-weight:500;font-size:${opt.h / 24}px;line-height:1.4;text-shadow:0 0 ${opt.h / 40}px rgba(2,14,15,.95)}</style><div id="w"></div>`);
await words.page.evaluate(() => document.fonts.load('900 40px Besley').then(() => document.fonts.load('500 40px Besley')).then(() => document.fonts.ready));
const png = async (html, file) => { await words.page.evaluate((x) => { document.getElementById('w').innerHTML = x; }, html); await words.page.waitForTimeout(80); await writeFile(file, await words.page.screenshot({ omitBackground: true })); };
for (const [i, s] of SHOTS.entries()) if (s.say) await png(`<p>${s.say}</p>`, `${tag(s, i)}.png`);
await png(`<h1>${CLOSE.title}</h1><h2>${CLOSE.line}</h2>`, join(opt.work, 'close.png'));
await words.close();

// Everything laid end to end, each shot over the tail of the one before.
const used = SHOTS.map((s, i) => ({ ...s, i, base: tag(s, i), long: s.to - s.from })).filter((s) => !only || only.includes(s.i));
const inputs = [], video = [], sound = [];
let n = 0, at = 0;
for (const [k, s] of used.entries()) {
  inputs.push('-i', `${s.base}.mp4`); const v = n++;
  inputs.push('-i', `${s.base}.wav`); const w = n++;
  let label = `[${v}:v]settb=AVTB,fps=${opt.fps},format=yuv420p`;
  const last = k === used.length - 1, png0 = s.say ? `${s.base}.png` : null;
  video.push(`${label}[v${k}a]`);
  let cur = `v${k}a`;
  if (png0) { inputs.push('-loop', '1', '-t', String(s.long), '-i', png0); const p = n++; video.push(`[${p}:v]fps=${opt.fps},format=rgba,fade=in:st=${s.late ?? 0.7}:d=0.6:alpha=1,fade=out:st=${s.long - 1.1}:d=0.6:alpha=1[p${k}]`, `[${cur}][p${k}]overlay=0:0:shortest=1,format=yuv420p[v${k}b]`); cur = `v${k}b`; }
  if (last) { inputs.push('-loop', '1', '-t', String(s.long), '-i', join(opt.work, 'close.png')); const p = n++; video.push(`[${p}:v]fps=${opt.fps},format=rgba,fade=in:st=${CLOSE.at}:d=1.2:alpha=1[pz]`, `[${cur}][pz]overlay=0:0:shortest=1,format=yuv420p[v${k}c]`); cur = `v${k}c`; }
  sound.push(`[${w}:a]aresample=48000,volume=${s.loud ?? 1},afade=in:st=0:d=${k ? BLEND : 0.8},afade=out:st=${s.long - BLEND}:d=${BLEND},adelay=${Math.round(at * 1000)}:all=1[a${k}]`);
  s.out = cur; s.at = at; at += s.long - BLEND;
}
const total = at + BLEND;
let v = used[0].out;
for (let k = 1; k < used.length; k++) { video.push(`[${v}][${used[k].out}]xfade=transition=fade:duration=${BLEND}:offset=${used[k].at.toFixed(3)}[x${k}]`); v = `x${k}`; }
video.push(`[${v}]fade=in:st=0:d=0.8,fade=out:st=${(total - 1).toFixed(2)}:d=1[vout]`);
sound.push(`${used.map((_, k) => `[a${k}]`).join('')}amix=inputs=${used.length}:normalize=0,alimiter=limit=0.9:level=0,loudnorm=I=-17:TP=-1.5:LRA=14,afade=out:st=${(total - 1.6).toFixed(2)}:d=1.6,aresample=48000[aout]`);
ff(...inputs, '-filter_complex', [...video, ...sound].join(';'), '-map', '[vout]', '-map', '[aout]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', opt.out);
console.log(`wrote ${opt.out}, ${total.toFixed(1)} s, ${((await readFile(opt.out)).length / 1e6).toFixed(1)} MB`);
