// Play the real game one move at a time, with a real pointer, and look at the screen in between: for testers whose machine cannot draw it
// at speed. The clock of the page stands still between commands, so nothing is missed while thinking.
//
//   node tools/hand.mjs open --port 9100 [--w 1280 --h 720] [--mobile] [--from N] [--page dist/index.html]     keeps running: start it in the background
//   node tools/hand.mjs --port 9100 look [picture.png]          words and controls on the screen, and a picture
//   node tools/hand.mjs --port 9100 click "Begin the watch"     or: click 640,500
//   node tools/hand.mjs --port 9100 draw 400,300 520,340 640,420 [--speed 420] [--shot picture.png]     press, draw through the points, let go
//   node tools/hand.mjs --port 9100 hold 400,300 --for 2        press and keep still
//   node tools/hand.mjs --port 9100 aim 400,300 --for 1.5       move without pressing
//   node tools/hand.mjs --port 9100 wait 5                      nothing, for five seconds of the game
//   node tools/hand.mjs --port 9100 press Escape
//   node tools/hand.mjs --port 9100 close
// Positions are in CSS pixels, as in the picture. --shot works on every command. --speed is in pixels per second of the game.
import http from 'node:http';
import { openPage } from './browser.mjs';

const opt = { port: 9100, w: 1280, h: 720, speed: 420 }, words = [], a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; } else words.push(a[i]);

if (words[0] !== 'open') {
  const body = JSON.stringify({ words, opt });
  const req = http.request({ host: '127.0.0.1', port: +opt.port, method: 'POST' }, (res) => { let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => { console.log(t); process.exitCode = res.statusCode === 200 ? 0 : 1; }); });
  req.on('error', () => { console.log(`nothing is open at port ${opt.port}`); process.exitCode = 1; });
  req.end(body);
} else await open();

