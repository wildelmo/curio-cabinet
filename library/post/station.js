import * as THREE from 'three';
import { mat, lathe } from '../core/geometry.js';
import { makeCanvas, canvasTexture } from '../core/textures.js';
import { Work, gold, brass, red, oak, ink, honey, cream, teal, TAU } from './workshop.js';
import { dial } from './dimensions.js';
import { lantern } from './tree.js';

const sprig=0x33826a, jade=0x157777;
const half=Math.PI/2;

function clock(kit,mats) {
  const b=new Work(), root=new THREE.Group();
  root.position.set(...dial);
  b.drum(ink,0,0,-.25,2.3,2.3,.63,40,undefined,half);
  b.drum(gold,0,0,.1,2.13,2.13,.15,40,undefined,half);
  const face=makeCanvas(512,512), pen=face.getContext('2d');
  const sun=pen.createRadialGradient(256,256,0,256,256,251);
  sun.addColorStop(0,'#fff5bf');
  sun.addColorStop(1,'#ffab36');
  pen.fillStyle=sun;
  pen.fillRect(0,0,512,512);
  pen.translate(256,256);
  pen.fillStyle=pen.strokeStyle='#502137';
  pen.textAlign='center';
  pen.textBaseline='middle';
  pen.font='bold 52px Georgia,serif';
  pen.lineWidth=4;
  for(const r of [142,153,245]) {
    pen.beginPath();
    pen.arc(0,0,r,0,TAU);
    pen.stroke();
  }
  const numbers='XII I II III IV V VI VII VIII IX X XI'.split(' ');
  for (let i=0;i<60;i++) {
    pen.fillRect(-2,-244,4,i%5===0 ? 18 : 10);
    if (i%5===0) {
      pen.fillText(numbers[i/5],0,-191);
      pen.fillRect(-2,-142,4,42);
    }
    pen.rotate(TAU/60);
  }
  const faceMat=kit.track(new THREE.MeshBasicMaterial({ map:kit.trackTexture(canvasTexture(face)),toneMapped:false }));
  root.add(b.finish(mats,'clock rim'));
  const disk=new THREE.Mesh(new THREE.CircleGeometry(1.97,48),faceMat);
  disk.position.z=.19;
  root.add(disk);
  const hands=[1.12,1.63].map((h,i)=>{
    const hand=new Work();
    hand.box(ink,0,h*.38,.26+i*.12,i ? .095:.16,h*1.22,.082);
    hand.box(ink,0,h*.83,.26+i*.12,.23,.23,.1,Math.PI/4);
    hand.orb(brass,0,0,.49,.19);
    const g=hand.finish(mats,'hand');
    root.add(g);
    return g;
  });
  function update(t) {
    const minutes=610+t*1.55;
    hands[0].rotation.z=-TAU*minutes/720;
    hands[1].rotation.z=-TAU*minutes/60;
  }
  update(0);
  return { root,update };
}

