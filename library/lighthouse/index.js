import * as THREE from 'three';
import { Emitter, Timeline, ease } from '../core/asset.js';
import { MaterialKit } from '../core/materials.js';
import { disposeDeep, GeoBag, mat } from '../core/geometry.js';
import { compass, headland, lighthouse, cottage } from './coast.js';
import { ocean, beacon } from './sea.js';
import { cutter, gulls } from './wind.js';
import { humpback } from './whale.js';
import { RADIUS, SEA } from './dimensions.js';

export const info = {
  id: 'lighthouse',
  name: 'Le Phare des Baleines',
  maker: 'A clockwork seascape from the Atlantic coast',
  blurb: 'Wind the helm to light the beacon and play a sea shanty. Follow the cutter around the headland, then watch for a humpback breaching just beyond the jetty.',
  scale: 1 / 76,
  bounds: { center: [0, 12, 0], radius: 25 },
  life: { label: 'Up close', scale: 0.114, floor: -2, viewer: [0, 5.1], yaw: 0, focus: [0, 12, 0], hideHall: true, walkway: [2.91, 5.6] },
};

const melody = [50, 57, 62, 66, 69, 0, 64, 62, 59, 57, 0, 0,
  55, 62, 66, 71, 69, 0, 66, 62, 64, 0, 0, 0];

export async function createLighthouse(ctx, { lod = 'hero' } = {}) {
  const hero = lod === 'hero';
  const root = new THREE.Group();
  root.name = 'lighthouse:' + lod;
  const events = new Emitter(), timeline = new Timeline();
  const state = { wind: 0, time: 0, speed: 0, assembled: !hero };
  const kit = new MaterialKit();
  const paint = kit.paint({ roughness: 0.64 });
  const mats = {
    paint, stone: kit.paint({ flatShading: true, roughness: 0.87 }),
    canvas: kit.paint({ side: THREE.DoubleSide }),
    metal: kit.paint({ metalness: .68, roughness: .28 }),
    lit: kit.track(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    proxy: kit.track(new THREE.MeshBasicMaterial({ visible: false })),
  };
  mats.lit.userData.noShadow = mats.paint.userData.noShadow = true;
  ctx.progress?.(.08, 'casting the compass');
  const { base, key, proxy } = compass(mats, hero);
  await ctx.step();
  const island = await headland(ctx, mats, hero);
  await ctx.step();
  const house = cottage(mats, hero), tower = lighthouse(mats, hero);
  root.add(base, island, house, tower);
  await ctx.step();
  const interactions = [];
  let animate = () => {};
  let boost = 0;
  if (hero) {
    ctx.progress?.(.52, 'raising the tide');
    const { mesh, u } = ocean(kit);
    const beam = beacon(kit);
    tower.add(beam);
    await ctx.step();
    const boat = cutter(mats, u.boat), birds = gulls(kit);
    await ctx.step();
    ctx.progress?.(.84, 'carving the flukes');
    const whale = humpback(kit, u.splash);
    const sea = new THREE.Group();
    sea.add(mesh, boat.boat, whale.group, whale.foam);
    root.add(sea, birds.flock);
    const rise = (object, start, duration) => {
      const y = object.position.y;
      timeline.add(start, duration, k => {
        object.visible = k > 0;
        object.scale.y = Math.max(.001, ease.outCubic(k));
        object.position.y = y * object.scale.y;
      });
    };
    rise(base, 0, .6);
    rise(sea, .27, .8);
    rise(island, .58, .91);
    rise(house, 1.12, .74);
    rise(tower, 1.4, 1.24);
    timeline.add(2.28, .42, k => { birds.flock.visible = k > 0; });
    timeline.cue(1.52, () => events.emit('sfx', { name: 'thunk' }));
    timeline.cue(2.72, () => {
      state.assembled = true;
      events.emit('assembled');
    }, true);
    interactions.push({
      id: 'wind', label: 'Turn the helm', kind: 'hold', proxy,
      onHold(dt) {
        if (!state.assembled) return;
        const before = state.wind;
        state.wind = Math.min(1, state.wind + dt * .28);
        key.rotation.z -= dt * 4;
        boost = 1;
        if (Math.floor(before * 32) !== Math.floor(state.wind * 32)) {
          events.emit('sfx', { name: 'ratchet' });
          events.emit('haptic', { strength: .22, ms: 12 });
        }
      },
    });
    let beat = -1;
    animate = (t, dt) => {
      u.time.value = t;
      boat.update(t);
      birds.update(t);
      whale.update(t);
      beam.rotation.y = 1.48 - .92*t;
      beam.material.uniforms.level.value = state.speed;
      beam.visible = state.speed > .02;
      key.rotation.z += dt * state.speed * .14;
      const tick = Math.floor(t * 2.4);
      if (tick !== beat && state.speed > .2) {
        beat = tick;
        const midi = melody[tick % melody.length];
        if (midi) events.emit('note', { midi, velocity: .56 * state.speed });
      }
    };
  } else {
    // On the pedestal all the finishes share enamel and the sea is still.
    const preview = new GeoBag();
    root.updateMatrixWorld();
    root.traverse(o => {
      if (o.isMesh) preview.add(o.geometry, o.matrixWorld, 'paint');
    });
    preview.add(new THREE.CylinderGeometry(RADIUS, RADIUS, SEA-3, 32), mat(0, (SEA+3)/2, 0), 'paint', 0x007997);
    root.clear();
    root.add(preview.build(mats, { name: 'coast', castShadow: false }));
  }
  function update(dt) {
    if (!hero) return;
    timeline.update(dt);
    state.speed += (Math.min(1, state.wind * 12) - state.speed) * (1 - Math.exp(-dt * 2));
    state.wind = Math.max(0, state.wind - state.speed * dt / 150);
    boost *= Math.exp(-1.2 * dt);
    if (state.assembled) state.time += dt * (.43 + .57 * state.speed + .65 * boost);
    animate(state.time, dt);
  }
  update(0);
  return {
    root, info, lod, state, events, timeline, interactions, update,
    assemble() { state.assembled = false; timeline.play(); },
    skipAssembly() { timeline.finish(); },
    wind(amount) { state.wind = Math.min(1, state.wind + amount); },
    dispose() { disposeDeep(root); kit.dispose(); events.clear(); },
  };
}
