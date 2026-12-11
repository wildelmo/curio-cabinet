import * as THREE from 'three';
import { GeoBag, mat, tube } from '../core/geometry.js';
import { mulberry32 } from '../core/random.js';
import { SEA, TAU } from './dimensions.js';

// Stations along the spine: x, centre height, half depth, half width.
// The rostrum is broad and flattened, the tail stock tall and narrow.
const stations = [
  [-5, 0.4, 0.12, 0.28], [-4.4, 0.19, 0.26, 0.22], [-3.4, 0.01, 0.45, 0.34],
  [-2.4, 0, 0.67, 0.59], [-1.3, 0.02, 0.94, 0.83], [0, 0.04, 1.09, 1],
  [1.1, 0, 1.14, 1.13], [2.1, -0.03, 1.04, 1.16], [3.1, -0.11, 0.86, 1.04],
  [4, -0.17, 0.63, 0.79], [4.54, -0.11, 0.37, 0.45], [4.75, -0.05, 0.03, 0.05],
];
function skin([x, y, h, w], angle, lift = 0) {
  return [x, y + (h + lift) * Math.cos(angle), (w + lift) * Math.sin(angle)];
}

function sculpt(kit) {
  const b = new GeoBag(), navy = 0x233c56, pearl = 0xb1d0d5;
  const n = 32;
  for (const [start, end, color] of [[-10, 10, navy], [10, 22, pearl]]) {
    const pos = [], index = [];
    stations.forEach((s, i) => {
      for (let j = start; j <= end; j++) {
        const k = pos.length / 3;
        pos.push(...skin(s, j * TAU / n));
        if (j < end && i < stations.length - 1) {
          const m = k + end - start + 1;
          index.push(k, k + 1, m, m, k + 1, m + 1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    b.add(g, null, 'skin', color);
  }
  // Ventral pleats, jaw line, eyes and the raised knobs on the snout.
  for (let j = 11; j <= 21; j++) {
    const pts = stations.slice(4).map(s => skin(s, j * TAU / n, 0.008));
    b.add(tube(pts, 0.023, { radial: 4, segments: 13 }), null, 'skin', 0x6b939f);
  }
  for (const side of [-1, 1]) {
    const jaw = stations.slice(7).map((s, i) => skin(s, side * (1.85 - i * 0.12), 0.008));
    b.add(tube(jaw, 0.048, { segments: 10 }), null, 'skin', 0x0c1829);
    const bead = (p, r, color) => b.add(new THREE.SphereGeometry(r, 8, 6), mat(...p), 'skin', color);
    bead([1.94, -0.24, side * 1.14], 0.143, 0xb99462);
    bead([1.96, -0.24, side * 1.2], 0.117, 0x020712);
    bead([2, -0.2, side * 1.3], 0.033, 0xffffff);
    for (const s of stations.slice(8, 11)) for (const angle of [0.36, 0.96]) {
      bead(skin(s, angle * side), 0.087, 0x648192);
    }
    // A foil gets thinner as it sweeps out towards its tip.
    for (const [points, color] of [
      [[[-4.75,.4,0, .38],[-4.9,.36,.55,.64],[-5.11,.33,1.26,.49],[-5.47,.48,2,.25],[-5.9,.73,2.49,.02]], navy],
      [[[.77,-.24,.77,.56],[.48,-.5,1.4,.5],[-.08,-.69,2,.44],[-1,-.8,2.71,.33],[-1.85,-.72,3.16,.17],[-2.27,-.56,3.31,.02]], pearl],
    ]) {
      const g = new THREE.CylinderGeometry(1, 1, 1, 10, points.length - 1, true);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const [x,y,z,r] = points[Math.floor(k / 11)];
        p.setXYZ(k, x + r * p.getX(k), y - r * 0.32 * p.getZ(k), z * side);
      }
      g.computeVertexNormals();
      b.add(g, null, 'skin', color);
    }
  }
  const fin = new THREE.Shape();
  fin.moveTo(-2.6, 0.55);
  fin.quadraticCurveTo(-2.1, 0.78, -2.54, 1.38);
  fin.quadraticCurveTo(-1.96, 1.34, -1.32, 0.78);
  b.add(new THREE.ExtrudeGeometry(fin, { depth: 0.13, bevelEnabled: false }), mat(0, 0, -0.065), 'skin', navy);
  const material = kit.paint({ side: THREE.DoubleSide, roughness: 0.29 });
  const phase = { value: 0 }, waterline = { value: new THREE.Vector4() };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { phase, waterline });
    shader.vertexShader = 'uniform float phase; uniform vec4 waterline;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', /* glsl */ `
      vec3 transformed = position;
      float tail = smoothstep(0.,6.,-position.x);
      transformed.y += 1.24 * tail * sin(phase + position.x * .5);
      transformed.y -= .21 * max(0.,abs(position.z)-1.) * sin(phase*.7);
      // Fold the submerged part into the opaque water, above the plinth.
      float depth = dot(waterline.xyz, transformed) + waterline.w;
      transformed += waterline.xyz * max(0.,-1.1-depth);`);
  };
  const group = b.build({ skin: material }, { name: 'humpback', castShadow: false });
  return { group, phase, waterline };
}

export function humpback(kit, splash) {
  const { group, phase, waterline } = sculpt(kit);
  const rnd = mulberry32(74);
  const drops = Array.from({ length: 112 }, () => {
    const a = TAU * rnd(), r = 1 + rnd() * 2.8;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 1.2 + rnd() * 3.6, delay: rnd() * 0.33 };
  });
  const foam = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), kit.paint({ vertexColors: false, color: 0xbdfaff }), drops.length);
  foam.name = 'spray';
  foam.frustumCulled = false;
  const m = new THREE.Matrix4();
  function update(time) {
    const t = time % 10;
    const u = (t - 2.15) / 1.6;
    const height = 4.35 - 6 * u * u;
    group.visible = Math.abs(u) < 1.38;
    if (group.visible) {
      group.position.set(7.4 + 4.9 * u, SEA + height, 8.1);
      group.rotation.set(0.6 * Math.sin(2.6*u) + 0.48, 0, -Math.atan(2.15 * u), 'ZXY');
      group.updateMatrix();
      const e = group.matrix.elements;
      waterline.value.set(e[1], e[5], e[9], height);
      phase.value = time * 3;
    }
    const landing = t > 2.5;
    const age = t - (landing ? 3.1 : 0.39);
    const x = landing ? 12.5 : 3.1;
    splash.value.set(x, 8.1, 1 + age * 2.12, age < 0 ? 0 : Math.max(0, 1 - age / 3.1));
    foam.visible = age > 0 && age < 1.73;
    if (!foam.visible) return;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i], k = (age - d.delay) / 1.4;
      const r = Math.max(0, 0.14 * (1 - k));
      const y = SEA + 4 * d.h * k * (1 - k);
      if (k < 0 || k > 1) m.makeScale(0, 0, 0);
      else m.makeScale(r, r * 1.86, r).setPosition(x + d.x * (0.38 + k), y, 8.1 + d.z * (0.38 + k));
      foam.setMatrixAt(i, m);
    }
    foam.instanceMatrix.needsUpdate = true;
  }
  return { group, foam, update };
}
