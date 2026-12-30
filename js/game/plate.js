// The camera on the gallery rail. Its shutter stays open all night, so each dawn there is one glass plate:
// star trails, surf turned to mist, every stroke the keeper painted, every lantern that went by.
// Also, if you look, one or two things the keeper did not put there.
//
// createPlateRecorder(night) collects a night and packs it small enough for the save.
// drawPlate(canvas, plate, night, field, opts) develops it. Plain canvas 2D, deterministic from the plate.
import { rng, clamp01, lerp, smoothstep, noise2, TAU } from '../core/math.js';
import { bendDrop } from '../core/bend.js';
import { hazardDist, TALL } from '../core/field.js';

const Q = 2; // half-unit precision is plenty for a photograph

// ---- recording -----------------------------------------------------------------------------------
function simplify(pts, tol) { // Ramer-Douglas-Peucker on [x, y] pairs
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    let worst = tol, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = L > 0.01 ? Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L : Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
      if (d > worst) { worst = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const pack = (pts, tol) => { // [x0, y0, dx, dy, ...] in half units
  const out = [];
  let px = 0, py = 0;
  for (const [x, y] of simplify(pts, tol)) { const qx = Math.round(x * Q), qy = Math.round(y * Q); out.push(qx - px, qy - py); px = qx; py = qy; }
  return out;
};
const unpack = (a) => {
  const pts = [];
  let x = 0, y = 0;
  for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; pts.push([x / Q, y / Q]); }
  return pts;
};

const LEAP = 25; // units in half a second: nothing swims so far. It went out in one place and came up in another
export function createPlateRecorder(night) {
  const strokes = new Map(), ships = new Map(), creature = [], flashes = [], rockets = [], fireworks = [];
  let next = 0;
  // A way over the glass, in as many pieces as it was seen in.
  const trace = (runs, x, y) => {
    const run = runs[runs.length - 1], was = run?.[run.length - 1];
    if (was && Math.hypot(x - was[0], y - was[1]) < LEAP) run.push([x, y]); else runs.push([[x, y]]);
  };
  return {
    event(ev) {
      if (ev.type === 'stroke:start') strokes.set(ev.id, [[ev.x, ev.y]]);
      else if (ev.type === 'stroke:point') strokes.get(ev.id)?.push([ev.x, ev.y]);
      else if (ev.type === 'lightning' && flashes.length < 9) flashes.push([ev.x, ev.y]);
      else if (ev.type === 'rocket' && rockets.length < 4) rockets.push([ev.x, ev.y]);
      else if (ev.type === 'firework' && fireworks.length < 26) fireworks.push([ev.x, ev.y]);
      else if (ev.type === 'ship:sink' && ships.has(ev.id)) ships.get(ev.id).lost = true;
    },
    sample(state) {
      if (state.t < next) return;
      next = state.t + 0.5;
      for (const s of state.ships) {
        if (s.dark) continue; // no lantern, no line
        if (!ships.has(s.id)) ships.set(s.id, { runs: [], lost: false, ghost: !!s.ghost });
        trace(ships.get(s.id).runs, s.x, s.y);
      }
      if (state.creature) trace(creature, state.creature.x, state.creature.y);
    },
    finish() {
      return {
        v: 1, n: night.id, seed: night.seed || 1, look: night.look,
        s: [...strokes.values()].filter((p) => p.length > 1).map((p) => pack(p, 0.5)),
        l: [...ships.values()].flatMap((h) => h.runs.map((pts, i) => ({ p: pack(pts, 0.6), x: h.lost && i === h.runs.length - 1 ? 1 : 0, g: h.ghost ? 1 : 0 }))).filter((l) => l.p.length > 2),
        c: creature.filter((run) => run.length > 1).map((run) => pack(run, 1)),
        f: flashes.flat().map(Math.round), r: rockets.flat().map(Math.round), w: fireworks.flat().map(Math.round),
      };
    },
  };
}

// ---- developing ------------------------------------------------------------------------------------
// The mark that is in every early plate, and never in the same place twice: something long that lay still in the water for an
// hour or two. Paler than the dark sea, darker than the lit sea, so it passes for a flaw in the glass until you know.
function restingMark(n, field) {
  const r = rng(900 + n * 7);
  let best = null, room = -1e9;
  for (let i = 0; i < 40; i++) { // open water, well up the chart
    const x = r.range(-50, 50), y = r.range(52, 138), a = r.range(0.7, 2.4) * r.sign(), dx = Math.sin(a), dy = Math.cos(a);
    let clear = 1e9;
    for (const q of [-40, -20, 0, 20, 40]) clear = Math.min(clear, field.nearest(x + dx * q, y + dy * q).d);
    if (clear > room) { room = clear; best = [x, y, dx, dy, r.range(0, TAU), r.range(6, 8.5)]; }
  }
  const [x, y, dx, dy, ph, amp] = best, pts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90, q = lerp(-44, 44, t), w = Math.sin(ph + q * 0.125) * amp * (0.35 + 0.65 * t); // still at the head, loose at the tail
    const body = 4.4 * Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.02) ** 0.62) + (t < 0.09 ? 0.9 * Math.sin((t / 0.09) * Math.PI) : 0);
    pts.push([x + dx * q - dy * w, y + dy * q + dx * w, Math.max(0.35, body)]);
  }
  return pts;
}
// The hand lamp in the boat: out from the landing, through the reef, north. It is on the first plate and on the last.
export function handLampLine(field) {
  const pts = [[13, 13]];
  let x = 13, y = 13;
  const solid = (h) => h.kind !== 'shoal' && h.kind !== 'rock';
  for (let i = 0; i < 150 && y < 232; i++) { // rows north, leaning away from whatever is near
    let vx = (4 - x) * 0.006 + noise2(i * 0.09, 4, 8) * 0.22, vy = 1;
    for (const a of [-0.5, 0, 0.5]) {
      const px = x + Math.sin(a) * 13, py = y + Math.cos(a) * 13;
      const { d, hazard } = field.nearest(px, py, solid);
      if (hazard && d < 9) { const g = field.normal(hazard, px, py); const k = (9 - d) / 9; vx += g.x * k * 1.5; vy += g.y * k * 0.7; }
    }
    vy = Math.max(vy, 0.25);
    const m = Math.hypot(vx, vy);
    x += (vx / m) * 1.7; y += (vy / m) * 1.7;
    pts.push([x, y]);
  }
  return pts;
}