async function open() {
  const s = await openPage('dev/blank.html', { width: opt.mobile ? 390 : +opt.w, height: opt.mobile ? 844 : +opt.h, mobile: !!opt.mobile, dpr: opt.mobile ? 2 : 1, quiet: true });
  const P = s.page;
  await P.clock.install();
  await P.goto(`${s.url}/${opt.page || 'index.html'}#test`);
  await P.waitForFunction('window.__ready', null, { timeout: 90000 });
  if (opt.from) await P.evaluate(async (night) => {
    const { newSave } = await import('/js/game/save.js'), { store, game } = window.__merrow, v = { ...newSave(), night };
    for (let i = 1; i < night; i++) v.nights[i] = { lamps: [true, true, false], home: 9, lost: 1, soulsHome: 40, soulsLost: 3 };
    store.commit(v);
    game.toTitle(); // not awaited: its curtain waits for the clock
  }, +opt.from);
  await P.waitForTimeout(700);
  await P.clock.pauseAt(new Date(Date.now() + 1000));
  await P.evaluate(() => { for (let i = 0; i < 4; i++) window.__merrow.game.frame(0.1); });

  // Lets game time pass. Only the last moment is drawn at full size: before it, a few frames no larger than a stamp give the camera and the
  // weather time to move.
  async function pass(seconds, move) {
    const N = Math.max(1, Math.round(seconds * 30));
    let watched = 0;
    for (let i = 1; i <= N; i++) {
      if (move) await move(i / N);
      const live = await P.evaluate(() => {
        const m = window.__merrow, d = m.game.debug;
        if (d.mode !== 'watch' || d.paused || d.busy) return false;
        d.advance(1 / 60); d.advance(1 / 60);
        if (d.mode === 'watch') m.ui.update(1 / 30, d.scene.sim.state, m.view);
        return true;
      });
      if (live) watched++;
      await P.clock.runFor(33);
    }
    await settle(Math.min(1.5, seconds), watched < N);
  }
  const settle = (seconds, calm) => P.evaluate(([sec, still]) => {
    const m = window.__merrow, d = m.game.debug, stage = document.getElementById('stage');
    if (d.busy) return;
    m.view.resize(160, 90, 1);
    for (let t = 0; t < sec; t += 0.1) if (still || d.paused) m.game.frame(0.1); else m.view.render(d.scene.sim.state, 0.1, { mode: d.mode, time: performance.now() / 1000, light: 1 });
    m.view.resize(stage.clientWidth, stage.clientHeight, devicePixelRatio);
    m.view.setSafeArea(m.ui.safeArea());
    m.game.frame(1 / 60);
  }, [seconds, calm]);
  const spot = (t) => t.split(',').map(Number);
  let at = [+opt.w / 2, +opt.h / 2];
  const along = (pts) => {
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = len.at(-1);
    return { total, at(u) { const d = u * total; let i = 1; while (i < pts.length - 1 && len[i] < d) i++; const k = Math.min(1, (d - len[i - 1]) / (len[i] - len[i - 1] || 1)); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]; } };
  };
  const glide = async (to, speed = 1400) => { const L = along([at, to]); if (L.total > 1) await pass(Math.max(0.05, L.total / speed), (u) => P.mouse.move(...L.at(u))); at = to; };

  const say = () => P.evaluate(() => {
    const d = window.__merrow.game.debug, root = document.querySelector('#table > *') || [...document.querySelectorAll('#ui > .screen')].findLast((e) => !e.classList.contains('leaving'));
    const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const lines = [], run = [];
    const flush = () => { const t = run.splice(0).join('').replace(/\s+/g, ' ').trim(); if (t) lines.push(t); };
    const walk = (el) => {
      if (!shown(el) || el.matches?.('.sr, script, style, [aria-hidden=true]')) return;
      if (el.matches('button, a, input, select')) {
        flush();
        const b = el.getBoundingClientRect(), name = (el.getAttribute('aria-label') || el.innerText || el.labels?.[0]?.innerText || el.title || '').trim().replace(/\s+/g, ' ');
        lines.push(`[${name}]${el.disabled ? ' (not now)' : ''} at ${Math.round(b.left + b.width / 2)},${Math.round(b.top + b.height / 2)}`);
        return;
      }
      const inline = /^inline/.test(getComputedStyle(el).display);
      if (!inline) flush();
      for (const n of el.childNodes) if (n.nodeType === 3) run.push(n.data); else if (n.nodeType === 1) walk(n);
      if (!inline) flush(); else run.push(' ');
    };
    if (root) walk(root);
    flush();
    const slip = document.querySelector('.toast.up');
    if (slip) lines.push(`(passing remark) ${slip.textContent}`);
    return `on the screen: ${d.paused ? 'paused, ' : ''}${d.mode}${d.busy ? ' (changing)' : ''}\n${lines.join('\n')}`;
  });

  async function act({ words: [verb, ...rest], opt: o }) {
    const file = o.shot || (verb === 'look' ? rest[0] : null), long = +(o.for || 0);
    if (verb === 'click') {
      if (/^[\d.]+,[\d.]+$/.test(rest[0])) { await glide(spot(rest[0])); await P.mouse.down(); await pass(0.07); await P.mouse.up(); }
      else {
        const el = P.locator('#ui > .screen:not(.leaving), #table').locator('button, a, input, select, summary').filter({ hasText: rest[0] }).first();
        const target = (await el.count()) ? el : P.getByRole('button', { name: rest[0] }).first();
        await target.scrollIntoViewIfNeeded({ timeout: 3000 });
        const b = await target.boundingBox();
        at = [b.x + b.width / 2, b.y + b.height / 2];
        await P.mouse.move(...at); await P.mouse.down(); await P.mouse.up();
      }
      await pass(0.4);
      await P.waitForFunction(() => !window.__merrow.game.debug.busy || document.hidden, null, { timeout: 400 }).catch(() => {});
      for (let i = 0; i < 25 && (await P.evaluate(() => window.__merrow.game.debug.busy)); i++) { await P.clock.runFor(100); await P.waitForTimeout(20); }
      await pass(0.6);
    } else if (verb === 'draw') {
      const pts = rest.map(spot);
      await glide(pts[0]);
      await P.mouse.down();
      if (pts.length > 1) { const L = along(pts); await pass(Math.max(0.1, L.total / +o.speed), (u) => P.mouse.move(...L.at(u))); } else await pass(0.3);
      await P.mouse.up();
      at = pts.at(-1);
      await pass(0.1);
    } else if (verb === 'hold') { await glide(spot(rest[0])); await P.mouse.down(); await pass(long || 1); await P.mouse.up(); await pass(0.1); } else if (verb === 'aim') { await glide(spot(rest[0])); if (long) await pass(long); } else if (verb === 'wait') await pass(+rest[0] || 1);
    else if (verb === 'press') { await P.keyboard.press(rest[0]); await pass(0.4); } else if (verb !== 'look') return `unknown: ${verb}`;
    if (file) await P.screenshot({ path: file, timeout: 60000 });
    const trouble = s.problems.splice(0);
    return `${await say()}${file ? `\npicture: ${file}` : ''}${trouble.length ? `\nTHE PAGE COMPLAINED: ${[...new Set(trouble)].join(' | ').slice(0, 600)}` : ''}`;
  }

  const server = http.createServer((req, res) => {
    let t = '';
    req.on('data', (d) => { t += d; });
    req.on('end', async () => {
      const order = JSON.parse(t);
      if (order.words[0] === 'close') { res.end('closed'); server.close(); await s.close(); process.exit(0); }
      try { res.end(await act(order)); } catch (e) { res.statusCode = 500; res.end(`could not: ${e.message.split('\n')[0]}`); }
    });
  });
  server.listen(+opt.port, '127.0.0.1', () => console.log(`open at port ${opt.port}`));
}
