// The camera: one solved view for play, a handful of composed ones for the story, and the ways between them.
//
// For play, three things are asked at once: the whole field inside the part of the screen the interface leaves free,
// the horizon a fixed way down from the top edge, and as steep a view as that allows. The solver finds the only
// camera that does all three for a given field of view, so any window shape gets the same picture.
import * as THREE from 'three';
import { bendDrop, pickSea } from '../core/bend.js';
import { clamp, damp, headingOf, lerp, smoothstep, wrapAngle } from '../core/math.js';

const RAD = Math.PI / 180;
// Points the play view must keep in sight: [sim x, sim y]. The south corners are open water nobody needs.
const SIDES = [[96, 40], [96, 100], [88, 160], [66, 200], [72, -4]];

// A pose: position in render space, yaw (0 = north, clockwise), pitch (down is positive), field of view, the patch of
// sea that deserves the densest mesh, where the haze begins, where the moon stands and how wide its road is.
const makePose = () => ({ x: 0, h: 100, z: 100, yaw: 0, pitch: 0.6, fov: 40, gx: 0, gy: 78, gs: 138, haze: 200, moonAz: -0.3, moonEl: 0.085, road: 0.06 });
const KEYS = Object.keys(makePose());

function lookFrom(p, x, h, y, tx, th, ty, fov, extra) {
  p.x = x; p.h = h; p.z = -y; p.fov = fov;
  p.yaw = headingOf(tx - x, ty - y);
  p.pitch = Math.atan2(h - th, Math.hypot(tx - x, ty - y));
  p.gx = 0; p.gy = 20; p.gs = 130; p.haze = 60; p.moonAz = -0.3; p.moonEl = 0.16;
  return Object.assign(p, extra);
}

// --- The solver -------------------------------------------------------------------------------------
// Screen position of a sea point for an unyawed pose; returns depth, writes NDC into out.
function toNdc(p, aspect, x, y, h, out) {
  const s = Math.sin(p.pitch), c = Math.cos(p.pitch), t = Math.tan(p.fov * RAD * 0.5);
  const X = x - p.x, Y = h - bendDrop(x, y) - p.h, Z = -y - p.z;
  const f = -Y * s - Z * c;
  out.x = X / (f * t * aspect); out.y = (Y * c - Z * s) / (f * t);
  return f;
}
// Elevation of the sea's edge as seen from a point, along one azimuth (negative: below the level).
function limbElevation(x, h, z, az) {
  const sx = Math.sin(az), sy = Math.cos(az), f = (d) => Math.atan2(-bendDrop(x + sx * d, -z + sy * d) - h, d);
  let a = 8, b = 1600; // unimodal along d, so a golden-section search is safe
  const g = 0.618034;
  let c = b - g * (b - a), d = a + g * (b - a), fc = f(c), fd = f(d);
  for (let i = 0; i < 26; i++) {
    if (fc > fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); }
  }
  return f((a + b) / 2);
}

