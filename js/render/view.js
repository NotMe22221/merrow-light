// createView: the whole picture. Owns the WebGL renderer, runs the passes in order, and answers the two questions the
// rest of the game asks of it: "what sea is under this pixel" and "where on the screen is this ship".
//
// One frame:  moving map (glow, wakes, shadows)  →  the Merrow, if she is there  →  the world in HDR  →  bloom, grade.
import * as THREE from 'three';
import { LAMP_H } from '../core/const.js';
import { clamp, clamp01, damp, smoothstep } from '../core/math.js';
import { createAtmosphere } from './atmosphere.js';
import { createBeam } from './beam.js';
import { createCameraRig } from './camera.js';
import { createCreature } from './creature.js';
import { createEffects } from './effects.js';
import { createFarewell } from './farewell.js';
import { createFleet, drawnScale, setDrawnBoost } from './fleet.js';
import { createLandmarks } from './landmarks.js';
import { LIGHT_GLSL, MAX_POINTS, createLightRig, linear } from './lighting.glsl.js';
import { createOcean } from './ocean.js';
import { createPacer } from './pacer.js';
import { createPost, fullscreenGeometry } from './post.js';
import { createSeaMap } from './seamap.js';
import { SKY_FRAG, SKY_GLSL, SKY_VERT, createSkyUniforms } from './sky.glsl.js';
import { KIND, createSprites } from './sprites.js';
import { createWarmUp } from './warm.js';
import { createWeather } from './weather.js';

// mp: most megapixels on the canvas, so that a phone's small dense screen and a big coarse one cost alike. scale: least and
// most of that actually rendered. rich: waves worked out per pixel instead of per vertex.
const TIERS = {
  low: { mp: 0.85, scale: [0.55, 1], grid: 104, map: 512, field: 192, msaa: 0, rich: false, flakes: 700, beast: 384 },
  mid: { mp: 2.1, scale: [0.6, 1], grid: 150, map: 768, field: 256, msaa: 4, rich: true, flakes: 1600, beast: 512 },
  high: { mp: 4.2, scale: [0.6, 1], grid: 200, map: 1024, field: 384, msaa: 4, rich: true, flakes: 3000, beast: 768 },
};
const ORDER = ['low', 'mid', 'high'], MAX_RATIO = 2;

const JADE = linear('#a9f5d6');

