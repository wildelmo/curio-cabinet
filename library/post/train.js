import * as THREE from 'three';
import { GlowPoints } from '../core/glowPoints.js';
import { Work, brass, gold, ink, red, teal, TAU, honey } from './workshop.js';
import { track } from './book.js';

const length = 4.32, wheelR = .54;
const lamp = [2.23,2.17,0];
const engine = 0xb82139;

function vehicle(mats, type, hero) {
  const b = new Work();
  const color = [engine,teal,red,0x275377][type];
  const axis = Math.PI/2;
  b.box(ink,0,.75,0,4,.38,1.54);
  b.box(gold,0,.99,0,3.98,.11,1.97);
  b.box(color,0,1.12,0,3.95,.25,1.88);
  b.rod(ink,[-2.4,.75,0],[2,.75,0],.12);
  if (type===0) {
    // Brass-banded boiler, riveted smokebox and a flared stack.
    b.drum(red,.63,1.89,0,.72,.72,2.59,16,undefined,0,axis);
    for (const x of [-.5,.14,1.01,1.76]) b.drum(gold,x,1.89,0,.758,.758,.14,16,undefined,0,axis);
    b.drum(ink,1.96,1.89,0,.69,.69,.33,16,undefined,0,axis);
    b.drum(gold,2.15,1.89,0,.44,.44,.13,16,undefined,0,axis);
    b.orb(0xffefb3,...lamp,.23,.23,.23,'light',1);
    b.box(color,-1.22,2.01,0,1.55,1.87,1.94);
    b.box(ink,-1.24,3.01,0,1.91,.23,2.28);
    b.box(gold,-1.24,2.89,0,1.87,.08,2.29);
    for (const [y,r,t,h,c] of [[2.72,.37,.23,.54,ink],[3.16,.24,.49,.54,ink],[3.44,.53,.53,.14,gold]]) {
      b.drum(c,1.31,y,0,r,t,h,14);
    }
    b.orb(gold,.07,2.59,0,.31,.55,.31,undefined,1);
    for (let i=-4;i<=4;i++) b.rod(brass,[2,.93,i*.22],[2.53,.22,i*.25],.064);
  } else {
    b.box(color,0,1.93,0,3.72,1.65,1.9);
    b.box(ink,0,2.88,0,3.97,.26,2.22);
    b.box(gold,0,2.72,0,3.91,.1,2.2);
    b.box(0x463150,0,3.08,0,3.05,.23,1.53);
    for (const s of [-1,1]) b.box(brass,0,1.43,s*.958,3.74,.09,.06);
  }
  for (const s of [-1,1]) {
    for (const x of type===0?[-1.25]:[-1.31,-.44,.44,1.31]) {
      const w = type===0 ? 1.07 : .7;
      b.box(gold,x,2.14,s*.991,w,.96,.1);
      b.box(type%2===0?honey:0xffde8e,x,2.14,s*1.053,w-.15,.8,.05,0,'light');
      if (hero) {
        b.box(ink,x,2.28,s*1.09,w-.1,.06,.05);
        b.box(ink,x,2.14,s*1.09,.05,.84,.05);
      }
    }
    if (!hero) for (const x of [-1.3,1.3]) b.drum(ink,x,wheelR,s*.8,wheelR,wheelR,.25,8,undefined,axis);
    if (hero && !type) {
      b.rod(gold,[-.62,1.64,s*.75],[1.77,1.64,s*.75],.075);
      b.drum(ink,.71,1.88,s*.744,.31,.31,.05,10,undefined,axis);
      b.star(.71,1.88,s*.78,.22);
    }
    if (hero && type) {
      for (const x of [-1.8,1.8]) b.box(gold,x,1.98,s*.98,.07,1.45,.12);
    }
  }
  return b.finish(mats,type ? 'mail car '+type : 'locomotive');
}

export async function train(ctx,kit,mats,hero) {
  const root = new THREE.Group();
  const cars=[];
  for (let i=0;i<(hero?4:3);i++) {
    const car=vehicle(mats,i,hero);
    cars.push(car);
    root.add(car);
    await ctx.step();
  }
  if (!hero) {
    cars.forEach((car,i)=>track(6-i*length,car));
    return { root };
  }
  const b = new Work();
  b.drum(ink,0,0,0,wheelR,wheelR,.17,16,undefined,Math.PI/2);
  for (const s of [-1,1]) {
    b.drum(red,0,0,s*.1,.45,.45,.06,14,undefined,Math.PI/2);
    for (let j=0;j<4;j++) b.box(gold,0,0,s*.14,.064,.84,.046,j*TAU/8);
    b.orb(brass,0,0,s*.19,.15);
  }
  const wheel = b.finish(mats,'wheel').children[0];
  const wheels = new THREE.InstancedMesh(wheel.geometry,wheel.material,18);
  wheels.name='turning wheels';
  wheels.frustumCulled=false;
  root.add(wheels);
  const mist = new GlowPoints(kit,43,{name:'steam',additive:false,core:.88,soft:1.3});
  const lights = new GlowPoints(kit,12,{name:'carriage lights'});
  root.add(mist.mesh,lights.mesh);
  const v=new THREE.Vector3(), pose=new THREE.Object3D(), m=new THREE.Matrix4(), axle=new THREE.Matrix4();
  function update(d,t) {
    let k=0,l=0;
    for (let i=0;i<cars.length;i++) {
      const car=track(d-length*i,cars[i]);
      for (const s of [-1,1]) {
        for (const x of i ? [-1.28,1.28] : [-1.36,0,1.36]) {
          axle.makeRotationZ(-d/wheelR).setPosition(x,wheelR,s*.82);
          wheels.setMatrixAt(k++,m.multiplyMatrices(car.matrix,axle));
        }
        v.set(i?0:-1.25,2.13,1.13*s).applyMatrix4(car.matrix);
        lights.set(l++,v.x,v.y,v.z,1,.48,.1,2.75,.23);
      }
    }
    wheels.instanceMatrix.needsUpdate=true;
    v.set(...lamp).applyMatrix4(cars[0].matrix);
    lights.set(l++,v.x,v.y,v.z,1,.7,.2,3.45,.95);
    lights.commit(l);

    // Each puff remembers the stack position at emission, then drifts away.
    // Suppress the puffs that would have originated under the roots.
    for (let i=0;i<43;i++) {
      const age=(i/43+t*.48)%1;
      track(d-age*6.8,pose);
      v.set(1.31,3.51,0).applyMatrix4(pose.matrix);
      const open = v.x>-12.3 || Math.abs(v.z)>4.5;
      mist.set(i,v.x-age*1.4+age*Math.sin(i*3.4),v.y+4.9*age,v.z+age*Math.cos(i*5),
        1,.84,.8,.84+age*3.3,open ? .54*(1-age)**2:0);
    }
    mist.commit(43);
  }
  return { root,update };
}
