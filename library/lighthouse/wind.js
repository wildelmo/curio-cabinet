import * as THREE from 'three';
import { GeoBag, mat, tube } from '../core/geometry.js';
import { COURSE, TAU, TOWER } from './dimensions.js';
import { swell } from './sea.js';

export function cutter(mats, wake) {
  const b = new GeoBag();
  const rope = (from, to, r, color = 0x573522) =>
    b.add(tube([from, to], r, { segments: 1, radial: 6 }), null, 'paint', color);
  // Pinch the ends of successive strakes into a pointed bow and a transom.
  function strake(y, h, beam, color) {
    const g = new THREE.CylinderGeometry(1, 0.87, h, 24);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setXYZ(i, 2.92 * x, y + p.getY(i) + x*x*.34, p.getZ(i)*beam*(1-.55*x));
    }
    g.computeVertexNormals();
    b.add(g, null, 'paint', color);
  }
  strake(-.14, 1.13, .91, 0x0a2a42);
  strake(.43, .19, .97, 0xffb444);
  strake(.62, .22, 1, 0xaa3221);
  strake(.76, .09, 1.03, 0xffdc99);
  rope([.28,.72,0],[.28,8.87,0],.085);
  rope([1.4,.82,0],[3.72,1.53,0],.07);
  rope([.28,8.56,0],[3.72,1.53,0],.027);
  rope([.28,8.56,0],[-2.85,1.06,0],.027);
  rope([.28,1.55,0],[-3.1,1.76,0],.07);
  // Billowed panels with a contrasting reef band sewn across the sail.
  for (const side of [-1,1]) {
    const sail = new THREE.PlaneGeometry(1, 1, 10, 14);
    const p = sail.attributes.position, colors = [];
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + .5, v = .5 - p.getY(i);
      const w = side > 0 ? v * 3.03 : .36 + 2.84*v;
      const x = .28 + side * (.13 + w*u);
      const y = 1.62 + (1-v)*(side > 0 ? 5.98 : 6.79) + u*.21;
      p.setXYZ(i, x, y, .68 * Math.sin(Math.PI*u) * Math.sqrt(v));
      const band = v > .62 && v < .75;
      colors.push(...new THREE.Color(band ? 0xffb447 : side > 0 ? 0xffedbe : 0xe43b20).toArray());
    }
    sail.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    sail.computeVertexNormals();
    b.add(sail, null, 'canvas');
  }
  const flag = new THREE.Shape();
  flag.moveTo(0,0);
  flag.lineTo(-1.55,.36);
  flag.lineTo(0,.64);
  b.add(new THREE.ShapeGeometry(flag), mat(.28,8.23,0), 'canvas', 0xff4824);
  const boat = b.build(mats, { name: 'cutter', castShadow: false });
  function update(t) {
    const a = t * .121 - .74, c = Math.cos(a), s = Math.sin(a);
    const x = COURSE * s, z = COURSE * c;
    const bow = swell(x + 2*c, z - 2*s, t), stern = swell(x - 2*c, z + 2*s, t);
    const y = (bow + stern + swell(x,z,t)*2)/4;
    boat.position.set(x, y, z);
    boat.rotation.set(.1 + .095*Math.sin(t*1.61), a, Math.atan((bow-stern)/4), 'YZX');
    wake.value.set(x,z,c,-s);
  }
  return { boat, update };
}

// One draw for the whole flock. Each wing folds about the body, with the
// flex increasing towards the dark primaries. Bodies point along local +x.
export function gulls(kit) {
  const b = new GeoBag();
  b.add(new THREE.SphereGeometry(1, 10, 6), mat(0,0,0,0,0,0,.53,.16,.18), 'bird', 0xfff8e5);
  b.add(new THREE.SphereGeometry(.17, 8, 5), mat(.39,.09,0), 'bird', 0xffffff);
  b.add(new THREE.ConeGeometry(.074,.28,6), mat(.62,.07,0,0,0,-1.64), 'bird', 0xff9f26);
  b.add(new THREE.ConeGeometry(.24,.53,5), mat(-.51,.03,0,0,0,-Math.PI/2,1,1,.29), 'bird', 0xffffff);
  for (const s of [-1,1]) {
    const wings = [[0,.08,.05,.47],[.08,.25,.77,.39],[-.19,.19,1.36,.29],[-.54,.12,1.96,.035]];
    for (let j=1; j<wings.length; j++) {
      const pts = [];
      for (const [x,y,z,w] of wings.slice(j-1,j+1)) pts.push(x-w/2,y,z*s,x+w/2,y,z*s);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
      g.setIndex([0,1,2,2,1,3]);
      b.add(g, null, 'bird', j === 3 ? 0x243343 : 0xffffff);
    }
  }
  const time = { value: 0 };
  const bird = kit.paint({ side: THREE.DoubleSide });
  bird.onBeforeCompile = shader => {
    shader.uniforms.time = time;
    shader.vertexShader = 'uniform float time;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', /* glsl */ `
      vec3 transformed = position;
      float t = time + float(gl_InstanceID) * 2.43;
      float angle = .12 + .44 * sin(t*6.4-abs(position.z)*.41) * smoothstep(-.4,.5,sin(t*1.7));
      float span = max(0.,abs(position.z)-.18);
      transformed.y += span*sin(angle);
      transformed.z += sign(position.z)*span*(cos(angle)-1.);`);
  };
  const geo = b.build({ bird }).children[0].geometry;
  const flock = new THREE.InstancedMesh(geo, bird, 6);
  flock.frustumCulled = false;
  flock.name = 'gulls';
  const pose = new THREE.Object3D();
  function update(t) {
    time.value = t;
    for (let i = 0; i < flock.count; i++) {
      const a = i * TAU / flock.count + t * (.34 + .017*i);
      const r = 9 + (i%3)*2;
      pose.position.set(TOWER.x + r*Math.sin(a), 19 + i*1.52 + 1.3*Math.cos(2*a), TOWER.z + r*Math.cos(a));
      pose.rotation.set(-.34 + .13*Math.cos(a), a, -.14*Math.sin(2*a), 'YXZ');
      pose.scale.setScalar(.66 + i*.039);
      pose.updateMatrix();
      flock.setMatrixAt(i, pose.matrix);
    }
    flock.instanceMatrix.needsUpdate = true;
  }
  return { flock, update };
}