export function drawPlate(canvas, plate, night, field, { width = 900, dpr = 1, caption = '', font = '"La Belle Aurore", cursive' } = {}) {
  const W = Math.round(width * dpr), H = Math.round((width * dpr) / 1.42);
  canvas.width = W; canvas.height = H;
  const out = canvas.getContext('2d');
  const r = rng(plate.seed * 31 + plate.n);
  const w = night.weather || {};
  const u = W / 900; // everything below is laid out for a 900 wide plate

  // A plain pinhole looking north from above the rail, on the same rounded sea as the game.
  const cam = { y: -66, h: 84, pitch: 0.475, f: H / (2 * Math.tan(0.43)) };
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const project = (x, y, h = 0) => {
    const dy = y - cam.y, dz = h - bendDrop(x, y) - cam.h;
    const depth = dy * cp - dz * sp, up = dz * cp + dy * sp;
    const k = cam.f / Math.max(depth, 1);
    return [W / 2 + x * k, H * 0.5 - up * k, k];
  };
  const skyline = new Float32Array(W + 1).fill(H);
  for (let y = 240; y < 820; y += 14) {
    const reach = (W / 2) / project(0, y)[2] * 1.15;
    let last = null;
    for (let i = -24; i <= 24; i++) {
      const [x, sy] = project((i / 24) * reach, y);
      if (last) for (let q = Math.max(0, Math.ceil(last[0])); q <= Math.min(W, x); q++) skyline[q] = Math.min(skyline[q], lerp(last[1], sy, (q - last[0]) / (x - last[0] || 1)));
      last = [x, sy];
    }
  }
  const horizon = skyline[W >> 1], low = Math.max(skyline[0], skyline[W]);

  const cloud = clamp01((w.fog || 0) * 1.1 + (w.rain || 0) * 0.9 + (plate.look === 'storm' ? 0.7 : 0) + (plate.look === 'overcast' ? 0.35 : 0));
  const moonlight = (w.moon || 0) * (1 - cloud);

  // --- light gathers on its own sheet, additively, and is developed with a film curve at the end
  const sheet = document.createElement('canvas');
  sheet.width = W; sheet.height = H;
  const g = sheet.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const lum = (a) => `rgba(255,255,255,${Math.min(1, a)})`;

  // Sky: twelve hours of stars turning about a pole just out of frame.
  g.save();
  g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0);
  for (let x = W; x >= 0; x -= 6) g.lineTo(x, skyline[x]);
  g.closePath(); g.clip();
  const px = W * 0.57, py = -H * 0.1;
  const trails = Math.round(520 * (1 - cloud) ** 1.7);
  for (let i = 0; i < trails; i++) {
    const rad = (24 + 860 * Math.sqrt(r())) * u, a0 = r() * TAU, len = r.range(1.05, 1.2), m = r() ** 4;
    g.strokeStyle = lum((0.03 + 0.4 * m) * (1 - 0.4 * moonlight)); g.lineWidth = (0.55 + 0.9 * m) * u;
    g.beginPath(); g.arc(px, py, rad, a0, a0 + len); g.stroke();
  }
  if (w.aurora > 0.2) { // curtains, smeared by the hours: drawn tiny and stretched, so that they melt into each other
    const t = document.createElement('canvas'); t.width = 48; t.height = 24;
    const tg = t.getContext('2d'), im = tg.createImageData(48, 24);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 48; x++) {
      const v = y / 23, top = 0.25 + 0.3 * noise2(x * 0.16, 3, plate.seed), fold = 0.55 + 0.45 * noise2(x * 0.33 + v * 1.2, 9, plate.seed);
      im.data[(y * 48 + x) * 4 + 3] = 255 * 0.42 * w.aurora * fold * smoothstep(top, 0.72, v) * (1 - 0.75 * smoothstep(0.7, 1, v));
      im.data.fill(255, (y * 48 + x) * 4, (y * 48 + x) * 4 + 3);
    }
    tg.putImageData(im, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.drawImage(t, 0, 0, W, low + 8 * u);
  }
  for (let i = 0; i < plate.f.length; i += 2) { // every stroke of lightning, all at once
    let x = W / 2 + plate.f[i] * 3.6 * u, y = 0;
    const seg = [];
    while (y < low) { seg.push([x, y]); y += r.range(7, 24) * u; x += r.range(-17, 17) * u; }
    for (const [lw, a] of [[26, 0.03], [10, 0.07], [4, 0.18], [1.4, 0.9]]) line(seg, lw, a);
    const at = r.int(2, Math.max(2, seg.length - 4)), side = r.sign();
    let bx = seg[at][0], by = seg[at][1];
    const branch = [[bx, by]];
    for (let j = 0; j < 7; j++) { bx += side * r.range(4, 20) * u; by += r.range(3, 16) * u; branch.push([bx, by]); }
    line(branch, 1, 0.5); line(branch, 5, 0.08);
  }
  g.restore();

  function line(seg, lw, a) { g.strokeStyle = lum(a); g.lineWidth = lw * u; g.beginPath(); seg.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }

  // Rockets and fireworks leave their whole flight behind.
  for (let i = 0; i < plate.w.length; i += 2) {
    const [bx, by, k] = project(plate.w[i], plate.w[i + 1]), cy = by - (60 + r() * 120) * u, n = r.int(18, 28), R = r.range(16, 40) * u * Math.min(1.3, k / (3 * u));
    g.strokeStyle = lum(0.3); g.lineWidth = 0.9 * u; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + r.range(-8, 8) * u, (by + cy) / 2, bx, cy); g.stroke();
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + r() * 0.2, q = R * r.range(0.7, 1.05), c = Math.cos(a), t = Math.sin(a);
      g.strokeStyle = lum(r.range(0.25, 0.7)); g.lineWidth = r.range(0.6, 1.3) * u;
      g.beginPath(); g.moveTo(bx + c * q * 0.12, cy + t * q * 0.12); g.quadraticCurveTo(bx + c * q * 0.7, cy + t * q * 0.7, bx + c * q, cy + t * q + q * 0.28); g.stroke();
    }
  }
  for (let i = 0; i < plate.r.length; i += 2) {
    const [bx, by] = project(plate.r[i], plate.r[i + 1]);
    for (const [lw, a] of [[22, 0.03], [8, 0.08], [1.8, 0.8]]) { g.strokeStyle = lum(a); g.lineWidth = lw * u; g.beginPath(); g.moveTo(W / 2, H); g.quadraticCurveTo(bx * 0.6 + W * 0.2, by - 260 * u, bx, by - 150 * u); g.quadraticCurveTo(bx + 5 * u, by - 90 * u, bx + 2 * u, by - 30 * u); g.stroke(); }
  }

  // --- on the water
  g.save();
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 6) g.lineTo(x, skyline[x]);
  g.lineTo(W, H); g.closePath(); g.clip();
  const fan = g.createRadialGradient(W / 2, H * 1.08, 0, W / 2, H * 1.08, H * 0.95); // the beam's own haze, swung about all night
  fan.addColorStop(0, lum(0.2)); fan.addColorStop(0.5, lum(0.05)); fan.addColorStop(1, lum(0));
  g.fillStyle = fan; g.fillRect(0, 0, W, H);

  // Soft light laid along a path, its width in world units, so that it narrows with distance.
  const brush = document.createElement('canvas'); brush.width = brush.height = 64;
  { const bg = brush.getContext('2d'), gr = bg.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, lum(Math.exp(-((i / 8) ** 2) * 4.2) * (1 - (i / 8) ** 6))); bg.fillStyle = gr; bg.fillRect(0, 0, 64, 64); }
  const band = (pts, half, strength) => {
    const p = smooth(pts), gap = Math.max(0.5, half * 0.42); // close enough together that the stamps melt into one line
    g.globalAlpha = Math.min(1, (strength * 1.5 * gap) / half);
    let to = 0;
    p.forEach(([x, y], i) => {
      const [wx, wy] = p[i - 1] || [x, y], d = Math.hypot(x - wx, y - wy);
      for (; to <= d; to += gap) {
        const [sx, sy, k] = project(lerp(wx, x, d ? to / d : 0), lerp(wy, y, d ? to / d : 0)), a = half * 1.5 * k;
        if (sx > -a && sx < W + a) g.drawImage(brush, sx - a, sy - a * 0.5, a * 2, a);
      }
      to -= d;
    });
    g.globalAlpha = 1;
  };
  // A lantern: a thin line that shakes with the swell.
  const thread = (pts, half, alpha, sway) => {
    const p = smooth(pts).map(([x, y], i) => { const q = project(x, y, 1.6); q[1] += (Math.sin(i * 1.3 + x) + 0.6 * Math.sin(i * 0.47)) * sway * q[2]; return q; });
    for (const [f, a] of [[5, 0.05], [2.2, 0.13], [1, 0.7]]) for (let i = 1; i < p.length; i += 6) { // in short runs, so that width follows distance without beading
      const seg = p.slice(i - 1, i + 6);
      g.strokeStyle = lum(a * alpha); g.lineWidth = Math.max(0.55 * u, 2 * half * f * seg[0][2]); g.lineCap = 'butt';
      g.beginPath(); seg.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    }
    g.lineCap = 'round';
  };

  // Something long and slow, under everything else: where it went, on the nights it came; otherwise where it lay.
  for (const run of typeof plate.c[0] === 'number' ? [plate.c] : plate.c) { const p = unpack(run), a = plate.n === 12 ? 0.34 : 0.1; band(p, plate.n >= 8 ? 5.5 : 4.5, a); band(p, 1.3, a * 0.5); }
  let mark = null;
  if (!plate.c.length && plate.n >= 1 && plate.n <= 11) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const mg = c.getContext('2d', { willReadFrequently: true });
    mg.globalAlpha = 0.34;
    for (const [x, y, h] of restingMark(plate.n, field)) { const [sx, sy, k] = project(x, y), q = h * 1.7 * k; mg.drawImage(brush, sx - q, sy - q * 0.55, q * 2, q * 1.1); }
    mark = mg.getImageData(0, 0, W, H).data;
  }

  // Surf at every shoreline, become mist.
  for (const hz of field.hazards) {
    if (hz.kind === 'shoal' || hz.kind === 'rock') continue;
    const step = Math.max(1.5, hz.bound / 15);
    for (let y = hz.cy - hz.bound; y <= hz.cy + hz.bound; y += step) for (let x = hz.cx - hz.bound; x <= hz.cx + hz.bound; x += step) {
      const d = Math.abs(hazardDist(hz, x, y));
      if (d > 3.4 || Math.abs(x) > 130) continue;
      const [sx, sy, k] = project(x + r.range(-1, 1), y + r.range(-1, 1));
      if (sy > H + 30 || sx < -40 || sx > W + 40) continue;
      g.fillStyle = lum(0.02 * (1 - d / 3.5) * (0.7 + (w.sea || 0)));
      g.beginPath(); g.ellipse(sx, sy, 5.6 * k, 2 * k, 0, 0, TAU); g.fill();
    }
  }
  for (const s of plate.s) { const pts = unpack(s); band(pts, 5.8, 0.3); band(pts, 2, 0.12); }
  if (plate.n === 1 || plate.n === 12) thread(handLampLine(field), 0.2, 0.75, 0.2);
  for (const l of plate.l) {
    const pts = unpack(l.p);
    if (l.g) band(pts, 2.4, 0.3); else thread(pts, 0.16, 0.62, 0.13);
    if (l.x) { const [x, y, k] = project(...pts[pts.length - 1]), s = g.createRadialGradient(x, y, 0, x, y, 9 * k); s.addColorStop(0, lum(0.8)); s.addColorStop(0.2, lum(0.22)); s.addColorStop(1, lum(0)); g.save(); g.translate(0, y); g.scale(1, 0.6); g.translate(0, -y); g.fillStyle = s; g.fillRect(x - 9 * k, y - 9 * k, 18 * k, 18 * k); g.restore(); }
  }
  g.restore();

  // --- develop: light through a film curve, on top of the plate's own tone, with the grain of the water in it
  const img = g.getImageData(0, 0, W, H), D = img.data;
  const g0 = 1.0 + 0.5 * moonlight;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, sea = y > skyline[x];
    let base, tex = 1;
    if (sea) {
      const d = (y - skyline[x]) / (H - horizon);
      const sw = noise2((x / u) * (0.012 + 0.02 * (1 - d)), (y / u) * (0.1 + 0.5 * (1 - d) ** 3), plate.seed), fine = noise2((x / u) * 0.07, (y / u) * (0.5 + 0.6 * (1 - d)), 7);
      tex = 1 + 0.17 * sw + 0.15 * fine;
      base = (0.055 + 0.19 * Math.exp(-d * 7) + 0.035 * Math.exp(-d * 1.6)) * g0 * (1 + 0.24 * sw + 0.12 * fine);
    } else {
      const d = y / skyline[x];
      base = lerp(0.075, cloud > 0.5 ? 0.33 : 0.25, d ** 2.6) * (0.85 + 0.35 * moonlight) * (1 + 0.1 * cloud * noise2(x / u * 0.008, y / u * 0.02, 11));
    }
    const light = (D[i] / 255) * tex;
    let v = 1 - Math.exp(-(base * 1.05 + light * 2.3));
    if (mark && sea) v = lerp(v, 0.5, (mark[i + 3] / 255) * 0.62);
    const grain = (hash(x, y) - 0.5) * 0.045 * (1 - v * 0.6);
    const t = clamp01(v + grain);
    D[i] = 9 + 233 * t ** 1.02; D[i + 1] = 12 + 226 * t; D[i + 2] = 12 + 208 * t ** 1.04;
  }
  out.putImageData(img, 0, 0);

  // --- rocks and coast, black against all that light: far ones first, and paler
  const tone = (b) => { const v = Math.round(lerp(9, 62, clamp01((b.y - 60) / 260) * (0.4 + 0.6 * cloud))); return `rgb(${v},${v + 3},${v + 2})`; };
  const moor = field.hazards.filter((h) => h.kind === 'land').flatMap((h) => h.blobs);
  const ground = (x, y) => { // rounded shoulders, a broken top, a shore that is not a circle
    let h = 0;
    for (const b of moor) {
      const t = 1 - Math.hypot(x - b.x, y - b.y) / (b.r * (1 + 0.07 * noise2(x * 0.16, y * 0.16, 21)));
      if (t > 0) { const v = b.h * 0.72 * smoothstep(0, 0.42, t) ** 0.8; h = Math.max(h, v) + 0.18 * Math.min(h, v); }
    }
    return h > 0 ? h * (0.86 + 0.2 * noise2(x * 0.085, y * 0.085, 5) + 0.07 * noise2(x * 0.5, y * 0.5, 6)) : 0;
  };
  // Where the land begins on one line of latitude: outward from x, or back toward it if x is already in the water.
  const shore = (x, dir, y) => {
    const dry = ground(x, y) > 0, step = (dry ? dir : -dir) * 0.8;
    let a = x, b = x;
    for (let i = 0; i < 12; i++) {
      b = a + step;
      if (ground(b, y) > 0 !== dry) break;
      a = b;
      if (i === 11) return x;
    }
    for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (ground(m, y) > 0 === dry) a = m; else b = m; }
    return (a + b) / 2;
  };
  const slices = (y1, y0) => {
    for (let y = y1; y > y0; y -= 1.6) {
      let run = null;
      const flush = (side) => {
        if (run && run.length > 1) {
          const near = y - 1.8, a = run[0][0], b = run[run.length - 1][0];
          out.beginPath();
          out.moveTo(...project(shore(a, -side, y), y, 0));
          for (const [x, h] of run) { const q = project(x, y, h); out.lineTo(q[0], q[1]); }
          for (const [x, line] of [[shore(b, side, y), y], [shore(b, side, near), near], [shore(a, -side, near), near]]) { const q = project(x, line, 0); out.lineTo(q[0], q[1]); }
          out.closePath();
          out.fill();
        }
        run = null;
      };
      out.fillStyle = tone({ y });
      for (const side of [-1, 1]) { for (let x = 34; x <= 172; x += 1.4) { const h = ground(x * side, y); if (h > 0) (run ||= []).push([x * side, h]); else flush(side); } flush(side); }
    }
  };
  const tall = field.hazards.filter((h) => TALL[h.kind] && h.kind !== 'rock' && h.kind !== 'land').flatMap((h) => h.blobs.map((b) => ({ ...b, kind: h.kind }))).sort((a, b) => b.y - a.y);
  let done = 300;
  for (const b of tall) {
    const [x, y, k] = project(b.x, b.y), hw = b.r * k;
    if (x + hw < -20 || x - hw > W + 20) continue;
    if (moor.length) { slices(done, b.y); done = b.y; }
    out.fillStyle = tone(b);
    out.beginPath();
    { // a stack: ledges up one side, a slant top, a sheer drop
      const lean = 0.12 * noise2(b.x, b.y, 3), side = noise2(b.y, b.x, 4) > 0 ? 1 : -1, hh = b.h * k, P = [];
      for (let i = 0; i <= 9; i++) { const t = i / 9; P.push([-1 + 0.62 * t ** 0.8 + (i % 2 ? 0.07 : 0) + 0.05 * noise2(i, b.x, 8), t]); }
      P.push([-0.18, 1.02 + 0.05 * noise2(b.x, 2, 9)], [0.1, 0.95], [0.34, 0.9]);
      for (let i = 9; i >= 0; i--) { const t = (i / 9) * 0.88; P.push([1 - 0.55 * t ** 2.4 - (i % 3 === 1 ? 0.08 : 0) + 0.05 * noise2(i, b.y, 12), t]); }
      P.forEach(([a, t], i) => { const X = x + side * a * hw + lean * hh * t, Y = y - t * hh; if (i) out.lineTo(X, Y); else out.moveTo(X, Y); });
    }
    out.lineTo(x + hw, y); out.ellipse(x, y, hw, hw * 0.36, 0, 0, Math.PI); out.closePath(); out.fill();
  }
  if (moor.length) slices(done, -60);
  for (const hz of field.hazards) if (hz.kind === 'reef' || hz.kind === 'wreck') for (const b of hz.blobs) for (let i = 0; i < 6; i++) {
    const a = r() * TAU, q = Math.sqrt(r()) * b.r * 0.85, [x, y, k] = project(b.x + Math.sin(a) * q, b.y + Math.cos(a) * q), l = r.range(0.7, 2.2) * k, h = r.range(0.25, 0.7) * k;
    out.fillStyle = 'rgba(12,15,14,.82)'; out.beginPath(); out.moveTo(x - l, y); out.lineTo(x - l * 0.5, y - h * 0.7); out.lineTo(x - l * 0.1, y - h); out.lineTo(x + l * 0.45, y - h * 0.55); out.lineTo(x + l, y); out.closePath(); out.fill();
  }

  // Harbour lights, burnt in by the hours, and their long reflections.
  out.save(); out.globalCompositeOperation = 'lighter';
  const warm = (a) => `rgba(238,232,214,${a})`;
  for (const hv of night.havens || []) {
    if (hv.id === 'sea') continue;
    for (let i = 0; i < 9; i++) {
      const a = hv.face + r.range(-1.1, 1.1), q = r.range(3, 15), X = hv.x + Math.sin(a) * q, Y = hv.y + Math.cos(a) * q, [x, y, k] = project(X, Y, ground(X, Y) * 0.8 + 1.2), foot = project(hv.x, hv.y)[1];
      const s = out.createRadialGradient(x, y, 0, x, y, 2.4 * k); s.addColorStop(0, warm(0.85)); s.addColorStop(0.14, warm(0.5)); s.addColorStop(0.24, warm(0.14)); s.addColorStop(1, warm(0));
      out.fillStyle = s; out.fillRect(x - 3 * k, y - 3 * k, 6 * k, 6 * k);
      const w0 = r.range(0.3, 0.7) * k, l = r.range(9, 22) * k, gl = out.createLinearGradient(0, foot, 0, foot + l); gl.addColorStop(0, warm(0.13)); gl.addColorStop(1, warm(0));
      out.fillStyle = gl; out.fillRect(x - w0 / 2, foot, w0, l);
    }
  }
  out.restore();

  // --- the gallery rail, close and out of focus, with the lamp's light along its top edge
  const rail = (dy) => { out.beginPath(); out.moveTo(-10, H * 0.905 + dy); out.quadraticCurveTo(W / 2, H * 0.872 + dy, W + 10, H * 0.905 + dy); out.stroke(); };
  out.lineCap = 'butt';
  for (const [off, a] of [[3.5, 0.3], [2, 0.45], [0, 0.95]]) {
    out.strokeStyle = `rgba(7,9,9,${a})`;
    out.lineWidth = (6 + off * 2) * u;
    for (let i = -1; i < 9; i++) { const x = W * (0.055 + i * 0.127); out.beginPath(); out.moveTo(x, H * 0.885); out.lineTo(x - (W / 2 - x) * 0.05, H + 10); out.stroke(); }
    out.lineWidth = (13 + off * 2) * u; rail(0);
  }
  out.strokeStyle = 'rgba(226,222,206,.2)'; out.lineWidth = 2.4 * u; rail(-6 * u);

  finish(out, W, H, u, r);
  if (caption) {
    out.fillStyle = 'rgba(244,240,228,.92)'; out.font = `${Math.round(27 * u)}px ${font}`; out.textBaseline = 'alphabetic';
    out.save(); out.translate(30 * u, H - 24 * u); out.rotate(-0.008); out.fillText(caption, 0, 0); out.restore();
  }
  return canvas;
}

