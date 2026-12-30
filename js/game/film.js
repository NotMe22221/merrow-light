// The night again, in about twenty seconds. The simulation gives the same night back for the same hand on the lamp, so nothing has to
// be filmed while it is played: a reel is only what the keeper did, step by step. Run again with the camera held still, everything
// that gave light leaves its trail behind it, as it does on the plate.
import { clamp, clamp01 } from '../core/math.js';

const PACE = 10;                 // this many times faster than it happened
const SHORTEST = 14, LONGEST = 22, HOLD = 3; // seconds of film, and of looking at the last frame
export const LEAST = 40;         // a night shorter than this is not worth a film
// What it slows down to look at, and how much.
const WORTH = { 'creature:surface': 1.6, 'creature:free': 3, 'creature:gate': 0.8, 'ship:sink': 0.9, midnight: 2.4, 'ghost:home': 1.4, 'ghost:appear': 0.6 };

export function createReel() {
  let steps = new Float64Array(4 * 4096), n = 0, time = 0;
  const moments = [];
  return {
    get time() { return time; },
    get length() { return n; },
    moments,
    add(dt, inp) {
      if (4 * n === steps.length) { const more = new Float64Array(steps.length * 2); more.set(steps); steps = more; }
      steps.set([dt, inp.aimX, inp.aimY, (inp.burn ? 1 : 0) | (inp.horn ? 2 : 0) | (inp.rocket ? 4 : 0) | (inp.idle ? 8 : 0)], 4 * n++);
      time += dt;
    },
    event(ev) { if (WORTH[ev.type] && moments.length < 12) moments.push([ev.t, WORTH[ev.type]]); },
    dt: (i) => steps[4 * i],
    input(i) {
      const k = 4 * i, f = steps[k + 3];
      return { aimX: steps[k + 1], aimY: steps[k + 2], burn: !!(f & 1), horn: !!(f & 2), rocket: !!(f & 4), idle: !!(f & 8) };
    },
  };
}

export const filmLength = (reel) => clamp(reel.time / PACE, SHORTEST, LONGEST);

// Film seconds to seconds of the night: an even pace, easing down around the moments worth seeing.
export function pacing(reel) {
  const long = filmLength(reel), n = Math.max(2, Math.ceil(reel.time)), sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    let slow = 1;
    for (const [t, much] of reel.moments) { const d = (((i + 0.5) / n) * reel.time - t - 1.5) / 5; slow += much * Math.exp(-d * d); }
    sum[i + 1] = sum[i] + slow;
  }
  return (at) => {
    const want = clamp01(at / long) * sum[n];
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m + 1] < want) lo = m + 1; else hi = m; }
    return ((lo + (want - sum[lo]) / (sum[lo + 1] - sum[lo])) / n) * reel.time;
  };
}

// Shows one film at a time over the stage. stage: the element that holds the sea canvas.
export function createCinema({ view, audio, stage, sea }) {
  let film = null;

  function open({ night, sim, reel, caption, copy = true }) {
    close();
    const trails = createTrails(night);
    trails.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:screen;pointer-events:none';
    stage.append(trails.canvas);
    film = { sim, reel, trails, caption, long: filmLength(reel), nightAt: pacing(reel), at: 0, i: 0, w: 0, h: 0, over: false, copy, copying: null, file: null };
  }

  // Returns true while there is more to show.
  function frame(dt) {
    const f = film, { sim, reel } = f;
    f.at += dt;
    const until = f.at >= f.long ? Infinity : f.nightAt(f.at), from = f.i;
    while (f.i < reel.length && sim.state.t + reel.dt(f.i) * 0.5 < until) { sim.step(reel.dt(f.i), reel.input(f.i)); f.i++; }
    for (const ev of sim.events.splice(0)) { f.trails.event(ev); view.event(ev); audio.event(ev); }
    audio.update(dt, sim.state);
    view.render(sim.state, dt, { mode: 'watch', time: f.at, film: true });
    if (stage.clientWidth !== f.w || stage.clientHeight !== f.h) { // the first frame, or a window that has changed shape: the lines have to start again
      f.w = stage.clientWidth;
      f.h = stage.clientHeight;
      f.trails.begin(view, f.w, f.h, window.devicePixelRatio || 1);
    } else if (f.i > from) f.trails.draw(sim.state, view);
    if (f.copy && !f.over) {
      try {
        f.copying ??= createCopy({ sea, trails: f.trails.canvas, caption: f.caption, sound: audio.stream?.() });
        f.copy = !!f.copying?.frame(Math.min(1, f.at));
      } catch (e) { // it can still be seen, only not kept
        console.warn('film', e);
        f.copy = false;
      }
    }
    if (f.at < f.long + HOLD) return true;
    if (!f.over) { f.over = true; f.file = f.copying ? f.copying.finish() : Promise.resolve(null); }
    return false;
  }

  function close() {
    if (!film) return;
    if (!film.over) film.copying?.finish();
    film.trails.canvas.remove();
    film = null;
  }

  return {
    open, frame, close,
    get seconds() { return film ? film.long + HOLD : 0; },
    // Once it is over: a promise of { data, ext }, or of null where the browser cannot make a file of it.
    file: () => film?.file?.then((data) => data && { data, ext: film.copying.ext }) ?? Promise.resolve(null),
  };
}

