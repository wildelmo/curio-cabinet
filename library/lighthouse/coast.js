import * as THREE from 'three';
import { GeoBag, lathe, mat, beadRing, tube } from '../core/geometry.js';
import { mulberry32 } from '../core/random.js';
import { SEA, RADIUS, TOWER, TAU } from './dimensions.js';

const gold = 0xffbf51, iron = 0x182637, red = 0xcf3125, ivory = 0xfff1ce, slate = 0x254658;
const timber = 0x76422e, light = 0xffb74c;
const { sin, cos, PI } = Math;

function box(b, color, x, y, z, w, h, d, ry = 0, rz = 0, key = 'paint') {
  b.add(new THREE.BoxGeometry(w, h, d), mat(x, y, z, 0, ry, rz), key, color);
}

function drum(b, color, x, y, z, bottom, top, height, n, key = 'paint') {
  b.add(new THREE.CylinderGeometry(top, bottom, height, n), mat(x, y, z), key, color);
}

function ring(b, radius, y, size, segments, color = gold, key = 'metal') {
  b.add(beadRing(radius, y, size, segments, 5), null, key, color);
}

export function compass(mats, hero) {
  const b = new GeoBag(), n = hero ? 96 : 32;
  b.add(lathe([[0, 0], [20.5, 0], [21.55, 0.38], [21.55, 0.8], [21, 1.16],
    [21, 2.32], [21.52, 2.6], [21.52, 3], [0, 3]], n), null, 'paint', 0x102e42);
  for (const y of [0.6, 2.85]) ring(b, 21.5, y, 0.15, n);
  if (hero) {
    for (const y of [1.12, 2.36]) ring(b, 21.04, y, 0.056, n);
    for (let i = 0; i < 180; i++) {
      const a = TAU * i / 180;
      const r = 21.02, big = i % 5 === 0;
      box(b, gold, r * sin(a), 2.04, r * cos(a), big ? 0.095 : 0.045, big ? 0.52 : 0.23, 0.06, a, 0, 'metal');
      if (big) box(b, gold, r * sin(a), 1.47, r * cos(a), 0.24, 0.24, 0.08, a, PI / 4, 'metal');
    }
  }
  const base = b.build(mats, { name: 'compass', castShadow: false });
  if (!hero) return { base };
  const wheel = new GeoBag();
  wheel.add(new THREE.TorusGeometry(1.05, 0.15, 6, 32), null, 'metal', gold);
  wheel.add(new THREE.CylinderGeometry(0.46, 0.46, 1.2, 16), mat(0, 0, -0.29, PI / 2), 'metal', gold);
  wheel.add(new THREE.SphereGeometry(0.32, 10, 6), mat(0, 0, 0.3), 'paint', 0x009a9d);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    box(wheel, gold, 0.78 * sin(a), 0.78 * cos(a), 0, 0.13, 1.5, 0.14, 0, -a, 'metal');
    wheel.add(new THREE.SphereGeometry(0.16, 6, 4), mat(1.5 * sin(a), 1.5 * cos(a), 0), 'metal', gold);
  }
  const key = wheel.build(mats, { name: 'helm', castShadow: false });
  key.position.set(0, 1.76, RADIUS + 0.84);
  const proxy = new THREE.Mesh(new THREE.SphereGeometry(2.3, 8, 6), mats.proxy);
  key.add(proxy);
  base.add(key);
  return { base, key, proxy };
}

