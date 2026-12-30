// Everything the game can ever draw, built and drawn once behind the opening screen. A driver may take a second over one
// shader, and it leaves that until the first time the thing is needed: the first rocket, the Merrow coming up, the last page.
import * as THREE from 'three';

const LIMIT = 6000;   // milliseconds; after that the game begins all the same, and what is left is built when it is needed
const rest = (ms) => new Promise((done) => setTimeout(done, ms));   // not a frame callback, for those stop in a hidden tab

// One small triangle with every attribute any of the materials may ask for.
function makeShape() {
  const g = new THREE.BufferGeometry();
  for (const [name, k] of [['normal', 3], ['color', 3], ['aux', 4], ['win', 1]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * k), k));
  return g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
}

// scenes   { world, maps }: the world itself, and those that are drawn into maps of the sea
// absent   materials of things that only some nights bring, so that nothing in the world wears them yet
// passes   { steps, finish }: the materials that make the picture out of the light
// doubles  [material, define]: those that exist in two qualities, told apart by a define that is 0 or 1
export function createWarmUp(renderer, camera, { scenes, absent, passes, doubles }) {
  const gl = renderer.getContext();
  let over = false, going = null;

  function build(props) {
    const flip = () => { for (const [m, define] of doubles) { m.defines[define] = 1 - m.defines[define]; m.needsUpdate = true; } };
    const compile = () => { for (const s of [scenes.world, ...scenes.maps, props]) renderer.compile(s, camera); };
    flip(); compile();
    flip(); compile();   // the one in use comes last
  }

  // Until the graphics card has really done what it was asked to.
  async function settled() {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    do await rest(1); while (!over && fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED);
    gl.deleteSync(fence);
  }

  async function work(samples) {
    const shape = makeShape(), props = new THREE.Scene(), one = new THREE.Scene();
    const probe = (type, more) => new THREE.WebGLRenderTarget(16, 16, { type, depthBuffer: false, ...more });
    const world = probe(THREE.HalfFloatType, { samples, depthBuffer: true }), light = probe(THREE.HalfFloatType), map = probe(THREE.UnsignedByteType);
    try {
      for (const m of [...absent, ...passes.steps, passes.finish]) props.add(new THREE.Mesh(shape, m));
      build(props);
      while (!over && !renderer.info.programs.every((p) => p.isReady())) await rest(15);

      // Some of the work is only done for the first drawing, with the kind of picture that is drawn into. So each thing is
      // drawn once, alone, with a breath after it in which the page can move. The rare ones go first: should the time run
      // out, what is left is what the opening picture needs anyway.
      const jobs = [], known = new Set();
      const add = (object, target) => {
        const key = object.material.uuid + !!object.isInstancedMesh;
        if (!known.has(key)) jobs.push([object, target]);
        known.add(key);
      };
      for (const m of absent) add(new THREE.Mesh(shape, m), world);
      for (const s of scenes.maps) for (const o of s.children) add(o, map);
      for (const o of scenes.world.children) add(o, world);
      for (const m of passes.steps) add(new THREE.Mesh(shape, m), light);
      add(new THREE.Mesh(shape, passes.finish), null);
      passes.finish.uniforms.uCurtain.value = 0;   // the last pass goes to the real canvas: black
      for (const [object, target] of jobs) {
        if (over) break;
        const stand = object.isInstancedMesh ? new THREE.InstancedMesh(object.geometry, object.material, 1) : new THREE.Mesh(object.geometry, object.material);
        stand.frustumCulled = false;
        one.add(stand);
        renderer.setRenderTarget(target);
        renderer.render(one, camera);
        one.remove(stand);
        if (stand.isInstancedMesh) stand.dispose();
        await settled();
      }
    } finally {
      over = true;
      renderer.setRenderTarget(null);
      passes.finish.uniforms.uCurtain.value = 1;
      shape.dispose();
      for (const t of [world, light, map]) t.dispose();
    }
  }

  return {
    // Always settles, and never with an error: a slow start is better than none.
    start(samples) { return (going ??= Promise.race([work(samples).catch(() => {}), rest(LIMIT).then(() => { over = true; })])); },
    stop() { over = true; },
  };
}