export function createView(canvas, options = {}) {
  const opts = { quality: 'auto', reducedMotion: false, calmFlashes: false, adapt: true, ...options };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the last pass writes display colour itself

  const rig = createLightRig(), skyUniforms = createSkyUniforms(), cam = createCameraRig();
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  const ocean = createOcean(rig, skyUniforms), seamap = createSeaMap(rig, renderer), post = createPost(renderer);
  const sprites = createSprites(rig), beam = createBeam(rig);
  const landmarks = createLandmarks(rig, scene), fleet = createFleet(rig, scene);
  const creature = createCreature(rig, renderer, ocean, scene), weather = createWeather(rig, scene);
  const effects = createEffects(rig, ocean), farewell = createFarewell();
  const atmosphere = createAtmosphere(rig, skyUniforms, ocean);

  const sky = new THREE.Mesh(fullscreenGeometry(), new THREE.ShaderMaterial({
    name: 'sky', vertexShader: SKY_VERT, fragmentShader: LIGHT_GLSL + SKY_GLSL + SKY_FRAG, depthWrite: false,
    uniforms: { ...rig.uniforms, ...skyUniforms, uLimb: { value: cam.limb }, uYaw: { value: new THREE.Vector2(0, 1) }, uFar: { value: 0 } },
  }));
  sky.frustumCulled = false; sky.renderOrder = 10;
  scene.add(ocean.mesh, sky, beam.mesh, sprites.mesh);

  const warmUp = createWarmUp(renderer, cam.camera, {
    scenes: { world: scene, maps: [seamap.scene, creature.scene] }, absent: [fleet.faint, landmarks.home],
    passes: { steps: post.steps, finish: post.finish }, doubles: [[ocean.mesh.material, 'QUALITY'], [post.finish, 'FXAA']],
  });

  let W = 960, H = 540, dpr = 1, tierName = 'mid', dirtySize = true, night = null, field = null;
  let seaTime = 0, lastT = -1, lost = false, disposed = false, shown = null, beast = null;
  const hover = { shipId: null, x: 0, y: 0, active: false };
  const stats = { fps: 0, ms: 0, calls: 0, triangles: 0, passes: 0, scale: 1, tier: 'mid', width: 0, height: 0 };
  const landing = { x: 0, y: 80, h: 0 };
  const ctx = {
    sprites, eye: cam.camera.position, camera: cam.camera, height: 540, time: 0, sea: 0, dt: 0, pixel: 1, unit: 0.3, daylight: 0, wet: 0, burn: 0, flash: 0, rocket: 0, cheer: 0,
    // A passing light that falls on everything. Only the first few each frame count.
    lights(x, h, y, reach, color, power) {
      const u = rig.uniforms, i = u.uPointN.value;
      if (i >= MAX_POINTS || power < 0.01) return;
      u.uPoint.value[i].set(x, h, -y, reach);
      u.uPointCol.value[i].copy(color).multiplyScalar(power);
      u.uPointN.value = i + 1;
    },
  };

  // --- Quality ----------------------------------------------------------------------------------------
  // Left to itself the view starts in the middle (a phone starts low), steps down when frames come late, and tries the next
  // quality up behind the fade before a night, but never one that has already proved too much for this machine.
  const phone = Math.min(screen.width, screen.height) < 700 || matchMedia('(pointer: coarse)').matches, best = phone ? 1 : 2;
  let tooMuch = ORDER.length;
  const pacer = createPacer({
    setScale() { dirtySize = true; },
    lower() {
      const i = ORDER.indexOf(tierName);
      if (opts.quality !== 'auto' || i === 0) return;
      tooMuch = i;
      useTier(ORDER[i - 1]);
    },
  });
  function climb() {
    const i = ORDER.indexOf(tierName) + 1;
    if (opts.quality === 'auto' && opts.adapt && pacer.ready && i <= best && i < tooMuch) useTier(ORDER[i]);
  }
  function useTier(name) {
    tierName = name;
    const T = TIERS[name];
    ocean.setQuality(T.grid, T.rich);
    seamap.setSize(T.map);
    creature.setSize(T.beast);
    weather.setQuality(T.flakes);
    if (field) ocean.setChart(field, T.field);
    pacer.begin(T.scale);
    dirtySize = true;
  }
  function chooseTier() { useTier(opts.quality in TIERS ? opts.quality : ORDER[Math.min(phone ? 0 : 1, tooMuch - 1)]); }

  function applySize() {
    dirtySize = false;
    const T = TIERS[tierName], ratio = Math.min(dpr, MAX_RATIO, Math.sqrt((T.mp * 1e6) / (W * H)));
    const cw = Math.max(1, Math.round(W * ratio)), ch = Math.max(1, Math.round(H * ratio));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    renderer.setViewport(0, 0, cw, ch);
    post.setSize(Math.max(2, Math.round(cw * pacer.scale)), Math.max(2, Math.round(ch * pacer.scale)), T.msaa, T.msaa === 0);
  }

  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onBack);
  function onLost(e) { e.preventDefault(); lost = true; warmUp.stop(); }
  function onBack() { lost = false; dirtySize = true; }

  chooseTier();

  const view = {
    stats,
    // Settles when every shader the game can need has been built and used once, or after six seconds at the most. For the
    // opening screen; it needs neither a night nor a size.
    ready: () => warmUp.start(TIERS[tierName].msaa),
    setNight(n, f) {
      climb();
      night = n; field = f;
      rig.setOcc(f.occ);
      ocean.setChart(f, TIERS[tierName].field);
      fleet.clear();
      landmarks.setNight(n, f);
      fleet.prepare(n);
      creature.reset(); farewell.reset();
      effects.setNight(n, f, landmarks.chimney);
      shown = null;
      atmosphere.setNight(n, cam);
      cam.cut();
      lastT = -1;
    },
    setSafeArea(s) { cam.setSafeArea(s); },
    resize(w, h, ratio = 1) { W = Math.max(1, w); H = Math.max(1, h); dpr = ratio; cam.resize(W, H); dirtySize = true; },

    // film: the night run again under trails drawn by someone else. The camera is nailed down and nothing is marked for the hand.
    render(state, dt, { mode = 'watch', time = state.t, light = 1, film = false } = {}) {
      if (lost || disposed || !night) return;
      warmUp.stop();
      const began = performance.now();
      if (opts.adapt && !film) pacer.beat(began);
      if (dirtySize) applySize();
      shown = state;
      const step = state.t - lastT; // the sea keeps the simulation's time while that runs, and its own when it does not
      seaTime += step > 0 && step < 0.5 ? step : dt;
      lastT = state.t;
      const ending = mode === 'ending';
      if (ending) state = farewell.step(state, dt);

      cam.update(dt, time, mode, film || opts.reducedMotion);
      ctx.time = time; ctx.sea = seaTime; ctx.dt = dt;
      const u = rig.uniforms, w = state.weather, L = state.lamp;
      u.uTime.value = time;
      u.uPointN.value = 0;
      atmosphere.update(state, dt, mode, cam.pose, { time, light, calmFlashes: opts.calmFlashes, lampOn: lampOn(mode, atmosphere.state.dawn) });
      const A = atmosphere.state;
      ctx.daylight = Math.max(A.day, A.dawn * 0.9, A.dusk * 0.25); ctx.wet = clamp01(w.fog * 0.8 + w.rain * 0.6); ctx.burn = L.burn; ctx.flash = A.flash;
      ctx.rocket = state.rockets?.active || 0; ctx.cheer = effects.cheer;
      A.milk = damp(A.milk, ending ? 1 - 0.68 * smoothstep(36, 110, farewell.time) : effects.milk, ending || effects.milk > A.milk ? 0.9 : 0.35, dt);
      ctx.height = post.target.height;
      ctx.pixel = Math.max(1, ctx.height / 620);
      ctx.unit = (2 * Math.tan((cam.camera.fov * Math.PI) / 360) * cam.reach) / H; // world units per CSS pixel amid the field
      setDrawnBoost(mode === 'watch' ? 1 / ctx.unit : 9);

      // Where the light lands: on the sea, or part of the way up a rock face.
      const aim = Math.hypot(L.aim.x, L.aim.y);
      landing.x = L.pool.x; landing.y = L.pool.y;
      landing.h = L.blocked && aim > L.range ? LAMP_H * (1 - L.range / aim) : 0.4;
      if (L.blocked) u.uPool.value.w = Math.max(L.range, aim);
      ocean.clearRings();
      if (mode === 'watch' && !film && state.phase !== 'over') marks(state, time);   // when the night is over there is nothing left to warn of
      ocean.update(state, cam.pose, seaTime);
      beam.update(state, landing, ctx.height);
      weather.update(state, dt, ctx);

      sprites.begin(ctx.height);
      if (ending) farewell.glow(state, ctx);
      beast = state.creature;
      creature.update(beast, w, dt, ctx);
      effects.update(state, dt, ctx, fleet); // before the shore: a rocket claims its light ahead of the wreckers' fires
      landmarks.update(state, dt, ctx);
      fleet.update(state, dt, ctx);
      lensLight(L);
      sprites.end();
      const yaw = cam.pose.yaw;
      sky.material.uniforms.uYaw.value.set(Math.sin(yaw), Math.cos(yaw));
      sky.material.uniforms.uFar.value = (0.25 + 2.6 * Math.exp(-(((time % 11) - 1.2) ** 2) * 9)) * (1 - ctx.daylight) * (1 - clamp01(w.fog * 1.4 + w.rain));

      renderer.info.reset();
      seamap.render(state, fleet.foam, churn);
      if (creature.active) creature.draw();
      scene.updateMatrixWorld();
      renderer.setRenderTarget(post.target);
      renderer.setClearColor(0x000000, 1);
      renderer.clear(true, true, false);
      renderer.render(scene, cam.camera);
      post.render(atmosphere.look, opts.reducedMotion);
      renderer.setRenderTarget(null);
      stats.fps = pacer.fps; stats.ms += (performance.now() - began - stats.ms) * 0.1;   // ms: our own share of the frame, not the GPU's
      stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles; stats.passes = post.passes + (creature.active ? 3 : 2);
      stats.scale = pacer.scale; stats.tier = tierName; stats.width = post.target.width; stats.height = post.target.height;
    },
    event(ev) {
      if (ev.type === 'lightning') weather.strike(ev, opts.calmFlashes);
      cam.kick(ev.type === 'lightning' ? 0.12 * (ev.power ?? 1) : effects.event(ev, shown));
    },
    pick: (x, y) => cam.pick(x, y),
    project: (x, y, h) => cam.project(x, y, h),
    setHover(h) { Object.assign(hover, h); },
    setOptions(o) {
      const q = opts.quality;
      Object.assign(opts, o);
      if (opts.quality !== q) chooseTier();
    },
    dispose() {
      disposed = true;
      warmUp.stop();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onBack);
      for (const part of [ocean, seamap, post, sprites, beam, landmarks, fleet, creature, weather, rig]) part.dispose();
      sky.geometry.dispose(); sky.material.dispose();
      renderer.dispose();
    },
    debug: { cam }, // for tools/film.mjs, which holds the camera where it likes: see hold() in camera.js
  };

  // The lamp goes out as the light comes, and is out by day. After the last night it is kept burning until the sun is really there.
  const lampOn = (mode, dawn) => (mode === 'day' ? 0 : mode === 'ending' ? smoothstep(0.86, 0.45, dawn) : 1 - (mode === 'dawn' ? 1 : 0.8) * dawn);

  // White water that is not a wake. One function for the life of the view, so nothing is allocated per frame.
  function churn(mark) { creature.foam(beast, mark); effects.foam(mark); }

  // Drawn in light on the water: the ship under the pointer, a ship that has just been hailed, a ship about to strike.
  function marks(state, time) {
    // The last night: a slow breath of light in the gap the Merrow must go through next.
    const F = state.finale;
    if (F && !F.free) {
      const g = F.gates[F.gate] || F.exit, breath = opts.reducedMotion ? 0.6 : 0.5 + 0.5 * Math.sin(time * 1.3), k = 0.16 + 0.34 * breath;
      ocean.ring(g.x, g.y, g.r * (0.74 + 0.10 * breath), Math.max(0.8, ctx.unit * 1.8), JADE.r * k, JADE.g * k, JADE.b * k);
    }
    for (const s of state.ships) {
      if (s.mode === 'gone' || s.mode === 'home' || s.sink > 0.3) continue;
      const big = drawnScale(s.kind), R = Math.min(s.len * 0.62 * big, 14) + 2.2, thick = Math.max(0.42, ctx.unit * 1.5);
      if (s.hail > 0.02) {
        const out = 1 - s.hail;
        ocean.ring(s.x, s.y, R * (0.9 + 1.5 * out), thick * (1.1 + out), 1.25 * s.hail, 1.16 * s.hail, 0.96 * s.hail);
      }
      if (hover.active && s.id === hover.shipId) ocean.ring(s.x, s.y, R * 1.06, thick, 0.55, 0.56, 0.46, 1);
      if (s.danger > 0.12 && !s.ghost) {
        // The warning beats faster as the rock comes nearer, and always keeps some light between beats.
        const beat = opts.calmFlashes ? 0.75 + 0.25 * Math.sin(time * 4) : 0.62 + 0.38 * Math.sin(time * (9 + 9 * s.danger)), k = Math.min(1, s.danger * 1.4) * beat;
        const hot = 0.5 + 0.5 * Math.sin(time * (9 + 9 * s.danger));
        ocean.ring(s.x, s.y, (R + 1.2) * (1.12 - 0.1 * beat), thick * 1.5, (1.9 + 0.8 * hot) * k, (0.34 + 0.9 * hot) * k, (0.20 + 0.8 * hot) * k, 2);
      }
    }
  }

  // The lens itself: a hard small star, a soft halo, and a flare only when it looks you in the eye.
  function lensLight(L) {
    const on = rig.uniforms.uLampI.value.w;
    if (on < 0.01) return;
    const c = rig.uniforms.uLampCol.value, eye = cam.camera.position, flat = Math.hypot(eye.x, eye.z) || 1;
    const facing = clamp((Math.sin(L.bearing) * eye.x - Math.cos(L.bearing) * eye.z) / flat, -1, 1);
    const stare = Math.pow(Math.max(0, facing), 60);
    const p = (0.6 + 0.4 * L.burn) * on;
    sprites.add(KIND.star, 0, LAMP_H, 0, 1.7 + 2.4 * stare, c.r * 4 * p, c.g * 3.9 * p, c.b * 3.6 * p, 3 * ctx.pixel);
    const halo = 4.6 + 1.6 * L.burn + 9 * ctx.wet + 12 * stare, k = (0.34 + 0.6 * stare) * p;
    sprites.add(KIND.glow, 0, LAMP_H, 0, halo, c.r * k, c.g * k * 0.985, c.b * k * 0.95);
  }
  return view;
}