function solveWatch(p, w, h, safe, moon = { az: 1, el: 1 }) {
  const aspect = w / h, tall = smoothstep(1.15, 0.6, aspect), out = { x: 0, y: 0 };
  p.fov = lerp(39, 60, tall) + 5 * smoothstep(1.9, 2.6, aspect);
  const sky = Math.min(0.3, Math.max(lerp(0.165, 0.18, tall), (safe.top / h) * lerp(0.6, 1, tall)));
  const horizon = 1 - 2 * sky, far = horizon - lerp(0.25, 0.22, tall);
  const near = -1 + 2 * Math.min(0.42, Math.max(0.035, safe.bottom / h));
  const left = -1 + (2 * safe.left) / w, right = 1 - (2 * safe.right) / w;
  const halfW = Math.max(0.3, (right - left) / 2) * 0.985;
  p.x = 0; p.yaw = 0;
  let up = 0;
  const place = (d) => { const s = Math.sin(p.pitch), c = Math.cos(p.pitch); p.h = d * s + up * c; p.z = -70 + d * c - up * s; };
  // For one distance, slide the camera along its own up axis until the south edge sits at `want`.
  const slide = (d, want) => {
    let lo = -d, hi = d;
    for (let i = 0; i < 26; i++) { up = (lo + hi) / 2; place(d); toNdc(p, aspect, 0, -27, 0, out); if (out.y > want) lo = up; else hi = up; }
  };
  const fit = (pitch) => {
    p.pitch = pitch;
    let lo = 120, hi = 1500, wide = false;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2;
      slide(d, near);
      toNdc(p, aspect, 0, 200, 0, out);
      let over = out.y > far;
      wide = false;
      for (const [x, y] of SIDES) { toNdc(p, aspect, x, y, 0, out); if (Math.abs(out.x) > halfW) { over = true; wide = true; } }
      if (over) lo = d; else hi = d;
    }
    // Narrow windows run out of width first: share the spare height above and below the field.
    toNdc(p, aspect, 0, 200, 0, out);
    const spare = Math.max(0, far - out.y);
    if (spare > 0.02) slide((lo + hi) / 2, near + spare * 0.55);
    return Math.tan(limbElevation(0, p.h, p.z, 0) + p.pitch) / Math.tan(p.fov * RAD * 0.5);
  };
  let lo = 22 * RAD, hi = 74 * RAD;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (fit(m) > horizon) hi = m; else lo = m; }
  fit((lo + hi) / 2);
  toNdc(p, aspect, 0, 90, 0, out);
  p.x = -((left + right) / 2) * Math.tan(p.fov * RAD * 0.5) * aspect * (Math.hypot(p.h, p.z + 90));
  p.gx = 0; p.gy = 78; p.gs = 138; p.haze = Math.hypot(p.h, p.z) * 0.95; p.moonAz = lerp(-0.33, -0.17, tall) * moon.az; p.moonEl = lerp(0.082, 0.1, tall) * moon.el; p.road = lerp(0.06, 0.03, tall);
  return p;
}

// --- Composed views -----------------------------------------------------------------------------------
// Each is written twice, for wide and for tall windows, and mixed between.
const VIEWS = {
  title: {
    wide: (p) => lookFrom(p, 27, 7.5, -78, -24, 25, 40, 47, { gx: 0, gy: -10, gs: 120, haze: 90, moonAz: -0.86, moonEl: 0.36 }),
    tall: (p) => lookFrom(p, 8, 9, -128, -2, 39, 30, 50, { gx: 0, gy: -20, gs: 125, haze: 130, moonAz: -0.2, moonEl: 0.42 }),
  },
  dusk: {
    wide: (p) => lookFrom(p, 64, 19, -58, -40, 13, 58, 40, { gx: 0, gy: 0, gs: 125, haze: 110, moonAz: 0.35, moonEl: 0.3 }),
    tall: (p) => lookFrom(p, 72, 27, -96, -18, 21, 40, 48, { gx: 0, gy: 0, gs: 130, haze: 140, moonAz: 0.1, moonEl: 0.4 }),
  },
  dawn: {
    wide: (p) => lookFrom(p, -58, 34, -74, 40, 5, 74, 41, { gx: 0, gy: 10, gs: 130, haze: 130, moonAz: -0.6, moonEl: 0.5 }),
    tall: (p) => lookFrom(p, -52, 44, -112, 16, 14, 60, 50, { gx: 0, gy: 0, gs: 130, haze: 170, moonAz: -0.6, moonEl: 0.5 }),
  },
  day: {
    wide: (p) => lookFrom(p, 50, 25, -62, -14, 16.5, 8, 41, { gx: 0, gy: 0, gs: 110, haze: 90, moonAz: -0.9, moonEl: 0.5 }),
    tall: (p) => lookFrom(p, 52, 33, -72, -2, 13, 4, 46, { gx: 0, gy: 0, gs: 115, haze: 110, moonAz: -0.9, moonEl: 0.5 }),
  },
  ending: {
    wide: (p) => lookFrom(p, -26, 60, -122, 8, 2, 130, 44, { gx: 0, gy: 70, gs: 140, haze: 210, moonAz: -0.34, moonEl: 0.16 }),
    tall: (p) => lookFrom(p, -16, 92, -178, 6, 2, 110, 52, { gx: 0, gy: 60, gs: 145, haze: 260, moonAz: -0.2, moonEl: 0.18 }),
    // While the last page is read the eye climbs and goes after what is leaving.
    later: {
      start: 4, end: 38,
      wide: (p) => lookFrom(p, -40, 122, -128, -9, 0, 176, 35, { gx: 0, gy: 120, gs: 150, haze: 300, moonAz: -0.34, moonEl: 0.16 }),
      tall: (p) => lookFrom(p, -30, 150, -150, -12, 0, 150, 46, { gx: 0, gy: 110, gs: 150, haze: 330, moonAz: -0.2, moonEl: 0.18 }),
    },
  },
};
const MOVE = { watch: 3.6, title: 3, dusk: 3, dawn: 5.5, day: 3.2, ending: 7 }; // seconds to arrive