export async function station(ctx,kit,mats,hero,halos) {
  const b=new Work();
  // Deep mullioned windows and their pool of light on the timber frame.
  function windowAt(x,y,z,w,h) {
    b.box(ink,x,y,z,w+.24,h+.25,.19);
    b.box(honey,x,y,z+.105,w,h,.085,0,'light');
    if(!hero) return;
    const lamp=new THREE.Vector3(x,y,z+.43).applyMatrix4(b.frame);
    halos.push([...lamp.toArray(),2.42]);
    b.box(oak,x,y,z+.17,.075,h,.075);
    b.box(oak,x,y+h*.18,z+.17,w,.079,.075);
    b.box(brass,x,y-h/2-.12,z+.06,w+.45,.16,.42);
    b.box(teal,x,y+h/2+.17,z+.04,w+.42,.19,.35);
  }
  function balcony(w,d,y) {
    b.box(oak,0,y,0,w,.34,d);
    b.box(gold,0,y+.14,0,w+.09,.08,d+.08);
    if(!hero) return;
    for(let i=0;i<4;i++) {
      const span=i%2?d:w, z=(i%2?w:d)/2;
      b.place(0,0,0,i*half,()=>{
        b.box(brass,0,y+1.13,z,span,.13,.13);
        const n=Math.ceil(span/.59);
        for(let j=0;j<n;j++) b.box(teal,span*(j/n-.5),y+.58,z,.085,1.06,.11);
        for (const side of [-1,1]) {
          b.rod(oak,[side*span*.32,y-1.39,z-1.61],[side*span*.32,y-.13,z],.13);
        }
      });
    }
  }
  function pointedRoof(r,h,y) {
    for (let i=0;i<(hero?6:2);i++) {
      const n=hero?6:2, f=i/n, k=(i+1)/n;
      const radius=t=>r*(1-t)**1.55+.12;
      const w=radius(f);
      b.drum(i%2?0x15435a:teal,0,y+h*(i+.5)/n,0,w+.14,radius(k),h/n+.1,12);
      if(hero) b.drum(i%2?jade:gold,0,y+h*f,0,w+.16,w+.14,.081,12);
    }
    b.drum(gold,0,y+h+.72,0,.098,.04,1.64,7);
    b.orb(gold,0,y+h+.09,0,.27);
    b.star(0,y+h+1.62,0,.46,4);
  }
  function house(x,y,z,w,h,d,yaw,roof) {
    b.place(x,y,z,yaw,()=>{
      b.box(cream,0,h/2,0,w,h,d);
      for (let i=0;i<4;i++) {
        const span=i%2 ? d : w, out=(i%2 ? w : d)/2;
        b.place(0,0,0,i*half,()=>{
          b.box(oak,-span/2,h/2,out,.19,h,.21);
          b.box(oak,0,h-.12,out,span,.24,.24);
          b.box(oak,0,.27,out,span,.27,.19);
          for (const s of [-1,1]) windowAt(s*span*.265,h*.56,out+.06,span*.208,h*.49);
          if(hero) {
            b.box(oak,0,h/2,out,.17,h,.19);
            for(const s of [-1,1]) b.box(oak,s*span*.39,h-.63,out+.065,.14,1.45,.19,s*-.79);
          }
        });
      }
      const g=new THREE.Shape();
      g.moveTo(-w/2,0);
      g.lineTo(0,w*.54);
      g.lineTo(w/2,0);
      b.part(new THREE.ExtrudeGeometry(g,{depth:d,bevelEnabled:false}),cream,mat(0,h,-d/2));
      for(const side of [-1,1]) {
        const slope=side*-.825;
        b.box(roof,side*w*.275,h+w*.254,0,w*.835,.32,d+1.12,slope);
        b.box(oak,side*w*.275,h+w*.245,d/2+.58,w*.856,.27,.15,slope);
        if(hero) {
          for(let i=1;i<=7;i++) {
            const k=i/7;
            b.box(i%2 ? 0x862139 : 0xc74c39,side*w*.534*k,h+w*(.55-.573*k)+.17,0,.145,.22,d+1.16,slope);
          }
        }
        b.drum(oak,0,h+w*.208,side*(d/2+.05),w*.138,w*.138,.24,16,undefined,half);
        b.drum(honey,0,h+w*.208,side*(d/2+.18),w*.106,w*.106,.1,16,'light',half);
        b.box(oak,0,h+w*.208,side*(d/2+.26),.095,w*.22,.08);
      }
      b.box(brass,0,h+w*.55+.16,0,.25,.23,d+1.4);
      b.box(0x912e38,-w*.32,h+w*.39,-d*.23,.65,w*.58,.73);
      b.box(ink,-w*.32,h+w*.68,-d*.23,.89,.25,.95);
      balcony(w+1.7,d+2,0);
    });
  }
  // Clock tower and the sorting office in its branches.
  b.place(3.5,0,0,0,()=>{
    b.box(0xc56e40,0,12.46,0,4.54,17.6,4.59);
    for (let i=0;i<4;i++) b.place(0,0,0,i*half,()=>{
      b.box(ink,-2.24,12.67,2.29,.31,17.45,.31);
      for(const y of [7.46,11.5,15.02,19]) {
        if(i===0 && y===19) continue;
        for(const s of [-1,1]) windowAt(s*.94,y,2.34,1.05,2.13);
      }
      if(hero) {
      for (const h of [5.6,9.54,13.26,16.45]) b.box(oak,0,h,2.3,4.6,.26,.34);
      b.box(oak,0,11.48,2.38,.17,10,.2);
      for(const s of [-1,1]) {
        b.box(gold,s*2.24,18.98,2.5,.076,4.38,.064);
        b.star(s*1.94,20.91,2.56,.22,4);
        b.star(s*1.94,17.12,2.56,.22,4);
      }
    }
    });
    balcony(6,6,16.34);
    b.box(teal,0,21.44,0,5.52,.65,5.52);
    b.box(gold,0,21.65,0,5.66,.16,5.66);
    // Belfry open to the night.
    b.drum(ink,0,22,0,3.86,2.01,.91,8);
    b.drum(0xffc86b,0,23.39,0,1.39,1.39,1.98,12,'light');
    for (let i=0;i<8;i++) {
      const a=TAU*i/8;
      b.drum(oak,1.5*Math.cos(a),23.37,1.5*Math.sin(a),.14,.11,2.1,6);
    }
    pointedRoof(2.47,5.65,24.27);
  });
  const dialParts=clock(kit,mats);
  await ctx.step();
  house(-2.53,11.11,1.14,6.18,4.2,4.25,-.16,red);
  house(7.82,5.65,.9,4.53,3.82,4.19,.36,0x923047);
  house(-4.15,5.41,2.74,5.14,3.45,3.3,.17,red);
  b.place(-7.13,0,.61,0,()=>{
    b.drum(0xedab63,0,12.83,0,1.54,1.43,5.72,10);
    for(let i=0;i<7;i++) b.place(0,0,0,i*TAU/7,()=>windowAt(0,14.32,1.43,.55,1.32));
    pointedRoof(2.17,3.39,15.66);
  });
  await ctx.step();
  if (hero) {
    // A curved brass marquee and station lamps above the boarding platform.
    b.box(0x66403a,0,5.76,6.93,9.82,.67,3.21);
    b.box(gold,0,6.02,6.93,9.91,.12,3.26);
    for (const s of [-1,1]) {
      b.drum(teal,4.49*s,7.77,7.8,.147,.112,3.54,8);
      b.rod(gold,[s*4.49,8.47,7.8],[s*3.36,9.45,7.8],.083);
      lantern(b,s*3.14,9.5,7.82,.34,.28,halos);
    }
    b.box(teal,0,9.47,7.55,10.52,.24,2);
    b.box(gold,0,9.51,8.57,10.58,.18,.19);
    const sign=makeCanvas(768,160), p=sign.getContext('2d');
    p.fillStyle='#163641';p.fillRect(0,0,768,160);
    p.strokeStyle=p.fillStyle='#ffce79';p.lineWidth=7;p.strokeRect(7,7,754,146);
    p.font='bold 87px Georgia,serif';p.textAlign='center';p.fillText('MIDNIGHT POST',384,111,712);
    mats.sign=kit.track(new THREE.MeshBasicMaterial({map:kit.trackTexture(canvasTexture(sign)),toneMapped:false}));
    b.add(new THREE.PlaneGeometry(6,1.25),mat(0,9.59,8.72),'sign');
    for(let i=0;i<7;i++) {
      const x=i*.69+.16;
      b.box(i%2 ? 0xad5c37 : cream,x,6.3,7,.53,.58,.54);
      b.box(red,x,6.3,7,.09,.61,.56);
    }
    // Perched letter box with a flared roof.
    b.part(lathe([[.65,0],[.65,.26],[.47,.3],[.47,1.74],[.64,1.77],[.65,1.93],[0,2.23]],16),red,mat(-3.9,6.09,7.32));
    b.box(ink,-3.9,7.44,7.8,.68,.16,.1);
    b.box(cream,-3.9,6.92,7.8,.49,.55,.07);
    for(let i=0;i<14;i++) b.orb(i%2?sprig:red,-5.6+i*.45,12.41,3.94+i*.071,.31,.31,.26);
    halos.push([3.5,19,3.01,7],[3.5,23.19,1.7,6]);
  }
  const root=b.finish(mats,'sorting office');
  root.add(dialParts.root);
  return { root, update:dialParts.update };
}