// The rock is a set of tilted basalt columns. The grass caps use the same
// footprint, so they follow the edges even at the bottom of the steps.
export async function headland(ctx, mats, hero) {
  const b = new GeoBag(), rnd = mulberry32(144);
  function cliff(x, z, top, r, grass = true) {
    const y = SEA - 0.85, h = top - y;
    const color = [0x303448, 0x41465b, 0x535263, 0x313d52, 0x49586a][Math.floor(5 * rnd())];
    const a = rnd() * TAU;
    const g = new THREE.CylinderGeometry(r, r * 1.26, h, 7);
    g.rotateY(a);
    const tilt = (rnd() - 0.5) * 0.52;
    g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, tilt, -0.13, 0, 0));
    b.add(g, mat(x - tilt * h / 2, y + h / 2, z + 0.13 * h / 2), 'stone', color);
    if (grass) {
      const cap = new THREE.CylinderGeometry(r * 0.95, r * 1.03, 0.32, 7);
      b.add(cap, mat(x, top + 0.05, z, 0, a), 'paint', rnd() < 0.5 ? 0x67934c : 0x889a43);
    }
  }
  cliff(TOWER.x, TOWER.z, 11.4, 4.5);
  cliff(1, -4.5, 9.3, 4.8);
  for (let i = 0; i < (hero ? 68 : 15); i++) {
    const a = i * 2.4;
    const k = 0.66 + rnd() * 0.34;
    const x = -2 + 10 * cos(a) * k, z = -4 + 6.4 * sin(a) * k;
    const top = 5.1 + 3.1 * (1 - k) + rnd() * 2.1 + (x < -2 ? 1.3 : 0);
    cliff(x, z, top, (hero ? 0.8 : 1.6) + rnd() * 1.2, top > 6.5);
  }
  if (hero) {
    for (let i = 0; i < 60; i++) {
      const a = rnd() * TAU;
      cliff(-2 + 11.5 * cos(a), -4 + 7.5 * sin(a), 4.5 + rnd() * 1.8, 0.44 + rnd() * 0.86, false);
    }
    await ctx.step();
    // Broken outcrops at the waterline, with the sun on the upper edges.
    for (let i = 0; i < 110; i++) {
      const a = rnd() * TAU;
      const x = -2 + 11.7 * cos(a), z = -4 + 7.8 * sin(a);
      const r = 0.17 + rnd() * 0.68;
      b.add(new THREE.IcosahedronGeometry(r), mat(x, 4.88, z, rnd(), a, 0, 1, 1 + rnd(), 1), 'stone', i % 2 ? 0x687178 : 0x3a4254);
    }
    // A flight of timber steps down the cliff to the landing.
    const start = .49, run = (6.8 - start) / 22;
    box(b, timber, -5.2, 11.65, -.53, 1.62, .2, 2.1);
    for (const x of [-5.9, -4.5]) {
      b.add(tube([[x, 11.41, start], [x, 5.29, 6.8]], .13, { segments: 1, radial: 4 }), null, 'paint', timber);
    }
    for (let i = 0; i < 23; i++) {
      const y = 11.64 - i * 0.278, z = start + i * run;
      box(b, i % 2 ? 0xbd8654 : 0xdbad71, -5.2, y, z, 1.62, 0.21, run + .045);
      if (i % 3 === 0) for (const x of [-5.9, -4.5]) {
        box(b, timber, x, y - 0.4, z, 0.115, 2.55, 0.115);
        if (i < 21) b.add(tube([[x, y + 0.82, z], [x, y - 0.014, z + 3 * run]], 0.053, { segments: 1, radial: 4 }), null, 'paint', timber);
      }
    }
    for (let i = 0; i < 12; i++) box(b, 0xba8552, -5.2, 5.4, 7 + i * 0.32, 2.9, 0.2, 0.29);
    for (const x of [-6.5, -3.9]) for (const z of [7.3, 8.7, 10.3]) {
      drum(b, timber, x, 4.7, z, 0.14, 0.14, 2.9, 7);
      drum(b, ivory, x, 6.1, z, 0.16, 0.16, 0.22, 7);
    }
  }
  // Windbreak around the keeper's cottage
  for (const [x, z, y, h] of [[-8,-4,10,4],[-7.5,-6,10,5],[-3,-7,10,5.4],[4,-5,8,5],[3.8,-6.1,8,6],[5,-5.8,7,4],[2,-7,9,5],[-6,-7,10,3.5]]) {
    drum(b, timber, x, y + 0.3, z, 0.21, 0.12, 2, 6);
    for (let i = 0; i < 3; i++) drum(b, [0x124544, 0x166057, 0x308368][i], x, y + h * (0.42 + i * 0.19), z, h * (0.24 - 0.04 * i), 0, h * 0.53, 8);
  }
  if (hero) {
    // Heather and sea thrift around the open parts of both terraces.
    for (let i = 0; i < 150; i++) {
      const a = rnd() * TAU, r = 3.32 + rnd() * .8;
      const x = 1 + r * cos(a), z = -4.5 + r * sin(a);
      if (Math.abs(x - 1) < .95 && z > -4) continue;
      const h = .22 + rnd() * .54;
      b.add(new THREE.IcosahedronGeometry(1), mat(x,9.48,z,0,a,0,.44,h,.41), 'paint', [0x345f42,0x637f32,0x9da83c][i%3]);
      if (i%2) b.add(new THREE.IcosahedronGeometry(.14),mat(x,9.4+h,z),'paint',i%4===1 ? 0xffb85a : 0xffeaea);
    }
    await ctx.step();
    for (let i = 0; i < 175; i++) {
      const a = rnd() * TAU, r = 2.7 + rnd() * 1.26;
      const x = TOWER.x + r * cos(a), z = TOWER.z + r * sin(a);
      if (z > -3 && Math.abs(x - TOWER.x) < 1) continue;
      const size = 0.16 + rnd() * 0.36;
      b.add(new THREE.IcosahedronGeometry(size), mat(x, 11.58, z), 'paint', [0xe88850, 0x578332, 0xa8b43d, 0xf4bc38][i % 4]);
    }
    await ctx.step();
  }
  return b.build(mats, { name: 'headland' });
}

