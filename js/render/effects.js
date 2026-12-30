// Everything that happens once and is gone: spray and splashes, broken wood, smoke, sparks, the rocket, fireworks, and
// rings that run out over the water. One fixed pool of particles is moved here and drawn with the sprites, so nothing is
// allocated while the game runs. shells.js flies the rocket and the fireworks.
import * as THREE from 'three';
import { LAMP_H } from '../core/const.js';
import { hazardDist } from '../core/field.js';
import { TAU, lerp, rng, smoothstep } from '../core/math.js';
import { seaAmp, waveHeight } from '../core/waves.js';
import { drawnScale } from './fleet.js';
import { linear } from './lighting.glsl.js';
import { createShells } from './shells.js';
import { KIND } from './sprites.js';

const MAX = 760, MAX_RIPPLES = 14, MAX_PATCHES = 30, MAX_SHORE = 240;
const WATER = 0, SMOKE = 1, WOOD = 2, SPARK = 3, MIST = 4, ICE = 5;
// How each kind of stuff falls, slows and takes the light.
const STUFF = [
  { fall: 9.5, drag: 0.45, alpha: 0.60, color: linear('#e6efe9') },
  { fall: -0.30, drag: 0.55, alpha: 0.30, color: linear('#4a5453') },
  { fall: 9.8, drag: 0.35, alpha: 1.00, color: linear('#7a5c40') },
  { fall: 4.0, drag: 1.10, alpha: 0.00, color: linear('#ffffff') },
  { fall: 0.0, drag: 0.70, alpha: 0.11, color: linear('#cfded8') },
  { fall: 9.8, drag: 0.30, alpha: 0.95, color: linear('#c2dcd7') },
];
const JADE = linear('#a9f5d6'), BONE = linear('#fff1d2'), FIRE = linear('#ffa056'), HOME = { caul: linear('#ffb49a'), stell: linear('#ffe3a0'), sea: linear('#a5d8ff'), rock: BONE };

