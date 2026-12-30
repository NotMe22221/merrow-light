// Decides, every frame, what the light is: the night's look, the hour, the weather and the scene, mixed into one set of
// numbers and written into the shared uniforms. No shader knows the time; only this file does.
import * as THREE from 'three';
import { clamp01, damp, hash2, lerp, smoothstep } from '../core/math.js';
import { MAX_BANKS, linear } from './lighting.glsl.js';
import { DAWN_LOOK, DAY_LATE_LOOK, DAY_LOOK, DUSK_LOOK, LOOKS, blendLook, cloneLook, copyLook } from './looks.js';

const FIRST_LIGHT = 34; // seconds before dawn proper when the east begins to pale
const GOLD = linear('#fff0b4');

export function createAtmosphere(rig, sky, ocean) {
  const now = cloneLook(LOOKS.clear), want = cloneLook(LOOKS.clear);
  const moonDir = new THREE.Vector3(), sunSide = { az: 0, el: 0.3 };
  const st = { day: 0, dusk: 0, dawn: 0, flash: 0, rocket: 0, burn: 0, starve: 0, milk: 0, look: now };
  let fresh = true;

  function targetLook(state, mode, light) {
    const n = state.night, left = state.duration - state.t;
    copyLook(want, LOOKS[n.look] || LOOKS.clear);
    let dusk = 0, dawn = 0, day = 0;
    if (mode === 'dusk') dusk = 1;
    else if (mode === 'dawn') dawn = state.done?.result === 'failed' ? 0.5 : 1;
    else if (mode === 'day') day = 1;
    else if (mode === 'ending') dawn = smoothstep(16, 70, st.endTime) * 0.9;
    else if (mode === 'watch' && !n.endless) {
      dusk = 0.55 * (1 - smoothstep(0, 15, state.t));
      // Dawn comes in two breaths: a slow paling of the east, then the light itself.
      dawn = state.phase === 'over' ? Math.max(st.dawn, 0.9) : 0.16 * smoothstep(FIRST_LIGHT + 14, 14, left) + 0.78 * smoothstep(14, 0.5, left);
      if (state.done?.result === 'failed') dawn = Math.min(st.dawn, 0.3);
    }
    st.dusk = dusk; st.dawn = dawn; st.day = day;
    // The night's own character stays a little: a stormy dusk is not a clear one.
    blendLook(want, DUSK_LOOK, dusk * 0.86);
    blendLook(want, DAWN_LOOK, dawn * 0.94);
    if (day) { blendLook(want, DAY_LOOK, 0.95); blendLook(want, DAY_LATE_LOOK, clamp01(1 - light) * 0.95); }
  }

  return {
    state: st, look: now,
    // Every night gets its own sky: other clouds, other stars, and the moon somewhere else.
    setNight(night, cam) {
      fresh = true; st.endTime = 0; st.milk = 0;
      const n = (night.seed ?? 0) + (night.id ?? 0) * 31, a = hash2(n, 3), b = hash2(n, 5), c = hash2(n, 7);
      cam.setMoon((a < 0.5 ? 1 : -1) * (0.42 + 0.56 * b), 0.74 + 0.42 * c);
      sky.uCloudDrift.value.set(a * 7.3, b * 5.1);
      sky.uSkyTurn.value.x = c * 6;
    },
    update(state, dt, mode, pose, opts) {
      const u = rig.uniforms, w = state.weather, L = state.lamp, light = opts.light ?? 1;
      st.endTime = mode === 'ending' ? (st.endTime || 0) + dt : 0;
      targetLook(state, mode, light);
      if (fresh) { copyLook(now, want); fresh = false; } else blendLook(now, want, 1 - Math.exp(-dt * (mode === 'watch' ? 1.6 : 1.1)));
      const night = 1 - Math.max(st.day, st.dawn);

      // Sky and moon. By day and at dawn the same light stands in for a low sun.
      const moon = lerp(clamp01(w.moon ?? 0.6), 1, Math.max(st.day, st.dawn, st.dusk * 0.6));
      sky.uZenith.value.copy(now.zenith); sky.uSkyMid.value.copy(now.sky);
      sky.uCloudDark.value.copy(now.cloudDark); sky.uCloudLit.value.copy(now.cloudLit);
      sky.uMoonDisc.value.copy(now.moon); sky.uMoonGlow.value.copy(now.moonGlow); sky.uCoast.value.copy(now.coast);
      const shows = clamp01((w.moon ?? 0.6) * 1.35) * night * (1 - 0.7 * st.dusk) * smoothstep(1.1, 0.55, now.cloud);
      sky.uMoonAt.value.set(Math.sin(pose.moonAz) * Math.cos(pose.moonEl), Math.cos(pose.moonAz) * Math.cos(pose.moonEl), Math.sin(pose.moonEl), shows);
      sky.uSkyTurn.value.y = lerp(2.5, 0.45, smoothstep(0, 0.75, w.moon ?? 0.6));
      sky.uSkyAmt.value.set(now.stars, now.cloud, clamp01(w.aurora ?? 0) * night * (1 - st.dusk), now.coastAmt);
      sky.uCloudDrift.value.x += Math.sin(w.windDir) * dt * (0.0012 + 0.003 * w.windSpeed);
      sky.uCloudDrift.value.y += Math.cos(w.windDir) * dt * (0.0012 + 0.003 * w.windSpeed) * 0.5;

      const sun = Math.max(st.day, st.dawn, st.dusk);
      sunSide.az = lerp(pose.moonAz, now.emberAz, sun); sunSide.el = lerp(Math.max(0.42, pose.moonEl), lerp(0.2, 0.42, st.day * light), sun);
      moonDir.set(Math.sin(sunSide.az) * Math.cos(sunSide.el), Math.sin(sunSide.el), -Math.cos(sunSide.az) * Math.cos(sunSide.el));
      u.uMoonDir.value.copy(moonDir);
      u.uMoonCol.value.copy(now.moonLight).multiplyScalar(now.moonPower * (0.25 + 0.75 * moon) * lerp(0.62, 1.05, sun));
      u.uAmbUp.value.copy(now.ambUp).multiplyScalar(lerp(0.75, 1, moon));
      u.uAmbDown.value.copy(now.ambDown);
      u.uFill.value.set(now.fill, now.rim);

      // Air. Fog closes in from the horizon, never over the tower.
      const fog = clamp01(w.fog || 0), wet = clamp01(w.rain || 0), snow = clamp01(w.snow || 0);
      u.uHazeCol.value.copy(now.horizon); u.uEmberCol.value.copy(now.ember);
      u.uEmberAz.value.set(Math.sin(now.emberAz), Math.cos(now.emberAz), now.emberTight);
      const thick = now.haze * (1 + 1.25 * fog + 0.4 * wet + 0.3 * snow);
      u.uHaze.value.set(pose.haze, thick / 760, Math.min(0.985, now.hazeMost + 0.2 * fog), 0);
      const banks = state.banks || [];
      u.uBankN.value = Math.min(MAX_BANKS, banks.length);
      for (let i = 0; i < u.uBankN.value; i++) u.uBank.value[i].set(banks[i].x, -banks[i].y, banks[i].r, banks[i].density * lerp(1, 0.4, st.day));

      // Lightning. For calm eyes it swells and fades instead of striking.
      const strike = clamp01(w.lightning || 0);
      const hard = strike * strike * (0.72 + 0.28 * Math.sin(opts.time * 47) * Math.sin(opts.time * 31));
      st.flash = opts.calmFlashes ? damp(st.flash, strike * 0.32, 3, dt) : hard;
      u.uFlash.value.w = st.flash * (1 - 0.8 * st.day);

      // The lamp: dim is a thread, burning is a blade.
      st.burn = L.burn;
      const lampOn = opts.lampOn, b = L.burn;
      const pulse = L.starved ? 0.55 + 0.45 * Math.sin(opts.time * 9) : 1;
      rig.setLamp(L, (1.05 + 2.5 * b) * pulse * lampOn, (0.13 + 0.42 * b) * pulse * lampOn, pulse * lampOn * (0.75 + 0.25 * now.shaft));
      u.uLampI.value.w = (0.8 + 1.4 * b) * lampOn;
      u.uBeam.value.w = Math.max(st.dawn, st.day);
      if (mode === 'watch') ocean.uniforms.uLens.value.set(0.42, 6); else ocean.uniforms.uLens.value.set(1.1, 34); // a story for the low cameras
      u.uLampCol.value.copy(now.lamp).lerp(GOLD, 0.6 * st.milk);   // beside so much green in the water, cream would look pink
      u.uGlowCol.value.copy(now.milk);

      u.uSnow.value = clamp01(0.66 + 0.4 * snow - 0.3 * wet);
      u.uRain.value = wet;
      u.uWind.value.set(Math.sin(w.windDir), Math.cos(w.windDir), w.windSpeed, w.gust || 0);

      const o = ocean.uniforms;
      o.uDeep.value.copy(now.deep); o.uBody.value.copy(now.body); o.uLift.value.copy(now.lift); o.uCrest.value.copy(now.crest);
      o.uFoam.value.copy(now.foam); o.uHeart.value.copy(now.heart);
      o.uLook.value.set(now.mirror, now.glow, st.milk);
    },
  };
}