export function createCameraRig() {
  const camera = new THREE.PerspectiveCamera(40, 1, 1.5, 4200);
  camera.rotation.order = 'YXZ';
  const from = makePose(), to = makePose(), now = makePose(), far = makePose(), a = makePose(), b = makePose(), byHand = makePose();
  const safe = { top: 0, right: 0, bottom: 0, left: 0 }, moon = { az: 1, el: 1 };
  const v = new THREE.Vector3(), limb = new THREE.Vector3();
  let W = 960, H = 540, mode = null, k = 1, span = 1, stay = 0, dirty = true, snap = true, shake = 0, seed = 0, held = 0;   // held: how far off the thing is that a camera held by hand looks at, or 0
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

  function compose(view, p) {
    const tall = smoothstep(1.35, 0.75, W / H);
    view.wide(a); view.tall(b);
    for (const key of KEYS) p[key] = lerp(a[key], b[key], tall);
    // Very wide windows see too much sideways: come in a little.
    p.fov -= 6 * smoothstep(1.9, 2.6, W / H);
  }
  function solve() {
    if (!VIEWS[mode]) { solveWatch(to, W, H, safe, moon); return; }
    compose(VIEWS[mode], to);
    if (VIEWS[mode].later) compose(VIEWS[mode].later, far);
  }

  // Puts the eye there, never under the waves, and works out the horizon it sees.
  function place(fov, x, h, z, yaw, pitch, roll) {
    camera.fov = fov;
    camera.position.set(x, Math.max(h, 2.5 - bendDrop(x, -z)), z);
    camera.rotation.set(-pitch, -yaw, roll);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    // The dip of the horizon as a parabola in azimuth: exact at the middle and near both edges of the picture.
    const he = Math.min(1.1, Math.atan(Math.tan(fov * RAD * 0.5) * camera.aspect) * 1.02 + 0.06), y = camera.position.y;
    const m0 = limbElevation(x, y, z, yaw), m1 = limbElevation(x, y, z, yaw - he), m2 = limbElevation(x, y, z, yaw + he);
    limb.set(m0, (m2 - m1) / (2 * he), (m1 + m2 - 2 * m0) / (2 * he * he));
  }

  const rig = {
    camera, limb,
    get pose() { return held ? byHand : now; },
    // From the eye to the middle of what it looks at.
    get reach() { return held || Math.hypot(now.h, now.z + 90); },
    resize(w, h) { W = Math.max(1, w); H = Math.max(1, h); camera.aspect = W / H; dirty = true; },
    setSafeArea(s) {
      if (s.top === safe.top && s.right === safe.right && s.bottom === safe.bottom && s.left === safe.left) return;
      Object.assign(safe, { top: s.top || 0, right: s.right || 0, bottom: s.bottom || 0, left: s.left || 0 });
      dirty = true;
    },
    // Where tonight's moon hangs, as a share of its usual heading and height.
    setMoon(az, el) { moon.az = az; moon.el = el; dirty = true; },
    cut() { snap = true; },
    kick(power) { shake = Math.min(1.6, shake + power); },
    // For pictures taken from outside the game (tools/film.mjs): the eye is exactly there until hold(null) gives it back.
    // { from: [x, h, y], at: [x, h, y], fov, haze }: simulation units, heights above the sea at that place, haze (where it
    // begins) may be left out.
    hold(shot) {
      held = 0;
      if (!shot) return;
      const [x, h, y] = shot.from, [tx, th, ty] = shot.at, flat = Math.hypot(tx - x, ty - y), dist = Math.max(1, Math.hypot(flat, th - h));
      const gs = clamp(9 * h, 48, 138), on = Math.min(1, (0.85 * gs) / Math.max(flat, 1));   // the lower the eye, the finer the sea before it
      lookFrom(byHand, x, h - bendDrop(x, y), y, tx, th - bendDrop(tx, ty), ty, shot.fov ?? 40, {
        gx: lerp(x, tx, on), gy: lerp(y, ty, on), gs, haze: shot.haze ?? clamp(0.9 * dist, 60, 300), moonAz: now.moonAz, moonEl: now.moonEl, road: now.road,
      });
      held = dist;
      place(byHand.fov, byHand.x, byHand.h, byHand.z, byHand.yaw, byHand.pitch, 0);
    },

    // still: for reduced motion, and for a picture that something else is drawn over. No breath, no parallax, no shake, no
    // journey: where a view would travel, it stands most of the way along from the start.
    update(dt, time, want, still) {
      if (want !== mode) {
        Object.assign(from, now); mode = want; k = 0; stay = 0; span = MOVE[want] || 3; dirty = true;
      } else if (dirty && k >= 1) snap = true;
      if (dirty) { solve(); dirty = false; }
      if (snap || still) { k = 1; snap = false; }
      if (still) shake = 0;
      k = Math.min(1, k + dt / span);
      const e = k * k * k * (k * (k * 6 - 15) + 10);
      for (const key of KEYS) now[key] = lerp(from[key], to[key], e);
      now.yaw = from.yaw + wrapAngle(to.yaw - from.yaw) * e;
      stay += dt;
      const later = VIEWS[mode]?.later;
      if (later) { const g = still ? 0.7 : smoothstep(later.start, later.end, stay); for (const key of KEYS) now[key] = lerp(now[key], far[key], g); }

      // Breath and parallax: enough to feel the depth, never enough to move the aim.
      let x = now.x, h = now.h, z = now.z, yaw = now.yaw, pitch = now.pitch, roll = 0;
      if (!still) {
        const play = mode === 'watch', reach = Math.hypot(now.h, now.z), amp = play ? 0.0035 : 0.011;
        pointer.sx = damp(pointer.sx, play ? pointer.x : 0, 1.6, dt); pointer.sy = damp(pointer.sy, play ? pointer.y : 0, 1.6, dt);
        const sx = Math.sin(time * 0.19) * 0.7 + Math.sin(time * 0.083 + 2) * 0.6, sy = Math.sin(time * 0.151 + 1) * 0.6;
        const ox = (sx * amp + pointer.sx * 0.016) * reach, oh = (sy * amp * 0.6 - pointer.sy * 0.008) * reach;
        x += ox * Math.cos(yaw); z += ox * Math.sin(yaw); h += oh;
        yaw -= ox / (reach * 1.35); pitch += oh / (reach * 1.35);
        shake = damp(shake, 0, 5.2, dt);
        if (shake > 0.003) {
          seed += dt * 34;
          const s = shake * shake * 0.0075 + shake * 0.002;
          yaw += Math.sin(seed * 1.13) * s; pitch += Math.sin(seed * 1.71 + 2) * s; roll += Math.sin(seed * 0.93 + 4) * s * 0.7;
        }
      }
      if (held) place(byHand.fov, byHand.x, byHand.h, byHand.z, byHand.yaw, byHand.pitch, 0);
      else place(now.fov, x, h, z, yaw, pitch, roll);
    },

    // CSS pixels to the calm sea. Remembers the pointer, which drives the parallax.
    pick(cx, cy) {
      const nx = (cx / W) * 2 - 1, ny = 1 - (cy / H) * 2;
      pointer.x = clamp(nx, -1, 1); pointer.y = clamp(ny, -1, 1);
      v.set(nx, ny, 0.5).applyMatrix4(camera.projectionMatrixInverse).transformDirection(camera.matrixWorld);
      const o = camera.position;
      return pickSea(o.x, o.y, o.z, v.x, v.y, v.z, 2200);
    },
    project(x, y, h = 0) {
      const drop = bendDrop(x, y);
      v.set(x, h - drop, -y).applyMatrix4(camera.matrixWorldInverse);
      const depth = -v.z, scale = depth > 0 ? H / 2 / Math.tan(camera.fov * RAD * 0.5) / depth : 0;
      v.applyMatrix4(camera.projectionMatrix);
      const px = (v.x * 0.5 + 0.5) * W, py = (0.5 - v.y * 0.5) * H;
      return { x: px, y: py, scale, visible: depth > 0 && px >= 0 && px <= W && py >= 0 && py <= H };
    },
  };
  return rig;
}