// ---- trails ----------------------------------------------------------------------------------------
// One sheet over the picture that nothing is ever wiped from. The camera does not move while a film runs, so a line once drawn can
// stay where it is.
function createTrails(night) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  const last = new Map(), strokes = new Map(), LEAP = 40; // units from one frame to the next: it did not come that way
  let k = 1, rocks = [];

  // Tall rock hides what passes behind it. Each stack is a box on the screen with a depth: the nearer a thing is, the larger its scale.
  const outline = (view) => (night.hazards || []).filter((h) => h.kind === 'stack').flatMap((h) => h.at.map(([x, y, r, tall]) => {
    const foot = view.project(x, y, 0), top = view.project(x, y, (tall || 12) * 0.96);
    return { x0: foot.x - r * foot.scale * 0.8, x1: foot.x + r * foot.scale * 0.8, y0: top.y, y1: foot.y, lean: top.x - foot.x, scale: foot.scale };
  }));
  const hidden = (p) => rocks.some((o) => {
    if (p.scale >= o.scale || p.y < o.y0 || p.y > o.y1) return false;
    const shift = o.lean * ((o.y1 - p.y) / (o.y1 - o.y0));
    return p.x > o.x0 + shift && p.x < o.x1 + shift;
  });
  const mark = (p, at) => Object.assign(p, { at: [at.x, at.y] });
  const leapt = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) > LEAP;
  const line = (a, b, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width * k;
    g.beginPath();
    g.moveTo(a.x * k, a.y * k);
    g.lineTo(b.x * k, b.y * k);
    g.stroke();
  };

  return {
    canvas,
    // Once the camera has taken its place.
    begin(view, w, h, dpr) {
      k = Math.min(2, dpr);
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'butt';
      g.lineJoin = 'round';
      rocks = outline(view);
      last.clear();
      strokes.clear();
    },
    event(ev) {
      if (ev.type === 'stroke:start') strokes.set(ev.id, { pts: [[ev.x, ev.y]], done: false });
      else if (ev.type === 'stroke:point') strokes.get(ev.id)?.pts.push([ev.x, ev.y]);
      else if (ev.type === 'stroke:end' && strokes.has(ev.id)) strokes.get(ev.id).done = true;
      else if (ev.type === 'ghost:again') last.delete(ev.id);
      else if (ev.type === 'creature:scrape') last.delete('merrow');
    },
    draw(state, view) {
      // What the keeper painted: laid down once each stroke is finished, in one piece, so that it never beads.
      for (const [id, K] of strokes) {
        if (!K.done) continue;
        strokes.delete(id);
        if (K.pts.length < 3) continue;
        const pts = K.pts.map(([x, y]) => view.project(x, y, 0)), scale = pts[pts.length >> 1].scale;
        for (const [wide, a] of [[7.5, 0.05], [4.2, 0.07], [1.5, 0.1]]) {
          g.strokeStyle = `rgba(150,240,208,${a})`;
          g.lineWidth = wide * scale * k;
          g.beginPath();
          pts.forEach((p, i) => (i ? g.lineTo(p.x * k, p.y * k) : g.moveTo(p.x * k, p.y * k)));
          g.stroke();
        }
      }
      for (const s of state.ships) {
        const was = last.get(s.id);
        if (s.dark || s.mode === 'gone' || s.sink > 0.5 || s.fade < 0.15) { last.delete(s.id); continue; }
        const p = mark(view.project(s.x, s.y, s.mast * (1 - 0.8 * (s.sink || 0))), s);
        p.hid = hidden(p);
        last.set(s.id, p);
        if (!was || p.hid || was.hid || leapt(was, p)) continue;
        const a = 0.62 * Math.min(1, s.fade), fat = Math.max(1, 0.2 * p.scale);
        if (s.ghost) { line(was, p, fat * 1.2, `rgba(150,205,190,${0.3 * a})`); continue; } // the plate saw her even where the light did not fall
        line(was, p, fat * 3.6, `rgba(255,150,70,${0.16 * a})`);
        line(was, p, fat, `rgba(255,214,150,${a})`);
      }
      const c = state.creature;
      if (c && c.depth < 0.5) {
        const p = mark(view.project(c.x, c.y, 0), c), was = last.get('merrow');
        last.set('merrow', p);
        if (was && !leapt(was, p)) for (const [wide, a] of [[5, 0.05], [2, 0.07]]) line(was, p, wide * p.scale, `rgba(140,230,200,${a * (1 - c.depth)})`);
      } else last.delete('merrow');
    },
  };
}