export function cottage(mats, hero) {
  const b = new GeoBag();
  box(b, ivory, 0, 1.4, 0, 4.8, 3, 3.5);
  const gable = new THREE.CylinderGeometry(2, 2, 3.5, 3).rotateX(PI / 2).rotateZ(PI);
  b.add(gable, mat(0, 2.85, 0, 0, 0, 0, 1.38, 0.88, 1), 'paint', ivory);
  for (const s of [-1, 1]) {
    box(b, red, s * 1.37, 3.56, 0, 3.28, 0.24, 4.25, 0, -s * 0.63);
    if (hero) {
      for (let i = 1; i < 9; i++) box(b, 0x9c3023, s * i * 0.32, 4.71 - i * 0.232, 0, 0.09, 0.11, 4.27, 0, -s * 0.63);
      for (const z of [-1.79, 1.79]) {
        box(b, slate, s * 1.46, 1.54, z, 1, 1.36, 0.16);
        box(b, light, s * 1.46, 1.54, z * 1.055, 0.78, 1.06, 0.06, 0, 0, 'lit');
        box(b, iron, s * 1.46, 1.54, z * 1.08, 0.07, 1.08, 0.05);
        box(b, iron, s * 1.46, 1.54, z * 1.08, 0.8, 0.07, 0.05);
      }
    }
  }
  box(b, slate, 0, 1.08, 1.82, 1.15, 2.16, 0.15);
  box(b, 0xbf7956, -1.54, 4, -0.85, 0.67, 2.7, 0.67);
  box(b, iron, -1.54, 5.32, -0.85, 0.84, 0.24, 0.84);
  if (hero) {
    // Clapboards, corner posts, shutters and the porch light.
    for (let i = 0; i < 12; i++) {
      box(b, 0xd6ba8e, 0, .17 + i*.23, 0, 4.83, .025, 3.54);
    }
    for (const side of [-1,1]) {
      for (const z of [-1.8,1.8]) {
        box(b, slate, 2.34*side,1.4,z,.16,2.8,.16);
        for (const sign of [-1,1]) {
          box(b, 0x27767b, 1.46*side + sign*.625,1.53,z,.24,1.3,.12);
        }
      }
      box(b, timber, side*1.37,3.56,2.135,3.28,.19,.12,0,-side*.63);
      box(b, 0x27767b, side*2.46,1.58,0,.12,1.48,1.52);
      box(b, light, side*2.54,1.58,0,.06,1.23,1.26,0,0,'lit');
      box(b, iron, side*2.58,1.58,0,.06,1.23,.07);
      box(b, iron, side*2.58,1.58,0,.06,.07,1.27);
    }
    box(b, 0x276975,0,1.05,1.92,.92,2,.1);
    box(b, light,0,1.51,1.99,.54,.53,.06,0,0,'lit');
    box(b,timber,0,2.27,1.91,1.42,.16,.62);
    box(b,slate,0,.16,2.08,1.52,.3,.63);
    b.add(new THREE.SphereGeometry(.078,8,5),mat(.33,.92,2.02),'metal',gold);
    for (const z of [-1.78,1.78]) {
      b.add(new THREE.CylinderGeometry(.47,.47,.12,18), mat(0,3.47,z,PI/2), 'paint',slate);
      b.add(new THREE.CylinderGeometry(.345,.345,.15,18), mat(0,3.47,z,PI/2), 'lit',light);
    }
  }
  const house = b.build(mats, { name: 'cottage' });
  house.position.set(0.88, 9.48, -3.74);
  house.rotation.y = 0.24;
  return house;
}

