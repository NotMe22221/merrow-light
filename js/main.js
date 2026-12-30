// Boot: load the parts, start the clock, hand over to the game.
const bootLine = (text) => { const el = document.getElementById('boot-line'); if (el) el.textContent = text; };
const stage = document.getElementById('stage');
const canvas = document.getElementById('sea');

function fail(text) {
  const boot = document.getElementById('boot');
  if (boot) { boot.hidden = false; boot.classList.remove('gone'); }
  bootLine(text);
  window.__ready = 'failed';
}

async function boot() {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) return fail('This page draws the sea with WebGL 2, and this browser does not offer it. A current Chrome, Edge, Firefox or Safari will.');
  probe.getExtension('WEBGL_lose_context')?.loseContext();

  bootLine('Trimming the wick.');
  const [{ createView }, { createSim }, { createBot }, { createAudio }, { createUI }, nights, endless, { createInput }, { createStore }, { createHost }, { createCinema }, { createGame }] = await Promise.all([
    import('./render/view.js'), import('./sim/sim.js'), import('./sim/bot.js'), import('./audio/audio.js'), import('./ui/ui.js'),
    import('./content/nights.js'), import('./content/endless.js'), import('./game/input.js'), import('./game/save.js'), import('./game/host.js'), import('./game/film.js'), import('./game/flow.js'),
  ]);

  bootLine('Lighting the lamp.');
  const store = createStore();
  const calm = store.settings.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = createView(canvas, { quality: store.settings.quality, reducedMotion: calm, calmFlashes: store.settings.calmFlashes || calm });
  const audio = quiet(createAudio());
  const host = createHost();

  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // What the scene is changed behind: a curtain over everything, or a cloud that only darkens the sea and leaves the page alone.
  let first = true;
  const cover = (id, ms) => {
    const el = document.getElementById(id);
    let down = 0;
    return async (fn) => {
      down++;
      if (!first) { el.classList.add('on'); await wait(ms); }
      first = false;
      try {
        fn();
        await nextFrame(); await nextFrame(); // let the new chart draw once before it is seen
      } finally { if (--down === 0) el.classList.remove('on'); }
    };
  };
  const curtain = cover('curtain', 460), cloud = cover('cloud', 1300);
  const fade = (fn, soft) => (soft ? cloud : curtain)(fn);

  // The chart table is its own small program: fetched the first time somebody sits down at it.
  let desk = null, seat = {};
  const table = {
    async fetch() {
      if (desk) return;
      const { createTable } = await import('./table/table.js');
      desk ??= createTable(document.getElementById('table'), { onPlay: (night) => seat.onPlay(night), onClose: () => seat.onClose(), onSound: (name) => audio.ui(name), library: host.library });
    },
    open({ kept, onPlay, onClose }) { seat = { onPlay, onClose }; desk.open({ kept }); },
    close() { desk?.close(); },
  };

  await Promise.race([Promise.resolve(view.ready?.()).catch(() => {}), wait(8000)]); // every shader built now, so that nothing stops the sea later

  const cinema = createCinema({ view, audio, stage, sea: canvas });

  let game;
  const input = createInput(stage, { getView: () => view, onPause: () => game.pause(), onResume: () => game.resume(), isLive: () => game?.isLive(), latched: () => store.settings.latch });
  const hooks = new Proxy({}, { get: (_, k) => (...a) => { audio.unlock(); return game.hooks[k]?.(...a); } });
  const ui = createUI(document.getElementById('ui'), hooks);
  game = createGame({
    view, ui, audio, store, input, fade, createSim, createBot, host, table, cinema,
    content: { NIGHTS: nights.NIGHTS, TITLE_NIGHT: nights.TITLE_NIGHT, makeEndless: endless.makeEndless },
  });
  game.applySetting();

  const resize = () => {
    view.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    view.setSafeArea(ui.safeArea());
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  // Sound may only start from a gesture.
  for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, () => audio.unlock(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { game.pause(); audio.suspend(); } else { audio.resume(); store.look(); }
  });

  const hot = window.claude?.hot;
  let back = null;
  try { hot?.snapshot?.(() => game.snapshot()); back = hot?.data ?? null; } catch { /* not in the viewer */ }
  if (back?.at === 'campaign' && store.save && !store.save.finished) await game.debug.start('continue');
  else await game.toTitle();
  store.connect(() => game.refreshTitle());

  // In tests the clock is driven by hand (window.__merrow.step); otherwise by the display.
  const manual = location.hash === '#test';
  let last = performance.now(), broke = 0;
  const tick = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    try { game.frame(dt); broke = 0; } catch (e) {
      console.error(e);
      if (++broke > 30) return fail('Something in the lamp has broken. Reload the page to light it again; your log is safe.');
    }
    requestAnimationFrame(tick);
  };
  if (manual) window.__merrow = { game, view, ui, audio, input, store, step(seconds, dt = 1 / 60) { for (let t = 0; t < seconds - 1e-9; t += dt) game.frame(dt); } };
  else requestAnimationFrame(tick);

  const bootEl = document.getElementById('boot');
  bootEl.classList.add('gone');
  setTimeout(() => { bootEl.hidden = true; }, 900); // kept, in case there is bad news to tell
  window.__ready = true;
}

// Sound must never stop the game: every call is allowed to fail.
function quiet(audio) {
  return new Proxy(audio, {
    get(target, k) {
      const v = target[k];
      if (typeof v !== 'function') return v;
      return (...args) => {
        try { const r = v.apply(target, args); if (r?.catch) r.catch((e) => console.warn('audio', k, e)); return r; } catch (e) { console.warn('audio', k, e); }
      };
    },
  });
}

window.__ready = false;
boot().catch((e) => { console.error(e); fail('The page could not finish loading. Reload to try again.'); });