export function createEffects(rig, ocean) {
  const F = () => new Float32Array(MAX), r = rng(1900);
  const x = F(), h = F(), y = F(), vx = F(), vh = F(), vy = F(), age = F(), life = F(), size = F(), grow = F(), cr = F(), cg = F(), cb = F(), turn = F(), kind = new Uint8Array(MAX), floats = new Uint8Array(MAX);
  let next = 0, live = 0, cheer = 0, free = false, pulse = 0, time = 0;
  const ripples = Array.from({ length: MAX_RIPPLES }, () => ({ x: 0, y: 0, r0: 0, r1: 1, age: 1, life: 1, width: 1, r: 0, g: 0, b: 0, style: 0 }));
  const patches = Array.from({ length: MAX_PATCHES }, () => ({ x: 0, y: 0, r: 1, v: 0, age: 1, life: 1 }));
  const shore = []; // points where the swell meets a wall of rock: { x, y, nx, ny, rest }
  const spot = new THREE.Vector3();
  let ripple = 0, patch = 0, havens = [], chimney = null, puffAt = 0;

  // --- Making things ------------------------------------------------------------------------------------------------
  function emit(k, px, ph, py, ax, ah, ay, seconds, s, g = 0, R = 1, G = 1, B = 1) {
    const i = next;
    next = (next + 1) % MAX;
    kind[i] = k; x[i] = px; h[i] = ph; y[i] = py; vx[i] = ax; vh[i] = ah; vy[i] = ay;
    age[i] = 0; life[i] = seconds; size[i] = s; grow[i] = g; cr[i] = R; cg[i] = G; cb[i] = B; turn[i] = r.range(0, TAU); floats[i] = 0;
  }
  function ring(px, py, r0, r1, seconds, width, c, power, style = 0, delay = 0) {
    const o = ripples[ripple]; ripple = (ripple + 1) % MAX_RIPPLES;
    o.x = px; o.y = py; o.r0 = r0; o.r1 = r1; o.age = -delay; o.life = seconds; o.width = width; o.style = style;
    o.r = c.r * power; o.g = c.g * power; o.b = c.b * power;
  }
  function churn(px, py, radius, v, seconds) {
    const o = patches[patch]; patch = (patch + 1) % MAX_PATCHES;
    o.x = px; o.y = py; o.r = radius; o.v = v; o.age = 0; o.life = seconds;
  }
  function splash(px, py, power, n) {
    for (let i = 0; i < n; i++) {
      const a = r.range(0, TAU), out = r.range(0.6, 3.4) * power;
      emit(WATER, px + Math.sin(a) * power, 0.3, py + Math.cos(a) * power, Math.sin(a) * out, r.range(3, 9.5) * power, Math.cos(a) * out, r.range(0.9, 1.7), r.range(0.35, 0.95) * power, 0.8 * power);
    }
    churn(px, py, 3.4 * power, 0.95, 3.2);
    ring(px, py, 1.5, 15 * power, 2.6, 0.9, BONE, 0.5, 3);
  }
  function wood(px, py, n, power) {
    for (let i = 0; i < n; i++) {
      const a = r.range(0, TAU), out = r.range(1.5, 6) * power;
      emit(WOOD, px, 1.4, py, Math.sin(a) * out, r.range(4, 10) * power, Math.cos(a) * out, r.range(3, 6), r.range(0.22, 0.5));
    }
  }
  function sparks(px, ph, py, n, power, c) {
    for (let i = 0; i < n; i++) {
      const a = r.range(0, TAU), out = r.range(0.4, 3) * power;
      emit(SPARK, px, ph, py, Math.sin(a) * out, r.range(2.5, 7) * power, Math.cos(a) * out, r.range(0.6, 1.5), r.range(0.14, 0.24), 0, c.r * 4, c.g * 4, c.b * 4);
    }
  }
  const shells = createShells({ emit, r, SPARK, SMOKE });

  // Where swell can break against something tall. Found once per night, by walking out from inside each rock.
  function findShore(field) {
    shore.length = 0;
    for (const hz of field.hazards) {
      if (hz.kind !== 'stack' && hz.kind !== 'land' && hz.kind !== 'rock') continue;
      for (const b of hz.blobs) {
        const n = Math.min(16, Math.max(6, Math.round(b.r * 1.5)));
        for (let i = 0; i < n && shore.length < MAX_SHORE; i++) {
          const a = ((i + 0.5) / n) * TAU, sx = Math.sin(a), sy = Math.cos(a);
          let out = b.r * 0.4;
          while (out < b.r * 1.6 && hazardDist(hz, b.x + sx * out, b.y + sy * out) < 0.2) out += 0.4;
          const px = b.x + sx * out, py = b.y + sy * out;
          if (Math.abs(px) > 104 || py < -34 || py > 204 || field.nearest(px + sx, py + sy).d < 0.5) continue;
          shore.push({ x: px, y: py, nx: sx, ny: sy, rest: 0 });
        }
      }
    }
  }

  function breakers(w, dt, sea) {
    if (w.sea < 0.22 || !shore.length) return;
    const wx = Math.sin(w.windDir), wy = Math.cos(w.windDir), amp = seaAmp(w.sea);
    for (let tries = Math.min(12, Math.ceil(shore.length * dt * 1.6)); tries > 0; tries--) {
      const p = shore[Math.floor(r() * shore.length)];
      if (p.rest > time || p.nx * wx + p.ny * wy > -0.1) continue;       // only where the sea comes straight in
      if (waveHeight(p.x + p.nx, p.y + p.ny, sea, w.sea, w.windDir) < amp * 0.42) continue;
      p.rest = time + r.range(2.4, 5);
      const power = 0.35 + 0.95 * w.sea;
      for (let i = Math.round(4 + 9 * w.sea); i > 0; i--) {
        const s = r.range(-1.9, 1.9), up = r.range(0.45, 1.1);
        emit(WATER, p.x + p.ny * s, 0.4, p.y - p.nx * s, p.nx * 1.1 + p.ny * s * 0.6 + wx * 2.4 * w.windSpeed, up * 9.5 * power, p.ny * 1.1 - p.nx * s * 0.6 + wy * 2.4 * w.windSpeed, r.range(0.9, 1.6), r.range(0.5, 1.05) * power, 1.1);
      }
      churn(p.x + p.nx, p.y + p.ny, 2.6 + 2 * w.sea, 0.5 + 0.4 * w.sea, 2.4);
    }
  }

  // Everything the ships give off without being asked: smoke, spray, bubbles, and the cold round the drowned one.
  function aboard(state, dt, ctx, fleet) {
    const w = state.weather, wx = Math.sin(w.windDir) * (0.8 + 4 * w.windSpeed), wy = Math.cos(w.windDir) * (0.8 + 4 * w.windSpeed);
    for (const s of state.ships) {
      const e = fleet.entries.get(s.id);
      if (!e || !e.mesh.visible || s.mode === 'gone') continue;
      const big = drawnScale(s.kind), sink = s.sink || 0, hx = Math.sin(s.heading), hy = Math.cos(s.heading);
      e.smoke -= dt; e.spray -= dt;
      if (sink > 0.02 && sink < 0.97) {
        if (e.smoke <= 0) {
          e.smoke = 0.07;
          const q = r.range(-0.4, 0.4) * s.len;
          emit(WATER, s.x + hx * q + r.range(-1, 1), 0.2, s.y + hy * q + r.range(-1, 1), 0, r.range(0.8, 2.6), 0, r.range(0.5, 1), r.range(0.3, 0.8), 0.9);
        }
        if (e.spray <= 0) { e.spray = 0.6; churn(s.x + hx * r.range(-3, 3), s.y + hy * r.range(-3, 3), 2.5 + s.beam, 0.8, 3); }
        continue;
      }
      if (s.ghost) {
        if (e.smoke <= 0) { e.smoke = 0.3; const q = r.range(-0.5, 0.5) * s.len; emit(MIST, s.x + hx * q, 0.8, s.y + hy * q, wx * 0.12, 0.25, wy * 0.12, 4.5, 1.6, 0.8, 0.8 * e.show, e.show, 0.95 * e.show); }
        continue;
      }
      if (e.m.anchors.funnel && e.smoke <= 0 && sink === 0) {
        e.smoke = 0.24;
        fleet.anchorAt(e, e.m.anchors.funnel, spot);
        const gone = s.fade ?? 1;
        emit(SMOKE, spot.x, spot.y + 0.4, spot.z, wx * 0.55 + r.range(-0.2, 0.2), r.range(1.4, 2.2), wy * 0.55 + r.range(-0.2, 0.2), r.range(3.4, 5), 0.65 * big, 0.85, gone, gone, gone);
      }
      if (w.sea > 0.3 && s.speed > 1.8 && e.spray <= 0) {
        const l = s.len * 0.46 * big, bx = s.x + hx * l, by = s.y + hy * l;
        e.spray = 0.25;
        if (waveHeight(bx, by, ctx.sea, w.sea, w.windDir) > seaAmp(w.sea) * 0.35) {
          e.spray = r.range(0.7, 1.5);
          for (let i = 0; i < 5; i++) { const k = i % 2 ? 1 : -1; emit(WATER, bx, 0.9, by, hx * 1.5 + hy * k * r.range(1, 2.6) + wx * 0.3, r.range(2, 5) * (0.5 + 0.6 * w.sea), hy * 1.5 - hx * k * r.range(1, 2.6) + wy * 0.3, r.range(0.6, 1), r.range(0.35, 0.7), 0.8); }
        }
      }
    }
    // The cottage keeps a fire in.
    puffAt -= dt;
    if (chimney && puffAt <= 0) { puffAt = 0.42; emit(SMOKE, chimney[0], chimney[1] + 0.3, -chimney[2], wx * 0.35, r.range(0.8, 1.3), wy * 0.35, r.range(3, 5), 0.28, 0.42, 1.5, 1.5, 1.5); }
  }

  // --- What the simulation reports -------------------------------------------------------------------------------------
  const ON = {
    'ship:strike': (ev, s) => { splash(ev.x, ev.y, 1.15, 14); wood(ev.x, ev.y, s ? Math.round(5 + s.len * 0.45) : 8, 1); return 0.95; },
    'ship:collide': (ev) => { splash(ev.x, ev.y, 0.9, 10); wood(ev.x, ev.y, 9, 0.9); return 0.7; },
    'ship:aground': (ev, s) => { if (s) splash(s.x, s.y, 0.8, 8); return 0.35; },
    'ship:sink': (ev) => { splash(ev.x, ev.y, 1.4, 16); ring(ev.x, ev.y, 3, 34, 5, 1.4, BONE, 0.8, 3); return 0.3; },
    'ship:lost': (ev, s) => { if (s) { ring(s.x, s.y, 2, 22, 5, 1, BONE, 0.7, 3); ring(s.x, s.y, 1, 14, 5, 1, BONE, 0.7, 3, 0.8); } },
    'boat:launch': (ev) => splash(ev.x, ev.y, 0.55, 6),
    'boat:home': (ev, s) => { if (s) ring(s.x, s.y, 1.5, 11, 2.4, 0.5, HOME[ev.haven] || BONE, 0.45); },
    'ship:home': (ev, s) => {
      const p = havens.find((q) => q.id === ev.haven) || s;
      if (p) { ring(p.x, p.y, 2, 25, 3.2, 0.5, HOME[ev.haven] || BONE, 0.5); ring(p.x, p.y, 2, 19, 3.2, 0.9, BONE, 0.7, 3, 0.45); }
    },
    'ghost:home': (ev, s) => { if (s) for (let i = 0; i < 26; i++) { const a = r.range(0, TAU), q = r.range(0, 7); emit(MIST, s.x + Math.sin(a) * q, r.range(0.5, 5), s.y + Math.cos(a) * q, 0, r.range(0.4, 1.2), 0, r.range(3, 6), 1.6, 0.9, 1.3, 1.7, 1.5); } },
    'ice:hit': (ev) => { splash(ev.x, ev.y, 0.8, 8); for (let i = 0; i < 12; i++) { const a = r.range(0, TAU), q = r.range(1, 5); emit(ICE, ev.x, 0.6, ev.y, Math.sin(a) * q, r.range(3, 8), Math.cos(a) * q, r.range(1.5, 3), r.range(0.2, 0.55)); } return 0.4; },
    'wrecker:light': (ev) => sparks(ev.x, 9, ev.y, 14, 0.8, FIRE),
    'wrecker:scare': (ev) => { sparks(ev.x, 9, ev.y, 26, 1.5, FIRE); for (let i = 0; i < 8; i++) emit(SMOKE, ev.x + r.range(-1, 1), 9, ev.y + r.range(-1, 1), r.range(-1, 1), r.range(1, 2.5), r.range(-1, 1), r.range(2.5, 4), 0.8, 1.1); },
    'lamp:starve': () => { for (let i = 0; i < 9; i++) emit(MIST, r.range(-1.2, 1.2), LAMP_H + 2, r.range(-1.2, 1.2), r.range(-0.5, 0.5), r.range(0.8, 2), r.range(-0.5, 0.5), 2.6, 0.7, 0.8, 2, 2, 2); },
    horn: () => { for (let i = 0; i < 4; i++) { ring(0, 0, 13, 190, 4, 2.4, BONE, 1.3, 3, i * 0.38); if (i % 2 === 0) ring(0, 0, 13, 190, 4, 1.1, BONE, 0.13, 0, i * 0.38); } },
    gust: (ev) => {
      const gx = Math.sin(ev.dir) * 26, gy = Math.cos(ev.dir) * 26;
      for (let i = 0; i < 46; i++) { const px = r.range(-90, 90), py = r.range(-10, 185); emit(MIST, px, 0.8, py, gx * r.range(0.7, 1.2), 0.4, gy * r.range(0.7, 1.2), r.range(0.9, 1.8), 1.5, 1.4, 1.1, 1.1, 1.1); }
      return 0.12;
    },
    rocket: (ev) => shells.rocket(ev.x, ev.y),
    firework: (ev) => shells.launch(ev.x, ev.y, ev.color),
    midnight: () => {
      cheer = 1;
      // Both harbours have been saving these.
      havens.forEach((p, i) => { if (p.id !== 'sea') for (let n = 0; n < 6; n++) shells.launch(p.x + Math.sin(p.face ?? 0) * 12 + r.range(-8, 8), p.y + Math.cos(p.face ?? 0) * 12 + r.range(-8, 14), null, 0.4 + n * 2.1 + i * 0.95 + r.range(0, 0.6)); });
    },
    'creature:surface': (ev) => {
      splash(ev.x, ev.y, 1.5, 20);
      // It breathes out, once, the way a horse does.
      for (let i = 0; i < 30; i++) { const a = r.range(0, TAU), q = r.range(0, 1.3); emit(MIST, ev.x + Math.sin(a) * 0.5, 1.4, ev.y + Math.cos(a) * 0.5, Math.sin(a) * q, r.range(3, 10), Math.cos(a) * q, r.range(2, 3.8), 0.7, 1.5, 2, 2, 2); }
      return 0.3;
    },
    'creature:dive': (ev) => { churn(ev.x, ev.y, 7, 0.75, 5); ring(ev.x, ev.y, 3, 30, 4.5, 1.6, BONE, 1, 3); },
    'creature:call': (ev) => { for (let i = 0; i < 3; i++) ring(ev.x, ev.y, 4, 78, 4.6, 1.3, JADE, 0.42, 0, i * 0.62); },
    'creature:answer': (ev) => { for (let i = 0; i < 3; i++) ring(ev.x, ev.y, 4, 120, 6.2, 1.8, JADE, 0.42, 0, i * 0.9); pulse = Math.max(pulse, 0.25); },
    'creature:shove': (ev) => { splash(ev.x, ev.y, 1.2, 12); return 0.4; },
    'creature:scrape': (ev) => { splash(ev.x, ev.y, 1.2, 14); return 0.7; },
    'creature:gate': (ev) => { ring(ev.x, ev.y, 5, 52, 3.8, 1.5, JADE, 0.75); ring(ev.x, ev.y, 3, 36, 3.8, 1.1, JADE, 0.5, 0, 0.5); pulse = Math.max(pulse, 0.42); },
    'creature:free': () => { free = true; },
  };

  return {
    // 0..1: how far the whole sea has lit up from below, and how bright the crews turn their lanterns at midnight.
    get milk() { return free ? 1 : pulse; },
    get cheer() { return cheer; },
    setNight(night, field, smokeAt) {
      this.clear();
      havens = night.havens || []; chimney = smokeAt;
      findShore(field);
    },
    clear() {
      life.fill(0); age.fill(1); shells.clear();
      for (const o of ripples) o.age = o.life = 1;
      for (const o of patches) o.age = o.life = 1;
      cheer = pulse = 0; free = false;
    },
    // Returns how hard the camera is knocked.
    event(ev, state) { const f = ON[ev.type]; return (f && f(ev, ev.id === undefined ? null : state?.ships.find((s) => s.id === ev.id))) || 0; },

    update(state, dt, ctx, fleet) {
      time += dt;
      cheer = Math.max(0, cheer - dt / 16);
      pulse = Math.max(0, pulse - dt / 7);
      const w = state.weather, u = rig.uniforms;
      if (dt > 0) { breakers(w, dt, ctx.sea); aboard(state, dt, ctx, fleet); }
      shells.update(state, dt, ctx);

      // One light for everything in the air, and the lamp for whatever flies through the pool.
      const sky = u.uAmbUp.value, moon = u.uMoonCol.value, flash = u.uFlash.value.w * 0.5 + 0.5 * ctx.rocket, lamp = u.uLampCol.value, on = u.uLampI.value.x * 0.42;
      const lr = sky.r * 1.7 + moon.r * 0.8 + flash * 0.8, lg = sky.g * 1.7 + moon.g * 0.8 + flash, lb = sky.b * 1.7 + moon.b * 0.8 + flash * 0.92;
      const L = state.lamp, reach = (L.radius * 1.15) ** 2, sprites = ctx.sprites;
      live = 0;
      for (let i = 0; i < MAX; i++) {
        if (age[i] >= life[i]) continue;
        const k = kind[i], S = STUFF[k], slow = Math.exp(-S.drag * dt);
        age[i] += dt;
        vx[i] *= slow; vy[i] *= slow; vh[i] = vh[i] * slow - (floats[i] ? 0 : S.fall * dt);
        x[i] += vx[i] * dt; y[i] += vy[i] * dt; h[i] += vh[i] * dt;
        if (h[i] < 0.05 && S.fall > 0) {
          if (k === WATER || k === SPARK) { age[i] = life[i]; continue; }
          h[i] = 0.1; vh[i] = 0; vx[i] *= 0.25; vy[i] *= 0.25; floats[i] = 1; // wood and ice float for a while
        }
        if (age[i] >= life[i]) continue;
        live++;
        const t = age[i] / life[i], fade = Math.min(1, age[i] * 9) * (1 - t) ** (k === SPARK ? 0.8 : 1.2), s = size[i] + grow[i] * age[i];
        if (k === SPARK) {
          // A fast spark draws a short tail behind it.
          const tail = Math.hypot(vx[i], vh[i], vy[i]) > 3 ? 3 : 1;
          for (let j = 0; j < tail; j++) { const b = j * 0.055, f = fade * (1 - j * 0.32); sprites.add(KIND.spark, x[i] - vx[i] * b, h[i] - vh[i] * b, y[i] - vy[i] * b, s, cr[i] * f, cg[i] * f, cb[i] * f, 1.15 * ctx.pixel); }
          continue;
        }
        const dx = x[i] - L.pool.x, dy = y[i] - L.pool.y, near = dx * dx + dy * dy < reach && h[i] < 18 ? on : 0, a = S.alpha * fade, c = S.color;
        sprites.puff(x[i], h[i], y[i], s, c.r * cr[i] * (lr + lamp.r * near) * a, c.g * cg[i] * (lg + lamp.g * near) * a, c.b * cb[i] * (lb + lamp.b * near) * a, a, turn[i] + age[i] * 0.3);
      }
      for (const o of ripples) {
        if (o.age >= o.life) continue;
        o.age += dt;
        if (o.age < 0 || o.age >= o.life) continue;
        const k = o.age / o.life, f = (1 - k) ** 1.3 * smoothstep(0, 0.06, k);
        ocean.ring(o.x, o.y, lerp(o.r0, o.r1, 1 - (1 - k) ** 1.5), Math.max(o.width * (1 + k), ctx.unit * 1.3), o.r * f, o.g * f, o.b * f, o.style);
      }
      for (const o of patches) if (o.age < o.life) o.age += dt;
    },
    foam(mark) {
      for (const o of patches) {
        if (o.age >= o.life) continue;
        const k = o.age / o.life, v = o.v * (1 - k) * smoothstep(0, 0.08, k + 0.02), w = o.r * (0.7 + 0.7 * Math.sqrt(k));
        mark(o.x, o.y, o.x, o.y, v, v, w, w);
      }
    },
    get live() { return live; },
  };
}