export function lighthouse(mats, hero) {
  const b = new GeoBag(), n = hero ? 40 : 14;
  const radius = y => 2.24 - y * 0.066;
  for (let i = 0; i < 5; i++) {
    const y = i * 2.4;
    drum(b, i % 2 ? red : ivory, 0, y + 1.2, 0, radius(y), radius(y + 2.4), 2.4, n);
    if (!hero) continue;
    for (let j = 0; j < 4; j++) {
      const a = j * PI / 2 + (i % 2) * 0.78;
      const door = !i && !j;
      const h = door ? 2.02 : 1.08, r = radius(y + 1);
      const panel = (color, dy, d, w, height, key) =>
        box(b, color, (r + d) * sin(a), y + (door ? 1 : 1.2) + dy, (r + d) * cos(a), w, height, 0.14, a, 0, key);
      panel(slate, 0, 0.035, door ? 1.18 : 0.76, h);
      panel(door ? 0x16767b : light, 0, 0.12, door ? 0.99 : 0.55, h - 0.18, door ? 'paint' : 'lit');
      panel(iron, 0, 0.21, 0.055, h - 0.18);
      panel(iron, 0.04, 0.21, 0.58, 0.07);
      panel(ivory, h / 2 + 0.05, 0.1, door ? 1.33 : 0.92, 0.14);
      if (!door) panel(iron, -h / 2, 0.15, 0.94, 0.11);
    }
  }
  if (hero) {
    for (let i = 1; i < 30; i++) {
      const y = i * .4;
      const color = Math.floor(i / 6) % 2 ? 0x9f241c : 0xe5d2ab;
      b.add(new THREE.CylinderGeometry(radius(y)+.012, radius(y)+.012,.024, n,1,true), mat(0,y,0), 'paint',color);
    }
    for (let i = 0; i < 12; i++) {
      const a = TAU * i / 12;
      box(b, iron, 1.66*sin(a),11.62,1.66*cos(a),.14,1.57,.18,a,0);
      b.add(tube([[1.62*sin(a),10.96,1.62*cos(a)],[2.39*sin(a),12.28,2.39*cos(a)]],.084,{segments:1,radial:5}),null,'paint',iron);
      b.add(tube([[1.89*sin(a),15.61,1.89*cos(a)],[.32*sin(a),16.79,.32*cos(a)]],.052,{segments:1,radial:4}),null,'metal',gold);
    }
    ring(b,1.9,15.5,.07,n);
    ring(b,2.24,.62,.08,n,slate,'paint');
  }
  drum(b, slate, 0, 0.14, 0, 2.48, 2.42, 0.39, n);
  drum(b, slate, 0, 11.92, 0, 1.52, 2.4, 0.77, n);
  drum(b, iron, 0, 12.36, 0, 2.57, 2.57, 0.24, n);
  drum(b, red, 0, 12.85, 0, 1.6, 1.5, 0.8, n);
  drum(b, 0xffd584, 0, 14.3, 0, 1.21, 1.21, 2.08, n, 'lit');
  if (hero) {
    for (let i = 0; i < 18; i++) {
      const a = i * TAU / 18;
      drum(b, iron, 2.42 * cos(a), 13, 2.42 * sin(a), 0.048, 0.048, 1.12, 5);
      if (i % 2) drum(b, iron, 1.45 * cos(a), 14.3, 1.45 * sin(a), 0.075, 0.075, 2.35, 6);
    }
    for (const y of [12.48, 13, 13.55]) ring(b, 2.42, y, 0.055, n);
    for (let i = 0; i < 9; i++) ring(b, 1.23, 13.32 + i * 0.24, 0.047, 24, 0xff9c31, 'lit');
    ring(b, 1.46, 14.3, 0.041, 32, iron, 'paint');
  }
  drum(b, iron, 0, 15.5, 0, 1.86, 1.9, 0.23, n);
  drum(b, red, 0, 16.16, 0, 1.93, 0.32, 1.2, n);
  drum(b, gold, 0, 17.36, 0, 0.14, 0.05, 1.5, 8, 'metal');
  b.add(new THREE.SphereGeometry(0.29, 10, 6), mat(0, 16.9, 0), 'metal', gold);
  const tower = b.build(mats, { name: 'lighthouse' });
  tower.position.set(TOWER.x, TOWER.floor, TOWER.z);
  return tower;
}