// ---- keeping it ------------------------------------------------------------------------------------
const TYPES = ['video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const filmType = () => (globalThis.MediaRecorder && globalThis.HTMLCanvasElement?.prototype.captureStream && TYPES.find((t) => MediaRecorder.isTypeSupported(t))) || null;

// Copies the picture, the trails and the caption together as they are shown, and makes a file of them.
function createCopy({ sea, trails, caption, sound }) {
  const type = filmType();
  if (!type) return null;
  const fit = Math.min(1, 1920 / Math.max(sea.width, sea.height)), even = (v) => 2 * Math.round((v * fit) / 2);
  const out = document.createElement('canvas'), w = (out.width = even(sea.width)), h = (out.height = even(sea.height));
  const g = out.getContext('2d', { alpha: false });
  const stream = out.captureStream(30);
  for (const track of sound?.getAudioTracks?.() || []) stream.addTrack(track);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 7e6 }), parts = [];
  let state = 'new', whole = null; // new, running, ending, over; whole: whoever waits for the file
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  // A recorder may also give up by itself half-way. Half a film is not worth keeping.
  rec.onstop = rec.onerror = () => {
    const good = state === 'ending' && parts.length;
    state = 'over';
    document.removeEventListener('visibilitychange', wait);
    for (const t of stream.getVideoTracks()) t.stop();
    whole?.(good ? new Blob(parts, { type }) : null);
  };
  // Nothing moves in a tab nobody is looking at, and the film should not have a hole in it.
  const wait = () => { if (document.hidden && rec.state === 'recording') rec.pause(); else if (!document.hidden && rec.state === 'paused') rec.resume(); };
  document.addEventListener('visibilitychange', wait);
  return {
    ext: type.includes('mp4') ? 'mp4' : 'webm',
    // Straight after the picture was drawn: a WebGL canvas forgets it by the next task. Says whether it is still recording.
    frame(shown) {
      if (state === 'over') return false;
      g.globalCompositeOperation = 'source-over';
      g.drawImage(sea, 0, 0, w, h);
      g.globalCompositeOperation = 'screen';
      g.drawImage(trails, 0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      letter(g, w, h, caption, shown);
      if (state === 'new') { rec.start(1000); state = 'running'; }
      return true;
    },
    finish: () => new Promise((done) => {
      whole = done;
      if (state !== 'running' || rec.state === 'inactive') return rec.onstop();
      state = 'ending';
      rec.stop();
    }),
  };
}

// Written on the film itself, for wherever it ends up: what night it was and how it went, and the name of the light.
function letter(g, w, h, { title, line }, shown) {
  const u = Math.min(w / 1280, h / 720) * 1.05, x = 44 * u, y = h - 44 * u;
  g.save();
  g.globalAlpha = shown;
  g.shadowColor = 'rgba(2,14,15,.8)';
  g.shadowBlur = 10 * u;
  g.fillStyle = '#ece9dd';
  g.textBaseline = 'alphabetic';
  g.font = `${44 * u}px "La Belle Aurore", cursive`;
  g.fillText(title, x, y - 28 * u, w * 0.62);
  g.font = `500 ${17 * u}px Besley, Georgia, serif`;
  g.fillText(line, x, y, w * 0.62);
  g.textAlign = 'right';
  g.font = `700 ${21 * u}px Besley, Georgia, serif`;
  g.fillText('Merrow Light', w - x, y, w * 0.3);
  g.restore();
}