const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function smooth(pts) { // Catmull-Rom at roughly 1.5 unit spacing: the packed lines are sparse
  if (pts.length < 3) return pts;
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.min(12, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.5)));
    for (let j = 0; j < n; j++) {
      const t = j / n, f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// What the scullery sink does to a glass plate: uneven edges, dust, a scratch or two, darkened corners.
function finish(g, W, H, u, r) {
  const v = g.createRadialGradient(W * 0.5, H * 0.46, H * 0.35, W * 0.5, H * 0.5, W * 0.68);
  v.addColorStop(0, 'rgba(6,8,8,0)'); v.addColorStop(1, 'rgba(6,8,8,.62)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(240,236,224,${0.1 + 0.4 * r() ** 3})`; const s = (0.4 + 1.1 * r() ** 2) * u; g.beginPath(); g.ellipse(r() * W, r() * H, s, s * r.range(0.5, 1), r() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 3; i++) { const x = r() * W, y = r() * H; g.strokeStyle = 'rgba(240,236,224,.13)'; g.lineWidth = 0.7 * u; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r.range(-50, 50) * u, y + r.range(10, 80) * u, x + r.range(-90, 90) * u, y + r.range(40, 170) * u); g.stroke(); }
  g.restore();
  // the emulsion never quite reached the edge of the glass
  g.fillStyle = '#050707';
  const edge = (horizontal, far) => {
    const L = horizontal ? W : H, D = horizontal ? H : W, s = r() * 100;
    g.beginPath(); g.moveTo(horizontal ? 0 : far ? D : 0, horizontal ? (far ? D : 0) : 0);
    for (let i = 0; i <= 60; i++) { const t = (i / 60) * L, d = (7 + 5 * noise2(i * 0.35, s, 2) + 9 * clamp01(noise2(i * 0.11, s, 9) - 0.35)) * u, q = far ? D - d : d; g.lineTo(horizontal ? t : q, horizontal ? q : t); }
    g.lineTo(horizontal ? L : far ? D : 0, horizontal ? (far ? D : 0) : L); g.closePath(); g.fill();
  };
  edge(true, false); edge(true, true); edge(false, false); edge(false, true);
}
